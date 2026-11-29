# Spooner Garage

Maintenance schedules, service history, documents and reminders for the family
vehicles, right inside Home Assistant.

- **Garage panel** in the sidebar (and the Companion app). Everyone signs in with
  their Home Assistant account; HA admins are Garage admins.
- **Your vehicles as devices**, through the companion integration this App installs:
  status, odometer, next service, a sensor per schedule item, registration and
  insurance expiry dates, a needs-attention flag, and a storage-mode switch.
- **A due-dates calendar** with date-based items, items projected from mileage,
  expirations, and winterize/de-winterize months.
- **Actions** for automations, scripts and dashboards: log odometer, log service,
  log fuel, set generator hours.
- **Daily reminders** sent to each person's phone, Home Assistant's notification
  panel, and a `spooner_garage_reminder` event.

## First-time setup

1. **Start the App** and turn on **Show in sidebar**. Open **Garage** from the sidebar.
2. **Bring over your old data** (optional). In the old standalone Garage, go to
   Settings → Backup and download the zip. Then in this App, go to Garage →
   Settings → Backup & import → **Import backup** and choose the zip. The App
   restarts with your data. Trip data isn't carried over.
3. **Restart Home Assistant** when the notification asks you to. That loads the
   companion integration the App just installed.
4. **Add the integration.** Go to Settings → Devices & services. Spooner Garage
   shows up under *Discovered*. Click **Add** and confirm.
5. **Pick your phone.** Everyone opens Garage → Settings → *Your reminders*,
   chooses their phone, and presses **Test**. Phones appear once the Home Assistant
   Companion app is set up on them.

## Configuration

| Option | What it does |
| --- | --- |
| Daily reminder time | When the daily check runs (24-hour clock, HA's time zone). |
| "Due soon" window: miles / days / generator hours | How early an item turns yellow and triggers a heads-up. Per-item overrides still apply. |
| Also post to the notification panel | Adds reminders to Home Assistant's bell icon. |
| Install and update the companion integration | Keeps `/config/custom_components/spooner_garage` matched to this App. |

Save, then restart the App for changes to take effect.

## Using it in automations

Each vehicle is a device. Example entities for a vehicle named *Wrangler*:

- `sensor.wrangler_status`: `good`, `soon`, `overdue` or `stored`
- `sensor.wrangler_odometer`: estimated current mileage
- `sensor.wrangler_next_service`: for example `Oil change: 420 mi left`
- `sensor.wrangler_oil_change`: per-item status, with miles/days left as attributes
- `binary_sensor.wrangler_needs_attention`
- `switch.wrangler_storage_mode`
- `calendar.spooner_garage_due_dates`

Log a fill-up from a script or dashboard button:

```yaml
action: spooner_garage.log_fuel
data:
  vehicle: <pick the Wrangler device>
  gallons: 14.2
  total_cost: 46.10
  odometer: 88410
```

Do something extra when reminders go out:

```yaml
triggers:
  - trigger: event
    event_type: spooner_garage_reminder
conditions:
  - condition: template
    value_template: "{{ trigger.event.data.overdue > 0 }}"
actions:
  - action: light.turn_on
    target:
      entity_id: light.garage
    data:
      color_name: red
```

## Your data

Everything lives in this App's storage (`/data`): the database, photos and
documents. **Home Assistant backups include it automatically.** You can also
download a zip from Garage → Settings → Backup & import.

To import a backup without the UI, put the zip in this App's config folder as
`import.zip` (`/addon_configs/<id>_spooner_garage/import.zip`, reachable with the
Samba or File editor apps) and restart the App.

## Troubleshooting

- **No "Discovered" card:** check that Home Assistant was restarted after the
  App's first start. You can also add the integration by hand (Settings → Devices &
  services → Add integration → Spooner Garage) using the host, port and token from
  Garage → Settings → *Manual setup details*.
- **No phone in the list:** set up the Companion app on that phone and sign in to
  this Home Assistant. Then reload Garage → Settings.
- **Test notification fails:** check the App's Log tab for the error from Home Assistant.
