// Pétanque Game's matchmaker: the database's mm_fits against the cases of functions/_shared/matchmaking.json, the same
// file the function's and the game's rules are checked on. Prints a psql script; on a scratch database (never production):
//   deno run --allow-read supabase/tests/mm_fits_cases.ts | psql -v ON_ERROR_STOP=1 -d <scratch db>
// It applies the migration in a transaction and rolls everything back.

import cases from '../functions/_shared/matchmaking.json' with { type: 'json' };

const migration = new URL('../migrations/20261214200000_mm_tickets.sql', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const lit = (v: unknown) => "'" + JSON.stringify(v).replaceAll("'", "''") + "'";
const row = (t: Record<string, unknown>) => `jsonb_populate_record(null::public.mm_tickets, ${lit({ ...cases.defaults, ...t })})`;

console.log(`begin;
do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end;
$$;
\\i '${migration}'
do $$
begin`);
for (const c of cases.cases) {
	console.log(`	if public.mm_fits(${row(c.seeker)}, ${row(c.host)}, ${c.pick}) is distinct from ${c.fits} then
		raise exception 'mm_fits: %', ${lit(c.name)};
	end if;`);
}
console.log(`end;
$$;
select 'mm_fits_cases: ok (${cases.cases.length} cases)';
rollback;`);
