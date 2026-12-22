#!/usr/bin/env bash
# Builds this repo's migrations in a throwaway local Postgres and writes ONE read-only query that, run in the live SQL Editor, lists every
# function and table column that is not what the repo says. It reads the catalog only: no table's rows, no change. Whitespace is ignored.
# Usage: eval "$(./local_pg.sh start)"; ./live_compare.sh [last migration, default 0085] > live_compare.sql
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; last="${1:-0085}"; DB=live_compare
psql -qAt -d postgres -c "drop database if exists $DB" -c "create database $DB encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0" >/dev/null 2>&1
q() { PGOPTIONS="-c client_min_messages=warning" psql -qAt -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
q -f "$here/stub_supabase.sql" >/dev/null 2>&1
stub=$(q -c "select coalesce(string_agg(oid::text, ','), '0') from pg_proc where pronamespace = 'public'::regnamespace")
for f in $(ls "$here"/../migrations/*.sql | sort); do [[ "$(basename "$f")" > "${last}z" ]] && continue; q -f "$f" >/dev/null; done
fn="p.oid::regprocedure::text"; body="md5(regexp_replace(p.prosrc, '\\s+', ' ', 'g'))"
mine="p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')"
cols="select c.relname::text || '.' || a.attname as k, format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end as v from pg_class c join pg_attribute a on a.attrelid = c.oid where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped"
lit() { q -c "select string_agg(format('(%L,%L)', k, v), ',' order by k) from ($1) z"; }
F=$(lit "select $fn k, $body v from pg_proc p where $mine and p.oid not in ($stub)"); C=$(lit "$cols")
cat <<SQL
-- READ ONLY. Every function and column in the live database that differs from the repo through $last. No rows means they match.
-- Made by jarvis-core/supabase/tests/live_compare.sh.
with rf(k, v) as (values $F),
lf as (select $fn k, $body v, pg_get_functiondef(p.oid) def from pg_proc p where $mine),
rc(k, v) as (values $C),
lc as ($cols)
select 'function' what, coalesce(rf.k, lf.k) name,
       case when lf.k is null then 'not live' when rf.k is null then 'only live' else 'different' end state, null::text repo, lf.def live
  from rf full join lf on lf.k = rf.k where rf.v is distinct from lf.v
union all
select 'column', coalesce(rc.k, lc.k), case when lc.k is null then 'not live' when rc.k is null then 'only live' else 'different' end, rc.v, lc.v
  from rc full join lc on lc.k = rc.k where rc.v is distinct from lc.v
order by 1, 3, 2;
SQL
