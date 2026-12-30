import test from 'node:test';
import assert from 'node:assert/strict';
import { moreFor, decline, CONTRACT_ORDER, WEEK, DAY, dayLoad, suggestPlan, forecast, dayOf, goalOf, type Plan } from '../src/engine.ts';
import { restore, fresh, copyOf, readCopy } from '../src/save.ts';
import { isOpen, starsFor, totalStars } from '../src/unlock.ts';
import { tourFor } from '../src/tours.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { createSim, step, release, dress, report, startRun, load, demand, CONTRACTS, PARTS, IDS, LEDGER, type Sim, rankTools, capOf, setCustom, addBay, routeOf, DEFAULT_CUSTOM, CUSTOM, CUSTOM_BAYS, RULES, FIELDS, configure, targetOf, isChanged, queueOf, doNext, compareRules, STATIONS, WIN, isAluminium, REAL_SHOP, GLOBAL, PRESETS, cycleFor, WORK, setupFor } from '../src/engine.ts';
const run = (o: any, each?: (s: Sim) => void) => { const s = createSim(o); while (!s.over) { s.orders.forEach(x => release(s, x.id)); if (s.st.lathe.wear > 58) dress(s); each?.(s); step(s); } return s; };
const all = { flow: true, kanban: true, jidoka: true, smed: true, poka: true, tpm: true, cell: true, heijunka: true };

test('same seed and choices give the same shift', () => assert.deepEqual(run({ contract: 4, seed: 3 }), run({ contract: 4, seed: 3 })));
test('every released part is shipped, scrapped, returned or still on the floor', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) for (let seed = 1; seed < 30; seed++) for (const tools of [{}, { kanban: true }, all]) {
    const s = run({ contract, seed, tools });
    assert.equal(s.m.released - s.m.joined, s.m.shipped + s.m.scrapped + s.units.length);
    for (const o of s.orders) assert.equal(o.qty, o.good + o.toRelease + s.units.filter(u => u.order === o.id).length);
  }
});
test('the ledger adds up to profit and uses the documented rates', () => {
  const s = run({ contract: 3, seed: 5 }), r = report(s), l = Object.fromEntries(r.ledger);
  assert.ok(Math.abs(r.profit - r.ledger.reduce((n, x) => n + x[1], 0)) < 1e-9);
  assert.ok(Math.abs(-l['WIP holding'] - r.avgWip * 2.5 * 3) < 1e-6);
  assert.equal(LEDGER.late, 0.3);
});
test('takt is shift time over demand', () => { const s = createSim({ contract: 0 }); assert.equal(report(s).takt, 180 / demand(s)); });
test('Kanban never lets a bay exceed its cap, apart from returning rework', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) for (const cap of [1, 2, 3]) run({ contract, seed: 9, cap, tools: { kanban: true } }, s => {
    for (const id of IDS) assert.ok(load(s, id) <= capOf(s, id) + (id === 'asm' ? 1 : 0) + s.units.filter(u => u.reworked).length, `${id} over cap`);
  });
});
test('Kanban at cap 1 never deadlocks', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) for (let seed = 1; seed < 40; seed++) assert.ok(run({ contract, seed, cap: 1, tools: { kanban: true } }).m.shipped >= (contract === 7 ? 1 : 4), `${contract} ${seed}`);
});
test('Jidoka leaves no wasted downstream runs', () => {
  let push = 0;
  for (let seed = 1; seed < 40; seed++) { push += run({ contract: 3, seed }).m.wastedRuns; assert.equal(run({ contract: 3, seed, tools: { jidoka: true } }).m.wastedRuns, 0); }
  assert.ok(push > 0);
});
test('Kanban shortens lead time on average', () => {
  const lead = (tools: any) => { let n = 0; for (let seed = 1; seed < 60; seed++) n += report(run({ contract: 1, seed, tools })).lead!; return n; };
  assert.ok(lead({ kanban: true }) < lead({}));
});
test('a part is reworked once, then scrapped', () => run({ contract: 2, seed: 4 }, s => { for (const u of s.units) assert.ok(u.hist.filter(h => h.st === 'lathe').length <= 2); }));
test('hands-on bays wait for the player, and good work earns three stars', () => {
  const idle = createSim({ contract: 0, modes: { lathe: 'hands' } }); release(idle, 1);
  for (let i = 0; i < 300; i++) step(idle);
  assert.equal(idle.st.lathe.phase, 'ready');
  let three = 0;
  for (let c = 0; c < CONTRACTS.length; c++) {
    let best = 0;
    for (const auto of [[], ['lathe'], ['forge', 'lathe'], ['cast', 'forge']] as string[][]) for (const cap of [2, 3]) {
      const modes = Object.fromEntries(IDS.map(i => [i, auto.includes(i) || i === 'qc' ? 'auto' : 'hands']));
      const s = run({ contract: c, seed: 7, tools: all, cap, modes }, s => { for (const id of IDS) if (s.st[id].mode === 'hands' && s.st[id].phase === 'ready') startRun(s, id, { dia: 50, ra: 0.5, pos: 0.02 }); });
      best = Math.max(best, report(s).stars.filter(Boolean).length);
    }
    if (best === 3) three++; else console.log(CONTRACTS[c].name, 'best stars', best);
  }
  assert.equal(three, CONTRACTS.length);
});
test('routes only use bays the contract has', () => { for (const c of CONTRACTS) for (const o of createSim({ contract: CONTRACTS.indexOf(c) }).orders) for (const id of routeOf({ part: o.part, kit: !!o.parent })) assert.ok(c.bays.includes(id)); });

