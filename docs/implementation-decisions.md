# KasRT — Keputusan dan Pertanyaan Terbuka

**Status:** Dokumen hidup; diperbarui setiap kali ada keputusan baru  
**Terakhir diperbarui:** 2026-12-20

Dokumen ini mencatat:

1. **Keputusan teknis** yang sudah diambil berdasarkan `AGENTS.md` dan spesifikasi.
2. **Keputusan bisnis** yang sudah disepakati di `perencanaan-kasrt.md`.
3. **Pertanyaan bisnis yang belum diputuskan** — belum ada jawaban, bukan rekomendasi.
4. **Konflik atau selisih antardokumen** yang perlu diklarifikasi.

Aturan penting: **jangan mengisi jawaban pada bagian pertanyaan terbuka tanpa konfirmasi pengguna/pengurus RT.** Bagian "Opsi yang tercantum di spesifikasi" hanya memuat pilihan yang memang sudah disebut di dokumen sumber.

---

## A. Keputusan teknis yang sudah ditetapkan

| ID | Keputusan | Sumber | Catatan |
|---|---|---|---|
| T1 | Package manager: **npm** | `AGENTS.md` §3 | Repositori belum memiliki package manager, sehingga `AGENTS.md` mewajibkan memilih satu. npm dipakai pada Tahap 0 dan `package-lock.json` telah dibuat. |
| T2 | Provider autentikasi Auth.js v4: Credentials Provider untuk email/kata sandi | Instruksi pengguna Tahap 1 | **Resolved.** NextAuth v4.24.15 kompatibel dengan Next 16/React 19 pada proyek ini; session JWT, password bcryptjs. |
| T8 | Secret sesi Auth.js disimpan sebagai `AUTH_SECRET` di environment lokal | Kebutuhan keamanan Tahap 1 | `.env.local` menghasilkan secret acak saat setup lokal; `.env.local` tetap di-gitignore dan tidak dicetak. |
| T9 | Nama role `PETUGAS_PUNGUTAN` dipakai untuk kode database/API | Instruksi pengguna Tahap 1 | AGENTS/spec lama menggunakan `PETUGAS`; ini dicatat sebagai selisih penamaan dan tidak mengubah aturan hak baseline. |
| T10 | Next.js 16 Proxy melindungi `/dashboard` di HTTP boundary sebelum render | Hasil implementasi Tahap 1 | Layout juga memeriksa sesi dan role di server. Proteksi bukan hanya frontend. |
| T11 | Periode memakai status teknis `draft → active → closed`; hanya transisi berurutan yang disediakan; semantik pembayaran dan penutupan dikonfirmasi pada Q11/B24. | Implementasi Tahap 2 + konfirmasi pengguna Tahap 3 | Hanya periode `active` yang menerima pembayaran; periode `closed` terkunci. Penutupan mensyaratkan tidak ada pengajuan `submitted`/`rejected` dan tidak ada pembayaran sah tanpa pengajuan `approved`/`settled`. |
| T3 | Jadwal dan retensi backup | **Belum diputuskan** | Spesifikasi §15 meminta backup rutin dan uji pemulihan, tanpa frekuensi/retensi. |
| T4 | Status setelah `rejected` dan jalur koreksi `approved` | **Diputuskan Tahap 3–4** | Pengajuan `rejected` dikembalikan ke `submitted` pada catatan yang sama dengan aksi `submission.resubmitted`; koreksi pembayaran memakai void beralasan + catatan baru. Tahap 4 menambahkan penyelesaian `approved` → `settled` yang idempoten dan koreksi penyelesaian melalui void + pemasukan pengganti tertaut (B34). |
| T12 | Tata kelola file bukti: Neon Object Storage, bucket privat `kasrt-bukti`, diunggah/dialirkan lewat server | Instruksi pengguna Tahap 4 | `@aws-sdk/client-s3` dipakai di server saja; `OBJECT_STORAGE_BUCKET` dan kredensial disimpan di environment, tidak pernah dikirim ke klien. Bukti hanya dilayani lewat `/api/bukti/[attachmentId]` setelah pemeriksaan izin atau status publik. |
| T13 | Excel memakai **ExcelJS 4.4.0** (satu-satunya library Excel); unggah impor lewat route handler multipart `/api/manajemen-data/*` | Instruksi pengguna Manajemen Data | Menghindari batas body server action; berkas hanya diproses di memori permintaan tanpa penyimpanan permanen. Token konfirmasi pratinjau ditandatangani HMAC dengan `AUTH_SECRET`/`NEXTAUTH_SECRET`. |
| T5 | shadcn/ui: preset Nova, basis Radix, CSS variables, warna utama hijau | Instruksi pengguna untuk Tahap 0 | Pilihan teknis antarmuka. Tidak menyentuh aturan bisnis; komponen yang dipasang: button, card, badge, separator, sheet. |
| T6 | Driver database: `pg` (node-postgres) + `drizzle-orm/node-postgres` dengan `attachDatabasePool` dari `@vercel/functions` | Neon agent skills + docs resmi Neon (`choose-connection`, `vercel-connection-methods`, `drizzle`) + `AGENTS.md` §3 (Vercel) | Sesuai rekomendasi untuk Next.js di Vercel Fluid dan mendukung transaksi Interaktif yang diperlukan agregasi/atomisitas. Aplikasi memakai `DATABASE_URL` (pooled); migrasi Drizzle Kit memakai `DATABASE_URL_UNPOOLED` (langsung). |
| T7 | Target Neon: org `org-mute-mode-47022657`, project `Keuangan` (`dry-sun-63815332`), branch `production`, hanya layanan Postgres | Instruksi pengguna | `neon.ts` memakai starter policy (auth dimatikan, tanpa service tambahan). Tidak ada tabel bisnis yang dibuat. |
| T14 | Redesign UI "Compact Modern Finance Dashboard": permukaan netral dengan satu warna primer biru/indigo, radius kompak, sidebar ramping dapat diciutkan + drawer mobile, tabel/form padat, serta perbaikan beranda publik, redirect login per peran, bug tambah rumah, dan isu prerender | Instruksi pengguna redesign & bugfix (2026-12-20) | Menggantikan pilihan warna hijau pada T5. Tidak mengubah aturan bisnis, skema, atau data. Rincian di `docs/implementation-plan.md` §10. |
| T15 | Matriks pemungutan tetap berupa tabel horizontal pada semua ukuran layar; kolom rumah sticky, periode memakai singkatan bulan, aksi pengajuan berada di footer sejajar tiap periode, dan aksi simpan compact menunjukkan jumlah perubahan belum tersimpan | Persetujuan desain pengguna `/unslop halaman pemungutan` (2026-12-20) | Menggunakan aksi `saveCollectionMatrix` dan `submitCollectionResult` serta validasi server yang sudah ada. Label khusus `Dikecualikan`, `Terkunci`, dan `Tidak Terdaftar` tetap ditampilkan. Tidak mengubah business rules, RBAC, atau skema. |
| T16 | Homepage `/` menjadi satu-satunya tampilan publik transparansi; `/transparansi` memakai redirect permanen ke `/` | Instruksi pengguna redesign homepage (2026-12-20) | Query allowlist publik tidak diubah; navigasi publik tidak lagi menautkan ke rute lama. Tidak mengubah skema, izin data publik, atau kebijakan publikasi transaksi. |
| T17 | Homepage transparansi mempertahankan layout ringan; saldo memakai permukaan netral, total agregat diberi label kumulatif, grafik tetap diberi tahun, dan jumlah transaksi hasil query terbatas tidak ditampilkan sebagai total | Persetujuan polish Unslop homepage (2026-12-20) | Perubahan presentasi/copy saja. Tidak mengubah query, agregasi, batas transaksi, atau keamanan data publik. |
| T18 | Halaman **Pengaturan** menjadi pusat Profil & Keamanan akun dengan pintasan menu lama tetap di bagian bawah; pengguna dapat mengubah nama, email (wajib konfirmasi kata sandi saat ini), dan kata sandi sendiri (verifikasi kata sandi lama). Sesi membaca nama/email terbaru dari database. | Instruksi pengguna (2026-12-21) | Aksi memakai ID dari sesi, bukan form; tidak dapat mengubah peran/status akun; tanpa migrasi dan tanpa invalidasi sesi lintas perangkat. Audit `user.profile_updated` dan `user.password_changed` tanpa data rahasia. |
| T19 | Kepadatan UI: kontrol form desktop dipadatkan (`sm:h-9`), kartu iuran bulanan mobile memakai grid 2×2 lebih ringkas, dan spasi form/detail iuran dirapatkan. | Instruksi pengguna (2026-12-21) | Hanya presentasi/layout; perilaku form, validasi server, RBAC, dan alur iuran tidak berubah; target sentuh mobile tetap 44px. |

