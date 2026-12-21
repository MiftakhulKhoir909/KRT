# Perencanaan Web App KasRT

**Status:** Dokumen perencanaan awal  
**Nama produk:** KasRT  
**Tujuan:** Membantu pengurus RT mencatat pungutan warga, mengelola pemasukan dan pengeluaran, serta menyediakan transparansi keuangan kepada masyarakat.

---

## 1. Gambaran umum

KasRT adalah aplikasi pengelolaan keuangan untuk satu RT. Aplikasi mencatat pungutan warga berdasarkan rumah, memfasilitasi pencatatan pembayaran oleh petugas, menyediakan proses pemeriksaan oleh pengurus, dan menampilkan ringkasan keuangan RT kepada publik.

Prinsip utama:
- Pencatatan keuangan harus transparan dan dapat ditelusuri.
- Data warga dibuat sesederhana mungkin, dengan rumah sebagai unit pencatatan.
- Petugas dapat mencatat banyak pembayaran sekaligus.
- Hasil pungutan belum dianggap final sebelum diperiksa dan disetujui pengurus.
- Saldo kas dihitung dari transaksi yang sah, bukan diubah secara manual.

## 2. Ruang lingkup MVP

Versi pertama berfokus pada:
1. Autentikasi dan hak akses pengguna.
2. Pengelolaan data rumah.
3. Pengaturan jenis pungutan dan periode pungutan.
4. Pencatatan pembayaran dan angsuran oleh petugas.
5. Pengajuan, pemeriksaan, dan persetujuan hasil pungutan.
6. Pencatatan pemasukan dan pengeluaran kas RT.
7. Dashboard publik untuk transparansi keuangan.
8. Riwayat aktivitas penting dan audit.

Di luar cakupan awal:
- Pembayaran otomatis melalui payment gateway.
- Integrasi langsung dengan rekening bank.
- Pengelolaan banyak RT dalam satu sistem.
- Aplikasi mobile native.

## 3. Jenis pengguna dan hak akses

| Peran | Hak akses utama |
|---|---|
| Super Admin | Akses penuh aplikasi, termasuk pengelolaan pengguna, pengurus, rumah, konfigurasi, dan pemulihan akses. |
| Ketua RT | Mengelola data rumah dan pungutan, meninjau serta menyetujui laporan, memantau keuangan. |
| Bendahara | Mengelola pungutan dan transaksi keuangan, meninjau laporan, menyetujui sesuai kebijakan RT. |
| Petugas pungutan | Melihat pungutan yang ditugaskan/tersedia, mencatat pembayaran, menyimpan perubahan sekaligus, dan mengajukan hasil pungutan. |
| Publik | Melihat ringkasan saldo dan laporan keuangan yang memang ditetapkan untuk publik. |

Hak akses akhir perlu dikonfirmasi sebelum implementasi. Akses persetujuan sebaiknya dibatasi pada pengurus yang ditunjuk.

## 4. Data rumah dan warga

Unit pencatatan adalah **rumah/keluarga**, bukan setiap individu.

Data minimum yang disarankan:
- ID rumah (otomatis).
- Nomor atau kode rumah.
- Nama kepala keluarga (opsional).
- Status aktif/nonaktif.
- Catatan singkat (opsional, dibatasi).

Tidak perlu meminta alamat detail apabila penomoran rumah di lingkungan belum baku. Hindari menyimpan NIK, tanggal lahir, nomor telepon, atau data pribadi lain jika tidak benar-benar diperlukan.

### Pengelolaan data rumah
- Super Admin dapat menambah, mengubah, dan menonaktifkan data rumah.
- Ketua RT dapat menambah, mengubah, dan menonaktifkan data rumah.
- Bendahara dapat melihat data rumah untuk kebutuhan pungutan.
- Petugas dapat melihat daftar rumah dan mencatat pembayaran, tanpa mengubah data induk rumah.

Rumah yang sudah memiliki riwayat pembayaran sebaiknya dinonaktifkan, bukan dihapus permanen.

## 5. Pengelolaan jenis pungutan

Pengurus (Ketua RT/Bendahara sesuai hak akses) dapat membuat dan mengatur jenis pungutan, misalnya:
- Jimpitan.
- Keamanan.
- Kebersihan.
- Iuran atau pungutan khusus.

Informasi jenis pungutan:
- Nama pungutan.
- Deskripsi.
- Nominal standar (jika berlaku).
- Aturan periode/frekuensi.
- Status aktif/nonaktif.
- Ketentuan pembayaran atau angsuran.

