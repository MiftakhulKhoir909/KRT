"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getLogoutOptions } from "@/features/auth/session";
import { cn } from "@/lib/utils";

export function LogoutButton({ className }: { className?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn(className)}
      onClick={() => void signOut(getLogoutOptions())}
    >
      <LogOut aria-hidden="true" className="size-4" />
      Keluar
    </Button>
  );
}
