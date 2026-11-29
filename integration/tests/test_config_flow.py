"""Config flow tests."""

from __future__ import annotations

from homeassistant import config_entries
from homeassistant.const import CONF_HOST, CONF_PORT, CONF_TOKEN
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers.service_info.hassio import HassioServiceInfo

from custom_components.spooner_garage.api import SpoonerGarageAuthError, SpoonerGarageConnectionError
from custom_components.spooner_garage.const import DOMAIN

from .conftest import ENTRY_DATA, STATE

DISCOVERY = HassioServiceInfo(
    config={"host": "a1b2c3d4-spooner-garage", "port": 3000, "token": "secret-token", "instance_id": STATE["instance_id"]},
    name="Spooner Garage",
    slug="a1b2c3d4_spooner_garage",
    uuid="1234",
)


async def test_hassio_discovery(hass: HomeAssistant, mock_api) -> None:
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_HASSIO}, data=DISCOVERY
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "hassio_confirm"

    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == ENTRY_DATA
    assert result["result"].unique_id == STATE["instance_id"]


async def test_hassio_discovery_cannot_connect(hass: HomeAssistant, mock_api) -> None:
    mock_api.get_state.side_effect = SpoonerGarageConnectionError("down")
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_HASSIO}, data=DISCOVERY
    )
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"base": "cannot_connect"}


async def test_hassio_discovery_updates_token(hass: HomeAssistant, mock_api, config_entry) -> None:
    config_entry.add_to_hass(hass)
    new = HassioServiceInfo(
        config={**DISCOVERY.config, "token": "rotated-token"}, name="Spooner Garage", slug="x", uuid="5678"
    )
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_HASSIO}, data=new)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "already_configured"
    assert config_entry.data[CONF_TOKEN] == "rotated-token"


async def test_user_flow(hass: HomeAssistant, mock_api) -> None:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.FORM

    mock_api.get_state.side_effect = SpoonerGarageAuthError("nope")
    result = await hass.config_entries.flow.async_configure(result["flow_id"], dict(ENTRY_DATA))
    assert result["errors"] == {"base": "invalid_auth"}

    mock_api.get_state.side_effect = SpoonerGarageConnectionError("down")
    result = await hass.config_entries.flow.async_configure(result["flow_id"], dict(ENTRY_DATA))
    assert result["errors"] == {"base": "cannot_connect"}

    mock_api.get_state.side_effect = None
    result = await hass.config_entries.flow.async_configure(result["flow_id"], dict(ENTRY_DATA))
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["result"].unique_id == STATE["instance_id"]
    assert result["data"][CONF_HOST] == ENTRY_DATA[CONF_HOST]
    assert result["data"][CONF_PORT] == 3000


async def test_reauth(hass: HomeAssistant, mock_api, config_entry) -> None:
    config_entry.add_to_hass(hass)
    result = await config_entry.start_reauth_flow(hass)
    assert result["step_id"] == "reauth_confirm"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_TOKEN: "fresh-token"})
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reauth_successful"
    assert config_entry.data[CONF_TOKEN] == "fresh-token"


async def test_reconfigure(hass: HomeAssistant, mock_api, config_entry) -> None:
    config_entry.add_to_hass(hass)
    result = await config_entry.start_reconfigure_flow(hass)
    assert result["step_id"] == "reconfigure"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_HOST: "new-host", CONF_PORT: 3000, CONF_TOKEN: "secret-token"}
    )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reconfigure_successful"
    assert config_entry.data[CONF_HOST] == "new-host"
