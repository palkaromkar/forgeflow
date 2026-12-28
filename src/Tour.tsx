import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CONTRACTS, LEDGER, PARTS, type Sim, type StationId } from './engine.ts';

/** One tutorial popup. `at` names the element with that data-tour value, which stays lit while the rest dims. */
export interface Tip { at?: string; title: string; text?: string; steps?: string[] }
export interface Tour { key: string; tips: Tip[] }

const BENCH: Record<Exclude<StationId, 'qc'>, Tip> = {
  lathe: { title: 'How the lathe works', steps: ['Hold "Hold to cut" on Rough. The marker moves right as the bar gets thinner.', 'At the blue zone, switch to Fine and keep cutting.', 'Let go in the green zone, then tap Done.'] },
  forge: { title: 'How forging works', steps: ['The billet heats up by itself. Watch the marker move right.', 'Tap "Press strike" while the marker is in the orange zone.', 'Too early closes the dies badly. Too late ruins the steel.'] },
  cast: { title: 'How casting works', steps: ['Wait until the melt cools into the pour range at the top.', 'Hold and let go of "Hold to tilt" to keep the marker in the orange band.', 'Stay steady until the mould is full.'] },
  mill: { title: 'How the VMC works', steps: ['Tap "Touch off" when the probe lines up with the green edge.', 'Tap "Start cycle".', 'Hold and let go of "Hold to raise feed" to keep the marker in the band.'] },
  weld: { title: 'How welding works', steps: ['Tap "Hold to speed up" to start the torch.', 'Hold and let go to keep the marker in the purple band.', 'Stay in the band until the seam is closed.'] },
  asm: { title: 'How assembly works', steps: ['Hold "Hold to press". The bearing slides down onto the shaft.', 'Let go when the marker is inside the purple band.', 'Tap the four bolts. The blue one is next.'] },
};

/** The next popup this player has not seen, or null. Each one shows once. */
export function tourFor(sim: Sim, bench: StationId | null, seen: string[]): Tour | null {
  const need = (k: string) => !seen.includes(k) && !seen.includes('all');
  if (sim.over) return null;
  if (bench) return bench !== 'qc' && need(`bench-${bench}`) ? { key: `bench-${bench}`, tips: [BENCH[bench]] } : null;
  if (need('shift')) return { key: 'shift', tips: [
    { at: 'status', title: 'Your goal', text: 'Ship every order before it is due. This bar shows the time left, the parts shipped and your profit.' },
    { at: 'tickets', title: 'Orders arrive here', text: sim.plan ? 'Each card is one order. Planned orders start by themselves on their day. The boxes show how many of its parts are at each bay.' : 'Each card is one order. Tap Release to send raw metal to its first bay. The boxes show how many of its parts are at each bay.' },
    { title: 'Follow one order', text: 'Arrows show the route of the order you follow, and tags like "3 → QC" show parts on the move. Tap a card to follow it. Tap it again to see every order.' },
    { at: 'bay', title: 'Bays do the work', text: 'Each label shows what a bay is doing and how many parts are there. Coloured numbers give the order of the stops. Tap a bay to run it by hand or on Auto-Run.' },
    { title: 'Watch for blue', text: 'When something needs you, a blue button appears. Everything else runs by itself. You can read this again from the pause menu.' },
  ] };
  if (CONTRACTS[sim.contract].bays.includes('asm') && need('kit')) return { key: 'kit', tips: [{ at: 'tickets', title: 'A gearbox is two parts', text: 'Its housing and its shaft are made on separate routes, so the card has a row for each. Assembly joins one housing and one shaft. If either is missing, it waits.' }] };
  const rush = sim.orders.find(o => o.rush && !o.parent && o.rel === null && o.arr <= sim.t);
  if (rush && need('rush')) return { key: 'rush', tips: [{ at: 'tickets', title: 'A rush order', text: `A customer wants ${rush.qty} × ${PARTS[rush.part].name} quickly and pays ${Math.round(LEDGER.premium * 100)}% more. It can delay your other orders. Accept it or decline it. Declining costs nothing but the sale.` }] };
  return null;
}

export default function TourBox({ tour, onDone, onSkip }: { tour: Tour; onDone: () => void; onSkip: () => void }) {
  const [i, setI] = useState(0), box = useRef<HTMLDivElement>(null), [r, setR] = useState<{ x: number; y: number; w: number; h: number; H: number } | null>(null), tip = tour.tips[i], next = useRef<HTMLButtonElement>(null);
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, [i]);
  // Runs on every frame the game draws, so the light follows its target.
  useLayoutEffect(() => {
    const o = box.current!.getBoundingClientRect(), t = tip.at && [...document.querySelectorAll(`[data-tour="${tip.at}"]`)].map(e => e.getBoundingClientRect()).find(e => e.width > 0 && e.left >= o.left && e.right <= o.right + 1);
    const n = t ? { x: Math.round(t.left - o.left), y: Math.round(t.top - o.top), w: Math.round(t.width), h: Math.round(t.height), H: Math.round(o.height) } : null;
    if (JSON.stringify(n) !== JSON.stringify(r)) setR(n);
  });
  const low = r && r.y + r.h / 2 > r.H / 2, last = i === tour.tips.length - 1;
  return <div ref={box} className="absolute inset-0 z-40 overflow-clip" style={{ background: r ? undefined : 'rgba(24,34,48,.55)' }}>
    {r && <div aria-hidden="true" className="absolute rounded-2xl pointer-events-none" style={{ left: r.x - 5, top: r.y - 5, width: r.w + 10, height: r.h + 10, boxShadow: '0 0 0 3px #fff, 0 0 0 9999px rgba(24,34,48,.55)' }} />}
    <div className={`absolute inset-x-3 flex justify-center ${r ? '' : 'inset-y-3 items-center'}`} style={r ? (low ? { bottom: r.H - r.y + 16 } : { top: r.y + r.h + 16 }) : undefined}>
      <div role="dialog" aria-modal="true" aria-label={tip.title} className="bg-white rounded-2xl shadow-xl w-full max-w-[400px] p-5 short:p-3.5 max-h-full overflow-y-auto">
        <h2 className="text-[21px] short:text-[18px] font-extrabold leading-tight">{tip.title}</h2>
        {tip.text && <p className="mt-1.5 text-[16px] short:text-[14px] short:leading-snug">{tip.text}</p>}
        {tip.steps && <ol className="mt-3 grid gap-2.5 short:gap-1.5 short:mt-2">{tip.steps.map((t, k) => <li key={t} className="flex gap-3 text-[16px] short:text-[14px] leading-snug"><span className="num shrink-0 w-7 h-7 grid place-items-center rounded-full bg-cobalt text-white font-bold text-[15px]">{k + 1}</span><span className="pt-0.5">{t}</span></li>)}</ol>}
        <div className="mt-4 short:mt-2 flex items-center gap-2"><button className="btn !border-0 !px-2 text-mute" onClick={onSkip}>Skip tutorial</button><span className="flex-1 text-center num text-[14px] text-mute">{tour.tips.length > 1 && `${i + 1}/${tour.tips.length}`}</span><button ref={next} className="btn go min-w-[110px]" onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'Got it' : 'Next'}</button></div></div></div>
  </div>;
}
