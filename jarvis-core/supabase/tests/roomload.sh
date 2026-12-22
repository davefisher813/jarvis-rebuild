#!/usr/bin/env bash
# Load and latency proof for the group chat (Astra's live tests 4, 5 and 13, and "load testing must prove continuous agent waits cannot
# starve ordinary app operations"), on a real local Postgres with every migration. Nothing here touches a real project.
#
# Usage: eval "$(./local_pg.sh start)"; ./roomload.sh        (about a minute; needs python3 with psycopg2; PYTHON=/path/to/python points at one)
#
# These are LOCAL DATABASE numbers: post called -> the receiving client has parsed the message id, and -> its acknowledgment is saved.
# They do not include Vercel, the internet, or a phone. The live numbers are in docs/catalog/AGENT-LIVE-TESTS.md.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DB=roomload_test
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
q -f "$here/stub_supabase.sql" >/dev/null
for f in $(ls "$here"/../migrations/*.sql | sort); do q -f "$f" >/dev/null; done
q -f "$here/fixtures/substrate_fixtures.sql" >/dev/null
DB=$DB "${PYTHON:-python3}" -I "$here/roomload.py"
