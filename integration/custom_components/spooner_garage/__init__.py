"""The Spooner Garage integration.

Companion to the Spooner Garage Home Assistant App: every vehicle becomes a device
with status/odometer/next-service sensors, one sensor per schedule item, document
expiry dates, a needs-attention binary sensor, a storage-mode switch, a due-date
calendar, and actions to log mileage, service, fuel, and generator hours.

The App installs and updates this integration itself; don't edit it in place.
"""

from __future__ import annotations

from homeassistant.const import CONF_HOST, CONF_PORT, CONF_TOKEN, Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.typing import ConfigType

from .api import SpoonerGarageApi
from .const import DOMAIN
from .coordinator import SpoonerGarageConfigEntry, SpoonerGarageCoordinator
from .entity import hub_device_info, vehicle_device_identifier
from .services import async_setup_services

PLATFORMS: list[Platform] = [Platform.BINARY_SENSOR, Platform.CALENDAR, Platform.SENSOR, Platform.SWITCH]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    async_setup_services(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: SpoonerGarageConfigEntry) -> bool:
    api = SpoonerGarageApi(
        async_get_clientsession(hass), entry.data[CONF_HOST], entry.data[CONF_PORT], entry.data[CONF_TOKEN]
    )
    coordinator = SpoonerGarageCoordinator(hass, entry, api)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator

    # Parent device for the App itself (vehicles hang off it).
    dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, **hub_device_info(coordinator))

    @callback
    def _remove_deleted_vehicles() -> None:
        """Drop devices for vehicles that were deleted (or retired) in the App."""
        if not coordinator.last_update_success:
            return
        registry = dr.async_get(hass)
        current = {vehicle_device_identifier(coordinator, v["id"]) for v in coordinator.vehicles()}
        hub = (DOMAIN, coordinator.instance_id)
        for device in dr.async_entries_for_config_entry(registry, entry.entry_id):
            ids = {i for i in device.identifiers if i[0] == DOMAIN}
            if hub in ids or ids & current:
                continue
            registry.async_update_device(device.id, remove_config_entry_id=entry.entry_id)

    entry.async_on_unload(coordinator.async_add_listener(_remove_deleted_vehicles))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    _remove_deleted_vehicles()
    return True


async def async_unload_entry(hass: HomeAssistant, entry: SpoonerGarageConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def async_remove_config_entry_device(
    hass: HomeAssistant, entry: SpoonerGarageConfigEntry, device: dr.DeviceEntry
) -> bool:
    """Allow deleting a vehicle device by hand only if the App no longer has that vehicle."""
    coordinator = entry.runtime_data
    if (DOMAIN, coordinator.instance_id) in device.identifiers:
        return False
    current = {vehicle_device_identifier(coordinator, v["id"]) for v in coordinator.vehicles()}
    return not (device.identifiers & current)
