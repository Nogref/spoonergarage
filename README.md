# The Spooner Garage

A clean, self-hosted maintenance hub for the Spooner family fleet. It tracks oil changes and full service schedules (**whichever comes first** — miles *or* time), estimates mileage between manual readings, handles **storage mode** for the RV and classic, keeps service documents per vehicle, and sends **email + ntfy push reminders**. Auth is via **Pocket ID (OIDC)**. Designed to run as a **single Docker container** on Unraid behind nginx.

Built with Next.js 14 (App Router, TypeScript), Tailwind CSS, Prisma + SQLite.

---

## Features

- **Fleet dashboard** — traffic-light status (good / due soon / overdue / in storage) on every vehicle, plus a "needs attention" strip that surfaces exactly what to act on first.
- **Oil & full maintenance schedules** — per-vehicle service items with mileage and/or time intervals; due when *either* threshold is hit.
- **Mileage with estimation** — enter the odometer occasionally; the app projects current mileage from an average-miles/year rate and snaps to truth on each real reading. Storage pauses estimation.
- **Storage mode** — pauses mileage reminders, shows a prep and wake-up checklist, and keeps date-based safety items (like generator oil) live.
- **Service history & documents** — log services with cost/vendor; attach receipts (upload UI is the next milestone — see Roadmap).
- **Reminders** — a daily sweep emails (SMTP) and pushes (ntfy) any newly due/overdue items, de-duplicated so it doesn't nag every day.
- **Roles** — Admin / Family / Viewer, mapped from Pocket ID identities.

---

## Quick start (local development)

```bash
npm install
cp .env.example .env        # defaults run in "dev" auth mode (auto admin login)
npm run db:push             # create the SQLite schema
npm run db:seed             # optional: load the six starter vehicles
npm run dev                 # http://localhost:3000
```

In **dev** auth mode (`AUTH_MODE=dev`) you're logged in automatically as an admin so you can click around without setting up Pocket ID.

---

## Running with Docker

```bash
docker compose up -d --build
```

This builds the image, creates the SQLite database on the `./data` volume, stores uploads on `./uploads`, starts the web server, and runs the daily reminder sweep in the background. Edit the environment block in `docker-compose.yml` first (at minimum `APP_URL`, `AUTH_*`, and your reminder settings).

### Unraid

Use the template at `docs/unraid-template.xml` (point `Repository` at wherever you publish the image, e.g. GHCR). It exposes the port, the two appdata volume mappings (`/data`, `/uploads`), and all environment variables with friendly labels. Put nginx (or Nginx Proxy Manager / SWAG) in front for TLS — a sample server block is in `docs/nginx.conf`.

---

## Pocket ID (production auth)

1. In Pocket ID, create an **OIDC client** for the app.
2. Set its **redirect URI** to `https://YOUR-APP-URL/api/auth/callback`.
3. Copy the client ID/secret into the container env and set:
   - `AUTH_MODE=oidc`
   - `OIDC_ISSUER=https://your-pocket-id`  (the app auto-discovers `/.well-known/openid-configuration`)
   - `OIDC_CLIENT_ID=…`, `OIDC_CLIENT_SECRET=…`
   - `AUTH_SECRET=<long random string>`
4. The **first** person to sign in becomes an Admin; everyone after is added as Family. Roles are visible under Settings.

---

## Reminders

The daily sweep runs inside the container (once ~20s after start, then every 24h) and also on demand:

```bash
npm run reminders           # dev
node dist/reminders.cjs     # inside the container/image
```

Configure email and/or push:

- **Email:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `REMINDER_EMAILS` (comma-separated).
- **ntfy:** `NTFY_URL`, `NTFY_TOPIC`, and `NTFY_TOKEN` if your server requires auth. Overdue items push at high priority.

Reminder windows default to 500 miles / 30 days before due (`REMINDER_SOON_MILES`, `REMINDER_SOON_DAYS`) and can be overridden per service item in the data model.

---

## How "due" is calculated

For each service item the app computes miles-left (`lastDoneMiles + intervalMiles − currentMiles`) and days-left (`lastDoneDate + intervalMonths − today`). It flags **overdue** if either is past due and **due soon** if either is within its window — whichever is worse wins, and the app tells you which one drove it. In storage, the mileage branch is ignored and mileage estimation is paused; date-based items still apply. Logging a service resets that item's clock and clears its sent-reminder record.

---

## Project layout

```
prisma/schema.prisma      data model (SQLite)
prisma/seed.ts            six starter vehicles + template schedules
src/lib/due.ts            estimation + "whichever comes first" logic
src/lib/reminders.ts      reminder sweep (email + ntfy), deduped
src/lib/auth.ts           session + roles (dev login / Pocket ID)
src/lib/oidc.ts           Pocket ID OIDC client (no extra deps)
src/app/                  dashboard, vehicle pages, auth routes, settings
src/components/           UI (status pills, rings, cards, modals)
scripts/reminders.ts      CLI entry for the sweep
Dockerfile, docker-compose.yml, docs/  deployment
```

---

## Roadmap (next milestones)

1. **Document uploads** — attach-to-service, per-vehicle library with categories, and phone photo capture (data model and display are already in place).
2. Registration / insurance / inspection expiry tracking UI (model + reminders already wired).
3. Tires (age + rotation) and costs/fuel summaries UI.
4. Per-user reminder preferences and role management screens.
5. Editable service schedules in the UI (currently seeded/templated).

---

*Working title "The Spooner Garage" — change it in `src/components/top-bar.tsx` and `src/app/layout.tsx`.*
