"""Small client for the Spooner Garage App's integration API."""

from __future__ import annotations

import asyncio
from typing import Any

import aiohttp


class SpoonerGarageError(Exception):
    """Base error."""


class SpoonerGarageConnectionError(SpoonerGarageError):
    """The App could not be reached."""


class SpoonerGarageAuthError(SpoonerGarageError):
    """The token was rejected."""


class SpoonerGarageRequestError(SpoonerGarageError):
    """The App rejected a request (bad input, unknown vehicle, ...)."""


class SpoonerGarageApi:
    """Talks to http://<app-host>:<port>/api/ha/v1/ with a bearer token."""

    def __init__(self, session: aiohttp.ClientSession, host: str, port: int, token: str) -> None:
        self._session = session
        self._base = f"http://{host}:{port}/api/ha/v1"
        self._headers = {"Authorization": f"Bearer {token}"}

    async def _request(self, method: str, path: str, payload: dict[str, Any] | None = None) -> Any:
        try:
            async with asyncio.timeout(20):
                async with self._session.request(
                    method, f"{self._base}{path}", headers=self._headers, json=payload
                ) as resp:
                    if resp.status == 401:
                        raise SpoonerGarageAuthError("The Spooner Garage App rejected the token")
                    body = await resp.json(content_type=None) if resp.content_length != 0 else None
                    if resp.status >= 400:
                        message = (body or {}).get("error") if isinstance(body, dict) else None
                        if resp.status >= 500:
                            raise SpoonerGarageConnectionError(message or f"HTTP {resp.status}")
                        raise SpoonerGarageRequestError(message or f"HTTP {resp.status}")
                    return body
        except (aiohttp.ClientError, TimeoutError, ValueError) as err:
            raise SpoonerGarageConnectionError(str(err) or err.__class__.__name__) from err

    async def get_state(self) -> dict[str, Any]:
        """Return the full fleet snapshot."""
        data = await self._request("GET", "/state/")
        if not isinstance(data, dict) or "vehicles" not in data:
            raise SpoonerGarageConnectionError("Unexpected response from the Spooner Garage App")
        return data

    async def vehicle_action(self, vehicle_id: str, action: str, payload: dict[str, Any]) -> None:
        """Run a write action (odometer, service, fuel, generator-hours, storage) for one vehicle."""
        await self._request("POST", f"/vehicles/{vehicle_id}/{action}/", payload)
