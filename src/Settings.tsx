import type { Save } from './save.ts';
import { useEffect, useRef, useState } from 'react';
import { CONTRACT_ORDER, FIELDS, IDS, PARTS, RULES, STATIONS, configure, setCustom, isChanged, PRESETS, type Config, type PartId, type Rule } from './engine.ts';
import { PartIcon } from './Art.tsx';
import { isOpen, totalStars } from './unlock.ts';
import { platform } from './platform.ts';
import { NAME, VERSION } from './name.ts';
import { copyOf, readCopy } from './save.ts';
import { setMuted } from './sound.ts';

export const RULE: Record<Rule, [string, string]> = {
  fifo: ['First in, first out', 'Parts run in the order they arrive. Simple, but blind to due dates and changeovers.'],
  edd: ['Earliest due date', 'The most urgent order goes first. Can add changeovers, and helps least when everything is already late.'],
  prio: ['Premium, then due date', 'Rush orders that pay extra go first, then the most urgent. The usual choice at the job shop we asked.'],
  short: ['Shortest job', 'The order with the least work left at this bay goes first. Small, simple orders get out fast, big ones wait.'],
  setup: ['Same setup', 'Runs parts that fit the current tooling first. Fewest changeovers, but the odd part out can ship late.'],
};
export function RulePicker({ value, onPick }: { value: Rule | null; onPick: (r: Rule) => void }) {
  return <div><div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Queue rule">{RULES.map(k => <button key={k} aria-pressed={value === k} onClick={() => onPick(k)} className="min-h-[44px] px-2 rounded-xl border-2 font-bold text-[14px] leading-tight cursor-pointer" style={{ borderColor: value === k ? '#1d6fe2' : '#d5dce6', background: value === k ? '#eff6ff' : '#fff' }}>{RULE[k][0]}</button>)}</div>
    <p className="text-[14px] text-mute mt-1">{value ? RULE[value][1] : 'Bays use different rules.'}</p></div>;
}

/** One number. It applies as soon as it is valid, and an empty box goes back to the default. */
function Num({ id, cfg, set }: { id: string; cfg: Config; set: (id: string, v: number | null) => void }) {
  const f = FIELDS[id], now = f.get(), [text, setText] = useState<string | null>(null), diff = now !== f.def;
  const v = text === null || !text.trim() ? NaN : Number(text), bad = text !== null && text.trim() !== '' && !(v >= f.min && v <= f.max);
  return <span className="block"><input inputMode="decimal" value={text ?? String(now)} aria-label={`${f.label}, ${f.unit}`} aria-invalid={bad} title={`Default ${f.def}. Allowed ${f.min} to ${f.max}.`}
    onFocus={e => { setText(String(cfg[id] ?? now)); const el = e.currentTarget; requestAnimationFrame(() => { if (document.activeElement === el) el.select(); }); }} onBlur={() => setText(null)}
    onChange={e => { const t = e.target.value.replace(',', '.'), n = Number(t); setText(t); if (!t.trim()) set(id, null); else if (n >= f.min && n <= f.max) set(id, n === f.def ? null : n); }}
    className="num w-full min-w-0 min-h-[44px] rounded-lg border-2 px-1.5 text-right font-bold" style={{ borderColor: bad ? '#dc2626' : diff ? '#1d6fe2' : '#d5dce6', background: diff ? '#eff6ff' : '#fff' }} />
    {bad && <span className="block text-[13px] font-bold text-bad text-right">{f.min} to {f.max}</span>}</span>;
}

const GROUPS: [string, string, string[]][] = [
  ['Changeovers and flow', 'Changeovers are for a typical part. Simple parts take less, complex ones more.', ['setup.auto', 'setup.hands', 'pallet', 'cap']],
  ['What the lean tools do', 'SMED is set from published CNC results. The other two are estimates.', ['smed', 'poka', 'tpm']],
  ['Lathe upkeep and raw stock', 'The tool starts making bad parts above 60% wear.', ['wear', 'dress', 'down', 'stock']],
  ['Scrap risk by part', 'Against a typical part. 0.1 goes wrong a tenth as often.', ['bushing', 'plate', 'bracket', 'shaft', 'flange', 'housing', 'valve', 'gearbox'].map(p => `${p}.risk`)],
  ['Financials', '', ['late', 'premium', 'holding', 'fluid']],
];
const WINDOWS: [string, string][] = [['forge', 'Forging strike'], ['cast', 'Casting pour'], ['weld', 'Welding speed, steel'], ['weldAl', 'Welding speed, aluminium'], ['mill', 'Milling chip load'], ['asm', 'Bearing press']];

