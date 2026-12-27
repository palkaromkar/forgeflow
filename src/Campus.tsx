import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { IDS, STATIONS, CONTRACTS, TIMES, load, type PartId, type Sim, type StationId } from './engine.ts';

const U = 46;
export const iso = (x: number, y: number, z = 0): [number, number] => [(x - y) * U, (x + y) * U * 0.5 - z * U * 0.9];
const pts = (...p: [number, number, number?][]) => p.map(a => iso(a[0], a[1], a[2] ?? 0).map(n => n.toFixed(1)).join(',')).join(' ');
export const AT: Record<StationId, [number, number]> = { cast: [3.3, 0.5], forge: [3.3, 5], lathe: [7.1, 2.5], weld: [9.7, 5.3], qc: [11.4, 1.7] };
const RAW: [number, number] = [0.5, 3], DOCK: [number, number] = [14.4, 3.2];
export const PART_COLOUR: Record<PartId, string> = { bushing: '#0891b2', shaft: '#64748b', bracket: '#7c3aed', flange: '#ea580c', valve: '#1d6fe2' };

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('');
}
/** An isometric box. Light comes from the upper left, so the right face is darkest. */
function Box({ x, y, z = 0, w, d, h, c }: { x: number; y: number; z?: number; w: number; d: number; h: number; c: string }) {
  return <g>
    <polygon points={pts([x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h])} fill={shade(c, 0.9)} />
    <polygon points={pts([x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h])} fill={shade(c, 0.74)} />
    <polygon points={pts([x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h])} fill={shade(c, 1.07)} />
  </g>;
}
const Flat = ({ x, y, w, d, ...p }: { x: number; y: number; w: number; d: number } & Omit<React.SVGProps<SVGPolygonElement>, 'x' | 'y' | 'd'>) => <polygon points={pts([x, y], [x + w, y], [x + w, y + d], [x, y + d])} {...(p as any)} />;
const Shadow = ({ x, y, w, d }: { x: number; y: number; w: number; d: number }) => <Flat x={x + 0.12} y={y + 0.12} w={w + 0.25} d={d + 0.12} fill="#182230" opacity=".13" />;

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const [a, b] = iso(x, y);
  return <g transform={`translate(${a} ${b}) scale(${s})`}>
    <ellipse cx="12" cy="3" rx="30" ry="12" fill="#4f7f3a" opacity=".35" /><rect x="-4" y="-22" width="8" height="24" rx="3" fill="#8a5a3c" />
    <g className="sway"><circle cy="-46" r="27" fill="#5f9f4a" /><circle cx="-13" cy="-34" r="18" fill="#5f9f4a" /><circle cx="14" cy="-33" r="18" fill="#4e8a3c" /><circle cx="-7" cy="-54" r="17" fill="#7dba62" /></g>
  </g>;
}
function Worker({ x, y, c, hat = '#facc15' }: { x: number; y: number; c: string; hat?: string }) {
  const [a, b] = iso(x, y);
  return <g transform={`translate(${a} ${b})`}><ellipse cy="1" rx="11" ry="5" fill="#182230" opacity=".18" /><rect x="-6" y="-14" width="5" height="14" rx="2" fill="#334155" /><rect x="1" y="-14" width="5" height="14" rx="2" fill="#334155" />
    <rect x="-8" y="-31" width="16" height="19" rx="6" fill={c} /><rect x="-8" y="-24" width="16" height="3" fill="#fef08a" /><circle cy="-37" r="6.5" fill="#d9a066" /><path d="M-8 -38a8 8 0 0 1 16 0z" fill={hat} /><rect x="-10" y="-39" width="20" height="2.6" rx="1.3" fill={hat} /></g>;
}

