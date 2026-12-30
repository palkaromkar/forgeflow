// Close-ups of each machine at work, in the same view and style as the shop floor. The story and guide play them on a
// loop, and the machine pages drive them from the game, so both always show the same machine.
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Band, Bar, Bolts, Box, Cyl, Front, Gauge, Hazard, PART_COLOUR, PartShape, Side, Soft, Top, Tower, U, Vents, iso, pts, shade } from './Art.tsx';
import type { PartId } from './engine.ts';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const blend = (a: string, b: string, k: number) => { const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return '#' + [0, 1, 2].map(i => Math.round(mix(n(a, i), n(b, i), Math.max(0, Math.min(1, k)))).toString(16).padStart(2, '0')).join(''); };
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Chips or sparks flying from a point in the shop. */
export const Sparks = ({ at: [x, y], t, c = '#f59e0b', dir = 1, size = 1 }: { at: [number, number]; t: number; c?: string; dir?: number; size?: number }) => <g>{seq(9).map(i => { const k = (t * 2.2 + i / 9) % 1, a = -0.35 - (i % 5) * 0.32; return <circle key={i} cx={x + dir * Math.cos(a) * k * 26 * size} cy={y + (Math.sin(a) * k * 26 + k * k * 30) * size} r={(1.7 * (1 - k) + 0.4) * size} fill={c} opacity={1 - k} />; })}</g>;
/** Set by a machine page that has just opened: the first picture shows the whole machine, then moves in. */
export const Opening = createContext<{ done: boolean; /** True while the shift is paused. */ paused: () => boolean } | null>(null);
const HOLD = 0.8, MOVE = 1.6;
/** The far view, widened to the shape of the near one so the picture keeps its height. */
const widen = (far: number[], near: number[]) => { const k = near[2] / near[3], w = Math.max(far[2], far[3] * k), h = w / k; return [far[0] + (far[2] - w) / 2, far[1] + (far[3] - h) / 2, w, h]; };
/** Which part of the drawing to show. The move runs outside React, so it stays smooth. */
function useZoom(far: string, near: string, zoom?: boolean) {
  const o = useContext(Opening), ref = useRef<SVGSVGElement>(null), b = near.split(' ').map(Number);
  const [a] = useState(() => (zoom && far && o && !o.done && !matchMedia('(prefers-reduced-motion: reduce)').matches ? widen(far.split(' ').map(Number), b) : null));
  useEffect(() => {
    if (!a || !o) { if (o && zoom && far) o.done = true; return; }
    let id = 0, last = performance.now(), t = 0;
    // Someone already working gets the close view sooner.
    const hurry = () => { if (!o.paused()) t = Math.max(t, HOLD); };
    const go = (now: number) => {
      if (!o.paused()) t += Math.min(0.05, (now - last) / 1000); last = now;
      const p = Math.max(0, Math.min(1, (t - HOLD) / MOVE)), e = p * p * (3 - 2 * p);
      ref.current?.setAttribute('viewBox', a.map((v, i) => v + (b[i] - v) * e).join(' '));
      if (p < 1) id = requestAnimationFrame(go); else o.done = true;
    };
    id = requestAnimationFrame(go); addEventListener('pointerdown', hurry);
    return () => { cancelAnimationFrame(id); removeEventListener('pointerdown', hurry); };
  }, []);
  return { ref, viewBox: a ? a.join(' ') : zoom ? near : far };
}
/** The frame: a piece of shop floor with its joints and a yellow line round the machine. `near` moves in on the work. */
function View({ label, far, near, zoom, w = 2.5, d = 1.5, children }: { label: string; far: string; near: string; zoom?: boolean; w?: number; d?: number; children: ReactNode }) {
  const box = useZoom(far, near, zoom);
  return <svg {...box} className={zoom ? 'block w-full bg-[#ddd8cd] short:max-h-[84px]' : 'block w-full h-full bg-[#ddd8cd]'} role="img" aria-label={label} style={zoom ? undefined : { overflow: 'visible' }}>
    <rect x="-1500" y="-1500" width="3000" height="3000" fill="#ddd8cd" />{seq(15).map(i => <path key={i} d={`M${iso(-9 + i * 1.6, -9).join(' ')}L${iso(-9 + i * 1.6, 13).join(' ')}M${iso(-9, -9 + i * 1.6).join(' ')}L${iso(13, -9 + i * 1.6).join(' ')}`} stroke="#c9c3b6" strokeWidth="1" />)}
    <polygon points={pts([-0.35, -0.35], [w + 0.35, -0.35], [w + 0.35, d + 0.4], [-0.35, d + 0.4])} fill="#ebe7de" stroke="#eab308" strokeWidth="3" /><Soft x={0} y={0} w={w} d={d} />{children}</svg>;
}
type Frame = { label: string; zoom?: boolean };

