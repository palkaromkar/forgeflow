# Assumptions check

What the game assumes, what sources say, and what changed. Checked December 2026. Rows marked **read** come from the source itself: Lincoln's guide, the forging table and the scrap survey. The rest come from search extracts, where the search merged several sources, so some links are the most likely source of a figure rather than a confirmed one. Open the link before quoting a number. Items marked **estimate** have no source.

## Process windows

| Game | Evidence | Result |
|---|---|---|
| Forge steel at 1,100 to 1,230 °C | **Read:** [4140 shaft steel](https://forgestarter.com/reference/forging-temperature-table/) works at 870–1,200 °C and must not pass 2,300 °F (1,260 °C). Mild steel works at 870–1,260 °C. It is a hobby forging site. Suppliers put 1045 at 1,100–1,200 or 1,150–1,230 °C. | **Changed** from 1,250 °C. The top sits between 4140's working limit and its overheating limit. The game asks for the starting heat, so its low end is well above the 870 °C where work should stop. |
| Cold strike adds 4 s at the lathe | Reasoning: cold steel resists the press, so the dies don't close fully and more stock is left. | **Reworded.** The 4 s is an estimate. |
| Pour A356 at 680 to 750 °C | Liquidus is about [615 °C](http://www.scielo.br/j/mr/a/5H6mZdxc36J3w6D7ZSXLPbS/?lang=en). Studies pour sand moulds near 700 °C, and one reports porosity and dross above 760 °C. | Kept. The old "metal froze at 680 °C" message was wrong and now says "too cool to fill the mould". |
| Weld steel at 14 to 19 IPM, 40 CFH | **Read:** Lincoln Electric guide C4.200, p. 68. 1/4 in fillet on 5/16 in plate, axial spray: 14 to 19 IPM, 90% argon and 10% CO₂ at 35 to 45 CFH. | Speed confirmed. Gas **changed** from 26 CFH, which only suits short-circuit transfer (25 to 35 CFH, p. 67). |
| Weld aluminium at 24 to 30 IPM, 40 CFH | **Read:** same guide, p. 77. Plate up to 1/4 in: 24 to 30 IPM. Argon at 40 CFH for 1/4 in, flat. | **New.** The Valve Body is cast aluminium but was welded at the steel speed. |
| Chip load 0.08 to 0.13 mm | 1/2 in carbide: about 0.08 mm in mild steel, [0.10 mm and up](https://workforce.libretexts.org/Sandboxes/a072766d-16cb-4dbc-9dd2-2f3c784c59e6/Introduction_to_Machining/09%3A_Manual_Vertical_Milling_Machines/9.09%3A_Spindle_Speed_Feed_Rate_Depth_Of_Cut_And_Finish_Allowances) in aluminium. | Kept. |
| Press bearing at 14 to 20 kN | Calculated: 50 mm bore, 27 mm wide, 0.12 friction, 29 to 41 µm interference. Bearings go [on the inner ring, against a shoulder](https://cdn.skfmediahub.skf.com/api/public/0901d1968024f02a/pdf_preview_medium/0901d1968024f02a_pdf_preview_medium.pdf). | **Changed** from pressing the shaft straight into the housing at 20 to 27 kN. Many shops would heat a bearing this size instead. |

## Lean and job-shop rules

| Game | Evidence | Result |
|---|---|---|
| SMED cuts changeover by 55% | CNC studies report [57%](https://reference-global.com/download/article/10.2478/mspe-2025-0044.pdf), and 61%, 52% and 12% across three machines. The often quoted 70–90% was [not fully supported](https://vtechworks.lib.vt.edu/server/api/core/bitstreams/3c83117e-5335-4760-b55f-cd6a15e684d3/content) in one thesis. | **Changed** from 65%. |
| Kanban caps each bay | Lancaster researchers write that Kanban does [not typically apply](https://eprints.lancs.ac.uk/id/eprint/79388) to make-to-order job shops, and review ConWIP, POLCA and COBACABANA as alternatives. | Kept, and the card says this is a shared cap for any part. In our balance runs it hurts on the longest routes. |
| Value-added share of 20 to 50% | One consultancy reports touch time [typically under 10%](https://qrminstitute.org/qrm/) of lead time. | Kept, since a 3-minute shift can't show days of queueing. The value stream map now says so. |
| 6 to 12% of runs go wrong at each bay | **Read:** in the 2006 [American Machinist survey](https://www.americanmachinist.com/archive/features/article/21893539/the-never-ending-quest-reducing-scrap-and-rework), 94.7% of products at leading shops and 94.1% at others passed final inspection first time. Scrap and rework cost 4.6% and 7.8% of sales. Foundry scrap runs 0.5 to 25%. | Kept. Deliberately high so that defects appear within about 10 parts. On Auto-Run without lean tools the game passes 84% at QC. Setting every bay to 1% in Settings gives 93%, close to the survey. The rest is bad raw stock, set at 7% (an estimate). |
| Lathe $2.00/s, VMC $2.20/s | Typical US rates are about [$80/h turning and $85/h 3-axis milling](https://swivl.tech/cost-guide/machining-and-manufacturing). | The order and ratio fit. If 1 s stands for 1 minute, both are about 50% high. The other bays' rates are estimates. |

## Global estimate

No measured worldwide average was found for OEE or scrap. The Settings level "Global estimate" is a fit to the figures below. All of them were seen as search summaries, not opened, and most come from the US and Europe.

| Topic | Published | In the global estimate |
|---|---|---|
| OEE | Sweden: 51.5% across 98 companies and [65% across 23](https://research.chalmers.se/en/publication/246913). US machining survey: 65%, and 73% at top shops. The 85% "world class" figure is a target, not an average. | About 62% at the bottleneck |
| Scrap and rework, machining | [2 to 3% of sales](https://www.americanmachinist.com/archive/features/article/21895573/12-key-performance-benchmarks), US, around 2006–08 | About 2% of parts scrapped, without casting |
| Scrap, casting | [7% average across 11 South African foundries](https://ieomsociety.org/proceedings/2023zambia/124.pdf) | 5 to 8% with casting in the route |
| Changeover | 52 to 90 min survey medians in US machine shops, [Top Shops](https://www.mmsonline.com/articles/top-shops-secrets-to-success). SMED cases save 12 to 79%. | Three times the default |
| Rush premium | 20 to 50%, vendor and forum figures | 30% |

## Assembly and OEE

Machines get OEE. The assembly bench does not: it shows gearboxes built, seconds waiting for a housing, a shaft or both, and first-pass yield. IndustryWeek writers call OEE on manual lines [overkill](https://www.industryweek.com/operations/article/22028642/taking-oee-to-manual-assembly) and keep it for [machine-controlled assembly](https://www.industryweek.com/companies-amp-executives/revisiting-oee). At least one vendor disagrees and uses it for manual stations too. These were seen as search extracts, not opened.

## Tolerances

| Game | Evidence | Result |
|---|---|---|
| Ø50 limits: IT8 ±0.020, IT9 ±0.031, IT11 ±0.080 mm | [ISO 286](https://host.engineersedge.com/international_tol.htm) at 30–50 mm: IT8 39, IT9 62, IT11 160 µm in total | Kept. IT8 is rounded from ±0.0195. |
| Turning holds IT8 to IT11 | Supplier tables: IT7–9 finish turning, IT9–11 general | Kept |
| Bearing seat p6, +26 to +42 µm, on a bore of −12 to 0 µm | p6 is confirmed for a 50 mm shaft. The bore limit is from memory (normal class). | Overlap of 26 to 54 µm, around the 29 to 41 µm used for the press force |
| Holes within 0.10 mm of centre | Drawn as a Ø0.2 position zone, since position tolerance is a diameter | The limit is an estimate |
| Good diameters grow as the tool wears | Reasoning: a worn edge cuts less | The amount is an estimate |

## From a working job shop

Reported in conversation by one mid-sized shop in India, December 2026. Compared with the published figures above, its OEE is high and its changeovers are short, so it is a well-run shop and not an average one.

| What they said | In the game |
|---|---|
| They track machines by OEE | The debrief shows availability, performance, quality and OEE for each machine, with its biggest loss. It counts only the time a machine had work, and shows loading separately. |
| OEE is about 70 to 73%, lost mostly to availability or quality, because planning keeps machines loaded | With no lean tools on Auto-Run, the bottleneck averages 73% on Training (87% availability, 98% performance, 86% quality) and 80% on Shop in India. Not tuned to match. |
| Changeovers run from a few minutes to almost half an hour | Changeover grows with the part: half the usual time for a bushing, 2.25 times for a complex custom part. That is a spread of about 4.5 to 1. The real one is wider. |
| A complex part can take a few hours, including CAD, tolerance and CNC programming work | "Complex" custom parts take twice a typical part's time. The real gap is far larger and would not fit a three-minute shift. Design and programming time is not modelled. |
| Due date decides mostly, and sometimes customers who pay a premium | New queue rule: premium, then due date. Rush orders pay 25% more, which is an estimate and can be changed in Settings. |
| Weekly planning: next week is almost fixed, the week after is flexible | "Weekly plan" contract: firm orders must start this week, flexible ones can wait. A waiting part costs four times the normal holding rate there, because a minute stands for a day (an estimate). In other contracts: Firm orders show 45 s before they arrive. Rush orders still arrive unannounced. |
| Time per part depends on complexity. A skilled worker makes a small bushing within a minute. | Each part has a time factor, from 0.6 for a bushing to 1.2 for a valve body. The bushing being quick comes from the shop. The other factors are estimates. |
| Order sizes vary. Simple orders can ship the same day, depending on capacity and backlog. | Already so: every order ships within the shift if the queues allow it. |
| Almost 5% of parts scrapped, but under 1% on some | "Shop in India" in Settings sets every bay to 1% defects and gives each part its own risk, from 0.1 for a bushing to 1.7 for a valve body. Overall it scraps about 5%, and simple parts under 1%. Which parts are easy or hard is an estimate. The Training default scraps about 12%. |

## Simplifications to know about

- **Gear shaft:** real ones also need [teeth cut, heat treatment and grinding](https://www.wikipedia.org/wiki/Gear_manufacturing). The game stops at turning.
- **Queue order:** five rules: first in, earliest due date, premium then due date, shortest job, same setup. Grouping by setup saves changeovers but can hurt due dates ([trade-off](https://akturk.bilkent.edu.tr/ie573/lot1.pdf)), and the game shows the same. "Shortest job" means the order with the least work left at that bay.
- **Rush orders:** the player can decline one before it starts. It costs only the lost sale. A real customer might order less in future, which the game leaves out.
- **Weekly capacity:** an order's whole workload counts on the day it starts, although it may run into the next. The 85% warning is a rule of thumb.
- **Estimates:** cycle times, changeover length, prices, the 30% late penalty, holding cost, breakdown timing, and the effect of poka-yoke and TPM.

Every number above can be changed on the Settings page, apart from the 4 s cold-strike penalty, defect types and how fast parts are carried.
