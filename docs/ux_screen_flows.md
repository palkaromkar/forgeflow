# ForgeFlow — UX & Screen Flow Blueprint

> **Design North Star:** Sunlit isometric campus fills **75–85% of the screen**, surrounded by **slim translucent floating HUD pills** — crisp, airy, projector-readable, and thumb-friendly on Android. No cluttered dashboard walls.

### Visual UI Mockups (All 5 Core Screens)

````carousel
![Screen 1 — Home / Title Screen](/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/f57adf9b-7e1e-4daa-a69e-2dd63bc21fe3/ux_home_screen_1798223789526.jpg)
**Screen 1 · Home:** Live sunlit campus behind zero-clutter entry buttons (`Play Solo Shift`, `Join Room`, `Host Workshop`).
<!-- slide -->
![Screen 5 — Main Gameplay: Macro Sunlit Campus](/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/f57adf9b-7e1e-4daa-a69e-2dd63bc21fe3/ux_macro_campus_1798223799219.jpg)
**Screen 5 · Macro Campus:** Slim floating pills, physical WIP pallets, route-icon order tickets, and expandable `+ Expand: Casting` floor footprint.
<!-- slide -->
![Screen 6A — Lathe Bay Micro Workbench](/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/f57adf9b-7e1e-4daa-a69e-2dd63bc21fe3/ux_lathe_workbench_1798223796687.jpg)
**Screen 6A · Lathe Workbench:** Tactical Pause over blurred campus, `Hands-On | Auto-Run` toggle, `Tool Wear`, live `50.18 mm` tolerance band, and ≥48dp thumb controls.
<!-- slide -->
![Screen 6B — QC Bench Hidden-Defect Reveal](/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/f57adf9b-7e1e-4daa-a69e-2dd63bc21fe3/ux_qc_bench_1798223843433.jpg)
**Screen 6B · QC Bench:** Cutaway scan reveals hidden casting porosity *after* machining (`Wasted 1x Lathe run`) with color+icon+text crate buttons.
<!-- slide -->
![Screen 7 — End-of-Shift Debrief & Kaizen Picker](/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/f57adf9b-7e1e-4daa-a69e-2dd63bc21fe3/ux_debrief_screen_1798223797531.jpg)
**Screen 7 · Debrief & Kaizen:** Tabular KPIs, bottleneck/hidden-porosity insight, Round 1 vs 2 comparison bar chart, and selectable Lean tool toggles.
````

---

## 1. Screen Map (Navigation Flow)

```mermaid
flowchart LR
    S1["1. Home / Living Campus Hero"] --> S2["2. Mode & Shift Picker\n(2–3m / 5–8m)"]
    S1 --> S3["3. Join Room\n(6-Char Code + Bay Pick)"]
    S1 --> S4["4. Facilitator Lobby\n(Bays, Products, Rules)"]

    S2 --> S5["5. MAIN GAME: Macro Campus\n(Sunlit Diorama + Floating Pills)"]
    S3 --> S5
    S4 --> S8["8. Projector / Host View\n(Live Multi-Team Campus)"]

    S5 <--> |"Double-click (Web)\nTap → Open (Android)"| S6["6. Micro Station Workbench\n(Lathe / Forge / Cast / Weld / QC)"]
    S5 --> S7["7. End-of-Shift Debrief\n(R1 vs R2 vs R3 + Bottleneck)"]
    S7 --> S9["9. Bay Unlock / Kaizen Picker"]
    S9 --> S5
```

---

## 2. Screen-by-Screen Wireframes (Desktop + Mobile Adaptive)

### Screen 1 — Home (Live Animated Campus Behind Clean Buttons)
No boring white marketing login wall! The **live sunlit factory campus gently animates in the background** (swaying trees, passing car, warm furnace glow) with 3 crisp floating buttons centered softly:
- Primary cobalt button: **`▶ Play Solo Shift`** (zero login required — instant play!)
- Secondary white pill: **`Join Room`** (opens 6-character code keypad)
- Subtle link/pill: **`Host Workshop`** (facilitator setup)

### Screen 2 — Quick Shift Setup (Compact Modal Over Blurred Campus)
Only **3 clean choices** before pressing **Start**:
1. **Product Contract / Shift:** Shows tiny part icon, **Route Chips** (e.g., `Cast → Lathe → QC`), and Complexity Stars (`★☆☆☆☆` to `★★★★★`).
2. **Shift Length:** Segmented pill → **`Quick (2–3 min)`** | **`Standard (5–8 min)`**.
3. **Solo Clock Mode:** Default pill **`Pause in Station`** *(tiny gear icon: `0.5×` / `Live` for arcade challenge)*.

---

