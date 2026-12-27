import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

/**
 * Mengosongkan data operasional KasRT, tetapi mempertahankan akun & peran
 * (users, roles, user_roles) serta application_settings.
 *
 * Pemakaian:
 *   node scripts/reset-data.mjs            -> pratinjau (tidak mengubah apa pun)
 *   node scripts/reset-data.mjs --apply    -> backup .sql lalu kosongkan tabel
 *
 * Semua penghapusan berjalan dalam satu transaksi. Bila verifikasi gagal,
 * transaksi di-rollback dan tidak ada data yang hilang.
 */

const PRESERVED_TABLES = ["users", "roles", "user_roles", "application_settings"];

// Urutan induk -> anak agar file backup bisa dipulihkan tanpa error FK.
const DATA_TABLES = [
  "households",
  "collection_types",
  "collection_periods",
  "collection_assignments",
  "household_obligations",
  "collection_payment_batches",
  "collection_payments",
  "collection_submissions",
  "collection_settlements",
  "cash_transactions",
  "transaction_attachments",
  "audit_logs",
];

const apply = process.argv.includes("--apply");
const expectedDatabase = "neondb";
const expectedSchema = "public";

const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL_UNPOOLED/DATABASE_URL tidak tersedia.");
  process.exit(1);
}

const countRows = async (client, table) =>
  Number((await client.query(`select count(*)::int as count from public."${table}"`)).rows[0].count);

const snapshotPreserved = async (client) => {
  const users = (await client.query("select id, email, is_active from public.users order by id")).rows;
  const roles = (await client.query("select id, kode from public.roles order by id")).rows;
  const userRoles = (await client.query("select user_id, role_id from public.user_roles order by user_id, role_id")).rows;
  const settings = (await client.query("select key, value from public.application_settings order by key")).rows;
  return JSON.stringify({ users, roles, userRoles, settings });
};

const buildBackupSql = async (client, tables) => {
  const lines = [
    "-- Backup data KasRT sebelum pengosongan tabel.",
    `-- Dibuat: ${new Date().toISOString()}`,
    `-- Target: ${expectedDatabase}/${expectedSchema}`,
    `-- Tabel yang dikosongkan: ${tables.join(", ")}`,
    "-- Tabel yang dipertahankan: " + PRESERVED_TABLES.join(", "),
    "--",
    "-- Cara memulihkan (setelah tabel dalam keadaan kosong):",
    '--   psql "$DATABASE_URL_UNPOOLED" -f <file-ini>',
    "",
  ];

  for (const table of tables) {
    const rows = (await client.query(`select to_jsonb(t) as row from public."${table}" t`)).rows;
    lines.push(`-- ${table}: ${rows.length} baris`);
    for (const { row } of rows) {
      const json = JSON.stringify(row).replaceAll("'", "''");
      lines.push(
        `INSERT INTO public."${table}" SELECT * FROM jsonb_populate_record(NULL::public."${table}", '${json}'::jsonb);`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
};

const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000, max: 1 });

let client;
try {
  client = await pool.connect();
  await client.query("SET lock_timeout = '15s'");
  await client.query("SET statement_timeout = '120s'");
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");

  const identity = await client.query(
    "select current_database() as database_name, current_schema() as schema_name",
  );
  const { database_name: databaseName, schema_name: schemaName } = identity.rows[0] ?? {};
  if (databaseName !== expectedDatabase || schemaName !== expectedSchema) {
    throw new Error(`Target ${databaseName}/${schemaName} bukan ${expectedDatabase}/${expectedSchema}; dibatalkan.`);
  }

  const before = {};
  for (const table of [...PRESERVED_TABLES, ...DATA_TABLES]) {
    before[table] = await countRows(client, table);
  }
  const preservedBefore = await snapshotPreserved(client);

  if (!apply) {
    console.log(JSON.stringify({
      mode: "pratinjau",
      target: `${databaseName}/${schemaName}`,
      akanDikosongkan: Object.fromEntries(DATA_TABLES.map((t) => [t, before[t]])),
      dipertahankan: Object.fromEntries(PRESERVED_TABLES.map((t) => [t, before[t]])),
      catatan: "Jalankan dengan --apply untuk backup lalu mengosongkan tabel.",
    }, null, 2));
    await client.query("ROLLBACK");
  } else {
    const backupSql = await buildBackupSql(client, DATA_TABLES);
    const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
    const backupDir = path.resolve("backup");
    const backupPath = path.join(backupDir, `kasrt-data-${stamp}.sql`);
    await mkdir(backupDir, { recursive: true });
    await writeFile(backupPath, backupSql, "utf8");

    await client.query(`TRUNCATE TABLE ${DATA_TABLES.map((t) => `public."${t}"`).join(", ")} RESTART IDENTITY`);

    const after = {};
    for (const table of DATA_TABLES) {
      after[table] = await countRows(client, table);
    }
    const preservedAfter = {};
    for (const table of PRESERVED_TABLES) {
      preservedAfter[table] = await countRows(client, table);
    }
    const preservedSnapshotAfter = await snapshotPreserved(client);

    const notEmpty = Object.entries(after).filter(([, n]) => n !== 0);
    if (notEmpty.length > 0) {
      throw new Error(`Tabel berikut belum kosong: ${notEmpty.map(([t, n]) => `${t}=${n}`).join(", ")}; dibatalkan.`);
    }
    for (const table of PRESERVED_TABLES) {
      if (preservedAfter[table] !== before[table]) {
        throw new Error(`Tabel ${table} berubah (${before[table]} -> ${preservedAfter[table]}); dibatalkan.`);
      }
    }
    if (preservedSnapshotAfter !== preservedBefore) {
      throw new Error("Isi tabel yang dipertahankan berubah; dibatalkan.");
    }

    const settings = await client.query("select key, value from public.application_settings");
    const defaultCollector = settings.rows.find((r) => r.key === "default_collection_collector_id");
    if (defaultCollector) {
      const exists = await client.query("select 1 from public.users where id = $1", [defaultCollector.value]);
      if (exists.rowCount !== 1) {
        throw new Error("default_collection_collector_id menunjuk user yang tidak ada; dibatalkan.");
      }
    }

    await client.query("COMMIT");

    console.log(JSON.stringify({
      status: "berhasil",
      target: `${databaseName}/${schemaName}`,
      backup: path.relative(process.cwd(), backupPath),
      dikosongkan: Object.fromEntries(DATA_TABLES.map((t) => [t, `${before[t]} -> ${after[t]}`])),
      dipertahankan: Object.fromEntries(PRESERVED_TABLES.map((t) => [t, preservedAfter[t]])),
    }, null, 2));
  }
} catch (error) {
  if (client) {
    try { await client.query("ROLLBACK"); } catch { /* koneksi mungkin sudah putus */ }
  }
  console.error("Pengosongan dibatalkan dan di-rollback:", error instanceof Error ? error.message : "kesalahan tidak diketahui");
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