export function PartIcon({ part, size = 28 }: { part: PartId; size?: number }) {
  return <svg width={size} height={size} viewBox="-16 -20 32 32" aria-hidden="true"><PartShape part={part} /></svg>;
}
function PartShape({ part }: { part: PartId }) {
  const c = PART_COLOUR[part], d = shade(c, 0.72), l = shade(c, 1.3);
  if (part === 'bushing') return <g><path d="M-10 -8v10a10 5 0 0 0 20 0v-10z" fill={c} /><ellipse cy="-8" rx="10" ry="5" fill={l} /><ellipse cy="-8" rx="5" ry="2.4" fill="#182230" /></g>;
  if (part === 'shaft') return <g><path d="M-14 -3l20 -10 5 5 -20 11z" fill={c} /><ellipse cx="8" cy="-10" rx="4" ry="5" fill={l} /><path d="M-7 -10l7 -4 5 9 -7 4z" fill={d} /></g>;
  if (part === 'bracket') return <g><path d="M-13 -2l12 6 14 -7 -12 -6z" fill={l} /><path d="M-13 -2l12 6v5l-12 -6z" fill={c} /><path d="M-1 4l14 -7v5l-14 7z" fill={d} /><path d="M-13 -2v-13l12 -6v13z" fill={c} /><circle cx="-7" cy="-10" r="2.4" fill="#fff" /></g>;
  if (part === 'flange') return <g><path d="M-14 0v4a14 7 0 0 0 28 0v-4z" fill={d} /><ellipse rx="14" ry="7" fill={c} /><path d="M-7 -10v9a7 3.5 0 0 0 14 0v-9z" fill={c} /><ellipse cy="-10" rx="7" ry="3.5" fill={l} /><ellipse cy="-10" rx="3.5" ry="1.7" fill="#182230" /></g>;
  return <g><path d="M-9 -7v12l9 5 9 -5v-12z" fill={c} /><path d="M0 -2v12l9 -5v-12z" fill={d} /><path d="M-9 -7l9 -5 9 5 -9 5z" fill={l} /><rect x="-2" y="-17" width="4" height="9" fill="#475569" /><ellipse cy="-17" rx="8" ry="3.4" fill="none" stroke="#dc2626" strokeWidth="2.6" /></g>;
}

const TREES: [number, number, number][] = [[-1.6, 1, 1], [-2.4, 4.6, 1.15], [-1.5, 8.4, 0.95], [2, -1.6, 1], [6.4, -2, 1.2], [10.4, -1.5, 0.95], [13.6, -2.4, 1.1], [3, 10.2, 1.1], [7.6, 10.4, 0.95], [11.6, 10.2, 1.15], [19.9, 1.5, 1], [20.4, 6.4, 1.1], [-4.8, 7.4, 1], [-3.8, -0.4, 1.1], [19.6, -3.4, 1]];

const Ground = memo(() => <g>
  <Flat x={-9} y={-9} w={34} d={27} fill="#a7d489" /><Flat x={-3.2} y={-3.4} w={6} d={3} fill="#b4dd98" /><Flat x={5} y={9.3} w={7} d={2.4} fill="#97c978" />
  <Flat x={16} y={-12} w={2.7} d={34} fill="#7e8b9b" />{Array.from({ length: 17 }, (_, i) => <Flat key={i} x={17.3} y={-11 + i * 2} w={0.09} d={1} fill="#fff" opacity=".85" />)}
  {Array.from({ length: 5 }, (_, i) => <Flat key={i} x={16.2 + i * 0.5} y={8.9} w={0.28} d={1.2} fill="#fff" />)}
  <Flat x={-0.35} y={-0.35} w={15.2} d={9} fill="#d8d2c6" /><Flat x={0} y={0} w={14.5} d={8.3} fill="#f2efe9" />
  {Array.from({ length: 6 }, (_, i) => <polyline key={i} points={pts([2.4 * (i + 1), 0], [2.4 * (i + 1), 8.3])} stroke="#e3ddd2" strokeWidth="1.5" />)}<polyline points={pts([0, 4.4], [14.5, 4.4])} stroke="#e3ddd2" strokeWidth="1.5" />
  <Box x={-0.2} y={-0.2} w={14.7} d={0.2} h={1.25} c="#dce3ec" /><Box x={-0.2} y={0} w={0.2} d={8.3} h={1.25} c="#e8edf3" />
  {Array.from({ length: 8 }, (_, i) => <polygon key={i} points={pts([0.8 + i * 1.75, 0, 0.4], [1.9 + i * 1.75, 0, 0.4], [1.9 + i * 1.75, 0, 1], [0.8 + i * 1.75, 0, 1])} fill="#a5d8ee" stroke="#fff" strokeWidth="2" />)}
  <Flat x={14.5} y={2.4} w={1.5} d={2.6} fill="#c9c2b4" />{Array.from({ length: 5 }, (_, i) => <Flat key={i} x={14.55} y={2.5 + i * 0.5} w={1.4} d={0.2} fill="#facc15" />)}
</g>);

function Zone({ x, y, w = 2.5 }: { x: number; y: number; w?: number }) { return <Flat x={x} y={y} w={w} d={0.72} fill="#facc15" fillOpacity=".18" stroke="#eab308" strokeWidth="3" />; }