Stack wajib lain yang **sudah ditetapkan** dan tidak perlu diputuskan ulang: Next.js App Router, TypeScript strict, Tailwind CSS, Neon PostgreSQL, Drizzle ORM + migrasi, Auth.js, Zod, React Hook Form, shadcn/ui, Recharts, date-fns, Lucide, Vercel, zona waktu `Asia/Jakarta`, nominal Rupiah integer, server components by default.

---

## B. Keputusan bisnis yang sudah disepakati

| ID | Keputusan | Sumber |
|---|---|---|
| B1 | Satu RT; unit pencatatan adalah rumah/keluarga, bukan individu. | Spec §1, §4; AGENTS §2 |
| B2 | Data minimum rumah: ID otomatis, nomor/kode, nama KK opsional, status aktif/nonaktif, catatan singkat opsional. Tanpa NIK, tanggal lahir, telepon, alamat detail. | Spec §4; AGENTS §2 |
| B3 | Rumah dengan riwayat pembayaran dinonaktifkan, tidak dihapus permanen. | Spec §4; AGENTS §8 |
| B4 | Urutan alur: pilih jenis pungutan → pilih periode → tampilkan rumah → catat pembayaran → Simpan Semua → ajukan. Tidak boleh dibalik. | Spec §6; AGENTS §6 |
| B5 | Satu kewajiban per rumah per periode; satu kewajiban memiliki banyak pembayaran; angsuran adalah record terpisah. | Spec §7, §13; AGENTS §6 |
| B6 | Total dibayar, sisa, dan status pembayaran diturunkan dari catatan pembayaran sah, bukan diedit manual. Status: belum bayar / cicil / lunas. | Spec §7; AGENTS §6 |
| B7 | Simpan Semua: validasi per baris, atomik, idempoten terhadap pengiriman ganda, error per baris, tangani edit basi/konkuren, total dari klien bukan sumber kebenaran. | Spec §6; AGENTS §6 |
| B8 | Riwayat pembayaran tidak dihapus; koreksi tercatat dan diaudit. | Spec §7; AGENTS §6, §8 |
| B9 | Transisi: `draft` → `submitted` → `approved`/`rejected` → `settled`. Data submitted dikunci dari edit petugas. Penolakan wajib memiliki alasan. Data approved tidak diubah senyap. | Spec §8; AGENTS §7 |
| B10 | Transaksi kas dibuat hanya saat settlement yang berwenang, bukan saat submission; settlement idempoten. | AGENTS §7; spec §10, §13 |
| B11 | Bruto, biaya/potongan, dan nilai bersih ditampilkan eksplisit; biaya yang sama dilarang dicatat dua kali sebagai potongan dan pengeluaran. | Spec §9; AGENTS §7 |
| B12 | Upah petugas memiliki alokasi tersendiri dan tidak otomatis dipotong dari hasil pungutan. | Spec §9 "Keputusan awal" |
| B13 | Saldo = pemasukan sah − pengeluaran sah; dilarang edit saldo manual; nominal Rupiah integer. | Spec §10; AGENTS §3, §8 |
| B14 | Transaksi keuangan tidak dihapus permanen; void disertai alasan, pelaku, waktu, dan audit. | Spec §10; AGENTS §8 |
| B15 | Publik hanya melihat data yang ditetapkan untuk publik; dilarang menampilkan tunggakan per rumah, nama KK, data pribadi, catatan internal, dan audit privat. Endpoint publik memakai allowlist bentuk data. | Spec §11; AGENTS §8 |
| B16 | Otorisasi di server, deny by default, cek cakupan resource, larangan eskalasi hak dan self-role-change. | Spec §15; AGENTS §5 |
| B17 | Semua teks antarmuka berbahasa Indonesia; status tidak hanya memakai warna. | AGENTS §11 |
| B18 | Dilarang overpayment sampai aturan overpayment ditetapkan dan disetujui eksplisit. | AGENTS §6 (default pengaman, bukan aturan bisnis baru yang mengarang) |
| B19 | Satu periode dapat memiliki lebih dari satu petugas aktif; penugasan dan pencabutan tercatat/tertelusur. **Digantikan B28 pada Tahap 4.** | Konfirmasi pengguna Tahap 2 (Q1) |
| B20 | Nominal tagihan boleh berbeda per rumah; nominal periode hanya nilai awal dan kewajiban dibuat eksplisit per rumah. | Konfirmasi pengguna Tahap 2 (Q2) |
| B21 | Rumah sasaran dipilih eksplisit; rumah dikecualikan dicatat dengan alasan wajib dan nominal Rp0. | Konfirmasi pengguna Tahap 2 (Q3) |
| B22 | Satu pengajuan gabungan per periode untuk seluruh petugas aktif; pengajuan pertama mengunci seluruh periode dan hanya ada satu pemeriksaan. Pengajuan ulang setelah `rejected` memakai catatan yang sama dan diaudit. | Konfirmasi pengguna Tahap 3 (Q10) |
| B23 | Persetujuan tunggal boleh dilakukan oleh `KETUA_RT`, `BENDAHARA`, atau `SUPER_ADMIN`; pengaju tidak boleh menyetujui atau menolak pengajuannya sendiri. Penolakan wajib beralasan. | Konfirmasi pengguna Tahap 3 (Q5) |
| B24 | Status periode `draft → active → closed`. Hanya periode `active` yang menerima pembayaran; `draft` belum dapat diproses dan `closed` terkunci. Periode aktif hanya dapat ditutup bila tidak ada pengajuan `submitted`/`rejected` dan tidak ada pembayaran sah yang belum berstatus pengajuan `approved`/`settled`. | Konfirmasi pengguna Tahap 3 (Q11) |
| B25 | Petugas aktif yang ditugaskan pada periode dapat membatalkan (void) pembayaran dengan alasan wajib; catatan lama tetap tersimpan, penggantian dibuat sebagai catatan pembayaran baru, dan semuanya diaudit. | Konfirmasi pengguna Tahap 3 |
| B26 | Kewajiban `included` bernominal Rp0 berstatus turunan **Lunas** dan tidak dapat menerima pembayaran; status **Dikecualikan** hanya untuk kewajiban `exempt`. Label status: Belum Bayar, Belum Lunas, Lunas, Dikecualikan. | Konfirmasi pengguna Tahap 3 |
| B27 | Manajemen pengguna hanya untuk `SUPER_ADMIN`. Akun nonaktif kehilangan akses termasuk sesi lama; aktor tidak dapat mengubah peran atau menonaktifkan akunnya sendiri; Super Admin aktif terakhir dilindungi; akun tidak dihapus permanen; sandi di-hash bcrypt dan tidak pernah masuk audit. | Instruksi pengguna Tahap 3 |
| B28 | **Satu periode hanya memiliki paling banyak satu petugas aktif.** Menggantikan petugas dilakukan dengan mencabut penugasan aktif terlebih dahulu lalu menugaskan pengganti; riwayat penugasan tetap tersimpan. Ditegakkan juga dengan indeks unik parsial di database. | Konfirmasi pengguna Tahap 4 ("Ubah menjadi satu petugas") |
| B29 | **Biaya operasional pungutan** tidak dipotong dari nominal penyelesaian. Pemasukan pungutan bruto dicatat ke kas; biaya operasional dicatat sebagai transaksi pengeluaran terpisah agar tidak terjadi double count. | Konfirmasi pengguna Tahap 4 (Q4) |
| B30 | Pengeluaran kas dicatat langsung oleh `BENDAHARA` atau `SUPER_ADMIN` tanpa antrean persetujuan; `KETUA_RT` hanya memantau. | Konfirmasi pengguna Tahap 4 |
| B31 | Penyelesaian (`approved` → `settled`) adalah aksi terpisah setelah persetujuan, boleh dilakukan `KETUA_RT`, `BENDAHARA`, atau `SUPER_ADMIN` (`finance:settle`). Satu transaksi database membuat pemasukan kas bruto secara idempoten dan mengubah status menjadi `settled`; nominal dihitung ulang server dari pembayaran sah dan harus > 0. Tetap boleh dilakukan meskipun periode sudah `closed` selama pengajuan `approved`. | Konfirmasi pengguna Tahap 4 |
| B32 | Publikasi transaksi bersifat **opt-in** (bawaan privat); `BENDAHARA`/`SUPER_ADMIN` menandai transaksi publik. Bentuk data publik hanya allowlist: tanggal, jenis, kategori, nominal, keterangan umum. Transaksi tidak publik atau dibatalkan tidak pernah diambil; bukti hanya dapat diakses publik bila transaksinya publik dan belum dibatalkan. | Konfirmasi pengguna Tahap 4 (Q6) |
| B33 | Kategori kas adalah daftar bawaan tetap: `pungutan_rt` (khusus sistem dari penyelesaian), `pemasukan_lain`, `pengeluaran_operasional`, `pengeluaran_kegiatan_rt`. Tidak ada kategori buatan pengguna. | Konfirmasi pengguna Tahap 4 |
| B34 | Bukti transaksi diunggah opsional ke Neon Object Storage dalam bucket privat `kasrt-bukti`; berkas dialirkan lewat server dengan pemeriksaan izin (`finance:view`) atau status publik transaksi. Tipe yang diizinkan JPEG/PNG/WebP/PDF maks. 5 MB dideteksi dari magic bytes. Menandai transaksi ber-bukti sebagai publik wajib konfirmasi eksplisit (`konfirmasiBukti=ya`); server menolak tanpa konfirmasi. | Konfirmasi pengguna Tahap 4 |
| B35 | Koreksi pemasukan penyelesaian bersifat atomik: pemasukan lama di-void beralasan dan pemasukan pengganti tertaut dibuat dalam satu transaksi; pengajuan tetap `settled`; nominal dihitung ulang server dan `settlement.amount` diperbarui; pengganti mewarisi status publik lama; audit `settlement.corrected`, `transaction.voided`, `transaction.created`. | Konfirmasi pengguna Tahap 4 |
| B36 | Koreksi transaksi manual memakai void beralasan + transaksi pengganti tertaut dalam satu transaksi; catatan lama tetap; pengganti dimulai privat (opt-in publik ulang) dan kategorinya harus sesuai jenis transaksi lama; audit `transaction.corrected` plus void/created. | Konfirmasi pengguna Tahap 4 |
| B37 | Matriks izin keuangan: `finance:view` (lihat keuangan internal) untuk `KETUA_RT`, `BENDAHARA`, `SUPER_ADMIN`; `finance:manage` (catat pemasukan/pengeluaran, void/koreksi manual, tandai publik, unggah bukti) untuk `BENDAHARA`, `SUPER_ADMIN`; `finance:settle` (penyelesaian dan koreksi penyelesaian) untuk `KETUA_RT`, `BENDAHARA`, `SUPER_ADMIN`; `PETUGAS_PUNGUTAN` tidak memiliki akses keuangan internal; rute publik hanya baca. | Konfirmasi pengguna Tahap 4 |
| B39 | Manajemen Data `/dashboard/manajemen-data` memiliki tiga bagian (Ekspor, Impor, Template) dan tujuh jenis ekspor `.xlsx` dengan allowlist kolom. Ekspor memakai izin yang sudah ada: `rumah_tangga` → `households:view` (catatan internal hanya dengan `households:manage`), `iuran_bulanan`/`kewajiban_iuran` → `collections:configure`, `pembayaran`/`laporan_keuangan`/`buku_kas` → `finance:view`, `pengajuan` → `submissions:review`. Tidak ada permission enum baru. | Instruksi pengguna Manajemen Data | 
| B40 | Impor Excel hanya untuk dua jenis: data rumah tangga (`households:manage`) dan data iuran bulanan baru (`collections:configure`). Impor dilarang untuk pembayaran, pengajuan, settlement, Buku Kas, laporan keuangan, saldo, atau transaksi keuangan lain. `PETUGAS_PUNGUTAN` tidak otomatis mendapat ekspor/impor keuangan dan tidak dapat mengimpor. | Instruksi pengguna Manajemen Data |
| B41 | Alur impor wajib: pilih jenis → unduh template → unggah `.xlsx` → validasi server → pratinjau → konfirmasi eksplisit → simpan transaksi atomik → laporan hasil. Pratinjau tidak menulis database; konfirmasi mengikat aktor + jenis + hash berkas + masa berlaku 30 menit dan memvalidasi ulang seluruh baris dari awal. | Instruksi pengguna Manajemen Data |
| B42 | Bila ada baris bermasalah, pengguna memilih batalkan seluruh impor atau lanjut hanya baris valid; tanpa konfirmasi parsial eksplisit server menolak. Duplikat dalam berkas/database ditandai dan dilewati; tidak ada auto-update atau auto-delete data lama. | Instruksi pengguna Manajemen Data |
| B43 | Impor iuran bulanan hanya membuat iuran baru yang seluruh rentang bulannya setelah bulan berjalan `Asia/Jakarta`; tidak mengubah periode berjalan. Baris valid membuat jenis iuran bulanan aktif + periode bulanan aktif + penugasan petugas + kewajiban seluruh rumah aktif; petugas dicari dari nama/email aktif `PETUGAS_PUNGUTAN` (nama ambigu wajib email); pengaturan petugas default global tidak ditimpa. | Instruksi pengguna Manajemen Data |
| B44 | Batas impor: `.xlsx` maks 2 MB, maks 1.000 baris data, maks 60 bulan per baris, maks 240 total periode per impor. Ditolak: ekstensi lain, berkas kosong/rusak, formula pada data, makro VBA, sheet/kolom tidak sesuai, kolom tambahan, tipe tidak valid. Nama berkas dibersihkan dan tidak pernah dipakai sebagai path; berkas tidak disimpan permanen. | Instruksi pengguna Manajemen Data |
| B45 | Audit baru memakai tabel `audit_logs` yang ada: `data_export.downloaded` untuk ekspor dan `data_import.completed` untuk impor (plus `monthly_collection.created` dengan `source: excel_import` untuk iuran yang dibuat lewat impor). | Instruksi pengguna Manajemen Data |
| B46 | Manajemen Data tidak memerlukan migrasi database baru; memakai tabel, FK, check, dan unique constraint yang ada (`households_kode_unique`, unique kewajiban per rumah/periode, unique periode per jenis/nama). Impor diserialisasi dengan `pg_advisory_xact_lock`; belum ada unique constraint database untuk `collection_types.nama`, sehingga balapan dengan pembuatan iuran manual di luar jalur impor masih mungkin dan dicatat sebagai risiko residual. | Instruksi pengguna Manajemen Data |

