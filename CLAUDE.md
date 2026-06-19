# CLAUDE.md — Jewelry Flowline Discrete-Event Simulator

> This file is the build contract. Claude Code reads it automatically each session.
> Read it fully before writing any code. If a decision here conflicts with a later
> chat instruction, ask before overriding. Working language: Lean Six Sigma.
> Rules: no operator-blame, show formulas, practicality first, management-ready output.

---

## 0. THE NON-NEGOTIABLE CONSTRAINT (read first)

The shipped deliverable is **ONE self-contained `.html` file** that:
- Opens by **double-click** on a locked-down company laptop (no install, no admin, no server, no network).
- Runs entirely under the `file://` protocol.

This dictates everything:
- **All CSS and JS inlined** into the single HTML file. No external `src`, no CDN, no webfonts loaded over network.
- **No `<script type="module" src=...>`** — module loading is blocked under `file://` in Chromium. We use plain `<script>` + a global namespace (see §8).
- **No `fetch()` of local resources** — blocked under `file://`. Data import is via **FileReader** (drag-drop / file picker). Data export is via **Blob + URL.createObjectURL** download.
- **No localStorage dependence** — unreliable under `file://`. Persistence is **JSON save/load files** (already in scope).
- No build dependency on the company laptop. The build runs on the **personal Mac** via Claude Code; only the resulting single `.html` is copied to the laptop.

If any feature can't satisfy `file://`, it does not ship.

---

## 1. PROJECT IN ONE LINE
A stochastic discrete-event flowline simulator for a mixed-process jewelry line, with capacity planning, OEE/RTY/cost analytics, 2D animated layout, brand-styled charts, and offline JSON persistence — delivered as a single offline HTML file. **Develop powerful (modular source), ship simple (one file).**

---

## 2. LOCKED DECISIONS
| # | Decision | Detail |
|---|---|---|
| 1 | Station visuals | **2D clean inline-SVG icons.** No photos, no raster. |
| 2 | Data scale | **50–60 SKUs/week. CSV import is mandatory.** Each SKU → product type + routing archetype. Engine runs entity-level; KPIs/charts roll up by the 5 product **types**. Manual add + built-in sample also required. |
| 3 | Per-process chart | **Metric selector** (Utilisation %, OEE %, WIP, Throughput/Capacity) **+ "Show all" 2×2 small-multiples.** |

### Assumption flagged for floor verification
- **Enamel-1 / Enamel-2 = two sequential coats, each a multi-server station, capacity `c` configurable (default 2)** to represent parallel hand-work groups. If reality is parallel-alternative routing, topology changes — do not silently re-model; ask.

---

## 3. DOMAIN MODEL

### Line (left → right, sequential)
`Grinding → Polishing → Assembly → Enamel-1 → Enamel-2 → Tumbling → Inspection`

### Stations (defaults — all editable in UI)
| Station | Servers (c) | Notes |
|---|---|---|
| Grinding | 1 | machine |
| Polishing | 1 | machine |
| Assembly | 1 | hand work |
| Enamel-1 | 2 | per-piece hand work (parallel group) |
| Enamel-2 | 2 | per-piece hand work (parallel group) |
| Tumbling | 1 | batch-capable; default model as single-server |
| Inspection | 1 | quality gate, drives RTY |

### Product types (5)
`ring, charm, bracelet, necklace, chain` — each has a routing archetype (may **skip** stations, e.g. plain chain skips Enamel) and a per-process cycle-time (CT) vector.

### SKU table (CSV schema — mandatory import)
```
sku_id, product_type, weekly_qty,
ct_grinding, ct_polishing, ct_assembly, ct_enamel1, ct_enamel2, ct_tumbling, ct_inspection,
ct_variability   # one of: low | med | high  (maps to triangular spread, see §4)
```
- A `0` or blank CT means **skip that station** for this SKU.
- CTs in **minutes/piece**.
- `ct_variability` sets the triangular spread band; advanced users may later override min/mode/max per station (future column, not v1).
- Ship `/samples/skus-sample.csv` with ~12 SKUs across all 5 types covering skip routes.

