import type { DefaultSession } from "next-auth";

import type { RoleCode } from "@/features/auth/roles";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      roles: RoleCode[];
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    roles?: RoleCode[];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
  }
}
