# KasRT — Aturan Bisnis Terkonfirmasi

**Status:** Dokumen turunan  
**Sumber utama:** `perencanaan-kasrt.md`  
**Acuan tambahan:** kesepakatan proyek  
**Terakhir diperbarui:** 2026-12-20

Dokumen ini hanya memuat aturan yang **sudah ditetapkan** di spesifikasi produk dan/atau kesepakatan proyek.  
Aturan yang belum diputuskan **tidak** ditulis sebagai keputusan di sini, melainkan dicatat di `implementation-decisions.md`.

Penanda yang dipakai:

- **Ditetapkan** — berasal langsung dari spesifikasi atau kesepakatan proyek.
- **Menunggu keputusan** — disebut tetapi belum final; rincian ada di `implementation-decisions.md`.

---

## Redesign iuran bulanan — keputusan final

- Iuran adalah induk yang memiliki banyak periode bulanan.
- Pembayaran dilakukan melalui matrix rumah × bulan dan hanya dalam bentuk pembayaran penuh.
- Angsuran/cicilan, status `Belum Lunas`, dan input nominal partial dihapus dari workflow aktif.
- Pembayaran sah dibatasi paling banyak satu record aktif per kewajiban; koreksi memakai void beralasan dan record pengganti.
- Semua rumah aktif otomatis ditagihkan saat iuran dibuat; rumah baru/aktif kembali mengikuti periode aktif bulan berjalan dan periode berikutnya yang belum terkunci.
- Pengecualian tetap tersedia per rumah per bulan dengan alasan wajib.
- Satu petugas berlaku untuk seluruh periode iuran; riwayat assignment lama tetap tersimpan.

---

## 1. Hierarki sumber

1. Kesepakatan proyek — instruksi kerja, stack, batasan keamanan, dan aturan turunan yang sudah disepakati.
2. `perencanaan-kasrt.md` — spesifikasi produk dan sumber kebenaran fitur.
3. `docs/business-rules.md` — ringkasan aturan yang sudah dikonfirmasi (dokumen ini).
4. `docs/implementation-decisions.md` — keputusan baru dan pertanyaan terbuka.

Jika spesifikasi dan kesepakatan proyek berbeda, **keduanya tidak boleh digabung diam-diam**. Selisih dicatat di `implementation-decisions.md` dan ditanyakan sebelum implementasi.

---

## 2. Ruang lingkup produk

### 2.1 Termasuk MVP — Ditetapkan

1. Autentikasi dan hak akses berbasis peran.
2. Pengelolaan data rumah/unit keluarga.
3. Pengelolaan jenis pungutan dan periode pungutan.
4. Penugasan petugas pada periode.
5. Kewajiban rumah, pembayaran, dan angsuran.
6. Input pembayaran massal dengan tombol **Simpan Semua**.
7. Pengajuan, pemeriksaan, persetujuan, penolakan, dan penyelesaian hasil pungutan.
8. Transaksi pemasukan dan pengeluaran kas RT.
9. Buku kas dan jejak audit.
10. Dashboard publik dan laporan keuangan.

> Catatan penyelarasan: spesifikasi §2 mencantumkan 8 poin, rincian proyek menjabarkannya menjadi 10 poin dengan memisahkan manajemen unit rumah, **Simpan Semua**, serta buku kas dan audit. Ini adalah perincian, bukan perubahan ruang lingkup.

### 2.2 Di luar cakupan — Ditetapkan

- Payment gateway.
- Integrasi langsung dengan rekening bank.
- Multi-RT dalam satu sistem.
- Aplikasi mobile native.

### 2.3 Unit pencatatan — Ditetapkan

Unit pencatatan adalah **rumah/keluarga**, bukan individu. Data warga dibuat sesederhana mungkin.

Dilarang menambahkan NIK, tanggal lahir, nomor telepon, atau alamat detail tanpa persetujuan eksplisit dan kebutuhan yang jelas.

---

## 3. Data rumah

**Ditetapkan:**

- Data minimum: ID otomatis, nomor/kode rumah, nama kepala keluarga (opsional), status aktif/nonaktif, catatan singkat opsional dan dibatasi.
- Super Admin dan Ketua RT: menambah, mengubah, menonaktifkan rumah.
- Bendahara: melihat data rumah untuk kebutuhan pungutan.
- Petugas: melihat daftar rumah dan mencatat pembayaran, **tidak** mengubah data induk rumah.
- Rumah yang memiliki riwayat pembayaran dinonaktifkan, bukan dihapus permanen.
- Catatan bersifat internal dan tidak boleh tampil di halaman publik.

**Keputusan Tahap 2 (B21):** rumah aktif dipilih satu per satu untuk setiap periode; tidak ada kewajiban yang dibuat otomatis untuk semua rumah. Rumah nonaktif tidak dapat dipilih untuk kewajiban baru. Rumah yang dikecualikan dicatat eksplisit dengan alasan wajib dan nominal kewajiban Rp0; catatan ini bukan tagihan.

