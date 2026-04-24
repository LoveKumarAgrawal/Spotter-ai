import { Truck, Clock, AlertTriangle, CheckCircle } from "lucide-react";
import type { DayLog } from "@/types";

interface TripSummaryProps {
  days: DayLog[];
  totalMiles: number;
  cycleUsed: number;
}

function sumStatus(days: DayLog[], status: string): number {
  return days.reduce((acc, day) => {
    return (
      acc +
      day.events
        .filter((e) => e.status === status)
        .reduce((s, e) => s + (e.end_hour - e.start_hour), 0)
    );
  }, 0);
}

function formatH(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  if (mm === 0) return `${hh}h`;
  return `${hh}h ${mm}m`;
}

export default function TripSummary({ days, totalMiles, cycleUsed }: TripSummaryProps) {
  const totalDriving = sumStatus(days, "DRIVING");
  const totalOnDuty  = sumStatus(days, "ON_DUTY");
  const cycleAfter = cycleUsed + totalDriving + totalOnDuty;
  const cycleOk    = cycleAfter <= 70;

  const stats = [
    {
      label: "Total Days",
      value: `${days.length}`,
      sub: `days on road`,
      icon: Truck,
      color: "text-blue-400",
      bg: "bg-blue-500/10 border-blue-500/20",
    },
    {
      label: "Total Miles",
      value: totalMiles.toFixed(0),
      sub: "miles estimated",
      icon: Truck,
      color: "text-purple-400",
      bg: "bg-purple-500/10 border-purple-500/20",
    },
    {
      label: "Drive Time",
      value: formatH(totalDriving),
      sub: "total driving",
      icon: Clock,
      color: "text-red-400",
      bg: "bg-red-500/10 border-red-500/20",
    },
    {
      label: "Cycle After",
      value: formatH(cycleAfter),
      sub: "of 70h used",
      icon: cycleOk ? CheckCircle : AlertTriangle,
      color: cycleOk ? "text-green-400" : "text-amber-400",
      bg: cycleOk
        ? "bg-green-500/10 border-green-500/20"
        : "bg-amber-500/10 border-amber-500/20",
    },
  ];

  return (
    <div className="space-y-4">
      <h3 className="font-semibold text-slate-200 flex items-center gap-2">
        <Truck size={16} className="text-blue-400" />
        Trip Summary
      </h3>

      <div className="grid grid-cols-2 gap-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className={`rounded-xl p-3 border ${s.bg} flex flex-col gap-1`}
            >
              <div className={`flex items-center gap-1.5 text-xs ${s.color}`}>
                <Icon size={12} />
                {s.label}
              </div>
              <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-slate-500">{s.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Cycle gauge */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 space-y-2">
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-400 font-medium">70-Hour Cycle Usage</span>
          <span className={cycleOk ? "text-green-400" : "text-amber-400"}>
            {cycleAfter.toFixed(1)} / 70h
          </span>
        </div>
        <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              cycleOk
                ? "bg-gradient-to-r from-green-600 to-green-400"
                : "bg-gradient-to-r from-amber-600 to-amber-400"
            }`}
            style={{ width: `${Math.min((cycleAfter / 70) * 100, 100)}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-slate-500">
          <span>Start: {formatH(cycleUsed)}</span>
          <span>Remaining: {formatH(Math.max(0, 70 - cycleAfter))}</span>
        </div>
      </div>

      {/* HOS Legend */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
          Status Legend
        </p>
        <div className="space-y-2">
          {[
            { status: "DRIVING",  label: "Driving",        color: "#ef4444", desc: `${formatH(totalDriving)} total` },
            { status: "ON_DUTY",  label: "On Duty (ND)",   color: "#eab308", desc: `${formatH(totalOnDuty)} total` },
            { status: "OFF_DUTY", label: "Off Duty",       color: "#22c55e", desc: "Rest / break" },
            { status: "SLEEPER",  label: "Sleeper Berth",  color: "#6366f1", desc: "10h+ resets" },
          ].map((item) => (
            <div key={item.status} className="flex items-center gap-3">
              <div
                className="w-3 h-3 rounded-sm flex-shrink-0"
                style={{ background: item.color }}
              />
              <span className="text-xs text-slate-300 flex-1">{item.label}</span>
              <span className="text-xs text-slate-500">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
