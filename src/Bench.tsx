import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFECTS, PARTS, routeOf, POS_TOL, STATIONS, WIN, isAluminium, cycleFor, setupFor, onItsWay, moreFor, roll, type Defect, type Sim, type PartId, type StationId, type Unit } from './engine.ts';
import { PartIcon, PartShape, PART_COLOUR } from './Art.tsx';
import { Drawing, EdgeZoom, Fit, HoleTarget } from './Tolerance.tsx';
import { beep } from './sound.ts';

export type Result = Partial<Unit>;
type Play = { sim: Sim; unit: Unit; done: (r: Result, note: string, tone: 'ok' | 'warn' | 'bad' | 'info') => void };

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
const HoldButton = ({ bind, children, colour }: { bind: object; children: ReactNode; colour: string }) => <button className="btn hold flex-1 min-w-[150px] !min-h-[56px] text-[17px]" style={{ background: colour, borderColor: colour, color: '#fff' }} {...bind}>{children}</button>;
const Stage = ({ children, label }: { children: ReactNode; label: string }) => <svg viewBox="0 0 640 210" className="block w-full bg-[#f4f6f9] short:max-h-[64px]" role="img" aria-label={label}>{children}</svg>;
const Pair = ({ children, part }: { children: ReactNode; part?: PartId }) => <div className="px-4 pt-3 grid sm:grid-cols-2 gap-3 items-start">{children}{part && <div className="hidden sm:block"><Drawing part={part} /></div>}</div>;
/** True once this part is finished. Its controls then give way to the result. */
const Finished = createContext(false);
const Row = ({ children }: { children: ReactNode }) => useContext(Finished) ? null : <div className="sticky -bottom-2 sm:-bottom-3 z-[1] bg-white flex flex-wrap short:flex-nowrap items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 short:py-1.5 border-t border-line sm:border-0">{children}</div>;
const Read = ({ k, v, good }: { k: string; v: string; good?: boolean | null }) => <div className="min-w-0"><div className="text-[13px] leading-tight text-mute">{k}</div><div className="num text-[16px] sm:text-lg font-bold whitespace-nowrap" style={{ color: good == null ? undefined : good ? '#15803d' : '#dc2626' }}>{v}</div></div>;

/** Numbered steps, for a job done in stages. */
const Steps = ({ names, at }: { names: string[]; at: number }) => <ol className="grid short:hidden grid-cols-2 gap-2 px-3 sm:px-4 pb-2 text-[14px] font-bold leading-tight">{names.map((t, i) => <li key={t} aria-current={i === at ? 'step' : undefined} className="flex items-center gap-2 rounded-xl px-2.5 py-1.5" style={{ background: i === at ? '#1d6fe2' : '#eef2f7', color: i === at ? '#fff' : i < at ? '#15803d' : '#4a5a70' }}><span className="num">{i < at ? '●' : i + 1}</span>{t}</li>)}</ol>;

