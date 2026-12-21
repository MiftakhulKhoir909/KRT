import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { Feedback } from "@/components/master-data/feedback";

describe("Feedback", () => {
  it("menampilkan pesan sukses yang dikirim aksi iuran bulanan", () => {
    const html = renderToStaticMarkup(Feedback({ success: "iuran_dibuat" }));

    expect(html).toContain('role="status"');
    expect(html).toContain("Iuran bulanan berhasil dibuat");
  });

  it("menampilkan pesan sukses sinkronisasi dan petugas iuran", () => {
    expect(
      renderToStaticMarkup(Feedback({ success: "rumah_disinkronkan" })),
    ).toContain("Rumah aktif berhasil disinkronkan");
    expect(
      renderToStaticMarkup(Feedback({ success: "petugas_diganti" })),
    ).toContain("Petugas iuran berhasil diganti");
    expect(
      renderToStaticMarkup(Feedback({ success: "petugas_default_disimpan" })),
    ).toContain("Petugas default berhasil disimpan");
  });

  it("menampilkan pesan gagal mencatat transaksi sebagai error", () => {
    const html = renderToStaticMarkup(
      Feedback({ error: "transaksi_gagal_dicatat" }),
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Transaksi gagal dicatat");
  });

  it("menampilkan error rentang bulan dan akses yang sebelumnya tidak terpetakan", () => {
    expect(
      renderToStaticMarkup(Feedback({ error: "rentang_tidak_valid" })),
    ).toContain("Rentang bulan iuran tidak valid");
    expect(renderToStaticMarkup(Feedback({ error: "akses" }))).toContain(
      "Anda tidak memiliki akses",
    );
  });

  it("menampilkan feedback profil dan keamanan akun", () => {
    expect(
      renderToStaticMarkup(Feedback({ success: "profil_diperbarui" })),
    ).toContain("Profil berhasil diperbarui");
    expect(
      renderToStaticMarkup(Feedback({ success: "sandi_diperbarui" })),
    ).toContain("Kata sandi berhasil diperbarui");
    expect(
      renderToStaticMarkup(Feedback({ error: "sandi_salah" })),
    ).toContain("Kata sandi saat ini tidak sesuai");
    expect(
      renderToStaticMarkup(Feedback({ error: "sandi_baru_sama" })),
    ).toContain("harus berbeda dari kata sandi saat ini");
  });
});
