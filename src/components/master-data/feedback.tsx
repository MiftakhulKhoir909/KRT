const successMessages: Record<string, string> = {
  rumah_dibuat: "Data rumah berhasil ditambahkan.",
  rumah_diperbarui: "Data rumah berhasil diperbarui.",
  status_rumah_diperbarui: "Status rumah berhasil diperbarui.",
  jenis_dibuat: "Jenis pungutan berhasil ditambahkan.",
  jenis_diperbarui: "Jenis pungutan berhasil diperbarui.",
  status_jenis_diperbarui: "Status jenis pungutan berhasil diperbarui.",
  periode_dibuat: "Periode berhasil dibuat dalam status Draft.",
  periode_diperbarui: "Periode berhasil diperbarui.",
  periode_diaktifkan: "Periode berhasil diaktifkan.",
  periode_ditutup: "Periode berhasil ditutup.",
  kewajiban_dibuat: "Kewajiban rumah berhasil dicatat.",
  petugas_ditugaskan: "Petugas berhasil ditugaskan.",
  penugasan_dicabut: "Penugasan petugas berhasil dicabut.",
  pengguna_dibuat: "Akun pengguna berhasil dibuat.",
  pengguna_diperbarui: "Informasi pengguna berhasil diperbarui.",
  role_diperbarui: "Peran pengguna berhasil diperbarui.",
  pengguna_diaktifkan: "Akun pengguna berhasil diaktifkan.",
  pengguna_dinonaktifkan: "Akun pengguna berhasil dinonaktifkan.",
  sandi_direset: "Kata sandi pengguna berhasil diatur ulang.",
  pembayaran_disimpan: "Pembayaran berhasil disimpan.",
  pembayaran_dibatalkan: "Catatan pembayaran berhasil dibatalkan dengan alasan.",
  pengajuan_dikirim: "Hasil pungutan berhasil diajukan untuk diperiksa.",
  pengajuan_disetujui: "Pengajuan berhasil disetujui.",
  pengajuan_ditolak: "Pengajuan berhasil ditolak dengan alasan.",
  pengajuan_diselesaikan:
    "Pengajuan berhasil diselesaikan dan pemasukan pungutan telah dicatat ke Buku Kas.",
  transaksi_dicatat: "Transaksi berhasil dicatat ke Buku Kas.",
  transaksi_dibatalkan:
    "Transaksi berhasil dibatalkan dengan alasan. Catatan tetap tersimpan di riwayat.",
  transaksi_dikoreksi:
    "Koreksi berhasil disimpan. Transaksi lama dibatalkan dan transaksi pengganti telah dicatat.",
  status_publik_diperbarui: "Status publikasi transaksi berhasil diperbarui.",
  bukti_diunggah: "Bukti transaksi berhasil diunggah.",
  iuran_dibuat: "Iuran bulanan berhasil dibuat beserta periode dan kewajibannya.",
  rumah_disinkronkan: "Rumah aktif berhasil disinkronkan ke periode iuran.",
  petugas_diganti: "Petugas iuran berhasil diganti untuk periode yang dapat diubah.",
  petugas_default_disimpan: "Petugas default berhasil disimpan.",
  profil_diperbarui: "Profil berhasil diperbarui.",
  sandi_diperbarui: "Kata sandi berhasil diperbarui.",
};