/** Keep progress in a file, so it survives a new phone or a reinstall. */
function Copy({ save, onLoad }: { save: Save; onLoad: (p: Partial<Save>) => void }) {
  const [note, setNote] = useState(''), [got, setGot] = useState<Save | null>(null), file = useRef<HTMLInputElement>(null);
  const read = async (f?: File) => { if (!f) return; const copy = readCopy(await f.text().catch(() => '')); setGot(copy); setNote(copy ? '' : 'That file is not a saved game.'); };
  return <section><h2 className="text-[19px] font-extrabold">Your progress</h2><p className="text-[14px] text-mute mb-2">Save a copy before you change phones or reinstall.</p>
    <div className="flex flex-wrap gap-2"><button className="btn" onClick={async () => { setNote(''); if (!await platform.share!(`shop-floor-rush-${new Date().toISOString().slice(0, 10)}.json`, copyOf(save))) setNote('The copy could not be made. Check that the phone has free space.'); }}>Save a copy</button><button className="btn" onClick={() => file.current!.click()}>Load a copy</button></div>
    <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => { void read(e.target.files?.[0]); e.target.value = ''; }} />
    {note && <p role="status" className="mt-2 text-[14px] font-semibold text-bad">{note}</p>}
    {got && <div className="mt-2 rounded-xl border-2 border-line p-3"><p className="text-[15px] font-semibold">This copy has {totalStars(got)} stars. It replaces your progress and settings on this phone.</p><div className="flex gap-2 mt-2"><button className="btn flex-1" onClick={() => setGot(null)}>Cancel</button><button className="btn go flex-1" onClick={() => { configure(got.cfg); setCustom(got.custom); setMuted(got.muted); onLoad(got); setGot(null); }}>Use this copy</button></div></div>}</section>;
}

