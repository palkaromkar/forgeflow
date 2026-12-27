# ForgeFlow — Final Pre-Build Validation, Lean Math & Engineering Spec

> **Later corrections and sources: see [assumptions.md](assumptions.md).**
>
> **Purpose:** Single Source of Truth before we build Phase 1. Every formula, tolerance, temperature, cost ledger line, and Lean concept below is checked against real **ISO 286-1**, **ISO 1302**, **Lean Manufacturing**, and **workshop practice** so zero fake or contradictory numbers appear in the app.

---

## 1. Audit Fixes Found & Locked Before Build

| # | Earlier Draft Issue | Verified Fix (Locked for Code) |
| :--- | :--- | :--- |
| **1** | `Ø 50 ±0.02 mm` was labeled *IT6* and `±0.05 mm` was labeled *IT9* | **Corrected to exact ISO 286-1 (`>30 to ≤50 mm` band):** `IT6 = 16 µm`, `IT7 = 25 µm`, `IT8 = 39 µm`, `IT9 = 62 µm`, `IT11 = 160 µm`. Standard lathe turning realistically holds **`IT11 (±0.080)`**, **`IT9 (±0.031)`**, and **`IT8 (±0.020)`** *(with `IT6–IT7` noted as future Grinding/Reaming bay!)*. |
| **2** | Early UX note had Forging at `950–1,080°C`, while Section 9 had `1,100–1,230°C` | **Locked to carbon-steel hot forging:** initial **`1,100–1,230°C`**, never finish below **`850–900°C`**. |
| **3** | *Spacer Bushing* showed `Ra ≤ 6.3 µm` in demo vs. `Ra ≤ 3.2 µm` in spec | **Locked:** *Spacer Bushing* = **`Ø 50.000 ±0.080 mm (js11 / IT11)`, `Ra ≤ 3.2 µm`** — follows universal **Rough → Fine** Lathe rule. |
| **4** | Mockup showed generic `"Wasted 1x Lathe run (-$45)"` | **Locked to exact ledger math:** every cost number in-game is computed strictly from `time × station_rate + material + rework + WIP_holding + coolant`. |

---

## 2. Exact Engineering Parameters (Used Directly by Game Engine)

### A. Lathe Turning — Universal 2-Pass Rule (ISO 286-1 Symmetric `js` Grades for Ø 50 mm)
*(We use symmetric `js` grades so the nominal target `50.000 mm` sits cleanly in the center of the tolerance bar — with an optional `"H/h Shaft-Hole Fit"` tooltip showing how `h9/h11` shifts downward in real drawings!)*

| Part | ISO Grade | Total Width (`IT`) | Drawing Limits (`Ø 50 mm`) | Target $R_a$ | Required Lathe Passes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Spacer Bushing** | `js11` (**IT11**) | `160 µm` | `50.000 ±0.080 mm` (`49.920–50.080`) | `≤ 3.2 µm` | **Rough** (`0.30–0.50` allow.) → light **Fine** |
| **Hydraulic Flange** | `js9` (**IT9**) | `62 µm` | `50.000 ±0.031 mm` (`49.969–50.031`) | `≤ 1.6 µm` | **Rough** → **Fine** (sharp tool) |
| **Gear Shaft / Journal** | `js8` (**IT8**) | `39 µm` | `50.000 ±0.020 mm` (`49.980–50.020`) | `≤ 0.8 µm` | **Rough** → **Fine** + **Coolant ON + Wear < 60%** |

- **Rough Pass:** `850 RPM`, `f = 0.35 mm/rev`, `MRR = High`, produces `Ra 6.3–12.5 µm` (visible tool marks), stops at **`50.30–50.50 mm` finishing allowance**.
- **Fine Pass:** `1,850 RPM`, `f = 0.06 mm/rev`, low MRR, achieves `Ra 0.7–1.6 µm` (smooth sheen). Tool wear > `60%` or dry cut (`Coolant OFF`) degrades $R_a$ and risks chatter failure even at exact diameter!

