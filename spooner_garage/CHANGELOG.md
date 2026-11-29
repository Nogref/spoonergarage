# Changelog

## 1.0.0

Spooner Garage moves into Home Assistant.

- Runs as a Home Assistant App with a **Garage** sidebar panel. Sign-in uses Home Assistant accounts (Pocket ID removed).
- Companion integration, installed and kept up to date by the App: a device per vehicle with status, odometer, next service, per-item and expiry sensors, needs-attention, a storage-mode switch, a due-dates calendar, and `log_odometer` / `log_service` / `log_fuel` / `set_generator_hours` actions.
- Reminders go to each person's phone through the Companion app, to Home Assistant's notification panel, and to a `spooner_garage_reminder` event (email and ntfy removed).
- Import a backup zip from the standalone app in Settings.
- Data lives in the App's storage and is included in Home Assistant backups.
- Trips planner removed.
