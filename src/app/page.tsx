import { connection } from "next/server";

import {
  PublicSiteFooter,
  PublicSiteHeader,
  PublicTransparency,
} from "@/components/public/public-site";
import { todayJakarta } from "@/features/finance/logic";

export const instant = false;

export default async function HomePage() {
  await connection();
  const year = Number(todayJakarta(new Date()).slice(0, 4));

  return (
    <main className="flex flex-1 flex-col">
      <PublicSiteHeader />

      <section className="mx-auto w-full max-w-6xl px-4 pt-8 pb-5 sm:px-6 sm:pt-12 sm:pb-8">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            Transparansi keuangan RT
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            Ringkasan saldo dan transaksi yang dipublikasikan pengurus untuk
            warga.
          </p>
        </div>
      </section>

      <section
        aria-label="Transparansi keuangan RT"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pb-10 sm:px-6 sm:pb-12"
      >
        <PublicTransparency year={year} />
      </section>

      <PublicSiteFooter />
    </main>
  );
}
