# ForgeFlow — Gameplay Flow Blueprint

> **Goal of this doc:** Lock down *exactly how the game plays* from launch to end-of-shift (and across rounds) before we design screens/UX or write code.

---

## 1. High-Level Game Flow (Launch → Rounds → Progression)

```mermaid
flowchart TD
    Start["Launch App / Web"] --> Mode{"Choose Mode"}
    Mode -- "Solo Shift" --> PickShift["Pick Shift / Contract"]
    Mode -- "Join Room" --> Code["Enter 6-Char Code + Pick Bay Role"]
    Mode -- "Host Workshop" --> Setup["Facilitator Picks Bays, Orders & Rules"]

    PickShift --> Prep["Briefing Card (3 sec): Goal, Active Bays, Takt"]
    Code --> Prep
    Setup --> Prep

    Prep --> Shift["ACTIVE SHIFT (2–5 min)\nMacro Campus View + Drill-Down Stations"]
    Shift --> Debrief["END-OF-SHIFT DEBRIEF\nProfit, Lead Time, WIP, FPY, Bottleneck"]

    Debrief --> Choice{"What Next?"}
    Choice -- "Solo: Cash In" --> Expand["Unlock Next Bay / Upgrade Tool"]
    Choice -- "Workshop: Next Round" --> Kaizen["Enable Lean Tools (Kanban, SMED, Jidoka)"]
    Expand --> Prep
    Kaizen --> Prep
    Choice -- "Share / Export" --> Report["PDF / CSV / Share Card"]
```

---

## 2. Core Shift Loop (Minute-to-Minute Action)

Every shift is built around **Customer Orders** moving across only the **active bays** needed by that part.

```mermaid
flowchart TD
    O["1. Order Ticket Arrives\n(Part, Qty, Route, Deadline, Payout)"] --> R{"2. Release Raw Stock\n(Push vs. Kanban Rule)"}
    R -- "Push Mode" --> Flood["Dump batch freely into queue"]
    R -- "Kanban Mode" --> Cap["Wait until downstream WIP slot is open"]

    Flood --> Travel["3. Part Moves to Next Station in Route"]
    Cap --> Travel

    Travel --> Run{"4. Process at Station Node"}
    Run -- "Hands-On Mode" --> Mini["Double-click / Tap Open\n5–12s mini-game sets quality"]
    Run -- "Quick Auto-Run" --> Auto["Timer runs based on Cycle, Setup & Tool Wear"]

    Mini --> Stamp["Quality Tag Stamped\n(Good / Minor Defect / Major Defect)"]
    Auto --> Stamp

    Stamp --> More{"More stations\nin part route?"}
    More -- "Yes" --> Travel
    More -- "No" --> QC["5. QC / Inspection Bench"]

    QC -- "PASS" --> Dock["Load Dispatch Truck\n+ Revenue & On-Time Bonus"]
    QC -- "REWORK" --> Back["Route back to offending station\n(costs time & capacity!)"]
    QC -- "SCRAP" --> Bin["Scrap Bin\n(material + energy lost)"]
    Back --> Travel
```

### The Hidden-Defect Hook *(why QC & Jidoka matter!)*
- Normally, a defect created at **Casting** or **Forging** **travels invisibly** down the line until it hits **QC** (wasting Lathe & Welding time on a bad part!).
- Once a team unlocks **Jidoka (Inspection at Source)** in Round 2/3, stations immediately flag bad parts right when they happen — dramatizing *why catching defects early saves massive money*.

---

## 3. Concrete Walkthrough: One Order ("Hydraulic Flange × 3")

1. **Ticket lands:** `Hydraulic Flange · Qty 3 · Due 90s · \$180/pc` — Route: `Casting → Lathe → QC` *(skips Forging & Welding)*.
2. **Release:** Player taps **Release** at Raw Stock. In **Push mode**, all 3 drop immediately into Casting's queue; in **Kanban mode**, max 1–2 enter at a time.
3. **Casting:** Double-click **Casting** → pour molten metal inside `690–730°C` window. Piece #1 & #2 = good; Piece #3 poured cold → gets hidden **Porosity** tag.
4. **Lathe:** Parts roll onto Lathe's WIP pallet. If Lathe was just making *Gear Shafts*, player sees a **Changeover bar (6s)** before turning! Player opens Lathe → turns to `Ø 50.00 ±0.05 mm`.
5. **QC Bench:** Caliper + visual check catches Piece #3's porosity → **Scrap!** (Player loses material + Lathe time already spent). Pieces #1 & #2 hit **PASS** → forklift stacks them into the waiting truck.
6. **Truck departs:** Player earns `+\$360` revenue, `-\$95` scrap/cost, and sees **Lead Time & FPY** update live.