---

## B38. Redesign iuran bulanan — implementasi aktif

- Iuran adalah data induk; periode bulanan dibuat otomatis dalam satu transaksi.
- Semua rumah aktif menjadi target pada saat pembuatan iuran.
- Rumah baru atau rumah yang diaktifkan kembali mendapat kewajiban pada periode aktif yang memenuhi bulan berjalan/periode berikutnya dan belum terkunci.
- Satu petugas berlaku untuk seluruh periode iuran; pergantian mencabut assignment lama pada periode yang masih dapat diubah dan menyimpan riwayat.
- Pembayaran hanya penuh: nominal berasal dari kewajiban pada database, bukan request klien; satu pembayaran sah aktif per kewajiban.
- Angsuran/partial payment dihapus dari workflow aktif. Void beralasan tetap tersedia untuk koreksi dan audit.
- Pengecualian wajib alasan dan tidak dihitung sebagai pembayaran.
- Pengajuan tetap per periode; settlement dan Buku Kas Tahap 4 tetap dipertahankan.

## Manajemen Data — Ekspor & Impor Excel (2026-12-20)

- Implementasi nyata memakai `exceljs@4.4.0` untuk membaca dan menulis `.xlsx`, tanpa library Excel kedua.
- Ekspor: tujuh jenis (rumah tangga, iuran bulanan, kewajiban iuran, riwayat pembayaran, riwayat pengajuan & persetujuan, laporan pemasukan & pengeluaran, ringkasan Buku Kas), query terpisah per jenis, allowlist kolom, filter tanggal/tahun/bulan sesuai jenis, format Rupiah/`Asia/Jakarta`, dan audit unduhan. Kolom catatan internal rumah disaring berdasarkan `households:manage`.
- Impor: hanya rumah tangga dan iuran bulanan. Parser menolak ekstensi/signature/makro/formula/ukuran/baris/sheet/kolom yang tidak sesuai; validator memeriksa tipe sel, integer Rupiah positif, format `YYYY-MM`, batas bulan, duplikat dalam berkas dan database, serta petugas aktif. Pratinjau mengembalikan ringkasan dan detail baris tanpa menulis database. Konfirmasi memverifikasi token HMAC lalu memvalidasi ulang di dalam transaksi database dan menyimpan hanya baris valid secara atomik.
- Impor iuran bulanan meniru `createMonthlyCollection` (jenis iuran bulanan, periode dari `monthlyPeriodDates`, penugasan, kewajiban seluruh rumah aktif) tetapi tidak menimpa `application_settings.default_collection_collector_id`.
- Respons file memakai `Content-Type` `.xlsx`, `Content-Disposition` aman, `Cache-Control: private, no-store`, dan `X-Content-Type-Options: nosniff`.
- Tidak ada perubahan skema atau migrasi. Keputusan terbuka Q7, Q8, T3 tidak berubah.

