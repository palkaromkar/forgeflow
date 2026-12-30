import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFECTS, PARTS, routeOf, POS_TOL, STATIONS, WIN, isAluminium, onItsWay, moreFor, roll, type Defect, type Sim, type PartId, type StationId, type Unit } from './engine.ts';
import { PartIcon, PartShape, PART_COLOUR } from './Art.tsx';
import { Drawing, EdgeZoom, Fit, HoleTarget } from './Tolerance.tsx';
import { beep } from './sound.ts';
import { goalFor } from './machines.ts';
import { RawIcon } from './Scenes.tsx';
import { Info } from './Story.tsx';

export type Result = Partial<Unit>;
type Play = { sim: Sim; unit: Unit; /** `note` says how it went in plain words. `tech` is the measurement behind it. */ done: (r: Result, note: string, tone: 'ok' | 'warn' | 'bad' | 'info', tech?: string) => void };

let frozen = false;
/** Stops every bench while the shift is paused. */
export const freeze = (on: boolean) => { frozen = on; };
/** Runs `fn(dt)` every frame and re-renders. */
function useLoop(fn: (dt: number) => void) {
  const f = useRef(fn), [, set] = useState(0); f.current = fn;
  useEffect(() => { let id = 0, last = performance.now(); const go = (t: number) => { if (!frozen) f.current(Math.min(0.05, (t - last) / 1000)); last = t; set(n => n + 1); id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); }, []);
}
/** Press-and-hold with mouse, touch or the space bar. */
function useHold(tap?: () => void) {
  const on = useRef(false), t = useRef(tap); t.current = tap;
  const start = () => { if (!on.current) { on.current = true; t.current?.(); } }, stop = () => { on.current = false; };
  useEffect(() => {
    const d = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) start(); } }, u = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); stop(); } };
    addEventListener('keydown', d); addEventListener('keyup', u); addEventListener('blur', stop);
    return () => { removeEventListener('keydown', d); removeEventListener('keyup', u); removeEventListener('blur', stop); };
  }, []);
  return { on, bind: { onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); start(); }, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: (e: React.MouseEvent) => e.preventDefault() } };
}
const HoldButton = ({ bind, children, colour, call }: { bind: object; children: ReactNode; colour: string; /** The coach is pointing at it. */ call?: boolean }) => <button className={`btn hold flex-1 min-w-[150px] !min-h-[56px] text-[17px] ${call ? 'nudge' : ''}`} style={{ background: colour, borderColor: colour, color: '#fff' }} {...bind}>{children}</button>;
const Stage = ({ children, label }: { children: ReactNode; label: string }) => <svg viewBox="0 0 640 210" className="block w-full bg-[#f4f6f9] short:max-h-[64px]" role="img" aria-label={label}>{children}</svg>;
const Pair = ({ children, part }: { children: ReactNode; part?: PartId }) => <div className="px-4 pt-3 grid sm:grid-cols-2 gap-3 items-start">{children}{part && <div className="hidden sm:block"><Drawing part={part} /></div>}</div>;
/** The measurements and drawings. Closed unless the player asks for them. */
const Detail = createContext(false);
const More = ({ children }: { children: ReactNode }) => useContext(Detail) ? <>{children}</> : null;
/** The one thing to do now. */
/** The space for two lines is always kept, so the button never moves under a finger. */
const Say = ({ children, good, warn, coach }: { children: ReactNode; good?: boolean; warn?: boolean; /** The game is standing still for this. */ coach?: string }) => <div className="px-3 pt-2 short:pt-1"><p className="min-h-[50px] short:min-h-0 flex items-center rounded-xl px-2.5 text-[17px] short:text-[14px] leading-snug font-bold" aria-live="polite" style={coach ? { background: '#1d6fe2', color: '#fff' } : { color: good ? '#15803d' : warn ? '#b45309' : undefined }}>{coach ? <span><span className="sr-only">Paused for you. </span><span aria-hidden="true">❚❚ </span>{coach}</span> : children}</p></div>;

/** On the player's first part, the game stops at the moments that matter and waits for the right move. */
const Coached = createContext(false);
function useCoach(times: number) {
  const on = useContext(Coached), c = useRef({ text: '', until: null as null | (() => boolean), left: times }).current;
  /** True while the bench must stand still. */
  const stop = (when: boolean, until: () => boolean, text: string) => {
    if (!on) return false;
    if (c.until) { if (!c.until()) return true; c.until = null; c.text = ''; return false; }
    if (!when || c.left <= 0) return false;
    c.left--; c.until = until; c.text = text; beep('bell'); return true;
  };
  return { stop, text: c.until && !c.until() ? c.text : '' };
}

