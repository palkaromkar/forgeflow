import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Haptics } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';

/**
 * Everything the game needs from the device it runs on. The rest of the code never touches the browser's
 * storage, vibration or app events directly. See docs/mobile.md.
 */
export interface Platform {
  /** True inside the Android or iOS app. */
  app: boolean;
  /** Read saved text. Async, because native storage is. */
  load(key: string): Promise<string | null>;
  save(key: string, text: string): void;
  buzz(ms: number): void;
  /** Called when the app goes to the background or the tab is hidden. */
  onHide(fn: () => void): () => void;
  /** The back button: Escape here, the hardware button on Android. Return false if there is nowhere to go back to. */
  onBack(fn: () => boolean): () => void;
  /** Hand a text file to the player, to keep or send. Only in the app. Resolves false if it could not be made. */
  share?(file: string, text: string): Promise<boolean>;
}

const web: Platform = {
  app: false,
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

/** Removes a listener that is still being added. */
const off = (h: Promise<{ remove(): Promise<void> }>) => () => { void h.then(x => x.remove()); };
const native: Platform = {
  app: true,
  load: async key => { try { return (await Preferences.get({ key })).value; } catch { return null; } },
  save: (key, value) => { Preferences.set({ key, value }).catch(() => { /* play on without saving */ }); },
  buzz: duration => { Haptics.vibrate({ duration }).catch(() => { /* no vibration here */ }); },
  onHide: fn => off(App.addListener('pause', fn)),
  onBack: fn => off(App.addListener('backButton', () => { if (!fn()) void App.minimizeApp(); })),
  share: async (file, data) => {
    let uri: string;
    try { ({ uri } = await Filesystem.writeFile({ path: file, data, directory: Directory.Cache, encoding: Encoding.UTF8 })); } catch { return false; }
    // Closing the share sheet without choosing anything also lands here, and is not a fault.
    try { await Share.share({ files: [uri] }); } catch { /* closed */ }
    return true;
  },
};
export const platform: Platform = Capacitor.isNativePlatform() ? native : web;
