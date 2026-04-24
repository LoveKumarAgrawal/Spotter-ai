"""
Django REST Framework views for the trips app.
"""

import base64
import json
import os
import traceback
from django.http import JsonResponse, HttpResponse
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .routing import geocode, get_route
from .hos_algorithm import simulate_trip
from .log_generator import generate_all_logs


@api_view(["GET"])
def health_check(request):
    """Simple health-check endpoint."""
    return Response({"status": "ok", "message": "Spotter AI backend is running."})


@api_view(["POST"])
def process_trip(request):
    """
    POST /api/trip/process/

    Body (JSON):
    {
        "current_location":  "Chicago, IL",
        "pickup_location":   "Indianapolis, IN",
        "dropoff_location":  "Columbus, OH",
        "current_cycle_used": 14.5
    }

    Response:
    {
        "success": true,
        "route": {
            "current": {"lat", "lon", "display_name"},
            "pickup":  {"lat", "lon", "display_name"},
            "dropoff": {"lat", "lon", "display_name"},
            "leg1": {"distance_miles", "duration_hours", "geometry"},
            "leg2": {"distance_miles", "duration_hours", "geometry"},
            "total_miles": float,
            "full_geometry": [[lon, lat], ...]
        },
        "days": [
            {
                "day_number": 1,
                "events": [
                    {"status": "DRIVING", "start_hour": 0.0, "end_hour": 4.5, "note": "..."},
                    ...
                ]
            },
            ...
        ],
        "log_images": ["data:image/png;base64,...", ...]   // one per day
    }
    """
    data = request.data

    # ── Validate inputs ───────────────────────────────────────────────────────
    required = ["current_location", "pickup_location", "dropoff_location"]
    for field in required:
        if not data.get(field, "").strip():
            return Response(
                {"success": False, "error": f"'{field}' is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

    try:
        cycle_used = float(data.get("current_cycle_used", 0))
        if not (0 <= cycle_used <= 70):
            raise ValueError("Cycle used must be between 0 and 70.")
    except (TypeError, ValueError) as exc:
        return Response(
            {"success": False, "error": str(exc)},
            status=status.HTTP_400_BAD_REQUEST,
        )

    # ── Geocoding ─────────────────────────────────────────────────────────────
    try:
        current_geo = geocode(data["current_location"])
        pickup_geo  = geocode(data["pickup_location"])
        dropoff_geo = geocode(data["dropoff_location"])
    except ValueError as exc:
        return Response(
            {"success": False, "error": str(exc)},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except Exception as exc:
        return Response(
            {"success": False, "error": f"Geocoding failed: {exc}"},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    # ── Routing ───────────────────────────────────────────────────────────────
    try:
        leg1 = get_route(current_geo, pickup_geo)   # current → pickup
        leg2 = get_route(pickup_geo,  dropoff_geo)  # pickup  → dropoff
    except Exception as exc:
        return Response(
            {"success": False, "error": f"Routing failed: {exc}"},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    total_miles = leg1["distance_miles"] + leg2["distance_miles"]

    # Merge geometries (avoid duplicating the pickup point)
    full_geometry = leg1["geometry"] + leg2["geometry"][1:]

    route_info = {
        "current": current_geo,
        "pickup":  pickup_geo,
        "dropoff": dropoff_geo,
        "leg1":    leg1,
        "leg2":    leg2,
        "total_miles": round(total_miles, 2),
        "full_geometry": full_geometry,
    }

    # ── HOS Simulation ────────────────────────────────────────────────────────
    day_logs = simulate_trip(
        miles_to_pickup          = leg1["distance_miles"],
        miles_pickup_to_dropoff  = leg2["distance_miles"],
        current_cycle_used       = cycle_used,
    )

    # ── Log Image Generation ──────────────────────────────────────────────────
    try:
        png_list   = generate_all_logs(day_logs)
        log_images = [
            f"data:image/png;base64,{base64.b64encode(png).decode()}"
            for png in png_list
        ]
    except Exception as exc:
        # Non-fatal — return data without images
        log_images = []

    return Response(
        {
            "success":    True,
            "route":      route_info,
            "days":       day_logs,
            "log_images": log_images,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["POST"])
def geocode_location(request):
    """
    POST /api/trip/geocode/
    Body: {"location": "Chicago, IL"}
    Returns: {"lat": ..., "lon": ..., "display_name": ...}
    """
    location = request.data.get("location", "").strip()
    if not location:
        return Response({"error": "location is required"}, status=400)
    try:
        result = geocode(location)
        return Response(result)
    except Exception as exc:
        return Response({"error": str(exc)}, status=400)