/** How worn the cutting tool is, with the point where parts start to fail. */
export function WearBar({ wear, limit = 60 }: { wear: number; limit?: number }) {
  const bad = wear > limit, soon = !bad && wear > limit - 15, col = bad ? '#dc2626' : soon ? '#d97706' : '#16a34a';
  return <div className="min-w-0 flex-1"><div className="flex justify-between gap-2 text-[14px] font-bold leading-tight"><span>Cutting tool</span><span style={{ color: bad ? '#dc2626' : soon ? '#92400e' : '#15803d' }}>{bad ? '▲ Worn out' : soon ? 'Getting blunt' : 'Sharp'}</span></div>
    <div role="meter" aria-label="Tool wear" aria-valuenow={Math.round(wear)} aria-valuemin={0} aria-valuemax={100} className="relative h-3 mt-1.5 rounded-full" style={{ background: `linear-gradient(90deg,#e2e8f0 ${limit}%,#fecaca ${limit}%)` }}><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(3, wear)}%`, background: col }} /><b className="absolute -inset-y-1 w-[3px] -ml-px rounded bg-ink" style={{ left: `${limit}%` }} /></div>
    <p className="mt-1.5 text-[14px] leading-snug" style={{ color: bad ? '#b91c1c' : '#4a5a70' }}>{bad ? 'Parts will start to fail. Change the tool now.' : soon ? 'Change it before it passes the mark.' : 'Past the mark, parts start to fail.'}</p></div>;
}
/** True once this part is finished. Its controls then give way to the result. */
const Finished = createContext(false);
const Row = ({ children }: { children: ReactNode }) => useContext(Finished) ? null : <div className="sticky -bottom-2 sm:-bottom-3 z-[1] bg-white flex flex-wrap short:flex-nowrap items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 short:py-1.5 border-t border-line sm:border-0">{children}</div>;
const Read = ({ k, v, good }: { k: string; v: string; good?: boolean | null }) => <div className="min-w-0"><div className="text-[13px] leading-tight text-mute">{k}</div><div className="num text-[16px] sm:text-lg font-bold whitespace-nowrap" style={{ color: good == null ? undefined : good ? '#15803d' : '#dc2626' }}>{v}</div></div>;

/** The colour of every "Let go now". */
const LET = '#15803d';
/** Numbered steps, for a job done in stages. */
const Steps = ({ names, at }: { names: string[]; at: number }) => <ol className="grid short:hidden grid-cols-2 gap-2 px-3 sm:px-4 pb-2 text-[14px] font-bold leading-tight">{names.map((t, i) => <li key={t} aria-current={i === at ? 'step' : undefined} className="flex items-center gap-2 rounded-xl px-2.5 py-1.5" style={{ background: i === at ? '#1d6fe2' : '#eef2f7', color: i === at ? '#fff' : i < at ? '#15803d' : '#4a5a70' }}><span className="num">{i < at ? '●' : i + 1}</span>{t}</li>)}</ol>;

/** Diameter, in mm, from which roughing should stop and the finish cut takes over. */
const ALLOW = 50.8;
/* ---------- Lathe: rough to the allowance, then fine to size (validation spec, section 2A) ---------- */
function Lathe({ sim, unit, done }: Play) {
  const p = PARTS[unit.part], tol = p.tol!, redo = unit.reworked && unit.dia > 0;
  const s = useRef({ dia: redo ? unit.dia : 52.1 + roll(unit.id, 5) * 0.4 + (unit.flash ? 1 : 0) + (unit.stockBad ? 0.6 : 0), ra: redo ? unit.ra : 12.5, fine: redo ? 1 : 0, over: false }).current;
  // Rough down to the allowance, let go, and the same button becomes the finish cut. Letting go at size finishes the part.
  const [feed, setFeed] = useState<'rough' | 'fine'>(redo ? 'fine' : 'rough'), [cool, setCool] = useState(true), hold = useHold(), m = sim.st.lathe, was = useRef(false), coach = useCoach(3);
  const cutting = hold.on.current && !s.over, allow = s.dia <= ALLOW, sized = s.dia <= 50 + tol, near = s.dia <= 50 + tol + 0.045;
  useLoop(dt => {
    if (s.over) return;
    if (coach.stop(hold.on.current && (feed === 'rough' ? s.dia <= 50.5 : s.dia <= 50 + tol * 0.4), () => !hold.on.current, 'The marker is in the green. Let go now.')) return;
    if (!hold.on.current) { if (was.current) { was.current = false; if (s.dia <= 50 + tol) finish(); else if (s.dia <= ALLOW) setFeed('fine'); } return; }
    was.current = true;
    const d = (feed === 'rough' ? 0.92 : 0.17) * dt; s.dia -= d; if (sim.tools.poka) s.dia = Math.max(50 - tol * 0.6, s.dia); // hard stop
    if (feed === 'fine') s.fine += d; else s.fine = 0;
    // Fine feed only gives its finish once it has removed the roughing marks.
    s.ra = (feed === 'rough' ? 6.3 : s.fine < 0.1 ? 6.3 - s.fine * 45 : 0.7) + (m.wear > 60 ? 1.4 : 0) + (cool ? 0 : 0.65);
    m.wear = Math.min(100, m.wear + (feed === 'rough' ? 5 : 2) * (cool ? 0.55 : 1.85) * dt);
    if (s.dia < 49.6) finish();
  });
  const finish = () => {
    if (s.over) return; s.over = true;
    const e = s.dia - 50, okD = Math.abs(e) <= tol, okR = s.ra <= p.ra!, size = `Ø ${s.dia.toFixed(3)} mm, Ra ${s.ra.toFixed(1)} µm`;
    const defect: Defect | null = e < -tol ? 'undersize' : e > tol ? 'oversize' : okR ? null : e > -tol / 2 ? 'rough' : 'undersize';
    const base = { dia: s.dia, ra: s.ra, defect };
    if (!defect) done(base, '● Good part. The size and the surface are right.', 'ok', size);
    else if (e > tol) done(base, '▲ Too big. There is still metal to cut off.', 'warn', size);
    else if (e < -tol) done(base, '■ Too small. You held on too long, and metal can’t be added back.', 'bad', size);
    else done(base, `▲ The size is right, but the surface is too rough.${m.wear > 60 ? ' The tool is worn, so change it.' : cool ? ' It needs a finish cut.' : ' Turn the coolant on.'}`, 'warn', `${size}, limit Ra ${p.ra}`);
  };
  // The bar: rough 0 to 44%, finish 44 to 68%, size 68 to 76%, scrap beyond. Rough has room to spare, the final size does not.
  const pos = (d: number) => d >= ALLOW ? Math.max(1, 44 - ((d - ALLOW) / 2.3) * 43) : d >= 50 + tol ? 44 + ((ALLOW - d) / (ALLOW - 50 - tol)) * 24 : d >= 50 - tol ? 68 + ((50 + tol - d) / (2 * tol)) * 8 : Math.min(98.5, 76 + ((50 - tol - d) / 0.35) * 22);
  const step = feed === 'rough' ? 0 : 1, now = cutting && (step ? near : allow);
  const say = s.over ? 'The part is finished.' : now ? (sized || !step ? 'In the green. Let go now.' : 'Reaching the green. Let go now.') : step && near ? 'Almost there. Tap once more.' : 'Hold until the marker reaches green.';
  // Both steps read the same way: hold through amber, release in green.
  const HOLD = ['#fbbf24', 'Hold'], GO = ['#22c55e', 'Let go here'], OFF = ['#e2e8f0', ''], SCRAP = ['#f87171', 'Too far'];
  const zones = s.over ? [OFF, OFF, ['#22c55e', 'Right size'], SCRAP] : step ? [OFF, HOLD, GO, SCRAP] : [HOLD, GO, OFF, SCRAP], edge = [0, 44, 68, 76, 100], mid = step || s.over ? [0, 49, 72, 94] : [22, 56, 0, 94];
  const h = 62 + (s.dia - 50) * 13, y = 88 - h / 2, marks = s.ra > 3.2 ? 0.5 : s.ra > 1.6 ? 0.2 : 0;
  return <>
    <Steps names={['Rough cut', 'Finish cut']} at={s.over ? 2 : step} />
    <Stage label="Lathe cutting a spinning steel bar">
      <rect x="16" y="164" width="608" height="34" rx="7" fill="#0e7490" /><rect x="26" y="152" width="588" height="14" rx="4" fill="#cbd5e1" /><rect x="16" y="22" width="132" height="132" rx="10" fill="#0891b2" />
      <rect x="28" y="38" width="108" height="50" rx="6" fill="#e2e8f0" /><text x="82" y="60" textAnchor="middle" className="num" fontSize="17" fontWeight="700" fill="#182230">{feed === 'rough' ? '850' : '1,850'} rpm</text><text x="82" y="79" textAnchor="middle" className="num" fontSize="14" fill="#4a5a70">{feed === 'rough' ? '0.35' : '0.06'} mm/r</text>
      <circle cx="58" cy="122" r="9" fill={cutting ? '#22c55e' : '#14532d'} /><circle cx="104" cy="122" r="9" fill="#dc2626" /><rect x="148" y="44" width="44" height="88" rx="6" fill="#64748b" /><rect x="156" y="35" width="24" height="14" rx="3" fill="#94a3b8" /><rect x="156" y="127" width="24" height="14" rx="3" fill="#94a3b8" />
      <clipPath id="bar"><rect x="192" y={y} width="252" height={h} rx="3" /></clipPath><rect x="192" y={y} width="252" height={h} rx="3" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
      <g clipPath="url(#bar)"><g className={cutting ? 'stripe' : ''}>{Array.from({ length: 11 }, (_, i) => <rect key={i} x="192" y={14 + i * 14} width="252" height="5" fill={i % 2 ? '#fff' : '#94a3b8'} opacity=".5" />)}</g>{Array.from({ length: 17 }, (_, i) => <line key={i} x1={206 + i * 14} x2={206 + i * 14} y1="30" y2="150" stroke="#475569" strokeWidth="2" opacity={marks} />)}<rect x="192" y="72" width="252" height="9" fill="#fff" opacity={s.ra < 1.7 ? 0.7 : 0.1} /></g>
      <rect x="192" y="57" width="252" height="62" fill="none" stroke="#15803d" strokeWidth="2" strokeDasharray="7 5" />
      <path d="M352 0Q352 22 330 32" fill="none" stroke="#64748b" strokeWidth="9" strokeLinecap="round" />{cutting && cool && <polygon points={`326,32 296,${y + 12} 350,${y + 12}`} fill="#38bdf8" opacity=".55" />}
      <g transform={`translate(0 ${y + h})`}><polygon points="306,14 328,14 317,0" fill={feed === 'rough' ? '#0284c7' : '#22c55e'} stroke="#182230" /><rect x="294" y="14" width="48" height="24" rx="3" fill="#475569" /></g>
      {cutting && <path className="arc" d={`M326 ${y + h}q14 -8 18 8m-30 -6q-14 2 -12 16`} stroke="#f59e0b" strokeWidth="3.5" fill="none" strokeLinecap="round" />}
      <rect x="500" y="46" width="108" height="108" rx="10" fill="#0e7490" /><polygon points="500,76 444,88 500,100" fill="#94a3b8" /><circle cx="608" cy="100" r="16" fill="#e2e8f0" stroke="#475569" strokeWidth="3" />
    </Stage>
    <Say coach={coach.text} good={now}>{say}</Say>
    <div className="px-4 pt-1.5"><div data-gauge className="relative h-8 short:h-6 rounded-full bg-white border border-line overflow-hidden">{zones.map(([background], i) => <i key={i} className="absolute inset-y-0" style={{ left: `${edge[i]}%`, width: `${edge[i + 1] - edge[i]}%`, background }} />)}<b className="absolute inset-y-0 w-[6px] -ml-[3px] bg-ink" style={{ left: `${pos(s.dia)}%` }} /></div>
      <div className="relative h-5 text-[13px] font-bold">{zones.map(([, t], i) => t && <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${mid[i]}%`, color: t === 'Too far' ? '#dc2626' : t === 'Hold' ? '#92400e' : '#15803d' }}>{t}</span>)}</div></div>
    {!s.over && <div className={`px-4 pt-1 ${m.wear > 45 ? '' : 'short:hidden'} flex items-center gap-3`}><WearBar wear={m.wear} />{m.wear > 45 && <button className={`btn shrink-0 ${m.wear > 60 ? 'go nudge' : ''}`} onClick={() => { m.wear = 0; beep('ok'); }}>Change tool</button>}</div>}
    <More><div className="px-4 pt-3 grid grid-cols-2 sm:flex sm:flex-wrap gap-x-3 sm:gap-x-7 gap-y-1"><Read k={`Diameter, 50 ±${tol.toFixed(3)}`} v={`${s.dia.toFixed(3)} mm`} good={s.dia > 50.5 ? null : Math.abs(s.dia - 50) <= tol} /><Read k={`Finish, max ${p.ra}`} v={`Ra ${s.ra.toFixed(1)}`} good={s.ra <= p.ra!} /></div>
    <div className="px-4 pt-2"><button className="btn" aria-pressed={cool} onClick={() => setCool(!cool)}>Coolant {cool ? 'on' : 'off'}</button></div>
    <Pair part={unit.part}><EdgeZoom dia={s.dia} tol={tol} /></Pair></More>
    <Row><HoldButton call={!!coach.text} bind={hold.bind} colour={now ? '#15803d' : '#b45309'}>{now ? 'Let go now' : step ? (near && !s.over ? 'Tap to finish' : 'Hold for finish cut') : 'Hold for rough cut'}</HoldButton></Row>
  </>;
}

