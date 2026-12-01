"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "@/domain/format";

type Week = { weekStart: string; weekEnd: string; count: number };

export function WeeklyWonChart({ data }: { data: Week[] }) {
  const rows = data.map((w, i) => ({
    ...w,
    label: i === data.length - 1 ? "This week" : formatDate(w.weekStart).replace(/ \d{4}$/, ""),
  }));
  const total = data.reduce((n, w) => n + w.count, 0);

  return (
    <div>
      <div className="mb-1 flex items-baseline gap-2 px-2">
        <span className="text-2xl font-semibold tracking-tight tabular">{total}</span>
        <span className="text-xs text-slate-500">deals won in the last 8 weeks</span>
      </div>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#eef0f3" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} interval="preserveStartEnd" minTickGap={8} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
            <Tooltip
              cursor={{ fill: "#f1f5f9", radius: 6 }}
              contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 4px 12px rgba(16,24,40,0.08)" }}
              labelFormatter={(_, payload) => {
                const w = payload?.[0]?.payload as Week | undefined;
                return w ? `${formatDate(w.weekStart)} – ${formatDate(w.weekEnd)}` : "";
              }}
              formatter={(v) => [`${v} won`, "Deals"]}
            />
            <Bar dataKey="count" fill="#2557e6" radius={[5, 5, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
