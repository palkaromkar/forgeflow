import type { ReactNode } from 'react';
import { PARTS, POS_TOL, type Measure, type PartId } from './engine.ts';
import { PART_COLOUR } from './Campus.tsx';

const INK = '#182230', MUTE = '#4a5a70', OK = '#15803d', BAD = '#dc2626';
const T = ({ x, y, children, size = 14, fill = INK, a = 'middle', bold = true }: { x: number; y: number; children: ReactNode; size?: number; fill?: string; a?: 'start' | 'middle' | 'end'; bold?: boolean }) => <text x={x} y={y} fontSize={size} fill={fill} textAnchor={a} fontWeight={bold ? 700 : 500}>{children}</text>;
const Card = ({ title, label, note, children }: { title: string; label: string; note?: ReactNode; children: ReactNode }) => <figure className="m-0 rounded-xl border border-line bg-white overflow-hidden"><figcaption className="px-3 pt-2 text-[14px] font-bold">{title}</figcaption><svg viewBox="0 0 330 130" className="block w-full" role="img" aria-label={label}>{children}</svg>{note && <p className="px-3 pb-2 text-[13px] text-mute">{note}</p>}</figure>;

const turned = (p: PartId) => PARTS[p].route.includes('lathe'), milled = (p: PartId) => PARTS[p].route.includes('mill');

/** Shop drawing: the part's outline with the limits QC measures. */
export function Drawing({ part }: { part: PartId }) {
  const p = PARTS[part], col = PART_COLOUR[part], body = { fill: col, fillOpacity: 0.22, stroke: INK, strokeWidth: 2 }, name = `${p.name} drawing`;
  if (part === 'gearbox') return <Fit title={`${p.name}: bearing on its shaft`} />;
  if (turned(part)) {
    const shape = part === 'bushing' ? <><rect x="70" y="34" width="70" height="62" {...body} /><path d="M70 50h70M70 80h70" stroke={INK} strokeDasharray="6 4" /></>
      : part === 'valve' ? <path d="M44 24h16v10h76v-10h16v82h-16v-10h-76v10h-16z" {...body} /> : <path d="M28 48h34v-14h76v14h34v34h-34v14h-76v-14h-34z" {...body} />;
    return <Card title={name} label={`${p.name}, 50 mm diameter, plus or minus ${p.tol} mm, finish Ra ${p.ra}`} note={<>Diameter from <b className="num">{(50 - p.tol!).toFixed(3)}</b> to <b className="num">{(50 + p.tol!).toFixed(3)} mm</b>, grade {p.grade}.{milled(part) && ` Holes within ${POS_TOL.toFixed(2)} mm of centre.`}</>}>
      {shape}<path d="M14 65h172" stroke={MUTE} strokeDasharray="14 4 3 4" /><path d="M140 34h60M140 96h60M192 34v62" stroke={INK} fill="none" /><path d="M192 34l-4 9h8zM192 96l-4 -9h8z" fill={INK} />
      <T x={206} y={62} a="start" size={17}>Ø50</T><T x={206} y={82} a="start" size={17}>±{p.tol!.toFixed(3)}</T><path d="M96 22l6 10 12 -22h26" stroke={INK} strokeWidth="2" fill="none" /><T x={118} y={24} a="start" size={13}>Ra {p.ra}</T></Card>;
  }
  if (milled(part)) {
    const holes = [[52, 36], [148, 36], [148, 94], [52, 94]];
    return <Card title={name} label={`${p.name}, four holes, position tolerance 0.2 mm diameter, finish Ra ${p.ra}`} note={<>Each hole centre may sit up to <b className="num">{POS_TOL.toFixed(2)} mm</b> from where the drawing puts it. That is a Ø{(POS_TOL * 2).toFixed(1)} zone.</>}>
      {part === 'flange' ? <><circle cx="100" cy="65" r="58" {...body} /><circle cx="100" cy="65" r="20" fill="#fff" stroke={INK} strokeWidth="2" /></> : <><rect x="28" y="14" width="144" height="102" rx={part === 'housing' ? 14 : 4} {...body} />{part === 'housing' && <circle cx="100" cy="65" r="26" fill="#fff" stroke={INK} strokeWidth="2" />}</>}
      {holes.map(([x, y]) => { const X = part === 'flange' ? 100 + (x - 100) * 0.62 : x; return <g key={`${x}${y}`}><circle cx={X} cy={y} r="8" fill="#fff" stroke={INK} strokeWidth="2" /><path d={`M${X - 12} ${y}h24M${X} ${y - 12}v24`} stroke={MUTE} /></g>; })}
      <path d={`M${part === 'flange' ? 138 : 156} 36L190 36`} stroke={INK} /><g fill="none" stroke={INK} strokeWidth="1.5"><rect x="190" y="22" width="126" height="28" /><path d="M220 22v28M272 22v28M294 22v28" /><circle cx="205" cy="36" r="6" /><path d="M195 36h20M205 26v20" /></g><T x={246} y={41}>Ø{(POS_TOL * 2).toFixed(1)}</T><T x={283} y={41}>A</T><T x={305} y={41}>B</T><path d="M196 88l6 10 12 -22h40" stroke={INK} strokeWidth="2" fill="none" /><T x={218} y={91} a="start" size={13}>Ra {p.ra}</T></Card>;
  }
  return <Card title={name} label={`${p.name}, no machined size`} note="No machined size on this part. QC checks it for cracks and full fusion.">
    <path d="M60 18h24v72h96v24h-120z" {...body} />{p.route.includes('weld') && <><path d="M84 90v-18l18 18z" fill={INK} /><path d="M96 80L150 40h100" stroke={INK} strokeWidth="1.5" fill="none" /><path d="M180 40v20l18 -20z" fill="none" stroke={INK} strokeWidth="1.5" /><T x={254} y={36} a="start">Fillet</T><T x={254} y={54} a="start" size={13} fill={MUTE}>weld</T></>}</Card>;
}

