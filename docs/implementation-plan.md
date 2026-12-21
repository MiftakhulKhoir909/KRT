# KasRT — Rencana Implementasi

**Status:** Tahap 0–4 selesai, termasuk cakupan dashboard transparansi publik yang disetujui masuk Tahap 4, dan fitur Manajemen Data (ekspor/impor Excel) selesai pada 2026-12-20. Tahap 1–3 tetap berjalan. Tahap 5 tersisa untuk backup/pemulihan, pengujian menyeluruh, dan persiapan rilis/deployment yang belum diminta.  
**Sumber Tahap 1–5:** `perencanaan-kasrt.md` §16  
**Sumber aturan kerja:** `AGENTS.md` §13  
**Terakhir diperbarui:** 2026-12-20

Tujuan dokumen ini adalah memetakan fase kerja dan memastikan setiap fase hanya dimulai setelah dependensi dan keputusan yang dibutuhkan tersedia. Sesuai `AGENTS.md` §13, implementasi dilakukan **satu fase pada satu waktu**, bukan sekaligus.

---

## 0. Status saat ini

- [x] Membaca penuh `AGENTS.md`.
- [x] Membaca penuh `perencanaan-kasrt.md`.
- [x] Menyusun `docs/business-rules.md`.
- [x] Menyusun `docs/implementation-decisions.md`.
- [x] Mengidentifikasi konflik dan pertanyaan bisnis terbuka.
- [x] Implementasi **Tahap 0 — Project Foundation** selesai.
- [x] Bagian data dasar Tahap 2 yang diminta — selesai.
- [x] CRUD pengguna/peran Tahap 2 — diselesaikan sebagai bagian cakupan Tahap 3.
- [x] Tahap 3 — pemungutan, manajemen pengguna, pengajuan/pemeriksaan, dan audit selesai.
- [x] Tahap 4 — penyelesaian pungutan, Buku Kas, pemasukan/pengeluaran, koreksi/void, bukti transaksi, laporan internal, dan dashboard transparansi publik selesai.
- [ ] Tahap 5 — backup/pemulihan, pengujian menyeluruh, dan persiapan rilis belum dikerjakan.
- [x] Redesign iuran bulanan — migrasi 0004 diterapkan ke Neon production; cleanup legacy diselesaikan setelah preflight dan verifikasi, audit/user/role dipertahankan.
- [x] Manajemen Data — ekspor & impor Excel nyata (`.xlsx`) selesai tanpa migrasi database baru (2026-12-20).
- [x] Redesign UI "Compact Modern Finance Dashboard" dan perbaikan beranda publik, redirect login per peran, bug tambah rumah, serta isu prerender (2026-12-20).

Tahap 0 hanya membuat fondasi teknis. Tidak ada fitur bisnis, skema tabel, migrasi, data dummy keuangan, atau kredensial nyata/palsu yang dibuat.

---

## 1. Tahap 0 — Persiapan *(diisyaratkan pengguna; belum ada di spesifikasi)*

> Spesifikasi hanya mendefinisikan Tahap 1–5. Pengguna kemudian menetapkan "Tahap 0 — Project Foundation" dengan cakupan eksplisit, sehingga cakupan ini sudah dikonfirmasi oleh instruksi tersebut.

- [x] Konfirmasi cakupan dan nama Tahap 0.
- [x] Inisialisasi proyek Next.js App Router + TypeScript strict + Tailwind CSS.
- [x] Pakai npm sebagai package manager (T1).
- [x] Pasang dan inisialisasi shadcn/ui (preset Nova, basis Radix, CSS variables).
- [x] Pasang Drizzle ORM dan `@neondatabase/serverless`; siapkan `drizzle.config.ts` dan klien lazy. (Pada tahap koneksi Neon, driver aplikasi diganti ke `pg` — lihat T6 dan §1a.)
- [x] Pasang Auth.js, Zod, React Hook Form, Recharts, date-fns, dan Lucide React.
- [x] Buat struktur direktori `src/app`, `src/components`, `src/features`, `src/lib`, `src/server`, `src/db`, `src/types`, `src/hooks`.
- [x] Siapkan konfigurasi environment: `.env.example` berisi placeholder saja; `.env` tidak dibuat.
- [x] Siapkan konfigurasi zona waktu `Asia/Jakarta` dan utilitas format Rupiah integer serta tanggal.
- [x] Siapkan design tokens hijau, tipografi, layout utama, sidebar responsif, dan halaman pengenalan KasRT.
- [x] Siapkan script typecheck, lint, test, dan build.
- [x] Siapkan infrastruktur testing dasar.
- [x] Verifikasi: typecheck, lint, tes, build produksi.

**Hasil verifikasi Tahap 0 (2026-12-17):**

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| Typecheck | `npm run typecheck` | Lulus |
| Lint | `npm run lint` | Lulus |
| Tes unit | `npm run test` | Lulus — 2 tes dari 1 berkas |
| Build produksi | `npm run build` | Lulus — rute `/`, `/dashboard`, `/_not-found` |

**Gate Tahap 0:** proyek dapat di-build, script quality gate berjalan, tidak ada rahasia tersimpan di repository — **terpenuhi**.

**Catatan batas Tahap 0:** provider Auth.js/adapter (Q9) dan skema tabel ditunda ke Tahap 1. Tidak ada perubahan pada aturan bisnis maupun keputusan terbuka.

