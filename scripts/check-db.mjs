import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL belum diatur pada .env.local atau .env.");
  process.exit(1);
}

const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000 });

try {
  const result = await pool.query("SELECT 1 AS ok");
  if (result.rows[0]?.ok !== 1) {
    throw new Error("Hasil pemeriksaan tidak sesuai.");
  }
  console.log("Koneksi database berhasil; SELECT 1 mengembalikan 1.");
} catch (error) {
  console.error("Koneksi database gagal:", error instanceof Error ? error.message : "kesalahan tidak diketahui");
  process.exitCode = 1;
} finally {
  await pool.end();
}
