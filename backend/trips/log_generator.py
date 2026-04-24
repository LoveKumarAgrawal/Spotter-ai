"""
Pillow-based ELD daily log sheet generator.

Draws duty-status lines onto the blank-paper-log.png template image.

Grid assumptions (tune via LOG_GRID_* settings or environment variables):
  - The 24-hour grid spans horizontally across the page.
  - Each of the 4 status rows has a known Y pixel coordinate.
  - A thin colored bar is drawn for each event.
"""

import os
import io
import math
from typing import List, Optional
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from django.conf import settings


# ── Grid calibration constants ────────────────────────────────────────────────
# Calibrated for the 513×518 blank-paper-log.png FMCSA template.
# Row boundaries detected via pixel analysis:
#   Row 1 (Off Duty):  y=154–182  → center y=168
#   Row 2 (Sleeper):   y=184–201  → center y=193
#   Row 3 (Driving):   y=201–218  → center y=210
#   Row 4 (On Duty):   y=218–235  → center y=227
#   Grid X: x=64–491

# X pixel of midnight (left edge of 24-hr grid)
GRID_X_START = int(os.getenv("LOG_GRID_X_START", "64"))
# X pixel of 23:59 (right edge of 24-hr grid)
GRID_X_END   = int(os.getenv("LOG_GRID_X_END",   "491"))
# Total grid width in pixels
GRID_WIDTH   = GRID_X_END - GRID_X_START   # computed

# Y pixel center for each duty-status row (middle of the row band)
ROW_Y = {
    "OFF_DUTY": int(os.getenv("LOG_ROW_OFF_DUTY", "168")),
    "SLEEPER":  int(os.getenv("LOG_ROW_SLEEPER",  "193")),
    "DRIVING":  int(os.getenv("LOG_ROW_DRIVING",  "210")),
    "ON_DUTY":  int(os.getenv("LOG_ROW_ON_DUTY",  "227")),
}

# Height of the drawn bar in pixels
BAR_HEIGHT = int(os.getenv("LOG_BAR_HEIGHT", "8"))

# Colors for each status (RGBA)
STATUS_COLORS = {
    "OFF_DUTY": (34,  197,  94, 220),   # green
    "SLEEPER":  (99,  102, 241, 220),   # indigo
    "DRIVING":  (239,  68,  68, 220),   # red
    "ON_DUTY":  (234, 179,   8, 220),   # amber
}

# Vertical connector line color
CONNECTOR_COLOR = (30, 30, 30, 200)
CONNECTOR_WIDTH = 2


def _hour_to_x(hour: float) -> int:
    """Convert a fractional hour (0–24) to an X pixel coordinate."""
    frac = max(0.0, min(hour, 24.0)) / 24.0
    return GRID_X_START + int(frac * GRID_WIDTH)


def generate_log_image(day_number: int, events: List[dict]) -> bytes:
    """
    Draw a single daily log sheet for `day_number` with the given events.

    Parameters
    ----------
    day_number : int
        1-based day counter (shown in the image header area).
    events : list[dict]
        Each dict: {"status": str, "start_hour": float, "end_hour": float, "note": str}

    Returns
    -------
    bytes  — PNG image bytes suitable for serving or saving.
    """
    template_path = getattr(settings, "LOG_TEMPLATE_PATH", "")

    if template_path and Path(template_path).exists():
        img = Image.open(template_path).convert("RGBA")
    else:
        # Fallback: generate a clean white canvas with a drawn grid
        img = _make_blank_canvas()

    draw = ImageDraw.Draw(img, "RGBA")

    # ── Try to load a font ───────────────────────────────────────────────────
    font_small = _get_font(9)
    font_day   = _get_font(11)

    # ── Write day number ─────────────────────────────────────────────────────
    draw.text((GRID_X_START, ROW_Y["OFF_DUTY"] - 40), f"Day {day_number}", fill=(20, 20, 20, 255), font=font_day)

    # ── Draw each event bar ──────────────────────────────────────────────────
    prev_x: Optional[int] = None
    prev_y: Optional[int] = None

    sorted_events = sorted(events, key=lambda e: e["start_hour"])

    for ev in sorted_events:
        status     = ev["status"]
        start_hour = ev["start_hour"]
        end_hour   = ev["end_hour"]
        note       = ev.get("note", "")

        x1 = _hour_to_x(start_hour)
        x2 = _hour_to_x(end_hour)
        y  = ROW_Y.get(status, ROW_Y["ON_DUTY"])
        color = STATUS_COLORS.get(status, (150, 150, 150, 200))

        half = BAR_HEIGHT // 2

        # Vertical connector from previous event row
        if prev_x is not None and prev_y is not None and prev_y != y:
            draw.line([(x1, prev_y), (x1, y)], fill=CONNECTOR_COLOR, width=CONNECTOR_WIDTH)

        # Horizontal bar
        if x2 > x1:
            draw.rectangle([x1, y - half, x2, y + half], fill=color)

        # Note label (small, inside bar if wide enough)
        if note and (x2 - x1) > 30:
            draw.text((x1 + 3, y - 4), note[:20], fill=(255, 255, 255, 230), font=font_small)

        prev_x = x2
        prev_y = y

    # ── Draw hour tick labels ─────────────────────────────────────────────────
    _draw_hour_ticks(draw, font_small)

    # ── Totals sidebar ────────────────────────────────────────────────────────
    _draw_totals(draw, events, font_small)

    # ── Convert to PNG bytes ─────────────────────────────────────────────────
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="PNG", optimize=True)
    buf.seek(0)
    return buf.read()


