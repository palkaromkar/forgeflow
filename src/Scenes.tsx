// Moving pictures of what each machine does. Used by the story, the machine guide and the first-use popups.
import { useEffect, useState } from 'react';
import { Box, Machine, PartIcon, PartShape, Truck, Worker, iso, pts } from './Art.tsx';
import { CastView, CoverView, ForgeView, LatheView, MillView, PressView, QcView, WeldView } from './Close.tsx';
import type { PartId, StationId } from './engine.ts';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Seconds since the picture appeared. Players who ask for less motion get one clear still. */
export function useClock(rest = 0) { const [t, set] = useState(rest); useEffect(() => { if (still()) return; let id = 0; const t0 = performance.now(), go = (n: number) => { set(Math.max(0, n - t0) / 1000); id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); }, []); return t; }
/** 0 before a, 1 after b, smooth between. */
const ramp = (p: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const LOOP = 6.5;
const MADE: Record<StationId, PartId> = { cast: 'flange', forge: 'bracket', lathe: 'bushing', mill: 'plate', weld: 'bracket', asm: 'gearbox', qc: 'shaft' };

/** One machine at work, start to finish, on a loop. */
export function MachineScene({ id, label }: { id: StationId; label: string }) {
  const t = useClock(LOOP * 0.5), p = (t % LOOP) / LOOP, done = id === 'qc' ? 0 : ramp(p, 0.84, 0.9), f = { label }, k = ramp(p, 0.12, 0.74), on = p > 0.12 && p < 0.74;
  const hit = (a: number) => ramp(p, a - 0.05, a) * (1 - ramp(p, a + 0.05, a + 0.16)), q = (p % 0.5) * 2, tilt = ramp(p, 0.1, 0.2) * (1 - ramp(p, 0.62, 0.7)), fill = Math.max(0, Math.min(1, (p - 0.2) / 0.42));
  const art = id === 'lathe' ? <LatheView {...f} r={0.25} cut={0.16} at={k} on={on} t={t} />
    : id === 'forge' ? <ForgeView {...f} t={t} heat={Math.min(1, p / 0.28) * (1 - ramp(p, 0.7, 1) * 0.5)} down={Math.max(hit(0.36), hit(0.58))} flat={ramp(p, 0.34, 0.37) * 0.5 + ramp(p, 0.56, 0.59) * 0.5} hit={Math.abs(p - 0.38) < 0.04 || Math.abs(p - 0.6) < 0.04} />
    : id === 'cast' ? <CastView {...f} tilt={tilt} fill={fill} flow={tilt > 0.7 && fill < 1 ? 0.55 : 0} cool={ramp(p, 0.66, 0.84)} />
    : id === 'mill' ? <MillView {...f} probe={null} path={Math.max(0, Math.min(1, (p - 0.14) / 0.58))} cutting={on} t={t} lift={0.3 * (1 - ramp(p, 0.04, 0.12)) + 0.3 * ramp(p, 0.74, 0.82)} />
    : id === 'weld' ? <WeldView {...f} t={t} at={k} gap={0.14 * (1 - ramp(p, 0, 0.1))} arc={on} bead={Array.from({ length: Math.round(k * 60) }, () => 0)} />
    : id === 'asm' ? (p < 0.44 ? <PressView {...f} down={ramp(p, 0.1, 0.36)} /> : <CoverView {...f} tight={[0, 2, 1, 3].slice(0, Math.floor((p - 0.46) / 0.08))} next={-1} line={false} onBolt={() => {}} />)
    : <QcView {...f} part="shaft" ok={p < 0.5} inn={ramp(q, 0, 0.2)} touch={ramp(q, 0.24, 0.38) * (1 - ramp(q, 0.56, 0.68))} seen={q > 0.42 && q < 0.9} out={ramp(q, 0.72, 0.95)} />;
  return <div className="relative w-full h-full">{art}{done > 0 && <svg viewBox="0 0 320 184" className="absolute inset-0 w-full h-full" aria-hidden="true"><g transform={`translate(160 92) scale(${done})`}><circle r="56" fill="#fff" stroke="#1d6fe2" strokeWidth="4" /><g transform="translate(0 6) scale(2.4)"><PartShape part={MADE[id]} /></g></g></svg>}</div>;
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
  const t = useClock(4.2), p = (t % 8.5) / 8.5, n = Math.min(4, Math.floor(p * 7.5)), step = (p * 7.5) % 1, money = -40 + n * 35, away = p > 0.6, k = ramp(step, 0.15, 0.95), from = iso(0.62, -1.9, 0.3), into = iso(0.62, 0.3, 0.8);
  const strip = (x0: number, x1: number, y0: number, y1: number, fill: string) => <polygon points={pts([x0, y0], [x1, y0], [x1, y1], [x0, y1])} fill={fill} />;
  return <div className="relative w-full h-full"><svg viewBox="0 0 320 184" className="block w-full h-full" role="img" style={{ overflow: 'visible' }} aria-label="Parts loading onto the truck while profit rises"><rect x="-600" y="-600" width="1520" height="1400" fill="#a7d489" />
    <g transform="translate(184 122) scale(.74)">{strip(-0.55, 1.95, -0.6, 24, '#5d6b79')}{Array.from({ length: 16 }, (_, i) => <g key={i}>{strip(-0.42, -0.34, i * 1.5, i * 1.5 + 0.8, '#fff')}</g>)}{strip(-9, 14, -12, -0.6, '#ddd8cd')}{strip(-9, 14, -0.72, -0.6, '#eab308')}
      <Box x={0.1} y={-2.4} w={1.05} d={1.05} h={0.14} c="#b98a52" />{[[0.38, -2.1], [0.88, -2.1], [0.38, -1.62], [0.88, -1.62]].slice(Math.min(4, n + (k > 0 && n < 4 ? 1 : 0))).map(([x, y]) => { const [m, o] = iso(x, y, 0.22); return <g key={`${x}${y}`} transform={`translate(${m} ${o})`}><PartShape part="bushing" /></g>; })}
      {n < 4 && k > 0 && <g transform={`translate(${mix(from[0], into[0], k)} ${mix(from[1], into[1], k) - Math.sin(k * Math.PI) * 34}) scale(1.2)`}><PartShape part="bushing" /></g>}<Truck away={away} dock={[-1.9, 1.6]} /></g>
    <g transform="translate(20 2)"><rect width="280" height="46" rx="12" fill="#fff" /><text x="14" y="20" fontSize="13" fontWeight="700" fill="#4a5a70">Shipped</text><text x="14" y="38" fontSize="17" fontWeight="800" fill="#182230">{n}/4</text><text x="90" y="20" fontSize="13" fontWeight="700" fill="#4a5a70">Profit</text><text x="90" y="38" fontSize="17" fontWeight="800" fill={money > 0 ? '#15803d' : '#b45309'}>{money < 0 ? '−' : ''}${Math.abs(money)}</text><rect x="150" y="20" width="116" height="10" rx="5" fill="#e2e8f0" /><rect x="150" y="20" width={Math.max(4, (n / 4) * 116)} height="10" rx="5" fill={money > 0 ? '#22c55e' : '#f59e0b'} /></g></svg></div>;
}

/** What a part looks like when it arrives at a machine. */
export function RawIcon({ id, part, size = 34 }: { id: StationId; part: PartId; size?: number }) {
  if (id === 'asm') return <span className="flex -space-x-2"><PartIcon part="housing" size={size} /><PartIcon part="shaft" size={size} /></span>;
  const art = id === 'forge' ? <path d="M-12 -4l9 -5 15 7v8l-9 5 -15 -7z" fill="#f97316" stroke="#9a3412" /> : id === 'cast' ? <><path d="M-12 -10h24l-4 17h-16z" fill="#64748b" /><path d="M-11 -8h22l-1 5h-20z" fill="#ff9a2e" /></> : id === 'weld' ? <><path d="M-13 -2l12 6 14 -7 -12 -6z" fill="#b8c4d2" stroke="#64748b" /><path d="M-13 -8v-10l11 -4v11z" fill="#93a2b6" stroke="#64748b" /></>
    : id === 'mill' ? <><path d="M-14 -7l14 7 14 -7 -14 -7z" fill="#cbd5e1" /><path d="M-14 -7l14 7v10l-14 -7z" fill="#94a3b8" /><path d="M0 0l14 -7v10l-14 7z" fill="#64748b" /></> : <><path d="M-10 -10v14a10 5 0 0 0 20 0v-14z" fill="#94a3b8" /><ellipse cy="-10" rx="10" ry="5" fill="#cbd5e1" /></>;
  return <svg width={size} height={size} viewBox="-17 -22 34 34" aria-hidden="true">{art}</svg>;
}
/** A still picture of the machine as it stands on the shop floor. */
export const MachineIcon = ({ id }: { id: StationId }) => <svg viewBox="-84 -112 220 210" width="68" height="64" aria-hidden="true" className="shrink-0"><Machine id={id} x={0} y={0} phase="idle" /></svg>;
