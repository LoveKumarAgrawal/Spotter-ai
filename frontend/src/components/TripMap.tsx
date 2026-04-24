import React, { useEffect, useRef } from "react";
import type { RouteInfo } from "@/types";

interface TripMapProps {
  route: RouteInfo;
}

// Status color lookup for stop markers
const STOP_COLORS = {
  current: { color: "#3b82f6", label: "Current", emoji: "📍" },
  pickup:  { color: "#22c55e", label: "Pickup",  emoji: "📦" },
  dropoff: { color: "#ef4444", label: "Dropoff", emoji: "🏁" },
};

export default function TripMap({ route }: TripMapProps) {
  const mapRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [MapComponents, setMapComponents] = React.useState<any>(null);

  // Dynamically import leaflet to avoid SSR issues
  useEffect(() => {
    Promise.all([
      import("react-leaflet"),
      import("leaflet"),
    ]).then(([rl, L]) => {
      // Fix Leaflet default icon path issue
      delete (L.default.Icon.Default.prototype as any)._getIconUrl;
      L.default.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl:       "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl:     "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });
      setMapComponents({ ...rl, L: L.default });
    });
  }, []);

  if (!MapComponents) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-800 rounded-2xl">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-slate-400 text-sm">Loading map…</p>
        </div>
      </div>
    );
  }

  const { MapContainer, TileLayer, Polyline, Marker, Popup } = MapComponents;

  // Convert [lon, lat] → [lat, lon] for Leaflet
  const polylinePositions: [number, number][] = route.full_geometry.map(
    ([lon, lat]) => [lat, lon]
  );

  const stops = [
    { geo: route.current, key: "current" as const },
    { geo: route.pickup,  key: "pickup"  as const },
    { geo: route.dropoff, key: "dropoff" as const },
  ];

  // Center map on midpoint of route
  const midLat = (route.current.lat + route.dropoff.lat) / 2;
  const midLon = (route.current.lon + route.dropoff.lon) / 2;

  return (
    <div className="h-full rounded-2xl overflow-hidden relative" ref={containerRef}>
      <MapContainer
        center={[midLat, midLon]}
        zoom={6}
        style={{ height: "100%", width: "100%" }}
        ref={mapRef}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Route polyline */}
        <Polyline
          positions={polylinePositions}
          pathOptions={{ color: "#3b82f6", weight: 4, opacity: 0.85 }}
        />

        {/* Stop markers */}
        {stops.map(({ geo, key }) => {
          const cfg = STOP_COLORS[key];
          const icon = MapComponents.L.divIcon({
            html: `
              <div style="
                width:36px; height:36px; border-radius:50%;
                background:${cfg.color}; border:3px solid white;
                display:flex; align-items:center; justify-content:center;
                font-size:16px; box-shadow:0 2px 8px rgba(0,0,0,0.4);
              ">
                ${cfg.emoji}
              </div>
            `,
            className: "",
            iconSize: [36, 36],
            iconAnchor: [18, 18],
          });

          return (
            <Marker key={key} position={[geo.lat, geo.lon]} icon={icon}>
              <Popup>
                <div className="text-sm font-semibold">{cfg.label}</div>
                <div className="text-xs text-gray-600 mt-1 max-w-[200px]">
                  {geo.display_name}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Map legend overlay */}
      <div className="absolute bottom-4 left-4 z-[1000] glass rounded-xl p-3 space-y-1.5 pointer-events-none">
        {Object.entries(STOP_COLORS).map(([key, cfg]) => (
          <div key={key} className="flex items-center gap-2 text-xs text-slate-200">
            <div
              className="w-3 h-3 rounded-full flex-shrink-0"
              style={{ background: cfg.color }}
            />
            <span>{cfg.label}</span>
          </div>
        ))}
        <div className="flex items-center gap-2 text-xs text-slate-200 pt-0.5 border-t border-slate-600">
          <div className="w-3 h-0.5 bg-blue-500 flex-shrink-0" />
          <span>Route</span>
        </div>
      </div>

      {/* Distance / time summary */}
      <div className="absolute top-4 right-4 z-[1000] glass rounded-xl p-3 space-y-2 min-w-[160px]">
        <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Trip Summary</p>
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-400">Leg 1</span>
            <span className="text-slate-200 font-medium">
              {route.leg1.distance_miles.toFixed(0)} mi
            </span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-slate-400">Leg 2</span>
            <span className="text-slate-200 font-medium">
              {route.leg2.distance_miles.toFixed(0)} mi
            </span>
          </div>
          <div className="flex justify-between text-xs border-t border-slate-600 pt-1">
            <span className="text-slate-300 font-semibold">Total</span>
            <span className="text-blue-400 font-bold">
              {route.total_miles.toFixed(0)} mi
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
