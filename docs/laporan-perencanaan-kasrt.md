# LAPORAN PERENCANAAN APLIKASI WEB KasRT

### Sistem Pengelolaan Keuangan dan Transparansi Rukun Tetangga

Disusun oleh:

[Miftakhul Khoir]

[251101027]

[Teknik Informatika]

[Pemrograman Berbasis Objek]

Dosen Pengampu:

[Dwi Purbo Yuwono]

[Bojonegoro], [Desember 2026]

<!-- cover-end -->

## DAFTAR ISI

- BAB I PENDAHULUAN
  - 1.1 Latar Belakang
  - 1.2 Rumusan Masalah
  - 1.3 Tujuan
  - 1.4 Ruang Lingkup
  - 1.5 Sumber dan Metode Penulisan
- BAB II GAMBARAN UMUM SISTEM
  - 2.1 Deskripsi Produk
  - 2.2 Prinsip Perancangan
  - 2.3 Peran Pengguna dan Hak Akses
  - 2.4 Cakupan MVP dan Batasan
  - 2.5 Kebutuhan Fungsional dan Nonfungsional
- BAB III PERANCANGAN SISTEM
  - 3.1 Arsitektur Aplikasi
  - 3.2 Rancangan Basis Data
  - 3.3 Alur Pemungutan dan Pencatatan Pembayaran
  - 3.4 Pengajuan, Pemeriksaan, dan Penyelesaian
  - 3.5 Buku Kas dan Perlakuan Biaya
  - 3.6 Pemisahan Data Privat dan Data Publik
  - 3.7 Manajemen Data: Ekspor dan Impor Excel
  - 3.8 Keamanan dan Privasi
  - 3.9 Rancangan Antarmuka dan Pengalaman Pengguna
- BAB IV TEKNOLOGI DAN RENCANA PELAKSANAAN
  - 4.1 Stack Teknologi
  - 4.2 Struktur Kode
  - 4.3 Tahapan Pengerjaan
  - 4.4 Rencana Pengujian dan Quality Gate
  - 4.5 Keputusan yang Masih Terbuka
- BAB V PENUTUP
  - 5.1 Kesimpulan
  - 5.2 Saran
- LAMPIRAN A — Ringkasan Keputusan Perancangan
- LAMPIRAN B — Daftar Entitas Basis Data
- LAMPIRAN C — Peta Halaman Aplikasi

<!-- pagebreak -->

## BAB I PENDAHULUAN

### 1.1 Latar Belakang

Rukun Tetangga (RT) merupakan unit pemerintahan masyarakat yang paling kecil, tetapi memiliki aktivitas keuangan yang rutin: iuran keamanan, kebersihan, jimpitan, sumbangan kegiatan, hingga pengeluaran untuk perbaikan lingkungan. Pada banyak RT, pencatatan iuran masih dilakukan secara manual menggunakan buku kas, lembar rekap, atau pesan grup percakapan. Cara tersebut mudah dijalankan, tetapi menyimpan beberapa kelemahan mendasar.

Pertama, data pembayaran mudah tercatat ganda atau justru terlewat karena setiap petugas memegang catatan sendiri. Kedua, total yang telah dibayar, sisa tagihan, dan status pembayaran dihitung manual sehingga rawan salah hitung. Ketiga, laporan hasil pemungutan sering baru diperiksa setelah uang berpindah tangan, sehingga koreksi menjadi sulit ditelusuri. Keempat, warga tidak memiliki akses yang mudah terhadap ringkasan keuangan RT, padahal keterbukaan merupakan salah satu faktor penting dalam menjaga kepercayaan.

Aplikasi web KasRT dirancang untuk menjawab kondisi tersebut. KasRT adalah aplikasi pengelolaan keuangan untuk **satu RT**, yang mencakup pencatatan iuran berbasis rumah tangga, proses pengajuan dan pemeriksaan hasil pemungutan, buku kas, laporan internal, serta halaman transparansi keuangan yang dapat diakses publik. Aplikasi tidak menggantikan kebijakan RT, tetapi menyediakan alur kerja dan aturan perhitungan yang konsisten sehingga setiap rupiah dapat ditelusuri asal dan penggunaannya.

Laporan ini menyusun rancangan tersebut secara sistematis, mulai dari latar belakang, ruang lingkup, rancangan alur kerja, rancangan basis data, hingga rencana teknologi dan tahapan pembangunan. Laporan bersifat **perencanaan**, sehingga belum memuat hasil pengujian atau status implementasi.

### 1.2 Rumusan Masalah

Berdasarkan latar belakang di atas, rumusan masalah laporan ini adalah sebagai berikut.

1. Bagaimana merancang alur pencatatan iuran yang tetap sesuai kebiasaan petugas di lapangan, tetapi menghasilkan data yang konsisten dan dapat diperiksa?
2. Bagaimana merancang model data dan aturan integritas agar nominal tagihan, total pembayaran, sisa tagihan, status pembayaran, dan saldo kas selalu dihitung dari sumber yang sah?
3. Bagaimana merancang alur pengajuan, pemeriksaan, persetujuan, dan penyelesaian hasil pemungutan yang menjaga akuntabilitas serta mencegah perubahan data secara senyap?
4. Bagaimana memisahkan data keuangan privat dari data yang boleh dipublikasikan, sehingga transparansi tidak mengorbankan privasi warga?
5. Bagaimana memilih teknologi, struktur kode, dan tahapan pengerjaan yang sesuai untuk membangun aplikasi secara bertahap dan aman?

### 1.3 Tujuan

Tujuan penulisan laporan ini adalah menghasilkan dokumen perencanaan aplikasi KasRT yang dapat dijadikan acuan pembangunan, dengan sasaran sebagai berikut.

1. Menjelaskan gambaran umum produk, prinsip perancangan, serta batas cakupan versi pertama (MVP).
2. Menjabarkan kebutuhan fungsional dan nonfungsional aplikasi.
3. Merancang alur kerja pemungutan, pengajuan, pemeriksaan, penyelesaian, dan pencatatan buku kas.
4. Merancang struktur data beserta relasi dan aturan integritasnya.
5. Menetapkan teknologi, struktur kode, tahapan pengerjaan, dan strategi pengujian.
6. Mendokumentasikan keputusan perancangan yang sudah disepakati serta pertanyaan yang masih terbuka.

### 1.4 Ruang Lingkup

Ruang lingkup versi pertama (MVP) mencakup sepuluh hal berikut.