---

## 1a. Koneksi Neon — selesai

- [x] Periksa struktur proyek, TypeScript, Next.js App Router, dan konfigurasi Drizzle yang sudah ada.
- [x] Baca Neon agent skills (`neon`, `neon-postgres`) dan dokumentasi resmi terkait Drizzle serta Vercel.
- [x] Instal Neon CLI global (`neon@latest`, terverifikasi 9.19.3).
- [x] Periksa kredensial tanpa mencetak rahasia; setelah pengguna login ke akun pemilik, akses ADMIN ke project terverifikasi.
- [x] Ganti koneksi aplikasi ke `pg` + `drizzle-orm/node-postgres` + `attachDatabasePool` (T6).
- [x] Arahkan Drizzle Kit ke `DATABASE_URL_UNPOOLED` dan lengkapi `.env.example`.
- [x] Siapkan pemeriksaan nyata: `npm run db:check` dan `GET /api/health/db` (`SELECT 1`).
- [x] Jaga agar build tidak membutuhkan kredensial (klien lazy, rute health tidak diprerender).
- [x] Hubungkan project: `.neon` dan `neon.ts` dibuat; branch `production` dari project `dry-sun-63815332` terpilih.
- [x] `neon deploy`: tidak ada perubahan infrastruktur; 5 variabel Neon ditarik ke `.env.local`.
- [x] Verifikasi konfigurasi Drizzle: `npx drizzle-kit check` lulus.
- [x] Uji koneksi nyata: `npm run db:check` berhasil dan `GET /api/health/db` mengembalikan HTTP 200.
- [x] Verifikasi akhir: typecheck, lint, tes, build produksi lulus.

**Catatan prosedur:** perintah `neon init -y ...` yang diminta pengguna terinterrupt tiga kali oleh restart server sebelum selesai. Alih-alih mengulang tanpa batas, linking dan env pull dilakukan dengan `neon link --org-id ... --project-id ... --branch production -y`, lalu konfigurasi dibuat dengan `neon config init --services postgres --install`, lalu `neon deploy` dijalankan. Hasilnya setara dengan cakupan `neon init --services postgres`: `.neon`, `neon.ts`, dan env branch production.

**Batas:** tidak ada tabel bisnis, migrasi, atau data dummy yang dibuat. `src/db/schema/index.ts` tetap kosong. Tidak ada nilai connection string/password/secret yang dicetak ke laporan.

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| Status Neon | `neon status` | Project `Keuangan`, branch `production`, org `org-mute-mode-47022657` |
| Konfigurasi Drizzle | `npx drizzle-kit check` | Lulus |
| Koneksi CLI | `npm run db:check` | `SELECT 1` mengembalikan 1 |
| Koneksi aplikasi | `GET /api/health/db` | HTTP 200, `"status":"ok"` |
| Typecheck | `npm run typecheck` | Lulus |
| Lint | `npm run lint` | Lulus |
| Tes unit | `npm run test` | Lulus — 2 tes |
| Build produksi | `npm run build` | Lulus — `.env.local` terdeteksi, 4 rute |

---

## 2. Tahap 1 — Fondasi

- [x] Setup Next.js, TypeScript, Tailwind, Drizzle, dan Neon (Tahap 0/1).
- [x] Rancang skema database awal: `users`, `roles`, `user_roles`, dan `households`; tabel koleksi/transaksi ditunda.
- [x] Terapkan constraint dasar: UUID, foreign key, unique email/kode rumah, unique relasi peran, active boolean, timezone timestamps.
- [x] Implementasi authentikasi credentials Auth.js v4/JWT dengan bcryptjs dan cookie aman.
- [x] Implementasi helper otorisasi server deny-by-default untuk empat role.
- [x] Pemisahan dashboard privat dan halaman login.
- [x] Verifikasi: typecheck, lint, unit test autentikasi/RBAC/skema, dan build Next 16.

**Audit database (2026-12-17):** migration `0000_fondasi_auth_rumah` tercatat satu kali pada jurnal Drizzle schema `drizzle.__drizzle_migrations`; tabel publik `users`, `roles`, `user_roles`, `households` tersedia; empat role master tersedia. Migration tidak dijalankan ulang.

**Penyelesaian akun autentikasi (2026-12-18):** satu akun Super Admin aktif untuk `khoir@admin.keuangan` berhasil dibuat/diaktifkan tanpa menyimpan password asli; password disimpan sebagai hash bcrypt cost 12. Relasi `SUPER_ADMIN` terverifikasi. Tidak ada data dummy keuangan atau household.

**Ketergantungan keputusan:** Q1, Q2, dan Q3 memengaruhi detail skema. `AGENTS.md` §14 menganjurkan skema fleksibel tanpa overengineering, sehingga desain awal dapat menampung beberapa opsi tanpa memilih aturan bisnisnya.

**Gate Tahap 1:** skema dan migrasi siap, otorisasi server aktif, tidak ada mutasi yang bisa diakses tanpa izin.