/* ---------- Forging: strike inside the window ---------- */
function Forge({ unit, sim, done }: Play) {
  const [lo, hi] = WIN.forge, cold = Math.min(850, lo - 40), deg = (n: number) => n.toLocaleString();
  const s = useRef({ t: 680, hit: false }).current, rate = (unit.stockBad ? 200 : 145), coach = useCoach(1);
  const strike = () => {
    if (s.hit || (sim.tools.poka && s.t < lo)) return; s.hit = true; beep('hit'); const t = Math.round(s.t), T = `${t.toLocaleString()} °C`;
    if (t > hi) done({ defect: 'burnt' }, '■ Too hot. The metal is ruined, so this one is scrap.', 'bad', `Struck at ${T}`);
    else if (t < cold) done({ defect: 'crack' }, 'Far too cold. Cracks may be hiding inside.', 'info', `Struck at ${T}`);
    else if (t < lo) done({ flash: true }, '▲ A bit too cold, so it kept some extra metal. The next machine needs longer to cut it off.', 'warn', `Struck at ${T}`);
    else done({ flash: false }, '● Good strike. The shape is right.', 'ok', `Struck at ${T}`);
  };
  const hold = useHold(strike); useLoop(dt => { if (s.hit || coach.stop(s.t >= (lo + hi) / 2, () => s.hit, 'The marker is in the orange. Tap now.')) return; s.t += rate * dt; if (s.t > 1400) strike(); });
  const f = Math.min(1, (s.t - 680) / 600), col = `rgb(${Math.round(120 + 135 * f)},${Math.round(50 + 150 * f * f)},${Math.round(30 + 60 * f * f * f)})`, pc = (t: number) => ((t - 680) / 720) * 100;
  return <>
    <Steps names={['Heat the metal', 'Strike']} at={s.hit ? 2 : s.t < lo ? 0 : 1} />
    <Stage label="Forging press with a glowing billet"><rect x="150" y="176" width="340" height="26" rx="5" fill="#64748b" /><rect x="176" y="20" width="34" height="158" fill="#c6d0dc" /><rect x="430" y="20" width="34" height="158" fill="#c6d0dc" /><rect x="160" y="10" width="320" height="34" rx="6" fill="#ea8a4e" />
      <g style={{ transition: 'transform .12s ease-in', transform: s.hit ? 'translateY(38px)' : 'none' }}><rect x="298" y="40" width="44" height="40" fill="#94a3b8" /><rect x="256" y="74" width="128" height="30" rx="4" fill="#475569" /></g>
      <rect x="236" y="156" width="168" height="22" rx="4" fill="#475569" /><ellipse cx="320" cy="146" rx={90 + f * 40} ry={34 + f * 14} fill="#ea580c" opacity={0.08 + f * 0.2} />{s.hit ? <rect x="250" y="142" width="140" height="15" rx="6" fill={col} /> : <rect x="280" y="120" width="80" height="37" rx="7" fill={col} />}</Stage>
    <Say coach={coach.text} good={s.t >= lo && s.t <= hi && !s.hit} warn={s.t > hi && !s.hit}>{s.hit ? 'The press has struck.' : s.t < lo ? `Heating up${unit.stockBad ? ' fast, this piece is thin' : ''}. Wait for the orange zone.` : s.t <= hi ? 'Ready. Strike now!' : 'Too hot! Strike now.'}</Say>
    <div className="px-4 pt-2"><div data-gauge className="relative h-7 rounded-full overflow-hidden bg-[#cbd5e1]"><i className="absolute inset-y-0 bg-[#fde68a]" style={{ left: `${pc(cold)}%`, width: `${pc(lo) - pc(cold)}%` }} /><i className="absolute inset-y-0 bg-[#fb923c]" style={{ left: `${pc(lo)}%`, width: `${pc(hi) - pc(lo)}%` }} /><i className="absolute inset-y-0 right-0 bg-[#fca5a5]" style={{ left: `${pc(hi)}%` }} /><b className="absolute inset-y-0 w-[5px] bg-ink" style={{ left: `${Math.min(99, pc(s.t))}%` }} /></div><div className="flex justify-between text-[13px] font-bold"><span className="text-mute">Too cold</span><span className="text-heat ml-[30%]">Strike</span><span className="text-bad">Too hot</span></div></div>
    <More><div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Billet, strike at ${deg(lo)} to ${deg(hi)} °C`} v={`${Math.round(s.t).toLocaleString()} °C`} good={s.t < lo ? null : s.t <= hi} /></div></More>
    <Row><HoldButton call={!!coach.text} bind={hold.bind} colour="#c2410c">Strike</HoldButton></Row></>;
}

/* ---------- Casting: pour inside the window with a steady, laminar flow ---------- */
function Cast({ unit, sim, done }: Play) {
  const [lo, hi] = WIN.cast;
  const s = useRef({ t: hi + 14, flow: 0, fill: 0, time: 0, rough: 0, over: false }).current, hold = useHold(), drop = unit.stockBad ? 10.5 : 8, coach = useCoach(5), up = 'Tipping too fast. Let go for a moment.', dn = 'Slowing down. Hold again.';
  useLoop(dt => {
    if (s.over) return;
    const h = hold.on.current, held = () => hold.on.current, free = () => !hold.on.current;
    if (!s.time ? coach.stop(!h && s.t <= hi, held, 'The metal is ready. Hold the button to pour.') : h ? coach.stop(s.flow > 0.64, free, up) : coach.stop(s.flow < 0.46, held, dn)) return;
    s.t -= drop * dt; s.flow = Math.max(0, Math.min(1, s.flow + (hold.on.current && !(sim.tools.poka && s.t > hi) ? 0.55 : -0.55) * dt));
    if (s.flow > 0.02) { s.time += dt; s.fill = Math.min(1, s.fill + s.flow * 0.29 * dt); if (s.time > 0.8 && (s.flow < 0.4 || s.flow > 0.7 || s.t > hi)) s.rough += dt; }
    if (s.fill >= 1 || s.t < lo - 20) {
      s.over = true; beep('hit'); const share = s.rough / Math.max(1, s.time);
      if (s.t < lo) done({ defect: 'misrun' }, '■ The metal went cold before the mould was full. This one is scrap.', 'bad', `${Math.round(s.t)} °C at the end`);
      else { const bad = share > 0.28; done({ defect: bad ? 'porosity' : null }, sim.tools.jidoka ? (bad ? '◆ Air bubbles found inside. Stopped here before it cost more.' : '● Good casting, solid all through.') : bad ? 'Mould full, but the pour was unsteady. Air bubbles may be trapped inside.' : '● Mould full. A smooth pour.', bad ? 'info' : 'ok', `${Math.round(share * 100)}% of the pour outside the band`); }
    }
  });
  const ok = s.flow >= 0.4 && s.flow <= 0.7, ease = hold.on.current && s.flow > 0.55;
  return <>
    <Steps names={['Let it cool', 'Pour steadily']} at={s.over ? 2 : s.time || s.t <= hi ? 1 : 0} />
    <Stage label="Ladle pouring molten aluminium into a sand mould"><rect x="196" y="96" width="250" height="104" rx="8" fill="#b79c74" /><rect x="196" y="144" width="250" height="4" fill="#8f7750" /><path d="M306 96h30v26h66v56h-162v-56h66z" fill="#5f4a30" /><clipPath id="mould"><path d="M306 96h30v26h66v56h-162v-56h66z" /></clipPath><rect x="230" width="190" y={178 - 82 * s.fill} height="90" fill="#ffa726" clipPath="url(#mould)" />
      <g transform={`translate(270 44) rotate(${s.flow * 48} 44 0)`}><path d="M-46 -22h90l-14 56h-62z" fill="#64748b" /><path d="M-42 -14h82l-3 10h-76z" fill="#ff9a2e" /></g>{s.flow > 0.02 && !s.over && <rect x={321 - s.flow * 9} y="44" width={s.flow * 18} height={134 - 82 * s.fill} rx="4" fill="#ffb74d" />}{s.flow > 0.72 && <path className="arc" d="M300 92l-18 -14m60 14l20 -16m-50 8l-4 -20" stroke="#ff7a1a" strokeWidth="5" strokeLinecap="round" />}</Stage>
    <Say coach={coach.text} good={ok && !s.over} warn={!!s.time && !ok && !s.over}>{s.over ? 'The pour is finished.' : !s.time ? (s.t > hi ? 'The metal is still too hot. Wait a moment.' : `Hold the button to pour.${unit.stockBad ? ' It is cooling fast.' : ''}`) : ok ? 'Good. Keep the marker in the orange.' : s.flow > 0.7 ? 'Too fast. Let go.' : 'Too slow. Hold.'}</Say>
    <div className="px-4 pt-2"><Gauge v={s.flow} a={0.4} b={0.7} colour="#fb923c" /></div><More><div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Melt, pour at ${lo} to ${hi} °C`} v={`${Math.round(s.t)} °C`} good={s.t <= hi && s.t >= lo} /><Read k="Mould filled" v={`${Math.round(s.fill * 100)}%`} /><Read k="Flow" v={s.flow < 0.02 ? 'Closed' : ok ? 'Laminar' : s.flow > 0.7 ? 'Splashing' : 'Too slow'} good={s.flow < 0.02 ? null : ok} /></div></More><Row><HoldButton call={!!coach.text} bind={hold.bind} colour={ease ? LET : '#c2410c'}>{ease ? 'Let go now' : 'Hold to pour'}</HoldButton></Row></>;
}
const Gauge = ({ v, a, b, colour, text = ['Too slow', 'Just right', 'Too fast'] }: { v: number; a: number; b: number; colour: string; text?: string[] }) => <><div data-gauge className="relative h-7 rounded-full overflow-hidden bg-[#e2e8f0]"><i className="absolute inset-y-0" style={{ left: `${a * 100}%`, width: `${(b - a) * 100}%`, background: colour }} /><b className="absolute inset-y-0 w-[5px] bg-ink" style={{ left: `${Math.min(99, v * 100)}%` }} /></div><div className="flex justify-between gap-2 text-[13px] font-bold text-mute text-center">{text.map(t => <span key={t}>{t}</span>)}</div></>;

