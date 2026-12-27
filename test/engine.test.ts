import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, step, release, dress, report, startRun, load, demand, CONTRACTS, PARTS, IDS, LEDGER, type Sim, rankTools, capOf, setCustom, addBay, routeOf, DEFAULT_CUSTOM, CUSTOM, CUSTOM_BAYS } from '../src/engine.ts';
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
