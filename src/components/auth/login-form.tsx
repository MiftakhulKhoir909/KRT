"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { getSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema, type LoginInput } from "@/features/auth/schemas";
import {
  resolvePostLoginPath,
  sanitizeCallbackUrl,
} from "@/features/auth/session";

export function LoginForm({
  pesan,
  callbackUrl,
}: {
  pesan?: string;
  callbackUrl?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const safeCallbackUrl = sanitizeCallbackUrl(callbackUrl);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (!result || result.error || result.ok === false) {
        setError(
          result?.error === "CredentialsSignin"
            ? "Email atau kata sandi salah."
            : "Login gagal. Periksa email dan kata sandi Anda.",
        );
        return;
      }

      const session = await getSession();
      if (!session?.user?.id) {
        setError("Sesi login tidak dapat dibuat. Silakan coba lagi.");
        return;
      }

      if (!session.user.roles || session.user.roles.length === 0) {
        router.push("/login?error=tanpa_akses");
        router.refresh();
        return;
      }

      const destination = resolvePostLoginPath(
        session.user.roles,
        safeCallbackUrl,
      );
      router.replace(destination);
      router.refresh();
    } catch {
      setError("Login gagal. Silakan coba lagi.");
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {pesan ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm leading-relaxed text-destructive"
        >
          {pesan}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm leading-relaxed text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="email" className="text-sm font-medium">
          Email
        </Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="nama@contoh.id"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...register("email")}
        />
        {errors.email ? (
          <p id="email-error" className="text-sm text-destructive">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="password" className="text-sm font-medium">
          Kata sandi
        </Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "password-error" : undefined}
          {...register("password")}
        />
        {errors.password ? (
          <p id="password-error" className="text-sm text-destructive">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Memeriksa..." : "Masuk"}
      </Button>
    </form>
  );
}
