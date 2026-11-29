"""Sensors for Spooner Garage."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import UnitOfLength, UnitOfTime
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import ITEM_STATES, VEHICLE_STATES
from .coordinator import SpoonerGarageConfigEntry, SpoonerGarageCoordinator
from .entity import SpoonerGarageChildEntity, SpoonerGarageEntity

PARALLEL_UPDATES = 0


def _date(value: str | None) -> date | None:
    return date.fromisoformat(value) if value else None


@dataclass(frozen=True, kw_only=True)
class VehicleSensorDescription(SensorEntityDescription):
    value_fn: Callable[[dict[str, Any]], Any]
    attrs_fn: Callable[[dict[str, Any]], dict[str, Any]] | None = None
    exists_fn: Callable[[dict[str, Any]], bool] = lambda _v: True


VEHICLE_SENSORS: tuple[VehicleSensorDescription, ...] = (
    VehicleSensorDescription(
        key="status",
        translation_key="status",
        device_class=SensorDeviceClass.ENUM,
        options=VEHICLE_STATES,
        value_fn=lambda v: v["state"],
        attrs_fn=lambda v: {
            "needs_attention": v.get("attention_count", 0),
            "in_storage": v.get("status") == "in_storage",
        },
    ),
    VehicleSensorDescription(
        key="odometer",
        translation_key="odometer",
        device_class=SensorDeviceClass.DISTANCE,
        native_unit_of_measurement=UnitOfLength.MILES,
        state_class=SensorStateClass.TOTAL_INCREASING,
        suggested_display_precision=0,
        value_fn=lambda v: v.get("odometer"),
        attrs_fn=lambda v: {
            "estimated": v.get("odometer_estimated", False),
            "last_reading": v.get("last_reading_miles"),
            "last_reading_at": v.get("last_reading_at"),
            "average_miles_per_year": v.get("avg_miles_per_year"),
        },
    ),
    VehicleSensorDescription(
        key="next_service",
        translation_key="next_service",
        value_fn=lambda v: (
            f"{v['next_service']['name']}: {v['next_service']['label']}"[:255] if v.get("next_service") else None
        ),
        attrs_fn=lambda v: {
            "service": (v.get("next_service") or {}).get("name"),
            "status": (v.get("next_service") or {}).get("state"),
            "due_date": (v.get("next_service") or {}).get("due_date"),
        },
    ),
    VehicleSensorDescription(
        key="next_service_date",
        translation_key="next_service_date",
        device_class=SensorDeviceClass.DATE,
        value_fn=lambda v: _date((v.get("next_service") or {}).get("due_date")),
        attrs_fn=lambda v: {"service": (v.get("next_service") or {}).get("name")},
    ),
    VehicleSensorDescription(
        key="last_service",
        translation_key="last_service",
        device_class=SensorDeviceClass.DATE,
        value_fn=lambda v: _date((v.get("last_service") or {}).get("date")),
        attrs_fn=lambda v: {
            "description": (v.get("last_service") or {}).get("description"),
            "cost": (v.get("last_service") or {}).get("cost"),
        },
    ),
    VehicleSensorDescription(
        key="generator_hours",
        translation_key="generator_hours",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.HOURS,
        state_class=SensorStateClass.TOTAL_INCREASING,
        suggested_display_precision=0,
        value_fn=lambda v: v.get("generator_hours"),
        exists_fn=lambda v: bool(v.get("is_rv")) or v.get("generator_hours") is not None,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: SpoonerGarageConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    coordinator = entry.runtime_data
    known: set[str] = set()

    @callback
    def _add_new() -> None:
        new: list[SensorEntity] = []
        for vehicle in coordinator.vehicles():
            vid = vehicle["id"]
            for desc in VEHICLE_SENSORS:
                key = f"{vid}:{desc.key}"
                if key not in known and desc.exists_fn(vehicle):
                    known.add(key)
                    new.append(VehicleSensor(coordinator, vid, desc))
            for item in vehicle.get("items", []):
                key = f"{vid}:item:{item['id']}"
                if key not in known:
                    known.add(key)
                    new.append(ServiceItemSensor(coordinator, vid, item["id"]))
            for record in vehicle.get("compliance", []):
                key = f"{vid}:compliance:{record['id']}"
                if key not in known:
                    known.add(key)
                    new.append(ComplianceSensor(coordinator, vid, record["id"]))
        if new:
            async_add_entities(new)

    _add_new()
    entry.async_on_unload(coordinator.async_add_listener(_add_new))


class VehicleSensor(SpoonerGarageEntity, SensorEntity):
    """A per-vehicle summary sensor."""

    entity_description: VehicleSensorDescription

    def __init__(self, coordinator: SpoonerGarageCoordinator, vehicle_id: str, description: VehicleSensorDescription) -> None:
        super().__init__(coordinator, vehicle_id, description.key)
        self.entity_description = description

    @property
    def native_value(self) -> Any:
        return self.entity_description.value_fn(self.vehicle) if self.vehicle else None

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        fn = self.entity_description.attrs_fn
        return fn(self.vehicle) if fn and self.vehicle else None


class ServiceItemSensor(SpoonerGarageChildEntity, SensorEntity):
    """One schedule item (oil change, tire rotation, ...): good / soon / overdue / paused."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ITEM_STATES
    _attr_translation_key = "service_item"

    def __init__(self, coordinator: SpoonerGarageCoordinator, vehicle_id: str, item_id: str) -> None:
        super().__init__(coordinator, vehicle_id, f"item_{item_id}")
        self.item_id = item_id

    def _exists(self) -> bool:
        return self.coordinator.item(self.vehicle_id, self.item_id) is not None

    @property
    def _item(self) -> dict[str, Any]:
        return self.coordinator.item(self.vehicle_id, self.item_id) or {}

    @property
    def name(self) -> str | None:
        return self._item.get("name") or "Service item"

    @property
    def available(self) -> bool:
        return super().available and self._exists()

    @property
    def native_value(self) -> str | None:
        return self._item.get("state")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        item = self._item
        keys = (
            "label", "reason", "miles_left", "days_left", "hours_left", "next_due_miles", "next_due_date",
            "next_due_hours", "projected_due_date", "due_date", "interval_miles", "interval_months",
            "interval_hours", "last_done_date", "last_done_miles", "last_done_hours", "category",
        )
        return {"item_id": self.item_id, **{k: item.get(k) for k in keys}}


