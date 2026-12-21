import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });
const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL tidak tersedia untuk verifikasi read-only.");
  process.exit(1);
}
const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000, max: 1 });
const expectedAuditIds = [
  "d10c6bb8-f89f-4c12-9840-8ff08e00ca74",
  "00adb20f-2755-490e-a957-ec096e5e59d8",
  "16c3a0c6-08d9-4df0-acec-49165a6c4996",
];
const sameSet = (actual, expected) => actual.length === expected.length && [...actual].sort().every((value, index) => value === [...expected].sort()[index]);

try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const target = await client.query("select current_database() as database_name, current_schema() as schema_name");
    const tables = ["users", "roles", "user_roles", "households", "collection_types", "collection_periods", "collection_assignments", "household_obligations", "collection_payment_batches", "collection_payments", "collection_submissions", "collection_settlements", "cash_transactions", "transaction_attachments", "audit_logs", "application_settings"];
    const counts = {};
    for (const table of tables) {
      counts[table] = Number((await client.query(`select count(*)::int as count from public."${table}"`)).rows[0].count);
    }
    const roles = (await client.query("select kode from public.roles order by kode")).rows.map((row) => row.kode);
    const auditIds = (await client.query("select id from public.audit_logs order by id")).rows.map((row) => row.id);
    const activeSuperAdmins = Number((await client.query("select count(distinct u.id)::int as count from public.users u join public.user_roles ur on ur.user_id=u.id join public.roles r on r.id=ur.role_id where r.kode='SUPER_ADMIN' and u.is_active")).rows[0].count);
    const activeCollectors = Number((await client.query("select count(distinct u.id)::int as count from public.users u join public.user_roles ur on ur.user_id=u.id join public.roles r on r.id=ur.role_id where r.kode='PETUGAS_PUNGUTAN' and u.is_active")).rows[0].count);
    const migrationCount = Number((await client.query("select count(*)::int as count from drizzle.__drizzle_migrations")).rows[0].count);

    const ok = target.rows[0]?.database_name === "neondb"
      && counts.users === 4 && counts.roles === 4 && counts.user_roles === 4
      && counts.households === 0 && counts.collection_types === 0 && counts.collection_periods === 0
      && counts.collection_assignments === 0 && counts.household_obligations === 0
      && counts.collection_payment_batches === 0 && counts.collection_payments === 0
      && counts.collection_submissions === 0 && counts.collection_settlements === 0
      && counts.cash_transactions === 0 && counts.transaction_attachments === 0
      && counts.audit_logs === 3 && counts.application_settings === 0
      && activeSuperAdmins === 1 && activeCollectors >= 1 && migrationCount === 5
      && sameSet(roles, ["BENDAHARA", "KETUA_RT", "PETUGAS_PUNGUTAN", "SUPER_ADMIN"])
      && sameSet(auditIds, expectedAuditIds);

    console.log(JSON.stringify({
      status: ok ? "verified" : "verification_failed",
      target: target.rows[0],
      counts,
      roleCodes: roles,
      activeSuperAdmins,
      activeCollectors,
      migrationJournalEntries: migrationCount,
      auditLogIdsPreserved: sameSet(auditIds, expectedAuditIds),
      readyForFirstMonthlyCollection: activeCollectors > 0 && counts.collection_types === 0 && counts.collection_periods === 0 && counts.households === 0,
      note: counts.households === 0 ? "Database bersih; tambahkan rumah aktif sebelum membuat iuran jika rumah sasaran diperlukan." : null,
    }, null, 2));
    await client.query("ROLLBACK");
    if (!ok) process.exitCode = 1;
  } finally {
    client.release();
  }
} catch (error) {
  console.error("Verifikasi read-only gagal:", error instanceof Error ? error.message : "kesalahan tidak diketahui");
  process.exitCode = 1;
} finally {
  await pool.end();
}
