/**
 * Everything the game needs from the device it runs on. The rest of the code never touches the browser's
 * storage, vibration or app events directly, so the Android and iOS builds only have to replace this file.
 * See docs/mobile.md.
 */
export interface Platform {
  /** Read saved text. Async, because native storage is. */
  load(key: string): Promise<string | null>;
  save(key: string, text: string): void;
  buzz(ms: number): void;
  /** Called when the app goes to the background or the tab is hidden. */
  onHide(fn: () => void): () => void;
  /** The back button: Escape here, the hardware button on Android. Return false if there is nowhere to go back to. */
  onBack(fn: () => boolean): () => void;
}

const web: Platform = {
  load: async key => { try { return localStorage.getItem(key); } catch { return null; } },
  save: (key, text) => { try { localStorage.setItem(key, text); } catch { /* play on without saving */ } },
  buzz: ms => { try { navigator.vibrate?.(ms); } catch { /* no vibration here */ } },
  onHide: fn => {
    const seen = () => { if (document.hidden) fn(); };
    document.addEventListener('visibilitychange', seen); addEventListener('pagehide', fn);
    return () => { document.removeEventListener('visibilitychange', seen); removeEventListener('pagehide', fn); };
  },
  onBack: fn => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && fn()) e.preventDefault(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); },
};
export const platform: Platform = web;