| Pemeriksaan Tahap 1 | Hasil |
|---|---|
| `npm run typecheck` | Lulus |
| `npm run lint` | Lulus |
| `npm run test` | Lulus — 3 berkas, 14 tes |
| `npm run build` | Lulus — Next 16 Cache Components; `/dashboard` dan `/login` dinamis |
| Login/logout HTTP nyata | Lulus — sesi `SUPER_ADMIN` berhasil dibuat dan dihapus |
| Proteksi `/dashboard` tanpa sesi | Lulus — HTTP 307 ke `/login?callbackUrl=%2Fdashboard` |
| Status tabel Neon | 4 tabel tersedia; akun Super Admin aktif; 0 rumah |
| Jurnal migration Neon | 1 entri; migration tidak dijalankan ulang |

---

## 3. Tahap 2 — Data dasar

- [x] CRUD pengguna/peran dengan pencegahan perubahan peran sendiri — diselesaikan pada Tahap 3 (B23, B27).
- [x] CRUD data rumah: tambah, ubah, nonaktifkan; tanpa NIK/tanggal lahir/telepon/alamat detail.
- [x] CRUD jenis pungutan; frekuensi dan ketentuan pembayaran hanya bersifat deskriptif.
- [x] CRUD periode pungutan; transisi teknis `draft → active → closed`.
- [x] Kewajiban dan pengecualian dicatat hanya untuk rumah yang dipilih; alasan pengecualian wajib.
- [x] Penugasan satu petugas aktif per periode (B28, menggantikan B19); riwayat pencabutan tetap tersimpan; ditegakkan indeks unik parsial.
- [x] Soft delete/nonaktif, daftar, pencarian/filter, serta status kosong/berhasil/error.
- [x] Verifikasi: typecheck, lint, tes validasi/RBAC/skema, build produksi.

**Keputusan:** Q1–Q3 dijawab pengguna. Q7 tetap terbuka; fitur otomasi periode dan validasi angsuran tidak dibuat.

**Gate untuk cakupan ini:** hanya peran berwenang dapat mengubah data dasar; Petugas tidak dapat mengakses halaman konfigurasi dan bersifat read-only terhadap data rumah. CRUD pengguna/peran kemudian diselesaikan pada Tahap 3.

**Audit database dan migration Tahap 2 (2026-12-18):**

- Audit read-only sebelum migration: empat tabel Tahap 1, empat role master, 1 user, 0 rumah, dan 1 entri journal migration; belum ada tabel Tahap 2.
- `0001_tahap2_data_dasar.sql` ditinjau sebelum penerapan. Isinya hanya `CREATE TABLE`, `ALTER TABLE ... ADD CONSTRAINT`, serta pembuatan indeks; tidak ada operasi destruktif.
- Migration diterapkan berhasil. Audit pascamigrasi: 8 tabel publik, foreign key/constraint terpasang, 2 entri journal migration; data pengguna/rumah tetap 1/0.

| Pemeriksaan Tahap 2 | Perintah | Hasil |
|---|---|---|
| Typecheck | `npm run typecheck` | Lulus |
| Lint | `npm run lint` | Lulus |
| Tes | `npm run test` | Lulus — 4 berkas, 22 tes |
| Build produksi | `npm run build` | Lulus — Next.js 16; halaman dashboard rumah dan pungutan terbangun |
| Sinkronisasi Drizzle | `npx drizzle-kit check` | Lulus |
| Koneksi Neon | `npm run db:check` | Lulus — `SELECT 1` |

---

## 4. Tahap 3 — Pemungutan, manajemen pengguna, pengajuan, dan audit

**Cakupan:** instruksi pengguna memperluas Tahap 3 agar mencakup manajemen pengguna, pencatatan pembayaran/angsuran, pengajuan, pemeriksaan/persetujuan/penolakan, koreksi, dan audit. Settlement, transaksi kas, buku kas, dan data publik tetap tidak dikerjakan.

- [x] Dashboard Petugas: urutan pilih jenis pungutan → daftar periode jenis tersebut → tabel rumah pada periode yang ditugaskan.
- [x] Tabel sesuai kolom spesifikasi §6: nomor rumah, nama KK opsional, tagihan, total dibayar, sisa, input pembayaran saat ini, status.
- [x] Pencarian, filter status, ringkasan rumah, total sesi, penanda perubahan belum disimpan.
- [x] Pencatatan angsuran sebagai catatan pembayaran terpisah.
- [x] Perhitungan total, sisa, dan status sepenuhnya di server; label Belum Bayar, Belum Lunas, Lunas, Dikecualikan.
- [x] **Simpan Semua**: validasi per baris, transaksi atomik, idempotensi per perekam/kunci, penanganan edit basi/konkuren via lock periode, error per baris.
- [x] Larangan pembayaran melebihi sisa tagihan (default B18) serta penolakan rumah dikecualikan/lunas.
- [x] Void pembayaran beralasan oleh petugas aktif periode; catatan lama dipertahankan; pengganti dicatat sebagai pembayaran baru; audit.
- [x] Manajemen pengguna khusus `SUPER_ADMIN`: buat, ubah profil, ubah peran, aktivasi/nonaktivasi, reset sandi; tanpa hapus permanen; larangan self-role/self-deactivation; perlindungan Super Admin aktif terakhir; akun nonaktif kehilangan akses sesi lama.
- [x] Pengajuan gabungan per periode dan penguncian data; pengajuan ulang setelah `rejected` tertelusur dan diaudit.
- [x] Halaman pengajuan/pemeriksaan (`/dashboard/pengajuan`, `/dashboard/pengajuan/[id]`) dengan ringkasan, rincian per rumah, riwayat pembayaran; setujui/tolak oleh peran berwenang; penolakan wajib alasan; pengaju tidak dapat memeriksa pengajuannya sendiri.
- [x] Guard periode: hanya `active` menerima pembayaran; penutupan diblokir saat pengajuan `submitted`/`rejected` atau ada pembayaran sah belum disetujui; kewajiban terkunci saat pengajuan berjalan/disetujui.
- [x] Audit log untuk aksi pengguna, batch/draft pengajuan, pembayaran dibuat/di-void, pengajuan dikirim/diajukan ulang, persetujuan, penolakan, dan penutupan periode.
- [x] Verifikasi: typecheck, lint, tes perhitungan/aksi/atomisitas/idempotensi/otorisasi/review, build produksi, pemeriksaan skema dan koneksi database.