### Changeover
- Range **2–10 min**. Default triangular (min 2, mode 5, max 10).
- Triggered at a station when the **type of the next piece differs** from the type just processed (or by lot grouping under batch dispatch).
- Frequency is therefore driven by **lot size × type variety × dispatch rule** — this is the core changeover-loss lever for the mixed-vs-dedicated story.

### Layout
- Each station has real `{x, y}` coordinates (editable; drag optional, numeric input mandatory).
- `transport_speed` in distance-units/min (single global default, editable).
- Distance default **Euclidean**; expose Manhattan toggle (aisle realism).
- `travel_time = distance(stationA, stationB) / transport_speed` → added to lead time between stations.

---

## 4. DES ENGINE MECHANICS

### Core loop
Event-driven, single simulated clock, priority queue ordered by event time:
1. **Arrivals** — release each period's SKU quantities per **release policy** (default: uniform over available time; options: all-at-once / by-takt). Each arrival = one entity tagged with SKU, type, routing, CT vector.
2. **Route** — entity walks its archetype, skipping `0`-CT stations.
3. **Seize/Release** — at each station, request a server; if none free, **queue** (WIP emerges here). On seize, apply changeover (if type-switch), then process for sampled CT, then release.
4. **Travel** — between stations, delay `= travel_time`.
5. **Record** — timestamps in/out per station and per entity; server busy time; queue lengths over time; changeover time; defects at Inspection (and per-station yields).

### Stochastic CT (sampler)
- Default **triangular(min, mode, max)** — natural fit for hand/assembly work (optimistic/typical/pessimistic), easy to parameterize from floor data.
  - `ct_variability`: low = ±10% of mode, med = ±20%, high = ±35% (min/max around mode, clamped ≥ 0).
- Optional **normal (mean, sd), truncated ≥0** and **lognormal** for right-skewed enamel hand work. Selector in advanced settings; triangular is v1 default.

### Reproducibility & Monte-Carlo
- **Seeded PRNG (Mulberry32 or xorshift128).** Same seed → identical run (required for debugging and for trustworthy compares).
- **Replications:** run `N` reps (default 20), each a distinct seed stream. Aggregate **mean, P50, P90** for: throughput, lead time, WIP.
- Report **mean ± P90** on KPI cards. Never report a single deterministic number as if it were certain — that is fake precision.

---

## 5. ANALYTICS & FORMULAS

> Pattern for every metric in code/tooltips: **formula → substitution → result → plain-factory meaning.**
> Two complementary engines: an **analytical capacity model** (deterministic, instant) and the **DES** (stochastic). They must agree within reason; Little's Law is the cross-check.

### Available time
```
Gross available/day = 8.5 hr × 60 = 510 min      (plan basis)
Net available/day   = Gross − breaks − changeover − planned downtime
```
Flag gross vs net explicitly in the UI. Capacity off **net**, plan headline off **gross** (label both).

### Takt time
```
Takt = Net available time per period / Customer demand per period   [min/piece]
```
Meaning: the drumbeat the line must hold to meet demand. If any station's effective CT/piece > takt, demand is not met without more capacity.

### Station effective CT & bottleneck
```
Effective CT/piece (station) = mean CT / servers c   (then inflate for changeover & availability)
Station utilisation = (demand × CT/piece) / (servers × net available)
Bottleneck = station with MAX utilisation  (equivalently MAX load time)
Throughput ceiling = servers_bottleneck / effective CT_bottleneck × availability
```
Bottleneck gets the single **Pink** accent in every chart.

### Line balance %
```
Balance % = ( Σ station_time ) / ( n_stations × bottleneck_station_time ) × 100
```
Meaning: how evenly work is spread. Low % = idle capacity stranded behind the bottleneck → ECRS/rebalance opportunity.

