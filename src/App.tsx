import Planner, { PlanReview, firstPlan } from './Plan.tsx';
import TourBox from './Tour.tsx';
import { tourFor } from './tours.ts';
import { platform } from './platform.ts';
import { NAME } from './name.ts';
import { Guide, Info, Story } from './Story.tsx';
import { MACHINES, routeText } from './machines.ts';
import { isOpen, starsFor, totalStars } from './unlock.ts';
import { KEY, restore, type Next, type Round, type Save } from './save.ts';
import { MeasureChart } from './Tolerance.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { moreFor, DEFECTS, CONTRACTS, CONTRACT_ORDER, CUSTOM, CUSTOM_BAYS, DAY, DAYS, WEEK, goalOf, addBay, flowsOf, setCustom, type Custom, IDS, NO_TOOLS, doNext, rankTools, unitOf, PARTS, STATIONS, createSim, cycleOf, demand, dress, load, onItsWay, routeOf, price, release, decline, LEDGER, report, startRun, step, takt, type Mode, type PartId, type Defect, type Report, type Sim, type StationId, type ToolId, type Tools, TIMES, compareRules, configure, isChanged, queueOf, ruleOf, type Rule } from './engine.ts';
import Settings, { RULE } from './Settings.tsx';
import { PartIcon } from './Art.tsx';
import Campus from './Campus.tsx';
import Vsm from './Vsm.tsx';
import Bench, { WearBar, freeze, type Result } from './Bench.tsx';
import { beep, setMuted } from './sound.ts';

