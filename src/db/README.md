# Lapisan database KasRT

Skema memuat fondasi autentikasi/rumah Tahap 1, data dasar pungutan Tahap 2, pembayaran/pengajuan/audit Tahap 3, serta penyelesaian, transaksi kas, dan bukti transaksi Tahap 4. Dashboard transparansi publik membaca bentuk data allowlist terpisah. Fitur Manajemen Data (ekspor/impor Excel) memakai skema yang sama tanpa migrasi tambahan.

## File

- `src/db/index.ts` — klien Drizzle dan `pg.Pool` yang dibuat secara malas.
- `src/db/schema/index.ts` — ekspor seluruh definisi tabel Drizzle.
- `src/db/migrations/` — migration Drizzle yang ditinjau sebelum diterapkan.
- `src/db/schema/households.ts` — rumah/keluarga sebagai unit pencatatan, tanpa data pribadi berlebihan.
- `src/db/schema/collection-types.ts` dan `collection-periods.ts` — jenis pungutan dan periode.
- `src/db/schema/household-obligations.ts` — rumah yang dipilih eksplisit untuk periode, termasuk pengecualian beralasan.
- `src/db/schema/collection-assignments.ts` — riwayat penugasan petugas per periode; satu petugas aktif per periode lewat indeks unik parsial (B28).
- `src/db/schema/collection-payments.ts` — batch idempotensi `Simpan Semua` (`collection_payment_batches`) dan catatan pembayaran/angsuran individual (`collection_payments`) dengan void beralasan tanpa penghapusan.
- `src/db/schema/collection-submissions.ts` — satu pengajuan per periode (`collection_submissions`), status workflow, alasan penolakan, dan constraint anti-self-review.
- `src/db/schema/audit-logs.ts` — jejak audit umum (`audit_logs`) untuk aksi pengguna, pembayaran, pengajuan, periode, transaksi kas, settlement, publikasi, dan bukti.
- `src/db/schema/collection-settlements.ts` — penyelesaian pengajuan (`collection_settlements`), unik per pengajuan, menyimpan nominal bruto dan aktor/waktu penyelesaian.
- `src/db/schema/cash-transactions.ts` — transaksi kas (`cash_transactions`) dengan jenis/kategori tetap, nominal positif, tautan settlement/pengganti, field void beralasan, dan status publik opt-in.
- `src/db/schema/transaction-attachments.ts` — metadata bukti transaksi (`transaction_attachments`) yang merujuk objek privat di Neon Object Storage; tanpa penghapusan permanen.
- `src/db/schema/users.ts` — akun pengguna dan hash kata sandi.
- `src/db/schema/roles.ts` — empat kode peran KasRT.
- `src/db/schema/user-roles.ts` — relasi many-to-many dengan uniqueness pengguna–peran.
- `../../drizzle.config.ts` — konfigurasi Drizzle Kit untuk migrasi.

## Variabel lingkungan

- `DATABASE_URL` — koneksi **pooled** (-pooler), dipakai aplikasi.
- `DATABASE_URL_UNPOOLED` — koneksi **langsung**, dipakai Drizzle Kit untuk migrasi.
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `OBJECT_STORAGE_BUCKET` — kredensial dan bucket Neon Object Storage privat `kasrt-bukti` untuk bukti transaksi; hanya dipakai modul server.

Semuanya tidak boleh ditulis ke dalam kode dan tidak pernah dikirim ke klien.

## Perintah

- `npm run db:check` — menjalankan `SELECT 1` dari CLI.
- `GET /api/health/db` — menjalankan `SELECT 1` melalui aplikasi Next.js.
- `npx drizzle-kit generate` — membuat file migrasi dari skema.
- `npx drizzle-kit migrate` — menerapkan migrasi memakai koneksi langsung. Jalankan hanya setelah memeriksa status database dan migration journal.

## Migrasi