/** The cut edge under a magnifier, against the upper and lower limit. */
export function EdgeZoom({ dia, tol }: { dia: number; tol: number }) {
  const e = (dia - 50) / tol, y = (v: number) => 65 - Math.max(-2.6, Math.min(2.6, v)) * 23, far = e > 2.6, at = y(e), inside = Math.abs(e) <= 1, col = inside ? OK : e > 1 ? '#b45309' : BAD;
  return <Card title="Cut edge, magnified" label={`Cut edge at ${dia.toFixed(3)} mm`} note={far ? 'Still far above the limits.' : inside ? '● Between the limits. Stop here.' : e > 1 ? '▲ Above the upper limit. Keep cutting.' : '■ Below the lower limit. Metal can\'t be added back.'}>
    <rect width="330" height="130" fill="#f4f6f9" /><rect x="0" y={at} width="210" height={130 - at} fill="#94a3b8" /><path d={`M0 ${at}${'l7 -2 7 2'.repeat(15)}`} stroke={INK} strokeWidth="2" fill="none" />
    <rect x="0" y={y(1)} width="210" height={y(-1) - y(1)} fill="#22c55e" opacity=".3" />{[1, -1].map(k => <g key={k}><path d={`M0 ${y(k)}h216`} stroke={OK} strokeWidth="2" strokeDasharray="7 5" /><T x={322} y={y(k) + 5} a="end" fill={OK}>{k > 0 ? 'Upper' : 'Lower'} {(50 + k * tol).toFixed(3)}</T></g>)}
    <path d={`M210 ${at}l12 -6v12z`} fill={col} /><T x={322} y={70} a="end" size={15} fill={col}>{far ? 'Above view' : dia.toFixed(3)}</T></Card>;
}

/** Where the hole centre lands inside its round tolerance zone. */
export function HoleTarget({ off }: { off: number | null }) {
  const R = 38, ok = off !== null && off <= POS_TOL, x = 85 + (off === null ? 0 : Math.min(2, off / POS_TOL) * R);
  return <Card title="Hole centre, magnified" label={off === null ? 'Work zero not set' : `Hole centre ${off.toFixed(3)} mm from true position`} note={off === null ? 'Touch off to see where the holes will land.' : ok ? '● Inside the zone. The holes will pass.' : '■ Outside the zone. Every hole shifts with the zero.'}>
    <rect width="330" height="130" fill="#f4f6f9" /><circle cx="85" cy="65" r={R} fill="#22c55e" fillOpacity=".25" stroke={OK} strokeWidth="2" strokeDasharray="7 5" /><path d="M15 65h155M85 8v114" stroke={MUTE} strokeDasharray="12 4 3 4" />
    {off !== null && <><path d={`M85 65H${x}`} stroke={ok ? OK : BAD} strokeWidth="3" /><circle cx={x} cy="65" r="6" fill={ok ? OK : BAD} stroke="#fff" strokeWidth="2" /></>}
    <T x={322} y={34} a="end" fill={OK}>Zone Ø{(POS_TOL * 2).toFixed(1)} mm</T><T x={322} y={66} a="end" size={15} fill={off === null ? MUTE : ok ? OK : BAD}>{off === null ? 'Not set' : `Off by ${off.toFixed(3)}`}</T><T x={322} y={94} a="end" size={13} fill={MUTE}>Limit {POS_TOL.toFixed(2)} mm</T></Card>;
}

