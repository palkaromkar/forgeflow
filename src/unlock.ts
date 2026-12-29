// Which contracts are open. Stars from every contract count towards the next one, so a hard contract never blocks the way.
import { CONTRACT_ORDER } from './engine.ts';
import type { Save } from './save.ts';

type Progress = Pick<Save, 'best' | 'bestEasy' | 'opened' | 'gate'>;
/** The better of the Easy and Normal results, so changing the level never takes a contract away. */
export const starsOn = (s: Progress, i: number) => Math.max(s.best[i]?.stars ?? 0, s.bestEasy[i]?.stars ?? 0);
export const totalStars = (s: Progress) => CONTRACT_ORDER.reduce((n, i) => n + starsOn(s, i), 0);
/** The first two are always open. After that, each needs two more stars than the one before it. */
export const starsFor = (i: number) => Math.max(0, (CONTRACT_ORDER.indexOf(i) - 1) * 2);
/** Anything already played, opened by hand or outside the list (own route, weekly plan) stays open. */
export const isOpen = (s: Progress, i: number) => s.gate === 'all' || !CONTRACT_ORDER.includes(i) || i in s.best || i in s.bestEasy || s.opened.includes(i) || totalStars(s) >= starsFor(i);
