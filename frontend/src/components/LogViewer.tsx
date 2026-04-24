import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, Calendar } from "lucide-react";
import clsx from "clsx";
import type { DayLog } from "@/types";

interface LogViewerProps {
  dayLogs: DayLog[];
  logImages: string[];
}

const STATUS_META = {
  OFF_DUTY: { label: "Off Duty",       color: "bg-green-500",  text: "text-green-300",  dot: "#22c55e" },
  SLEEPER:  { label: "Sleeper Berth",  color: "bg-indigo-500", text: "text-indigo-300", dot: "#6366f1" },
  DRIVING:  { label: "Driving",        color: "bg-red-500",    text: "text-red-300",    dot: "#ef4444" },
  ON_DUTY:  { label: "On Duty (ND)",   color: "bg-amber-500",  text: "text-amber-300",  dot: "#eab308" },
} as const;

function formatHour(h: number): string {
  const totalMins = Math.round(h * 60);
  const hh = Math.floor(totalMins / 60) % 24;
  const mm = totalMins % 60;
  const ampm = hh < 12 ? "AM" : "PM";
  const displayH = hh % 12 === 0 ? 12 : hh % 12;
  return `${displayH}:${mm.toString().padStart(2, "0")} ${ampm}`;
}

function formatDuration(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// ── Mini timeline bar ────────────────────────────────────────────────────────

function MiniTimeline({ day }: { day: DayLog }) {
  const statusRows = ["OFF_DUTY", "SLEEPER", "DRIVING", "ON_DUTY"] as const;

  return (
    <div className="space-y-1">
      {statusRows.map((status) => {
        const meta = STATUS_META[status];
        return (
          <div key={status} className="flex items-center gap-2">
            <span className={clsx("text-[10px] w-20 text-right flex-shrink-0", meta.text)}>
              {meta.label}
            </span>
            <div className="flex-1 h-4 bg-slate-700 rounded-sm relative overflow-hidden">
              {day.events
                .filter((e) => e.status === status)
                .map((ev, i) => (
                  <div
                    key={i}
                    className={clsx("absolute top-0 h-full rounded-sm", meta.color)}
                    style={{
                      left: `${(ev.start_hour / 24) * 100}%`,
                      width: `${((ev.end_hour - ev.start_hour) / 24) * 100}%`,
                      minWidth: "1px",
                    }}
                    title={`${ev.note} (${formatHour(ev.start_hour)} – ${formatHour(ev.end_hour)})`}
                  />
                ))}
            </div>
          </div>
        );
      })}

      {/* Hour tick marks */}
      <div className="relative h-3 ml-[88px]">
        {[0, 6, 12, 18, 24].map((h) => (
          <span
            key={h}
            className="absolute text-[9px] text-slate-600 transform -translate-x-1/2"
            style={{ left: `${(h / 24) * 100}%` }}
          >
            {h === 0 ? "Mid" : h === 12 ? "Noon" : h === 24 ? "Mid" : `${h}`}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Day totals ────────────────────────────────────────────────────────────────

function DayTotals({ day }: { day: DayLog }) {
  const totals: Record<string, number> = {};
  for (const ev of day.events) {
    totals[ev.status] = (totals[ev.status] || 0) + (ev.end_hour - ev.start_hour);
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      {(Object.keys(STATUS_META) as (keyof typeof STATUS_META)[]).map((s) => (
        <div
          key={s}
          className="flex items-center gap-2 bg-slate-700/50 rounded-lg px-3 py-2"
        >
          <div
            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
            style={{ background: STATUS_META[s].dot }}
          />
          <div className="min-w-0">
            <p className="text-[10px] text-slate-400 truncate">{STATUS_META[s].label}</p>
            <p className={clsx("text-sm font-bold", STATUS_META[s].text)}>
              {formatDuration(totals[s] || 0)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Event list ────────────────────────────────────────────────────────────────

function EventList({ day }: { day: DayLog }) {
  return (
    <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
      {day.events.map((ev, i) => {
        const meta = STATUS_META[ev.status as keyof typeof STATUS_META];
        return (
          <div
            key={i}
            className="flex items-center gap-3 text-xs bg-slate-700/40 rounded-lg px-3 py-2"
          >
            <div
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ background: meta?.dot ?? "#888" }}
            />
            <span className={clsx("font-medium w-24 flex-shrink-0", meta?.text)}>
              {meta?.label ?? ev.status}
            </span>
            <span className="text-slate-400">
              {formatHour(ev.start_hour)} → {formatHour(ev.end_hour)}
            </span>
            <span className="text-slate-500 ml-auto flex-shrink-0">
              {formatDuration(ev.end_hour - ev.start_hour)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function LogViewer({ dayLogs, logImages }: LogViewerProps) {
  const [activeDay, setActiveDay] = useState(0);
  const [tab, setTab] = useState<"image" | "timeline">("image");

  const day = dayLogs[activeDay];
  const imgSrc = logImages[activeDay];

  const handleDownload = () => {
    if (!imgSrc) return;
    const a = document.createElement("a");
    a.href = imgSrc;
    a.download = `ELD-Log-Day-${activeDay + 1}.png`;
    a.click();
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar size={18} className="text-blue-400" />
          <h3 className="font-semibold text-slate-200">Daily Log Sheets</h3>
          <span className="text-xs bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full">
            {dayLogs.length} day{dayLogs.length !== 1 ? "s" : ""}
          </span>
        </div>

        {/* Download button */}
        {imgSrc && (
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-700"
          >
            <Download size={13} />
            Download Day {activeDay + 1}
          </button>
        )}
      </div>

      {/* Day navigation tabs */}
      <div className="flex gap-1 flex-wrap">
        {dayLogs.map((_, i) => (
          <button
            key={i}
            onClick={() => setActiveDay(i)}
            className={clsx(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
              activeDay === i
                ? "bg-blue-600 text-white shadow-lg shadow-blue-500/20"
                : "bg-slate-700 text-slate-400 hover:bg-slate-600 hover:text-slate-200"
            )}
          >
            Day {i + 1}
          </button>
        ))}
      </div>

      {/* Navigation arrows */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setActiveDay((d) => Math.max(0, d - 1))}
          disabled={activeDay === 0}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="text-xs text-slate-500">
          Day {activeDay + 1} of {dayLogs.length}
        </span>
        <button
          onClick={() => setActiveDay((d) => Math.min(dayLogs.length - 1, d + 1))}
          disabled={activeDay === dayLogs.length - 1}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* View toggle */}
      <div className="flex bg-slate-800 rounded-lg p-1 gap-1">
        {(["image", "timeline"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={clsx(
              "flex-1 py-1.5 text-xs font-medium rounded-md transition-all capitalize",
              tab === t
                ? "bg-slate-600 text-slate-100 shadow-sm"
                : "text-slate-400 hover:text-slate-300"
            )}
          >
            {t === "image" ? "📄 Log Sheet" : "📊 Timeline"}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "image" ? (
        <div className="space-y-3">
          {imgSrc ? (
            <div className="rounded-xl overflow-hidden border border-slate-600 bg-slate-800">
              <img
                src={imgSrc}
                alt={`ELD Log Day ${activeDay + 1}`}
                className="w-full h-auto"
              />
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center bg-slate-800 rounded-xl border border-slate-700">
              <p className="text-slate-500 text-sm">Log image not available</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Mini timeline */}
          <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
              24-Hour Grid — Day {activeDay + 1}
            </h4>
            <MiniTimeline day={day} />
          </div>

          {/* Totals */}
          <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
              Status Totals
            </h4>
            <DayTotals day={day} />
          </div>

          {/* Event list */}
          <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
              Chronological Events
            </h4>
            <EventList day={day} />
          </div>
        </div>
      )}
    </div>
  );
}
