import { useState, lazy, Suspense } from "react";
import toast, { Toaster } from "react-hot-toast";
import { Truck, MapPin, AlertCircle } from "lucide-react";
import TripForm from "@/components/TripForm";
import TripSummary from "@/components/TripSummary";
import LogViewer from "@/components/LogViewer";
import { processTrip } from "@/lib/api";
import type { TripResult } from "@/types";

// Lazy-load the map to avoid issues with Leaflet in Vite
const TripMap = lazy(() => import("@/components/TripMap"));

type AppState = "idle" | "loading" | "success" | "error";

export default function App() {
  const [appState, setAppState] = useState<AppState>("idle");
  const [result, setResult] = useState<TripResult | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [cycleUsed, setCycleUsed] = useState(0);

  const handleSubmit = async (formData: {
    current_location: string;
    pickup_location: string;
    dropoff_location: string;
    current_cycle_used: number;
  }) => {
    setAppState("loading");
    setErrorMsg("");
    setCycleUsed(formData.current_cycle_used);

    const toastId = toast.loading("Calculating your trip plan…");

    try {
      const data = await processTrip(formData);
      if (!data.success) {
        throw new Error(data.error || "Unknown error");
      }
      setResult(data);
      setAppState("success");
      toast.success(
        `Route calculated! ${data.days.length} day${data.days.length !== 1 ? "s" : ""} on road.`,
        { id: toastId }
      );

      setTimeout(() => {
        document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { error?: string } }; message?: string };
      const msg =
        anyErr?.response?.data?.error ||
        anyErr?.message ||
        "Failed to process trip. Make sure the backend is running.";
      setErrorMsg(msg);
      setAppState("error");
      toast.error(msg, { id: toastId });
    }
  };

  return (
    <div className="min-h-screen bg-[#0f172a]">
      <Toaster
        position="top-right"
        toastOptions={{
          style: { background: "#1e293b", color: "#e2e8f0", border: "1px solid #334155" },
        }}
      />

      {/* Nav */}
      <nav className="border-b border-slate-800 bg-[#0f172a]/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Truck size={18} className="text-white" />
            </div>
            <div>
              <p className="font-bold text-white text-sm leading-tight">Spotter AI</p>
              <p className="text-[10px] text-slate-400">HOS Trip Planner</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            FMCSA 70hr/8day
          </div>
        </div>
      </nav>

      {/* Hero */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-blue-600/10 rounded-full blur-3xl" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 text-center relative">
          <div className="inline-flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 text-blue-300 text-xs px-4 py-1.5 rounded-full mb-6">
            <span className="w-1.5 h-1.5 bg-blue-400 rounded-full" />
            Property Carrier · 70 hrs/8 days · FMCSA Compliant
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white mb-4 tracking-tight">
            Plan Your Trip.
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-400">
              {" "}Stay Compliant.
            </span>
          </h1>
          <p className="text-slate-400 text-lg max-w-xl mx-auto">
            Enter your route details and instantly get an HOS-compliant trip plan
            with filled ELD daily log sheets.
          </p>
        </div>
      </div>

      {/* Main layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left — Form */}
          <div className="lg:col-span-1">
            <div className="glass rounded-2xl p-6 sticky top-24">
              <div className="flex items-center gap-2 mb-6">
                <MapPin size={16} className="text-blue-400" />
                <h2 className="font-semibold text-slate-200">Trip Details</h2>
              </div>
              <TripForm onSubmit={handleSubmit} loading={appState === "loading"} />

              {/* HOS Rules reference */}
              <div className="mt-6 p-4 bg-slate-800/50 rounded-xl border border-slate-700 space-y-2">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Applied HOS Rules
                </p>
                {[
                  "11-hr driving limit per window",
                  "14-hr on-duty window",
                  "30-min break after 8h drive",
                  "10-hr reset (sleeper berth)",
                  "70-hr/8-day cycle limit",
                  "34-hr restart if cycle exceeded",
                  "Fuel stop every 1,000 miles",
                  "1-hr pickup + 1-hr dropoff",
                ].map((rule) => (
                  <div key={rule} className="flex items-start gap-2 text-xs text-slate-400">
                    <span className="text-blue-400 mt-0.5 flex-shrink-0">✓</span>
                    {rule}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right — Results */}
          <div className="lg:col-span-2 space-y-6" id="results">
            {appState === "idle" && (
              <div className="h-96 flex flex-col items-center justify-center glass rounded-2xl text-center p-8">
                <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-4 border border-slate-700">
                  <Truck size={28} className="text-slate-500" />
                </div>
                <p className="text-slate-300 font-semibold mb-2">Ready to Plan Your Trip</p>
                <p className="text-slate-500 text-sm max-w-sm">
                  Fill in the trip details on the left and click{" "}
                  <em>Calculate HOS Trip Plan</em> to get your route, schedule,
                  and ELD log sheets.
                </p>
              </div>
            )}

            {appState === "loading" && (
              <div className="h-96 flex flex-col items-center justify-center glass rounded-2xl text-center p-8">
                <div className="w-16 h-16 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-center mb-4">
                  <div className="w-8 h-8 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                </div>
                <p className="text-slate-300 font-semibold mb-2">Calculating…</p>
                <p className="text-slate-500 text-sm">
                  Geocoding locations, routing, and simulating HOS schedule
                </p>
              </div>
            )}

            {appState === "error" && (
              <div className="glass rounded-2xl p-6 border border-red-500/30 bg-red-500/5">
                <div className="flex items-start gap-3">
                  <AlertCircle size={20} className="text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-red-300 mb-1">Something went wrong</p>
                    <p className="text-sm text-slate-400">{errorMsg}</p>
                    <p className="text-xs text-slate-500 mt-2">
                      Make sure the Django backend is running on{" "}
                      <code className="bg-slate-800 px-1 py-0.5 rounded text-slate-300">
                        localhost:8000
                      </code>
                    </p>
                  </div>
                </div>
              </div>
            )}

            {appState === "success" && result && (
              <>
                {/* Map */}
                <div className="glass rounded-2xl overflow-hidden" style={{ height: "420px" }}>
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center h-full bg-slate-800">
                        <div className="w-8 h-8 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                      </div>
                    }
                  >
                    <TripMap route={result.route} />
                  </Suspense>
                </div>

                {/* Summary + Logs side by side on large screens */}
                <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
                  <div className="xl:col-span-2 glass rounded-2xl p-6">
                    <TripSummary
                      days={result.days}
                      totalMiles={result.route.total_miles}
                      cycleUsed={cycleUsed}
                    />
                  </div>
                  <div className="xl:col-span-3 glass rounded-2xl p-6">
                    <LogViewer
                      dayLogs={result.days}
                      logImages={result.log_images}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Truck size={14} className="text-blue-400" />
            Spotter AI — FMCSA HOS Trip Planner
          </div>
          <p className="text-xs text-slate-600">
            For planning purposes only. Always verify compliance with current FMCSA regulations.
          </p>
        </div>
      </footer>
    </div>
  );
}