**Keputusan Tahap 3:** Q5, Q10, Q11 terjawab (B22–B26); B27 untuk manajemen pengguna. Q8 tetap memakai default larangan overpayment. Q4 (perlakuan biaya operasional) dan Q6 (detail transaksi publik) tetap terbuka untuk tahap berikutnya.

**Gate Tahap 3:** terpenuhi — tidak ada bagian batch yang di-commit jika gagal; total klien tidak dipakai sebagai sumber kebenaran; data terkunci saat pengajuan; transaksi kas belum dibuat.

**Audit database Tahap 3 (2026-12-18, read-only):**

- Sebelum migrasi: 8 tabel publik, 1 akun Super Admin aktif, seluruh tabel operasional 0 baris, 2 entri jurnal migrasi.
- `0002_tahap3_pembayaran_pengajuan.sql` ditinjau: hanya `CREATE TABLE`, `ALTER TABLE ... ADD CONSTRAINT`, dan `CREATE INDEX`; tidak ada operasi destruktif.
- Setelah migrasi: 12 tabel publik (`audit_logs`, `collection_payment_batches`, `collection_payments`, `collection_submissions` bertambah), 3 entri jurnal Drizzle; keempat tabel Tahap 3 masih 0 baris. Tidak ada data dummy yang dibuat.

| Pemeriksaan Tahap 3 | Perintah | Hasil |
|---|---|---|
| Typecheck | `npm run typecheck` | Lulus |
| Lint | `npm run lint` | Lulus |
| Tes | `npm run test` | Lulus — 9 berkas, 92 tes |
| Build produksi | `npm run build` | Lulus — Next.js 16.5.3; semua rute dashboard termasuk pemungutan, pengajuan, pengguna terbangun |
| Sinkronisasi Drizzle | `npx drizzle-kit check` | Lulus |
| Koneksi Neon | `npm run db:check` | Lulus — `SELECT 1` mengembalikan 1 |

---

## 5. Tahap 4 — Pemeriksaan dan kas

- [x] Pengajuan hasil pungutan (`draft` → `submitted`) dan penguncian data selama pemeriksaan — diimplementasikan pada cakupan Tahap 3 (B22).
- [x] Tampilan pemeriksaan pengurus sesuai spesifikasi §8 — diimplementasikan pada cakupan Tahap 3.
- [x] Persetujuan dan penolakan dengan alasan wajib, dibatasi peran berwenang (`KETUA_RT`, `BENDAHARA`, `SUPER_ADMIN`), pengaju tidak dapat memeriksa sendiri — Tahap 3 (B23).
- [x] Jalur koreksi tertelusur setelah `rejected` — Tahap 3 (void beralasan, catatan baru, pengajuan ulang).
- [x] Penyelesaian (`approved` → `settled`) bersifat idempoten; aksi terpisah oleh `KETUA_RT`/`BENDAHARA`/`SUPER_ADMIN` (`finance:settle`), boleh meski periode `closed` selama pengajuan `approved`.
- [x] Pencatatan transaksi kas **hanya** saat settlement; pemasukan pungutan bruto dihitung ulang server dan dibuat dalam transaksi database yang sama dengan perubahan status.
- [x] Pemisahan bruto, potongan/biaya, upah, dan nilai bersih; **B29:** biaya operasional dicatat sebagai pengeluaran terpisah, tidak dipotong dalam penyelesaian (anti-double-count).
- [x] Transaksi pemasukan lain, pengeluaran operasional, dan pengeluaran kegiatan RT dengan kategori bawaan tetap (B33).
- [x] Void transaksi dengan alasan, pelaku, waktu, dan audit; tanpa penghapusan permanen.
- [x] Koreksi transaksi manual dan koreksi penyelesaian secara atomik: void lama + pengganti tertaut; pengganti manual privat; pengganti penyelesaian mewarisi status publik (B35, B36).
- [x] Buku kas (`/dashboard/buku-kas`) dengan saldo derived dari transaksi sah; tanpa edit saldo manual; filter, pencarian status, ringkasan, grafik Recharts.
- [x] Halaman pemasukan (`/dashboard/buku-kas/pemasukan`), pengeluaran (`/dashboard/buku-kas/pengeluaran`), detail transaksi (`/dashboard/buku-kas/transaksi/[id]`).
- [x] Bukti transaksi opsional di Neon Object Storage bucket privat `kasrt-bukti`; validasi tipe/ukuran server, akses lewat `/api/bukti/[attachmentId]` dengan pemeriksaan izin/status publik, konfirmasi publikasi (B34).
- [x] Publikasi transaksi opt-in; allowlist data publik; dashboard publik `/transparansi` dengan ringkasan agregat, grafik, dan transaksi publik; tautan dari `/`.
- [x] Laporan internal (`/dashboard/laporan`) dengan filter bulan/tahun, ringkasan, grafik, rincian kategori.
- [x] Audit log untuk settlement, transaksi dibuat/di-void/dikoreksi, perubahan publikasi, unggah bukti, dan koreksi penyelesaian.
- [x] Navigasi sidebar Buku Kas dan Laporan untuk peran ber-izin; `PETUGAS_PUNGUTAN` tanpa akses keuangan internal.
- [x] Verifikasi: typecheck, lint, 145 tes, build produksi, `drizzle-kit check`, `db:check`.

