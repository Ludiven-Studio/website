import { useState, useEffect, useRef, useCallback } from 'react';
import { useHoldButton } from '../useHoldButton';
import {
	createWorld, stepPlayer, stepBall, resolveKicks, applyScore, step, separateAll, setTeamSize as applyTeamSize,
	playerPos, applyPlayerPos, applyBall, ballState,
	FIELD, FLOOR, GOAL_TOP, PLAYER_R, BALL_R, WIN_GOALS, DASH_DETECT,
	type World, type PlayerInput, type Side, type SlotPos,
} from './engine';
import { joinRandom, joinByCode, makeCode, multiplayerAvailable, type Match, type PosMsg, type StateMsg } from './net';
import { footLevels } from './levels';
import { playerName, setPlayerName, loadDailyRun, saveDailyRun, dailyWeekdayLabel } from '../../lib/leaderboard';
import { restore } from '../../lib/savedState';
import { useLastAsk } from '../lastAsk';
import { useSingleFlight } from '../useSingleFlight';
import { fmtCentis } from '../../lib/scoreFormat';
import { trackGame } from '../../lib/analytics';
import { isTypingTarget } from '../../lib/keyboard';
import { useLevels } from '../../lib/useLevels';
import LevelSelect from '../../components/LevelSelect';
import LevelOutcome from '../../components/LevelOutcome';
import ModeToggle from '../../components/ModeToggle';
import LeaderboardCorner from '../../components/LeaderboardCorner';
import Celebration, { useCelebration } from '../../components/Celebration';
import { usePlayClock } from '../../lib/usePlayClock';

/* =====================================================
   COCOTTE FOOT — 2v2 arena football (2D canvas). Shared ball, host-authoritative
   (host = smallest id, cf. Pong). Slots 0,1 = left team; 2,3 = right team. Host = slot 0
   (+ bot teammate slot 1), guest = slot 2 (+ bot teammate slot 3); the host simulates the
   ball and the bots. Own cocotte is simulated locally; everything else comes from the host,
   interpolated. Bot mode is fully local. Engine pur/testé dans ./engine.
   ===================================================== */

type Phase = 'menu' | 'waiting' | 'playing' | 'over';
type Role = 'host' | 'guest' | 'ai';

const SEND_HZ = 20;
const STEP = 1000 / 60;
const SCALE = 2.0; // world units → backing pixels
const VIEW_W = FIELD.W * SCALE;
const VIEW_H = FIELD.H * SCALE;
const COL_T0 = '#4da3ff'; // left team (blue)
const COL_T1 = '#ff5a5f'; // right team (red)
const DOUBLE_TAP_MS = 320; // window for a left-left / right-right dash
const teamOf = (slot: number): Side => (slot < 2 ? 0 : 1);
const DAILY_GOALS = 3; // daily challenge: first to 3 goals vs the bot (1v1), fastest time wins

interface Keys { left: boolean; right: boolean; jump: boolean; }
const readInput = (k: Keys, t: Keys): PlayerInput => ({
	move: ((k.right || t.right ? 1 : 0) - (k.left || t.left ? 1 : 0)) as -1 | 0 | 1,
	jump: k.jump || t.jump,
});

interface BotSt { wiggle: number; dir: -1 | 0 | 1; jump: boolean; idle: number; }
const freshBotSt = (): BotSt[] => [0, 1, 2, 3].map(() => ({ wiggle: 0, dir: 0 as -1 | 0 | 1, jump: false, idle: 0 }));

/** Team-aware bot: get on the own-goal side of the ball to push it toward the opponent; a
 *  backup cocotte hangs near its own half; head high balls that are close. When jammed against
 *  another cocotte it occasionally wiggles off in a random direction (and sometimes hops) to
 *  break the deadlock. `skill` (0..1) tunes how sharp it plays — low skill dawdles (short idle
 *  pauses, a wide deadband) and rarely heads the ball; high skill chases tightly and jumps more.
 *  Beatable on purpose; free-play stays at skill 1. */
function botFor(w: World, slot: number, st: BotSt, skill = 1): PlayerInput {
	const me = w.players[slot], ball = w.ball, team = me.team;
	if (st.wiggle > 0) { st.wiggle--; return { move: st.dir, jump: st.jump }; } // finish a random escape burst
	// Low-skill hesitation: occasionally freeze for a few frames so weak bots feel sluggish.
	if (st.idle > 0) { st.idle--; return { move: 0, jump: false }; }
	if (skill < 1 && Math.random() < (1 - skill) * 0.06) { st.idle = 4 + Math.floor(Math.random() * 10); return { move: 0, jump: false }; }
	for (let i = 0; i < w.players.length; i++) { // stuck against a neighbour?
		if (i === slot) continue;
		const o = w.players[i];
		if (Math.hypot(o.x - me.x, o.y - me.y) < PLAYER_R * 2 + 3 && Math.random() < 0.05) {
			st.wiggle = 16 + Math.floor(Math.random() * 20); // ~0.3–0.6s
			st.dir = Math.random() < 0.5 ? -1 : 1;
			st.jump = Math.random() < 0.4; // sometimes hop out
			return { move: st.dir, jump: st.jump };
		}
	}
	const attackDir = team === 0 ? 1 : -1;
	let targetX = ball.x - attackDir * (PLAYER_R + BALL_R) * 0.9; // stand behind the ball to shove it forward
	if (slot === 1 || slot === 3) { // backup
		const homeX = team === 0 ? FIELD.W * 0.28 : FIELD.W * 0.72;
		const ballOurSide = team === 0 ? ball.x < FIELD.W * 0.5 : ball.x > FIELD.W * 0.5;
		if (!ballOurSide) targetX = homeX;
	}
	const dead = 5 + (1 - skill) * 22; // weak bots let the ball drift before reacting
	let move: -1 | 0 | 1 = 0;
	if (targetX < me.x - dead) move = -1; else if (targetX > me.x + dead) move = 1;
	// Heading range widens and jump chance rises with skill.
	const reach = 30 + skill * 20;
	const jump = me.onGround && ball.y < me.y - 12 && Math.abs(ball.x - me.x) < reach && ball.vy > -20 && Math.random() < 0.4 + skill * 0.6;
	return { move, jump };
}