---

## 4. What Happens Inside Each Shift (Pacing & Friction)

To keep gameplay exciting without feeling chaotic:

| Mechanic | How It Plays | What It Teaches |
| :--- | :--- | :--- |
| **Shift Length Selector** | Choose **Quick Shift (2–3 min)** for mobile/warmups or **Workshop Round (5–8 min)** for deeper runs (custom up to 15 min for hosts) | Fits both casual play and seminar blocks |
| **Changeover (SMED)** | Switching part types (e.g., Bushing → Flange) triggers a setup timer at the machine | Batch-size tradeoff; setup reduction |
| **Tool Wear / Heat Drift** | After ~6–8 parts, Lathe accuracy window narrows or Forge cools → quick **Reset/Dress** action | Preventive maintenance (TPM) |
| **Rework Loops** | Oversize Lathe cut or weak weld bounces *back* to that station's queue ahead of profit | Hidden factory / capacity loss |
| **Rush / Disruption Event** | Mid-shift event (e.g., *Rush Order*, *Lathe Breakdown 12s*, *Alloy Delay*) | Resilience, buffer sizing |
| **Hands-On vs. Auto-Run Tradeoff** | Not a simple "good vs. bad" toggle — it's an **optimization choice** (see table below!) | Automation vs. flexibility; Jidoka need |

### Hands-On vs. Auto-Run: Realistic Engineering Tradeoffs

| Dimension | Hands-On (Skilled Operator) | Auto-Run (Standard / Automated) |
| :--- | :--- | :--- |
| **High-volume repeat orders** | Good, but slower & fatiguing under rush | **Faster & super consistent** repeatability |
| **Changeover / mixed custom jobs** | **Fast & adaptable** (short setup) | **Longer setup/programming** penalty |
| **Bad raw stock / tolerances** | Player spots & compensates immediately | **Poor anomaly recovery** — can churn out a batch of defects fast until Jidoka/QC catches it! |
| **Best strategy** | Use on **complex, custom, rush, or tight-tolerance** orders | Use on **stable, repeat, low-mix** runs *(pair with Jidoka!)* |

---

## 5. Product Complexity Catalog & Modular Progression

Orders scale smoothly from simple single-station machined parts up to **real fabrications and multi-operation assemblies**:

| Complexity Tier | Active Campus Bays | Sample Products & Routes | New Challenge / Defect |
| :--- | :--- | :--- | :--- |
| **Tier 1 · Simple Turned** | `Lathe → QC` | • **Spacer Bushing** (`Lathe → QC`)<br>• **Threaded Pin / Stud** (`Lathe → QC`) | Tolerance window, tool wear |
| **Tier 2 · Forged + Turned** | `+ Forging Bay` | • **Forged Gear Shaft** (`Forge → Lathe → QC`)<br>• **Connecting Rod Blank** (`Forge → Lathe → QC`)<br>• **Hex Flange Bolt** (`Forge → Lathe → QC`) | Billet heat window, **first Changeover**, forging flash slows Lathe |
| **Tier 3 · Welded Fabrication** | `+ Welding Booth` | • **Chassis Mounting Bracket** (`Forge → Weld → QC`)<br>• **Exhaust Pipe Elbow** (`Weld → QC`)<br>• **Steel Base Frame** (`Weld → QC`) | **Branching routes**; shared Forging bottleneck; undercut / weak weld |
| **Tier 4 · Cast + Machined** | `+ Casting Foundry` | • **Hydraulic Flange** (`Cast → Lathe → QC`)<br>• **Pump Impeller Housing** (`Cast → Lathe → QC`)<br>• **Brake Caliper Body** (`Cast → Lathe → QC`) | Furnace batch temptation; **hidden porosity** discovered late at QC! |
| **Tier 5 · Complex Multi-Op & Sub-Assembly** | **All 4 Bays Active** | • **High-Pressure Valve Body** (`Cast → Lathe → Weld → QC`)<br>• **Flanged Pipe Spool** (`Cast Flange + Pipe → Weld → QC` sub-assembly!)<br>• **Gearbox Housing** (`Cast → Forge Rib → Lathe → Weld → QC`) | Multi-part kitting, tight deadline penalty, rush mix, high profit & scrap risk |

