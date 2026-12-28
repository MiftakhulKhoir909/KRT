"use client";

import { useEffect, useState } from "react";

import { formatRupiah } from "@/lib/format";

function monthCount(start: string, end: string): number {
  if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end)) return 0;
  const [sy, sm] = start.split("-").map(Number);
  const [ey, em] = end.split("-").map(Number);
  const total = ey * 12 + em - (sy * 12 + sm);
  return total >= 0 ? total + 1 : 0;
}

export function MonthlyCollectionPreview({ householdCount }: { householdCount: number }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [nominal, setNominal] = useState(0);

  useEffect(() => {
    const startInput = document.querySelector<HTMLInputElement>("#bulanMulai");
    const endInput = document.querySelector<HTMLInputElement>("#bulanSelesai");
    const nominalInput = document.querySelector<HTMLInputElement>("#nominalPerBulan");
    const update = () => {
      setStart(startInput?.value ?? "");
      setEnd(endInput?.value ?? "");
      setNominal(Number(nominalInput?.value ?? 0));
    };
    startInput?.addEventListener("input", update);
    endInput?.addEventListener("input", update);
    nominalInput?.addEventListener("input", update);
    update();
    return () => {
      startInput?.removeEventListener("input", update);
      endInput?.removeEventListener("input", update);
      nominalInput?.removeEventListener("input", update);
    };
  }, []);

  const periods = monthCount(start, end);
  const total = periods * householdCount * Math.max(0, nominal);
  return (
    <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-secondary/40 p-3 lg:grid-cols-4">
      <div><p className="text-[11px] text-muted-foreground sm:text-xs">Jumlah periode</p><p className="mt-0.5 text-sm font-semibold">{periods} bulan</p></div>
      <div><p className="text-[11px] text-muted-foreground sm:text-xs">Rentang bulan</p><p className="mt-0.5 text-sm font-semibold">{start && end ? `${start} – ${end}` : "Belum dipilih"}</p></div>
      <div><p className="text-[11px] text-muted-foreground sm:text-xs">Rumah aktif</p><p className="mt-0.5 text-sm font-semibold">{householdCount} rumah</p></div>
      <div><p className="text-[11px] text-muted-foreground sm:text-xs">Total tagihan</p><p className="mt-0.5 text-sm font-semibold">{formatRupiah(total)}</p></div>
    </div>
  );
}