- `0004_iuran_bulanan.sql` adalah migrasi additive yang ditinjau dan diterapkan ke Neon `Keuangan` / branch `production` pada 2026-12-19.
- Migrasi membuat `application_settings`, menambah lima kolom iuran pada `collection_types`, FK nullable petugas default, dua check constraint, unique partial index satu pembayaran aktif per kewajiban, dan dua index pencarian.
- Metadata Drizzle: `meta/_journal.json` memiliki entri 0004 dan `meta/0004_snapshot.json` terhubung ke snapshot 0003.
- Audit pascamigrasi read-only: 16 tabel publik; journal 5 migrasi; 4 user, 4 role, 3 rumah, 1 jenis pungutan/periode/penugasan, serta 0 kewajiban, pembayaran, pengajuan, settlement, transaksi kas, dan lampiran. Ada 3 audit log. Satu Super Admin aktif dan semua role tetap tersedia.
- Jumlah user berbeda dari audit lama (4 saat ini, bukan 1); migration tidak memperbarui atau menghapus akun.
- Pembersihan legacy 2026-12-19 dilakukan dalam satu transaksi setelah preflight ID/FK/dependensi: tepat 1 assignment, 1 period, 1 collection type, dan 3 households dihapus. Kewajiban/pembayaran/pengajuan/settlement/kas/lampiran terkait 0; 3 audit log dipertahankan. Verifikasi pascapembersihan: users/roles/user_roles = 4/4/4; rumah, jenis, periode, assignment, kewajiban, pembayaran, pengajuan, settlement, transaksi kas, dan lampiran = 0.
- Database siap untuk iuran pertama; saat ini belum ada rumah aktif, jadi tambahkan rumah sasaran terlebih dahulu bila kewajiban harus terbentuk saat iuran dibuat.
- Migrasi 0000–0003 tidak diubah.


- `0000_fondasi_auth_rumah.sql` membuat `users`, `roles`, `user_roles`, dan `households`, serta empat role master. Migration Tahap 1 telah tercatat dan tidak dijalankan ulang.
- `0001_tahap2_data_dasar.sql` menambahkan `collection_types`, `collection_periods`, `household_obligations`, dan `collection_assignments` secara additive. Migration ini telah ditinjau dan diterapkan ke branch Neon production setelah audit read-only memastikan empat tabel Tahap 1, empat role, satu akun pengguna, nol rumah, dan belum ada tabel Tahap 2.
- Migration Tahap 2 tidak menghapus atau mengubah baris Tahap 1; tidak mengandung `DROP`, `TRUNCATE`, atau operasi penghapusan data.
- Kewajiban unik per rumah/periode; nama periode unik tanpa membedakan kapitalisasi dalam jenis yang sama; penugasan aktif unik per petugas/periode, dengan riwayat pencabutan tetap disimpan.
- Pengecualian dicatat sebagai status `exempt`, alasan wajib, dan nominal nol. Rumah/petugas tidak ditambahkan otomatis.

### Tahap 3 — pembayaran, pengajuan, dan audit

- `0002_tahap3_pembayaran_pengajuan.sql` bersifat additive dan menambahkan `audit_logs`, `collection_payment_batches`, `collection_payments`, serta `collection_submissions` beserta foreign key, check constraint, dan index. Tidak ada `DROP`, `TRUNCATE`, atau perubahan tabel Tahap 1/2.
- Audit pascamigrasi (2026-12-18, read-only): 12 tabel publik, jurnal Drizzle berisi 3 entri; keempat tabel Tahap 3 masih kosong (0 baris). Tidak ada data dummy yang dimasukkan.
- `collection_payment_batches` memiliki unique `(recorded_by, idempotency_key)` dan `payload_hash` untuk retry idempoten/konflik payload.
- `collection_payments` menyimpan nominal integer positif, batch/obligation/user FK, serta field void (`voided_at`, `voided_by`, `alasan_pembatalan`) dengan check konsistensi; tidak ada operasi hapus di aplikasi.
- `collection_submissions` unik per `collection_period_id`, memiliki check status/state, alasan penolakan tidak kosong, dan check `reviewed_by <> submitted_by`.

