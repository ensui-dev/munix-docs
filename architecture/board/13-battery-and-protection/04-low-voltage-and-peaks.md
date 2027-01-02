# A3.13.04 Battery: low voltage, load peaks and cold cells

> A3.13.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** How low may the cell go, how do load peaks, age and cold move that, and can the battery reading be trusted there?
**Answer.** 3,450 mV under ~115 mA is about 2 % left (3,350 mV ~1 %); the curve falls off a cliff below 3,640 mV (5 % → 2 % is 180 mV). The
binding electrical limit is the SoC's 3.3 V IO class (≥ 2.97 V): at the loaded cut-off of 3,450 mV, a 0.3 A peak leaves the IO rail about
0.30 V above that limit with a new cell and about 0.15 V with an aged or cold one (one formula and table, in A3.14.01); the DAC's VP with
HV_EN = 1 needs ≥ 3.3 V. So 3,450 mV loaded must not be lowered, and the warning sits at 3,620 mV (~5 %, ~30 min). Two traps: a cable pull on
a low cell drops the system by the power path's body diode (0.6-0.7 V) for ~0.1-1 ms, below the IO minimum for any cell under about
3.7-3.9 V; and if the battery ADC follows the 3.3 V rail, the reading stops falling (even rises) once that rail drops out.
**Status:** WORKING C-12 (values); the ADC reference open (T.03.024-W); the blackout after VBUS edges WORKING C-40.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031304-1 | 3,450 mV under ~115 mA ≈ 2 % left; 3,350 mV ≈ 1 %; going lower gains minutes | [D from the curve, A3.13.01 F.031301-7] | `NOTES:research` |
| F.031304-2 | Today's thresholds: off below 3,450 mV for 20 s, floor below 3,350 mV for 2 s, no start below 3,300 mV without USB, warning below 3,620 mV for 10 s (≈ 5 %, ~30 min; an older 3,550 mV ≈ 3 % gave < 20 min), re-armed 50 mV above, a time guard (mean below 3,560 mV for 8 min → off), no flash save below 3,400 mV. Another open firmware uses 3,400 mV off and 3,470 mV "no more disk writes" on two players | [V munix@8e4d7b4 services/power/include/munix/battery.h, services/power/battery.c; D; S (Rockbox targets)] | `CODE:munix@8e4d7b4` · `NOTES:research` |
| F.031304-3 | Curve cliff below 3,640 mV: 5 % to 2 % is 180 mV | [D from A3.13.01 F.031301-7] | `NOTES:research` |
| F.031304-4 | The SoC's 3.3 V IO class needs ≥ 2.97 V (abs max 3.6 V; core 1.08-1.32 V): the board need is F.031401-2 in [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) | [D from F.031401-2] | `DS:RKNANOD-1.8` |
| F.031304-5 | Path resistance cell → reading: 0.15-0.20 Ω for a new cell (from the charge lift with the thermally limited charge current; home F.031301-8 in [A3.13.01 Battery: the cell and its charge curve](01-cell-and-percent-curve.md)); × 1.5 per 10 °C colder, × 2 aged: ≈ 0.45 Ω old or cold | [D from F.031301-8, F.031301-10; U charge current] | `NOTES:research` · `REC:M5` |
| F.031304-6 | Peak load ≈ 0.3 A (a card write up to 80 mA, backlight 80 mA, core, amplifier), order of magnitude only; linear-regulator dropout 0.1-0.3 V for SOT-23-5 parts at 100-300 mA (A3.14.01 uses 0.15-0.25 V) | [U peak; S dropout class] | `NOTES:research` |
| F.031304-7 | The DAC's VP needs ≥ 3.3 V with HV_EN = 1 (as stock sets it; 3.0 V with HV_EN = 0); below that its VP_LDO drops out and peaks above −11 dBFS (Class H upper rail) can clip: the DAC's own facts are F.030104-17 in [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) | [D from F.030104-17] | `DS:CS43198` |
| F.031304-8 | Load sharing (a board fact, [A3.00.05 Power tree](../00-board/05-power-tree.md)): Q1 (AO3415-type P-FET at BAT+) + `SL` Schottky; when USB goes, the P-FET's body diode carries the load until its gate discharges: VSYS ≈ V_bat − 0.6-0.7 V for τ_gate = R_gate × C_iss (~0.1-1 ms) | [D from A3.00.05; M parts (medium-high); U nets, τ_gate] | `BOARD:recon` · `NOTES:research` |
| F.031304-9 | A full cell reads the same with and without the cable: no charge current flows and the system is not on the cell (fits load sharing) | [M device readings, project notes] | `NOTES:research` |
| F.031304-10 | Battery ADC on this board: 1 step = 4.88 mV (stock formula); which reference the converter uses is open — R1, the trimmable 2.4-2.6 V source (fits the evaluation board's 2:1 divider), or R2, the 3.3 V analog supply (needs a ~1.52:1 divider); the divider values are unknown. The SoC side (register, reset value, the TRM's own contradictions) lives in [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) | [D from A2.13.02 D1; V stock V1.7.8 formula; U divider] | `STOCK:V1.7.8` · `TRM:RKNANOD-1.0` |
| F.031304-11 | Under R2, with k = 1.515 and V_do = 0.15 V, the stock formula reads: true 3.60 V → 3,599; 3.45 → 3,452; 3.40 → **3,452**; 3.30 → **3,457**; 3.20 → **3,462** mV (table and derivation: A2.13.02 D2) | [D from A2.13.02 D2] | `NOTES:research` |
| F.031304-12 | Under R1 the reference is independent of the 3.3 V rail (while its own supply has headroom): no trap | [D from A2.13.02 D2] | `NOTES:research` |
| F.031304-13 | A full cell reads 4.29-4.30 V; if the float is 4.35 V the chain reads ≈ 1.2 % low (k_cal ≈ 1.012): plausible within divider tolerance and reference trim | [M device readings; D] | `NOTES:research` |
| F.031304-14 | Load-synchronous reading errors (backlight on-phase, card writes, Bluetooth bursts: 2-16 mV at 0.15-0.20 Ω) are F.031303-7 in [A3.13.03 Battery: relaxation after a cable change](03-relaxation.md) | [D from F.031303-7] | `NOTES:research` |

