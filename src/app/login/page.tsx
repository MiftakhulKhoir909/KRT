import { getServerSession } from "next-auth";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, ShieldCheck, Users, Wallet } from "lucide-react";

import { LoginForm } from "@/components/auth/login-form";
import { LogoutButton } from "@/components/auth/logout-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { authOptions } from "@/features/auth/options";
import {
  getDashboardAccess,
  resolvePostLoginPath,
  sanitizeCallbackUrl,
} from "@/features/auth/session";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Masuk",
};

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  await connection();

  const { error, callbackUrl } = await searchParams;
  const session = await getServerSession(authOptions);
  const access = getDashboardAccess(session);

  if (access.ok) {
    redirect(
      resolvePostLoginPath(access.session.user.roles ?? [], callbackUrl),
    );
  }

  const pesan =
    error === "tanpa_akses"
      ? "Akun Anda belum memiliki peran yang dikenal. Hubungi pengelola aplikasi."
      : error === "CredentialsSignin"
        ? "Email atau kata sandi salah."
        : undefined;
  const safeCallbackUrl = sanitizeCallbackUrl(callbackUrl) ?? undefined;

  return (
    <main className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="hero-card relative hidden flex-col justify-between p-10 lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 text-gold">
            <Wallet aria-hidden="true" className="size-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">{APP_NAME}</span>
        </div>

        <div className="max-w-md space-y-4">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">
            Kas warga yang tertib dan terbuka.
          </h2>
          <p className="text-sm leading-relaxed text-primary-foreground/80">
            Catat iuran, periksa pengajuan, dan bagikan ringkasan keuangan
            kepada warga dalam satu tempat.
          </p>
          <ul className="space-y-3 pt-2 text-sm text-primary-foreground/90">
            <li className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-white/10">
                <Wallet aria-hidden="true" className="size-4" />
              </span>
              Pencatatan iuran dan buku kas yang rapi.
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-white/10">
                <ShieldCheck aria-hidden="true" className="size-4" />
              </span>
              Akses menu sesuai peran pengurus.
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-white/10">
                <Users aria-hidden="true" className="size-4" />
              </span>
              Ringkasan keuangan untuk warga.
            </li>
          </ul>
        </div>

        <p className="text-xs text-primary-foreground/60">
          {APP_NAME} · Transparansi keuangan warga
        </p>
      </section>

      <section className="flex flex-1 flex-col">
        <header className="border-b border-border/70">
          <div className="mx-auto flex h-16 w-full max-w-lg items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Wallet aria-hidden="true" className="size-4" />
              </span>
              <span className="text-base font-bold tracking-tight">{APP_NAME}</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Beranda
            </Link>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:px-6">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight">
              Masuk ke {APP_NAME}
            </h1>
            <p className="text-sm text-muted-foreground">
              Gunakan email dan kata sandi dari pengurus.
            </p>
          </div>

          <Card>
            <CardHeader className="sr-only">
              <CardTitle>Formulir masuk</CardTitle>
              <CardDescription>Akses dashboard pengurus {APP_NAME}</CardDescription>
            </CardHeader>
            <CardContent>
              <LoginForm pesan={pesan} callbackUrl={safeCallbackUrl} />
            </CardContent>
          </Card>

          {session ? (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-3 text-sm text-muted-foreground">
              <p>Sesi Anda belum memiliki akses dashboard.</p>
              <LogoutButton />
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