const errorMessages: Record<string, string> = {
  validasi: "Data belum valid. Periksa kembali isian yang wajib dan nominal.",
  gagal_simpan: "Data gagal disimpan karena kendala sistem. Silakan coba lagi.",
  iuran_duplikat: "Nama iuran sudah digunakan. Gunakan nama lain.",
  petugas_tidak_valid: "Petugas yang dipilih tidak valid atau tidak aktif.",
  rentang_tidak_valid: "Rentang bulan iuran tidak valid. Periksa bulan mulai dan bulan selesai.",
  akses: "Anda tidak memiliki akses untuk membuka atau memproses data tersebut.",
  duplikat: "Nomor/kode rumah tersebut sudah digunakan.",
  periode_duplikat: "Nama periode sudah digunakan untuk jenis pungutan ini.",
  kewajiban_duplikat: "Rumah tersebut sudah tercatat pada periode ini.",
  penugasan_duplikat: "Petugas tersebut sudah ditugaskan pada periode ini.",
  petugas_sudah_ada:
    "Periode ini sudah memiliki petugas aktif. Cabut penugasan aktif terlebih dahulu untuk mengganti petugas.",
  bukan_petugas_aktif: "Pengguna yang dipilih bukan petugas pungutan aktif.",
  rumah_tidak_aktif: "Rumah harus aktif untuk ditambahkan ke periode.",
  periode_tertutup: "Periode sudah ditutup atau tidak ditemukan.",
  periode_terkunci: "Hanya periode Draft yang dapat diubah.",
  periode_terkunci_data: "Periode tidak dapat diubah setelah rumah atau petugas dicatat.",
  status_periode_tidak_valid: "Perubahan status periode tidak diizinkan.",
  jenis_tidak_aktif: "Pilih jenis pungutan yang masih aktif.",
  tidak_ditemukan: "Data tidak ditemukan.",
  penugasan_tidak_ditemukan: "Penugasan aktif tidak ditemukan.",
  email_duplikat: "Email sudah digunakan oleh pengguna lain.",
  sandi_salah: "Kata sandi saat ini tidak sesuai.",
  sandi_saat_ini_wajib:
    "Masukkan kata sandi saat ini untuk mengubah email.",
  sandi_baru_sama:
    "Kata sandi baru harus berbeda dari kata sandi saat ini.",
  role_sendiri: "Anda tidak dapat mengubah peran akun sendiri.",
  nonaktifkan_sendiri: "Anda tidak dapat menonaktifkan akun yang sedang digunakan.",
  super_admin_terakhir:
    "Super Admin aktif terakhir tidak boleh dinonaktifkan atau kehilangan peran SUPER_ADMIN.",
  periode_belum_aktif: "Pembayaran hanya dapat dicatat pada periode berstatus Aktif.",
  pengajuan_terkunci:
    "Data pembayaran terkunci karena pengajuan sedang diperiksa atau sudah disetujui.",
  pengajuan_sudah_berjalan:
    "Pengajuan sudah dikirim, disetujui, atau diselesaikan sehingga tidak dapat diajukan ulang.",
  pengajuan_belum_aktif: "Ajukan hasil hanya dapat dilakukan pada periode Aktif.",
  pengajuan_tidak_valid: "Perubahan pengajuan tidak diizinkan pada status saat ini.",
  pengajuan_sendiri: "Pengaju tidak boleh menyetujui atau menolak pengajuannya sendiri.",
  alasan_wajib: "Alasan wajib diisi.",
  pembayaran_tidak_ditemukan: "Catatan pembayaran tidak ditemukan.",
  pembayaran_sudah_dibatalkan: "Catatan pembayaran sudah dibatalkan.",
  periode_belum_selesai:
    "Periode belum dapat ditutup karena masih ada pembayaran atau pengajuan yang belum disetujui.",
  bukan_petugas_periode: "Anda tidak ditugaskan sebagai petugas aktif pada periode ini.",
  kewajiban_terkunci:
    "Kewajiban tidak dapat ditambahkan karena pengajuan periode sedang diperiksa atau sudah dikunci.",
  belum_ada_kewajiban:
    "Pengajuan belum dapat dikirim karena belum ada rumah yang menjadi target kewajiban pada periode ini.",
  pengajuan_sudah_diselesaikan:
    "Pengajuan ini sudah diselesaikan; pemasukan tidak dibuat ulang.",
  status_pengajuan_tidak_valid:
    "Pengajuan hanya dapat diselesaikan setelah berstatus Disetujui.",
  belum_ada_pembayaran_sah:
    "Belum ada pembayaran sah yang dapat diselesaikan menjadi pemasukan.",
  penyelesaian_gagal:
    "Penyelesaian gagal diproses. Tidak ada perubahan yang disimpan; silakan coba lagi.",
  transaksi_tidak_ditemukan: "Transaksi tidak ditemukan.",
  transaksi_gagal_dicatat:
    "Transaksi gagal dicatat. Tidak ada perubahan yang disimpan; silakan coba lagi.",
  transaksi_sudah_dibatalkan:
    "Transaksi sudah dibatalkan dan tidak dapat diubah lagi.",
  transaksi_pungutan_tidak_dapat_dibatalkan:
    "Pemasukan dari penyelesaian pungutan tidak dapat dibatalkan langsung; gunakan koreksi penyelesaian.",
  bukan_transaksi_pungutan:
    "Transaksi ini bukan pemasukan dari penyelesaian pungutan.",
  gunakan_koreksi_pungutan:
    "Pemasukan pungutan hanya dapat dikoreksi melalui koreksi penyelesaian.",
  kategori_tidak_sesuai: "Kategori pengganti harus sesuai dengan jenis transaksi.",
  koreksi_ganda:
    "Koreksi tidak dapat diproses karena transaksi sudah berubah. Muat ulang halaman.",
  koreksi_gagal:
    "Koreksi gagal diproses. Tidak ada perubahan yang disimpan; silakan coba lagi.",
  konfirmasi_bukti_diperlukan:
    "Transaksi ini memiliki bukti. Centang konfirmasi bahwa bukti boleh terlihat publik sebelum menjadikannya publik.",
  ukuran_bukti_terlalu_besar: "Ukuran bukti melebihi batas 5 MB.",
  tipe_bukti_tidak_didukung:
    "Tipe bukti tidak didukung. Gunakan JPEG, PNG, WebP, atau PDF.",
  penyimpanan_belum_siap: "Penyimpanan bukti belum dikonfigurasi. Hubungi administrator.",
  bukti_gagal_diunggah:
    "Bukti gagal diunggah. Tidak ada perubahan yang disimpan; silakan coba lagi.",
};

export function Feedback({
  success,
  error,
}: {
  success?: string;
  error?: string;
}) {
  const successMessage = success ? successMessages[success] : undefined;
  const errorMessage = error ? errorMessages[error] : undefined;
  if (!successMessage && !errorMessage) return null;

  return (
    <p
      role={errorMessage ? "alert" : "status"}
      className={
        errorMessage
          ? "rounded-xl border border-destructive/25 bg-destructive/8 px-3.5 py-3 text-sm leading-relaxed text-destructive"
          : "rounded-xl border border-primary/20 bg-primary/8 px-3.5 py-3 text-sm leading-relaxed text-foreground"
      }
    >
      {errorMessage ?? successMessage}
    </p>
  );
}
