import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// `neon link` / `neon deploy` menulis ke .env.local (atau .env bila sudah ada).
config({ path: [".env.local", ".env"], quiet: true });

// Migrasi harus memakai koneksi langsung (tanpa -pooler).
const migrationUrl = process.env.DATABASE_URL_UNPOOLED;

if (!migrationUrl) {
  throw new Error(
    "DATABASE_URL_UNPOOLED belum diatur. Jalankan `neon env pull` atau salin .env.example ke .env.local lalu isi connection string langsung dari Neon.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dbCredentials: { url: migrationUrl },
  strict: true,
  verbose: true,
});
