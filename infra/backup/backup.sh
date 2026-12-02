#!/usr/bin/env bash
# REQ-NFR-19: pg_dump every 15 min, encrypted, to Cloudflare R2.
# Retention: every 15-min dump for 48 h; one dump per day (the 23:45 VN run) for 30 days.
# REQ-NFR-33: alert after 2 consecutive failures.
set -euo pipefail

log() { printf '{"level":"%s","svc":"backup","env":"%s","msg":"%s"}\n' "$1" "${BACKUP_PREFIX}" "$2"; }

FAIL_FILE=/tmp/backup_failures
ts="$(date -u +%Y%m%dT%H%M%SZ)"
name="${ts}.dump.age"
tmp="/tmp/${name}"
base="r2:${R2_BUCKET}/${BACKUP_PREFIX}"

on_error() {
  local n
  n=$(( $(cat "$FAIL_FILE" 2>/dev/null || echo 0) + 1 ))
  echo "$n" > "$FAIL_FILE"
  log error "backup failed (consecutive failures: ${n})"
  if [ "$n" -ge 2 ] && [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
    curl -fsS -m 10 -X POST -H 'Content-Type: application/json' \
      -d "{\"text\":\"[T-Coffee ${BACKUP_PREFIX}] backup failed ${n} times in a row\"}" \
      "$ALERT_WEBHOOK_URL" || true
  fi
  rm -f "$tmp"
}
trap on_error ERR

# Custom format is already compressed; age encrypts with the public key only.
pg_dump --format=custom --no-owner --no-privileges | age -r "$BACKUP_AGE_RECIPIENT" > "$tmp"
rclone copyto "$tmp" "${base}/15min/${name}"

# Daily snapshot: the run at 16:45 UTC = 23:45 VN, after the shop closes (23:00).
if [ "$(date -u +%H%M)" = "1645" ]; then
  rclone copyto "$tmp" "${base}/daily/${name}"
fi

# Pruning must not mark a successful upload as failed (e.g. `daily/` does not exist yet).
rclone delete --min-age 48h "${base}/15min" || log warn "prune 15min failed"
rclone delete --min-age 30d "${base}/daily" 2>/dev/null || true

rm -f "$tmp"
echo 0 > "$FAIL_FILE"
log info "backup uploaded ${BACKUP_PREFIX}/15min/${name}"