---

## 4. Peran dan otorisasi

### 4.1 Peran yang diakui — Ditetapkan

`SUPER_ADMIN`, `KETUA_RT`, `BENDAHARA`, `PETUGAS_PUNGUTAN` (label antarmuka: Petugas), dan akses **Publik** tanpa autentikasi.

### 4.2 Hak akses dasar — Ditetapkan sebagai baseline

| Peran | Hak dasar |
|---|---|
| Super Admin | Akses penuh aplikasi, termasuk pengguna, pengurus, rumah, konfigurasi, dan pemulihan akses. |
| Ketua RT | Mengelola rumah dan pungutan; meninjau laporan; menyetujui **sesuai kebijakan yang dikonfigurasi**; memantau keuangan. |
| Bendahara | Mengelola pungutan dan transaksi keuangan; meninjau laporan; menyetujui **sesuai kebijakan RT**. |
| Petugas | Melihat pungutan yang ditugaskan/tersedia; mencatat pembayaran; Simpan Semua; mengajukan hasil; tidak mengubah data induk rumah. |
| Publik | Hanya melihat ringkasan dan transaksi yang memang ditetapkan untuk publik, bersifat baca-saja. |

### 4.3 Prinsip otorisasi — Ditetapkan

- Otorisasi ditegakkan **di server** untuk setiap pembacaan dan mutasi yang dilindungi. Menyembunyikan tombol bukan otorisasi.
- Gunakan **deny by default**.
- Periksa **kepemilikan/penugasan dan cakupan data**, bukan hanya nama peran.
- Cegah eskalasi hak akses dan perubahan peran oleh pengguna terhadap dirinya sendiri.
- ID pengguna, ID peran, nominal, total, dan transisi status dari browser **tidak dipercaya** tanpa validasi server.
- Akses data publik dan privat menggunakan jalur terpisah.

**Keputusan Tahap 3 (B23, B27):**

- Pemeriksaan pengajuan (setujui/tolak) hanya untuk `KETUA_RT`, `BENDAHARA`, dan `SUPER_ADMIN`; peran pemeriksa tidak otomatis mendapat izin mencatat pembayaran.
- Pencatatan/pembatalan pembayaran hanya untuk `PETUGAS_PUNGUTAN` yang ditugaskan aktif pada periode tersebut; `SUPER_ADMIN` memiliki hak penuh.
- Manajemen pengguna hanya untuk `SUPER_ADMIN`: membuat akun, mengubah profil/peran, aktivasi/nonaktivasi, dan reset kata sandi. Akun nonaktif kehilangan seluruh akses, termasuk sesi lama.
- Aktor tidak dapat mengubah peran atau menonaktifkan akunnya sendiri; Super Admin aktif terakhir tidak boleh kehilangan peran/aktivasi; akun tidak dihapus permanen.
- Kata sandi di-hash bcrypt; kata sandi asli, hash, dan token tidak dicatat dalam audit.

**Catatan:** pertanyaan Q5 untuk tahap pengajuan telah dijawab (B23).

**Keputusan Tahap 4 (B28, B30, B31, B34, B36, B37):**

- Izin keuangan dipisahkan: `finance:view` (melihat keuangan internal) untuk `KETUA_RT`, `BENDAHARA`, `SUPER_ADMIN`; `finance:manage` (mencatat pemasukan/pengeluaran manual, void/koreksi manual, menandai publik, mengunggah bukti) untuk `BENDAHARA`, `SUPER_ADMIN`; `finance:settle` (penyelesaian pengajuan dan koreksi penyelesaian) untuk `KETUA_RT`, `BENDAHARA`, `SUPER_ADMIN`; `PETUGAS_PUNGUTAN` tidak memiliki akses keuangan internal.
- Pengeluaran kas dicatat langsung oleh `BENDAHARA` atau `SUPER_ADMIN` tanpa antrean persetujuan; `KETUA_RT` hanya memantau.
- Rute dan data publik (`/transparansi`, `/api/bukti`) bersifat baca-saja dan memeriksa aksesnya sendiri di server.

---

## 5. Jenis dan periode pungutan

**Ditetapkan:**

- Pengurus membuat dan mengatur jenis pungutan, misalnya Jimpitan, Keamanan, Kebersihan, atau pungutan khusus.
- Informasi jenis pungutan: nama, deskripsi, nominal standar (jika berlaku), aturan periode/frekuensi, status aktif/nonaktif, dan ketentuan pembayaran atau angsuran.
- Satu jenis pungutan memiliki **banyak periode**.
- Satu periode dapat memiliki petugas yang ditugaskan dan daftar rumah yang menjadi sasaran.
- Perubahan pada periode yang sudah disahkan tidak boleh dilakukan tanpa proses koreksi resmi.
- Data induk yang sudah memiliki riwayat menggunakan penonaktifan/soft delete, bukan penghapusan permanen.

**Keputusan Tahap 2:**