### OEE
```
OEE = Availability × Performance × Quality
Availability = (Planned time − Downtime[incl. changeover]) / Planned time
Performance  = (Ideal CT × Total count) / Run time
Quality      = Good count / Total count
```
Changeover is modeled as **real availability loss** (not hidden), so SMED/lot-sizing changes move OEE visibly. (See `oee-loss-tree` skill for loss categorization in any exported readout.)

### RTY (Rolled Throughput Yield)
```
RTY = Π yield_i  over all stations = Π (1 − defect_rate_i)
```
Meaning: probability a piece passes every step first time. Distinguish from final yield (which hides rework). Inspection station is the measured gate; per-station defect rates are inputs.

### Cost per piece
```
Labor cost/pc = ( Σ station_CT_min / 60 ) × 168 THB/hr
```
- Rate **168 THB/hr universal**.
- v1 = direct labor only. Overhead/material excluded unless added later (label clearly — do not imply full cost).
- Optional changeover/idle labor allocation as a separate, toggleable line so it never silently inflates the base figure.

### Throughput / Lead time / WIP (from DES)
```
Throughput = pieces completed / simulated time      → /hr and /day
Lead time  = exit_time − enter_time   per entity     → mean, P50, P90
WIP        = time-average number-in-system
```

### Little's Law (cross-check, not an input)
```
WIP = Throughput × Lead time
```
The DES must satisfy this within sampling error. Build it into the smoke test (§10).

### System / multi-line compare
- **Current (mixed):** all 5 types share one 7-station line.
- **Dedicated:** auto-size **parallel line copies** per type or type-group to meet demand at takt; report copies needed, total operators, utilisation, changeover loss, cost/pc, throughput, lead time.
- Honest framing both ways: dedicated cuts changeover loss but can strand utilisation and kills flexibility; mixed maximizes utilisation but pays changeover and longer lead time. Show the trade, don't pick a winner unless the numbers do.

---

## 6. UI SPEC

Single-page layout, three regions:

1. **Controls (left/top):** scenario inputs (demand source = CSV/manual/sample, release policy, replications N, seed, distribution, distance metric, per-station servers & CT defaults, changeover params, transport speed, defect rates). Buttons: **Run**, **Reset**, **Save JSON**, **Load JSON**, **Import CSV**, **Add SKU**.
2. **Layout canvas (center):** SVG, real x,y stations as 2D icons, queues shown as stacked dots before each station. On **Run**: animate entities (dots colored by type) flowing station→station; dwell = processing, gap = travel. Playback controls **1× / 4× / 16× / pause**. Animation visualizes **one representative replication**, not all reps.
3. **Readout (right/bottom):**
   - **KPI cards (management headline):** Throughput (mean, P90), Lead time (mean, P90), WIP (mean), Bottleneck station, OEE %, RTY %, Line balance %, Cost/pc, Takt vs effective CT. Each card shows the figure + a one-line plain-factory meaning on hover.
   - **Per-process bar chart:** large chart with **metric selector** (Utilisation % / OEE % / WIP / Throughput) + **"Show all"** toggle → 2×2 small-multiples. Bottleneck = Pink; process series = Teal; loss/negative delta = Coral; improvement = Green; takt/target line = Cream/Gray dashed.

All charts are **hand-rolled SVG** — no chart library, offline-safe.

---

## 7. BRAND TOKENS (from `pandora-brand-style` — authoritative)

