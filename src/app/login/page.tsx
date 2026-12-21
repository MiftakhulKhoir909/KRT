import { getServerSession } from "next-auth";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Wallet } from "lucide-react";

import { LoginForm } from "@/components/auth/login-form";
import { LogoutButton } from "@/components/auth/logout-button";
import { Card, CardContent } from "@/components/ui/card";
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
    <main className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet aria-hidden="true" className="size-4" />
            </span>
            <span className="text-base font-semibold tracking-tight">{APP_NAME}</span>
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Beranda
          </Link>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-8">
        <div className="mb-5 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Masuk ke {APP_NAME}</h1>
          <p className="text-sm text-muted-foreground">
            Gunakan email dan kata sandi dari pengurus.
          </p>
        </div>

        <Card>
          <CardContent>
            <LoginForm pesan={pesan} callbackUrl={safeCallbackUrl} />
          </CardContent>
        </Card>

        {session ? (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-sm text-muted-foreground">
            <p>Sesi Anda belum memiliki akses dashboard.</p>
            <LogoutButton />
          </div>
        ) : null}
      </div>
    </main>
  );
}