/** `r` is the bar as it arrived and `cut` its new size, turned from the right-hand end up to `at` (0 to 1). */
export function LatheView({ r, cut, at, t, on, cool, smooth, ...f }: Frame & { r: number; cut: number; at: number; t: number; on: boolean; cool?: boolean; smooth?: number }) {
  const X0 = 1.04, X1 = 1.84, x = mix(X1, X0 + 0.06, at), y = 0.8, z = 1.02, turn = on ? t * 11 : 0.4, edge = y + (at > 0 ? cut : r);
  // Marks on the bar travel round it, so it visibly spins.
  const Spin = ({ a, b, q }: { a: number; b: number; q: number }) => b - a < 0.02 ? null : <>{seq(6).map(i => { const g = turn + (i * Math.PI) / 3, o = Math.sin(g) * 0.47 * q * U * 1.85, [m, n] = iso(a, y, z), [k, l] = iso(b, y, z); return Math.cos(g) > 0 && <line key={i} x1={m} y1={n + o} x2={k} y2={l + o} stroke={i % 2 ? '#fff' : '#475569'} strokeOpacity={0.5 * Math.cos(g)} strokeWidth="1.8" />; })}</>;
  const tip = iso(x, edge, z - 0.02);
  return <View {...f} far="-132 -76 300 172" near="-46 -37 176 71" w={2.6}>
    <Box x={0} y={0.32} w={0.75} d={0.85} h={0.42} c="#0a6f88" /><Box x={1.85} y={0.32} w={0.7} d={0.85} h={0.42} c="#0a6f88" /><Box x={0.05} y={0.4} z={0.16} w={2.45} d={0.62} h={0.1} c="#475569" /><Box x={-0.02} y={0.28} z={0.42} w={2.62} d={1.1} h={0.2} c="#0e8aa8" /><Front x={0} y={1.17}><Vents a={0.12} b={0.09} w={0.5} n={4} /></Front>
    {[0.42, 0.94].map(o => <Box key={o} x={0.8} y={o} z={0.62} w={1.75} d={0.1} h={0.07} c="#d5dee7" />)}
    <Box x={0} y={0.32} z={0.62} w={0.84} d={0.84} h={0.9} c="#e4eaf0" /><Front x={0} y={1.16} z={0.62}><rect x=".08" y=".48" width=".66" height=".34" rx=".04" fill="#22303d" /><rect x=".12" y=".55" width=".3" height=".2" fill={on ? '#5eead4' : '#3c5566'} />{['#22c55e', '#f59e0b', '#dc2626'].map((c, i) => <circle key={c} cx={0.5 + i * 0.09} cy=".65" r=".032" fill={c} />)}<circle cx=".22" cy=".22" r=".11" fill="#94a3b8" stroke="#475569" strokeWidth=".03" /><circle cx=".55" cy=".22" r=".08" fill="#94a3b8" stroke="#475569" strokeWidth=".03" /></Front>
    <Bar x={0.84} y={y} z={z} l={0.2} r={0.34} c="#5b6876" end="#76858f" /><Side x={X0} y={y} z={z}>{[30, 150, 270].map(a => <rect key={a} x="-.055" y=".1" width=".11" height=".22" rx=".02" fill="#26313c" transform={`rotate(${a - (turn * 180) / Math.PI})`} />)}</Side>
    <Bar x={X0} y={y} z={z} l={x - X0} r={r} c="#94a3b3" end="#c3ced9" /><Spin a={X0} b={x} q={r} />
    {at > 0 && <><Bar x={x} y={y} z={z} l={X1 - x} r={cut} c={blend('#a9b6c3', '#e2e9f0', smooth ?? 1)} /><Spin a={x} b={X1} q={cut} /></>}
    <Bar x={X1} y={y} z={z} l={0.18} r={0.055} c="#64748b" /><Box x={2.0} y={0.5} z={0.62} w={0.5} d={0.56} h={0.66} c="#dbe3ea" /><Side x={2.5} y={y} z={1.0}><circle r=".17" fill="none" stroke="#334155" strokeWidth=".05" /><path d="M-.17 0h.34M0 -.17v.34" stroke="#334155" strokeWidth=".03" /></Side>
    {on && cool && <path d={`M${tip[0] - 4} ${tip[1] - 40}L${tip[0] - 7} ${tip[1] - 6}h9L${tip[0]} ${tip[1] - 40}z`} fill="#38bdf8" opacity=".6" />}{cool !== undefined && <path d={`M${tip[0] + 22} ${tip[1] - 60}Q${tip[0]} ${tip[1] - 62} ${tip[0] - 2} ${tip[1] - 40}`} fill="none" stroke="#475569" strokeWidth="4" strokeLinecap="round" />}
    <Box x={x - 0.17} y={edge + 0.1} z={0.62} w={0.36} d={0.3} h={0.26} c="#3f4d5a" /><Box x={x - 0.13} y={edge + 0.12} z={0.88} w={0.28} d={0.24} h={0.16} c="#26333f" /><Box x={x - 0.05} y={edge} z={0.95} w={0.1} d={0.26} h={0.07} c="#f59e0b" flat />
    {on && <Sparks at={tip} t={t} />}<Tower x={0.2} y={0.5} z={1.52} phase={on ? 'run' : 'idle'} /></View>;
}

