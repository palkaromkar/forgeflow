import { useState } from 'react';
import { CONTRACTS, PARTS, STATIONS, capOf, flowsOf, setupOf, takt, type PartId, type Report, type Sim, type StationId } from './engine.ts';

/* Value stream map drawn with the standard symbols, one product family at a time. */
const INK = '#182230', GAP = 100, BOX = 132, PITCH = GAP + BOX, LEFT = 14, HIGH = 474, LOW = 508;
const sec = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)} s`;

const Factory = ({ x, y, name, lines }: { x: number; y: number; name: string; lines: string[] }) => <g><path d={`M${x} ${y + 62}v-42l22 -18v18l22 -18v18l22 -18v18l22 -18v18l22 -18v60z`} fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><text x={x + 55} y={y + 46} textAnchor="middle" fontWeight="800">{name}</text>
  {lines.map((l, i) => <text key={l} x={x + 55} y={y + 82 + i * 18} textAnchor="middle">{l}</text>)}</g>;
const Triangle = ({ x, y, n }: { x: number; y: number; n: number }) => <g><path d={`M${x} ${y}l25 43h-50z`} fill="#fde68a" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><text x={x} y={y + 36} textAnchor="middle" fontWeight="800" fontSize="17">I</text><text x={x} y={y + 61} textAnchor="middle" fontWeight="700">{n.toFixed(1)} pcs</text></g>;
const Push = ({ x, y, w }: { x: number; y: number; w: number }) => { const n = Math.floor((w - 18) / 14); return <g stroke={INK} strokeWidth="1.5"><path d={`M${x} ${y - 7}h${w - 18}v-6l18 13 -18 13v-6h-${w - 18}z`} fill="#fff" />{Array.from({ length: n }, (_, i) => i % 2 === 0 && <rect key={i} x={x + i * 14} y={y - 7} width="14" height="14" fill={INK} />)}</g>; };
const Fifo = ({ x, y, w, max }: { x: number; y: number; w: number; max: number }) => <g><path d={`M${x} ${y - 17}h${w}M${x} ${y + 17}h${w}`} stroke={INK} strokeWidth="2" /><path d={`M${x + 4} ${y}h${w - 14}`} stroke={INK} strokeWidth="2" markerEnd="url(#tip)" /><text x={x + w / 2} y={y - 4} textAnchor="middle" fontWeight="800" fontSize="13">FIFO</text><text x={x + w / 2} y={y + 35} textAnchor="middle" fontSize="14">max {max}</text></g>;
const Truck = ({ x, y }: { x: number; y: number }) => <g fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round"><rect x={x - 25} y={y - 13} width="32" height="22" /><path d={`M${x + 7} ${y - 6}h10l8 8v7h-18z`} /><circle cx={x - 15} cy={y + 11} r="5" /><circle cx={x + 14} cy={y + 11} r="5" /></g>;
const Operator = ({ x, y }: { x: number; y: number }) => <g fill="none" stroke={INK} strokeWidth="2"><circle cx={x} cy={y} r="6" /><path d={`M${x - 11} ${y - 3}a11 11 0 0 0 22 0`} /></g>;
const Burst = ({ x, y, a, b, w = 62 }: { x: number; y: number; a: string; b: string; w?: number }) => <g><polygon points={Array.from({ length: 28 }, (_, i) => { const t = (i / 28) * Math.PI * 2, k = i % 2 ? 0.84 : 1; return `${(x + Math.cos(t) * w * k).toFixed(1)},${(y + Math.sin(t) * 32 * k).toFixed(1)}`; }).join(' ')} fill="#fff7d6" stroke="#b45309" strokeWidth="2" strokeLinejoin="round" /><text x={x} y={y - 2} textAnchor="middle" fontSize="13" fontWeight="800" fill="#92400e">{a}</text><text x={x} y={y + 13} textAnchor="middle" fontSize="13" fill="#92400e">{b}</text></g>;

export default function Vsm({ sim, r }: { sim: Sim; r: Report }) {
  const qty = (p: PartId) => sim.orders.reduce((n, o) => n + (o.part === p ? o.qty : 0), 0);
  // An assembled product has one map per kit part. They share the steps from Assembly on.
  const flows = [...new Set(CONTRACTS[sim.contract].orders.map(o => o[0]))].sort((a, b) => qty(b) - qty(a)).flatMap(flowsOf), [pick, setPick] = useState(flows[0].key);
  const title = (f: typeof flows[0]) => (f.from === f.part ? PARTS[f.part].name : `${PARTS[f.part].name}: ${f.from} path`), flow = flows.find(f => f.key === pick) ?? flows[0], { part, route } = flow, mate = PARTS[part].kit?.find(k => k !== flow.from), v = sim.vsm[flow.key], n = v?.n ?? 0, ends = LEFT + route.length * PITCH, W = ends + GAP + 146, mid = ends + 62;
  const wait = (i: number) => (n ? v!.wait[i] / n : 0), work = (i: number) => (n ? v!.work[i] / n : 0), stock = (i: number) => (v?.inv[i] ?? 0) / Math.max(1, sim.t);
  const lead = n ? v!.lead / n : 0, va = n ? v!.va / n : 0, st = (id: StationId) => r.stations.find(x => x.id === id)!;
  const worst = route.map((_, i) => i).reduce((a, b) => (wait(b) > wait(a) ? b : a), 0), slowest = route.filter(id => id !== 'qc').reduce((a, b) => (sim.st[b].setup > sim.st[a].setup ? b : a)), first = LEFT + GAP + BOX / 2, pc = (LEFT + 110 + mid - 55) / 2 - 88;
  return <div>
    {flows.length > 1 && <div className="flex flex-wrap gap-1.5 mt-3">{flows.map(p => <button key={p.key} aria-pressed={p === flow} onClick={() => setPick(p.key)} className="min-h-[44px] px-3.5 rounded-xl border-2 font-bold text-[14px] cursor-pointer" style={{ borderColor: p === flow ? '#1d6fe2' : '#d5dce6', background: p === flow ? '#eff6ff' : '#fff' }}>{title(p)}</button>)}</div>}
    <div data-wide="1" className="overflow-x-auto mt-3" tabIndex={0} aria-label="Value stream map, scrolls sideways">
      <svg viewBox={`0 0 ${W} 540`} style={{ width: '100%', maxWidth: W, minWidth: W * 0.86 }} fontSize="15" fill={INK} role="img" aria-label={`Value stream map for ${title(flow)}: ${route.map((id, i) => `wait ${sec(wait(i))}, ${STATIONS[id].name} ${sec(work(i))}`).join(', ')}. Lead time ${sec(lead)}.`}>
        <defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0l10 5 -10 5z" fill={INK} /></marker></defs>
        {/* Information flow */}
        <Factory x={LEFT} y={6} name="Supplier" lines={[]} /><Factory x={mid - 55} y={6} name="Customer" lines={[`${qty(part)} ordered`, `Takt ${sec(takt(sim))}`]} />
        <rect x={pc} y="14" width="176" height="54" fill="#fff" stroke={INK} strokeWidth="2" /><path d={`M${pc} 38h176`} stroke={INK} strokeWidth="1.5" /><text x={pc + 88} y="31" textAnchor="middle" fontWeight="800">Production control</text><text x={pc + 88} y="57" textAnchor="middle">You</text>
        {([[mid - 60, pc + 182], [pc - 6, LEFT + 118]] as const).map(([a, b], i) => { const m = (a + b) / 2; return <g key={i} fill="none" stroke={INK} strokeWidth="2"><path d={`M${a} 41H${m - 7}l14 -9M${m + 7} 32`} /><path d={`M${m + 7} 32l-14 18H${b}`} markerEnd="url(#tip)" /></g>; })}
        <path d={`M${pc + 30} 68v52H${first}v68`} fill="none" stroke={INK} strokeWidth="2" markerEnd="url(#tip)" /><text x={first + 10} y="138">{sim.tools.heijunka ? 'Levelled release' : 'Release tickets'}</text>
        {sim.tools.heijunka && <g><rect x={first - 34} y="146" width="68" height="24" fill="#fff" stroke={INK} strokeWidth="2" /><text x={first} y="164" textAnchor="middle" fontWeight="800" letterSpacing="3">OXOX</text></g>}
        {/* Deliveries */}
        <path d={`M${LEFT + 42} 74v104`} stroke={INK} strokeWidth="2" markerEnd="url(#tip)" /><Truck x={LEFT + 42} y={122} />
        <path d={`M${ends + 4} 236H${mid}V122`} fill="none" stroke={INK} strokeWidth="2" markerEnd="url(#tip)" /><Truck x={mid} y={180} />
        {/* Material flow */}
        {route.map((id, i) => { const x = LEFT + i * PITCH, b = x + GAP, q = st(id), m = sim.st[id], qc = id === 'qc', rows = [['C/T', n ? sec(work(i)) : '–'], ['C/O', qc ? 'None' : sec(setupOf(sim, m.mode, id === 'asm' ? part : flow.from))], ['Uptime', `${Math.round((1 - m.down / Math.max(1, sim.t)) * 100)}%`], qc ? ['Rejects', `${sim.qc.rework + sim.qc.scrap}`] : ['FPY', `${Math.round(q.fpy * 100)}%`]];
          const burst: [string, string] | null = qc ? null : id === slowest && m.setup > 15 ? ['Changeover', `${Math.round(m.setup)} s lost`] : q.fpy < 0.9 ? ['Defects', `${m.bad} made here`] : null;
          return <g key={id}><Triangle x={x + GAP / 2 - 6} y={188} n={stock(i)} />{sim.tools.kanban ? <Fifo x={x + 6} y={282} w={GAP - 14} max={capOf(sim, id) / (id === 'asm' ? 2 : 1)} /> : <Push x={x + 6} y={282} w={GAP - 14} />}
            {i === worst && wait(i) > 10 && <Burst x={x + GAP / 2} y={366} w={49} a="Longest" b={`wait ${sec(wait(i))}`} />}
            {id === 'asm' && mate && <g><path d={`M${b + BOX / 2} 158v28`} stroke={INK} strokeWidth="2" markerEnd="url(#tip)" /><text x={b + BOX / 2} y="150" textAnchor="middle" fontWeight="700">+ {PARTS[mate].name}</text></g>}
            <rect x={b} y="194" width={BOX} height="78" fill="#fff" stroke={INK} strokeWidth="2" /><path d={`M${b} 222h${BOX}`} stroke={INK} strokeWidth="1.5" /><text x={b + BOX / 2} y="214" textAnchor="middle" fontWeight="800">{STATIONS[id].name}</text>
            {m.mode === 'hands' ? <><Operator x={b + 22} y={246} /><text x={b + 44} y="252">You</text></> : <text x={b + BOX / 2} y="252" textAnchor="middle">{qc ? 'Automatic' : 'Auto-Run'}</text>}
            {rows.map(([k, val], j) => <g key={k}><rect x={b} y={272 + j * 25} width={BOX} height="25" fill="#f8fafc" stroke={INK} strokeWidth="1.2" /><text x={b + 8} y={290 + j * 25} fontSize="14">{k}</text><text x={b + BOX - 8} y={290 + j * 25} textAnchor="end" fontSize="14" fontWeight="700">{val}</text></g>)}
            {burst && <Burst x={b + BOX / 2} y={418} a={burst[0]} b={burst[1]} />}</g>; })}
        {/* Timeline */}
        <path d={`M${LEFT} ${HIGH}${route.map(() => `h${GAP}V${LOW}h${BOX}V${HIGH}`).join('')}h${GAP - 6}`} fill="none" stroke={INK} strokeWidth="2.5" />
        {n > 0 && route.map((id, i) => { const x = LEFT + i * PITCH; return <g key={id} textAnchor="middle" fontWeight="700"><text x={x + GAP / 2} y={HIGH + 19} fill="#b45309">{sec(wait(i))}</text><text x={x + GAP + BOX / 2} y={LOW + 19} fill="#1d6fe2">{sec(work(i))}</text></g>; })}
        {n > 0 && <text x={ends + GAP / 2} y={HIGH + 19} textAnchor="middle" fontWeight="700" fill="#b45309">{sec(wait(route.length))}</text>}
        <g><rect x={ends + GAP - 6} y="446" width="146" height="78" fill="#fff" stroke={INK} strokeWidth="2" />{([['Lead time', n ? sec(lead) : '–'], ['Value-add', n ? sec(va) : '–'], ['PCE', n ? `${Math.round((va / lead) * 100)}%` : '–']] as const).map(([k, t], i) => <g key={k}><text x={ends + GAP + 3} y={467 + i * 23}>{k}</text><text x={ends + GAP + 131} y={467 + i * 23} textAnchor="end" fontWeight="800">{t}</text></g>)}</g>
      </svg></div>
    <p className="text-[14px] text-mute mt-2 max-w-[80ch]">{n ? `Timeline averages the ${n} ${PARTS[part].name} ${n === 1 ? 'part' : 'parts'} that shipped.` : `No ${PARTS[part].name} shipped, so there are no times yet.`} {mate && `Each needs a ${flow.from} and a ${mate}, so the slower path sets its lead time. `}Raised steps are waiting, including carrying, pallets and changeovers. Lower steps are processing. Value-add leaves out QC and rework. A shift here is compressed: in real job shops, work touches a part for under 10% of its lead time. Changeover time, uptime and yield cover everything the bay made.</p>
    <p className="text-[14px] text-mute mt-1"><b>I</b> average pieces waiting. {sim.tools.kanban ? <><b>FIFO</b> lane limited by your Kanban cap.</> : <><b>Striped arrow</b> push: parts move on whether or not the next bay is ready.</>} <b>C/T</b> cycle time, <b>C/O</b> changeover, <b>FPY</b> first-pass yield. <b>Starbursts</b> mark where to improve.</p></div>;
}
