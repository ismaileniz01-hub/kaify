#!/usr/bin/env bash
# Daily encrypted database backup without a paid Supabase plan.
#
#   db-backup.sh OUT_DIR   (after `supabase link`)
#
# Dumps the linked production project the way Supabase documents a restore
# (roles / schema / data), packs the three files and encrypts the archive with
# AES-256 (gpg, symmetric) using BACKUP_ENCRYPTION_PASSPHRASE. Only the
# encrypted file is written to OUT_DIR; the plain dump stays in a temp
# directory that is deleted on exit. The repository may be public and its
# Actions artifacts downloadable, so the script refuses to run without a
# passphrase. Logs show sizes and timing only, never data.
#
# Restore: docs/operations/disaster-recovery.md ("Free encrypted daily backup").
set -euo pipefail
OUT_DIR="${1:?usage: db-backup.sh OUT_DIR}"
: "${BACKUP_ENCRYPTION_PASSPHRASE:?BACKUP_ENCRYPTION_PASSPHRASE is required}"
if [ "${#BACKUP_ENCRYPTION_PASSPHRASE}" -lt 24 ]; then
  echo "BACKUP_ENCRYPTION_PASSPHRASE must be at least 24 characters" >&2
  exit 2
fi

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
# Same exclusion as scripts/ops/restore-drill.sh: tables a new project
# creates itself and postgres may not write.
DATA_EXCLUDE="storage.buckets_vectors,storage.vector_indexes"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="kaify-db-$STAMP"
STARTED=$(date +%s)

say() {
  echo "$1"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "$1" >>"$GITHUB_STEP_SUMMARY"; fi
}

cd "$REPO"
mkdir -p "$WORK/$NAME"
supabase db dump --linked -f "$WORK/$NAME/roles.sql" --role-only
supabase db dump --linked -f "$WORK/$NAME/schema.sql"
supabase db dump --linked -f "$WORK/$NAME/data.sql" --use-copy --data-only -x "$DATA_EXCLUDE"

for f in roles.sql schema.sql data.sql; do
  if [ ! -s "$WORK/$NAME/$f" ]; then
    echo "dump file $f is empty" >&2
    exit 1
  fi
done
if ! grep -q "COPY " "$WORK/$NAME/data.sql"; then
  echo "data dump holds no table data" >&2
  exit 1
fi

tar -C "$WORK" -czf "$WORK/$NAME.tar.gz" "$NAME"
mkdir -p "$OUT_DIR"
printf '%s' "$BACKUP_ENCRYPTION_PASSPHRASE" |
  gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 0 \
    --symmetric --cipher-algo AES256 \
    -o "$OUT_DIR/$NAME.tar.gz.gpg" "$WORK/$NAME.tar.gz"

# Prove the archive opens with the passphrase before calling it a backup.
printf '%s' "$BACKUP_ENCRYPTION_PASSPHRASE" |
  gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 0 \
    --decrypt "$OUT_DIR/$NAME.tar.gz.gpg" | tar -tzf - >/dev/null

SIZE=$(du -h "$OUT_DIR/$NAME.tar.gz.gpg" | cut -f1)
say "- backup: ok, $NAME.tar.gz.gpg ($SIZE, $(($(date +%s) - STARTED)) s)"
