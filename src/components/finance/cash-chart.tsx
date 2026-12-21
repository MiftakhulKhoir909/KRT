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
      className="h-64 w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            fontSize={11}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            fontSize={11}
            width={64}
            tickFormatter={(value) => formatCompactRupiah(Number(value))}
          />
          <Tooltip
            formatter={(value, name) => [
              formatRupiah(Number(value)),
              name === "pemasukan" ? "Pemasukan" : "Pengeluaran",
            ]}
          />
          <Legend
            formatter={(value) =>
              value === "pemasukan" ? "Pemasukan" : "Pengeluaran"
            }
          />
          <Bar dataKey="pemasukan" fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="pengeluaran" fill="var(--chart-3)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
