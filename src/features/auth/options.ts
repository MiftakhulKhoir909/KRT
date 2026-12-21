import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import {
  authenticateCredentials,
  getActiveUserIdentity,
  getUserRoles,
} from "./service";
import { LOGIN_PATH } from "./session";

// next-auth v4 membaca NEXTAUTH_URL. AUTH_URL dipertahankan sebagai alias
// agar konfigurasi lingkungan yang sudah disiapkan tetap dapat dipakai.
if (!process.env.NEXTAUTH_URL && process.env.AUTH_URL) {
  process.env.NEXTAUTH_URL = process.env.AUTH_URL;
}

const authOrigin =
  process.env.NEXTAUTH_URL ?? process.env.AUTH_URL ?? "";
const useSecureCookies =
  authOrigin.startsWith("https://") || process.env.VERCEL === "1";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Kata sandi",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Kata sandi", type: "password" },
      },
      async authorize(credentials) {
        return authenticateCredentials(credentials);
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60,
  },
  pages: {
    signIn: LOGIN_PATH,
  },
  secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  cookies: {
    sessionToken: {
      name: useSecureCookies
        ? "__Secure-kasrt.session-token"
        : "kasrt.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
      },
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.sub = user.id;
        token.name = user.name;
        token.email = user.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        const [roles, identity] = await Promise.all([
          getUserRoles(token.sub),
          getActiveUserIdentity(token.sub),
        ]);
        session.user.roles = roles;
        session.user.name = identity?.name ?? token.name ?? session.user.name;
        session.user.email =
          identity?.email ?? token.email ?? session.user.email;
      }
      return session;
    },
  },
};
