import { useMemo } from 'react';
import { CONTRACTS, DAYS, PARTS, STATIONS, WEEK, dayLoad, dayOf, forecast, suggestPlan, type Plan, type Rule, type Sim, type StationId, type Tools } from './engine.ts';
import { PartIcon } from './Campus.tsx';

const BOOK = CONTRACTS[WEEK].book!, H = 'text-[19px] font-extrabold';
/** Every firm order on Monday, and nothing flexible: where a new plan starts. */
export const firstPlan = (): Plan => BOOK.map(j => (j.rush || j.flex ? null : 0));
const tone = (x: number) => (x > 1 ? ['#fee2e2', '#b91c1c', '■'] : x > 0.85 ? ['#fef3c7', '#92400e', '▲'] : x > 0 ? ['#dcfce7', '#166534', ''] : ['#eef2f7', '#4a5a70', '']);

/** How full each bay is, day by day. */
function LoadGrid({ plan, tools }: { plan: Plan; tools: Tools }) {
  const load = dayLoad(WEEK, plan, tools), cols = 'grid grid-cols-[62px_repeat(5,minmax(0,1fr))] gap-1 items-center';
  return <div role="table" aria-label="Load by bay and day"><div role="row" className={`${cols} text-[13px] font-bold text-mute text-center`}><span role="columnheader" className="text-left">Load</span>{DAYS.map(d => <span role="columnheader" key={d}>{d}</span>)}</div>
    {CONTRACTS[WEEK].bays.map(b => <div role="row" key={b} className={`${cols} mt-0.5 md:mt-1`}><span role="rowheader" className="text-[14px] font-bold">{STATIONS[b].name}</span>{load[b].map((x, d) => { const [bg, ink, mark] = tone(x); return <span role="cell" key={d} className="num rounded-md text-center text-[13px] font-bold leading-[21px] md:leading-[26px] whitespace-nowrap" style={{ background: bg, color: ink }}>{mark}{x ? `${Math.round(x * 100)}%` : '–'}</span>; })}</div>)}</div>;
}

export default function Planner({ plan, tools, cap, rule, round, onPlan, onLock, onBack }: { plan: Plan; tools: Tools; cap: number; rule: Rule | Partial<Record<StationId, Rule>>; round: number; onPlan: (p: Plan) => void; onLock: () => void; onBack: () => void }) {
  const key = JSON.stringify([plan, tools, cap, rule]), done = useMemo(() => forecast(WEEK, plan, tools, cap, rule), [key]);
  const put = (i: number, d: number | null) => onPlan(plan.map((x, k) => (k === i ? d : x)));
  const lines = BOOK.map((j, i) => ({ j, i, d: plan[i], end: done[i + 1] })).filter(x => !x.j.rush).sort((a, b) => a.j.due - b.j.due || Number(!!a.j.flex) - Number(!!b.j.flex));
  const risky = lines.filter(x => x.d !== null && (x.end === undefined || dayOf(x.end) >= x.j.due)).length, wait = lines.filter(x => x.d === null).length, over = Object.values(dayLoad(WEEK, plan, tools)).flat().filter(x => x > 1).length;
  return <div className="absolute inset-0 overflow-y-auto" style={{ background: 'rgba(120,160,95,.35)', backdropFilter: 'blur(5px)' }}><div className="max-w-[1040px] mx-auto p-3"><div className="bg-white rounded-2xl shadow-xl p-4 sm:p-6">
    <div className="flex items-start justify-between gap-3"><h1 className="text-[28px] sm:text-[32px] leading-tight font-extrabold tracking-tight">Plan the week{round > 1 && `, round ${round}`}</h1><button className="btn shrink-0" onClick={onBack}>Back</button></div>
    <p className="mt-1 max-w-[70ch]">Choose the day each order starts. Too early fills the floor and ties up cash, too late misses the due date. Once locked, orders start by themselves. Keep some room, because weeks rarely go to plan.</p>
    <div className="md:grid md:grid-cols-[1.15fr_1fr] gap-x-7 mt-3 md:mt-4">
      <section className="md:order-2 sticky short:static top-0 md:top-3 z-10 self-start bg-white py-2 md:py-0 -mx-1 px-1 border-b border-line md:border-0"><div className="flex items-baseline justify-between gap-2"><h2 className={`${H} hidden md:block`}>Capacity</h2></div><LoadGrid plan={plan} tools={tools} />
        <p className="hidden md:block text-[13px] text-mute mt-1.5">Work starting that day, changeovers included. <span className="whitespace-nowrap">▲ over 85%,</span> <span className="whitespace-nowrap">■ over 100%.</span> Work above 100% spills into the next day.</p></section>
      <section className="md:order-1 min-w-0 pt-3 md:pt-0"><p className="md:hidden text-[13px] text-mute mb-2">The table shows work starting each day. ▲ over 85%, ■ over 100%.</p><div className="flex flex-wrap items-center justify-between gap-2"><h2 className={H}>Order book</h2><button className="btn" onClick={() => onPlan(suggestPlan(WEEK, tools))}>Suggest a plan</button></div>
        <ul className="mt-2 grid gap-2">{lines.map(({ j, i, d, end }) => { const late = d !== null && (end === undefined || dayOf(end) >= j.due), name = `${j.qty} × ${PARTS[j.part].name}`; return <li key={i} className="rounded-xl border-2 border-line p-2.5"><div className="flex items-center gap-2"><PartIcon part={j.part} size={32} /><span className="flex-1 min-w-0"><b className="block leading-tight">{name}</b><span className="text-[14px] text-mute">Due {DAYS[j.due - 1]}{j.flex && ', flexible'}</span></span>
          <span className="text-[14px] font-bold text-right" style={{ color: d === null ? '#4a5a70' : late ? '#b91c1c' : '#166534' }}>{d === null ? 'Waits a week' : end === undefined ? '■ Not finished' : `${late ? '▲' : '●'} Ships ${DAYS[dayOf(end)]}`}</span></div>
          <div role="group" aria-label={`Start day for ${name}, due ${DAYS[j.due - 1]}`} className="flex gap-1 mt-2">{[...DAYS.map((n, x) => [n, x] as [string, number | null]), ...(j.flex ? [['Next wk', null] as [string, number | null]] : [])].map(([n, x]) => <button key={n} aria-pressed={d === x} onClick={() => put(i, x)} className="flex-1 min-w-0 min-h-[44px] rounded-lg border-2 text-[14px] font-bold leading-tight cursor-pointer" style={{ borderColor: d === x ? '#1d6fe2' : '#d5dce6', background: d === x ? '#1d6fe2' : '#fff', color: d === x ? '#fff' : '#182230' }}>{n}</button>)}</div></li>; })}</ul></section></div>
    <div className="sticky bottom-0 z-10 mt-4 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6 px-4 sm:px-6 pt-2.5 pb-3 rounded-b-2xl bg-white border-t border-line flex flex-wrap items-center gap-x-4 gap-y-2"><p className="font-semibold flex-1 basis-[240px]" role="status">{risky ? `▲ ${risky} late even if nothing goes wrong.` : '● All on time if nothing goes wrong.'} {over > 0 && `${over} overloaded ${over === 1 ? 'day' : 'days'}. `}{wait > 0 && `${wait} waiting a week.`}</p><button className="btn go !min-h-[54px] text-[17px] flex-1 basis-[200px] shadow-lg" onClick={onLock}>Lock plan and start</button></div>
  </div></div></div>;
}

