# ForgeFlow, Phase 1 prototype
Solo web prototype built from the plan in `docs/`. `docs/validation_and_lean_spec.md` wins where the documents differ.

- `npm run dev` / `npm run build` (one self-contained `dist/index.html`)
- `npm test` checks the engine; `npm run balance` prints bot results per contract and lean tool

| File | Holds |
| --- | --- |
| `src/engine.ts` | The simulation: parts, routes, contracts, costs, defects, lean tools, report. No UI, JSON state, so it can move to a server for team rooms. |
| `src/Campus.tsx` | Isometric campus, pan and zoom, station labels |
| `src/Bench.tsx` | Five hands-on workbenches |
| `src/App.tsx` | Setup, shift, debrief, saving |

Cycle times, prices, defect rates, targets and unlock costs are our own balancing values, not from the documents.
