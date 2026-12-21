import { sql } from "drizzle-orm";
import { connection } from "next/server";

import { getDb } from "@/db";

/**
 * Pemeriksaan koneksi database secara nyata melalui aplikasi.
 * Tidak menampilkan detail koneksi atau kesalahan internal.
 */
export async function GET() {
  // Mencegah rute ini dijalankan saat build.
  await connection();

  try {
    await getDb().execute(sql`SELECT 1`);

    return Response.json({
      status: "ok",
      pesan: "Koneksi database berhasil.",
    });
  } catch (error) {
    console.error("Pemeriksaan koneksi database gagal:", error);

    return Response.json(
      {
        status: "gagal",
        pesan: "Koneksi database gagal.",
      },
      { status: 503 },
    );
  }
}