1. Autentikasi dan hak akses berbasis peran.
2. Pengelolaan data rumah/unit keluarga.
3. Pengelolaan jenis iuran dan periode iuran.
4. Penugasan petugas pada periode.
5. Kewajiban rumah, pembayaran, dan pengecualian.
6. Input pembayaran massal melalui tombol **Simpan Semua**.
7. Pengajuan, pemeriksaan, persetujuan, penolakan, dan penyelesaian hasil pemungutan.
8. Pencatatan pemasukan dan pengeluaran kas RT.
9. Buku kas dan jejak audit.
10. Dashboard publik dan laporan keuangan.

Hal-hal berikut **di luar cakupan** versi pertama: payment gateway, integrasi langsung dengan rekening bank, pengelolaan banyak RT dalam satu sistem, dan aplikasi mobile native. Selain itu, unit pencatatan adalah **rumah/keluarga**, bukan individu. Data warga dibuat sesederhana mungkin; NIK, tanggal lahir, nomor telepon, dan alamat detail tidak diminta kecuali benar-benar diperlukan dan disetujui secara eksplisit.

### 1.5 Sumber dan Metode Penulisan

Laporan ini disusun dengan metode **analisis dokumen perencanaan**. Sumber utama adalah spesifikasi produk KasRT, aturan bisnis yang telah dikonfirmasi, dan catatan keputusan teknis proyek. Dari dokumen tersebut, penulis menyusun ulang rancangan ke dalam format laporan semi-akademik: menetapkan konteks dan rumusan masalah, merangkum kebutuhan, menjabarkan rancangan sistem, lalu menutup dengan rencana pelaksanaan dan pertanyaan terbuka.

Karena laporan ini murni perencanaan, isinya tidak memuat studi lapangan, wawancara, atau pengukuran kinerja. Asumsi yang dipakai adalah: satu RT memiliki satu pengurus, jumlah rumah dalam skala puluhan hingga ratusan, dan petugas pemungutan tidak selalu memiliki latar belakang teknis. Asumsi tersebut memengaruhi pilihan desain yang menekankan kesederhanaan alur, label berbahasa Indonesia, dan pencegahan kesalahan di sisi server.

<!-- pagebreak -->

## BAB II GAMBARAN UMUM SISTEM

### 2.1 Deskripsi Produk

KasRT adalah aplikasi web untuk mengelola keuangan satu Rukun Tetangga. Aplikasi mencatat iuran warga berdasarkan rumah, memfasilitasi petugas dalam mencatat pembayaran, menyediakan proses pemeriksaan oleh pengurus, dan menampilkan ringkasan keuangan RT kepada publik.

Alur besar produk dapat digambarkan sebagai berikut: pengurus menyiapkan jenis iuran dan periodenya, petugas mencatat pembayaran warga, hasil pencatatan diajukan untuk diperiksa, pengurus menyetujui atau menolak, lalu penyelesaian mencatat pemasukan ke buku kas. Setelah itu, ringkasan agregat dan transaksi yang ditandai publik dapat dilihat warga melalui halaman transparansi.

### 2.2 Prinsip Perancangan

Seluruh rancangan diturunkan dari lima prinsip berikut.

1. **Transparan dan dapat ditelusuri.** Setiap perubahan penting—pembayaran, pembatalan, persetujuan, penolakan, penyelesaian—harus memiliki jejak audit yang memuat pelaku, waktu, dan alasan bila relevan.
2. **Data warga sesederhana mungkin.** Rumah/keluarga menjadi unit pencatatan. Aplikasi tidak mengumpulkan data pribadi yang tidak diperlukan.
3. **Petugas dapat bekerja cepat.** Pencatatan dilakukan dalam satu tabel, banyak baris dapat diubah sekaligus, dan seluruh perubahan disimpan melalui satu tombol **Simpan Semua**.
4. **Hasil pungutan belum final sebelum diperiksa.** Data yang telah diajukan dibekukan dari suntingan langsung petugas sampai pengurus menyelesaikan pemeriksaan.
5. **Saldo dihitung, bukan diubah.** Saldo kas merupakan hasil perhitungan dari transaksi sah. Tidak ada fitur untuk mengetik saldo secara manual.

Prinsip tersebut melahirkan aturan turunan yang tegas: nominal uang selalu berupa bilangan bulat Rupiah, total dan sisa tagihan dihitung ulang di server, riwayat tidak dihapus permanen, dan koreksi dilakukan melalui mekanisme pembatalan (void) yang tercatat.

### 2.3 Peran Pengguna dan Hak Akses

Aplikasi mengenal empat peran terautentikasi dan satu akses publik tanpa login.

| Peran | Hak akses utama |
|---|---|
| Super Admin | Akses penuh aplikasi: pengelolaan pengguna dan peran, rumah, konfigurasi, serta pemulihan akses. |
| Ketua RT | Mengelola rumah dan iuran, memeriksa serta menyetujui pengajuan, memantau keuangan. |
| Bendahara | Mengelola iuran dan transaksi keuangan, memeriksa pengajuan, mencatat pemasukan/pengeluaran, dan melakukan penyelesaian. |
| Petugas | Melihat penugasan, mencatat pembayaran, menyimpan perubahan sekaligus, dan mengajukan hasil pungutan. Tidak dapat mengubah data induk rumah. |
| Publik | Melihat ringkasan keuangan dan transaksi yang memang ditetapkan untuk publik, bersifat baca-saja. |

Pemetaan ringkas antara peran dan kelompok fitur yang dapat diakses digambarkan sebagai berikut.

```mermaid
flowchart LR
  SA[Super Admin] --> A1[Pengguna dan peran]
  SA --> A2[Data rumah]
  SA --> A3[Iuran dan periode]
  SA --> A4[Pemeriksaan dan penyelesaian]
  KETUA[Ketua RT] --> A2
  KETUA --> A3
  KETUA --> A4
  BENDAHARA[Bendahara] --> A3
  BENDAHARA --> A4
  BENDAHARA --> A5[Buku kas dan transaksi]
  PETUGAS[Petugas] --> A6[Pemungutan dan pembayaran]
  PETUGAS --> A7[Pengajuan hasil]
  PUBLIK[Publik] --> A8[Transparansi]
```

Hak akses tidak berhenti pada nama peran. Untuk urusan keuangan, izin dipisahkan menjadi tiga tingkat: **melihat** keuangan internal (Ketua RT, Bendahara, Super Admin), **mengelola** transaksi manual dan publikasi (Bendahara, Super Admin), serta **menyelesaikan** pengajuan (Ketua RT, Bendahara, Super Admin). Petugas tidak memiliki akses keuangan internal.