const first = (p: PartId) => [...new Set(flowsOf(p).map(f => STATIONS[f.route[0]].name))].join(' and ');
const path = (r: StationId[]) => r.map(x => STATIONS[x].name).join(' → ');
const usd = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString()}`;
const mmss = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
const TOOL: Record<ToolId, [string, string, string]> = {
  flow: ['One-piece flow', 'Each part moves on as soon as it is done.', 'Without it, parts wait until their pallet is full.'],
  kanban: ['Kanban pull', 'Cards cap the work waiting at each bay, whatever the part.', 'A cap set too low starves the bottleneck. With many different parts, this shared cap suits a job shop better than a Kanban for each part number.'],
  jidoka: ['Jidoka', 'A bay stops a bad part where it is made.', 'Pays off most when defects hide until QC.'],
  get smed(): [string, string, string] { return ['SMED', `Prepare the next setup while the machine runs. Cuts changeover time by ${Math.round(100 - TIMES.smed * 100)}%.`, 'No help if you only make one part.']; },
  poka: ['Poka-yoke', 'Fixtures and stops block the usual mistakes, by hand and when a machine runs itself.', 'Fewer defects, but it does not catch the rest.'],
  tpm: ['TPM', 'Planned care prevents the breakdown and cuts tool wear.', 'Matters most when the lathe is the bottleneck.'],
  cell: ['Cell layout', 'Bays sit in route order, so parts travel less.', 'A small gain unless queues are already short.'],
  heijunka: ['Heijunka', 'Releases a level mix, one part at a time, near takt.', 'Needs SMED and one-piece flow first, or changeovers pile up.'],
};
/** What each tool does for the player, in plain words, before its lean name. */
const GAIN: Record<ToolId, string> = { flow: 'Move parts one at a time', kanban: 'Limit the work waiting', jidoka: 'Stop bad parts early', smed: 'Faster changeovers', poka: 'Prevent mistakes', tpm: 'Prevent breakdowns', cell: 'Shorter walks', heijunka: 'Mix the order of work' };
const STARTER: ToolId[] = ['flow', 'smed', 'poka', 'jidoka', 'kanban', 'tpm', 'cell', 'heijunka'];
const PICKS = [0, 2, 4];

/** A skip in progress: the bay it runs to, and what was already waiting for the player when it began. */
interface Skip { to: StationId | null; known: string[] }
const SKIP = 20;
/** The lathe needs a new tool, and still has parts to cut. */
const isWorn = (sim: Sim) => { const m = sim.st.lathe; return CONTRACTS[sim.contract].bays.includes('lathe') && m.wear > 60 && !m.wantDress && m.phase !== 'dress' && moreFor(sim, 'lathe'); };
/** Everything that is waiting for the player right now. Anything new ends a skip. */
const needs = (sim: Sim, starts: Save['starts']) => [
  ...sim.orders.filter(o => !o.parent && o.arr <= sim.t && o.rel === null && (o.rush || starts === 'me')).map(o => `order-${o.id}`),
  ...(isWorn(sim) ? ['tool'] : []),
  ...CONTRACTS[sim.contract].bays.filter(b => sim.st[b].mode === 'hands' && sim.st[b].phase === 'ready' && sim.st[b].downLeft <= 0)];
const atBay = (sim: Sim, id: StationId) => ['setup', 'ready'].includes(sim.st[id].phase) && sim.st[id].downLeft <= 0;
/** Lets the truck leave the picture before the results open. */
function Depart({ onGone }: { onGone: () => void }) {
  const go = useRef(onGone); go.current = onGone;
  useEffect(() => { beep('ship'); const id = setTimeout(() => go.current(), 3700); return () => clearTimeout(id); }, []);
  return null;
}
const isDone = (sim: Sim) => !sim.orders.some(o => !o.parent && (o.arr > sim.t || o.good < o.qty));

export default function App({ saved }: { saved: string | null }) {
  const g = useRef<Save>(null!); if (!g.current) { g.current = restore(saved); setMuted(g.current.muted); }
  const s = g.current, [, draw] = useState(0), paint = () => draw(n => n + 1);
  const [paused, setPaused] = useState(!!s.sim && s.screen === 'play'), [bench, setBench] = useState<StationId | null>(null), [sel, setSel] = useState<StationId | null>(null), [drawer, setDrawer] = useState(false), [speed, setSpeed] = useState(1), [ff, setFf] = useState(false), [skip, setSkip] = useState<Skip | null>(null), [focus, setFocus] = useState<number | null>(null);
  // The story and the machine guide cover the game, which waits underneath.
  const [page, setPage] = useState<{ show: 'story' | 'guide'; at?: StationId; /** Watched before the first shift. */ first?: boolean } | null>(null);
  const tour = s.screen === 'play' && s.sim && !paused && !page ? tourFor(s.sim, bench, s.tips, s.starts) : null;
  const lead = useRef<number | null>(null); if (s.screen === 'home' || s.screen === 'play') lead.current = null;
  const demo = useRef<Sim>(null!); if (!demo.current) { demo.current = createSim({ contract: 7, T: 360, seed: 11 }); for (let i = 0; i < 450; i++) tickDemo(demo.current); }
  const seen = useRef(s.sim?.seq ?? 0), ctl = useRef({ paused, bench, speed, ff, skip, tour: false, leaving: false, story: false }); ctl.current = { paused, bench, speed, ff, skip, tour: !!tour || !!page, leaving: false, story: page?.show === 'story' };
  const save = () => platform.save(KEY, JSON.stringify(g.current)); freeze(paused || !!tour || !!page);
  const learned = (key: string) => set({ tips: [...s.tips, key] });
  const set = (p: Partial<Save>) => { Object.assign(g.current, p); save(); paint(); };

  // Leaving the app pauses the shift and saves it. Back closes the top layer first.
  const back = useRef<() => boolean>(() => false); back.current = () => {
    if (page) { setPage(null); return true; }
    if (s.screen === 'settings' || s.screen === 'plan') { set({ screen: 'setup', next: null }); return true; }
    if (s.screen === 'setup') { set({ screen: 'home' }); return true; }
    if (s.screen !== 'play') return false;
    if (tour) learned(tour.key); else if (paused) setPaused(false); else if (bench) { setBench(null); save(); } else if (sel || drawer) { setSel(null); setDrawer(false); } else if (focus !== null) setFocus(null); else setPaused(true);
    return true;
  };
  useEffect(() => { const a = platform.onBack(() => back.current()), b = platform.onHide(() => { const G = g.current; if (G.screen === 'play' && G.sim && !G.sim.over) setPaused(true); save(); }); return () => { a(); b(); }; }, []);
  useEffect(() => {
    let id = 0, last = performance.now(), acc = 0, saved = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000), c = ctl.current, G = g.current; last = now;
      if (G.screen === 'home' || c.story) { tickDemo(demo.current, dt); if (demo.current.over) demo.current = createSim({ contract: 7, T: 360, seed: 11 }); }
      else if (G.screen === 'play' && G.sim && !G.sim.over && !c.paused && !c.tour && !c.leaving) {
        if (c.ff && c.bench) { const st = G.sim.st[c.bench]; if (st.phase === 'ready' && st.downLeft <= 0 || !onItsWay(G.sim, c.bench)) { ctl.current.ff = false; setFf(false); } }
        acc += dt * (c.bench && c.ff ? (G.sim.st[c.bench].phase === 'setup' ? 2.6 : 6) : c.bench ? (G.clock === 'pause' ? 0 : G.clock === 'half' ? 0.5 : 1) : c.skip ? SKIP : c.speed);
        while (acc >= 0.05) { if (G.starts === 'auto') for (const o of G.sim.orders) if (!o.rush && o.rel === null && o.arr <= G.sim.t) release(G.sim, o.id); step(G.sim, 0.05); acc -= 0.05;
          const k = ctl.current.skip; if (!k || c.bench) continue;
          const fresh = needs(G.sim, G.starts).filter(x => !k.known.includes(x)), here = !!k.to && atBay(G.sim, k.to);
          if (here || fresh.length || G.sim.over || isDone(G.sim) || (!k.to && G.sim.units.length > 0)) { acc = 0; ctl.current.skip = null; setSkip(null); if (here && !fresh.some(x => x.startsWith('order-'))) open(k.to!); }
        }
        if (now - saved > 2000) { saved = now; save(); }
      }
      if (G.screen === 'play' && G.sim) {
        const n = Math.min(G.sim.events.length, G.sim.seq - seen.current); if (n > 0) for (const e of G.sim.events.slice(-n)) { if (e.kind === 'ship' || e.kind === 'late') beep('ship'); else if (e.kind === 'scrap' || e.kind === 'jam') beep('bad'); else if (e.kind === 'order' || e.kind === 'rush') beep('bell'); }
        seen.current = G.sim.seq;
        if (G.sim.over && !c.bench) finish();
      }
      if (G.screen === 'home' || G.screen === 'play' || c.story) paint();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id);
  }, []);

  function start(contract: number, tools: Tools, cap: number, round: number, rounds: Round[], hands?: StationId | null, rule?: Rule | null, planned = false) {
    // A weekly plan is made, or changed, before each round.
    if (contract === WEEK && !planned) { set({ contract, rounds, sim: null, screen: 'plan', plan: s.plan ?? firstPlan(), next: { tools, cap, round, rounds, hands, rule } }); return; }
    // A new contract puts you on one bay and automates the rest. Later rounds keep your own choices.
    if (hands !== undefined) s.modes = Object.fromEntries(IDS.map(i => [i, i === hands ? 'hands' : 'auto']));
    const shop = hands !== undefined ? s.rule : rule; if (shop) s.rules = Object.fromEntries(IDS.map(i => [i, (hands !== undefined && s.bayRules[i]) || shop]));
    // Rounds and restarts keep the same luck, so results compare. A new shift gets new luck.
    const same = s.sim?.contract === contract ? s.sim : null;
    setFocus(null); setFf(false); setSkip(null);
    seen.current = 0; setPaused(false); setBench(null); setSel(null); setDrawer(false);
    set({ contract, rounds, news: s.news.filter(i => i !== contract), screen: 'play', next: null, sim: createSim({ contract, T: s.T, seed: same?.seed ?? (contract === WEEK ? 7 + contract : 1 + Math.floor(Math.random() * 9999)), easy: same ? same.easy : s.level === 'easy', tools, cap, round, modes: s.modes, rules: s.rules, plan: s.plan ?? undefined }) });
  }
  function finish() {
    const G = g.current, sim = G.sim!, r = report(sim), stars = r.stars.filter(Boolean).length, key = sim.easy ? 'bestEasy' : 'best', old = G[key][sim.contract] ?? { profit: 0, stars: 0 };
    setSel(null); setDrawer(false); beep('bell');
    const after = { ...G, [key]: isChanged() ? G[key] : { ...G[key], [sim.contract]: { profit: Math.max(old.profit, Math.round(r.profit)), stars: Math.max(old.stars, stars) } } };
    set({ screen: 'debrief', news: [...G.news, ...CONTRACT_ORDER.filter(i => !isOpen(G, i) && isOpen(after, i))], modes: Object.fromEntries(IDS.map(i => [i, sim.st[i].mode])), rules: Object.fromEntries(IDS.map(i => [i, sim.st[i].rule ?? 'fifo'])), [key]: after[key],
      rounds: [...G.rounds.filter(x => x.round !== sim.round), { round: sim.round, rule: ruleOf(sim), tools: sim.tools, cap: sim.cap, profit: r.profit, lead: r.lead, wip: r.avgWip, onTime: r.onTime, rty: r.rty, stars: r.stars }].sort((a, b) => a.round - b.round) });
  }
  const open = (id: StationId) => { if (id === 'qc') { setSel(id); return; } setFf(false); const sim = s.sim!; if (sim.over || !CONTRACTS[sim.contract].bays.includes(id)) return; sim.st[id].mode = 'hands'; setSel(null);
    // With the clock paused at the bench, wait for the part on the floor, where it can be seen coming.
    if (s.clock === 'pause' && sim.st[id].phase === 'idle' && onItsWay(sim, id)) { setBench(null); setSkip({ to: id, known: needs(sim, s.starts) }); return; }
    setSkip(null); setBench(id); };

  if (s.screen === 'debrief' && s.sim) return <Debrief save={s} onRound={(tools, cap, round, rule) => start(s.contract, tools, cap, round, s.rounds, undefined, rule)} onDone={next => { lead.current = next ?? null; set({ screen: 'setup', sim: null, rounds: [], ...(next !== undefined && { contract: next }) }); }} />;
  const lock = (n: Next) => start(WEEK, n.tools, n.cap, n.round, n.rounds, n.hands, n.rule, true);
  const played = !!s.sim || [s.best, s.bestEasy].some(x => Object.keys(x).length > 0);
  const storyDone = (skipped: boolean) => {
    const first = page?.first; if (!s.tips.includes('story')) learned('story'); setPage(null); if (!first) return;
    // A new player goes straight to the easiest job. Anyone else picks a contract.
    if (played || skipped) set({ screen: 'setup' }); else start(CONTRACT_ORDER[0], NO_TOOLS, TIMES.cap, 1, [], handFor(CONTRACT_ORDER[0], s.hand));
  };
  if (page?.show === 'story') return <Story name="story" demo={demo.current} end={page.first && !played ? 'Make a part' : 'Done'} onDone={storyDone} />;
  const guide = page && <Guide at={page.at} onStory={() => setPage({ show: 'story' })} onClose={() => setPage(null)} />;
  if (s.screen === 'home') return <div className="relative h-full overflow-clip"><Campus sim={demo.current} bays={IDS} quiet />
    <main className="absolute inset-0 flex flex-col justify-between md:justify-end short:justify-end items-center md:items-start short:items-start text-center md:text-left short:text-left px-5 md:p-10 short:p-3 pt-[9vh] pb-8 pointer-events-none">
      {/* Upright phones have room above and below the shop. Elsewhere the title and button share a card in the corner. */}
      <div className="contents md:flex short:flex flex-col gap-5 short:gap-2.5 md:bg-white/95 short:bg-white/95 md:shadow-lg short:shadow-lg rounded-3xl md:p-7 short:p-4 md:w-[400px] short:w-[270px]">
        <div><h1 className="text-[clamp(44px,14vw,76px)] md:text-[58px] short:text-[38px] leading-[.95] font-extrabold tracking-tight ">{NAME.replace('Shop Floor', 'Shop\u00a0Floor')}</h1><p className="mt-2 short:mt-1 text-[17px] short:text-[15px] font-semibold">Run your own metalworking shop</p></div>
        <button className="btn go w-full max-w-[340px] !min-h-[60px] short:!min-h-[48px] text-[20px] shadow-lg pointer-events-auto" onClick={() => (s.tips.includes('story') ? set({ screen: 'setup' }) : setPage({ show: 'story', first: true }))}>{played ? 'Continue' : 'Start'}</button></div></main></div>;
  // These pages stand on a plain floor with nothing moving behind them, so they scroll like any page on a phone.
  if (s.screen !== 'play' || !s.sim) return <div className="relative h-full bg-meadow">{guide}
    {s.screen === 'settings' ? <Settings cfg={s.cfg} rule={s.rule} onChange={cfg => { configure(cfg); set({ cfg, sim: null, rounds: [] }); }} onRule={rule => set({ rule })} onWeek={() => start(WEEK, NO_TOOLS, TIMES.cap, 1, [], handFor(WEEK, s.hand))} onClose={() => set({ screen: 'setup' })} play={s} onPlay={set} />
      : s.screen === 'plan' && s.next ? <Planner plan={s.plan ?? firstPlan()} tools={s.next.tools} cap={s.next.cap} rule={s.next.rule ?? (s.next.hands !== undefined ? s.rule : s.rules)} round={s.next.round} onPlan={plan => set({ plan })} onLock={() => lock(s.next!)} onBack={() => back.current()} />
      : <Setup save={s} set={set} lead={lead} onInfo={() => setPage({ show: 'guide' })} onResume={s.sim && !s.sim.over ? () => { seen.current = s.sim!.seq; setBench(null); setPaused(false); set({ screen: 'play' }); } : null} onStart={(c, hands) => { set({ sim: null }); start(c, NO_TOOLS, TIMES.cap, 1, [], hands); }} />}</div>;

  const sim = s.sim, c = CONTRACTS[sim.contract], tk = takt(sim), r = report(sim), m = sel && sim.st[sel], inUse = sel && c.bays.includes(sel);
  const tickets = sim.orders.filter(o => !o.parent && o.arr <= sim.t && o.good < o.qty).sort((a, b) => (a.rel === null ? 0 : 1) - (b.rel === null ? 0 : 1) || a.due - b.due), firm = sim.orders.filter(o => !o.parent && !o.rush && o.arr > sim.t && o.arr <= sim.t + 45), upcoming = sim.orders.find(o => !o.parent && o.arr > sim.t);
  // Tapping an order shows its own route in place of the shop's quiet flow arrows.
  const shown = tickets.find(o => o.id === focus);
  const routes = shown ? [{ part: shown.part, strong: true }] : [];
  // The single most useful thing to do right now.
  const yours = c.bays.filter(b => sim.st[b].mode === 'hands' && sim.st[b].phase === 'ready' && sim.st[b].downLeft <= 0).sort((a, b) => load(sim, b) - load(sim, a))[0], toSend = tickets.find(o => o.rel === null && (o.rush || s.starts === 'me'));
  const worn = isWorn(sim), busyWith = m ? sim.units.find(u => u.id === m.cur)?.part : undefined;
  const send = (id: number) => { release(sim, id); beep('hit'); paint(); };
  const refuse = (id: number) => { decline(sim, id); if (focus === id) setFocus(null); beep('hit'); save(); paint(); };
  const move: { text: string; label: string; go: () => void; ticket: boolean; no?: () => void } | null = toSend && (toSend.rush || !yours) ? toSend.rush ? { text: `Rush order: ${toSend.qty} × ${PARTS[toSend.part].name}, due in ${mmss(toSend.due - sim.t)}.`, label: 'Accept', go: () => send(toSend.id), no: () => refuse(toSend.id), ticket: true } : { text: `${toSend.qty} × ${PARTS[toSend.part].name} ordered. First stop${PARTS[toSend.part].kit ? 's' : ''}: ${first(toSend.part)}.`, label: `Start ${toSend.qty}`, go: () => send(toSend.id), ticket: true }
    : worn ? { text: 'The cutting tool is worn. Parts may fail.', label: 'Change tool', go: () => { dress(sim); paint(); }, ticket: false }
    : yours ? { text: yours === 'asm' ? 'Gearbox parts are ready.' : `${PARTS[unitOf(sim, sim.st[yours].cur)!.part].name} is ready.`, label: `Start ${STATIONS[yours].name}`, go: () => open(yours), ticket: false } : null;
  // Everything is shipped: the rest of the shift has nothing in it, so run the clock out at once.
  const allDone = !tickets.length && !upcoming && !sim.over, results = () => { while (!sim.over) step(sim, 0.05); finish(); };
  // The truck drives off with the goods while the clock waits, and then the results open. The ref is read by the loop.
  const leaving = allDone && !bench; ctl.current.leaving = leaving;
  // With nothing to do, say so, and offer to skip the wait at the player's own station.
  const station = c.bays.find(b => sim.st[b].mode === 'hands'), coming = !!station && onItsWay(sim, station), left = demand(sim) - sim.m.shipped;
  const hint = skip ? 'Skipping ahead…' : move || sim.over || allDone ? null : coming ? `Parts are on their way to ${STATIONS[station!].name}.` : !left ? `All ${demand(sim)} shipped. A rush order may still come.` : station && !moreFor(sim, station) ? `${STATIONS[station].name} is done. ${left} still to ship.` : !tickets.length ? 'Waiting for the next order.' : 'The machines are working.';
  const canSkip = !skip && (!!station || !tickets.length), ahead = () => (coming ? open(station!) : setSkip({ to: station ?? null, known: needs(sim, s.starts) }));
  // Every machine runs itself, so the player is only watching.
  const idle = !skip && !canSkip && !station && speed < 4;
  // Your own station opens with one tap when a part is there or on its way. Other bays show what they are doing.
  const touch = (id: StationId) => { setDrawer(false); setSkip(null); const st = sim.st[id]; if (st.mode === 'hands' && st.downLeft <= 0 && (st.phase === 'ready' || onItsWay(sim, id))) { open(id); return; } setSel(sel === id ? null : id); };
  return <div className="relative h-full overflow-clip">
    {leaving && !paused && !sel && !drawer && !tour && <Depart onGone={results} />}
    <Campus away={leaving} sim={sim} bays={c.bays} selected={sel} routes={routes} follow={yours ? null : shown?.id ?? null} onSelect={touch} nudge={!sel && !bench && !paused ? yours : null} />
    {allDone && !bench && !paused && !sel && !drawer && <div className="absolute left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 top-[68px] sm:top-[70px] z-10 rounded-2xl bg-cobalt text-white pl-4 pr-1.5 py-1.5 min-h-[56px] flex items-center gap-3 shadow-lg sm:w-max"><span className="font-bold flex-1">All orders shipped. The truck is leaving.</span><button className="btn shrink-0" onClick={results}>See results</button></div>}
    {hint && !bench && !paused && !sel && !drawer && <div className={`${skip || canSkip ? 'short:!p-0 short:!top-3 short:!bg-transparent short:!shadow-none' : 'short:!hidden'} absolute left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 top-[68px] sm:top-[70px] z-10 rounded-2xl bg-white/95 shadow-md pl-4 pr-1.5 py-1.5 min-h-[48px] flex items-center gap-3 sm:w-max sm:max-w-[600px]`}><span className="font-semibold flex-1 text-mute short:hidden">{hint}</span>{skip ? <button className="btn shrink-0" onClick={() => setSkip(null)}>Stop</button> : canSkip && <button className="btn go shrink-0" onClick={ahead}>Skip ahead</button>}{idle && <button className="btn shrink-0" onClick={() => setSpeed(4)}>Speed up</button>}</div>}
    <div className="absolute top-3 inset-x-3 flex items-start gap-2 z-[11] pointer-events-none [&>*]:pointer-events-auto">
      <div data-tour="status" className="pill flex items-center gap-x-3 sm:gap-x-4 px-3 sm:px-4 min-h-[48px] text-[15px] font-bold whitespace-nowrap min-w-0"><span className="hidden md:inline short:!hidden">{c.name}, {sim.easy ? 'Easy, ' : ''}round {sim.round}</span>{sim.plan && <span aria-label="Day">{DAYS[Math.min(4, Math.floor(sim.t / DAY))]}</span>}<span className="leading-none sm:leading-normal"><span className="num sm:text-lg" aria-label="Time left">{mmss(sim.T - sim.t)}</span><Cap>left</Cap></span><span className="leading-none sm:leading-normal"><span className="num">{sim.m.shipped}/{demand(sim)}</span><span className="hidden sm:inline"> shipped</span><Cap>shipped</Cap></span><span className="leading-none sm:leading-normal"><span className="num" style={{ color: r.profit >= goalOf(sim.contract, sim.T, sim.easy) ? '#15803d' : undefined }}>{usd(r.profit)}</span><Cap>{`of ${usd(goalOf(sim.contract, sim.T, sim.easy))} goal`}</Cap></span></div>
      <div className="ml-auto flex gap-1.5 sm:gap-2 shrink-0"><button className="pill h-12 px-4 font-bold cursor-pointer hidden sm:block" onClick={() => setPage({ show: 'guide', at: sel ?? station })}>Guide</button><button className="pill h-12 min-w-[46px] px-2 sm:px-3.5 font-bold num cursor-pointer" aria-label={`Speed ${speed} times`} onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}>{speed}×</button><button className="pill h-12 min-w-[46px] px-3 sm:px-4 font-bold cursor-pointer" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused(!paused)}><span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span><svg className="sm:hidden mx-auto" width="16" height="18" viewBox="0 0 16 18" aria-hidden="true"><path d="M2 1h4v16H2zM10 1h4v16h-4z" fill="#182230" /></svg></button><button className="pill h-12 px-4 font-bold cursor-pointer hidden md:block" aria-pressed={s.muted} onClick={() => { setMuted(!s.muted); set({ muted: !s.muted }); }}>{s.muted ? 'Sound off' : 'Sound on'}</button></div>
    </div>
    {move && !bench && !paused && <div className={`absolute left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 top-[68px] sm:top-[70px] z-10 rounded-2xl ${move.no ? 'bg-arc' : 'bg-cobalt'} text-white pl-4 pr-1.5 py-1.5 items-center gap-3 shadow-lg sm:w-max sm:max-w-[600px] ${sel ? 'hidden sm:flex short:!hidden' : move.ticket ? 'hidden sm:flex short:!hidden' : yours ? 'flex short:!hidden' : 'flex'}`}><span className="font-bold flex-1">{move.text}</span><span className="flex gap-1.5 shrink-0">{move.no && <button className="btn !bg-transparent !text-white !border-white/60" onClick={move.no}>Decline</button>}<button className="btn" onClick={move.go}>{move.label}</button></span></div>}

    <div className="absolute bottom-0 inset-x-0 z-10 p-3 pointer-events-none"><div className="flex flex-col-reverse sm:flex-row items-end gap-2 [&>*]:pointer-events-auto">
      <div className="w-full sm:w-auto sm:flex-1 min-w-0 flex gap-2 overflow-x-auto p-1 -m-1 snap-x snap-mandatory scroll-px-1" aria-label="Order tickets">
        {tickets.map(o => { const left = o.due - sim.t, mine = sim.units.filter(u => u.order === o.id && u.to !== 'dock'), on = shown?.id === o.id; return <article data-tour={o.id === (tickets.find(x => x.rel === null) ?? tickets[0]).id ? 'tickets' : undefined} key={o.id} aria-current={on || undefined} onClick={() => setFocus(on ? null : o.id)} className={`pill shrink-0 snap-start p-3 cursor-pointer max-w-[calc(100vw-36px)] ${on ? (PARTS[o.part].kit || PARTS[o.part].route.length > 4 ? 'w-[312px]' : 'w-[264px]') : 'w-[236px]'}`} style={{ boxShadow: on ? `0 0 0 2.5px ${o.rush ? '#7c3aed' : '#1d6fe2'}` : undefined }}>
          {toSend?.id === o.id && <Reveal />}<div className="flex items-center gap-2"><PartIcon part={o.part} size={34} /><div className="min-w-0 flex-1"><b className="block leading-tight truncate">{o.rush && 'Rush: '}{PARTS[o.part].name}</b><span className="text-[14px] font-bold"><span className="num">{o.good}/{o.qty}</span> shipped</span></div><span className="text-right text-[14px] font-bold"><span className="num block" style={{ color: left < 0 ? '#dc2626' : left < 25 ? '#b45309' : undefined }}>{left < 0 ? 'Late' : mmss(left)}</span>{(on || o.rel === null) && <span className="num">{usd(price(o))}</span>}</span></div>
          {!on && o.rel !== null && <p className="mt-1 text-[14px] font-semibold text-mute truncate short:hidden">{whereabouts(sim, o.id)}</p>}
          {on && sim.orders.filter(k => k.parent === o.id).map(k => <Stops key={k.id} name={PARTS[k.part].name.split(' ').pop()!} stops={[...PARTS[k.part].route.filter(b => b !== 'qc').map(b => STATIONS[b].name), 'Ready']} count={i => sim.units.filter(u => u.order === k.id && u.step === i).length} />)}
          {on && <Stops name={PARTS[o.part].kit ? 'Joined' : undefined} stops={PARTS[o.part].route.map(b => STATIONS[b].name)} count={i => mine.filter(u => u.step === i).length} />}
          {o.rel === null && o.rush ? <><p className="mt-1.5 text-[14px] font-semibold short:hidden" style={{ color: '#6d28d9' }}>Pays {Math.round(LEDGER.premium * 100)}% more and helps your goal. No penalty if you decline.</p><div className="flex gap-2 mt-1.5"><button className="btn flex-1 !px-2" onClick={e => { e.stopPropagation(); refuse(o.id); }}>Decline</button><button className="btn go flex-1 !px-2 !bg-arc !border-arc" onClick={e => { e.stopPropagation(); send(o.id); }}>Accept</button></div></> : o.rel === null ? s.starts === 'me' && <button className="btn go w-full mt-2" onClick={e => { e.stopPropagation(); send(o.id); }}>Start {o.qty} at {first(o.part)}</button> : o.toRelease > 0 && !PARTS[o.part].kit && <p className="mt-1.5 text-[14px] font-semibold text-mute">{o.toRelease} more to start{sim.tools.kanban ? ', waiting for a Kanban slot' : ''}</p>}</article>; })}
        {firm.map(o => <div key={o.id} className="short:hidden shrink-0 snap-start w-[190px] self-end rounded-[14px] border-2 border-dashed border-[#5b7a49] bg-white/75 p-2.5 flex items-center gap-2"><PartIcon part={o.part} size={28} /><span className="min-w-0"><b className="block text-[14px] leading-tight">{o.qty} × {PARTS[o.part].name}</b><span className="block text-[13px]">{sim.plan ? 'Starts in' : 'Firm, in'} <span className="num">{Math.ceil(o.arr - sim.t)}</span> s</span></span></div>)}
        {!tickets.length && !firm.length && upcoming && <div className="pill p-3 font-bold">Next order in {Math.ceil(upcoming.arr - sim.t)} s</div>}</div>
      <button className="pill h-12 px-4 font-bold shrink-0 cursor-pointer hidden sm:block" aria-expanded={drawer} onClick={() => { setDrawer(!drawer); setSel(null); }}>Report</button></div></div>

    {drawer && <div className="pill !bg-white absolute right-3 bottom-[76px] short:bottom-3 z-[15] w-[min(340px,calc(100vw-24px))] max-h-[calc(100%-88px)] short:max-h-[calc(100%-24px)] overflow-y-auto p-4"><div className="flex justify-between items-center"><h2 className="font-extrabold text-lg">Shift report</h2><button className="btn" onClick={() => setDrawer(false)}>Close</button></div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2">{([['Lead time', r.lead === null ? '–' : `${Math.round(r.lead)} s`], ['Avg WIP', r.avgWip.toFixed(1)], ['Takt', `${tk.toFixed(1)} s`], ['On time', sim.m.shipped ? `${Math.round(r.onTime * 100)}%` : '–'], ['Rolled yield', `${Math.round(r.rty * 100)}%`], ['Scrap', `${r.scrapped}`]] as const).map(([k, v]) => <div key={k}><dt className="text-[13px] text-mute">{k}</dt><dd className="num text-xl font-bold">{v}</dd></div>)}</dl>
      <div className="mt-3 grid gap-1.5">{r.stations.map(x => <div key={x.id} className="grid grid-cols-[70px_1fr_44px] items-center gap-2 text-[14px] font-semibold"><span>{STATIONS[x.id].name}</span><span className="h-2.5 rounded bg-wash overflow-hidden"><i className="block h-full bg-cobalt" style={{ width: `${Math.min(100, x.util * 100)}%` }} /></span><span className="num text-right">{Math.round(x.util * 100)}%</span></div>)}</div><p className="text-[13px] text-mute mt-1">Share of the shift each bay was busy. OEE so far: {r.stations.filter(x => x.id !== 'qc' && x.id !== 'asm').map(x => `${STATIONS[x.id].name} ${Math.round(x.oee * 100)}%`).join(', ')}.</p></div>}

    {sel && m && <div className="pill !bg-white absolute z-[15] left-3 right-3 bottom-[118px] sm:bottom-[196px] short:!bottom-3 sm:right-auto max-h-[calc(100%-186px)] sm:max-h-[calc(100%-264px)] short:!max-h-[calc(100%-24px)] overflow-y-auto sm:w-[340px] p-4">
      <div className="flex justify-between items-start"><h2 className="font-extrabold text-lg self-center mr-auto">{STATIONS[sel].name}</h2><Info machine={STATIONS[sel].name} onClick={() => setPage({ show: 'guide', at: sel })} className="mr-2" /><button className="btn" onClick={() => setSel(null)}>Close</button></div>
      {inUse && sel === 'qc' ? <><p className="text-[14px] text-mute mt-1">Inspection is automatic. Every part is measured and X-rayed, <span className="num">{STATIONS.qc.auto} s</span> each. QC finds defects but doesn't prevent them, so fix them at the bay that made them.</p>
        <dl className="grid grid-cols-3 gap-2 mt-3">{([['● Passed', sim.qc.pass, '#15803d'], ['▲ Rework', sim.qc.rework, '#b45309'], ['■ Scrapped', sim.qc.scrap, '#dc2626']] as const).map(([k, v, col]) => <div key={k} className="rounded-lg bg-wash p-2"><dt className="text-[13px] font-bold" style={{ color: col }}>{k}</dt><dd className="num text-xl font-bold">{v}</dd></div>)}</dl>
        {sim.m.meas.length > 0 && <div className="mt-3 grid gap-2"><MeasureChart data={sim.m.meas.filter(x => x.kind === 'dia').slice(-9)} kind="dia" /><MeasureChart data={sim.m.meas.filter(x => x.kind === 'pos').slice(-9)} kind="pos" /></div>}
        <b className="block text-[14px] mt-3">Defects found this shift</b>{Object.keys(sim.m.finds).length ? <ul className="mt-1 text-[14px]">{(Object.entries(sim.m.finds) as [Defect, number][]).sort((a, b) => b[1] - a[1]).map(([d, n]) => <li key={d} className="flex justify-between gap-3 border-b border-line py-1"><span>{DEFECTS[d].name}</span><span className="font-bold whitespace-nowrap">{STATIONS[DEFECTS[d].at].name} <span className="num">{n}</span></span></li>)}</ul> : <p className="text-[14px] text-mute">None yet.</p>}</> : inUse ? <><p className="text-[15px]">{MACHINES[sel].does}</p>
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-wash px-3 py-2">{busyWith ? <PartIcon part={busyWith} size={34} /> : null}<span className="min-w-0 flex-1"><b className="block text-[15px] leading-tight">{m.downLeft > 0 ? `Broken down, ${Math.ceil(m.downLeft)} s to repair` : m.phase === 'dress' ? 'Changing the tool' : !busyWith ? 'Nothing to make right now' : m.phase === 'setup' ? `Getting ready for ${PARTS[busyWith].name}` : m.phase === 'ready' ? `${PARTS[busyWith].name} is ready for you` : `Making ${PARTS[busyWith].name}`}</b><span className="text-[14px] text-mute">{Math.max(0, load(sim, sel) - (busyWith ? 1 : 0)) || 'None'} waiting or on the way</span></span></div>
        <b className="block text-[14px] mt-3 mb-1">Who runs it?</b><div className="seg w-full [&>button]:flex-1"><button aria-pressed={m.mode === 'hands'} onClick={() => { m.mode = 'hands'; paint(); }}>You</button><button aria-pressed={m.mode === 'auto'} onClick={() => { m.mode = 'auto'; paint(); }}>The machine</button></div>
        <p className="text-[14px] text-mute mt-1.5">{m.mode === 'auto' ? 'It works by itself, but it won’t notice bad metal.' : 'You make each part yourself, and can put bad metal right.'}</p>
        {sel === 'lathe' && <div className="mt-3 flex items-center gap-3"><WearBar wear={m.wear} /><button className={`btn shrink-0 !px-3 ${m.wear > 60 && !m.wantDress ? 'go' : ''}`} disabled={m.wantDress || m.phase === 'dress'} onClick={() => { dress(sim); paint(); }}>{m.wantDress || m.phase === 'dress' ? 'Changing' : `Change, ${TIMES.dress} s`}</button></div>}
        {m.q.length > 1 && sel !== 'asm' && <details className="mt-3"><summary className="btn w-full cursor-pointer">What it makes next</summary><ul className="mt-2 grid gap-1">{queueOf(sim, sel).slice(0, 5).map((q, i) => { const u = unitOf(sim, q)!; return <li key={q} className="flex items-center gap-2 rounded-lg bg-wash pl-2 min-h-[44px]"><PartIcon part={u.part} size={26} /><span className="flex-1 text-[14px] font-semibold">{PARTS[u.part].name}{u.reworked && ', repair'}</span>{i > 0 && <button className="btn !min-h-[44px] text-[14px]" onClick={() => { doNext(sim, sel, q); paint(); }}>Do first</button>}</li>; })}</ul></details>}
        <button className="btn go w-full mt-3" onClick={() => open(sel)}>{m.mode === 'auto' ? 'Run it yourself' : 'Go to the machine'}</button></> : <><p className="mt-1">{MACHINES[sel].does} No part in this contract needs it. {CONTRACT_ORDER.some(i => CONTRACTS[i].bays.includes(sel) && isOpen(s, i)) ? 'To use it, start one of these:' : 'A contract that uses it opens as you earn stars.'}</p><div className="grid gap-2 mt-3">{CONTRACT_ORDER.filter(i => CONTRACTS[i].bays.includes(sel) && isOpen(s, i)).slice(0, 2).map(i => <button key={i} className="btn" onClick={() => start(i, NO_TOOLS, TIMES.cap, 1, [], sel)}>{CONTRACTS[i].name}</button>)}</div></>}</div>}

    {bench && <Bench key={bench} guided={!s.tips.includes('all') && !s.tips.includes(`made-${bench}`)} detail={s.detail} onDetail={() => set({ detail: !s.detail })} onInfo={() => setPage({ show: 'guide', at: bench })} ff={ff} sim={sim} id={bench} clock={s.clock} onClose={() => { setBench(null); save(); }} onAuto={() => { sim.st[bench].mode = 'auto'; setBench(null); }}
      onSubmit={(res: Result) => { const st = sim.st[bench], from = sim.t; startRun(sim, bench, res); if (!sim.tried?.includes(bench)) sim.tried = [...(sim.tried ?? []), bench]; if (!s.tips.includes(`made-${bench}`)) learned(`made-${bench}`); if (s.clock !== 'pause') { st.rem = Math.max(0.5, cycleOf(sim, bench, sim.units.find(u => u.id === st.cur)!) - 6); return 0; } const u = st.cur; let n = 0; while (st.cur === u && st.phase === 'run' && !sim.over && n++ < 900) step(sim, 0.05); return sim.t - from; }}
      rush={!!toSend?.rush} onNext={first => { if (!first && toSend?.rush) { setBench(null); return; } if (s.clock !== 'pause') return; if (sim.st[bench].phase === 'idle' && onItsWay(sim, bench)) open(bench); else setFf(true); }} />}
    {guide}
    {tour && <TourBox key={tour.key} tour={tour} onDone={() => learned(tour.key)} onSkip={() => set({ tips: ['all', 'story'] })} />}
    {paused && <div className="absolute inset-0 z-30 grid place-items-center p-4" style={{ background: 'rgba(120,160,95,.35)', backdropFilter: 'blur(5px)' }}><div className="bg-white rounded-2xl shadow-xl p-6 short:p-4 w-full max-w-[340px] short:max-w-[520px] max-h-full overflow-y-auto grid short:grid-cols-2 gap-2"><h2 className="font-extrabold text-2xl mb-1 short:col-span-2">Shift paused</h2><button className="btn go" autoFocus onClick={() => setPaused(false)}>Resume shift</button><button className="btn sm:!hidden" onClick={() => { setPaused(false); setSel(null); setDrawer(true); }}>Shift report</button><button className="btn" onClick={() => start(sim.contract, sim.tools, sim.cap, sim.round, s.rounds, undefined, undefined, true)}>Restart round</button><button className="btn" onClick={() => { set({ tips: ['story'] }); setPaused(false); }}>Show the tutorial again</button><button className="btn" onClick={() => setPage({ show: 'guide', at: station })}>Machine guide</button><button className="btn" onClick={() => { setMuted(!s.muted); set({ muted: !s.muted }); }}>{s.muted ? 'Turn sound on' : 'Turn sound off'}</button><button className="btn" onClick={() => { setPaused(false); set({ screen: 'setup', sim: null, rounds: [] }); }}>Leave shift</button></div></div>}
  </div>;
}
/** Slides the ticket strip to the order it sits in, so the next order to release is always on screen. */
const Reveal = () => { const at = useRef<HTMLSpanElement>(null); useEffect(() => { const card = at.current!.closest('article')!, strip = card.parentElement!; strip.scrollTo({ left: card.offsetLeft - strip.offsetLeft - 6, behavior: 'smooth' }); }, []); return <span ref={at} hidden />; };
/** Where an order's parts are, in a few words. Kit parts count too. */
function whereabouts(sim: Sim, id: number) {
  const ids = new Set(sim.orders.filter(o => o.id === id || o.parent === id).map(o => o.id)), n = new Map<string, number>(), kit = PARTS[sim.orders.find(o => o.id === id)!.part].kit;
  for (const u of sim.units) if (ids.has(u.order)) { const k = u.to === 'dock' ? 'the truck' : STATIONS[routeOf(u)[u.step]].name; n.set(k, (n.get(k) ?? 0) + 1); }
  // A housing and a shaft waiting together at Assembly count as one gearbox.
  const at = (p: string) => sim.units.filter(u => ids.has(u.order) && u.to !== 'dock' && u.part === p && routeOf(u)[u.step] === 'asm').length, pairs = kit ? Math.min(...kit.map(at)) : 0;
  if (pairs) n.set(STATIONS.asm.name, n.get(STATIONS.asm.name)! - pairs);
  return n.size ? [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} at ${k}`).join(', ') : 'Starting';
}
/** A small caption under a number, for phones only. */
const Cap = ({ children }: { children: string }) => <span className="block sm:hidden text-[12px] font-semibold text-mute leading-none mt-1">{children}</span>;
/** One row of stops on a ticket, with how many pieces are at each. */
function Stops({ name, stops, count }: { name?: string; stops: string[]; count: (i: number) => number }) {
  return <div className={`short:hidden ${name ? 'mt-1 flex items-center gap-1.5' : 'mt-2'}`}>{name && <span className="w-[54px] shrink-0 text-[13px] font-bold text-mute">{name}</span>}<ol className="flex-1 flex gap-1" aria-label={`Where the ${name ?? 'parts'} are`}>{stops.map((b, i) => { const n = count(i); return <li key={b} className="flex-1 min-w-0 rounded-lg px-0.5 py-1 text-center text-[13px] font-semibold leading-tight whitespace-nowrap" style={{ background: n ? '#1d6fe2' : '#eef2f7', color: n ? '#fff' : '#4a5a70' }}><span className={name ? 'mr-1' : 'block'}>{b}</span><span className="num font-bold">{n || '·'}</span></li>; })}</ol></div>;
}
function tickDemo(d: Sim, dt = 0.1) { for (const o of d.orders) release(d, o.id); if (d.st.lathe.wear > 55) dress(d); step(d, dt); }

