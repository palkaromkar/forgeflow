// ForgeFlow simulation engine. No DOM, no React. State is plain JSON.
// 1 simulated second = 1 game second (docs/validation_and_lean_spec.md, section 3).

export type StationId = 'cast' | 'forge' | 'lathe' | 'mill' | 'weld' | 'qc';
export type PartId = 'bushing' | 'shaft' | 'bracket' | 'flange' | 'valve' | 'plate' | 'housing';
export type Defect = 'porosity' | 'misrun' | 'crack' | 'burnt' | 'oversize' | 'undersize' | 'rough' | 'offset' | 'chatter' | 'fusion';
export type Verdict = 'pass' | 'rework' | 'scrap';
export type Mode = 'hands' | 'auto';
export type Phase = 'idle' | 'setup' | 'ready' | 'run' | 'blocked' | 'down' | 'dress';

export const STATIONS: Record<StationId, { name: string; rate: number; auto: number; hands: number; fail: number }> = {
  cast: { name: 'Casting', rate: 1.5, auto: 12, hands: 14, fail: 0.12 },
  forge: { name: 'Forging', rate: 1.8, auto: 8, hands: 9, fail: 0.08 },
  lathe: { name: 'Lathe', rate: 2.0, auto: 10, hands: 12, fail: 0.06 },
  mill: { name: 'VMC', rate: 2.2, auto: 11, hands: 13, fail: 0.07 },
  weld: { name: 'Welding', rate: 1.6, auto: 9, hands: 11, fail: 0.09 },
  qc: { name: 'QC', rate: 1.0, auto: 4, hands: 4, fail: 0 },
};
export const IDS = Object.keys(STATIONS) as StationId[];

export const PARTS = {} as Record<PartId, PartSpec>;
export interface PartSpec { name: string; route: StationId[]; price: number; material: number; grade?: string; tol?: number; ra?: number }
Object.assign(PARTS, {
  bushing: { name: 'Spacer Bushing', route: ['lathe', 'qc'], price: 85, material: 14, grade: 'IT11', tol: 0.08, ra: 3.2 },
  shaft: { name: 'Gear Shaft', route: ['forge', 'lathe', 'qc'], price: 140, material: 26, grade: 'IT8', tol: 0.02, ra: 0.8 },
  bracket: { name: 'Chassis Bracket', route: ['forge', 'weld', 'qc'], price: 135, material: 28 },
  flange: { name: 'Hydraulic Flange', route: ['cast', 'mill', 'qc'], price: 180, material: 45, ra: 3.2 },
  valve: { name: 'Valve Body', route: ['cast', 'lathe', 'weld', 'qc'], price: 290, material: 62, grade: 'IT9', tol: 0.031, ra: 1.6 },
} satisfies Partial<Record<PartId, PartSpec>>);

// Hole position limit for milled parts, mm.
export const POS_TOL = 0.1;
Object.assign(PARTS, {
  plate: { name: 'Mounting Plate', route: ['mill', 'qc'], price: 100, material: 20, ra: 3.2 },
  housing: { name: 'Gearbox Housing', route: ['cast', 'mill', 'qc'], price: 215, material: 50, ra: 3.2 },
});
export const DEFECTS: Record<Defect, { name: string; at: StationId; fix: 'rework' | 'scrap'; visible?: boolean }> = {
  porosity: { name: 'Hidden porosity', at: 'cast', fix: 'scrap' },
  misrun: { name: 'Cold misrun', at: 'cast', fix: 'scrap', visible: true },
  crack: { name: 'Internal crack', at: 'forge', fix: 'scrap' },
  burnt: { name: 'Burnt billet', at: 'forge', fix: 'scrap', visible: true },
  oversize: { name: 'Oversize', at: 'lathe', fix: 'rework' },
  undersize: { name: 'Undersize', at: 'lathe', fix: 'scrap' },
  rough: { name: 'Finish too rough', at: 'lathe', fix: 'rework' },
  offset: { name: 'Holes out of position', at: 'mill', fix: 'scrap' },
  chatter: { name: 'Chatter marks', at: 'mill', fix: 'rework' },
  fusion: { name: 'Lack of fusion', at: 'weld', fix: 'rework' },
};

