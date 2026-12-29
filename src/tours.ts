import { CONTRACTS, LEDGER, PARTS, STATIONS, type Sim, type StationId } from './engine.ts';

/** One tutorial popup. `at` names the element with that data-tour value, which stays lit while the rest dims. */
export interface Tip { at?: string; title: string; text?: string; steps?: string[] }
export interface Tour { key: string; tips: Tip[] }

const BENCH: Record<Exclude<StationId, 'qc'>, Tip> = {
  lathe: { title: 'How the lathe works', steps: ['Rough cut: hold the button while the marker is in amber. Release in green, within limits.', 'Finish cut: the green zone moves on to the final size. Hold again, slower this time.', 'Release in green once more and the part is finished.'] },
  forge: { title: 'How forging works', steps: ['The billet heats up by itself. Watch the marker move right.', 'Tap "Press strike" while the marker is in the orange zone.', 'Too early closes the dies badly. Too late ruins the steel.'] },
  cast: { title: 'How casting works', steps: ['Wait until the melt cools into the pour range at the top.', 'Hold and release "Hold to tilt" to keep the marker in the orange band.', 'Stay steady until the mould is full.'] },
  mill: { title: 'How the VMC works', steps: ['Tap "Touch off" when the probe lines up with the green edge.', 'Tap "Start cycle".', 'Hold and release "Hold to raise feed" to keep the marker in the band.'] },
  weld: { title: 'How welding works', steps: ['Tap "Hold to speed up" to start the torch.', 'Hold and release to keep the marker in the purple band.', 'Stay in the band until the seam is closed.'] },
  asm: { title: 'How assembly works', steps: ['Hold "Hold to press". The bearing slides down onto the shaft.', 'Release when the marker is in the purple band, within limits.', 'Tap the four bolts. The blue one is next.'] },
};

/** The next popup this player has not seen, or null. Each one shows once. */
export function tourFor(sim: Sim, bench: StationId | null, seen: string[], starts: 'auto' | 'me'): Tour | null {
  const need = (k: string) => !seen.includes(k) && !seen.includes('all');
  if (sim.over) return null;
  if (bench) return bench !== 'qc' && need(`bench-${bench}`) ? { key: `bench-${bench}`, tips: [BENCH[bench]] } : null;
  const yours = CONTRACTS[sim.contract].bays.find(b => sim.st[b].mode === 'hands');
  if (need('start')) return { key: 'start', tips: [
    ...(yours ? [{ at: 'you', title: `You work at ${STATIONS[yours].name}`, text: 'This is your station. When a part is ready for you, it turns solid blue with an arrow above it. Tap it to start. The other machines run by themselves.' }] : [{ title: 'The shop runs itself', text: 'You look after the orders. Tap any machine to see what it is doing, or to run it by hand.' }]),
    { at: 'tickets', title: 'Orders arrive here', text: `${sim.plan ? 'Planned orders start on their day.' : starts === 'me' ? 'Tap the blue button to start an order.' : 'Orders start by themselves.'} Arrows show where parts go next. Tap a card to follow only that order. Greyed-out machines are not used in this contract.` },
    { at: 'status', title: 'Your goal', text: 'Ship the orders before they are due and end with a profit. Costs come first, so profit starts below zero.' },
  ] };
  if (CONTRACTS[sim.contract].bays.includes('asm') && need('kit')) return { key: 'kit', tips: [{ at: 'tickets', title: 'A gearbox is two parts', text: 'Its housing and its shaft are made on separate routes, so the card has a row for each. Assembly joins one housing and one shaft. If either is missing, it waits.' }] };
  const rush = sim.orders.find(o => o.rush && !o.parent && o.rel === null && o.arr <= sim.t);
  if (rush && need('rush')) return { key: 'rush', tips: [{ at: 'tickets', title: 'A rush order', text: `A customer wants ${rush.qty} × ${PARTS[rush.part].name} quickly and pays ${Math.round(LEDGER.premium * 100)}% more. It can delay your other orders. Accept it or decline it. Declining costs nothing but the sale.` }] };
  return null;
}
