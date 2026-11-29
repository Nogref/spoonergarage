"""Actions (services) for Spooner Garage: log mileage, service, fuel, generator hours."""

from __future__ import annotations

from datetime import date
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .api import SpoonerGarageError, SpoonerGarageRequestError
from .const import (
    ATTR_COST,
    ATTR_DATE,
    ATTR_DESCRIPTION,
    ATTR_GALLONS,
    ATTR_HOURS,
    ATTR_MILES,
    ATTR_ODOMETER,
    ATTR_SERVICE_ITEM,
    ATTR_TOTAL_COST,
    ATTR_VEHICLE,
    ATTR_VENDOR,
    DOMAIN,
    SERVICE_LOG_FUEL,
    SERVICE_LOG_ODOMETER,
    SERVICE_LOG_SERVICE,
    SERVICE_SET_GENERATOR_HOURS,
)
from .coordinator import SpoonerGarageCoordinator

_positive = vol.All(vol.Coerce(float), vol.Range(min=0, min_included=False))
_non_negative = vol.All(vol.Coerce(float), vol.Range(min=0))

SCHEMA_LOG_ODOMETER = vol.Schema(
    {
        vol.Required(ATTR_VEHICLE): cv.string,
        vol.Required(ATTR_MILES): _positive,
        vol.Optional(ATTR_DATE): cv.date,
    }
)
SCHEMA_LOG_SERVICE = vol.Schema(
    {
        vol.Optional(ATTR_VEHICLE): cv.string,
        vol.Optional(ATTR_SERVICE_ITEM): cv.entity_id,
        vol.Optional(ATTR_DESCRIPTION): vol.All(cv.string, vol.Length(max=300)),
        vol.Optional(ATTR_DATE): cv.date,
        vol.Optional(ATTR_ODOMETER): _positive,
        vol.Optional(ATTR_COST): _non_negative,
        vol.Optional(ATTR_VENDOR): vol.All(cv.string, vol.Length(max=120)),
    }
)
SCHEMA_LOG_FUEL = vol.Schema(
    {
        vol.Required(ATTR_VEHICLE): cv.string,
        vol.Required(ATTR_GALLONS): _positive,
        vol.Optional(ATTR_TOTAL_COST): _non_negative,
        vol.Optional(ATTR_ODOMETER): _positive,
        vol.Optional(ATTR_DATE): cv.date,
    }
)
SCHEMA_SET_GENERATOR_HOURS = vol.Schema(
    {
        vol.Required(ATTR_VEHICLE): cv.string,
        vol.Required(ATTR_HOURS): _non_negative,
    }
)


def _validation_error(key: str, **placeholders: str) -> ServiceValidationError:
    return ServiceValidationError(translation_domain=DOMAIN, translation_key=key, translation_placeholders=placeholders)


def _resolve_vehicle(hass: HomeAssistant, device_id: str) -> tuple[SpoonerGarageCoordinator, str]:
    """Map a vehicle device to (coordinator, vehicle id)."""
    device = dr.async_get(hass).async_get(device_id)
    if device is None:
        raise _validation_error("unknown_vehicle", vehicle=device_id)
    for entry_id in device.config_entries:
        entry = hass.config_entries.async_get_entry(entry_id)
        if entry is None or entry.domain != DOMAIN:
            continue
        if entry.state is not ConfigEntryState.LOADED:
            raise _validation_error("not_loaded")
        coordinator: SpoonerGarageCoordinator = entry.runtime_data
        for domain, identifier in device.identifiers:
            prefix = f"{coordinator.instance_id}_"
            if domain == DOMAIN and identifier.startswith(prefix):
                vehicle_id = identifier[len(prefix):]
                if coordinator.vehicle(vehicle_id) is not None:
                    return coordinator, vehicle_id
    raise _validation_error("unknown_vehicle", vehicle=device.name_by_user or device.name or device_id)