Prinsip otorisasi yang dipakai adalah **deny by default** dan penegakan di server. Menyembunyikan tombol di antarmuka bukan otorisasi. Server juga memeriksa kepemilikan dan cakupan data—misalnya apakah petugas benar-benar ditugaskan pada periode tersebut—bukan hanya nama peran pengguna. Pengguna tidak boleh mengubah peran atau menonaktifkan akunnya sendiri, dan Super Admin aktif terakhir tidak boleh kehilangan akses.

### 2.4 Cakupan MVP dan Batasan

| Kategori | Isi |
|---|---|
| Termasuk MVP | Autentikasi dan peran; data rumah; jenis dan periode iuran; penugasan petugas; kewajiban dan pembayaran; Simpan Semua; pengajuan dan pemeriksaan; penyelesaian dan buku kas; audit; dashboard publik dan laporan. |
| Di luar cakupan | Payment gateway; integrasi rekening bank; multi-RT; aplikasi mobile native. |
| Unit pencatatan | Rumah/keluarga, bukan individu. |
| Data pribadi | Dibatasi pada kode rumah, nama kepala keluarga (opsional), status aktif, dan catatan singkat internal. |
| Skala | Satu RT dengan puluhan hingga ratusan rumah. |

Batasan ini penting agar rancangan tidak melebar. Misalnya, karena tidak ada integrasi bank, pencatatan pembayaran dilakukan manual oleh petugas dan diverifikasi melalui alur pengajuan, bukan melalui mutasi rekening.

### 2.5 Kebutuhan Fungsional dan Nonfungsional

Kebutuhan fungsional utama dirangkum pada tabel berikut.

| Kode | Kebutuhan fungsional |
|---|---|
| F-01 | Pengguna dapat login, logout, dan memperoleh menu sesuai perannya. |
| F-02 | Pengurus dapat menambah, mengubah, dan menonaktifkan data rumah. |
| F-03 | Pengurus dapat membuat jenis iuran beserta periode bulanannya. |
| F-04 | Pengurus dapat menetapkan satu petugas aktif dan daftar rumah sasaran per periode. |
| F-05 | Petugas memilih jenis iuran, lalu periode, lalu mencatat pembayaran pada tabel rumah. |
| F-06 | Petugas dapat menyimpan banyak baris sekaligus melalui Simpan Semua. |
| F-07 | Petugas dapat mengajukan hasil; pengurus dapat menyetujui atau menolak dengan alasan. |
| F-08 | Pengurus dapat menyelesaikan pengajuan sehingga pemasukan tercatat di buku kas. |
| F-09 | Bendahara dapat mencatat pemasukan lain dan pengeluaran, membatalkan transaksi dengan alasan, serta melampirkan bukti. |
| F-10 | Publik dapat melihat saldo, ringkasan, grafik, dan transaksi publik pada halaman transparansi. |
| F-11 | Pengurus dapat mengekspor data ke Excel dan mengimpor data rumah/iuran melalui template resmi. |
| F-12 | Pengurus dapat melihat laporan internal dan riwayat audit. |

Kebutuhan nonfungsional yang menjadi batasan rancangan adalah sebagai berikut.

1. **Keamanan:** validasi input di server, otorisasi setiap pembacaan dan mutasi, perlindungan terhadap IDOR, eskalasi hak akses, SQL injection, XSS, dan CSRF.
2. **Integritas data:** foreign key, unique constraint, check constraint, serta transaksi database untuk operasi multi-catatan.
3. **Konsistensi waktu:** seluruh tanggal dan periode menggunakan zona waktu `Asia/Jakarta`; timestamp disimpan dengan tipe yang mendukung zona waktu.
4. **Keterbacaan:** seluruh teks antarmuka berbahasa Indonesia, status tidak dibedakan hanya dengan warna, dan format Rupiah serta tanggal konsisten.
5. **Responsivitas:** antarmuka dapat dipakai pada desktop, tablet, dan ponsel.
6. **Keterlacakan:** aktivitas penting tercatat pada audit log tanpa memuat kata sandi, token, atau data rahasia.

<!-- pagebreak -->

## BAB III PERANCANGAN SISTEM

### 3.1 Arsitektur Aplikasi

KasRT dirancang sebagai aplikasi web dengan pemisahan tanggung jawab yang jelas antara antarmuka, logika domain, akses data, dan otorisasi. Pendekatan ini dipilih agar aturan bisnis tidak tersebar di komponen tampilan dan agar tidak ada operasi sensitif yang bergantung pada validasi di browser.

| Lapisan | Tanggung jawab |
|---|---|
| Antarmuka (`app`, `components`) | Menampilkan halaman, formulir, tabel, dan grafik; memakai Server Component secara default dan Client Component hanya untuk interaksi yang membutuhkan state. |
| Aksi server dan route handler | Menerima permintaan, memvalidasi input, memeriksa sesi dan izin, lalu memanggil layanan domain. |
| Modul fitur (`features`) | Berisi aturan domain per fitur: rumah, iuran, pembayaran, pengajuan, keuangan, pengguna, dan audit. |
| Akses data (`db`) | Skema Drizzle, koneksi database, dan migrasi. |
| Otorisasi (`server`) | Helper pemeriksaan izin yang dipakai ulang oleh halaman, aksi, dan route handler. |

Alur permintaan yang khas adalah: pengguna mengirim formulir → aksi server memvalidasi dengan skema → helper otorisasi memeriksa izin dan cakupan → layanan domain menjalankan operasi dalam transaksi database → hasil dikembalikan sebagai data yang aman untuk ditampilkan. Angka total, sisa, status, dan saldo tidak pernah diterima dari browser sebagai kebenaran; server selalu menghitung ulang.

Keuntungan rancangan ini adalah permukaan serangan yang lebih kecil (database tidak diakses langsung dari klien), konsistensi aturan (satu tempat untuk validasi), serta kemudahan pengujian karena logika domain terpisah dari tampilan.

### 3.2 Rancangan Basis Data

Basis data dirancang relasional dengan PostgreSQL. Entitas utama dan fungsinya adalah sebagai berikut.

| Entitas | Fungsi |
|---|---|
| `users` | Akun pengguna aplikasi. |
| `roles`, `user_roles` | Daftar peran dan relasi pengguna–peran. |
| `households` | Data rumah/keluarga sebagai unit pencatatan. |
| `collection_types` | Jenis iuran (misalnya keamanan, kebersihan, jimpitan). |
| `collection_periods` | Periode bulanan milik suatu jenis iuran. |
| `collection_assignments` | Penugasan petugas pada periode. |
| `household_obligations` | Kewajiban atau pengecualian setiap rumah pada periode. |
| `collection_payments` | Catatan pembayaran per kewajiban. |
| `collection_submissions` | Pengajuan hasil pemungutan beserta status pemeriksaan. |
| `collection_settlements` | Penyelesaian pengajuan dan nominal yang masuk kas. |
| `cash_transactions` | Buku kas pemasukan dan pengeluaran. |
| `transaction_attachments` | Metadata bukti transaksi. |
| `audit_logs` | Jejak aktivitas penting. |
| `application_settings` | Pengaturan aplikasi. |

