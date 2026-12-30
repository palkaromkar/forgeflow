import { useEffect, useRef, useState } from 'react';
import Campus from './Campus.tsx';
import { IDS, STATIONS, type Sim, type StationId } from './engine.ts';
import { MACHINES, MACHINE_ORDER, STORIES, WORDS } from './machines.ts';
import { GoalScene, JobScene, MachineIcon, MachineScene } from './Scenes.tsx';

/** Buttons for the machines, each with its name. */
const Tabs = ({ ids, at, onPick }: { ids: StationId[]; at: StationId; onPick: (id: StationId) => void }) => <div role="group" aria-label="Machines" className="flex flex-wrap justify-center gap-1.5">{ids.map(id => <button key={id} aria-pressed={id === at} onClick={() => onPick(id)} className="min-h-[44px] min-w-[44px] px-3 rounded-xl border-2 font-bold text-[14px] cursor-pointer" style={{ borderColor: id === at ? '#1d6fe2' : '#d5dce6', background: id === at ? '#1d6fe2' : '#fff', color: id === at ? '#fff' : undefined }}>{STATIONS[id].name}</button>)}</div>;

/** A few pages that set the scene. `demo` is the running shop behind the landing page. */
export function Story({ name, demo, end, onDone }: { name: string; demo: Sim; /** The last button. */ end: string; onDone: (skipped: boolean) => void }) {
  const pages = STORIES[name], [i, setI] = useState(0), page = pages[i], ids = page.machines ?? [], [m, setM] = useState(0), [touched, setTouched] = useState(false), last = i === pages.length - 1, next = useRef<HTMLButtonElement>(null);
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, [i]);
  // The machines take turns until the player picks one.
  useEffect(() => { if (!ids.length || touched) return; const id = setTimeout(() => setM(n => (n + 1) % ids.length), 6500); return () => clearTimeout(id); }, [i, m, touched]);
  const id = ids[m];
  return <div className="h-full bg-white flex flex-col short:grid short:grid-cols-2 short:grid-rows-[minmax(0,1fr)] md:items-center" role="dialog" aria-label={page.title}>
    <div className="relative w-full flex-1 min-h-0 overflow-hidden bg-[#e6eef7] md:max-w-[760px] md:rounded-2xl md:mt-6" key={page.art + (id ?? '')}>{page.art === 'shop' ? <Campus sim={demo} bays={IDS} quiet /> : page.art === 'machines' ? <MachineScene id={id} label={`${STATIONS[id].name}. ${MACHINES[id].does}`} /> : page.art === 'job' ? <JobScene /> : <GoalScene />}</div>
    <div className="shrink-0 w-full md:max-w-[760px] p-4 sm:p-5 short:p-3 short:h-full short:overflow-y-auto flex flex-col gap-3 short:gap-2">
      <div className={page.art === 'machines' ? 'min-h-[132px] short:min-h-0' : 'min-h-[100px] short:min-h-0'}><h1 className="text-[26px] short:text-[20px] leading-tight font-extrabold tracking-tight">{page.title}</h1>{id ? <><h2 className="mt-1 text-[18px] font-extrabold text-cobalt">{STATIONS[id].name}</h2><p className="text-[16px]">{MACHINES[id].does}</p></> : <p className="mt-1.5 text-[17px] short:text-[15px]">{page.text}</p>}</div>
      {id && <Tabs ids={ids} at={id} onPick={x => { setTouched(true); setM(ids.indexOf(x)); }} />}
      <div className="flex items-center gap-2 mt-auto">{i > 0 ? <button className="btn" onClick={() => setI(i - 1)}>Back</button> : <button className="btn !border-0 !px-2 text-mute" onClick={() => onDone(true)}>Skip</button>}
        <span className="flex-1 flex justify-center gap-1.5" role="img" aria-label={`Page ${i + 1} of ${pages.length}`}>{pages.map((_, k) => <i key={k} className="h-2 rounded-full" style={{ width: k === i ? 20 : 8, background: k === i ? '#1d6fe2' : '#cbd5e1' }} />)}</span>
        <button ref={next} className="btn go min-w-[120px] !min-h-[52px]" onClick={() => (last ? onDone(false) : setI(i + 1))}>{last ? end : 'Next'}</button></div></div></div>;
}

/** What every machine does. Opens from the i button, on the machine the player was looking at. */
export function Guide({ at, onStory, onClose }: { at?: StationId; onStory: () => void; onClose: () => void }) {
  const [id, setId] = useState<StationId | null>(at ?? null), x = id && MACHINES[id], top = useRef<HTMLDivElement>(null); useEffect(() => { top.current?.focus({ preventScroll: true }); top.current?.parentElement?.scrollTo(0, 0); }, [id]);
  return <div className="absolute inset-0 z-40 overflow-y-auto bg-meadow p-3"><div ref={top} tabIndex={-1} role="dialog" aria-label="Machine guide" className="mx-auto bg-white rounded-2xl shadow-xl w-full max-w-[620px] p-4 sm:p-6" style={{ outline: 'none' }}>
    <div className="flex items-center justify-between gap-2"><h1 className="text-[26px] leading-tight font-extrabold tracking-tight">Machine guide</h1><button className="btn go" onClick={onClose}>Close</button></div>
    {id && x ? <><button className="btn mt-3" onClick={() => setId(null)}>← All machines</button>
    <div key={id} className="mt-3 rounded-xl overflow-hidden aspect-[320/184] short:max-h-[180px] w-full"><MachineScene id={id} label={x.does} /></div>
    <h2 className="mt-3 text-[22px] font-extrabold leading-tight">{STATIONS[id].name}</h2><p className="mt-1 text-[16px]">{x.does}</p>
    <dl className="mt-3 grid gap-2.5 text-[15px]">{([['What you do', x.you], [id === 'qc' ? 'Where it is' : 'Things made this way', x.makes], ['What engineers call it', x.aka]] as const).map(([k, v]) => <div key={k}><dt className="text-[14px] font-bold text-mute">{k}</dt><dd>{v}</dd></div>)}</dl></>
    : <><p className="mt-1 text-[15px] text-mute">Tap a machine to see it at work.</p><ul className="mt-3 grid gap-2">{MACHINE_ORDER.map(k => <li key={k}><button onClick={() => setId(k)} className="w-full min-h-[72px] text-left rounded-xl border-2 border-line px-2 py-1 flex items-center gap-3 cursor-pointer"><MachineIcon id={k} /><span className="flex-1 min-w-0 text-[17px] font-extrabold">{STATIONS[k].name}</span><span aria-hidden="true" className="text-mute text-xl pr-2">›</span></button></li>)}</ul>
    <h2 className="mt-5 pt-4 border-t border-line text-[19px] font-extrabold">Shop words</h2><dl className="mt-2 grid gap-2 text-[15px]">{WORDS.map(([k, v]) => <div key={k}><dt className="font-bold">{k}</dt><dd className="text-mute">{v}</dd></div>)}</dl>
    <button className="btn w-full mt-4" onClick={onStory}>Watch the story again</button></>}</div></div>;
}
/** The i button. */
export const Info = ({ onClick, label = 'Machine guide', className = '' }: { onClick: () => void; label?: string; className?: string }) => <button aria-label={label} onClick={onClick} className={`w-11 h-11 shrink-0 grid place-items-center cursor-pointer ${className}`}><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="#1d6fe2" /><circle cx="13" cy="7.3" r="1.9" fill="#fff" /><path d="M13 11.5v8" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" /></svg></button>;