- **B19 (digantikan B28):** ~~satu periode dapat memiliki beberapa petugas.~~ **B28:** satu periode hanya memiliki paling banyak satu petugas aktif. Penggantian dilakukan dengan mencabut penugasan aktif lalu menugaskan pengganti; riwayat penugasan tetap tersimpan dan ditegakkan indeks unik parsial database.
- **B20:** nominal dapat berbeda per rumah bila diperlukan; nominal pada periode menjadi nilai awal, bukan kewajiban massal otomatis.
- Rumah sasaran dan petugas dipilih eksplisit satu per satu.
- Field aturan frekuensi dan ketentuan pembayaran disimpan sebagai deskripsi saja. Aplikasi belum membuat periode otomatis atau menegakkan aturan angsuran; makna operasionalnya tetap menunggu keputusan (Q7).
- **B24:** status periode `draft → active → closed`. Hanya periode `active` yang menerima pencatatan/pembatalan pembayaran dan pengajuan hasil. Periode `draft` belum dapat diproses; periode `closed` terkunci.
- Penutupan periode aktif diblokir bila masih ada pengajuan berstatus `submitted`/`rejected`, atau ada pembayaran sah (tidak di-void) sedangkan pengajuan belum `approved`/`settled`. Kewajiban rumah baru juga terkunci saat pengajuan `submitted`/`approved`/`settled`.

---

## 6. Alur kerja petugas dan pencatatan pembayaran

### 6.1 Urutan alur — Ditetapkan, tidak boleh dibalik

1. Petugas login dan membuka dashboard.
2. Pilih **jenis pungutan** terlebih dahulu.
3. Sistem menampilkan periode yang tersedia untuk jenis tersebut.
4. Pilih **periode**.
5. Sistem menampilkan tabel rumah aktif yang termasuk dalam periode itu.
6. Catat pembayaran, termasuk angsuran.
7. Ubah banyak baris, lalu tekan **Simpan Semua** satu kali.
8. Ajukan hasil pungutan kepada pengurus.
9. Data yang sudah diajukan dibekukan dari pengubahan langsung oleh petugas selama pemeriksaan.

Jenis pungutan **tidak boleh** dipilih setelah periode, dan periode tidak boleh ditampilkan sebelum jenis dipilih.

### 6.2 Hubungan data — Ditetapkan

- Satu rumah memiliki **paling banyak satu kewajiban** untuk satu periode (jika memang ditagih).
- Satu kewajiban memiliki **banyak** catatan pembayaran.
- Setiap angsuran adalah catatan pembayaran mandiri, bukan pembaruan agregat.
- Total dibayar = jumlah seluruh pembayaran yang **sah**, dihitung dari catatan pembayaran.
- Sisa tagihan = tagihan − total pembayaran sah, dihitung otomatis.
- Status pembayaran diturunkan otomatis dan ditampilkan dengan label teks:
  - **Belum Bayar**: belum ada pembayaran sah dan sisa tagihan masih penuh.
  - **Belum Lunas**: sudah ada pembayaran sah tetapi totalnya belum mencapai tagihan.
  - **Lunas**: total pembayaran sah mencapai/melunasi tagihan. Kewajiban `included` bernominal Rp0 juga berstatus **Lunas** dan tidak dapat menerima pembayaran.
  - **Dikecualikan**: hanya untuk kewajiban berstatus `exempt`; bukan tagihan dan tidak dapat menerima pembayaran.
- Rumah yang dikecualikan atau sudah lunas ditolak di server bila menerima pembayaran. Nominal melebihi sisa tagihan ditolak sampai aturan overpayment dilonggarkan secara eksplisit (Q8; default B18).
- Riwayat pembayaran tidak dihapus permanen. **B25:** petugas aktif yang ditugaskan pada periode dapat membatalkan (void) pembayaran dengan alasan wajib; catatan lama tetap tersimpan dengan pelaku/waktu/alasan, penggantian dibuat sebagai catatan pembayaran baru, dan keduanya diaudit. Data terkunci saat pengajuan `submitted`/`approved`/`settled`.

### 6.3 Tabel pemungutan — Ditetapkan

Kolom wajib: nomor rumah, nama kepala keluarga (opsional), tagihan, total dibayar, sisa tagihan, pembayaran saat ini, status.

Fitur pendukung wajib:

- Pencarian berdasarkan nomor rumah/nama.
- Filter status pembayaran.
- Ringkasan jumlah rumah, rumah lunas, rumah cicil, dan rumah belum membayar.
- Total pembayaran yang dicatat pada sesi berjalan.
- Penanda baris yang belum disimpan.

Status tidak boleh disampaikan hanya dengan warna; harus ada teks/label.

### 6.4 Simpan Semua — Ditetapkan