export interface Contract { name: string; bays: StationId[]; stars: number; blurb: string; orders: [PartId, number, number, number][]; target: number; breakdown?: boolean; hands: StationId }
// orders: part, qty, arrival (share of shift), time allowed (share of shift). The last order of tier 2+ is a rush job.
export const CONTRACTS: Contract[] = [
  { name: 'Bushing run', bays: ['lathe', 'qc'], stars: 1, blurb: 'One machine, one part. Watch tool wear.', hands: 'lathe', target: 430,
    orders: [['bushing', 3, 0, 0.36], ['bushing', 4, 0.12, 0.5], ['bushing', 3, 0.36, 0.45], ['bushing', 3, 0.52, 0.42]] },
  { name: 'Forged shafts', bays: ['forge', 'lathe', 'qc'], stars: 2, blurb: 'Two parts share the lathe, so changeovers start to bite.', hands: 'forge', target: 350, breakdown: true,
    orders: [['shaft', 3, 0, 0.5], ['bushing', 3, 0.04, 0.45], ['shaft', 3, 0.2, 0.62], ['bushing', 2, 0.38, 0.52], ['shaft', 1, 0.52, 0.4]] },
  { name: 'Chassis brackets', bays: ['forge', 'lathe', 'weld', 'qc'], stars: 3, blurb: 'Routes branch after the forge. Keep both sides fed.', hands: 'weld', target: 650, breakdown: true,
    orders: [['bracket', 3, 0, 0.42], ['shaft', 3, 0.05, 0.5], ['bracket', 3, 0.25, 0.48], ['bushing', 3, 0.3, 0.45], ['shaft', 2, 0.5, 0.36]] },
  { name: 'Hydraulic flanges', bays: ['cast', 'forge', 'lathe', 'mill', 'qc'], stars: 4, blurb: 'Porosity hides until QC, after the VMC has paid for it.', hands: 'cast', target: 650, breakdown: true,
    orders: [['flange', 3, 0, 0.45], ['bushing', 2, 0.05, 0.4], ['flange', 3, 0.2, 0.62], ['shaft', 2, 0.35, 0.55], ['flange', 1, 0.5, 0.45]] },
  { name: 'Valve bodies', bays: ['cast', 'forge', 'lathe', 'weld', 'qc'], stars: 5, blurb: 'Every bay, high margins, long routes.', hands: 'lathe', target: 900, breakdown: true,
    orders: [['valve', 3, 0, 0.55], ['bracket', 3, 0.04, 0.45], ['valve', 2, 0.22, 0.58], ['shaft', 2, 0.36, 0.45], ['bracket', 1, 0.52, 0.3]] },
  { name: 'Milled plates', bays: ['mill', 'qc'], stars: 1, blurb: 'Set the work zero on the VMC, then keep the feed steady.', hands: 'mill', target: 480,
    orders: [['plate', 3, 0, 0.4], ['plate', 3, 0.12, 0.5], ['plate', 3, 0.34, 0.45], ['plate', 2, 0.52, 0.4]] },
  { name: 'Gearbox sets', bays: ['cast', 'forge', 'lathe', 'mill', 'qc'], stars: 4, blurb: 'Cast housings for the VMC, forged shafts for the lathe, one QC bench.', hands: 'mill', target: 700, breakdown: true,
    orders: [['housing', 3, 0, 0.5], ['shaft', 3, 0.04, 0.5], ['housing', 3, 0.22, 0.58], ['plate', 2, 0.3, 0.45], ['shaft', 2, 0.4, 0.48], ['plate', 1, 0.55, 0.35]] },
];
/** Order contracts are shown in: easiest first. Array positions stay fixed because saved results use them. */
export const CONTRACT_ORDER = [0, 5, 1, 2, 3, 6, 4];

// Floor positions. The starting layout groups machines by type; the cell puts them in route order.
type Spots = Record<StationId, [number, number]>;
export const LAYOUTS: { shop: Spots; cell: Spots } = {
  shop: { cast: [2.9, 0.5], forge: [2.9, 5], mill: [6.2, 0.6], weld: [5.9, 4.9], lathe: [8.9, 4.9], qc: [11.4, 1.6] },
  cell: { cast: [3.4, 1.3], forge: [3.4, 4.2], mill: [6.2, 1.3], lathe: [6.2, 4.2], weld: [9, 4.2], qc: [9.2, 1.3] },
};
export const at = (s: Sim, id: StationId) => (s.tools.cell ? LAYOUTS.cell : LAYOUTS.shop)[id];
export function spot(s: Sim, name: string, out = false): [number, number] {
  if (name === 'raw') return [1.8, 4];
  if (name === 'dock') return [15.6, 3.6];
  const [x, y] = at(s, name as StationId); return out ? [x + 2.6, y + 1.2] : [x + 1.1, y + 1.95];
}
/** The way a part is carried: out to the centre aisle, along it, then in to the bay's queue. */
export function pathOf(s: Sim, a: string, b: string): [number, number][] {
  const p = spot(s, a, true), q = spot(s, b), aisle = 3.75;
  if (b === 'dock') return [p, [p[0], aisle], [q[0], aisle]];
  const low = at(s, b as StationId)[1] > aisle, side = at(s, b as StationId)[0] - 0.2;
  return low ? [p, [p[0], aisle], [side, aisle], [side, q[1]], q] : [p, [p[0], aisle], [q[0], aisle], q];
}
const distance = (s: Sim, a: string, b: string) => pathOf(s, a, b).reduce((n, p, i, l) => (i ? n + Math.abs(p[0] - l[i - 1][0]) + Math.abs(p[1] - l[i - 1][1]) : 0), 0);