class ComplianceSensor(SpoonerGarageChildEntity, SensorEntity):
    """Registration / insurance / inspection expiry date."""

    _attr_device_class = SensorDeviceClass.DATE

    def __init__(self, coordinator: SpoonerGarageCoordinator, vehicle_id: str, compliance_id: str) -> None:
        super().__init__(coordinator, vehicle_id, f"compliance_{compliance_id}")
        self.compliance_id = compliance_id
        record = coordinator.compliance(vehicle_id, compliance_id) or {}
        kind = record.get("type")
        self._attr_translation_key = (
            f"{kind}_expires" if kind in ("registration", "insurance", "inspection") else "document_expires"
        )

    def _exists(self) -> bool:
        return self.coordinator.compliance(self.vehicle_id, self.compliance_id) is not None

    @property
    def _record(self) -> dict[str, Any]:
        return self.coordinator.compliance(self.vehicle_id, self.compliance_id) or {}

    @property
    def available(self) -> bool:
        return super().available and self._exists()

    @property
    def native_value(self) -> date | None:
        return _date(self._record.get("expires_on"))

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        r = self._record
        return {
            "status": r.get("state"),
            "days_left": r.get("days_left"),
            "provider": r.get("provider"),
            "reminder_days": r.get("reminder_days"),
        }