### Screen 5 — MAIN GAME: Macro Sunlit Campus (Core Screen)

```text
┌──────────────────────────────────────────────────────────────────────┐
│ [FF] Shift 3 · 02:14   [● Orders 4/7]   [₹/$ +1,240]   [Pause] [🔊] │  ← Slim floating top bar
│                                                                      │
│    (Trees, Lawn, Crosswalk, Sunlit Open-Cutaway Factory Floor)       │
│                                                                      │
│   [Raw Stock]  →   [Forging Bay]  ───►  [Lathe Bay]  ──┐            │
│                    (▲ WIP 5/3!)         (AUTO · OK)    ├──► [QC]→🚚 │  ← Physical pallets &
│                                   ───►  [Welding]    ──┘            │     floating status bubbles
│                     [ + Casting Bay (Locked / Expand) ]              │
│                                                                      │
│  ┌─────────────────────────────────────────────┐  ┌──────────────┐  │
│  │ 📋 ORDER TICKETS (Swipeable slim cards)     │  │ Shift Report │  │  ← Bottom thumb zone
│  │ [Flange ×3 · Cast→Lathe→QC · 0:42 · +\$540] │  │ (Drawer ⌃)   │  │
│  └─────────────────────────────────────────────┘  └──────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
```

**Interaction rules on Macro Campus:**
- **Single-click / Tap a station:** Highlights it & shows a tiny **anchored popover**: Queue count, current mode (`Hands-On` / `Auto-Run` toggle), active changeover/wear ring, and **`Open Station →`** button (crucial for Android!).
- **Double-click a station (Desktop):** Jumps directly into its **Micro Workbench**.
- **Click an Empty Dashed Plot** (e.g., `Casting Bay`): Shows a crisp unlock card (*"Unlock Casting Foundry — unlocks Hydraulic Flange & Valve Body"*).
- **Click `Shift Report ⌃`:** Slides up a clean translucent KPI drawer (**Lead Time, WIP, FPY, Scrap Cost, Utilization**) — hidden during intense play so the factory stays pure!
- **Drag / Click Order Ticket → Raw Stock:** Releases work (blocked cleanly with a gentle bounce + tooltip in **Kanban Mode** when WIP cap is hit!).

---

### Screen 6 — Micro Station Workbench (Node Drill-Down Overlay)

Opens as a **clean rounded floating workbench over a softly blurred campus** — so players *still see the factory behind it*!

```text
┌──────────────────────────────────────────────────────────────────────┐
│ [← Back to Campus]   LATHE BAY · Hydraulic Flange   [⏸ PAUSED] [Queue 3] │
│  Mode: [ Hands-On | Auto-Run ]          Tool Wear: [████████░░] 78%  │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│     [ VISUAL MACHINE STAGE — tactile SVG/Canvas illustration ]       │
│     Spinning steel flange, cutting tool position, coolant spray      │
│                                                                      │
│     Target Ø: 50.00 mm (±0.05)     Live Ø: 50.18 mm  [tabular-nums]  │
│     [▬▬▬▬▬|░░░●░░░|▬▬▬▬▬]  (Green sweet-spot tolerance band!)        │
│                                                                      │
├──────────────────────────────────────────────────────────────────────┤
│  [ Coolant: ON ]   [ ◀ Retract ]   [  CUT / STOP  ]   [ Dress Tool ] │  ← ≥48dp thumb-zone controls
└──────────────────────────────────────────────────────────────────────┘
```

**Each Station's Signature Interaction (5–12s each, desktop + touch-friendly):**
1. **Lathe Workbench:** Hold/tap **Cut** (or slide feed lever) to turn stock down into the **green tolerance band** (`±0.05 mm`). Stop too early = **Oversize (`▲ REWORK`)**; cut too deep = **Undersize (`■ SCRAP`)**. Coolant lowers wear!
2. **Forging Bay:** Billet heats through yellow → **amber-orange sweet spot** → tap **PRESS STRIKE** inside the window. Too cold = crack/flash (extra Lathe time!); overheated = scale defect!
3. **Casting Foundry:** Pick alloy → hold **Tilt Ladle** to pour inside **`690–730°C`** steady flow bar. Too slow/cold = **hidden Porosity**; too fast = splash/shrinkage!
4. **Welding Booth:** Slide torch along the seam guide keeping speed inside the **purple arc sweet spot** (with **tap-and-hold fallback** for accessibility!). Too fast = weak weld; too slow = burn-through!
5. **QC / Inspection Bench:** Digital Go/No-Go caliper gauge + visual X-ray/surface flip button (once part is inspected, **hidden porosity/cracks reveal dramatically!**) → drag or tap into **`● PASS`**, **`▲ REWORK`**, or **`■ SCRAP`** physical crate.

