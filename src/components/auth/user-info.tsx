import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS, type RoleCode } from "@/features/auth/roles";

interface UserInfoProps {
  nama: string;
  email: string;
  roles: readonly RoleCode[];
}

export function UserInfo({ nama, email, roles }: UserInfoProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium leading-tight">{nama}</p>
        <p className="truncate text-xs text-muted-foreground">{email}</p>
      </div>
      <div className="flex flex-wrap gap-1">
        {roles.length > 0 ? (
          roles.map((role) => (
            <Badge key={role} variant="secondary" className="px-1.5 text-[10px]">
              {ROLE_LABELS[role]}
            </Badge>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">Tanpa peran</span>
        )}
      </div>
    </div>
  );
}
