// Simulation engine. No DOM, no React. State is plain JSON.
// 1 simulated second = 1 game second (docs/validation_and_lean_spec.md, section 3).

export type StationId = 'cast' | 'forge' | 'lathe' | 'mill' | 'weld' | 'qc' | 'asm';
export type PartId = 'bushing' | 'shaft' | 'bracket' | 'flange' | 'valve' | 'plate' | 'housing' | 'gearbox' | 'custom';
export type Defect = 'porosity' | 'misrun' | 'crack' | 'burnt' | 'oversize' | 'undersize' | 'rough' | 'offset' | 'chatter' | 'fusion' | 'misfit';
export type Verdict = 'pass' | 'rework' | 'scrap';
export type Mode = 'hands' | 'auto';
export type Phase = 'idle' | 'setup' | 'ready' | 'run' | 'blocked' | 'down' | 'dress';

export const STATIONS: Record<StationId, { name: string; rate: number; auto: number; hands: number; fail: number }> = {
  cast: { name: 'Casting', rate: 1.5, auto: 12, hands: 14, fail: 0.12 },
  forge: { name: 'Forging', rate: 1.8, auto: 8, hands: 9, fail: 0.08 },
  lathe: { name: 'Lathe', rate: 2.0, auto: 10, hands: 12, fail: 0.06 },
  mill: { name: 'CNC mill', rate: 2.2, auto: 11, hands: 13, fail: 0.07 },
  weld: { name: 'Welding', rate: 1.6, auto: 9, hands: 11, fail: 0.09 },
  qc: { name: 'QC', rate: 1.0, auto: 4, hands: 4, fail: 0 },
  asm: { name: 'Assembly', rate: 1.4, auto: 9, hands: 11, fail: 0.06 },
};
export const IDS = Object.keys(STATIONS) as StationId[];

export const PARTS = {} as Record<PartId, PartSpec>;
export interface PartSpec { name: string; route: StationId[]; price: number; material: number; grade?: string; tol?: number; ra?: number; kit?: PartId[]; time?: number; risk?: number }
Object.assign(PARTS, {
  bushing: { name: 'Spacer Bushing', route: ['lathe', 'qc'], price: 85, material: 14, grade: 'IT11', tol: 0.08, ra: 3.2 },
  shaft: { name: 'Gear Shaft', route: ['forge', 'lathe', 'qc'], price: 140, material: 26, grade: 'IT8', tol: 0.02, ra: 0.8 },
  bracket: { name: 'Chassis Bracket', route: ['forge', 'weld', 'qc'], price: 135, material: 28 },
  flange: { name: 'Hydraulic Flange', route: ['cast', 'mill', 'qc'], price: 180, material: 45, ra: 3.2 },
  valve: { name: 'Valve Body', route: ['cast', 'lathe', 'weld', 'qc'], price: 290, material: 62, grade: 'IT9', tol: 0.031, ra: 1.6 },
} satisfies Partial<Record<PartId, PartSpec>>);

// How long a part takes against a typical one.
for (const [p, time] of Object.entries({ bushing: 0.6, shaft: 1, bracket: 0.9, flange: 1.1, valve: 1.2 })) PARTS[p as PartId].time = time;

// Hole position limit for milled parts, mm.
export const POS_TOL = 0.1;
Object.assign(PARTS, {
  plate: { name: 'Mounting Plate', route: ['mill', 'qc'], price: 100, material: 20, ra: 3.2, time: 0.8 },
  housing: { name: 'Gearbox Housing', route: ['cast', 'mill', 'qc'], price: 215, material: 50, ra: 3.2, time: 1.1 },
  // Assembled from one of each part in its kit. The kit parts are made to order and meet at Assembly.
  gearbox: { name: 'Gearbox', route: ['asm', 'qc'], price: 430, material: 0, time: 1, kit: ['housing', 'shaft'] },
});
/** The way a part goes. Kit parts go to Assembly instead of QC. */
const kitRoute = (p: PartId): StationId[] => [...PARTS[p].route.filter(x => x !== 'qc'), 'asm'];
export const routeOf = (u: { part: PartId; kit?: boolean }) => (u.kit ? kitRoute(u.part) : PARTS[u.part].route);
/** Every path from raw stock to the truck. An assembled product has one for each kit part. */
export interface Flow { key: string; part: PartId; from: PartId; route: StationId[] }
export const flowsOf = (part: PartId): Flow[] => PARTS[part].kit?.map(from => ({ key: `${from}+`, part, from, route: [...kitRoute(from), 'qc'] as StationId[] })) ?? [{ key: part, part, from: part, route: PARTS[part].route }];
export const DEFECTS: Record<Defect, { name: string; at: StationId; fix: 'rework' | 'scrap'; visible?: boolean }> = {
  porosity: { name: 'Hidden porosity', at: 'cast', fix: 'scrap' },
  misrun: { name: 'Cold misrun', at: 'cast', fix: 'scrap', visible: true },
  crack: { name: 'Internal crack', at: 'forge', fix: 'scrap' },
  burnt: { name: 'Overheated billet', at: 'forge', fix: 'scrap', visible: true },
  oversize: { name: 'Oversize', at: 'lathe', fix: 'rework' },
  undersize: { name: 'Undersize', at: 'lathe', fix: 'scrap' },
  rough: { name: 'Finish too rough', at: 'lathe', fix: 'rework' },
  offset: { name: 'Holes out of position', at: 'mill', fix: 'scrap' },
  chatter: { name: 'Chatter marks', at: 'mill', fix: 'rework' },
  fusion: { name: 'Lack of fusion', at: 'weld', fix: 'rework' },
  misfit: { name: 'Bearing not seated', at: 'asm', fix: 'rework' },
};

