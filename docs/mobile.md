# Android and iOS

The plan is to wrap this web build with [Capacitor](https://capacitorjs.com), so one codebase serves the browser, Android and iOS. Nothing native is installed yet. A rewrite in Unity or React Native would mean redoing every screen, and the game has no need for it: it is SVG and text at a few dozen moving parts.

## Already in place

- **One device layer.** Saving, vibration, going to the background and the back button all go through `src/platform.ts`. Screens never call the browser for these.
- **Engine without a UI.** `src/engine.ts` is plain, deterministic TypeScript with JSON state, so it runs the same on every device.
- **Works offline.** Fonts and code are inside one HTML file, with no network requests.
- **Saves.** Loading is asynchronous, as native storage needs. `src/save.ts` holds the save format, and older saves still open.
- **Interruptions.** Leaving the app pauses the shift, stops the workbench and saves.
- **Touch.** Every action is a tap or a hold, with targets of about 44 px. No drag, hover or keyboard is needed.
- **Notches.** The page keeps clear of the safe areas in both orientations.

## When we package it

1. Add `@capacitor/core`, `cli`, `android`, `ios`, `app`, `haptics` and `preferences`. Set `webDir` to `dist`.
2. Write a native version of `src/platform.ts`: Preferences for `load` and `save`, Haptics for `buzz`, and the App plugin's `appStateChange` and `backButton` events for `onHide` and `onBack`. If `onBack` returns false, minimise the app. Don't rely on `localStorage`: iOS can clear it.
3. Add the icon, splash screen, app ID and store listing.
4. Test frame rate and battery on a cheap Android phone and an older iPhone.

iOS builds need a Mac with Xcode and a paid Apple Developer account. Android needs a Google Play developer account. Check the current store fees and rules at that point.

## Rules for new code

- Reach the device only through `platform`.
- Keep game rules in the engine and add a test for each.
- Never rename a save field or reorder `CONTRACTS`. Add new ones at the end.
- Design each screen at 360 px wide first, using taps only.
- After any layout change, run `node test/phone.cjs screens` and `node test/phone.cjs bench` (they need Playwright). They check four phone sizes, upright and sideways, for anything cut off or out of reach.
- Load nothing from the network while playing.