function Machine({ id, phase }: { id: StationId; phase: string }) {
  const [x, y] = AT[id], on = phase === 'run', steel = '#c6d0dc';
  const P = (a: number, b: number, z = 0) => iso(x + a, y + b, z);
  let body: ReactNode;
  if (id === 'cast') { const [a, b] = P(0.65, 1.2, 0.55), [l, k] = P(1.85, 0.75, 1.25), [m, n] = P(0.6, 0.4, 2.4); body = <>
    <Box x={x} y={y} w={1.25} d={1.2} h={1.5} c="#c2694a" /><Box x={x + 0.35} y={y + 0.15} z={1.5} w={0.5} d={0.5} h={0.8} c="#94a3b8" />
    <ellipse cx={a} cy={b} rx="17" ry="15" fill="#5b2a1c" /><ellipse cx={a} cy={b} rx="13" ry="11" fill={on ? '#ffb020' : '#ea580c'} className={on ? 'arc' : ''} />
    <Box x={x + 1.45} y={y + 0.35} w={0.9} d={0.8} h={0.45} c="#a8957a" /><g transform={`translate(${l} ${k}) rotate(${on ? 24 : 0})`}><path d="M-15 -10h30l-5 21h-20z" fill="#64748b" /><ellipse cy="-10" rx="15" ry="5" fill="#ff9a2e" /></g>
    {on && <rect x={l + 8} y={k + 2} width="4" height="24" rx="2" fill="#ffb020" />}{[0, 0.8, 1.6].map(d => <circle key={d} className="puff" style={{ animationDelay: `-${d}s` }} cx={m} cy={n} r="9" fill="#fff" />)}</>; }
  else if (id === 'forge') { const [a, b] = P(1.15, 0.75, 1.0); body = <>
    <Box x={x + 0.2} y={y + 0.1} w={1.9} d={1.25} h={0.5} c="#8494a8" /><Box x={x + 0.25} y={y + 0.2} z={0.5} w={0.35} d={0.6} h={1.7} c={steel} />
    <g className={on ? 'ram' : ''}><Box x={x + 0.85} y={y + 0.4} z={1.3} w={0.6} d={0.6} h={0.75} c="#64748b" /></g>
    <Box x={x + 1.7} y={y + 0.2} z={0.5} w={0.35} d={0.6} h={1.7} c={steel} /><Box x={x + 0.2} y={y + 0.15} z={2.1} w={1.9} d={0.75} h={0.45} c="#ea8a4e" />
    {on && <ellipse cx={a} cy={b + 14} rx="17" ry="8" fill="#ff8a1f" className="arc" />}</>; }
  else if (id === 'lathe') { const [a, b] = P(0.98, 0.95, 1.05), [e, f] = P(1.85, 0.95, 1.05); body = <>
    <Box x={x} y={y + 0.3} w={2.6} d={0.95} h={0.6} c="#0e8aa8" /><Box x={x + 0.05} y={y + 0.35} z={0.6} w={0.8} d={0.8} h={0.95} c="#dce3ec" /><Box x={x + 2.05} y={y + 0.45} z={0.6} w={0.45} d={0.6} h={0.6} c="#dce3ec" />
    <line x1={a} y1={b} x2={e} y2={f} stroke="#94a3b8" strokeWidth="15" strokeLinecap="round" /><line x1={a} y1={b - 3} x2={e} y2={f - 3} stroke="#fff" strokeWidth="3" strokeDasharray="7 6" opacity={on ? 0.9 : 0.35}>{on && <animate attributeName="stroke-dashoffset" from="0" to="13" dur=".25s" repeatCount="indefinite" />}</line>
    <circle cx={a} cy={b} r="13" fill="#475569" /><circle cx={a} cy={b} r="5" fill="#cbd5e1" />{on && <path className="arc" d={`M${(a + e) / 2} ${(b + f) / 2 + 8}q8 4 6 13m-14 -11q3 6 -2 12`} stroke="#f59e0b" strokeWidth="2.5" fill="none" />}</>; }
  else if (id === 'weld') { const [a, b] = P(1.15, 0.85, 0.72); body = <>
    <Box x={x + 0.1} y={y} w={2.2} d={0.12} h={1.7} c="#b99af0" /><Box x={x + 0.1} y={y + 0.1} w={0.12} d={1.2} h={1.7} c="#c9b1f5" />
    <Box x={x + 0.5} y={y + 0.4} w={1.4} d={0.85} h={0.62} c="#94a3b8" /><path d={`M${a + 32} ${b - 52}Q${a + 26} ${b - 22} ${a + 4} ${b - 4}`} stroke="#334155" strokeWidth="5" fill="none" strokeLinecap="round" />
    {on && <g className="arc"><circle cx={a} cy={b} r="24" fill="#a78bfa" opacity=".45" /><circle cx={a} cy={b} r="8" fill="#fff" /></g>}</>; }
  else { body = <><Box x={x + 0.05} y={y + 0.25} w={1.5} d={1} h={0.75} c="#f4f7fb" /><Flat x={x + 0.05} y={y} w={0} d={0} />
    <polygon points={pts([x + 0.25, y + 0.42, 0.77], [x + 1.35, y + 0.42, 0.77], [x + 1.35, y + 1.05, 0.77], [x + 0.25, y + 1.05, 0.77])} fill={on ? '#8be0ff' : '#d3f1fb'} />
    <Box x={x + 0.15} y={y + 0.3} z={0.75} w={0.2} d={0.2} h={0.9} c="#64748b" /><Box x={x + 0.15} y={y + 0.3} z={1.5} w={0.8} d={0.35} h={0.2} c="#94a3b8" />
    {['#15803d', '#d08a1d', '#dc2626'].map((c, i) => <Box key={c} x={x + 1.85} y={y - 0.35 + i * 0.6} w={0.55} d={0.45} h={0.4} c={c} />)}</>; }
  return <g><Shadow x={x} y={y + 0.1} w={2.3} d={1.2} />{body}</g>;
}
const Machines = memo(Machine);

