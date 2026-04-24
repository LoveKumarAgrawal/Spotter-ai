// Types for the Spotter AI app

export type DutyStatus = "OFF_DUTY" | "SLEEPER" | "DRIVING" | "ON_DUTY";

export interface HosEvent {
  status: DutyStatus;
  start_hour: number;
  end_hour: number;
  note: string;
}

export interface DayLog {
  day_number: number;
  events: HosEvent[];
}

export interface GeoPoint {
  lat: number;
  lon: number;
  display_name: string;
}

export interface RouteLeg {
  distance_miles: number;
  duration_hours: number;
  geometry: [number, number][]; // [lon, lat]
}

export interface RouteInfo {
  current: GeoPoint;
  pickup: GeoPoint;
  dropoff: GeoPoint;
  leg1: RouteLeg;
  leg2: RouteLeg;
  total_miles: number;
  full_geometry: [number, number][];
}

export interface TripResult {
  success: boolean;
  route: RouteInfo;
  days: DayLog[];
  log_images: string[];
  error?: string;
}

export interface TripFormData {
  current_location: string;
  pickup_location: string;
  dropoff_location: string;
  current_cycle_used: number;
}
