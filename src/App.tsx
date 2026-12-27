import { useEffect, useMemo, useRef, useState } from 'react';
import { CONTRACTS, CONTRACT_ORDER, IDS, NO_TOOLS, doNext, rankTools, unitOf, PARTS, STATIONS, createSim, cycleOf, demand, dress, load, onItsWay, price, release, report, startRun, step, takt, type Mode, type Report, type Sim, type StationId, type ToolId, type Tools } from './engine.ts';
import Campus, { PartIcon } from './Campus.tsx';
import Bench, { type Result } from './Bench.tsx';
import { beep, setMuted } from './sound.ts';

type Clock = 'pause' | 'half' | 'live';
interface Round { round: number; tools: Tools; cap: number; profit: number; lead: number | null; wip: number; onTime: number; rty: number; stars: boolean[] }
interface Save { v: 1; best: Record<number, { profit: number; stars: number }>; contract: number; T: number; clock: Clock; muted: boolean; rounds: Round[]; modes: Partial<Record<StationId, Mode>>; screen: 'home' | 'setup' | 'play' | 'debrief'; sim: Sim | null }
const KEY = 'forgeflow-v1';
const fresh: Save = { v: 1, best: {}, contract: 0, T: 180, clock: 'pause', muted: false, rounds: [], modes: { lathe: 'hands', qc: 'auto', forge: 'auto', cast: 'auto', weld: 'auto' }, screen: 'home', sim: null };
const restore = (): Save => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.v === 1) {
  // Shifts saved before the VMC update can't be resumed. Stars and settings carry over.
  if (s.sim && !('lastFeed' in s.sim)) Object.assign(s, { sim: null, rounds: [], screen: 'setup' });
  return { ...fresh, ...s };
} } catch { /* storage unavailable */ } return { ...fresh }; };
const usd = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString()}`;
const mmss = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
const TOOL: Record<ToolId, [string, string, string]> = {
  flow: ['One-piece flow', 'Each part moves on as soon as it is done.', 'Without it, parts wait for a pallet of three.'],
  kanban: ['Kanban pull', 'A bay only accepts work while it is under its cap.', 'A cap set too low starves the bottleneck.'],
  jidoka: ['Jidoka', 'A bay stops a bad part where it is made.', 'Pays off most when defects hide until QC.'],
  smed: ['SMED', 'Prepare the next setup while the machine runs. Changeovers take a third of the time.', 'No help if you only make one part.'],
  poka: ['Poka-yoke', 'Fixtures and stops block the usual mistakes, by hand and on Auto-Run.', 'Fewer defects, but it does not catch the rest.'],
  tpm: ['TPM', 'Planned care prevents the breakdown and cuts tool wear.', 'Matters most when the lathe is the bottleneck.'],
  cell: ['Cell layout', 'Bays sit in route order, so parts travel less.', 'A small gain unless queues are already short.'],
  heijunka: ['Heijunka', 'Releases a level mix, one part at a time, near takt.', 'Needs SMED and one-piece flow first, or changeovers pile up.'],
};
const PICKS = [0, 2, 4];
const STAR = ['Profit target', '70% on time', '80% yield'];

export default function App() {
  const g = useRef<Save>(null!); if (!g.current) { g.current = restore(); setMuted(g.current.muted); }
  const s = g.current, [, draw] = useState(0), paint = () => draw(n => n + 1);
  const [paused, setPaused] = useState(!!s.sim && s.screen === 'play'), [bench, setBench] = useState<StationId | null>(null), [sel, setSel] = useState<StationId | null>(null), [drawer, setDrawer] = useState(false), [speed, setSpeed] = useState(1), [ff, setFf] = useState(false), [focus, setFocus] = useState<number | null>(null);
  const demo = useRef<Sim>(null!); if (!demo.current) { demo.current = createSim({ contract: 4, T: 360, seed: 11 }); for (let i = 0; i < 450; i++) tickDemo(demo.current); }
  const seen = useRef(s.sim?.seq ?? 0), ctl = useRef({ paused, bench, speed, ff }); ctl.current = { paused, bench, speed, ff };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(g.current)); } catch { /* play on without saving */ } };
  const set = (p: Partial<Save>) => { Object.assign(g.current, p); save(); paint(); };

  useEffect(() => {
    let id = 0, last = performance.now(), acc = 0, saved = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000), c = ctl.current, G = g.current; last = now;
      if (G.screen === 'home' || G.screen === 'setup') { tickDemo(demo.current, dt); if (demo.current.over) demo.current = createSim({ contract: 4, T: 360, seed: 11 }); }
      else if (G.screen === 'play' && G.sim && !G.sim.over && !c.paused) {
        if (c.ff && c.bench) { const st = G.sim.st[c.bench]; if (st.phase === 'ready' && st.downLeft <= 0 || !onItsWay(G.sim, c.bench)) { ctl.current.ff = false; setFf(false); } }
        acc += dt * (c.bench && c.ff ? (G.sim.st[c.bench].phase === 'setup' ? 2.6 : 6) : c.bench ? (G.clock === 'pause' ? 0 : G.clock === 'half' ? 0.5 : 1) : c.speed);
        while (acc >= 0.05) { step(G.sim, 0.05); acc -= 0.05; }
        if (now - saved > 2000) { saved = now; save(); }
      }
      if (G.screen === 'play' && G.sim) {
        const n = Math.min(G.sim.events.length, G.sim.seq - seen.current); if (n > 0) for (const e of G.sim.events.slice(-n)) { if (e.kind === 'ship' || e.kind === 'late') beep('ship'); else if (e.kind === 'scrap' || e.kind === 'jam' || e.kind === 'escape') beep('bad'); else if (e.kind === 'order' || e.kind === 'rush') beep('bell'); }
        seen.current = G.sim.seq;
        if (G.sim.over && !c.bench) finish();
      }
      paint(); id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id);
  }, []);

  function start(contract: number, tools: Tools, cap: number, round: number, rounds: Round[], hands?: StationId | null) {
    // A new contract puts you on one bay and automates the rest. Later rounds keep your own choices.
    if (hands !== undefined) s.modes = Object.fromEntries(IDS.map(i => [i, i === hands ? 'hands' : 'auto']));
    setFocus(null); setFf(false);
    seen.current = 0; setPaused(false); setBench(null); setSel(null); setDrawer(false);
    set({ contract, rounds, screen: 'play', sim: createSim({ contract, T: s.T, seed: 7 + contract, tools, cap, round, modes: s.modes }) });
  }
  function finish() {
    const G = g.current, sim = G.sim!, r = report(sim), stars = r.stars.filter(Boolean).length, old = G.best[sim.contract] ?? { profit: 0, stars: 0 };
    setSel(null); setDrawer(false); beep('bell');
    set({ screen: 'debrief', modes: Object.fromEntries(IDS.map(i => [i, sim.st[i].mode])), best: { ...G.best, [sim.contract]: { profit: Math.max(old.profit, Math.round(r.profit)), stars: Math.max(old.stars, stars) } },
      rounds: [...G.rounds.filter(x => x.round !== sim.round), { round: sim.round, tools: sim.tools, cap: sim.cap, profit: r.profit, lead: r.lead, wip: r.avgWip, onTime: r.onTime, rty: r.rty, stars: r.stars }].sort((a, b) => a.round - b.round) });
  }
  const open = (id: StationId) => { setFf(false); const sim = s.sim!; if (sim.over || !CONTRACTS[sim.contract].bays.includes(id)) return; sim.st[id].mode = 'hands'; setSel(null); setBench(id); };

  if (s.screen === 'debrief' && s.sim) return <Debrief save={s} onRound={(tools, cap, round) => start(s.contract, tools, cap, round, s.rounds)} onDone={() => set({ screen: 'setup', sim: null, rounds: [] })} />;
  if (s.screen !== 'play' || !s.sim) return <div className="relative h-full"><Campus sim={demo.current} bays={IDS} quiet />
    {s.screen === 'home' ? <div className="absolute inset-0 flex flex-col justify-end items-start p-5 sm:p-10 pointer-events-none"><div className="pill !rounded-3xl p-6 sm:p-7 max-w-[430px] pointer-events-auto">
      <h1 className="text-[44px] leading-none font-extrabold tracking-tight">ForgeFlow</h1><p className="mt-3 text-[17px]">Run a metalworking shop. Pour, forge, turn, mill and weld real parts, then fix the flow with eight lean tools.</p>
      <button className="btn go mt-5 w-full !min-h-[54px] text-[17px]" onClick={() => set({ screen: 'setup' })}>Play solo shift</button></div></div>
      : <Setup save={s} set={set} onStart={(c, hands) => start(c, NO_TOOLS, 2, 1, [], hands)} />}</div>;

  const sim = s.sim, c = CONTRACTS[sim.contract], tk = takt(sim), r = report(sim), m = sel && sim.st[sel], inUse = sel && c.bays.includes(sel);
  const tickets = sim.orders.filter(o => o.arr <= sim.t && o.good < o.qty).sort((a, b) => (a.rel === null ? 0 : 1) - (b.rel === null ? 0 : 1) || a.due - b.due), upcoming = sim.orders.find(o => o.arr > sim.t);
  const last = sim.events.at(-1);
  const shown = tickets.find(o => o.id === focus) ?? tickets[0], active = [...new Set(tickets.filter(o => o.rel !== null).map(o => o.part))];
  const routes = [...active.filter(p => p !== shown?.part).map(part => ({ part, strong: false })), ...(shown ? [{ part: shown.part, strong: true }] : [])];
  // The single most useful thing to do right now.
  const yours = c.bays.filter(b => sim.st[b].mode === 'hands' && sim.st[b].phase === 'ready' && sim.st[b].downLeft <= 0).sort((a, b) => load(sim, b) - load(sim, a))[0], toSend = tickets.find(o => o.rel === null);
  const worn = c.bays.includes('lathe') && sim.st.lathe.wear > 60 && !sim.st.lathe.wantDress && sim.st.lathe.phase !== 'dress';
  const send = (id: number) => { release(sim, id); setFocus(id); beep('hit'); paint(); };
  const move = toSend && !yours ? { text: `${toSend.qty} × ${PARTS[toSend.part].name} ordered. First stop: ${STATIONS[PARTS[toSend.part].route[0]].name}.`, label: `Release ${toSend.qty}`, go: () => send(toSend.id) }
    : worn ? { text: 'The lathe tool is worn, so parts will fail.', label: 'Fit a new tool', go: () => { dress(sim); paint(); } }
    : yours ? { text: `${PARTS[unitOf(sim, sim.st[yours].cur)!.part].name} is at the ${yours === 'qc' ? 'QC bench' : STATIONS[yours].name === 'VMC' ? 'VMC' : STATIONS[yours].name.toLowerCase() + ' bay'}, waiting for you.`, label: yours === 'qc' ? 'Inspect it' : `Start ${STATIONS[yours].name}`, go: () => open(yours) } : null;
  return <div className="relative h-full overflow-hidden">
    <Campus sim={sim} bays={c.bays} selected={sel} routes={routes} onSelect={id => { setSel(sel === id ? null : id); setDrawer(false); }} onOpen={open} nudge={!sel ? yours : null} />
    <div className="absolute top-3 inset-x-3 flex flex-wrap items-center gap-2 z-10 pointer-events-none [&>*]:pointer-events-auto">
      <div className="pill flex items-center gap-x-4 px-4 min-h-[48px] text-[15px] font-bold"><span className="hidden sm:inline">{c.name}, round {sim.round}</span><span className="num text-lg" aria-label="Time left">{mmss(sim.T - sim.t)}</span><span><span className="num">{sim.m.shipped}/{demand(sim)}</span> shipped</span><span className="num" style={{ color: r.profit < 0 ? '#dc2626' : '#15803d' }}>{usd(r.profit)}</span></div>
      <div className="ml-auto flex gap-2"><button className="pill h-12 px-3.5 font-bold num cursor-pointer" aria-label={`Speed ${speed} times`} onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}>{speed}×</button><button className="pill h-12 px-4 font-bold cursor-pointer" onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</button><button className="pill h-12 px-4 font-bold cursor-pointer hidden sm:block" aria-pressed={s.muted} onClick={() => { setMuted(!s.muted); set({ muted: !s.muted }); }}>{s.muted ? 'Sound off' : 'Sound on'}</button></div>
    </div>
    {move && !bench && !paused && <div className="absolute left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 top-[124px] sm:top-[70px] z-10 rounded-2xl bg-cobalt text-white pl-4 pr-1.5 py-1.5 flex items-center gap-3 shadow-lg sm:w-max sm:max-w-[600px]"><span className="font-bold flex-1">{move.text}</span><button className="btn shrink-0" onClick={move.go}>{move.label}</button></div>}
    {!bench && last && sim.t - last.t < 3.5 && ['rush', 'escape', 'jam'].includes(last.kind) && <p role="status" className="absolute left-1/2 -translate-x-1/2 top-[196px] sm:top-[136px] z-10 rounded-xl text-white font-bold px-4 py-2 w-max max-w-[72vw]" style={{ background: last.kind === 'rush' ? '#7c3aed' : '#dc2626' }}>{last.text}</p>}

    <div className="absolute bottom-0 inset-x-0 z-10 p-3 pointer-events-none"><div className="flex items-end gap-2 [&>*]:pointer-events-auto">
      <div className="flex-1 min-w-0 flex gap-2 overflow-x-auto p-1 -m-1" aria-label="Order tickets">
        {tickets.map(o => { const left = o.due - sim.t, mine = sim.units.filter(u => u.order === o.id && u.to !== 'dock'), on = shown?.id === o.id; return <article key={o.id} onClick={() => setFocus(o.id)} className="pill shrink-0 w-[264px] p-3 cursor-pointer" style={{ boxShadow: on ? `0 0 0 2.5px ${o.rush ? '#7c3aed' : '#1d6fe2'}` : undefined }}>
          <div className="flex items-center gap-2"><PartIcon part={o.part} size={34} /><div className="min-w-0 flex-1"><b className="block leading-tight truncate">{o.rush && 'Rush: '}{PARTS[o.part].name}</b><span className="text-[14px] font-bold"><span className="num">{o.good}/{o.qty}</span> shipped</span></div><span className="text-right text-[14px] font-bold"><span className="num block" style={{ color: left < 0 ? '#dc2626' : left < 25 ? '#b45309' : undefined }}>{left < 0 ? 'Late' : mmss(left)}</span><span className="num">{usd(price(o))}</span></span></div>
          <ol className="flex gap-1 mt-2" aria-label="Where the parts are">{PARTS[o.part].route.map((b, i) => { const n = mine.filter(u => u.step === i).length; return <li key={b} className="flex-1 rounded-lg px-1 py-1 text-center text-[13px] font-semibold leading-tight" style={{ background: n ? '#1d6fe2' : '#eef2f7', color: n ? '#fff' : '#4a5a70' }}>{STATIONS[b].name}<span className="num block font-bold">{n || '·'}</span></li>; })}</ol>
          {o.rel === null ? <button className="btn go w-full mt-2" onClick={e => { e.stopPropagation(); send(o.id); }}>Release {o.qty} to {STATIONS[PARTS[o.part].route[0]].name}</button> : o.toRelease > 0 && <p className="mt-1.5 text-[14px] font-semibold text-mute">{o.toRelease} more to release{sim.tools.kanban ? ', waiting for a Kanban slot' : ''}</p>}</article>; })}
        {!tickets.length && <div className="pill p-3 font-bold">{upcoming ? `Next order in ${Math.ceil(upcoming.arr - sim.t)} s` : 'All orders shipped. Fast-forward to the debrief.'}</div>}</div>
      <button className="pill h-12 px-4 font-bold shrink-0 cursor-pointer" aria-expanded={drawer} onClick={() => { setDrawer(!drawer); setSel(null); }}>Report</button></div></div>

    {drawer && <div className="pill !bg-white absolute right-3 bottom-[76px] z-[15] w-[min(340px,calc(100vw-24px))] p-4"><div className="flex justify-between items-center"><h2 className="font-extrabold text-lg">Shift report</h2><button className="btn" onClick={() => setDrawer(false)}>Close</button></div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2">{([['Lead time', r.lead === null ? '–' : `${Math.round(r.lead)} s`], ['Avg WIP', r.avgWip.toFixed(1)], ['Takt', `${tk.toFixed(1)} s`], ['On time', sim.m.shipped ? `${Math.round(r.onTime * 100)}%` : '–'], ['Rolled yield', `${Math.round(r.rty * 100)}%`], ['Scrap', `${r.scrapped}`]] as const).map(([k, v]) => <div key={k}><dt className="text-[13px] text-mute">{k}</dt><dd className="num text-xl font-bold">{v}</dd></div>)}</dl>
      <div className="mt-3 grid gap-1.5">{r.stations.map(x => <div key={x.id} className="grid grid-cols-[70px_1fr_44px] items-center gap-2 text-[14px] font-semibold"><span>{STATIONS[x.id].name}</span><span className="h-2.5 rounded bg-wash overflow-hidden"><i className="block h-full bg-cobalt" style={{ width: `${Math.min(100, x.util * 100)}%` }} /></span><span className="num text-right">{Math.round(x.util * 100)}%</span></div>)}</div><p className="text-[13px] text-mute mt-1">Share of the shift each bay was busy</p></div>}

    {sel && m && <div className="pill !bg-white absolute z-[15] left-3 right-3 bottom-[196px] sm:right-auto max-h-[calc(100%-280px)] overflow-y-auto sm:w-[340px] p-4">
      <div className="flex justify-between items-start"><h2 className="font-extrabold text-lg">{STATIONS[sel].name}</h2><button className="btn" onClick={() => setSel(null)}>Close</button></div>
      {inUse ? <><p className="text-[14px] text-mute"><span className="num">{load(sim, sel)}</span> here or arriving, takt <span className="num">{tk.toFixed(0)} s</span>, cycle <span className="num">{STATIONS[sel][m.mode]} s</span>{m.last && `, set up for ${PARTS[m.last].name}`}</p>
        <div className="seg mt-3 w-full [&>button]:flex-1"><button aria-pressed={m.mode === 'hands'} onClick={() => { m.mode = 'hands'; paint(); }}>{sel === 'lathe' ? 'Manual' : 'Hands-on'}</button><button aria-pressed={m.mode === 'auto'} onClick={() => { m.mode = 'auto'; paint(); }}>{sel === 'lathe' ? 'CNC program' : 'Auto-Run'}</button></div>
        <p className="text-[14px] mt-2">{m.mode === 'auto' ? 'Fast on repeat orders. Changeovers take 4 s longer, and it misses bad stock.' : 'You make each part. Short changeovers, and you can correct for bad stock.'}</p>
        {sel === 'lathe' && <div className="flex items-center gap-3 mt-2"><span className="text-[14px] font-bold flex-1">Tool wear <span className="num" style={{ color: m.wear > 60 ? '#dc2626' : undefined }}>{Math.round(m.wear)}%</span>{m.wear > 60 && ' ▲ dress it now'}</span><button className="btn" disabled={m.wantDress || m.phase === 'dress'} onClick={() => { dress(sim); paint(); }}>{m.wantDress ? 'Queued' : 'Dress, 3 s'}</button></div>}
        {m.q.length > 0 && <div className="mt-3"><b className="text-[14px]">Waiting here</b><ul className="mt-1 grid gap-1">{m.q.slice(0, 5).map((q, i) => { const u = unitOf(sim, q)!; return <li key={q} className="flex items-center gap-2 rounded-lg bg-wash pl-2"><PartIcon part={u.part} size={26} /><span className="flex-1 text-[14px] font-semibold">{PARTS[u.part].name}{u.reworked && ', rework'}</span>{i > 0 && <button className="btn !min-h-[40px] text-[14px]" onClick={() => { doNext(sim, sel, q); paint(); }}>Do first</button>}</li>; })}</ul></div>}
        <button className="btn go w-full mt-3" onClick={() => open(sel)}>{m.mode === 'auto' ? 'Take over by hand' : 'Open station'}</button></> : <><p className="mt-1">No part in this contract needs {STATIONS[sel].name}. To work this bay, start one of these:</p><div className="grid gap-2 mt-3">{CONTRACT_ORDER.filter(i => CONTRACTS[i].bays.includes(sel)).slice(0, 2).map(i => <button key={i} className="btn" onClick={() => start(i, NO_TOOLS, 2, 1, [], sel)}>{CONTRACTS[i].name}</button>)}</div></>}</div>}

    {bench && <Bench key={bench} ff={ff} sim={sim} id={bench} clock={s.clock} onClose={() => { setBench(null); save(); }} onAuto={() => { sim.st[bench].mode = 'auto'; setBench(null); }}
      onSubmit={(res: Result) => { const st = sim.st[bench], from = sim.t; startRun(sim, bench, res); if (s.clock !== 'pause') { st.rem = Math.max(0.5, cycleOf(sim, bench, sim.units.find(u => u.id === st.cur)!) - 6); return 0; } const u = st.cur; let n = 0; while (st.cur === u && st.phase === 'run' && !sim.over && n++ < 900) step(sim, 0.05); return sim.t - from; }}
      onNext={() => { if (s.clock === 'pause') setFf(true); }} />}
    {paused && <div className="absolute inset-0 z-30 grid place-items-center p-4" style={{ background: 'rgba(120,160,95,.35)', backdropFilter: 'blur(5px)' }}><div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-[340px] grid gap-2"><h2 className="font-extrabold text-2xl mb-1">Shift paused</h2><button className="btn go" autoFocus onClick={() => setPaused(false)}>Resume shift</button><button className="btn" onClick={() => start(sim.contract, sim.tools, sim.cap, sim.round, s.rounds)}>Restart round</button><button className="btn" onClick={() => { setMuted(!s.muted); set({ muted: !s.muted }); }}>{s.muted ? 'Turn sound on' : 'Turn sound off'}</button><button className="btn" onClick={() => { setPaused(false); set({ screen: 'setup', sim: null, rounds: [] }); }}>Leave shift</button></div></div>}
  </div>;
}
function tickDemo(d: Sim, dt = 0.1) { for (const o of d.orders) release(d, o.id); if (d.st.lathe.wear > 55) dress(d); step(d, dt); }

function Setup({ save: s, set, onStart }: { save: Save; set: (p: Partial<Save>) => void; onStart: (c: number, hands: StationId | null) => void }) {
  const [pick, setPick] = useState(s.contract), [bay, setBay] = useState<StationId | null>(CONTRACTS[s.contract].hands), c = CONTRACTS[pick], total = Object.values(s.best).reduce((n, b) => n + b.stars, 0);
  const choose = (i: number) => { setPick(i); setBay(CONTRACTS[i].hands); };
  return <div className="absolute inset-0 overflow-y-auto grid place-items-center p-3" style={{ background: 'rgba(120,160,95,.35)', backdropFilter: 'blur(5px)' }}><div className="bg-white rounded-2xl shadow-xl w-full max-w-[980px] p-5 sm:p-6">
    <div className="flex items-baseline justify-between"><h1 className="text-[32px] leading-tight font-extrabold tracking-tight">Pick a contract</h1><span className="font-bold"><span className="num">{total}/{CONTRACTS.length * 3}</span> stars</span></div>
    <div className="grid md:grid-cols-[1.05fr_1fr] gap-x-7 gap-y-5 mt-4"><div className="grid gap-2 content-start">{CONTRACT_ORDER.map(i => { const k = CONTRACTS[i], b = s.best[i]; return <button key={k.name} aria-pressed={pick === i} onClick={() => choose(i)} className="text-left rounded-xl border-2 px-3 py-2 flex items-center gap-3 cursor-pointer" style={{ borderColor: pick === i ? '#1d6fe2' : '#d5dce6', background: pick === i ? '#eff6ff' : '#fff' }}>
      <PartIcon part={k.orders[0][0]} size={36} /><span className="flex-1 min-w-0"><b className="block leading-tight">{k.name}</b><span className="block text-[14px] text-mute">{k.bays.map(x => STATIONS[x].name).join(', ')}</span></span>
      <span className="text-[14px] font-bold" aria-label={b ? `Best ${b.stars} of 3 stars` : `Difficulty ${k.stars} of 5`}>{b ? <span className="text-warn text-lg">{'★'.repeat(b.stars)}{'☆'.repeat(3 - b.stars)}</span> : <span className="text-mute">{['', 'Starter', 'Easy', 'Medium', 'Hard', 'Expert'][k.stars]}</span>}</span></button>; })}</div>
    <div><h2 className="text-[22px] font-extrabold leading-tight">{c.name}</h2><p className="mt-1">{c.blurb} Target profit <b className="num">{usd(c.target * (s.T > 200 ? 2 : 1))}</b>.</p>
      <ul className="mt-3 grid gap-2">{[...new Set(c.orders.map(o => o[0]))].map(p => <li key={p} className="flex items-center gap-2"><PartIcon part={p} size={32} /><span><b className="block text-[15px] leading-tight">{PARTS[p].name}</b><span className="text-[14px] text-mute">{PARTS[p].route.map(x => STATIONS[x].name).join(' → ')}</span></span></li>)}</ul>
      <div className="mt-4"><div className="text-[14px] font-bold mb-1">Bay you run by hand</div><div className="flex flex-wrap gap-1.5">{[...c.bays, null].map(b => <button key={b ?? 'none'} aria-pressed={bay === b} onClick={() => setBay(b)} className="min-h-[44px] px-3.5 rounded-xl border-2 font-bold text-[14px] cursor-pointer" style={{ borderColor: bay === b ? '#1d6fe2' : '#d5dce6', background: bay === b ? '#eff6ff' : '#fff' }}>{b ? STATIONS[b].name : 'None'}</button>)}</div><p className="text-[14px] text-mute mt-1">The other bays run themselves. You can switch any of them during the shift.</p></div>
      <div className="flex flex-wrap gap-x-5 gap-y-3 mt-4"><div><div className="text-[14px] font-bold mb-1">Shift length</div><div className="seg">{([[180, '3 min'], [360, '6 min']] as const).map(([t, n]) => <button key={t} aria-pressed={s.T === t} onClick={() => set({ T: t })}>{n}</button>)}</div></div>
        <div><div className="text-[14px] font-bold mb-1">Clock inside a station</div><div className="seg">{([['pause', 'Paused'], ['half', 'Half'], ['live', 'Live']] as const).map(([t, n]) => <button key={t} aria-pressed={s.clock === t} onClick={() => set({ clock: t })}>{n}</button>)}</div></div></div>
      <button className="btn go !min-h-[54px] w-full mt-5 text-[17px] sticky bottom-3 shadow-lg md:static md:shadow-none" onClick={() => onStart(pick, bay)}>Start shift</button></div></div></div></div>;
}

function Debrief({ save: s, onRound, onDone }: { save: Save; onRound: (t: Tools, cap: number, round: number) => void; onDone: () => void }) {
  const sim = s.sim!, r: Report = report(sim), round = sim.round, final = round >= 3, stars = r.stars.filter(Boolean).length;
  const rank = useMemo(() => rankTools(sim), [sim]), limit = PICKS[round] ?? 0, [tools, setTools] = useState<Tools>(() => ({ ...NO_TOOLS, ...Object.fromEntries([...(Object.keys(TOOL) as ToolId[]).filter(k => sim.tools[k]), ...rank.map(x => x.tool)].slice(0, limit).map(k => [k, true])) })), used = Object.values(tools).filter(Boolean).length, [cap, setCap] = useState(sim.cap);
  const top = Math.max(r.takt, ...r.stations.map(x => x.per)) * 1.12, measures: [string, (x: Round) => number, (n: number) => string, string][] = [['Profit', x => x.profit, usd, 'Higher is better'], ['Lead time', x => x.lead ?? 0, n => (n ? `${Math.round(n)} s` : 'None shipped'), 'Lower is better'], ['Average WIP', x => x.wip, n => n.toFixed(1), 'Lower is better'], ['Rolled yield', x => x.rty * 100, n => `${Math.round(n)}%`, 'Higher is better']];
  const toggle = (k: ToolId) => setTools(t => (t[k] || used < limit ? { ...t, [k]: !t[k] } : t)), vs = Math.max(...r.stations.map(x => x.queue + x.work + x.pallet), 1);
  const H = 'text-[22px] font-extrabold tracking-tight';
  return <main className="h-full overflow-y-auto bg-white">
    <header className="py-7 bg-meadow"><div className="max-w-[1100px] mx-auto px-4 sm:px-8"><p className="font-bold">{CONTRACTS[sim.contract].name}, round {round} of 3</p><h1 className="text-[clamp(28px,5vw,44px)] leading-[1.08] font-extrabold tracking-tight mt-1 max-w-[22ch]">{usd(r.profit)} {r.profit < 0 ? 'lost' : 'profit'}, {r.shipped} of {r.demand} shipped</h1>
      <ul className="flex flex-wrap gap-2 mt-4">{STAR.map((n, i) => <li key={n} className="rounded-xl bg-white px-3 py-1.5 font-bold" style={{ color: r.stars[i] ? '#15803d' : '#4a5a70' }}>{r.stars[i] ? '★' : '☆'} {i === 0 ? `${usd(CONTRACTS[sim.contract].target * (sim.T > 200 ? 2 : 1))} profit` : n}</li>)}</ul></div></header>
    <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-7 grid gap-9">
      <section><p className="text-[19px] font-bold max-w-[62ch]">{rank[0] ? r.why[rank[0].tool] : `${STATIONS[r.bottleneck].name} sets the pace. Never let it wait for work.`}</p><dl className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-5">{([['Lead time', r.lead === null ? '–' : `${Math.round(r.lead)} s`], ['On time', `${Math.round(r.onTime * 100)}%`], ['Rolled yield', `${Math.round(r.rty * 100)}%`], ['Value-added share', r.pce === null ? '–' : `${Math.round(r.pce * 100)}%`], ['Scrapped', `${r.scrapped}`]] as const).map(([k, v]) => <div key={k}><dt className="text-[14px] text-mute">{k}</dt><dd className="num text-[28px] font-bold leading-tight">{v}</dd></div>)}</dl>
        {r.little !== null && <p className="mt-3 text-[15px] text-mute max-w-[72ch]">Little's Law: {r.avgWip.toFixed(1)} parts ÷ {(r.th * 60).toFixed(1)} per min gives {Math.round(r.little)} s. Shipped parts took {Math.round(r.lead!)} s. {Math.abs(r.little - r.lead!) > 12 ? 'The gap is scrap and parts still on the floor at the bell.' : ''}</p>}</section>
      <div className="grid md:grid-cols-2 gap-9">
        <section><h2 className={H}>{STATIONS[r.bottleneck].name} was the bottleneck</h2><p className="text-[14px] text-mute">Seconds of bay time per ordered part, against {r.takt.toFixed(1)} s takt</p>
          <div className="grid gap-2.5 mt-4">{r.stations.map(x => <div key={x.id} className="grid grid-cols-[74px_1fr_64px] items-center gap-2 font-semibold text-[15px]"><span>{STATIONS[x.id].name}</span><span className="relative h-6 bg-wash rounded flex">{([[x.va, '#1d6fe2'], [x.setup, '#f59e0b'], [x.rework, '#dc2626']] as const).map(([v, col], i) => <i key={i} className="h-full" style={{ width: `${((x.per * v) / Math.max(0.01, x.va + x.setup + x.rework) / top) * 100}%`, background: col }} />)}<b className="absolute -inset-y-1.5 w-0.5 bg-ink" style={{ left: `${(r.takt / top) * 100}%` }} /></span><span className="num text-right whitespace-nowrap">{x.per.toFixed(1)} s</span></div>)}</div>
          <p className="flex flex-wrap gap-x-4 mt-3 text-[14px] font-semibold"><span><i className="inline-block w-3 h-3 rounded-sm bg-cobalt mr-1.5" />Machine time</span><span><i className="inline-block w-3 h-3 rounded-sm bg-[#f59e0b] mr-1.5" />Changeover</span><span><i className="inline-block w-3 h-3 rounded-sm bg-bad mr-1.5" />Rework</span><span><i className="inline-block w-0.5 h-3.5 bg-ink mr-1.5 align-[-2px]" />Takt</span></p></section>
        <section><h2 className={H}>Where the money went</h2><table className="w-full mt-3"><tbody>{r.ledger.map(([k, v]) => <tr key={k} className="border-b border-line"><td className="py-1.5">{k}</td><td className="num text-right font-bold">{usd(v)}</td></tr>)}<tr><td className="py-2 font-extrabold">Net profit</td><td className="num text-right font-bold text-lg">{usd(r.profit)}</td></tr></tbody></table></section></div>
      <section><h2 className={H}>Value stream: waiting against working</h2><p className="text-[14px] text-mute">Average seconds a part spends at each bay. Parts also spent {Math.round(r.move)} s each being carried, {Math.round(r.dist)} m in all.</p>
        <div className="grid gap-2.5 mt-4">{r.stations.map(x => <div key={x.id} className="grid grid-cols-[74px_1fr] sm:grid-cols-[74px_1fr_250px] items-center gap-x-3 font-semibold text-[15px]"><span>{STATIONS[x.id].name}</span><span className="h-6 flex rounded overflow-hidden bg-wash">{([[x.queue, '#c5d2e2'], [x.work, '#1d6fe2'], [x.pallet, '#f59e0b']] as const).map(([v, col], i) => <i key={i} className="h-full" style={{ width: `${(v / vs) * 100}%`, background: col }} />)}</span><span className="text-[14px] col-start-2 sm:col-start-auto"><span className="num">{Math.round(x.queue)}</span> queue, <span className="num">{Math.round(x.work)}</span> work, <span className="num">{Math.round(x.pallet)}</span> pallet</span></div>)}</div>
        <p className="flex flex-wrap gap-x-4 mt-3 text-[14px] font-semibold"><span><i className="inline-block w-3 h-3 rounded-sm bg-[#c5d2e2] mr-1.5" />Waiting in queue</span><span><i className="inline-block w-3 h-3 rounded-sm bg-cobalt mr-1.5" />Being worked on</span><span><i className="inline-block w-3 h-3 rounded-sm bg-[#f59e0b] mr-1.5" />Waiting for the pallet</span></p></section>
      {r.wastes.length > 0 && <section><h2 className={H}>Wastes you can see in this shift</h2><ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 mt-3">{r.wastes.map(w => <li key={w.name}><b className="block">{w.name}</b><span className="text-mute">{w.text}</span></li>)}</ul></section>}
      {s.rounds.length > 1 && <section><h2 className={H}>Same orders, round by round</h2><p className="text-mute">{s.rounds.map(x => `R${x.round}: ${(Object.keys(TOOL) as ToolId[]).filter(k => x.tools[k]).map(k => TOOL[k][0]).join(', ') || 'push, no tools'}`).join('. ')}.</p><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-3">{measures.map(([n, f, show, dir]) => { const max = Math.max(1, ...s.rounds.map(x => Math.abs(f(x)))); return <div key={n}><b>{n}</b> <span className="text-[13px] text-mute">{dir}</span>{s.rounds.map(x => <div key={x.round} className="grid grid-cols-[24px_1fr] gap-2 items-center mt-1.5"><span className="text-[14px] font-bold">R{x.round}</span><span className="relative h-7 bg-wash rounded overflow-hidden"><i className="absolute inset-y-0 left-0" style={{ width: `${(Math.abs(f(x)) / max) * 100}%`, background: x.round === round ? '#93c0f8' : '#c5d2e2' }} /><span className="num relative pl-2 text-[14px] font-bold leading-7">{show(f(x))}</span></span></div>)}</div>; })}</div></section>}
      <section>{final ? <h2 className={H}>Contract complete, best round {'★'.repeat(s.best[sim.contract]?.stars ?? stars)}</h2> : <><h2 className={H}>Pick {limit === 2 ? 'two' : 'four'} lean tools for round {round + 1}</h2><p className="text-mute">Next round has the same orders and the same bad luck, so any change comes from you. {used} of {limit} picked{used === limit ? '. Remove one to swap it.' : '.'}</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">{(Object.keys(TOOL) as ToolId[]).map(k => <button key={k} aria-pressed={tools[k]} disabled={!tools[k] && used >= limit} onClick={() => toggle(k)} className="text-left rounded-xl border-2 p-3.5 cursor-pointer disabled:cursor-default flex flex-col" style={{ borderColor: tools[k] ? '#1d6fe2' : '#d5dce6', background: tools[k] ? '#eff6ff' : '#fff' }}><b className="text-[17px]">{tools[k] ? '● ' : '○ '}{TOOL[k][0]}</b><span className="block text-[15px]">{TOOL[k][1]}</span><span className="block text-[14px] text-mute mt-1">{TOOL[k][2]}</span>{!final && rank[0]?.tool === k && <span className="block text-[14px] font-bold text-cobalt mt-1">Best in an Auto-Run replay, +{usd(rank[0].gain)}</span>}</button>)}</div>
        {tools.kanban && <div className="flex items-center gap-3 mt-3"><span className="font-bold">Parts allowed per bay</span><div className="seg">{[1, 2, 3, 4].map(n => <button key={n} aria-pressed={cap === n} onClick={() => setCap(n)}>{n}</button>)}</div></div>}</>}
        <div className="flex flex-wrap gap-2 mt-5">{!final && <button className="btn go !min-h-[54px] px-8 text-[17px]" onClick={() => onRound(tools, cap, round + 1)}>Start round {round + 1}</button>}<button className="btn !min-h-[54px]" onClick={() => onRound(sim.tools, sim.cap, round)}>Replay round {round}</button><button className={`btn !min-h-[54px] ${final ? 'go' : ''}`} onClick={onDone}>Choose another contract</button></div></section>
    </div></main>;
}