const Truck = memo(({ away }: { away: boolean }) => { const [x, y] = DOCK; return <g style={{ transition: 'transform 2.2s ease-in', transform: away ? `translate(${-9 * U}px, ${4.5 * U}px)` : 'none' }}>
  <Shadow x={x + 1.8} y={y - 1.4} w={1.3} d={3.6} /><Box x={x + 1.9} y={y - 1.4} z={0.25} w={1.25} d={2.4} h={1.35} c="#1d6fe2" /><Box x={x + 1.95} y={y + 1.1} z={0.25} w={1.15} d={0.9} h={0.95} c="#f4f7fb" />
  <polygon points={pts([x + 2.05, y + 2, 0.7], [x + 3, y + 2, 0.7], [x + 3, y + 2, 1.12], [x + 2.05, y + 2, 1.12])} fill="#8ecdf0" />
  {[-0.9, 0.5, 1.5].map(k => { const [a, b] = iso(x + 3.15, y + k, 0.2); return <ellipse key={k} cx={a} cy={b} rx="7" ry="10" fill="#1f2937" />; })}</g>; });

const slot = (i: number): [number, number, number] => i < 4 ? [0.35 + i * 0.6, 1.98, 0] : [0.35 + (i - 4) % 5 * 0.55, 2.62 + Math.floor((i - 4) / 5) * 0.5, 0];
function spot(name: string): [number, number] { return name === 'raw' ? [RAW[0] + 1.3, RAW[1] + 1] : name === 'dock' ? [DOCK[0] + 1.6, DOCK[1] + 0.4] : [AT[name as StationId][0] + 1.1, AT[name as StationId][1] + 1.9]; }