/** `heat` 0 to 1, `down` how far the ram has come, `flat` how far the metal is pressed. */
export function ForgeView({ heat, down, flat, hit, t, ...f }: Frame & { heat: number; down: number; flat: number; hit?: boolean; t: number }) {
  const h = mix(0.36, 0.13, flat), w = mix(0.3, 0.6, flat), top = 0.84 + h, ram = mix(1.44, top, down), hot = heat < 0.5 ? blend('#7f8b98', '#e0480c', heat * 2) : blend('#e0480c', '#ffd36b', heat * 2 - 1), [a, b] = iso(1.16, 0.7, 0.95);
  const Post = ({ k }: { k: number }) => <><Box x={k} y={0.24} z={0.5} w={0.34} d={0.56} h={1.65} c="#8a99a9" /><Front x={k} y={0.8} z={0.5}><Hazard a={0} b={0.04} w={0.34} h={0.14} /><Bolts at={[[0.06, 0.3], [0.28, 0.3], [0.06, 1.5], [0.28, 1.5]]} /></Front></>;
  return <View {...f} far="-140 -108 330 189" near="-62 -48 196 79" w={2.3}>
    <Box x={0.05} y={0} w={2.2} d={1.45} h={0.14} c="#5d6b79" /><Box x={0.2} y={0.1} z={0.14} w={1.9} d={1.25} h={0.36} c="#6d7c8b" /><Front x={0.2} y={1.35} z={0.14}><Bolts at={[[0.12, 0.08], [0.6, 0.08], [1.2, 0.08], [1.78, 0.08]]} /></Front><Post k={0.25} />
    <Box x={0.74} y={0.3} z={0.5} w={0.84} d={0.8} h={0.34} c="#46535f" /><ellipse cx={a} cy={b} rx="50" ry="28" fill="url(#a-glow)" opacity={heat} /><Box x={1.16 - w / 2} y={0.7 - w / 2} z={0.84} w={w} d={w} h={h} c={hot} /><ellipse cx={a} cy={b} rx="34" ry="20" fill="url(#a-glow)" opacity={heat * 0.8} />
    <Cyl x={1.16} y={0.66} z={ram + 0.36} r={0.15} h={Math.max(0.1, 2.1 - ram - 0.36)} c="#cfd8e1" /><Box x={0.84} y={0.38} z={ram} w={0.64} d={0.64} h={0.38} c="#596775" />
    {hit && <><Sparks at={[a + 14, b]} t={t} c="#ffb020" size={1.5} /><Sparks at={[a - 14, b]} t={t} c="#ffb020" dir={-1} size={1.5} /></>}<Post k={1.7} />
    <Box x={0.15} y={0.12} z={2.1} w={2} d={0.8} h={0.46} c="#e07a35" /><Front x={0.15} y={0.92} z={2.1}><Gauge a={0.26} b={0.23} r={0.11} /><text transform="translate(.56 .15) scale(1 -1)" fontSize=".24" fontWeight="800" fill="#fff" fillOpacity=".92">250 T</text></Front><Cyl x={1.16} y={0.5} z={2.56} r={0.26} h={0.3} c="#7f8e9d" /></View>;
}