/* ---------- Welding: hold the travel speed along the seam ---------- */
function Weld({ unit, sim, done }: Play) {
  // Lincoln Electric C4.200: steel, 1/4 in fillet on 5/16 in plate (p. 68). Aluminium, plate up to 1/4 in (p. 77).
  const al = isAluminium(unit.part), [lo, hi] = al ? WIN.weldAl : WIN.weld, top = al ? 45 : 30, pace = top / 30;
  const s = useRef({ v: 0, x: 0, time: 0, bad: 0, bead: [] as number[], over: false, started: false }).current, coach = useCoach(5), hold = useHold(() => { s.started = true; });
  useLoop(dt => {
    if (s.over) return;
    const h = hold.on.current, held = () => hold.on.current, free = () => !hold.on.current;
    if (!s.started) return;
    if (h ? coach.stop(s.v > hi - 1, free, 'Going too fast. Let go for a moment.') : coach.stop(s.v < lo + 1, held, 'Slowing down. Hold again.')) return;
    s.v = Math.max(3, Math.min(top, s.v + (hold.on.current ? 10 : -9) * pace * dt)); s.x += (s.v / pace) * 0.0105 * dt; s.time += dt;
    if (s.time > 1.8 && (s.v < (sim.tools.poka ? lo - 2 : lo) || s.v > (sim.tools.poka ? hi + 2 : hi))) s.bad += dt; if (s.x * 60 > s.bead.length) s.bead.push(s.v);
    if (s.x >= 1) { s.over = true; const share = s.bad / s.time, bad = share > 0.32; done({ defect: bad ? 'fusion' : null }, sim.tools.jidoka ? (bad ? '◆ A weak seam, found and stopped here.' : '● Good seam, solid all through.') : bad ? 'Seam closed, but the speed was uneven. It may be weak inside.' : '● Seam closed. It looks solid.', bad ? 'info' : 'ok', `${Math.round(share * 100)}% of the seam outside the speed band`); }
  });
  const X = 70 + s.x * 500;
  const wok = s.v >= lo && s.v <= hi, ease = hold.on.current && s.v > (lo + hi) / 2;
  return <>
    <Steps names={['Start the torch', 'Close the seam']} at={s.over ? 2 : s.started ? 1 : 0} />
    <Stage label="Welding torch moving along a seam"><path d="M40 100L600 100 600 60 40 60z" fill="#b8c4d2" /><path d="M40 104L600 104 600 176 40 176z" fill="#9aa9bb" /><line x1="70" x2="570" y1="102" y2="102" stroke="#334155" strokeWidth="3" strokeDasharray="8 6" />{s.bead.map((v, i) => <ellipse key={i} cx={70 + (i / 60) * 500} cy="102" rx="6.5" ry={v < lo ? 15 : v > hi ? 5 : 10} fill={v >= lo && v <= hi ? '#64748b' : '#8a6a5a'} stroke="#475569" />)}
      {s.started && !s.over && <g className="arc"><circle cx={X} cy="102" r="32" fill="#a78bfa" opacity=".45" /><circle cx={X} cy="102" r="10" fill="#fff" /></g>}<path d={`M${X + 4} 94l30 -44 16 11 -34 42z`} fill="#334155" /><path d={`M${X + 42} 54Q${X + 80} 6 ${X + 150} -6`} stroke="#7c3aed" strokeWidth="9" fill="none" /></Stage>
    <Say coach={coach.text} good={wok && !s.over} warn={s.started && !wok && !s.over && s.time > 1.8}>{s.over ? 'The seam is closed.' : !s.started ? 'Hold the button to start the torch.' : wok ? 'Good. Keep the marker in the purple.' : s.v > hi ? 'Too fast. Let go.' : 'Too slow. Hold.'}</Say>
    <div className="px-4 pt-2"><Gauge v={s.v / top} a={lo / top} b={hi / top} colour="#a78bfa" /></div><More><div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Travel speed, hold ${lo} to ${hi} IPM`} v={`${s.v.toFixed(1)} IPM`} good={s.started ? s.v >= lo && s.v <= hi : null} /><Read k="Metal" v={al ? 'Aluminium' : 'Steel'} /><Read k="Shielding gas" v={al ? 'Argon, 40 CFH' : '90/10 Ar/CO₂, 40 CFH'} /><Read k="Seam" v={`${Math.min(100, Math.round(s.x * 100))}%`} /></div></More><Row><HoldButton call={!!coach.text} bind={hold.bind} colour={ease ? LET : '#6d28d9'}>{ease ? 'Let go now' : s.started ? 'Hold to go faster' : 'Hold to start'}</HoldButton></Row></>;
}

/* ---------- CNC mill: probe the work zero, then hold chip load through the pocket ---------- */
function Mill({ unit, sim, done }: Play) {
  const [lo, hi] = WIN.mill;
  const s = useRef({ t: 0, zero: null as number | null, cut: false, f: 0, x: 0, time: 0, bad: 0, over: false }).current, amp = unit.stockBad ? 0.5 : 0.36, coach = useCoach(5);
  const off = () => Math.sin(s.t * 2.1) * amp;
  const touch = () => { if (s.zero !== null || s.over) return; s.zero = Math.abs(off()); if (sim.tools.poka) s.zero = Math.min(s.zero, 0.06); beep(s.zero <= POS_TOL ? 'ok' : 'bad'); };
  const hold = useHold(() => { if (!s.cut) touch(); });
  useLoop(dt => {
    if (s.over) return;
    const h = hold.on.current, held = () => hold.on.current, free = () => !hold.on.current;
    if (s.zero === null) { if (!coach.stop(s.t > 1 && Math.abs(off()) < 0.045, () => s.zero !== null, 'The red dot is on the green line. Tap now.')) s.t += dt; return; }
    if (!s.cut) return;
    if (h ? coach.stop(s.f > hi - 0.008, free, 'Going too fast. Let go for a moment.') : coach.stop(s.f < (s.time > 1 ? lo + 0.008 : 0), held, 'Slowing down. Hold again.')) return;
    s.f = Math.max(0.02, Math.min(0.2, s.f + (hold.on.current ? 0.1 : -0.09) * dt)); s.x += s.f * 1.75 * dt; s.time += dt;
    if (s.time > 1 && (s.f < lo || s.f > hi)) s.bad += dt;
    if (s.x < 1) return; s.over = true;
    const share = s.bad / s.time, rough = share > 0.3, out = s.zero! > POS_TOL, ra = rough ? 5.2 : 2.2;
    done({ pos: s.zero!, ra, defect: out ? 'offset' : rough ? 'chatter' : null }, out ? '■ The pocket is in the wrong place, because the starting point was off.' : rough ? '▲ The surface is too rough. The speed was uneven.' : '● Good part. The pocket is in the right place and smooth.', out ? 'bad' : rough ? 'warn' : 'ok', `Position off by ${s.zero!.toFixed(2)} mm, limit ${POS_TOL.toFixed(2)}. Ra ${ra}, ${Math.round(share * 100)}% of the cut outside the feed band`);
  });
  const X = 250 + (s.zero === null ? off() * 330 : 0), good = s.zero !== null && s.zero <= POS_TOL, r = s.x * 4, k = Math.min(3, Math.floor(r)), q = r - k, W = 170, H = 70, tx = [q * W, W, W - q * W, 0][k], ty = [0, q * H, H, H - q * H][k];
  const fok = s.f >= lo && s.f <= hi, ease = s.cut && hold.on.current && s.f > (lo + hi) / 2;
  return <>
    <Steps names={['Find the edge', 'Cut the pocket']} at={s.over ? 2 : s.cut ? 1 : 0} />
    <Stage label="A metal block held in the CNC mill, seen from the front"><rect width="640" height="210" fill="#22384a" /><rect x="120" y="172" width="400" height="38" fill="#64748b" /><rect x="176" y="42" width="44" height="136" rx="4" fill="#94a3b8" /><rect x="444" y="42" width="44" height="136" rx="4" fill="#94a3b8" /><rect x="220" y="36" width="224" height="136" fill={PART_COLOUR[unit.part]} /><rect x="220" y="36" width="224" height="10" fill="#fff" opacity=".25" />
      <path d={`M247 69h${W}v${H}h-${W}z`} fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="7 5" opacity=".8" />
      {s.zero === null ? <><path d="M250 18v170" stroke="#4ade80" strokeWidth="3" /><path d={`M${X} 8v112`} stroke="#fde68a" strokeWidth="5" /><circle cx={X} cy="124" r="8" fill="#ef4444" /></> : <>
        {s.cut && <path d={['M247 69', k > 0 ? `h${W}` : `h${tx}`, k > 1 ? `v${H}` : k === 1 ? `v${ty}` : '', k > 2 ? `h-${W}` : k === 2 ? `h-${q * W}` : '', k === 3 ? `v-${q * H}` : ''].join('')} fill="none" stroke="#0b1f2b" strokeWidth="22" strokeLinejoin="round" strokeLinecap="round" />}
        <g transform={`translate(${247 + (s.cut ? tx : 0)} ${69 + (s.cut ? ty : 0)})`}><circle r="17" fill="#e2e8f0" stroke="#475569" strokeWidth="3" /><path d="M-11 0h22M0 -11v22" stroke="#475569" strokeWidth="5" transform={`rotate(${s.time * 900})`} />{s.cut && !s.over && <path className="arc" d="M16 -12l16 -10m-14 20l20 6m-52 -18l-14 -10" stroke="#7dd3fc" strokeWidth="4" strokeLinecap="round" />}</g></>}</Stage>
    <Say coach={coach.text} good={s.over ? false : s.cut ? fok : good} warn={s.cut ? s.time > 1 && !fok && !s.over : s.zero !== null && !good}>{s.over ? 'The part is finished.' : s.cut ? (fok ? 'Good. Keep the marker in the green.' : s.f > hi ? 'Too fast. Let go.' : 'Hold to speed up the cutter.') : s.zero === null ? 'Tap when the red dot is on the green line. This shows the machine where the block is.' : good ? 'Found it. Now cut the pocket.' : 'You missed the line, so the pocket would be in the wrong place. Try again.'}</Say>
    {s.cut && <div className="px-4 pt-2"><Gauge v={s.f / 0.2} a={lo / 0.2} b={hi / 0.2} colour="#5eead4" /></div>}
    <More><div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Work zero, within ${POS_TOL.toFixed(2)} mm`} v={s.zero === null ? 'Not set' : `${s.zero.toFixed(3)} mm`} good={s.zero === null ? null : good} /><Read k={`Chip load, ${lo.toFixed(2)} to ${hi.toFixed(2)} mm`} v={`${s.f.toFixed(3)} mm`} good={s.cut ? s.f >= lo && s.f <= hi : null} /><Read k="Pocket" v={`${Math.min(100, Math.round(s.x * 100))}%`} /></div>
    {!s.cut && <Pair part={unit.part}><HoleTarget off={s.zero} /></Pair>}</More>
    <Row>{s.zero === null ? <HoldButton call={!!coach.text} bind={hold.bind} colour="#0f766e">Stop here</HoldButton> : !s.cut ? <><button className={`btn !min-h-[56px] flex-1 ${good ? '' : 'go'}`} onClick={() => { s.zero = null; }}>Try again</button><button className={`btn !min-h-[56px] flex-1 ${good ? 'go' : ''}`} onClick={() => { s.cut = true; }}>{good ? 'Start cutting' : 'Cut anyway'}</button></> : <HoldButton call={!!coach.text} bind={hold.bind} colour={ease ? LET : '#0f766e'}>{ease ? 'Let go now' : 'Hold to go faster'}</HoldButton>}</Row></>;
}