export default function Settings({ cfg, rule, play, onPlay, onChange, onRule, onWeek, onClose }: { play: Save; onPlay: (p: Partial<Save>) => void; cfg: Config; rule: Rule; onChange: (c: Config) => void; onRule: (r: Rule) => void; onWeek: () => void; onClose: () => void }) {
  const [wipe, setWipe] = useState(false), top = useRef<HTMLDivElement>(null); useEffect(() => { top.current?.focus(); }, []);
  const set = (id: string, v: number | null) => { const n = { ...cfg }; if (v === null) delete n[id]; else n[id] = v; onChange(n); };
  const num = (id: string) => <Num key={id} id={id} cfg={cfg} set={set} />, H = 'text-[19px] font-extrabold', th = 'text-[13px] font-bold text-mute text-right leading-tight', any = Object.keys(cfg).length > 0 || rule !== 'fifo';
  const parts = (Object.keys(PARTS) as PartId[]).filter(p => p !== 'custom');
  return <div className="absolute inset-0 overflow-y-auto grid grid-cols-[minmax(0,1fr)] justify-items-center items-start p-3"><div ref={top} tabIndex={-1} className="bg-white rounded-2xl shadow-xl w-full max-w-[980px] p-4 sm:p-6" style={{ outline: 'none' }}>
    <h1 className="text-[32px] leading-tight font-extrabold tracking-tight">Settings</h1>
    <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-x-8 gap-y-6 mt-4 [&>*]:min-w-0">
      <section className="md:col-span-2"><h2 className={H}>Bay you run by hand</h2><p className="text-[14px] text-mute mb-2">The other bays run themselves. If a contract doesn't use this bay, you get the suggested one. You can switch any bay during a shift.</p><div className="flex flex-wrap gap-1.5">{([['best', 'Suggested'], ['none', 'None'], ...IDS.filter(i => i !== 'qc').map(i => [i, STATIONS[i].name])] as [Save['hand'], string][]).map(([k, n]) => <button key={k} aria-pressed={play.hand === k} onClick={() => onPlay({ hand: k })} className="min-h-[44px] px-3.5 rounded-xl border-2 font-bold text-[14px] cursor-pointer" style={{ borderColor: play.hand === k ? '#1d6fe2' : '#d5dce6', background: play.hand === k ? '#eff6ff' : '#fff' }}>{n}</button>)}</div></section>
      <section><h2 className={H}>Shift length</h2><p className="text-[14px] text-mute mb-2">A longer shift brings more orders at the same pace.</p><div className="seg">{([[180, '3 min'], [360, '6 min']] as const).map(([t, n]) => <button key={t} aria-pressed={play.T === t} onClick={() => onPlay({ T: t })}>{n}</button>)}</div></section>
      <section><h2 className={H}>Clock while you work a bay</h2><p className="text-[14px] text-mute mb-2">Paused gives you time to think. Live is hardest.</p><div className="seg">{([['pause', 'Paused'], ['half', 'Half'], ['live', 'Live']] as const).map(([t, n]) => <button key={t} aria-pressed={play.clock === t} onClick={() => onPlay({ clock: t })}>{n}</button>)}</div></section>
      <section><h2 className={H}>Starting orders</h2><p className="text-[14px] text-mute mb-2">Choosing when to start keeps the floor clear, but it is one more thing to watch. Rush orders always ask you.</p><div className="seg">{([['auto', 'By themselves'], ['me', 'I start them']] as const).map(([k, n]) => <button key={k} aria-pressed={play.starts === k} onClick={() => onPlay({ starts: k })}>{n}</button>)}</div></section>
      <section><h2 className={H}>Queue rule</h2><p className="text-[14px] text-mute mb-2">What each bay works on next. Applies from your next shift. Single machines can differ under Shop numbers.</p><RulePicker value={rule} onPick={onRule} /></section>
      <section><h2 className={H}>Weekly plan</h2><p className="text-[14px] text-mute mb-2">An extra challenge. Choose the day each order starts, then run five days. It has no Easy level. Free during the preview.</p><button className="btn" onClick={onWeek}>Plan a week</button></section>
      <section><h2 className={H}>Contracts</h2><p className="text-[14px] text-mute mb-2">{platform.app ? 'They open one by one as you earn stars.' : 'Open them one by one as you earn stars, or have them all from the start.'}</p>{!platform.app && <div className="seg">{([['stars', 'Open with stars'], ['all', 'All open']] as const).map(([k, n]) => <button key={k} aria-pressed={play.gate === k} onClick={() => onPlay({ gate: k })}>{n}</button>)}</div>}
        <p className="text-[14px] mt-3">You have <b className="num">{totalStars(play)}</b> stars and <b className="num">{CONTRACT_ORDER.filter(i => isOpen(play, i)).length}</b> of {CONTRACT_ORDER.length} contracts open.</p>
        {wipe ? <div className="mt-2 rounded-xl border-2 border-line p-3"><p className="text-[15px] font-semibold">This clears your stars, best results and any shift in progress. Settings stay.</p><div className="flex gap-2 mt-2"><button className="btn flex-1" onClick={() => setWipe(false)}>Keep them</button><button className="btn flex-1 !text-bad" onClick={() => { onPlay({ best: {}, bestEasy: {}, opened: [], news: [], gate: 'stars', sim: null, rounds: [], contract: CONTRACT_ORDER[0] }); setWipe(false); }}>Clear</button></div></div> : <button className="btn mt-2" onClick={() => setWipe(true)}>Start progress over</button>}</section>
      <section><h2 className={H}>Tutorial</h2><p className="text-[14px] text-mute mb-2">The opening story, then short tips and a guided first part at each machine.</p><button className="btn" disabled={!play.tips.length} onClick={() => onPlay({ tips: [] })}>{play.tips.length ? 'Show it again' : 'On for the next shift'}</button></section>
      {platform.share && <Copy save={play} onLoad={onPlay} />}
    </div>
    <details className="mt-7 border-t border-line pt-4"><summary className="btn inline-flex cursor-pointer">Privacy policy</summary>
      <div className="mt-3 max-w-[68ch] grid gap-2 text-[15px]"><p><b>We do not collect, share or sell any information about you.</b> The game has no accounts, no ads, no analytics and no tracking.</p><p>Your stars, results and settings stay on this device. If your phone's backup is on, Android may include them in the backup in your own Google account.</p><p>"Save a copy" makes a file of your progress. It goes only where you choose to send it.</p><p>To delete everything, clear the app's storage in your phone's settings, or uninstall the game.</p><p>For questions, use the developer contact on the game's Google Play page.</p></div></details>
    <details className="mt-4 border-t border-line pt-4"><summary className="btn inline-flex cursor-pointer">Shop numbers, advanced</summary>
    <p className="mt-3 max-w-[68ch]">Match the game to your own shop. Changed values turn blue, and clearing a box brings its default back. Profit targets adjust to your numbers, but stars only count with the defaults.</p>
    <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 gap-x-8 gap-y-7 mt-5 [&>*]:min-w-0">
      <section><h2 className={H}>Shop level</h2><p className="text-[14px] text-mute mb-2">{(PRESETS.find(p => p.on(cfg)) ?? { note: 'You have changed some of these numbers yourself.' }).note}</p><div className="seg max-w-full">{PRESETS.map(p => <button key={p.name} aria-pressed={p.on(cfg)} onClick={() => onChange(p.apply(cfg))}>{p.name}</button>)}</div></section>
      {GROUPS.map(([name, note, ids]) => <section key={name}><h2 className={H}>{name}</h2>{note && <p className="text-[14px] text-mute">{note}</p>}<div className="grid gap-1.5 mt-2">{ids.map(id => <div key={id} className="grid grid-cols-[1fr_84px_46px] items-center gap-2 text-[15px] font-semibold"><span className="leading-tight">{FIELDS[id].label}</span>{num(id)}<span className="text-[14px] text-mute">{FIELDS[id].unit}</span></div>)}</div></section>)}
      <section><h2 className={H}>Workbench windows</h2><p className="text-[14px] text-mute">The range to hit when you work a bay by hand.</p><div className="grid grid-cols-[1fr_76px_76px_34px] items-center gap-x-2 gap-y-1.5 mt-2 text-[15px] font-semibold"><span /><span className={th}>Lowest</span><span className={th}>Highest</span><span />{WINDOWS.map(([id, n]) => [<span key={id + 'n'} className="leading-tight">{n}</span>, num(`${id}.lo`), num(`${id}.hi`), <span key={id + 'u'} className="text-[14px] text-mute">{FIELDS[`${id}.lo`].unit}</span>])}</div></section>
      <section><h2 className={H}>Queue rule by machine</h2><p className="text-[14px] text-mute">What each machine works on next. Shop rule means the one you picked above. Applies from your next shift.</p><div className="grid gap-1.5 mt-2">{IDS.filter(i => i !== 'asm').map(id => <label key={id} className="grid grid-cols-[1fr_190px] items-center gap-2 text-[15px] font-semibold">{STATIONS[id].name}<select value={play.bayRules[id] ?? ''} onChange={e => { const n = { ...play.bayRules }, v = e.target.value as Rule | ''; if (v) n[id] = v; else delete n[id]; onPlay({ bayRules: n }); }} className="min-h-[44px] w-full min-w-0 rounded-lg border-2 px-2 font-bold bg-white text-[14px]" style={{ borderColor: play.bayRules[id] ? '#1d6fe2' : '#d5dce6' }}><option value="">Shop rule</option>{RULES.map(k => <option key={k} value={k}>{RULE[k][0]}</option>)}</select></label>)}</div></section>
      <section className="md:col-span-2"><h2 className={H}>Bays</h2><p className="text-[14px] text-mute">Seconds for a typical part, share of runs that go wrong when the machine runs itself, and running cost. These are estimates, so your own figures are better.</p>
        <div className="grid grid-cols-[minmax(62px,1.4fr)_repeat(4,minmax(0,1fr))] items-center gap-1.5 sm:gap-2 mt-2 text-[15px] font-semibold"><span /><span className={th}>Auto, s</span><span className={th}>By hand, s</span><span className={th}>Defects, %</span><span className={th}>Cost, $/s</span>
          {IDS.map(id => [<span key={id} className="text-[14px] sm:text-[15px]">{STATIONS[id].name}</span>, num(`${id}.auto`), ...(id === 'qc' ? [<span key="h" className="text-right text-mute">–</span>, <span key="f" className="text-right text-mute">–</span>] : [num(`${id}.hands`), num(`${id}.fail`)]), num(`${id}.rate`)])}</div></section>
      <section className="md:col-span-2"><h2 className={H}>Parts</h2><p className="text-[14px] text-mute">Time compares a part with a typical one: 0.6 takes 60% of the bay's seconds. Your own route sets its price from its bays and complexity.</p>
        <div className="grid md:grid-cols-2 gap-x-8 gap-y-1.5 mt-2">{parts.map(p => <div key={p} className="grid grid-cols-[repeat(3,minmax(0,1fr))] min-[350px]:grid-cols-[30px_minmax(0,1fr)_60px_62px_62px] sm:grid-cols-[30px_1fr_62px_66px_66px] items-end gap-2 text-[15px] font-semibold"><span className="self-center hidden min-[350px]:block"><PartIcon part={p} size={30} /></span><span className="leading-tight self-center col-span-full min-[350px]:col-span-1">{PARTS[p].name}</span><span><span className={`${th} block`}>Time, ×</span>{num(`${p}.time`)}</span><span><span className={`${th} block`}>Price, $</span>{num(`${p}.price`)}</span><span>{PARTS[p].kit ? null : <><span className={`${th} block whitespace-nowrap`}>Metal, $</span>{num(`${p}.material`)}</>}</span></div>)}</div></section>
    </div></details>
    <p className="text-[14px] text-mute mt-5">{NAME} {VERSION}, preview</p>
    <div className="sticky -bottom-3 mt-4 -mx-4 -mb-4 sm:-mx-6 sm:-mb-6 px-4 sm:px-6 pt-3 pb-6 flex gap-2 rounded-b-2xl bg-white border-t border-line"><button className="btn !min-h-[54px]" disabled={!any && !Object.keys(play.bayRules).length} onClick={() => { onChange({}); onRule('fifo'); onPlay({ bayRules: {} }); }}>Reset all</button><button className="btn go flex-1 !min-h-[54px] text-[17px] shadow-lg" onClick={onClose}>{isChanged() ? 'Use these values' : 'Done'}</button></div>
  </div></div>;
}
