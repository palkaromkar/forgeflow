# Assumptions check

What the game assumes, what sources say, and what changed. Checked December 2026 from search extracts, not from full handbooks. The pages themselves could not be opened, and the search merged several sources, so some links are the most likely source of a figure rather than a confirmed one. Open the link before quoting a number. Items marked **estimate** have no source.

## Process windows

| Game | Evidence | Result |
|---|---|---|
| Forge steel at 1,100 to 1,230 °C | Supplier ranges for AISI 1045 run from [1,100–1,200 °C](https://chinametalsupply.com/alloys-used-in-forging/) to 1,150–1,230 °C. Several say stop near 850 °C. | **Changed** from 1,250 °C. "Burnt" is now "overheated", because burning needs a higher temperature. |
| Cold strike adds 4 s at the lathe | Reasoning: cold steel resists the press, so the dies don't close fully and more stock is left. | **Reworded.** The 4 s is an estimate. |
| Pour A356 at 680 to 750 °C | Liquidus is about [615 °C](http://www.scielo.br/j/mr/a/5H6mZdxc36J3w6D7ZSXLPbS/?lang=en). Studies pour sand moulds near 700 °C, and one reports porosity and dross above 760 °C. | Kept. The old "metal froze at 680 °C" message was wrong and now says "too cool to fill the mould". |
| Weld at 14 to 19 IPM, 26 CFH | Calculator sites give [8–20 IPM](https://hardhatcalc.com/calculators/materials/weld-time-calculator) for shop fillets. Gas charts give [20–25](https://www.weldingtipsandtricks.com/mig-weld-carbon-steel-quarter-inch-thick-2f-multimatic-chart-settings.html) to 35–45 CFH. | Kept. Fast for 1/4 in plate, fine for thinner. Weak sources. |
| Chip load 0.08 to 0.13 mm | 1/2 in carbide: about 0.08 mm in mild steel, [0.10 mm and up](https://workforce.libretexts.org/Sandboxes/a072766d-16cb-4dbc-9dd2-2f3c784c59e6/Introduction_to_Machining/09%3A_Manual_Vertical_Milling_Machines/9.09%3A_Spindle_Speed_Feed_Rate_Depth_Of_Cut_And_Finish_Allowances) in aluminium. | Kept. |
| Press bearing at 14 to 20 kN | Calculated: 50 mm bore, 27 mm wide, 0.12 friction, 29 to 41 µm interference. Bearings go [on the inner ring, against a shoulder](https://cdn.skfmediahub.skf.com/api/public/0901d1968024f02a/pdf_preview_medium/0901d1968024f02a_pdf_preview_medium.pdf). | **Changed** from pressing the shaft straight into the housing at 20 to 27 kN. Many shops would heat a bearing this size instead. |

## Lean and job-shop rules

| Game | Evidence | Result |
|---|---|---|
| SMED cuts changeover by 55% | CNC studies report [57%](https://reference-global.com/download/article/10.2478/mspe-2025-0044.pdf), and 61%, 52% and 12% across three machines. The often quoted 70–90% was [not fully supported](https://vtechworks.lib.vt.edu/server/api/core/bitstreams/3c83117e-5335-4760-b55f-cd6a15e684d3/content) in one thesis. | **Changed** from 65%. |
| Kanban caps each bay | Part-number Kanban is [criticised for high variety](https://www.geartechnology.com/a-lean-strategy-for-job-shops). Alternatives are ConWIP, POLCA and [COBACABANA](https://eprints.lancs.ac.uk/id/eprint/73787/1/Thurer_Stevenson_and_Protzman_IJPE_2015.pdf). | Kept, and the card now says this is a shared cap for any part. In our balance runs it hurts on the longest routes. |
| Value-added share of 20 to 50% | One consultancy reports touch time [typically under 10%](https://qrminstitute.org/qrm/) of lead time. | Kept, since a 3-minute shift can't show days of queueing. The value stream map now says so. |
| 6 to 12% of runs go wrong at each bay | Machine shops passed about [94%](https://www.americanmachinist.com/archive/features/article/21893539/the-never-ending-quest-reducing-scrap-and-rework) at final inspection (2006 survey). Foundry scrap runs [0.5 to 25%](https://www.energy.gov/sites/prod/files/2013/11/f4/doebestpractice_052804.pdf). | Kept. Deliberately high so that defects appear within about 10 parts. |
| Lathe $2.00/s, VMC $2.20/s | Typical US rates are about [$80/h turning and $85/h 3-axis milling](https://swivl.tech/cost-guide/machining-and-manufacturing). | The order and ratio fit. If 1 s stands for 1 minute, both are about 50% high. The other bays' rates are estimates. |

## Simplifications to know about

- **Gear shaft:** real ones also need [teeth cut, heat treatment and grinding](https://www.wikipedia.org/wiki/Gear_manufacturing). The game stops at turning.
- **Queue order:** four rules: first in, earliest due date, shortest job, same setup. Grouping by setup saves changeovers but can hurt due dates ([trade-off](https://akturk.bilkent.edu.tr/ie573/lot1.pdf)), and the game shows the same. Parts take a bay about the same time here, so "shortest job" means the order with the fewest parts left.
- **Estimates:** cycle times, changeover length, prices, the 30% late penalty, holding cost, breakdown timing, and the effect of poka-yoke and TPM.

Every number above can be changed on the Settings page, apart from the 4 s cold-strike penalty, defect types and travel speeds.