### Tahap 4 — buku kas, penyelesaian, bukti, dan transparansi

- `0003_tahap4_buku_kas.sql` bersifat additive dan menambahkan `collection_settlements`, `cash_transactions`, serta `transaction_attachments` beserta foreign key, check constraint, dan index. Tidak ada `DROP`, `TRUNCATE`, atau perubahan destruktif pada tabel Tahap 1–3.
- `collection_assignments` mendapat indeks unik parsial `collection_assignments_one_active_per_period_unique` pada `collection_period_id` untuk baris aktif (`revoked_at IS NULL`) — satu petugas aktif per periode (B28, menggantikan B19).
- `collection_settlements` unik per `submission_id` dan menyimpan nominal bruto (`amount > 0`), `settled_at`, `settled_by`.
- `cash_transactions` memiliki check tipe (`income`/`expense`), kategori bawaan tetap (`pungutan_rt`, `pemasukan_lain`, `pengeluaran_operasional`, `pengeluaran_kegiatan_rt`), konsistensi kategori–tipe, nominal positif, keterangan tidak kosong, konsistensi tautan settlement, larangan menggantikan diri sendiri, serta konsistensi field void. Indeks unik parsial `cash_transactions_active_settlement_unique` mencegah lebih dari satu pemasukan aktif per settlement; `cash_transactions_replaces_unique` mencegah satu transaksi lama digantikan lebih dari sekali; indeks `cash_transactions_public_date_idx` mendukung query publik.
- `transaction_attachments` memiliki check ukuran positif/dibatasi, tipe yang diizinkan, storage key tidak kosong, dan unique `storage_key`. Bukti tidak dihapus permanen; objek yatim dibersihkan hanya bila metadata gagal disimpan.
- Data publik memakai query allowlist terpisah di `src/features/finance/public-queries.ts`; transaksi privat/dibatalkan tidak diambil.
- Audit pascamigrasi: 15 tabel publik; tidak ada data dummy yang dibuat.

### Manajemen Data — ekspor/impor Excel (2026-12-20)

- Tidak ada migrasi baru untuk fitur Manajemen Data; `0000`–`0004` tidak diubah.
- Impor rumah tangga memakai `households` beserta `households_kode_unique`; impor iuran bulanan memakai `collection_types`, `collection_periods`, `collection_assignments`, dan `household_obligations` beserta FK/check/unique yang sudah ada (`collection_periods_type_name_unique`, `household_obligations_household_period_unique`).
- Impor disimpan dalam satu transaksi database dengan `pg_advisory_xact_lock(hashtext('kasrt:data-import'))`; pelanggaran unique dipetakan menjadi konflik tanpa commit sebagian.
- Audit ekspor/impor memakai `audit_logs` yang ada (`data_export.downloaded`, `data_import.completed`, serta `monthly_collection.created` untuk iuran hasil impor).
- Risiko residual: `collection_types.nama` belum memiliki unique constraint database; pengecekan duplikat nama iuran dilakukan aplikasi di dalam transaksi ber-advisory lock, sehingga balapan dengan pembuatan iuran manual di luar jalur impor belum tertutup sepenuhnya di level database.
- Tidak ada data dummy atau perubahan data Neon yang dilakukan untuk pengujian fitur ini.

## Authentication

Autentikasi menggunakan Auth.js v4 Credentials Provider dengan session JWT. Password diverifikasi dan disimpan memakai bcryptjs cost 12. `/dashboard` dilindungi oleh Next.js Proxy pada boundary HTTP dan pemeriksaan sesi/role di Server Layout. Logout menghapus session cookie. Pada setup lokal, satu akun Super Admin dapat dibuat hanya melalui proses server terpisah; password tidak disimpan sebagai plaintext atau disertakan dalam kode.
