"""Setup, entities, actions, and cleanup tests."""

from __future__ import annotations

from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
import pytest

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util.unit_system import US_CUSTOMARY_SYSTEM
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from custom_components.spooner_garage.api import SpoonerGarageAuthError, SpoonerGarageRequestError
from custom_components.spooner_garage.const import DOMAIN

from .conftest import STATE


def vid(name: str) -> str:
    return next(v["id"] for v in STATE["vehicles"] if v["name"] == name)


def item_id(vehicle: str, item: str) -> str:
    v = next(v for v in STATE["vehicles"] if v["name"] == vehicle)
    return next(i["id"] for i in v["items"] if i["name"] == item)


async def setup(hass: HomeAssistant, entry) -> None:
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


def device_id(hass: HomeAssistant, vehicle: str) -> str:
    device = dr.async_get(hass).async_get_device(identifiers={(DOMAIN, f"{STATE['instance_id']}_{vid(vehicle)}")})
    assert device is not None
    return device.id


async def test_entities(hass: HomeAssistant, mock_api, config_entry) -> None:
    hass.config.units = US_CUSTOMARY_SYSTEM
    await setup(hass, config_entry)
    assert config_entry.state is ConfigEntryState.LOADED

    assert hass.states.get("sensor.wrangler_status").state == "good"
    assert hass.states.get("sensor.acadia_denali_status").state == "overdue"
    assert hass.states.get("sensor.cadillac_deville_status").state == "stored"
    odo = hass.states.get("sensor.wrangler_odometer")
    assert float(odo.state) == STATE["vehicles"][5]["odometer"]
    assert odo.attributes["unit_of_measurement"] == "mi"
    assert odo.attributes["estimated"] is True

    assert hass.states.get("binary_sensor.acadia_denali_needs_attention").state == "on"
    assert hass.states.get("binary_sensor.wrangler_needs_attention").state == "off"
    assert hass.states.get("switch.cadillac_deville_storage_mode").state == "on"
    assert hass.states.get("switch.wrangler_storage_mode").state == "off"

    oil = hass.states.get("sensor.wrangler_oil_change")
    assert oil.state == "good"
    assert oil.attributes["item_id"] == item_id("Wrangler", "Oil change")
    assert hass.states.get("sensor.winnebago_sunstar_generator_oil_onan").state == "overdue"
    assert hass.states.get("sensor.cadillac_deville_oil_change").state == "good"

    assert hass.states.get("sensor.wrangler_registration_expires").state == "2027-03-31"
    assert hass.states.get("sensor.winnebago_sunstar_generator_hours") is not None
    assert hass.states.get("sensor.wrangler_generator_hours") is None
    assert hass.states.get("sensor.wrangler_next_service").state.startswith("Oil change:")

    cal = hass.states.get("calendar.spooner_garage_due_dates")
    assert cal is not None

    device = dr.async_get(hass).async_get(device_id(hass, "Wrangler"))
    assert device.manufacturer == "Jeep"
    assert device.model == "2010 Wrangler JK"


async def test_calendar_events(hass: HomeAssistant, mock_api, config_entry) -> None:
    await setup(hass, config_entry)
    resp = await hass.services.async_call(
        "calendar",
        "get_events",
        {"start_date_time": "2026-01-01T00:00:00", "end_date_time": "2028-01-01T00:00:00"},
        target={"entity_id": "calendar.spooner_garage_due_dates"},
        blocking=True,
        return_response=True,
    )
    events = resp["calendar.spooner_garage_due_dates"]["events"]
    summaries = [e["summary"] for e in events]
    assert "Wrangler: Registration expires" in summaries
    assert any(s.startswith("Wrangler: Oil change") for s in summaries)
    assert any(s.startswith("Winterize Winnebago Sunstar") for s in summaries)
    starts = [e["start"] for e in events]
    assert starts == sorted(starts)


async def test_actions(hass: HomeAssistant, mock_api, config_entry) -> None:
    await setup(hass, config_entry)
    wrangler = device_id(hass, "Wrangler")

    await hass.services.async_call(DOMAIN, "log_odometer", {"vehicle": wrangler, "miles": 90000}, blocking=True)
    mock_api.vehicle_action.assert_awaited_with(vid("Wrangler"), "odometer", {"miles": 90000.0})

    await hass.services.async_call(
        DOMAIN,
        "log_service",
        {"service_item": "sensor.wrangler_oil_change", "cost": 45.5, "vendor": "Valvoline", "date": "2026-11-20"},
        blocking=True,
    )
    mock_api.vehicle_action.assert_awaited_with(
        vid("Wrangler"),
        "service",
        {"item_id": item_id("Wrangler", "Oil change"), "cost": 45.5, "vendor": "Valvoline", "date": "2026-11-20"},
    )

    await hass.services.async_call(
        DOMAIN, "log_service", {"vehicle": wrangler, "description": "New wipers"}, blocking=True
    )
    mock_api.vehicle_action.assert_awaited_with(vid("Wrangler"), "service", {"description": "New wipers"})

    await hass.services.async_call(
        DOMAIN, "log_fuel", {"vehicle": wrangler, "gallons": 15.2, "total_cost": 48.1, "odometer": 90100}, blocking=True
    )
    mock_api.vehicle_action.assert_awaited_with(
        vid("Wrangler"), "fuel", {"gallons": 15.2, "total_cost": 48.1, "odometer": 90100.0}
    )

    rv = device_id(hass, "Winnebago Sunstar")
    await hass.services.async_call(DOMAIN, "set_generator_hours", {"vehicle": rv, "hours": 431}, blocking=True)
    mock_api.vehicle_action.assert_awaited_with(vid("Winnebago Sunstar"), "generator-hours", {"hours": 431.0})

    await hass.services.async_call(
        "switch", "turn_on", {"entity_id": "switch.wrangler_storage_mode"}, blocking=True
    )
    mock_api.vehicle_action.assert_awaited_with(vid("Wrangler"), "storage", {"stored": True})


