import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { moreFor, IDS, STATIONS, at, capOf, flowsOf, routeOf, pathOf, load, type PartId, type Sim, type StationId } from './engine.ts';

const U = 46;
export const iso = (x: number, y: number, z = 0): [number, number] => [(x - y) * U, (x + y) * U * 0.5 - z * U * 0.9];
const pts = (...p: [number, number, number?][]) => p.map(a => iso(a[0], a[1], a[2] ?? 0).map(n => n.toFixed(1)).join(',')).join(' ');
const RAW: [number, number] = [0.5, 3], DOCK: [number, number] = [14.4, 3.2];
export const PART_COLOUR: Record<PartId, string> = { bushing: '#0891b2', shaft: '#db2777', bracket: '#7c3aed', flange: '#ea580c', valve: '#1d6fe2', plate: '#0f766e', housing: '#a16207', gearbox: '#4338ca', custom: '#4d7c0f' };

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
export function PartShape({ part }: { part: PartId }) {
  const c = PART_COLOUR[part], d = shade(c, 0.72), l = shade(c, 1.3);
  if (part === 'bushing') return <g><path d="M-10 -8v10a10 5 0 0 0 20 0v-10z" fill={c} /><ellipse cy="-8" rx="10" ry="5" fill={l} /><ellipse cy="-8" rx="5" ry="2.4" fill="#182230" /></g>;
  if (part === 'shaft') return <g><path d="M-14 -3l20 -10 5 5 -20 11z" fill={c} /><ellipse cx="8" cy="-10" rx="4" ry="5" fill={l} /><path d="M-7 -10l7 -4 5 9 -7 4z" fill={d} /></g>;
  if (part === 'bracket') return <g><path d="M-13 -2l12 6 14 -7 -12 -6z" fill={l} /><path d="M-13 -2l12 6v5l-12 -6z" fill={c} /><path d="M-1 4l14 -7v5l-14 7z" fill={d} /><path d="M-13 -2v-13l12 -6v13z" fill={c} /><circle cx="-7" cy="-10" r="2.4" fill="#fff" /></g>;
  if (part === 'flange') return <g><path d="M-14 0v4a14 7 0 0 0 28 0v-4z" fill={d} /><ellipse rx="14" ry="7" fill={c} /><path d="M-7 -10v9a7 3.5 0 0 0 14 0v-9z" fill={c} /><ellipse cy="-10" rx="7" ry="3.5" fill={l} /><ellipse cy="-10" rx="3.5" ry="1.7" fill="#182230" /></g>;
  if (part === 'plate') return <g><path d="M-15 -3l15 8 15 -8 -15 -8z" fill={l} /><path d="M-15 -3l15 8v5l-15 -8z" fill={c} /><path d="M0 5l15 -8v5l-15 8z" fill={d} />{[[-8, -3], [0, -7], [8, -3], [0, 1]].map(([x, y]) => <ellipse key={x + ',' + y} cx={x} cy={y} rx="2.4" ry="1.4" fill="#182230" />)}</g>;
  if (part === 'housing') return <g><path d="M-13 -9v11l13 7 13 -7v-11z" fill={c} /><path d="M0 -2v11l13 -7v-11z" fill={d} /><path d="M-13 -9l13 -7 13 7 -13 7z" fill={l} /><ellipse cx="-6.5" cy="0" rx="3.6" ry="5" fill="#182230" /><ellipse cy="-9" rx="5" ry="2.6" fill="#182230" /></g>;
  if (part === 'gearbox') return <g><path d="M-12 -7v11l12 6 12 -6v-11z" fill={c} /><path d="M0 -1v11l12 -6v-11z" fill={d} /><path d="M-12 -7l12 -6 12 6 -12 6z" fill={l} /><path d="M3 -7l9 -8 4 4 -9 7z" fill="#db2777" /><ellipse cx="5" cy="-5.5" rx="4" ry="2.4" fill="#182230" />{[[-7, -7], [0, -10.5], [0, -3.5]].map(([x, y]) => <circle key={x + ',' + y} cx={x} cy={y} r="1.5" fill="#182230" />)}</g>;
  if (part === 'custom') return <g><path d="M-13 1l13 7 13 -7v5l-13 7 -13 -7z" fill={d} /><path d="M-13 1l13 -7 13 7 -13 7z" fill={c} /><path d="M-6 -12v10a6 3 0 0 0 12 0v-10z" fill={c} /><ellipse cy="-12" rx="6" ry="3" fill={l} /><ellipse cy="-12" rx="2.8" ry="1.4" fill="#182230" /></g>;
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

function Machine({ id, phase, x, y }: { id: StationId; phase: string; x: number; y: number }) {
  const on = phase === 'run', steel = '#c6d0dc';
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
  else if (id === 'mill') { const [a, b] = P(1.05, 1.3, 1.15); body = <>
    <Box x={x} y={y + 0.1} w={2.1} d={1.2} h={0.55} c="#475569" /><Box x={x} y={y + 0.1} z={0.55} w={2.1} d={1.2} h={1.5} c="#e6ebf1" /><Box x={x + 0.7} y={y + 0.35} z={2.05} w={0.6} d={0.6} h={0.35} c="#0f766e" />
    <polygon points={pts([x + 0.25, y + 1.3, 0.75], [x + 1.5, y + 1.3, 0.75], [x + 1.5, y + 1.3, 1.8], [x + 0.25, y + 1.3, 1.8])} fill="#1f3a4d" /><polygon points={pts([x + 1.62, y + 1.3, 0.95], [x + 2, y + 1.3, 0.95], [x + 2, y + 1.3, 1.65], [x + 1.62, y + 1.3, 1.65])} fill="#0f766e" />
    <g transform={`translate(${a - 6} ${b - 12})`}><rect x="-7" y="-17" width="14" height="18" fill="#cbd5e1" /><rect x="-2.5" y="0" width="5" height="15" fill={on ? '#fde68a' : '#94a3b8'} className={on ? 'arc' : ''} />{on && <path className="arc" d="M-3 15l-12 5m18 -5l11 6" stroke="#7dd3fc" strokeWidth="3" />}</g></>; }
  else if (id === 'weld') { const [a, b] = P(1.15, 0.85, 0.72); body = <>
    <Box x={x + 0.1} y={y} w={2.2} d={0.12} h={1.7} c="#b99af0" /><Box x={x + 0.1} y={y + 0.1} w={0.12} d={1.2} h={1.7} c="#c9b1f5" />
    <Box x={x + 0.5} y={y + 0.4} w={1.4} d={0.85} h={0.62} c="#94a3b8" /><path d={`M${a + 32} ${b - 52}Q${a + 26} ${b - 22} ${a + 4} ${b - 4}`} stroke="#334155" strokeWidth="5" fill="none" strokeLinecap="round" />
    {on && <g className="arc"><circle cx={a} cy={b} r="24" fill="#a78bfa" opacity=".45" /><circle cx={a} cy={b} r="8" fill="#fff" /></g>}</>; }
  else if (id === 'asm') { const [a, b] = P(1.5, 0.7, 0.9); body = <>
    <Box x={x + 0.1} y={y + 0.2} w={2.1} d={1.05} h={0.65} c="#b98a56" /><Box x={x + 0.1} y={y + 0.2} z={0.65} w={2.1} d={1.05} h={0.08} c="#4338ca" /><Box x={x + 0.25} y={y + 0.35} z={0.73} w={0.45} d={0.4} h={0.3} c="#ea8a4e" /><Box x={x + 0.25} y={y + 0.85} z={0.73} w={0.45} d={0.28} h={0.18} c="#0e8aa8" />
    <Box x={x + 1.9} y={y + 0.3} z={0.73} w={0.2} d={0.3} h={1.35} c="#64748b" /><Box x={x + 1.2} y={y + 0.3} z={1.95} w={0.9} d={0.3} h={0.22} c="#4338ca" />
    <g className={on ? 'ram' : ''}><Box x={x + 1.35} y={y + 0.35} z={1.35} w={0.22} d={0.22} h={0.6} c="#cbd5e1" /></g>{on && <g transform={`translate(${a - 4} ${b + 4})`}><PartShape part="gearbox" /></g>}</>; }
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
function along(path: [number, number][], f: number): [number, number] {
  const seg = path.slice(1).map((p, i) => Math.abs(p[0] - path[i][0]) + Math.abs(p[1] - path[i][1])); let left = f * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) { if (left <= seg[i] && seg[i] > 0) { const k = left / seg[i], a = path[i], b = path[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; } left -= seg[i]; }
  return path[path.length - 1];
}
/** Changeover on the floor: the old fixture is carried off, the new one comes in, then it is bolted down. */
function Swap({ x, y, p, prev, next }: { x: number; y: number; p: number; prev: PartId | null; next: PartId }) {
  const out = Math.min(1, p / 0.4), inn = Math.max(0, Math.min(1, (p - 0.35) / 0.35)), [a, b] = iso(x + 1.1, y + 1.5, 1.2);
  const Kit = ({ part, dx, dy, o }: { part: PartId; dx: number; dy: number; o: number }) => <g transform={`translate(${a + dx} ${b + dy})`} opacity={o}><path d="M-20 4l20 -10 20 10 -20 10z" fill="#475569" /><path d="M-20 4l20 10v6l-20 -10zM0 14l20 -10v6l-20 10z" fill="#1e293b" /><g transform="translate(0 -3)"><PartShape part={part} /></g></g>;
  return <g>{prev && out < 1 && <Kit part={prev} dx={-58 * out} dy={26 * out} o={1 - out * 0.8} />}{inn > 0 && <Kit part={next} dx={62 * (1 - inn)} dy={28 * (1 - inn)} o={0.3 + inn * 0.7} />}
    {p > 0.68 && <g transform={`translate(${a + 20} ${b - 14}) rotate(${p * 2200})`}><rect x="-3" y="-2" width="6" height="26" rx="3" fill="#f59e0b" /><circle r="7" fill="#f59e0b" /><circle r="3" fill="#fff" /></g>}</g>;
}
/** One leg of a route: a soft band with arrowheads pointing the way the parts go. */
// Redrawn only when it changes, not on every frame.
const Leg = memo(function Leg({ pts, colour, strong, scale }: { pts: [number, number][]; colour: string; strong: boolean; scale: number }) {
  const line = pts.map(p => p.join(',')).join(' '), heads = pts.slice(1).flatMap((p, i) => { const q = pts[i], dx = p[0] - q[0], dy = p[1] - q[1], len = Math.hypot(dx, dy), n = Math.max(len > 26 ? 1 : 0, Math.round(len / 95)); return Array.from({ length: n }, (_, k) => { const f = (k + 0.5) / n; return { x: q[0] + dx * f, y: q[1] + dy * f, r: (Math.atan2(dy, dx) * 180) / Math.PI }; }); });
  return <g><polyline points={line} fill="none" stroke="#fff" strokeWidth={(strong ? 13 : 7) * scale} strokeLinejoin="round" strokeLinecap="round" opacity=".85" /><polyline points={line} fill="none" stroke={colour} strokeWidth={(strong ? 7 : 3) * scale} strokeLinejoin="round" strokeLinecap="round" opacity={strong ? 0.55 : 0.7} />
    {heads.map((h, i) => <path key={i} transform={`translate(${h.x} ${h.y}) rotate(${h.r}) scale(${(strong ? 1.1 : 0.65) * scale})`} d="M-8 -11L11 0L-8 11L-3 0z" fill={colour} stroke="#fff" strokeWidth="2" />)}</g>;
}, (a, b) => a.colour === b.colour && a.strong === b.strong && a.scale === b.scale && a.pts.join() === b.pts.join());
/** What Assembly is missing before it can start. */
const shortOf = (sim: Sim) => { const has = (p: PartId) => sim.st.asm.q.some(q => sim.units.find(u => u.id === q)?.part === p); return !has('shaft') ? 'Needs a shaft' : !has('housing') ? 'Needs a housing' : 'Idle'; };
export interface Route { part: PartId; strong: boolean }

export default function Campus({ sim, bays, selected, onSelect, quiet, nudge, away, routes = [], follow = null }: { /** Routes to draw. Empty until the player taps an order. */ routes?: Route[]; /** The order to follow. Parts of other orders fade. */ follow?: number | null; sim: Sim; bays: StationId[]; selected?: StationId | null; onSelect?: (id: StationId) => void; quiet?: boolean; nudge?: StationId | null; away?: boolean }) {
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 1000, h: 700 }), [view, setView] = useState({ z: 0, x: 0, y: 0 }), drag = useRef(new Map<number, { x: number; y: number }>());
  useEffect(() => { const el = box.current!, ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect(); }, []);
  const tall = size.w < size.h * 1.05, short = !quiet && size.h < 480, base = Math.min(size.w / 1130, (size.h - (quiet ? 0 : size.h < 480 ? 60 : 225)) / 660), auto = tall ? Math.min(1.3, (size.h * 0.62) / 640 / base) : 1, z = view.z || auto, k = Math.max(0.2, base * z);
  // World centre, nudged up so the bottom tickets don't cover the floor.
  const cx = tall ? 200 : 160, cy = 262, tx = size.w / 2 - cx * k + view.x, ty = size.h / 2 - cy * k + view.y - (quiet ? 0 : short ? 35 : -8);
  const clamp = (v: typeof view) => { const kk = base * (v.z || auto), lx = Math.max(60, 620 * kk - size.w / 2 + 60), ly = Math.max(60, 360 * kk - size.h / 2 + 90); return { ...v, x: Math.max(-lx, Math.min(lx, v.x)), y: Math.max(-ly, Math.min(ly, v.y)) }; };
  // The bay that needs the player: the view glides to it, and back once it is dealt with, unless the player moves the view.
  const target = !quiet && nudge ? nudge : null, home = useRef<{ z: number; x: number; y: number } | null>(null), now = useRef(view); now.current = view;
  useEffect(() => {
    let to: typeof view;
    if (target) { home.current ??= now.current; const [x, y] = at(sim, target), [a, b] = iso(x + 1.1, y + 1.4), z = Math.max(now.current.z || auto, tall ? auto * 1.18 : auto), kk = base * z; to = { z, x: (cx - a) * kk * (tall ? 1 : 0.45), y: (cy - b) * kk * (tall || short ? 1 : 0.45) }; }
    else if (home.current) { to = { ...home.current, z: home.current.z || auto }; home.current = null; } else return;
    const from = { ...now.current, z: now.current.z || auto }, t0 = performance.now(); let id = 0;
    const go = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0) / 420)), e = 1 - (1 - p) ** 3; setView({ z: from.z + (to.z - from.z) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }); if (p < 1 && !drag.current.size) id = requestAnimationFrame(go); };
    id = requestAnimationFrame(go); return () => cancelAnimationFrame(id);
  }, [target]);
  // A tap on the floor picks the machine under the finger, so the drawing works as well as its label.
  const pressed = useRef({ x: 0, y: 0, far: false });
  const tap = (e: React.PointerEvent) => { const o = box.current!.getBoundingClientRect(), wx = (e.clientX - o.left - tx) / k, wy = (e.clientY - o.top - ty) / k; const hit = bays.map(id => { const [x, y] = at(sim, id), [a, b] = iso(x + 1.1, y + 0.9, 0.7); return { id, d: Math.hypot(wx - a, wy - b) }; }).sort((p, q) => p.d - q.d)[0]; if (hit && hit.d < Math.max(66, 30 / k)) onSelect?.(hit.id); };
  const zoom = (f: number) => setView(v => clamp({ ...v, z: Math.max(0.8, Math.min(3, (v.z || auto) * f)) }));
  const moves = { onPointerDown: (e: React.PointerEvent) => { pressed.current = { x: e.clientX, y: e.clientY, far: drag.current.size > 0 }; drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); (e.currentTarget as Element).setPointerCapture(e.pointerId); }, onPointerUp: (e: React.PointerEvent) => { drag.current.delete(e.pointerId); if (!pressed.current.far) tap(e); }, onPointerCancel: (e: React.PointerEvent) => drag.current.delete(e.pointerId),
    onPointerMove: (e: React.PointerEvent) => { const p = drag.current.get(e.pointerId); if (!p) return; if (Math.hypot(e.clientX - pressed.current.x, e.clientY - pressed.current.y) > 8) { pressed.current.far = true; home.current = null; } if (!pressed.current.far) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, other = [...drag.current].find(([i]) => i !== e.pointerId)?.[1];
      if (other) { const was = Math.hypot(p.x - other.x, p.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y); if (was > 10) zoom(now / was); } else setView(v => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
      drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }, onWheel: (e: React.WheelEvent) => zoom(e.deltaY < 0 ? 1.08 : 0.93) };
  const family = new Set(follow === null ? [] : sim.orders.filter(o => o.id === follow || o.parent === follow).map(o => o.id));
  // A tag on each group of parts on the move, so it is clear where they are going.
  const tags = new Map<string, { x: number; y: number; n: number; to: string; part: PartId }>();
  const units = sim.units.map(u => {
    let p: [number, number, number];
    if (u.loc === 'move') { const q = along(pathOf(sim, u.from, u.to), 1 - Math.max(0, u.rem) / u.tot); p = [q[0], q[1], 0.12];
      if (family.has(u.order)) { const key = `${u.part}${u.from}${u.to}`, g = tags.get(key); if (g) g.n++; else { const [a, b] = iso(...p); tags.set(key, { x: a, y: b, n: 1, to: u.to === 'dock' ? 'Truck' : STATIONS[u.to as StationId].name, part: u.part }); } } }
    else if (u.loc === 'out') { const id = routeOf(u)[u.step], [x, y] = at(sim, id), i = sim.st[id].out.indexOf(u.id); p = [x + 2.75, y + 0.35 + (i % 4) * 0.5, Math.floor(i / 4) * 0.3]; }
    else { const id = (IDS as StationId[]).find(i => u.loc === 'at' ? sim.st[i].cur === u.id : sim.st[i].q.includes(u.id)); if (!id) return null; const [x, y] = at(sim, id);
      if (u.loc === 'at') { if (['run', 'setup'].includes(sim.st[id].phase) && id !== 'qc') return null; p = id === 'qc' ? [x + 0.8, y + 0.75, 0.82] : [x + 1.2, y + 1.5, 0.15]; } else { const s = slot(sim.st[id].q.indexOf(u.id)); p = [x + s[0], y + s[1], s[2]]; } }
    const [a, b] = iso(...p);
    return <g key={u.id} opacity={family.size && !family.has(u.order) ? 0.35 : 1} transform={`translate(${a.toFixed(1)} ${b.toFixed(1)})`}><path d="M-17 4l17 -8 17 8 -17 8z" fill="#b98a56" /><path d="M-17 4l17 8v4l-17 -8zM0 12l17 -8v4l-17 8z" fill="#8c6238" /><g transform="translate(0 -5)"><PartShape part={u.part} /></g>{u.reworked && <path d="M12 -27l9 15h-18z" fill="#b45309" stroke="#fff" strokeWidth="1.5" />}</g>;
  });
  // The shop's flow: one quiet arrow for each hop the contract uses. A hop takes the part's colour while a pallet is on it.
  const hops = new Map<string, { a: string; b: string; live: PartId | null }>();
  if (!quiet && !routes.length) {
    for (const part of new Set(sim.orders.map(o => o.part))) for (const f of flowsOf(part)) { const stops = ['raw', ...f.route, 'dock']; stops.slice(1).forEach((b, i) => hops.set(`${stops[i]}>${b}`, { a: stops[i], b, live: null })); }
    for (const u of sim.units) if (u.loc === 'move') hops.set(`${u.from}>${u.to}`, { a: u.from, b: u.to, live: u.part });
  }
  const flow = [...hops.entries()].sort((p, q) => +!!p[1].live - +!!q[1].live), wide = Math.max(1, Math.min(1.7, 0.75 / k));
  // Stations this contract does not use, unless a working one stands on that spot.
  const spare = IDS.filter(id => { const [x, y] = at(sim, id); return !bays.includes(id) && !bays.some(b => { const [p, q] = at(sim, b); return Math.abs(p - x) < 2.4 && Math.abs(q - y) < 1.8; }); });
  const recent = quiet ? [] : sim.events.filter(e => e.st && sim.t - e.t < 3 && ['scrap', 'rework', 'jidoka'].includes(e.kind));
  return <div data-map ref={box} className="absolute inset-0 overflow-clip" style={{ background: '#a7d489' }}>
    <svg width="100%" height="100%" className={quiet ? '' : 'cursor-grab touch-none'} {...(quiet ? {} : moves)} aria-label="Factory campus" role="img">
      <g transform={`translate(${tx} ${ty}) scale(${k})`}>
        <Ground />{TREES.filter((t, i) => (t[1] < 0 || t[0] < 0) && (quiet || i % 3 === 0)).map((t, i) => <Tree key={i} x={t[0]} y={t[1]} s={t[2]} />)}
        <g><Shadow x={RAW[0]} y={RAW[1]} w={1.3} d={1.5} />{[0, 1, 2].map(l => [0, 1, 2 - l].slice(0, 3 - l).map((_, i) => <Box key={`${l}${i}`} x={RAW[0] + l * 0.18 + i * 0.4} y={RAW[1]} z={l * 0.28} w={0.32} d={1.5} h={0.26} c="#9fb0c3" />))}</g>
        <g data-flow opacity={target ? 0.45 : 1} style={{ transition: 'opacity .3s' }}>{flow.map(([key, h]) => <Leg key={key} pts={pathOf(sim, h.a, h.b).map(p => iso(p[0], p[1]))} colour={h.live ? PART_COLOUR[h.live] : '#64748b'} strong={false} scale={wide * (h.live ? 1.7 : 1.35)} />)}</g>
        {routes.flatMap(r => flowsOf(r.part).map(f => ({ ...r, f }))).map((r, n) => { const stops = ['raw', ...r.f.route, 'dock'], o = (n % 3 - 1) * 0.13; return <g key={r.f.key} opacity={r.strong ? 1 : 0.55}>{stops.slice(1).map((b, i) => <Leg key={b} pts={pathOf(sim, stops[i], b).map(p => iso(p[0], p[1] + o))} colour={PART_COLOUR[i >= r.f.route.length - 1 ? r.part : r.f.from]} strong={r.strong} scale={Math.max(1, Math.min(1.7, 0.75 / k))} />)}</g>; })}
        {[...IDS].sort((a, b) => at(sim, a)[0] + at(sim, a)[1] - at(sim, b)[0] - at(sim, b)[1]).map((id, i) => { const [x, y] = at(sim, id), m = sim.st[id], set = m.phase === 'setup' && m.downLeft <= 0, cur = set && sim.units.find(u => u.id === m.cur); const mine = !quiet && m.mode === 'hands', call = target === id; return bays.includes(id) ? <g key={id} opacity={target && !call ? 0.42 : 1} style={{ transition: 'opacity .3s' }}>{mine && <><Flat x={x - 0.35} y={y - 0.1} w={3.05} d={2.6} fill="#1d6fe2" fillOpacity={call ? 0.26 : 0.1} stroke="#1d6fe2" strokeWidth={call ? 7 : 3} strokeLinejoin="round" className={call ? 'glow' : ''} /></>}{quiet ? <Zone x={x} y={y + 1.65} /> : !mine && <Flat x={x} y={y + 1.65} w={2.5} d={0.72} fill="#e6dfd0" />}<Machines id={id} x={x} y={y} phase={m.downLeft > 0 ? 'down' : m.phase} />{cur && <Swap x={x} y={y} p={1 - m.rem / m.total} prev={m.prev} next={cur.part} />}{(quiet || set || m.phase === 'run' || mine) && <Worker x={set ? x + 1.7 : x - 0.3} y={set ? y + 1.75 : y + 1.1} c={['#ea580c', '#1d6fe2', '#0e7490', '#7c3aed', '#15803d'][i % 5]} />}</g>
          : !quiet ? (spare.includes(id) ? <g key={id} data-spare={id} opacity=".2" style={{ filter: 'grayscale(1)' }}><Machines id={id} x={x} y={y} phase="idle" /></g> : null) : <Flat key={id} x={x} y={y} w={2.4} d={1.8} fill="#fff" fillOpacity=".25" stroke="#b6bfca" strokeWidth="2" strokeDasharray="6 9" />; })}
        <Truck away={!!away} />{quiet && <Worker x={14.1} y={4.6} c="#1d6fe2" hat="#fff" />}<g opacity={target ? 0.8 : 1}>{units}</g>
        {TREES.filter((t, i) => t[1] >= 0 && t[0] >= 0 && (quiet || i % 3 === 1)).map((t, i) => <Tree key={i} x={t[0]} y={t[1]} s={t[2]} />)}
      </g>
    </svg>
    {!quiet && spare.map(id => { const [x, y] = at(sim, id), [a, b] = iso(x + 1.1, y + 0.9, 0.6); return <span key={id} className="absolute text-[13px] font-semibold text-mute whitespace-nowrap pointer-events-none" style={{ left: tx + a * k, top: ty + b * k, transform: 'translate(-50%,-50%)', opacity: target ? 0 : 0.85 }}>{STATIONS[id].name}</span>; })}
    {!quiet && bays.map(id => {
      const [x, y] = at(sim, id), lit = routes.find(r => r.strong), step = lit ? Math.max(...flowsOf(lit.part).map(f => f.route.indexOf(id))) : -1, front = y > 3.75, call = target === id, m = sim.st[id], mine = m.mode === 'hands', n = load(sim, id), cap = sim.tools.kanban ? capOf(sim, id) : id === 'asm' ? 6 : 4, p = m.downLeft > 0 ? 'down' : m.phase;
      // Back-row labels sit above their machine and front-row ones below it, so they don't hide each other.
      const [a, b] = front ? iso(x + 1.1, y + 2.75) : iso(x + 1.1, y + 0.4, 2.5), over = n > cap;
      const state = p === 'down' ? ['■', `Jam ${Math.ceil(m.downLeft)}s`, '#dc2626'] : p === 'ready' ? ['▲', 'Your turn', '#1d6fe2'] : p === 'setup' ? ['◆', 'Changeover', '#b45309'] : p === 'dress' ? ['◆', 'New tool', '#b45309'] : p === 'blocked' ? ['▲', 'Blocked', '#b45309'] : p === 'run' ? ['●', 'Working', '#15803d'] : id === 'asm' && m.q.length ? ['▲', shortOf(sim), '#b45309'] : n ? ['◇', 'Parts coming', '#4a5a70'] : ['○', 'Idle', '#4a5a70'];
      // Only what needs attention gets words. Everything else is a name, with a bar while it works.
      const words = call ? null : ['down', 'blocked'].includes(p) || (p === 'ready' && mine) ? state : over ? ['▲', `${n} waiting`, '#dc2626'] : id === 'asm' && p === 'idle' && m.q.length ? state : mine ? (p === 'idle' ? (id === 'asm' && m.q.length ? state : n || moreFor(sim, id) ? ['', n ? 'Parts coming' : 'Waiting for parts', '#4a5a70'] : ['●', 'Done for now', '#15803d']) : state) : null;
      // The lathe stands right beside Assembly, so its label moves over.
      const aside = front && id === 'lathe' && bays.includes('asm') && at(sim, 'asm')[1] > 3.75;
      const left = Math.max(46, Math.min(size.w - 46, tx + a * k));
      return <button key={id} data-tour={mine ? 'you' : 'bay'} onClick={() => onSelect?.(id)} aria-label={`${STATIONS[id].name}, ${state[1]}, ${n} parts`} className={`absolute min-h-[44px] min-w-[44px] flex ${front ? 'items-start' : 'items-end'} justify-center cursor-pointer`} style={{ left, top: ty + b * k, transform: `translate(${aside ? '-108%' : '-50%'},${front ? '0' : '-100%'})`, opacity: target && !call ? 0.85 : 1, zIndex: call ? 4 : selected === id ? 3 : mine ? 2 : 1 }}>
        <span className={`block rounded-xl px-2 py-1 leading-tight whitespace-nowrap shadow-md ${call ? 'bg-cobalt text-white !px-3.5 !py-2' : 'bg-white/95'} ${selected === id ? 'ring-3 ring-cobalt' : ''}`} style={{ border: mine && !call ? '2px solid #1d6fe2' : undefined }}>
          {call ? <><b className="block text-[16px]">{STATIONS[id].name}</b><span className="block text-[14px] font-bold">Tap to start</span></> : <>
            <span className="flex items-center gap-1.5 text-[13px] font-bold">{mine && <span className="rounded-md bg-cobalt text-white px-1.5 text-[13px] font-extrabold">YOU</span>}{step >= 0 && <span className="num w-[19px] h-[19px] grid place-items-center rounded-full text-white text-[13px] leading-none" style={{ background: PART_COLOUR[lit!.part] }}>{step + 1}</span>}{STATIONS[id].name}</span>
            {words && <span className="block text-[13px] font-bold" style={{ color: words[2] }}>{words[0]} {words[1]}</span>}
            {(p === 'run' || p === 'setup') && <span className="block h-1 rounded bg-wash overflow-hidden mt-0.5"><span className="block h-full" style={{ width: `${100 * (1 - m.rem / m.total)}%`, background: state[2] }} /></span>}</>}</span></button>; })}
    {target && (() => { const [x, y] = at(sim, target), [a, b] = iso(x + 1.1, y + 0.7, 2.3); return <svg aria-hidden="true" className="hop absolute z-[4] pointer-events-none" width="52" height="60" viewBox="0 0 52 60" style={{ left: tx + a * k - 26, top: ty + b * k - (y > 3.75 ? 62 : 118) }}><path d="M17 4h18v26h13L26 56 4 30h13z" fill="#1d6fe2" stroke="#fff" strokeWidth="4" strokeLinejoin="round" /></svg>; })()}
    {[...tags.values()].map(g => <div key={`${g.part}${g.to}${g.n}`} aria-hidden="true" className="absolute z-[1] pointer-events-none rounded-lg bg-white px-1.5 py-0.5 text-[13px] font-extrabold whitespace-nowrap border-2" style={{ left: tx + g.x * k, top: ty + g.y * k + 9, transform: 'translateX(-50%)', borderColor: PART_COLOUR[g.part] }}><span className="num">{g.n}</span> → {g.to}</div>)}
    {recent.map(e => { const [x, y] = at(sim, e.st!), [a, b] = iso(x + 1.4, y + 1.6, 0.4), c = e.kind === 'jidoka' ? '#7c3aed' : e.kind === 'rework' ? '#b45309' : e.kind === 'fixed' ? '#15803d' : '#dc2626'; return <div key={`${e.t}${e.unit}${e.kind}`} className="rise absolute z-[4] rounded-lg px-2.5 py-1 text-[13px] font-bold text-white w-max max-w-[220px] pointer-events-none" style={{ left: tx + a * k, top: ty + b * k, background: c }}>{e.kind === 'jidoka' ? '◆ ' : e.kind === 'rework' ? '▲ ' : e.kind === 'fixed' ? '● ' : '■ '}{e.text}</div>; })}
    {!quiet && <div className="absolute right-3 top-[76px] hidden sm:grid short:!hidden gap-1.5 z-[2]"><button className="pill w-11 h-11 text-xl font-bold cursor-pointer" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button><button className="pill w-11 h-11 text-xl font-bold cursor-pointer" aria-label="Zoom out" onClick={() => zoom(0.8)}>−</button></div>}
  </div>;
}