export const LEDGER = { late: 0.3, holding: 2.5, fluid: 0.15 };
export const TIMES = { speed: 2.8, cellSpeed: 4.2, pallet: 3, metres: 2, setupHands: 4, setupAuto: 8, smed: 0.35, dress: 3, down: 12, wear: 7 };

export interface Tools { flow: boolean; kanban: boolean; jidoka: boolean; smed: boolean; poka: boolean; tpm: boolean; cell: boolean; heijunka: boolean }
export type ToolId = keyof Tools;
export const NO_TOOLS: Tools = { flow: false, kanban: false, jidoka: false, smed: false, poka: false, tpm: false, cell: false, heijunka: false };
export interface Order { id: number; part: PartId; qty: number; arr: number; due: number; rush: boolean; rel: number | null; toRelease: number; made: number; good: number; late: number }
export interface Unit {
  id: number; order: number; idx: number; part: PartId; step: number; loc: 'move' | 'queue' | 'at' | 'out'; from: string; to: string; rem: number; tot: number; born: number;
  defect: Defect | null; found: boolean; reworked: boolean; stockBad: boolean; flash: boolean; dia: number; ra: number; pos: number; va: number; hist: { st: StationId; cost: number }[]; w: number[]; k: number[];
}
export interface Station {
  mode: Mode; q: number[]; out: number[]; prev: PartId | null; outT: number; runs: number; cur: number | null; phase: Phase; rem: number; total: number; last: PartId | null; wear: number; downLeft: number; wantDress: boolean;
  va: number; setup: number; rework: number; down: number; blocked: number; starved: number; wait: number; entered: number; bad: number; qT: number; maxQ: number; ideal: number;
}
export interface Ev { t: number; kind: string; st?: StationId; text: string; unit?: number }
/** Totals over shipped parts of one kind; inv is part-seconds waiting in front of each step. */
export interface Stream { n: number; lead: number; va: number; wait: number[]; work: number[]; inv: number[] }
export interface Sim {
  vsm: Partial<Record<PartId, Stream>>; qc: Record<Verdict, number>;
  contract: number; seed: number; T: number; t: number; over: boolean; tools: Tools; cap: number; round: number;
  orders: Order[]; units: Unit[]; st: Record<StationId, Station>; nextUnit: number; relSeq: number; lastFeed: number;
  m: { wipT: number; shipped: number; late: number; revenue: number; penalty: number; material: number; machine: number; rework: number; fluid: number; leadSum: number; vaSum: number; released: number; reworked: number; scrapped: number; wasted: number; wastedRuns: number; jidoka: number; changes: number; moveT: number; dist: number; finds: Partial<Record<Defect, number>> };
  events: Ev[]; seq: number;
}