Hubungan penting antar-entitas digambarkan pada diagram berikut.

```mermaid
erDiagram
  USERS ||--o{ USER_ROLES : memiliki
  ROLES ||--o{ USER_ROLES : dimiliki
  USERS ||--o{ COLLECTION_PAYMENTS : mencatat
  USERS ||--o{ AUDIT_LOGS : melakukan
  COLLECTION_TYPES ||--o{ COLLECTION_PERIODS : memiliki
  COLLECTION_PERIODS ||--o{ COLLECTION_ASSIGNMENTS : menugaskan
  COLLECTION_PERIODS ||--o{ HOUSEHOLD_OBLIGATIONS : menagih
  HOUSEHOLDS ||--o{ HOUSEHOLD_OBLIGATIONS : menerima
  HOUSEHOLD_OBLIGATIONS ||--o{ COLLECTION_PAYMENTS : dibayar
  COLLECTION_PERIODS ||--o{ COLLECTION_SUBMISSIONS : diajukan
  COLLECTION_SUBMISSIONS ||--o| COLLECTION_SETTLEMENTS : diselesaikan
  COLLECTION_SETTLEMENTS ||--o| CASH_TRANSACTIONS : mencatat
  CASH_TRANSACTIONS ||--o{ TRANSACTION_ATTACHMENTS : memiliki
```

Aturan integritas yang harus dijaga basis data maupun aplikasi adalah:

1. Tidak ada kewajiban ganda untuk kombinasi rumah dan periode yang sama.
2. Pembayaran hanya boleh merujuk pada kewajiban yang valid.
3. Satu kewajiban hanya memiliki paling banyak satu pembayaran sah; koreksi dilakukan dengan void dan catatan pengganti.
4. Penyelesaian pengajuan tidak boleh diproses dua kali dan tidak boleh membuat pemasukan ganda.
5. Nominal Rupiah bernilai positif atau non-negatif sesuai konteksnya.
6. Perubahan status mengikuti transisi yang sah.
7. Seluruh relasi pengguna, penugasan, persetujuan, dan transaksi memiliki integritas referensial.

Operasi yang menyentuh beberapa catatan sekaligus—Simpan Semua, penyelesaian, koreksi transaksi, dan impor Excel—wajib dijalankan dalam satu transaksi database. Invariant yang dapat ditegakkan oleh database lebih diutamakan daripada sekadar pemeriksaan di aplikasi.

### 3.3 Alur Pemungutan dan Pencatatan Pembayaran

#### 3.3.1 Urutan kerja yang tidak boleh dibalik

Alur petugas dirancang mengikuti kebiasaan kerja di lapangan, dengan urutan yang tegas:

1. Petugas login dan membuka dashboard.
2. Petugas memilih **jenis iuran** terlebih dahulu.
3. Sistem menampilkan periode yang tersedia untuk jenis tersebut.
4. Petugas memilih **periode**.
5. Sistem menampilkan tabel rumah yang termasuk dalam periode itu.
6. Petugas mencatat pembayaran.
7. Petugas mengubah beberapa baris sekaligus, lalu menekan **Simpan Semua**.
8. Petugas mengajukan hasil kepada pengurus.
9. Data yang telah diajukan dibekukan selama pemeriksaan.

Jenis iuran tidak boleh dipilih setelah periode, dan periode tidak boleh ditampilkan sebelum jenis dipilih. Urutan ini mencegah petugas mencatat pembayaran pada periode yang salah.

Secara keseluruhan, alur dari penyiapan iuran hingga transparansi publik—termasuk cabang persetujuan dan penolakan—digambarkan pada diagram urutan berikut.

```mermaid
sequenceDiagram
  actor P as Pengurus
  actor T as Petugas
  participant S as Sistem
  actor W as Publik
  P->>S: Membuat jenis iuran, periode, petugas, rumah sasaran
  T->>S: Memilih jenis iuran lalu periode
  S-->>T: Menampilkan matriks rumah x bulan
  T->>S: Mencatat pembayaran penuh dan Simpan Semua
  S->>S: Validasi server, transaksi atomik, hitung total dan status
  T->>S: Mengajukan hasil
  S-->>P: Menampilkan ringkasan untuk diperiksa
  alt Disetujui
    P->>S: Menyetujui pengajuan
    P->>S: Menyelesaikan pengajuan
    S->>S: Membuat pemasukan kas secara idempoten
    W->>S: Membuka halaman transparansi
    S-->>W: Saldo, grafik, dan transaksi publik
  else Ditolak
    P->>S: Menolak dengan alasan
    T->>S: Void beralasan dan catatan pengganti
    T->>S: Mengajukan ulang
  end
```

#### 3.3.2 Tabel pemungutan

Tabel pemungutan menampilkan kolom wajib: nomor rumah, nama kepala keluarga (opsional), tagihan, total dibayar, sisa tagihan, pembayaran saat ini, dan status. Fitur pendukungnya meliputi pencarian berdasarkan nomor rumah atau nama, filter status, ringkasan jumlah rumah, total pembayaran sesi berjalan, serta penanda baris yang belum disimpan.

Status ditampilkan sebagai label teks, bukan hanya warna:

| Status | Makna |
|---|---|
| Belum Bayar | Belum ada pembayaran sah dan tagihan masih penuh. |
| Lunas | Pembayaran sah telah memenuhi tagihan, termasuk kewajiban bernominal Rp0. |
| Dikecualikan | Rumah tidak ditagih pada periode tersebut; bukan tagihan dan tidak dapat menerima pembayaran. |

#### 3.3.3 Simpan Semua

Tombol **Simpan Semua** menyimpan seluruh perubahan sebagai satu kesatuan. Ketentuannya:

- Setiap baris divalidasi di server, bukan hanya di browser.
- Seluruh batch disimpan secara atomik; jika satu baris gagal, tidak ada bagian batch yang tersimpan.
- Pengiriman ganda dicegah dengan kunci idempotensi, sehingga klik dua kali atau percobaan ulang tidak menghasilkan pembayaran ganda.
- Periode dikunci selama penyimpanan agar perubahan bersamaan tidak saling menimpa.
- Kesalahan dikembalikan per baris agar petugas tahu baris mana yang perlu diperbaiki.
- Total yang dikirim browser bukan sumber kebenaran; server menghitung ulang dari data terbaru.