- Setiap baris divalidasi di server.
- Seluruh batch disimpan **atomik** dalam satu transaksi database.
- Jika ada kegagalan validasi atau penyimpanan, **tidak ada bagian batch yang di-commit**.
- Gulir pengirimanganda / klik ganda dicegah dengan idempotensi atau pengaman setara.
- Kesalahan dikembalikan per baris sehingga dapat ditindaklanjuti.
- Edit yang basi atau konkuren ditangani dengan aman.
- Total yang dikirim klien **bukan** sumber kebenaran; server menghitung ulang.
- Pembayaran **tidak boleh melebihi sisa tagihan** sampai aturan overpayment ditetapkan dan disetujui secara eksplisit (lihat Q8).
- **Implementasi Tahap 3:** periode dikunci `FOR UPDATE` selama batch disimpan; kunci idempotensi unik per perekam + payload hash; retry dengan payload sama mengembalikan sukses idempoten tanpa menulis ulang; payload berbeda ditolak. Seluruh validasi per baris dilakukan terhadap data kewajiban/pembayaran terbaru di database.

---

## 7. Pengajuan, pemeriksaan, dan penyelesaian

### 7.1 Granularitas dan transisi status — Ditetapkan

- **B22:** satu pengajuan gabungan per periode. Semua petugas aktif yang ditugaskan bekerja pada hasil periode yang sama; pengajuan pertama mengunci seluruh periode dan hanya ada satu pemeriksaan.
- **B23:** persetujuan tunggal oleh `KETUA_RT`, `BENDAHARA`, atau `SUPER_ADMIN`. Pengaju tidak boleh menyetujui/menolak pengajuannya sendiri. Penolakan wajib beralasan.
- **B25:** setelah `rejected`, petugas dapat memperbaiki melalui void beralasan + pembayaran baru, lalu mengajukan ulang. Pengajuan ulang memakai catatan pengajuan yang sama (`rejected` → `submitted`), menghapus sisa alasan/keputusan pemeriksaan sebelumnya, dan diaudit sebagai `submission.resubmitted`.
- Tahap 3 mencatat transisi hingga `approved`/`rejected`; Tahap 4 menambahkan transisi `approved` → `settled` beserta pencatatan kas (B31).

`draft` → `submitted` → `approved` atau `rejected` → `settled`

| Status | Makna |
|---|---|
| `draft` | Petugas masih mencatat dan menyimpan. |
| `submitted` | Hasil diajukan; data dibekukan sementara. |
| `rejected` | Pengurus mengembalikan disertai alasan; petugas memperbaiki lalu mengajukan ulang secara tertelusur. |
| `approved` | Pengurus menyetujui hasil pencatatan; data terkunci. |
| `settled` | Penyelesaian uang dan pencatatan kas telah dilakukan. |

### 7.2 Aturan — Ditetapkan

- Data `submitted` terkunci dari suntingan langsung petugas; pembayaran tidak dapat disimpan/di-void dan kewajiban baru tidak dapat ditambahkan.
- Penolakan **wajib** memiliki alasan.
- Perbaikan setelah penolakan harus dapat ditelusuri dan diajukan ulang.
- Persetujuan dan penolakan hanya oleh peran berwenang (`KETUA_RT`, `BENDAHARA`, `SUPER_ADMIN`) dan bukan pengaju itu sendiri.
- Data `approved`/`settled` tidak boleh diubah secara senyap; koreksi wajib melalui proses resmi.
- Setiap koreksi, persetujuan, penolakan, dan penyelesaian memiliki jejak audit.
- **B31:** penyelesaian (`approved` → `settled`) adalah aksi terpisah setelah persetujuan, dapat dilakukan `KETUA_RT`, `BENDAHARA`, atau `SUPER_ADMIN` (`finance:settle`). Satu transaksi database membuat pemasukan kas bruto secara idempoten dan mengubah status pengajuan menjadi `settled`; nominal dihitung ulang server dari pembayaran sah dan wajib > 0. Penyelesaian tetap boleh dilakukan meskipun periode sudah `closed` selama pengajuan berstatus `approved`.
- **B35:** koreksi pemasukan penyelesaian bersifat atomik: pemasukan lama di-void beralasan dan pemasukan pengganti tertaut dibuat dalam satu transaksi; pengajuan tetap `settled`; nominal dihitung ulang server dan `settlement.amount` diperbarui; pengganti mewarisi status publik; audit `settlement.corrected`, `transaction.voided`, `transaction.created`.

### 7.3 Tampilan pemeriksaan pengurus — Ditetapkan

Pengurus perlu melihat: total tagihan, total pembayaran tercatat, jumlah rumah lunas/cicil/belum bayar, rincian pembayaran per rumah, catatan petugas, rincian biaya/potongan, dan nilai bersih yang masuk kas.

### 7.4 Besaran penyelesaian — Ditetapkan

- Total pungutan bruto, upah (jika relevan), biaya operasional/potongan, dan jumlah bersih ditampilkan terpisah dan eksplisit.
- Biaya yang sama **dilarang** dicatat dua kali sebagai potongan sekaligus pengeluaran.
- **B29 (Q4 resolved):** pemasukan pungutan bruto dicatat ke kas saat penyelesaian; biaya operasional dicatat sebagai transaksi pengeluaran terpisah, tidak dipotong dalam penyelesaian. Upah petugas tetap memiliki alokasi tersendiri (B12).

