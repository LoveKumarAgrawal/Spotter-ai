import React from "react";
import { MapPin, Truck, Navigation } from "lucide-react";
import clsx from "clsx";
import LocationAutocomplete from "@/components/LocationAutocomplete";

interface TripFormProps {
  onSubmit: (data: {
    current_location: string;
    pickup_location: string;
    dropoff_location: string;
    current_cycle_used: number;
  }) => void;
  loading: boolean;
}

export default function TripForm({ onSubmit, loading }: TripFormProps) {
  const [form, setForm] = React.useState({
    current_location: "",
    pickup_location: "",
    dropoff_location: "",
    current_cycle_used: 0,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === "current_cycle_used" ? parseFloat(value) || 0 : value,
    }));
  };

  const handleLocationChange = (name: string) => (value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(form);
  };

  const fields = [
    {
      name: "current_location",
      label: "Current Location",
      placeholder: "e.g. Chicago, IL",
      icon: Navigation,
      color: "text-blue-400",
    },
    {
      name: "pickup_location",
      label: "Pickup Location",
      placeholder: "e.g. Indianapolis, IN",
      icon: MapPin,
      color: "text-green-400",
    },
    {
      name: "dropoff_location",
      label: "Dropoff Location",
      placeholder: "e.g. Columbus, OH",
      icon: MapPin,
      color: "text-red-400",
    },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {fields.map((field) => {
        const Icon = field.icon;
        return (
          <div key={field.name} className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-300">
              <Icon size={14} className={field.color} />
              {field.label}
            </label>
            <LocationAutocomplete
              name={field.name}
              value={(form as Record<string, string | number>)[field.name] as string}
              onChange={handleLocationChange(field.name)}
              placeholder={field.placeholder}
              required
              icon={<Icon size={14} className={field.color} />}
            />
          </div>
        );
      })}

      {/* Cycle hours */}
      <div className="space-y-1.5">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-300">
          <Truck size={14} className="text-amber-400" />
          Current Cycle Used (hrs)
          <span className="ml-auto text-xs text-slate-500">0 – 70 hrs</span>
        </label>
        <div className="space-y-2">
          <input
            type="range"
            name="current_cycle_used"
            min={0}
            max={70}
            step={0.5}
            value={form.current_cycle_used}
            onChange={handleChange}
            className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">0h</span>
            <span className="text-lg font-bold text-blue-400">
              {form.current_cycle_used}h
            </span>
            <span className="text-xs text-slate-500">70h</span>
          </div>
          {/* Visual gauge */}
          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
            <div
              className={clsx(
                "h-full rounded-full transition-all duration-300",
                form.current_cycle_used < 40
                  ? "bg-green-500"
                  : form.current_cycle_used < 60
                  ? "bg-amber-500"
                  : "bg-red-500"
              )}
              style={{ width: `${(form.current_cycle_used / 70) * 100}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            Remaining capacity:{" "}
            <span className="text-slate-300 font-medium">
              {(70 - form.current_cycle_used).toFixed(1)}h
            </span>
          </p>
        </div>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={loading}
        className={clsx(
          "w-full py-3.5 px-6 rounded-xl font-semibold text-white text-sm",
          "bg-linear-to-r from-blue-600 to-blue-500",
          "hover:from-blue-500 hover:to-blue-400",
          "focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-slate-900",
          "disabled:opacity-60 disabled:cursor-not-allowed",
          "transition-all duration-200 shadow-lg shadow-blue-500/20",
          "flex items-center justify-center gap-2"
        )}
      >
        {loading ? (
          <>
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Calculating Route…
          </>
        ) : (
          <>
            <Truck size={16} />
            Calculate HOS Trip Plan
          </>
        )}
      </button>
    </form>
  );
}
