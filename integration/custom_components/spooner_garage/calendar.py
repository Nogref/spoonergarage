"""Due-date calendar for Spooner Garage."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity
from homeassistant.util import dt as dt_util

from .coordinator import SpoonerGarageConfigEntry, SpoonerGarageCoordinator
from .entity import hub_device_info

PARALLEL_UPDATES = 0

COMPLIANCE_LABELS = {"registration": "Registration", "insurance": "Insurance", "inspection": "Inspection"}
MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


async def async_setup_entry(
    hass: HomeAssistant,
    entry: SpoonerGarageConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities([DueDatesCalendar(entry.runtime_data)])


def _all_day(day: date, summary: str, description: str, uid: str) -> CalendarEvent:
    return CalendarEvent(start=day, end=day + timedelta(days=1), summary=summary, description=description, uid=uid)


def build_events(data: dict[str, Any], start: date, end: date) -> list[CalendarEvent]:
    """All due dates that fall in [start, end)."""
    events: list[CalendarEvent] = []
    for v in data.get("vehicles", []):
        name = v["name"]
        for item in v.get("items", []):
            if item.get("state") == "paused" or not item.get("due_date"):
                continue
            day = date.fromisoformat(item["due_date"])
            if not start <= day < end:
                continue
            projected = item.get("projected_due_date") == item["due_date"] and item.get("next_due_date") != item["due_date"]
            details = [item.get("label") or ""]
            if projected and item.get("next_due_miles"):
                details.append(f"Estimated from mileage: due at {item['next_due_miles']:,} mi.")
            events.append(
                _all_day(day, f"{name}: {item['name']}", "\n".join(d for d in details if d), f"{v['id']}-item-{item['id']}")
            )
        for c in v.get("compliance", []):
            if not c.get("expires_on"):
                continue
            day = date.fromisoformat(c["expires_on"])
            if start <= day < end:
                label = COMPLIANCE_LABELS.get(c["type"], c["type"].capitalize())
                desc = f"{label} expires" + (f" ({c['provider']})" if c.get("provider") else "")
                events.append(_all_day(day, f"{name}: {label} expires", desc, f"{v['id']}-compliance-{c['id']}"))
        # Seasonal reminders on the 1st of the chosen month.
        for key, verb in (("winterize_month", "Winterize"), ("dewinterize_month", "De-winterize")):
            month = v.get(key)
            if not month:
                continue
            for year in range(start.year, end.year + 1):
                day = date(year, int(month), 1)
                if start <= day < end:
                    events.append(
                        _all_day(day, f"{verb} {name}", f"{MONTHS[int(month) - 1]} seasonal reminder", f"{v['id']}-{key}-{year}")
                    )
    events.sort(key=lambda e: (e.start, e.summary))
    return events


class DueDatesCalendar(CoordinatorEntity[SpoonerGarageCoordinator], CalendarEntity):
    """Service due dates (date-based and projected from mileage), document expirations, and seasonal tasks."""

    _attr_has_entity_name = True
    _attr_translation_key = "due_dates"

    def __init__(self, coordinator: SpoonerGarageCoordinator) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.instance_id}_due_dates"
        self._attr_device_info = hub_device_info(coordinator)

    @property
    def event(self) -> CalendarEvent | None:
        today = dt_util.now().date()
        upcoming = build_events(self.coordinator.data or {}, today - timedelta(days=1), today + timedelta(days=800))
        return next((e for e in upcoming if e.end > today), None)

    async def async_get_events(self, hass: HomeAssistant, start_date: datetime, end_date: datetime) -> list[CalendarEvent]:
        start = dt_util.as_local(start_date).date()
        end = dt_util.as_local(end_date).date() + timedelta(days=1)
        return [e for e in build_events(self.coordinator.data or {}, start - timedelta(days=1), end) if e.end > start]
