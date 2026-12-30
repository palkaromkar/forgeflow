import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFECTS, PARTS, routeOf, POS_TOL, STATIONS, WIN, isAluminium, onItsWay, moreFor, roll, type Defect, type Sim, type PartId, type StationId, type Unit } from './engine.ts';
import { PartIcon } from './Art.tsx';
import { Drawing, EdgeZoom, Fit, HoleTarget } from './Tolerance.tsx';
import { beep } from './sound.ts';
import { goalFor } from './machines.ts';
import { RawIcon } from './Scenes.tsx';
import { CastView, CoverView, ForgeView, LatheView, MillView, PressView, SwapView, WeldView } from './Close.tsx';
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
  const s = useRef({ dia: redo ? unit.dia : 52.1 + roll(unit.id, 5) * 0.4 + (unit.flash ? 1 : 0) + (unit.stockBad ? 0.6 : 0), ra: redo ? unit.ra : 12.5, fine: redo ? 1 : 0, over: false, from: 0 }).current; s.from ||= Math.max(52, s.dia);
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
  // Each cut is one pass of the tool along the bar.
  const pass = (a: number, b: number) => Math.max(0, Math.min(1, (a - s.dia) / (a - b)));
  return <>
    <Steps names={['Rough cut', 'Finish cut']} at={s.over ? 2 : step} />
    <LatheView zoom label="Lathe cutting a spinning steel bar" t={performance.now() / 1000} on={cutting} cool={cool} smooth={s.ra > 3.2 ? 0.2 : 1} {...(step ? { r: 0.205, cut: 0.165 + Math.min(0, s.dia - 50 + tol) * 0.12, at: pass(ALLOW, 50 + tol * 0.4) } : { r: 0.255 + (s.from - 52.3) * 0.02, cut: 0.205, at: pass(s.from, 50.5) })} />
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
  const s = useRef({ t: 680, hit: false, /** Seconds since the strike, for the picture. */ a: 0 }).current, rate = (unit.stockBad ? 200 : 145), coach = useCoach(1);
  const strike = () => {
    if (s.hit || (sim.tools.poka && s.t < lo)) return; s.hit = true; beep('hit'); const t = Math.round(s.t), T = `${t.toLocaleString()} °C`;
    if (t > hi) done({ defect: 'burnt' }, '■ Too hot. The metal is ruined, so this one is scrap.', 'bad', `Struck at ${T}`);
    else if (t < cold) done({ defect: 'crack' }, 'Far too cold. Cracks may be hiding inside.', 'info', `Struck at ${T}`);
    else if (t < lo) done({ flash: true }, '▲ A bit too cold, so it kept some extra metal. The next machine needs longer to cut it off.', 'warn', `Struck at ${T}`);
    else done({ flash: false }, '● Good strike. The shape is right.', 'ok', `Struck at ${T}`);
  };
  const hold = useHold(strike); useLoop(dt => { if (s.hit) s.a += dt; if (s.hit || coach.stop(s.t >= (lo + hi) / 2, () => s.hit, 'The marker is in the orange. Tap now.')) return; s.t += rate * dt; if (s.t > 1400) strike(); });
  const f = Math.min(1, (s.t - 680) / 600), pc = (t: number) => ((t - 680) / 720) * 100;
  return <>
    <Steps names={['Heat the metal', 'Strike']} at={s.hit ? 2 : s.t < lo ? 0 : 1} />
    <ForgeView zoom label="Forging press with a glowing billet" t={s.a} heat={Math.min(1, f) * (s.hit ? 0.8 : 1)} down={s.a < 0.18 ? s.a / 0.18 : Math.max(0, 1 - (s.a - 0.5) * 2)} flat={Math.min(1, s.a / 0.2)} hit={s.a > 0.14 && s.a < 0.6} />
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
    <CastView zoom label="Ladle pouring molten aluminium into a sand mould" tilt={s.over ? 0 : s.flow} flow={s.over ? 0 : s.flow} fill={s.fill} splash={s.flow > 0.72 && !s.over} />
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
  const wok = s.v >= lo && s.v <= hi, ease = hold.on.current && s.v > (lo + hi) / 2;
  return <>
    <Steps names={['Start the torch', 'Close the seam']} at={s.over ? 2 : s.started ? 1 : 0} />
    <WeldView zoom part={unit.part} label="Welding torch moving along a seam" t={performance.now() / 1000} at={Math.min(1, s.x)} arc={s.started && !s.over} bead={s.bead.map(v => (v < lo ? 1 : v > hi ? -1 : 0))} />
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
  const good = s.zero !== null && s.zero <= POS_TOL;
  const fok = s.f >= lo && s.f <= hi, ease = s.cut && hold.on.current && s.f > (lo + hi) / 2;
  return <>
    <Steps names={['Find the edge', 'Cut the pocket']} at={s.over ? 2 : s.cut ? 1 : 0} />
    <MillView zoom part={unit.part} label="A metal block held in the CNC mill" t={s.time} probe={s.cut ? null : (s.zero === null ? off() : s.zero) * 0.75} path={Math.min(1, s.x)} cutting={s.cut && !s.over} lift={s.over ? 0.3 : 0} />
    <Say coach={coach.text} good={s.over ? false : s.cut ? fok : good} warn={s.cut ? s.time > 1 && !fok && !s.over : s.zero !== null && !good}>{s.over ? 'The part is finished.' : s.cut ? (fok ? 'Good. Keep the marker in the green.' : s.f > hi ? 'Too fast. Let go.' : 'Hold to speed up the cutter.') : s.zero === null ? 'Tap when the red dot is on the green line.' : good ? 'Found it. Now cut the pocket.' : 'You missed the line, so the pocket would be in the wrong place. Try again.'}</Say>
    {s.cut && <div className="px-4 pt-2"><Gauge v={s.f / 0.2} a={lo / 0.2} b={hi / 0.2} colour="#5eead4" /></div>}
    <More><div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Work zero, within ${POS_TOL.toFixed(2)} mm`} v={s.zero === null ? 'Not set' : `${s.zero.toFixed(3)} mm`} good={s.zero === null ? null : good} /><Read k={`Chip load, ${lo.toFixed(2)} to ${hi.toFixed(2)} mm`} v={`${s.f.toFixed(3)} mm`} good={s.cut ? s.f >= lo && s.f <= hi : null} /><Read k="Pocket" v={`${Math.min(100, Math.round(s.x * 100))}%`} /></div>
    {!s.cut && <Pair part={unit.part}><HoleTarget off={s.zero} /></Pair>}</More>
    <Row>{s.zero === null ? <HoldButton call={!!coach.text} bind={hold.bind} colour="#0f766e">Stop here</HoldButton> : !s.cut ? <><button className={`btn !min-h-[56px] flex-1 ${good ? '' : 'go'}`} onClick={() => { s.zero = null; }}>Try again</button><button className={`btn !min-h-[56px] flex-1 ${good ? 'go' : ''}`} onClick={() => { s.cut = true; }}>{good ? 'Start cutting' : 'Cut anyway'}</button></> : <HoldButton call={!!coach.text} bind={hold.bind} colour={ease ? LET : '#0f766e'}>{ease ? 'Let go now' : 'Hold to go faster'}</HoldButton>}</Row></>;
}

/* ---------- Assembly: press the bearing onto the shaft, then close the housing and tighten the cover in a cross pattern ---------- */
const BOLTS = [0, 1, 2, 3];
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
  const drop = Math.min(1, s.f / ((KN[0] + KN[1]) / 2));
  return <>
    <Steps names={['Press the bearing', 'Tighten 4 bolts']} at={s.over ? 2 : s.peak === null ? 0 : 1} />
    {s.peak === null ? <PressView zoom names down={drop} label="Pressing a bearing onto the shaft" />
    : <CoverView zoom tight={s.order} next={s.over ? -1 : want} line={s.order.length === 1} onBolt={bolt} label="The gearbox cover with its four bolts" />}
    <Say coach={coach.text}>{s.peak === null ? (s.f > 0 && s.held ? s.f >= KN[0] && s.f <= KN[1] ? 'In the purple. Let go now.' : s.f > KN[1] ? 'Too hard! Let go.' : 'Hold until the marker reaches purple.' : 'Hold the button to press the bearing onto the shaft.') : s.over ? 'The gearbox is closed.' : s.order.length === 0 ? 'Now close the cover. Tap bolt 1.' : s.order.length === 1 ? `Next is bolt ${want + 1}, diagonally opposite, so the cover goes down flat.` : `Now bolt ${want + 1}.`}</Say>
    {s.peak === null && <div className="px-4 pt-2"><Gauge v={s.f / 30} a={KN[0] / 30} b={KN[1] / 30} colour="#a5b4fc" text={['Loose', 'Let go here', 'Too hard']} /></div>}
    <More><div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Press force, ${KN[0]} to ${KN[1]} kN`} v={`${(s.peak ?? s.f).toFixed(1)} kN`} good={s.peak === null ? null : seated} /><Read k="Bolts tight" v={`${s.order.length} of 4`} /></div>{s.peak === null && <Pair><Fit /></Pair>}</More>
    <Row>{s.peak === null ? <HoldButton call={!!coach.text} bind={hold.bind} colour={hold.on.current && s.f >= KN[0] ? LET : '#4338ca'}>{hold.on.current && s.f >= KN[0] ? 'Let go now' : 'Hold to press'}</HoldButton> : BOLTS.map((_, i) => <button key={i} className={`btn flex-1 !min-h-[56px] !px-1 ${i === want ? 'go' : ''}`} disabled={s.order.includes(i)} onClick={() => bolt(i)}>Bolt {i + 1}</button>)}</Row></>;
}