Pembayaran yang melebihi sisa tagihan ditolak sebagai aturan bawaan. Pelonggaran aturan ini hanya boleh dilakukan setelah ada keputusan resmi, karena menyangkut kebenaran nominal dan potensi kelebihan setoran.

#### 3.3.4 Keputusan desain akhir: pembayaran penuh per bulan

Spesifikasi awal membuka kemungkinan pembayaran sebagian atau angsuran. Pada keputusan desain final, mekanisme tersebut **diganti** dengan pembayaran penuh per bulan melalui matriks rumah × bulan. Alasannya adalah kesederhanaan pencocokan dengan iuran bulanan, pengurangan kesalahan hitung, dan kemudahan pemeriksaan oleh pengurus. Konsekuensinya:

- Setiap kewajiban memiliki paling banyak satu pembayaran sah.
- Koreksi dilakukan dengan membatalkan pembayaran lama (void beralasan) dan mencatat pembayaran pengganti, bukan dengan menyunting nominal.
- Pengecualian tetap tersedia per rumah per bulan dengan alasan wajib dan nominal Rp0.

Keputusan ini perlu dinyatakan dalam laporan agar pembaca tidak menganggap rancangan masih mendukung angsuran.

#### 3.3.5 Pendaftaran rumah dan pengecualian

Semua rumah aktif otomatis ditagihkan saat iuran dibuat. Rumah baru atau rumah yang diaktifkan kembali mengikuti periode aktif bulan berjalan serta periode berikutnya yang belum terkunci. Rumah nonaktif tidak dapat dipilih untuk kewajiban baru, dan rumah yang memiliki riwayat tidak dihapus permanen.

Pengecualian dicatat eksplisit per rumah per bulan dengan alasan wajib. Pengecualian bukan tagihan, sehingga tidak menimbulkan tunggakan dan tidak dapat menerima pembayaran.

### 3.4 Pengajuan, Pemeriksaan, dan Penyelesaian

Hasil pemungutan tidak langsung dianggap final. Alur statusnya adalah:

`draft` → `submitted` → `approved` atau `rejected` → `settled`

| Status | Makna |
|---|---|
| `draft` | Petugas masih mencatat dan menyimpan. |
| `submitted` | Hasil diajukan; data dibekukan sementara untuk diperiksa. |
| `rejected` | Pengurus mengembalikan dengan alasan; petugas memperbaiki lalu mengajukan ulang. |
| `approved` | Pengurus menyetujui hasil pencatatan; data terkunci. |
| `settled` | Penyelesaian dilakukan dan pemasukan tercatat di buku kas. |

Aturan utama pada tahap ini:

1. Satu pengajuan gabungan per periode; pengajuan pertama mengunci seluruh periode.
2. Persetujuan dan penolakan hanya oleh Ketua RT, Bendahara, atau Super Admin, dan pengaju tidak boleh memeriksa pengajuannya sendiri.
3. Penolakan wajib disertai alasan.
4. Setelah ditolak, petugas memperbaiki melalui void beralasan dan pembayaran pengganti, lalu mengajukan ulang pada catatan pengajuan yang sama agar riwayatnya utuh.
5. Data yang sudah disetujui atau diselesaikan tidak boleh diubah secara senyap.
6. Setiap transisi dicatat pada audit log.

Tampilan pemeriksaan harus memberi pengurus informasi yang cukup untuk memutuskan: total tagihan, total pembayaran tercatat, jumlah rumah lunas/belum bayar/dikecualikan, rincian per rumah, catatan petugas, serta nilai bruto dan nilai bersih yang akan masuk kas.

Penyelesaian adalah aksi terpisah setelah persetujuan. Dalam satu transaksi database, sistem menghitung ulang total pembayaran sah, membuat pemasukan kas bruto, dan mengubah status menjadi `settled`. Penyelesaian bersifat idempoten: percobaan ulang tidak boleh membuat pemasukan kedua. Koreksi setelah penyelesaian dilakukan dengan membatalkan pemasukan lama dan membuat pemasukan pengganti yang tertaut, dalam satu transaksi.

### 3.5 Buku Kas dan Perlakuan Biaya

Buku kas adalah sumber kebenaran saldo. Saldo dihitung dengan rumus:

**saldo = total pemasukan sah − total pengeluaran sah**

Tidak ada fitur untuk mengubah saldo secara langsung. Kategori transaksi ditetapkan sebagai daftar bawaan: pemasukan dari iuran yang disahkan, pemasukan lain, pengeluaran operasional, dan pengeluaran kegiatan RT. Pemasukan iuran hanya dibuat oleh sistem melalui penyelesaian, tidak dapat dicatat manual.

Transaksi keuangan tidak dihapus permanen. Pembatalan dilakukan melalui mekanisme void dengan alasan, pelaku, waktu, dan audit. Koreksi transaksi manual dilakukan dengan void ditambah transaksi pengganti yang tertaut dalam satu transaksi database. Bukti transaksi bersifat opsional, disimpan pada penyimpanan objek privat, dan hanya dapat diakses melalui server dengan pemeriksaan izin atau status publik.

Perlakuan biaya operasional ditetapkan sebagai berikut: pemasukan iuran dicatat **bruto** saat penyelesaian, sedangkan biaya operasional dicatat sebagai **pengeluaran terpisah**. Biaya yang sama dilarang dicatat dua kali—baik sebagai potongan sekaligus pengeluaran. Upah petugas memiliki alokasi tersendiri dan tidak otomatis dipotong dari hasil iuran. Pemisahan ini menjaga agar laporan kas tetap konsisten dan dapat diaudit.

### 3.6 Pemisahan Data Privat dan Data Publik

Halaman transparansi publik hanya menampilkan informasi yang memang ditetapkan untuk publik:

- saldo kas terkini;
- total pemasukan dan pengeluaran pada periode tertentu;
- grafik pemasukan dan pengeluaran;
- ringkasan bulanan atau tahunan;
- transaksi yang secara eksplisit ditandai publik.

Data berikut tidak boleh tampil secara default: tunggakan per rumah, nama kepala keluarga, nomor rumah, informasi pribadi, catatan internal petugas atau pengurus, dan detail audit privat.

Pemisahan tidak dilakukan dengan menyembunyikan kolom di antarmuka. Query publik menggunakan **allowlist bentuk data** yang terpisah dari query privat: tanggal, jenis, kategori, nominal, keterangan umum, dan tautan bukti bila transaksi publik serta belum dibatalkan. Transaksi privat atau yang telah dibatalkan tidak pernah diambil oleh query publik.

