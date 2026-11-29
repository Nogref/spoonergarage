"""Constants for the Spooner Garage integration."""

from __future__ import annotations

from datetime import timedelta
from typing import Final

DOMAIN: Final = "spooner_garage"
NAME: Final = "Spooner Garage"

CONF_INSTANCE_ID: Final = "instance_id"

DEFAULT_PORT: Final = 3000
SCAN_INTERVAL: Final = timedelta(minutes=5)

VEHICLE_STATES: Final = ["good", "soon", "overdue", "stored"]
ITEM_STATES: Final = ["good", "soon", "overdue", "paused"]

# Actions
SERVICE_LOG_ODOMETER: Final = "log_odometer"
SERVICE_LOG_SERVICE: Final = "log_service"
SERVICE_LOG_FUEL: Final = "log_fuel"
SERVICE_SET_GENERATOR_HOURS: Final = "set_generator_hours"

ATTR_VEHICLE: Final = "vehicle"
ATTR_SERVICE_ITEM: Final = "service_item"
ATTR_MILES: Final = "miles"
ATTR_DATE: Final = "date"
ATTR_DESCRIPTION: Final = "description"
ATTR_ODOMETER: Final = "odometer"
ATTR_COST: Final = "cost"
ATTR_VENDOR: Final = "vendor"
ATTR_GALLONS: Final = "gallons"
ATTR_TOTAL_COST: Final = "total_cost"
ATTR_HOURS: Final = "hours"
