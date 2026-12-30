# Shop Floor Rush
(working name, was ForgeFlow)

Solo manufacturing game for the web and Android, version 0.5, built from the plan in `docs/`. `docs/validation_and_lean_spec.md` wins where the documents differ.

- `npm run dev` / `npm run build` (one self-contained `dist/index.html`)
- Android: `npm run android` builds the test app. See `docs/mobile.md`.
- `npm test` checks the engine; `npm run balance` prints bot results per contract and lean tool

| File | Holds |
| --- | --- |
| `src/engine.ts` | The simulation: parts, routes, contracts, costs, defects, lean tools, report. No UI, JSON state, so it can move to a server for team rooms. |
| `src/Campus.tsx` | Isometric campus, pan and zoom, station labels |
| `src/Tolerance.tsx` | Workbench drawings, magnified limits, fit diagram and QC charts |
| `src/machines.ts`, `src/Close.tsx`, `src/Scenes.tsx`, `src/Story.tsx` | What each machine does in plain words, its moving picture, the opening story and the machine guide. A later pack adds its machines and its own story here |
| `src/Bench.tsx` | Six hands-on workbenches and the changeover view |
| `src/Vsm.tsx` | Value stream map with the standard symbols, drawn top to bottom on narrow screens so it always fits |
| `src/Plan.tsx` | Weekly plan: order book, capacity grid, plan against actual |
| `src/Tour.tsx`, `src/tours.ts` | Tutorial popups, each shown once, and the rules for when |
| `src/App.tsx` | Setup, shift, debrief |
| `src/save.ts` | Save format and loading older saves |
| `src/platform.ts` | The only file that touches the device: storage, vibration, background, back button, sharing a file. One version for the browser, one for the app |
| `android/` | The Android app that wraps the web build |

Cycle times, prices, defect rates and targets are our own balancing values, not from the documents.

## Item flow
Order arrives → it starts at the first bay by itself (Settings can hand this to the player; rush orders always ask) → queue → changeover if the part differs from the last one → process → pallet of three → next bay → QC → truck.

| Part | Route |
|---|---|
| Spacer Bushing | Lathe → QC |
| Mounting Plate | CNC mill → QC |
| Gear Shaft | Forging → Lathe → QC |
| Chassis Bracket | Forging → Welding → QC |
| Hydraulic Flange | Casting → CNC mill → QC |
| Gearbox Housing | Casting → CNC mill → QC |
| Gearbox | Housing (Casting → CNC mill) + shaft (Forging → Lathe) → Assembly → QC |
| Valve Body | Casting → Lathe → Welding → QC |

Players can also build their own route. `setCustom` turns it into a part and a contract, and works out price, demand and target.

Routes live in `PARTS`, contracts in `CONTRACTS`, bay positions in `LAYOUTS` and timings in `TIMES`, all in `src/engine.ts`.

QC is automatic: it inspects every part and sorts it to the truck, rework or scrap.

## Difficulty
Easy is the default: under a third of the defects and at most two random ones per shift, no breakdowns, half-length changeovers, 50% more time and a third of the late penalty (`EASY` in the engine). Its goal is 95% of a good shift with lean tools in, so harder contracts usually need a tool or two for the third star. The two starters are winnable in round 1. An easier shop earns more, so an Easy goal can be above the Normal one. Normal keeps the full rates, so round 1 can lose money until lean tools go in. Stars are kept apart. Every new shift gets new luck; rounds and restarts repeat it so results compare.

## Rush orders and skipping
A rush order joins the shipped total only when the player accepts it, so the total never drops. "Skip ahead" runs the shop at 20× on the floor until a part reaches the player's bay or something needs an answer.

## Weekly plan
Opened from Settings. It has no Easy level. The player gives each order a start day, locks the plan and runs five one-minute days. Planned orders release themselves. A rush order and a lathe breakdown are never in the forecast. `suggestPlan`, `dayLoad` and `forecast` in the engine do the maths.

Android and iOS packaging: [docs/mobile.md](docs/mobile.md).

## Lean tools
One-piece flow, Kanban, Jidoka, SMED, poka-yoke, TPM, cell layout and heijunka. Round 2 allows two, round 3 allows four. The debrief suggests three, ranked by replaying the same shift with every machine on automatic with each tool added, and lists all eight on request. Everything else sits in a closed full report.

Bays follow a queue rule (first in, earliest due date, premium then due date, shortest job or same setup), set for the shop and changeable per bay. It is a standing setting: the debrief only mentions it when another rule would have earned clearly more.

The Settings page changes cycle times, defect rates, costs, prices and workbench windows. Defaults live in `src/engine.ts`; `FIELDS` lists what can change and within which limits. Profit targets rescale, and stars only count with the defaults.

Sources and known simplifications: [docs/assumptions.md](docs/assumptions.md).