**Keputusan Tahap 4:** B28 (satu petugas aktif per periode) menggantikan B19; Q4 resolved (B29); Q6 resolved (B32); ditambahkan B30–B37. Q7, Q8, dan T3 tetap terbuka.

**Catatan cakupan:** sesuai persetujuan pengguna, dashboard transparansi publik (sebelumnya Tahap 5) diselesaikan pada Tahap 4. Pengujian menyeluruh lintas alur, prosedur backup/pemulihan, dan deployment Vercel tetap belum dikerjakan.

**Gate Tahap 4:** terpenuhi — tidak ada transaksi kas tanpa settlement; settlement idempoten dan tidak membuat pemasukan ganda; saldo tidak dapat diedit manual; transaksi tidak dihapus permanen; data publik hanya memakai allowlist.

**Audit database Tahap 4 (2026-12-18):**

- `0003_tahap4_buku_kas.sql` ditinjau dan bersifat additive: membuat `collection_settlements`, `cash_transactions`, `transaction_attachments`, indeks unik parsial `collection_assignments_one_active_per_period_unique`, indeks unik pemasukan aktif per settlement, unique replacement per transaksi lama, serta check constraint; tidak ada `DROP`/`TRUNCATE`/`DELETE`.
- Diterapkan ke Neon lewat Drizzle; 15 tabel publik; tidak ada data dummy yang dibuat.
- Bucket Neon Object Storage `kasrt-bukti` dibuat dalam mode privat.

| Pemeriksaan Tahap 4 | Perintah | Hasil |
|---|---|---|
| Typecheck | `npm run typecheck` | Lulus |
| Lint | `npm run lint` | Lulus |
| Tes | `npm run test` | Lulus — 13 berkas, 145 tes |
| Build produksi | `npm run build` | Lulus — Next.js 16.5.3; rute Buku Kas, Laporan, Detail transaksi, `/transparansi`, dan `/api/bukti/[attachmentId]` terbangun |
| Sinkronisasi Drizzle | `npx drizzle-kit check` | Lulus |
| Koneksi Neon | `npm run db:check` | Lulus — `SELECT 1` mengembalikan 1 |

---

## 5a. Manajemen Data — Ekspor & Impor Excel (2026-12-20)

Cakupan ini ditambahkan atas instruksi pengguna di luar penomoran fase 0–5, tanpa mengubah aturan bisnis/keuangan yang sudah disetujui.

- [x] Audit pola skema, RBAC, server action, audit log, dan UI yang ada sebelum implementasi.
- [x] Pasang satu library Excel (`exceljs@4.4.0`) untuk baca/tulis `.xlsx`.
- [x] Halaman `/dashboard/manajemen-data` dengan tiga bagian: A. Ekspor Data, B. Impor Data, C. Download Template; navigasi sidebar "Manajemen Data" sesuai izin.
- [x] Tujuh jenis ekspor `.xlsx`: rumah tangga, iuran bulanan, kewajiban iuran, riwayat pembayaran, riwayat pengajuan & persetujuan, laporan pemasukan & pengeluaran, ringkasan Buku Kas.
- [x] Ekspor memakai izin yang ada, filter server-side, allowlist kolom, tanpa kredensial/rahasia; `catatan` internal hanya untuk `households:manage`; audit `data_export.downloaded`.
- [x] Impor hanya dua jenis: rumah tangga (`households:manage`) dan iuran bulanan baru pasca-bulan berjalan (`collections:configure`); pembayaran/pengajuan/settlement/Buku Kas/saldo ditolak secara eksplisit.
- [x] Template resmi `.xlsx` dengan sheet data, Petunjuk, dan Contoh terpisah; kolom tanpa ID internal dan tanpa data pribadi tambahan.
- [x] Parser/validator server: ekstensi `.xlsx`, ukuran maks 2 MB, signature ZIP, tolak makro VBA dan formula pada data, nama sheet dan urutan kolom persis, maks 1.000 baris, sel/tipe valid, integer Rupiah > 0, format bulan `YYYY-MM`, maks 60 bulan/baris dan 240 periode/impor, duplikat dalam berkas & database, resolusi petugas aktif (ambigu wajib email), hanya bulan setelah bulan berjalan `Asia/Jakarta`.
- [x] Alur pratinjau tanpa menulis database + konfirmasi eksplisit bertoken HMAC (aktor, jenis, hash berkas, masa berlaku 30 menit); server memvalidasi ulang dari awal; pilihan batalkan seluruh impor vs impor hanya baris valid.
- [x] Simpan atomik dalam satu transaksi database dengan advisory lock; tanpa auto-update/auto-delete; imputasi otomatis rumah aktif ke periode bulanan aktif yang belum terkunci; impor iuran membuat jenis + periode + penugasan + kewajiban tanpa menimpa petugas default global; audit `data_import.completed` dan `monthly_collection.created`.
- [x] Rute API `/api/manajemen-data/export`, `/template`, `/import/preview`, `/import/confirm` dengan otorisasi server 401/403, respons file aman, dan galat tanpa detail internal.
- [x] Tes: validasi ekstensi/ukuran/struktur/formula/makro, validasi baris & nilai kosong/salah, duplikat dalam berkas/database, aturan bulan & petugas, token pratinjau, tanpa simpan sebelum konfirmasi, `allowPartial`, atomisitas & rollback, audit, RBAC ekspor/impor, allowlist kolom ekspor, dan larangan impor transaksi keuangan.
- [x] Dokumentasi diperbarui: `docs/business-rules.md`, `docs/implementation-decisions.md`, `docs/implementation-plan.md`, `src/db/README.md`.
- [x] Tidak ada migrasi baru; `0000`–`0004` tidak disentuh; tidak ada operasi destruktif atau data dummy pada Neon.

