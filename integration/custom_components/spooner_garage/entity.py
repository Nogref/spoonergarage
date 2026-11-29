"""Base entities for Spooner Garage."""

from __future__ import annotations

from typing import Any

from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, NAME
from .coordinator import SpoonerGarageCoordinator


def hub_device_info(coordinator: SpoonerGarageCoordinator) -> DeviceInfo:
    """The App itself (parent of every vehicle device)."""
    return DeviceInfo(
        identifiers={(DOMAIN, coordinator.instance_id)},
        name=NAME,
        manufacturer="Spooner Garage",
        model="Home Assistant App",
        sw_version=(coordinator.data or {}).get("version"),
        entry_type=DeviceEntryType.SERVICE,
    )


def vehicle_device_identifier(coordinator: SpoonerGarageCoordinator, vehicle_id: str) -> tuple[str, str]:
    return (DOMAIN, f"{coordinator.instance_id}_{vehicle_id}")


def vehicle_device_info(coordinator: SpoonerGarageCoordinator, vehicle: dict[str, Any]) -> DeviceInfo:
    model = " ".join(str(p) for p in (vehicle.get("year"), vehicle.get("model"), vehicle.get("trim")) if p) or None
    return DeviceInfo(
        identifiers={vehicle_device_identifier(coordinator, vehicle["id"])},
        name=vehicle["name"],
        manufacturer=vehicle.get("make") or None,
        model=model,
        serial_number=vehicle.get("vin") or None,
        via_device=(DOMAIN, coordinator.instance_id),
    )


class SpoonerGarageEntity(CoordinatorEntity[SpoonerGarageCoordinator]):
    """An entity that belongs to one vehicle."""

    _attr_has_entity_name = True

    def __init__(self, coordinator: SpoonerGarageCoordinator, vehicle_id: str, key: str) -> None:
        super().__init__(coordinator)
        self.vehicle_id = vehicle_id
        self._attr_unique_id = f"{coordinator.instance_id}_{vehicle_id}_{key}"
        vehicle = coordinator.vehicle(vehicle_id) or {"id": vehicle_id, "name": vehicle_id}
        self._attr_device_info = vehicle_device_info(coordinator, vehicle)

    @property
    def vehicle(self) -> dict[str, Any]:
        return self.coordinator.vehicle(self.vehicle_id) or {}

    @property
    def available(self) -> bool:
        return super().available and self.coordinator.vehicle(self.vehicle_id) is not None


class SpoonerGarageChildEntity(SpoonerGarageEntity):
    """An entity for a schedule item or compliance record that can be deleted in the App.

    When its record disappears, the entity removes itself from the registry instead
    of lingering as "unavailable".
    """

    def _exists(self) -> bool:
        raise NotImplementedError

    def _handle_coordinator_update(self) -> None:
        if self.coordinator.last_update_success and self.coordinator.vehicle(self.vehicle_id) is not None and not self._exists():
            registry = er.async_get(self.hass)
            if self.registry_entry is not None:
                registry.async_remove(self.entity_id)
            else:
                self.hass.async_create_task(self.async_remove(force_remove=True))
            return
        super()._handle_coordinator_update()
