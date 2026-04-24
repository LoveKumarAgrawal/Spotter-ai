"""
FMCSA Hours of Service (HOS) Algorithm
Property-carrying driver — 70 hrs / 8 days cycle.

Rules enforced:
  - 11-hour driving limit per duty window
  - 14-hour on-duty window (driving + on-duty, no off-duty breaks extend it)
  - 30-minute OFF_DUTY break required after 8 cumulative hours of driving
  - 10-hour OFF_DUTY/SLEEPER reset after hitting 11h or 14h limit
  - 70-hour cycle limit (with 34-hour restart if exceeded)
  - Fueling stop (30 min ON_DUTY) every 1,000 miles driven
  - 1-hour ON_DUTY at pickup, 1-hour ON_DUTY at dropoff
"""

from dataclasses import dataclass, field
from typing import List, Optional
import math


# ── Status constants ──────────────────────────────────────────────────────────
OFF_DUTY = "OFF_DUTY"
SLEEPER  = "SLEEPER"
DRIVING  = "DRIVING"
ON_DUTY  = "ON_DUTY"          # on-duty, not driving

RESET_DURATION      = 10.0    # hours — daily reset
CYCLE_RESTART       = 34.0    # hours — 70-hr cycle restart
MAX_DRIVING         = 11.0    # hours per window
MAX_WINDOW          = 14.0    # hours from first on-duty
BREAK_TRIGGER       = 8.0     # cumulative driving before mandatory break
BREAK_DURATION      = 0.5     # 30 minutes
FUEL_INTERVAL_MI    = 1_000   # miles between fuel stops
FUEL_DURATION       = 0.5     # 30 minutes
PICKUP_DURATION     = 1.0     # hours
DROPOFF_DURATION    = 1.0     # hours
AVG_SPEED_MPH       = 60.0    # assumed average speed


@dataclass
class Event:
    status: str
    start_hour: float          # absolute hours from trip start (day 0, 00:00)
    end_hour: float
    note: str = ""

    # Convenience helpers
    @property
    def duration(self) -> float:
        return self.end_hour - self.start_hour

    def to_dict(self) -> dict:
        return {
            "status":     self.status,
            "start_hour": round(self.start_hour, 4),
            "end_hour":   round(self.end_hour,   4),
            "note":       self.note,
        }


@dataclass
class DayLog:
    day_number: int            # 1-based
    events: List[Event] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "day_number": self.day_number,
            "events":     [e.to_dict() for e in self.events],
        }


# ── Main simulator ────────────────────────────────────────────────────────────