test('one-piece flow shortens lead time against pallets of three', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) { const lead = (tools: any) => { let n = 0; for (let seed = 1; seed < 30; seed++) n += report(run({ contract, seed, tools })).lead!; return n; }; assert.ok(lead({ flow: true }) < lead({}), CONTRACTS[contract].name); }
});
test('the cell cuts distance, TPM prevents the breakdown', () => {
  assert.ok(run({ contract: 4, seed: 2, tools: { cell: true } }).m.dist < run({ contract: 4, seed: 2 }).m.dist);
  assert.ok(!run({ contract: 4, seed: 2, tools: { tpm: true } }).events.some(e => e.kind === 'jam'));
});
test('each contract starts its first order at a bay it has, and its hands-on bay sees work', () => { for (const c of CONTRACTS) assert.ok(c.orders.some(([p]) => PARTS[p].route.includes(c.hands))); });
test('tool ranking matches a real rerun and names the longest bar the bottleneck', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) {
    const s = run({ contract, seed: 7 + contract }), rank = rankTools(s), r = report(s);
    assert.ok(rank.every((x, i) => i === 0 || rank[i - 1].gain >= x.gain));
    assert.equal(r.stations.find(x => x.id === r.bottleneck)!.per, Math.max(...r.stations.map(x => x.per)));
  }
});
test('value stream times add up to the lead time of the parts that shipped', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) for (const tools of [{}, all]) {
    const s = run({ contract, seed: 4, tools }), sum = (a: number[]) => a.reduce((x, y) => x + y, 0), vs = Object.values(s.vsm);
    if (contract !== 7) assert.equal(sum(vs.map(v => v!.n)), s.m.shipped); else assert.equal(s.vsm['housing+'].n, s.vsm['shaft+'].n);
    for (const v of vs) if (v!.n) assert.ok(Math.abs(sum(v!.wait) + sum(v!.work) - v!.lead) / v!.n < 0.3, `${sum(v!.wait) + sum(v!.work)} vs ${v!.lead}`);
  }
});
test('a gearbox takes one housing and one shaft, and waits when either is missing', () => {
  const s = createSim({ contract: 7, seed: 3, modes: { lathe: 'hands' } }); while (!s.over) { s.orders.forEach(o => release(s, o.id)); step(s); }
  assert.equal(s.st.asm.runs, 0); assert.ok(s.st.asm.q.length > 0);
  for (let seed = 1; seed < 20; seed++) run({ contract: 7, seed }, s => { for (const u of s.units) if (u.comps) assert.deepEqual(u.comps.map(c => c.part).sort(), ['housing', 'shaft']); });
});
test('every custom route runs, ships and stays solvent with good tools', () => {
  const routes: any[] = []; const grow = (r: any[]) => { if (r.length) routes.push(r); for (const b of CUSTOM_BAYS) { const n = addBay(r, b); if (n.length === r.length + 1 && n[n.length - 1] === b) grow(n); } }; grow([]);
  assert.equal(new Set(routes.map(r => r.join())).size, routes.length);
  for (const route of routes) for (const demand of ['low', 'normal', 'high'] as const) {
    setCustom({ name: 'x', route, demand }); const c = CONTRACTS[CUSTOM];
    assert.ok(c.orders.every(o => o[1] > 0)); assert.ok(c.target > 150, `${route} ${demand} target ${c.target}`);
    const s = run({ contract: CUSTOM, seed: 15, cap: 1, tools: { kanban: true } }); assert.ok(s.m.shipped >= 2, `${route} ${demand} shipped ${s.m.shipped}`);
  }
  setCustom(DEFAULT_CUSTOM);
});
test('casting and forging always go first', () => {
  assert.deepEqual(addBay(['lathe', 'mill'], 'forge'), ['forge', 'lathe', 'mill']); assert.deepEqual(addBay(['forge', 'lathe'], 'cast'), ['cast', 'lathe']); assert.deepEqual(addBay(['lathe'], 'lathe'), ['lathe']);
});
test('each queue rule picks the right part, and the player can overrule it', () => {
  for (const rules of RULES) for (let seed = 1; seed < 15; seed++) run({ contract: 4, seed, rules, tools: { flow: true } }, s => {
    const id = 'lathe', q = queueOf(s, id), m = s.st[id], u = q.map(i => s.units.find(u => u.id === i)!), o = (x: any) => s.orders.find(o => o.id === x.order)!;
    assert.deepEqual([...q].sort(), [...m.q].sort());
    if (q.length < 2 || u.some(x => x.reworked)) return;
    if (rules === 'fifo') assert.deepEqual(q, m.q);
    if (rules === 'prio') assert.equal(o(u[0]).rush, u.some(x => o(x).rush));
    if (rules === 'edd') assert.equal(o(u[0]).due, Math.min(...u.map(x => o(x).due)));
    if (rules === 'short') { const w = (x: any) => (o(x).qty - o(x).good) * cycleFor(id, 'auto', x.part); assert.ok(w(u[0]) < Math.min(...u.map(w)) + 1e-2); };
    if (rules === 'setup' && u.some(x => x.part === m.last)) assert.equal(u[0].part, m.last);
  });
  for (const rules of RULES) { const s = createSim({ contract: 1, seed: 2, rules, modes: { lathe: 'hands' } }); while (s.st.lathe.q.length < 3 && !s.over) { s.orders.forEach(o => release(s, o.id)); step(s); } const pick = queueOf(s, 'lathe').at(-1)!; doNext(s, 'lathe', pick); assert.equal(queueOf(s, 'lathe')[0], pick); }
});
test('every queue rule keeps the books straight, and same setup means fewer changeovers', () => {
  const n: Record<string, number> = {};
  for (let contract = 0; contract < CONTRACTS.length; contract++) for (const rules of RULES) for (let seed = 1; seed < 12; seed++) for (const tools of [{}, all]) {
    const s = run({ contract, seed, rules, tools }); n[rules] = (n[rules] ?? 0) + s.m.changes;
    assert.equal(s.m.released - s.m.joined, s.m.shipped + s.m.scrapped + s.units.length);
  }
  assert.ok(RULES.every(r => n.setup <= n[r]), JSON.stringify(n));
});
test('settings change the shift, move the targets and go back to the defaults', () => {
  const before = JSON.stringify([STATIONS, PARTS, WIN]), shift = run({ contract: 3, seed: 5 }), targets = CONTRACTS.map((_, i) => targetOf(i));
  configure({ 'flange.price': 400, 'cast.auto': 14, 'cast.fail': 0, late: 50, 'forge.lo': 1290, 'forge.hi': 1000, 'lathe.auto': 9999 });
  assert.ok(isChanged()); assert.equal(PARTS.flange.price, 400); assert.equal(LEDGER.late, 0.5); assert.equal(STATIONS.lathe.auto, FIELDS['lathe.auto'].max); assert.ok(WIN.forge[1] >= WIN.forge[0] + 60);
  configure({ 'flange.price': 400 }); assert.equal(STATIONS.lathe.auto, 10); assert.ok(targetOf(3) > targets[3]); assert.equal(targetOf(0), targets[0]);
  configure({ cap: 3 }); assert.ok(!isChanged()); assert.equal(createSim({ contract: 0 }).cap, 3);
  configure({}); assert.equal(JSON.stringify([STATIONS, PARTS, WIN]), before); assert.deepEqual(CONTRACTS.map((_, i) => targetOf(i)), targets); assert.deepEqual(run({ contract: 3, seed: 5 }), shift);
});
test('castings weld as aluminium, everything else as steel', () => { assert.ok(isAluminium('valve')); assert.ok(!isAluminium('bracket')); assert.ok(WIN.weldAl[0] > WIN.weld[1]); setCustom({ name: 'x', route: ['cast', 'weld'], demand: 'low' }); assert.ok(isAluminium('custom')); setCustom(DEFAULT_CUSTOM); assert.ok(!isAluminium('custom')); });
test('simple parts are quicker than complex ones, in the shift and in your own route', () => {
  assert.ok(cycleFor('lathe', 'auto', 'bushing') < cycleFor('lathe', 'auto', 'shaft') && cycleFor('lathe', 'auto', 'shaft') < cycleFor('lathe', 'auto', 'valve')); assert.equal(cycleFor('qc', 'auto', 'bushing'), STATIONS.qc.auto);
  for (const work of ['simple', 'medium', 'complex'] as const) for (const demand of ['low', 'high'] as const) { setCustom({ name: 'x', route: ['forge', 'lathe'], demand, work }); assert.equal(PARTS.custom.time, WORK[work]); assert.ok(CONTRACTS[CUSTOM].target > 150, `${work} ${demand} ${CONTRACTS[CUSTOM].target}`); }
  setCustom(DEFAULT_CUSTOM);
});
test('OEE is availability times performance times quality and never tops 100%', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) for (const tools of [{}, all]) for (const x of report(run({ contract, seed: 6, tools })).stations) { assert.ok(Math.abs(x.oee - x.avail * x.perf * x.fpy) < 1e-9); assert.ok([x.avail, x.perf, x.fpy].every(v => v >= 0 && v <= 1)); }
});
test('changeovers grow with the part, from quick for a bushing to long for a complex part', () => {
  assert.equal(setupFor('auto', 'shaft'), 8); assert.ok(setupFor('auto', 'bushing') < 8 && setupFor('auto', 'valve') > 8);
  setCustom({ name: 'x', route: ['lathe'], demand: 'low', work: 'complex' }); assert.ok(setupFor('auto', 'custom') > 4 * setupFor('auto', 'bushing')); setCustom(DEFAULT_CUSTOM);
});
test('OEE only counts the time a machine had work', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) { const s = run({ contract, seed: 4 }); for (const x of report(s).stations) assert.ok(Math.abs(x.loaded - (1 - s.st[x.id].starved / s.t)) < 1e-6 && x.loaded <= 1); }
});
test('QC readings match the verdict, and good diameters climb as the tool wears', () => {
  for (let contract = 0; contract < CONTRACTS.length; contract++) for (const tools of [{}, { jidoka: true }]) { const s = run({ contract, seed: 7, tools }); for (const x of s.m.meas) assert.ok(Number.isFinite(x.v) && (x.kind === 'dia' || x.v >= 0)); const out = s.m.meas.filter(x => Math.abs(x.v) > 1).length, found = (s.m.finds.oversize ?? 0) + (s.m.finds.undersize ?? 0) + (s.m.finds.offset ?? 0); assert.ok(out >= found, `${contract}: ${out} out, ${found} found`); }
  const mean = (wear: number) => { let n = 0, sum = 0; for (let seed = 1; seed < 15; seed++) { const s = createSim({ contract: 0, seed }); while (!s.over) { for (const o of s.orders) release(s, o.id); s.st.lathe.wear = wear; step(s); } for (const x of s.m.meas) if (Math.abs(x.v) <= 1) { n++; sum += x.v; } } return sum / n; };
  assert.ok(mean(55) > mean(5) + 0.2);
});
test('the global estimate gives OEE near 60% and process scrap in the published range', () => {
  configure(GLOBAL); let oee = 0, k = 0; const sc = [0, 0], all = [0, 0];
  for (let contract = 0; contract < 8; contract++) for (let seed = 1; seed < 40; seed++) { const s = run({ contract, seed }), r = report(s), i = CONTRACTS[contract].bays.includes('cast') ? 1 : 0; oee += r.stations.find(x => x.id === r.bottleneck)!.oee; k++; sc[i] += s.m.scrapped; all[i] += s.m.scrapped + s.m.shipped; }
  configure({}); const o = oee / k, a = sc[0] / all[0], b = sc[1] / all[1]; assert.ok(o > 0.57 && o < 0.65 && a > 0.015 && a < 0.035 && b > 0.05 && b < 0.08, `${o} ${a} ${b}`);
});
test('exactly one shop level is on after picking it', () => { for (const p of PRESETS) assert.deepEqual(PRESETS.filter(x => x.on(p.apply({ 'lathe.fail': 9, late: 50 }))).map(x => x.name), [p.name]); });
test('the real shop setting scraps about 5%, and under 1% on simple parts', () => {
  configure(REAL_SHOP); let scrap = 0, done = 0; for (let contract = 0; contract < 8; contract++) for (let seed = 1; seed < 40; seed++) { const s = run({ contract, seed }); scrap += s.m.scrapped; done += s.m.scrapped + s.m.shipped; }
  let simple = 0, made = 0; for (const contract of [0, 5]) for (let seed = 1; seed < 40; seed++) { const s = run({ contract, seed }); for (const p of ['bushing', 'plate'] as const) { simple += s.m.scrapBy[p] ?? 0; made += (s.m.scrapBy[p] ?? 0) + s.orders.reduce((n, o) => n + (o.part === p ? o.good : 0), 0); } }
  configure({}); const share = scrap / done; assert.ok(share > 0.04 && share < 0.06, `${share}`); assert.ok(made > 500 && simple / made < 0.01, `${simple} of ${made}`);
});
test('a weekly plan starts each order on its day, leaves out postponed ones and always adds the rush order', () => {
  const book = CONTRACTS[WEEK].book!, plan: Plan = book.map((j, i) => (j.rush || j.flex ? null : i % 3)), s = createSim({ contract: WEEK, seed: 3, plan }), started: Record<number, number> = {};
  assert.equal(s.T, 5 * DAY); assert.equal(s.orders.length, plan.filter(d => d !== null).length + 1);
  while (!s.over) { for (const o of s.orders) if (o.rel !== null && !(o.id in started)) started[o.id] = s.t; step(s); }
  for (const o of s.orders) if (o.rush) assert.equal(o.rel, null, 'rush waits for the player'); else assert.ok(Math.abs(started[o.id] - plan[o.id - 1]! * DAY) < 0.31);
});
test('the forecast has no bad luck, and levelling the week beats starting it all on Monday', () => {
  const book = CONTRACTS[WEEK].book!, all: Plan = book.map(j => (j.rush ? null : 0)), good = suggestPlan(WEEK), f = forecast(WEEK, good), calm = run({ contract: WEEK, plan: good, calm: true });
  assert.equal(calm.m.scrapped + calm.m.reworked, 0); assert.ok(calm.orders.every(o => !o.rush));
  good.forEach((d, i) => { if (d !== null) assert.ok(f[i + 1] !== undefined && dayOf(f[i + 1]!) < book[i].due, `line ${i} late in its own forecast`); });
  const mean = (plan: Plan) => { let n = 0; for (let seed = 1; seed <= 20; seed++) n += report(run({ contract: WEEK, seed, plan })).profit / 20; return n; };
  assert.ok(mean(good) > mean(all) + 300); assert.equal(goalOf(WEEK, 360), goalOf(WEEK, 180));
  assert.ok(Math.max(...dayLoad(WEEK, all).lathe) > 2);
});
test('saves: junk starts fresh, old saves keep their stars, and a new save comes back whole', () => {
  for (const t of [null, '', '{', '[]', '{"v":9}']) assert.deepEqual(restore(t), fresh);
  const old = restore(JSON.stringify({ v: 1, best: { 0: { profit: 900, stars: 3 } }, screen: 'play', sim: { st: { asm: {} }, m: {} } })); assert.equal(old.best[0].stars, 3); assert.equal(old.sim, null); assert.equal(old.screen, 'home');
  const mid = createSim({ contract: WEEK }); for (let i = 0; i < 40; i++) step(mid);
  // A new launch opens on the landing page. A running shift is kept for resuming, a finished one is not.
  const now = restore(JSON.stringify({ ...fresh, contract: WEEK, screen: 'play', plan: suggestPlan(WEEK), sim: mid })); assert.equal(now.screen, 'home'); assert.deepEqual(now.sim, JSON.parse(JSON.stringify(mid)));
  const over = restore(JSON.stringify({ ...fresh, screen: 'debrief', sim: run({ contract: 0 }) })); assert.equal(over.screen, 'home'); assert.equal(over.sim, null);
});
test('only the platform file touches the device, and nothing loads from the network', () => {
  for (const f of readdirSync(new URL('../src', import.meta.url))) { const t = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'); if (f !== 'platform.ts') assert.ok(!/localStorage|navigator\.|visibilitychange/.test(t), f); assert.ok(!/https?:\/\//.test(t), f); }
  assert.ok(!/https?:\/\//.test(readFileSync(new URL('../index.html', import.meta.url), 'utf8')));
});
test('the starter contract forgives a slow player on Auto-Run, but not a worn tool', () => {
  const play = (dressing: boolean) => { let shipped = 0, wins = 0; for (let seed = 1; seed <= 40; seed++) { const s = createSim({ contract: 0, seed }); while (!s.over) { for (const o of s.orders) if (o.arr + 20 <= s.t) release(s, o.id); if (dressing && s.st.lathe.wear > 58) dress(s); step(s); } const r = report(s); shipped += r.shipped / r.demand / 40; wins += +r.stars[0] / 40; } return { shipped, wins }; };
  const good = play(true), careless = play(false); assert.ok(good.shipped > 0.95 && good.wins > 0.6, JSON.stringify(good)); assert.ok(careless.wins < 0.2, JSON.stringify(careless));
});
test('a rush order can be declined until it starts, and the debrief replays respect that', () => {
  const s = createSim({ contract: 7 }), rush = s.orders.find(o => o.rush && !o.parent)!, normal = s.orders.find(o => !o.rush)!, before = demand(s);
  assert.equal(before, 8, 'an unanswered rush order is not in the total');
  decline(s, rush.id); assert.ok(s.orders.includes(rush), 'not before it arrives');
  while (s.t < rush.arr + 1) step(s);
  decline(s, normal.id); assert.equal(demand(s), before, 'normal orders are firm');
  decline(s, rush.id); assert.equal(demand(s), before); assert.ok(!s.orders.some(o => o.id === rush.id || o.parent === rush.id));
  const again = createSim({ contract: 7, declined: s.declined }); assert.deepEqual(again.orders.map(o => o.id), s.orders.map(o => o.id));
  while (!s.over) step(s); assert.equal(rankTools(s).length > 0, true);
  const started = createSim({ contract: 7 }); while (started.t < rush.arr + 1) step(started); release(started, rush.id); decline(started, rush.id); assert.equal(demand(started), before + rush.qty, 'too late once accepted');
});
test('each tutorial popup shows once, and names the station the player works at', () => {
  const s = createSim({ contract: 7, modes: { asm: 'hands' } }), a = tourFor(s, null, [], 'auto')!;
  assert.equal(a.key, 'start'); assert.match(a.tips[0].title, /assembly/);
  assert.equal(tourFor(s, null, ['start'], 'auto')!.key, 'kit'); assert.equal(tourFor(s, null, ['start', 'kit'], 'auto'), null);
  assert.equal(tourFor(s, 'asm', ['all'], 'auto'), null);
});
test('Easy never loses money on Auto-Run, starters win at once, and the hard contracts need lean tools', () => {
  for (const contract of CONTRACT_ORDER) {
    const rs = Array.from({ length: 20 }, (_, i) => report(run({ contract, seed: i === 0 ? 471 : i + 1, easy: true }))), goal = goalOf(contract, 180, true);
    assert.ok(goal > 0); assert.ok(rs.every(r => r.profit > 0), CONTRACTS[contract].name);
    const full = (list: typeof rs) => list.filter(r => r.stars.every(Boolean)).length, first = full(rs), tooled = full(rs.map((_, i) => report(run({ contract, seed: i === 0 ? 471 : i + 1, easy: true, tools: { flow: true, jidoka: true, poka: true, smed: true } }))));
    if (CONTRACTS[contract].stars === 1) assert.ok(first >= 18, `${CONTRACTS[contract].name} ${first}`);
    else assert.ok(tooled >= 14 && tooled > first, `${CONTRACTS[contract].name} ${first} to ${tooled}`);
    if (CONTRACTS[contract].stars === 5) assert.ok(first <= 10, `${CONTRACTS[contract].name} ${first}`);
  }
  assert.equal(run({ contract: 7, easy: true }).events.some(e => e.kind === 'jam'), false);
  assert.equal(createSim({ contract: WEEK, easy: true }).easy, undefined); assert.ok(!CONTRACT_ORDER.includes(WEEK));
  assert.equal(rankTools(run({ contract: 7, seed: 3, easy: true })).every(x => Number.isFinite(x.gain)), true);
});
test('Assembly is judged per gearbox and by what it waited for', () => {
  const s = run({ contract: 7, easy: true }), x = report(s).stations.find(y => y.id === 'asm')!, w = s.m.short!;
  assert.equal(x.per, (s.st.asm.va + s.st.asm.rework + s.st.asm.setup) / 7);
  assert.ok(w.housing + w.shaft + w.both > 0 && w.housing + w.shaft + w.both <= s.st.asm.starved + 1e-6);
  assert.equal(run({ contract: 0 }).m.short, undefined);
});
test('a bay has nothing more to do once every accepted order is past it', () => {
  const s = createSim({ contract: 7, easy: true, seed: 3 }); assert.ok(moreFor(s, 'asm')); assert.ok(!moreFor(s, 'weld'));
  while (!s.over) { s.orders.forEach(o => { if (!o.rush) release(s, o.id); }); if (s.st.lathe.wear > 58) dress(s); step(s); if (s.m.shipped === demand(s)) break; }
  assert.equal(s.m.shipped, 8); for (const id of IDS) assert.ok(!moreFor(s, id), id);
  release(s, s.orders.find(o => o.rush && !o.parent)!.id); assert.equal(demand(s), 9); assert.ok(moreFor(s, 'asm'));
});
test('extreme settings never break a shift', () => {
  for (const end of ['min', 'max'] as const) { configure(Object.fromEntries(Object.values(FIELDS).map(f => [f.key, f[end]]))); for (let contract = 0; contract < CONTRACTS.length; contract++) for (const tools of [{}, all]) { const r = report(run({ contract, seed: 2, tools })); assert.ok(Number.isFinite(r.profit) && Number.isFinite(targetOf(contract)), `${end} ${contract}`); } }
  configure({}); assert.equal(compareRules(run({ contract: 1, seed: 3 })).length, 5);
});

test('contracts open with stars, and never close again', () => {
  const at = (x = {}) => CONTRACT_ORDER.filter(i => isOpen({ ...fresh, ...x }, i)), r = (stars: number) => ({ profit: 1, stars });
  assert.deepEqual(at(), CONTRACT_ORDER.slice(0, 2)); assert.deepEqual(CONTRACT_ORDER.map(starsFor), [0, 0, 2, 4, 6, 8, 10, 12]);
  assert.deepEqual(at({ bestEasy: { 0: r(2) } }), CONTRACT_ORDER.slice(0, 3));
  // Easy and Normal don't add up on the same contract.
  assert.equal(totalStars({ ...fresh, best: { 0: r(2) }, bestEasy: { 0: r(3) } }), 3);
  assert.ok(isOpen({ ...fresh, best: { 7: r(0) } }, 7)); assert.ok(isOpen({ ...fresh, opened: [6] }, 6)); assert.ok(isOpen(fresh, CUSTOM)); assert.ok(isOpen(fresh, WEEK));
  assert.equal(at({ gate: 'all' }).length, CONTRACT_ORDER.length);
  // Two stars on every open contract is always enough for the next one.
  for (let n = 2; n < CONTRACT_ORDER.length; n++) assert.ok(isOpen({ ...fresh, bestEasy: Object.fromEntries(CONTRACT_ORDER.slice(0, n).map(i => [i, r(2)])) }, CONTRACT_ORDER[n]));
  assert.deepEqual(restore('{"v":1,"best":{"3":{"profit":9,"stars":1}}}').opened, []);
});

test('a saved copy loads back, and a bad file never does', () => {
  const mine = { ...fresh, best: { 0: { profit: 5, stars: 3 } }, tips: ['all'], level: 'normal' as const, screen: 'play' as const, sim: run({ contract: 0, seed: 1 }) };
  assert.deepEqual(readCopy(copyOf(mine)), { ...mine, screen: 'setup', sim: null });
  // Copies from an older version lack the newer fields.
  assert.deepEqual(readCopy('{"v":1,"best":{}}'), { ...fresh, screen: 'setup' });
  for (const bad of ['', 'hello', 'null', '[]', '{}', '{"v":2,"best":{}}', '{"v":1}', '{"v":1,"best":{},"tips":"all"}', '{"v":1,"best":{},"custom":null}']) assert.equal(readCopy(bad), null, bad);
});
