"""Diagnostics for Spooner Garage."""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.const import CONF_TOKEN
from homeassistant.core import HomeAssistant

from .coordinator import SpoonerGarageConfigEntry

TO_REDACT = {CONF_TOKEN, "vin", "provider"}


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: SpoonerGarageConfigEntry) -> dict[str, Any]:
    return {
        "entry": async_redact_data(dict(entry.data), TO_REDACT),
        "data": async_redact_data(entry.runtime_data.data or {}, TO_REDACT),
    }