```css
/* Primary — layout only */
--white:  #FFFFFF;   /* background */
--black:  #000000;   /* text, line work, key data */
--pink:   #FFCAD4;   /* ACCENT ONLY — one element per view (the bottleneck call-out / KPI highlight) */
--gray:   #B7B8B9;   /* gridlines, axes, dividers, secondary text, "before" state */

/* Secondary — CHARTS ONLY (never bg, header, or body text) */
--coral:  #F97C89;   /* bad / loss / scrap / negative delta */
--orange: #FEAD77;   /* warning / minor loss */
--cream:  #F5E1A4;   /* neutral / baseline / target/takt line */
--green:  #9EB356;   /* good / improvement / yield up */
--teal:   #58A7AF;   /* process data series A (default station bars) */
--purple: #635C8A;   /* supporting category B */
```

**Hard rules:** Pink = max one accent per view, never a background, never body text, never a chart data series (use Coral for "bad"). Secondary palette appears only inside charts. Max 3 secondary colors per chart. Flat only — no gradients/shadows/3D.

### Typography (offline-safe)
Gotham is the brand face but **cannot be loaded over network and won't be installed on the laptop**. Use a degrade-gracefully stack, no webfont fetch:
```css
font-family: 'Gotham','Montserrat','Proxima Nova','Helvetica Neue',Arial,sans-serif;
```
This uses Gotham if present, else falls back to system geometric sans. **Note to user: the shipped file renders in the fallback font unless Gotham is locally installed.** Weights: Medium for titles/KPI numbers, Book for body — max 2 weights per view. English only (Gotham is Latin-only).

---

## 8. ARCHITECTURE — modular source, single-file ship

**Pattern:** plain `<script>` files + one global namespace `window.FS = {}` (FlowSim). No ES modules (so dev files also open under `file://`). A zero-dependency Node build concatenates source in load order and inlines CSS → one HTML file. No npm install required.

```
jewelry-flowline-sim/
├─ CLAUDE.md                      # this spec
├─ build.js                       # zero-dep Node: concat src (sorted) + inline css → dist html
├─ src/
│  ├─ 00-core/
│  │  ├─ namespace.js             # window.FS = {}
│  │  ├─ random.js                # seeded PRNG + triangular/normal/lognormal samplers
│  │  ├─ pqueue.js                # binary-heap event queue
│  │  └─ clock.js                 # schedule / advance simulated time
│  ├─ 10-model/
│  │  ├─ processes.js             # 7 stations, defaults, server counts, changeover ranges
│  │  ├─ skus.js                  # SKU table, type archetypes, CSV parser, sample loader
│  │  └─ layout.js                # x,y coords, distance (euclid/manhattan), travel time
│  ├─ 20-engine/
│  │  ├─ entity.js
│  │  ├─ resource.js              # multi-server seize/release + changeover
│  │  ├─ engine.js                # DES loop
│  │  └─ replications.js          # Monte-Carlo, mean/P50/P90
│  ├─ 30-analytics/
│  │  ├─ capacity.js              # takt, load, bottleneck, balance%, operators
│  │  ├─ oee.js                   # A×P×Q
│  │  ├─ rty.js                   # RTY, yields
│  │  ├─ cost.js                  # cost/pc @ 168 THB/hr
│  │  └─ compare.js               # mixed vs dedicated, auto-size copies
│  ├─ 40-ui/
│  │  ├─ icons.js                 # inline 2D SVG station icons
│  │  ├─ charts.js                # SVG bar chart: selectable metric + show-all
│  │  ├─ layout-canvas.js         # SVG layout + animated flow
│  │  ├─ kpicards.js
│  │  ├─ controls.js              # inputs, run, scenario, CSV import, add SKU
│  │  ├─ persistence.js           # JSON save (Blob) / load (FileReader)
│  │  └─ app.js                   # state + wiring
│  └─ 50-style/
│     └─ style.css                # Pandora tokens + layout
├─ dist/
│  └─ jewelry-flowline-sim.html   # BUILD OUTPUT — the only file copied to the laptop
└─ samples/
   ├─ skus-sample.csv
   └─ scenario-sample.json
```