**Menunggu keputusan:** peran dan jumlah persetujuan tahap pengajuan telah diputuskan (Q5/B23); perlakuan biaya operasional telah diputuskan pada Tahap 4 (B29).

---

## 8. Upah dan biaya operasional

**Ditetapkan:**

- Upah petugas memiliki alokasi tersendiri dan **tidak otomatis dipotong** dari hasil pungutan.
- Biaya operasional dicatat sebagai pengeluaran tersendiri; **B29:** tidak dipotong dari hasil pungutan.
- Jika dicatat, nominal dan alasan tetap tercatat transparan.
- Sistem mencegah pencatatan ganda biaya yang sama.

**Keputusan Tahap 4 (Q4):** biaya operasional selalu menjadi transaksi pengeluaran terpisah setelah kas masuk; tidak ada potongan langsung dalam penyelesaian (B29).

---

## 9. Buku kas

**Ditetapkan:**

- Transaksi adalah sumber kebenaran saldo.
- `saldo = total pemasukan sah − total pengeluaran sah`.
- **Dilarang** menyediakan fitur pengubahan saldo manual.
- Kategori transaksi: pemasukan dari pungutan yang disahkan, pemasukan lain, pengeluaran operasional, pengeluaran kegiatan/kebutuhan RT, koreksi/pembatalan yang diaudit.
- Nominal Rupiah menggunakan **bilangan bulat**; dilarang aritmetika floating point untuk uang.
- Transaksi keuangan tidak dihapus permanen; gunakan status batal/void disertai alasan, pelaku, waktu, dan audit.
- Catatan dibuat, diubah, disetujui, dan dibatalkan oleh siapa (actor tracking).
- Operasi yang mengubah beberapa catatan terkait wajib berada dalam transaksi database.
- Dilarang duplikasi penyelesaian atau duplikasi transaksi.

**Keputusan dan implementasi Tahap 4:**

- Kategori transaksi adalah daftar bawaan tetap (B33): `pungutan_rt` (khusus sistem dari penyelesaian), `pemasukan_lain`, `pengeluaran_operasional`, `pengeluaran_kegiatan_rt`. Tidak ada kategori buatan pengguna.
- Pemasukan pungutan hanya dibuat sistem melalui penyelesaian pengajuan; tidak dapat dicatat manual dan tidak dapat di-void langsung (harus melalui koreksi penyelesaian) (B31, B35).
- Transaksi manual dapat dicatat, di-void dengan alasan, atau dikoreksi melalui void + pengganti tertaut dalam satu transaksi (B36). Pengganti dimulai privat.
- Status publikasi transaksi bersifat opt-in (bawaan privat) dan hanya dapat diubah oleh `BENDAHARA`/`SUPER_ADMIN` (B32, B37).
- Bukti transaksi (opsional) disimpan di Neon Object Storage bucket privat `kasrt-bukti`; metadata di `transaction_attachments`, tanpa penghapusan permanen. Tipe JPEG/PNG/WebP/PDF maks. 5 MB dideteksi dari magic bytes; akses melalui server dengan pemeriksaan izin atau status publik, dan publikasi transaksi ber-bukti wajib konfirmasi eksplisit (B34).
- Saldo dan total selalu dihitung ulang server dari transaksi sah; angka klien bukan sumber kebenaran.

---

## 10. Data publik

**Ditetapkan — boleh ditampilkan:**

- Saldo kas terkini.
- Total pemasukan dan pengeluaran pada periode tertentu.
- Ringkasan transaksi yang **memang ditetapkan** untuk publik.
- Grafik pemasukan dan pengeluaran.
- Laporan bulanan/tahunan.

**Ditetapkan — dilarang tampil secara default:**

- Tunggakan per rumah.
- Nama kepala keluarga.
- Informasi pribadi.
- Catatan internal petugas atau pengurus.
- Detail audit privat.

Endpoint publik wajib mengambil **bentuk data publik yang diizinkan (allowlist)**, bukan mengambil data privat lalu menyembunyikannya di antarmuka.

**Keputusan Tahap 4 (Q6 resolved, B32, B34):**

- Ringkasan agregat (saldo, total pemasukan/pengeluaran, grafik bulanan) selalu ditampilkan di `/transparansi` dari transaksi sah.
- Daftar transaksi publik hanya memuat transaksi sah yang **ditandai publik** (opt-in, bawaan privat) oleh `BENDAHARA`/`SUPER_ADMIN`.
- Bentuk data publik dibatasi allowlist: tanggal, jenis, kategori, nominal, keterangan umum, dan tautan bukti bila transaksi publik dan belum dibatalkan.
- Transaksi privat atau dibatalkan tidak pernah diambil oleh query publik; nama kepala keluarga, nomor rumah, tunggakan per rumah, data pengguna, catatan internal, dan audit privat tidak pernah masuk bentuk data publik.
- Bukti hanya dapat diakses publik bila transaksinya publik dan belum dibatalkan; selain itu memerlukan sesi dengan izin `finance:view`.

