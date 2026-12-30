// Moving pictures of what each machine does. Used by the story, the machine guide and the first-use popups.
import { useEffect, useState } from 'react';
import { Machine, PartIcon, PartShape, Worker, iso, pts } from './Art.tsx';
import type { PartId, StationId } from './engine.ts';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Seconds since the picture appeared. Players who ask for less motion get one clear still. */
export function useClock(rest = 0) { const [t, set] = useState(rest); useEffect(() => { if (still()) return; let id = 0; const t0 = performance.now(), go = (n: number) => { set(Math.max(0, n - t0) / 1000); id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); }, []); return t; }
/** 0 before a, 1 after b, smooth between. */
const ramp = (p: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const Sparks = ({ x, y, t, c = '#f59e0b', dir = 1 }: { x: number; y: number; t: number; c?: string; dir?: number }) => <g>{[0, 1, 2, 3, 4, 5].map(i => { const k = (t * 2.4 + i / 6) % 1, a = -0.5 - i * 0.28; return <circle key={i} cx={x + dir * Math.cos(a) * k * 38} cy={y + Math.sin(a) * k * 34 + k * k * 40} r={2.6 * (1 - k) + 0.6} fill={c} opacity={1 - k} />; })}</g>;

const LOOP = 6.5;
const MADE: Record<StationId, PartId> = { cast: 'flange', forge: 'bracket', lathe: 'bushing', mill: 'plate', weld: 'valve', asm: 'gearbox', qc: 'shaft' };

function Lathe({ p, t }: { p: number; t: number }) {
  const k = ramp(p, 0.12, 0.72), x = mix(252, 128, k), on = p > 0.12 && p < 0.72, line = (y: number, h: number, a: number, w: number) => [0, 1, 2].map(i => <rect key={i} x={a} y={y + ((t * 150 + (i * h) / 3) % h)} width={w} height="4" fill="#fff" opacity=".38" />);
  return <><rect x="20" y="150" width="280" height="16" rx="4" fill="#0e7490" /><rect x="20" y="38" width="66" height="114" rx="8" fill="#0891b2" /><rect x="30" y="50" width="46" height="22" rx="4" fill="#cffafe" /><rect x="86" y="58" width="26" height="76" rx="4" fill="#475569" />{line(58, 72, 86, 26)}
    <rect x="112" y="72" width={Math.max(0, x - 112)} height="48" fill="#94a3b8" /><rect x={x} y="82" width={Math.max(0, 252 - x)} height="28" fill="#dbe4ee" />{line(72, 44, 112, Math.max(0, x - 112))}{line(82, 24, x, Math.max(0, 252 - x))}
    <path d={`M${x} ${112}l9 14h-9z`} fill="#facc15" /><rect x={x} y="126" width="30" height="13" rx="2" fill="#334155" /><rect x={x + 6} y="139" width="18" height="13" fill="#64748b" />{on && <Sparks x={x} y={114} t={t} dir={-1} />}</>;
}
function Forge({ p, t }: { p: number; t: number }) {
  const hit = (a: number) => ramp(p, a - 0.05, a) * (1 - ramp(p, a + 0.05, a + 0.16)), down = Math.max(hit(0.36), hit(0.58)), flat = ramp(p, 0.34, 0.37) * 0.5 + ramp(p, 0.56, 0.59) * 0.5, heat = Math.min(1, p / 0.3) * (1 - ramp(p, 0.72, 1) * 0.6), h = mix(44, 20, flat), w = mix(46, 92, flat);
  return <><rect x="70" y="158" width="180" height="14" rx="3" fill="#475569" /><rect x="84" y="24" width="18" height="136" fill="#c6d0dc" /><rect x="218" y="24" width="18" height="136" fill="#c6d0dc" /><rect x="74" y="14" width="172" height="24" rx="5" fill="#ea8a4e" /><g transform={`translate(0 ${down * mix(48, 66, flat)})`}><rect x="148" y="20" width="24" height="32" fill="#94a3b8" /><rect x="118" y="48" width="84" height="20" rx="3" fill="#334155" /></g>
    <rect x="112" y="146" width="96" height="14" rx="3" fill="#334155" /><ellipse cx="160" cy="138" rx={w * 0.85} ry="26" fill="#ea580c" opacity={heat * 0.25} /><rect x={160 - w / 2} y={146 - h} width={w} height={h} rx="6" fill={`rgb(${mix(110, 255, heat)},${mix(110, 140, heat)},${mix(120, 50, heat)})`} />{(hit(0.36) > 0.8 || hit(0.58) > 0.8) && <><Sparks x={204} y={138} t={t} /><Sparks x={116} y={138} t={t} dir={-1} /></>}</>;
}
function Cast({ p }: { p: number }) {
  const tilt = ramp(p, 0.08, 0.2) * (1 - ramp(p, 0.55, 0.64)), fill = ramp(p, 0.18, 0.58), open = ramp(p, 0.72, 0.86), cool = ramp(p, 0.62, 0.78), metal = `rgb(${mix(255, 203, cool)},${mix(152, 213, cool)},${mix(40, 225, cool)})`;
  return <><rect x="40" y="168" width="240" height="8" rx="3" fill="#94a3b8" /><g transform={`translate(${-open * 52} 0)`}><path d="M88 92h62v14h-30v44h40v18h-72z" fill="#c9a26d" stroke="#8f7750" strokeWidth="2" /></g><g transform={`translate(${open * 52} 0)`}><path d="M232 92h-62v14h30v44h-40v18h72z" fill="#c9a26d" stroke="#8f7750" strokeWidth="2" /></g>
    <clipPath id="sc-m"><path d="M150 92h20v14h30v44h-80v-44h30z" /></clipPath>{open < 0.05 && <path d="M150 92h20v14h30v44h-80v-44h30z" fill="#5f4a30" />}<rect x="118" y={150 - 58 * fill} width="84" height="60" fill={metal} clipPath="url(#sc-m)" />
    {tilt > 0.6 && fill < 0.99 && <rect x="155" y="40" width="9" height={110 - 50 * fill} rx="4" fill="#ff9a2e" />}<g opacity={1 - ramp(p, 0.64, 0.7)} transform={`translate(112 62) rotate(${tilt * 40} 44 -14) translate(42 -26) scale(.72) translate(-42 26)`}><path d="M-34 -26h76l-10 46h-54z" fill="#64748b" /><path d="M-31 -20h70l-3 9h-64z" fill="#ff9a2e" /></g></>;
}
function Mill({ p, t }: { p: number; t: number }) {
  const inn = ramp(p, 0.1, 0.22), go = ramp(p, 0.24, 0.68), out = ramp(p, 0.7, 0.8), x = mix(122, 198, go), y = mix(34, 74, inn * (1 - out)), cutting = p > 0.18 && p < 0.7;
  return <><rect x="40" y="156" width="240" height="16" rx="4" fill="#64748b" /><rect x="70" y="92" width="26" height="66" rx="3" fill="#94a3b8" /><rect x="224" y="92" width="26" height="66" rx="3" fill="#94a3b8" /><path d={`M96 84H${108}V${84 + 30 * inn}H${inn > 0 ? x + 14 : 108}V84H224V156H96z`} fill="#0f766e" /><path d={`M96 84h12M${inn > 0 ? x + 14 : 108} 84H224`} stroke="#5eead4" strokeWidth="4" />
    <rect x={x - 34} y={y - 52} width="68" height="38" rx="6" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" /><rect x={x - 18} y={y - 14} width="36" height="14" fill="#64748b" /><rect x={x - 13} y={y} width="26" height="40" rx="2" fill="#cbd5e1" /><g clipPath="url(#sc-c)" transform={`translate(${x - 13} ${y})`}>{[-1, 0, 1, 2].map(i => <path key={i} d={`M0 ${i * 14 + ((t * 70) % 14)}l26 -10v5l-26 10z`} fill="#475569" />)}</g><clipPath id="sc-c"><rect width="26" height="40" /></clipPath>{cutting && <Sparks x={x + 12} y={88} t={t} c="#0891b2" />}</>;
}
function Weld({ p, t }: { p: number; t: number }) {
  const near = ramp(p, 0, 0.12), k = ramp(p, 0.16, 0.74), x = mix(74, 246, k), on = p > 0.16 && p < 0.74, gap = (1 - near) * 22;
  return <><rect x="30" y="158" width="260" height="10" rx="3" fill="#94a3b8" /><path d={`M60 ${98 - gap}h200l20 -44h-200z`} fill="#b8c4d2" stroke="#7b8aa0" /><path d={`M60 ${102 + gap * 0.6}h200v46h-200z`} fill="#93a2b6" stroke="#7b8aa0" />{Array.from({ length: Math.round(k * 24) }, (_, i) => <ellipse key={i} cx={70 + i * 7.7} cy="100" rx="6" ry="7" fill="#64748b" stroke="#475569" />)}
    {on && <><g className="arc"><circle cx={x} cy="100" r="22" fill="#a78bfa" opacity=".5" /><circle cx={x} cy="100" r="8" fill="#fff" /></g><Sparks x={x} y={98} t={t} dir={-1} /></>}<g opacity={near} transform={`translate(${on ? x : p >= 0.74 ? 246 : 74} ${on ? 100 : 86})`}><path d="M3 -7l22 -34 13 9 -25 33z" fill="#334155" /><path d="M32 -36q26 -28 70 -30" stroke="#7c3aed" strokeWidth="8" fill="none" /></g></>;
}
function Asm({ p }: { p: number }) {
  const a = ramp(p, 0.06, 0.3), b = ramp(p, 0.34, 0.52), turn = ramp(p, 0.54, 0.76);
  return <><rect x="50" y="160" width="220" height="12" rx="3" fill="#94a3b8" /><g transform={`translate(0 ${(1 - a) * -78})`} opacity={Math.min(1, a * 5)}><rect x="152" y="54" width="16" height="96" rx="3" fill="#aab6c2" /><rect x="132" y="94" width="56" height="34" rx="4" fill="#db2777" />{[138, 148, 158, 168, 178].map(x => <path key={x} d={`M${x} 95v32`} stroke="#831843" strokeWidth="2" />)}<rect x="142" y="80" width="36" height="12" rx="2" fill="#e2e8f0" stroke="#475569" /></g>
    <path d="M104 92h16v52h80v-52h16v68h-112z" fill="#a16207" /><path d="M92 146h12v14h-12zM216 146h12v14h-12z" fill="#854d0e" /><g transform={`translate(0 ${(1 - b) * -70})`} opacity={Math.min(1, b * 5)}><path d="M98 78h54v14h-54zM168 78h54v14h-54z" fill="#4338ca" /><rect x="150" y="70" width="20" height="8" fill="#6366f1" /></g>
    {b > 0.95 && [112, 208].map(x => <g key={x} transform={`translate(${x} ${mix(56, 76, turn)})`}><rect x="-3" y="0" width="6" height="14" fill="#94a3b8" /><rect x="-8" y="-6" width="16" height="9" rx="2" fill={turn > 0.97 ? '#15803d' : '#f59e0b'} /><path d={`M${Math.cos(turn * 18) * 6} -6v9`} stroke="#fff" strokeWidth="2.5" /></g>)}</>;
}
function Qc({ p }: { p: number }) {
  // A good part, then a bad one.
  const bad = p >= 0.5, q = (p % 0.5) * 2, inn = ramp(q, 0, 0.2), grip = ramp(q, 0.25, 0.4) * (1 - ramp(q, 0.7, 0.8)), out = ramp(q, 0.8, 1), x = mix(-30, 160, inn) + (bad ? 0 : out * 190), y = 118 + (bad ? out * 70 : 0), w = bad ? 24 : 34;
  return <><rect x="0" y="142" width="320" height="12" fill="#475569" />{Array.from({ length: 13 }, (_, i) => <circle key={i} cx={8 + i * 25} cy="160" r="7" fill="#94a3b8" />)}<g transform={`translate(${x} ${y}) scale(${bad ? 1.5 : 1.9})`} opacity={bad ? 1 - out : 1}><PartShape part="shaft" /></g>
    <g fill="#e2e8f0" stroke="#475569" strokeWidth="2"><rect x="84" y="28" width="152" height="18" rx="4" /><rect x={mix(96, 160 - w - 14, grip)} y="46" width="14" height="78" rx="2" /><rect x={mix(210, 160 + w, grip)} y="46" width="14" height="78" rx="2" /></g>
    {q > 0.42 && q < 0.95 && <g transform="translate(160 37)"><circle r="21" fill={bad ? '#dc2626' : '#15803d'} stroke="#fff" strokeWidth="3" /><path d={bad ? 'M-7 -7l14 14M7 -7l-14 14' : 'M-9 0l6 7 12 -13'} fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /></g>}</>;
}
const SCENE: Record<StationId, (x: { p: number; t: number }) => React.ReactNode> = { lathe: Lathe, forge: Forge, cast: Cast, mill: Mill, weld: Weld, asm: Asm, qc: Qc };

/** One machine at work, start to finish, on a loop. */
export function MachineScene({ id, label }: { id: StationId; label: string }) {
  const t = useClock(LOOP * 0.6), p = (t % LOOP) / LOOP, Art = SCENE[id], done = id === 'qc' ? 0 : ramp(p, 0.82, 0.88);
  return <svg viewBox="0 0 320 184" className="block w-full h-full" style={{ overflow: 'visible' }} role="img" aria-label={label}><rect x="-600" y="-600" width="1520" height="750" fill="#e6eef7" /><rect x="-600" y="150" width="1520" height="700" fill="#d3deea" /><Art p={p} t={t} />
    {done > 0 && <g transform={`translate(160 88) scale(${done})`}><circle r="56" fill="#fff" stroke="#1d6fe2" strokeWidth="4" /><g transform="translate(0 6) scale(2.4)"><PartShape part={MADE[id]} /></g></g>}</svg>;
}

/** A row of working machines with the player's own marked, as on the shop floor. */
export function JobScene() {
  const t = useClock(1), call = t % 5 > 1.4, spots: [StationId, number, number][] = [['mill', 0, 0], ['lathe', 0, 3.3], ['weld', 3.4, 0]], Pad = ({ x, y }: { x: number; y: number }) => <polygon className={call ? 'glow' : ''} points={pts([x - 0.35, y - 0.1], [x + 2.7, y - 0.1], [x + 2.7, y + 2.5], [x - 0.35, y + 2.5])} fill="#1d6fe2" fillOpacity={call ? 0.3 : 0.12} stroke="#1d6fe2" strokeWidth={call ? 7 : 3} strokeLinejoin="round" />, [a, b] = iso(1.1, 4.2, 2.2);
  return <svg viewBox="-260 -90 540 372" className="block w-full h-full" role="img" aria-label="Three machines working. Yours is marked in blue."><Pad x={0} y={3.3} />
    {spots.map(([id, x, y]) => <g key={id}><Machine id={id} x={x} y={y} phase={id === 'lathe' ? (call ? 'ready' : 'run') : 'run'} /></g>)}<Worker x={-0.4} y={5} c="#1d6fe2" />
    {call && <g className="hop"><path d="M-9 -26h18v26h13L0 28 -22 0h13z" transform={`translate(${a} ${b - 40})`} fill="#1d6fe2" stroke="#fff" strokeWidth="4" strokeLinejoin="round" /></g>}</svg>;
}
/** Parts go on the truck, and the profit climbs from below zero. */
export function GoalScene() {
  const t = useClock(5.2), p = (t % 7) / 7, n = Math.min(4, Math.floor(p * 6)), step = (p * 6) % 1, money = -40 + n * 35, away = p > 0.8;
  return <div className="relative w-full h-full"><svg viewBox="0 0 320 184" className="block w-full h-full" role="img" style={{ overflow: 'visible' }} aria-label="Parts loading onto the truck while profit rises"><rect x="-600" y="-600" width="1520" height="750" fill="#e6eef7" /><rect x="-600" y="184" width="1520" height="700" fill="#a7d489" /><rect x="-600" y="150" width="1520" height="34" fill="#64748b" /><path d="M-600 167h1520" stroke="#fff" strokeWidth="3" strokeDasharray="18 14" />
    <g transform={`translate(${away ? ((p - 0.8) / 0.2) ** 2 * 260 : 0} 0)`}><rect x="150" y="86" width="96" height="62" rx="5" fill="#1d6fe2" /><path d="M246 104h26l16 20v24h-42z" fill="#facc15" /><path d="M254 110h15l11 14h-26z" fill="#cffafe" />{[172, 222, 268].map(x => <g key={x}><circle cx={x} cy="150" r="13" fill="#182230" /><circle cx={x} cy="150" r="5" fill="#cbd5e1" /></g>)}{Array.from({ length: n }, (_, i) => <g key={i} transform={`translate(${170 + (i % 2) * 52} ${113 + Math.floor(i / 2) * 26}) scale(.85)`}><circle r="13" cy="-3" fill="#fff" /><g transform="scale(.7)"><PartShape part="bushing" /></g></g>)}</g>
    {n < 4 && p < 0.68 && <g transform={`translate(${mix(20, 160, ramp(step, 0, 1))} ${132 - Math.sin(step * Math.PI) * 44}) scale(1.3)`}><PartShape part="bushing" /></g>}
    <g transform="translate(20 18)"><rect width="280" height="46" rx="12" fill="#fff" /><text x="14" y="20" fontSize="13" fontWeight="700" fill="#4a5a70">Shipped</text><text x="14" y="38" fontSize="17" fontWeight="800" fill="#182230">{n}/4</text><text x="90" y="20" fontSize="13" fontWeight="700" fill="#4a5a70">Profit</text><text x="90" y="38" fontSize="17" fontWeight="800" fill={money > 0 ? '#15803d' : '#b45309'}>{money < 0 ? '−' : ''}${Math.abs(money)}</text><rect x="150" y="20" width="116" height="10" rx="5" fill="#e2e8f0" /><rect x="150" y="20" width={Math.max(4, (n / 4) * 116)} height="10" rx="5" fill={money > 0 ? '#22c55e' : '#f59e0b'} /></g></svg></div>;
}

/** What a part looks like when it arrives at a machine. */
export function RawIcon({ id, part, size = 34 }: { id: StationId; part: PartId; size?: number }) {
  if (id === 'asm') return <span className="flex -space-x-2"><PartIcon part="housing" size={size} /><PartIcon part="shaft" size={size} /></span>;
  const art = id === 'forge' ? <path d="M-12 -4l9 -5 15 7v8l-9 5 -15 -7z" fill="#f97316" stroke="#9a3412" /> : id === 'cast' ? <><path d="M-12 -10h24l-4 17h-16z" fill="#64748b" /><path d="M-11 -8h22l-1 5h-20z" fill="#ff9a2e" /></> : id === 'weld' ? <><path d="M-13 -2l12 6 14 -7 -12 -6z" fill="#b8c4d2" stroke="#64748b" /><path d="M-13 -8v-10l11 -4v11z" fill="#93a2b6" stroke="#64748b" /></>
    : id === 'mill' ? <><path d="M-14 -7l14 7 14 -7 -14 -7z" fill="#cbd5e1" /><path d="M-14 -7l14 7v10l-14 -7z" fill="#94a3b8" /><path d="M0 0l14 -7v10l-14 7z" fill="#64748b" /></> : <><path d="M-10 -10v14a10 5 0 0 0 20 0v-14z" fill="#94a3b8" /><ellipse cy="-10" rx="10" ry="5" fill="#cbd5e1" /></>;
  return <svg width={size} height={size} viewBox="-17 -22 34 34" aria-hidden="true">{art}</svg>;
}
