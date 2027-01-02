# A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins

> A1.01.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How do process, voltage and temperature move the limits of this chip and board, what does a passing test on one unit
prove, and which rules therefore need margins?

**Answer.** Every delay in the chip depends on the silicon's process corner, the supply voltage (core 1.08-1.32 V recommended, set
by a board regulator) and the temperature (ambient −10..85 °C, junction ≤ 125 °C; preliminary tables). Limits such as "SRAM about
150 MHz", "panel write cycle ≥ 66 ns" or "VCO 400-1600 MHz" hold at a stated or unstated condition; a setting that works on one unit
at room temperature on a full battery samples one point of a distribution and bounds the failing fraction only to ≤ 95 % (rule of
three, n = 1). Margins are needed wherever a failure is **silent** (SRAM timing: no ECC), **lasting** (a write torn by a brown-out)
or **fleet-wide** (a default used on every unit): run inside the documented limit by default, adopt a setting near a limit only
after a stress test at the reachable corner, bound every wait for the worst corner with a fallback, let rising error counts choose
the slower setting, and assume no temperature.
**Status:** law SETTLED (forced by F.010108-12 and device physics); this chip's corner margins [U] (T.01.106-W, T.01.114-B).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010108-1 | RKNanoD core supply 1.2 V typ, 1.08-1.32 V recommended, abs max 1.32 V (no headroom above the recommended maximum); 3.3 V IO class 2.97-3.6 V; maximum junction temperature 125 °C; ambient −10..85 °C recommended ("the reference software will limit the chipset temperature about 85 °C"). The recommended conditions are preliminary: "update with real test after chip arrived". No clock-vs-voltage table (document status home: A0.00.01 readme hardware facts). | [V prelim] | RKNanoD DS V1.8 t3-1, t3-2 notes ① ② |
| F.010108-2 | "The maximum frequency of the five SRAMs is about 150 MHz by default"; set one more response cycle "when SRAM works at the frequency of about 300 MHz" (quoted); "good to ≤ 300 MHz with the bit" is a reading [D]. The corner of either figure is not stated (A1.01.06 § 3.3). | [V] + [D] + [U corner] | RKNanoD TRM V1.0 § 12.3.1 |
| F.010108-3 | System PLL: Fref = 24 MHz/REFDIV 1-40 MHz; VCO 400-1600 MHz in the datasheet "@3.3V/1.2V"; the TRM's figure makes the VCO maximum depend on the PLL analog supply VDDHV: 1.5 V → 800 MHz, 1.8 V → 1.2 GHz, 2.5/3.3 V → 1.6 GHz (the recommended PLL analog supply is 1.35-3.63 V); the AP30's VCC_PLL voltage is [U]. "The supply rejection will be worse at the low end of the VCO range"; no jitter or margin figure at the floor. VCO 400 MHz (the bottom) is used by the stock 200 MHz setting and by munix@8e4d7b4; T-144 uses 432 MHz. No evidence that the edge setting misbehaves (REC:M4D, stock in the field) (home: A2.04.02 plls; law A1.03.02). | [V prelim] + [V] + [U VCC_PLL] + [M REC:M4D 2026-11-25, one unit] | RKNanoD DS V1.8 t3-2, t3-5; RKNanoD TRM V1.0 fig. 3-6 p. 24, § 3.10 C; test T.01.811-C |
| F.010108-4 | PLL lock: "1000 cycles of input clocks typ, 1500 max" (DS t3-5 note ②; the 41.7/62.5 µs figures only "@3.3V/1.2V, FREF = 24M, REFDIV = 1"); whether the cycles count before or after REFDIV is not stated, and a measured 82 µs at Fref 4 MHz favours the Fref reading [D]: bound = 1500·REFDIV/24 MHz = 62.5 µs at REFDIV 1, 187.5 µs at 3, 375 µs at 6. The TRM's "about 138 µs" is the chip-reset wait, not the lock time. A PLL can fail to lock on supply droop or a damaged part; the lock bit is the only indication; no clock monitor, no loss-of-lock event. | [V prelim] + [D] + [M REC:M4D] | RKNanoD DS V1.8 t3-5 note ②; RKNanoD TRM V1.0 §§ 3.8, 3.10 |
| F.010108-5 | Thermal limits of board chips: CS43198 ambient −20..+70 °C functional (abs max operating −50..+115 °C), gain drift ±100 ppm/°C; its performance figures are "TA = +25 °C" (homes A3.01.x). Charger current cut back at 120 °C die, NTC window 45-80 % of VIN (home A3 charger pages); Li-ion cell charge typically 0-45 °C, discharge −20-60 °C [S]; panel operating range [U] (JD9853 sheet preliminary). | [V] + [S] + [U] | CS43198 DS1156F2 t3-2, t3-3, t3-4; SC70562x data sheet; [S] cell makers' sheets |
| F.010108-6 | Worst-case heat: charging + loud playback + full screen ≈ 1.5-2 W in a 68 × 53 × 17 mm case; steady-state surface rise ≈ 15-20 K above ambient (h ≈ 10 W/m²K, A ≈ 0.01 m²), more in a pocket (home: A1.08.05 heat). | [D] | A1.08.05 § 3 |
| F.010108-7 | No temperature sensor the software can read; indirect signals only (charger STAT, PVTM count, charge time) (home: A1.08.05 heat). | [V absence] | RKNanoD TRM V1.0; A3.00.13 thermal |
| F.010108-8 | Cold: cell resistance ×1.5 per 10 °C colder (deeper sags, earlier cut-off); LCD response slows (ghosting); crystal shifts of tens of ppm; RC oscillators shift by % (homes: A1.08.01 li-ion cells, A1.03.01, A1.03.05). | [S] | cell makers' application notes (TI gauge notes); A1.03.01, A1.03.05 |
| F.010108-9 | Settings known to run outside or at the edge of a datasheet limit on one unit: panel bus 1/1/1 ≈ 33 ns per byte vs the 66 ns minimum (stock 1/2/1 ≈ 38 ns) [M]; stock SRAM response bits only from 180 MHz [AP30 stock]; stock ACODEC VCO 564.48 MHz (above the usable 184-369 MHz window) → 176.4 kHz plays +0.68 % [M]. | [M REC:M4D 2026-11-25; REC:M7b 2026-11-30; one unit] + [AP30 stock analysis] | REC:M4D; REC:M7b; JD9853 Preliminary V1.01 (write cycle) |
| F.010108-10 | No brown-out detector is documented for the RKNanoD; the only power-on reset input is the external NPOR pin; no BOR register. | [V absence] | RKNanoD TRM V1.0 §§ 3.4, 3.8 (fig. 3-5, 3-7) |
| F.010108-11 | Not answerable by software: whether the chip has a WIC, whether all core registers have a reset value, the exact bus-matrix arbitration during stacking; worked around by not relying on a WIC, writing every register at boot, stating bounds with a margin. | [D] | § 3.2 |
| F.010108-12 | Rule of three: if n independent units all pass, the 95 %-confidence upper bound on the failing fraction is ≈ 3/n (exactly 1 − 0.05^(1/n); for n = 1: 0.95). | [S] | Hanley & Lippman-Hand, JAMA 249(13), 1983 |