class HOSSimulator:
    """
    Chronological HOS state machine.

    Parameters
    ----------
    total_miles_to_pickup   : float  — miles from current location to pickup
    total_miles_pickup_drop : float  — miles from pickup to dropoff
    current_cycle_used      : float  — hours already used in the 8-day cycle
    """

    def __init__(
        self,
        total_miles_to_pickup: float,
        total_miles_pickup_drop: float,
        current_cycle_used: float = 0.0,
    ):
        self.miles_to_pickup   = max(0.0, total_miles_to_pickup)
        self.miles_pickup_drop = max(0.0, total_miles_pickup_drop)
        self.cycle_used        = max(0.0, min(current_cycle_used, 70.0))

        # Absolute clock (hours from trip start)
        self.clock: float = 0.0

        # Within-window counters (reset after 10-hr break)
        self.driving_in_window:  float = 0.0   # toward 11-hr limit
        self.window_start:       Optional[float] = None  # for 14-hr limit

        # Break tracker
        self.driving_since_break: float = 0.0  # resets after ≥30 min off

        # Cycle tracker
        self.cycle_hours: float = self.cycle_used

        # Miles since last fuel stop
        self.miles_since_fuel: float = 0.0

        # Collected events (absolute hours)
        self.events: List[Event] = []

    # ── public entry point ────────────────────────────────────────────────────

    def run(self) -> List[DayLog]:
        """
        Simulate the full trip and return a list of DayLog objects.
        """
        # Leg 1 — drive to pickup
        if self.miles_to_pickup > 0:
            self._drive(self.miles_to_pickup, note="Drive to pickup")

        # Pickup activity
        self._on_duty(PICKUP_DURATION, note="Pickup (loading)")

        # Leg 2 — drive to dropoff
        if self.miles_pickup_drop > 0:
            self._drive(self.miles_pickup_drop, note="Drive to dropoff")

        # Dropoff activity
        self._on_duty(DROPOFF_DURATION, note="Dropoff (unloading)")

        return self._build_day_logs()

    # ── private segment helpers ───────────────────────────────────────────────

    def _drive(self, miles: float, note: str = "Driving"):
        """Drive `miles` miles, obeying all HOS limits."""
        remaining_miles = miles

        while remaining_miles > 0.001:
            # ── Check 34-hr cycle restart ─────────────────────────────────
            cycle_remaining = 70.0 - self.cycle_hours
            if cycle_remaining <= 0:
                self._add_event(SLEEPER, CYCLE_RESTART, "34-hr cycle restart")
                self._reset_window()
                # 34-hr restart clears the full 8-day cycle accumulation
                self.cycle_hours = 0.0
                continue

            # ── Check 14-hr window exhaustion ────────────────────────────
            if self.window_start is not None:
                window_used = self.clock - self.window_start
                window_remaining = MAX_WINDOW - window_used
                if window_remaining <= 0:
                    self._do_reset()
                    continue

            # ── Check 11-hr driving limit ─────────────────────────────────
            driving_remaining = MAX_DRIVING - self.driving_in_window
            if driving_remaining <= 0:
                self._do_reset()
                continue

            # ── Check mandatory 30-min break ─────────────────────────────
            if self.driving_since_break >= BREAK_TRIGGER:
                self._add_event(OFF_DUTY, BREAK_DURATION, "Mandatory 30-min break")
                self.driving_since_break = 0.0
                # off-duty break does NOT reset window or driving_in_window
                continue

            # ── Compute max drivable hours this stretch ───────────────────
            max_hours_drive = driving_remaining

            # Can't exceed 14-hr window
            if self.window_start is not None:
                window_used = self.clock - self.window_start
                max_hours_drive = min(max_hours_drive, MAX_WINDOW - window_used)

            # Break trigger ceiling — drive only up to next break threshold
            hours_until_break = BREAK_TRIGGER - self.driving_since_break
            max_hours_drive = min(max_hours_drive, hours_until_break)

            # Don't overshoot a fuel stop
            miles_until_fuel = FUEL_INTERVAL_MI - self.miles_since_fuel
            hours_until_fuel = miles_until_fuel / AVG_SPEED_MPH
            max_hours_drive  = min(max_hours_drive, hours_until_fuel)

            # Cap by remaining miles
            max_hours_by_miles = remaining_miles / AVG_SPEED_MPH
            hours_this_leg     = min(max_hours_drive, max_hours_by_miles)

            if hours_this_leg <= 0.001:
                # Something needs to give — force a reset
                self._do_reset()
                continue

            # ── Drive this stretch ────────────────────────────────────────
            miles_this_leg = hours_this_leg * AVG_SPEED_MPH

            if self.window_start is None:
                self.window_start = self.clock   # first on-duty moment

            self._add_event(DRIVING, hours_this_leg, note)
            self.driving_in_window   += hours_this_leg
            self.driving_since_break += hours_this_leg
            self.cycle_hours         += hours_this_leg
            self.miles_since_fuel    += miles_this_leg
            remaining_miles          -= miles_this_leg

            # ── Check if fuel stop needed ─────────────────────────────────
            if self.miles_since_fuel >= FUEL_INTERVAL_MI - 0.01:
                self._on_duty(FUEL_DURATION, note="Fuel stop")
                self.miles_since_fuel = 0.0

    def _on_duty(self, hours: float, note: str = "On duty"):
        """Add on-duty (not driving) time, checking cycle & window limits."""
        # Check cycle
        if self.cycle_hours + hours > 70.0:
            self._add_event(SLEEPER, CYCLE_RESTART, "34-hr cycle restart")
            self._reset_window()
            self.cycle_hours = 0.0

        if self.window_start is None:
            self.window_start = self.clock

        # Check if this on-duty would blow the 14-hr window
        if self.window_start is not None:
            window_used = self.clock - self.window_start
            if window_used + hours > MAX_WINDOW:
                # Do reset first, then on-duty
                self._do_reset()

        self._add_event(ON_DUTY, hours, note)
        self.cycle_hours += hours

    # ── internal helpers ──────────────────────────────────────────────────────

    def _do_reset(self):
        """10-hour sleeper/off-duty reset."""
        self._add_event(SLEEPER, RESET_DURATION, "10-hr reset")
        self._reset_window()

    def _reset_window(self):
        """Reset the 11/14-hr window clocks."""
        self.driving_in_window   = 0.0
        self.driving_since_break = 0.0
        self.window_start        = None

    def _add_event(self, status: str, duration: float, note: str = ""):
        if duration <= 0:
            return
        event = Event(
            status     = status,
            start_hour = self.clock,
            end_hour   = self.clock + duration,
            note       = note,
        )
        self.events.append(event)
        self.clock += duration

    # ── Day-log builder ───────────────────────────────────────────────────────

    def _build_day_logs(self) -> List[DayLog]:
        """
        Convert the flat absolute-time event list into per-day DayLog objects.
        Each day covers hours [day_offset, day_offset+24).
        Events that cross midnight are split at the boundary.
        """
        if not self.events:
            return []

        total_hours = self.events[-1].end_hour
        num_days    = math.ceil(total_hours / 24) or 1
        day_logs    = [DayLog(day_number=d + 1) for d in range(num_days)]

        for event in self.events:
            seg_start = event.start_hour
            seg_end   = event.end_hour

            while seg_start < seg_end:
                day_idx    = int(seg_start / 24)
                day_offset = day_idx * 24.0
                local_start = seg_start - day_offset
                next_mid    = day_offset + 24.0
                chunk_end   = min(seg_end, next_mid)
                local_end   = chunk_end - day_offset

                if day_idx < len(day_logs):
                    day_logs[day_idx].events.append(
                        Event(
                            status     = event.status,
                            start_hour = round(local_start, 4),
                            end_hour   = round(local_end,   4),
                            note       = event.note,
                        )
                    )

                seg_start = chunk_end

        # Remove empty trailing days
        day_logs = [d for d in day_logs if d.events]
        return day_logs


# ── Convenience wrapper ───────────────────────────────────────────────────────

def simulate_trip(
    miles_to_pickup: float,
    miles_pickup_to_dropoff: float,
    current_cycle_used: float = 0.0,
) -> List[dict]:
    """
    Returns a list of day dicts:
      [
        {
          "day_number": 1,
          "events": [
            {"status": "DRIVING", "start_hour": 0.0, "end_hour": 4.5, "note": "..."},
            ...
          ]
        },
        ...
      ]
    """
    sim = HOSSimulator(miles_to_pickup, miles_pickup_to_dropoff, current_cycle_used)
    day_logs = sim.run()
    return [d.to_dict() for d in day_logs]
