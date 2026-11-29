"""Config flow for Spooner Garage.

Normally the App announces itself through Supervisor discovery, so the user
just confirms. Manual setup (host/port/token from the Garage's Settings page)
is there as a fallback, plus reauth and reconfigure.
"""

from __future__ import annotations

from collections.abc import Mapping
import logging
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.const import CONF_HOST, CONF_PORT, CONF_TOKEN
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.service_info.hassio import HassioServiceInfo

from .api import SpoonerGarageApi, SpoonerGarageAuthError, SpoonerGarageError
from .const import DEFAULT_PORT, DOMAIN, NAME

_LOGGER = logging.getLogger(__name__)


class SpoonerGarageConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Spooner Garage."""

    VERSION = 1

    def __init__(self) -> None:
        self._discovered: dict[str, Any] = {}
        self._app_name: str = NAME

    async def _validate(self, host: str, port: int, token: str) -> tuple[dict[str, Any] | None, dict[str, str]]:
        api = SpoonerGarageApi(async_get_clientsession(self.hass), host, port, token)
        try:
            state = await api.get_state()
        except SpoonerGarageAuthError:
            return None, {"base": "invalid_auth"}
        except SpoonerGarageError:
            return None, {"base": "cannot_connect"}
        except Exception:
            _LOGGER.exception("Unexpected error talking to the Spooner Garage App")
            return None, {"base": "unknown"}
        return state, {}

    # --- Discovery from the App (Supervisor) -------------------------------

    async def async_step_hassio(self, discovery_info: HassioServiceInfo) -> ConfigFlowResult:
        config = discovery_info.config
        instance_id = config.get("instance_id")
        if not instance_id:
            return self.async_abort(reason="invalid_discovery_info")
        data = {CONF_HOST: config["host"], CONF_PORT: int(config.get("port", DEFAULT_PORT)), CONF_TOKEN: config["token"]}
        await self.async_set_unique_id(instance_id)
        # Already set up: quietly pick up a new host/token (e.g. after "New token" in the App).
        self._abort_if_unique_id_configured(updates=data)
        self._discovered = data
        self._app_name = discovery_info.name or NAME
        self.context["title_placeholders"] = {"name": NAME}
        return await self.async_step_hassio_confirm()

    async def async_step_hassio_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            state, errors = await self._validate(
                self._discovered[CONF_HOST], self._discovered[CONF_PORT], self._discovered[CONF_TOKEN]
            )
            if state is not None:
                return self.async_create_entry(title=NAME, data=self._discovered)
        return self.async_show_form(
            step_id="hassio_confirm", description_placeholders={"app": self._app_name}, errors=errors
        )

    # --- Manual ------------------------------------------------------------

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            state, errors = await self._validate(user_input[CONF_HOST], user_input[CONF_PORT], user_input[CONF_TOKEN])
            if state is not None:
                await self.async_set_unique_id(state["instance_id"])
                self._abort_if_unique_id_configured(updates=user_input)
                return self.async_create_entry(title=NAME, data=user_input)
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(_schema(), user_input or {CONF_PORT: DEFAULT_PORT}),
            errors=errors,
        )

    # --- Reauth (token rejected) --------------------------------------------

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        entry = self._get_reauth_entry()
        errors: dict[str, str] = {}
        if user_input is not None:
            state, errors = await self._validate(entry.data[CONF_HOST], entry.data[CONF_PORT], user_input[CONF_TOKEN])
            if state is not None:
                await self.async_set_unique_id(state["instance_id"])
                self._abort_if_unique_id_mismatch(reason="wrong_instance")
                return self.async_update_reload_and_abort(entry, data_updates={CONF_TOKEN: user_input[CONF_TOKEN]})
        return self.async_show_form(
            step_id="reauth_confirm", data_schema=vol.Schema({vol.Required(CONF_TOKEN): str}), errors=errors
        )

    # --- Reconfigure -----------------------------------------------------------

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        entry = self._get_reconfigure_entry()
        errors: dict[str, str] = {}
        if user_input is not None:
            state, errors = await self._validate(user_input[CONF_HOST], user_input[CONF_PORT], user_input[CONF_TOKEN])
            if state is not None:
                await self.async_set_unique_id(state["instance_id"])
                self._abort_if_unique_id_mismatch(reason="wrong_instance")
                return self.async_update_reload_and_abort(entry, data_updates=user_input)
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=self.add_suggested_values_to_schema(_schema(), user_input or dict(entry.data)),
            errors=errors,
        )


def _schema() -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_HOST): str,
            vol.Required(CONF_PORT, default=DEFAULT_PORT): vol.All(vol.Coerce(int), vol.Range(min=1, max=65535)),
            vol.Required(CONF_TOKEN): str,
        }
    )