## C. Pertanyaan bisnis yang belum diputuskan

### Q1 — Jumlah petugas per periode pungutan

- **Pertanyaan:** apakah satu periode hanya boleh memiliki satu petugas, atau dapat dikerjakan beberapa petugas?
- **Sumber:** Spec §17.1; AGENTS §14.1.
- **Opsi di spesifikasi:** satu petugas, atau beberapa petugas. Tidak ada opsi yang dipilih.
- **Dampak:** deskripsi penugasan, cakupan data yang boleh dilihat petugas, dan granularity pengajuan (lihat Q10).
- **Keputusan awal:** satu periode dapat memiliki beberapa petugas.
- **Sumber:** konfirmasi pengguna saat perencanaan Tahap 2.
- **Dampak:** penugasan many-to-many dengan pencabutan tertelusur; granularitas pengajuan masih terbuka di Q10.
- **Status:** ✅ Resolved, lalu **digantikan Tahap 4 (B28): satu periode hanya memiliki paling banyak satu petugas aktif**. Penugasan lama tetap tersimpan sebagai riwayat; penggantian dilakukan dengan mencabut lalu menugaskan ulang. Ditegakkan indeks unik parsial pada `collection_assignments (collection_period_id) WHERE revoked_at IS NULL`.

### Q2 — Nominal tagihan

