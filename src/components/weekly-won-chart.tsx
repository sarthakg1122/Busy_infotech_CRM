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
      <div className="mb-2 px-2 text-xs text-slate-500">
        <span className="text-lg font-semibold text-slate-900 tabular">{total}</span> deals won in 8 weeks
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 }}
              labelFormatter={(_, payload) => {
                const w = payload?.[0]?.payload as Week | undefined;
                return w ? `${formatDate(w.weekStart)} – ${formatDate(w.weekEnd)}` : "";
              }}
              formatter={(v) => [`${v} won`, "Deals"]}
            />
            <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={44} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
