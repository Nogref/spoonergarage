"""Fixtures for Spooner Garage integration tests."""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest

from homeassistant.const import CONF_HOST, CONF_PORT, CONF_TOKEN
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.spooner_garage.const import DOMAIN

STATE = json.loads((Path(__file__).parent / "fixtures" / "state.json").read_text())
ENTRY_DATA = {CONF_HOST: "a1b2c3d4-spooner-garage", CONF_PORT: 3000, CONF_TOKEN: "secret-token"}


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture
def state() -> dict[str, Any]:
    return copy.deepcopy(STATE)


@pytest.fixture
def mock_api(state):
    """Patch the API client used by both the integration and the config flow."""
    with (
        patch("custom_components.spooner_garage.SpoonerGarageApi", autospec=True) as init_cls,
        patch("custom_components.spooner_garage.config_flow.SpoonerGarageApi", new=init_cls),
    ):
        api = init_cls.return_value
        api.get_state = AsyncMock(return_value=state)
        api.vehicle_action = AsyncMock(return_value=None)
        yield api


@pytest.fixture
def config_entry() -> MockConfigEntry:
    return MockConfigEntry(domain=DOMAIN, title="Spooner Garage", unique_id=STATE["instance_id"], data=dict(ENTRY_DATA))