/** The bay the player starts on: their choice in Settings, or the one the contract suggests. */
const handFor = (contract: number, hand: Save['hand']): StationId | null => { const c = CONTRACTS[contract]; return hand === 'none' ? null : hand === 'best' || !c.bays.includes(hand) ? c.hands : hand; };

function Setup({ save: s, set, onStart, onResume, onInfo, lead }: { /** The open contract, kept here so a visit to Settings doesn't close it. After a finished shift it holds the next one. */ lead: { current: number | null }; onInfo: () => void; /** Set when a shift is still running. */ onResume: (() => void) | null; save: Save; set: (p: Partial<Save>) => void; onStart: (c: number, hands: StationId | null) => void }) {
  const list = useRef<HTMLDivElement>(null), [every, setEvery] = useState(false), [route, setRoute] = useState(s.custom.route), [chosen, setChosen] = useState<number | null>(lead.current), setPick = (i: number | null) => { lead.current = i; setChosen(i); }, pick = chosen ?? CONTRACT_ORDER[0], easy = s.level === 'easy', stars = easy ? s.bestEasy : s.best, wide = innerWidth >= 768, total = totalStars(s), locked = !isOpen(s, pick), left = starsFor(pick) - total, empty = pick === CUSTOM && !route.length;
  // On a phone the details open under the contract, so bring the tapped one to the top.
  const show = () => list.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'start' });
  const choose = (i: number) => { if (chosen === i && innerWidth < 768) { setPick(null); return; } setPick(i); if (innerWidth < 768) requestAnimationFrame(() => requestAnimationFrame(show)); };
  // Your own route: every change rebuilds the part, its orders and its target. An old best score no longer applies.
  const change = (p: Partial<Custom>) => {
    const next = { ...s.custom, ...p }, bestEasy = { ...s.bestEasy }; if (p.route) setRoute(p.route); if (!next.route.length) return;
    setCustom(next); const best = { ...s.best }; if (p.route || p.demand || p.work) { delete best[CUSTOM]; delete bestEasy[CUSTOM]; } set({ custom: next, best, bestEasy, ...(s.sim?.contract === CUSTOM && { sim: null, rounds: [] }) });
  };
  // Locked contracts stay out of the way: only the next one shows until the player asks for the rest.
  const shutOnes = CONTRACT_ORDER.filter(i => !isOpen(s, i)), later = every || (locked && chosen !== null && pick !== shutOnes[0]) ? [] : shutOnes.slice(1);
  const c = CONTRACTS[pick], hand = handFor(pick, s.hand), parts = [...new Set(c.orders.map(o => o[0]))];
  const detail = <div className={wide ? '' : 'px-1 pt-1 pb-3'}>{pick === CUSTOM ? <Builder custom={s.custom} route={route} change={change} target={goalOf(CUSTOM, s.T, easy)} /> : <>{wide && <h2 className="text-[24px] font-extrabold leading-tight">{c.name}</h2>}<p className="mt-1 text-[16px]">{c.blurb}</p>
      <h3 className="mt-3 text-[14px] font-bold text-mute">What you make</h3><ul className="mt-1.5 grid gap-2">{parts.map(p => <li key={p} className="flex items-center gap-2.5"><PartIcon part={p} size={34} /><span><b className="block text-[15px] leading-tight">{c.orders.reduce((n, o) => n + (o[0] === p ? o[1] : 0), 0) * (s.T > 200 ? 2 : 1)} × {PARTS[p].name}</b><span className="text-[14px] text-mute">{PARTS[p].kit ? <>{flowsOf(p).map(f => <span key={f.key} className="block">{PARTS[f.from].name}: {path(f.route.slice(0, -2))}</span>)}<span className="block">Then {routeText(PARTS[p].route.map(x => STATIONS[x].name))}</span></> : routeText(PARTS[p].route.map(x => STATIONS[x].name))}</span></span></li>)}</ul></>}
    {!empty && <><h3 className="mt-3 text-[14px] font-bold text-mute">Your job</h3><p className="mt-0.5 text-[15px]">{hand ? <>Run <b>{MACHINES[hand].the}</b>. The other machines run themselves.</> : 'Look after the orders. Every machine runs itself.'} You have <b>{s.T / 60} minutes</b>.</p>
      <h3 className="mt-3 text-[14px] font-bold text-mute">Win a star for each</h3><ul className="mt-1 grid gap-0.5 text-[15px]">{[<>Make <b className="num">{usd(goalOf(pick, s.T, easy))}</b> profit</>, <>Ship <b className="num">70%</b> of parts on time</>, <>Get <b className="num">80%</b> of parts right first time</>].map((x, i) => <li key={i} className="flex gap-2"><span aria-hidden="true" className="text-warn">★</span><span>{x}</span></li>)}</ul></>}
    {locked ? <div className="mt-3 rounded-xl border-2 border-line px-3.5 py-3"><b className="flex items-center gap-2"><Lock /> Earn {left} more {left === 1 ? 'star' : 'stars'} to open this</b><p className="text-[14px] text-mute mt-0.5">Stars from any contract count, on Easy or Normal.</p></div>
    : <button className="btn go !min-h-[54px] w-full mt-3 text-[17px]" disabled={empty} onClick={() => onStart(pick, hand)}>{empty ? 'Add a bay to start' : 'Start shift'}</button>}</div>;
  return <div className="absolute inset-0 overflow-y-auto"><div className="min-h-full grid grid-cols-[minmax(0,1fr)] place-items-center p-3"><div className="bg-white rounded-2xl shadow-xl w-full max-w-[940px] p-4 sm:p-6">
    <div className="flex items-center justify-between gap-2"><h1 className="text-[26px] sm:text-[32px] leading-tight font-extrabold tracking-tight">Pick a contract<span className="block text-[15px] font-bold tracking-normal mt-0.5"><span className="num">{total}/{CONTRACT_ORDER.length * 3}</span> stars</span></h1><button className="btn shrink-0" onClick={() => set({ screen: 'settings' })}>Settings</button></div>
    {onResume && <div className="mt-3 rounded-xl border-2 border-cobalt bg-[#eff6ff] pl-3.5 pr-2 py-2 flex items-center gap-3"><span className="flex-1 min-w-0"><b className="block leading-tight">Shift in progress</b><span className="block text-[14px] text-mute">{CONTRACTS[s.sim!.contract].name}, {mmss(s.sim!.T - s.sim!.t)} left</span></span><button className="btn go shrink-0" onClick={onResume}>Resume shift</button></div>}
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5"><div className="seg" role="group" aria-label="Difficulty">{(['easy', 'normal'] as const).map(k => <button key={k} aria-pressed={s.level === k} onClick={() => set({ level: k })}>{k === 'easy' ? 'Easy' : 'Normal'}</button>)}</div><Info onClick={onInfo} className="ml-auto sm:order-3" /><p className="text-[14px] text-mute basis-full sm:basis-0 sm:flex-1">{easy ? 'Few defects, no breakdowns and more time. Start here.' : 'More defects, a lathe breakdown and tight dates. Round 1 can lose money until you add lean tools.'}</p></div>
    {isChanged() && <p className="mt-2 rounded-xl bg-[#eff6ff] px-3 py-2 font-semibold">You are using your own settings, so stars from these shifts don't count.</p>}
    <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-x-8 mt-4 [&>*]:min-w-0"><div ref={list} className="grid grid-cols-[minmax(0,1fr)] gap-2 content-start">{[...CONTRACT_ORDER.filter(i => !later.includes(i)), CUSTOM].map(i => { const k = CONTRACTS[i], b = stars[i], own = i === CUSTOM, on = chosen === i, shut = !isOpen(s, i); return <div key={i}><button aria-pressed={on} aria-expanded={wide ? undefined : on} onClick={() => choose(i)} className={`w-full scroll-mt-3 text-left rounded-xl border-2 ${own ? 'border-dashed' : ''} px-3 py-2 flex items-center gap-3 cursor-pointer`} style={{ borderColor: on ? '#1d6fe2' : own ? '#8fa3bb' : '#d5dce6', background: on ? '#eff6ff' : '#fff' }}>
      <span className={shut ? 'opacity-35 grayscale' : ''}><PartIcon part={own ? 'custom' : k.orders[0][0]} size={36} /></span><span className="flex-1 min-w-0"><b className="block leading-tight">{own ? 'Build your own route' : k.name}</b><span className="block text-[14px] leading-snug text-mute">{own ? 'Free during the preview' : handFor(i, s.hand) ? `You run ${MACHINES[handFor(i, s.hand)!].the}` : 'Every machine runs itself'}</span></span>
      <span className="text-[14px] font-bold whitespace-nowrap" aria-label={shut ? `Locked, opens at ${starsFor(i)} stars` : b ? `Best ${b.stars} of 3 stars` : own ? 'Custom' : `Difficulty ${k.stars} of 5`}>{shut ? <span className="flex items-center gap-1.5 text-mute"><Lock /><span className="num">{starsFor(i)}</span> stars</span> : s.news.includes(i) ? <span className="rounded-md bg-cobalt text-white px-2 py-0.5">New</span> : b ? <span className="text-warn text-lg">{'★'.repeat(b.stars)}{'☆'.repeat(3 - b.stars)}</span> : <span className="text-mute">{own ? 'Custom' : ['', 'Starter', 'Simple', 'Medium', 'Hard', 'Expert'][k.stars]}</span>}</span></button>{on && !wide && detail}</div>; })}{later.length > 0 && <button className="btn w-full text-mute" onClick={() => setEvery(true)}><Lock /> Show {later.length} more locked</button>}</div>
    {wide && (chosen === null ? <p className="self-start rounded-xl bg-wash p-4 text-[16px] font-semibold text-mute">Tap a contract to see what you will make and what you do.</p> : detail)}</div></div></div></div>;
}

