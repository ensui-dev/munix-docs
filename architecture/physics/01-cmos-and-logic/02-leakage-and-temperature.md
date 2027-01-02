# A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves

> A1.01.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How much does the RKNanoD leak, how does that change with temperature, and when does leakage (rather than switching)
decide a power decision?
**Answer.** An "off" transistor still conducts: subthreshold current falls only ~10× per 80-90 mV of V_GS below V_T, and V_T drops
1-2 mV/K, so leakage roughly **doubles every 10-20 K**. With ~1 MiB of SRAM (macros named SMIC55; logic assumed on the same node)
and two small M3 cores, the chip leaks an estimated tens to low hundreds of µA at 25 °C (**≈ 0.02-0.25 mW**; SRAM alone 0.01-0.1
mW), against ≈ 400 mW of playback at the battery: irrelevant while playing. Powering PD_HIGH off saves only its leakage, **≤ ~0.1
mW (15-80 µA)**. Leakage matters only in states whose total is ~1 mA or less (soft standby), and there its temperature factor
(×2.4-5.7 at 50 °C, ×8-64 at 85 °C) can make it a large share.
**Status:** law SETTLED (forced by F.010102-1..-3, textbook); chip figures WORKING ([D] from typical LP foundry values, [U] for
SMIC55 specifically; test T.01.103-B).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010102-1 | Subthreshold conduction: I_sub ≈ I0 · exp((V_GS − V_T)/(n·kT/q)) · (1 − exp(−V_DS/(kT/q))) (2), plus gate tunnelling and junction leakage. | [S] | Rabaey 2nd ed. ch. 3; K. Roy et al., "Leakage current mechanisms and leakage reduction techniques in deep-submicrometer CMOS circuits", Proc. IEEE 91(2), 2003 |
| F.010102-2 | kT/q = 25.9 mV at 300 K; n ≈ 1.3-1.5. | [S] | Rabaey 2nd ed. ch. 3; Roy 2003 |
| F.010102-3 | V_T itself drops ~1-2 mV/K with rising temperature. | [S] | Roy 2003 |
| F.010102-4 | Leakage flows whenever the domain is powered, clocked or not; clock gating does not reduce it, only power gating does (§ 3.5). | [S] + [D] | Roy 2003; § 3.5 |
| F.010102-5 | 55 nm low-power SRAM bit cells leak of the order of 1-10 pA per bit. | [S] typical LP foundry figures; [U] for SMIC55 | Roy 2003 (technology survey); test T.01.103-B |
| F.010102-6 | On-chip SRAM: 1 MiB = 8.4 Mbit in 32 macros of 8192 × 32 bit (SYSRAM0 320 KiB, SYSRAM1 256 KiB, PMU-SRAM 64 KiB, HIGHRAM0 128 KiB, HIGHRAM1 256 KiB); 30 gate bits (SYSRAM0 has 8 gates for 10 macros) (home: A2.03.01 five rams and ports). | [V] | RKNanoD TRM V1.0 § 12.1, t12-1 |
| F.010102-7 | Domains: VD_PMU/PD_PMU (PMU, GRF, GPIO2, PMU-SRAM; always on); VD_LOGIC/PD_LOGIC (core A, SYSRAM0/1, ROM, all peripheral IP, SYNTH, IMDCT36; off only in the PMU low-power mode with VD_LOGIC "turned off externally"); VD_LOGIC/PD_HIGH (core B, HIFIACC, HIGHRAM0/1, DMAC2, high matrix; software-switchable, PMU_PWRDN_CON bit 1) (home: A2.00.04 power domains). | [V] | RKNanoD TRM V1.0 t5-1, § 5.3.1, § 5.4, § 5.6.1 |
| F.010102-8 | PD_HIGH powered off and on again loses all HIGHRAM contents (all 12 banks of 32 KiB); with only the bank clocks gated for 1 ms all 12 banks keep their contents. Power-down took 1.4 µs, power-up 5.0 µs. | [M REC:M3 2026-11-25, core A 48 MHz, one unit, room temperature] | REC:M3 values "banks kept, clocks gated" 0xFFF, "banks kept, power down" 0x000 |
| F.010102-9 | Recommended ambient −10..85 °C; "with the reference software setup, the reference software will limit the chipset temperature about 85 °C". Maximum junction ("conjunction") temperature 125 °C abs max. Preliminary tables. | [V prelim] | RKNanoD DS V1.8 t3-1, t3-2 notes ① ② |
| F.010102-10 | No temperature sensor on the SoC or the board that software can read; only indirect signals (charger STAT, PVTM ring-oscillator count) (home: A1.08.05 heat). | [V absence] | RKNanoD TRM V1.0 (no sensor chapter); board inspection (A3.00.13 thermal) |
| F.010102-11 | Playback power ≈ 400 mW **battery-side** (reviewers' runtimes → 105-122 mA single-ended at 3.87 V); rail-side it is smaller by the converter factors (home: A1.08.02 capacity math). | [D] from [S] | A1.08.02; reviewers' runtime reports |
| F.010102-12 | Soft standby (SoC alive, everything else off) budgets 0.3-2.2 mA at the battery (home: C4.03.03 paused and standby). | [D] | C4.03.03 |
| F.010102-13 | Other static (bias, not leakage) currents of the same order: system PLL power-down 10 µA typ ("PD=HIGH, @27 °C"); USB PHY suspend ≤ 50 µA from USB_AVDD33 (3.3 V) + ≤ 5 µA from USB_DVDD12 (1.2 V). | [V prelim] | RKNanoD DS V1.8 t3-5, t3-7 |
| F.010102-14 | Leakage bound per SRAM macro (8192 × 32 bit = 262,144 bit): 0.26-2.6 µA ≈ 0.3-3.1 µW at 1.2 V and 25 °C; × 2.8-8 at 55 °C. A bank *clock* gate (the 30 gate bits) does not remove it; only a power-domain cut does. | [D] | § 3.3a |

## 3. Derivation

### 3.1 The subthreshold slope: ~80-90 mV per decade
*Statement.* Leakage rises 10× for every ~80-90 mV that V_T is lower (or V_GS higher below threshold).
*Assumptions.* F.010102-1, F.010102-2; V_DS ≫ kT/q so the last factor of (2) is ≈ 1 [S].
*Proof.* From (2), d(log10 I)/dV_GS = 1/(n·(kT/q)·ln 10); S = n·(kT/q)·ln 10 = (1.3-1.5) × 25.9 mV × 2.303 = **77-89 mV/decade**. ∎
*Breaks if* short-channel effects (DIBL) dominate, which makes leakage depend on V_DS too (then lower VDD also lowers leakage; not
available here, A1.01.03 fixed vdd no dvfs).

### 3.2 Temperature: leakage doubles every 10-20 K
*Statement.* I_leak(T + ΔT) ≈ I_leak(T) · 2^(ΔT/(10..20 K)).
*Assumptions.* F.010102-3 (V_T falls 1-2 mV/K); the slope of § 3.1 (also ∝ T, a smaller effect) [S].
*Sketch.* A 10 K rise lowers V_T by 10-20 mV; with S ≈ 80-90 mV/decade that alone is a factor 10^(10..20/85) ≈ 1.3-1.7; the kT/q
growth of I0 and the thermal-voltage term add the rest, giving the observed doubling per 10-20 K [S Roy 2003]. ∎
*Consequence* [D]: 25 → 50 °C is ×2^(25/20..25/10) = **×2.4-5.7**; 25 → 55 °C is **×2.8-8**; 25 → 85 °C (the datasheet's software
limit) is **×8-64**; colder, 25 → 5 °C is ×0.25-0.5.
*Breaks if* the doubling interval of this process lies outside 10-20 K [U]; T.01.103-B's warm run bounds it.

### 3.3 Chip leakage at 25 °C
*Statement.* Whole-chip leakage ≈ tens to low hundreds of µA at 25 °C, **≈ 0.02-0.25 mW** at 1.2 V.
*Assumptions.* F.010102-5 (1-10 pA/bit) [S/U]; F.010102-6 (8.4 Mbit) [V]; logic of two small M3 cores and peripherals of the same
order as the SRAM [U]; core supply at 1.2 V typ (board regulator; 1.08-1.32 V recommended, RKNanoD DS V1.8 t3-2, preliminary).
*Derivation.* SRAM: 8.4 Mbit × 1-10 pA = **8-84 µA → 0.01-0.1 mW**; logic of the same order → ≈ 16-170 µA in all → × 1.2 V ≈
0.02-0.2 mW; the upper figure is rounded to 0.25 mW for the logic uncertainty. ∎
*Breaks if* SMIC's 55 nm library is a generic (not low-power) flavour with 10-100× more leakage per bit [U]; T.01.103-B bounds it.

### 3.3a Leakage per SRAM macro (what a bank gate cannot save)
*Statement.* One 8192 × 32 macro leaks 0.26-2.6 µA (0.3-3.1 µW) at 25 °C, ×2.8-8 at 55 °C.
*Assumptions.* F.010102-5 [S/U]; 262,144 bit per macro [V F.010102-6]; macro periphery (decoders, sense amplifiers) not counted [U];
F.010102-4 (clock gating leaves leakage).
*Derivation.* 262,144 × 1-10 pA = 0.26-2.6 µA; × 1.2 V. ∎ Gating a bank's clock removes its idle clock power (A1.01.04 clock gating)
but not this; only the PD_HIGH cut removes leakage, for its 12 macros at once (§ 3.5).
*Breaks if* the periphery leaks more than the cells [U]. Not separately measurable with a USB meter (far below its resolution); only
the sum is bounded by T.01.103-B.

### 3.4 When leakage matters
*Statement.* Leakage is irrelevant while playing and decisive only in states of ~1 mA or less.
*Derivation* [D]: playing: 0.02-0.25 mW of ≈ 400 mW battery-side (F.010102-11; rail-side the share is larger by the converter
factor, ×1.1-1.25 on a buck and ×3.2 on an LDO core, still ≤ 0.2 %) = 0.005-0.06 %; even ×8 at 55 °C keeps it ≲ 2 mW (≤ 0.5 %).
Soft standby: 0.3-2.2 mA × ~3.87 V ≈ 1.2-8.5 mW battery-side (F.010102-12); leakage at 25 °C is ≈ 0.2-20 % of that, and at
55-85 °C (×2.8-64, § 3.2) it can reach 0.06-16 mW, i.e. **comparable to or larger than the rest of the standby budget when hot**. ∎
*Assumptions.* § 3.2, § 3.3; the battery-side standby figure compared with the rail-side leakage (the converter factor makes
leakage's battery share larger still, so the conclusion only strengthens).
*Breaks if* the 25 °C figure of § 3.3 is far off (T.01.103-B).

### 3.5 What PD_HIGH off saves: its leakage only, ≤ ~0.1 mW
*Statement.* With PD_HIGH's clocks already gated, powering it off saves 384 KiB SRAM (3.1 Mbit, 12 macros) + core B + HIFIACC
leakage ≈ **15-80 µA at 25 °C ≈ 20-100 µW**; ≈ 0.02 % of playback power.
*Assumptions.* § 3.3 scaling [D/U]; PD_HIGH contents per F.010102-7 [V]; clocks gated first (the clock-tree and idle-FCLK share of
core B, 0.2-1.4 mW at 72-144 MHz, is removed by gating, not by power-off: A1.01.04 clock gating).
*Derivation.* 3.1 Mbit × 1-10 pA = 3-31 µA SRAM + core B/HIFIACC logic ≈ 15-80 µA; × 1.2 V. ∎
*Consequence.* The decision to power PD_HIGH off is about RAM (is a copy kept?) and correctness (a clean core B), not the battery;
its break-even against clock gating is derived in A1.01.05 power gating and retention § 3.3; the decision is C4.02.08 pd high
policy's.
*Breaks if* leakage is 10-100× higher (generic library, § 3.3); then the break-even of A1.01.05 shortens by the same factor.

### 3.6 The "85 °C software limit" cannot be implemented directly
*Statement.* The datasheet's reference software limits the chip temperature to ~85 °C (F.010102-9), but the AP30 gives software no
thermometer (F.010102-10). Temperature limiting is therefore the charger's and the cell protection's job, with at most a relative
PVTM indicator (A1.03.05 rc and ring oscillators, A1.08.05 heat).
*Assumptions.* F.010102-9 [V prelim]; F.010102-10 [V absence]; the PVTM count is relative (no calibration against temperature is
documented) [D].
*Breaks if* a readable sensor is found on the board (A3.00.13 thermal).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010102-1 | Power gating saves only leakage, ≤ ~0.1 mW for PD_HIGH at 25 °C; losing state to save it while playing buys nothing. The choice of when PD_HIGH goes off: C4.02.08 pd high policy. | § 3.4, § 3.5 | RAM 0 · code 0 · cycles 0 · battery ≤ 20-100 µW at 25 °C not saved while playing [D] | reload of core-B code/tables and the risk of a restart, for ≤ 0.1 mW | WORKING |
| R.010102-2 | Every standby-state figure carries leakage with its temperature factor (×2.4-5.7 at 50 °C, ×2.8-8 at 55 °C, up to ×64 at 85 °C), not the 25 °C value alone. The budgets: C4.03.03 paused and standby. | § 3.2, § 3.4 | RAM 0 · code 0 · cycles 0 · battery 0 (a budgeting rule) | a standby-time promise that fails in a warm pocket | WORKING |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| PD_HIGH off only for long idle, standby or correctness, never for energy during playback | C4.02.08 pd high policy | WORKING |
| the deepest reachable idle: PLL off, PD_HIGH off, all gates off, core A in WFI, peers off | C3.04.03 deep states, C4.05.01 state machine | WORKING |
| no kernel decision may assume a temperature | A1.08.05 heat (law), C10.06.02 overheating | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010102-1 | Soft standby in a warm pocket (40-55 °C) | standby floor may be ×2-8 the 25 °C figure; remaining-time estimates use the measured warm floor | T.01.103-B |
| E.010102-2 | Charging + loud playback + full screen (the hottest case, ≈ 1.5-2 W in the case, A1.08.05 heat) | leakage rises but stays ≪ the active budget; nothing to do for leakage | None: follows from § 3.4 |
| E.010102-3 | Cold (−10 °C) | leakage falls (×0.25-0.5 per 20 K colder); other effects dominate (cell resistance, LC response) | None: follows from § 3.2 |
| E.010102-4 | "Sleep mode" on a board without a VD_LOGIC cut path (PMU_ST pins reused for backlight and DAC) | PD_LOGIC leakage (≈ 0.02-0.25 mW at 25 °C) remains in the deepest state | T.01.103-B (by-product) |
| E.010102-5 | PD_HIGH found powered at image entry (PWRDN status 0) | it leaks ≤ 0.1 mW until a decision; not urgent for energy | None: observed in REC:M3 |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010102-1 | PD_HIGH off on stop/pause beyond the break-even and before soft standby | 20-100 µW at 25 °C (×2.8-8 warm) | RAM: a SYSRAM copy of core-B code (≈ 100 KiB) or none (reload from storage) · code: the quiescence protocol (C4.01.06 quiesce path) [U] · cycles: one ≈ 100 KiB copy or read per resume [U] + T.01.103-B · battery: 1.3-2.6 µJ per resume from a SYSRAM copy, 0.61-1.54 mJ from storage, repaid after 13-130 ms or 6-77 s of PD_HIGH off (A1.01.05 § 3.3) | C4.02.08 pd high policy | WORKING |
| O.010102-2 | A real VD_LOGIC cut in suspend (if the board allows it) | the PD_LOGIC leakage share (≈ 0.02-0.25 mW, more warm) | RAM: SYSRAM lost (resume = reboot) · code [U] · cycles: a full boot per resume [U] · battery 0; probably unreachable | C3.04.03 deep states | PENDING power-tree trace (A3.00.05) and T.01.103-B |
| O.010102-3 | None during playback | — | RAM 0 · code 0 · cycles 0 · battery 0 | None: leakage is ≤ 0.06 % of playback | — |

## 7. Corruption modes

None: leakage does not disturb stored state. An SRAM cell keeps its bit as long as VDD exceeds its data-retention voltage, well
below the operating minimum, whatever the leakage (A1.02.01 sram cell and array, A1.01.05 power gating and retention); state loss
comes only from power gating (intended) or supply collapse (A1.08.04 regulators).

## 8. Protection and security

None at this layer: no program can change leakage except by the power states it is allowed to request, which the kernel owns
(C4.06.02 security). Heat as an attack (keeping the device hot to drain it) is a drain problem handled by accounting (C4.03.07 per
task energy); the effect does not persist once the load stops and the case cools.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What is the soft-standby floor, and how does it move with temperature? Can the PMU cut VD_LOGIC? | **T.01.103-B**: USB meter; enter the soft-standby state (C4.03.03) for 60 s at room temperature and again after 30 min in a warm pocket; optional experimental TRM sleep-mode entry | 0.3-2.2 mA battery-equivalent at room temperature; warm ≤ ×2 higher; a further drop only if a VD_LOGIC cut path exists | > 4 mA (an unidentified consumer; bisect by peer chip and gate) or warm > ×4 (leakage far above § 3.3) | § 3.3-3.4; R.010102-2; E.010102-4; F.010102-14 (bounds the per-macro figure only as part of the sum) |

## 10. Cross-links

- **Up:** [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../../chip/00-overview/04-power-domains.md) — which blocks sit in PD_PMU, PD_LOGIC and PD_HIGH
  and which can be cut; [A2.03.01 The five RAMs and their ports](../../chip/03-sram-and-boot-rom/01-five-rams-and-ports.md) — RAM sizes, 32
  macros and 30 gate bits; [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../../chip/05-pmu/02-pd-high-switching.md) — the register sequence that
  cuts and restores PD_HIGH.
- **Down:** C4.02.08 PD_HIGH policy — decides
  when PD_HIGH goes off; C4.03.03 Paused and standby
  — the standby budgets that must carry the temperature factor; C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable
  — the deepest idle the kernel can reach; C4.05.01 State machine
  — the power states and their transitions.
- **Sideways:** [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](01-switching-energy.md) — the dynamic term that dominates while anything runs;
  [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](05-power-gating-and-retention.md) — the break-even of a PD_HIGH cut against clock gating;
  [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](../08-energy-storage-and-heat/05-heat.md) — no readable thermometer, case temperatures per load;
  [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) — the PVTM count as a relative
  speed and temperature indicator.

## 11. Sources

- RKNanoD TRM V1.0 t5-1, §§ 5.3-5.6, § 12.1 t12-1; RKNanoD datasheet V1.8 t3-1, t3-2 (notes ① ②, preliminary), t3-5, t3-7.
- [S] Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 3; Roy, Mukhopadhyay, Mahmoodi-Meimand, Proc. IEEE
  91(2), 2003.
- Device record REC:M3 (2026-11-25; munix tests/results/2026-11-25-m3-ap30.toml).
