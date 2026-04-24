# Spotter AI — FMCSA HOS Trip Planner

A full-stack trucking dispatch application that calculates FMCSA-compliant Hours of Service schedules and generates ELD daily log sheets.

## Features

- 🗺️ **Interactive Route Map** — OpenStreetMap via react-leaflet (no API key needed)
- 🚛 **HOS State Machine** — Full FMCSA 70hr/8day property-carrier compliance
- 📋 **ELD Log Generation** — Pillow draws on the `blank-paper-log.png` template
- ⚡ **Real-time Feedback** — Geocoding + routing via OSRM (free, no signup)

## Rules Enforced

| Rule | Value |
|------|-------|
| Max driving per window | 11 hours |
| On-duty window | 14 hours |
| Mandatory break trigger | After 8h driving without 30-min break |
| Daily reset | 10 hours sleeper/off-duty |
| 70-hr cycle restart | 34-hour off-duty |
| Fuel stop | Every 1,000 miles (30 min ON_DUTY) |
| Pickup / Dropoff | 1 hour ON_DUTY each |
| Assumed speed | 60 mph |

---

## Project Structure

```
spotter-ai/
├── backend/
│   ├── spotter_ai/          # Django project
│   │   ├── settings.py
│   │   └── urls.py
│   ├── trips/               # Main app
│   │   ├── hos_algorithm.py # HOS state machine
│   │   ├── routing.py       # Geocoding + OSRM routing
│   │   ├── log_generator.py # Pillow image generation
│   │   ├── views.py         # DRF API views
│   │   └── urls.py
│   ├── assets/
│   │   └── blank-paper-log.png   # ← Copy your template here
│   ├── manage.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/                # Vite + React + TypeScript
    ├── src/
    │   ├── App.tsx           # Root component / main page
    │   ├── main.tsx          # React entry point
    │   ├── index.css         # Tailwind v4 + global styles
    │   ├── components/
    │   │   ├── TripForm.tsx              # Trip input form with cycle slider
    │   │   ├── LocationAutocomplete.tsx  # Nominatim-powered location search
    │   │   ├── TripMap.tsx               # react-leaflet route map
    │   │   ├── LogViewer.tsx             # ELD log sheet viewer + timeline
    │   │   └── TripSummary.tsx           # HOS stats cards + cycle gauge
    │   ├── lib/
    │   │   └── api.ts        # Axios client (VITE_API_URL)
    │   └── types/
    │       └── index.ts      # Shared TypeScript interfaces
    ├── .env.local            # VITE_API_URL=http://localhost:8000
    ├── vite.config.ts
    ├── tsconfig.app.json
    └── package.json
```

---

## Quick Start

### Prerequisites

- Python 3.10+
- Node.js 18+
- (Optional) [OpenRouteService API key](https://openrouteservice.org/dev/#/signup) for truck-specific routing

### 1. Backend Setup

```bash
cd backend

# Create and activate virtual environment
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy template image
# Place blank-paper-log.png into backend/assets/
mkdir -p assets
cp /path/to/blank-paper-log.png assets/

# Configure environment
copy .env.example .env
# Edit .env — add ORS_API_KEY if you have one, set LOG_TEMPLATE_PATH

# Run migrations
python manage.py migrate

# Start server
python manage.py runserver
```

Backend will be available at `http://localhost:8000`

### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
```

Frontend will be available at `http://localhost:5173`

> **Environment:** The frontend reads `VITE_API_URL` from `.env.local`.  
> The default value (`http://localhost:8000`) is already set — no changes needed for local development.

---

## API Reference

### `POST /api/trip/process/`

**Request body:**
```json
{
  "current_location":   "Chicago, IL",
  "pickup_location":    "Indianapolis, IN",
  "dropoff_location":   "Columbus, OH",
  "current_cycle_used": 14.5
}
```

**Response:**
```json
{
  "success": true,
  "route": {
    "current":       { "lat": ..., "lon": ..., "display_name": "..." },
    "pickup":        { "lat": ..., "lon": ..., "display_name": "..." },
    "dropoff":       { "lat": ..., "lon": ..., "display_name": "..." },
    "leg1":          { "distance_miles": 181.2, "duration_hours": 3.02, "geometry": [...] },
    "leg2":          { "distance_miles": 175.5, "duration_hours": 2.93, "geometry": [...] },
    "total_miles":   356.7,
    "full_geometry": [[lon, lat], ...]
  },
  "days": [
    {
      "day_number": 1,
      "events": [
        { "status": "DRIVING", "start_hour": 0.0, "end_hour": 3.02, "note": "Drive to pickup" },
        { "status": "ON_DUTY", "start_hour": 3.02, "end_hour": 4.02, "note": "Pickup (loading)" },
        ...
      ]
    }
  ],
  "log_images": ["data:image/png;base64,..."]
}
```

### `POST /api/trip/geocode/`
```json
{ "location": "Chicago, IL" }
→ { "lat": 41.85, "lon": -87.65, "display_name": "Chicago, Cook County, Illinois, ..." }
```

### `GET /api/health/`
```json
{ "status": "ok", "message": "Spotter AI backend is running." }
```

---

## Log Sheet Template Calibration

The Pillow generator maps hours to X pixels using `LOG_GRID_X_START` and `LOG_GRID_X_END` from your `.env`. The default values match the FMCSA blank-paper-log template. If your template differs, measure the pixel X coordinates of midnight (left) and midnight (right) of the 24-hour grid and update those variables.

Row Y coordinates are similarly configurable via `LOG_ROW_*` environment variables.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Django 4.2 + Django REST Framework |
| Routing | OSRM (free public server) / OpenRouteService |
| Geocoding | Nominatim (OpenStreetMap) |
| Image Gen | Pillow (PIL) |
| Frontend | Vite + React 19 + TypeScript |
| Map | react-leaflet + OpenStreetMap |
| Styling | Tailwind CSS v4 |
| UI Components | lucide-react, react-hot-toast, clsx |
| Location Search | Nominatim autocomplete (built-in, no API key) |