const Lock = () => <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true" className="shrink-0"><path d="M4 8V5a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.2" /><rect x="1.5" y="7.5" width="13" height="9.5" rx="2.5" fill="currentColor" /></svg>;

function Builder({ custom, route, change, target }: { custom: Custom; route: StationId[]; change: (p: Partial<Custom>) => void; target: number }) {
  const spec = PARTS.custom, qty = CONTRACTS[CUSTOM].orders.reduce((n, o) => n + o[1], 0), chip = 'min-h-[44px] rounded-xl px-3 font-bold text-[14px] inline-flex items-center gap-1.5';
  return <div><h2 className="text-[22px] font-extrabold leading-tight">Build your own route</h2><p className="mt-1">Tap bays in the order the part visits them.</p>
    <label className="block mt-3"><span className="text-[14px] font-bold">Part name</span><input value={custom.name} maxLength={22} onChange={e => change({ name: e.target.value })} className="block w-full mt-1 min-h-[44px] rounded-xl border-2 border-line px-3 font-semibold" /></label>
    <div className="mt-3 rounded-xl bg-wash p-3"><ol className="flex flex-wrap items-center gap-1.5" aria-label="Your route"><li className={`${chip} text-mute !px-1`}>Raw stock</li>
      {route.map((b, i) => <li key={b} className="inline-flex items-center gap-1.5"><span aria-hidden="true">→</span><button className={`${chip} bg-cobalt text-white cursor-pointer`} aria-label={`Step ${i + 1}, ${STATIONS[b].name}. Remove`} onClick={() => change({ route: route.filter(x => x !== b) })}><span className="num">{i + 1}</span>{STATIONS[b].name}<span aria-hidden="true">✕</span></button></li>)}
      <li className="inline-flex items-center gap-1.5"><span aria-hidden="true">→</span><span className={`${chip} bg-white`}>QC</span></li></ol></div>
    <div className="text-[14px] font-bold mt-3 mb-1">Add a bay</div><div className="flex flex-wrap gap-1.5">{CUSTOM_BAYS.map(b => <button key={b} className="btn" disabled={route.includes(b)} onClick={() => change({ route: addBay(route, b) })}>+ {STATIONS[b].name}</button>)}</div>
    <p className="text-[14px] text-mute mt-1">Casting and forging shape raw stock, so either one always goes first. Each bay is used once, and QC is always last.</p>
    {route.length > 0 && <><div className="flex flex-wrap gap-x-5"><div className="mt-3"><div className="text-[14px] font-bold mb-1">Part complexity</div><div className="seg">{([['simple', 'Simple'], ['medium', 'Medium'], ['complex', 'Complex']] as const).map(([d, n]) => <button key={d} aria-pressed={(custom.work ?? 'medium') === d} onClick={() => change({ work: d })}>{n}</button>)}</div></div><div className="mt-3"><div className="text-[14px] font-bold mb-1">Customer demand</div><div className="seg">{([['low', 'Relaxed'], ['normal', 'Normal'], ['high', 'Tight']] as const).map(([d, n]) => <button key={d} aria-pressed={custom.demand === d} onClick={() => change({ demand: d })}>{n}</button>)}</div></div></div>
      <p className="mt-2 text-[14px]"><b className="num">{qty}</b> parts per 3 min at <b className="num">{usd(spec.price)}</b> each. Target profit <b className="num">{usd(target)}</b>.</p></>}</div>;
}