- **Pertanyaan:** apakah nominal sama untuk semua rumah, atau boleh berbeda per rumah?
- **Sumber:** Spec §17.2; AGENTS §14.2. Spec §5 juga menyebut "nominal standar (jika berlaku)".
- **Opsi di spesifikasi:** seragam, atau berbeda per rumah.
- **Dampak:** sumber nilai `household_obligations`, validasi, dan tampilan tabel pemungutan.
- **Keputusan:** nominal boleh berbeda per rumah bila diperlukan. Nominal periode menjadi nilai awal; setiap kewajiban rumah tetap dibuat eksplisit.
- **Sumber:** konfirmasi pengguna saat perencanaan Tahap 2.
- **Dampak:** nominal disimpan pada setiap kewajiban rumah; tidak ada pembuatan massal otomatis.
- **Status:** ✅ Resolved.

### Q3 — Rumah yang tidak ditagih

- **Pertanyaan:** bagaimana menangani rumah kosong, rumah nonaktif, atau rumah yang mendapat pengecualian pada suatu periode?
- **Sumber:** Spec §17.3; AGENTS §14.3. Spec §6 langkah 5 menyebut "seluruh rumah aktif yang termasuk dalam periode itu".
- **Opsi di spesifikasi:** belum dirinci.
- **Dampak:** query daftar rumah sasaran, keberadaan kewajiban, dan perhitungan ringkasan.
- **Keputusan:** rumah aktif dipilih satu per satu untuk periode; rumah nonaktif tidak dapat dipilih untuk kewajiban baru. Rumah yang dikecualikan dicatat eksplisit dengan alasan wajib dan nilai kewajiban Rp0, bukan sebagai tagihan.
- **Sumber:** konfirmasi pengguna bahwa rumah tidak boleh ditambahkan otomatis dan pengecualian harus memiliki alasan.
- **Dampak:** satu catatan status `exempt` per rumah/periode; tanpa record untuk rumah yang tidak dipilih.
- **Status:** ✅ Resolved untuk alur Tahap 2. Penanganan rumah nonaktif setelah periode/pembayaran berjalan tetap mengikuti riwayat yang sudah ada.

### Q4 — Perlakuan akuntansi biaya operasional

- **Pertanyaan:** apakah biaya operasional dipotong langsung dari hasil pungutan sebelum setoran, atau dicatat sebagai pengeluaran setelah uang masuk kas RT?
- **Sumber:** Spec §9, §17.4; AGENTS §7, §14.4.
- **Opsi di spesifikasi:** potongan sebelum setoran, atau pengeluaran terpisah setelah kas masuk.
- **Dampak:** perhitungan nilai bersih, jumlah transaksi kas, dan pelaporan. Pengaman sudah pasti: biaya yang sama tidak boleh dicatat dua kali.
- **Keputusan:** pemasukan pungutan bruto dicatat ke kas saat penyelesaian; biaya operasional dicatat sebagai transaksi pengeluaran terpisah, tidak dipotong dalam penyelesaian (B29).
- **Sumber:** konfirmasi pengguna Tahap 4.
- **Status:** ✅ Resolved.

### Q5 — Peran persetujuan dan persetujuan ganda

- **Pertanyaan:** apakah Ketua RT dan Bendahara sama-sama boleh menyetujui, atau diperlukan peran khusus / persetujuan ganda?
- **Sumber:** Spec §3, §17.5; AGENTS §5, §14.5.
- **Opsi di spesifikasi:** Ketua RT saja, Bendahara saja, keduanya, atau peran khusus; apakah dua persetujuan wajib juga belum diputuskan.
- **Dampak:** konfigurasi izin, state machine, dan field audit.
- **Catatan:** spesifikasi §3 menyatakan hak akses akhir perlu dikonfirmasi sebelum implementasi; AGENTS §5 hanya memberikan **baseline**, bukan daftar final.
- **Keputusan:** persetujuan tahap pengajuan bersifat tunggal dan dapat diberikan oleh `KETUA_RT`, `BENDAHARA`, atau `SUPER_ADMIN`; pengaju tidak dapat menyetujui/menolak pengajuannya sendiri; penolakan wajib beralasan (B23).
- **Sumber:** konfirmasi pengguna Tahap 3.
- **Status:** ✅ Resolved.

### Q6 — Detail transaksi yang dipublikasikan

- **Pertanyaan:** apakah nama kategori dan nominal per transaksi ditampilkan ke publik, atau hanya ringkasan agregat?
- **Sumber:** Spec §11, §17.6; AGENTS §8, §14.6.
- **Opsi di spesifikasi:** ringkasan agregat saja, atau transaksi yang memang ditetapkan publik beserta detailnya.
- **Dampak:** bentuk data allowlist endpoint publik dan desain dashboard/riwayat publik.
- **Keputusan:** ringkasan agregat selalu tampil; transaksi hanya tampil bila ditandai publik (opt-in, bawaan privat) oleh `BENDAHARA`/`SUPER_ADMIN`. Bentuk data publik dibatasi allowlist: tanggal, jenis, kategori, nominal, keterangan umum, serta bukti bila transaksi publik dan sah (B32, B34).
- **Sumber:** konfirmasi pengguna Tahap 4.
- **Status:** ✅ Resolved.

### Q7 — Makna field jenis pungutan