def generate_all_logs(day_logs: List[dict]) -> List[bytes]:
    """Generate PNG bytes for every day log."""
    results = []
    for day in day_logs:
        png = generate_log_image(day["day_number"], day["events"])
        results.append(png)
    return results


# ── Internal helpers ──────────────────────────────────────────────────────────

def _get_font(size: int):
    """Try to load a system font; fall back to PIL default."""
    font_paths = [
        "arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for fp in font_paths:
        try:
            return ImageFont.truetype(fp, size)
        except Exception:
            pass
    return ImageFont.load_default()


def _draw_hour_ticks(draw: ImageDraw.ImageDraw, font):
    """Draw subtle hour labels at the top of the grid area."""
    tick_y = ROW_Y["OFF_DUTY"] - 22
    for h in range(0, 25, 2):
        x = _hour_to_x(h)
        label = str(h) if h < 24 else ""
        draw.text((x - 4, tick_y), label, fill=(80, 80, 80, 200), font=font)
        draw.line([(x, tick_y + 10), (x, ROW_Y["ON_DUTY"] + BAR_HEIGHT // 2 + 4)],
                  fill=(180, 180, 180, 180), width=1)


def _draw_totals(draw: ImageDraw.ImageDraw, events: List[dict], font):
    """Draw total hours per status to the right of the grid."""
    totals = {s: 0.0 for s in ROW_Y}
    for ev in events:
        s = ev["status"]
        if s in totals:
            totals[s] += ev["end_hour"] - ev["start_hour"]

    x_label = GRID_X_END + 10
    for status, y in ROW_Y.items():
        hrs = totals[status]
        draw.text((x_label, y - 5), f"{hrs:.2f}h", fill=(30, 30, 30, 230), font=font)


def _make_blank_canvas() -> Image.Image:
    """
    Create a white canvas with a simple grid when no template image is available.
    This matches the approximate dimensions of the blank-paper-log template.
    """
    width, height = 850, 550
    img  = Image.new("RGBA", (width, height), (255, 255, 255, 255))
    draw = ImageDraw.Draw(img)

    # Outer border
    draw.rectangle([10, 10, width - 10, height - 10], outline=(0, 0, 0, 255), width=2)

    # Header
    draw.rectangle([10, 10, width - 10, 60], fill=(20, 40, 80, 255))
    font_hdr = _get_font(14)
    draw.text((20, 25), "DRIVER'S DAILY LOG — ELECTRONIC LOGGING DEVICE RECORD", fill=(255, 255, 255, 255), font=font_hdr)

    # Row labels
    font_lbl = _get_font(9)
    labels = ["1. Off Duty", "2. Sleeper\n   Berth", "3. Driving", "4. On Duty\n   (not driving)"]
    statuses = ["OFF_DUTY", "SLEEPER", "DRIVING", "ON_DUTY"]
    for label, status in zip(labels, statuses):
        y = ROW_Y[status]
        draw.text((12, y - 7), label, fill=(30, 30, 30, 255), font=font_lbl)
        # Row separator
        draw.line([(GRID_X_START - 5, y + BAR_HEIGHT // 2 + 4),
                   (GRID_X_END + 60, y + BAR_HEIGHT // 2 + 4)],
                  fill=(200, 200, 200, 255), width=1)

    # Vertical midnight/noon lines
    for h in range(0, 25):
        x = _hour_to_x(h)
        lw = 2 if h % 6 == 0 else 1
        col = (100, 100, 100, 180) if h % 6 == 0 else (200, 200, 200, 150)
        draw.line([(x, ROW_Y["OFF_DUTY"] - 15), (x, ROW_Y["ON_DUTY"] + BAR_HEIGHT // 2 + 5)],
                  fill=col, width=lw)

    # Remarks area
    draw.text((GRID_X_START, ROW_Y["ON_DUTY"] + 30), "Remarks:", fill=(30, 30, 30, 255), font=font_lbl)
    draw.line([(GRID_X_START, ROW_Y["ON_DUTY"] + 55), (GRID_X_END, ROW_Y["ON_DUTY"] + 55)],
              fill=(180, 180, 180, 255), width=1)

    return img
