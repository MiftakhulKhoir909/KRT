# KasRT

Aplikasi web untuk mengelola keuangan satu Rukun Tetangga (RT): pencatatan iuran bulanan berbasis rumah tangga, pemungutan dan angsuran pembayaran, pengajuan & persetujuan, buku kas, laporan, serta transparansi keuangan publik.

## Fitur utama

- **Autentikasi & peran** — `SUPER_ADMIN`, `KETUA_RT`, `BENDAHARA`, `PETUGAS_PUNGUTAN` dengan otorisasi di server.
- **Data rumah tangga** — pengelolaan rumah aktif/nonaktif dan kepala keluarga tanpa data pribadi berlebihan.
- **Iuran bulanan** — jenis iuran, periode bulanan, nominal, petugas pemungut, dan kewajiban per rumah.
- **Pemungutan & angsuran** — pencatatan pembayaran bertahap dengan status turunan (belum bayar, sebagian, lunas).
- **Pengajuan & persetujuan** — alur `draft → submitted → approved/rejected → settled` dengan audit.
- **Buku kas** — pemasukan/pengeluaran, koreksi lewat void beralasan (tanpa hapus permanen), dan saldo turunan.
- **Laporan & transparansi publik** — ringkasan keuangan agregat yang dapat diakses publik tanpa membuka data rumah tangga.
- **Manajemen pengguna & profil** — pengelolaan akun oleh Super Admin, serta ubah nama/email dan ganti kata sandi mandiri di halaman Pengaturan.

## Teknologi

- Next.js 16 (App Router) + TypeScript strict
- Tailwind CSS v4 + shadcn/ui
- Drizzle ORM + Neon PostgreSQL
- Auth.js (NextAuth) + bcrypt
- Zod, React Hook Form
- Recharts, Lucide, date-fns
- Vitest

## Peran pengguna

| Peran | Cakupan |
|---|---|
| `SUPER_ADMIN` | Administrasi penuh aplikasi dan pengguna |
| `KETUA_RT` | Manajemen rumah tangga & iuran, pemeriksaan pengajuan, lihat keuangan |
| `BENDAHARA` | Konfigurasi iuran, pemeriksaan pengajuan, kelola & settlement keuangan |
| `PETUGAS_PUNGUTAN` | Lihat data rumah, catat pembayaran iuran |

## Menjalankan secara lokal

Prasyarat: Node.js 20+ dan npm.

```bash
npm install
```

Salin `.env.example` menjadi `.env.local`, lalu isi nilainya:

```bash
cp .env.example .env.local
```

Variabel penting:

- `DATABASE_URL` — connection string Neon (pooler)
- `DATABASE_URL_UNPOOLED` — connection string langsung untuk migrasi Drizzle
- `AUTH_SECRET` — rahasia penandatanganan sesi
- `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` — Object Storage untuk bukti transaksi

Jalankan server pengembangan:

```bash
npm run dev
```

Buka `http://localhost:3000`.

## Skrip npm

| Skrip | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server pengembangan |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Pemeriksaan tipe TypeScript |
| `npm run test` | Tes Vitest |
| `npm run db:check` | Pemeriksaan koneksi database |

## Struktur proyek

```text
src/
  app/          Route, layout, dan server action per halaman
  components/   Komponen UI bersama & per fitur
  features/     Logika domain per fitur (auth, households, collections, finance, users, ...)
  db/           Skema Drizzle, koneksi, dan migrasi
  server/       Otorisasi server-only
  lib/          Utilitas & konfigurasi bersama
  tests/        Tes unit/integrasi Vitest
docs/           Aturan bisnis, rencana implementasi, dan keputusan teknis
scripts/        Skrip utilitas database & audit (read-only/operasional)
```

## Keamanan

- Jangan pernah meng-commit `.env`, `.env.local`, atau kredensial lain ke repositori.
- Kredensial Neon, `AUTH_SECRET`, dan kunci Object Storage harus diisi lewat environment lokal atau dashboard deployment (misalnya Vercel).
- Kata sandi disimpan sebagai hash bcrypt; audit log tidak pernah memuat kata sandi, hash, atau token.
- Data publik dibatasi pada ringkasan agregat dan transaksi yang memang ditandai publik; data rumah tangga dan nama kepala keluarga tidak diekspos.

## Dokumentasi

- `perencanaan-kasrt.md` — spesifikasi produk
- `docs/business-rules.md` — aturan bisnis terkonfirmasi
- `docs/implementation-plan.md` — rencana & progres implementasi
- `docs/implementation-decisions.md` — keputusan teknis dan pertanyaan terbuka
- `docs/laporan-perencanaan-kasrt.md` / `.docx` — laporan perencanaan semi-akademik (dibuat ulang dengan `node scripts/generate-report-docx.mjs`)