// Randomness is keyed to order, piece and station, so every round faces the same luck.
export function roll(...n: number[]) {
  let h = 2166136261;
  for (const x of n) { h ^= x + 0x9e3779b9; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function createSim(o: { contract: number; T?: number; seed?: number; tools?: Partial<Tools>; cap?: number; modes?: Partial<Record<StationId, Mode>>; round?: number }): Sim {
  const c = CONTRACTS[o.contract], T = o.T ?? 180, times = T > 200 ? 2 : 1, orders: Order[] = [];
  // A standard shift is two waves of the quick shift's order book at the same pace.
  for (let w = 0; w < times; w++) c.orders.forEach(([part, qty, a, d], i) => {
    const span = T / times, arr = Math.round((w + a) * span);
    orders.push({ id: orders.length + 1, part, qty, arr, due: Math.min(T, arr + Math.round(d * span)), rush: o.contract > 0 && i === c.orders.length - 1, rel: null, toRelease: qty, made: 0, good: 0, late: 0 });
  });
  const st = {} as Record<StationId, Station>;
  for (const id of IDS) st[id] = { mode: id === 'qc' ? 'auto' : o.modes?.[id] ?? 'auto', q: [], out: [], prev: null, outT: 0, runs: 0, cur: null, phase: 'idle', rem: 0, total: 1, last: null, wear: id === 'lathe' ? 10 : 0, downLeft: 0, wantDress: false, va: 0, setup: 0, rework: 0, down: 0, blocked: 0, starved: 0, wait: 0, entered: 0, bad: 0, qT: 0, maxQ: 0, ideal: 0 };
  return {
    contract: o.contract, seed: o.seed ?? 7, T, t: 0, over: false, round: o.round ?? 1, tools: { ...NO_TOOLS, ...o.tools }, cap: o.cap ?? 2,
    orders, units: [], st, vsm: {}, qc: { pass: 0, rework: 0, scrap: 0 }, nextUnit: 1, relSeq: 0, lastFeed: -99,
    m: { wipT: 0, shipped: 0, late: 0, revenue: 0, penalty: 0, material: 0, machine: 0, rework: 0, fluid: 0, leadSum: 0, vaSum: 0, released: 0, reworked: 0, scrapped: 0, wasted: 0, wastedRuns: 0, jidoka: 0, changes: 0, moveT: 0, dist: 0, finds: {} },
    events: [], seq: 0,
  };
}

const ev = (s: Sim, kind: string, text: string, st?: StationId, unit?: number) => { s.events.push({ t: s.t, kind, text, st, unit }); s.seq++; if (s.events.length > 30) s.events.shift(); };
export const price = (o: Order) => Math.round(PARTS[o.part].price * (o.rush ? 1.25 : 1));
export const unitOf = (s: Sim, id: number | null) => s.units.find(u => u.id === id);
export const load = (s: Sim, id: StationId) => s.st[id].q.length + (s.st[id].cur !== null ? 1 : 0) + s.units.filter(u => u.loc === 'move' && u.to === id).length;
/** True if a part will reach this bay without the player's hands on an earlier one. */
export const onItsWay = (s: Sim, id: StationId) => s.units.some(u => {
  const r = PARTS[u.part].route, k = r.indexOf(id);
  if (k < 0 || u.to === 'dock') return false;
  return k === u.step || (k > u.step && r.slice(u.step, k).every(x => s.st[x].mode === 'auto'));
});
const canEnter = (s: Sim, id: StationId, n = 1) => !s.tools.kanban || load(s, id) + n <= s.cap;
/** Parts that travel together. One-piece flow sends each part on as soon as it is done. */
export const lotSize = (s: Sim) => (s.tools.flow ? 1 : s.tools.kanban ? Math.min(TIMES.pallet, s.cap) : TIMES.pallet);
export const demand = (s: Sim) => s.orders.reduce((n, o) => n + o.qty, 0);
export const takt = (s: Sim) => s.T / demand(s);
export const cycleOf = (s: Sim, id: StationId, u: Unit) => STATIONS[id][s.st[id].mode] + (id === 'lathe' && u.flash ? 4 : 0);
export const setupOf = (s: Sim, mode: Mode) => (mode === 'auto' ? TIMES.setupAuto : TIMES.setupHands) * (s.tools.smed ? TIMES.smed : 1);

export function release(s: Sim, id: number) {
  const o = s.orders.find(o => o.id === id);
  if (o && o.rel === null && o.arr <= s.t) o.rel = ++s.relSeq;
}
export function dress(s: Sim) { s.st.lathe.wantDress = true; }

function feed(s: Sim) {
  const waiting = () => s.orders.filter(o => o.rel !== null && o.toRelease > 0);
  const launch = (o: Order) => {
    const first = PARTS[o.part].route[0];
    if (!canEnter(s, first)) return false;
    const idx = o.made++; o.toRelease--;
    const u: Unit = { id: s.nextUnit++, order: o.id, idx, part: o.part, step: 0, loc: 'move', from: 'raw', to: first, rem: 0, tot: 1, born: s.t, defect: null, found: false, reworked: false, stockBad: roll(s.seed, o.id, idx, 99) < 0.07, flash: false, dia: 0, ra: 0, pos: 0, va: 0, hist: [], w: [], k: [] };
    send(s, u, 'raw', first); s.units.push(u); s.lastFeed = s.t;
    s.m.material += PARTS[o.part].material; s.m.released++;
    return true;
  };
  if (s.tools.heijunka) {
    // Level the mix and the pace: one part at a time, taking orders in turn, a little faster than takt.
    // A bay about to run dry gets its next part early.
    const paced = s.t - s.lastFeed >= takt(s) * 0.45;
    for (const o of waiting().filter(o => paced || load(s, PARTS[o.part].route[0]) === 0).sort((a, b) => a.made / a.qty - b.made / b.qty || a.due - b.due)) if (launch(o)) return;
    return;
  }
  for (const o of waiting().sort((a, b) => a.rel! - b.rel!)) while (o.toRelease > 0 && launch(o));
}

function send(s: Sim, u: Unit, from: string, to: string) {
  const d = distance(s, from, to);
  u.loc = 'move'; u.from = from; u.to = to; u.rem = u.tot = Math.max(0.6, d / (s.tools.cell ? TIMES.cellSpeed : TIMES.speed)); s.m.dist += d * TIMES.metres;
}

function scrap(s: Sim, u: Unit, at: StationId) {
  const d = u.defect && DEFECTS[u.defect];
  // Everything spent downstream of the station that caused the defect was wasted.
  const from = d ? u.hist.map(h => h.st).lastIndexOf(d.at) : -1;
  const after = from < 0 ? [] : u.hist.slice(from + 1).filter(h => h.st !== 'qc');
  s.m.wasted += after.reduce((n, h) => n + h.cost, 0); s.m.wastedRuns += after.length;
  s.m.scrapped++;
  s.orders.find(o => o.id === u.order)!.toRelease++; // the customer still needs a good one
  s.units.splice(s.units.indexOf(u), 1);
  ev(s, 'scrap', `${d ? d.name : 'Good part'} scrapped${after.length ? `. ${after.length} later ${after.length > 1 ? 'runs' : 'run'} wasted` : ''}`, at, u.id);
}
function rework(s: Sim, u: Unit, at: StationId) {
  if (u.reworked || !u.defect) return scrap(s, u, at);
  const back = DEFECTS[u.defect].at;
  ev(s, 'rework', `${DEFECTS[u.defect].name}: back to ${STATIONS[back].name}`, at, u.id);
  u.reworked = true; u.step = PARTS[u.part].route.indexOf(back); u.found = false; s.m.reworked++;
  send(s, u, at, back);
}

/** What an automatic cycle produces. Hands-on results come from the workbench instead. */
function autoResult(s: Sim, id: StationId, u: Unit): Partial<Unit> {
  const m = s.st[id], n = IDS.indexOf(id) + (u.reworked ? 10 : 0);
  const first = PARTS[u.part].route[0] === id;
  const p = STATIONS[id].fail * (s.tools.poka ? 0.35 : 1) + (id === 'lathe' && m.wear > 60 ? 0.35 : 0) + (first && u.stockBad && !u.reworked ? 1 : 0);
  const bad = roll(s.seed, u.order, u.idx, n) < p, kind = roll(s.seed, u.order, u.idx, n + 40);
  const part = PARTS[u.part];
  if (id === 'lathe') {
    const tol = part.tol!, j = roll(s.seed, u.order, u.idx, n + 60);
    if (!bad) return { defect: u.defect, dia: 50 + (j - 0.5) * tol, ra: part.ra! * (0.8 + j * 0.15) };
    if (m.wear > 60 && kind < 0.5) return { defect: u.defect ?? 'rough', dia: 50 + (j - 0.5) * tol, ra: part.ra! * 1.6 };
    return kind < 0.7 ? { defect: u.defect ?? 'oversize', dia: 50 + tol * (1.3 + j), ra: part.ra! * 0.9 } : { defect: u.defect ?? 'undersize', dia: 50 - tol * (1.3 + j), ra: part.ra! * 0.9 };
  }
  if (id === 'mill') {
    const pos = 0.01 + roll(s.seed, u.order, u.idx, n + 60) * 0.06;
    if (!bad) return { pos, ra: 2.2 };
    return kind < 0.5 ? { defect: u.defect ?? 'offset', pos: 0.13 + pos, ra: 2.2 } : { defect: u.defect ?? 'chatter', pos, ra: 5.2 };
  }
  if (!bad) return { flash: id === 'forge' ? kind < 0.2 : u.flash };
  return { defect: u.defect ?? (id === 'cast' ? 'porosity' : id === 'forge' ? 'crack' : 'fusion') };
}

export const trueVerdict = (u: Unit): Verdict => (!u.defect ? 'pass' : DEFECTS[u.defect].fix === 'scrap' || u.reworked ? 'scrap' : 'rework');

function complete(s: Sim, id: StationId) {
  const m = s.st[id], u = unitOf(s, m.cur)!;
  if (id === 'qc') {
    // Inspection is automatic and always right. It finds defects, it does not prevent them.
    const v = trueVerdict(u); s.qc[v]++;
    if (u.defect) s.m.finds[u.defect] = (s.m.finds[u.defect] ?? 0) + 1;
    m.cur = null; m.phase = 'idle';
    if (v === 'pass') { ev(s, 'pass', `${PARTS[u.part].name} passed`, id, u.id); send(s, u, 'qc', 'dock'); }
    else if (v === 'rework') rework(s, u, id);
    else scrap(s, u, id);
    return;
  }
  const fresh = u.defect && DEFECTS[u.defect].at === id && !u.found;
  if (fresh) {
    m.bad++; u.found = true;
    if (s.tools.jidoka || DEFECTS[u.defect!].visible) {
      if (s.tools.jidoka) { s.m.jidoka++; ev(s, 'jidoka', `${DEFECTS[u.defect!].name} stopped at the source`, id, u.id); }
      s.m.finds[u.defect!] = (s.m.finds[u.defect!] ?? 0) + 1;
      m.cur = null; m.phase = 'idle';
      if (DEFECTS[u.defect!].fix === 'scrap') scrap(s, u, id); else rework(s, u, id);
      return;
    }
  }
  u.loc = 'out'; m.out.push(u.id); m.cur = null; m.phase = 'idle';
}

/** Send finished parts on. Returns true if a full pallet is stuck because the next bay has no room. */
function dispatch(s: Sim, id: StationId): boolean {
  const m = s.st[id], lot = lotSize(s); let stuck = false;
  for (const order of new Set(m.out.map(i => unitOf(s, i)!.order))) {
    const pallet = m.out.map(i => unitOf(s, i)!).filter(u => u.order === order).slice(0, lot), u = pallet[0], o = s.orders.find(o => o.id === order)!;
    const coming = o.toRelease + s.units.filter(x => x.order === order && x.loc !== 'out' && !x.reworked && x.step <= u.step).length;
    if (pallet.length < lot && coming > 0 && !pallet.some(x => x.reworked)) continue; // wait for the pallet to fill
    const next = PARTS[u.part].route[u.step + 1];
    if (!canEnter(s, next, pallet.length)) { stuck = true; continue; }
    for (const x of pallet) { x.step++; send(s, x, id, next); m.out.splice(m.out.indexOf(x.id), 1); }
  }
  return stuck;
}

/** Player's choice of what a bay works on next. */
export function doNext(s: Sim, id: StationId, unit: number) { const q = s.st[id].q, i = q.indexOf(unit); if (i > 0) q.unshift(...q.splice(i, 1)); }

/** Start the machine on the loaded part. `result` is set by a hands-on workbench. */
export function startRun(s: Sim, id: StationId, result?: Partial<Unit>) {
  const m = s.st[id], u = unitOf(s, m.cur)!;
  if (!u) return;
  if (u.reworked && u.defect && DEFECTS[u.defect].at === id) u.defect = null; // the repair clears it, unless it fails again
  if (id !== 'qc') {
    if (!u.reworked || !u.hist.some(h => h.st === id)) m.entered++;
    const r = result ?? autoResult(s, id, u);
    // An earlier hidden defect stays with the part, whatever happens here.
    Object.assign(u, r, { defect: u.defect ?? r.defect ?? null });
  }
  m.runs++; m.phase = 'run'; m.rem = m.total = cycleOf(s, id, u); m.ideal += STATIONS[id].auto;
  if (id === 'lathe' && !result) m.wear = Math.min(100, m.wear + TIMES.wear * (s.tools.tpm ? 0.4 : 1));
}

function runStation(s: Sim, id: StationId, dt: number) {
  const m = s.st[id];
  m.outT += m.out.length * dt; const stuck = id !== 'qc' && dispatch(s, id);
  m.qT += m.q.length * dt; m.maxQ = Math.max(m.maxQ, m.q.length);
  if (m.downLeft > 0) { m.downLeft -= dt; m.down += dt; if (m.downLeft <= 0) ev(s, 'fixed', `${STATIONS[id].name} is running again`, id); return; }
  if (m.phase === 'dress') { m.rem -= dt; m.down += dt; if (m.rem <= 0) { m.wear = 0; m.phase = m.cur !== null ? 'ready' : 'idle'; } return; }
  if (m.wantDress && (m.phase === 'idle' || m.phase === 'ready')) { m.wantDress = false; m.phase = 'dress'; m.rem = m.total = TIMES.dress; return; }
  if (m.phase === 'blocked' || (m.phase === 'idle' && stuck)) { if (stuck) { m.phase = 'blocked'; m.blocked += dt; return; } m.phase = 'idle'; }
  if (m.phase === 'idle') {
    if (!m.q.length) { m.starved += dt; return; }
    const u = unitOf(s, m.q.shift()!)!;
    m.cur = u.id; u.loc = 'at';
    if (id !== 'qc' && m.last !== u.part) { m.prev = m.last; m.phase = 'setup'; m.rem = m.total = setupOf(s, m.mode); s.m.changes++; }
    else m.phase = 'ready';
    m.last = u.part;
  }
  if (m.phase === 'setup') { m.rem -= dt; m.setup += dt; if (m.rem > 0) return; m.phase = 'ready'; }
  if (m.phase === 'ready') { if (m.mode === 'auto') startRun(s, id); else { m.wait += dt; return; } }
  if (m.phase === 'run') {
    const u = unitOf(s, m.cur)!, cost = STATIONS[id].rate * dt;
    m.rem -= dt;
    if (u.reworked && u.hist.some(h => h.st === id)) { m.rework += dt; s.m.rework += cost; } else { m.va += dt; s.m.machine += cost; if (id !== 'qc') u.va += dt; }
    if (id === 'lathe' || id === 'weld') s.m.fluid += LEDGER.fluid * dt;
    if (m.rem <= 0) { u.hist.push({ st: id, cost: STATIONS[id].rate * m.total }); complete(s, id); }
  }
}

export function step(s: Sim, dt = 0.1) {
  if (s.over) return;
  const before = s.t; s.t = Math.min(s.T, s.t + dt);
  for (const o of s.orders) if (o.arr <= s.t && (o.arr > before || before === 0)) ev(s, o.rush ? 'rush' : 'order', `${o.rush ? 'Rush order' : 'New order'}: ${o.qty} × ${PARTS[o.part].name}`);
  if (CONTRACTS[s.contract].breakdown && !s.tools.tpm) { const at = s.T * 0.45; if (before < at && s.t >= at) { s.st.lathe.downLeft = TIMES.down; ev(s, 'jam', 'Lathe breakdown, 12 s to repair', 'lathe'); } }
  feed(s);
  // Time each part spends waiting before, and being worked on at, every step of its route.
  for (const u of s.units) {
    const n = PARTS[u.part].route.length, v = (s.vsm[u.part] ??= { n: 0, lead: 0, va: 0, wait: Array(n + 1).fill(0), work: Array(n).fill(0), inv: Array(n + 1).fill(0) });
    if (u.loc === 'at' && s.st[PARTS[u.part].route[u.step]].phase === 'run') { u.k[u.step] = (u.k[u.step] ?? 0) + dt; continue; }
    const i = u.loc === 'out' || u.to === 'dock' ? u.step + 1 : u.step; u.w[i] = (u.w[i] ?? 0) + dt; v.inv[i] += dt;
  }
  for (const u of [...s.units]) if (u.loc === 'move') {
    u.rem -= dt; s.m.moveT += dt; if (u.rem > 0) continue;
    if (u.to !== 'dock') { u.loc = 'queue'; const q = s.st[u.to as StationId].q; if (u.reworked && u.to !== 'qc') q.unshift(u.id); else q.push(u.id); continue; }
    s.units.splice(s.units.indexOf(u), 1);
    const o = s.orders.find(o => o.id === u.order)!;
    o.good++; s.m.shipped++; s.m.revenue += price(o); s.m.leadSum += s.t - u.born; s.m.vaSum += u.va;
    const v = s.vsm[u.part]!; v.n++; v.lead += s.t - u.born; v.va += u.va; v.wait.forEach((_, i) => { v.wait[i] += u.w[i] ?? 0; }); v.work.forEach((_, i) => { v.work[i] += u.k[i] ?? 0; });
    const late = s.t > o.due; if (late) { o.late++; s.m.late++; s.m.penalty += price(o) * LEDGER.late; }
    ev(s, late ? 'late' : 'ship', `${PARTS[u.part].name} shipped${late ? ' late' : ''}`, undefined, u.id);
  }
  for (const id of ['qc', 'weld', 'mill', 'lathe', 'forge', 'cast'] as StationId[]) if (CONTRACTS[s.contract].bays.includes(id)) runStation(s, id, dt);
  s.m.wipT += s.units.length * dt;
  if (s.t >= s.T) s.over = true;
}

export interface Report {
  ledger: [string, number][]; profit: number; lead: number | null; avgWip: number; th: number; little: number | null; pce: number | null; onTime: number; rty: number; takt: number;
  stations: { id: StationId; fpy: number; oee: number; va: number; setup: number; rework: number; per: number; avgQ: number; maxQ: number; queue: number; work: number; pallet: number; util: number }[];
  bottleneck: StationId; why: Record<ToolId, string>; dist: number; move: number; stars: boolean[]; wastes: { name: string; text: string }[]; shipped: number; late: number; scrapped: number; demand: number;
}
export function report(s: Sim): Report {
  const m = s.m, t = Math.max(s.t, 0.1), avgWip = m.wipT / t, th = m.shipped / t, lead = m.shipped ? m.leadSum / m.shipped : null, need = demand(s), tk = takt(s);
  const holding = avgWip * LEDGER.holding * (t / 60);
  const ledger: [string, number][] = [['Gross revenue', m.revenue], ['Late penalty', -m.penalty], ['Raw material', -m.material], ['Machine time', -m.machine], ['Rework', -m.rework], ['WIP holding', -holding], ['Coolant and gas', -m.fluid]];
  const bays = CONTRACTS[s.contract].bays;
  const stations = bays.map(id => {
    const x = s.st[id], busy = x.va + x.rework, n = s.orders.reduce((k, o) => k + (PARTS[o.part].route.includes(id) ? o.qty : 0), 0);
    const fpy = x.entered ? 1 - x.bad / x.entered : 1;
    const avail = Math.max(0, 1 - (x.down + x.setup) / t), perf = Math.min(1, x.ideal / Math.max(0.1, t - x.down - x.setup));
    return { id, fpy, oee: avail * perf * fpy, va: x.va, setup: x.setup, rework: x.rework, per: (busy + x.setup) / Math.max(1, n), avgQ: x.qT / t, maxQ: x.maxQ, queue: x.qT / Math.max(1, x.runs), work: busy / Math.max(1, x.runs), pallet: x.outT / Math.max(1, x.runs), util: (busy + x.setup + x.down) / t };
  });
  // The bay that needed the most time per ordered part, which is the bar the debrief draws longest.
  const bottleneck = stations.reduce((a, b) => (b.per > a.per ? b : a)).id;
  const rty = stations.reduce((p, x) => p * x.fpy, 1);
  const judged = s.orders.reduce((n, o) => n + (s.over || o.due < s.t ? o.qty : o.good), 0);
  const onTime = judged ? (m.shipped - m.late) / judged : 0;
  const profit = ledger.reduce((n, [, v]) => n + v, 0);
  const wastes: { name: string; text: string }[] = [], w = (name: string, text: string) => wastes.push({ name, text });
  const sum = (k: 'setup' | 'starved' | 'wait') => bays.reduce((n, id) => n + s.st[id][k], 0);
  if (m.scrapped + m.reworked) w('Defects', `${m.scrapped} scrapped, ${m.reworked} reworked`);
  if (sum('wait') > 15) w('Waiting', `Hands-on bays waited ${Math.round(sum('wait'))} s for you`);
  if (m.dist > 250) w('Transportation', `Parts travelled ${Math.round(m.dist)} m between bays`);
  if (avgWip > 5) w('Inventory', `${avgWip.toFixed(1)} parts on the floor cost $${Math.round(holding)}`);
  if (sum('setup') > 15) w('Setup time', `${m.changes} changeovers took ${Math.round(sum('setup'))} s`);
  // Rank the tools by how much each one's loss actually cost in this shift.
  const total = (k: 'down' | 'outT' | 'setup') => bays.reduce((n, id) => n + s.st[id][k], 0), peak = Math.max(...stations.map(x => x.maxQ));
  const loss: [ToolId, string][] = [
    ['jidoka', `Hidden defects wasted ${m.wastedRuns} later machine ${m.wastedRuns === 1 ? 'run' : 'runs'} ($${Math.round(m.wasted)}). Jidoka stops them where they start.`],
    ['flow', `Finished parts sat ${Math.round(total('outT') / Math.max(1, m.shipped))} s each waiting for their pallet to fill. One-piece flow sends each part straight on.`],
    ['smed', `Changeovers took ${Math.round(total('setup'))} s of machine time. SMED moves most of that work outside the stop.`],
    ['poka', `${m.scrapped + m.reworked} parts were scrapped or reworked. Poka-yoke fixtures stop the usual mistakes.`],
    ['kanban', `Queues peaked at ${peak} parts. A Kanban cap keeps that work off the floor.`],
    ['cell', `Parts travelled ${Math.round(m.dist)} m. A cell puts the bays in route order.`],
    ['tpm', `Bays stood ${Math.round(total('down'))} s for repairs and tool changes. TPM prevents most of it.`],
    ['heijunka', 'With quick changeovers in place, levelling the mix keeps every order moving.'],
  ];
  const why = Object.fromEntries(loss.map(x => [x[0], x[1]])) as Record<ToolId, string>;
  const target = CONTRACTS[s.contract].target * (s.T > 200 ? 2 : 1);
  return { ledger, profit, lead, avgWip, th, little: th ? avgWip / th : null, pce: lead ? m.vaSum / m.shipped / lead : null, onTime, rty, takt: tk, stations, bottleneck, why, dist: m.dist, move: m.moveT / Math.max(1, m.released), stars: [profit >= target, onTime >= 0.7, rty >= 0.8], wastes, shipped: m.shipped, late: m.late, scrapped: m.scrapped, demand: need };
}

/** Replay the same orders and luck on Auto-Run, adding one tool at a time, and rank the tools by profit gained. */
export function rankTools(s: Sim): { tool: ToolId; gain: number }[] {
  const play = (tools: Tools) => {
    const r = createSim({ contract: s.contract, T: s.T, seed: s.seed, tools, cap: s.cap });
    while (!r.over) { for (const o of r.orders) if (o.rel === null) release(r, o.id); if (r.st.lathe.wear > 58) dress(r); step(r); }
    return report(r).profit;
  };
  const base = play(s.tools);
  return (Object.keys(NO_TOOLS) as ToolId[]).filter(k => !s.tools[k]).map(tool => ({ tool, gain: Math.round(play({ ...s.tools, [tool]: true }) - base) })).filter(x => x.gain > 10).sort((a, b) => b.gain - a.gain);
}