- **Pertanyaan:** bagaimana "nominal standar (jika berlaku)", "aturan periode/frekuensi", dan "ketentuan pembayaran atau angsuran" dipakai secara operasional? Misalnya, apakah frekuensi otomatis membuat periode, dan apakah angsuran memiliki batas jumlah atau jadwal?
- **Sumber:** Spec §5. Tidak ada keputusan eksplisit di `AGENTS.md`.
- **Dampak:** validasi form pengaturan jenis pungutan dan pembuatan periode.
- **Implementasi Tahap 2:** frekuensi dan ketentuan pembayaran disimpan sebagai teks deskriptif; tidak menjadwalkan periode otomatis dan tidak menegakkan aturan angsuran.
- **Status:** ⏳ Menunggu konfirmasi sebelum fitur otomatis atau validasi angsuran dibuat.

### Q8 — Aturan overpayment

- **Pertanyaan:** apakah pembayaran boleh melebihi sisa tagihan, dan jika boleh, bagaimana perlakuannya?
- **Sumber:** AGENTS §6 melarang kecuali aturan ditetapkan dan disetujui eksplisit; spesifikasi tidak mengaturnya.
- **Dampak:** validasi Simpan Semua dan status lunas.
- **Implementasi Tahap 3:** larangan overpayment B18 diterapkan di server dan klien; nominal melebihi sisa ditolak dengan error per baris.
- **Status:** ⏳ Menunggu konfirmasi bila aturan pelonggaran/persetujuan tambahan diinginkan. **Default saat ini: dilarang** (B18).

### Q9 — Provider autentikasi

- **Pertanyaan:** login memakai kata sandi (credentials) atau penyedia eksternal (OAuth), atau keduanya?
- **Sumber:** Spec §3, §12; AGENTS §3, §10. Kata sandi disebut, tetapi provider tidak ditetapkan.
- **Dampak:** skema user, alur Auth.js, kebijakan hash kata sandi, dan pemulihan akses Super Admin.
- **Keputusan:** ✅ Auth.js v4 Credentials Provider dipakai untuk email/kata sandi (T2).
- **Status:** resolved.

### Q10 — Granularitas pengajuan hasil pungutan

- **Pertanyaan:** jika satu periode dikerjakan banyak petugas, apakah dibuat satu pengajuan per petugas/penugasan atau satu pengajuan gabungan per periode?
- **Sumber:** turunan dari Q1 dan Spec §13 ("Satu pengajuan merangkum hasil pekerjaan petugas pada suatu periode/penugasan").
- **Dampak:** kunci unik pengajuan, idempotensi settlement, dan tampilan daftar pengajuan.
- **Keputusan:** satu pengajuan gabungan per periode; semua petugas aktif yang ditugaskan berbagi hasil periode yang sama; pengajuan pertama mengunci seluruh periode; satu pemeriksaan; pengajuan ulang setelah `rejected` memakai catatan yang sama dan diaudit (B22).
- **Sumber:** konfirmasi pengguna Tahap 3.
- **Status:** ✅ Resolved. Catatan Tahap 4: B28 menggantikan B19 sehingga hanya ada satu petugas aktif per periode; keputusan satu pengajuan gabungan per periode tetap berlaku.

### Q11 — Semantik status periode

- **Pertanyaan:** kapan periode boleh diaktifkan/ditutup, dan apakah periode yang ditutup dapat dibuka kembali?
- **Sumber:** kebutuhan operasional tidak dirinci dalam spesifikasi Tahap 2.
- **Implementasi sementara Tahap 2:** `draft → active → closed`; periode tertutup tidak dapat diubah, tidak ada transisi pembukaan kembali.
- **Dampak:** perubahan workflow periode dan kondisi penguncian data sebelum Tahap 3.
- **Keputusan:** hanya periode `active` yang menerima pembayaran; `draft` belum dapat diproses; `closed` terkunci. Penutupan periode aktif diblokir bila ada pengajuan `submitted`/`rejected`, atau ada pembayaran sah sedangkan pengajuan belum `approved`/`settled` (B24).
- **Sumber:** konfirmasi pengguna Tahap 3.
- **Status:** ✅ Resolved.

---

## D. Konflik dan selisih dokumen

| ID | Selisih | Penjelasan | Tindakan |
|---|---|---|---|
| D1 | Pengguna menyebut "Tahap 0"; spesifikasi hanya memuat Tahap 1–5. | Ini bukan konflik bisnis, melainkan selisih penamaan. Cakupan Tahap 0 telah dikonfirmasi dan diselesaikan. | Tidak ada tindakan tersisa. |
| D2 | AGENTS §2 mencantumkan 10 item MVP; spec §2 mencantumkan 8 item. | AGENTS memisahkan manajemen unit rumah, **Simpan Semua**, serta buku kas dan audit lebih rinci. | Dicatat sebagai perincian, bukan perubahan ruang lingkup. Tidak perlu diubah. |
| D3 | Spec §3: hak akses akhir perlu dikonfirmasi; AGENTS §5: "expected baseline permissions". | Keduanya tidak bertentangan: baseline vs hasil akhir. | Q5 telah dikonfirmasi untuk tahap pengajuan (B23); hak akses kas dan publik ditetapkan Tahap 4 (B37: `finance:view`, `finance:manage`, `finance:settle`). |
| D4 | Spec §6 langkah 5: "seluruh rumah aktif"; spec §17.3 menanyakan rumah kosong/nonaktif/exempt. | Q3 telah dijawab: rumah dipilih eksplisit; pengecualian dicatat dengan alasan dan nominal nol. | Resolved untuk Tahap 2; lihat Q3. |
| D5 | Spec §9: upah tidak dipotong (keputusan awal), tetapi biaya operasional "dapat" dipotong. | Keduanya adalah pos berbeda; tidak saling meniadakan. | Upah dicatat tetap (B12). Q4 resolved Tahap 4: biaya operasional menjadi pengeluaran terpisah (B29). |
| D6 | Status `rejected` disebut dapat diperbaiki dan diajukan ulang, tetapi diagram status linier berakhir di `approved`/`rejected` → `settled`. | Kemampuan koreksi sudah pasti; representasi state-nya belum. | Tahap 3 memakai catatan pengajuan yang sama: `rejected` → `submitted` dengan audit `submission.resubmitted`; koreksi pembayaran melalui void + catatan baru. Tahap 4 menambahkan `approved` → `settled` idempoten dan koreksi penyelesaian tertaut. |

Tidak ada konflik pada stack teknologi: spesifikasi §14 dan AGENTS §3 sejalan. AGENTS hanya menguatkan rekomendasi (misalnya TypeScript strict, Auth.js, RHF, shadcn/ui, Recharts, date-fns, Lucide, Vercel) menjadi stack kesepakatan dan menambahkan aturan integer IDR serta `Asia/Jakarta`.