### B. Primary Shaping / Joining Bays (Single Focused Pass → Allowance to Lathe/QC)
- **Sand Casting (A356 Aluminum):** Melt `557–613°C`; pour window **`680–750°C`** *(optimal finish `680–700°C`)* + laminar fill rate → leaves `+2.0 mm` radial machining allowance.
- **Closed-Die Forging (Carbon Steel):** Initial **`1,100–1,230°C`**, min finish **`850°C`** → near-net shape + flash trim → leaves `+1.5 mm` allowance *(poor trim adds `+1.0 mm` extra Lathe roughing stock!)*.
- **Welding (MIG / SMAW Fabrication):** Shielding gas **`35–45 CFH`**, MIG travel speed **`14–19 IPM` steel, `24–30 IPM` aluminium** → clean bead; precision faces route to **Lathe**, structural brackets route to **QC**.

---

## 3. Exact Lean & Six Sigma Simulation Math (Zero Fake Numbers)

> **Time Scale:** During gameplay, **`1 s` = `1 real game second`** (so a `180 s` Quick Shift or `360 s` Workshop Round obeys every formula literally with **exact, verifiable numbers** in real time!). *(Facilitators can optionally toggle display label to `simulated minutes` in Workshops if desired.)*

| Lean Metric | Exact Formula in Engine | Why It Matters |
| :--- | :--- | :--- |
| **Takt Time** | $T_k = \dfrac{\text{Shift Time (s)}}{\text{Customer Demand (pcs)}}$ | Sets required pace. Stations with effective cycle time $> T_k$ are visibly flagged as **Bottlenecks**. |
| **Throughput ($TH$)** | $TH = \dfrac{\text{Good Units Shipped}}{\text{Shift Time (s)}}$ *(also shown as pcs/min)* | Actual output rate delivered to customer. |
| **Lead Time ($LT$)** | Mean of `(Dispatch Time − Release Time)` per shipped unit | Measures true customer wait from raw release to truck. |
| **Little's Law Check** | $WIP \approx TH \times LT$ | Debrief explicitly verifies & displays Little's Law (`Avg WIP ÷ TH ≈ LT`) so players see *why* cutting WIP cuts Lead Time! |
| **Process Cycle Efficiency (PCE)** | $PCE = \dfrac{\text{Value-Added Time (VA)}}{\text{Total Lead Time (LT)}} \times 100\%$ | Typical Push shop: **~15–22%** VA (most time is waiting!). Kanban flow lifts it to **~40–60%**. |
| **First-Pass Yield (FPY)** | $FPY_i = \dfrac{\text{Units Passing Station } i \text{ First Try}}{\text{Units Entering Station } i}$ | Local station quality (excludes rework cheating). |
| **Rolled Throughput Yield (RTY)** | $RTY = \prod_{i=1}^{n} FPY_i$ | **Compounding defect pain!** e.g., `0.85 × 0.90 × 0.92 × 0.95 = 66.9%`! |
| **OEE (Per Station)** | $\text{Avail} \times \text{Perf} \times \text{Qual}$ *(each clamped `0–100%`)* | Shows hidden losses from breakdowns/changeovers (A), idle/slow pace (P), and defects/rework (Q). |

### Exact Shop-Floor Cost Ledger (Fully Reconciled P&L)

Every round computes profit strictly from these additive terms (USD global / INR option toggled cleanly):

| Line Item | Exact Calculation | Example (`\$`) |
| :--- | :--- | :--- |
| **Gross Revenue** | `Passed Units × Unit Price` | `6 × \$220 = +\$1,320` |
| **Late Penalty** | `−30% × Late Unit Price` | `2 late × −\$66 = −\$132` |
| **Raw Material Cost** | `ALL Released Units × Material Cost` *(includes scrap!)* | `8 × \$45 = −\$360` |
| **Machine / Energy Cost** | `Busy Seconds × Station Rate/s` *(Cast \$1.5/s, Forge \$1.8/s, Lathe \$2.0/s, Weld \$1.6/s, QC \$1.0/s)* | `−\$248` *(incl. `\$30` wasted on bad casting!)* |
| **Rework Cost** | `Reworked Units × Extra Station Cost` | `1 × \$32 = −\$32` |
| **WIP Holding Cost** | `Avg WIP × \$2.50 × (Shift Mins)` | `10 pcs × \$2.50 × 3 = −\$75` |
| **Coolant / Consumables** | `Lathe/Weld Active Seconds × Fluid/Gas Rate` | `−\$24` |
| **Net Profit** | **Exact sum of all rows above** | **`+\$449`** |