export default function FootGame({ gameId }: { gameId: string }) {
	const [phase, setPhase] = useState<Phase>('menu');
	const [name, setName] = useState('');
	const [codeInput, setCodeInput] = useState('');
	const [codePanel, setCodePanel] = useState(false);
	const [roomCode, setRoomCode] = useState<string | null>(null);
	const [status, setStatus] = useState('');
	const [scoreMe, setScoreMe] = useState(0);
	const [scoreOpp, setScoreOpp] = useState(0);
	const [oppName, setOppName] = useState('Adversaire');
	const [youWon, setYouWon] = useState(false);
	const [confirmQuit, setConfirmQuit] = useState(false);
	const [copied, setCopied] = useState(false);
	const [goalFlash, setGoalFlash] = useState('');
	const [teamSize, setTeamSize] = useState<1 | 2>(2); // menu choice: 1v1 or 2v2
	const [daily, setDaily] = useState(false); // daily-challenge mode active
	const [dailyTime, setDailyTime] = useState<number | null>(null); // winning time (centiseconds)

	const dailyRef = useRef(false);
	const dailyStartRef = useRef(0); // match start (ms) — timing basis for the daily
	usePlayClock(dailyStartRef, daily && phase === 'playing'); // the match stops while the page is hidden, its time too

	const lv = useLevels(gameId, footLevels);
	// Levels-mode tuning for the running match (refs so the rAF loop reads them without re-arming).
	const levelsRef = useRef(false); // this match is a level (variable target + per-bot skill)
	const resumeLevelRef = useRef(false);
	const targetRef = useRef(WIN_GOALS); // goals needed to win the current match
	const oppSkillRef = useRef(1); // opponent bot skill 0..1
	const mateSkillRef = useRef(1); // teammate bot skill 0..1

	const canvasRef = useRef<HTMLCanvasElement>(null);
	const skyImgRef = useRef<HTMLImageElement | null>(null); // AI stadium sky (else gradient)
	const grassImgRef = useRef<HTMLImageElement | null>(null); // AI pitch grass (else flat green)
	const runningRef = useRef(false);
	const rafRef = useRef(0);
	const lastRef = useRef(0);
	const accRef = useRef(0);
	const sendAccRef = useRef(0);

	const asking = useLastAsk();
	const matchRef = useRef<Match | null>(null);
	const roleRef = useRef<Role>('ai');
	const startedRef = useRef(false);
	const phaseRef = useRef<Phase>('menu');
	const mySlotRef = useRef(0); // 0 = host/bot (left), 2 = guest (right)

	const worldRef = useRef<World>(createWorld());
	const netPosRef = useRef<SlotPos[]>([]);         // raw networked positions per slot
	const slotRenderRef = useRef<{ x: number; y: number; face: 1 | -1 }[]>([]); // eased render positions
	const ballRenderRef = useRef({ x: FIELD.W / 2, y: FIELD.H * 0.3 });
	const prevScoreRef = useRef({ l: 0, r: 0 });
	const botStRef = useRef(freshBotSt());
	const curTeamRef = useRef<1 | 2>(2); // team size the running match was laid out with

	const keysRef = useRef<Keys>({ left: false, right: false, jump: false });
	const touchRef = useRef<Keys>({ left: false, right: false, jump: false });
	const lastTapRef = useRef({ left: 0, right: 0 });
	const dashQueuedRef = useRef<-1 | 0 | 1>(0);

	const { celebrating } = useCelebration(phase === 'over' && youWon);

	useEffect(() => { setName(playerName()); }, []);
	useEffect(() => { phaseRef.current = phase; }, [phase]);

	const isNetSlot = (role: Role, slot: number) => (role === 'host' && slot === 2) || (role === 'guest' && slot !== 2);

	const seedRender = useCallback(() => {
		const w = worldRef.current;
		netPosRef.current = w.players.map(playerPos);
		slotRenderRef.current = w.players.map((p) => ({ x: p.x, y: p.y, face: p.face }));
		ballRenderRef.current = { x: w.ball.x, y: w.ball.y };
	}, []);

	/* ---------- rendering ---------- */
	const drawCocotte = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, face: 1 | -1, isMe: boolean) => {
		if (isMe) { ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke(); }
		ctx.save();
		ctx.translate(x, y);
		ctx.scale(face, 1);
		ctx.fillStyle = '#e34b4b'; // comb
		ctx.beginPath(); ctx.arc(-r * 0.2, -r, r * 0.3, 0, Math.PI * 2); ctx.arc(r * 0.2, -r, r * 0.3, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = color; // body
		ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
		ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1.2; ctx.stroke();
		ctx.fillStyle = '#f0a830'; // beak
		ctx.beginPath(); ctx.moveTo(r * 0.7, r * 0.02); ctx.lineTo(r * 1.45, r * 0.2); ctx.lineTo(r * 0.7, r * 0.38); ctx.closePath(); ctx.fill();
		ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.34, -r * 0.28, r * 0.26, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(r * 0.4, -r * 0.28, r * 0.13, 0, Math.PI * 2); ctx.fill();
		ctx.restore();
	};

	const drawBall = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number) => {
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(spin);
		ctx.fillStyle = '#fcfcfc';
		ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
		ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
		ctx.fillStyle = '#222';
		ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill();
		for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.13, 0, Math.PI * 2); ctx.fill(); }
		ctx.restore();
	};

	const drawGoal = (ctx: CanvasRenderingContext2D, side: 'l' | 'r') => {
		const S = SCALE, top = GOAL_TOP * S, floor = FLOOR * S;
		const edge = side === 'l' ? 0 : VIEW_W;
		const inw = side === 'l' ? 1 : -1; // inward direction
		const depth = 20 * S;
		const col = side === 'l' ? COL_T0 : COL_T1; // goal wears the colour of the team that defends it
		const px = edge + inw * 4; // inset the post so its full width shows (edge is clipped)

		// tinted net area + grid
		ctx.fillStyle = side === 'l' ? 'rgba(77,163,255,0.16)' : 'rgba(255,90,95,0.16)';
		ctx.fillRect(edge, top, inw * depth, floor - top);
		ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1;
		for (let gy = top + 6; gy < floor; gy += 7) { ctx.beginPath(); ctx.moveTo(edge, gy); ctx.lineTo(edge + inw * depth, gy); ctx.stroke(); }
		for (let gx = 6; gx <= 20; gx += 7) { ctx.beginPath(); ctx.moveTo(edge + inw * gx * S, top); ctx.lineTo(edge + inw * gx * S, floor); ctx.stroke(); }

		// bright coloured frame (post + crossbar) with a glow, then a white core highlight
		ctx.save();
		ctx.lineCap = 'round'; ctx.lineJoin = 'round';
		ctx.shadowColor = col; ctx.shadowBlur = 10;
		ctx.strokeStyle = col; ctx.lineWidth = 6;
		ctx.beginPath(); ctx.moveTo(px, floor); ctx.lineTo(px, top); ctx.lineTo(px + inw * depth, top); ctx.stroke();
		ctx.restore();
		ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
		ctx.beginPath(); ctx.moveTo(px, floor); ctx.lineTo(px, top); ctx.lineTo(px + inw * depth, top); ctx.stroke();
	};

	// Load the AI sky + pitch grass once (RAF loop picks them up next frame).
	useEffect(() => {
		const load = (src: string, ref: React.RefObject<HTMLImageElement | null>) => {
			const img = new Image();
			img.onload = () => { ref.current = img; };
			img.src = src;
		};
		load('/assets/jeux/foot/sky.jpg', skyImgRef);
		load('/assets/jeux/foot/grass.jpg', grassImgRef);
	}, []);

	const draw = useCallback(() => {
		const cv = canvasRef.current; if (!cv) return;
		const ctx = cv.getContext('2d'); if (!ctx) return;
		const S = SCALE, w = worldRef.current, role = roleRef.current, mySlot = mySlotRef.current;

		const sky = ctx.createLinearGradient(0, 0, 0, FLOOR * S);
		sky.addColorStop(0, '#bfe3ff'); sky.addColorStop(1, '#e9f6ff');
		if (skyImgRef.current) ctx.drawImage(skyImgRef.current, 0, 0, VIEW_W, FLOOR * S);
		else { ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW_W, FLOOR * S); }
		if (grassImgRef.current) ctx.drawImage(grassImgRef.current, 0, FLOOR * S, VIEW_W, VIEW_H - FLOOR * S);
		else { ctx.fillStyle = '#5aa84a'; ctx.fillRect(0, FLOOR * S, VIEW_W, VIEW_H - FLOOR * S); }
		ctx.fillStyle = '#4c9440'; ctx.fillRect(0, FLOOR * S, VIEW_W, 3);
		ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([8, 10]);
		ctx.beginPath(); ctx.moveTo(VIEW_W / 2, 0); ctx.lineTo(VIEW_W / 2, FLOOR * S); ctx.stroke(); ctx.setLineDash([]);
		drawGoal(ctx, 'l'); drawGoal(ctx, 'r');

		for (let slot = 0; slot < 4; slot++) {
			if (!w.players[slot].active) continue; // 1v1 → backups hidden
			const net = isNetSlot(role, slot);
			const src = net ? slotRenderRef.current[slot] : w.players[slot];
			const color = teamOf(slot) === 0 ? COL_T0 : COL_T1;
			const vx = net ? netPosRef.current[slot].vx : w.players[slot].vx;
			if (Math.abs(vx) > DASH_DETECT) { // flash: motion-blur ghosts trailing behind
				const dir = Math.sign(vx);
				for (let g = 3; g >= 1; g--) {
					ctx.globalAlpha = 0.1 * (4 - g);
					drawCocotte(ctx, (src.x - dir * g * 5) * S, src.y * S, PLAYER_R * S, color, src.face as 1 | -1, false);
				}
				ctx.globalAlpha = 1;
			}
			drawCocotte(ctx, src.x * S, src.y * S, PLAYER_R * S, color, src.face as 1 | -1, slot === mySlot);
		}
		const b = role === 'guest' ? ballRenderRef.current : w.ball;
		drawBall(ctx, b.x * S, b.y * S, BALL_R * S, w.ball.spin);
	}, []);

	/* ---------- score / win ---------- */
	const finish = useCallback((l: number, r: number) => {
		runningRef.current = false;
		cancelAnimationFrame(rafRef.current);
		const myTeam = teamOf(mySlotRef.current); // levels: player is always team 0
		const won = myTeam === 0 ? l > r : r > l;
		setYouWon(won);
		if (dailyRef.current) {
			// Daily race: on a win, submit the elapsed time; on a loss, let the player retry.
			if (won) {
				const centis = Math.max(1, Math.round((Date.now() - dailyStartRef.current) / 10));
				setDailyTime(centis);
				saveDailyRun(gameId, { startedAt: dailyStartRef.current, done: true, state: { time: centis } });
			}
			setPhase('over');
			return;
		}
		if (levelsRef.current) { lv.finish({ won, score: l - r }); return; } // margin = my goals − opponent
		setPhase('over');
		trackGame(gameId, 'game_won');
	}, [gameId, lv]);

	const applyScores = useCallback((l: number, r: number) => {
		const myTeam = teamOf(mySlotRef.current);
		setScoreMe(myTeam === 0 ? l : r);
		setScoreOpp(myTeam === 0 ? r : l);
		const prev = prevScoreRef.current;
		if (l > prev.l || r > prev.r) { setGoalFlash('BUT !'); setTimeout(() => setGoalFlash(''), 1100); }
		prevScoreRef.current = { l, r };
		const target = dailyRef.current || levelsRef.current ? targetRef.current : WIN_GOALS;
		if (l >= target || r >= target) finish(l, r);
	}, [finish]);

	/* ---------- main loop ---------- */
	const frame = useCallback((now: number) => {
		if (!runningRef.current) return;
		let dtMs = now - lastRef.current; lastRef.current = now;
		if (dtMs > 200) dtMs = 200;
		accRef.current += dtMs;
		const role = roleRef.current, w = worldRef.current, mySlot = mySlotRef.current;

		while (accRef.current >= STEP) {
			accRef.current -= STEP;
			const dt = STEP / 1000;
			const inp = readInput(keysRef.current, touchRef.current);
			// Consume the queued double-tap ONLY when a physics step actually runs, so it's never
			// dropped on a frame that accumulated less than one step (e.g. 120 Hz displays).
			if (dashQueuedRef.current !== 0) { inp.dash = true; dashQueuedRef.current = 0; }
			const bs = botStRef.current;
			if (role === 'ai') {
				const mate = levelsRef.current ? mateSkillRef.current : 1;
				const opp = levelsRef.current ? oppSkillRef.current : 1;
				const r = step(w, dt, [inp, botFor(w, 1, bs[1], mate), botFor(w, 2, bs[2], opp), botFor(w, 3, bs[3], opp)]);
				if (r.scorer !== null) applyScores(w.score.l, w.score.r);
			} else if (role === 'host') {
				applyPlayerPos(w.players[2], netPosRef.current[2]); // guest from the network
				const live = w.kickoff <= 0;
				if (!live) w.kickoff -= dt;
				stepPlayer(w.players[0], inp, dt);
				if (w.teamSize === 2) { stepPlayer(w.players[1], botFor(w, 1, bs[1]), dt); stepPlayer(w.players[3], botFor(w, 3, bs[3]), dt); }
				separateAll(w.players);
				if (live) {
					const scorer = stepBall(w, dt);
					resolveKicks(w);
					if (scorer !== null) { applyScore(w, scorer); applyScores(w.score.l, w.score.r); }
				} else {
					w.ball.x = FIELD.W / 2; w.ball.y = FIELD.H * 0.3; w.ball.vx = 0; w.ball.vy = 0;
				}
			} else {
				stepPlayer(w.players[2], inp, dt); // guest: only my own cocotte
			}
		}

		// ease networked entities
		const k = 0.32;
		for (let slot = 0; slot < 4; slot++) {
			if (!isNetSlot(role, slot)) continue;
			const t = netPosRef.current[slot], r = slotRenderRef.current[slot];
			r.x += (t.x - r.x) * k; r.y += (t.y - r.y) * k; r.face = t.face;
		}
		if (role === 'guest') { ballRenderRef.current.x += (w.ball.x - ballRenderRef.current.x) * k; ballRenderRef.current.y += (w.ball.y - ballRenderRef.current.y) * k; }

		draw();

		// broadcast
		sendAccRef.current += dtMs;
		if (sendAccRef.current >= 1000 / SEND_HZ) {
			sendAccRef.current = 0;
			const m = matchRef.current;
			if (m && role === 'host') {
				const ctrl = w.teamSize === 2 ? [0, 1, 3] : [0]; // host-owned slots
				const slots: PosMsg[] = ctrl.map((s) => ({ slot: s, ...playerPos(w.players[s]) }));
				m.sendState({ ...ballState(w), l: w.score.l, r: w.score.r, ko: w.kickoff, ts: w.teamSize, slots } satisfies StateMsg);
			} else if (m && role === 'guest') {
				m.sendPos({ slot: mySlot, ...playerPos(w.players[mySlot]) });
			}
		}
		rafRef.current = requestAnimationFrame(frame);
	}, [applyScores, draw]);

	const startLoop = useCallback(() => {
		runningRef.current = true;
		lastRef.current = performance.now();
		accRef.current = 0;
		sendAccRef.current = 0;
		rafRef.current = requestAnimationFrame(frame);
	}, [frame]);

	/* ---------- match lifecycle ---------- */
	const resetWorld = useCallback(() => {
		worldRef.current = createWorld(curTeamRef.current);
		prevScoreRef.current = { l: 0, r: 0 };
		botStRef.current = freshBotSt();
		setScoreMe(0); setScoreOpp(0); setGoalFlash('');
		seedRender();
	}, [seedRender]);

	const startMatch = useCallback((m: Match) => {
		if (startedRef.current) return;
		startedRef.current = true;
		const host = m.isHost();
		roleRef.current = host ? 'host' : 'guest';
		mySlotRef.current = host ? 0 : 2;
		setConfirmQuit(false);
		resetWorld();
		m.onPos((p: PosMsg) => { netPosRef.current[p.slot] = { x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: p.face }; });
		m.onState((s: StateMsg) => {
			if (roleRef.current !== 'guest') return;
			const w = worldRef.current;
			applyBall(w, s); w.kickoff = s.ko;
			if (w.teamSize !== s.ts) applyTeamSize(w, s.ts); // adopt the host's 1v1 / 2v2 choice
			for (const sp of s.slots) netPosRef.current[sp.slot] = { x: sp.x, y: sp.y, vx: sp.vx, vy: sp.vy, face: sp.face };
			if (phaseRef.current === 'over' && s.l === 0 && s.r === 0) { setPhase('playing'); startLoop(); } // host restarted
			applyScores(s.l, s.r);
		});
		trackGame(gameId, 'game_started');
		setPhase('playing');
		startLoop();
	}, [applyScores, gameId, resetWorld, startLoop]);

	/** Out of any room, and of the search for one. */
	const leaveRoom = useCallback(() => {
		asking.drop();
		matchRef.current?.leave();
		matchRef.current = null;
	}, [asking]);

	const quitToMenu = useCallback(() => {
		runningRef.current = false;
		cancelAnimationFrame(rafRef.current);
		startedRef.current = false;
		leaveRoom();
		dailyRef.current = false;
		setDaily(false);
		setConfirmQuit(false);
		if (levelsRef.current) { levelsRef.current = false; lv.backToMenu(); setPhase('menu'); return; } // back to the level grid
		setPhase('menu');
	}, [lv, leaveRoom]);

	const beginNetMatch = useCallback((m: Match) => {
		levelsRef.current = false;
		matchRef.current = m;
		startedRef.current = false;
		setPhase('waiting');
		m.onPeers((peers) => {
			if (matchRef.current !== m) return; // a room left still says who is in it for a moment
			if (peers[0]) setOppName(peers[0].name || 'Adversaire');
			if (peers.length >= 1) startMatch(m);
			else if (startedRef.current) { setStatus('Adversaire parti.'); quitToMenu(); }
		});
	}, [startMatch, quitToMenu]);

	const ensureName = useCallback((): string => {
		const nm = (name || playerName()).trim();
		if (!nm) {
			setStatus('Entre un pseudo.');
			return '';
		}
		// A name the leaderboards' filter refuses (lib/names) is no name: the player is asked for another.
		if (!setPlayerName(nm)) {
			setStatus('Ce pseudo n’est pas accepté.');
			return '';
		}
		return nm;
	}, [name]);

	const playQuick = useSingleFlight(useCallback(async () => {
		const nm = ensureName();
		if (!nm) return;
		curTeamRef.current = teamSize;
		setStatus('Recherche d’un adversaire…');
		const m = await asking.wait(joinRandom(nm, teamSize));
		if (m === undefined) return;
		if (!m) { setStatus('Aucune partie libre. Réessaie ou joue contre le bot.'); return; }
		setStatus(''); setRoomCode(null); beginNetMatch(m);
	}, [ensureName, beginNetMatch, teamSize, asking]));

	const playCreateCode = useSingleFlight(useCallback(async () => {
		const nm = ensureName();
		if (!nm) return;
		curTeamRef.current = teamSize;
		const code = makeCode();
		const m = await asking.wait(joinByCode(nm, code));
		if (m === undefined) return;
		if (!m) { setStatus('Impossible de créer la partie.'); return; }
		setStatus(''); setRoomCode(code); beginNetMatch(m);
	}, [ensureName, beginNetMatch, teamSize, asking]));

	const playJoinCode = useSingleFlight(useCallback(async () => {
		const nm = ensureName();
		if (!nm) return;
		curTeamRef.current = teamSize;
		const code = codeInput.trim().toUpperCase();
		if (!code) { setStatus('Entre un code.'); return; }
		const m = await asking.wait(joinByCode(nm, code));
		if (m === undefined) return;
		if (!m) { setStatus('Partie pleine ou introuvable.'); return; }
		setStatus(''); setRoomCode(code); beginNetMatch(m);
	}, [ensureName, codeInput, beginNetMatch, teamSize, asking]));

	const playAI = useCallback(() => {
		levelsRef.current = false;
		roleRef.current = 'ai';
		mySlotRef.current = 0;
		curTeamRef.current = teamSize;
		leaveRoom();
		startedRef.current = true;
		setOppName('Ordinateur');
		setConfirmQuit(false);
		resetWorld();
		setRoomCode(null);
		trackGame(gameId, 'game_started');
		setPhase('playing');
		startLoop();
	}, [gameId, resetWorld, startLoop, teamSize, leaveRoom]);

	/* ---------- daily challenge (solo 1v1 vs bot, first to 3 goals, fastest time) ---------- */
	const startDailyRace = useCallback(() => {
		dailyRef.current = true;
		levelsRef.current = false;
		roleRef.current = 'ai';
		mySlotRef.current = 0;
		curTeamRef.current = 1; // 1v1 for a clean race
		targetRef.current = DAILY_GOALS;
		leaveRoom();
		startedRef.current = true;
		setOppName('Ordinateur');
		setConfirmQuit(false);
		resetWorld();
		setRoomCode(null);
		dailyStartRef.current = Date.now();
		trackGame(gameId, 'game_started');
		setPhase('playing');
		startLoop();
	}, [gameId, resetWorld, startLoop, leaveRoom]);

	const startDaily = useCallback(() => {
		runningRef.current = false;
		cancelAnimationFrame(rafRef.current);
		if (lv.active) lv.exit();
		leaveRoom();
		dailyRef.current = true;
		setDaily(true);
		setConfirmQuit(false);
		setDailyTime(null);
		const run = loadDailyRun(gameId);
		if (run && run.done) {
			// Already cleared today — show the result + leaderboard, no replay.
			const t = restore<{ time: number | null }>(run.state, { time: null }, (s) => typeof s.time !== 'string').time;
			setDailyTime(t);
			setYouWon(true);
			setScoreMe(DAILY_GOALS);
			setScoreOpp(0);
			setPhase('over');
			return;
		}
		startDailyRace();
	}, [gameId, lv, startDailyRace, leaveRoom]);

	const armFree = useCallback(() => {
		runningRef.current = false;
		cancelAnimationFrame(rafRef.current);
		if (lv.active) lv.exit();
		leaveRoom();
		startedRef.current = false;
		dailyRef.current = false;
		setDaily(false);
		setConfirmQuit(false);
		setPhase('menu');
	}, [lv, leaveRoom]);

	/* ---------- levels mode ---------- */
	// Enter the level grid. Leaving free/daily's net match if any.
	const armLevels = useCallback(() => {
		if (lv.menu) return;
		// The grid is a popup over the pitch: freeze the match, and resume it on close if it was a level.
		resumeLevelRef.current = levelsRef.current && runningRef.current;
		runningRef.current = false;
		cancelAnimationFrame(rafRef.current);
		leaveRoom();
		startedRef.current = false;
		levelsRef.current = false;
		dailyRef.current = false;
		setDaily(false);
		setStatus('');
		lv.enter();
	}, [lv, leaveRoom]);

	const closeLevels = useCallback(() => {
		if (lv.close()) {
			levelsRef.current = true;
			if (resumeLevelRef.current) startLoop();
			return;
		}
		dailyRef.current = false;
		setDaily(false);
		setConfirmQuit(false);
		setPhase('menu');
	}, [lv, startLoop]);

	// Start a level as a fully-local solo match (player team 0 vs AI team 1).
	const startLevel = useCallback((level: number) => {
		const cfg = lv.play(level);
		levelsRef.current = true;
		targetRef.current = cfg.target;
		oppSkillRef.current = cfg.oppSkill;
		mateSkillRef.current = cfg.mateSkill;
		curTeamRef.current = cfg.teamSize;
		roleRef.current = 'ai';
		mySlotRef.current = 0;
		leaveRoom();
		startedRef.current = true;
		setOppName('Ordinateur');
		setConfirmQuit(false);
		resetWorld();
		setRoomCode(null);
		trackGame(gameId, 'game_started');
		setPhase('playing');
		startLoop();
	}, [gameId, lv, resetWorld, startLoop, leaveRoom]);

	const rematch = useCallback(() => {
		if (roleRef.current === 'guest') return; // host / bot restarts
		resetWorld();
		setPhase('playing');
		startLoop();
		if (roleRef.current === 'host') {
			const w = worldRef.current;
			const ctrl = w.teamSize === 2 ? [0, 1, 3] : [0];
			const slots: PosMsg[] = ctrl.map((s) => ({ slot: s, ...playerPos(w.players[s]) }));
			matchRef.current?.sendState({ ...ballState(w), l: 0, r: 0, ko: w.kickoff, ts: w.teamSize, slots });
		}
	}, [resetWorld, startLoop]);

	const copyCode = useCallback(() => {
		if (!roomCode) return;
		void navigator.clipboard?.writeText(roomCode).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
	}, [roomCode]);

	/* ---------- input ---------- */
	// Two quick presses of the same direction (within DOUBLE_TAP_MS) queue a dash.
	const registerTap = useCallback((dir: 'left' | 'right') => {
		const now = performance.now(), last = lastTapRef.current;
		if (now - last[dir] < DOUBLE_TAP_MS) dashQueuedRef.current = dir === 'left' ? -1 : 1;
		last[dir] = now;
	}, []);

	useEffect(() => {
		const k = keysRef.current;
		const down = (e: KeyboardEvent) => {
			if (isTypingTarget(e.target)) return; // a/q/d/w/z and Space are typeable: leave them to the pseudo field
			if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' '].includes(e.key)) e.preventDefault();
			if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'q') { if (!k.left) registerTap('left'); k.left = true; } // rising edge only (skip auto-repeat)
			else if (e.key === 'ArrowRight' || e.key === 'd') { if (!k.right) registerTap('right'); k.right = true; }
			else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'z' || e.key === ' ') k.jump = true;
		};
		const up = (e: KeyboardEvent) => {
			if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'q') k.left = false;
			else if (e.key === 'ArrowRight' || e.key === 'd') k.right = false;
			else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'z' || e.key === ' ') k.jump = false;
		};
		window.addEventListener('keydown', down);
		window.addEventListener('keyup', up);
		return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
	}, [registerTap]);

	useEffect(() => () => {
		runningRef.current = false;
		cancelAnimationFrame(rafRef.current);
		matchRef.current?.leave();
	}, []);

	// Hold controls via NATIVE non-passive touch listeners (React pointer preventDefault is a
	// no-op → iOS cancels the hold). Left/right also register a tap for the dash double-tap.
	const holdLeft = useHoldButton(() => { touchRef.current.left = true; registerTap('left'); }, () => { touchRef.current.left = false; });
	const holdRight = useHoldButton(() => { touchRef.current.right = true; registerTap('right'); }, () => { touchRef.current.right = false; });
	const holdJump = useHoldButton(() => { touchRef.current.jump = true; }, () => { touchRef.current.jump = false; });
	const mpOff = !multiplayerAvailable();

	const cfg = lv.active ? footLevels.config(lv.level) : null;

	return (
		<div className="fo-root">
			<style>{CSS}</style>

			<ModeToggle
				daily={daily}
				onFree={armFree}
				onDaily={startDaily}
				showLevels
				levelsActive={lv.active}
				onLevels={armLevels}
			/>

			{lv.active && lv.menu && (
				<div className="fo-lvtag">Progression solo — gagne un niveau pour débloquer le suivant. Tu joues en bleu.</div>
			)}
			{lv.active && (lv.playing || lv.done) && cfg && (
				<div className="fo-lvtag">Niveau {lv.level} · premier à {cfg.target} buts · {cfg.teamSize === 2 ? '2 vs 2' : '1 vs 1'}</div>
			)}
			{daily && phase === 'playing' && (
				<div className="fo-lvtag">Défi du jour ({dailyWeekdayLabel()}) · premier à {DAILY_GOALS} buts, le plus vite · 1 vs 1</div>
			)}

			<div className="fo-stage">
				<canvas ref={canvasRef} width={VIEW_W} height={VIEW_H} className="fo-canvas" role="img" aria-label="Cocotte Foot" />

				{lv.active && lv.menu && <LevelSelect progress={lv.progress} onPick={startLevel} onClose={closeLevels} />}

				{lv.done && (
					<LevelOutcome
						level={lv.level}
						lastLevel={footLevels.count}
						won={lv.won}
						stars={lv.stars}
						detail={lv.won ? `Gagné ${scoreMe} — ${scoreOpp}` : `Perdu ${scoreMe} — ${scoreOpp}`}
						onNext={() => startLevel(lv.level + 1)}
						onReplay={() => startLevel(lv.level)}
						onMenu={() => { levelsRef.current = false; lv.backToMenu(); setPhase('menu'); }}
					/>
				)}
				{celebrating && !lv.active && <Celebration />}

				{phase === 'playing' && (
					<>
						<div className="fo-hud">
							<span style={{ color: COL_T0 }}>Bleus {teamOf(mySlotRef.current) === 0 ? scoreMe : scoreOpp}</span>
							<span className="fo-sep">—</span>
							<span style={{ color: COL_T1 }}>{teamOf(mySlotRef.current) === 0 ? scoreOpp : scoreMe} Rouges</span>
						</div>
						<button className="fo-quit" onClick={() => setConfirmQuit(true)}>✕</button>
						{goalFlash && <div className="fo-goal">{goalFlash}</div>}
						<div className="fo-pad">
							<div className="fo-dpad">
								<button className="fo-tbtn" aria-label="Gauche" ref={holdLeft}>◀</button>
								<button className="fo-tbtn" aria-label="Droite" ref={holdRight}>▶</button>
							</div>
							<button className="fo-tbtn fo-jump" aria-label="Sauter" ref={holdJump}>⤴ SAUT</button>
						</div>
					</>
				)}

				{confirmQuit && (
					<div className="fo-overlay">
						<div className="fo-card">
							<h2>Quitter la partie ?</h2>
							<button className="fo-btn fo-primary" onClick={quitToMenu}>Oui, quitter</button>
							<button className="fo-btn" onClick={() => setConfirmQuit(false)}>Continuer</button>
						</div>
					</div>
				)}

				{phase === 'menu' && !lv.active && !daily && (
					<div className="fo-overlay">
						<div className="fo-card">
							<p className="fo-sub">Premier à {WIN_GOALS} buts gagne. Fonce dans le ballon, il part en tir&nbsp;!</p>
							<div className="fo-modes" role="tablist" aria-label="Format">
								<button role="tab" aria-selected={teamSize === 1} className={`fo-mode ${teamSize === 1 ? 'active' : ''}`} onClick={() => setTeamSize(1)}>1 vs 1</button>
								<button role="tab" aria-selected={teamSize === 2} className={`fo-mode ${teamSize === 2 ? 'active' : ''}`} onClick={() => setTeamSize(2)}>2 vs 2 (+ bot)</button>
							</div>
							<input className="fo-name" value={name} maxLength={20} placeholder="Ton pseudo" onChange={(e) => setName(e.target.value)} />
							<button className="fo-btn fo-primary" disabled={mpOff} onClick={playQuick}>⚡ Partie rapide</button>
							<button className="fo-btn" disabled={mpOff} onClick={() => setCodePanel((v) => !v)}>🔑 Jouer avec un ami (code)</button>
							{codePanel && !mpOff && (
								<div className="fo-codepanel">
									<button className="fo-btn fo-small" onClick={playCreateCode}>Créer une partie</button>
									<div className="fo-coderow">
										<input className="fo-name fo-code" value={codeInput} maxLength={6} placeholder="CODE" onChange={(e) => setCodeInput(e.target.value.toUpperCase())} />
										<button className="fo-btn fo-small" onClick={playJoinCode}>Rejoindre</button>
									</div>
								</div>
							)}
							<button className="fo-btn" onClick={playAI}>🤖 Contre le bot</button>
							{status && <p className="fo-status">{status}</p>}
							{mpOff && <p className="fo-status">Multijoueur non configuré — seul le bot est dispo.</p>}
						</div>
					</div>
				)}

				{phase === 'waiting' && (
					<div className="fo-overlay">
						<div className="fo-card">
							<h2>En attente d'un adversaire…</h2>
							{roomCode && (
								<>
									<p className="fo-sub">Partage ce code (clique pour copier) :</p>
									<button className="fo-bigcode" onClick={copyCode}>{roomCode}</button>
									<p className="fo-copyhint">{copied ? 'Copié !' : ''}</p>
								</>
							)}
							<button className="fo-btn" onClick={quitToMenu}>Annuler</button>
						</div>
					</div>
				)}

				{phase === 'over' && !daily && (
					<div className="fo-overlay">
						<div className="fo-card">
							<h2>{youWon ? '🎉 Gagné !' : 'Perdu…'}</h2>
							<p className="fo-sub">{scoreMe} — {scoreOpp}{oppName ? ` · vs ${oppName}` : ''}</p>
							{roleRef.current === 'guest'
								? <p className="fo-status">En attente que l'hôte relance…</p>
								: <button className="fo-btn fo-primary" onClick={rematch}>Rejouer</button>}
							<button className="fo-btn" onClick={quitToMenu}>Menu</button>
						</div>
					</div>
				)}

				{phase === 'over' && daily && (
					<div className="fo-overlay">
						<div className="fo-card">
							{youWon ? (
								<>
									<h2>🏆 Défi réussi !</h2>
									<p className="fo-sub">
										Tu bats le bot {DAILY_GOALS}–{scoreOpp}{dailyTime != null ? ` en ${fmtCentis(dailyTime)}` : ''}.
									</p>
								</>
							) : (
								<>
									<h2>Défi manqué</h2>
									<p className="fo-sub">Le bot a atteint {DAILY_GOALS} avant toi ({scoreMe}–{scoreOpp}). Réessaie&nbsp;!</p>
									<button className="fo-btn fo-primary" onClick={startDailyRace}>↻ Réessayer</button>
								</>
							)}
							<button className="fo-btn" onClick={armFree}>Menu libre</button>
						</div>
					</div>
				)}
			</div>

			{daily && !lv.active && (
				<LeaderboardCorner game={gameId} metric="time" actions submitValue={phase === 'over' && youWon && dailyTime != null ? dailyTime : undefined} />
			)}

			<p className="fo-help">Déplace-toi ◀ ▶ et appuie sur Saut pour bondir — <strong>re-tape Saut en l'air pour planer</strong>. <strong>Double-tape ◀◀ / ▶▶ pour un dash-éclair</strong> qui bouscule les autres poules. Fonce dans le ballon pour tirer (il décolle au sol). Clavier : ← → et Espace / ↑. Tu es la cocotte cerclée d’or.</p>
		</div>
	);
}