---

## 10a. Manajemen Data — Ekspor & Impor Excel — Ditetapkan

Halaman `/dashboard/manajemen-data` menyediakan tiga bagian: **Ekspor Data**, **Impor Data**, dan **Download Template**. Seluruh teks antarmuka berbahasa Indonesia.

### Ekspor

- Format berkas `.xlsx` dengan nama berkas jelas, nama sheet, header, tanggal konsisten (`Asia/Jakarta`), dan nominal Rupiah integer berformat Rupiah. Bukan dump tabel mentah.
- Tujuh jenis ekspor: data rumah tangga, data iuran bulanan, daftar kewajiban iuran, riwayat pembayaran, riwayat pengajuan & persetujuan, laporan pemasukan & pengeluaran, dan ringkasan Buku Kas.
- Ekspor mengikuti izin yang sudah ada: `households:view` (rumah tangga), `collections:configure` (iuran bulanan dan kewajiban), `finance:view` (pembayaran, laporan keuangan, Buku Kas), `submissions:review` (pengajuan). Kolom **Catatan Internal** rumah hanya disertakan bagi peran dengan `households:manage`.
- Ekspor tidak pernah memuat password/hash, secret, token sesi, kredensial database, atau kolom di luar allowlist jenis ekspor. Akses ekspor selalu memerlukan sesi dan izin server.
- Setiap unduhan ekspor dicatat di audit (`data_export.downloaded`) dengan jenis, filter, jumlah baris, dan nama berkas.
- Data publik tetap memakai allowlist jalur publik terpisah; ekspor internal tidak mengubah aturan data publik.

### Impor

- Hanya dua jenis data yang dapat diimpor: **data rumah tangga** (`households:manage`) dan **data iuran bulanan** (`collections:configure`).
- Impor **dilarang** untuk pembayaran, pengajuan, penyelesaian (settlement), transaksi Buku Kas, laporan keuangan/saldo, atau data keuangan transaksional lain. Excel tidak pernah membuat atau mengubah transaksi kas maupun saldo.
- `PETUGAS_PUNGUTAN` tidak otomatis memperoleh akses ekspor/impor keuangan; ia hanya dapat mengekspor data rumah tangga tanpa catatan internal dan tidak dapat mengimpor.
- Urutan wajib: pilih jenis → unduh template resmi → unggah `.xlsx` → server memeriksa ukuran, ekstensi, struktur workbook, nama sheet, dan nama/urutan kolom → validasi seluruh baris → cek duplikat dalam berkas dan database → pratinjau → konfirmasi eksplisit pengguna → simpan baris valid dalam satu transaksi database → laporan hasil.
- Pratinjau menampilkan total baris, baris valid, baris bermasalah, jumlah duplikat, serta nomor baris dan alasan masalah. **Belum ada data yang disimpan sebelum konfirmasi eksplisit.**
- Bila ada baris bermasalah, pengguna harus memilih **Batalkan Seluruh Impor** atau **Impor Hanya Baris Valid**; server menolak penyimpanan parsial tanpa flag konfirmasi tersebut. Bila tidak ada baris valid, tidak ada data yang diubah.
- Validasi wajib di server dan seluruh baris divalidasi ulang dari awal saat konfirmasi. Konfirmasi terikat pada token bertanda tangan HMAC atas aktor, jenis, hash isi berkas, dan masa berlaku 30 menit; berkas yang sama harus diunggah ulang saat konfirmasi. Baris kiriman browser tidak pernah dipercaya.
- Batas: berkas `.xlsx` maksimal 2 MB, maksimal 1.000 baris data, maksimal 60 bulan per baris iuran, dan maksimal 240 total periode bulanan per impor. Ekstensi selain `.xlsx`, berkas kosong/rusak, formula Excel pada data, makro VBA, sheet/kolom tidak sesuai, sel/tipe tidak valid, dan kolom tambahan ditolak.
- Nama berkas unggahan tidak pernah dipakai sebagai path penyimpanan; isi berkas hanya diproses di memori permintaan dan tidak disimpan permanen.
- Simpan **tidak pernah auto-update atau auto-delete**. Kode Rumah atau Nama Iuran yang sudah ada (tanpa membedakan kapitalisasi) serta duplikat di dalam berkas ditandai duplikat dan dilewati tanpa mengubah data lama.
- Template resmi berisi sheet data, sheet **Petunjuk**, dan sheet **Contoh** terpisah (tidak ikut diimpor):
  - **Data rumah tangga** — kolom: Kode Rumah, Nama Kepala Keluarga, Status (`Aktif`/`Nonaktif`), Catatan opsional. Tanpa data pribadi tambahan, tanpa ID internal, tanpa identitas berbasis nomor baris Excel.
  - **Data iuran bulanan** — kolom: Nama Iuran, Nominal (integer Rupiah > 0), Bulan Mulai (`YYYY-MM`), Bulan Berakhir (`YYYY-MM`), Petugas Pemungutan (nama atau email petugas aktif `PETUGAS_PUNGUTAN`; bila nama ambigu wajib email). Tanpa ID internal database.