## 3. Derivation

### 3.1 How P, V and T move a delay
*Statement.* Gate delay grows at the slow process corner, at low VDD and (at this node and voltage) at high temperature; a limit is a
point on that surface.
*Assumptions.* Alpha-power delay model t_d ∝ C·VDD/(VDD − V_T)^α with α ≈ 1.3-2 [S Sakurai-Newton]; carrier mobility falls with
temperature, V_T falls with temperature (A1.01.02 leakage and temperature F.010102-3) [S]; at VDD ≫ V_T the mobility term dominates,
so hot = slow [S]; near V_T the opposite ("temperature inversion") can occur [S], unlikely at 1.08-1.32 V on a 55 nm node [U].
*Consequence.* The SRAM read path of A1.01.06 § 3.3 (t_path ≈ 6.7 ns at the sign-off corner) is longest at slow silicon, 1.08 V,
hot; a supply droop during a current step (A1.01.01 switching energy C.010101-1) moves an instantaneous point toward that corner.
Because the datasheet's voltage range is itself preliminary (F.010108-1), the 1.08 V corner is a planning figure, not a guarantee.
*Breaks if* the board regulator holds the core well above 1.2 V (then margins grow) or below (T.01.811-C finds the rail).

### 3.2 What one passing unit proves
*Statement.* A pass on one unit at one (P, V, T) point shows the setting is not impossible; it does not show it is safe for the fleet
or at the corner.
*Assumptions.* F.010108-12 [S]; units independent.
*Proof.* (a) Across units: by F.010108-12, n = 1 passing unit bounds the failing fraction only to ≤ 95 % (95 % confidence); 30 units
would be needed for ≤ 10 %. (b) Across conditions: the unit's own margin shrinks toward the corner (§ 3.1) and no test at 25 °C on a
full battery samples low VDD or high T. ∎
*Consequence.* A setting beyond a documented limit ("works here") can only be a measured per-unit option with a fallback, never the
default (F.010108-9 examples). A setting inside the limit but whose margin matters (144-150 MHz single-cycle) needs a stress test at
the reachable corner before it is confirmed (T.01.106-W: warm pocket, battery near cut-off, 30 min).

