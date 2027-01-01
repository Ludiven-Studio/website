// Whole tournaments played by scripted phones with faults drawn at random, on a scratch mm-db (never production): the
// service's own database functions, called as functions/tournament does, on a clock moved on 10 s a step. After each: it
// ended in time, places 1 to N once each, points and goal average recomputed apart, prizes by the table, taken once.
//   deno run --no-lock --node-modules-dir=none -A supabase/tests/tournament_chaos.ts <port> <user> <db> <minutes> [seed] [one]
// The database: the migration, then tournament_local.sql. A failure prints its seed; the seed with « one » plays it again.
import postgres from 'npm:postgres@3.4.11';

const [port, user, db, minutes, seed0 = '1', one] = Deno.args;
if (!/^[a-z_0-9]+_chaos$/.test(db ?? '')) throw new Error('refused: a scratch database named *_chaos only');
const sql = postgres({ host: '127.0.0.1', port: Number(port), username: user, database: db, password: '', max: 4, onnotice: () => {}, connection: { statement_timeout: 30000 } });

type J = Record<string, any>;
const STEP = 10;
let rnd = () => 0;
/** mulberry32: the same tournament again from its seed. */
const seeded = (a: number) => () => {
	a = (a + 0x6d2b79f5) | 0;
	let t = Math.imul(a ^ (a >>> 15), 1 | a);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const chance = (p: number) => rnd() < p;
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(xs: T[]): T => xs[int(0, xs.length - 1)];

const totals: Record<string, number> = {};
const count = (k: string, n = 1) => (totals[k] = (totals[k] ?? 0) + n);
const worst: Record<string, [number, number]> = {};
const most = (k: string, v: number, seed: number) => { if (!worst[k] || v > worst[k][0]) worst[k] = [v, seed]; };

async function rpc(name: string, args: Record<string, unknown>): Promise<any> {
	const keys = Object.keys(args);
	const q = `select to_json(public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})) as r`;
	return (await sql.unsafe(q, Object.values(args) as any[]))[0].r;
}

interface Phone {
	id: string; elo: number; pays: boolean; leaves: number; naps: [number, number][]; nextPoll: number; slow: number;
	seenGame: number; state: J | null; waitSince: number; quiet: number;
}
interface Match { id: number; a: string; b: string; at: number; ends: number; winner: string; score: Record<string, number>; said: Set<string>; ruling?: J | null; rulingAt: number; session: string }

async function play(seed: number): Promise<string[]> {
	rnd = seeded(seed);
	const bad: string[] = [];
	const fail = (s: string) => { if (bad.length < 12) bad.push(s); };
	const trial = chance(Deno.env.get('PUBLIC') === '1' ? 0 : 0.7), n = chance(0.6) ? pick([2, 3, 5, 9, 16]) : int(2, chance(0.15) ? 40 : 18);
	const level = pick([0, 0.3, 1, 2]);
	await sql`truncate public.tournaments, public.t_rewards, public.t_days restart identity cascade`;
	await sql`update public.t_clock set offset_s = 0, beat_at = now()`;
	const slots = chance(0.25) ? 2 : 1;
	const start = 300;
	const ids: number[] = [];
	for (let i = 0; i < slots; i++) ids.push(Number((await sql`insert into public.tournaments (starts_at, trial) values (public.t_now() + make_interval(secs => ${start + i * 1800}), ${trial}) returning id`)[0].id));
	const tid = ids[0];
	const min = trial ? 2 : 6;
	// The faults of this tournament.
	const outages: [number, number][] = [];
	for (let i = 0; i < 3; i++) if (chance(0.15 * level)) outages.push([pick([start - 60, start - 10, start + 5, int(0, 6000), int(0, 6000)]), pick([20, 70, 130, 300, 1200])]);
	const off = chance(0.05 * level) ? int(0, 7000) : Infinity;
	const erase = chance(0.05 * level) ? int(start, 6000) : Infinity;
	const halfGone = chance(0.08 * level), allGone = chance(0.02 * level);
	const phones = new Map<string, Phone>();
	for (let i = 0; i < n; i++) {
		const id = `p${seed}-${i}`;
		const leaves = allGone || (halfGone && i < n / 2) ? int(start - 60, start + 30) : chance(0.12 * level) ? int(0, 6500) : Infinity;
		const naps: [number, number][] = [];
		for (let k = 0; k < 3; k++) if (chance(0.12 * level)) naps.push([int(0, 6500), pick([20, 60, 150, 400, 1500])]);
		phones.set(id, { id, elo: chance(0.3) ? 1000 : int(0, 2200), pays: !chance(0.05 * level), leaves, naps, nextPoll: 0, slow: 0, seenGame: 0, state: null, waitSince: -1, quiet: 0 });
	}
	const label = `seed ${seed}: ${trial ? 'trial' : 'public'}, ${n} players, faults ${level}, outages ${JSON.stringify(outages)}${off < Infinity ? ', off ' + off : ''}${erase < Infinity ? ', erased ' + erase : ''}${halfGone ? ', half gone' : ''}`;
	if (one) console.log(label);
	const alive = (p: Phone, t: number) => t < p.leaves && t < off && !p.naps.some(([a, d]) => t >= a && t < a + d);
	const matches = new Map<number, Match>();
	const later: { at: number; name: string; args: J }[] = [];
	const errors = new Map<string, number>();
	const send = async (name: string, args: J): Promise<any> => {
		try {
			return await rpc(name, args);
		} catch (e) {
			const code = (e as J).code ?? String(e).slice(0, 80);
			errors.set(name + ' ' + code, (errors.get(name + ' ' + code) ?? 0) + 1);
			return undefined;
		}
	};
	/** A phone's call with the network's faults: sent twice at once, again later, late, or lost for good. */
	const call = async (name: string, args: J, t: number): Promise<any> => {
		if (chance(0.02 * level)) return undefined;
		if (chance(0.05 * level)) later.push({ at: t + int(1, 1500), name, args });
		if (chance(0.06 * level)) { later.push({ at: t + int(10, 240), name, args }); return undefined; }
		if (chance(0.06 * level)) return (await Promise.all([send(name, args), send(name, args)]))[0];
		return await send(name, args);
	};
	for (const p of phones.values()) if (alive(p, 0) || chance(0.5)) await send('t_enter', { p_player: p.id, p_t: tid, p_nick: p.id, p_elo: p.elo });

	const word = async (m: Match, who: string, t: number, w: 'won' | 'lost') => {
		if (m.said.has(who)) return;
		m.said.add(who);
		const other = who === m.a ? m.b : m.a;
		let me: number | null = m.score[who], them: number | null = m.score[other];
		if (chance(0.03 * level)) w = w === 'won' ? 'lost' : 'won';
		if (chance(0.05 * level)) me = them = null;
		if (chance(0.05 * level)) me = int(0, 13);
		if (chance(0.05 * level)) return;
		await call('t_word', { p_player: who, p_game: m.id, p_word: w, p_me: me, p_them: them }, t);
	};
	const poll = async (p: Phone, t: number) => {
		if (chance(0.04 * level)) { p.nextPoll = t + 15; return; }
		await send('t_seen', { p_player: p.id });
		const s = (await send('t_state', { p_player: p.id, p_t: tid }))?.state as J | undefined;
		if (!s) { p.nextPoll = t + 15; return; }
		const nap = p.nextPoll && t - p.nextPoll > 60;
		p.state = s;
		p.nextPoll = t + (chance(0.05 * level) ? int(30, 120) : pick([3, 15, 15]));
		if (s.phase === 'running' && s.mine === 'paid' && !s.done) {
			if (!s.game && !s.bye && !s.waiting) fail(`${p.id} at ${t}: running, no game, no bye, not waiting`);
			if (s.waiting || s.bye) { if (p.waitSince < 0 || nap) p.waitSince = t; else most('longest wait between rounds, min', Math.round((t - p.waitSince) / 60), seed); }
			else p.waitSince = -1;
		}
		const g = s.game;
		if (!g || g.result !== null || s.phase !== 'running') return;
		p.seenGame = g.id;
		if (g.host && !matches.has(g.id)) {
			const m = `u${seed}-${g.id}-${int(0, 99)}`;
			await call('t_session', { p_player: p.id, p_game: g.id, p_session: m }, t);
		}
	};
	const sql1 = async () => await sql`select id, a, b, session, ruled_at is not null as ruled, winner from public.t_games where tournament = ${tid} and b is not null and ruled_at is null`;

	let ended = -1, t = 0, down = 0;
	// Four hours: every round at its cutoff, with the outages, is under it.
	for (; t < 14400 && ended < 0; t += STEP) {
		const cut = outages.find(([a, d]) => t >= a && t < a + d);
		await sql`update public.t_clock set offset_s = offset_s + ${STEP}`;
		if (cut) {
			down += STEP;
			await sql`update public.t_clock set beat_at = beat_at - make_interval(secs => ${STEP})`;
			continue;
		}
		for (const x of later.splice(0).sort(() => rnd() - 0.5)) if (x.at <= t) await send(x.name, x.args); else later.push(x);
		// Paying, from 5 to 1 minutes before; a word given up never pays.
		const here = [...phones.values()].filter((p) => alive(p, t) && t >= p.nextPoll);
		if (t < start) {
			for (const p of here) if (p.pays && (!p.state || p.state.mine === 'entered')) {
				if (!p.state && !(await sql`select 1 from public.t_entries where tournament = ${tid} and player = ${p.id}`).length) await call('t_enter', { p_player: p.id, p_t: tid, p_nick: p.id, p_elo: p.elo }, t);
				await call('t_pay', { p_player: p.id, p_t: tid, p_by: pick(['coins', 'video']) }, t);
			}
			if (chance(0.01 * level) && here.length) await call('t_leave', { p_player: pick(here).id, p_t: tid }, t);
		}
		// As the service: four connections at once.
		const ticking = async () => {
			if (!trial) for (const w of (await send('t_waiting', {})) ?? []) {
				const m = matches.get(w.id);
				if (m?.ruling && t >= m.rulingAt && w.session === m.session) await send('t_rated', { p_game: w.id, p_session: w.session, p_started: new Date().toISOString(), ...m.ruling });
			}
			await send('t_tick', {});
			if (!trial) for (const u of (await send('t_unmet', {})) ?? []) if (!matches.has(u.id)) {
				if (level === 0) fail(`game ${u.id}: a side said gone with no fault drawn`);
				if (await send('t_absent', { p_game: u.id })) count('came once, then gone');
			}
		};
		const work = here.sort(() => rnd() - 0.5).map((p) => () => poll(p, t));
		work.splice(int(0, work.length), 0, ticking);
		// One after the other when it must play again the same; at once otherwise.
		if (one) for (const w of work) await w();
		else await Promise.all(work.map((w) => w()));
		if (t >= erase && t < erase + STEP) { await send('t_forget', { p_players: [pick([...phones.keys()])] }); count('erased mid tournament'); }

		for (const g of await sql1()) {
			const id = Number(g.id);
			const a = phones.get(g.a), b = phones.get(g.b);
			if (!a || !b) continue;
			let m = matches.get(id);
			if (!m) {
				if (g.session && alive(a, t) && alive(b, t) && a.seenGame === id && b.seenGame === id) {
					const winner = pick([g.a, g.b]), lost = int(0, 6), won = chance(0.15) ? int(lost + 1, 7) : chance(0.1) ? int(7, 11) : 7;
					m = { id, a: g.a, b: g.b, at: t, ends: t + int(120, 780), winner, score: { [winner]: won, [winner === g.a ? g.b : g.a]: lost }, said: new Set(), rulingAt: 0, session: g.session };
					matches.set(id, m);
				}
				continue;
			}
			const cutA = !alive(a, t) && !m.said.has(m.a), cutB = !alive(b, t) && !m.said.has(m.b);
			const done = t >= m.ends;
			if (trial) {
				if (done) {
					if (alive(a, t)) await word(m, m.a, t, m.winner === m.a ? 'won' : 'lost');
					if (alive(b, t)) await word(m, m.b, t, m.winner === m.b ? 'won' : 'lost');
				} else if (cutA !== cutB) {
					// One phone gone: the other waits a minute, then says it won.
					const stays = cutA ? b : a, gone = cutA ? a : b;
					if (++stays.quiet >= 6) { stays.quiet = 0; m.winner = stays.id; m.ends = t; if (gone.leaves > t && chance(0.3)) m.said.add(gone.id); await word(m, stays.id, t, 'won'); }
				}
			} else if (m.ruling === undefined && (done || cutA || cutB)) {
				if (cutA !== cutB) m.winner = cutA ? m.b : m.a;
				const w = chance(0.04) || (cutA && cutB) ? null : m.winner, agreed = chance(0.85);
				m.ruling = chance(0.04 * level) ? null : { p_one: m.b, p_two: chance(0.01 * level) ? 'someone' : m.a, p_winner: w, p_one_score: agreed ? m.score[m.b] : null, p_two_score: agreed ? m.score[m.a] : null };
				m.rulingAt = t + int(0, 300);
			}
		}
		const st = (await sql`select status from public.tournaments where id = ${tid}`)[0].status;
		if (st === 'done' || st === 'cancelled') ended = t;
	}
	// Late calls landing after the end change nothing.
	for (const x of later) if (x.name !== 't_enter' && x.name !== 't_leave') await send(x.name, x.args);
	await send('t_tick', {});

	const T = (await sql`select * from public.tournaments where id = ${tid}`)[0];
	const E = await sql`select * from public.t_entries where tournament = ${tid}`;
	const G = await sql`select * from public.t_games where tournament = ${tid} order by id`;
	const P = await sql`select * from public.t_pools where tournament = ${tid}`;
	const W = await sql`select * from public.t_rewards`;
	count('tournaments'); count(trial ? 'trials' : 'public'); count(T.status); count('games', G.length);
	for (const g of G) count('how ' + g.how);
	for (const [k, v] of errors) { count('error ' + k, v); if (!/40P01|57014/.test(k)) fail(`${k} x${v}`); }
	if (ended < 0) { fail(`not ended after 4 h: ${T.status}`); return [label, ...bad]; }
	const drawn = E.filter((e) => !e.out);
	if (T.status === 'cancelled') {
		if (drawn.length >= min) fail(`cancelled with ${drawn.length} present`);
		if (W.length || G.length) fail('cancelled, yet prizes or games');
	} else {
		most('longest tournament, min', Math.round((ended - start) / 60), seed);
		if (ended - start > 5 * (960 + 360 + 40) + down + 60 * P.length) fail(`too long: ${ended - start} s, down ${down}`);
		if (drawn.length < min) fail(`played with ${drawn.length}`);
		if (G.some((g) => !g.ruled_at)) fail('a game left unruled');
		for (const p of P) {
			const es = E.filter((e) => e.pool === p.pool), gs = G.filter((g) => g.pool === p.pool);
			if (es.length !== p.size || !p.done_at) fail(`pool ${p.pool}: ${es.length} of ${p.size}, done ${p.done_at}`);
			const places = es.map((e) => e.place).sort((x, y) => x - y);
			if (places.join() !== es.map((_, i) => i + 1).join()) fail(`pool ${p.pool}: places ${places}`);
			const rounds = Math.max(...gs.map((g) => g.round));
			for (let r = 1; r <= rounds; r++) {
				const ps = gs.filter((g) => g.round === r).flatMap((g) => [g.a, g.b]).filter(Boolean);
				if (new Set(ps).size !== ps.length) fail(`round ${r}: a player twice`);
				if (r <= 3 && ps.length !== es.length) fail(`round ${r}: ${ps.length} of ${es.length} playing`);
				if (r <= 3 && gs.filter((g) => g.round === r && !g.b).length !== es.length % 2) fail(`round ${r}: byes`);
			}
			for (const e of es) {
				let pts = 0, sc = 0, co = 0, wins = 0, byes = 0;
				for (const g of gs.filter((g) => g.kind === 'pool' && (g.a === e.player || g.b === e.player))) {
					const mine = g.a === e.player ? g.a_score : g.b_score, his = g.a === e.player ? g.b_score : g.a_score;
					if (g.how === 'bye') { pts += 3; sc += 7; co += 4; wins++; byes++; }
					else if (g.winner === e.player) { pts += 3; sc += mine; co += his; wins++; if (!(mine > his && mine <= 7 && his >= 0)) fail(`score ${mine}-${his}`); }
					else if (g.winner && g.how === 'forfeit') co += 7;
					else if (g.winner) { pts += 1; sc += mine; co += his; }
				}
				if (pts !== e.pts || sc !== e.scored || co !== e.conceded || wins !== e.wins || byes !== e.byes) fail(`${e.player}: ${e.pts}/${e.scored}/${e.conceded}, recounted ${pts}/${sc}/${co}`);
				if (byes > 1 && es.length > 3) fail(`${e.player}: ${byes} byes of ${es.length}`);
			}
			// The prizes, from Raphaël's tables written here again.
			const size = es.length, pot = size * 100;
			const table = ({ 13: [490, 310, 200, 130, 70, 60, 40], 14: [490, 310, 210, 140, 80, 70, 50, 50], 15: [500, 310, 210, 150, 90, 80, 60, 60, 40] } as Record<number, number[]>)[size]
				?? (size <= 12 ? [320, 200, 120, 80, 40, 40] : [500, 320, 220, 160, 100, 100, 60, 60, 40, 40]);
			const sum = table.reduce((x, y) => x + y, 0), due = table.slice(0, size).map((x) => Math.round((pot * x) / sum / 10) * 10);
			due[0] += pot - due.reduce((x, y) => x + y, 0);
			for (const e of es) {
				const w = W.filter((x) => x.player === e.player && x.id.startsWith(`t${tid}:`));
				const want = trial ? 0 : due[e.place - 1] ?? 0;
				if (w.reduce((x, y) => x + y.coins, 0) !== want || w.length > 1) if (!(erase < Infinity)) fail(`${e.player}: place ${e.place}, ${w.map((x) => x.coins)} for ${want}`);
			}
		}
		// An honest match both phones finished: won by who won it, when it was ruled by the words.
		for (const g of G) {
			const m = matches.get(Number(g.id));
			if (level === 0 && m && g.winner !== m.winner && trial) fail(`game ${g.id}: ${g.winner} for ${m.winner}`);
			if (level === 0 && g.how === 'forfeit') fail(`game ${g.id}: a forfeit with nobody absent`);
		}
	}
	for (const e of E) {
		const s = (await send('t_state', { p_player: e.player, p_t: tid }))?.state;
		if (!s || !['over', 'cancelled'].includes(s.phase) || s.waiting || (s.phase === 'over' && !e.out && (!s.done || !s.place)) || s.next !== null) fail(`${e.player}: after the end ${JSON.stringify({ phase: s?.phase, waiting: s?.waiting, done: s?.done, place: s?.place, next: s?.next })}`);
	}
	for (const w of W) {
		const r = await Promise.all(['attempt-one', 'attempt-two', 'attempt-one'].map((a) => send('t_take', { p_player: w.player, p_id: w.id, p_attempt: a })));
		const k = r[0] === 'yes' ? 'attempt-one' : 'attempt-two';
		if ((r[0] === 'yes') === (r[1] === 'yes') || r[0] !== r[2]) fail(`${w.id} taken: ${r}`);
		if (await send('t_take', { p_player: w.player, p_id: w.id, p_attempt: k }) !== 'yes') fail(`${w.id}: the same attempt told no`);
		count('prizes taken twice at once');
	}
	return bad.length ? [label, ...bad] : [];
}

await sql`update public.t_settings set slots = '[]', trial_until = null, open_from = null,
	prize_rows = '{"13": [490, 310, 200, 130, 70, 60, 40], "14": [490, 310, 210, 140, 80, 70, 50, 50], "15": [500, 310, 210, 150, 90, 80, 60, 60, 40]}'`;
const until = Date.now() + Number(minutes) * 60_000;
let seed = Number(seed0), failed = 0;
do {
	const bad = await play(seed);
	if (bad.length) { failed++; if (failed <= 40) console.log('FAILED ' + bad.join('\n   ')); }
	else if (one) console.log('ok');
	seed++;
} while (!one && Date.now() < until);
console.log(`seeds ${seed0} to ${seed - 1}: ${failed} failed`);
console.log(JSON.stringify(totals, null, 1));
console.log('worst [value, seed]: ' + JSON.stringify(worst));
await sql.end();
Deno.exit(failed ? 1 : 0);