---

## E. Riwayat keputusan baru

Format pengisian: **tanggal — ID — keputusan — sumber persetujuan ( pengguna/pengurus RT) — dokumen yang diperbarui**.

| Tanggal | ID | Keputusan | Disetujui oleh | Dampak |
|---|---|---|---|---|
| 2026-12-17 | T1 | npm dipakai sebagai package manager; lockfile dibuat pada Tahap 0. | Instruksi pengguna + `AGENTS.md` §3 | `docs/implementation-plan.md`, `package.json`, `package-lock.json` |
| 2026-12-17 | T5 | shadcn/ui Nova/Radix dengan CSS variables dan design token hijau. | Instruksi pengguna untuk Tahap 0 | `components.json`, `src/app/globals.css`, `src/components/ui/` |
| 2026-12-17 | T6 | `pg` + `@vercel/functions` untuk koneksi aplikasi; `DATABASE_URL_UNPOOLED` khusus migrasi. | Instruksi pengguna + rekomendasi resmi Neon | `package.json`, `src/db/index.ts`, `drizzle.config.ts`, `.env.example` |
| 2026-12-17 | T7 | Target Neon org `org-mute-mode-47022657`, project `dry-sun-63815332`, branch `production`, Postgres saja. | Instruksi pengguna | `.neon`, `neon.ts`, `.env.local` |
| 2026-12-18 | T2 | Credentials Provider Auth.js diselesaikan untuk email/kata sandi. | Instruksi pengguna Tahap 1 | `src/features/auth/options.ts`, halaman login, endpoint NextAuth |
| 2026-12-18 | T8/T10 | Secret sesi disiapkan, cookie HTTPS dipilih berdasarkan origin, dan Proxy melindungi `/dashboard`. | Hasil verifikasi Tahap 1 | `.env.local`, `src/features/auth/options.ts`, `src/proxy.ts` |
| 2026-12-18 | Akun awal | Akun Super Admin untuk `khoir@admin.keuangan` dibuat dan diberi role `SUPER_ADMIN`; password hanya disimpan sebagai hash bcrypt. | Instruksi pengguna | Tabel Neon `users` dan `user_roles`; password tidak disimpan di repository. |
| 2026-12-18 | B19 / Q1 | Satu periode dapat memiliki beberapa petugas. | Konfirmasi pengguna untuk Tahap 2 | Skema penugasan many-to-many; Q10 granularitas pengajuan tetap terbuka. |
| 2026-12-18 | B20 / Q2 | Nominal khusus per rumah diperbolehkan bila diperlukan; nominal periode menjadi nilai awal saja. | Konfirmasi pengguna untuk Tahap 2 | Nominal disimpan per kewajiban; tidak ada pembuatan massal otomatis. |
| 2026-12-18 | B21 / Q3 | Rumah dipilih eksplisit; pengecualian dicatat dengan alasan dan nominal Rp0. | Konfirmasi pengguna untuk Tahap 2 | `household_obligations.status = exempt`; rumah nonaktif tidak tersedia untuk kewajiban baru. |
| 2026-12-18 | T11 | Periode memakai status teknis `draft → active → closed`; hanya transisi berurutan yang disediakan. | Implementasi Tahap 2 | Belum ada pembayaran/pengajuan dan semantik operasional penutupan dapat ditinjau sebelum Tahap 3/4. |
| 2026-12-18 | B27 / Tahap 3 | Manajemen pengguna hanya `SUPER_ADMIN`; akun nonaktif kehilangan akses termasuk sesi lama; larangan ubah peran/nonaktifkan diri; perlindungan Super Admin aktif terakhir; tanpa hapus permanen; sandi bcrypt; audit aksi pengguna. | Instruksi pengguna Tahap 3 | `/dashboard/pengguna`, skema audit, layanan pengguna, tes Stage 3. |
| 2026-12-18 | B22 / Q10 | Satu pengajuan gabungan per periode; multi-petugas berbagi hasil yang sama; pengajuan pertama mengunci periode; satu pemeriksaan; pengajuan ulang `rejected` memakai catatan yang sama dan diaudit. | Konfirmasi pengguna Tahap 3 | `collection_submissions` unik per periode; aksi kirim/ajukan ulang; halaman `/dashboard/pengajuan`. |
| 2026-12-18 | B23 / Q5 | Persetujuan tunggal oleh `KETUA_RT`, `BENDAHARA`, atau `SUPER_ADMIN`; pengaju tidak boleh memeriksa pengajuannya sendiri; penolakan wajib beralasan. | Konfirmasi pengguna Tahap 3 | Matriks izin `submissions:review`; aksi setujui/tolak; constraint DB anti-self-review. |
| 2026-12-18 | B24 / Q11 | Hanya periode `active` menerima pembayaran; `draft` belum diproses; `closed` terkunci; penutupan diblokir saat pengajuan `submitted`/`rejected` atau ada pembayaran sah yang belum disetujui. | Konfirmasi pengguna Tahap 3 | Guard `closeCollectionPeriod`, `createHouseholdObligation`, `savePaymentBatch`, `voidPayment`, `submitCollectionResult`. |
| 2026-12-18 | B25 / B26 | Void pembayaran wajib alasan dan mempertahankan catatan; penggantian dicatat sebagai pembayaran baru; kewajiban `included` Rp0 berstatus Lunas; `Dikecualikan` hanya untuk `exempt`. | Konfirmasi pengguna Tahap 3 | `collection_payments` void fields + constraint; `src/features/payments/logic.ts`; audit `payment.voided`. |
| 2026-12-18 | Migrasi Tahap 3 | `0002_tahap3_pembayaran_pengajuan.sql` additive: `audit_logs`, `collection_payment_batches`, `collection_payments`, `collection_submissions` beserta FK/check/index. | Instruksi pengguna Tahap 3 setelah peninjauan migrasi | Diterapkan ke Neon; audit pascamigrasi: 12 tabel publik, journal 3 entri, keempat tabel baru 0 baris. |
| 2026-12-18 | B28 / Q1 | Satu periode hanya memiliki paling banyak satu petugas aktif; penggantian melalui cabut lalu tugaskan ulang; riwayat tersimpan. | Konfirmasi pengguna Tahap 4 | Indeks unik parsial `collection_assignments_one_active_per_period_unique`; guard server dan UI periode; tes penolakan penugasan kedua. |
| 2026-12-18 | B29 / Q4 | Pemasukan pungutan bruto masuk kas; biaya operasional dicatat sebagai pengeluaran terpisah. | Konfirmasi pengguna Tahap 4 | Penyelesaian tidak memotong biaya; halaman pengeluaran dan tes anti-double-count. |
| 2026-12-18 | B30–B37 | Penyelesaian idempoten pasca-`approved` oleh `KETUA_RT`/`BENDAHARA`/`SUPER_ADMIN`; pencatatan pengeluaran oleh `BENDAHARA`/`SUPER_ADMIN`; publikasi transaksi opt-in dengan allowlist; kategori tetap; bukti di Object Storage privat dengan konfirmasi publikasi; koreksi penyelesaian dan transaksi manual atomik; matriks izin `finance:view/manage/settle`. | Konfirmasi pengguna Tahap 4 (termasuk Q6) | Skema `collection_settlements`, `cash_transactions`, `transaction_attachments`; halaman Buku Kas, Pemasukan, Pengeluaran, detail transaksi, Laporan, Transparansi publik; rute `/api/bukti/[attachmentId]`; tes Tahap 4. |
| 2026-12-18 | Migrasi Tahap 4 | `0003_tahap4_buku_kas.sql` additive: `collection_settlements`, `cash_transactions`, `transaction_attachments`, indeks unik aktif per periode, indeks unik settlement aktif per penyelesaian, dan constraint pendukung. | Instruksi pengguna Tahap 4 setelah peninjauan migrasi | Diterapkan ke Neon; 15 tabel publik; tidak ada operasi destruktif. |
| 2026-12-20 | T13 / B39–B46 | Manajemen Data Excel nyata dengan ExcelJS; 7 jenis ekspor berizin peran; impor hanya rumah tangga & iuran bulanan baru pasca-bulan berjalan; alur pratinjau + konfirmasi bertoken HMAC; transaksi atomik; audit; tanpa migrasi. | Instruksi pengguna Manajemen Data | `src/features/data-management/*`, `/dashboard/manajemen-data`, `/api/manajemen-data/*`, `src/components/data-management/*`, tes, dokumentasi. |
| 2026-12-20 | Audit QA C1/H1 | Audit QA menemukan kegagalan multi-periode dan sukses palsu pada `saveCollectionMatrix`; disetujui perbaikan minimal: kunci idempotensi batch per periode (turunan hash deterministik ≤100 karakter), pre-check dan re-check batch aktual sebelum klaim idempoten, error bentrok eksplisit, dan rotasi kunci di UI. | Persetujuan pengguna Tahap 7 | `src/features/payments/actions.ts`, `src/components/payments/collection-matrix.tsx`, `src/tests/stage3-actions.test.ts`; tanpa perubahan skema/migrasi; temuan M1–M5 dan L1–L7 belum diperbaiki. |

