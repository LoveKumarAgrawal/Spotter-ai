"""
Routing service using OpenRouteService (free, no credit card required).
Falls back to a straight-line Haversine estimate if API key is missing.

Sign up at: https://openrouteservice.org/dev/#/signup
"""

import math
import os
import requests
from django.conf import settings


ORS_BASE = "https://api.openrouteservice.org"


# ── Geocoding ─────────────────────────────────────────────────────────────────

def geocode(location: str) -> dict:
    """
    Return {"lat": float, "lon": float, "display_name": str} for a place string.
    Uses ORS geocoding if API key present, otherwise Nominatim (OSM).
    """
    # Always use Nominatim (free, no key required) for geocoding
    url = "https://nominatim.openstreetmap.org/search"
    params = {
        "q":      location,
        "format": "json",
        "limit":  1,
    }
    headers = {"User-Agent": "SpotterAI-TruckingApp/1.0"}
    try:
        resp = requests.get(url, params=params, headers=headers, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        if data:
            return {
                "lat":          float(data[0]["lat"]),
                "lon":          float(data[0]["lon"]),
                "display_name": data[0].get("display_name", location),
            }
    except Exception as exc:
        pass

    raise ValueError(f"Could not geocode location: '{location}'")


# ── Routing ───────────────────────────────────────────────────────────────────

def get_route(origin: dict, destination: dict) -> dict:
    """
    Return routing info between two {lat, lon} points.

    Returns:
        {
            "distance_miles": float,
            "duration_hours": float,
            "geometry":       [[lon, lat], ...]   # polyline coordinates
        }
    """
    api_key = getattr(settings, "ORS_API_KEY", "")

    if api_key:
        return _ors_route(origin, destination, api_key)
    else:
        return _osrm_route(origin, destination)


def _osrm_route(origin: dict, destination: dict) -> dict:
    """Use the public OSRM demo server (no key needed)."""
    coords = f"{origin['lon']},{origin['lat']};{destination['lon']},{destination['lat']}"
    url = f"http://router.project-osrm.org/route/v1/driving/{coords}"
    params = {"overview": "full", "geometries": "geojson"}
    try:
        resp = requests.get(url, params=params, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        route = data["routes"][0]
        distance_m  = route["distance"]
        duration_s  = route["duration"]
        geometry    = route["geometry"]["coordinates"]   # [[lon,lat], ...]
        return {
            "distance_miles": distance_m * 0.000621371,
            "duration_hours": duration_s / 3600,
            "geometry":       geometry,
        }
    except Exception:
        pass

    # Final fallback — Haversine straight line
    return _haversine_route(origin, destination)


def _ors_route(origin: dict, destination: dict, api_key: str) -> dict:
    """Use OpenRouteService directions API."""
    url = f"{ORS_BASE}/v2/directions/driving-hgv"
    headers = {
        "Authorization": api_key,
        "Content-Type":  "application/json",
    }
    body = {
        "coordinates": [
            [origin["lon"],      origin["lat"]],
            [destination["lon"], destination["lat"]],
        ],
        "units": "mi",
    }
    try:
        resp = requests.post(url, json=body, headers=headers, timeout=15)
        resp.raise_for_status()
        data  = resp.json()
        seg   = data["routes"][0]["segments"][0]
        geo   = data["routes"][0]["geometry"]["coordinates"]
        return {
            "distance_miles": seg["distance"],
            "duration_hours": seg["duration"] / 3600,
            "geometry":       geo,
        }
    except Exception:
        return _haversine_route(origin, destination)


def _haversine_route(origin: dict, destination: dict) -> dict:
    """Straight-line distance estimate using Haversine formula."""
    R = 3958.8  # Earth radius in miles
    lat1 = math.radians(origin["lat"])
    lat2 = math.radians(destination["lat"])
    dlat = lat2 - lat1
    dlon = math.radians(destination["lon"] - origin["lon"])
    a    = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    dist = R * 2 * math.asin(math.sqrt(a))

    # Approximate road distance (1.3x straight line)
    road_dist = dist * 1.3
    # Simple straight-line geometry
    geometry = [
        [origin["lon"],      origin["lat"]],
        [destination["lon"], destination["lat"]],
    ]
    return {
        "distance_miles": road_dist,
        "duration_hours": road_dist / 60.0,
        "geometry":       geometry,
    }