export interface Contract { name: string; bays: StationId[]; stars: number; blurb: string; orders: [PartId, number, number, number][]; target: number; breakdown?: boolean; hands: StationId; book?: Job[] }
/** One line of a weekly order book. `due` is the day it must ship by, 1 to 5. A flexible order can wait for next week. */
export interface Job { part: PartId; qty: number; due: number; flex?: boolean; rush?: number }
/** The start day of each line in the book, 0 to 4, or null if it waits for next week. */
export type Plan = (number | null)[];
// orders: part, qty, arrival (share of shift), time allowed (share of shift). The last order of tier 2+ is a rush job.
export const CONTRACTS: Contract[] = [
  { name: 'Bushing run', bays: ['lathe', 'qc'], stars: 1, blurb: 'Turn steel bars into simple rings. The best place to start.', hands: 'lathe', target: 690,
    orders: [['bushing', 4, 0, 0.4], ['bushing', 4, 0.14, 0.5], ['bushing', 4, 0.34, 0.48], ['bushing', 4, 0.5, 0.46]] },
  { name: 'Forged shafts', bays: ['forge', 'lathe', 'qc'], stars: 2, blurb: 'Two different parts share the lathe, so it has to stop and set up again between them.', hands: 'forge', target: 490, breakdown: true,
    orders: [['shaft', 3, 0, 0.5], ['bushing', 3, 0.04, 0.45], ['shaft', 3, 0.2, 0.62], ['bushing', 2, 0.38, 0.52], ['shaft', 1, 0.52, 0.4]] },
  { name: 'Chassis brackets', bays: ['forge', 'lathe', 'weld', 'qc'], stars: 3, blurb: 'Parts go two ways after the forge. Keep both sides busy.', hands: 'weld', target: 740, breakdown: true,
    orders: [['bracket', 3, 0, 0.42], ['shaft', 3, 0.05, 0.5], ['bracket', 3, 0.25, 0.48], ['bushing', 3, 0.3, 0.45], ['shaft', 2, 0.5, 0.36]] },
  { name: 'Hydraulic flanges', bays: ['cast', 'forge', 'lathe', 'mill', 'qc'], stars: 4, blurb: 'A bad pour can look fine until the final check. Pour carefully.', hands: 'cast', target: 640, breakdown: true,
    orders: [['flange', 3, 0, 0.45], ['bushing', 2, 0.05, 0.4], ['flange', 3, 0.2, 0.62], ['shaft', 2, 0.35, 0.55], ['flange', 1, 0.5, 0.45]] },
  { name: 'Valve bodies', bays: ['cast', 'forge', 'lathe', 'weld', 'qc'], stars: 5, blurb: 'Costly parts that visit many machines, and pay well.', hands: 'lathe', target: 860, breakdown: true,
    orders: [['valve', 3, 0, 0.55], ['bracket', 3, 0.04, 0.45], ['valve', 2, 0.22, 0.58], ['shaft', 2, 0.36, 0.45], ['bracket', 1, 0.52, 0.3]] },
  { name: 'Milled plates', bays: ['mill', 'qc'], stars: 1, blurb: 'Cut a pocket into each steel plate on the CNC mill.', hands: 'mill', target: 680,
    orders: [['plate', 4, 0, 0.4], ['plate', 4, 0.12, 0.5], ['plate', 3, 0.34, 0.45], ['plate', 3, 0.52, 0.4]] },
  { name: 'Gearbox sets', bays: ['cast', 'forge', 'lathe', 'mill', 'qc'], stars: 4, blurb: 'Make housings and shafts side by side. They share one final check.', hands: 'mill', target: 680, breakdown: true,
    orders: [['housing', 3, 0, 0.5], ['shaft', 3, 0.04, 0.5], ['housing', 3, 0.22, 0.58], ['plate', 2, 0.3, 0.45], ['shaft', 2, 0.4, 0.48], ['plate', 1, 0.55, 0.35]] },
  { name: 'Gearbox assembly', bays: ['cast', 'mill', 'forge', 'lathe', 'asm', 'qc'], stars: 5, blurb: 'Every gearbox needs one housing and one shaft. If either is late, assembly stops.', hands: 'asm', target: 1340, breakdown: true,
    orders: [['gearbox', 2, 0, 0.6], ['gearbox', 2, 0.05, 0.75], ['bushing', 2, 0.12, 0.5], ['gearbox', 2, 0.2, 0.78], ['gearbox', 1, 0.34, 0.6]] },
  { name: 'My Part', bays: ['qc'], stars: 0, blurb: '', hands: 'lathe', target: 0, orders: [] }, // filled in by setCustom
  { name: 'Weekly plan', bays: ['cast', 'forge', 'lathe', 'mill', 'weld', 'qc'], stars: 4, blurb: 'Choose the day each order starts, lock the plan, then run the week. One minute is one day.', hands: 'lathe', target: 1790, breakdown: true, orders: [], book: [
    { part: 'bushing', qty: 6, due: 5 }, { part: 'flange', qty: 3, due: 4 }, { part: 'shaft', qty: 4, due: 2 }, { part: 'plate', qty: 4, due: 5 }, { part: 'bracket', qty: 4, due: 3 }, { part: 'bushing', qty: 5, due: 2 },
    { part: 'shaft', qty: 4, due: 4 }, { part: 'plate', qty: 5, due: 3 }, { part: 'bracket', qty: 3, due: 5 }, { part: 'shaft', qty: 4, due: 5, flex: true }, { part: 'flange', qty: 2, due: 5, flex: true }, { part: 'bushing', qty: 4, due: 5, flex: true },
    { part: 'shaft', qty: 2, due: 4, rush: 1.5 }] },
];
export const CUSTOM = 8, WEEK = 9;
for (const c of CONTRACTS) if (c.book) c.orders = c.book.map(j => [j.part, j.qty, 0, 0]);
/** In a weekly plan a minute stands for a day, so a waiting part costs this many times more. */
export const WEEK_HOLD = 4;
export const DAY = 60, DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
/** Order contracts are shown in: easiest first. Array positions stay fixed because saved results use them. */
export const CONTRACT_ORDER = [0, 5, 1, 2, 3, 6, 4, 7];

// Floor positions. The starting layout groups machines by type; the cell puts them in route order.
type Spots = Record<StationId, [number, number]>;
export const LAYOUTS: { shop: Spots; cell: Spots } = {
  shop: { cast: [2.9, 0.5], forge: [2.9, 5], mill: [6.2, 0.6], weld: [5.9, 4.9], lathe: [8.9, 4.9], qc: [11.4, 1.6], asm: [11.7, 5] },
  cell: { cast: [3.4, 1.3], forge: [3.4, 4.2], mill: [6.2, 1.3], lathe: [6.2, 4.2], weld: [9, 4.2], qc: [9.2, 1.3], asm: [9, 1.3] },
};
export const at = (s: Sim, id: StationId): [number, number] => (s.tools.cell && id === 'qc' && CONTRACTS[s.contract].bays.includes('asm') ? [11.7, 1.3] : (s.tools.cell ? LAYOUTS.cell : LAYOUTS.shop)[id]);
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

export const LEDGER = { late: 0.3, premium: 0.25, holding: 2.5, fluid: 0.15 };
/** What Easy changes: how often runs and raw stock go bad, changeover time, time to the due date and the late penalty, each as a share of Normal. Nothing breaks down. */
export const EASY = { defects: 0.3, setup: 0.5, due: 1.5, late: 0.3, goal: 0.95, unlucky: 2 };
export const TIMES = { speed: 2.8, cellSpeed: 4.2, pallet: 3, metres: 2, setupHands: 4, setupAuto: 8, smed: 0.45, dress: 3, down: 12, wear: 7, stock: 0.07, poka: 0.35, tpm: 0.4, cap: 2 };
/** Good process windows for the hands-on benches: °C, °C, inches per minute, mm per tooth, kN. */
export const WIN = { forge: [1100, 1230], cast: [680, 750], weld: [14, 19], weldAl: [24, 30], mill: [0.08, 0.13], asm: [14, 20] };

/** How a bay picks its next part. Rework and the player's own pick always go first. */
export type Rule = 'fifo' | 'edd' | 'prio' | 'short' | 'setup';
export const RULES: Rule[] = ['fifo', 'edd', 'prio', 'short', 'setup'];

export interface Tools { flow: boolean; kanban: boolean; jidoka: boolean; smed: boolean; poka: boolean; tpm: boolean; cell: boolean; heijunka: boolean }
export type ToolId = keyof Tools;
export const NO_TOOLS: Tools = { flow: false, kanban: false, jidoka: false, smed: false, poka: false, tpm: false, cell: false, heijunka: false };
export interface Order { id: number; part: PartId; qty: number; arr: number; due: number; rush: boolean; rel: number | null; toRelease: number; made: number; good: number; late: number; parent?: number; done?: number }
// An order with a parent makes one kind of kit part for it. Players only see and release the parent.
export interface Unit {
  kit?: boolean; comps?: Unit[];
  id: number; order: number; idx: number; part: PartId; step: number; loc: 'move' | 'queue' | 'at' | 'out'; from: string; to: string; rem: number; tot: number; born: number;
  defect: Defect | null; found: boolean; reworked: boolean; stockBad: boolean; flash: boolean; dia: number; ra: number; pos: number; va: number; hist: { st: StationId; cost: number }[]; w: number[]; k: number[];
}
export interface Station {
  mode: Mode; rule?: Rule; pin?: number | null; q: number[]; out: number[]; prev: PartId | null; outT: number; runs: number; cur: number | null; phase: Phase; rem: number; total: number; last: PartId | null; wear: number; downLeft: number; wantDress: boolean;
  va: number; setup: number; rework: number; down: number; blocked: number; starved: number; wait: number; entered: number; bad: number; qT: number; maxQ: number; ideal: number;
}
export interface Ev { t: number; kind: string; st?: StationId; text: string; unit?: number }
/** Totals over shipped parts of one kind; inv is part-seconds waiting in front of each step. */
export interface Stream { n: number; lead: number; va: number; wait: number[]; work: number[]; inv: number[] }
export interface Short { housing: number; shaft: number; both: number }
export interface Sim {
  vsm: Record<string, Stream>; qc: Record<Verdict, number>;
  contract: number; seed: number; T: number; t: number; over: boolean; tools: Tools; cap: number; round: number;
  plan?: Plan; calm?: boolean; easy?: boolean; /** Rush orders the player turned down. */ declined?: number[]; /** Machines where the player has made a part, and a good part, this shift. */ tried?: StationId[]; proved?: StationId[];
  orders: Order[]; units: Unit[]; st: Record<StationId, Station>; nextUnit: number; relSeq: number; lastFeed: number;
  m: { wipT: number; shipped: number; late: number; revenue: number; penalty: number; material: number; machine: number; rework: number; fluid: number; leadSum: number; vaSum: number; released: number; reworked: number; scrapped: number; wasted: number; wastedRuns: number; joined: number; jidoka: number; changes: number; moveT: number; dist: number; finds: Partial<Record<Defect, number>>; meas: Measure[]; scrapBy: Partial<Record<PartId, number>>; /** Seconds Assembly stood with an order to build, by what was missing. */ short?: Short; /** Random defects so far, counted on Easy only. */ unlucky?: number };
  events: Ev[]; seq: number;
}