Publikasi transaksi bersifat opt-in dan hanya dapat diubah oleh Bendahara atau Super Admin. Bukti transaksi hanya dapat diakses publik apabila transaksinya publik dan belum dibatalkan; selain itu akses memerlukan sesi dengan izin melihat keuangan.

### 3.7 Manajemen Data: Ekspor dan Impor Excel

Untuk kebutuhan administrasi dan migrasi data awal, aplikasi menyediakan halaman Manajemen Data dengan tiga bagian: Ekspor Data, Impor Data, dan Unduh Template.

**Ekspor** menghasilkan berkas `.xlsx` yang rapi—bukan dump tabel mentah—dengan nama berkas, nama sheet, header, tanggal, dan format Rupiah yang konsisten. Ada tujuh jenis ekspor: data rumah tangga, data iuran bulanan, daftar kewajiban, riwayat pembayaran, riwayat pengajuan dan persetujuan, laporan pemasukan dan pengeluaran, serta ringkasan buku kas. Ekspor mengikuti izin yang sudah ada, memakai allowlist kolom, tidak memuat kata sandi/hash/token/kredensial, dan dicatat pada audit.

**Impor** dibatasi hanya untuk dua jenis data: rumah tangga dan iuran bulanan baru. Impor pembayaran, pengajuan, penyelesaian, transaksi buku kas, laporan, atau saldo **dilarang**, karena data keuangan transaksional harus lahir dari alur aplikasi yang tervalidasi.

Alur impor dirancang berlapis:

1. Pilih jenis data dan unduh template resmi.
2. Unggah berkas `.xlsx`; server memeriksa ekstensi, ukuran, struktur workbook, nama sheet, dan urutan kolom.
3. Server memvalidasi seluruh baris, termasuk tipe sel, nominal, format bulan, dan duplikat di dalam berkas maupun di database.
4. Pratinjau menampilkan jumlah baris valid, baris bermasalah, dan alasannya; belum ada data yang disimpan.
5. Pengguna memilih membatalkan seluruh impor atau mengimpor hanya baris valid.
6. Konfirmasi terikat pada token bertanda tangan yang memuat aktor, jenis, hash berkas, dan masa berlaku; server memvalidasi ulang dari awal.
7. Penyimpanan dilakukan dalam satu transaksi database; tidak ada commit sebagian, dan tidak ada auto-update atau auto-delete data lama.

Batas teknis ditetapkan untuk menjaga keamanan dan performa: berkas maksimal 2 MB, maksimal 1.000 baris data, maksimal 60 bulan per baris iuran, dan maksimal 240 periode per impor. Formula Excel pada data, makro VBA, serta sheet atau kolom tambahan ditolak.

### 3.8 Keamanan dan Privasi

Keamanan diperlakukan sebagai bagian dari rancangan, bukan tambahan di akhir. Kendali yang direncanakan meliputi:

1. **Otorisasi server:** setiap halaman, aksi, dan route handler memeriksa sesi dan izin; deny by default; cakupan data diperiksa, bukan hanya peran.
2. **Validasi input:** seluruh input divalidasi dengan skema di batas server; ID, nominal, total, dan status dari browser tidak dipercaya.
3. **Manajemen rahasia:** kredensial disimpan di environment variable; `.env` tidak pernah di-commit; `.env.example` hanya berisi nama variabel.
4. **Kata sandi:** disimpan sebagai hash dengan algoritma modern; kata sandi asli, hash, dan token tidak pernah masuk audit log.
5. **Pencegahan celah umum:** query parameterized, perlindungan IDOR dan eskalasi hak akses, sanitasi keluaran, serta perlindungan CSRF pada mutasi.
6. **Pembatasan akses:** rate limit pada autentikasi dan endpoint publik yang sensitif; least privilege pada akses database.
7. **Penanganan galat:** pesan galat ramah pengguna tanpa stack trace atau detail internal.
8. **Pemisahan jalur data:** query publik dan privat terpisah; allowlist data publik.

### 3.9 Rancangan Antarmuka dan Pengalaman Pengguna

Antarmuka dirancang untuk pengurus dan petugas yang mungkin bukan pengguna teknis. Prinsipnya:

- Seluruh teks berbahasa Indonesia dengan istilah yang konsisten.
- Navigasi dikelompokkan menurut tugas: data rumah, iuran, pemungutan, pengajuan, buku kas, laporan, pengguna, dan pengaturan.
- Tabel dibuat padat namun tetap terbaca, dengan nominal rata kanan dan format Rupiah.
- Status selalu disertai label teks, tidak hanya warna.
- Formulir memiliki label yang jelas, pesan kesalahan per kolom, dan tombol aksi yang tegas.
- Tersedia kondisi memuat, kosong, berhasil, dan gagal.
- Aksi destruktif atau tidak dapat dibatalkan meminta konfirmasi.
- Tata letak responsif: tabel lebar dapat digulir horizontal dengan kolom rumah tetap terlihat pada layar kecil.

Peta halaman secara ringkas mencakup: login; halaman transparansi publik; dashboard pengurus; manajemen pengguna; data rumah; jenis dan periode iuran; dashboard petugas; halaman pemungutan; pengajuan dan pemeriksaan; buku kas beserta pemasukan dan pengeluaran; laporan; manajemen data; serta pengaturan profil. Rincian peta halaman terdapat pada Lampiran C.

<!-- pagebreak -->

## BAB IV TEKNOLOGI DAN RENCANA PELAKSANAAN

### 4.1 Stack Teknologi

Teknologi dipilih dengan pertimbangan: ekosistem yang matang, dukungan TypeScript, kemudahan deployment, serta kesesuaian dengan kebutuhan aplikasi keuangan yang menuntut validasi ketat.

| Teknologi | Peran | Alasan pemilihan |
|---|---|---|
| Next.js (App Router) | Framework aplikasi web | Mendukung Server Component, server action, dan routing terstruktur dalam satu proyek. |
| TypeScript (strict) | Bahasa pemrograman | Mengurangi kesalahan tipe pada perhitungan dan struktur data keuangan. |
| Tailwind CSS | Styling | Konsistensi tampilan dan pengembangan antarmuka yang cepat. |
| shadcn/ui | Komponen antarmuka | Komponen aksesibel berbasis Radix yang dapat disesuaikan. |
| Neon PostgreSQL | Basis data | PostgreSQL terkelola, mendukung transaksi dan constraint relasional. |
| Drizzle ORM | Akses data dan migrasi | Query bertipe, migrasi berbasis SQL, dan kontrol skema yang jelas. |
| Auth.js | Autentikasi | Integrasi sesi dengan Next.js dan dukungan kredensial. |
| Zod | Validasi | Validasi skema yang dapat dipakai ulang di server. |
| React Hook Form | Formulir | Pengelolaan state formulir yang ringan. |
| Recharts | Grafik | Visualisasi arus kas dan ringkasan keuangan. |
| date-fns | Tanggal | Pengolahan tanggal dengan zona waktu yang eksplisit. |
| Lucide | Ikon | Ikon konsisten dan ringan. |
| ExcelJS | Ekspor/impor Excel | Membaca dan menulis `.xlsx` di server. |
| Vitest | Pengujian | Tes unit dan integrasi yang cepat. |
| Vercel | Deployment | Platform yang selaras dengan Next.js. |