/* ---------- Assembly: press the bearing onto the shaft, then close the housing and tighten the cover in a cross pattern ---------- */
const BOLTS = [[372, 52], [566, 52], [566, 158], [372, 158]];
function Assemble({ sim, done }: Play) {
  const KN = WIN.asm;
  const s = useRef({ f: 0, peak: null as number | null, held: false, order: [] as number[], over: false, slip: false }).current, poka = sim.tools.poka;
  const hold = useHold(), coach = useCoach(1);
  useLoop(dt => {
    if (s.peak !== null || s.over) return;
    if (coach.stop(hold.on.current && s.f >= (KN[0] + KN[1]) / 2, () => !hold.on.current, 'The marker is in the purple. Let go now.')) return;
    if (hold.on.current) { s.held = true; s.f = Math.min(poka ? KN[1] - 1 : 30, s.f + (s.f < KN[0] - 4 ? 11 : 8) * dt); if (s.f >= 30) hold.on.current = false; }
    else if (s.held && s.f > 3) { s.peak = s.f; beep(s.f >= KN[0] && s.f <= KN[1] ? 'ok' : 'bad'); }
  });
  const seated = s.peak !== null && s.peak >= KN[0] && s.peak <= KN[1], cross = s.order.length > 0 ? (s.order[0] + 2) % 4 : -1;
  // The bolt to tighten next: any first, then the opposite one, then whatever is left.
  const want = s.order.length === 1 ? cross : BOLTS.findIndex((_, i) => !s.order.includes(i));
  const bolt = (i: number) => {
    if (s.peak === null || s.over || s.order.includes(i)) return;
    if (s.order.length === 1 && i !== cross) { if (poka) return; s.slip = true; }
    s.order.push(i); beep('hit'); if (s.order.length < 4) return;
    s.over = true; const good = seated && !s.slip;
    done({ defect: good ? null : 'misfit' }, good ? '● Good gearbox. The bearing is tight and the cover is flat.' : !seated ? `▲ The bearing ${s.peak! < KN[0] ? 'is not all the way on' : 'was pressed too hard'}. It will need fixing.` : '▲ The cover went down crooked. Tighten opposite bolts in turn.', good ? 'ok' : 'warn', `Pressed at ${s.peak!.toFixed(1)} kN, limits ${KN[0]} to ${KN[1]}`);
  };
  const drop = Math.min(1, s.f / ((KN[0] + KN[1]) / 2)) * 62;
  return <>
    <Steps names={['Press the bearing', 'Tighten 4 bolts']} at={s.over ? 2 : s.peak === null ? 0 : 1} />
    {s.peak === null ? <Stage label="Pressing a bearing onto the shaft"><rect width="640" height="210" fill="#eef2f7" /><rect x="200" y="184" width="240" height="26" fill="#475569" />
      <g transform="translate(160 0)"><rect x="112" y="150" width="96" height="34" fill="#94a3b8" /><path d="M146 60h28v52h16v42h-60v-42h16z" fill="#db2777" /><path d="M146 60h6v52h-6z" fill="#fff" opacity=".3" />
        <g transform={`translate(0 ${drop * 0.72})`}><rect x="138" y="36" width="8" height="12" fill="#475569" /><rect x="174" y="36" width="8" height="12" fill="#475569" /><path d="M136 -12h10v56h-10zM174 -12h10v56h-10z" fill="#64748b" /><rect x="124" y="-36" width="72" height="26" rx="4" fill="#4338ca" />
          {[118, 174].map(x => <g key={x}><rect x={x} y="44" width="28" height="22" rx="2" fill="#cbd5e1" stroke="#182230" strokeWidth="2" /><circle cx={x + 14} cy="55" r="7" fill="#f8fafc" stroke="#475569" strokeWidth="2" /></g>)}</g></g>
      <g fontSize="19" fontWeight="800" fill="#182230"><text x="222" y={62 + drop * 0.72} textAnchor="end">Bearing</text><path d={`M230 ${55 + drop * 0.72}h40`} stroke="#182230" strokeWidth="2.5" /><text x="418" y="142">Shaft</text><path d="M356 135h54" stroke="#182230" strokeWidth="2.5" /><path d="M456 34v52m-13 -14l13 16 13 -16" fill="none" stroke="#4338ca" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><text x="482" y="66" fill="#4338ca">Press down</text></g></Stage>
    : <Stage label="The gearbox cover seen from above, with four bolts"><rect width="640" height="210" fill="#eef2f7" /><g transform="translate(-149 0)"><rect x="340" y="12" width="258" height="186" rx="22" fill="#a16207" /><rect x="352" y="24" width="234" height="162" rx="16" fill="#dbe2ea" /><circle cx="469" cy="105" r="30" fill="#db2777" stroke="#182230" strokeWidth="3" />
      {s.order.length === 1 && <line x1={BOLTS[s.order[0]][0]} y1={BOLTS[s.order[0]][1]} x2={BOLTS[want][0]} y2={BOLTS[want][1]} stroke="#1d6fe2" strokeWidth="5" strokeDasharray="10 8" />}
      {BOLTS.map(([x, y], i) => { const n = s.order.indexOf(i), nxt = i === want && n < 0; return <g key={i} onClick={() => bolt(i)} style={{ cursor: 'pointer' }}><circle cx={x} cy={y} r={nxt ? 23 : 19} fill={n >= 0 ? '#15803d' : nxt ? '#1d6fe2' : '#475569'} stroke="#fff" strokeWidth="4" /><text x={x} y={y + 6} textAnchor="middle" fontSize="18" fontWeight="800" fill="#fff">{i + 1}</text></g>; })}</g></Stage>}
    <Say coach={coach.text}>{s.peak === null ? (s.f > 0 && s.held ? s.f >= KN[0] && s.f <= KN[1] ? 'In the purple. Let go now.' : s.f > KN[1] ? 'Too hard! Let go.' : 'Hold until the marker reaches purple.' : 'Hold the button to press the bearing onto the shaft.') : s.over ? 'The gearbox is closed.' : s.order.length === 0 ? 'Now close the cover. Tap bolt 1.' : s.order.length === 1 ? `Next is bolt ${want + 1}, diagonally opposite, so the cover goes down flat.` : `Now bolt ${want + 1}.`}</Say>
    {s.peak === null && <div className="px-4 pt-2"><Gauge v={s.f / 30} a={KN[0] / 30} b={KN[1] / 30} colour="#a5b4fc" text={['Loose', 'Let go here', 'Too hard']} /></div>}
    <More><div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Press force, ${KN[0]} to ${KN[1]} kN`} v={`${(s.peak ?? s.f).toFixed(1)} kN`} good={s.peak === null ? null : seated} /><Read k="Bolts tight" v={`${s.order.length} of 4`} /></div>{s.peak === null && <Pair><Fit /></Pair>}</More>
    <Row>{s.peak === null ? <HoldButton call={!!coach.text} bind={hold.bind} colour={hold.on.current && s.f >= KN[0] ? LET : '#4338ca'}>{hold.on.current && s.f >= KN[0] ? 'Let go now' : 'Hold to press'}</HoldButton> : BOLTS.map((_, i) => <button key={i} className={`btn flex-1 !min-h-[56px] !px-1 ${i === want ? 'go' : ''}`} disabled={s.order.includes(i)} onClick={() => bolt(i)}>Bolt {i + 1}</button>)}</Row></>;
}

/* ---------- Changeover, shown while the fixture is swapped ---------- */
const KIT: Record<StationId, [string, string]> = { lathe: ['chuck jaws', '#0891b2'], forge: ['die set', '#ea8a4e'], cast: ['mould pattern', '#b79c74'], mill: ['vice jaws', '#0f766e'], weld: ['welding jig', '#7c3aed'], qc: ['gauge', '#64748b'], asm: ['press fixture', '#4338ca'] };
function Changeover({ id, p, prev, next, left, smed }: { id: StationId; p: number; prev: PartId | null; next: PartId; left: number; smed: boolean }) {
  const [kit, col] = KIT[id], out = Math.min(1, p / 0.38), inn = Math.max(0, Math.min(1, (p - 0.34) / 0.36)), tight = Math.max(0, (p - 0.7) / 0.3), ease = (t: number) => t * t * (3 - 2 * t);
  const Kit = ({ part, x, o }: { part: PartId; x: number; o: number }) => <g transform={`translate(${x} 0)`} opacity={o}><rect x="-88" y="112" width="176" height="44" rx="6" fill="#475569" /><rect x="-76" y="62" width="34" height="54" rx="4" fill="#64748b" /><rect x="42" y="62" width="34" height="54" rx="4" fill="#64748b" /><g transform="translate(0 100) scale(2.7)"><PartShape part={part} /></g></g>;
  const steps = [prev ? `Remove the ${PARTS[prev].name} ${kit}` : 'Clear and clean the machine', `Fit the ${PARTS[next].name} ${kit}`, 'Clamp and check the first piece'], now = p < 0.38 ? 0 : p < 0.7 ? 1 : 2;
  return <div><Stage label={`Changing over to ${PARTS[next].name}`}><rect x="0" y="156" width="640" height="54" fill={col} /><rect x="0" y="156" width="640" height="8" fill="#fff" opacity=".3" />
    {prev && out < 1 && <Kit part={prev} x={320 - ease(out) * 430} o={1} />}{inn > 0 && <Kit part={next} x={750 - ease(inn) * 430} o={1} />}
    {tight > 0 && [250, 390].map((x, i) => <g key={x} transform={`translate(${x} 134) rotate(${(i ? -1 : 1) * tight * 1080})`}><rect x="-6" y="-4" width="12" height="62" rx="6" fill="#f59e0b" /><circle r="15" fill="#f59e0b" /><path d="M-7 -4l7 -4 7 4v8l-7 4 -7 -4z" fill="#fff" /></g>)}</Stage>
    <div className="px-4 py-3"><div className="flex justify-between font-bold"><span>Changeover</span><span className="num">{Math.ceil(left)} s</span></div><div className="h-2.5 rounded bg-wash mt-1 overflow-hidden"><i className="block h-full bg-[#f59e0b]" style={{ width: `${p * 100}%` }} /></div>
      <ol className="mt-3 grid gap-1">{steps.map((t, i) => <li key={t} className="font-semibold" style={{ color: i === now ? '#182230' : i < now ? '#15803d' : '#64748b' }}>{i < now ? '● ' : i === now ? '▶ ' : '○ '}{t}</li>)}</ol>
      <p className="text-[14px] text-mute mt-2">{smed ? 'This is quicker now, because the tooling was prepared while the last job was still running.' : 'The machine is being set up for a different part. Making the same part again skips this.'}</p></div></div>;
}

// QC has no bench: it inspects automatically.
const PLAY: Record<Exclude<StationId, 'qc'>, (p: Play) => ReactNode> = { lathe: Lathe, forge: Forge, cast: Cast, mill: Mill, weld: Weld, asm: Assemble };
const TONE = { ok: ['#dcfce7', '#166534'], warn: ['#fef3c7', '#92400e'], bad: ['#fee2e2', '#b91c1c'], info: ['#e0f2fe', '#075985'] };

export default function Bench({ guided, detail, onDetail, onInfo, sim, id, clock, onSubmit, onNext, onClose, onAuto, ff, rush }: { /** The player's first part here, so the coach steps in. */ guided: boolean; detail: boolean; onDetail: () => void; onInfo: () => void; ff: boolean; /** A rush order is waiting for an answer. */ rush: boolean; sim: Sim; id: StationId; clock: string; onSubmit: (r: Result) => number; onNext: (first?: boolean) => void; onClose: () => void; onAuto: () => void }) {
  const m = sim.st[id], live = sim.units.find(u => u.id === m.cur), [res, setRes] = useState<{ note: string; tech?: string; tone: keyof typeof TONE; sec: number; at: number; /** The first good part here: the machine can take over. */ offer: boolean } | null>(null), ref = useRef<HTMLDivElement>(null);
  const held = useRef<{ id: number; unit: Unit } | null>(null), Game = PLAY[id as keyof typeof PLAY];
  // Keep showing the finished part until the player moves on.
  if (!res) held.current = m.phase === 'ready' && live && m.downLeft <= 0 ? { id: live.id * 2 + (live.reworked ? 1 : 0), unit: live } : null;
  const h = held.current, upstream = sim.units.some(u => routeOf(u).indexOf(id) > u.step);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); onNext(true); }, []);
  // These buttons appear where the action button was, so a quick second tap must not skip the result.
  const early = () => !!res && performance.now() - res.at < 450;
  const next = onItsWay(sim, id) && !sim.over, more = moreFor(sim, id), offers = !!res?.offer && more && !sim.over;
  return <div className="absolute inset-0 z-20 flex p-2 sm:p-3 overflow-y-auto" style={{ background: 'rgba(120,160,95,.35)', backdropFilter: 'blur(5px)' }}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-label={`${STATIONS[id].name} workbench`} className="m-auto w-full min-w-0 max-w-[760px] rounded-2xl bg-white shadow-xl overflow-clip" style={{ outline: 'none' }}>
      <div className="sticky -top-2 sm:-top-3 z-[2] bg-white flex items-center gap-x-3 px-3 sm:px-4 py-2 sm:py-2.5 short:py-1"><button className="btn" onClick={onClose}>Back</button><h2 className="font-extrabold text-lg mr-auto min-w-0 flex items-center gap-2 whitespace-nowrap">{h && <PartIcon part={h.unit.part} />}{STATIONS[id].name}{h && <span className="font-semibold text-mute text-[15px] truncate">{PARTS[h.unit.part].name}</span>}</h2>
        <span className="hidden sm:inline short:!hidden text-[14px] font-bold text-mute">{clock === 'pause' ? 'Clock paused' : clock === 'half' ? 'Clock at half speed' : 'Clock live'}, <span className="num">{m.q.length}</span> waiting</span><Info label={`How the ${STATIONS[id].name} works`} onClick={onInfo} className="-mr-1.5" /></div>
      {h && !res && <div className="short:hidden flex items-center gap-2 px-3 sm:px-4 pb-2"><RawIcon id={id} part={h.unit.part} /><span aria-hidden="true" className="font-bold text-mute">→</span><PartIcon part={h.unit.part} size={34} /><span className="text-[15px] font-semibold leading-tight">{goalFor(id, h.unit.part)}</span></div>}
      {h ? <Finished.Provider value={!!res}><Detail.Provider value={detail}><Coached.Provider value={guided}><Game key={h.id} sim={sim} unit={h.unit} done={(r, note, tone, tech) => { beep(tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : 'hit'); const offer = tone === 'ok' && !sim.proved?.includes(id); if (offer) sim.proved = [...(sim.proved ?? []), id]; setRes({ note, tech, tone, offer, at: performance.now(), sec: onSubmit(r) }); }} /></Coached.Provider></Detail.Provider></Finished.Provider>
        : m.phase === 'setup' && live && m.downLeft <= 0 ? <Changeover id={id} p={1 - m.rem / m.total} prev={m.prev} next={live.part} left={m.rem} smed={sim.tools.smed} />
        : <div className="px-6 py-14 text-center bg-[#f4f6f9]"><p className="text-lg font-bold">{sim.over ? 'The shift has ended.' : m.downLeft > 0 ? `Broken down. ${Math.ceil(m.downLeft)} s to repair.` : m.phase === 'run' ? `Machine running, ${Math.ceil(m.rem)} s left.` : m.phase === 'dress' ? 'Fitting a new tool.' : m.phase === 'blocked' ? 'The finished pallet is blocked: the next machine is full.' : next ? (id === 'asm' ? 'A housing and a shaft are on their way.' : 'A part is on its way.') : upstream ? 'Parts are waiting at another machine you run.' : id === 'asm' && m.q.length ? 'Assembly needs one housing and one shaft.' : more ? 'No parts here yet.' : `${STATIONS[id].name} has nothing left to make.`}</p>
          <p className="text-mute mt-1">{next ? (ff ? 'Fast-forwarding to it.' : 'The clock is running.') : upstream ? 'Go back and work there, or let that machine run by itself.' : rush ? 'A rush order is waiting for your answer. Go back to see it.' : more ? 'The next order is not here yet. Go back and tap Skip ahead.' : 'Go back to the shop floor to see the last parts ship.'}</p></div>}
      {res && <div role="status" className="sticky -bottom-2 sm:-bottom-3 z-[1] flex flex-wrap items-center gap-3 px-4 py-3 font-bold" style={{ background: TONE[res.tone][0], color: TONE[res.tone][1] }}><span className="flex-1 basis-[240px]">{h && <span className="block text-[14px] font-semibold">{PARTS[h.unit.part].name}, {STATIONS[id].name} result</span>}{res.note}{detail && res.tech && <span className="block text-[14px] font-medium">{res.tech}.{res.sec > 0 && ` ${Math.round(res.sec)} s of machine time.`}</span>}{offers && <span className="block mt-1 text-[15px] text-ink">You know how it works now. The machine can make the rest, but it won’t notice bad metal like you do.</span>}</span>{offers && <button className="btn go w-full !min-h-[52px]" onClick={() => early() || onAuto()}>Let the machine make the rest</button>}{(next || rush) && <button className={`btn ${offers ? 'flex-1' : 'go'}`} autoFocus={!offers} onClick={() => { if (early()) return; setRes(null); onNext(); }}>{rush ? 'See rush order' : offers ? 'Make another myself' : 'Next part'}</button>}<button className={`btn ${next || rush || offers ? '' : 'go'}`} onClick={() => early() || onClose()}>Shop floor</button></div>}
      {!offers && <div className="flex flex-wrap items-center gap-2 px-3 sm:px-4 py-2 text-[14px] text-mute">{h && <button className="btn" aria-pressed={detail} onClick={onDetail}>{detail ? 'Hide details' : 'Show details'}</button>}{sim.tried?.includes(id) ? <button className="btn ml-auto" onClick={onAuto}>Let the machine run</button> : <span className="flex-1 min-w-[140px]">Make one good part, then the machine can make the rest.</span>}</div>}
    </div></div>;
}
