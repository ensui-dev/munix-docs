# A2.13.02 SARADC reference: what the converter measures against

> A2.13.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the SARADC converts against, and what not knowing it forces. The TRM says the ADC uses its supply as the reference; the same
chapter documents a trimmable 2.4-2.6 V source (`GRF_VREF_CON`) with a power-down bit, and the datasheet has a reference-output and a
reference-input ball. The TRM also disagrees with itself on that register's reset value (bit 0 = 0 in three places, 1 in one). The
loader and stock write trim 3, band-gap select 5 and **bit 0 = 1** (which the TRM text calls "power down") while converting. The stock
battery formula fixes only the product divider × reference. Two readings fit: **R1** an internal ≈ 2.5 V reference (no trap), **R2**
the 3.3 V rail with a different divider — under R2 the battery reading stops falling below ≈ 3.45 V (the ratiometric trap), so a
low-battery cut-off can be blind. One read-only test settles it. Until then every battery constraint must hold under both readings.
Status: facts SETTLED; the reference identity OPEN (C-12).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021302-1 | TRM ch17.1: the ADC "uses the supply and ground as its reference which avoid use of any external reference"; fig. 17-1 labels "REFP (VDDA_SARADC)" | [V] | RK-TRM-1.0 ch17.1, fig. 17-1 |
| F.021302-2 | `GRF_VREF_CON` (0x500100CC): bits 6:4 `adc_vbg_sel`, 3:1 `vref_trim` (000 = 2.4 V … 111 = 2.6 V), 0 `ref_pwd` ("when high the block is power down"); write mask 31:16 | [V] | RK-TRM-1.0 ch17 p. 314; ch4 GRF |
| F.021302-3 | **TRM conflict (reset value):** the chapter-4 register summary (0x18), the chapter-17 summary (0x18) and the chapter-17 field table (`ref_pwd` reset 0) say bit 0 resets to **0** (reference on by the TRM's polarity); the chapter-4 field table gives 6:4 = 1, 3:1 = 4, **0 = 1** (→ 0x19). Reading used: 0x18 (three against one); the actual value is read once at image entry (Q.A21302-1) | [V] both | RK-TRM-1.0 ch4 summary and field table; ch17 summary and field table |
| F.021302-4 | Datasheet: separate balls `ADC_REF_OUT` (G9, output) and `ADC_VREF` (H9, input); "positive reference" range 0.5-0.99 × AVDD33 (table 3-6; table 3-2 says 0.2-0.9 ×, A2.13.01 F.021301-9); input range "0.01-0.99 × SAR_AVDD33" | [V prelim] | RK-DS-1.8 tables 2-2, 3-2, 3-6 |
| F.021302-5 | The stock loader's ADC init and the stock firmware's ADC init write `GRF_VREF_CON` = 0x57: vbg 5, trim 3, **ref_pwd = 1**, then wait 10 ms (loader) | [V stock V1.7.8] + [S loader notes] | STOCK-V1.7.8; B0.00.02 |
| F.021302-6 | Stock keeps ref_pwd = 1 whenever it converts and sets it to 0 only together with gating the clocks at shutdown — the opposite of the TRM's polarity | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021302-7 | Stock battery formula: mV = raw × 5000 / 1024 (= 2.5 V full scale × 2); today's battery service uses the same formula | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 services/power/include/munix/battery.h |
| F.021302-8 | A full cell reads 4.29-4.30 V with that formula on one unit | [M REC: charge/rundown log] | charge log |
| F.021302-9 | The vendor's evaluation board divides the battery by 200 kΩ / 200 kΩ; the AP30's divider values are unknown | [S EVK] + [U] | EVK schematic; test T.01.615-C |
| F.021302-10 | Today's ADC driver never writes `GRF_VREF_CON` (inherits the loader's 0x57) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/adc/adc.c |
| F.021302-11 | `GRF_VREF_CON` survives SYSRESETREQ, the CRU global soft reset and the watchdog reset (the GRF is kept across all three, measured) and is reset by power-on | [M REC:T34, REC:T40, A2.06.01 F.020601-12, -13 GRF kept] + [V RK-TRM-1.0 ch3.4] | A2.06.01 F.020601-12, -13; RK-TRM-1.0 ch3.4; REC:T34; REC:T40 |
| F.021302-12 | The wording "internal 2.5 V source" found in earlier project notes is not established; VREF_CON bit 0 is "reference power down" by the TRM text (correction FC-4) | [V RK-TRM-1.0 ch17] | R1.05.01 FC-4 |
| F.A21302-1 | Today's battery service already has a rail-independent rule: power off when the mean has been below 3560 mV for 8 minutes "whatever the reading says by then", because "the reading would then stop at about 3450 mV" if the reference follows the 3.3 V supply; cut-off 3450 mV for 20 s, floor 3350 mV for 2 s, no flash write below 3400 mV | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/power/include/munix/battery.h |
| F.A21302-2 | Charger candidate (identity of the AP30's part [U]): constant-voltage float 4.35 V ± 1 % (variant B), termination at ICC/10, STAT open-drain low while charging | [V SC70562x DS for the candidate] + [U identity] | SC70562x DS (© 2022, distributor copy, sha256 537ae924…); A3.12.01 |

## 3. Derivation
**D1. What the stock formula fixes.** code = 1024 · (V_bat/k) / V_ref; stock reads mV = code · 5000/1024, so it assumes k · V_ref =
5.0 V [F.021302-7]. The full-cell reading 4.29 V [F.021302-8] with a true full cell of 4.10-4.40 V gives k · V_ref = 5.0 · V_true /
4.29 = 4.78-5.13 V [D]. This fixes only the product.
- Under k = 2 (the evaluation board's divider): V_ref = 2.39-2.56 V, inside the 2.4-2.6 V trim range → **R1** [D]. Under k = 2 a
  3.3 V reference would imply a 5.66 V cell, a 1.8 V reference a 3.09 V full cell: both impossible [D].
- Under V_ref = 3.3 V: k = 1.45-1.55 (≈ 5000/3300 = 1.52) → **R2** [D], requiring an AP30 divider unlike the evaluation board's [U].
- **R3**: an external reference IC [U, not seen].
So the board net (a G9-H9 link or not) and the divider decide; neither is traced [U] (C-12).

**D2. The ratiometric trap under R2.** When the 3.3 V regulator drops out (V_bat < 3.3 V + V_do), V_ref = V_bat − V_do and code =
1024 · (V_bat/k)/(V_bat − V_do). With k = 1.515, V_do = 0.15 V [assumed, D]:

| True V_bat | V_ref | code | stock formula reads |
|---|---|---|---|
| 3.60 V | 3.30 | 737 | 3599 mV |
| 3.45 V (dropout edge) | 3.30 | 707 | 3452 mV |
| 3.40 V | 3.25 | 707 | **3452 mV** |
| 3.30 V | 3.15 | 708 | **3457 mV** |
| 3.20 V | 3.05 | 709 | **3462 mV** |

Below the dropout edge the reading stops falling and even rises: a cut-off at 3450 mV may trigger late or never, running the cell into
the brown-out region (C10.01.01) [D]. Under R1 the band-gap reference is independent of the 3.3 V rail (while its own supply has
headroom): no trap. What breaks D2: a different V_do (moves the edge), or R1 true. Today's time-based rule [F.A21302-1] bounds the
run-down under R2 to 8 minutes below a mean of 3560 mV (≈ 15 mAh while playing, by the code's own note).

**D3. Sensitivity to the trim.** Readings scale as 1/V_ref. Trim 0 → 7 spans 2.4 → 2.6 V: **8.3 %** end to end, ±4 % around 2.5 V
[D]: battery ±170 mV at 4.2 V (state of charge off by tens of %); key codes move up to ±35 codes at 850 — **A (≈ 855) falls into B's
range below 850 with only a −0.6 % change** if the ladder is not ratiometric (A2.13.03) [D].
- Trim 3 at uniform steps = 2.4 + 3·0.2/7 = **2.486 V**: readings 0.57 % high = +24 mV at 4.2 V against the 2.5 V assumption [D].
- After a power-on path that bypasses the loader's ADC init (MaskROM, a future own loader), the register sits at its reset value
  (trim 4 = 2.514 V; ref_pwd 0 by three of the TRM's four statements): readings are **1.1 % lower** than today (2.486/2.514) at uniform
  steps [D], plus whatever ref_pwd = 0 means (D4).

**D4. The ref_pwd polarity.** The loader and stock set 1 while converting [F.021302-5/-6]. Either the TRM text is inverted (1 = on),
or the 2.5 V block is not what feeds `ADC_VREF` (R2) [D]; T.A2.511-W (Q.021302-2) separates them.

**D5. Calibration against the charger.** In its constant-voltage phase the charger holds BAT at V_float ± 1 % and ends at
I_term ≈ I_chg/10 [F.A21302-2, for the candidate part]. A reading just before the charger's STAT (GPIO2_3) goes from low to high with
VBUS present is a calibration point accurate to ≈ ±1 %: k_cal = V_float / reading. One unit reads 4.29-4.30 V full: if V_float =
4.35 V, the chain reads ≈ 1.2 % low (k_cal ≈ 1.012), plausible within divider tolerance and the trim range [D]. This removes the
reference-spread term that dominates the accuracy budget (A2.13.03 D3) under R1, or under R2 above dropout; it does **not** remove the
R2 trap below dropout. Caveat: a different charger variant has V_float 4.2 or 4.4 V: sanity-check the gain against the full-cell
reading at rest.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021302-1 | The reference depends on a GRF register that the loader sets and a non-loader start leaves at its (disputed) reset value; a reading is only comparable across starts if the ADC's owner writes `GRF_VREF_CON` itself (0x57 until the tests decide) and waits 10 ms before trusting a reading | D3, F.021302-10 | 0 B · ~12 B · 1 GRF store + 10 ms once per start · 0 | −1.1 % (or undefined) after a non-loader power-on path | WORKING | B3.02 first set-up (ADC reference with the ADC clock); C1.01.12 saradc contract |
| R.021302-2 | A stray GRF store shifts every reading ±4 % or kills the reference, and nothing flags it; the fields must be re-asserted (or read back) before each battery decision | D3 | 4 B shadow · ~20 B · 1 GRF access per decision · 0 | a shifted cut-off, key misreads | WORKING | C4.04.01 battery cut-off and the write fence; C10.05.03 configuration scrubbing |
| R.021302-3 | Until R1/R2 is settled the ADC alone cannot be trusted below ~3.5 V: under R2 the reading flattens at ≈ 3.45 V | D2 | 0 (a rule of use) | the cut-off fooled: a brown-out during a write | OPEN C-12 | C4.04.01 battery cut-off |
| R.021302-4 | A rail-independent second guard is needed under R2 (time since a last trustworthy level, or storage errors near the cut-off) | D2 | ~8 B · ~60 B · one compare per sample · 0 | unbounded run-down under R2 | WORKING | C4.04.01 battery cut-off |
| R.021302-5 | The chain's gain (divider × reference) spreads by several per cent per unit; only a per-device correction learned at end of charge (median of several charges, clamped to ±3 %) removes it | D5 | 4 B stored · ~80 B · once per charge · 0 | ±2-3 % chain error ≈ ±100 mV at 4 V moves the cut-off by more than its margin | WORKING | C4.04.03 self-measurement |
| R.021302-6 | `GRF_VREF_CON` has a write mask: a field-local write needs no read-modify-write and cannot disturb other GRF fields | F.021302-2 | 0 | races with other GRF users (only if written without the mask) | SETTLED (forced by F.021302-2) | C1.01.04 pins/GRF contract |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021302-1 | Reference not settled after power-up | readings low/high for ms: 10 ms wait | — |
| E.021302-2 | Power-on through MaskROM / an own loader (no loader ADC init) | reset values (trim 4, ref_pwd disputed): R.021302-1 | Q.A21302-1 |
| E.021302-3 | Cell near empty under R2 | the reading is flat/high: R.021302-4 | T.03.024-W |
| E.021302-4 | Supply droop during a heavy load | supply-referenced (R2): codes shift; R1: only if the reference droops | — |
| E.021302-5 | Watchdog reset | `GRF_VREF_CON` kept as the last image left it (the GRF survives the watchdog, REC:T40): re-assert anyway | REC:T40 |
| E.021302-6 | Chip sleep (PD_LOGIC off) | the GRF (PD_PMU) keeps the field; the reference may have stayed on | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021302-1 | End-of-charge self-calibration (D5) | removes the dominant reference-spread term (up to ±4 % untrimmed) | 4 B stored · ~80 B · once per charge · 0 | medium | charger identity (A3.12.01) | deferred: C4.04.03 self-measurement |
| O.021302-2 | Power the reference down with the converter between bursts | part of the 55 µA reference current [V prelim RK-DS-1.8 table 3-6] | 0 · ~8 B · a settle time per burst (10 ms if the loader's wait is needed) · −≤ 55 µA | low (likely not worth it for key polling) | T.A2.511-W, T.A2.508-W | deferred: C4.02.05 ADC power |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021302-1 | every reading (±4 %) | stray store to `vref_trim` | the battery reading jumps at constant load; key misreads | rewrite (R.021302-2) | GRF single owner |
| C.021302-2 | reference off or shifted | stray store to `ref_pwd` / `adc_vbg_sel` | battery and the ladder's idle level (≈ 1023 with no key) both move | rewrite | GRF single owner |
| C.021302-3 | the stored calibration word | bad end-of-charge detection | bound the correction, median filter | reset to 1.0 | R.021302-5 clamps |
| C.021302-4 | battery state | wrong reference | plausibility window + consecutive-sample rule (A2.13.03) | recompute after reboot | R.021302-1/-2 |
## 8. Protection and security
A write to `GRF_VREF_CON` fakes a dying battery (forced shutdown, denial of service) or a healthy one (run into brown-out), and shifts
key decoding (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Reach: anyone who can store to the GRF (no MPU [M REC:T0, REC:M3]; no block refused an unprivileged read on the device [M REC:T34]). Containment: the GRF is kernel-only in the checker
(C5.03.01); re-assertion (R.021302-2); plausibility rules. Cost: a few APB writes per decision. A late power-off is the dangerous
direction (brown-out during a write, C10.01.01); the time guard (R.021302-4) bounds it. Weakest path: kernel bugs and core-B code.
Persistence: the field survives SYSRESETREQ [F.021302-11], so a planted trim outlives the image that wrote it until R.021302-1
re-writes it. Security consequences: C11.03.10 Bytes from the other chips: I2C answers, SD responses, ADC values.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021302-1 | T.03.024-W (device, read-only image, cable out): read ch0 (average of 64) and ch1 with a key held at `vref_trim` 0, 4, 7 | R1: the code at trim 0 ≈ 8 % higher than at trim 7 (∝ 1/V_ref) | no change: the reference is the supply or external (R2/R3) | C-12, R.021302-3 |
| Q.021302-2 | T.A2.511-W (same set-up): ch0 with ref_pwd = 1, then 0 (10 ms settle each) | codes change drastically at 0 → 1 = on (TRM text inverted) | no change at either: the 2.5 V block is not in the path, or 0 is also on | D4 |
| Q.021302-3 | T.01.615-C (board continuity): resistance from BAT+ and from ADC0's ball region; continuity G9-H9 | 200 k / 200 k and a G9-H9 link (R1) | a 1.5:1 divider, no link (R2) | D1 |
| Q.021302-4 | T.A2.512-D (device logging): charge and rundown log with the STAT edge | a calibration point, gain within ±3 % | outside: the chain or the charger assumption is wrong | R.021302-5 |
| Q.A21302-1 | T.A2.513-D (device, read-only row in the next test image): read `GRF_VREF_CON` at image entry after a loader start, and after a start that skipped the loader's ADC init if one is available | 0x57 after the loader; 0x18 (or 0x19) otherwise | another value | F.021302-3's conflict; E.021302-2 |

## 10. Cross-links
- Up: [A2.13.01 SARADC block, clock and conversion timing](01-block-and-timing.md) — converter, clock, timing; [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) — the GRF block that holds `GRF_VREF_CON`; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) — what survives which reset.
- Up (physics): [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../../physics/06-analog-and-audio-physics/07-sar-adcs.md) — reference and ratiometric behaviour.
- Down: [A2.13.03 SARADC channels: battery, key ladder, spare inputs](03-channels.md) — battery divider and key ladder; C4.04.01 Battery cut-off and the write fence — the thresholds and the time guard; C4.04.03 The player cannot measure its own consumption — per-device calibration; C10.01.01 Brown-out — what a late cut-off risks; [B0.00.02 The state the reset, the ROM and the stock loader leave: the start stage's input](../../startup/00-front/02-state-left-by-rom-and-loader.md) — the loader's 0x57 and 10 ms wait.
- Sideways: [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md) — V_float and STAT for the calibration point; R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — the conflict.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch17.1, fig. 17-1, p. 314 (`GRF_VREF_CON`); ch4 GRF register summary and field table; ch3.4.
- RK-DS-1.8 tables 2-2, 3-2, 3-6 ([V prelim]).
- SC70562x DS (© 2022, distributor copy; sha256 537ae924…) — for the candidate charger only.
- MUNIX@8e4d7b4: soc/rknanod/adc/adc.c, services/power/include/munix/battery.h.
- STOCK-V1.7.8; REC:T0, REC:M3 (no MPU on either core); REC:T34 (every block read without privilege; munix docs/t34.md); REC:T40 (GRF survival, 2027-01-01); the charge/rundown log.