## 3. Derivation
**3.1 Lowest usable battery voltage: the one margin table.** The IO-rail margin at the loaded cut-off is computed once, in
[A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) (D2): V_rail,peak = V_cut − (I_peak − I_ref) · R_path − V_do
with V_cut = 3,450 mV measured at I_ref ≈ 115 mA, I_peak 0.3 A. Result: **0.30 V** over 2.97 V with a new cell at 25 °C (R_path 0.15 Ω,
V_do 0.15 V), 0.29 V at R_path 0.20 Ω, **0.15 V** with an aged or cold cell (0.45 Ω, 0.25 V) [D from A3.14.01 D2; conditions there: the 3.3 V
rail is a linear regulator from the cell (U, T.03.035-C), the peak 0.3 A (U), V_cut read by an ADC whose reference is open (C-12)].
Open-circuit-type floors (2.97 V + V_do + I_peak · R_path = 3.17 V new / 3.36 V aged) are not comparable with a loaded reading and are not
used [D]. So the cut-off must not be lowered, and it must be measured under a typical load: an at-rest reading overstates the loaded
voltage by I × R_path.
**3.2 Second reason: VP.** If VP sits on VSYS, VP ≈ V_reading − I × R_Q1 (R_Q1 ≈ 0.05 Ω): at 3.45 V and 115 mA, VP ≈ 3.44 V, 140 mV above the
HV_EN = 1 minimum; during a 0.3 A peak the reading drops by another (0.3 − 0.115) × R_path = 28-37 mV (new) or 83 mV (aged, cold), so VP ≈
3.36-3.41 V: 60-110 mV of margin [D; U where VP sits, T.03.014-C]. A design that ever runs below 3.45 V must switch to HV_EN = 0 (1.41 V full
scale) at a pause (the DAC's home: A3.01.04).
**3.3 Peaks.** The loaded reading already contains the ~115 mA of playing; a 0.3 A peak adds (0.3 − 0.115) × R_path: 28-37 mV new, 83 mV
aged or cold, from 3,450 mV to 3,413-3,422 mV or 3,367 mV at the cell side, which A3.14.01 D2 turns into the 0.15-0.30 V rail margin [D].
**3.4 Cable pull on a low cell.** VSYS = V_bat − 0.6-0.7 V during the gate discharge; through a linear regulator the 3.3 V rail ≈ VSYS − V_do:
at V_bat = 3.6 V, ≈ 2.65-2.85 V, below 2.97 V [D]. Rail capacitors hold a 0.1 ms dip at 100 mA only if C ≥ 0.1 ms × 0.1 A / 0.33 V ≈ 30 µF
[D]. Risk region: V_bat − (0.6-0.7) − V_do < 2.97 V → V_bat below 3.72-3.92 V, about 3.7-3.9 V with I × R included [D]. The rising edge adds
an inrush step on VSYS (A3.00.12). So the 100 ms write blackout applies after **either** VBUS edge and at **any** battery level (C-40): a
level-dependent blackout would need a battery reading that is itself uncertain by ± 2-3 % (F.031304-13) right at the edge of the risk
region [D]. Test: T.03.012-W.
**3.5 The ratiometric trap.** Under R2, code = 1024 × (V_bat / k) / V_ref with V_ref = V_bat − V_do in dropout: below the dropout edge the
code stays ~707-709 and the reading **rises** slightly as V_bat falls (F.031304-11; derivation A2.13.02 D2) [D]. The 3,450 mV cut-off may
then fire late or never, running the cell to the regulator's and the SoC IO's limit: the brown-out region [D]. Under R1 no trap. Hence,
until T.03.024-W, a rail-independent guard (a reading that has not fallen for a long time on battery while the run-time estimate says it
should have, or rising storage errors near the cut-off → power off) [D]. Today's time guard (mean below 3,560 mV for 8 min) bounds the
run-down under R2 to about 15 mAh while playing.
**3.6 Cold.** Impedance × 1.5 per 10 °C colder; at −20 °C the open-circuit curve is up to 165 mV lower [S; S rel, A3.13.01 F.031301-10/-11]:
a cold cell reaches the loaded cut-off earlier with charge left; this is correct (the IO limit binds), not a fault [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031304-1 | The loaded cut-off stays at ≥ 3,450 mV and is measured under a typical load (the margin of A3.14.01 D2 is 0.15-0.30 V only there); a warning has to come well above it because of the cliff (F.031304-3; value chosen: C4.04.01 Battery cut-off and the write fence, today 3,620 mV) | § 3.1, § 3.2 | 0 · 0 · one battery reading per check · gives up ≈ 2 % of the cell below the cut-off | brown-outs and DAC clipping near empty | WORKING C-12 |
| R.031304-2 | No new flash commit starts below 3,400 mV loaded: a load peak (§ 3.3) during a commit could end it halfway; what must be saved is saved earlier, while above it (when: C4.04.01) | § 3.1, § 3.3 | 0 · ~20 B code per write path [E] · one comparison per commit · 0 | a commit torn by a sag | WORKING C-12 |
| R.031304-3 | Until T.03.024-W, a guard that does not depend on the reading falling (time below a level, or rising storage errors near the cut-off → power off) | § 3.5 | 8 B RAM [E] · ~40 B code [E] · per sample · ≤ 15 mAh run-down under R2 | the cell run into the brown-out region unseen | WORKING C-12 |
| R.031304-4 | No flash or card write starts in the first 100 ms after **either** VBUS edge, at **any** battery level (home of the rule: C6.01.08 Write admission and fences) | § 3.4 | 4 B RAM [E] · ~20 B code [E] · one timestamp per edge · 0 (a write delayed ≤ 100 ms) | a write during the body-diode dip or the inrush step | WORKING C-40 |
| R.031304-5 | The battery chain's gain is uncertain by ± 2-3 % (≈ ± 100 mV at 4 V): thresholds near the cut-off need either that margin or a per-device gain learned at a known voltage (method: C4.04.03 The player cannot measure its own consumption; end of charge, median of several, clamped ± 3 %, checked against the full-cell reading at rest) | F.031304-13 | 4 B stored [E] · ~60 B code [E] · once per charge · 0 | ± 100 mV moves the cut-off past its margin | WORKING |
| R.031304-6 | Near the cut-off the backlight is the largest controllable peak (80 mA of ~0.3 A): lowering it raises the rail margin by ≈ 0.04 A × R_path per 50 % of level (which level, below which voltage: C4.04.04 Current peaks on a low or cold cell; proposed ≤ 50 % below ~3.5 V) | § 3.3 | 0 · ~20 B code [E] · per sample · saves ≈ 20-40 mA at full level [E] | an earlier brown-out | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031304-1 | Cable pulled at 3.55-3.60 V with music | no restart expected; a restart confirms the dip | T.03.012-W |
| E.031304-2 | Old cell in the cold at 3.45 V loaded under a 0.3 A peak | ≈ 3.37 V at the cell side, the rail 0.15 V above its limit (A3.14.01 D2): still legal; the cut-off fires on the loaded reading | T.03.254-B |
| E.031304-3 | Reading flattens near 3.45 V (R2 case) | the guard R.031304-3 powers off | T.03.024-W |
| E.031304-4 | Sample taken during a card write or at full backlight | averaged out ([A3.13.03 Battery: relaxation after a cable change](03-relaxation.md) R.031303-3) | none |
| E.031304-5 | Power key held near empty (the 8 s cut) | the 4 s internal fence applies as well (C-8) | T.03.013-W |
| E.031304-6 | USB plugged in on a low cell | the rising edge's inrush step; the same 100 ms blackout (C-40) | T.03.012-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031304-1 | A spare ADC channel found on a rail divider (VBUS, VSYS, 3.3 V, NTC) | a measurement nothing has today (a rail monitor that ends the C-12 doubt) | none if it exists · one extra conversion per sample | unknown | T.03.025-W | C4.04.01 Battery cut-off and the write fence |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031304-1 | writes in flight | a brown-out near empty or at a cable pull | record CRCs | the older copy | R.031304-2, R.031304-4 |
| C.031304-2 | computation (no brown-out detector) | the IO rail below 2.97 V while the core runs: weaker outputs, shifted thresholds, SD CRC errors | a rising CRC error rate near the cut-off | power off | R.031304-1, R.031304-3 |
| C.031304-3 | DAC registers | VD dips below the DAC's power-on reset (0.95 V falling): reset values (muted, −60 dB) | read-back at the next level change | re-initialise | safe direction (A3.01.04) |

## 8. Protection and security
A wrong battery reading can only move the power-off early or late; late is the dangerous direction (a brown-out during a write) [D]. A stray
write to the SARADC reference register shifts readings by up to ± 4 % (the 2.4-2.6 V trim) or turns the reference off (A2.13.02):
re-asserting the ADC configuration before each decision closes that (today the ADC driver never writes it; **MUNIX, not fixed**). Voltage glitching by a
physical attacker is possible (no brown-out detector; **hardware** (no software can fix it)) and is weighed in
C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter. No persistence. Cost: a few APB writes per
decision.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| ADC reference R1 vs R2 | T.03.024-W | readings shift ∓ 4 % with the trim and change with bit 0 (R1) | no change (R2: the trap is real) | R.031304-3, C-12 |
| Divider values | T.03.026-C | 200 k / 200 k | other values (R2 support) | § 3.5, F.031304-10 |
| Cable-pull brown-out | T.03.012-W | at 3.55-3.60 V, 10 pulls with music: no reset; the minimum code dips ≤ 1-2 steps in the 2 ms after VBUS falls | a reset without a clean-shutdown mark | R.031304-4, F.031304-8 |
| Bench undervoltage | T.03.254-B | clean power-off at 3,450 mV, no corrupt slot | reset or corruption above 3,450 mV | R.031304-1, R.031304-2 |
| Spare channels as rail monitors | T.03.025-W | some rails visible | all fixed or floating | O.031304-1 |
| Peak system current and the rail mapping | T.03.035-C | ≈ 0.3 A; the 3.3 V rail from a linear regulator | > 0.4 A, or another topology: re-derive A3.14.01 D2 | F.031304-6, § 3.1 |
| Where VP sits | T.03.014-C | VP on VSYS | a fixed rail (then § 3.2 does not bind) | § 3.2 |
| R_path behind every figure here | T.03.249-B | charge current 0.6-0.8 A with a 125-140 mV lift | see A3.13.01's open questions | F.031304-5 |

## 10. Cross-links
- [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) — the one formula and margin table for the IO rail at the cut-off.
- [A3.14.02 Hold-up time and the missing brown-out detector](../14-regulators-and-rails/02-hold-up-and-no-bod.md) — what a sag does with no detector.
- [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../../physics/08-energy-storage-and-heat/04-regulators.md) — dropout and hold-up laws.
- [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) — R1 / R2 and the trap's derivation.
- [A3.00.05 Power tree](../00-board/05-power-tree.md) — the load-sharing path behind the cable-pull dip.
- [A3.13.01 Battery: the cell and its charge curve](01-cell-and-percent-curve.md) — the curve and R_path.
- [A3.08.03 Backlight: energy](../08-backlight-driver/03-energy.md) — the backlight as the largest controllable peak.
- [A3.11.02 The eight-second power cut](../11-power-key-and-latch/02-eight-second-cut.md) — the hold that C-8's fence guards.
- C4.04.01 Battery cut-off and the write fence — the service that applies the cut-off and fence.
- C4.04.04 Current peaks on a low or cold cell — limiting peaks near empty.
- C10.01.01 Brown-out — the fault path when the margin is lost.
- C6.01.08 Write admission and fences — where the 3,400 mV fence and the VBUS blackout are enforced.
- C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce — the VBUS edges that start the blackout.
- R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — the conflict over the thresholds and the ADC reference.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