/** Diameter, in mm, from which roughing should stop and the finish cut takes over. */
const ALLOW = 50.8;
/* ---------- Lathe: rough to the allowance, then fine to size (validation spec, section 2A) ---------- */
function Lathe({ sim, unit, done }: Play) {
  const p = PARTS[unit.part], tol = p.tol!, redo = unit.reworked && unit.dia > 0;
  const s = useRef({ dia: redo ? unit.dia : 52.1 + roll(unit.id, 5) * 0.4 + (unit.flash ? 1 : 0) + (unit.stockBad ? 0.6 : 0), ra: redo ? unit.ra : 12.5, fine: redo ? 1 : 0, over: false }).current;
  // Rough down to the allowance, let go, and the same button becomes the finish cut. Letting go at size finishes the part.
  const [feed, setFeed] = useState<'rough' | 'fine'>(redo ? 'fine' : 'rough'), [cool, setCool] = useState(true), hold = useHold(), m = sim.st.lathe, was = useRef(false);
  const cutting = hold.on.current && !s.over, allow = s.dia <= ALLOW, sized = s.dia <= 50 + tol, near = s.dia <= 50 + tol + 0.045;
  useLoop(dt => {
    if (s.over) return;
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
    if (!defect) done(base, `● In tolerance. ${size}.`, 'ok');
    else if (e > tol) done(base, `▲ Oversize. ${size}. There is still metal to remove.`, 'warn');
    else if (e < -tol) done(base, `■ Undersize. ${size}. Metal can't be added back.`, 'bad');
    else done(base, `▲ Size is right but Ra ${s.ra.toFixed(1)} misses the ${p.ra} µm limit.${m.wear > 60 ? ' The tool is worn.' : cool ? ' It needs a finish cut.' : ' Turn the coolant on.'}`, 'warn');
  };
  // The bar: rough 0 to 44%, finish 44 to 68%, size 68 to 76%, scrap beyond. Rough has room to spare, the final size does not.
  const pos = (d: number) => d >= ALLOW ? Math.max(1, 44 - ((d - ALLOW) / 2.3) * 43) : d >= 50 + tol ? 44 + ((ALLOW - d) / (ALLOW - 50 - tol)) * 24 : d >= 50 - tol ? 68 + ((50 + tol - d) / (2 * tol)) * 8 : Math.min(98.5, 76 + ((50 - tol - d) / 0.35) * 22);
  const step = feed === 'rough' ? 0 : 1, now = cutting && (step ? near : allow);
  const say = s.over ? 'The part is finished.' : now ? (sized || !step ? 'Within limits. Release now.' : 'Reaching the limits. Release now.') : step && near ? 'Almost there. Tap once more.' : 'Hold until the marker reaches green.';
  // Both steps read the same way: hold through amber, release in green.
  const HOLD = ['#fbbf24', 'Hold'], GO = ['#22c55e', 'Within limits'], OFF = ['#e2e8f0', ''], SCRAP = ['#f87171', 'Scrap'];
  const zones = s.over ? [OFF, OFF, GO, SCRAP] : step ? [OFF, HOLD, GO, SCRAP] : [HOLD, GO, OFF, SCRAP], edge = [0, 44, 68, 76, 100], mid = step || s.over ? [0, 49, 72, 94] : [22, 56, 0, 94];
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
    <div className="px-4 pt-3 grid grid-cols-3 sm:flex sm:flex-wrap gap-x-3 sm:gap-x-7 gap-y-1"><Read k={`Diameter, 50 ±${tol.toFixed(3)}`} v={`${s.dia.toFixed(3)} mm`} good={s.dia > 50.5 ? null : Math.abs(s.dia - 50) <= tol} /><Read k={`Finish, max ${p.ra}`} v={`Ra ${s.ra.toFixed(1)}`} good={s.ra <= p.ra!} /><Read k="Tool wear, max 60%" v={`${Math.round(m.wear)}%`} good={m.wear > 60 ? false : null} /></div>
    <p className="px-4 pt-2 short:pt-1 text-[16px] short:text-[14px] font-bold" aria-live="polite" style={{ color: now ? '#15803d' : undefined }}>{say}</p>
    <div className="px-4 pt-1.5"><div data-gauge className="relative h-8 short:h-6 rounded-full bg-white border border-line overflow-hidden">{zones.map(([background], i) => <i key={i} className="absolute inset-y-0" style={{ left: `${edge[i]}%`, width: `${edge[i + 1] - edge[i]}%`, background }} />)}<b className="absolute inset-y-0 w-[6px] -ml-[3px] bg-ink" style={{ left: `${pos(s.dia)}%` }} /></div>
      <div className="relative h-5 text-[13px] font-bold">{zones.map(([, t], i) => t && <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${mid[i]}%`, color: t === 'Scrap' ? '#dc2626' : t === 'Hold' ? '#92400e' : '#15803d' }}>{t}</span>)}</div></div>
    <Pair part={unit.part}><EdgeZoom dia={s.dia} tol={tol} /></Pair>
    <Row><button className="btn" aria-pressed={cool} onClick={() => setCool(!cool)}>Coolant {cool ? 'on' : 'off'}</button><button className="btn" onClick={() => { m.wear = 0; beep('ok'); }}>Dress tool</button><HoldButton bind={hold.bind} colour={now ? '#15803d' : '#b45309'}>{now ? 'Release now' : step ? (near && !s.over ? 'Tap to finish' : 'Hold for finish cut') : 'Hold for rough cut'}</HoldButton></Row>
  </>;
}

/* ---------- Forging: strike inside the window ---------- */
function Forge({ unit, sim, done }: Play) {
  const [lo, hi] = WIN.forge, cold = Math.min(850, lo - 40), deg = (n: number) => n.toLocaleString();
  const s = useRef({ t: 680, hit: false }).current, rate = (unit.stockBad ? 200 : 145);
  const strike = () => {
    if (s.hit || (sim.tools.poka && s.t < lo)) return; s.hit = true; beep('hit'); const t = Math.round(s.t), T = `${t.toLocaleString()} °C`;
    if (t > hi) done({ defect: 'burnt' }, `■ Overheated at ${T}. The grain has coarsened, so this billet is scrap.`, 'bad');
    else if (t < cold) done({ defect: 'crack' }, `Struck at ${T}, far below the window. Cracks may be hiding inside.`, 'info');
    else if (t < lo) done({ flash: true }, `▲ Struck cold at ${T}. The dies didn't close fully, so the lathe has 4 s more to cut.`, 'warn');
    else done({ flash: false }, `● Clean strike at ${T}.`, 'ok');
  };
  const hold = useHold(strike); useLoop(dt => { if (!s.hit) { s.t += rate * dt; if (s.t > 1400) strike(); } });
  const f = Math.min(1, (s.t - 680) / 600), col = `rgb(${Math.round(120 + 135 * f)},${Math.round(50 + 150 * f * f)},${Math.round(30 + 60 * f * f * f)})`, pc = (t: number) => ((t - 680) / 720) * 100;
  return <>
    <Stage label="Forging press with a glowing billet"><rect x="150" y="176" width="340" height="26" rx="5" fill="#64748b" /><rect x="176" y="20" width="34" height="158" fill="#c6d0dc" /><rect x="430" y="20" width="34" height="158" fill="#c6d0dc" /><rect x="160" y="10" width="320" height="34" rx="6" fill="#ea8a4e" />
      <g style={{ transition: 'transform .12s ease-in', transform: s.hit ? 'translateY(38px)' : 'none' }}><rect x="298" y="40" width="44" height="40" fill="#94a3b8" /><rect x="256" y="74" width="128" height="30" rx="4" fill="#475569" /></g>
      <rect x="236" y="156" width="168" height="22" rx="4" fill="#475569" /><ellipse cx="320" cy="146" rx={90 + f * 40} ry={34 + f * 14} fill="#ea580c" opacity={0.08 + f * 0.2} />{s.hit ? <rect x="250" y="142" width="140" height="15" rx="6" fill={col} /> : <rect x="280" y="120" width="80" height="37" rx="7" fill={col} />}</Stage>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Billet, strike at ${deg(lo)} to ${deg(hi)} °C`} v={`${Math.round(s.t).toLocaleString()} °C`} good={s.t < lo ? null : s.t <= hi} />{unit.stockBad && <p className="font-bold text-warn self-center">▲ Undersize billet. It heats fast.</p>}</div>
    <div className="px-4 pt-2"><div data-gauge className="relative h-7 rounded-full overflow-hidden bg-[#cbd5e1]"><i className="absolute inset-y-0 bg-[#fde68a]" style={{ left: `${pc(cold)}%`, width: `${pc(lo) - pc(cold)}%` }} /><i className="absolute inset-y-0 bg-[#fb923c]" style={{ left: `${pc(lo)}%`, width: `${pc(hi) - pc(lo)}%` }} /><i className="absolute inset-y-0 right-0 bg-[#fca5a5]" style={{ left: `${pc(hi)}%` }} /><b className="absolute inset-y-0 w-[5px] bg-ink" style={{ left: `${Math.min(99, pc(s.t))}%` }} /></div><div className="flex justify-between text-[13px] font-bold"><span className="text-mute">Too cold</span><span className="text-heat ml-[30%]">Strike</span><span className="text-bad">Too hot</span></div></div>
    <Row><HoldButton bind={hold.bind} colour="#c2410c">Press strike</HoldButton></Row></>;
}

/* ---------- Casting: pour inside the window with a steady, laminar flow ---------- */
function Cast({ unit, sim, done }: Play) {
  const [lo, hi] = WIN.cast;
  const s = useRef({ t: hi + 14, flow: 0, fill: 0, time: 0, rough: 0, over: false }).current, hold = useHold(), drop = unit.stockBad ? 10.5 : 8;
  useLoop(dt => {
    if (s.over) return; s.t -= drop * dt; s.flow = Math.max(0, Math.min(1, s.flow + (hold.on.current && !(sim.tools.poka && s.t > hi) ? 0.75 : -0.75) * dt));
    if (s.flow > 0.02) { s.time += dt; s.fill = Math.min(1, s.fill + s.flow * 0.29 * dt); if (s.time > 0.8 && (s.flow < 0.4 || s.flow > 0.7 || s.t > hi)) s.rough += dt; }
    if (s.fill >= 1 || s.t < lo - 20) {
      s.over = true; beep('hit'); const share = s.rough / Math.max(1, s.time);
      if (s.t < lo) done({ defect: 'misrun' }, `■ At ${Math.round(s.t)} °C the metal was too cool to fill the mould.`, 'bad');
      else { const bad = share > 0.28; done({ defect: bad ? 'porosity' : null }, sim.tools.jidoka ? (bad ? '◆ Porosity found at the source.' : '● Sound casting.') : `Mould full. ${Math.round(share * 100)}% of the pour was unsteady. ${bad ? 'Gas may be trapped inside.' : 'It looks sound.'}`, bad ? 'info' : 'ok'); }
    }
  });
  const ok = s.flow >= 0.4 && s.flow <= 0.7;
  return <>
    <Stage label="Ladle pouring molten aluminium into a sand mould"><rect x="196" y="96" width="250" height="104" rx="8" fill="#b79c74" /><rect x="196" y="144" width="250" height="4" fill="#8f7750" /><path d="M306 96h30v26h66v56h-162v-56h66z" fill="#5f4a30" /><clipPath id="mould"><path d="M306 96h30v26h66v56h-162v-56h66z" /></clipPath><rect x="230" width="190" y={178 - 82 * s.fill} height="90" fill="#ffa726" clipPath="url(#mould)" />
      <g transform={`translate(270 44) rotate(${s.flow * 48} 44 0)`}><path d="M-46 -22h90l-14 56h-62z" fill="#64748b" /><path d="M-42 -14h82l-3 10h-76z" fill="#ff9a2e" /></g>{s.flow > 0.02 && !s.over && <rect x={321 - s.flow * 9} y="44" width={s.flow * 18} height={134 - 82 * s.fill} rx="4" fill="#ffb74d" />}{s.flow > 0.72 && <path className="arc" d="M300 92l-18 -14m60 14l20 -16m-50 8l-4 -20" stroke="#ff7a1a" strokeWidth="5" strokeLinecap="round" />}</Stage>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Melt, pour at ${lo} to ${hi} °C`} v={`${Math.round(s.t)} °C`} good={s.t <= hi && s.t >= lo} /><Read k="Mould filled" v={`${Math.round(s.fill * 100)}%`} /><Read k="Flow" v={s.flow < 0.02 ? 'Closed' : ok ? 'Laminar' : s.flow > 0.7 ? 'Splashing' : 'Too slow'} good={s.flow < 0.02 ? null : ok} />{unit.stockBad && <p className="font-bold text-warn self-center">▲ Cold melt. It cools fast.</p>}</div>
    <div className="px-4 pt-2"><Gauge v={s.flow} a={0.4} b={0.7} colour="#fb923c" /></div><Row><HoldButton bind={hold.bind} colour="#c2410c">Hold to tilt</HoldButton></Row></>;
}
const Gauge = ({ v, a, b, colour, text = ['Slow', 'Keep the marker in the band', 'Fast'] }: { v: number; a: number; b: number; colour: string; text?: string[] }) => <><div data-gauge className="relative h-7 rounded-full overflow-hidden bg-[#e2e8f0]"><i className="absolute inset-y-0" style={{ left: `${a * 100}%`, width: `${(b - a) * 100}%`, background: colour }} /><b className="absolute inset-y-0 w-[5px] bg-ink" style={{ left: `${Math.min(99, v * 100)}%` }} /></div><div className="flex justify-between gap-2 text-[13px] font-bold text-mute text-center">{text.map(t => <span key={t}>{t}</span>)}</div></>;

/* ---------- Welding: hold the travel speed along the seam ---------- */
function Weld({ unit, sim, done }: Play) {
  // Lincoln Electric C4.200: steel, 1/4 in fillet on 5/16 in plate (p. 68). Aluminium, plate up to 1/4 in (p. 77).
  const al = isAluminium(unit.part), [lo, hi] = al ? WIN.weldAl : WIN.weld, top = al ? 45 : 30, pace = top / 30;
  const s = useRef({ v: 0, x: 0, time: 0, bad: 0, bead: [] as number[], over: false, started: false }).current, hold = useHold(() => { s.started = true; });
  useLoop(dt => {
    if (s.over || !s.started) return; s.v = Math.max(3, Math.min(top, s.v + (hold.on.current ? 15 : -13) * pace * dt)); s.x += (s.v / pace) * 0.0105 * dt; s.time += dt;
    if (s.time > 1.2 && (s.v < (sim.tools.poka ? lo - 2 : lo) || s.v > (sim.tools.poka ? hi + 2 : hi))) s.bad += dt; if (s.x * 60 > s.bead.length) s.bead.push(s.v);
    if (s.x >= 1) { s.over = true; const share = s.bad / s.time, bad = share > 0.32; done({ defect: bad ? 'fusion' : null }, sim.tools.jidoka ? (bad ? '◆ Lack of fusion found at the source.' : '● Full fusion.') : `Seam closed. ${Math.round(share * 100)}% was outside the speed window. ${bad ? 'The root may not have fused.' : 'It looks solid.'}`, bad ? 'info' : 'ok'); }
  });
  const X = 70 + s.x * 500;
  return <>
    <Stage label="Welding torch moving along a seam"><path d="M40 100L600 100 600 60 40 60z" fill="#b8c4d2" /><path d="M40 104L600 104 600 176 40 176z" fill="#9aa9bb" /><line x1="70" x2="570" y1="102" y2="102" stroke="#334155" strokeWidth="3" strokeDasharray="8 6" />{s.bead.map((v, i) => <ellipse key={i} cx={70 + (i / 60) * 500} cy="102" rx="6.5" ry={v < lo ? 15 : v > hi ? 5 : 10} fill={v >= lo && v <= hi ? '#64748b' : '#8a6a5a'} stroke="#475569" />)}
      {s.started && !s.over && <g className="arc"><circle cx={X} cy="102" r="32" fill="#a78bfa" opacity=".45" /><circle cx={X} cy="102" r="10" fill="#fff" /></g>}<path d={`M${X + 4} 94l30 -44 16 11 -34 42z`} fill="#334155" /><path d={`M${X + 42} 54Q${X + 80} 6 ${X + 150} -6`} stroke="#7c3aed" strokeWidth="9" fill="none" /></Stage>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Travel speed, hold ${lo} to ${hi} IPM`} v={`${s.v.toFixed(1)} IPM`} good={s.started ? s.v >= lo && s.v <= hi : null} /><Read k="Metal" v={al ? 'Aluminium' : 'Steel'} /><Read k="Shielding gas" v={al ? 'Argon, 40 CFH' : '90/10 Ar/CO₂, 40 CFH'} /><Read k="Seam" v={`${Math.min(100, Math.round(s.x * 100))}%`} /></div>
    <div className="px-4 pt-2"><Gauge v={s.v / top} a={lo / top} b={hi / top} colour="#a78bfa" /></div><Row><HoldButton bind={hold.bind} colour="#6d28d9">Hold to speed up</HoldButton></Row></>;
}

/* ---------- VMC: probe the work zero, then hold chip load through the pocket ---------- */
function Mill({ unit, sim, done }: Play) {
  const [lo, hi] = WIN.mill;
  const s = useRef({ t: 0, zero: null as number | null, cut: false, f: 0, x: 0, time: 0, bad: 0, over: false }).current, amp = unit.stockBad ? 0.5 : 0.36;
  const off = () => Math.sin(s.t * 2.1) * amp;
  const touch = () => { if (s.zero !== null || s.over) return; s.zero = Math.abs(off()); if (sim.tools.poka) s.zero = Math.min(s.zero, 0.06); beep(s.zero <= POS_TOL ? 'ok' : 'bad'); };
  const hold = useHold(() => { if (!s.cut) touch(); });
  useLoop(dt => {
    if (s.over) return; if (s.zero === null) { s.t += dt; return; } if (!s.cut) return;
    s.f = Math.max(0.02, Math.min(0.2, s.f + (hold.on.current ? 0.1 : -0.09) * dt)); s.x += s.f * 1.75 * dt; s.time += dt;
    if (s.time > 1 && (s.f < lo || s.f > hi)) s.bad += dt;
    if (s.x < 1) return; s.over = true;
    const share = s.bad / s.time, rough = share > 0.3, out = s.zero! > POS_TOL, ra = rough ? 5.2 : 2.2;
    done({ pos: s.zero!, ra, defect: out ? 'offset' : rough ? 'chatter' : null }, out ? `■ Holes are ${s.zero!.toFixed(2)} mm out of position. The zero was off.` : rough ? `▲ Chatter marks, Ra ${ra}. ${Math.round(share * 100)}% of the cut was outside the feed window.` : `● Holes within ${s.zero!.toFixed(2)} mm, Ra ${ra}.`, out ? 'bad' : rough ? 'warn' : 'ok');
  });
  const X = 250 + (s.zero === null ? off() * 330 : 0), good = s.zero !== null && s.zero <= POS_TOL, r = s.x * 4, k = Math.min(3, Math.floor(r)), q = r - k, W = 170, H = 70, tx = [q * W, W, W - q * W, 0][k], ty = [0, q * H, H, H - q * H][k];
  return <>
    <Stage label="Vertical machining centre seen from the front of the vice"><rect width="640" height="210" fill="#22384a" /><rect x="120" y="172" width="400" height="38" fill="#64748b" /><rect x="176" y="42" width="44" height="136" rx="4" fill="#94a3b8" /><rect x="444" y="42" width="44" height="136" rx="4" fill="#94a3b8" /><rect x="220" y="36" width="224" height="136" fill={PART_COLOUR[unit.part]} /><rect x="220" y="36" width="224" height="10" fill="#fff" opacity=".25" />
      <path d={`M247 69h${W}v${H}h-${W}z`} fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="7 5" opacity=".8" />
      {s.zero === null ? <><path d="M250 18v170" stroke="#4ade80" strokeWidth="3" /><path d={`M${X} 8v112`} stroke="#fde68a" strokeWidth="5" /><circle cx={X} cy="124" r="8" fill="#ef4444" /></> : <>
        {s.cut && <path d={['M247 69', k > 0 ? `h${W}` : `h${tx}`, k > 1 ? `v${H}` : k === 1 ? `v${ty}` : '', k > 2 ? `h-${W}` : k === 2 ? `h-${q * W}` : '', k === 3 ? `v-${q * H}` : ''].join('')} fill="none" stroke="#0b1f2b" strokeWidth="22" strokeLinejoin="round" strokeLinecap="round" />}
        <g transform={`translate(${247 + (s.cut ? tx : 0)} ${69 + (s.cut ? ty : 0)})`}><circle r="17" fill="#e2e8f0" stroke="#475569" strokeWidth="3" /><path d="M-11 0h22M0 -11v22" stroke="#475569" strokeWidth="5" transform={`rotate(${s.time * 900})`} />{s.cut && !s.over && <path className="arc" d="M16 -12l16 -10m-14 20l20 6m-52 -18l-14 -10" stroke="#7dd3fc" strokeWidth="4" strokeLinecap="round" />}</g></>}</Stage>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Work zero, within ${POS_TOL.toFixed(2)} mm`} v={s.zero === null ? 'Not set' : `${s.zero.toFixed(3)} mm`} good={s.zero === null ? null : good} /><Read k={`Chip load, ${lo.toFixed(2)} to ${hi.toFixed(2)} mm`} v={`${s.f.toFixed(3)} mm`} good={s.cut ? s.f >= lo && s.f <= hi : null} /><Read k="Pocket" v={`${Math.min(100, Math.round(s.x * 100))}%`} /></div>
    {s.cut ? <div className="px-4 pt-2"><Gauge v={s.f / 0.2} a={lo / 0.2} b={hi / 0.2} colour="#5eead4" /></div> : <p className="px-4 pt-2 font-semibold">{s.zero === null ? 'Touch off when the probe lines up with the green edge.' : good ? 'Zero is good. Start the cycle, then hold to raise the feed.' : 'That zero is off. Probe again, or every hole will be in the wrong place.'}</p>}
    {!s.cut && <Pair part={unit.part}><HoleTarget off={s.zero} /></Pair>}
    <Row>{s.zero === null ? <HoldButton bind={hold.bind} colour="#0f766e">Touch off</HoldButton> : !s.cut ? <><button className="btn !min-h-[56px] flex-1" onClick={() => { s.zero = null; }}>Probe again</button><button className="btn go !min-h-[56px] flex-1" onClick={() => { s.cut = true; }}>Start cycle</button></> : <HoldButton bind={hold.bind} colour="#0f766e">Hold to raise feed</HoldButton>}</Row></>;
}