### Worked Validation Example: Round 1 (Push) vs. Round 2 (Kanban Cap 3 + Jidoka)
*(180 s Quick Shift, Demand = 9 pcs → **Takt Time = 20 s/pc**)*

| Metric | Round 1 (Push / Batch) | Round 2 (Kanban 3 + Jidoka) | Delta / Lean Proof |
| :--- | :--- | :--- | :--- |
| **Avg WIP** | `9.6 pcs` | `3.8 pcs` | **−60% inventory** |
| **Throughput ($TH$)** | `0.067 pcs/s` (`4.0/min`) | `0.072 pcs/s` (`4.3/min`) | `+8%` |
| **Mean Lead Time ($LT = WIP/TH$)** | **`143 s`** *(checks Little's Law!)* | **`53 s`** *(checks Little's Law!)* | **−63% lead time!** |
| **Value-Added Time (VA)** | `24 s` | `24 s` | Same physical work |
| **PCE (VA ÷ LT)** | `16.8%` | **`45.3%`** | **2.7× flow efficiency!** |
| **Line RTY** | `0.84 × 0.90 × 0.91 = 68.8%` | `0.92 × 0.96 × 0.96 = 84.8%` | `+16 pts` (less rework/waste) |
| **Wasted Lathe Cost (bad upstream)** | `\$60` *(2 bad castings machined)* | **`\$0`** *(Jidoka stopped at source!)* | **−100% hidden-factory waste** |

---

## 4. Contextual Lean Info Layer (Learn Without Clutter)

Instead of dumping a textbook wall on screen, Lean knowledge surfaces **right where the action happens**:

1. **8 Wastes (`DOWNTIME`) Live Tags in Debrief:** Automatically flags which wastes actually occurred in the player's shift:
   - **D**efects *(porosity, cracks, bad $R_a$, weld fusion)*
   - **O**verproduction *(releasing batches beyond Kanban / customer demand)*
   - **W**aiting *(downstream bay starved while upstream changes over)*
   - **N**on-utilized Talent *(leaving skilled operator idling or wrong Auto-Run choice)*
   - **T**ransportation *(long route travel across non-cellular bay layout)*
   - **I**nventory *(pallets overflowing yellow floor line → exact WIP holding `\$` lost!)*
   - **M**otion *(frequent unorganized part-type changeovers)*
   - **E**xtra Processing *(polishing an IT11 Spacer Bushing to IT8 `$R_a$ 0.8` when drawing only requires `$R_a$ 3.2`!)*
2. **Micro Info Pills (`ⓘ`) on Key Terms:** Tapping tiny `ⓘ` next to **Takt**, **Kanban**, **Jidoka**, **SMED**, **OEE**, **RTY**, or **IT9** pops a **2-line plain-English card + formula** (no leaving the screen!).
3. **Yamazumi Line-Balance Bars in Debrief:** Simple horizontal bars per station stacked by **Value-Added / Changeover / Rework**, with a vertical red **Takt Time line** so anyone instantly spots the bottleneck.
4. **Compact "Lean Cheat Sheet" Drawer:** Optional icon in the top bar for students/trainees referencing ISO 286 grades, Little's Law, and `DOWNTIME`.

---

## 5. Final Pre-Build Checklist (All Green ✅)

- [x] **Exact ISO 286-1 (`>30–50 mm`)** & **$R_a$** numbers verified and aligned across docs.
- [x] **Carbon steel Forging (`1,100–1,230°C` / ≥`850°C`), A356 Casting (`680–750°C`), MIG Welding (`35–45 CFH` / `14–19 IPM` steel, `24–30 IPM` aluminium)** verified.
- [x] **Single primary pass** for Cast/Forge/Weld → **mandatory 2-pass Rough → Fine** at Lathe.
- [x] **Little's Law, Takt Time, PCE, FPY/RTY, OEE & exact P&L Ledger** all reconciled mathematically.
- [x] **Light-first Sunlit Isometric Campus** + **Macro ↔ Micro Drill-Down (Tactical Pause default in Solo, Live 1× in Multiplayer)**.
- [x] **8 Wastes (`DOWNTIME`) + contextual `ⓘ` Lean glossary** built into UI without cluttering the canvas.
- [x] **Ready to build Phase 1 Playable Web App** (`React + TypeScript + Vite + Tailwind`, Capacitor-ready for Android)!