// Randomness is keyed to order, piece and station, so every round faces the same luck.
export function roll(...n: number[]) {
  let h = 2166136261;
  for (const x of n) { h ^= x + 0x9e3779b9; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function createSim(o: { contract: number; T?: number; seed?: number; tools?: Partial<Tools>; cap?: number; modes?: Partial<Record<StationId, Mode>>; rules?: Rule | Partial<Record<StationId, Rule>>; round?: number; plan?: Plan; calm?: boolean; easy?: boolean; declined?: number[] }): Sim {
  const easy = !!o.easy && !CONTRACTS[o.contract].book; // the weekly plan has one level
  const c = CONTRACTS[o.contract], T = c.book ? DAY * DAYS.length : o.T ?? 180, times = c.book ? 0 : T > 200 ? 2 : 1, orders: Order[] = [], plan = c.book ? o.plan ?? suggestPlan(o.contract) : undefined;
  // A weekly plan starts each order on its planned day. The rush order is a surprise, so it is never in the plan.
  c.book?.forEach((j, i) => { const day = j.rush ?? plan![i]; if (day === null || day === undefined || (j.rush && o.calm)) return; orders.push({ id: i + 1, part: j.part, qty: j.qty, arr: day * DAY, due: j.due * DAY, rush: !!j.rush, rel: null, toRelease: j.qty, made: 0, good: 0, late: 0 }); });
  // A standard shift is two waves of the quick shift's order book at the same pace.
  for (let w = 0; w < times; w++) c.orders.forEach(([part, qty, a, d], i) => {
    const span = T / times, arr = Math.round((w + a) * span);
    orders.push({ id: orders.length + 1, part, qty, arr, due: Math.min(T, arr + Math.round(d * (easy ? EASY.due : 1) * span)), rush: o.contract > 0 && i === c.orders.length - 1, rel: null, toRelease: qty, made: 0, good: 0, late: 0 });
    const top = orders[orders.length - 1];
    for (const k of PARTS[part].kit ?? []) orders.push({ ...top, id: orders.length + 1, part: k, parent: top.id });
  });
  const st = {} as Record<StationId, Station>;
  for (const id of IDS) st[id] = { mode: id === 'qc' ? 'auto' : o.modes?.[id] ?? 'auto', rule: (typeof o.rules === 'string' ? o.rules : o.rules?.[id]) ?? 'fifo', q: [], out: [], prev: null, outT: 0, runs: 0, cur: null, phase: 'idle', rem: 0, total: 1, last: null, wear: id === 'lathe' ? 10 : 0, downLeft: 0, wantDress: false, va: 0, setup: 0, rework: 0, down: 0, blocked: 0, starved: 0, wait: 0, entered: 0, bad: 0, qT: 0, maxQ: 0, ideal: 0 };
  return {
    contract: o.contract, seed: o.seed ?? 7, T, t: 0, over: false, round: o.round ?? 1, tools: { ...NO_TOOLS, ...o.tools }, cap: o.cap ?? TIMES.cap,
    ...(plan && { plan }), ...(o.calm && { calm: true }), ...(easy && { easy }), ...(o.declined?.length && { declined: o.declined }), orders: orders.filter(x => !o.declined?.includes(x.parent ?? x.id)), units: [], st, vsm: {}, qc: { pass: 0, rework: 0, scrap: 0 }, nextUnit: 1, relSeq: 0, lastFeed: -99,
    m: { wipT: 0, shipped: 0, late: 0, revenue: 0, penalty: 0, material: 0, machine: 0, rework: 0, fluid: 0, leadSum: 0, vaSum: 0, released: 0, reworked: 0, scrapped: 0, wasted: 0, wastedRuns: 0, joined: 0, jidoka: 0, changes: 0, moveT: 0, dist: 0, finds: {}, meas: [], scrapBy: {} },
    events: [], seq: 0,
  };
}

const ev = (s: Sim, kind: string, text: string, st?: StationId, unit?: number) => { s.events.push({ t: s.t, kind, text, st, unit }); s.seq++; if (s.events.length > 30) s.events.shift(); };
export const price = (o: Order) => Math.round(PARTS[o.part].price * (o.rush ? 1 + LEDGER.premium : 1));
export const unitOf = (s: Sim, id: number | null) => s.units.find(u => u.id === id);
export const load = (s: Sim, id: StationId) => s.st[id].q.length + (s.st[id].cur !== null ? 1 : 0) + s.units.filter(u => u.loc === 'move' && u.to === id).length;
/** True if a part will reach this bay without the player's hands on an earlier one. */
const reaches = (s: Sim, id: StationId, part = (_: Unit) => true) => s.units.some(u => {
  const r = routeOf(u), k = r.indexOf(id);
  if (k < 0 || u.to === 'dock' || !part(u)) return false;
  return k === u.step || (k > u.step && r.slice(u.step, k).every(x => s.st[x].mode === 'auto'));
});
export const onItsWay = (s: Sim, id: StationId) => (id === 'asm' ? reaches(s, id, u => !u.kit) || PARTS.gearbox.kit!.every(p => reaches(s, id, u => u.part === p)) : reaches(s, id));
/** Kanban cap of a bay. Assembly has a slot for each kind of kit part, so one kind can't crowd out the other. */
export const capOf = (s: Sim, id: StationId) => s.cap * (id === 'asm' ? 2 : 1);
const canEnter = (s: Sim, id: StationId, n = 1, part?: PartId) => !s.tools.kanban || (id === 'asm' ? s.units.filter(u => u.part === part && u.to === 'asm' && (u.loc === 'move' || u.loc === 'queue')).length : load(s, id)) + n <= s.cap;
/** Parts that travel together. One-piece flow sends each part on as soon as it is done. */
export const lotSize = (s: Sim) => (s.tools.flow ? 1 : s.tools.kanban ? Math.min(TIMES.pallet, s.cap) : TIMES.pallet);
/** A rush order counts only once the player accepts it, so the total never drops. */
export const counts = (o: Order) => !o.rush || o.rel !== null;
export const demand = (s: Sim) => s.orders.reduce((n, o) => n + (o.parent || !counts(o) ? 0 : o.qty), 0);
/** True if accepted orders still have work for this bay, now or later in the shift. */
export const moreFor = (s: Sim, id: StationId) => s.orders.some(o => counts(o) && o.toRelease > 0 && routeOf({ part: o.part, kit: !!o.parent }).includes(id)) || s.units.some(u => u.to !== 'dock' && routeOf(u).indexOf(id) >= u.step);
export const takt = (s: Sim) => s.T / demand(s);
export const cycleOf = (s: Sim, id: StationId, u: Unit) => cycleFor(id, s.st[id].mode, u.part) + (id === 'lathe' && u.flash ? 4 : 0);
/** Changeovers grow with the part being set up: 0.5 of the usual time for a bushing, 2.25 for a complex part. */
export const setupFor = (mode: Mode, p: PartId) => (mode === 'auto' ? TIMES.setupAuto : TIMES.setupHands) * Math.max(0.3, 1 + (timeOf(p) - 1) * 1.25);
export const setupOf = (s: Sim, mode: Mode, p: PartId) => setupFor(mode, p) * (s.tools.smed ? TIMES.smed : 1) * (s.easy ? EASY.setup : 1);

/** Orders the player still has to release. Planned ones release themselves. */
export function release(s: Sim, id: number) {
  const o = s.orders.find(o => o.id === id);
  if (!o || o.parent || o.rel !== null || o.arr > s.t) return;
  o.rel = ++s.relSeq; for (const k of s.orders) if (k.parent === id) k.rel = o.rel;
}
/** Turn down a rush order that has not started. It leaves the shift, so it can't count as late. */
export function decline(s: Sim, id: number) {
  const o = s.orders.find(o => o.id === id);
  if (!o || o.parent || !o.rush || o.rel !== null || o.arr > s.t) return;
  s.declined = [...(s.declined ?? []), id]; s.orders = s.orders.filter(x => x.id !== id && x.parent !== id);
}
export function dress(s: Sim) { s.st.lathe.wantDress = true; }

function feed(s: Sim) {
  const waiting = () => s.orders.filter(o => o.rel !== null && o.toRelease > 0 && !PARTS[o.part].kit), first = (o: Order) => routeOf({ part: o.part, kit: !!o.parent })[0];
  const launch = (o: Order) => {
    const to = first(o);
    if (!canEnter(s, to, 1, o.part)) return false;
    const idx = o.made++; o.toRelease--;
    const u: Unit = { id: s.nextUnit++, order: o.id, idx, part: o.part, kit: !!o.parent, step: 0, loc: 'move', from: 'raw', to, rem: 0, tot: 1, born: s.t, defect: null, found: false, reworked: false, stockBad: !s.calm && roll(s.seed, o.id, idx, 99) < TIMES.stock * riskOf(o.part) * (s.easy ? EASY.defects : 1), flash: false, dia: 0, ra: 0, pos: 0, va: 0, hist: [], w: [], k: [] };
    send(s, u, 'raw', to); s.units.push(u); s.lastFeed = s.t;
    s.m.material += PARTS[o.part].material; s.m.released++;
    return true;
  };
  if (s.tools.heijunka) {
    // Level the mix and the pace: one part at a time, taking orders in turn, a little faster than takt.
    // A bay about to run dry gets its next part early.
    const paced = s.t - s.lastFeed >= (s.T / s.orders.reduce((n, o) => n + (PARTS[o.part].kit ? 0 : o.qty), 0)) * 0.45;
    for (const o of waiting().filter(o => paced || load(s, first(o)) === 0).sort((a, b) => a.made / a.qty - b.made / b.qty || a.due - b.due)) if (launch(o)) return;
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
  s.m.scrapped++; s.m.scrapBy[u.part] = (s.m.scrapBy[u.part] ?? 0) + 1;
  s.orders.find(o => o.id === u.order)!.toRelease++; // the customer still needs a good one
  if (u.comps) for (const k of s.orders) if (k.parent === u.order) { k.toRelease++; k.good--; } // and so do its kit parts
  s.units.splice(s.units.indexOf(u), 1);
  ev(s, 'scrap', `${d ? d.name : 'Good part'} scrapped${after.length ? `. ${after.length} later ${after.length > 1 ? 'runs' : 'run'} wasted` : ''}`, at, u.id);
}
function rework(s: Sim, u: Unit, at: StationId) {
  if (u.reworked || !u.defect) return scrap(s, u, at);
  const back = DEFECTS[u.defect].at;
  ev(s, 'rework', `${DEFECTS[u.defect].name}: back to ${STATIONS[back].name}`, at, u.id);
  u.reworked = true; u.step = routeOf(u).indexOf(back); u.found = false; s.m.reworked++;
  send(s, u, at, back);
}

/** One size reading, from QC or from a bay that caught its own defect. `v` is the error as a share of the limit, so 1 sits exactly on it. */
export interface Measure { part: PartId; kind: 'dia' | 'pos'; v: number }

/** What an automatic cycle produces. Hands-on results come from the workbench instead. */
function autoResult(s: Sim, id: StationId, u: Unit): Partial<Unit> {
  const m = s.st[id], n = IDS.indexOf(id) + (u.reworked ? 10 : 0);
  const first = routeOf(u)[0] === id && !u.comps;
  const p = STATIONS[id].fail * riskOf(u.part) * (s.tools.poka ? TIMES.poka : 1) * (s.easy ? EASY.defects : 1) + (id === 'lathe' && m.wear > 60 ? 0.35 : 0) + (first && u.stockBad && !u.reworked ? 1 : 0);
  let bad = !s.calm && roll(s.seed, u.order, u.idx, n) < p;
  // Easy caps bad luck, so a run of hidden defects cannot sink a shift. A worn tool still cuts bad parts.
  if (bad && s.easy && !(id === 'lathe' && m.wear > 60)) { const n = s.m.unlucky ?? 0; if (n >= EASY.unlucky) bad = false; else s.m.unlucky = n + 1; }
  const kind = roll(s.seed, u.order, u.idx, n + 40);
  const part = PARTS[u.part];
  if (id === 'lathe') {
    // As the tool wears it cuts less, so good parts drift larger well before they fail.
    const tol = part.tol!, j = roll(s.seed, u.order, u.idx, n + 60);
    if (!bad) return { defect: u.defect, dia: 50 + (j * 0.6 - 0.5 + m.wear * 0.006) * tol, ra: part.ra! * (0.8 + j * 0.15) };
    if (m.wear > 60 && kind < 0.5) return { defect: u.defect ?? 'rough', dia: 50 + (j - 0.5) * tol, ra: part.ra! * 1.6 };
    return kind < 0.7 ? { defect: u.defect ?? 'oversize', dia: 50 + tol * (1.3 + j), ra: part.ra! * 0.9 } : { defect: u.defect ?? 'undersize', dia: 50 - tol * (1.3 + j), ra: part.ra! * 0.9 };
  }
  if (id === 'mill') {
    const pos = 0.01 + roll(s.seed, u.order, u.idx, n + 60) * 0.06;
    if (!bad) return { pos, ra: 2.2 };
    return kind < 0.5 ? { defect: u.defect ?? 'offset', pos: 0.13 + pos, ra: 2.2 } : { defect: u.defect ?? 'chatter', pos, ra: 5.2 };
  }
  if (!bad) return { flash: id === 'forge' ? kind < 0.2 : u.flash };
  return { defect: u.defect ?? (id === 'cast' ? 'porosity' : id === 'forge' ? 'crack' : id === 'asm' ? 'misfit' : 'fusion') };
}

export const trueVerdict = (u: Unit): Verdict => (!u.defect ? 'pass' : DEFECTS[u.defect].fix === 'scrap' || u.reworked || (u.comps && DEFECTS[u.defect].at !== 'asm') ? 'scrap' : 'rework');

/** Record a part's readings. A gearbox has none of its own, so the parts inside it are read instead. */
function measure(s: Sim, u: Unit) {
  for (const c of u.comps ?? [u]) {
    if (c.dia > 0) s.m.meas.push({ part: c.part, kind: 'dia', v: (c.dia - 50) / PARTS[c.part].tol! });
    if (c.pos > 0) s.m.meas.push({ part: c.part, kind: 'pos', v: c.pos / POS_TOL });
  }
}

function complete(s: Sim, id: StationId) {
  const m = s.st[id], u = unitOf(s, m.cur)!;
  if (id === 'qc') {
    // Inspection is automatic and always right. It finds defects, it does not prevent them.
    const v = trueVerdict(u); s.qc[v]++;
    measure(s, u);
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
      if (id === 'lathe' || id === 'mill') measure(s, u);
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
    const next = routeOf(u)[u.step + 1];
    if (!canEnter(s, next, pallet.length, u.part)) { stuck = true; continue; }
    for (const x of pallet) { x.step++; send(s, x, id, next); m.out.splice(m.out.indexOf(x.id), 1); }
  }
  return stuck;
}

/** Player's choice of what a bay works on next. It beats the queue rule. */
export function doNext(s: Sim, id: StationId, unit: number) { const m = s.st[id], i = m.q.indexOf(unit); if (i < 0) return; m.q.unshift(...m.q.splice(i, 1)); m.pin = unit; }

/** The queue in the order the bay will take it. */
export function queueOf(s: Sim, id: StationId): number[] {
  const m = s.st[id], rule = m.rule ?? 'fifo'; if (rule === 'fifo' || id === 'asm' || m.q.length < 2) return m.q;
  const due = (u: Unit) => s.orders.find(o => o.id === u.order)!.due, other = (u: Unit) => (id !== 'qc' && u.part !== m.last ? 1 : 0);
  // A job is an order, so the shortest job is the one with the least work left at this bay.
  const left = (u: Unit) => { const o = s.orders.find(o => o.id === u.order)!; return +((o.qty - o.good) * cycleFor(id, 'auto', o.part)).toFixed(3); };
  const key = (u: Unit): number[] => [u.id === m.pin ? 0 : 1, u.reworked ? 0 : 1, ...(rule === 'edd' ? [due(u)] : rule === 'prio' ? [s.orders.find(o => o.id === u.order)!.rush ? 0 : 1, due(u)] : rule === 'short' ? [left(u), due(u)] : [other(u), due(u), Object.keys(PARTS).indexOf(u.part)])];
  return m.q.map(i => ({ i, k: key(unitOf(s, i)!) })).sort((a, b) => { for (let n = 0; n < a.k.length; n++) if (a.k[n] !== b.k[n]) return a.k[n] - b.k[n]; return 0; }).map(x => x.i);
}
function takeNext(s: Sim, id: StationId): Unit | null {
  const m = s.st[id]; if (!m.q.length) return null;
  const i = queueOf(s, id)[0]; m.q.splice(m.q.indexOf(i), 1); if (m.pin === i) m.pin = null;
  return unitOf(s, i)!;
}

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
  m.runs++; m.phase = 'run'; m.rem = m.total = cycleOf(s, id, u); m.ideal += cycleFor(id, 'auto', u.part);
  if (id === 'lathe' && !result) m.wear = Math.min(100, m.wear + TIMES.wear * (s.tools.tpm ? TIMES.tpm : 1));
}

/** Castings are A356 aluminium. Everything else is steel. */
/** Simple parts take a bay less time, complex ones more. */
export const timeOf = (p: PartId) => PARTS[p].time ?? 1;
/** How often a part goes wrong against a typical one. */
export const riskOf = (p: PartId) => PARTS[p].risk ?? 1;
export const cycleFor = (id: StationId, mode: Mode, p: PartId) => STATIONS[id][mode] * (id === 'qc' ? 1 : timeOf(p));
export const isAluminium = (p: PartId) => PARTS[p].route[0] === 'cast';

/** Next thing for Assembly: a returned product, or one of each kit part joined into a new one. */
function takeKit(s: Sim): Unit | null {
  const q = s.st.asm.q, back = q.find(i => !unitOf(s, i)!.kit);
  if (back) { q.splice(q.indexOf(back), 1); return unitOf(s, back)!; }
  const o = s.orders.filter(o => PARTS[o.part].kit && o.rel !== null && o.toRelease > 0).sort((a, b) => (s.st.asm.rule === 'prio' ? Number(b.rush) - Number(a.rush) : 0) || a.due - b.due)[0]; if (!o) return null;
  const ids = PARTS[o.part].kit!.map(p => q.find(i => unitOf(s, i)!.part === p)); if (ids.some(i => i === undefined)) return null;
  // A part with a hidden fault goes first, so everything built around it counts as wasted.
  const comps = ids.map(i => unitOf(s, i!)!).sort((a, b) => (a.defect ? 0 : 1) - (b.defect ? 0 : 1)), old = comps.reduce((a, b) => (b.born < a.born ? b : a));
  for (const c of comps) { q.splice(q.indexOf(c.id), 1); s.units.splice(s.units.indexOf(c), 1); s.orders.find(k => k.id === c.order)!.good++; }
  o.toRelease--; s.m.joined += comps.length - 1;
  const u: Unit = { ...comps[0], id: s.nextUnit++, order: o.id, idx: o.made++, part: o.part, kit: false, comps, step: 0, born: old.born, found: true, reworked: false, stockBad: false, flash: false, va: old.va, hist: comps.flatMap(c => c.hist), w: [], k: [] };
  s.units.push(u); return u;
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
    const u = id === 'asm' ? takeKit(s) : takeNext(s, id);
    if (!u) {
      m.starved += dt;
      if (id === 'asm' && s.orders.some(o => PARTS[o.part].kit && o.rel !== null && o.toRelease > 0)) {
        const has = (p: PartId) => m.q.some(i => unitOf(s, i)!.part === p), k = has('housing') ? 'shaft' : has('shaft') ? 'housing' : 'both';
        (s.m.short ??= { housing: 0, shaft: 0, both: 0 })[k] += dt;
      }
      return;
    }
    m.cur = u.id; u.loc = 'at';
    if (id !== 'qc' && m.last !== u.part) { m.prev = m.last; m.phase = 'setup'; m.rem = m.total = setupOf(s, m.mode, u.part); s.m.changes++; }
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

/** The value streams a unit belongs to, how many steps came before its own, and the kit part it came from. */
function streamsOf(s: Sim, u: Unit): [Stream, number, Unit | null][] {
  const get = (key: string, n: number) => (s.vsm[key] ??= { n: 0, lead: 0, va: 0, wait: Array(n + 1).fill(0), work: Array(n).fill(0), inv: Array(n + 1).fill(0) });
  if (u.kit) return [[get(`${u.part}+`, routeOf(u).length + 1), 0, null]];
  if (u.comps) return u.comps.map(c => { const l = routeOf(c).length; return [get(`${c.part}+`, l + 1), l - 1, c]; });
  return [[get(u.part, routeOf(u).length), 0, null]];
}

export function step(s: Sim, dt = 0.1) {
  if (s.over) return;
  const before = s.t; s.t = Math.min(s.T, s.t + dt);
  for (const o of s.orders) if (o.arr <= s.t && (o.arr > before || before === 0) && !o.parent) ev(s, o.rush ? 'rush' : 'order', `${o.rush ? 'Rush order' : 'New order'}: ${o.qty} × ${PARTS[o.part].name}`);
  if (CONTRACTS[s.contract].breakdown && !s.tools.tpm && !s.calm && !s.easy) { const at = s.T * 0.45; if (before < at && s.t >= at) { s.st.lathe.downLeft = TIMES.down; ev(s, 'jam', `Lathe breakdown, ${TIMES.down} s to repair`, 'lathe'); } }
  if (s.plan) for (const o of s.orders) if (!o.rush && o.rel === null) release(s, o.id);
  feed(s);
  // Time each part spends waiting before, and being worked on at, every step of its route.
  for (const u of s.units) {
    const working = u.loc === 'at' && s.st[routeOf(u)[u.step]].phase === 'run', i = u.loc === 'out' || u.to === 'dock' ? u.step + 1 : u.step;
    if (working) u.k[u.step] = (u.k[u.step] ?? 0) + dt; else { u.w[i] = (u.w[i] ?? 0) + dt; for (const [v, skip] of streamsOf(s, u)) v.inv[skip + i] += dt; }
  }
  for (const u of [...s.units]) if (u.loc === 'move') {
    u.rem -= dt; s.m.moveT += dt; if (u.rem > 0) continue;
    if (u.to !== 'dock') { u.loc = 'queue'; const q = s.st[u.to as StationId].q; if (u.reworked && u.to !== 'qc') q.unshift(u.id); else q.push(u.id); continue; }
    s.units.splice(s.units.indexOf(u), 1);
    const o = s.orders.find(o => o.id === u.order)!;
    o.good++; if (o.good >= o.qty) o.done = s.t; s.m.shipped++; s.m.revenue += price(o); s.m.leadSum += s.t - u.born; s.m.vaSum += u.va;
for (const [v, skip, c] of streamsOf(s, u)) {
      v.n++; v.lead += s.t - (c ?? u).born; v.va += c ? c.va + u.k.slice(0, 1).reduce((a, b) => a + b, 0) : u.va;
      if (c) { c.w.forEach((x, i) => { v.wait[i] += x ?? 0; }); c.k.forEach((x, i) => { v.work[i] += x ?? 0; }); }
      u.w.forEach((x, i) => { v.wait[skip + i] += x ?? 0; }); u.k.forEach((x, i) => { v.work[skip + i] += x ?? 0; });
    }
    const late = s.t > o.due; if (late) { o.late++; s.m.late++; s.m.penalty += price(o) * LEDGER.late * (s.easy ? EASY.late : 1); }
    ev(s, late ? 'late' : 'ship', `${PARTS[u.part].name} shipped${late ? ' late' : ''}`, undefined, u.id);
  }
  for (const id of ['qc', 'asm', 'weld', 'mill', 'lathe', 'forge', 'cast'] as StationId[]) if (CONTRACTS[s.contract].bays.includes(id)) runStation(s, id, dt);
  s.m.wipT += s.units.length * dt;
  if (s.t >= s.T) s.over = true;
}

export interface Report {
  ledger: [string, number][]; profit: number; lead: number | null; avgWip: number; th: number; little: number | null; pce: number | null; onTime: number; rty: number; takt: number;
  stations: { id: StationId; fpy: number; oee: number; loaded: number; avail: number; perf: number; loss: [string, number]; va: number; setup: number; rework: number; per: number; avgQ: number; maxQ: number; queue: number; work: number; pallet: number; util: number }[];
  bottleneck: StationId; why: Record<ToolId, string>; dist: number; move: number; stars: boolean[]; shipped: number; late: number; scrapped: number; demand: number;
}
export function report(s: Sim): Report {
  const m = s.m, t = Math.max(s.t, 0.1), avgWip = m.wipT / t, th = m.shipped / t, lead = m.shipped ? m.leadSum / m.shipped : null, need = demand(s), tk = takt(s);
  const holding = avgWip * LEDGER.holding * (CONTRACTS[s.contract].book ? WEEK_HOLD : 1) * (t / 60);
  const ledger: [string, number][] = [['Gross revenue', m.revenue], ['Late penalty', -m.penalty], ['Raw material', -m.material], ['Machine time', -m.machine], ['Rework', -m.rework], ['WIP holding', -holding], ['Coolant and gas', -m.fluid]];
  const bays = CONTRACTS[s.contract].bays;
  const stations = bays.map(id => {
    const x = s.st[id], busy = x.va + x.rework, n = s.orders.reduce((k, o) => k + (counts(o) && !(id === 'asm' && o.parent) && routeOf({ part: o.part, kit: !!o.parent }).includes(id) ? o.qty : 0), 0);
    const fpy = x.entered ? 1 - x.bad / x.entered : 1;
    // Shops plan OEE around the time a machine has work. Time with nothing to do is loading, not OEE.
    const planned = Math.max(0.1, t - x.starved), avail = Math.min(1, busy / planned), perf = busy ? Math.min(1, x.ideal / busy) : 0;
    // Where the rest of the shift went, largest first.
    const loss = ([['Changeovers', x.setup], ['Repairs and tool changes', x.down], ['Next bay full', x.blocked], ['Waiting for you', x.wait], ['Slower than automatic', busy * (1 - perf)], ['Defects', busy * perf * (1 - fpy)]] as [string, number][]).map(([k, v]): [string, number] => [k, v / planned]).sort((a, b) => b[1] - a[1])[0];
    return { id, loaded: planned / t, avail, perf, loss, fpy, oee: avail * perf * fpy, va: x.va, setup: x.setup, rework: x.rework, per: (busy + x.setup) / Math.max(1, n), avgQ: x.qT / t, maxQ: x.maxQ, queue: x.qT / Math.max(1, x.runs), work: busy / Math.max(1, x.runs), pallet: x.outT / Math.max(1, x.runs), util: (busy + x.setup + x.down) / t };
  });
  // The bay that needed the most time per ordered part, which is the bar the debrief draws longest.
  const bottleneck = stations.reduce((a, b) => (b.per > a.per ? b : a)).id;
  const rty = stations.reduce((p, x) => p * x.fpy, 1);
  const judged = s.orders.filter(o => !o.parent && counts(o)).reduce((n, o) => n + (s.over || o.due < s.t ? o.qty : o.good), 0);
  const onTime = judged ? (m.shipped - m.late) / judged : 0;
  const profit = ledger.reduce((n, [, v]) => n + v, 0);
  // Rank the tools by how much each one's loss actually cost in this shift.
  const total = (k: 'down' | 'outT' | 'setup') => bays.reduce((n, id) => n + s.st[id][k], 0), peak = Math.max(...stations.map(x => x.maxQ));
  const loss: [ToolId, string][] = [
    ['jidoka', `Hidden defects wasted ${m.wastedRuns} later machine ${m.wastedRuns === 1 ? 'run' : 'runs'} ($${Math.round(m.wasted)}). Jidoka stops them where they start.`],
    ['flow', `Finished parts sat ${Math.round(total('outT') / Math.max(1, m.shipped))} s each waiting for their pallet to fill. One-piece flow sends each part straight on.`],
    ['smed', `Changeovers took ${Math.round(total('setup'))} s of machine time. SMED moves most of that work outside the stop.`],
    ['poka', `${m.scrapped + m.reworked} ${m.scrapped + m.reworked === 1 ? 'part was' : 'parts were'} scrapped or reworked. Poka-yoke fixtures stop the usual mistakes.`],
    ['kanban', `Queues peaked at ${peak} parts. A Kanban cap keeps that work off the floor.`],
    ['cell', `Parts travelled ${Math.round(m.dist)} m. A cell puts the bays in route order.`],
    ['tpm', `Bays stood ${Math.round(total('down'))} s for repairs and tool changes. TPM prevents most of it.`],
    ['heijunka', 'With quick changeovers in place, levelling the mix keeps every order moving.'],
  ];
  const why = Object.fromEntries(loss.map(x => [x[0], x[1]])) as Record<ToolId, string>;
  const target = goalOf(s.contract, s.T, s.easy);
  return { ledger, profit, lead, avgWip, th, little: th ? avgWip / th : null, pce: lead ? m.vaSum / m.shipped / lead : null, onTime, rty, takt: tk, stations, bottleneck, why, dist: m.dist, move: m.moveT / Math.max(1, m.released), stars: [profit >= target, onTime >= 0.7, rty >= 0.8], shipped: m.shipped, late: m.late, scrapped: m.scrapped, demand: need };
}

/** Run a whole shift on Auto-Run: release everything as it comes and change the tool in time. */
function replay(o: Parameters<typeof createSim>[0]) {
  const r = createSim(o); while (!r.over) { for (const x of r.orders) if (x.rel === null) release(r, x.id); if (r.st.lathe.wear > 58) dress(r); step(r); } return r;
}
const rulesOf = (s: Sim) => Object.fromEntries(IDS.map(i => [i, s.st[i].rule ?? 'fifo'])) as Record<StationId, Rule>;
/** The shop's rule, or null if bays differ. */
export const ruleOf = (s: Sim): Rule | null => { const a = CONTRACTS[s.contract].bays.filter(b => b !== 'qc' && b !== 'asm').map(b => s.st[b].rule ?? 'fifo'); return a.every(x => x === a[0]) ? a[0] : null; };

/** Replay the same orders and luck on Auto-Run, adding one tool at a time, and rank the tools by profit gained. */
export function rankTools(s: Sim): { tool: ToolId; gain: number }[] {
  const play = (tools: Tools) => report(replay({ contract: s.contract, T: s.T, seed: s.seed, tools, cap: s.cap, rules: rulesOf(s), plan: s.plan, declined: s.declined, easy: s.easy })).profit, base = play(s.tools);
  return (Object.keys(NO_TOOLS) as ToolId[]).filter(k => !s.tools[k]).map(tool => ({ tool, gain: Math.round(play({ ...s.tools, [tool]: true }) - base) })).filter(x => x.gain > 10).sort((a, b) => b.gain - a.gain);
}
/** The same shift on Auto-Run under each queue rule. */
export const compareRules = (s: Sim) => RULES.map(rule => { const x = replay({ contract: s.contract, T: s.T, seed: s.seed, tools: s.tools, cap: s.cap, rules: rule, plan: s.plan, declined: s.declined, easy: s.easy }), r = report(x); return { rule, profit: Math.round(r.profit), onTime: r.onTime, lead: r.lead, changes: x.m.changes }; });

/* ---------- The weekly plan ---------- */
/** Share of each day a bay needs for the orders that start that day, on Auto-Run, with one changeover per order. */
export function dayLoad(contract: number, plan: Plan, tools: Tools = NO_TOOLS): Record<StationId, number[]> {
  const out = Object.fromEntries(IDS.map(i => [i, DAYS.map(() => 0)])) as Record<StationId, number[]>;
  CONTRACTS[contract].book!.forEach((j, i) => { const d = plan[i]; if (j.rush || d === null || d === undefined) return; for (const b of PARTS[j.part].route) out[b][d] += (j.qty * cycleFor(b, 'auto', j.part) + (b === 'qc' ? 0 : setupFor('auto', j.part) * (tools.smed ? TIMES.smed : 1))) / DAY; });
  return out;
}
/** Work in due-date order and give each order the first day with room to spare, or else the least loaded day before it is due. */
export function suggestPlan(contract: number, tools: Tools = NO_TOOLS): Plan {
  const book = CONTRACTS[contract].book!, plan: Plan = book.map(() => null), room = 0.85;
  const peak = (i: number, d: number) => { const l = dayLoad(contract, plan.map((x, k) => (k === i ? d : x)), tools); return Math.max(...PARTS[book[i].part].route.map(b => l[b][d])); };
  for (const i of book.map((_, i) => i).filter(i => !book[i].rush).sort((a, b) => Number(!!book[a].flex) - Number(!!book[b].flex) || book[a].due - book[b].due)) {
    const days = DAYS.map((_, d) => d).slice(0, Math.max(1, book[i].due - 1)), fit = days.find(d => peak(i, d) <= room);
    plan[i] = fit ?? (book[i].flex ? null : days.reduce((a, b) => (peak(i, b) < peak(i, a) - 1e-9 ? b : a)));
  }
  return plan;
}
/** When each order would finish if nothing went wrong: no defects, no breakdown and no rush order. Seconds by order id. */
export const forecast = (contract: number, plan: Plan, tools: Tools = NO_TOOLS, cap = TIMES.cap, rule: Rule | Partial<Record<StationId, Rule>> = 'fifo'): Record<number, number | undefined> => Object.fromEntries(replay({ contract, plan, tools, cap, rules: rule, calm: true }).orders.map(o => [o.id, o.done]));
export const dayOf = (t: number) => Math.min(DAYS.length - 1, Math.max(0, Math.ceil(t / DAY - 1e-6) - 1));

/* ---------- The player's own route ---------- */
export type Work = 'simple' | 'medium' | 'complex';
export const WORK: Record<Work, number> = { simple: 0.6, medium: 1, complex: 2 };
export type Demand = 'low' | 'normal' | 'high';
export interface Custom { name: string; route: StationId[]; demand: Demand; work?: Work }
export const CUSTOM_BAYS: StationId[] = ['cast', 'forge', 'lathe', 'mill', 'weld'];
export const DEFAULT_CUSTOM: Custom = { name: 'My Part', route: ['forge', 'lathe', 'mill'], demand: 'normal' };
const START: StationId[] = ['cast', 'forge'], WORTH: Partial<Record<StationId, number>> = { cast: 96, forge: 52, lathe: 64, mill: 78, weld: 66 };
/** Add a bay to a route. Casting and forging shape raw stock, so they go first and replace each other. */
export const addBay = (route: StationId[], id: StationId) => (route.includes(id) ? route : START.includes(id) ? [id, ...route.filter(x => !START.includes(x))] : [...route, id]);
/** Turn the player's route into a part and a contract. Price, demand, due times and target all follow from the route. */
let own: Custom = DEFAULT_CUSTOM;
let easyGoals: (number | undefined)[] = [];
export function setCustom(c: Custom) {
  own = c;
  const route = [...c.route, 'qc'] as StationId[], n = c.route.length, time = WORK[c.work ?? 'medium'], slow = Math.max(...c.route.map(x => STATIONS[x].auto)) * time;
  PARTS.custom = { name: c.name.trim() || 'My Part', route, price: Math.round((22 + c.route.reduce((a, x) => a + WORTH[x]!, 0)) * (1 + 0.05 * (n - 1)) * (0.4 + 0.6 * time)), material: 14 + (route[0] === 'cast' ? 34 : route[0] === 'forge' ? 14 : 4), grade: 'IT9', tol: 0.031, ra: 1.6, time };
  // Longer routes get a lighter load in smaller orders, because the first part takes longer to come out.
  const total = Math.max(5, Math.round((180 * { low: 0.55, normal: 0.68, high: 0.8 }[c.demand] * (1 - 0.09 * (n - 1))) / slow)), size = n > 2 ? 2 : n > 1 ? 3 : 4, count = Math.max(n > 2 ? 4 : 3, Math.ceil(total / size));
  const orders = Array.from({ length: count }, (_, i): [PartId, number, number, number] => { const a = (i / (count - 1)) * (0.56 - 0.07 * n); return ['custom', Math.floor(total / count) + (i < total % count ? 1 : 0), a, Math.min(1 - a, 0.36 + 0.09 * n)]; });
  const k: Contract = CONTRACTS[CUSTOM] = { name: PARTS.custom.name, bays: route, stars: 0, blurb: '', hands: c.route[0], target: 0, breakdown: route.includes('lathe') && n > 1, orders };
  // Aim a little under what four good lean tools earn on Auto-Run, like the built-in contracts.
  easyGoals[CUSTOM] = undefined;
  k.target = Math.max(100, Math.round(goodShift(CUSTOM) * 0.078) * 10);
}
/** What four good lean tools earn on Auto-Run, over three shifts. */
const goodShift = (contract: number) => [15, 16, 17].reduce((n, seed) => n + report(replay({ contract, seed, tools: { flow: true, jidoka: true, smed: true, poka: true } })).profit, 0) / 3;

/* ---------- Settings: every number a player can change, with its default ---------- */
export interface Field { key: string; label: string; unit: string; min: number; max: number; step: number; def: number; get: () => number; set: (v: number) => void }
export const FIELDS: Record<string, Field> = {};
const field = (key: string, label: string, unit: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void) => { const g = () => +get().toFixed(4); FIELDS[key] = { key, label, unit, min, max, step, def: g(), get: g, set }; };
const prop = <K extends string>(key: string, label: string, unit: string, min: number, max: number, step: number, o: Record<K, number>, k: K, scale = 1) => field(key, label, unit, min, max, step, () => o[k] * scale, v => { o[k] = v / scale; });
for (const id of IDS) {
  const x = STATIONS[id];
  if (id === 'qc') field('qc.auto', 'QC inspection time', 's', 1, 60, 1, () => x.auto, v => { x.auto = x.hands = v; });
  else { prop(`${id}.auto`, `${x.name} automatic cycle`, 's', 2, 60, 1, x, 'auto'); prop(`${id}.hands`, `${x.name} hands-on cycle`, 's', 2, 60, 1, x, 'hands'); prop(`${id}.fail`, `${x.name} defect rate`, '%', 0, 50, 1, x, 'fail', 100); }
  prop(`${id}.rate`, `${x.name} running cost`, '$/s', 0, 20, 0.1, x, 'rate');
}
prop('setup.auto', 'Changeover, automatic', 's', 0, 60, 1, TIMES, 'setupAuto');
prop('setup.hands', 'Changeover by hand', 's', 0, 60, 1, TIMES, 'setupHands');
field('smed', 'SMED cuts changeovers by', '%', 0, 95, 5, () => 100 - TIMES.smed * 100, v => { TIMES.smed = 1 - v / 100; });
field('poka', 'Poka-yoke cuts defects by', '%', 0, 100, 5, () => 100 - TIMES.poka * 100, v => { TIMES.poka = 1 - v / 100; });
field('tpm', 'TPM cuts tool wear by', '%', 0, 100, 5, () => 100 - TIMES.tpm * 100, v => { TIMES.tpm = 1 - v / 100; });
prop('stock', 'Bad raw stock', '%', 0, 30, 1, TIMES, 'stock', 100);
prop('down', 'Lathe breakdown', 's', 0, 60, 1, TIMES, 'down');
prop('wear', 'Lathe tool wear per part', '%', 0, 30, 1, TIMES, 'wear');
prop('dress', 'Fitting a new tool', 's', 1, 30, 1, TIMES, 'dress');
prop('pallet', 'Pallet size without one-piece flow', 'parts', 1, 6, 1, TIMES, 'pallet');
prop('cap', 'Starting Kanban cap per bay', 'parts', 1, 4, 1, TIMES, 'cap');
prop('late', 'Late penalty, share of price', '%', 0, 100, 5, LEDGER, 'late', 100);
prop('premium', 'Extra price for rush orders', '%', 0, 200, 5, LEDGER, 'premium', 100);
prop('holding', 'Holding cost per waiting part', '$/min', 0, 50, 0.5, LEDGER, 'holding');
prop('fluid', 'Coolant and gas', '$/s', 0, 5, 0.05, LEDGER, 'fluid');
for (const id of (Object.keys(PARTS) as PartId[]).filter(p => p !== 'custom')) { const x = PARTS[id]; prop(`${id}.price`, `${x.name} price`, '$', 1, 5000, 5, x, 'price'); prop(`${id}.time`, `${x.name} time factor`, '×', 0.2, 5, 0.1, x as { time: number }, 'time'); x.risk = 1; prop(`${id}.risk`, x.name, '×', 0, 5, 0.1, x as { risk: number }, 'risk'); if (!x.kit) prop(`${id}.material`, `${x.name} material`, '$', 0, 2000, 1, x, 'material'); }
/** Window limits: key, name, unit, lowest and highest allowed, step, and the narrowest window a person can hit. */
const LIMITS: [keyof typeof WIN, string, string, number, number, number, number][] = [['forge', 'Forging strike', '°C', 900, 1350, 10, 60], ['cast', 'Casting pour', '°C', 630, 850, 5, 60], ['weld', 'Steel welding speed', 'IPM', 5, 28, 1, 3], ['weldAl', 'Aluminium welding speed', 'IPM', 12, 40, 1, 4], ['mill', 'Milling chip load', 'mm', 0.03, 0.19, 0.01, 0.03], ['asm', 'Bearing press', 'kN', 5, 28, 1, 3]];
for (const [id, label, unit, min, max, st, gap] of LIMITS) {
  prop(`${id}.lo`, `${label}, lowest`, unit, min, +(max - gap).toFixed(2), st, WIN[id] as unknown as Record<string, number>, '0');
  prop(`${id}.hi`, `${label}, highest`, unit, +(min + gap).toFixed(2), max, st, WIN[id] as unknown as Record<string, number>, '1');
}
export type Config = Record<string, number>;
// Simple parts at that shop scrap under 1%, so harder ones carry the average. The split is an estimate.
const RISK: Config = { 'bushing.risk': 0.1, 'plate.risk': 0.1, 'bracket.risk': 1, 'shaft.risk': 1.2, 'flange.risk': 1.3, 'housing.risk': 1.3, 'valve.risk': 1.7 };
/** About 5% scrap, as reported by one mid-sized job shop in India. */
export const REAL_SHOP: Config = { 'cast.fail': 1, 'forge.fail': 1, 'lathe.fail': 1, 'mill.fail': 1, 'weld.fail': 1, 'asm.fail': 1, ...RISK };
/** Fitted to published figures: scrap of 2 to 3% in machining and 7% in casting, long changeovers, and OEE near 60%. */
export const GLOBAL: Config = { 'cast.fail': 10, 'forge.fail': 4, 'lathe.fail': 2, 'mill.fail': 2, 'weld.fail': 2, 'asm.fail': 2, stock: 3, 'setup.auto': 24, 'setup.hands': 12, premium: 30 };
const preset = (name: string, note: string, set: Config) => ({
  name, note,
  on: (cfg: Config) => Object.keys({ ...GLOBAL, ...REAL_SHOP }).every(k => cfg[k] === set[k]),
  apply: (cfg: Config): Config => { const c = { ...cfg }; for (const k in { ...GLOBAL, ...REAL_SHOP }) delete c[k]; return { ...c, ...set }; },
});
export const PRESETS = [
  preset('Training', 'Defects are common, so one short shift has something to learn from. Stars count here.', {}),
  preset('Global estimate', 'Our best fit to published figures, mostly from the US and Europe: OEE near 60%, 2 to 3% scrap in machining, 6 to 7% with casting, and long changeovers.', GLOBAL),
  preset('Shop in India', 'One mid-sized job shop: about 5% of parts scrapped overall, under 1% on simple ones, and quick changeovers. Better run than the global estimate.', REAL_SHOP),
];
let base: number[] | null = null, targets: (number | undefined)[] = [], changed = false;
/** Values that differ from the defaults. The starting Kanban cap is the player's choice, so it doesn't count. */
export const isChanged = () => changed;
function apply(c: Config) {
  for (const f of Object.values(FIELDS)) { const v = c[f.key]; f.set(Number.isFinite(v) ? Math.min(f.max, Math.max(f.min, v)) : f.def); }
  for (const [id, , , , , , gap] of LIMITS) WIN[id][1] = Math.max(WIN[id][1], +(WIN[id][0] + gap).toFixed(2));
  changed = Object.values(FIELDS).some(f => f.key !== 'cap' && f.get() !== f.def);
}
/** Use these settings from now on. Anything not named goes back to its default. */
export function configure(c: Config) {
  apply(c);
  // Baselines come from the default numbers, once, and only when something differs.
  if (changed && !base) { apply({}); base = CONTRACTS.map((_, i) => (i === CUSTOM ? 0 : goodShift(i))); apply(c); }
  targets = []; easyGoals = []; setCustom(own);
}
/** Profit target for a shift of this length. */
export const goalOf = (i: number, T: number, easy = false) => (easy && !CONTRACTS[i].book ? easyGoal(i) : targetOf(i)) * (!CONTRACTS[i].book && T > 200 ? 2 : 1);
/** On Easy: 95% of a good shift with the lean tools in, so round 1 usually falls short and a good tool closes the gap. Starters stay winnable in round 1. */
function easyGoal(i: number): number {
  if (easyGoals[i] === undefined) {
    easyGoals[i] = 0;
    const tools = { flow: true, kanban: false, jidoka: true, smed: true, poka: true, tpm: true, cell: true, heijunka: true };
    const best = Math.max(...[15, 16, 17].map(seed => report(replay({ contract: i, seed, easy: true, tools })).profit)), goal = Math.max(50, Math.round(best * EASY.goal / 10) * 10);
    easyGoals[i] = CONTRACTS[i].stars === 1 ? Math.min(targetOf(i), goal) : goal;
  }
  return easyGoals[i]!;
}
/** Profit target of a contract. With changed settings it moves with what a good shift would now earn. */
export function targetOf(i: number): number {
  if (i === CUSTOM || !changed || !base) return CONTRACTS[i].target;
  // The trial shifts ask for this target too, so give them a placeholder while they run.
  if (targets[i] === undefined) { targets[i] = 0; targets[i] = Math.max(50, Math.round((CONTRACTS[i].target * goodShift(i)) / base[i] / 10) * 10); }
  return targets[i]!;
}
setCustom(DEFAULT_CUSTOM);
