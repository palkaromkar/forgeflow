import { platform } from './platform.ts';
let ctx: AudioContext | null = null, muted = false;
export const setMuted = (m: boolean) => { muted = m; };
const TONES = { ok: [660, 0.12, 'sine'], bad: [150, 0.25, 'sawtooth'], hit: [95, 0.14, 'square'], ship: [880, 0.18, 'triangle'], bell: [520, 0.3, 'triangle'] } as const;
export function beep(k: keyof typeof TONES) {
  if (muted) return;
  platform.buzz(k === 'bad' ? 60 : 15);
  try {
    ctx ??= new AudioContext(); if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    const [f, d, type] = TONES[k], o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); if (k === 'ship') o.frequency.setValueAtTime(f * 1.33, t + 0.08);
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d);
  } catch { /* no audio here */ }
}
