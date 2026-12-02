#!/usr/bin/env bash
# Restore drill (REQ-NFR-20/21). Run on the machine that holds the age PRIVATE key:
#   AGE_IDENTITY=./age-key.txt TARGET_URL=postgres://... restore.sh staging/15min/20261202T030000Z.dump.age
# Requires rclone configured with the same R2_* variables as the backup service.
set -euo pipefail

object="${1:?usage: restore.sh <prefix>/<15min|daily>/<file>.dump.age}"
: "${AGE_IDENTITY:?path to the age private key}"
: "${TARGET_URL:?postgres URL of the EMPTY database to restore into}"
: "${R2_BUCKET:?}"

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT

rclone copyto "r2:${R2_BUCKET}/${object}" "$tmp"
age -d -i "$AGE_IDENTITY" "$tmp" | pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET_URL"
echo "restored ${object} into target database"
