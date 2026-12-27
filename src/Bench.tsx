import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFECTS, PARTS, POS_TOL, STATIONS, trueVerdict, onItsWay, roll, type Defect, type Sim, type PartId, type StationId, type Unit, type Verdict } from './engine.ts';
import { PartIcon, PartShape, PART_COLOUR } from './Campus.tsx';
import { beep } from './sound.ts';

export type Result = Partial<Unit> & { verdict?: Verdict };
type Play = { sim: Sim; unit: Unit; done: (r: Result, note: string, tone: 'ok' | 'warn' | 'bad' | 'info') => void };

/** Runs `fn(dt)` every frame and re-renders. */
function useLoop(fn: (dt: number) => void) {
  const f = useRef(fn), [, set] = useState(0); f.current = fn;
  useEffect(() => { let id = 0, last = performance.now(); const go = (t: number) => { f.current(Math.min(0.05, (t - last) / 1000)); last = t; set(n => n + 1); id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); }, []);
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
const Stage = ({ children, label }: { children: ReactNode; label: string }) => <svg viewBox="0 0 640 210" className="block w-full bg-[#f4f6f9]" role="img" aria-label={label}>{children}</svg>;
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-2 px-4 py-3">{children}</div>;
const Read = ({ k, v, good }: { k: string; v: string; good?: boolean | null }) => <div><div className="text-[13px] text-mute">{k}</div><div className="num text-lg font-bold" style={{ color: good == null ? undefined : good ? '#15803d' : '#dc2626' }}>{v}</div></div>;

/* ---------- Lathe: rough to the allowance, then fine to size (validation spec, section 2A) ---------- */
function Lathe({ sim, unit, done }: Play) {
  const p = PARTS[unit.part], tol = p.tol!, redo = unit.reworked && unit.dia > 0;
  const s = useRef({ dia: redo ? unit.dia : 52.1 + roll(unit.id, 5) * 0.4 + (unit.flash ? 1 : 0) + (unit.stockBad ? 0.6 : 0), ra: redo ? unit.ra : 12.5, fine: redo ? 1 : 0, over: false }).current;
  const [feed, setFeed] = useState<'rough' | 'fine'>(redo ? 'fine' : 'rough'), [cool, setCool] = useState(true), hold = useHold(), m = sim.st.lathe;
  const cutting = hold.on.current && !s.over;
  useLoop(dt => {
    if (!hold.on.current || s.over) return;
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
    else done(base, `▲ Size is right but Ra ${s.ra.toFixed(1)} misses the ${p.ra} µm limit.${m.wear > 60 ? ' The tool is worn.' : cool ? ' Finish with a fine pass.' : ' Turn the coolant on.'}`, 'warn');
  };
  const pos = (d: number) => d >= 50.5 ? Math.max(1, 56 - ((d - 50.5) / 2.6) * 55) : d >= 50.3 ? 56 + ((50.5 - d) / 0.2) * 14 : d >= 50 + tol ? 70 + ((50.3 - d) / (0.3 - tol)) * 7 : d >= 50 - tol ? 77 + ((50 + tol - d) / (2 * tol)) * 11 : Math.min(98.5, 88 + ((50 - tol - d) / 0.35) * 11);
  const h = 62 + (s.dia - 50) * 13, y = 88 - h / 2, marks = s.ra > 3.2 ? 0.5 : s.ra > 1.6 ? 0.2 : 0;
  return <>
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
    <div className="px-4 pt-3 flex flex-wrap gap-x-7 gap-y-1"><Read k={`Diameter, target 50.000 ±${tol.toFixed(3)}`} v={`${s.dia.toFixed(3)} mm`} good={s.dia > 50.5 ? null : Math.abs(s.dia - 50) <= tol} /><Read k={`Finish, max ${p.ra} µm`} v={`Ra ${s.ra.toFixed(1)}`} good={s.ra <= p.ra!} /><Read k="Tool wear, dress above 60%" v={`${Math.round(m.wear)}%`} good={m.wear > 60 ? false : null} /></div>
    <div className="px-4 pt-2"><div className="relative h-7 rounded-full bg-[#fef3c7] border border-line overflow-hidden"><i className="absolute inset-y-0 bg-[#bae6fd]" style={{ left: '56%', width: '14%' }} /><i className="absolute inset-y-0 bg-[#22c55e]" style={{ left: '77%', width: '11%' }} /><i className="absolute inset-y-0 bg-[#fca5a5]" style={{ left: '88%', width: '12%' }} /><b className="absolute inset-y-0 w-[5px] -ml-[2px] bg-ink" style={{ left: `${pos(s.dia)}%` }} /></div>
      <div className="relative h-5 text-[13px] font-bold"><span className="absolute left-0 text-warn">Stock</span><span className="absolute text-[#0369a1] -translate-x-1/2" style={{ left: '60%' }}>Switch to fine</span><span className="absolute text-ok -translate-x-1/2" style={{ left: '82%' }}>Stop</span><span className="absolute right-0 text-bad">Scrap</span></div></div>
    <Row><div className="seg"><button aria-pressed={feed === 'rough'} onClick={() => setFeed('rough')}>Rough</button><button aria-pressed={feed === 'fine'} onClick={() => setFeed('fine')}>Fine</button></div><button className="btn" aria-pressed={cool} onClick={() => setCool(!cool)}>Coolant {cool ? 'on' : 'off'}</button><button className="btn" onClick={() => { m.wear = 0; beep('ok'); }}>Dress tool</button><HoldButton bind={hold.bind} colour={feed === 'rough' ? '#0284c7' : '#0e7490'}>Hold to cut</HoldButton><button className="btn go !min-h-[56px] grow sm:grow-0" onClick={finish}>Done</button></Row>
  </>;
}

/* ---------- Forging: strike between 1,100 and 1,250 °C ---------- */
function Forge({ unit, sim, done }: Play) {
  const s = useRef({ t: 680, hit: false }).current, rate = (unit.stockBad ? 230 : 165);
  const strike = () => {
    if (s.hit || (sim.tools.poka && s.t < 1100)) return; s.hit = true; beep('hit'); const t = Math.round(s.t), T = `${t.toLocaleString()} °C`;
    if (t > 1250) done({ defect: 'burnt' }, `■ Burnt at ${T}. Overheated grain can't be recovered.`, 'bad');
    else if (t < 850) done({ defect: 'crack' }, `Struck at ${T}, far below the window. Cracks may be hiding inside.`, 'info');
    else if (t < 1100) done({ flash: true }, `▲ Struck cold at ${T}. Extra flash adds 4 s at the lathe.`, 'warn');
    else done({ flash: false }, `● Clean strike at ${T}.`, 'ok');
  };
  const hold = useHold(strike); useLoop(dt => { if (!s.hit) { s.t += rate * dt; if (s.t > 1400) strike(); } });
  const f = Math.min(1, (s.t - 680) / 600), col = `rgb(${Math.round(120 + 135 * f)},${Math.round(50 + 150 * f * f)},${Math.round(30 + 60 * f * f * f)})`, pc = (t: number) => ((t - 680) / 720) * 100;
  return <>
    <Stage label="Forging press with a glowing billet"><rect x="150" y="176" width="340" height="26" rx="5" fill="#64748b" /><rect x="176" y="20" width="34" height="158" fill="#c6d0dc" /><rect x="430" y="20" width="34" height="158" fill="#c6d0dc" /><rect x="160" y="10" width="320" height="34" rx="6" fill="#ea8a4e" />
      <g style={{ transition: 'transform .12s ease-in', transform: s.hit ? 'translateY(38px)' : 'none' }}><rect x="298" y="40" width="44" height="40" fill="#94a3b8" /><rect x="256" y="74" width="128" height="30" rx="4" fill="#475569" /></g>
      <rect x="236" y="156" width="168" height="22" rx="4" fill="#475569" /><ellipse cx="320" cy="146" rx={90 + f * 40} ry={34 + f * 14} fill="#ea580c" opacity={0.08 + f * 0.2} />{s.hit ? <rect x="250" y="142" width="140" height="15" rx="6" fill={col} /> : <rect x="280" y="120" width="80" height="37" rx="7" fill={col} />}</Stage>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k="Billet, strike at 1,100 to 1,250 °C" v={`${Math.round(s.t).toLocaleString()} °C`} good={s.t < 1100 ? null : s.t <= 1250} />{unit.stockBad && <p className="font-bold text-warn self-center">▲ Undersize billet. It heats fast.</p>}</div>
    <div className="px-4 pt-2"><div className="relative h-7 rounded-full overflow-hidden bg-[#cbd5e1]"><i className="absolute inset-y-0 bg-[#fde68a]" style={{ left: `${pc(850)}%`, width: `${pc(1100) - pc(850)}%` }} /><i className="absolute inset-y-0 bg-[#fb923c]" style={{ left: `${pc(1100)}%`, width: `${pc(1250) - pc(1100)}%` }} /><i className="absolute inset-y-0 right-0 bg-[#fca5a5]" style={{ left: `${pc(1250)}%` }} /><b className="absolute inset-y-0 w-[5px] bg-ink" style={{ left: `${Math.min(99, pc(s.t))}%` }} /></div><div className="flex justify-between text-[13px] font-bold"><span className="text-mute">Too cold</span><span className="text-heat ml-[30%]">Strike</span><span className="text-bad">Burnt</span></div></div>
    <Row><HoldButton bind={hold.bind} colour="#c2410c">Press strike</HoldButton></Row></>;
}

/* ---------- Casting: pour at 680 to 750 °C with a steady, laminar flow ---------- */
function Cast({ unit, sim, done }: Play) {
  const s = useRef({ t: 764, flow: 0, fill: 0, time: 0, rough: 0, over: false }).current, hold = useHold(), drop = unit.stockBad ? 10.5 : 8;
  useLoop(dt => {
    if (s.over) return; s.t -= drop * dt; s.flow = Math.max(0, Math.min(1, s.flow + (hold.on.current && !(sim.tools.poka && s.t > 750) ? 0.75 : -0.75) * dt));
    if (s.flow > 0.02) { s.time += dt; s.fill = Math.min(1, s.fill + s.flow * 0.29 * dt); if (s.time > 0.8 && (s.flow < 0.4 || s.flow > 0.7 || s.t > 750)) s.rough += dt; }
    if (s.fill >= 1 || s.t < 660) {
      s.over = true; beep('hit'); const share = s.rough / Math.max(1, s.time);
      if (s.t < 680) done({ defect: 'misrun' }, `■ The metal froze at ${Math.round(s.t)} °C before the mould was full.`, 'bad');
      else { const bad = share > 0.28; done({ defect: bad ? 'porosity' : null }, sim.tools.jidoka ? (bad ? '◆ Porosity found at the source.' : '● Sound casting.') : `Mould full. ${Math.round(share * 100)}% of the pour was unsteady. ${bad ? 'Gas may be trapped inside.' : 'It looks sound.'}`, bad ? 'info' : 'ok'); }
    }
  });
  const ok = s.flow >= 0.4 && s.flow <= 0.7;
  return <>
    <Stage label="Ladle pouring molten aluminium into a sand mould"><rect x="196" y="96" width="250" height="104" rx="8" fill="#b79c74" /><rect x="196" y="144" width="250" height="4" fill="#8f7750" /><path d="M306 96h30v26h66v56h-162v-56h66z" fill="#5f4a30" /><clipPath id="mould"><path d="M306 96h30v26h66v56h-162v-56h66z" /></clipPath><rect x="230" width="190" y={178 - 82 * s.fill} height="90" fill="#ffa726" clipPath="url(#mould)" />
      <g transform={`translate(270 44) rotate(${s.flow * 48} 44 0)`}><path d="M-46 -22h90l-14 56h-62z" fill="#64748b" /><path d="M-42 -14h82l-3 10h-76z" fill="#ff9a2e" /></g>{s.flow > 0.02 && !s.over && <rect x={321 - s.flow * 9} y="44" width={s.flow * 18} height={134 - 82 * s.fill} rx="4" fill="#ffb74d" />}{s.flow > 0.72 && <path className="arc" d="M300 92l-18 -14m60 14l20 -16m-50 8l-4 -20" stroke="#ff7a1a" strokeWidth="5" strokeLinecap="round" />}</Stage>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k="Melt, pour at 680 to 750 °C" v={`${Math.round(s.t)} °C`} good={s.t <= 750 && s.t >= 680} /><Read k="Mould filled" v={`${Math.round(s.fill * 100)}%`} /><Read k="Flow" v={s.flow < 0.02 ? 'Closed' : ok ? 'Laminar' : s.flow > 0.7 ? 'Splashing' : 'Too slow'} good={s.flow < 0.02 ? null : ok} />{unit.stockBad && <p className="font-bold text-warn self-center">▲ Cold melt. It cools fast.</p>}</div>
    <div className="px-4 pt-2"><Gauge v={s.flow} a={0.4} b={0.7} colour="#fb923c" /></div><Row><HoldButton bind={hold.bind} colour="#c2410c">Hold to tilt</HoldButton></Row></>;
}
const Gauge = ({ v, a, b, colour }: { v: number; a: number; b: number; colour: string }) => <><div className="relative h-7 rounded-full overflow-hidden bg-[#e2e8f0]"><i className="absolute inset-y-0" style={{ left: `${a * 100}%`, width: `${(b - a) * 100}%`, background: colour }} /><b className="absolute inset-y-0 w-[5px] bg-ink" style={{ left: `${Math.min(99, v * 100)}%` }} /></div><div className="flex justify-between text-[13px] font-bold text-mute"><span>Slow</span><span>Tap or hold to keep the marker in the band</span><span>Fast</span></div></>;

/* ---------- Welding: hold 14 to 19 IPM along the seam ---------- */
function Weld({ unit, sim, done }: Play) {
  const s = useRef({ v: 0, x: 0, time: 0, bad: 0, bead: [] as number[], over: false, started: false }).current, hold = useHold(() => { s.started = true; });
  useLoop(dt => {
    if (s.over || !s.started) return; s.v = Math.max(3, Math.min(30, s.v + (hold.on.current ? 15 : -13) * dt)); s.x += s.v * 0.0105 * dt; s.time += dt;
    if (s.time > 1.2 && (s.v < (sim.tools.poka ? 12 : 14) || s.v > (sim.tools.poka ? 21 : 19))) s.bad += dt; if (s.x * 60 > s.bead.length) s.bead.push(s.v);
    if (s.x >= 1) { s.over = true; const share = s.bad / s.time, bad = share > 0.32; done({ defect: bad ? 'fusion' : null }, sim.tools.jidoka ? (bad ? '◆ Lack of fusion found at the source.' : '● Full fusion.') : `Seam closed. ${Math.round(share * 100)}% was outside the speed window. ${bad ? 'The root may not have fused.' : 'It looks solid.'}`, bad ? 'info' : 'ok'); }
  });
  const X = 70 + s.x * 500;
  return <>
    <Stage label="Welding torch moving along a seam"><path d="M40 100L600 100 600 60 40 60z" fill="#b8c4d2" /><path d="M40 104L600 104 600 176 40 176z" fill="#9aa9bb" /><line x1="70" x2="570" y1="102" y2="102" stroke="#334155" strokeWidth="3" strokeDasharray="8 6" />{s.bead.map((v, i) => <ellipse key={i} cx={70 + (i / 60) * 500} cy="102" rx="6.5" ry={v < 14 ? 15 : v > 19 ? 5 : 10} fill={v >= 14 && v <= 19 ? '#64748b' : '#8a6a5a'} stroke="#475569" />)}
      {s.started && !s.over && <g className="arc"><circle cx={X} cy="102" r="32" fill="#a78bfa" opacity=".45" /><circle cx={X} cy="102" r="10" fill="#fff" /></g>}<path d={`M${X + 4} 94l30 -44 16 11 -34 42z`} fill="#334155" /><path d={`M${X + 42} 54Q${X + 80} 6 ${X + 150} -6`} stroke="#7c3aed" strokeWidth="9" fill="none" /></Stage>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k="Travel speed, hold 14 to 19 IPM" v={`${s.v.toFixed(1)} IPM`} good={s.started ? s.v >= 14 && s.v <= 19 : null} /><Read k="Shielding gas" v="26 CFH" /><Read k="Seam" v={`${Math.min(100, Math.round(s.x * 100))}%`} /></div>
    <div className="px-4 pt-2"><Gauge v={s.v / 30} a={14 / 30} b={19 / 30} colour="#a78bfa" /></div><Row><HoldButton bind={hold.bind} colour="#6d28d9">Hold to speed up</HoldButton></Row></>;
}

/* ---------- VMC: probe the work zero, then hold chip load through the pocket ---------- */
function Mill({ unit, sim, done }: Play) {
  const s = useRef({ t: 0, zero: null as number | null, cut: false, f: 0, x: 0, time: 0, bad: 0, over: false }).current, amp = unit.stockBad ? 0.5 : 0.36;
  const off = () => Math.sin(s.t * 2.1) * amp;
  const touch = () => { if (s.zero !== null || s.over) return; s.zero = Math.abs(off()); if (sim.tools.poka) s.zero = Math.min(s.zero, 0.06); beep(s.zero <= POS_TOL ? 'ok' : 'bad'); };
  const hold = useHold(() => { if (!s.cut) touch(); });
  useLoop(dt => {
    if (s.over) return; if (s.zero === null) { s.t += dt; return; } if (!s.cut) return;
    s.f = Math.max(0.02, Math.min(0.2, s.f + (hold.on.current ? 0.1 : -0.09) * dt)); s.x += s.f * 1.75 * dt; s.time += dt;
    if (s.time > 1 && (s.f < 0.08 || s.f > 0.13)) s.bad += dt;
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
    <div className="px-4 pt-3 flex flex-wrap gap-x-7"><Read k={`Work zero, within ${POS_TOL.toFixed(2)} mm`} v={s.zero === null ? 'Not set' : `${s.zero.toFixed(3)} mm`} good={s.zero === null ? null : good} /><Read k="Chip load, 0.08 to 0.13 mm" v={`${s.f.toFixed(3)} mm`} good={s.cut ? s.f >= 0.08 && s.f <= 0.13 : null} /><Read k="Pocket" v={`${Math.min(100, Math.round(s.x * 100))}%`} /></div>
    {s.cut ? <div className="px-4 pt-2"><Gauge v={s.f / 0.2} a={0.4} b={0.65} colour="#5eead4" /></div> : <p className="px-4 pt-2 font-semibold">{s.zero === null ? 'Touch off when the probe lines up with the green edge.' : good ? 'Zero is good. Start the cycle, then hold to raise the feed.' : 'That zero is off. Probe again, or every hole will be in the wrong place.'}</p>}
    <Row>{s.zero === null ? <HoldButton bind={hold.bind} colour="#0f766e">Touch off</HoldButton> : !s.cut ? <><button className="btn !min-h-[56px] flex-1" onClick={() => { s.zero = null; }}>Probe again</button><button className="btn go !min-h-[56px] flex-1" onClick={() => { s.cut = true; }}>Start cycle</button></> : <HoldButton bind={hold.bind} colour="#0f766e">Hold to raise feed</HoldButton>}</Row></>;
}

/* ---------- Changeover, shown while the fixture is swapped ---------- */
const KIT: Record<StationId, [string, string]> = { lathe: ['chuck jaws', '#0891b2'], forge: ['die set', '#ea8a4e'], cast: ['mould pattern', '#b79c74'], mill: ['vice jaws', '#0f766e'], weld: ['welding jig', '#7c3aed'], qc: ['gauge', '#64748b'] };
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

/* ---------- QC: gauge, scan, then sort ---------- */
function Qc({ unit, done }: Play) {
  const p = PARTS[unit.part], [scan, setScan] = useState(false), over = useRef(false), d = unit.defect, turned = p.route.includes('lathe') && unit.dia > 0, milled = p.route.includes('mill');
  const okD = Math.abs(unit.dia - 50) <= (p.tol ?? 1), okR = unit.ra <= (p.ra ?? 99);
  const pick = (v: Verdict) => {
    if (over.current) return; over.current = true; const right = trueVerdict(unit), name = d ? DEFECTS[d].name.toLowerCase() : '';
    if (v === right) done({ verdict: v }, v === 'pass' ? '● Good part, on its way to the truck.' : v === 'rework' ? `▲ Right call: ${name}. Back to ${STATIONS[DEFECTS[d!].at].name}.` : `■ Right call: ${name}${unit.reworked ? ' after one rework already' : ''}.`, v === 'pass' ? 'ok' : v === 'rework' ? 'warn' : 'bad');
    else done({ verdict: v }, v === 'pass' ? `■ That part has ${name}. The customer will send it back.` : right === 'pass' ? '▲ That was a good part.' : `▲ It needed ${right === 'scrap' ? 'the scrap bin' : 'one rework'}: ${name}.`, 'bad');
  };
  return <>
    <div className={scan && d ? 'shake' : ''}><Stage label={scan ? 'X-ray view of the part' : 'Part on the inspection table'}><rect width="640" height="210" fill={scan ? '#14304a' : '#e8f4fa'} />
      {turned ? <g><rect x="170" y="62" width="300" height="86" rx="6" fill={scan ? '#5d8fb5' : '#aab8c8'} /><rect x="250" y="34" width="84" height="142" rx="8" fill={scan ? '#77a8cc' : '#c3cedb'} />{!scan && <rect x="170" y="84" width="300" height="10" fill="#fff" opacity={okR ? 0.7 : 0.1} />}{!okR && Array.from({ length: 15 }, (_, i) => <line key={i} x1={182 + i * 20} x2={182 + i * 20} y1="62" y2="148" stroke="#475569" strokeWidth="2" opacity=".5" />)}</g>
        : milled ? <g><rect x="150" y="36" width="340" height="138" rx="8" fill={scan ? '#5d8fb5' : '#aab8c8'} />{[[200, 70], [440, 70], [200, 140], [440, 140]].map(([x, y]) => <g key={x + y}><circle cx={x} cy={y} r="15" fill="none" stroke="#15803d" strokeWidth="2.5" strokeDasharray="5 4" /><circle cx={x + (unit.pos > POS_TOL ? 11 : 0)} cy={y} r="12" fill="#182230" /></g>)}<rect x="262" y="66" width="116" height="78" rx="14" fill={scan ? '#77a8cc' : '#8d9db0'} />{unit.ra > 3.2 && Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${270 + i * 12} 72q6 34 0 66`} stroke="#334155" strokeWidth="2" fill="none" />)}</g>
        : <g fill={scan ? '#5d8fb5' : '#aab8c8'}><path d="M150 150h340v24h-340z" /><path d="M150 40h28v134h-28z" /><path d="M178 150l90 -90 0 90z" opacity=".75" /></g>}
      {scan && d === 'porosity' && [[270, 70, 9], [292, 96, 13], [308, 128, 8], [278, 140, 11], [360, 100, 7], [318, 78, 6]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#ffb020" />)}{scan && d === 'crack' && <path d="M236 84l34 14 -12 16 40 10 22 -12 30 20" stroke="#ff5a4d" strokeWidth="6" fill="none" />}{scan && d === 'fusion' && <path d="M178 150h92" stroke="#ff5a4d" strokeWidth="9" strokeDasharray="16 9" />}
      {scan && <text x="620" y="196" textAnchor="end" fontSize="17" fontWeight="700" fill="#cfe8fb">{d && !['oversize', 'undersize', 'rough', 'offset', 'chatter'].includes(d) ? DEFECTS[d].name : 'No internal flaws'}</text>}</Stage></div>
    <div className="px-4 pt-3 flex flex-wrap gap-x-7">{turned && <><Read k={`Diameter, 50.000 ±${p.tol!.toFixed(3)}`} v={`${unit.dia.toFixed(3)} mm`} good={okD} /><Read k={`Finish, max ${p.ra} µm`} v={`Ra ${unit.ra.toFixed(1)}`} good={okR} /></>}{milled && <><Read k={`Hole position, max ${POS_TOL.toFixed(2)} mm`} v={`${unit.pos.toFixed(3)} mm`} good={unit.pos <= POS_TOL} /><Read k="Finish, max 3.2 µm" v={`Ra ${unit.ra.toFixed(1)}`} good={unit.ra <= 3.2} /></>}<Read k="Reworked before" v={unit.reworked ? 'Yes, last chance' : 'No'} good={unit.reworked ? false : null} /></div>
    <Row><button className="btn !min-h-[56px]" onClick={() => { setScan(!scan); beep(d && !scan ? 'bad' : 'ok'); }}>{scan ? 'Surface view' : 'X-ray scan'}</button>{([['pass', '● Pass', '#15803d'], ['rework', '▲ Rework', '#b45309'], ['scrap', '■ Scrap', '#dc2626']] as const).map(([v, t, c]) => <button key={v} className="btn flex-1 !min-h-[56px] min-w-[96px]" style={{ background: c, borderColor: c, color: '#fff' }} onClick={() => pick(v)}>{t}</button>)}</Row></>;
}

const PLAY: Record<StationId, (p: Play) => ReactNode> = { lathe: Lathe, forge: Forge, cast: Cast, mill: Mill, weld: Weld, qc: Qc };
const TONE = { ok: ['#dcfce7', '#166534'], warn: ['#fef3c7', '#92400e'], bad: ['#fee2e2', '#b91c1c'], info: ['#e0f2fe', '#075985'] };

export default function Bench({ sim, id, clock, onSubmit, onNext, onClose, onAuto, ff }: { ff: boolean; sim: Sim; id: StationId; clock: string; onSubmit: (r: Result) => number; onNext: () => void; onClose: () => void; onAuto: () => void }) {
  const m = sim.st[id], live = sim.units.find(u => u.id === m.cur), [res, setRes] = useState<{ note: string; tone: keyof typeof TONE; sec: number } | null>(null), ref = useRef<HTMLDivElement>(null);
  const held = useRef<{ id: number; unit: Unit } | null>(null), Game = PLAY[id];
  // Keep showing the finished part until the player moves on.
  if (!res) held.current = m.phase === 'ready' && live && m.downLeft <= 0 ? { id: live.id * 2 + (live.reworked ? 1 : 0), unit: live } : null;
  const h = held.current, upstream = sim.units.some(u => PARTS[u.part].route.indexOf(id) > u.step);
  useEffect(() => { ref.current?.focus(); onNext(); const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const next = onItsWay(sim, id) && !sim.over;
  return <div className="absolute inset-0 z-20 grid place-items-center p-3 overflow-y-auto" style={{ background: 'rgba(120,160,95,.35)', backdropFilter: 'blur(5px)' }}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-label={`${STATIONS[id].name} workbench`} className="w-full max-w-[760px] rounded-2xl bg-white shadow-xl overflow-hidden" style={{ outline: 'none' }}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5"><button className="btn" onClick={onClose}>Back</button><h2 className="font-extrabold text-lg mr-auto flex items-center gap-2">{h && <PartIcon part={h.unit.part} />}{STATIONS[id].name}{h && <span className="font-semibold text-mute text-[15px]">{PARTS[h.unit.part].name}{PARTS[h.unit.part].grade && id === 'lathe' ? `, ${PARTS[h.unit.part].grade}` : ''}</span>}</h2>
        <span className="text-[14px] font-bold text-mute">{clock === 'pause' ? 'Clock paused' : clock === 'half' ? 'Clock at half speed' : 'Clock live'}, <span className="num">{m.q.length}</span> queued</span></div>
      {h ? <Game key={h.id} sim={sim} unit={h.unit} done={(r, note, tone) => { beep(tone === 'ok' ? 'ok' : tone === 'bad' ? 'bad' : 'hit'); setRes({ note, tone, sec: onSubmit(r) }); }} />
        : m.phase === 'setup' && live && m.downLeft <= 0 ? <Changeover id={id} p={1 - m.rem / m.total} prev={m.prev} next={live.part} left={m.rem} smed={sim.tools.smed} />
        : <div className="px-6 py-14 text-center bg-[#f4f6f9]"><p className="text-lg font-bold">{sim.over ? 'The shift has ended.' : m.downLeft > 0 ? `Broken down. ${Math.ceil(m.downLeft)} s to repair.` : m.phase === 'run' ? `Machine running, ${Math.ceil(m.rem)} s left.` : m.phase === 'dress' ? 'Fitting a new tool.' : m.phase === 'blocked' ? 'The finished pallet is blocked: the next bay is full.' : next ? 'A part is on its way.' : upstream ? 'Parts are waiting at an earlier hands-on bay.' : 'No parts here yet.'}</p>
          <p className="text-mute mt-1">{next ? (ff ? 'Fast-forwarding to it.' : 'The clock is running.') : upstream ? 'Go back and work that bay, or set it to Auto-Run.' : `Go back and release an order that uses ${STATIONS[id].name}.`}</p></div>}
      {res && <div role="status" className="flex flex-wrap items-center gap-3 px-4 py-3 font-bold" style={{ background: TONE[res.tone][0], color: TONE[res.tone][1] }}><span className="flex-1 basis-[240px]">{res.note}{res.sec > 0 && <span className="num font-medium"> +{Math.round(res.sec)} s on the clock.</span>}</span>{next && <button className="btn go" autoFocus onClick={() => { setRes(null); onNext(); }}>Next part</button>}<button className="btn" onClick={onClose}>Campus</button></div>}
      <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-[14px] text-mute"><span className="flex-1 basis-[260px]">{id === 'lathe' ? 'A CNC program' : 'Auto-Run'} is faster on repeat work, but changeovers take 4 s longer and it misses bad stock.</span><button className="btn" onClick={onAuto}>{id === 'lathe' ? 'Run on CNC' : 'Set to Auto-Run'}</button></div>
    </div></div>;
}