async def test_action_validation(hass: HomeAssistant, mock_api, config_entry) -> None:
    await setup(hass, config_entry)
    wrangler = device_id(hass, "Wrangler")
    rv = device_id(hass, "Winnebago Sunstar")

    with pytest.raises(ServiceValidationError):  # neither item nor description
        await hass.services.async_call(DOMAIN, "log_service", {"vehicle": wrangler}, blocking=True)
    with pytest.raises(ServiceValidationError):  # item from another vehicle
        await hass.services.async_call(
            DOMAIN, "log_service", {"vehicle": rv, "service_item": "sensor.wrangler_oil_change"}, blocking=True
        )
    with pytest.raises(ServiceValidationError):  # not one of ours
        await hass.services.async_call(DOMAIN, "log_odometer", {"vehicle": "nope", "miles": 5}, blocking=True)

    mock_api.vehicle_action.side_effect = SpoonerGarageRequestError("Odometer must be a positive number")
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "log_odometer", {"vehicle": wrangler, "miles": 5}, blocking=True)


async def test_removed_things_are_cleaned_up(
    hass: HomeAssistant, mock_api, config_entry, state, freezer: FrozenDateTimeFactory
) -> None:
    await setup(hass, config_entry)
    ent_reg = er.async_get(hass)
    assert ent_reg.async_get("sensor.wrangler_tire_rotation") is not None
    corvette_device = device_id(hass, "Corvette Stingray")

    # Corvette deleted in the App; Wrangler's tire rotation item removed; a new vehicle added.
    state["vehicles"] = [v for v in state["vehicles"] if v["name"] != "Corvette Stingray"]
    wrangler = next(v for v in state["vehicles"] if v["name"] == "Wrangler")
    wrangler["items"] = [i for i in wrangler["items"] if i["name"] != "Tire rotation"]
    new_vehicle = {**wrangler, "id": "new-vehicle-1", "name": "Test Truck", "items": [], "compliance": []}
    state["vehicles"].append(new_vehicle)
    mock_api.get_state.return_value = state

    freezer.tick(timedelta(minutes=6))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()

    assert dr.async_get(hass).async_get(corvette_device) is None
    assert ent_reg.async_get("sensor.wrangler_tire_rotation") is None
    assert hass.states.get("sensor.wrangler_oil_change").state == "good"
    assert hass.states.get("sensor.test_truck_status") is not None


async def test_auth_failure_starts_reauth(hass: HomeAssistant, mock_api, config_entry) -> None:
    mock_api.get_state.side_effect = SpoonerGarageAuthError("bad token")
    config_entry.add_to_hass(hass)
    await hass.config_entries.async_setup(config_entry.entry_id)
    await hass.async_block_till_done()
    assert config_entry.state is ConfigEntryState.SETUP_ERROR
    flows = hass.config_entries.flow.async_progress()
    assert any(f["context"]["source"] == "reauth" for f in flows)


async def test_unload(hass: HomeAssistant, mock_api, config_entry) -> None:
    await setup(hass, config_entry)
    assert await hass.config_entries.async_unload(config_entry.entry_id)
    assert config_entry.state is ConfigEntryState.NOT_LOADED


async def test_service_descriptions_and_translations(hass: HomeAssistant, mock_api, config_entry) -> None:
    """services.yaml + translations parse and line up (what the action editor shows)."""
    from homeassistant.helpers.service import async_get_all_descriptions
    from homeassistant.helpers.translation import async_get_translations

    await setup(hass, config_entry)
    descriptions = (await async_get_all_descriptions(hass))[DOMAIN]
    assert set(descriptions) == {"log_odometer", "log_service", "log_fuel", "set_generator_hours"}
    assert set(descriptions["log_service"]["fields"]) == {
        "vehicle", "service_item", "description", "date", "odometer", "cost", "vendor"
    }
    assert descriptions["log_service"]["fields"]["service_item"]["selector"]["entity"]

    exceptions = await async_get_translations(hass, "en", "exceptions", [DOMAIN])
    assert f"component.{DOMAIN}.exceptions.item_or_description.message" in exceptions
    services = await async_get_translations(hass, "en", "services", [DOMAIN])
    assert services[f"component.{DOMAIN}.services.log_service.name"] == "Log service"

    wrangler = device_id(hass, "Wrangler")
    with pytest.raises(ServiceValidationError, match="Pick a schedule item or write a description"):
        await hass.services.async_call(DOMAIN, "log_service", {"vehicle": wrangler}, blocking=True)
