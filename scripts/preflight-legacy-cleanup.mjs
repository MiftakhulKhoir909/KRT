import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });
const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL tidak tersedia untuk preflight read-only.");
  process.exit(1);
}

const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000, max: 1 });
const globalTables = [
  "users", "roles", "user_roles", "households", "collection_types",
  "collection_periods", "collection_assignments", "household_obligations",
  "collection_payment_batches", "collection_payments", "collection_submissions",
  "collection_settlements", "cash_transactions", "transaction_attachments", "audit_logs",
];

try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const target = await client.query("select current_database() as database_name, current_schema() as schema_name");
    const counts = {};
    for (const table of globalTables) {
      const result = await client.query(`select count(*)::int as count from public."${table}"`);
      counts[table] = result.rows[0].count;
    }

    const types = await client.query("select id, nama, monthly_mode, default_collector_id from public.collection_types order by id");
    const periods = await client.query("select id, collection_type_id, nama, status from public.collection_periods order by id");
    const assignments = await client.query("select id, collection_period_id, user_id from public.collection_assignments order by id");
    const households = await client.query("select id, kode, is_active from public.households order by kode, id");

    const dependencies = await client.query(
      `select conrelid::regclass::text as referencing_table,
              confrelid::regclass::text as referenced_table,
              conname as constraint_name,
              case confdeltype when 'a' then 'NO ACTION' when 'r' then 'RESTRICT' when 'c' then 'CASCADE' when 'n' then 'SET NULL' when 'd' then 'SET DEFAULT' end as on_delete
       from pg_constraint
       where contype = 'f'
         and confrelid in ('public.collection_types'::regclass, 'public.collection_periods'::regclass, 'public.collection_assignments'::regclass, 'public.households'::regclass)
       order by referenced_table, referencing_table, constraint_name`,
    );

    const periodIds = periods.rows.map((row) => row.id);
    const householdIds = households.rows.map((row) => row.id);
    const typeIds = types.rows.map((row) => row.id);
    const assignmentIds = assignments.rows.map((row) => row.id);
    const linkedPeriodCounts = {};
    const queryCount = async (label, query, values) => {
      const result = await client.query(query, values);
      linkedPeriodCounts[label] = result.rows[0].count;
    };

    await queryCount("periods_linked_to_types", "select count(*)::int as count from public.collection_periods where collection_type_id = any($1::uuid[])", [typeIds]);
    await queryCount("assignments_linked_to_periods", "select count(*)::int as count from public.collection_assignments where collection_period_id = any($1::uuid[])", [periodIds]);
    await queryCount("obligations_linked_to_periods", "select count(*)::int as count from public.household_obligations where collection_period_id = any($1::uuid[])", [periodIds]);
    await queryCount("obligations_linked_to_households", "select count(*)::int as count from public.household_obligations where household_id = any($1::uuid[])", [householdIds]);
    await queryCount("payment_batches_linked_to_periods", "select count(*)::int as count from public.collection_payment_batches where collection_period_id = any($1::uuid[])", [periodIds]);
    await queryCount("payments_linked_to_target_households_or_periods", `select count(*)::int as count from public.collection_payments p join public.household_obligations o on o.id = p.obligation_id where o.collection_period_id = any($1::uuid[]) or o.household_id = any($2::uuid[])`, [periodIds, householdIds]);
    await queryCount("submissions_linked_to_periods", "select count(*)::int as count from public.collection_submissions where collection_period_id = any($1::uuid[])", [periodIds]);
    await queryCount("settlements_linked_to_periods", "select count(*)::int as count from public.collection_settlements where collection_period_id = any($1::uuid[])", [periodIds]);
    await queryCount("cash_entries_linked_to_period_settlements", `select count(*)::int as count from public.cash_transactions c join public.collection_settlements s on s.id = c.settlement_id where s.collection_period_id = any($1::uuid[])`, [periodIds]);
    await queryCount("attachments_linked_to_period_settlements", `select count(*)::int as count from public.transaction_attachments a join public.cash_transactions c on c.id = a.transaction_id join public.collection_settlements s on s.id = c.settlement_id where s.collection_period_id = any($1::uuid[])`, [periodIds]);
    await queryCount("audit_logs_linked_by_entity_id", "select count(*)::int as count from public.audit_logs where entity_id = any($1::uuid[])", [[...typeIds, ...periodIds, ...assignmentIds, ...householdIds]]);

    const auditRows = await client.query(
      "select id, action, entity_type, entity_id, actor_id, created_at from public.audit_logs order by created_at, id",
    );
    const roles = await client.query("select kode from public.roles order by kode");
    const protectedCounts = await client.query(
      `select
        (select count(*)::int from public.users) as users,
        (select count(*)::int from public.roles) as roles,
        (select count(*)::int from public.user_roles) as user_roles,
        (select count(distinct u.id)::int from public.users u join public.user_roles ur on ur.user_id=u.id join public.roles r on r.id=ur.role_id where r.kode='SUPER_ADMIN' and u.is_active) as active_super_admins`,
    );

    console.log(JSON.stringify({
      target: target.rows[0],
      globalCounts: counts,
      targets: { collectionTypes: types.rows, collectionPeriods: periods.rows, collectionAssignments: assignments.rows, households: households.rows },
      directForeignKeysIntoTargets: dependencies.rows,
      linkedDependencyCounts: linkedPeriodCounts,
      auditLogsPreserved: auditRows.rows,
      protectedAccountsAndRoles: { ...protectedCounts.rows[0], roleCodes: roles.rows.map((row) => row.kode) },
      plannedDeletes: { collectionAssignments: assignments.rows.length, collectionPeriods: periods.rows.length, collectionTypes: types.rows.length, households: households.rows.length },
    }, null, 2));
    await client.query("ROLLBACK");
  } finally {
    client.release();
  }
} catch (error) {
  console.error("Preflight read-only gagal:", error instanceof Error ? error.message : "kesalahan tidak diketahui");
  process.exitCode = 1;
} finally {
  await pool.end();
}