const CSS = `
.fo-root { --fo-accent: var(--accent-regular); width: 100%; max-width: 900px; margin-inline: auto; color: var(--gray-0); font-family: var(--font-body); display: flex; flex-direction: column; align-items: center; gap: 0.75rem; }
.fo-modetoggle { width: 100%; max-width: 380px; display: flex; gap: 4px; padding: 4px; background: var(--gray-999); border: 1.5px solid var(--gray-700); border-radius: 999px; box-shadow: var(--shadow-sm); }
.fo-mseg { flex: 1; border: none; background: transparent; color: var(--gray-300); font: inherit; font-weight: 700; font-size: 14.5px; padding: 11px 8px; border-radius: 999px; cursor: pointer; white-space: nowrap; transition: background-color 0.15s ease, color 0.15s ease; }
.fo-mseg.active { background: var(--fo-accent); color: var(--accent-text-over); }
.fo-mseg:not(.active):hover { color: var(--gray-0); }
.fo-lvtag { text-align: center; color: var(--gray-300); font-size: 12.5px; font-weight: 500; }
.fo-stage { position: relative; width: 100%; aspect-ratio: ${FIELD.W} / ${FIELD.H}; border-radius: 14px; overflow: hidden; box-shadow: var(--shadow-md); background: #bfe3ff; }
.fo-canvas { display: block; width: 100%; height: 100%; object-fit: contain; touch-action: none; }
/* Site global fullscreen. Landscape: the pitch fills the screen. Portrait: keep the
   pitch aspect at FULL WIDTH (a band), controls overlaid — not a tiny centred strip. */
.game-page.gf-full .fo-root { max-width: none; width: 100%; }
.game-page.gf-full .fo-help { display: none; }
@media (orientation: landscape) {
  .game-page.gf-full .fo-root { height: 100%; }
  .game-page.gf-full .fo-stage { flex: 1; aspect-ratio: auto; border-radius: 0; }
  .game-page.gf-full .fo-quit { right: 130px; }
}
.fo-hud { position: absolute; top: 8px; left: 0; right: 0; display: flex; justify-content: center; gap: 10px; font-weight: 900; font-size: clamp(15px, 3.5vw, 22px); text-shadow: 0 1px 3px rgba(0,0,0,0.35); pointer-events: none; }
.fo-sep { color: rgba(255,255,255,0.8); }
.fo-goal { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: clamp(30px, 9vw, 68px); color: #fff; text-shadow: 0 3px 10px rgba(0,0,0,0.5); pointer-events: none; animation: fo-pop 0.3s ease; }
@keyframes fo-pop { from { transform: scale(0.5); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.fo-quit { position: absolute; top: 8px; right: 10px; border: none; background: rgba(0,0,0,0.35); color: #fff; font: inherit; font-weight: 700; border-radius: 999px; width: 30px; height: 30px; cursor: pointer; }
/* A phone's pitch is shorter than the menu card: it grows under one (the canvas is contain-fitted, no stretch). */
.fo-stage:has(.fo-overlay) { min-height: 430px; }
/* Over the pitch only: fixed to the viewport it covered the mode tabs, so Niveaux and Défi could not
   be reached from the menu. A card taller than a phone's pitch scrolls in it. */
.fo-overlay { position: absolute; inset: 0; z-index: 50; display: flex; overflow-y: auto; padding: 0.75rem; background: rgba(10,14,20,0.55); backdrop-filter: blur(2px); }
.fo-card { background: var(--gray-999); border: 2px solid var(--fo-accent); border-radius: 16px; padding: 20px 26px; box-shadow: var(--shadow-lg); text-align: center; display: flex; flex-direction: column; gap: 10px; align-items: center; max-width: 360px; width: 88%; margin: auto; }
.fo-card h2 { margin: 0; font-family: var(--font-brand); font-size: 22px; }
.fo-sub { margin: 0; color: var(--gray-300); font-size: 13px; line-height: 1.5; }
.fo-modes { display: flex; gap: 6px; }
.fo-mode { border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-300); font: inherit; font-weight: 600; font-size: 13px; border-radius: 999px; padding: 6px 14px; cursor: pointer; }
.fo-mode.active { background: var(--fo-accent); color: var(--accent-text-over); border-color: var(--fo-accent); }
.fo-status { margin: 0; color: var(--gray-300); font-size: 12.5px; }
.fo-name { font: inherit; color: var(--gray-0); background: var(--gray-900); border: 1.5px solid var(--gray-700); border-radius: 999px; padding: 9px 16px; width: 100%; text-align: center; }
.fo-name:focus-visible { outline: none; border-color: var(--fo-accent); }
.fo-btn { border: 1.5px solid var(--gray-700); background: transparent; color: var(--gray-0); font: inherit; font-weight: 700; font-size: 15px; border-radius: 999px; padding: 10px 18px; cursor: pointer; width: 100%; transition: background-color var(--theme-transition), border-color var(--theme-transition); }
.fo-btn:hover:not(:disabled) { border-color: var(--fo-accent); }
.fo-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.fo-primary { background: var(--fo-accent); color: var(--accent-text-over); border-color: var(--fo-accent); }
.fo-small { width: auto; font-size: 13px; padding: 8px 14px; }
.fo-codepanel { display: flex; flex-direction: column; gap: 8px; width: 100%; align-items: center; }
.fo-coderow { display: flex; gap: 8px; width: 100%; }
.fo-code { text-transform: uppercase; letter-spacing: 3px; font-weight: 800; }
.fo-bigcode { font-family: var(--font-brand); font-size: 34px; font-weight: 800; letter-spacing: 6px; background: var(--gray-900); border: 2px dashed var(--fo-accent); color: var(--link-color); border-radius: 12px; padding: 10px 20px; cursor: pointer; }
.fo-copyhint { min-height: 16px; margin: 0; color: var(--link-color); font-size: 12.5px; }
.fo-pad { position: absolute; left: 12px; right: 12px; bottom: 12px; z-index: 2; display: flex; justify-content: space-between; gap: 12px; user-select: none; pointer-events: none; }
.fo-dpad { display: flex; gap: 12px; }
.fo-tbtn { pointer-events: auto; border: none; background: rgba(0,0,0,0.34); color: #fff; font: inherit; font-weight: 800; font-size: 22px; border-radius: 14px; padding: 14px 22px; cursor: pointer; touch-action: none; box-shadow: var(--shadow-sm); backdrop-filter: blur(2px); }
.fo-tbtn:active { background: var(--fo-accent); color: var(--accent-text-over); }
.fo-jump { font-size: 18px; padding: 14px 26px; }
.fo-help { max-width: 560px; text-align: center; color: var(--gray-300); font-size: 12.5px; line-height: 1.5; margin: 0; }
`;
