import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

const EXPECTED = {
  collectionTypeId: "fba9f4a8-1d2d-43bf-9ba4-c4c46da9241e",
  collectionPeriodId: "b10d124d-3e7c-4b2c-9649-1df0a0b191b5",
  collectionAssignmentId: "61168b2b-0ab4-4282-9430-374c106ac88e",
  householdIds: [
    "a35d263d-5d1f-427c-a3f8-e0c0a3af954c",
    "3535a4a8-5b10-45db-aede-26de262fc03b",
    "94953f8c-0df6-4a22-bd72-2addef2c5401",
  ],
  auditLogIds: [
    "d10c6bb8-f89f-4c12-9840-8ff08e00ca74",
    "00adb20f-2755-490e-a957-ec096e5e59d8",
    "16c3a0c6-08d9-4df0-acec-49165a6c4996",
  ],
};

if (process.argv[2] !== "--apply-verified") {
  console.error("Pembersihan ditolak. Gunakan --apply-verified hanya setelah preflight ID terkonfirmasi.");
  process.exit(2);
}

const connectionString = process.env.DATABASE_URL_UNPOOLED;
if (!connectionString) {
  console.error("DATABASE_URL_UNPOOLED tidak tersedia untuk operasi database langsung.");
  process.exit(1);
}

const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000, max: 1 });
const exactSet = (actual, expected) => actual.length === expected.length && [...actual].sort().every((value, index) => value === [...expected].sort()[index]);
const count = async (client, query, values = []) => Number((await client.query(query, values)).rows[0].count);

