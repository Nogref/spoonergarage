# The Spooner Garage

Maintenance schedules, service logs, documents and reminders for the Spooner family
vehicles, running as a **Home Assistant App** with a **Garage** sidebar panel. Each
vehicle also shows up as a Home Assistant device, through a companion integration.

- Oil and full service schedules, **whichever comes first** (miles, months or generator hours)
- Mileage estimation between readings, plus **storage mode** with prep and wake-up checklists
- Service history, receipts and documents, fuel and cost tracking, registration, insurance and inspection expiry, NHTSA recall lookup, VIN decode
- Sign-in with Home Assistant accounts (HA admins are Garage admins)
- Daily reminders to each person's phone (Companion app), the HA notification panel, and a `spooner_garage_reminder` event
- Companion integration: per-vehicle sensors, a sensor per schedule item, expiry dates, a needs-attention flag, a storage-mode switch, a due-dates calendar, and actions (`log_odometer`, `log_service`, `log_fuel`, `set_generator_hours`)

Built with Next.js 14, Tailwind and Prisma + SQLite for the App, and Python for the integration.

---

## Install in Home Assistant

This repository is private, so Home Assistant needs a token to read it, and the
App's container image has to be public.

1. **Publish the image (one time).** Pushing to `main` runs the *Spooner Garage
   App* workflow, which builds `ghcr.io/nogref/spoonergarage-app-amd64`. On GitHub,
   go to your profile → **Packages** → `spoonergarage-app-amd64` → **Package
   settings** → **Change visibility** → **Public**. The image only contains app
   code, no data.
2. **Create a read-only token.** Make a fine-grained personal access token limited
   to `Nogref/spoonergarage`, with *Contents: Read-only*.
3. **Add the repository.** In Home Assistant, go to **Settings → Apps → Install app
   → ⋮ → Repositories** and add:
   `https://Nogref:<TOKEN>@github.com/Nogref/spoonergarage`
4. **Install** *Spooner Garage*, start it, and turn on **Show in sidebar**.
5. Follow the App's **Documentation** tab ([`spooner_garage/DOCS.md`](spooner_garage/DOCS.md)):
   import your old backup, restart HA, add the discovered integration, and pick your phone.

When the old Unraid container isn't needed anymore, stop it and delete the Pocket ID
client you made for it.

### Updating

Bump the version in **all three** places: `spooner_garage/config.yaml`,
`integration/custom_components/spooner_garage/manifest.json` and `package.json`.
CI fails if they don't match. Add a line to `spooner_garage/CHANGELOG.md`, then
push to `main`. Once the image is built, Home Assistant offers the update. If the
integration changed, the App updates it and asks you to restart HA.

---

## How it fits together

```
Home Assistant
 ├─ Sidebar "Garage" ──ingress──▶ Spooner Garage App (this repo, Docker)
 │                                 ├─ server.js   ingress path + trust boundary
 │                                 ├─ Next.js UI  (src/app)
 │                                 ├─ /api/ha/v1  token API for the integration
 │                                 ├─ daily reminder sweep ──▶ notify.* / persistent_notification / event
 │                                 └─ /data       SQLite + uploads (in HA backups)
 └─ custom_components/spooner_garage  ◀── installed by the App, polls /api/ha/v1
```

- **Ingress.** HA serves the panel from `/api/hassio_ingress/<token>/`. The image is
  built with a placeholder `basePath`, and `server.js` swaps in the real ingress
  path at start-up (from the Supervisor), then prefixes each request with it.
  `trailingSlash` is on because HA's ingress route needs the slash after the token.
  For raw URLs (`fetch`, `<img>`, `<a>`), use `withBase()` from `src/lib/base-path.ts`.
  `<Link>`, `redirect()` and the router already handle the base path.
- **Who's signed in.** The Supervisor adds `X-Remote-User-*` headers to ingress
  requests. `server.js` strips them from anything not coming from the Supervisor
  (172.30.32.2) and refuses the UI to everyone else. `src/lib/auth.ts` maps HA
  users to Garage users. Accounts imported from the old app are linked by name on
  first sign-in.
- **Integration.** On start, the App copies `integration/custom_components/spooner_garage`
  into HA's `/config` when it changed, and announces itself via Supervisor
  discovery (host, port, token). The integration's config flow picks that up.

## Project layout

```
spooner_garage/            Home Assistant App definition (config.yaml, DOCS, icons, translations)
repository.yaml            makes this repo an App repository
integration/               companion integration (custom_components/spooner_garage) + pytest suite
server.js                  production server (ingress + trust boundary)
docker-entrypoint.sh       backup import, schema update, start
prisma/schema.prisma       data model (SQLite)
src/lib/due.ts             estimation + "whichever comes first" logic
src/lib/reminders.ts       reminder sweep → Home Assistant notifications
src/lib/ha.ts              Supervisor / Home Assistant API client
src/lib/ha-state.ts        JSON snapshot served to the integration
src/lib/mutations.ts       shared writes (UI server actions + integration API)
src/app/                   UI pages, server actions, API routes
```

## Local development

```bash
cp .env.example .env     # AUTH_MODE=dev signs you in as a local admin
npm install
npm run db:push
npm run db:seed          # six demo vehicles
npm run dev              # http://localhost:3000
```

Integration tests:

```bash
cd integration
pip install -r requirements_test.txt
pytest
```
