import { DEFAULT_CUSTOM, configure, setCustom, type Config, type Custom, type Mode, type Plan, type Rule, type Sim, type StationId, type Tools } from './engine.ts';

export type Clock = 'pause' | 'half' | 'live';
export interface Round { rule?: Rule | null; round: number; tools: Tools; cap: number; profit: number; lead: number | null; wip: number; onTime: number; rty: number; stars: boolean[] }
/** The round waiting for its weekly plan to be locked. */
export interface Next { tools: Tools; cap: number; round: number; rounds: Round[]; hands?: StationId | null; rule?: Rule | null }
export type Screen = 'home' | 'setup' | 'settings' | 'plan' | 'play' | 'debrief';
export interface Save { v: 1; best: Record<number, { profit: number; stars: number }>; contract: number; T: number; clock: Clock; muted: boolean; rounds: Round[]; modes: Partial<Record<StationId, Mode>>; screen: Screen; sim: Sim | null; custom: Custom; cfg: Config; rule: Rule; rules: Partial<Record<StationId, Rule>>; plan: Plan | null; next: Next | null; /** The bay to start by hand. 'best' takes the one each contract suggests. */ hand: StationId | 'best' | 'none'; /** Tutorial popups already seen, or 'all' if skipped. */ tips: string[]; /** Who starts orders. Rush orders always ask. */ starts: 'auto' | 'me'; /** Difficulty of new shifts, and the best Easy results. */ /** Contracts open with stars, or all at once. */ gate: 'stars' | 'all'; /** Contracts the player opened without the stars. */ opened: number[]; /** Contracts that opened but have not been played. */ news: number[]; level: 'easy' | 'normal'; bestEasy: Save['best']; /** Show measurements and drawings at the machines. */ detail: boolean; /** Machines with a queue rule of their own. The rest use `rule`. */ bayRules: Partial<Record<StationId, Rule>> }
export const KEY = 'forgeflow-v1';
export const fresh: Save = { v: 1, best: {}, contract: 0, T: 180, clock: 'pause', muted: false, rounds: [], modes: { lathe: 'hands', qc: 'auto', forge: 'auto', cast: 'auto', weld: 'auto' }, screen: 'home', sim: null, custom: DEFAULT_CUSTOM, cfg: {}, rule: 'fifo', rules: {}, plan: null, next: null, hand: 'best', tips: [], starts: 'auto', level: 'easy', bestEasy: {}, gate: 'stars', opened: [], news: [], detail: false, bayRules: {} };

/** Turn saved text back into a game. Anything unreadable starts fresh, and older saves keep their stars and settings. */
export function restore(text: string | null): Save {
  try {
    const s = JSON.parse(text ?? 'null'); if (s?.v !== 1) return { ...fresh };
    // A shift saved by an older version may lack totals that the screens now read, so only its results carry over.
    if (s.sim && !('asm' in (s.sim.st ?? {}) && s.sim.m?.meas && s.sim.m?.scrapBy)) Object.assign(s, { sim: null, rounds: [] });
    if (s.custom) setCustom(s.custom);
    if (s.cfg) configure(s.cfg);
    const all: Save = { ...fresh, ...s };
    // Every launch opens on the landing page. A shift that was still running can be resumed from the contract page.
    Object.assign(all, { screen: 'home', next: null, ...((!all.sim || all.sim.over) && { sim: null, rounds: [] }) });
    return all;
  } catch { return { ...fresh }; }
}

/** A copy for the player to keep. A shift in progress is left out. */
export const copyOf = (s: Save) => JSON.stringify({ ...s, screen: 'setup', sim: null, rounds: [], next: null });
/** Read such a copy. Null if it is not one, or if any part of it has the wrong shape, so a bad file can't break the game. */
export function readCopy(text: string): Save | null {
  let v: Record<string, unknown>; try { v = JSON.parse(text); } catch { return null; }
  if (typeof v !== 'object' || v === null || v.v !== 1 || !v.best) return null;
  const kind = (x: unknown) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x), out: Record<string, unknown> = { ...fresh };
  for (const [k, old] of Object.entries(fresh)) { if (!(k in v)) continue; if (kind(v[k]) !== kind(old) && !(k === 'plan' && kind(v[k]) === 'object') && !(k === 'hand')) return null; out[k] = v[k]; }
  return Object.assign(out, { screen: 'setup', sim: null, rounds: [], next: null }) as unknown as Save;
}