/** What the plan promised against what the week delivered. */
export function PlanReview({ sim }: { sim: Sim }) {
  const plan = sim.plan!, rules = Object.fromEntries(Object.entries(sim.st).map(([k, v]) => [k, v.rule ?? 'fifo'])) as Record<StationId, Rule>, ideal = useMemo(() => forecast(WEEK, plan, sim.tools, sim.cap, rules), [sim]);
  const rows = sim.orders.map(o => ({ o, ok: o.done !== undefined && o.done <= o.due })), kept = rows.filter(x => x.ok).length, day = (t?: number) => (t === undefined ? 'Not done' : DAYS[dayOf(t)]), cols = 'grid grid-cols-[minmax(0,1.7fr)_repeat(4,minmax(0,1fr))] gap-x-2 items-center';
  const missed = rows.filter(x => !x.ok && ideal[x.o.id] !== undefined && ideal[x.o.id]! <= x.o.due).length, trouble = [!sim.tools.tpm && 'the lathe breakdown', sim.orders.some(o => o.rush) && 'the rush order', sim.m.scrapped > 0 && `${sim.m.scrapped} scrapped ${sim.m.scrapped === 1 ? 'part' : 'parts'}`].filter(Boolean) as string[];
  return <section><h2 className="text-[22px] font-extrabold tracking-tight">Plan against actual: {kept} of {rows.length} orders shipped on time</h2><p className="text-mute max-w-[72ch]">{missed ? `${missed} late ${missed === 1 ? 'order was' : 'orders were'} on time in the plan. The week also had ${trouble.length > 1 ? `${trouble.slice(0, -1).join(', ')} and ${trouble.at(-1)}` : trouble[0] ?? 'queues and changeovers'}, which is why planners leave spare capacity.` : kept === rows.length ? 'The plan had enough room to absorb the surprises.' : 'The late orders were already late in the plan, so start them sooner or level the load.'}</p>
    <div className="mt-3 max-w-[760px]"><div className={`${cols} text-[13px] font-bold text-mute pb-1`}><span>Order</span><span>Start</span><span>Due</span><span>Planned</span><span>Actual</span></div>
      {rows.map(({ o, ok }) => <div key={o.id} className={`${cols} border-t border-line py-2 text-[15px]`}><b className="leading-tight">{o.qty} × {PARTS[o.part].name}{o.rush && <span className="block text-[13px]" style={{ color: '#7c3aed' }}>Rush</span>}</b><span>{DAYS[Math.floor(o.arr / 60)]}</span><span>{DAYS[dayOf(o.due)]}</span><span className="text-mute">{o.rush ? '–' : day(ideal[o.id])}</span><b style={{ color: ok ? '#15803d' : '#dc2626' }}>{ok ? '● ' : '■ '}{day(o.done)}</b></div>)}</div></section>;
}