/** One closed section of the full report. Its content is only drawn once opened. */
function Fold({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className="border-t border-line" onToggle={e => setOpen(e.currentTarget.open)}><summary className="min-h-[56px] py-2 flex items-center gap-3 cursor-pointer"><span className="flex-1 min-w-0"><b className="block text-[17px] leading-tight">{title}</b>{note && <span className="block text-[14px] text-mute">{note}</span>}</span><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="shrink-0" style={{ transform: open ? 'rotate(180deg)' : undefined }}><path d="M2 4.5l5 5 5-5" fill="none" stroke="#182230" strokeWidth="2.2" strokeLinecap="round" /></svg></summary>{open && <div className="pb-6">{children}</div>}</details>;
}

function Debrief({ save: s, onRound, onDone }: { save: Save; onRound: (t: Tools, cap: number, round: number, rule?: Rule | null) => void; onDone: (next?: number) => void }) {
  const sim = s.sim!, r = useMemo(() => report(sim), [sim]), round = sim.round, final = round >= 3, stars = r.stars.filter(Boolean).length, limit = PICKS[round] ?? 0, all = Object.keys(TOOL) as ToolId[];
  const rules = useMemo(() => compareRules(sim), [sim]), rank = useMemo(() => rankTools(sim), [sim]), rule = ruleOf(sim), [newRule, setNewRule] = useState<Rule | null>(null);
  // Tools from the last round stay. The player adds to them.
  const kept = all.filter(k => sim.tools[k]), [tools, setTools] = useState<Tools>(() => ({ ...sim.tools })), [more, setMore] = useState(false), [cap, setCap] = useState(sim.cap), used = all.filter(k => tools[k]).length;
  const toggle = (k: ToolId) => setTools(t => (t[k] || used < limit ? { ...t, [k]: !t[k] } : t)), gain = (k: ToolId) => rank.find(x => x.tool === k)?.gain ?? 0;
  const top3 = [...new Set([...rank.map(x => x.tool), ...STARTER])].filter(k => !kept.includes(k)).slice(0, 3), cards = more ? all : [...top3, ...all.filter(k => tools[k] && !kept.includes(k) && !top3.includes(k))];
  const pc = (n: number) => `${Math.round(n * 100)}%`, last = s.rounds.find(x => x.round === round - 1), diff = last ? r.profit - last.profit : 0, goal = goalOf(sim.contract, sim.T, sim.easy);
  const star = ([[usd(r.profit), `${usd(goal)} profit`], [pc(r.onTime), '70% on time'], [pc(r.rty), '80% yield']] as const).map(([got, need], i) => ({ ok: r.stars[i], text: r.stars[i] ? need : `${need}, got ${got}` }));
  // A queue rule is a standing choice, so it only comes up here when another one would have paid clearly more.
  const now = rules.find(x => x.rule === rule), best = rules.reduce((a, b) => (b.profit > a.profit ? b : a)), better = !final && now && best.profit - now.profit >= Math.max(100, goal * 0.1) ? best : null;
  const at = CONTRACT_ORDER.indexOf(sim.contract), done = sim.easy ? s.bestEasy : s.best, next = [...CONTRACT_ORDER.slice(at + 1), ...CONTRACT_ORDER.slice(0, at + 1)].find(i => isOpen(s, i) && (done[i]?.stars ?? 0) < 3 && i !== sim.contract), ahead = CONTRACT_ORDER.find(i => !isOpen(s, i)), missing = ahead === undefined ? 0 : starsFor(ahead) - totalStars(s), won = final || (stars === 3 && !sim.plan);
  const most = Math.max(r.takt, ...r.stations.map(x => x.per)) * 1.12, asm = r.stations.find(x => x.id === 'asm'), short = sim.m.short ?? { housing: 0, shaft: 0, both: 0 }, starved = short.housing + short.shaft + short.both;
  const kits = sim.orders.filter(o => PARTS[o.part].kit), built = kits.reduce((n, o) => n + o.made, 0), wanted = kits.reduce((n, o) => n + o.qty, 0);
  const asmWait = asm && starved > 25 ? short.housing > short.shaft + 5 ? 'housings' : short.shaft > short.housing + 5 ? 'shafts' : 'parts' : null;
  const story = rank[0] ? r.why[rank[0].tool] : asmWait ? `Assembly waited ${Math.round(starved)} s for ${asmWait}. Speed up the bays before it.` : `${STATIONS[r.bottleneck].name} sets the pace. Never let it wait for work.`;
  const H = 'text-[20px] font-extrabold tracking-tight', cell = 'grid grid-cols-[minmax(68px,1.3fr)_repeat(5,minmax(0,1fr))] md:grid-cols-[1fr_repeat(5,86px)_1.9fr] gap-x-2';
  const measures: [string, (x: Round) => number, (n: number) => string][] = [['Profit', x => x.profit, usd], ['Lead time', x => x.lead ?? 0, n => (n ? `${Math.round(n)} s` : 'None')], ['Average WIP', x => x.wip, n => n.toFixed(1)], ['Rolled yield', x => x.rty * 100, n => `${Math.round(n)}%`]];
  const facts = (list: [string, string][]) => <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">{list.map(([k, v]) => <div key={k}><dt className="text-[14px] text-mute">{k}</dt><dd className="num text-[22px] font-bold leading-tight">{v}</dd></div>)}</dl>;
  return <main className="h-full overflow-y-auto bg-white"><div className="min-h-full flex flex-col">
    <header className="py-5 bg-meadow"><div className="max-w-[820px] mx-auto px-4 sm:px-8"><p className="font-bold">{CONTRACTS[sim.contract].name}, {sim.easy ? 'Easy, ' : ''}round {round} of 3</p><h1 className="text-[clamp(28px,5vw,42px)] leading-[1.08] font-extrabold tracking-tight mt-1">{usd(Math.abs(r.profit))} {r.profit < 0 ? 'lost' : 'profit'}</h1><p className="text-[17px] font-bold">{r.shipped} of {r.demand} shipped{last ? `, ${diff < 0 ? 'down' : 'up'} ${usd(Math.abs(diff))} on round ${round - 1}` : ''}</p>
      <ul className="flex flex-wrap gap-1.5 mt-3">{star.map(x => <li key={x.text} className="rounded-xl bg-white px-2.5 py-1.5 text-[14px] font-bold" style={{ color: x.ok ? '#15803d' : '#4a5a70' }}>{x.ok ? '★' : '☆'} {x.text}</li>)}</ul>
      {s.news.length > 0 ? <p className="mt-2 rounded-xl bg-white px-3 py-2 text-[15px] font-bold">New contract open: {s.news.map(i => CONTRACTS[i].name).join(', ')}</p> : ahead !== undefined && !isChanged() && <p className="mt-2 text-[14px] font-semibold">{missing} more {missing === 1 ? 'star opens' : 'stars open'} {CONTRACTS[ahead].name}.</p>}
      {isChanged() && <p className="mt-2 text-[14px] font-semibold">Your own settings, so stars are not saved.</p>}{!!sim.declined?.length && <p className="mt-2 text-[14px] font-semibold">You declined {sim.declined.length === 1 ? 'a rush order' : `${sim.declined.length} rush orders`}.</p>}</div></header>
    <div className="flex-1 w-full max-w-[820px] mx-auto px-4 sm:px-8 pt-5 pb-6 grid gap-6 content-start [&>*]:min-w-0">
      <section><h2 className={H}>{stars === 3 ? 'Where you can still gain' : 'What held you back'}</h2><p className="mt-1 text-[16px]">{story}</p>{!sim.easy && !sim.plan && r.profit < 0 && <p className="mt-1 text-[15px] text-mute">{final ? 'You can switch to Easy on the contract page.' : 'Losses are common on Normal until the improvements below are in.'}</p>}</section>
      {sim.plan && <PlanReview sim={sim} />}
      {!final && <section><h2 className={H}>Pick {limit - kept.length} {kept.length ? 'more ' : ''}improvements for round {round + 1}</h2><p className="text-[14px] text-mute">Same orders and same luck, so any change comes from you.{kept.length > 0 && <> You keep {kept.filter(k => tools[k]).map(k => TOOL[k][0]).join(', ') || 'none'}.</>}</p>
        <div className="grid sm:grid-cols-3 gap-2 mt-3">{cards.map(k => <button key={k} aria-pressed={tools[k]} disabled={!tools[k] && used >= limit} onClick={() => toggle(k)} className="text-left rounded-xl border-2 px-3.5 py-2.5 cursor-pointer disabled:cursor-default disabled:opacity-60 flex flex-col" style={{ borderColor: tools[k] ? '#1d6fe2' : '#d5dce6', background: tools[k] ? '#eff6ff' : '#fff' }}><b className="text-[17px] leading-tight">{tools[k] ? '● ' : '○ '}{GAIN[k]}</b><span className="block text-[14px] font-semibold text-mute">{TOOL[k][0]}</span><span className="block text-[14px] mt-0.5">{TOOL[k][1]}{more && ` ${TOOL[k][2]}`}</span>{gain(k) > 0 && <span className="block text-[14px] font-bold text-cobalt mt-0.5">{k === rank[0]?.tool ? 'Suggested, ' : ''}+{usd(gain(k))} in a replay</span>}</button>)}</div>
        {tools.kanban && <div className="flex flex-wrap items-center gap-3 mt-3"><span className="font-bold">Parts allowed per bay</span><div className="seg">{[1, 2, 3, 4].map(n => <button key={n} aria-pressed={cap === n} onClick={() => setCap(n)}>{n}</button>)}</div></div>}
        <div className="flex flex-wrap items-center gap-x-4 mt-1"><button className="min-h-[44px] font-bold text-cobalt cursor-pointer" onClick={() => setMore(!more)}>{more ? 'Show fewer' : 'See all 8'}</button><span className="text-[14px] text-mute" role="status">{used} of {limit} picked</span></div>
        {better && <div className="mt-2 rounded-xl bg-wash pl-3.5 pr-2 py-2 flex items-center gap-3"><span className="flex-1 text-[15px]"><b>Queue rule:</b> {RULE[better.rule][0]} would have made about {usd(better.profit - now!.profit)} more.</span><button className="btn shrink-0" aria-pressed={newRule === better.rule} onClick={() => setNewRule(newRule ? null : better.rule)}>{newRule ? '✓ In use' : 'Use it'}</button></div>}</section>}
      <section><h2 className={`${H} mb-2`}>Full report</h2>
        <Fold title="Financials" note="Income, penalties and costs"><table className="w-full max-w-[520px]"><tbody>{r.ledger.map(([k, v]) => <tr key={k} className="border-b border-line"><td className="py-1.5">{k}</td><td className="num text-right font-bold">{usd(v)}</td></tr>)}<tr><td className="py-2 font-extrabold">Net profit</td><td className="num text-right font-bold text-lg">{usd(r.profit)}</td></tr></tbody></table></Fold>
        <Fold title="Flow and bottleneck" note={`${STATIONS[r.bottleneck].name} was the slowest bay`}>{facts([['Lead time, all parts', r.lead === null ? '–' : `${Math.round(r.lead)} s`], ['Average WIP', r.avgWip.toFixed(1)], ['Value-added share', r.pce === null ? '–' : pc(r.pce)], ['Takt', `${r.takt.toFixed(1)} s`]])}
          <p className="text-[14px] text-mute mt-4">Seconds of bay time per ordered part. The line is takt.</p>
          <div className="grid gap-2.5 mt-3">{r.stations.map(x => <div key={x.id} className="grid grid-cols-[74px_1fr_64px] items-center gap-2 font-semibold text-[15px]"><span>{STATIONS[x.id].name}</span><span className="relative h-6 bg-wash rounded flex">{([[x.va, '#1d6fe2'], [x.setup, '#f59e0b'], [x.rework, '#dc2626']] as const).map(([v, col], i) => <i key={i} className="h-full" style={{ width: `${((x.per * v) / Math.max(0.01, x.va + x.setup + x.rework) / most) * 100}%`, background: col }} />)}<b className="absolute -inset-y-1.5 w-0.5 bg-ink" style={{ left: `${(r.takt / most) * 100}%` }} /></span><span className="num text-right whitespace-nowrap">{x.per.toFixed(1)} s</span></div>)}</div>
          <p className="flex flex-wrap gap-x-4 mt-3 text-[14px] font-semibold"><span><i className="inline-block w-3 h-3 rounded-sm bg-cobalt mr-1.5" />Machine time</span><span><i className="inline-block w-3 h-3 rounded-sm bg-[#f59e0b] mr-1.5" />Changeover</span><span><i className="inline-block w-3 h-3 rounded-sm bg-bad mr-1.5" />Rework</span></p>
          {r.little !== null && <p className="mt-3 text-[14px] text-mute max-w-[72ch]">Little's Law: {r.avgWip.toFixed(1)} parts ÷ {(r.th * 60).toFixed(1)} per min gives {Math.round(r.little)} s. Shipped parts took {Math.round(r.lead!)} s.{Math.abs(r.little - r.lead!) > 12 ? ' The gap is scrap and parts still on the floor at the bell.' : ''}</p>}</Fold>
        <Fold title={asm ? 'Machines and assembly' : 'Machines'} note={asm ? 'OEE for machines, build and waiting time for the bench' : 'OEE and the biggest loss for each'}>
          <div className={`${cell} text-[13px] font-bold text-mute text-right items-end pb-1`}><span /><span>Loaded</span><span>Avail<span className="hidden md:inline">ability</span></span><span>Perf<span className="hidden md:inline">ormance</span></span><span>Qual<span className="hidden md:inline">ity</span></span><span>OEE</span><span className="hidden md:block text-left pl-4">Biggest loss</span></div>
          {r.stations.filter(x => x.id !== 'qc' && x.id !== 'asm').map(x => { const slow = x.id === r.bottleneck, loss = x.loss[1] > 0.02 ? `${x.loss[0]}, ${pc(x.loss[1])}` : 'None worth chasing'; return <div key={x.id} className={`${cell} items-baseline border-t border-line py-2 text-right`}><b className="text-left">{STATIONS[x.id].name}{slow && <span className="block text-[13px] text-heat whitespace-nowrap">◆ Bottleneck</span>}</b><span className="num text-mute">{pc(x.loaded)}</span><span className="num">{pc(x.avail)}</span><span className="num">{pc(x.perf)}</span><span className="num">{pc(x.fpy)}</span><b className="num text-[18px]">{pc(x.oee)}</b><span className="col-span-full md:col-span-1 text-left md:pl-4 text-[14px] text-mute"><span className="md:hidden">Biggest loss: </span>{loss}</span></div>; })}
          <p className="text-[14px] text-mute mt-2">OEE is availability × performance × quality over the time a machine had work. Loaded is how much of the shift that was. Raise OEE at the bottleneck first.</p>
          {asm && <div className="mt-5"><h3 className="text-[17px] font-extrabold mb-2">Assembly bench</h3>{facts([['Built', `${built} of ${wanted}`], ['Waiting for parts', `${Math.round(starved)} s`], ['Right first time', built ? pc(asm.fpy) : '–'], ['Bench time each', `${asm.per.toFixed(1)} s`]])}
            {starved > 0 && <p className="mt-2 text-[15px]">Missing a housing for <b className="num">{Math.round(short.housing)} s</b>, a shaft for <b className="num">{Math.round(short.shaft)} s</b> and both for <b className="num">{Math.round(short.both)} s</b>.</p>}
            <p className="text-[14px] text-mute mt-2">This is hand work, so OEE says little about it. Waiting is charged to the bays before it, not to the fitter.</p></div>}</Fold>
        <Fold title="Quality" note={r.scrapped ? `${r.scrapped} scrapped, ${sim.m.reworked} reworked` : 'Nothing scrapped'}><p className="text-[15px] font-semibold"><span className="text-mute">Scrap by part: </span>{[...new Set(sim.orders.map(o => o.part))].map(p => { const bad = sim.m.scrapBy[p] ?? 0, made = bad + sim.orders.reduce((n, o) => n + (o.part === p ? o.good : 0), 0); return <span key={p} className="inline-block mr-4">{PARTS[p].name} <span className="num" style={{ color: bad ? '#dc2626' : '#15803d' }}>{bad} of {made}</span></span>; })}</p>
          {sim.m.meas.length > 0 && <><h3 className="text-[17px] font-extrabold mt-5">Measured sizes</h3><p className="text-[14px] text-mute max-w-[72ch]">Every measured part in order, against its limits. A run of points climbing means the lathe tool is wearing.</p><div className="mt-3 grid md:grid-cols-2 gap-6"><MeasureChart data={sim.m.meas} kind="dia" wide /><MeasureChart data={sim.m.meas} kind="pos" wide /></div></>}</Fold>
        <Fold title="Value stream map" note="Where parts waited and where work was done"><Vsm sim={sim} r={r} /></Fold>
        {s.rounds.length > 1 && <Fold title="Round by round" note="Same orders, different improvements"><p className="text-[14px] text-mute">{s.rounds.map(x => `R${x.round}: ${all.filter(k => x.tools[k]).map(k => TOOL[k][0]).join(', ') || 'no tools'}, ${x.rule === null ? 'mixed queue rules' : RULE[x.rule ?? 'fifo'][0].toLowerCase()}`).join('. ')}.</p><div className="grid sm:grid-cols-2 gap-6 mt-3">{measures.map(([n, f, show]) => { const max = Math.max(1, ...s.rounds.map(x => Math.abs(f(x)))); return <div key={n}><b>{n}</b>{s.rounds.map(x => <div key={x.round} className="grid grid-cols-[24px_1fr] gap-2 items-center mt-1.5"><span className="text-[14px] font-bold">R{x.round}</span><span className="relative h-7 bg-wash rounded overflow-hidden"><i className="absolute inset-y-0 left-0" style={{ width: `${(Math.abs(f(x)) / max) * 100}%`, background: x.round === round ? '#93c0f8' : '#c5d2e2' }} /><span className="num relative pl-2 text-[14px] font-bold leading-7">{show(f(x))}</span></span></div>)}</div>; })}</div></Fold>}
        <div className="border-t border-line pt-1 flex flex-wrap gap-x-5"><button className="min-h-[44px] font-bold text-cobalt cursor-pointer" onClick={() => onRound(sim.tools, sim.cap, round)}>Replay round {round}</button><button className="min-h-[44px] font-bold text-cobalt cursor-pointer" onClick={() => onDone()}>All contracts</button></div></section>
    </div>
    <div className="sticky bottom-0 z-10 bg-white border-t border-line"><div className="max-w-[820px] mx-auto px-4 sm:px-8 py-2.5 flex gap-2">
      {!final && <button className={`btn flex-1 !min-h-[54px] text-[17px] ${won ? '' : 'go'}`} onClick={() => onRound(tools, cap, round + 1, newRule ?? rule)}>{sim.plan ? `Plan round ${round + 1}` : `Start round ${round + 1}`}</button>}
      {won && <button className="btn go flex-1 !min-h-[54px] text-[17px]" onClick={() => onDone(s.news[0] ?? next)}>{(s.news[0] ?? next) === undefined ? 'All contracts' : 'Next contract'}</button>}</div></div>
  </div></main>;
}
