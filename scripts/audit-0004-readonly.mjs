import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });
const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL tidak tersedia untuk audit read-only.");
  process.exit(1);
}

const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000, max: 1 });
const tables = [
  "users", "roles", "user_roles", "households", "collection_types",
  "collection_periods", "collection_assignments", "household_obligations",
  "collection_payment_batches", "collection_payments", "collection_submissions",
  "collection_settlements", "cash_transactions", "transaction_attachments", "audit_logs", "application_settings",
];

try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const identity = await client.query("select current_database() as database_name, current_schema() as schema_name");
    const existence = await client.query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name",
    );
    const existing = new Set(existence.rows.map((row) => row.table_name));
    const counts = {};
    for (const table of tables) {
      if (!existing.has(table)) {
        counts[table] = null;
        continue;
      }
      const result = await client.query(`select count(*)::int as count from public."${table}"`);
      counts[table] = result.rows[0].count;
    }

    const roleRows = existing.has("roles")
      ? await client.query("select kode from public.roles order by kode")
      : { rows: [] };
    const adminRows = existing.has("users") && existing.has("user_roles") && existing.has("roles")
      ? await client.query("select count(distinct u.id)::int as count from public.users u join public.user_roles ur on ur.user_id = u.id join public.roles r on r.id = ur.role_id where r.kode = 'SUPER_ADMIN' and u.is_active = true")
      : { rows: [{ count: null }] };
    const dependencies = await client.query(
      `select conrelid::regclass::text as referencing_table,
              confrelid::regclass::text as referenced_table,
              conname as constraint_name,
              case confdeltype when 'a' then 'NO ACTION' when 'r' then 'RESTRICT' when 'c' then 'CASCADE' when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' end as on_delete
       from pg_constraint
       where contype = 'f'
         and (conrelid::regclass::text in ('collection_types','collection_periods','collection_assignments','households','household_obligations','collection_payments','collection_payment_batches','collection_submissions','collection_settlements','cash_transactions','transaction_attachments','users','roles','user_roles')
           or confrelid::regclass::text in ('collection_types','collection_periods','collection_assignments','households','household_obligations','collection_payments','collection_payment_batches','collection_submissions','collection_settlements','cash_transactions','transaction_attachments','users','roles','user_roles'))
       order by referenced_table, referencing_table, constraint_name`,
    );
    const duplicateActivePayments = existing.has("collection_payments")
      ? await client.query("select count(*)::int as duplicate_obligation_count from (select obligation_id from public.collection_payments where voided_at is null group by obligation_id having count(*) > 1) d")
      : { rows: [{ duplicate_obligation_count: null }] };
    const journalExists = await client.query("select to_regclass('drizzle.__drizzle_migrations') is not null as exists");
    const migrations = journalExists.rows[0]?.exists
      ? await client.query("select count(*)::int as count, max(created_at) as last_applied_at from drizzle.__drizzle_migrations")
      : { rows: [{ count: null, last_applied_at: null }] };
    const additions = await client.query(
      `select table_name, column_name, data_type, character_maximum_length
       from information_schema.columns
       where table_schema = 'public'
         and ((table_name = 'collection_types' and column_name in ('monthly_mode','monthly_nominal','start_month','end_month','default_collector_id'))
           or table_name = 'application_settings')
       order by table_name, ordinal_position`,
    );
    const monthlyIndexes = await client.query(
      `select indexname, indexdef from pg_indexes where schemaname = 'public'
       and indexname in ('collection_payments_one_active_per_obligation','collection_periods_monthly_range_idx','household_obligations_period_household_idx')
       order by indexname`,
    );
    const monthlyConstraints = await client.query(
      `select conname, contype, pg_get_constraintdef(oid) as definition
       from pg_constraint where conrelid = 'public.collection_types'::regclass
       and conname in ('collection_types_monthly_nominal_non_negative','collection_types_monthly_range_valid','collection_types_default_collector_id_users_id_fk')
       order by conname`,
    );

    console.log(JSON.stringify({
      target: identity.rows[0],
      publicTables: [...existing].sort(),
      counts,
      roleCodes: roleRows.rows.map((row) => row.kode),
      activeSuperAdmins: adminRows.rows[0]?.count,
      migrationJournal: migrations.rows[0],
      monthlySchema: additions.rows,
      monthlyIndexes: monthlyIndexes.rows,
      monthlyConstraints: monthlyConstraints.rows,
      duplicateActivePaymentObligations: duplicateActivePayments.rows[0]?.duplicate_obligation_count,
      foreignKeys: dependencies.rows,
    }, null, 2));
    await client.query("ROLLBACK");
  } finally {
    client.release();
  }
} catch (error) {
  console.error("Audit database read-only gagal:", error instanceof Error ? error.message : "kesalahan tidak diketahui");
  process.exitCode = 1;
} finally {
  await pool.end();
}