let client;
try {
  client = await pool.connect();
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");

  const identity = await client.query("select current_database() as database_name, current_schema() as schema_name");
  if (identity.rows[0]?.database_name !== "neondb" || identity.rows[0]?.schema_name !== "public") {
    throw new Error("Target bukan database neondb/public yang telah diaudit; transaksi dibatalkan.");
  }

  const typeRows = await client.query("select id from public.collection_types where id = $1 for update", [EXPECTED.collectionTypeId]);
  const periodRows = await client.query("select id from public.collection_periods where id = $1 and collection_type_id = $2 for update", [EXPECTED.collectionPeriodId, EXPECTED.collectionTypeId]);
  const assignmentRows = await client.query("select id from public.collection_assignments where id = $1 and collection_period_id = $2 for update", [EXPECTED.collectionAssignmentId, EXPECTED.collectionPeriodId]);
  const householdRows = await client.query("select id from public.households where id = any($1::uuid[]) for update", [EXPECTED.householdIds]);

  if (typeRows.rowCount !== 1 || periodRows.rowCount !== 1 || assignmentRows.rowCount !== 1 || !exactSet(householdRows.rows.map((row) => row.id), EXPECTED.householdIds)) {
    throw new Error("Target rows berbeda dari hasil preflight; transaksi dibatalkan.");
  }

  const typeTotal = await count(client, "select count(*)::int as count from public.collection_types");
  const periodTotal = await count(client, "select count(*)::int as count from public.collection_periods");
  const assignmentTotal = await count(client, "select count(*)::int as count from public.collection_assignments");
  const householdTotal = await count(client, "select count(*)::int as count from public.households");
  if (typeTotal !== 1 || periodTotal !== 1 || assignmentTotal !== 1 || householdTotal !== 3) {
    throw new Error("Jumlah data global tidak lagi cocok dengan persetujuan; transaksi dibatalkan.");
  }

  const zeroDependencyChecks = [
    ["obligations on period", "select count(*)::int as count from public.household_obligations where collection_period_id = $1", [EXPECTED.collectionPeriodId]],
    ["obligations on households", "select count(*)::int as count from public.household_obligations where household_id = any($1::uuid[])", [EXPECTED.householdIds]],
    ["payment batches", "select count(*)::int as count from public.collection_payment_batches where collection_period_id = $1", [EXPECTED.collectionPeriodId]],
    ["payments", "select count(*)::int as count from public.collection_payments p join public.household_obligations o on o.id=p.obligation_id where o.collection_period_id=$1 or o.household_id=any($2::uuid[])", [EXPECTED.collectionPeriodId, EXPECTED.householdIds]],
    ["submissions", "select count(*)::int as count from public.collection_submissions where collection_period_id=$1", [EXPECTED.collectionPeriodId]],
    ["settlements", "select count(*)::int as count from public.collection_settlements where collection_period_id=$1", [EXPECTED.collectionPeriodId]],
    ["cash transactions", "select count(*)::int as count from public.cash_transactions c join public.collection_settlements s on s.id=c.settlement_id where s.collection_period_id=$1", [EXPECTED.collectionPeriodId]],
    ["attachments", "select count(*)::int as count from public.transaction_attachments a join public.cash_transactions c on c.id=a.transaction_id join public.collection_settlements s on s.id=c.settlement_id where s.collection_period_id=$1", [EXPECTED.collectionPeriodId]],
  ];
  for (const [label, query, values] of zeroDependencyChecks) {
    if (await count(client, query, values) !== 0) throw new Error(`Dependensi ${label} muncul setelah preflight; transaksi dibatalkan.`);
  }

  const beforeUsers = (await client.query("select id from public.users order by id")).rows.map((row) => row.id);
  const beforeRoles = (await client.query("select id, kode from public.roles order by id")).rows.map((row) => `${row.id}:${row.kode}`);
  const beforeUserRoles = (await client.query("select user_id, role_id from public.user_roles order by user_id, role_id")).rows.map((row) => `${row.user_id}:${row.role_id}`);
  const beforeAuditIds = (await client.query("select id from public.audit_logs order by id")).rows.map((row) => row.id);
  if (beforeUsers.length !== 4 || beforeRoles.length !== 4 || beforeUserRoles.length !== 4 || !beforeRoles.some((value) => value.endsWith(":SUPER_ADMIN"))) {
    throw new Error("Jumlah/role akun tidak sesuai preflight; transaksi dibatalkan.");
  }
  if (!exactSet(beforeAuditIds, EXPECTED.auditLogIds)) {
    throw new Error("Audit log berubah sejak preflight; transaksi dibatalkan.");
  }

  const deleted = {};
  const deleteAssignments = await client.query("delete from public.collection_assignments where id=$1 returning id", [EXPECTED.collectionAssignmentId]);
  deleted.collectionAssignments = deleteAssignments.rowCount;
  if (deleted.collectionAssignments !== 1) throw new Error("Jumlah penugasan terhapus tidak tepat; transaksi dibatalkan.");

  const deletePeriods = await client.query("delete from public.collection_periods where id=$1 returning id", [EXPECTED.collectionPeriodId]);
  deleted.collectionPeriods = deletePeriods.rowCount;
  if (deleted.collectionPeriods !== 1) throw new Error("Jumlah periode terhapus tidak tepat; transaksi dibatalkan.");

  const deleteTypes = await client.query("delete from public.collection_types where id=$1 returning id", [EXPECTED.collectionTypeId]);
  deleted.collectionTypes = deleteTypes.rowCount;
  if (deleted.collectionTypes !== 1) throw new Error("Jumlah jenis iuran terhapus tidak tepat; transaksi dibatalkan.");

  const deleteHouseholds = await client.query("delete from public.households where id=any($1::uuid[]) returning id", [EXPECTED.householdIds]);
  deleted.households = deleteHouseholds.rowCount;
  if (!exactSet(deleteHouseholds.rows.map((row) => row.id), EXPECTED.householdIds)) {
    throw new Error("Rumah yang terhapus tidak sama persis dengan ID terverifikasi; transaksi dibatalkan.");
  }

  const afterCounts = {
    users: await count(client, "select count(*)::int as count from public.users"),
    roles: await count(client, "select count(*)::int as count from public.roles"),
    user_roles: await count(client, "select count(*)::int as count from public.user_roles"),
    households: await count(client, "select count(*)::int as count from public.households"),
    collection_types: await count(client, "select count(*)::int as count from public.collection_types"),
    collection_periods: await count(client, "select count(*)::int as count from public.collection_periods"),
    collection_assignments: await count(client, "select count(*)::int as count from public.collection_assignments"),
    household_obligations: await count(client, "select count(*)::int as count from public.household_obligations"),
    collection_payment_batches: await count(client, "select count(*)::int as count from public.collection_payment_batches"),
    collection_payments: await count(client, "select count(*)::int as count from public.collection_payments"),
    collection_submissions: await count(client, "select count(*)::int as count from public.collection_submissions"),
    collection_settlements: await count(client, "select count(*)::int as count from public.collection_settlements"),
    cash_transactions: await count(client, "select count(*)::int as count from public.cash_transactions"),
    transaction_attachments: await count(client, "select count(*)::int as count from public.transaction_attachments"),
    audit_logs: await count(client, "select count(*)::int as count from public.audit_logs"),
  };
  const afterUsers = (await client.query("select id from public.users order by id")).rows.map((row) => row.id);
  const afterRoles = (await client.query("select id, kode from public.roles order by id")).rows.map((row) => `${row.id}:${row.kode}`);
  const afterUserRoles = (await client.query("select user_id, role_id from public.user_roles order by user_id, role_id")).rows.map((row) => `${row.user_id}:${row.role_id}`);
  const afterAuditIds = (await client.query("select id from public.audit_logs order by id")).rows.map((row) => row.id);

  if (!exactSet(afterUsers, beforeUsers) || !exactSet(afterRoles, beforeRoles) || !exactSet(afterUserRoles, beforeUserRoles) || !exactSet(afterAuditIds, beforeAuditIds)) {
    throw new Error("Akun, role, relasi role, atau audit log berubah; transaksi dibatalkan.");
  }
  if (deleted.collectionAssignments !== 1 || deleted.collectionPeriods !== 1 || deleted.collectionTypes !== 1 || deleted.households !== 3 || afterCounts.users !== 4 || afterCounts.roles !== 4 || afterCounts.user_roles !== 4 || afterCounts.households !== 0 || afterCounts.collection_types !== 0 || afterCounts.collection_periods !== 0 || afterCounts.collection_assignments !== 0 || afterCounts.audit_logs !== 3) {
    throw new Error("Verifikasi hasil di dalam transaksi gagal; transaksi dibatalkan.");
  }

  await client.query("COMMIT");
  console.log(JSON.stringify({ status: "committed", deleted, afterCounts, protectedDataPreserved: { users: afterCounts.users, roles: afterCounts.roles, user_roles: afterCounts.user_roles, audit_logs: afterCounts.audit_logs } }, null, 2));
} catch (error) {
  if (client) {
    try { await client.query("ROLLBACK"); } catch { /* koneksi mungkin telah terputus */ }
  }
  console.error("Pembersihan dibatalkan dan di-rollback:", error instanceof Error ? error.message : "kesalahan tidak diketahui");
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