def _resolve_item_entity(hass: HomeAssistant, entity_id: str) -> tuple[str, str]:
    """Return (device id, item id) for a schedule-item sensor."""
    entity = er.async_get(hass).async_get(entity_id)
    state = hass.states.get(entity_id)
    item_id = state.attributes.get("item_id") if state else None
    if entity is None or entity.platform != DOMAIN or not item_id or entity.device_id is None:
        raise _validation_error("not_a_service_item", entity=entity_id)
    return entity.device_id, item_id


def _iso(value: date | None) -> str | None:
    return value.isoformat() if value else None


def _clean(payload: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in payload.items() if v is not None}


async def _run(coordinator: SpoonerGarageCoordinator, vehicle_id: str, action: str, payload: dict[str, Any]) -> None:
    try:
        await coordinator.api.vehicle_action(vehicle_id, action, _clean(payload))
    except SpoonerGarageRequestError as err:
        raise _validation_error("rejected", error=str(err)) from err
    except SpoonerGarageError as err:
        raise HomeAssistantError(
            translation_domain=DOMAIN, translation_key="action_failed", translation_placeholders={"error": str(err)}
        ) from err
    await coordinator.async_request_refresh()


@callback
def async_setup_services(hass: HomeAssistant) -> None:
    """Register the integration's actions (once, regardless of how many entries)."""

    async def log_odometer(call: ServiceCall) -> None:
        coordinator, vehicle_id = _resolve_vehicle(hass, call.data[ATTR_VEHICLE])
        await _run(
            coordinator, vehicle_id, "odometer", {"miles": call.data[ATTR_MILES], "date": _iso(call.data.get(ATTR_DATE))}
        )

    async def log_service(call: ServiceCall) -> None:
        item_id = None
        device_id = call.data.get(ATTR_VEHICLE)
        if ATTR_SERVICE_ITEM in call.data:
            item_device, item_id = _resolve_item_entity(hass, call.data[ATTR_SERVICE_ITEM])
            if device_id and device_id != item_device:
                raise _validation_error("item_vehicle_mismatch")
            device_id = item_device
        if not device_id:
            raise _validation_error("vehicle_required")
        if not item_id and not call.data.get(ATTR_DESCRIPTION):
            raise _validation_error("item_or_description")
        coordinator, vehicle_id = _resolve_vehicle(hass, device_id)
        await _run(
            coordinator,
            vehicle_id,
            "service",
            {
                "item_id": item_id,
                "description": call.data.get(ATTR_DESCRIPTION),
                "date": _iso(call.data.get(ATTR_DATE)),
                "odometer": call.data.get(ATTR_ODOMETER),
                "cost": call.data.get(ATTR_COST),
                "vendor": call.data.get(ATTR_VENDOR),
            },
        )

    async def log_fuel(call: ServiceCall) -> None:
        coordinator, vehicle_id = _resolve_vehicle(hass, call.data[ATTR_VEHICLE])
        await _run(
            coordinator,
            vehicle_id,
            "fuel",
            {
                "gallons": call.data[ATTR_GALLONS],
                "total_cost": call.data.get(ATTR_TOTAL_COST),
                "odometer": call.data.get(ATTR_ODOMETER),
                "date": _iso(call.data.get(ATTR_DATE)),
            },
        )

    async def set_generator_hours(call: ServiceCall) -> None:
        coordinator, vehicle_id = _resolve_vehicle(hass, call.data[ATTR_VEHICLE])
        await _run(coordinator, vehicle_id, "generator-hours", {"hours": call.data[ATTR_HOURS]})

    hass.services.async_register(DOMAIN, SERVICE_LOG_ODOMETER, log_odometer, schema=SCHEMA_LOG_ODOMETER)
    hass.services.async_register(DOMAIN, SERVICE_LOG_SERVICE, log_service, schema=SCHEMA_LOG_SERVICE)
    hass.services.async_register(DOMAIN, SERVICE_LOG_FUEL, log_fuel, schema=SCHEMA_LOG_FUEL)
    hass.services.async_register(
        DOMAIN, SERVICE_SET_GENERATOR_HOURS, set_generator_hours, schema=SCHEMA_SET_GENERATOR_HOURS
    )