/** The mould is cut open at the front, so the metal can be seen rising inside. */
export function CastView({ tilt, fill, flow, cool, splash, ...f }: Frame & { tilt: number; fill: number; flow: number; cool?: number; splash?: boolean }) {
  const clip = 'c' + useId().replace(/\W/g, ''), hollow = 'M.12 .16h1.06v.46h-.4v.3h-.26v-.3h-.4z', metal = blend('#ff9a2e', '#cbd5e1', cool ?? 0), [hx, hy] = iso(1.72, 1.05, 0.92), lx = hx - 3, ly = hy - 38;
  return <View {...f} far="-140 -92 330 189" near="-92 -38 298 120" w={2.4}>
    <Box x={0} y={0} w={1} d={1.1} h={1.35} c="#b5573a" /><Front x={0} y={1.1}>{seq(8).map(r => <g key={r}><path d={`M0 ${r * 0.165}h1`} stroke="#6d2c1b" strokeOpacity=".55" strokeWidth=".022" />{seq(4).map(i => <path key={i} d={`M${0.12 + i * 0.27 + (r % 2) * 0.12} ${r * 0.165}v.165`} stroke="#6d2c1b" strokeOpacity=".5" strokeWidth=".02" />)}</g>)}<path d="M.16 .16v.4a.34 .36 0 0 0 .68 0v-.4z" fill="#3b4652" /><path d="M.23 .22v.33a.27 .29 0 0 0 .54 0v-.33z" fill="url(#a-h)" className="arc" /></Front><Side x={1} y={0}>{seq(8).map(r => <path key={r} d={`M0 ${r * 0.165}h1.1`} stroke="#4a1c10" strokeOpacity=".55" strokeWidth=".022" />)}</Side><Box x={-0.03} y={-0.03} z={1.3} w={1.06} d={1.16} h={0.1} c="#56636f" /><Cyl x={0.5} y={0.45} z={1.4} r={0.2} h={0.8} c="#93a1b0" top="#26313c" />
    <Box x={0.98} y={0.7} w={1.46} d={0.76} h={0.1} c="#64748b" /><Box x={1.07} y={0.75} z={0.1} w={1.3} d={0.62} h={0.8} c="#c9a26d" /><Top x={1.07} y={0.75} z={0.9}><ellipse cx=".65" cy=".31" rx=".15" ry=".14" fill="#5f4a30" /><ellipse cx=".65" cy=".31" rx=".11" ry=".1" fill={fill > 0.75 ? metal : '#3a2c1b'} /></Top>
    <Front x={1.07} y={1.37} z={0.1}><clipPath id={clip}><path d={hollow} /></clipPath><path d={hollow} fill="#4a3824" stroke="#8f7750" strokeWidth=".03" /><rect x="0" y="-.1" width="1.3" height={0.26 + 0.76 * fill} fill={metal} clipPath={`url(#${clip})`} />{fill > 0 && fill < 0.65 && flow > 0.02 && <rect x={0.65 - flow * 0.06} y={0.16 + 0.76 * fill} width={0.12 * flow} height={0.8 - 0.76 * fill} fill="#ffb74d" />}<path d="M0 .39h.12M1.18 .39h.12" stroke="#8f7750" strokeWidth=".025" /></Front>
    <path d={`M${lx - 26} ${ly - 74}V${ly - 24}`} stroke="#475569" strokeWidth="3" />{flow > 0.02 && fill < 1 && <path d={`M${lx - 1} ${ly - 2}Q${hx} ${ly + 4} ${hx} ${hy}`} fill="none" stroke="#ffb039" strokeWidth={2 + flow * 7} strokeLinecap="round" />}
    <g transform={`translate(${lx} ${ly}) rotate(${tilt * 44})`}><g transform="translate(-23 9) scale(1.4)"><path d="M-15 -10h30l-5 22h-20z" fill="#5b6876" /><path d="M-15 -10h30l-5 22h-20z" fill="url(#a-c)" /><path d="M-13.5 -2h27" stroke="#2d3843" strokeWidth="2" /><path d="M-15 -8a15 15 0 0 1 30 0" fill="none" stroke="#334155" strokeWidth="2.4" /><ellipse cy="-10" rx="15" ry="5" fill="#3b4652" /><ellipse cy="-9.6" rx="12.4" ry="3.8" fill="url(#a-h)" /></g></g>
    {splash && <Sparks at={[hx, hy]} t={performance.now() / 1000} c="#ff7a1a" size={0.8} />}</View>;
}