**Auto-Run Toggle UX (Inside Both Popover & Workbench):**
When flipped to **Auto-Run**, a tiny **2-line optimization preview chip** appears right underneath — showing the real tradeoff:
- *`⚡ Fast on repeat orders · +4s changeover · Misses bad raw stock`*
- That teaches the user **why** to Auto-Run *Spacer Bushings* while keeping *Valve Bodies* Hands-On!

---

### Screen 7 — End-of-Shift Debrief & Kaizen Picker

```text
┌──────────────────────────────────────────────────────────────────────┐
│  SHIFT COMPLETE · Hydraulic Flanges          ★ ★ ☆   (Round 1 of 3)  │
├──────────────────────────────────────────────────────────────────────┤
│  Net Profit     Lead Time     On-Time     First-Pass Yield    Scrap  │
│  +\$1,480       138s          67%         72%                 3 pcs  │
├──────────────────────────────────────────────────────────────────────┤
│  🔍 BOTTLENECK: Forging Bay (avg queue 6.2 pcs, 41% idle downstream) │
│  💡 "Hidden porosity at Casting cost 2× wasted Lathe runs!"          │
├──────────────────────────────────────────────────────────────────────┤
│  [ Round 1 vs 2 vs 3 Clean Bar Chart ]                               │
│  [ Enable Lean Tool:  Kanban Cap (3)  |  Jidoka  |  SMED ]           │
├──────────────────────────────────────────────────────────────────────┤
│  [ Retry ]   [ Share Score Card ]        [ ▶ Next Shift / Round ]    │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 3. Desktop vs. Android UX Rules

| Interaction | Desktop / Web | Android (Capacitor Touch) |
| :--- | :--- | :--- |
| **Open Station Workbench** | **Double-click** node (or single-click → Open) | **Single-tap** node → tap **`Open`** pill (zero zoom conflict) |
| **Pan / Zoom Campus** | Scroll wheel + click-drag (clamped to campus edges) | Pinch-zoom + 1-finger pan (keeps away from OS back-swipe edge!) |
| **Workbench Controls** | Mouse + Keyboard shortcuts (`Space` = Cut/Strike, `Esc` = Back) | Big **≥ 48×48 dp** lower-thumb buttons + **haptic buzz** on hits |
| **Orientation** | Widescreen 16:9 (ideal for projectors!) | **Landscape-preferred** for Macro Campus; crisp responsive portrait fallback for Solo phone play |
| **Audio & Haptics** | Soft Web Audio cues (clink, press thump, weld crackle, bell) | Haptics + Sound with **1-tap Mute** in top bar for classrooms |

---

## 4. Visual Polish & Micro-Feedback Details
- **Zero-jitter numerals:** `tabular-nums` on timers, diameters, cash, WIP counts.
- **Color-blind-safe redundancy:** Every state pairs **Color + Icon + Text** (`● PASS`, `▲ REWORK`, `■ SCRAP`, `◆ JIDOKA STOP`).
- **Diegetic juice:**
  - Finished parts bounce gently onto pallets and into the truck; truck drives out with a tiny honk puff at shift end.
  - Defect reveal at QC triggers a subtle **shake + orange/red tag stamp** so the player *feels* the waste of machining a bad casting!
  - Unlocking a new campus bay plays a quick **1.5s construction pop-in** with dust puffs.
- **Calm Offline / Reconnect:** Optimistic local actions + soft amber pill `"Reconnecting… shift saved"` if Wi-Fi drops in a college hall.

---

## 5. Ready to Build?

If these screen flows feel right, here's the exact **Phase 1 Playable Web MVP** we can build next right here (and run locally / package later with Capacitor):
1. **Live Sunlit Isometric Campus** (trees, lawn, road, moving car, loading dock truck, warm concrete floor, yellow WIP zones, floating pills).
2. **Modular Bays:** Start live with **`Raw Stock → Lathe → QC → Dispatch`**, with **clickable empty bay plots** to unlock **`Forging`**, **`Welding`**, and **`Casting`**.
3. **Working Node Drill-Downs:** Double-click (or single-tap Open) into **working Lathe, Forging, Casting, Welding & QC mini-games** — with **Auto-Pause** (default, switchable to `0.5×` / `Live`).
4. **Hidden Defects + Jidoka + Realistic Auto-Run Tradeoff** across **multiple product routes** (*Spacer Bushing, Gear Shaft, Chassis Bracket, Hydraulic Flange, Valve Body*).
5. **Round 1 (Push) → Round 2 (Kanban) → Round 3 (Kaizen)** with **Debrief Comparison Chart** & Quick (`2–3m`) / Standard (`5–8m`) shift picker!