> **Hidden Defects → Jidoka (Confirmed):** Casting porosity, forging cracks, and weak welds stay **invisible** as parts travel downstream in Round 1 (exposing the cost of wasting Lathe/Weld time on scrap). Unlocking **Jidoka (Inspection at Source)** in later rounds flags bad parts *the moment they occur* with an immediate floating stop/alert icon.

---

## 6. Solo vs. Multiplayer Workshop Differences

| Aspect | Solo Mode (Web / Android) | Multiplayer Workshop (Zensimu-Style) |
| :--- | :--- | :--- |
| **Who runs stations?** | 1 player drills into bays (+ Auto-Run on suitable repeat bays) | 1 player per bay (or 2+ teams racing side-by-side) |
| **Clock on Drill-Down** | **Auto-Pause default** (modeled after *Jacksmith* & *Two Point*) — optional `0.5×` or `Live` setting! | **Always Live 1×** (Facilitator controls global Pause) |
| **Shift Length** | **Quick (2–3 min)** or **Standard (5–8 min)** | **Quick (3 min)**, **Workshop (5–8 min)**, or custom |
| **Events** | Scripted escalating shift curve | **Live Facilitator Controls** (Pause, Breakdown, Rush Order) |
| **Progression** | Spend Profit to unlock bays, products & upgrades | Round 1 (**Push**) → Round 2 (**Kanban**) → Round 3 (**Kaizen**) |
| **Win Condition** | Beat Shift Revenue / Yield target (1–3 Stars) | Highest Team Profit / Lowest Lead Time / Best FPY |

---

## 7. Fail States, Clock Research & Edge Cases

### How Top Simulation Games Handle Drill-Down Clocks
- ***Jacksmith* / *Two Point* / *RimWorld* / *Project Hospital* (Tactical Pause):** Pausing the world when crafting a part or inspecting a station **keeps players calm, thoughtful, and accurate** — critical on mobile screens and for educational precision.
- ***Overcooked* / *PlateUp!* (Always Live):** Creates exciting multiplayer urgency when every player owns **one** station — terrible when 1 solo player has to click 4 stations + trace a weld seam on a phone.
- **Our Best-of-Both Rule:** **Solo defaults to Tactical Pause inside a station workbench** (optional `0.5× Slow-Mo` / `Live 1×` toggle for arcade challenge). **Multiplayer stays Live 1×** (each player runs their own bay!).

### Other Edge Cases
- **No hard mid-shift Game Over in Workshops:** Everyone finishes together for the debrief. Solo lets you **Retry Shift** immediately with a 1-line diagnosis (*"Bottleneck: Forging queue peaked at 8 — try Kanban cap 3 or Auto-Run on Bushings"*).
- **Infinite Rework Loop:** A part can only be reworked **once**; a second QC fail auto-scraps it.
- **Missed Deadline:** Still ships with a **−30% late penalty** so players visibly feel lead-time pain.
- **AFK / Disconnected Player (Multiplayer):** Facilitator flips that bay to **Auto-Run (Bot)** in 1 click.

---

## 8. Alignment Status — Locked ✅
- [x] **Solo Drill-Down Clock:** Tactical Pause default (+ optional `0.5×` / `Live` challenge toggle), inspired by *Jacksmith* & *Two Point*.
- [x] **Hidden Defects → Jidoka:** Defects stay invisible until QC in Round 1; Jidoka unlocks source detection later.
- [x] **Hands-On vs. Auto-Run:** Real engineering **optimization tradeoff** (repeatability/speed on long runs vs. flexibility/anomaly detection on custom/variable runs).
- [x] **Shift Lengths:** Both **Quick (2–3 min)** and **Workshop (5–8 min)** options (custom for hosts).
- [x] **Multi-Product Complexity Ladder:** 5 tiers from *Spacer Bushing* up to *Welded Steel Frames*, *Hydraulic Flanges*, *Flanged Pipe Spools*, and *Valve Bodies*.

Next step: **UX & Screen Flows** → see `ux_screen_flows.md`.

---

## 9. Manufacturing Technology Accuracy (Primary Pass → Machining Finish)