/** The pocket is cut round its edge. `probe` is how far the red dot is from the line, or null once it is found. */
export function MillView({ part = 'plate', probe, path, cutting, t, lift = 0, ...f }: Frame & { part?: PartId; probe: number | null; path: number; cutting: boolean; t: number; lift?: number }) {
  const c = PART_COLOUR[part], X = 0.55, Y = 0.5, W = 1.06, D = 0.72, Z = 0.72, H = 0.26, top = Z + H, px = 0.16, py = 0.15, pw = W - 0.32, pd = D - 0.3, r = Math.min(0.9999, path) * 4, k = Math.floor(r), q = r - k, cx = px + [q * pw, pw, pw - q * pw, 0][k], cy = py + [0, q * pd, pd, pd - q * pd][k];
  const sx = X + (probe === null ? cx : px + probe), sy = Y + (probe === null ? cy : D / 2), tip = top + (probe === null ? lift - (path > 0 ? 0.05 : -0.05) : 0.04), done = path >= 1;
  const d = `M${px} ${py}` + (done ? `h${pw}v${pd}h-${pw}z` : [`h${k > 0 ? pw : q * pw}`, k > 0 ? `v${k > 1 ? pd : q * pd}` : '', k > 1 ? `h-${k > 2 ? pw : q * pw}` : '', k > 2 ? `v-${q * pd}` : ''].join(''));
  return <View {...f} far="-140 -96 330 189" near="-70 -44 196 79" w={2.2} d={1.4}>
    <Box x={0} y={0.05} w={2.15} d={1.3} h={0.4} c="#36444f" /><Box x={0} y={0.05} z={0.4} w={2.15} d={0.3} h={1.75} c="#e9eef3" /><Band x={0} y={0.05} z={1.93} w={2.15} d={0.3} h={0.12} c="#0f766e" /><Front x={0} y={0.35} z={0.4}><rect x=".12" y=".12" width="1.9" height="1.3" rx=".04" fill="#3b4b59" />{seq(12).map(i => <path key={i} d={`M.12 ${0.2 + i * 0.1}h1.9`} stroke="#22303d" strokeWidth=".02" />)}</Front>
    <Box x={0.1} y={0.42} z={0.4} w={1.95} d={0.88} h={0.12} c="#8b98a5" /><Top x={0.1} y={0.42} z={0.52}>{[0.16, 0.44, 0.72].map(i => <path key={i} d={`M0 ${i}h1.95`} stroke="#26313c" strokeOpacity=".55" strokeWidth=".05" />)}</Top>
    <Box x={X - 0.16} y={Y - 0.03} z={0.52} w={0.16} d={D + 0.06} h={0.36} c="#64748b" /><Box x={X} y={Y + 0.05} z={0.52} w={W} d={D - 0.1} h={0.2} c="#56636f" /><Box x={X} y={Y} z={Z} w={W} d={D} h={H} c={c} />
    <Top x={X} y={Y} z={top}>{path <= 0 && <rect x={px} y={py} width={pw} height={pd} fill="none" stroke="#fff" strokeWidth=".02" strokeDasharray=".07 .05" />}{path > 0 && <><path d={d} fill="none" stroke={shade(c, 0.32)} strokeWidth=".17" strokeLinejoin="round" strokeLinecap="round" /><path d={d} transform="translate(.022 .022)" fill="none" stroke={shade(c, 0.62)} strokeWidth=".12" strokeLinejoin="round" strokeLinecap="round" /></>}
      {probe !== null && <path d={`M${px} -.14v${D + 0.28}`} stroke="#fff" strokeWidth=".085" />}{probe !== null && <path d={`M${px} -.14v${D + 0.28}`} stroke="#16a34a" strokeWidth=".05" />}</Top>
    <Box x={X + W} y={Y - 0.03} z={0.52} w={0.16} d={D + 0.06} h={0.36} c="#64748b" />
    {probe !== null ? (() => { const [a, b] = iso(sx, sy, top + 0.03); return <><Cyl x={sx} y={sy} z={top + 0.5} r={0.13} h={0.14} c="#cbd5e1" /><path d={`M${a} ${b}v-21`} stroke="#f8fafc" strokeWidth="3" /><circle data-dot={probe.toFixed(3)} cx={a} cy={b} r="5" fill="#ef4444" stroke="#fff" strokeWidth="1.2" /></>; })()
      : <><Cyl x={sx} y={sy} z={tip} r={0.06} h={0.36} c="#dbe3ea" />{(() => { const [a, b] = iso(sx, sy, tip); return <g stroke="#475569" strokeWidth="1.6">{seq(3).map(i => { const o = cutting ? (t * 60 + i * 5) % 15 : i * 5; return <path key={i} d={`M${a - 3.4} ${b - o}l6.8 -3.4`} />; })}</g>; })()}<Cyl x={sx} y={sy} z={tip + 0.34} r={0.1} h={0.12} c="#475569" /><Cyl x={sx} y={sy} z={tip + 0.46} r={0.16} h={Math.max(0.1, 1.62 - tip - 0.46)} c="#cbd5e1" />{cutting && <Sparks at={iso(sx, sy, top)} t={t} c="#0e7490" />}</>}
    <Box x={sx - 0.24} y={0.35} z={1.6} w={0.48} d={sy - 0.35 + 0.2} h={0.48} c="#e9eef3" /><Band x={sx - 0.24} y={0.35} z={1.72} w={0.48} d={sy - 0.35 + 0.2} h={0.14} c="#0f766e" /><Tower x={1.95} y={0.2} z={2.15} phase={cutting ? 'run' : 'idle'} /></View>;
}

