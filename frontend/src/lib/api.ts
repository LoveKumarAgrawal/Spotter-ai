import axios from "axios";
import type { TripFormData, TripResult, GeoPoint } from "@/types";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { "Content-Type": "application/json" },
  timeout: 60_000,
});

export async function processTrip(data: TripFormData): Promise<TripResult> {
  const response = await api.post<TripResult>("/trip/process/", data);
  return response.data;
}

export async function geocodeLocation(location: string): Promise<GeoPoint> {
  const response = await api.post<GeoPoint>("/trip/geocode/", { location });
  return response.data;
}