### 3.3 Which rules need margins (classification)
*Statement.* A margin is required in proportion to how a failure shows: silent > lasting > visible-and-recoverable.
*Assumptions.* The limits and their failure signatures as listed [V/D].
*Derivation* [D]:

| Limit | Failure if exceeded | Class | What the hardware forces | Where the choice is made |
|---|---|---|---|---|
| SRAM single-cycle ~150 MHz | wrong reads, no signal (no ECC) | silent | stay at ≤ 150 (T-144 chosen) after a corner stress test; ≥ 10 % below the response bound against PLL wander | C4.01.02 core clock regime, A2.03.02 response cycle control |
| core / IO supply minimum (1.08 / 2.97 V, preliminary) with no brown-out detector | logic executes wrong instructions or stores wrong data before it stops; a write in progress is given garbage | silent + lasting | a loaded cut-off well above the regulators' dropout; no commit near it; self-validating records | C4.04.01 cut off, A1.08.04 regulators, C6.05.01 persistence model |
| PLL lock ≤ 1500·REFDIV/24 MHz | no stable clock | visible | timeout ≥ the bound for the REFDIV in use + margin (62.5 µs at REFDIV 1; 375 µs at REFDIV 6), then stay on the crystal and report | A2.04.02 plls, C10.02.01 pll loss of lock |
| VCO window (system PLL 400 MHz … a maximum set by VDDHV: 800 MHz at 1.5 V, 1.2 GHz at 1.8 V, 1.6 GHz at 2.5-3.3 V; ACODEC PLL 184-369 MHz [EM]/[M]) | no lock or wrong frequency (pitch error is silent for audio) | silent (pitch) | builder rejects out-of-range table entries, using the supply-dependent maximum (≤ 800 MHz) until VCC_PLL is known | C13.06.02 tables, C7.01.02 pll chain and exact rates |
| Panel write cycle ≥ 66 ns | wrong pixels | visible | default = the smallest in-spec setting; faster only per unit after a soak test | A3.07.05 bus timing |
| SD 50 MHz read margin (≈ 2 ns) | CRC errors | visible, retried | speed ladder with fallback on errors | A3.00.09 signal integrity |
| Crystal bias, DAC MCLK source order | crystal ageing / DAC non-responsive | lasting / recoverable | keep field-proven values; ordered switching (A1.03.01 crystal oscillators) | A3.01.05 clocking and rates |

### 3.4 Errors rise when hot: error counts as the corner sensor
*Statement.* Without a thermometer (F.010108-7), the best available corner indicator for a timing margin is the error rate of the
interface that uses it.
*Assumptions.* § 3.1 (hot = slow at this node and voltage) [S].
*Consequence.* Timing margins that shrink with heat (50 MHz SD, a fast panel strobe) fall back on errors in their documents; a
relative PVTM drift may be used after T.01.304-W shows it tracks temperature (A1.03.05 rc and ring oscillators). No kernel decision
can assume a temperature.
*Breaks if* errors appear only in a form the interface cannot count (SRAM: no ECC, hence the code CRC canary of O.010108-2).