**Risiko/limitasi residual:** `collection_types.nama` belum memiliki unique constraint database (hanya dicek di aplikasi + advisory lock impor), sehingga balapan dengan pembuatan iuran manual di luar jalur impor masih mungkin. Impor tidak mengubah/menghapus data lama dan tidak menyediakan impor transaksi keuangan.

| Pemeriksaan Manajemen Data | Perintah | Hasil |
|---|---|---|
| Typecheck | `npm.cmd run typecheck` | Lulus |
| Lint | `npm.cmd run lint` | Lulus — 0 error, 0 warning |
| Tes | `npm.cmd run test` | Lulus — 16 berkas, 179 tes |
| Build produksi | `npm.cmd run build` | Lulus — termasuk `/dashboard/manajemen-data` dan 4 rute `/api/manajemen-data/*` |
| Sinkronisasi Drizzle | `npx.cmd drizzle-kit check` | Lulus |
| Koneksi Neon | `npm.cmd run db:check` | Lulus — `SELECT 1` mengembalikan 1 |

---

## 6. Tahap 5 — Transparansi dan rilis

**Catatan cakupan:** dashboard publik, riwayat transaksi publik, laporan bulanan/tahunan, dan pemisahan allowlist data publik telah diselesaikan pada Tahap 4 sesuai persetujuan pengguna (B31–B34).

- [x] Dashboard publik dengan saldo, ringkasan pemasukan/pengeluaran, dan grafik (`/transparansi`).
- [x] Riwayat transaksi publik opt-in dan ringkasan bulanan/tahunan.
- [x] Endpoint/query publik dengan allowlist bentuk data; jalur terpisah dari data privat.
- [x] Pastikan tidak ada tunggakan per rumah, nama KK, catatan internal, atau audit privat di halaman publik.
- [ ] Pengujian menyeluruh hak akses, validasi, dan alur keuangan lintas fase.
- [ ] Prosedur backup rutin dan uji pemulihan (spesifikasi §15; jadwal/retensi belum ditetapkan — lihat T3).
- [ ] Persiapan deployment Vercel (hanya setelah diminta pengguna).
- [x] Verifikasi Tahap 4: typecheck, lint, tes relevan, build produksi.

**Ketergantungan keputusan:** Q6 sudah resolved (B32); T3 (jadwal backup/retensi) masih terbuka.

**Gate Tahap 5:** publik hanya menerima data allowlisted; tidak ada kebocoran data privat — terpenuhi untuk cakupan halaman publik Tahap 4. Backup/pemulihan dan rilis menunggu keputusan T3 dan instruksi pengguna.

---

## 7. Quality gate yang berlaku setiap fase

Sesuai `AGENTS.md` §12, setelah setiap langkah implementasi yang bermakna:

1. Jalankan typecheck.
2. Jalankan lint.
3. Jalankan tes unit/integrasi yang relevan.
4. Jalankan build produksi bila memungkinkan.
5. Perbaiki error yang diperkenalkan perubahan.
6. Laporkan pemeriksaan yang tidak dapat dijalankan dan alasannya.

Hasil pemeriksaan tidak boleh diklaim lulus tanpa benar-benar dijalankan.

Setiap selesai fase, perbarui:

- checklist di dokumen ini;
- keputusan dan pertanyaan baru di `docs/implementation-decisions.md`;
- aturan baru yang dikonfirmasi di `docs/business-rules.md`.

---

## 8. Peta pemblokiran keputusan

