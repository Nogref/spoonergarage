"""Binary sensors for Spooner Garage."""

from __future__ import annotations

from typing import Any

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import SpoonerGarageConfigEntry, SpoonerGarageCoordinator
from .entity import SpoonerGarageEntity

PARALLEL_UPDATES = 0


async def async_setup_entry(
    hass: HomeAssistant,
    entry: SpoonerGarageConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    coordinator = entry.runtime_data
    known: set[str] = set()

    @callback
    def _add_new() -> None:
        new = [NeedsAttentionSensor(coordinator, v["id"]) for v in coordinator.vehicles() if v["id"] not in known]
        known.update(e.vehicle_id for e in new)
        if new:
            async_add_entities(new)

    _add_new()
    entry.async_on_unload(coordinator.async_add_listener(_add_new))


class NeedsAttentionSensor(SpoonerGarageEntity, BinarySensorEntity):
    """On when anything on the vehicle is due soon, overdue, or expiring."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_translation_key = "needs_attention"

    def __init__(self, coordinator: SpoonerGarageCoordinator, vehicle_id: str) -> None:
        super().__init__(coordinator, vehicle_id, "needs_attention")

    @property
    def is_on(self) -> bool | None:
        v = self.vehicle
        if not v:
            return None
        return v.get("state") in ("soon", "overdue") or (v.get("attention_count") or 0) > 0

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        v = self.vehicle
        if not v:
            return None
        items = [
            {"name": i["name"], "status": i["state"], "detail": i.get("label")}
            for i in v.get("items", [])
            if i.get("state") in ("soon", "overdue")
        ]
        items += [
            {"name": f"{c['type'].capitalize()} expiring", "status": c["state"], "detail": c.get("expires_on")}
            for c in v.get("compliance", [])
            if c.get("state") in ("soon", "overdue")
        ]
        return {"items": items}
