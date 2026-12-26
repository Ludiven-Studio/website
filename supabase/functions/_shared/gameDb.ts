// Pétanque Game's servers (matchmaker, rated-match, async-game) asking their tables straight from Postgres, not through
// Supabase's REST gateway: a REST call costs about 1 KB of the plan's egress and 1 KB of its logs, headers mostly, and
// these three made 90 % of the studio's (2026-12-25: 310,000 a day). Raphaël, 2026-12-26: ten times the players.
//
// Same calls and same answers as supabase-js for what these servers use of it, and nothing else: anything unknown throws.
// The values come back as PostgREST writes them (Postgres' own JSON), so no caller sees a difference
// (tests/game_db_parity.ts compares the two on one database). Every name asked for is checked against the catalog, every
// value is a parameter.

import postgres from 'npm:postgres@3.4.11';

export interface DbError {
	message: string;
	code?: string;
}
export interface Answer {
	data: unknown;
	error: DbError | null;
	count: number | null;
}
export interface Query extends PromiseLike<Answer> {
	select(columns?: string, options?: { count?: 'exact'; head?: boolean }): Query;
	insert(rows: unknown): Query;
	update(values: unknown): Query;
	upsert(rows: unknown, options: { onConflict: string; ignoreDuplicates?: boolean }): Query;
	delete(): Query;
	eq(column: string, value: unknown): Query;
	neq(column: string, value: unknown): Query;
	gt(column: string, value: unknown): Query;
	gte(column: string, value: unknown): Query;
	lt(column: string, value: unknown): Query;
	lte(column: string, value: unknown): Query;
	is(column: string, value: null | boolean): Query;
	/** « is not null », the one negation used. */
	not(column: string, op: 'is', value: null): Query;
	in(column: string, values: unknown[]): Query;
	or(filters: string): Query;
	order(column: string, options?: { ascending?: boolean }): Query;
	limit(n: number): Query;
	single(): Query;
	maybeSingle(): Query;
}
/** What the three servers use of a Supabase client. */
export interface GameDb {
	from(table: string): Query;
	rpc(name: string, args?: Record<string, unknown>): PromiseLike<Answer>;
}

/** Runs one statement with text parameters: its rows, each value a JSON text or null, and how many rows it touched. */
export type Run = (sql: string, params: (string | null)[]) => Promise<{ rows: Record<string, string | null>[]; count: number }>;

const NAME = /^[a-z_][a-z0-9_]*$/;
const COMPARE: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };

const ident = (name: string): string => {
	if (!NAME.test(name)) throw new Error('gameDb: bad name ' + name);
	return `"${name}"`;
};

const text = (v: unknown): string | null => (v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v));

type Columns = Map<string, string>;
interface Fn {
	args: Map<string, string>;
	set: boolean;
	nothing: boolean;
}

/** A filter of PostgREST's `or`: `a.eq.x,b.lt."y",and(c.is.null,d.is.null)`, as rows of names, operators and values. */
export type Filter = { column: string; op: string; value: string } | { and: Filter[] };