/** ISO fit diagram for the bearing seat, in micrometres from 50 mm. */
export function Fit({ title = 'Why it needs a press' }: { title?: string }) {
  const y = (um: number) => 88 - um * 1.55, [bl, bh] = BEARING, [sl, sh] = SEAT;
  return <Card title={title} label={`Bearing bore ${bl} to ${bh}, shaft seat plus ${sl} to plus ${sh} micrometres`} note={<>The shaft seat is always larger than the bore, by <b className="num">{sl - bh}</b> to <b className="num">{sh - bl} µm</b>. That overlap grips the bearing.</>}>
    <path d={`M14 ${y(0)}h210`} stroke={INK} strokeWidth="1.5" /><T x={228} y={y(0) + 5} a="start" size={13}>50.000 mm</T>
    <rect x="124" y={y(sh)} width="78" height={y(sl) - y(sh)} fill="#db2777" fillOpacity=".55" stroke={INK} /><T x={163} y={y(sh) - 6} size={13}>Shaft p6</T><T x={208} y={y(sh) + 9} a="start" size={13}>+{sh}</T><T x={208} y={y(sl) + 3} a="start" size={13}>+{sl}</T>
    <rect x="28" y={y(bh)} width="78" height={y(bl) - y(bh)} fill="#94a3b8" stroke={INK} /><T x={67} y={y(bl) + 16} size={13}>Bearing bore</T><T x={112} y={y(bl) + 12} a="start" size={13}>−{-bl}</T></Card>;
}
// 50 mm normal-class bearing bore, and ISO 286 p6 for a 50 mm shaft. µm from nominal.
const BEARING = [-12, 0], SEAT = [26, 42];

/** Every measured part in order, as a share of its tolerance. */
export function MeasureChart({ data, kind, wide }: { data: Measure[]; kind: Measure['kind']; wide?: boolean }) {
  const pts = data.filter(d => d.kind === kind); if (!pts.length) return null;
  const W = wide ? 370 : 300, H = 150, L = 52, dia = kind === 'dia', y = (v: number) => dia ? 75 - Math.max(-2.4, Math.min(2.4, v)) * 27 : 136 - Math.min(2.4, v) * 50, step = Math.min(26, (W - L - 14) / Math.max(1, pts.length)), out = pts.filter(d => Math.abs(d.v) > 1).length;
  return <figure className="m-0"><figcaption className="text-[14px] font-bold">{dia ? 'Turned diameter' : 'Hole position'}<span className="font-medium text-mute">, {pts.length - out} of {pts.length} inside the limits</span></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`${dia ? 'Diameter' : 'Hole position'} of ${pts.length} parts, ${out} outside the limits`}>
      <rect x={L} y={y(1)} width={W - L} height={(dia ? y(-1) : y(0)) - y(1)} fill="#22c55e" opacity=".18" />{(dia ? [1, -1] : [1]).map(k => <path key={k} d={`M${L} ${y(k)}H${W}`} stroke={OK} strokeWidth="1.5" strokeDasharray="6 4" />)}<path d={`M${L} ${y(0)}H${W}`} stroke="#94a3b8" />
      {([[1, dia ? 'Upper' : 'Limit'], [0, dia ? 'Target' : 'Centre'], ...(dia ? [[-1, 'Lower']] : [])] as [number, string][]).map(([v, t]) => <T key={t} x={L - 6} y={y(v) + 4} a="end" size={13} fill={v ? OK : MUTE}>{t}</T>)}
      <polyline points={pts.map((d, i) => `${L + 10 + i * step},${y(d.v)}`).join(' ')} fill="none" stroke="#94a3b8" strokeWidth="1.5" />
      {pts.map((d, i) => { const X = L + 10 + i * step, Y = y(d.v); return Math.abs(d.v) > 1 ? <rect key={i} x={X - 5} y={Y - 5} width="10" height="10" fill={BAD} stroke="#fff" /> : <circle key={i} cx={X} cy={Y} r="4.5" fill="#1d6fe2" stroke="#fff" />; })}</svg></figure>;
}