### Periode pungutan
Setiap jenis pungutan dapat memiliki beberapa periode. Contohnya:
- Jimpitan — Desember 2026.
- Jimpitan — Januari 2027.
- Keamanan — Semester I 2027.

Satu periode dapat memiliki petugas yang ditugaskan dan daftar rumah yang menjadi sasaran pungutan.

## 6. Alur kerja petugas pungutan

Alur utama yang disepakati:

1. Petugas login dan membuka dashboard petugas.
2. Petugas memilih **jenis pungutan** terlebih dahulu.
3. Sistem menampilkan periode-periode yang tersedia untuk jenis pungutan tersebut.
4. Petugas memilih periode yang akan dikerjakan.
5. Sistem menampilkan tabel seluruh rumah aktif yang termasuk dalam periode itu.
6. Petugas mencatat pembayaran, termasuk pembayaran sebagian/angsuran.
7. Petugas dapat mengubah banyak baris dan menekan **Simpan Semua** satu kali.
8. Setelah pencatatan selesai, petugas mengajukan hasil pungutan kepada pengurus.
9. Data yang telah diajukan tidak dapat diubah langsung oleh petugas selama proses pemeriksaan.

### Gambaran tabel pemungutan

Kolom yang disarankan:

| Kolom | Keterangan |
|---|---|
| Nomor rumah | Kode/nomor rumah |
| Nama kepala keluarga | Opsional |
| Tagihan | Nominal kewajiban pada periode tersebut |
| Total dibayar | Akumulasi pembayaran sebelumnya |
| Sisa tagihan | Tagihan dikurangi total pembayaran |
| Pembayaran saat ini | Nominal yang baru diterima pada sesi pencatatan |
| Status | Belum bayar, cicil, atau lunas |

Tabel juga sebaiknya menyediakan:
- Pencarian berdasarkan nomor rumah/nama.
- Filter status pembayaran.
- Ringkasan jumlah rumah, rumah lunas, rumah mencicil, dan belum membayar.
- Total pembayaran yang dicatat pada sesi tersebut.
- Penanda perubahan yang belum disimpan.

### Simpan sekaligus
Saat petugas menekan **Simpan Semua**, seluruh perubahan dikirim dan divalidasi sebagai satu proses. Jika ada kesalahan validasi, sistem memberi tahu baris yang perlu diperbaiki. Penyimpanan harus aman dari pengiriman ganda dan konflik perubahan.

## 7. Pembayaran dan angsuran

- Satu rumah dapat membayar lebih dari satu kali dalam satu periode.
- Setiap cicilan disimpan sebagai catatan pembayaran tersendiri agar riwayatnya jelas.
- Total dibayar merupakan jumlah seluruh pembayaran yang sah.
- Sisa tagihan dihitung otomatis.
- Status pembayaran ditentukan otomatis:
  - Belum bayar: belum ada pembayaran.
  - Cicil: sudah membayar tetapi belum lunas.
  - Lunas: total pembayaran sudah memenuhi tagihan.
- Koreksi pembayaran harus melalui mekanisme pembatalan/koreksi yang tercatat, bukan menghapus riwayat.

## 8. Pemeriksaan dan pengesahan hasil pungutan

Status proses yang disarankan:

`draft` → `submitted` → `approved` atau `rejected` → `settled`

Penjelasan:
- **Draft:** petugas masih mencatat dan menyimpan data.
- **Submitted:** petugas mengajukan hasil untuk diperiksa; data dibekukan sementara.
- **Rejected:** pengurus mengembalikan laporan dengan alasan; petugas dapat memperbaiki dan mengajukan ulang.
- **Approved:** pengurus menyetujui hasil pencatatan.
- **Settled:** penyelesaian uang dan pencatatan kas telah dilakukan.

Pengurus perlu melihat:
- Total tagihan.
- Total pembayaran yang tercatat.
- Jumlah rumah lunas, mencicil, dan belum membayar.
- Rincian pembayaran per rumah.
- Catatan petugas.
- Rincian biaya/potongan jika ada.
- Nilai bersih yang akan masuk ke kas.

Setiap persetujuan, penolakan, dan perubahan harus memiliki jejak audit.

## 9. Upah dan biaya operasional

Keputusan awal:
- Upah petugas sudah memiliki alokasi tersendiri, sehingga tidak otomatis dipotong dari hasil pungutan.
- Biaya operasional dapat dicatat sebagai pengeluaran tersendiri atau dipotong langsung dari hasil pungutan.
- Jika biaya operasional dipotong langsung, nominal dan alasannya tetap harus dicatat secara transparan.
- Sistem harus mencegah biaya yang sama dicatat sebagai potongan sekaligus sebagai pengeluaran kedua kali.