/** `bead` is the seam so far, one entry per blob: 0 good, 1 too fat, -1 too thin. */
export function WeldView({ at, bead, arc, gap = 0, t, part, ...f }: Frame & { at: number; bead: number[]; arc: boolean; gap?: number; t: number; part?: PartId }) {
  const X0 = 0.52, L = 1.36, Y = 0.88, Z = 0.72, [a, b] = iso(X0 + at * L, Y, Z), [q, r] = iso(2.25, 0.3, 0.75), c = part ? blend(PART_COLOUR[part], '#aebac6', 0.72) : '#aebac6', ex = q - 8, ey = r - 56, hx = a + 13, hy = b - 33;
  return <View {...f} far="-140 -86 330 189" near="-58 -38 196 79">
    <Box x={0} y={0} w={2.5} d={0.08} h={1.75} c="#7d8a97" /><Front x={0} y={0.08}>{seq(9).map(i => <rect key={i} x={0.04 + i * 0.27} y=".08" width=".25" height="1.58" rx=".02" fill={i % 2 ? '#8f6fd6' : '#a487e6'} fillOpacity=".88" />)}</Front><Box x={0} y={0.08} w={0.08} d={1.2} h={1.75} c="#7d8a97" /><Side x={0.08} y={0.08}>{seq(4).map(i => <rect key={i} x={0.05 + i * 0.29} y=".08" width=".27" height="1.58" rx=".02" fill={i % 2 ? '#7d5fc2' : '#8f73d2'} fillOpacity=".88" />)}</Side>
    <Cyl x={0.36} y={0.34} r={0.11} h={0.95} c="#2f6f4f" /><Cyl x={0.36} y={0.34} z={0.95} r={0.05} h={0.12} c="#d9b44a" />
    {[[0.4, 1.32], [2.0, 1.32], [2.0, 0.46]].map(([p, s]) => <Box key={`${p}${s}`} x={p} y={s} w={0.1} d={0.1} h={0.55} c="#46535f" flat />)}<Box x={0.32} y={0.36} z={0.54} w={1.8} d={1.08} h={0.1} c="#76848f" /><Top x={0.32} y={0.36} z={0.64}>{seq(10).map(i => <path key={i} d={`M${0.12 + i * 0.17} .06v.96`} stroke="#26313c" strokeOpacity=".5" strokeWidth=".035" />)}</Top>
    <Box x={X0 - 0.06} y={Y - 0.4 - gap} z={0.64} w={L + 0.12} d={0.4} h={0.08} c={c} /><Box x={X0 - 0.06} y={Y + gap} z={0.64} w={L + 0.12} d={0.4} h={0.08} c={shade(c, 0.94)} />
    {gap < 0.01 && <path d={`M${iso(X0 - 0.06, Y, Z).join(' ')}L${iso(X0 + L + 0.06, Y, Z).join(' ')}`} stroke="#26313c" strokeWidth="2" strokeDasharray="5 3" />}{bead.map((v, i) => { const [m, n] = iso(X0 + (i / 60) * L, Y, Z); return <ellipse key={i} cx={m} cy={n - 0.6} rx={v > 0 ? 5.6 : v < 0 ? 2.4 : 4} ry={v > 0 ? 3.6 : v < 0 ? 1.4 : 2.6} fill={i > bead.length - 7 && arc ? '#ff9a4d' : v ? '#8a6a5a' : '#64748b'} stroke="#3f4d5a" strokeWidth=".8" />; })}
    <Cyl x={2.25} y={0.3} r={0.19} h={0.72} c="#f59e0b" /><path d={`M${q} ${r - 4}L${ex} ${ey}L${hx} ${hy}`} fill="none" stroke="#b45309" strokeWidth="14" strokeLinejoin="round" strokeLinecap="round" /><path d={`M${q - 1.5} ${r - 5}L${ex - 1.5} ${ey - 1}L${hx - 1} ${hy - 1.5}`} fill="none" stroke="#fbab32" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" /><circle cx={ex} cy={ey} r="6" fill="#26313c" /><circle cx={ex} cy={ey} r="2.4" fill="#94a3b8" /><path d={`M${hx} ${hy}L${a + 3} ${b - 5}`} stroke="#26313c" strokeWidth="6" strokeLinecap="round" />
    {arc && <><circle className="arc" cx={a} cy={b} r="24" fill="url(#a-arc)" /><Sparks at={[a, b]} t={t} c="#ffd166" /></>}</View>;
}

