"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatRupiah } from "@/lib/format";

const compactRupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  notation: "compact",
  maximumFractionDigits: 1,
});

function formatCompactRupiah(value: number) {
  return compactRupiah.format(value);
}

export interface CashChartPoint {
  label: string;
  income: number;
  expense: number;
}

export function CashChart({
  data,
  title,
}: {
  data: CashChartPoint[];
  title?: string;
}) {
  const chartData = data.map((point) => ({
    label: point.label,
    pemasukan: point.income,
    pengeluaran: point.expense,
  }));

  return (
    <div
      role="img"
      aria-label={title ?? "Grafik pemasukan dan pengeluaran bulanan"}
      className="h-60 w-full sm:h-72"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid
            strokeDasharray="3 6"
            vertical={false}
            stroke="var(--border)"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            fontSize={11}
            interval="preserveStartEnd"
            minTickGap={12}
            tick={{ fill: "var(--muted-foreground)" }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            fontSize={11}
            width={58}
            tick={{ fill: "var(--muted-foreground)" }}
            tickFormatter={(value) => formatCompactRupiah(Number(value))}
          />
          <Tooltip
            cursor={{ fill: "color-mix(in oklch, var(--primary) 8%, transparent)" }}
            contentStyle={{
              borderRadius: "0.75rem",
              border: "1px solid var(--border)",
              background: "var(--card)",
              color: "var(--foreground)",
              fontSize: "0.75rem",
            }}
            formatter={(value, name) => [
              formatRupiah(Number(value)),
              name === "pemasukan" ? "Pemasukan" : "Pengeluaran",
            ]}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: "0.75rem", paddingTop: "0.25rem" }}
            formatter={(value) =>
              value === "pemasukan" ? "Pemasukan" : "Pengeluaran"
            }
          />
          <Bar dataKey="pemasukan" fill="var(--chart-1)" radius={[6, 6, 2, 2]} />
          <Bar dataKey="pengeluaran" fill="var(--chart-3)" radius={[6, 6, 2, 2]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