Rincian penyelesaian yang disarankan:
- Total pungutan bruto.
- Upah (jika relevan sebagai transaksi dari anggaran upah terpisah).
- Biaya operasional/potongan.
- Jumlah bersih yang diserahkan atau masuk kas RT.
- Bukti atau catatan pendukung (opsional).

Perlakuan akuntansi final—apakah biaya dicatat sebagai pengeluaran kas RT atau sebagai pengurang hasil pungutan sebelum setoran—perlu ditetapkan bersama pengurus agar laporan konsisten.

## 10. Keuangan dan buku kas

Transaksi menjadi sumber kebenaran saldo kas.

Jenis transaksi:
- Pemasukan dari hasil pungutan yang telah disahkan.
- Pemasukan lain.
- Pengeluaran operasional.
- Pengeluaran kegiatan atau kebutuhan RT.
- Koreksi/pembatalan transaksi melalui mekanisme yang diaudit.

Aturan:
- Saldo = total pemasukan sah dikurangi total pengeluaran sah.
- Jangan menyediakan fitur untuk mengubah saldo secara langsung.
- Gunakan nominal rupiah berupa bilangan bulat, bukan floating point.
- Pembayaran dan transaksi terkait harus disimpan secara atomik.
- Transaksi keuangan tidak dihapus permanen; gunakan status batal/void dengan alasan dan pelaku.
- Simpan siapa yang membuat, mengubah, menyetujui, dan membatalkan transaksi.

## 11. Dashboard publik dan privat

### Dashboard publik
Informasi yang dapat ditampilkan:
- Saldo kas RT terkini.
- Total pemasukan dan pengeluaran pada periode tertentu.
- Ringkasan transaksi yang ditetapkan publik.
- Grafik pemasukan dan pengeluaran.
- Laporan bulanan/tahunan.

Jangan tampilkan rincian tunggakan per rumah, nama kepala keluarga, atau informasi pribadi pada halaman publik secara default.

### Dashboard pengurus
- Ringkasan kas.
- Pengelolaan rumah.
- Pengelolaan jenis dan periode pungutan.
- Daftar pengajuan hasil pungutan.
- Pemeriksaan dan persetujuan.
- Pencatatan transaksi dan pengeluaran.
- Laporan dan audit log.

### Dashboard petugas
- Daftar jenis pungutan.
- Daftar periode per jenis pungutan.
- Tabel rumah dan pencatatan pembayaran.
- Ringkasan hasil pungutan.
- Status pengajuan dan riwayat pekerjaan.

## 12. Rancangan halaman utama

1. Login.
2. Dashboard publik.
3. Riwayat keuangan publik.
4. Login/dashboard pengurus.
5. Manajemen pengguna dan peran.
6. Manajemen data rumah.
7. Manajemen jenis pungutan.
8. Manajemen periode pungutan.
9. Dashboard petugas.
10. Halaman pemungutan (pilih jenis → pilih periode → tabel rumah).
11. Halaman pengajuan dan pemeriksaan.
12. Buku kas/transaksi.
13. Laporan.
14. Audit log dan pengaturan aplikasi.

## 13. Rancangan awal basis data

Rancangan entitas awal (nama tabel dapat disesuaikan saat implementasi):

| Tabel | Fungsi |
|---|---|
| `users` | Akun pengguna |
| `roles` / `user_roles` | Peran dan relasi pengguna-peran |
| `households` | Data rumah/keluarga |
| `collection_types` | Jenis pungutan |
| `collection_periods` | Periode untuk suatu jenis pungutan |
| `collection_assignments` | Penugasan petugas pada periode pungutan |
| `household_obligations` | Tagihan setiap rumah pada periode pungutan |
| `collection_payments` | Catatan pembayaran/cicilan per rumah |
| `collection_submissions` | Pengajuan hasil pungutan dan status pemeriksaan |
| `collection_adjustments` | Potongan/biaya terkait penyelesaian pungutan, bila diperlukan |
| `transactions` | Buku kas pemasukan dan pengeluaran |
| `transaction_categories` | Kategori transaksi |
| `audit_logs` | Jejak perubahan dan tindakan penting |
| `app_settings` | Pengaturan aplikasi |

Hubungan penting:
- Satu jenis pungutan memiliki banyak periode.
- Satu periode dapat mencakup banyak rumah dan dapat ditugaskan kepada petugas.
- Satu rumah memiliki satu kewajiban untuk satu periode pungutan, jika memang ditagih pada periode itu.
- Satu kewajiban dapat memiliki banyak pembayaran/cicilan.
- Satu pengajuan merangkum hasil pekerjaan petugas pada suatu periode/penugasan.
- Transaksi kas dibuat setelah proses pengesahan dan penyelesaian sesuai aturan keuangan.