- Impor iuran bulanan hanya boleh membuat iuran baru yang seluruh rentang bulannya **setelah bulan berjalan** menurut `Asia/Jakarta`, sehingga tidak mengubah periode yang sudah berjalan. Setiap baris valid membuat satu jenis iuran bulanan aktif beserta periode bulanan aktif, penugasan petugas, dan kewajiban untuk seluruh rumah aktif. Pengaturan petugas default global tidak ditimpa oleh impor.
- Rumah aktif yang berhasil diimpor mengikuti aturan pendaftaran otomatis periode bulanan aktif yang belum terkunci (sama seperti rumah baru pada aplikasi).
- Seluruh penyimpanan baris valid dilakukan dalam satu transaksi database; kegagalan validasi/penyimpanan membatalkan seluruh batch (tidak ada commit sebagian). Impor diserialisasi dengan advisory lock transaksi; pelanggaran unique database dipetakan menjadi konflik tanpa menyimpan data.
- Setiap impor yang berhasil dicatat di audit (`data_import.completed`) dengan aktor, jenis, nama/hash berkas, jumlah baris, dan status penyimpanan; pembuatan iuran juga mencatat audit `monthly_collection.created` dengan sumber `excel_import`.

---

## 11. Integritas basis data — Ditetapkan

Gunakan foreign key, unique constraint, index, dan check constraint sejauh praktis. Minimal harus ada pengaman untuk:

- Tidak ada kewajiban ganda untuk kombinasi rumah + periode yang sama.
- Pembayaran hanya merujuk ke kewajiban yang valid.
- Tidak ada pemrosesan ganda atas penyelesaian pengajuan yang sama.
- Nominal Rupiah positif atau non-negatif sesuai peran masing-masing.
- Transisi status yang valid.
- Integritas referensial untuk pengguna, penugasan, persetujuan, dan transaksi.

Multi-record mutation wajib memakai transaksi database. Invariant yang bisa ditegakkan database lebih diutamakan daripada hanya validasi aplikasi.

Migrasi destruktif, drop table, truncate, atau reset database berisi data pengguna **dilarang** tanpa persetujuan eksplisit. operasi destruktif pada produksi dilarang tanpa persetujuan eksplisit.

---

## 12. Keamanan dan privasi — Ditetapkan

- Rahasia disimpan di environment variable; `.env` tidak pernah di-commit.
- `.env.example` hanya berisi nama variabel placeholder.
- Kata sandi (jika dipakai) di-hash dengan implementasi modern dan terpercaya.
- Alur dan sesi autentikasi dilindungi.
- Semua input divalidasi di batas server dengan Zod atau setara.
- Lindungi dari IDOR, eskalasi hak akses, SQL injection, XSS, CSRF, dan mass assignment.
- Query Drizzle menggunakan parameter; tidak menyusun SQL dari string tidak dipercaya.
- Terapkan least privilege pada akses database.
- Beri rate limit pada autentikasi dan endpoint publik yang sensitif.
- Jangan mencatat kata sandi, token, rahasia, atau data pribadi yang tidak perlu.
- Jangan menampilkan stack trace atau error internal ke pengguna akhir.
- Jalur akses data publik dan privat dipisahkan.

---

## 13. UI/UX dan format — Ditetapkan

- Seluruh teks antarmuka berbahasa **Indonesia**.
- Desain bersih, modern, profesional, accessible, dan responsif.
- Dipakai di desktop, tablet, dan mobile; pengguna pengurus/petugas mungkin bukan orang teknis.
- Spacing, tipografi, warna, formulir, tabel, dialog, dan navigasi konsisten.
- Label accessible, interaksi keyboard, focus state, dan elemen semantik.
- Sediakan kondisi loading, kosong, berhasil, dan gagal.
- Konfirmasi untuk aksi destruktif atau tidak dapat dibatalkan.
- Mata uang diformat Rupiah (IDR).
- Tanggal dan periode konsisten untuk `Asia/Jakarta`.
- Status tidak hanya dibedakan oleh warna.

---

## 14. Kualitas dan pengujian — Ditetapkan

Setiap langkah implementasi yang bermakna wajib: menjalankan typecheck, lint, tes unit/integrasi relevan, dan build produksi bila memungkinkan; memperbaiki error yang muncul; serta melaporkan pemeriksaan yang tidak bisa dijalankan beserta alasannya.

Dilarang mengklaim suatu pemeriksaan lulus tanpa benar-benar menjalankannya.