### 4.2 Struktur Kode

Kode disusun berbasis fitur agar perubahan pada satu domain tidak menyebar ke seluruh proyek.

```text
src/
  app/          route, layout, halaman, dan route handler
  components/   komponen UI bersama dan per fitur
  features/     logika domain per fitur (auth, households, collections,
                payments, submissions, finance, users, audit)
  db/           skema Drizzle, koneksi, dan migrasi
  server/       helper otorisasi server-only
  lib/          utilitas bersama (format Rupiah, tanggal, konstanta)
  types/        tipe bersama
  tests/        tes unit dan integrasi
docs/           dokumentasi perencanaan dan keputusan
```

Pemisahan ini menjaga agar aturan seperti perhitungan sisa tagihan, transisi status pengajuan, dan saldo kas berada di modul domain yang dapat diuji, bukan tersebar di komponen tampilan.

### 4.3 Tahapan Pengerjaan

Pembangunan direncanakan bertahap. Setiap tahap hanya dimulai setelah dependensi dan keputusan yang dibutuhkan tersedia.

| Tahap | Fokus | Keluaran utama |
|---|---|---|
| Tahap 0 | Fondasi proyek | Next.js, TypeScript, Tailwind, Drizzle, struktur direktori, environment, quality gate. |
| Tahap 1 | Fondasi data dan autentikasi | Skema awal, migrasi, autentikasi, otorisasi berbasis peran. |
| Tahap 2 | Data dasar | Pengelolaan rumah, jenis iuran, periode, penugasan petugas. |
| Tahap 3 | Pemungutan | Dashboard petugas, matriks pembayaran, Simpan Semua, pengajuan dan pemeriksaan. |
| Tahap 4 | Pemeriksaan dan kas | Penyelesaian, buku kas, pemasukan/pengeluaran, void, bukti, laporan internal. |
| Tahap 5 | Transparansi dan rilis | Halaman publik, pengujian menyeluruh, backup/pemulihan, persiapan deployment. |

Pendekatan bertahap dipilih karena alur keuangan saling bergantung: pencatatan pembayaran tidak dapat diuji tanpa data rumah dan periode, sedangkan buku kas tidak dapat diuji tanpa penyelesaian pengajuan. Membangun semuanya sekaligus akan menyulitkan verifikasi dan meningkatkan risiko kesalahan aturan.

### 4.4 Rencana Pengujian dan Quality Gate

Pengujian direncanakan pada dua tingkat: unit untuk logika domain, dan integrasi untuk aksi server serta interaksi database. Prioritas pengujian mengikuti risiko keuangan dan keamanan:

1. Otorisasi peran dan cakupan data.
2. Constraint rumah dan periode, termasuk larangan kewajiban ganda.
3. Perhitungan tagihan, total pembayaran, sisa, dan status.
4. Atomisitas Simpan Semua dan penanganan kegagalan sebagian.
5. Idempotensi permintaan ganda dan penanganan edit bersamaan.
6. Transisi status pengajuan serta izin setuju/tolak.
7. Idempotensi penyelesaian dan pencegahan pemasukan ganda.
8. Perhitungan saldo kas dan mekanisme void.
9. Pemisahan data publik dan privat.
10. Validasi ekspor/impor Excel, termasuk penolakan impor transaksi keuangan.

Setiap tahap diakhiri dengan quality gate: typecheck, lint, tes yang relevan, dan build produksi bila memungkinkan. Pemeriksaan yang tidak dapat dijalankan harus dilaporkan beserta alasannya, dan hasil tidak boleh diklaim lulus tanpa benar-benar dijalankan.

### 4.5 Keputusan yang Masih Terbuka

Sebagian besar keputusan bisnis sudah ditetapkan, termasuk jumlah petugas per periode, nominal per rumah, penanganan rumah yang tidak ditagih, peran persetujuan, perlakuan biaya operasional, dan detail transaksi publik. Namun beberapa hal masih terbuka dan perlu diputuskan sebelum tahap terkait dimulai.

| Kode | Pertanyaan | Dampak |
|---|---|---|
| Q7 | Apakah field frekuensi dan ketentuan pembayaran pada jenis iuran hanya bersifat deskriptif, atau harus menjadi aturan otomatis? | Menentukan apakah aplikasi perlu membuat periode otomatis dan validasi tambahan. |
| Q8 | Apakah pembayaran melebihi tagihan (overpayment) diizinkan? | Saat ini ditolak sebagai aturan bawaan; pelonggaran memengaruhi perhitungan sisa dan setoran. |
| T3 | Bagaimana jadwal dan masa retensi backup database? | Menentukan prosedur operasional dan rencana pemulihan pada tahap rilis. |

Keputusan yang belum final tidak boleh diisi diam-diam dalam implementasi. Pertanyaan tersebut dicatat, dibahas dengan pengurus atau pemilik produk, lalu hasilnya didokumentasikan sebelum kode ditulis.

<!-- pagebreak -->

## BAB V PENUTUP

### 5.1 Kesimpulan

KasRT dirancang sebagai aplikasi web pengelolaan keuangan satu RT yang menempatkan rumah tangga sebagai unit pencatatan. Rancangan ini menjawab permasalahan pencatatan manual melalui empat mekanisme utama:

1. **Alur kerja yang tegas.** Petugas memilih jenis iuran, lalu periode, lalu mencatat pembayaran pada matriks rumah × bulan. Urutan ini mencegah pencatatan pada periode yang salah.
2. **Perhitungan yang terpusat di server.** Total pembayaran, sisa tagihan, status, dan saldo dihitung dari data sah. Simpan Semua bersifat atomik dan idempoten, sehingga pengiriman ganda tidak menimbulkan pembayaran ganda.
3. **Pemeriksaan berlapis.** Hasil pemungutan diajukan, diperiksa, disetujui atau ditolak dengan alasan, lalu diselesaikan. Pemasukan kas hanya lahir dari penyelesaian yang idempoten, dan setiap perubahan penting tercatat pada audit log.
4. **Transparansi yang terkendali.** Halaman publik hanya menampilkan ringkasan agregat dan transaksi yang ditandai publik melalui allowlist, sehingga keterbukaan tidak mengorbankan privasi warga.