| Pertanyaan | Menghambat fase |
|---|---|
| Q1 — jumlah petugas per periode | Dijawab ulang Tahap 4 (B28): satu petugas aktif per periode; B19 digantikan |
| Q2 — nominal seragam vs per rumah | Terjawab untuk Tahap 2; dipakai pada pencatatan Tahap 3 |
| Q3 — rumah kosong/nonaktif/exempt | Terjawab untuk Tahap 2; dipakai pada filter kerja Tahap 3 |
| Q4 — perlakuan biaya operasional | Terjawab Tahap 4 (B29): pengeluaran terpisah |
| Q5 — peran persetujuan / dual approval | Terjawab Tahap 3 (B23); tidak memblokir lagi |
| Q6 — detail transaksi publik | Terjawab Tahap 4 (B32): opt-in dengan allowlist |
| Q7 — makna frekuensi & ketentuan angsuran | Tahap 2 untuk perilaku otomatis/validasi (field saat ini hanya deskriptif) |
| Q11 — semantik status periode | Terjawab Tahap 3 (B24) |
| Q8 — aturan overpayment | Tahap 3: default larangan diterapkan; pelonggaran menunggu keputusan |
| Q10 — granularitas pengajuan multi-petugas | Terjawab Tahap 3 (B22); tetap satu pengajuan per periode |
| T2 — provider autentikasi (Credentials, resolved) | Tahap 1 |
| T3 — jadwal backup & retensi | Tahap 5 |

Tabel ini bukan rekomendasi jawaban; hanya menunjukkan di mana keputusan dibutuhkan.

---

## 9. Catatan audit QA (2026-12-20)

- Tahap 1–6 audit read-only selesai; temuan lengkap pada laporan audit (C1, H1, M1–M5, L1–L7).
- Perbaikan yang disetujui pengguna pada Tahap 7: C1/H1 pada `saveCollectionMatrix` (kunci batch per periode, pre-check dan re-check batch aktual, error bentrok eksplisit, rotasi kunci UI) beserta 6 regression test; tanpa migrasi baru dan tanpa menyentuh data Neon.
- Quality gate pasca-perbaikan: `npm.cmd run typecheck` lulus, `npm.cmd run lint` lulus, `npm.cmd run test` lulus 185 tes (16 berkas), `npx.cmd drizzle-kit check` lulus, `npm.cmd run db:check` lulus, `npm.cmd run build` lulus.
- Belum diperbaiki/menunggu persetujuan: M1 pengecualian iuran dengan pembayaran aktif, M2 audit trail, M3 race Super Admin terakhir, M4 rate limiting, M5 konflik dokumentasi, L1–L7, serta pengujian dinamis/E2E pada database uji terpisah.

---

## 10. Redesign UI dan perbaikan bug (2026-12-20)

Cakupan yang dikerjakan:

- [x] **Homepage publik tunggal** (`/`): menjadi halaman transparansi utama dengan navbar nama KasRT + Masuk, hero singkat tanpa CTA tambahan, saldo, pemasukan/pengeluaran kumulatif, grafik tahunan, transaksi publik, dan footer. `/transparansi` mengalihkan permanen ke `/`; query publik allowlist tetap digunakan dan jalur publik lama tidak lagi tampil di navigasi. Polish lanjutan mempertahankan layout, menetralkan panel saldo, memperjelas periode nilai, dan menghapus hitungan transaksi yang dibatasi query.
- [x] **Login dan redirect peran**: `SUPER_ADMIN` → `/dashboard/pengguna`, `KETUA_RT` → `/dashboard`, `BENDAHARA` → `/dashboard/buku-kas`, `PETUGAS_PUNGUTAN` → `/dashboard/pemungutan`. Pengguna yang sudah login dan membuka `/login` diarahkan sesuai peran/callback valid. `callbackUrl` dibatasi ke path internal `/dashboard` (menolak URL eksternal, `//`, backslash, karakter kontrol, dan path di luar `/dashboard`). Pesan gagal login jelas.
- [x] **Bug tambah rumah**: `autoEnrollActiveHousehold()` memakai `FOR UPDATE OF collection_periods` sehingga valid di PostgreSQL bersama `LEFT JOIN collection_submissions`; filter periode aktif/bulan berjalan dan pengecualian pengajuan `submitted`/`approved`/`settled` dipertahankan, serta `onConflictDoNothing()` mencegah kewajiban ganda. Error database internal tidak dibocorkan ke pengguna (`gagal_simpan`) dan tercatat di log server. Audit log tetap utuh.
- [x] **Isu prerender/Next.js**: `todayJakarta(now: Date)` tidak lagi membuat `new Date()` tersembunyi; halaman dashboard dinamis memakai `await connection()` dan `instant = false`; `searchParams` ditangani di halaman dinamis. `cacheComponents` tidak dinonaktifkan. Zona waktu tetap `Asia/Jakarta`.
- [x] **Tombol pengajuan hasil pungutan**: halaman matrix pemungutan kini menampilkan status pengajuan per bulan dan tombol "Ajukan hasil"/"Ajukan ulang" untuk periode aktif yang belum diajukan atau ditolak, sehingga petugas dapat mengirim hasil untuk diperiksa pengurus tanpa kehilangan alur lama.
- [x] **Redesign UI**: token netral + satu warna primer (biru/indigo), radius kompak, font Geist, sidebar ramping yang dapat diciutkan dengan grup menu, drawer mobile, permission-aware, dan tetap memuat seluruh menu (termasuk "Pengaturan" yang ditandai "Segera"). Tabel, kartu, form, dan grafik dibuat lebih padat; nominal rata kanan dengan `tabular-nums`; copy tetap Bahasa Indonesia dan fitur tidak dihapus.
- [x] **Refactor mobile-first**: daftar pengajuan, rumah, pengguna, dan pemungutan dipadatkan menjadi daftar/kartu responsif. Matriks pemungutan memakai tabel horizontal yang sama di mobile/desktop dengan kolom rumah sticky dan scroll horizontal; bulan disingkat, nominal dipindahkan ke judul, status khusus tetap jelas, tombol Ajukan sejajar di footer per periode, dan tombol Simpan compact menampilkan jumlah pembayaran belum tersimpan. Pengaturan menjadi daftar berkelompok tanpa card bersarang; rincian rumah pada pemeriksaan dipisahkan dari ringkasan aksi. Tidak ada perubahan skema, RBAC, aksi server, atau alur pembayaran/pengajuan.
- [x] **Dashboard pengurus**: saldo dan total keuangan valid ditampilkan sebagai ringkasan utama, diikuti grafik arus kas, lima transaksi sah terbaru, pengingat pengajuan menunggu pemeriksaan/penyelesaian, serta akses cepat berbasis permission. Role tanpa `finance:view` tidak menjalankan query keuangan.
- [x] **Halaman pemeriksaan pengajuan**: total terkumpul dan daftar rumah dengan pembayaran sah menjadi konten utama; informasi seluruh rumah, metadata, dan riwayat audit tetap ada di bagian terpisah. Aksi persetujuan, penolakan beralasan, dan settlement tetap menggunakan server action yang sama.
- [x] **Otorisasi/keamanan**: pemeriksaan izin server dipertahankan pada halaman, aksi, dan route handler; route bukti privat memerlukan `finance:view`; bukti publik hanya untuk transaksi publik yang belum dibatalkan. Tidak ada perubahan pengguna, kata sandi, peran, audit log, transaksi, pembayaran, atau penyelesaian.

