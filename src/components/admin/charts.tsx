"use client";
/**
 * Cel-styled recharts wrappers for the admin dashboard (ink axes, faint grid, bordered tooltip)
 * so the visualizations feel native to Lexigotchi.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useAppTheme } from "@/lib/theme";

const compact = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`;

export interface LineSpec {
  key: string;
  color: string;
  label: string;
}

export function TrendChart<T extends { day: number }>({
  data,
  lines,
  title,
  height = 220,
}: {
  data: T[];
  lines: LineSpec[];
  title: string;
  height?: number;
}) {
  const { isNight } = useAppTheme();
  const ink = isNight ? "#f6efe0" : "#1b1714";
  const tipStyle = {
    backgroundColor: isNight ? "#1d2f3d" : "#fbf4e3",
    border: `2px solid ${isNight ? "#3d5669" : "#1b1714"}`,
    borderRadius: 6,
    fontSize: 12,
    color: ink,
  };
  return (
    <div className="cel rounded-2xl bg-card p-3">
      <div className="mb-2 font-display text-sm font-bold">{title}</div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 4 }}>
          <CartesianGrid stroke={ink} strokeOpacity={isNight ? 0.14 : 0.08} />
          <XAxis dataKey="day" tick={{ fontSize: 11, fill: ink }} stroke={ink} tickFormatter={(d) => `${d + 1}`} />
          <YAxis tick={{ fontSize: 11, fill: ink }} stroke={ink} tickFormatter={compact} width={42} />
          <Tooltip
            formatter={(v: number) => Math.round(v).toLocaleString()}
            labelFormatter={(d) => `day ${Number(d) + 1}`}
            contentStyle={tipStyle}
            labelStyle={{ color: ink, fontWeight: 700 }}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: ink }} />
          {lines.map((l) => (
            <Line key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.color} strokeWidth={2} dot={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal-ish categorical bar chart (e.g. per-letter cap consumption). */
export function BarsChart({
  data,
  title,
  color = "#2a9d8f",
  height = 240,
  colorFor,
}: {
  data: { label: string; value: number }[];
  title: string;
  color?: string;
  height?: number;
  colorFor?: (d: { label: string; value: number }) => string;
}) {
  const { isNight } = useAppTheme();
  const ink = isNight ? "#f6efe0" : "#1b1714";
  const tipStyle = {
    backgroundColor: isNight ? "#1d2f3d" : "#fbf4e3",
    border: `2px solid ${isNight ? "#3d5669" : "#1b1714"}`,
    borderRadius: 6,
    fontSize: 12,
    color: ink,
  };
  return (
    <div className="cel rounded-2xl bg-card p-3">
      <div className="mb-2 font-display text-sm font-bold">{title}</div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 4 }}>
          <CartesianGrid stroke={ink} strokeOpacity={isNight ? 0.14 : 0.08} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: ink }} stroke={ink} interval={0} />
          <YAxis tick={{ fontSize: 11, fill: ink }} stroke={ink} tickFormatter={compact} width={42} />
          <Tooltip
            formatter={(v: number) => Math.round(v).toLocaleString()}
            contentStyle={tipStyle}
            labelStyle={{ color: ink, fontWeight: 700 }}
          />
          <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]}>
            {colorFor && data.map((d, i) => <Cell key={i} fill={colorFor(d)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
