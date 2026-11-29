#!/bin/sh
# Spooner Garage — Home Assistant App entrypoint.
#   1. Import a backup zip if one is waiting (uploaded in Settings, or dropped in the
#      App's config folder as import.zip).
#   2. Bring the database schema up to date.
#   3. Start the server (server.js handles ingress; reminders run inside it).
set -e

DATA_DIR="${SG_DATA_DIR:-/data}"
CONFIG_DIR="${SG_APP_CONFIG_DIR:-/config}"   # = /addon_configs/<slug> in Home Assistant
DB_FILE="$DATA_DIR/spooner.db"
UPLOADS="$DATA_DIR/uploads"

log() { echo "[spooner-garage] $*"; }

mkdir -p "$DATA_DIR" "$UPLOADS"

import_zip() {
  zip="$1"
  log "Importing backup from $zip ..."
  tmp="$(mktemp -d)"
  if ! unzip -q -o "$zip" -d "$tmp"; then
    log "  could not unzip $zip; skipping import"
    rm -rf "$tmp"
    return 1
  fi
  if [ ! -f "$tmp/database/spooner.db" ]; then
    log "  $zip has no database/spooner.db; skipping import"
    rm -rf "$tmp"
    return 1
  fi
  # Keep exactly one previous copy, just in case.
  rm -rf "$DB_FILE.previous" "$UPLOADS.previous"
  [ -f "$DB_FILE" ] && mv "$DB_FILE" "$DB_FILE.previous"
  [ -d "$UPLOADS" ] && mv "$UPLOADS" "$UPLOADS.previous"
  rm -f "$DB_FILE-journal"
  cp "$tmp/database/spooner.db" "$DB_FILE"
  mkdir -p "$UPLOADS"
  if [ -d "$tmp/uploads" ]; then
    cp -R "$tmp/uploads/." "$UPLOADS/"
    rm -f "$UPLOADS/.gitkeep"
  fi
  rm -rf "$tmp"
  log "  imported database and $(find "$UPLOADS" -type f | wc -l | tr -d ' ') file(s). Previous data kept as *.previous in /data."
  return 0
}

if [ -f "$DATA_DIR/pending-import.zip" ]; then
  import_zip "$DATA_DIR/pending-import.zip" || true
  rm -f "$DATA_DIR/pending-import.zip"
elif [ -f "$CONFIG_DIR/import.zip" ]; then
  if import_zip "$CONFIG_DIR/import.zip"; then
    mv "$CONFIG_DIR/import.zip" "$CONFIG_DIR/import.zip.done"
  fi
fi

log "Updating database schema ..."
./node_modules/.bin/prisma db push --skip-generate --accept-data-loss

log "Starting Spooner Garage ${SG_VERSION:-} ..."
exec node server.js
