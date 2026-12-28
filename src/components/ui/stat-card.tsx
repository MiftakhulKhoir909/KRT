import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type Tone = "default" | "income" | "expense" | "gold" | "primary";

const toneClasses: Record<Tone, { icon: string; value: string }> = {
  default: {
    icon: "bg-secondary text-secondary-foreground",
    value: "text-foreground",
  },
  income: {
    icon: "bg-income/12 text-income",
    value: "text-income",
  },
  expense: {
    icon: "bg-expense/12 text-expense",
    value: "text-expense",
  },
  gold: {
    icon: "bg-gold/25 text-gold-foreground dark:text-gold",
    value: "text-foreground",
  },
  primary: {
    icon: "bg-primary/10 text-primary",
    value: "text-primary",
  },
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: Tone;
  className?: string;
}) {
  const styles = toneClasses[tone];
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">
          {label}
        </p>
        {Icon ? (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg",
              styles.icon,
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "mt-1.5 text-lg font-bold tabular-nums tracking-tight sm:text-xl",
          styles.value,
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