| Pemeriksaan Redesign & Bugfix | Perintah | Hasil |
|---|---|---|
| Typecheck | `npm.cmd run typecheck` | Lulus |
| Lint | `npm.cmd run lint` | Lulus — 0 error, 0 warning |
| Tes | `npm.cmd run test` | Lulus — 24 berkas, 208 tes; termasuk tes redirect homepage dan tidak adanya query keuangan untuk role Petugas |
| Sinkronisasi Drizzle | `npx.cmd drizzle-kit check` | Lulus |
| Koneksi Neon | `npm.cmd run db:check` | Lulus — `SELECT 1` mengembalikan 1 |
| Build produksi | `npm.cmd run build` | Lulus — build Next.js 16.5.3 sukses; 35 halaman statis dihasilkan dan seluruh route diproses |

**Status database/migrasi:** tidak ada migrasi baru, tidak ada perubahan skema, dan tidak ada operasi tulis/destruktif ke Neon production. File migrasi `0000`–`0004` tidak diubah.

**Risiko/limitasi residual:**
- Pengujian browser/visual end-to-end belum dijalankan karena Playwright tidak terpasang di repositori; verifikasi UI baru sebatas build, typecheck, lint, dan tes komponen/unit.
- Status ciut/lebar sidebar belum dipersist antar-reload.
- Pengujian dinamis alur rumah/pembayaran pada database uji terpisah tetap menjadi prasyarat Tahap 5.
- Temuan audit QA sebelumnya (M1–M5, L1–L7) di luar cakupan perbaikan ini masih terbuka.

---

## 11. Pengaturan Profil & Keamanan dan Kepadatan Iuran Bulanan (2026-12-21)

- [x] **Profil mandiri** (`/dashboard/pengaturan`): pengguna semua peran dapat mengubah nama dan email sendiri; perubahan email wajib verifikasi kata sandi saat ini, pengecekan email unik, dan audit `user.profile_updated`. Target selalu diambil dari sesi; peran/status akun tidak dapat diubah.
- [x] **Ganti kata sandi mandiri**: memverifikasi kata sandi saat ini, menolak sandi baru yang sama, hash bcrypt, audit `user.password_changed` tanpa data rahasia. Sesi JWT di perangkat lain tetap berlaku sampai kedaluwarsa (tanpa migrasi/invalidasi sesi).
- [x] **Identitas sesi segar**: callback sesi membaca nama/email terbaru pengguna aktif dari database sehingga perubahan nama/email langsung terlihat di header tanpa login ulang.
- [x] **Pintasan dipertahankan**: daftar tautan lama tetap ada di bagian bawah halaman Pengaturan.
- [x] **Kepadatan UI iuran bulanan**: kontrol form desktop dipadatkan menjadi 36px (`sm:h-9`), kartu iuran mobile memakai grid 2×2 agar tidak terlalu tinggi, spasi form Tambah Iuran/detail iuran dan preview dirapatkan; target sentuh mobile tetap 44px dan konsep matriks pemungutan tidak diubah.
- [x] **Tes**: ditambah `profile-settings.test.ts` (schema, aksi profil/sandi, audit tanpa rahasia) dan perluasan `feedback.test.ts`; total 26 berkas/224 tes lulus.
- [x] **Quality gate**: `npm.cmd run typecheck` lulus, `npm.cmd run lint` lulus, `npm.cmd test` lulus, `npm.cmd run build` lulus (35 route).
- [x] **Perbaikan query runtime** `monthly-queries.ts`: subquery berkorelasi memakai `household_obligations.id` terqualifikasi dan filter periode memakai `inArray`; diverifikasi read-only terhadap database (query kartu dan detail iuran berhasil).
- **Tidak ada migrasi/skema/data production yang diubah.** Verifikasi UI visual browser tetap belum dijalankan karena browser/Playwright belum tersedia.