Constraint dan aturan unik perlu dirancang agar tidak ada kewajiban ganda untuk rumah dan periode yang sama, serta tidak ada pembayaran ganda akibat pengiriman ulang.

## 14. Teknologi yang dipilih

Stack yang disepakati:
- **Next.js App Router** — framework aplikasi web.
- **TypeScript** — keamanan tipe.
- **Tailwind CSS** — styling.
- **Neon PostgreSQL** — database.
- **Drizzle ORM** — akses dan migrasi database.

Rekomendasi pendukung:
- Auth.js untuk autentikasi.
- Zod untuk validasi.
- React Hook Form untuk formulir.
- shadcn/ui untuk komponen antarmuka.
- Recharts untuk grafik.
- date-fns untuk pengolahan tanggal.
- Lucide untuk ikon.
- Vercel untuk deployment aplikasi.

## 15. Aturan teknis dan keamanan

- Gunakan zona waktu `Asia/Jakarta` untuk tampilan tanggal dan aturan periode.
- Simpan timestamp dengan tipe yang mendukung zona waktu.
- Gunakan transaksi database untuk penyimpanan pembayaran massal dan pembentukan transaksi kas.
- Validasi hak akses di server, bukan hanya menyembunyikan tombol di antarmuka.
- Batasi data yang dapat dilihat publik.
- Catat aktivitas penting pada audit log.
- Terapkan backup database rutin dan uji pemulihan.
- Gunakan soft delete/nonaktif untuk data induk yang telah memiliki riwayat.
- Cegah perubahan pada periode yang sudah disahkan tanpa proses koreksi resmi.

## 16. Tahapan pengerjaan

### Tahap 1 — Fondasi
- Setup Next.js, TypeScript, Tailwind, Drizzle, dan Neon.
- Rancang skema database dan migrasi.
- Implementasi autentikasi dan role-based access control.

### Tahap 2 — Data dasar
- CRUD pengguna dan peran.
- CRUD data rumah.
- CRUD jenis pungutan.
- CRUD periode pungutan dan penugasan petugas.

### Tahap 3 — Pemungutan
- Dashboard petugas.
- Pemilihan jenis pungutan lalu periode.
- Tabel rumah.
- Pembayaran dan angsuran.
- Simpan sekaligus dengan validasi.

### Tahap 4 — Pemeriksaan dan kas
- Pengajuan hasil pungutan.
- Pemeriksaan, penolakan, dan persetujuan.
- Penyelesaian dan pencatatan pemasukan bersih.
- Pengeluaran dan biaya operasional.
- Buku kas dan audit log.

### Tahap 5 — Transparansi dan rilis
- Dashboard publik.
- Laporan dan grafik.
- Pengujian hak akses, validasi, dan alur keuangan.
- Backup/restore dan deployment.

## 17. Hal yang masih perlu diputuskan

Sebelum skema database dan implementasi final, beberapa aturan bisnis perlu dikonfirmasi:

1. **Penugasan petugas:** apakah satu periode pungutan hanya boleh memiliki satu petugas, atau dapat dikerjakan beberapa petugas?
2. **Nominal tagihan:** apakah nominal selalu sama untuk semua rumah, atau dapat berbeda per rumah?
3. **Rumah yang tidak ditagih:** bagaimana menangani rumah kosong, rumah nonaktif, atau rumah yang mendapat pengecualian?
4. **Biaya operasional:** apakah potongan langsung mengurangi setoran pungutan, atau dicatat sebagai pengeluaran setelah uang masuk kas?
5. **Persetujuan:** apakah Ketua RT dan Bendahara sama-sama boleh menyetujui, atau harus ada satu peran khusus?
6. **Publikasi:** apakah nama kategori dan nominal transaksi ditampilkan ke publik, atau hanya ringkasan agregat?

Keputusan awal yang sudah disepakati tidak perlu diubah kecuali ada kebutuhan baru.

---

## Ringkasan alur utama

**Pengurus membuat jenis pungutan dan periode**  
→ **Petugas memilih jenis pungutan**  
→ **Petugas memilih periode**  
→ **Petugas mencatat pembayaran rumah secara massal**  
→ **Petugas mengajukan hasil**  
→ **Pengurus memeriksa dan menyetujui**  
→ **Hasil bersih dicatat ke buku kas**  
→ **Publik melihat transparansi keuangan.**
