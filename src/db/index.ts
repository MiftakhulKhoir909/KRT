import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

let cachedPool: Pool | undefined;
let cachedDatabase: Database | undefined;

/**
 * Koneksi dibuat secara malas agar build tidak memerlukan kredensial.
 * Semua pemakaian harus berada di sisi server.
 *
 * Aplikasi memakai DATABASE_URL (pooled). @vercel/functions menjaga pool
 * tetap aman pada Vercel Fluid compute dan tidak berpengaruh saat lokal.
 */
export function getPool(): Pool {
  if (cachedPool) {
    return cachedPool;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL belum diatur. Salin .env.example ke .env.local lalu isi connection string Neon.",
    );
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 10_000,
  });

  pool.on("error", (error) => {
    console.error("Kesalahan koneksi database:", error.message);
  });

  attachDatabasePool(pool);
  cachedPool = pool;

  return pool;
}

/** Klien Drizzle tunggal untuk seluruh aplikasi. */
export function getDb(): Database {
  if (cachedDatabase) {
    return cachedDatabase;
  }

  cachedDatabase = drizzle(getPool(), { schema });
  return cachedDatabase;
}
