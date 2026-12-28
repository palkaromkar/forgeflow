import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Tour } from './tours.ts';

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