export interface Label { id: StationId; locked: boolean }
export default function Campus({ sim, bays, selected, onSelect, onOpen, quiet, nudge, away }: { sim: Sim; bays: StationId[]; selected?: StationId | null; onSelect?: (id: StationId) => void; onOpen?: (id: StationId) => void; quiet?: boolean; nudge?: StationId | null; away?: boolean }) {
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 1000, h: 700 }), [view, setView] = useState({ z: 0, x: 0, y: 0 }), drag = useRef(new Map<number, { x: number; y: number }>());
  useEffect(() => { const el = box.current!, ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect(); }, []);
  const tall = size.w < size.h * 1.05, base = Math.min(size.w / 1130, (size.h - (quiet ? 0 : 190)) / 660), auto = tall ? Math.min(1.75, (size.h * 0.62) / 640 / base) : 1, z = view.z || auto, k = Math.max(0.2, base * z);
  // World centre, nudged up so the bottom tickets don't cover the floor.
  const cx = 160, cy = 262, tx = size.w / 2 - cx * k + view.x, ty = size.h / 2 - cy * k + view.y - (quiet ? 0 : 22);
  const clamp = (v: typeof view) => { const kk = base * (v.z || auto), lx = Math.max(60, 620 * kk - size.w / 2 + 60), ly = Math.max(60, 360 * kk - size.h / 2 + 90); return { ...v, x: Math.max(-lx, Math.min(lx, v.x)), y: Math.max(-ly, Math.min(ly, v.y)) }; };
  const zoom = (f: number) => setView(v => clamp({ ...v, z: Math.max(0.8, Math.min(3, (v.z || auto) * f)) }));
  const moves = { onPointerDown: (e: React.PointerEvent) => { drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); (e.currentTarget as Element).setPointerCapture(e.pointerId); }, onPointerUp: (e: React.PointerEvent) => drag.current.delete(e.pointerId), onPointerCancel: (e: React.PointerEvent) => drag.current.delete(e.pointerId),
    onPointerMove: (e: React.PointerEvent) => { const p = drag.current.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, other = [...drag.current].find(([i]) => i !== e.pointerId)?.[1];
      if (other) { const was = Math.hypot(p.x - other.x, p.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y); if (was > 10) zoom(now / was); } else setView(v => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
      drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }, onWheel: (e: React.WheelEvent) => zoom(e.deltaY < 0 ? 1.08 : 0.93) };
  const units = sim.units.map(u => {
    let p: [number, number, number];
    if (u.loc === 'move') { const f = 1 - Math.max(0, u.rem) / TIMES.move, a = spot(u.from), b = spot(u.to); p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0.12]; }
    else { const id = (IDS as StationId[]).find(i => u.loc === 'at' ? sim.st[i].cur === u.id : sim.st[i].q.includes(u.id)); if (!id) return null; const [x, y] = AT[id];
      if (u.loc === 'at') { if (sim.st[id].phase === 'run' && id !== 'qc') return null; p = id === 'qc' ? [x + 0.8, y + 0.75, 0.82] : [x + 2.5, y + 0.9, 0.1]; } else { const s = slot(sim.st[id].q.indexOf(u.id)); p = [x + s[0], y + s[1], s[2]]; } }
    const [a, b] = iso(...p);
    return <g key={u.id} transform={`translate(${a.toFixed(1)} ${b.toFixed(1)})`}><path d="M-17 4l17 -8 17 8 -17 8z" fill="#b98a56" /><path d="M-17 4l17 8v4l-17 -8zM0 12l17 -8v4l-17 8z" fill="#8c6238" /><g transform="translate(0 -5)"><PartShape part={u.part} /></g>{u.reworked && <path d="M12 -27l9 15h-18z" fill="#b45309" stroke="#fff" strokeWidth="1.5" />}</g>;
  });
  const recent = quiet ? [] : sim.events.filter(e => e.st && sim.t - e.t < 3 && ['scrap', 'rework', 'jidoka', 'jam', 'fixed'].includes(e.kind));
  return <div ref={box} className="absolute inset-0 overflow-hidden" style={{ background: '#a7d489' }}>
    <svg width="100%" height="100%" className={quiet ? '' : 'cursor-grab touch-none'} {...(quiet ? {} : moves)} aria-label="Factory campus" role="img">
      <g transform={`translate(${tx} ${ty}) scale(${k})`}>
        <Ground />{TREES.filter(t => t[1] < 0 || t[0] < 0).map((t, i) => <Tree key={i} x={t[0]} y={t[1]} s={t[2]} />)}
        <g><Shadow x={RAW[0]} y={RAW[1]} w={1.3} d={1.5} />{[0, 1, 2].map(l => [0, 1, 2 - l].slice(0, 3 - l).map((_, i) => <Box key={`${l}${i}`} x={RAW[0] + l * 0.18 + i * 0.4} y={RAW[1]} z={l * 0.28} w={0.32} d={1.5} h={0.26} c="#9fb0c3" />))}</g>
        {IDS.map(id => { const [x, y] = AT[id]; return bays.includes(id) ? <g key={id}><Zone x={x} y={y + 1.65} /><Machines id={id} phase={sim.st[id].downLeft > 0 ? 'down' : sim.st[id].phase} /></g>
          : <Flat key={id} x={x} y={y} w={2.5} d={1.9} fill="#fff" fillOpacity=".5" stroke="#94a3b8" strokeWidth="3" strokeDasharray="10 8" />; })}
        {bays.map((id, i) => <Worker key={id} x={AT[id][0] + 2.75} y={AT[id][1] + 1.35} c={['#ea580c', '#1d6fe2', '#0e7490', '#7c3aed', '#15803d'][i % 5]} />)}
        <Truck away={!!away} /><Worker x={14.1} y={4.6} c="#1d6fe2" hat="#fff" />{units}
        {TREES.filter(t => t[1] >= 0 && t[0] >= 0).map((t, i) => <Tree key={i} x={t[0]} y={t[1]} s={t[2]} />)}
      </g>
    </svg>
    {!quiet && IDS.filter(id => bays.includes(id) || onSelect).map(id => {
      const [x, y] = AT[id], open = bays.includes(id), [a, b] = open ? iso(x + 1.1, y + 0.4, 2.55) : iso(x + 0.7, y + 1.1), m = sim.st[id], n = load(sim, id), cap = sim.tools.kanban ? sim.cap : 4, p = m.downLeft > 0 ? 'down' : m.phase;
      const over = n > cap, state = !open ? null : p === 'down' ? ['■', `Jam ${Math.ceil(m.downLeft)}s`, '#dc2626'] : p === 'ready' ? ['▲', 'Your turn', '#1d6fe2'] : p === 'setup' ? ['◆', `Setup ${Math.ceil(m.rem)}s`, '#b45309'] : p === 'dress' ? ['◆', 'New tool', '#b45309'] : p === 'blocked' ? ['▲', 'Blocked', '#b45309'] : p === 'run' ? ['●', `${Math.ceil(m.rem)}s`, '#15803d'] : ['○', 'Idle', '#4a5a70'];
      return <button key={id} onClick={() => onSelect?.(id)} onDoubleClick={() => open && onOpen?.(id)} aria-label={open ? `${STATIONS[id].name}, ${state![1]}, ${n} parts` : `${STATIONS[id].name} plot, not in use`}
        className={`pill absolute px-2.5 py-1 text-left leading-tight cursor-pointer min-h-[44px] ${selected === id ? 'ring-3 ring-cobalt' : ''} ${nudge === id ? 'nudge' : ''}`} style={{ left: tx + a * k, top: ty + b * k, transform: `translate(-50%,${open ? '-100%' : '-50%'})`, zIndex: selected === id ? 3 : 2 }}>
        {open ? <><span className="flex items-baseline gap-2 text-[13px] font-extrabold whitespace-nowrap">{STATIONS[id].name}<span className={`num text-[13px] ${over ? 'text-bad' : 'text-mute'}`}>{over && '▲'}{n}{sim.tools.kanban ? `/${sim.cap}` : ''}</span></span>
          <span className="block text-[13px] font-bold whitespace-nowrap" style={{ color: state![2] }}>{state![0]} {state![1]}</span>
          {(p === 'run' || p === 'setup') && <span className="block h-1 rounded bg-wash overflow-hidden mt-0.5"><span className="block h-full" style={{ width: `${100 * (1 - m.rem / m.total)}%`, background: state![2] }} /></span>}</>
          : <span className="text-[13px] font-bold text-mute whitespace-nowrap">+ {STATIONS[id].name}</span>}
      </button>; })}
    {recent.map(e => { const [x, y] = AT[e.st!], [a, b] = iso(x + 1.4, y + 1.6, 0.4), c = e.kind === 'jidoka' ? '#7c3aed' : e.kind === 'rework' ? '#b45309' : e.kind === 'fixed' ? '#15803d' : '#dc2626'; return <div key={`${e.t}${e.unit}${e.kind}`} className="rise absolute z-[4] rounded-lg px-2.5 py-1 text-[13px] font-bold text-white w-max max-w-[220px] pointer-events-none" style={{ left: tx + a * k, top: ty + b * k, background: c }}>{e.kind === 'jidoka' ? '◆ ' : e.kind === 'rework' ? '▲ ' : e.kind === 'fixed' ? '● ' : '■ '}{e.text}</div>; })}
    {!quiet && <div className="absolute right-3 top-[196px] sm:top-[76px] grid gap-1.5 z-[2]"><button className="pill w-11 h-11 text-xl font-bold cursor-pointer" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button><button className="pill w-11 h-11 text-xl font-bold cursor-pointer" aria-label="Zoom out" onClick={() => zoom(0.8)}>−</button></div>}
  </div>;
}
export const contractBays = (i: number) => CONTRACTS[i].bays;