Prioritas pengujian: otorisasi peran dan resource, constraint rumah/periode, perhitungan pembayaran dan angsuran, atomisitas Simpan Semua, idempotensi permintaan ganda, transisi status pengajuan, izin setuju/tolak, idempotensi penyelesaian, perhitungan saldo kas, void transaksi, dan pemisahan data publik/privat.

Tes tidak boleh dilemahkan atau dihapus hanya agar implementasi lulus. Jika tes bertentangan dengan aturan bisnis yang disetujui, jelaskan konflik dan tanyakan sebelum mengubah aturan.

---

## 15. Ringkasan status aturan

| Topik | Status |
|---|---|
| Ruang lingkup MVP dan pengecualian | Ditetapkan |
| Unit rumah dan data minimum | Ditetapkan |
| Urutan pilih jenis → periode → rumah | Ditetapkan |
| Derived total, sisa, status pembayaran | Ditetapkan |
| Simpan Semua atomik, validasi per baris, idempoten | Ditetapkan |
| Larangan overpayment | Ditetapkan sebagai default sampai disetujui lain |
| Transisi `draft → submitted → approved/rejected → settled` | Ditetapkan |
| Larangan edit langsung saat `submitted`/`approved` | Ditetapkan |
| Kas hanya dibuat saat settlement, idempoten | Ditetapkan |
| Saldo derived, larangan edit manual | Ditetapkan |
| Void dengan alasan dan audit, tanpa hapus permanen | Ditetapkan |
| Allowlist data publik | Ditetapkan |
| Hak akses pemeriksaan/setujui/tolak | Ditetapkan Tahap 3: `KETUA_RT`, `BENDAHARA`, `SUPER_ADMIN`; pengaju tidak boleh memeriksa sendiri (Q5/B23) |
| Hak akses keuangan | Ditetapkan Tahap 4: `finance:view` (Ketua/Bendahara/Super Admin), `finance:manage` (Bendahara/Super Admin), `finance:settle` (Ketua/Bendahara/Super Admin); Petugas tanpa akses internal (B37) |
| Jumlah petugas per periode | Ditetapkan Tahap 4 (B28, menggantikan B19): satu periode hanya memiliki paling banyak satu petugas aktif; riwayat tersimpan |
| Granularitas pengajuan | Ditetapkan: satu pengajuan gabungan per periode; resubmission setelah rejected memakai catatan sama |
| Status & penutupan periode | Ditetapkan: hanya `active` menerima pembayaran; penutupan diblokir saat ada pengajuan belum selesai/pembayaran belum disetujui |
| Koreksi pembayaran | Ditetapkan: void beralasan oleh petugas aktif periode, catatan lama tersimpan, pengganti catatan baru, audit |
| Status pembayaran | Ditetapkan: Belum Bayar, Belum Lunas, Lunas (termasuk kewajiban included Rp0), Dikecualikan (hanya exempt) |
| Manajemen pengguna | Ditetapkan: hanya Super Admin; nonaktif kehilangan sesi; tanpa self-change/self-deactivation; tanpa hapus permanen |
| Nominal tagihan seragam vs per rumah | Ditetapkan: nominal khusus per rumah diperbolehkan |
| Pemilihan rumah dan pengecualian | Ditetapkan: dipilih eksplisit; pengecualian beralasan dan bernilai Rp0 |
| Perlakuan akuntansi biaya operasional | Ditetapkan Tahap 4 (B29, Q4): pengeluaran terpisah, tidak dipotong dari penyelesaian |
| Detail transaksi yang dipublikasikan | Ditetapkan Tahap 4 (B32, Q6): opt-in; allowlist tanggal, jenis, kategori, nominal, keterangan umum, bukti bila publik dan sah |
| Penyelesaian dan koreksi kas | Ditetapkan Tahap 4 (B31, B35, B36): settlement idempoten pasca-approved; koreksi void + pengganti tertaut atomik; pengganti manual privat |
| Bukti transaksi | Ditetapkan Tahap 4 (B34): Object Storage privat, maks. 5 MB, JPEG/PNG/WebP/PDF, akses server, konfirmasi publikasi |
| Kategori kas | Ditetapkan Tahap 4 (B33): daftar bawaan tetap; `pungutan_rt` khusus sistem |
| Manajemen Data — ekspor Excel | Ditetapkan: 7 jenis ekspor, allowlist kolom, izin peran yang ada, audit `data_export.downloaded` |
| Manajemen Data — impor Excel | Ditetapkan: hanya rumah tangga & iuran bulanan baru pasca-bulan berjalan; pratinjau + konfirmasi bertoken; transaksi atomik; tanpa auto-update/delete; audit `data_import.completed` |
| Impor transaksi keuangan | **Dilarang** (pembayaran, pengajuan, settlement, Buku Kas, laporan/saldo) |
| Aturan overpayment | **Dilarang sebagai default** (B18); pelonggaran menunggu keputusan (Q8) |
| Definisi field frekuensi/angsuran | **Menunggu keputusan (Q7)** |

Detail seluruh pertanyaan terbuka dan dampaknya ada di `docs/implementation-decisions.md`.