### 3.5 Temperature effects outside the chip
*Statement.* The corner analysis covers the board too: cold raises the cell's resistance ×1.5 per 10 °C (the loaded cut-off then
fires earlier: correct behaviour), slows the LC response, shifts crystals by tens of ppm (irrelevant except the RTC: 52 s/month at
20 ppm, A1.03.01 crystal oscillators) and RC oscillators by % (pace the display from the measured period, A1.03.05); heat folds the
charger back (A1.08.03 charging) and raises leakage ×2 per 10-20 K (A1.01.02).
*Assumptions.* F.010108-5, -8 [V/S].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010108-1 | A pass on one unit bounds the fleet's failing fraction only to ≤ 95 %: a timing- or voltage-critical setting beyond its documented limit is safe only as a measured per-unit option with a fallback. Which defaults: C4.01.02 core clock regime (clock), A3.07.05 bus timing (panel). | § 3.2; F.010108-9, -12 | RAM 0 · code 0 · cycles 0 · battery 0 for the default; a per-unit option costs its stored record (O.010108-1) | silent or visible failures on other units, cold days or low batteries | SETTLED (forced by F.010108-12) |
| R.010108-2 | A setting near a limit whose failure is silent needs a stress test at the reachable corner (warm, battery near cut-off, long run, with self-checks) before it is relied on. The confirmation of T-144: T.01.106-W. | § 3.2, § 3.3 | RAM 0 · code 0 on the product (a test image) · cycles 0 · battery 0 | silent corruption in the field (SRAM) | WORKING (T.01.106-W) |
| R.010108-3 | Every hardware wait must be bounded for the worst corner (PLL lock ≥ 1500·REFDIV/24 MHz + margin; crystal start ≤ 10 ms) with a degraded fallback instead of an unbounded poll. The fallback: C10.02.01 pll loss of lock. | § 3.3; F.010108-4 | RAM 0 · code ≈ 10-20 B per wait (time check) [D] · cycles ≈ 5-10 per poll iteration [D] · battery 0 | a hang with interrupts off (stock V1.7.8 polls up to 240,000 reads without a timeout) | SETTLED (forced by F.010108-4) |
| R.010108-4 | With no thermometer, temperature cannot be an input; an interface's error count is the only corner signal. The fallbacks: C10.06.02 overheating and each interface's document. | § 3.4; F.010108-7 | RAM ≈ 4 B per interface (error counter) [D] · code ≈ 20-40 B [D] · cycles ≈ 5 per error · battery 0 | failures that appear only when hot | SETTLED (forced by F.010108-7) |
| R.010108-5 | Build-time clock tables (system PLL, ACODEC PLL, dividers) must lie inside the documented ranges, with the VCO maximum taken from the lowest plausible VDDHV (800 MHz) until VCC_PLL is known. The check: C13.06.02 tables. | § 3.3; F.010108-3 | RAM 0 · code 0 on the device (host-side check) · cycles 0 · battery 0 | lock failure or a silent pitch error | SETTLED (forced by F.010108-3) |

Rules that apply this law (home elsewhere): panel bus default inside the data sheet (A3.07.05 bus timing); SD speed ladder with
fallback (A3.00.09 signal integrity); no decision on temperature, error counts choose fallbacks (C10.06.02 overheating); loaded
cut-off and peak staggering (C4.04.01 cut off, C4.04.04 peaks; OPEN C-12 on the battery divider); the clock table (C4.01.02 core
clock regime; SETTLED).

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010108-1 | PLL fails to lock (cold, supply low, bad setting) | stay on the crystal at 24 MHz in a degraded mode, report; MP3 then fails its deadline → report, do not underrun silently; audio clock independent (ACODEC PLL) | T.01.301-W |
| E.010108-2 | Fref < 1 MHz or VCO outside its range requested | out of specification: rejected at build time | None: build-time check |
| E.010108-3 | Device warm in a pocket, battery near cut-off, core at the single-cycle limit | the stress-tested clock only; otherwise the response cycle or a lower clock | T.01.106-W |
| E.010108-4 | Slow supply sag that stops just above the regulators' dropout (3.3 V rail below 2.97 V, 1.2 V core still running) | outputs weaker, input thresholds shifted, SD CRC errors; the loaded cut-off keeps the system out of this region | T.01.114-B |
| E.010108-5 | Cold (below 0 °C) | earlier cut-off under load (correct); LCD ghosting; keep the panel bus default inside the data sheet | T.03.009-W |
| E.010108-6 | A new production batch with different silicon or a different panel controller | limits from data sheets, not from one unit's measurements, keep it working | None: follows from § 3.2 |
| E.010108-7 | VCC_PLL turns out to be 1.5-1.8 V | VCO maximum 800 MHz-1.2 GHz: stock's 564.48 MHz ACODEC case is unrelated, but any system-PLL table above 800 MHz is out of range | T.01.811-C |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010108-1 | Per-unit calibration of an aggressive setting (panel 1/2/1, SD 50 MHz) at first boot with a self-test, stored with a fallback | faster frames / reads on units that pass | RAM ≈ 8-16 B (a stored record) [D] · code: the self-test [U] · cycles: one self-test at first boot · battery 0 | A3.07.05 bus timing; A3.00.09 signal integrity | WORKING |
| O.010108-2 | Periodic CRC of code regions from idle as a corner canary | detects code corruption by marginal timing | RAM 4 B per region (reference CRC) · code ≈ 100-200 B [D] · cycles ≈ 10 per byte bitwise (≈ 10,000 per KiB, ≈ 70 µs per KiB at 144 MHz) · battery: idle-time CPU only | C10.02.03 sram timing violation | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010108-1 | SRAM reads (silent) | a clock at the single-cycle limit on a slow/hot/low-VDD unit | periodic code CRC; data CRCs | reset | R.010108-2 |
| C.010108-2 | a flash write in progress; settings; library index; RAM | brown-out without a detector: logic runs out of specification before the regulator collapses | boot without the clean-shutdown mark; record CRCs | discard invalid records | loaded thresholds; short, rare commits; self-validating records (C10.01.01 brown out) |

