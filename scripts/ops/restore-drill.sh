#!/usr/bin/env bash
# Restore drill: proves a database dump can be restored into a fresh Supabase
# database, without a paid branch or a second project.
#
#   restore-drill.sh rehearsal   source = a local stack built from this
#                                repository's migrations, plus sample rows
#   restore-drill.sh production  source = the linked production project
#                                (`supabase link` first); read-only
#
# The restore target is a fresh local Supabase stack with no migrations, the
# way a new project starts (Auth and Storage create their own tables). The
# dump follows Supabase's documented roles / schema / data restore.
#
# Privacy: the dump stays in a temp directory that is deleted on exit, and the
# output shows only pass/fail and relative row-count differences, never row
# contents or absolute counts (GitHub Actions logs of a public repo are public).
set -euo pipefail

MODE="${1:?usage: restore-drill.sh rehearsal|production}"
case "$MODE" in rehearsal | production) ;; *) echo "unknown mode: $MODE" >&2; exit 2 ;; esac

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"
DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
EXCLUDE="studio,edge-runtime,logflare,vector"
# Storage vector tables belong to supabase_storage_admin and a new project
# creates its own; postgres may not write them, so their (empty) data is skipped.
DATA_EXCLUDE="storage.buckets_vectors,storage.vector_indexes"
TABLES="profiles user_streaks gem_ledger chat_messages analytics_daily workout_plans workout_sessions"
STARTED=$(date +%s)
FAILED=0

cleanup() {
  if [ -d "$WORK/target/supabase" ]; then (cd "$WORK/target" && supabase stop --no-backup >/dev/null 2>&1) || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT

say() {
  echo "$1"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then echo "$1" >>"$GITHUB_STEP_SUMMARY"; fi
}
fail() {
  say "- FAIL: $1"
  FAILED=1
}
sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -tAqc "$1"; }

# "table count" for each manifest table that exists in the database at $DB_URL
count_tables() {
  for t in $TABLES; do
    if [ "$(sql "select to_regclass('public.$t') is not null")" = "t" ]; then
      echo "$t $(sql "select count(*) from public.$t")"
    fi
  done
}

say "## Restore drill ($MODE)"

# ---- 1. dump the source --------------------------------------------------
if [ "$MODE" = "rehearsal" ]; then
  cd "$REPO"
  supabase start --exclude "$EXCLUDE" >/dev/null
  # Sample rows, so the data part of the restore is exercised too.
  sql "insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
       select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
              'drill-' || g || '@example.test', '', now(), now(), now(), '{}', '{}'
       from generate_series(1, 3) g" >/dev/null
  sql "insert into public.profiles (id, referral_code)
       select id, upper(substr(md5(id::text), 1, 8)) from auth.users where email like 'drill-%@example.test'
       on conflict (id) do nothing" >/dev/null
  count_tables >"$WORK/source-counts.txt"
  sql "select count(*) from pg_policies where schemaname = 'public'" >"$WORK/source-policies.txt"
  supabase db dump --local -f "$WORK/roles.sql" --role-only
  supabase db dump --local -f "$WORK/schema.sql"
  supabase db dump --local -f "$WORK/data.sql" --use-copy --data-only -x "$DATA_EXCLUDE"
  supabase stop --no-backup >/dev/null
else
  cd "$REPO"
  supabase db dump --linked -f "$WORK/roles.sql" --role-only
  supabase db dump --linked -f "$WORK/schema.sql"
  supabase db dump --linked -f "$WORK/data.sql" --use-copy --data-only -x "$DATA_EXCLUDE"
fi
say "- dump: ok ($(($(date +%s) - STARTED)) s)"

# ---- 2. fresh target stack, no migrations --------------------------------
mkdir -p "$WORK/target/supabase/.temp"
cp "$REPO/supabase/config.toml" "$WORK/target/supabase/config.toml"
cp -r "$REPO/supabase/email-templates" "$WORK/target/supabase/email-templates"
sed -i 's/^project_id = .*/project_id = "kaify-restore-drill"/' "$WORK/target/supabase/config.toml"
# Linked runs record the production Postgres version; use the same image.
if [ -f "$REPO/supabase/.temp/postgres-version" ]; then
  cp "$REPO/supabase/.temp/postgres-version" "$WORK/target/supabase/.temp/postgres-version"
fi
(cd "$WORK/target" && supabase start --exclude "$EXCLUDE" >/dev/null)

# ---- 3. restore ----------------------------------------------------------
RESTORE_START=$(date +%s)
if ! psql "$DB_URL" --single-transaction -v ON_ERROR_STOP=1 -q \
  -f "$WORK/roles.sql" -f "$WORK/schema.sql" \
  -c "SET session_replication_role = replica" \
  -f "$WORK/data.sql" >"$WORK/restore.log" 2>&1; then
  # ERROR lines only: DETAIL and CONTEXT lines can carry row values.
  grep -E "^(psql:.*)?ERROR:" "$WORK/restore.log" | cut -c1-200 | head -5 || true
  fail "restore did not complete"
  exit 1
fi
say "- restore: ok ($(($(date +%s) - RESTORE_START)) s)"

# ---- 4. checks -----------------------------------------------------------
count_tables >"$WORK/target-counts.txt"
if [ "$MODE" = "production" ]; then
  # The latest daily manifest (01:00 UTC) is part of the restored data.
  sql "select coalesce((select manifest->'tables' from public.backup_verification_runs
        where status <> 'error' order by ran_at desc limit 1), '{}'::jsonb)" |
    jq -r 'to_entries[] | select(.value != null) | "\(.key) \(.value)"' >"$WORK/source-counts.txt"
fi

while read -r table expected; do
  actual=$(awk -v t="$table" '$1 == t { print $2 }' "$WORK/target-counts.txt")
  if [ -z "$actual" ]; then
    fail "$table missing after restore"
    continue
  fi
  if [ "$MODE" = "rehearsal" ]; then
    if [ "$actual" != "$expected" ]; then fail "$table row count differs from the source"; else say "- $table: rows match"; fi
  else
    # Rows written after the manifest are fine; a loss of more than 5% is not.
    delta=$(awk -v a="$actual" -v e="$expected" 'BEGIN { if (e == 0) print 0; else printf "%.1f", (a - e) * 100 / e }')
    if awk -v d="$delta" 'BEGIN { exit !(d < -5) }'; then fail "$table has ${delta}% rows vs the last manifest"; else say "- $table: ${delta}% vs the last manifest"; fi
  fi
done <"$WORK/source-counts.txt"
if [ ! -s "$WORK/source-counts.txt" ]; then fail "no reference row counts (no manifest in the backup?)"; fi

policies=$(sql "select count(*) from pg_policies where schemaname = 'public'")
if [ "$policies" -eq 0 ]; then fail "no RLS policies after restore"; fi
if [ "$MODE" = "rehearsal" ] && [ "$policies" != "$(cat "$WORK/source-policies.txt")" ]; then
  fail "RLS policy count differs from the source"
fi
no_rls=$(sql "select count(*) from pg_tables where schemaname = 'public' and not rowsecurity")
say "- RLS: $policies policies; public tables without RLS: $no_rls"
if [ "$(sql "select count(*) > 0 from auth.users")" != "t" ]; then fail "auth.users is empty after restore"; fi

say "- total time: $(($(date +%s) - STARTED)) s"
if [ "$FAILED" -ne 0 ]; then
  say "**Restore drill failed.**"
  exit 1
fi
say "**Restore drill passed.**"
