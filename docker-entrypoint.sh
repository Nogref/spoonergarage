#!/bin/sh
set -e

mkdir -p /data /uploads

echo "[spooner-garage] Applying database schema..."
./node_modules/.bin/prisma db push --skip-generate --accept-data-loss

# Optional: seed the six demo vehicles on first boot (set SEED_ON_START=true)
if [ "$SEED_ON_START" = "true" ] && [ ! -f /data/.seeded ]; then
  echo "[spooner-garage] Seeding starter vehicles..."
  if node dist/seed.cjs; then touch /data/.seeded; fi
fi

# Background daily reminder sweep (email + ntfy). Deduped via the DB.
(
  sleep 20
  while true; do
    node /app/dist/reminders.cjs || true
    sleep 86400
  done
) &

echo "[spooner-garage] Starting web server on port ${PORT:-3000}..."
exec ./node_modules/.bin/next start -p "${PORT:-3000}"