const Bench2 = () => <>{[[0.12, 1.1], [2.0, 1.1], [2.0, 0.24]].map(([p, s]) => <Box key={`${p}${s}`} x={p} y={s} w={0.12} d={0.12} h={0.5} c="#46535f" flat />)}<Box x={0.06} y={0.16} z={0.5} w={2.12} d={1.16} h={0.11} c="#c0925b" /><Top x={0.06} y={0.16} z={0.61}>{seq(4).map(i => <path key={i} d={`M0 ${0.23 + i * 0.23}h2.12`} stroke="#6f4a22" strokeOpacity=".4" strokeWidth=".02" />)}</Top></>;
/** The press: `down` 0 to 1 is how far the bearing has gone on. */
export function PressView({ down, names, ...f }: Frame & { down: number; names?: boolean }) {
  const X = 1.05, Y = 0.78, z = mix(1.5, 1.14, down), [a, b] = iso(X, Y, z + 0.06), [m, n] = iso(X, Y, 0.92);
  return <View {...f} far="-140 -92 330 189" near="-78 -52 196 79" w={2.2}>
    <Bench2 />{!names && [['#2563eb', 0.72], ['#eab308', 0.98]].map(([c, k]) => <Box key={k} x={0.16} y={k as number} z={0.61} w={0.4} d={0.22} h={0.16} c={c as string} />)}
    <Box x={0.78} y={0.5} z={0.61} w={1.0} d={0.56} h={0.12} c="#46535f" /><Box x={1.52} y={0.5} z={0.73} w={0.26} d={0.4} h={1.42} c="#4f46e5" />
    <Cyl x={X} y={Y} z={0.73} r={0.1} h={0.08} c="#94a3b8" /><Cyl x={X} y={Y} z={0.8} r={0.21} h={0.24} c="#db2777" /><Cyl x={X} y={Y} z={1.04} r={0.095} h={0.56} c="#c4ced8" /><Cyl x={X} y={Y} z={z} r={0.18} h={0.12} c="#e2e8f0" top="#94a3b8" /><Cyl x={X} y={Y} z={z + 0.12} r={0.092} h={Math.max(0.01, 1.6 - z - 0.12)} c="#c4ced8" />
    <Cyl x={X} y={Y} z={z + 0.12} r={0.13} h={Math.max(0.1, 0.34)} c="#64748b" /><Cyl x={X} y={Y} z={z + 0.46} r={0.075} h={Math.max(0.05, 2.15 - z - 0.46)} c="#dbe3ea" /><Box x={0.8} y={0.5} z={2.1} w={0.98} d={0.4} h={0.3} c="#4f46e5" /><Front x={0.8} y={0.9} z={2.1}><Gauge a={0.72} b={0.15} /><Bolts at={[[0.08, 0.07], [0.08, 0.23]]} /></Front>
    {names && <g fontSize="9.5" fontWeight="800" fill="#182230" paintOrder="stroke" stroke="#fff" strokeWidth="3" strokeLinejoin="round"><path d={`M${a - 13} ${b}H${a - 28}M${m - 16} ${n}H${m - 30}`} stroke="#182230" strokeWidth="1.6" /><text x={a - 31} y={b + 3} textAnchor="end">Bearing</text><text x={m - 33} y={n + 3} textAnchor="end">Shaft</text></g>}</View>;
}
/** The closed gearbox with its four bolts. `next` is the one to tighten, and a dashed line runs to it from the last. */
export function CoverView({ tight, next, line, onBolt, ...f }: Frame & { tight: number[]; next: number; line: boolean; onBolt: (i: number) => void }) {
  const X = 0.35, Y = 0.32, W = 1.5, D = 0.86, Z = 1.16, at = [[0.16, 0.16], [W - 0.16, 0.16], [W - 0.16, D - 0.16], [0.16, D - 0.16]].map(([a, b]) => iso(X + a, Y + b, Z + 0.06));
  return <View {...f} far="-140 -76 330 189" near="-66 -42 196 79" w={2.2}>
    <Bench2 /><Box x={X - 0.06} y={Y - 0.04} z={0.61} w={W + 0.12} d={D + 0.08} h={0.09} c="#7a4c06" /><Box x={X} y={Y} z={0.7} w={W} d={D} h={0.38} c="#a16207" /><Front x={X} y={Y + D} z={0.7}><circle cx=".75" cy=".19" r=".14" fill="#db2777" stroke="#4a2c02" strokeWidth=".03" /><circle cx=".75" cy=".19" r=".06" fill="#c4ced8" /></Front><Box x={X - 0.02} y={Y - 0.02} z={1.08} w={W + 0.04} d={D + 0.04} h={0.08} c="#4338ca" />
    {line && next >= 0 && tight.length > 0 && <line x1={at[tight[0]][0]} y1={at[tight[0]][1]} x2={at[next][0]} y2={at[next][1]} stroke="#fff" strokeWidth="2.6" strokeDasharray="5 4" />}
    {at.map(([x, y], i) => { const ok = tight.includes(i), now = i === next && !ok; return <g key={i} onClick={() => onBolt(i)} style={{ cursor: 'pointer' }}><circle cx={x} cy={y} r="14" fill="transparent" /><path d={`M${x - 6} ${y + 2}v-${ok ? 3 : 8}h12v${ok ? 3 : 8}z`} fill="#94a3b8" /><circle cx={x} cy={y - (ok ? 2 : 7)} r={now ? 9.5 : 7.5} fill={ok ? '#15803d' : now ? '#1d6fe2' : '#475569'} stroke="#fff" strokeWidth="1.8" className={now ? 'glow' : ''} /><text x={x} y={y - (ok ? 2 : 7) + 3} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#fff">{i + 1}</text></g>; })}</View>;
}

/** The measuring table. The part comes in, is touched by the probe, and goes to the bin its verdict calls for. */
export function QcView({ part, inn, touch, out, ok, seen, ...f }: Frame & { part: PartId; inn: number; touch: number; out: number; ok: boolean; seen: boolean }) {
  const [a, b] = iso(0.85, 0.8, 0.72), [c, d] = iso(2.15, ok ? -0.1 : 1.1, 0.4), x = a - (1 - inn) * 70 + (c - a) * out, y = b - (1 - inn) * 35 + (d - b) * out - Math.sin(out * Math.PI) * 26, tip = mix(1.35, 0.98, touch);
  return <View {...f} far="-122 -84 330 189" near="-60 -40 196 79" w={2.4}>
    <Box x={0.1} y={0.3} w={1.42} d={0.92} h={0.42} c="#8593a0" /><Box x={0.02} y={0.22} z={0.42} w={1.58} d={1.08} h={0.26} c="#48535e" /><Box x={0.06} y={0.3} z={0.68} w={0.18} d={0.2} h={1.05} c="#e4eaf0" /><Box x={1.36} y={0.3} z={0.68} w={0.18} d={0.2} h={1.05} c="#e4eaf0" /><Box x={0} y={0.28} z={1.68} w={1.62} d={0.26} h={0.24} c="#dbe3ea" /><Front x={0} y={0.54} z={1.68}><path d="M.08 .12h1.46" stroke="#0f766e" strokeWidth=".07" /></Front>
    {['#15803d', '#d08a1d', '#dc2626'].map((q, i) => <g key={q}><Box x={1.85} y={-0.35 + i * 0.6} w={0.55} d={0.45} h={0.38} c={q} /><Top x={1.85} y={-0.35 + i * 0.6} z={0.38}><rect x=".05" y=".05" width=".45" height=".35" fill="#101c26" fillOpacity=".62" /></Top></g>)}
    <g transform={`translate(${x} ${y}) scale(${mix(1.5, 0.8, out)})`} opacity={Math.min(1, inn * 3) * (out > 0.92 ? 0 : 1)}><PartShape part={part} /></g>
    <Box x={0.72} y={0.5} z={1.5} w={0.26} d={0.2} h={0.42} c="#26333f" /><Cyl x={0.85} y={0.68} z={tip + 0.05} r={0.03} h={1.55 - tip} c="#cbd5e1" /><Cyl x={0.85} y={0.68} z={tip} r={0.05} h={0.06} c="#dc2626" />
    {seen && <g transform={`translate(${a} ${b - 78})`}><circle r="15" fill={ok ? '#15803d' : '#dc2626'} stroke="#fff" strokeWidth="2.5" /><path d={ok ? 'M-6 0l4 5 8 -9' : 'M-5 -5l10 10M5 -5l-10 10'} fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></g>}</View>;
}

/** Changeover: the old fixture slides off the bed, the new one comes in and is bolted down. */
export function SwapView({ prev, next, out, inn, tight, colour, label }: { prev: PartId | null; next: PartId; out: number; inn: number; tight: number; colour: string; label: string }) {
  const Kit = ({ part, x }: { part: PartId; x: number }) => { const [a, b] = iso(x + 0.45, 0.72, 0.62); return <g><Box x={x} y={0.34} z={0.5} w={0.9} d={0.76} h={0.1} c="#475569" /><Box x={x + 0.05} y={0.42} z={0.6} w={0.13} d={0.6} h={0.26} c="#64748b" /><g transform={`translate(${a} ${b}) scale(1.35)`}><PartShape part={part} /></g><Box x={x + 0.72} y={0.42} z={0.6} w={0.13} d={0.6} h={0.26} c="#64748b" /></g>; };
  return <View label={label} zoom far="" near="-56 -36 196 79" w={2.4} d={1.4}><Box x={-3} y={0.2} w={9} d={1.04} h={0.5} c={colour} />{prev && out < 1 && <Kit part={prev} x={0.8 - out * 3} />}{inn > 0 && <Kit part={next} x={0.8 + (1 - inn) * 3} />}
    {tight > 0 && [0.84, 1.62].map((x, i) => { const [a, b] = iso(x, 1.06, 0.62); return <g key={x} transform={`translate(${a} ${b}) rotate(${(i ? -1 : 1) * tight * 1080})`}><rect x="-2.4" y="-1" width="4.8" height="22" rx="2.4" fill="#f59e0b" /><circle r="6" fill="#f59e0b" /><circle r="2.6" fill="#fff" /></g>; })}</View>;
}