### build.js requirements (zero npm deps, pure `fs`)
1. Walk `src/` in **sorted path order** (folder number prefixes guarantee load order).
2. Concatenate all `.js` into one block; read `src/50-style/style.css`.
3. Emit `dist/jewelry-flowline-sim.html`:
   - minimal HTML shell, `<style>`…inlined css…`</style>`, then `<script>`…inlined js…`</script>`.
   - `<meta charset="utf-8">`, viewport, title.
4. No minifier dependency (optional later). Keep readable.
5. Print output file size on completion.

> Optional alt (only if explicitly requested later): esbuild bundle. **Default is the zero-dep concat above** — most robust, nothing to install, no module/CORS issues under `file://`.

---

## 9. PHASE PLAN — build incrementally, stop for review at each gate

**Do not build everything in one pass.** After each phase, run its check and stop.

- **Phase 1 — Engine core.** `00-core` + `10-model` (processes, skus w/ sample, layout) + `20-engine`. Headless run in Node prints throughput/LT/WIP. **Gate: Little's Law holds (WIP ≈ Throughput × LT within sampling error) on the sample data.**
- **Phase 2 — Analytics.** `30-analytics` (capacity, oee, rty, cost, compare). **Gate: analytical capacity ceiling ≈ DES throughput; takt/bottleneck/balance/cost/pc print correctly with formula+substitution in logs.**
- **Phase 3 — UI shell + charts.** `50-style`, `40-ui` icons/charts/kpicards/controls (manual + sample data path). Wire Run → KPIs + per-process chart (selector + show-all). **Gate: opens in browser, Run produces correct numbers and a brand-correct chart.**
- **Phase 4 — Layout animation + persistence + CSV.** `layout-canvas` animated flow, `persistence` JSON save/load, CSV import. **Gate: import a CSV, run, save JSON, reload JSON → identical scenario; animation plays.**
- **Phase 5 — Compare + single-file build + acceptance.** Wire system compare into UI; finalize `build.js`. **Gate: §10 acceptance passes; `dist` file double-clicks open with network disabled.**

---

## 10. ACCEPTANCE CRITERIA (must all pass before "done")
- [ ] **`dist/jewelry-flowline-sim.html` opens by double-click with Wi-Fi OFF** — no console errors, no network requests.
- [ ] No external resource of any kind (verify: no `http(s)://` `src`/`href`/`fetch` in output except harmless comments).
- [ ] CSV import (50–60 SKU sample), manual add, and built-in sample all work.
- [ ] Seeded run is reproducible (same seed → identical results).
- [ ] Monte-Carlo reports mean + P50/P90 for throughput, lead time, WIP.
- [ ] **Little's Law holds** on every scenario within sampling error.
- [ ] Bottleneck identified and highlighted in Pink; changeover shows as availability loss in OEE.
- [ ] Per-process chart: metric selector + "Show all" 2×2 both render, brand-correct.
- [ ] Mixed-vs-dedicated compare returns copies/operators/utilisation/cost/pc/throughput/LT.
- [ ] 2D animated flow plays with 1×/4×/16×/pause.
- [ ] JSON save/load round-trips a scenario exactly.
- [ ] Cost/pc uses 168 THB/hr; gross vs net time labeled; v1 = direct labor only (clearly stated).

---

## 11. OUT OF SCOPE (do not build)
3D, conveyor physics / AGVs, certified sim libraries, server / database / cloud, optimizers / ML / auto-tuning, heavy CDN chart libraries. If a request drifts here, flag it against this list before acting.

---

## 12. WORKING RULES FOR THIS REPO
- LSS framing throughout; **never default to operator-blame** — model process, queue, changeover, and balance before any "human error."
- **Show formulas** (formula → substitution → result → meaning) in tooltips, logs, and any exported readout.
- Be **brutally honest** in code comments and PR notes when a number is uncertain or an assumption is load-bearing.
- Management-ready: KPI cards carry a plain one-line meaning, not just a figure.
- No fake precision — uncertain outputs always carry their P90 / assumption flag.