To reflect **real shop-floor discrete manufacturing** (*ISO 286 Limits & Fits*, *ISO 1302 Surface Roughness $R_a$*), **only Lathe Turning uses a mandatory 2-pass Rough → Fine cut** — **Casting**, **Forging**, and **Welding** are **single focused forming/joining passes** that leave **machining allowance** for the Lathe whenever exact mating dimensions or smooth $R_a$ finishes are required.

### Global Lathe Rule (Applies to ALL Turned Products)
Every turned part executes **two mandatory passes** so players learn genuine workshop discipline:
1. **Pass 1 — Roughing (Coarse):** `~850 RPM`, `f = 0.35 mm/rev` → fast bulk stock removal down to the **`0.30–0.50 mm` finishing allowance** (`Ra 6.3–12.5 µm`, visible scallop marks).
2. **Pass 2 — Finishing (Fine):** `~1,850 RPM`, `f = 0.06 mm/rev` → smooth final cut hitting **both** the drawing **`Ø ±tol`** AND required **`Ra`** (`0.8–3.2 µm`). *(Even simpler parts like Spacer Bushings run Rough → Fine — just with wider tolerances on lower tiers!)*

| Part Example (Ø 50 mm Nominal) | ISO 286-1 Grade | Exact Symmetric Tolerance | Required Surface Finish ($R_a$) | Finishing Condition |
| :--- | :--- | :--- | :--- | :--- |
| **Spacer Bushing** | `js11` (**IT11**, 160 µm) | `±0.080 mm` | `Ra ≤ 3.2 µm` | Rough to allowance → light Fine pass |
| **Hydraulic Flange** | `js9` (**IT9**, 62 µm) | `±0.031 mm` | `Ra ≤ 1.6 µm` | Cast allowance → Rough → Fine + sharp tool |
| **Bearing Journal / Gear Shaft** | `js8` (**IT8**, 39 µm) | `±0.020 mm` | `Ra ≤ 0.8 µm` | Forged allowance → Rough → Fine + **Coolant ON + Wear < 60%** *(IT6–7 = Grinding)* |

### Process Standards Matrix (All 5 Stations)

| Station | Process Model | Core Control Window | Real Failure Modes (Visible vs. Hidden) |
| :--- | :--- | :--- | :--- |
| **Sand Casting** *(A356 Aluminum)* | **Single Primary Pass** (leaves machining allowance for Lathe) | Hold melt at **`680–750°C`** *(best finish `680–700°C`)* + steady laminar pour | • **Too cold (<680°C):** cold shut / misrun<br>• **Too hot (>750°C):** rough surface & *hidden gas porosity*<br>• **Turbulent pour:** *hidden shrinkage cavity / inclusions* |
| **Closed-Die Forging** *(Carbon Steel)* | **Single Primary Pass** (near-net shape + flash trim, leaves allowance for Lathe) | Heat billet to **`1,100–1,250°C`**; never finish below **`850–900°C`** | • **Too cold (<850°C):** *hidden internal/surface cracks*<br>• **Overheated (>1,250°C):** grain growth / burning (`■ SCRAP`)<br>• **Excess flash:** adds extra Lathe roughing stock! |
| **Welding** *(MIG / SMAW Fabrication)* | **Single Joining Pass** *(sent to Lathe afterward when mating faces need tight tolerance; straight to QC for structural brackets)* | Shielding gas **`22–30 CFH`** + steady travel speed (**`14–19 IPM`** MIG) | • **Too fast / low heat:** *hidden lack of fusion / undercut*<br>• **Too slow / high heat:** burn-through / distortion<br>• **Gas off / dirty joint:** weld porosity |
| **Lathe Turning** | **Mandatory 2-Pass: Rough → Fine** *(achieves final drawing size & $R_a$ after Cast/Forge/Weld!)* | Rough (`850 RPM`, `f=0.35`) to **`0.30–0.50 mm` allowance** → Fine (`1,850 RPM`, `f=0.06`) to `Ø ±tol` & `Ra` | • Oversize (`▲ REWORK`)<br>• Undersize (`■ SCRAP`)<br>• Rough finish $R_a$ / chatter from rough pass, dull tool, or dry cut |
| **QC & Metrology** | **Inspect & Route** (Dimensional + $R_a$ + NDT) | Micrometer / Go–No-Go gauge + $R_a$ comparator + X-ray / dye-penetrant scan | • Reveals hidden Casting porosity, Forging cracks, & Weld lack-of-fusion — *explicitly shows wasted Lathe time!* |