Rancangan teknis menggunakan Next.js, TypeScript, PostgreSQL, dan Drizzle dengan pemisahan lapisan antarmuka, domain, data, dan otorisasi. Pembangunan direncanakan dalam lima tahap yang saling bergantung, dengan quality gate pada setiap tahap.

### 5.2 Saran

Berdasarkan rancangan di atas, saran untuk tahap berikutnya adalah:

1. **Selesaikan pertanyaan terbuka (Q7, Q8, T3)** sebelum tahap yang terkait dimulai, agar aturan tidak berubah di tengah implementasi.
2. **Tetapkan prosedur backup dan uji pemulihan** sebelum aplikasi dipakai dengan data nyata, karena data keuangan tidak boleh bergantung pada satu salinan.
3. **Lakukan pengujian alur menyeluruh** pada database uji terpisah, mencakup skenario penolakan, koreksi, penyelesaian ganda, dan perubahan bersamaan.
4. **Sosialisasikan alur kerja kepada petugas dan pengurus** sebelum rilis, karena keberhasilan aplikasi bergantung pada kebiasaan pencatatan yang konsisten.
5. **Evaluasi penggunaan setelah periode pertama** untuk melihat apakah keputusan desain—terutama pembayaran penuh per bulan dan satu petugas per periode—sesuai dengan kondisi lapangan.

<!-- pagebreak -->

## LAMPIRAN A — Ringkasan Keputusan Perancangan

| Kode | Keputusan |
|---|---|
| B18 | Pembayaran melebihi sisa tagihan ditolak sebagai aturan bawaan sampai diputuskan lain. |
| B19 → B28 | Satu periode hanya memiliki paling banyak satu petugas aktif; riwayat penugasan tetap tersimpan. |
| B20 | Nominal tagihan dapat berbeda per rumah; nominal periode menjadi nilai awal. |
| B21 | Rumah sasaran dipilih eksplisit; pengecualian dicatat dengan alasan dan bernilai Rp0. |
| B22 | Satu pengajuan gabungan per periode; pengajuan mengunci periode. |
| B23 | Persetujuan oleh Ketua RT, Bendahara, atau Super Admin; pengaju tidak boleh memeriksa sendiri. |
| B24 | Status periode `draft → active → closed`; hanya periode aktif menerima pembayaran. |
| B25 | Koreksi pembayaran melalui void beralasan dan catatan pengganti; riwayat tidak dihapus. |
| B27 | Manajemen pengguna hanya oleh Super Admin; tanpa hapus permanen dan tanpa perubahan peran sendiri. |
| B29 | Pemasukan iuran dicatat bruto; biaya operasional menjadi pengeluaran terpisah. |
| B31 | Penyelesaian idempoten membuat pemasukan kas bruto dan mengubah status menjadi `settled`. |
| B32 | Publikasi transaksi bersifat opt-in dengan allowlist data publik. |
| B33 | Kategori transaksi adalah daftar bawaan tetap. |
| B34 | Bukti transaksi disimpan privat, maksimal 5 MB, dengan konfirmasi publikasi. |
| B35 | Koreksi penyelesaian dilakukan atomik: void pemasukan lama dan buat pengganti tertaut. |
| B37 | Izin keuangan dipisahkan menjadi melihat, mengelola, dan menyelesaikan. |
| B38 | Desain final: iuran bulanan dengan pembayaran penuh; angsuran dihapus dari alur aktif. |

## LAMPIRAN B — Daftar Entitas Basis Data

| Entitas | Isi pokok |
|---|---|
| `users` | Identitas akun, email unik, hash kata sandi, status aktif. |
| `roles`, `user_roles` | Peran master dan relasi pengguna–peran. |
| `households` | Kode rumah unik, nama kepala keluarga opsional, status aktif, catatan internal. |
| `collection_types` | Nama iuran, deskripsi, nominal standar, aturan frekuensi (deskriptif), status. |
| `collection_periods` | Bulan periode, status `draft`/`active`/`closed`, relasi ke jenis iuran. |
| `collection_assignments` | Petugas aktif per periode beserta riwayat pencabutan. |
| `household_obligations` | Kewajiban atau pengecualian per rumah per periode. |
| `collection_payments` | Pembayaran sah per kewajiban, pelaku, waktu, status void. |
| `collection_submissions` | Pengajuan per periode, status, pemeriksa, alasan penolakan. |
| `collection_settlements` | Nominal penyelesaian dan relasi ke pemasukan kas. |
| `cash_transactions` | Pemasukan/pengeluaran, kategori, status publik, status void. |
| `transaction_attachments` | Metadata bukti transaksi pada penyimpanan objek. |
| `audit_logs` | Aktor, aksi, objek, waktu, dan detail yang aman. |
| `application_settings` | Pengaturan aplikasi. |

## LAMPIRAN C — Peta Halaman Aplikasi

| Halaman | Pengguna | Fungsi |
|---|---|---|
| Login | Semua peran | Autentikasi dan pengarahan ke dashboard sesuai peran. |
| Transparansi publik | Publik | Saldo, ringkasan pemasukan/pengeluaran, grafik, dan transaksi publik. |
| Dashboard | Pengurus | Ringkasan keuangan, pengajuan menunggu pemeriksaan, akses cepat. |
| Data rumah | Pengurus | Daftar, pencarian, tambah, ubah, dan nonaktifkan rumah. |
| Jenis iuran | Pengurus | Pengelolaan jenis iuran dan nominal standar. |
| Periode iuran | Pengurus | Pengelolaan periode bulanan, penugasan petugas, dan rumah sasaran. |
| Pemungutan | Petugas | Pilih jenis → pilih periode → matriks pembayaran dan Simpan Semua. |
| Pengajuan | Petugas dan pengurus | Daftar pengajuan, pengajuan hasil, pemeriksaan, persetujuan, penolakan, penyelesaian. |
| Buku kas | Pengurus keuangan | Saldo, daftar transaksi, filter, grafik, dan detail transaksi. |
| Pemasukan dan pengeluaran | Bendahara | Pencatatan transaksi manual, void, koreksi, dan bukti. |
| Laporan | Pengurus keuangan | Ringkasan bulanan/tahunan dan rincian kategori. |
| Manajemen data | Pengurus berizin | Ekspor Excel, impor rumah/iuran, unduh template. |
| Pengguna | Super Admin | Pembuatan akun, perubahan peran, aktivasi, reset kata sandi. |
| Pengaturan | Semua peran | Ubah nama/email, ganti kata sandi, dan pintasan pengaturan. |
