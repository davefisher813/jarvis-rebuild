#!/usr/bin/env bash
# Builds this repo's migrations in a throwaway local Postgres and writes ONE small read-only query that, run in the live SQL Editor, lists
# every function and table that is not what the repo says. It reads the catalog only: no table's rows, no change. Whitespace is ignored.
# The repo's side travels as short fingerprints, so the query stays small enough to paste. A thing the live side lacks comes back as its
# fingerprint; live_compare.names (written beside it) says which it is.
# Usage: eval "$(./local_pg.sh start)"; ./live_compare.sh [last migration, default 0086]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; last="${1:-0086}"; DB=live_compare
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
q -f "$here/stub_supabase.sql" >/dev/null 2>&1
stub=$(q -c "select coalesce(string_agg(oid::text, ','), '0') from pg_proc where pronamespace = 'public'::regnamespace")
for f in $(ls "$here"/../migrations/*.sql | sort); do [[ "$(basename "$f")" > "${last}z" ]] && continue; q -f "$f" >/dev/null; done
live="select 'function' w, p.oid::regprocedure::text n, regexp_replace(p.prosrc, '\\s+', ' ', 'g') b, pg_get_functiondef(p.oid) d, p.oid o from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and not exists (select 1 from pg_depend x where x.objid = p.oid and x.deptype = 'e')
union all select 'table', c.relname, a.t, a.t, c.oid from pg_class c, lateral (select string_agg(attname || ' ' || format_type(atttypid, atttypmod)
|| case when attnotnull then ' not null' else '' end, ', ' order by attname collate \"C\") t from pg_attribute where attrelid = c.oid and attnum > 0 and not attisdropped) a
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'"
F=$(q -c "select string_agg(left(md5(w || n), 6) || left(md5(b), 6), '' order by w, n) from ($live) l where not (w = 'function' and o in ($stub))")
q -c "select left(md5(w || n), 6) || ' ' || w || ' ' || n from ($live) l where not (w = 'function' and o in ($stub)) order by w, n" > "$here/live_compare.names"
cat > "$here/live_compare.sql" <<SQL
-- READ ONLY. Functions and tables in the live database that differ from the repo through $last. No rows means they match.
with l as ($live),
r as (select substr(s, i, 6) k, substr(s, i + 6, 6) v from (select '$F'::text s) f, generate_series(1, length(s), 12) i)
select case when l.n is null then 'not live' when r.k is null then 'only live' else 'different' end state, l.w kind, coalesce(l.n, r.k) name, l.d live
from r full join l on r.k = left(md5(l.w || l.n), 6) where r.v is distinct from left(md5(l.b), 6) order by 1, 2, 3;
SQL