## 8. Protection and security

- **Fault injection (attacker class K7).** Pushing the chip to a corner on purpose (voltage dip on BAT+ or VBUS, clock glitch on
  the crystal pads) corrupts execution without resetting it: no brown-out detector, no clock monitor (F.010108-10). The chip offers
  no defence; a music player holds no secret worth this (C11.01.06 fault injection; **hardware** (no software can fix it)). Detection only (CRCs of code and records);
  damage written to storage persists.
- Heat as a vector is bounded by hardware (charger foldback, cell protection), not software (A1.08.05 heat).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Single-cycle at 144/150 MHz error-free at the worst reachable corner? | **T.01.106-W** | zero mismatches over 30 min warm at low battery | any mismatch: repeat at 120 MHz | R.010108-2; T-144 confirmation |
| Does the board reset cleanly on undervoltage, or does the SoC run out of spec first? | **T.01.114-B** (needs the meter/supply of U10 and the decision): adjustable USB source ramped from 5.0 V down by 50 mV/s (disconnecting the cell is invasive, so the cable path) while a RAM pattern test runs on both cores and reports to the screen | a clean reset/stop at the regulators' undervoltage point, no pattern error before | pattern errors before the reset: treat every low-voltage event as possible garbage (stricter thresholds) | C.010108-2; A1.08.04 regulators |
| Cycle counts at 144/150 MHz | **T.01.104-W** | unchanged from 48 MHz | hidden wait states | assumption A1 of A1.01.06 |
| Is PVTM a usable thermometer? | **T.01.304-W** | monotonic drift of a few % from cold start through 30 min of charging + loud play + full backlight | no change above noise | R.010108-4 (indicator) |
| What voltage feeds the PLL analog supply (VCC_PLL)? | **T.01.811-C** (regulator topology per rail, extended to VCC_PLL) | 3.3 V (VCO maximum 1.6 GHz) | 1.5-1.8 V (maximum 0.8-1.2 GHz) | R.010108-5; F.010108-3 |

## 10. Cross-links

- **Up:** [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](06-timing-limits-of-synchronous-logic.md) — the timing constraint and the
  6.7 ns read path; [A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](02-leakage-and-temperature.md) — how V_T and leakage move with temperature;
  [A2.03.02 SRAM response-cycle control](../../chip/03-sram-and-boot-rom/02-response-cycle-control.md) — the bits whose threshold
  needs the margin; [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../../chip/04-cru/02-plls.md) — VCO ranges, lock bit and the VDDHV figure.
- **Down:** C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back — the
  clock table chosen below the limit; C4.04.01 Battery cut-off and the write fence — the
  loaded cut-off that keeps the supply out of the corner; C10.02.01 PLL loss of lock
  — the degraded crystal mode; C10.02.03 SRAM timing violation (missing response cycle)
  — detection by code CRC; C10.06.02 Heat: no sensor, indirect signs, margins — error counts as
  the heat signal; [A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md) — the panel default inside the
  data sheet; [A3.00.09 Signal integrity](../../board/00-board/09-signal-integrity.md) — the SD speed ladder;
  C13.06.02 Tables: build at load when it is cheap, ship standard tables, the CRC table out of the code bank — build-time range checks;
  R2.02.01 Tests of A1: physics — the register entries of the
  tests named here.
- **Sideways:** [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md) — hold-up and the missing brown-out detector;
  [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](../08-energy-storage-and-heat/05-heat.md) — worst-case heat and the missing thermometer; [A1.03.05 RC and ring
  oscillators](../03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) — PVTM and RC drift; C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter
  — glitch attacks that exploit the corners.

## 11. Sources

- RKNanoD TRM V1.0 § 12.3.1, §§ 3.4, 3.8, 3.10, fig. 3-6 p. 24; RKNanoD datasheet V1.8 t3-1, t3-2 (notes ① ②), t3-5 (note ②)
  (preliminary); CS43198 DS1156F2 t3-2..3-4; JD9853 Preliminary V1.01; SC70562x data sheet.
- [S] Sakurai & Newton, alpha-power law, IEEE JSSC 25(2), 1990; Hanley & Lippman-Hand, JAMA 249(13), 1983 (rule of three).
- Device records REC:M4D (2026-11-25), REC:M7b (2026-11-30).
- munix@8e4d7b4: soc/rknanod/clk/clk.c:115-119.