/* ---------- Assembly: press the bearing onto the shaft, then close the housing and tighten the cover in a cross pattern ---------- */
const BOLTS = [[372, 52], [566, 52], [566, 158], [372, 158]];
function Assemble({ sim, done }: Play) {
  const KN = WIN.asm;
  const s = useRef({ f: 0, peak: null as number | null, held: false, order: [] as number[], over: false, slip: false }).current, poka = sim.tools.poka;
  const hold = useHold();
  useLoop(dt => {
    if (s.peak !== null || s.over) return;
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
    done({ defect: good ? null : 'misfit' }, good ? `● Bearing seated at ${s.peak!.toFixed(1)} kN, cover down evenly.` : !seated ? `▲ Bearing ${s.peak! < KN[0] ? 'not fully seated' : 'pressed too hard'} at ${s.peak!.toFixed(1)} kN. It will need rework.` : '▲ Cover went down crooked. Tighten opposite bolts in turn.', good ? 'ok' : 'warn');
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
    <p className="px-4 pt-2.5 short:pt-1 text-[16px] short:text-[14px] font-bold" aria-live="polite">{s.peak === null ? (s.f > 0 && s.held ? 'Keep holding, then release within the limits.' : 'Hold the button to press the bearing onto the shaft.') : s.over ? 'The gearbox is closed.' : s.order.length === 0 ? 'Now close the cover. Tap bolt 1.' : s.order.length === 1 ? `Next is bolt ${want + 1}, diagonally opposite, so the cover goes down flat.` : `Now bolt ${want + 1}.`}</p>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Press force, ${KN[0]} to ${KN[1]} kN`} v={`${(s.peak ?? s.f).toFixed(1)} kN`} good={s.peak === null ? null : seated} /><Read k="Bolts tight" v={`${s.order.length} of 4`} /></div>
    {s.peak === null && <div className="px-4 pt-2"><Gauge v={s.f / 30} a={KN[0] / 30} b={KN[1] / 30} colour="#a5b4fc" text={['Loose', 'Within limits', 'Too hard']} /></div>}
    {s.peak === null && <Pair><Fit /></Pair>}
    <Row>{s.peak === null ? <HoldButton bind={hold.bind} colour="#4338ca">Hold to press</HoldButton> : BOLTS.map((_, i) => <button key={i} className={`btn flex-1 !min-h-[56px] !px-1 ${i === want ? 'go' : ''}`} disabled={s.order.includes(i)} onClick={() => bolt(i)}>Bolt {i + 1}</button>)}</Row></>;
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
      <p className="text-[14px] text-mute mt-2">{smed ? 'SMED at work: tools and first settings were prepared while the last job was still running.' : 'The machine makes nothing until this is done. Running the same part back to back avoids it, and SMED shortens it.'}</p></div></div>;
}

// QC has no bench: it inspects automatically.
const PLAY: Record<Exclude<StationId, 'qc'>, (p: Play) => ReactNode> = { lathe: Lathe, forge: Forge, cast: Cast, mill: Mill, weld: Weld, asm: Assemble };
const TONE = { ok: ['#dcfce7', '#166534'], warn: ['#fef3c7', '#92400e'], bad: ['#fee2e2', '#b91c1c'], info: ['#e0f2fe', '#075985'] };

export default function Bench({ sim, id, clock, onSubmit, onNext, onClose, onAuto, ff, rush }: { ff: boolean; /** A rush order is waiting for an answer. */ rush: boolean; sim: Sim; id: StationId; clock: string; onSubmit: (r: Result) => number; onNext: (first?: boolean) => void; onClose: () => void; onAuto: () => void }) {
  const m = sim.st[id], live = sim.units.find(u => u.id === m.cur), [res, setRes] = useState<{ note: string; tone: keyof typeof TONE; sec: number; at: number } | null>(null), ref = useRef<HTMLDivElement>(null);
  const held = useRef<{ id: number; unit: Unit } | null>(null), Game = PLAY[id as keyof typeof PLAY];
  // Keep showing the finished part until the player moves on.
  if (!res) held.current = m.phase === 'ready' && live && m.downLeft <= 0 ? { id: live.id * 2 + (live.reworked ? 1 : 0), unit: live } : null;
  const h = held.current, upstream = sim.units.some(u => routeOf(u).indexOf(id) > u.step);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); onNext(true); }, []);
  // These buttons appear where the action button was, so a quick second tap must not skip the result.
  const early = () => !!res && performance.now() - res.at < 450;
  const next = onItsWay(sim, id) && !sim.over, more = moreFor(sim, id);
  return <div className="absolute inset-0 z-20 flex p-2 sm:p-3 overflow-y-auto" style={{ background: 'rgba(120,160,95,.35)', backdropFilter: 'blur(5px)' }}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-label={`${STATIONS[id].name} workbench`} className="m-auto w-full min-w-0 max-w-[760px] rounded-2xl bg-white shadow-xl overflow-clip" style={{ outline: 'none' }}>
      <div className="sticky -top-2 sm:-top-3 z-[2] bg-white flex flex-wrap items-center gap-x-3 gap-y-1 px-3 sm:px-4 py-2 sm:py-2.5 short:py-1"><button className="btn" onClick={onClose}>Back</button><h2 className="font-extrabold text-lg mr-auto flex items-center gap-2">{h && <PartIcon part={h.unit.part} />}{STATIONS[id].name}{h && <span className="font-semibold text-mute text-[15px]">{PARTS[h.unit.part].name}{PARTS[h.unit.part].grade && id === 'lathe' ? `, ${PARTS[h.unit.part].grade}` : ''}</span>}</h2>
        <span className="hidden sm:inline short:!hidden text-[14px] font-bold text-mute">{clock === 'pause' ? 'Clock paused' : clock === 'half' ? 'Clock at half speed' : 'Clock live'}, <span className="num">{m.q.length}</span> queued</span></div>
      {h ? <Finished.Provider value={!!res}><Game key={h.id} sim={sim} unit={h.unit} done={(r, note, tone) => { beep(tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : 'hit'); setRes({ note, tone, at: performance.now(), sec: onSubmit(r) }); }} /></Finished.Provider>
        : m.phase === 'setup' && live && m.downLeft <= 0 ? <Changeover id={id} p={1 - m.rem / m.total} prev={m.prev} next={live.part} left={m.rem} smed={sim.tools.smed} />
        : <div className="px-6 py-14 text-center bg-[#f4f6f9]"><p className="text-lg font-bold">{sim.over ? 'The shift has ended.' : m.downLeft > 0 ? `Broken down. ${Math.ceil(m.downLeft)} s to repair.` : m.phase === 'run' ? `Machine running, ${Math.ceil(m.rem)} s left.` : m.phase === 'dress' ? 'Fitting a new tool.' : m.phase === 'blocked' ? 'The finished pallet is blocked: the next bay is full.' : next ? (id === 'asm' ? 'A housing and a shaft are on their way.' : 'A part is on its way.') : upstream ? 'Parts are waiting at an earlier hands-on bay.' : id === 'asm' && m.q.length ? 'Assembly needs one housing and one shaft.' : more ? 'No parts here yet.' : `${STATIONS[id].name} has nothing left to make.`}</p>
          <p className="text-mute mt-1">{next ? (ff ? 'Fast-forwarding to it.' : 'The clock is running.') : upstream ? 'Go back and work that bay, or set it to Auto-Run.' : rush ? 'A rush order is waiting for your answer. Go back to see it.' : more ? 'The next order is not here yet. Go back and tap Skip ahead.' : 'Go back to the shop floor to see the last parts ship.'}</p></div>}
      {res && <div role="status" className="sticky -bottom-2 sm:-bottom-3 z-[1] flex flex-wrap items-center gap-3 px-4 py-3 font-bold" style={{ background: TONE[res.tone][0], color: TONE[res.tone][1] }}><span className="flex-1 basis-[240px]">{h && <span className="block text-[14px] font-semibold">{PARTS[h.unit.part].name}, {STATIONS[id].name} result</span>}{res.note}{res.sec > 0 && <span className="num font-medium"> +{Math.round(res.sec)} s on the clock.</span>}</span>{(next || rush) && <button className="btn go" autoFocus onClick={() => { if (early()) return; setRes(null); onNext(); }}>{rush ? 'See rush order' : 'Next part'}</button>}<button className={`btn ${next || rush ? '' : 'go'}`} onClick={() => early() || onClose()}>Shop floor</button></div>}
      <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-[14px] text-mute"><span className="flex-1 basis-[260px]">{id === 'lathe' ? 'A CNC program' : 'Auto-Run'} takes {+cycleFor(id, 'auto', h?.unit.part ?? live?.part ?? 'shaft').toFixed(1)} s a part and {+setupFor('auto', h?.unit.part ?? live?.part ?? 'shaft').toFixed(1)} s a changeover, against {+cycleFor(id, 'hands', h?.unit.part ?? live?.part ?? 'shaft').toFixed(1)} s and {+setupFor('hands', h?.unit.part ?? live?.part ?? 'shaft').toFixed(1)} s by hand,{id === 'asm' ? ' and it leaves some bearings unseated' : ' and it misses bad stock'}.</span><button className="btn" onClick={onAuto}>{id === 'lathe' ? 'Run on CNC' : 'Set to Auto-Run'}</button></div>
    </div></div>;
}