export function parseOr(source: string): Filter[] {
	let at = 0;
	const fail = (): never => {
		throw new Error('gameDb: cannot read the filter');
	};
	const value = (): string => {
		if (source[at] !== '"') {
			const from = at;
			while (at < source.length && source[at] !== ',' && source[at] !== ')') at++;
			// PostgREST reads these as its own syntax: a value holding one must be quoted.
			if (/["()\\]/.test(source.slice(from, at))) fail();
			return source.slice(from, at);
		}
		let out = '';
		for (at++; source[at] !== '"'; at++) {
			if (at >= source.length) fail();
			if (source[at] === '\\') at++;
			out += source[at];
		}
		at++;
		return out;
	};
	const list = (end: string): Filter[] => {
		const out: Filter[] = [];
		for (;;) {
			if (source.startsWith('and(', at)) {
				at += 4;
				out.push({ and: list(')') });
				at++;
			} else {
				const m = /^([a-z_][a-z0-9_]*)\.([a-z]+)\./.exec(source.slice(at)) ?? fail();
				at += m[0].length;
				out.push({ column: m[1], op: m[2], value: value() });
			}
			if (source[at] === ',') at++;
			else if (at === source.length ? end === '' : source[at] === end) return out;
			else fail();
		}
	};
	return list('');
}

/** The client over `run`: the three servers' own tables and functions, in the schema public. */
export function gameDb(run: Run): GameDb {
	const tables = new Map<string, Promise<Columns>>();
	const fns = new Map<string, Promise<Fn[]>>();

	/** Read once a process: a migration that adds a column or a function is followed by a deploy, so by a restart. */
	const kept = <T>(map: Map<string, Promise<T>>, name: string, read: () => Promise<T>): Promise<T> => {
		const had = map.get(name);
		if (had) return had;
		const p = read();
		map.set(name, p);
		p.catch(() => map.delete(name));
		return p;
	};

	const columnsOf = (table: string): Promise<Columns> =>
		kept(tables, table, async () => {
			ident(table);
			const { rows } = await run(
				`select to_json(a.attname)::text as name, to_json(format_type(a.atttypid, a.atttypmod))::text as type
				from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid
				join pg_catalog.pg_namespace n on n.oid = c.relnamespace
				where n.nspname = 'public' and c.relname = $1::text and a.attnum > 0 and not a.attisdropped order by a.attnum`, [table]);
			if (rows.length === 0) throw new Error('gameDb: no table ' + table);
			return new Map(rows.map((r) => [JSON.parse(r.name!), JSON.parse(r.type!)]));
		});

	const fnsOf = (name: string): Promise<Fn[]> =>
		kept(fns, name, async () => {
			ident(name);
			const { rows } = await run(
				`select coalesce((select json_agg(json_build_array(x.name, format_type(x.type, null)) order by x.i)
						from unnest(p.proargnames, coalesce(p.proallargtypes, p.proargtypes::oid[]), p.proargmodes) with ordinality as x(name, type, mode, i)
						where x.type is not null and coalesce(x.mode, 'i') in ('i', 'b')), '[]'::json)::text as args,
					to_json(p.proretset)::text as set, to_json(p.prorettype = 'void'::regtype)::text as nothing
				from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
				where n.nspname = 'public' and p.proname = $1::text`, [name]);
			if (rows.length === 0) throw new Error('gameDb: no function ' + name);
			return rows.map((r) => ({ args: new Map(JSON.parse(r.args!) as [string, string][]), set: r.set === 'true', nothing: r.nothing === 'true' }));
		});

	/** An answer as supabase-js gives it: a failure is an `error`, never a throw. */
	const answer = async (ask: () => Promise<Answer>): Promise<Answer> => {
		try {
			return await ask();
		} catch (e) {
			// A code only when Postgres itself said no (it gives a severity): a socket's « EPIPE » has the look of one.
			const { code, severity } = (e ?? {}) as { code?: string; severity?: string };
			return { data: null, error: { message: e instanceof Error ? e.message : String(e), code: severity ? code : undefined }, count: null };
		}
	};

	/** Each value alone as JSON text: the names stay out of the answer, so a wide row costs its values only. */
	const row = (r: Record<string, string | null>, names: string[]): Record<string, unknown> =>
		Object.fromEntries(names.map((n, i) => [n, r['c' + i] === null ? null : JSON.parse(r['c' + i]!)]));
	const out = (names: string[], from = ''): string => names.map((n, i) => `to_json(${from}${ident(n)})::text as c${i}`).join(', ');

	class Builder implements Query {
		private verb: 'select' | 'insert' | 'update' | 'upsert' | 'delete' | null = null;
		private returning: string | null = null;
		private counted = false;
		private given: Record<string, unknown>[] = [];
		private conflict: { on: string[]; skip: boolean } | null = null;
		private readonly filters: { any: boolean; list: Filter[] }[] = [];
		private readonly lists: { column: string; values: unknown[] }[] = [];
		private readonly orders: { column: string; up: boolean }[] = [];
		private max: number | null = null;
		private one: 'single' | 'maybe' | null = null;

		constructor(private readonly table: string) {}

		private start(verb: NonNullable<Builder['verb']>): this {
			if (this.verb) throw new Error('gameDb: two verbs in one query');
			this.verb = verb;
			return this;
		}
		private give(values: unknown): void {
			// As the REST client sends them: a value left undefined is not sent.
			const rows = JSON.parse(JSON.stringify(Array.isArray(values) ? values : [values])) as Record<string, unknown>[];
			if (rows.length === 0 || rows.some((r) => r === null || typeof r !== 'object' || Object.keys(r).length === 0)) throw new Error('gameDb: nothing to write');
			this.given = rows;
		}
		private where(column: string, op: string, value: unknown): this {
			// PostgREST compares with the text « null », never with a null: an accident either way.
			if (value === null || value === undefined) throw new Error('gameDb: a null compared');
			this.filters.push({ any: false, list: [{ column, op, value: text(value)! }] });
			return this;
		}

		select(columns = '*', options: { count?: 'exact'; head?: boolean } = {}): this {
			if (!this.verb) this.start('select');
			if (options.head && options.count !== 'exact') throw new Error('gameDb: a head without its count');
			if (options.count && !options.head) throw new Error('gameDb: a count with its rows');
			this.counted = options.head === true;
			this.returning = columns;
			return this;
		}
		insert(rows: unknown): this {
			this.give(rows);
			return this.start('insert');
		}
		update(values: unknown): this {
			if (Array.isArray(values)) throw new Error('gameDb: an update takes one set of values');
			this.give(values);
			return this.start('update');
		}
		upsert(rows: unknown, options: { onConflict: string; ignoreDuplicates?: boolean }): this {
			this.give(rows);
			this.conflict = { on: options.onConflict.split(',').map((c) => c.trim()), skip: options.ignoreDuplicates === true };
			return this.start('upsert');
		}
		delete(): this {
			return this.start('delete');
		}
		eq(column: string, value: unknown): this {
			return this.where(column, 'eq', value);
		}
		neq(column: string, value: unknown): this {
			return this.where(column, 'neq', value);
		}
		gt(column: string, value: unknown): this {
			return this.where(column, 'gt', value);
		}
		gte(column: string, value: unknown): this {
			return this.where(column, 'gte', value);
		}
		lt(column: string, value: unknown): this {
			return this.where(column, 'lt', value);
		}
		lte(column: string, value: unknown): this {
			return this.where(column, 'lte', value);
		}
		is(column: string, value: null | boolean): this {
			this.filters.push({ any: false, list: [{ column, op: 'is', value: String(value) }] });
			return this;
		}
		not(column: string, op: 'is', value: null): this {
			if (op !== 'is' || value !== null) throw new Error('gameDb: no such negation');
			this.filters.push({ any: false, list: [{ column, op: 'is', value: 'not null' }] });
			return this;
		}
		in(column: string, values: unknown[]): this {
			this.lists.push({ column, values });
			return this;
		}
		or(filters: string): this {
			this.filters.push({ any: true, list: parseOr(filters) });
			return this;
		}
		order(column: string, options: { ascending?: boolean } = {}): this {
			this.orders.push({ column, up: options.ascending !== false });
			return this;
		}
		limit(n: number): this {
			if (!Number.isInteger(n) || n < 0) throw new Error('gameDb: bad limit');
			this.max = n;
			return this;
		}
		single(): this {
			this.one = 'single';
			return this;
		}
		maybeSingle(): this {
			this.one = 'maybe';
			return this;
		}

		then<A = Answer, B = never>(done?: ((a: Answer) => A | PromiseLike<A>) | null, failed?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
			return answer(() => this.ask()).then(done, failed);
		}

		private async ask(): Promise<Answer> {
			if (!this.verb) throw new Error('gameDb: an empty query');
			const columns = await columnsOf(this.table);
			const type = (c: string): string => {
				const t = columns.get(c);
				if (!t) throw Object.assign(new Error(`gameDb: no column ${c} in ${this.table}`), { code: '42703', severity: 'ERROR' });
				return t;
			};
			const params: (string | null)[] = [];
			const param = (v: string | null): string => `$${params.push(v)}::text`;
			// The rows written, as one JSON parameter: Postgres reads each value to its column's type, as it does for PostgREST.
			const written = this.verb === 'update' || this.verb === 'delete' || this.verb === 'select' ? '' : param(JSON.stringify(this.given));
			const set = this.verb === 'update' ? param(JSON.stringify(this.given[0])) : '';

			const one = (f: Filter): string => {
				if ('and' in f) return '(' + f.and.map(one).join(' and ') + ')';
				const col = `x.${ident(f.column)}`, t = type(f.column);
				if (f.op === 'is') {
					if (!['null', 'not null', 'true', 'false'].includes(f.value)) throw new Error('gameDb: bad is');
					return `${col} is ${f.value}`;
				}
				const op = COMPARE[f.op];
				if (!op) throw new Error('gameDb: no operator ' + f.op);
				return `${col} ${op} ${param(f.value)}::${t}`;
			};
			const parts = [
				...this.filters.map(({ any, list }) => (any ? '(' + list.map(one).join(' or ') + ')' : list.map(one).join(' and '))),
				...this.lists.map(({ column, values }) =>
					values.length === 0 ? 'false' : `x.${ident(column)} in (${values.map((v) => `${param(text(v))}::${type(column)}`).join(', ')})`),
			];
			const where = parts.length ? ' where ' + parts.join(' and ') : '';
			// A mistake must never write or delete a whole table.
			if ((this.verb === 'update' || this.verb === 'delete') && !where) throw new Error('gameDb: every row asked for');
			const table = `public.${ident(this.table)}`;

			if (this.counted) {
				const { rows } = await run(`select to_json(count(*))::text as c0 from ${table} x${where}`, params);
				return { data: null, error: null, count: Number(rows[0].c0) };
			}
			const names = this.returning === null ? [] : this.returning === '*' ? [...columns.keys()] : this.returning.split(',').map((c) => c.trim());
			names.forEach(type);
			const back = names.length ? ` returning ${out(names, this.verb === 'insert' || this.verb === 'upsert' ? '' : 'x.')}` : '';

			let sql: string;
			if (this.verb === 'select') {
				const order = this.orders.map(({ column, up }) => (type(column), `x.${ident(column)} ${up ? 'asc' : 'desc'}`)).join(', ');
				sql = `select ${out(names, 'x.')} from ${table} x${where}${order ? ' order by ' + order : ''}${this.max === null ? '' : ' limit ' + this.max}`;
			} else {
				if (this.orders.length || this.max !== null) throw new Error('gameDb: an order or a limit on a write');
				if (this.verb === 'delete') sql = `delete from ${table} x${where}${back}`;
				else if (this.verb === 'update') {
					const keys = Object.keys(this.given[0]);
					keys.forEach(type);
					sql = `update ${table} x set ${keys.map((k) => `${ident(k)} = p.${ident(k)}`).join(', ')}
						from json_populate_record(null::${table}, ${set}::json) p${where}${back}`;
				} else {
					const keys = [...new Set(this.given.flatMap((r) => Object.keys(r)))];
					keys.forEach(type);
					const cols = keys.map(ident).join(', ');
					const conflict = !this.conflict ? '' : ` on conflict (${this.conflict.on.map((c) => (type(c), ident(c))).join(', ')}) do ` +
						(this.conflict.skip ? 'nothing' : 'update set ' + keys.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(', '));
					sql = `insert into ${table} (${cols}) select ${cols} from json_populate_recordset(null::${table}, ${written}::json)${conflict}${back}`;
				}
			}
			const { rows } = await run(sql, params);
			if (this.returning === null) return { data: null, error: null, count: null };
			const data = rows.map((r) => row(r, names));
			if (!this.one) return { data, error: null, count: null };
			if (data.length > 1 || (data.length === 0 && this.one === 'single')) {
				return { data: null, error: { message: 'gameDb: not a single row', code: 'PGRST116' }, count: null };
			}
			return { data: data[0] ?? null, error: null, count: null };
		}
	}

	const call = async (name: string, args: Record<string, unknown>): Promise<Answer> => {
		const given = Object.keys(args).filter((k) => args[k] !== undefined);
		const all = await fnsOf(name);
		const [fn, ...others] = all.filter((f) => given.every((k) => f.args.has(k)));
		if (!fn || others.length) throw new Error(`gameDb: ${fn ? 'several functions' : 'no function'} ${name}(${given.join(', ')})`);
		const named = given.map((k) => `${ident(k)} := p.${ident(k)}`).join(', ');
		const from = given.length ? ` from json_to_record($1::text::json) as p(${given.map((k) => `${ident(k)} ${fn.args.get(k)}`).join(', ')})` : '';
		const params = given.length ? [JSON.stringify(args)] : [];
		const asked = `public.${ident(name)}(${named})`;
		if (fn.set) {
			const { rows } = await run(`select coalesce(json_agg(f), '[]'::json)::text as c0${from ? `${from}, lateral ${asked} f` : ` from ${asked} f`}`, params);
			return { data: JSON.parse(rows[0].c0!), error: null, count: null };
		}
		const { rows } = await run(fn.nothing ? `select null::text as c0 from (select ${asked}${from}) f` : `select to_json(${asked})::text as c0${from}`, params);
		const c0 = rows[0]?.c0 ?? null;
		return { data: c0 === null ? null : JSON.parse(c0), error: null, count: null };
	};

	return {
		from: (table) => new Builder(table),
		rpc: (name, args = {}) => answer(() => call(name, args)),
	};
}

/** A query waits this long for one of the connections, then fails without having been sent. */
const WAIT_MS = 8_000;
/** A query sent has this long to answer: the server ends it itself at 8 s (the role's statement_timeout), so past this the
 *  network went silent. */
const SILENT_MS = 10_000;
/** After a write whose answer never came, how long it may still be carried out: told to who keeps what it reads. */
export const UNSURE_MS = 30_000;

/** Whether a failure leaves the write in doubt: anything but Postgres' own refusal, which wrote nothing. */
export const inDoubt = (e: DbError | null): boolean => e !== null && !/^(?!E[A-Z]{4})[0-9A-Z]{5}$/.test(e.code ?? '');

export interface Server {
	host: string;
	port: number;
	user: string;
	database: string;
	password?: string;
	/** What must have signed the server's certificate, checked with its name. Without it the connection is in clear: a
	 *  database on the service's own private network only. */
	ca?: string;
	/** Connections, and so queries at once. */
	max?: number;
}

export function connect({ ca, max = 4, password, ...where }: Server): GameDb & { end(): Promise<void> } {
	const open = () => postgres({
		...where,
		// Given even when there is none: left out, the driver would take PGPASSWORD's.
		password: password ?? '',
		max,
		connect_timeout: 4,
		// Before the server closes it (the role's idle_session_timeout, 5 min), so a query never meets a closing connection.
		idle_timeout: 120,
		// The driver's own wait grows to 20 s: the first queries after a cut would hang until then.
		backoff: () => 0.25,
		// Every value is a text: neither the driver nor the server guesses a type.
		fetch_types: false,
		ssl: ca ? { ca, rejectUnauthorized: true, servername: where.host } : false,
		onnotice: () => {},
	});
	let sql = open();
	/** A silent network closes nothing: the driver would keep its dead connections, and the queries lined up behind them,
	 *  for minutes. New connections, the old ones dropped with all they held: what was not sent yet never is. The server may
	 *  hold the old ones for five minutes more: the role's limit leaves room for both. */
	const renew = (silent: typeof sql) => {
		if (sql !== silent) return;
		sql = open();
		silent.end({ timeout: 0 }).catch(() => {});
	};
	// One query a connection at a time, the others in line here: a query behind slow ones is told from one the network
	// swallowed, and is never sent once its caller has given up.
	let free = max;
	const line: (() => void)[] = [];
	const enter = (): Promise<void> => {
		if (free > 0) {
			free--;
			return Promise.resolve();
		}
		return new Promise((yes, no) => {
			const go = () => {
				clearTimeout(timer);
				yes();
			};
			const timer = setTimeout(() => {
				line.splice(line.indexOf(go), 1);
				no(new Error('gameDb: every connection busy'));
			}, WAIT_MS);
			line.push(go);
		});
	};
	const leave = () => {
		const next = line.shift();
		if (next) next();
		else free++;
	};
	const run: Run = async (query, params) => {
		await enter();
		const pool = sql;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const late = new Promise<never>((_, no) => {
			timer = setTimeout(() => {
				renew(pool);
				no(new Error('gameDb: no answer'));
			}, SILENT_MS);
		});
		try {
			// Prepared once a connection: after that a query sends its values and gets values back, no column names.
			const r = await Promise.race([pool.unsafe(query, params, { prepare: true }), late]);
			return { rows: r as unknown as Record<string, string | null>[], count: r.count };
		} finally {
			clearTimeout(timer);
			leave();
		}
	};
	return { ...gameDb(run), end: () => sql.end({ timeout: 2 }) };
}