/* ---------- Changeover, shown while the fixture is swapped ---------- */
const KIT: Record<StationId, [string, string]> = { lathe: ['chuck jaws', '#0891b2'], forge: ['die set', '#ea8a4e'], cast: ['mould pattern', '#b79c74'], mill: ['vice jaws', '#0f766e'], weld: ['welding jig', '#7c3aed'], qc: ['gauge', '#64748b'], asm: ['press fixture', '#4338ca'] };
function Changeover({ id, p, prev, next, left, smed }: { id: StationId; p: number; prev: PartId | null; next: PartId; left: number; smed: boolean }) {
  const [kit, col] = KIT[id], out = Math.min(1, p / 0.38), inn = Math.max(0, Math.min(1, (p - 0.34) / 0.36)), tight = Math.max(0, (p - 0.7) / 0.3), ease = (t: number) => t * t * (3 - 2 * t);
  const steps = [prev ? `Remove the ${PARTS[prev].name} ${kit}` : 'Clear and clean the machine', `Fit the ${PARTS[next].name} ${kit}`, 'Clamp and check the first piece'], now = p < 0.38 ? 0 : p < 0.7 ? 1 : 2;
  return <div><SwapView label={`Changing over to ${PARTS[next].name}`} colour={col} prev={prev} next={next} out={ease(out)} inn={ease(inn)} tight={tight} />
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
