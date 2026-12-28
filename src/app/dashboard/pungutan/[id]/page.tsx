import Link from "next/link";
import { notFound } from "next/navigation";

import { Feedback } from "@/components/master-data/feedback";
import { Button } from "@/components/ui/button";
import { getMonthlyCollectionDetail, listMonthlyObligations } from "@/features/collections/monthly-queries";
import { changeCollectionCollector, setMonthlyExemption, syncActiveHouseholds } from "@/features/collections/monthly-actions";
import { indonesianMonthName } from "@/features/collections/monthly";
import { formatRupiah } from "@/lib/format";
import { connection } from "next/server";

export const instant = false;

export default async function MonthlyCollectionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sukses?: string; error?: string }>;
}) {
  await connection();
  const [{ id }, messages] = await Promise.all([params, searchParams]);
  const detail = await getMonthlyCollectionDetail(id);
  if (!detail) notFound();

  const obligations = await listMonthlyObligations(id);
  const nominal = detail.type.monthlyNominal ?? detail.type.nominalStandar ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href="/dashboard/pungutan">← Daftar iuran</Link>
      </Button>

      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{detail.type.nama}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {detail.type.startMonth ? indonesianMonthName(`${detail.type.startMonth}-01`) : "—"}
          {detail.type.endMonth ? ` – ${indonesianMonthName(`${detail.type.endMonth}-01`)}` : ""}
        </p>
      </header>

      <Feedback success={messages.sukses} error={messages.error} />

      <dl className="grid grid-cols-2 gap-4 border-y py-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">Nominal/bulan</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{formatRupiah(nominal)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Periode</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{detail.periods.length} bulan</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Rumah aktif</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{detail.activeHouseholdCount}</dd>
        </div>
      </dl>

      <section aria-labelledby="collector-heading" className="space-y-3">
        <div>
          <h2 id="collector-heading" className="font-semibold">Petugas iuran</h2>
          <p className="text-sm text-muted-foreground">
            Satu petugas menangani seluruh periode yang masih dapat diubah.
          </p>
        </div>
        <form action={changeCollectionCollector.bind(null, id)} className="flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="collectorId">Petugas pemungut</label>
          <select
            id="collectorId"
            name="collectorId"
            required
            defaultValue={detail.type.defaultCollectorId ?? ""}
            className="field-select sm:max-w-sm"
          >
            <option value="" disabled>Pilih petugas</option>
            {detail.collectors.map((collector) => (
              <option key={collector.id} value={collector.id}>{collector.nama}</option>
            ))}
          </select>
          <Button type="submit">Ganti petugas</Button>
        </form>
      </section>

      <section aria-labelledby="periods-heading" className="space-y-3">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 id="periods-heading" className="font-semibold">Periode bulanan</h2>
            <p className="text-sm text-muted-foreground">Status dan progres pembayaran per bulan.</p>
          </div>
          <form action={syncActiveHouseholds.bind(null, id)}>
            <Button type="submit" variant="outline" className="w-full sm:w-auto">
              Sinkronkan rumah aktif
            </Button>
          </form>
        </div>

        {detail.periods.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Belum ada periode.</p>
        ) : (
          <>
            <ul className="divide-y divide-border/70 rounded-2xl border border-border bg-card md:hidden">
              {detail.periods.map((period) => (
                <li key={period.id} className="space-y-1.5 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium">{indonesianMonthName(period.tanggalMulai)}</p>
                    <span className="text-xs text-muted-foreground">
                      {period.status === "active" ? "Aktif" : period.status === "closed" ? "Terkunci" : "Draft"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{period.paid ?? 0} / {period.total ?? 0} lunas</span>
                    <span className="text-muted-foreground">{period.collector?.nama ?? "Belum ditugaskan"}</span>
                  </div>
                  <Link href="/dashboard/pengajuan" className="inline-flex min-h-9 items-center text-sm font-medium text-primary">
                    Lihat pengajuan
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto rounded-lg border md:block">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Bulan</th>
                    <th scope="col" className="px-3 py-2 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2 font-medium">Kewajiban</th>
                    <th scope="col" className="px-3 py-2 font-medium">Lunas</th>
                    <th scope="col" className="px-3 py-2 font-medium">Petugas</th>
                    <th scope="col" className="px-3 py-2 font-medium">Pengajuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {detail.periods.map((period) => (
                    <tr key={period.id}>
                      <td className="px-3 py-2 font-medium">{indonesianMonthName(period.tanggalMulai)}</td>
                      <td className="px-3 py-2">{period.status === "active" ? "Aktif" : period.status === "closed" ? "Terkunci" : "Draft"}</td>
                      <td className="px-3 py-2 tabular-nums">{period.total ?? 0}</td>
                      <td className="px-3 py-2 tabular-nums">{period.paid ?? 0}</td>
                      <td className="px-3 py-2">{period.collector?.nama ?? "Belum ditugaskan"}</td>
                      <td className="px-3 py-2">
                        <Button asChild variant="outline" size="sm">
                          <Link href="/dashboard/pengajuan">Lihat</Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="exemptions-heading" className="space-y-3">
        <div>
          <h2 id="exemptions-heading" className="font-semibold">Pengecualian rumah</h2>
          <p className="text-sm text-muted-foreground">
            Setiap pengecualian memerlukan alasan dan tidak dihitung sebagai pembayaran.
          </p>
        </div>
        {obligations.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Belum ada kewajiban rumah.</p>
        ) : (
          <ul className="divide-y divide-border/70 rounded-2xl border border-border bg-card">
            {obligations.map((obligation) => (
              <li key={obligation.id} className="space-y-2.5 px-3 py-2.5 sm:px-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{obligation.householdCode}</p>
                    {obligation.householdName && (
                      <p className="text-sm text-muted-foreground">{obligation.householdName}</p>
                    )}
                    <p className="text-xs text-muted-foreground">{obligation.periodName}</p>
                  </div>
                  {obligation.status === "exempt" && (
                    <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">
                      Dikecualikan
                    </span>
                  )}
                </div>
                {obligation.status === "exempt" ? (
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <p className="min-w-0 text-sm text-muted-foreground">{obligation.alasan}</p>
                    <form action={setMonthlyExemption.bind(null, obligation.id, false)}>
                      <Button type="submit" variant="outline" size="sm" className="min-h-11 w-full sm:min-h-0 sm:w-auto">
                        Hapus pengecualian
                      </Button>
                    </form>
                  </div>
                ) : (
                  <form action={setMonthlyExemption.bind(null, obligation.id, true)} className="flex flex-col gap-2 sm:flex-row">
                    <input
                      name="reason"
                      required
                      maxLength={500}
                      placeholder="Alasan pengecualian"
                      aria-label={`Alasan pengecualian untuk ${obligation.householdCode}`}
                      className="field-select min-w-0 flex-1"
                    />
                    <Button type="submit" variant="outline" size="sm" className="min-h-11 sm:min-h-0">
                      Kecualikan
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