| 2026-12-20 | T14 | Redesign UI "Compact Modern Finance Dashboard" dan bugfix: beranda publik memakai ulang komponen transparansi allowlist; login redirect per peran dengan validasi callback internal; `autoEnrollActiveHousehold` memakai `FOR UPDATE OF collection_periods` dan error DB tidak dibocorkan; halaman dashboard dinamis via `connection()`; `todayJakarta(now)` eksplisit; token netral + primer biru/indigo, sidebar ramping/drawer mobile. | Instruksi pengguna redesign & bugfix | `src/app/globals.css`, layout/dashboard/login/beranda, `src/features/auth/session.ts`, `src/features/households/*`, `src/features/finance/logic.ts`, halaman dashboard, komponen tabel/form, tes baru, dokumentasi. Tanpa migrasi/skema baru dan tanpa perubahan data Neon. |

| 2026-12-28 | T15 | Redesign visual "Hijau-warga + krem hangat" yang mobile-first untuk semua permukaan: palet krem hangat + hijau hutan + aksen emas, font Plus Jakarta Sans, sidebar hijau tua, hero card saldo, kartu statistik, bottom nav mobile dengan indikator aktif, kartu transaksi mobile menggantikan tabel lebar, dan komponen bersama `PageHeader`, `StatCard`, `EmptyState`. Tidak ada perubahan logika bisnis, query, auth, atau skema. | Instruksi pengguna (redesign visual, semua permukaan, mobile-first) | `src/app/globals.css`, `src/app/layout.tsx`, komponen UI & layout, dashboard, publik, login, pemungutan, buku kas, pengajuan, rumah, iuran. | (Q1 digantikan B28; Q4 dan Q6 diputuskan Tahap 4). Q7, Q8, dan T3 tetap terbuka sesuai fase terkait; Q8 tetap memakai larangan overpayment sebagai default. Q7 tetap menghambat otomasi frekuensi atau validasi angsuran; T3 tetap menjadi prasyarat operasional sebelum rilis produksi.

**Catatan penyelesaian (2026-12-17):** setelah pengguna login ke akun pemilik project, akses ADMIN terverifikasi. Karena `neon init -y ...` berulang kali terinterrupt oleh restart server, project di-link dengan `neon link`, konfigurasi dibuat dengan `neon config init --services postgres --install`, lalu `neon deploy` dijalankan. Deploy tidak mengubah infrastruktur dan menarik 5 variabel ke `.env.local`. Koneksi `SELECT 1` berhasil lewat CLI dan aplikasi. Tidak ada tabel bisnis atau data dummy yang dibuat.

---

## F. Cara mencatat keputusan baru

1. Tulis keputusan di bagian **E** dengan tanggal dan sumber persetujuan.
2. Pindahkan pertanyaan terkait dari bagian **C** ke bagian **B** dengan ID baru (`B19`, `B20`, …) atau perbarui entri Existing.
3. Tambahkan/sesuaikan aturan di `docs/business-rules.md`.
4. Perbarui checklist dan peta pemblokiran di `docs/implementation-plan.md`.
5. Jangan menghapus riwayat keputusan lama; catat pembatalan/perubahan sebagai entri baru.

---

## G. Catatan Operasional Data Production

- **2026-12-21 - Reset data operasional pasca-deploy (disetujui pengguna):** data production yang salah dikosongkan lewat `scripts/reset-data.mjs --apply` (satu transaksi, `TRUNCATE ... RESTART IDENTITY`) pada `neondb/public`. Tabel dikosongkan: `households`, `collection_types`, `collection_periods`, `collection_assignments`, `household_obligations`, `collection_payment_batches`, `collection_payments`, `collection_submissions`, `collection_settlements`, `cash_transactions`, `transaction_attachments`, `audit_logs`. Dipertahankan: `users` (4), `roles` (4), `user_roles` (4), `application_settings` (1). Backup SQL data terhapus disimpan lokal di `backup/kasrt-data-2026-12-21T06-28-52-715Z.sql` (di-ignore git). Script mendukung mode pratinjau tanpa `--apply`.
