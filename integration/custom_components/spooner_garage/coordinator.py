"""Data update coordinator for Spooner Garage."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import SpoonerGarageApi, SpoonerGarageAuthError, SpoonerGarageError
from .const import DOMAIN, SCAN_INTERVAL

_LOGGER = logging.getLogger(__name__)

type SpoonerGarageConfigEntry = ConfigEntry[SpoonerGarageCoordinator]


class SpoonerGarageCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Polls the App for the fleet snapshot."""

    config_entry: SpoonerGarageConfigEntry

    def __init__(self, hass: HomeAssistant, entry: SpoonerGarageConfigEntry, api: SpoonerGarageApi) -> None:
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=SCAN_INTERVAL,
        )
        self.api = api

    async def _async_update_data(self) -> dict[str, Any]:
        try:
            return await self.api.get_state()
        except SpoonerGarageAuthError as err:
            raise ConfigEntryAuthFailed(str(err)) from err
        except SpoonerGarageError as err:
            raise UpdateFailed(f"Could not reach the Spooner Garage App: {err}") from err

    # Convenience lookups -------------------------------------------------

    @property
    def instance_id(self) -> str:
        return self.config_entry.unique_id or self.config_entry.entry_id

    def vehicles(self) -> list[dict[str, Any]]:
        return list((self.data or {}).get("vehicles", []))

    def vehicle(self, vehicle_id: str) -> dict[str, Any] | None:
        return next((v for v in self.vehicles() if v["id"] == vehicle_id), None)

    def item(self, vehicle_id: str, item_id: str) -> dict[str, Any] | None:
        vehicle = self.vehicle(vehicle_id)
        if vehicle is None:
            return None
        return next((i for i in vehicle.get("items", []) if i["id"] == item_id), None)

    def compliance(self, vehicle_id: str, compliance_id: str) -> dict[str, Any] | None:
        vehicle = self.vehicle(vehicle_id)
        if vehicle is None:
            return None
        return next((c for c in vehicle.get("compliance", []) if c["id"] == compliance_id), None)
