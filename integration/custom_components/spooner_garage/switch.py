"""Storage-mode switch for Spooner Garage."""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .api import SpoonerGarageError
from .const import DOMAIN
from .coordinator import SpoonerGarageConfigEntry, SpoonerGarageCoordinator
from .entity import SpoonerGarageEntity

PARALLEL_UPDATES = 1


async def async_setup_entry(
    hass: HomeAssistant,
    entry: SpoonerGarageConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    coordinator = entry.runtime_data
    known: set[str] = set()

    @callback
    def _add_new() -> None:
        new = [StorageModeSwitch(coordinator, v["id"]) for v in coordinator.vehicles() if v["id"] not in known]
        known.update(e.vehicle_id for e in new)
        if new:
            async_add_entities(new)

    _add_new()
    entry.async_on_unload(coordinator.async_add_listener(_add_new))


class StorageModeSwitch(SpoonerGarageEntity, SwitchEntity):
    """In storage: pauses mileage reminders and starts the storage checklist (same as the App's button)."""

    _attr_translation_key = "storage_mode"

    def __init__(self, coordinator: SpoonerGarageCoordinator, vehicle_id: str) -> None:
        super().__init__(coordinator, vehicle_id, "storage_mode")

    @property
    def is_on(self) -> bool | None:
        v = self.vehicle
        return v.get("status") == "in_storage" if v else None

    async def _set(self, stored: bool) -> None:
        try:
            await self.coordinator.api.vehicle_action(self.vehicle_id, "storage", {"stored": stored})
        except SpoonerGarageError as err:
            raise HomeAssistantError(
                translation_domain=DOMAIN, translation_key="action_failed", translation_placeholders={"error": str(err)}
            ) from err
        await self.coordinator.async_request_refresh()

    async def async_turn_on(self, **kwargs: Any) -> None:
        await self._set(True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self._set(False)
