#!/usr/bin/env bash
# Runs backup.sh every 15 minutes (REQ-NFR-19) with busybox crond, plus once at start-up.
set -euo pipefail

# crond does not inherit the container environment; persist it for the job.
export -p | grep -E 'PG|BACKUP_|R2_|RCLONE_|ALERT_|TZ' > /etc/backup.env

# `export -p` writes bash `declare -x` lines, so the job must run under bash (crond uses busybox sh).
echo '*/15 * * * * /bin/bash -c ". /etc/backup.env; /usr/local/bin/backup.sh" >> /proc/1/fd/1 2>&1' > /etc/crontabs/root

/usr/local/bin/backup.sh || true
exec crond -f -l 8
