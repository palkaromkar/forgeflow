import { CONTRACTS, LEDGER, PARTS, STATIONS, type Sim, type StationId } from './engine.ts';
import { MACHINES } from './machines.ts';

/** One tutorial popup. `at` names the element with that data-tour value, which stays lit while the rest dims. `scene` shows that machine at work. */
export interface Tip { at?: string; title: string; text?: string; scene?: StationId }
export interface Tour { key: string; tips: Tip[] }

/** The next popup this player has not seen, or null. Each one shows once. */
export function tourFor(sim: Sim, bench: StationId | null, seen: string[], starts: 'auto' | 'me'): Tour | null {
  const need = (k: string) => !seen.includes(k) && !seen.includes('all');
  if (sim.over) return null;
  // The how-to comes while the first part is being made: the bench stops and points at each move.
  if (bench) return bench !== 'qc' && need(`bench-${bench}`) ? { key: `bench-${bench}`, tips: [{ scene: bench, title: STATIONS[bench].name, text: `${MACHINES[bench].does} ${need(`made-${bench}`) ? 'On your first part, the game pauses and tells you what to press.' : ''}` }] } : null;
  const yours = CONTRACTS[sim.contract].bays.find(b => sim.st[b].mode === 'hands');
  if (need('start')) return { key: 'start', tips: [
    ...(yours ? [{ at: 'you', title: `You run the ${STATIONS[yours].name}`, text: 'When a part is ready for you, this turns solid blue with an arrow above it. Tap it to start. The other machines run by themselves.' }] : [{ title: 'The shop runs itself', text: 'You look after the orders. Tap any machine to see what it is doing, or to run it by hand.' }]),
    { at: 'tickets', title: 'Orders arrive here', text: `${sim.plan ? 'Planned orders start on their day.' : starts === 'me' ? 'Tap the blue button to start an order.' : 'Orders start by themselves.'} The clock on each card is the time left to ship it.` },
    { at: 'status', title: 'Your goal', text: 'Time left, parts shipped and profit. You buy metal first, so profit starts below zero.' },
  ] };
  if (CONTRACTS[sim.contract].bays.includes('asm') && need('kit')) return { key: 'kit', tips: [{ at: 'tickets', title: 'A gearbox is two parts', text: 'Its housing and its shaft are made separately, so the card has a row for each. Assembly joins one of each. If either is missing, it waits.' }] };
  const rush = sim.orders.find(o => o.rush && !o.parent && o.rel === null && o.arr <= sim.t);
  if (rush && need('rush')) return { key: 'rush', tips: [{ at: 'tickets', title: 'A rush order', text: `A customer wants ${rush.qty} × ${PARTS[rush.part].name} quickly and pays ${Math.round(LEDGER.premium * 100)}% more. It can delay your other orders. Accept it or decline it. Declining costs nothing but the sale.` }] };
  return null;
}
