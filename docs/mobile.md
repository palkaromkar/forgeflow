# Android and iOS

The plan is to wrap this web build with [Capacitor](https://capacitorjs.com), so one codebase serves the browser, Android and iOS. The Android app is in `android/`. iOS comes later. A rewrite in Unity or React Native would mean redoing every screen, and the game has no need for it: it is SVG and text at a few dozen moving parts.

## Already in place

- **One device layer.** Saving, vibration, going to the background and the back button all go through `src/platform.ts`. Screens never call the browser for these.
- **Engine without a UI.** `src/engine.ts` is plain, deterministic TypeScript with JSON state, so it runs the same on every device.
- **Works offline.** Fonts and code are inside one HTML file, with no network requests.
- **Saves.** Loading is asynchronous, as native storage needs. `src/save.ts` holds the save format, and older saves still open.
- **Interruptions.** Leaving the app pauses the shift, stops the workbench and saves.
- **Touch.** Every action is a tap or a hold, with targets of about 44 px. No drag, hover or keyboard is needed.
- **Notches.** The page keeps clear of the safe areas in both orientations.

## The Android app

- App ID `com.shopfloorrush.game`. It can change until the first upload to Google Play, and never after. The test build adds `.test`, so it installs beside the Play version.
- Build: `npm run android`. It needs Node 24, JDK 21 and the Android SDK (platform 37, build tools), with `ANDROID_HOME` set. The app lands in `android/app/build/outputs/apk/debug/`.
- `src/platform.ts` picks the native version inside the app: Preferences for saves, Haptics, the back button (it minimises the app from the landing page) and pausing in the background.
- Progress can be saved to a file and loaded again, from Settings. Android's own backup covers the save as well.
- The phone's font size is ignored for now, because the screens are fitted to the default size.
- Icons come from `android/icon/foreground.svg`. Redraw them with `node android/icon/make.cjs`.
- The version is set in `package.json`, `src/name.ts` and `android/app/build.gradle`. `versionCode` must go up with every upload.
- The name is set in `src/name.ts`, `index.html`, `capacitor.config.json` and `android/app/src/main/res/values/strings.xml`.

In the app, contracts open only with stars. The web build keeps an "All open" setting for testing.

## Still to do

1. Try it on a cheap phone: frame rate, battery, sound, and a long shift in the background.
2. An upload key, a store listing and a privacy policy, then the closed test.
3. iOS needs a Mac with Xcode and a paid Apple Developer account: `npx cap add ios`.

## Rules for new code

- Reach the device only through `platform`.
- Keep game rules in the engine and add a test for each.
- Never rename a save field or reorder `CONTRACTS`. Add new ones at the end.
- Design each screen at 360 px wide first, using taps only.
- After any layout change, run `node test/phone.cjs screens` and `node test/phone.cjs bench` (they need Playwright). They check four phone sizes, upright and sideways, for anything cut off or out of reach.
- Load nothing from the network while playing.
