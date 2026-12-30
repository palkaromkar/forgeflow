import { useLayoutEffect, useRef, useState } from 'react';
import { CONTRACTS, PARTS, STATIONS, capOf, flowsOf, setupOf, takt, type PartId, type Report, type Sim, type StationId } from './engine.ts';

/* Value stream map drawn with the standard symbols, one product family at a time. */
const INK = '#182230', GAP = 92, BOX = 122, PITCH = GAP + BOX, LEFT = 14, HIGH = 474, LOW = 508;
const sec = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)} s`;

const Factory = ({ x, y, name, lines }: { x: number; y: number; name: string; lines: string[] }) => <g><path d={`M${x} ${y + 62}v-42l22 -18v18l22 -18v18l22 -18v18l22 -18v18l22 -18v60z`} fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><text x={x + 55} y={y + 46} textAnchor="middle" fontWeight="800">{name}</text>
  {lines.map((l, i) => <text key={l} x={x + 55} y={y + 82 + i * 18} textAnchor="middle">{l}</text>)}</g>;
const Triangle = ({ x, y, n }: { x: number; y: number; n: number }) => <g><path d={`M${x} ${y}l25 43h-50z`} fill="#fde68a" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><text x={x} y={y + 36} textAnchor="middle" fontWeight="800" fontSize="17">I</text><text x={x} y={y + 61} textAnchor="middle" fontWeight="700">{n.toFixed(1)} pcs</text></g>;
const Push = ({ x, y, w }: { x: number; y: number; w: number }) => { const n = Math.floor((w - 18) / 14); return <g stroke={INK} strokeWidth="1.5"><path d={`M${x} ${y - 7}h${w - 18}v-6l18 13 -18 13v-6h-${w - 18}z`} fill="#fff" />{Array.from({ length: n }, (_, i) => i % 2 === 0 && <rect key={i} x={x + i * 14} y={y - 7} width="14" height="14" fill={INK} />)}</g>; };
const Fifo = ({ x, y, w, max }: { x: number; y: number; w: number; max: number }) => <g><path d={`M${x} ${y - 17}h${w}M${x} ${y + 17}h${w}`} stroke={INK} strokeWidth="2" /><path d={`M${x + 4} ${y}h${w - 14}`} stroke={INK} strokeWidth="2" markerEnd="url(#tip)" /><text x={x + w / 2} y={y - 4} textAnchor="middle" fontWeight="800" fontSize="13">FIFO</text><text x={x + w / 2} y={y + 35} textAnchor="middle" fontSize="14">max {max}</text></g>;
const Truck = ({ x, y }: { x: number; y: number }) => <g fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round"><rect x={x - 25} y={y - 13} width="32" height="22" /><path d={`M${x + 7} ${y - 6}h10l8 8v7h-18z`} /><circle cx={x - 15} cy={y + 11} r="5" /><circle cx={x + 14} cy={y + 11} r="5" /></g>;
const Operator = ({ x, y }: { x: number; y: number }) => <g fill="none" stroke={INK} strokeWidth="2"><circle cx={x} cy={y} r="6" /><path d={`M${x - 11} ${y - 3}a11 11 0 0 0 22 0`} /></g>;
const Burst = ({ x, y, a, b, w = 62 }: { x: number; y: number; a: string; b: string; w?: number }) => <g><polygon points={Array.from({ length: 28 }, (_, i) => { const t = (i / 28) * Math.PI * 2, k = i % 2 ? 0.84 : 1; return `${(x + Math.cos(t) * w * k).toFixed(1)},${(y + Math.sin(t) * 32 * k).toFixed(1)}`; }).join(' ')} fill="#fff7d6" stroke="#b45309" strokeWidth="2" strokeLinejoin="round" /><text x={x} y={y - 2} textAnchor="middle" fontSize="13" fontWeight="800" fill="#92400e">{a}</text><text x={x} y={y + 13} textAnchor="middle" fontSize="13" fill="#92400e">{b}</text></g>;

interface Step { name: string; you: boolean; qc: boolean; stock: number; wait: number; work: number; longest: boolean; join: string | null; rows: [string, string, boolean][] }
/** The same map for narrow screens: material flows down, the timeline runs along the left, orders come in across the top. */
function Tall({ steps, last, shipped: n, qty, tk, lead, va, pull, title }: { steps: Step[]; last: number; shipped: number; qty: number; tk: number; lead: number; va: number; pull: boolean; title: string }) {
  const TOP = 92, WAIT = 46, PROC = 68, ROW = WAIT + PROC, end = TOP + steps.length * ROW, H = end + 104, X = 84, BW = 222, edge = X + BW + 20, mark = { fill: '#fff1d6', stroke: '#b45309' };
  const Down = ({ y, h }: { y: number; h: number }) => <g stroke={INK} strokeWidth="1.5"><path d={`M182 ${y}h12v${h - 11}h6l-12 11 -12 -11h6z`} fill="#fff" />{pull ? null : [0, 1].map(i => <rect key={i} x="182" y={y + i * 14} width="12" height="7" fill={INK} />)}</g>;
  return <svg viewBox={`0 0 340 ${H}`} className="block w-full mt-3 mx-auto" style={{ maxWidth: 460 }} fontSize="13.5" fill={INK} role="img" aria-label={`Value stream map for ${title}: ${steps.map(s => `wait ${sec(s.wait)}, ${s.name} ${sec(s.work)}`).join(', ')}. Lead time ${sec(lead)}.`}>
    <defs><marker id="tipT" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0l10 5 -10 5z" fill={INK} /></marker></defs>
    {([[2, 'Supplier'], [256, 'Customer']] as const).map(([x, t]) => <g key={t}><path d={`M${x} 46v-30l16 -12v12l16 -12v12l16 -12v12l16 -12v12l16 -12v42z`} fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" /><text x={x + 40} y="37" textAnchor="middle" fontWeight="800">{t}</text></g>)}
    <rect x="118" y="10" width="102" height="36" fill="#fff" stroke={INK} strokeWidth="2" /><text x="169" y="25" textAnchor="middle" fontWeight="800">Control</text><text x="169" y="40" textAnchor="middle">You</text>
    <path d="M254 28h-14l-4 -5 -4 10 -3 -5h-3" fill="none" stroke={INK} strokeWidth="1.8" markerEnd="url(#tipT)" /><path d="M116 28h-13l-4 -5 -4 10 -3 -5h-3" fill="none" stroke={INK} strokeWidth="1.8" markerEnd="url(#tipT)" />
    <text x="250" y="64" textAnchor="end" fontSize="13">{qty} ordered, takt {sec(tk)}</text>
    <path d={`M42 46v26H112v${TOP - 72 + 4}`} fill="none" stroke={INK} strokeWidth="1.8" markerEnd="url(#tipT)" />
    {steps.map((s, i) => { const y = TOP + i * ROW, b = y + WAIT; return <g key={s.name}>
      <path d={`M112 ${y + 8}l17 29h-34z`} fill="#fde68a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" /><text x="112" y={y + 33} textAnchor="middle" fontWeight="800">I</text><text x="134" y={y + 28} fontWeight="700">{s.stock.toFixed(1)}</text>
      <Down y={y + 4} h={WAIT - 8} />
      {s.longest ? <g><rect x="208" y={y + 9} width="98" height="27" rx="8" {...mark} strokeWidth="1.8" /><text x="257" y={y + 27} textAnchor="middle" fontWeight="800" fill="#92400e">Longest wait</text></g> : s.join ? <text x="208" y={y + 28} fontWeight="700">+ {s.join.replace('Gearbox ', '')}</text> : pull ? <text x="208" y={y + 28} fontWeight="700">FIFO, capped</text> : null}
      <rect x={X} y={b} width={BW} height={PROC} fill="#fff" stroke={INK} strokeWidth="2" /><path d={`M${X} ${b + 24}h${BW}`} stroke={INK} strokeWidth="1.5" /><text x={X + 9} y={b + 17} fontWeight="800" fontSize="14.5">{s.name}</text><text x={X + BW - 9} y={b + 17} textAnchor="end">{s.you ? 'By you' : s.qc ? 'Automatic' : 'Automatic'}</text>
      {s.rows.map(([k, v, bad], j) => { const x = X + (j % 2) * (BW / 2), t = b + 24 + Math.floor(j / 2) * 22; return <g key={k}><rect x={x} y={t} width={BW / 2} height="22" fill={bad ? mark.fill : '#f8fafc'} stroke={bad ? mark.stroke : INK} strokeWidth={bad ? 2 : 1} /><text x={x + 8} y={t + 16}>{k}</text><text x={x + BW / 2 - 8} y={t + 16} textAnchor="end" fontWeight="700">{v}</text></g>; })}
      {n > 0 && <g textAnchor="end" fontWeight="700"><text x="58" y={y + 28} fill="#b45309">{sec(s.wait)}</text><text x="50" y={b + 39} fill="#1d6fe2">{sec(s.work)}</text></g>}</g>; })}
    <path d={`M64 ${TOP}${steps.map(() => `v${WAIT}h-8v${PROC}h8`).join('')}v34`} fill="none" stroke={INK} strokeWidth="2.2" />
    {n > 0 && <text x="58" y={end + 23} textAnchor="end" fontWeight="700" fill="#b45309">{sec(last)}</text>}
    <path d={`M188 ${end}v18H${edge}V54`} fill="none" stroke={INK} strokeWidth="1.8" markerEnd="url(#tipT)" /><Truck x={262} y={end + 18} />
    <rect x="2" y={end + 46} width="336" height="52" fill="#fff" stroke={INK} strokeWidth="2" />{([['Lead time', n ? sec(lead) : '–'], ['Value-add', n ? sec(va) : '–'], ['PCE', n ? `${Math.round((va / lead) * 100)}%` : '–']] as const).map(([k, t], i) => <g key={k} textAnchor="middle"><text x={58 + i * 112} y={end + 66}>{k}</text><text x={58 + i * 112} y={end + 88} fontWeight="800" fontSize="17">{t}</text></g>)}
  </svg>;
}

export default function Vsm({ sim, r }: { sim: Sim; r: Report }) {
  const qty = (p: PartId) => sim.orders.reduce((n, o) => n + (o.part === p ? o.qty : 0), 0);
  // An assembled product has one map per kit part. They share the steps from Assembly on.
  const flows = [...new Set(CONTRACTS[sim.contract].orders.map(o => o[0]))].sort((a, b) => qty(b) - qty(a)).flatMap(flowsOf), [pick, setPick] = useState(flows[0].key);
  const title = (f: typeof flows[0]) => (f.from === f.part ? PARTS[f.part].name : `${PARTS[f.part].name}: ${f.from} path`), flow = flows.find(f => f.key === pick) ?? flows[0], { part, route } = flow, mate = PARTS[part].kit?.find(k => k !== flow.from), v = sim.vsm[flow.key], n = v?.n ?? 0, ends = LEFT + route.length * PITCH, W = ends + GAP + 146, mid = ends + 62;
  const wait = (i: number) => (n ? v!.wait[i] / n : 0), work = (i: number) => (n ? v!.work[i] / n : 0), stock = (i: number) => (v?.inv[i] ?? 0) / Math.max(1, sim.t);
  const lead = n ? v!.lead / n : 0, va = n ? v!.va / n : 0, st = (id: StationId) => r.stations.find(x => x.id === id)!;
  const worst = route.map((_, i) => i).reduce((a, b) => (wait(b) > wait(a) ? b : a), 0), slowest = route.filter(id => id !== 'qc').reduce((a, b) => (sim.st[b].setup > sim.st[a].setup ? b : a)), first = LEFT + GAP + BOX / 2, pc = (LEFT + 110 + mid - 55) / 2 - 88;
  // Always the whole map in the width there is. Where that would shrink the text too far, the map runs top to bottom instead.
  const box = useRef<HTMLDivElement>(null), [room, setRoom] = useState(0);
  useLayoutEffect(() => { const ro = new ResizeObserver(() => setRoom(box.current?.clientWidth ?? 0)); ro.observe(box.current!); setRoom(box.current!.clientWidth); return () => ro.disconnect(); }, []);
  const tall = room > 0 && room / W < 0.78;
  const steps: Step[] = route.map((id, i) => { const q = st(id), m = sim.st[id], qc = id === 'qc'; return { name: STATIONS[id].name, you: m.mode === 'hands', qc, stock: stock(i), wait: wait(i), work: work(i), longest: i === worst && wait(i) > 10, join: id === 'asm' && mate ? PARTS[mate].name : null,
    rows: [['C/T', n ? sec(work(i)) : '–', false], ['C/O', qc ? 'None' : sec(setupOf(sim, m.mode, id === 'asm' ? part : flow.from)), id === slowest && m.setup > 15], ['Uptime', `${Math.round((1 - m.down / Math.max(1, sim.t)) * 100)}%`, false], qc ? ['Rejects', `${sim.qc.rework + sim.qc.scrap}`, false] : ['FPY', `${Math.round(q.fpy * 100)}%`, q.fpy < 0.9]] }; });
  return <div ref={box}>
    {flows.length > 1 && <div className="flex flex-wrap gap-1.5 mt-3">{flows.map(p => <button key={p.key} aria-pressed={p === flow} onClick={() => setPick(p.key)} className="min-h-[44px] px-3.5 rounded-xl border-2 font-bold text-[14px] cursor-pointer" style={{ borderColor: p === flow ? '#1d6fe2' : '#d5dce6', background: p === flow ? '#eff6ff' : '#fff' }}>{title(p)}</button>)}</div>}
    {tall ? <Tall steps={steps} last={wait(route.length)} shipped={n} qty={qty(part)} tk={takt(sim)} lead={lead} va={va} pull={!!sim.tools.kanban} title={title(flow)} /> : <div className="mt-3">
      <svg viewBox={`0 0 ${W} 540`} style={{ width: '100%', maxWidth: W }} fontSize="15" fill={INK} role="img" aria-label={`Value stream map for ${title(flow)}: ${route.map((id, i) => `wait ${sec(wait(i))}, ${STATIONS[id].name} ${sec(work(i))}`).join(', ')}. Lead time ${sec(lead)}.`}>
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
            {m.mode === 'hands' ? <><Operator x={b + 22} y={246} /><text x={b + 44} y="252">You</text></> : <text x={b + BOX / 2} y="252" textAnchor="middle">{qc ? 'Automatic' : 'Automatic'}</text>}
            {rows.map(([k, val], j) => <g key={k}><rect x={b} y={272 + j * 25} width={BOX} height="25" fill="#f8fafc" stroke={INK} strokeWidth="1.2" /><text x={b + 8} y={290 + j * 25} fontSize="14">{k}</text><text x={b + BOX - 8} y={290 + j * 25} textAnchor="end" fontSize="14" fontWeight="700">{val}</text></g>)}
            {burst && <Burst x={b + BOX / 2} y={418} a={burst[0]} b={burst[1]} />}</g>; })}
        {/* Timeline */}
        <path d={`M${LEFT} ${HIGH}${route.map(() => `h${GAP}V${LOW}h${BOX}V${HIGH}`).join('')}h${GAP - 6}`} fill="none" stroke={INK} strokeWidth="2.5" />
        {n > 0 && route.map((id, i) => { const x = LEFT + i * PITCH; return <g key={id} textAnchor="middle" fontWeight="700"><text x={x + GAP / 2} y={HIGH + 19} fill="#b45309">{sec(wait(i))}</text><text x={x + GAP + BOX / 2} y={LOW + 19} fill="#1d6fe2">{sec(work(i))}</text></g>; })}
        {n > 0 && <text x={ends + GAP / 2} y={HIGH + 19} textAnchor="middle" fontWeight="700" fill="#b45309">{sec(wait(route.length))}</text>}
        <g><rect x={ends + GAP - 6} y="446" width="146" height="78" fill="#fff" stroke={INK} strokeWidth="2" />{([['Lead time', n ? sec(lead) : '–'], ['Value-add', n ? sec(va) : '–'], ['PCE', n ? `${Math.round((va / lead) * 100)}%` : '–']] as const).map(([k, t], i) => <g key={k}><text x={ends + GAP + 3} y={467 + i * 23}>{k}</text><text x={ends + GAP + 131} y={467 + i * 23} textAnchor="end" fontWeight="800">{t}</text></g>)}</g>
      </svg></div>}
    <p className="text-[14px] text-mute mt-2 max-w-[80ch]">{n ? `Timeline averages the ${n} ${PARTS[part].name} ${n === 1 ? 'part' : 'parts'} that shipped.` : `No ${PARTS[part].name} shipped, so there are no times yet.`} {mate && `Each needs a ${flow.from} and a ${mate}, so the slower path sets its lead time. `}{tall ? 'Orange times are waiting, including carrying, pallets and changeovers. Blue times are processing.' : 'Raised steps are waiting, including carrying, pallets and changeovers. Lower steps are processing.'} Value-add leaves out QC and rework. A shift here is compressed: in real job shops, work touches a part for under 10% of its lead time. Changeover time, uptime and yield cover everything the bay made.</p>
    <p className="text-[14px] text-mute mt-1"><b>I</b> average pieces waiting. {sim.tools.kanban ? <><b>FIFO</b> lane limited by your Kanban cap.</> : <><b>Striped arrow</b> push: parts move on whether or not the next bay is ready.</>} <b>C/T</b> cycle time, <b>C/O</b> changeover, <b>FPY</b> first-pass yield. <b>{tall ? 'Orange' : 'Starbursts'}</b> {tall ? 'marks' : 'mark'} where to improve.</p></div>;
}
