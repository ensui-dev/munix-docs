# A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry

> A1.06.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does a successive-approximation ADC measure, how fast must its source settle, and what happens when the reference is not what
the formula assumes?
**Answer.** A SAR ADC samples the input onto ≈ 1 pF, then binary-searches it against fractions of a reference: code = 2^N·V_in/V_ref. Three laws govern
its use. (1) **Settling:** the capacitor charges through the source with τ = R_s·C_in; ½ LSB needs t ≥ (N + 1)·ln 2·τ (100 kΩ × 1 pF: 0.76 µs of ≥ 1 µs).
(2) **Charge sharing:** a channel switch dumps the last channel's charge onto a high-impedance source that has no filter capacitor. (3) **Ratiometry:**
a reading ignores V_ref only if the measured voltage scales with V_ref; a battery divider reads wrong by the reference's error, and a reference that is a
rail sagging with the battery makes the reading **stop falling below the dropout edge**. The TRM (supply as reference) and the datasheet (a 2.5 V
reference) disagree, and the TRM disagrees with itself on the reference's reset state: which reference the battery meets is open.
**Status:** laws [S]/[D]; the reference and the AP30 divider OPEN C-12 ([U], T.03.024-W, T.01.615-C).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010607-1 | SARADC: 10-bit, single-sample mode; the TRM and the datasheet's feature list say 8 channels (CH_SEL selects AIN[0..7]; all eight balls bonded on LFBGA121: H6, H5, H7, G5, F6, F5, G6, G7), but the datasheet gives the input range only for "3-channel single-ended input CH[2:0]" and lists IO type A only for SARADC_AIN[2:0]: channels 2-7 are functionally [U]; only ADC0 and ADC1 have ever been used. (home: [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../../chip/13-saradc/03-channels.md)) | [V] 8-channel text · [V prelim] CH[2:0] rows · [U] AIN3-7 · [M] use | RKNanoD TRM V1.0 § 17.1, § 17.4.2 (CTRL 2:0); RKNanoD DS V1.8 t2-2, t2-8, t3-6 |
| F.010607-2 | Rates and clocks disagree: TRM "maximum conversion rate of 100 KSPS with 1 MHz A/D converter clock" and "designed to operate at maximum 1 MHz"; datasheet t3-6 main clock ≤ 2.2 MHz, sampling ≤ 200 kHz, data latency 10 clock cycles; datasheet feature list "Fs is 200 kHz; clock must be larger than 11 × Fs". So 10 clocks (t3-6) against ≥ 11 clocks per sample (feature list), and 1 MHz against 2.2 MHz. (home: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md)) | [V] TRM · [V prelim, contradictory] DS | RKNanoD TRM V1.0 § 17.1, § 17.6; RKNanoD DS V1.8 § 1.2 (SAR-ADC features), t3-6 |
| F.010607-3 | Input range 0.01-0.99 × SAR_AVDD33 (CH[2:0]); C_IN 1 pF typ; absolute maximum analog input 2.75 V; SINAD 61.49 dB and ENOB 9.92 bits at 10 kHz (60.58 dB / 9.77 bits at 99 kHz); DNL < 1 LSB, INL < 2 LSB; no gain or offset error stated. (home: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md)) | [V prelim] | RKNanoD DS V1.8 t3-1, t3-6, § 1.2 |
| F.010607-4 | Supply currents typ: analog 278 µA, digital 10 µA, reference 55 µA = 343 µA, × 3.3 V = 1.13 mW; the feature list says "power dissipation is less than 900 µW". Together: 0.9-1.13 mW, contradictory; condition of the 900 µW not stated. (home: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md)) | [V prelim, contradictory] | RKNanoD DS V1.8 t3-6; § 1.2 |
| F.010607-5 | Reference: the TRM says the ADC "uses the supply and ground as its reference which avoid use of any external reference", and fig 17-1 draws REFP = VDDA_SARADC; the datasheet has separate balls ADC_REF_OUT (G9, output) and ADC_VREF (H9, input) and gives VREF 0.5-0.99 × SAR_AVDD33 (t3-6) against an "external reference" range 0.2-0.9 × SAR_AVDD33 (t3-2). (home: [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md)) | [V] TRM · [V prelim] DS; the sources disagree | RKNanoD TRM V1.0 § 17.1, fig 17-1; RKNanoD DS V1.8 t2-2, t3-2, t3-6 |
| F.010607-6 | GRF_VREF_CON: bits 3:1 trim 2.4-2.6 V (000 → 2.4, 111 → 2.6, reset 100), bits 6:4 band-gap select (reset 001), bit 0 "when high the ADC REF is power down". Reset state of bit 0: the ch4 field table says 1 (→ 0x19), while the ch4 summary (0x18), the ch17 summary (0x18) and the ch17 field table (ref_pwd 0) say 0: whether the reference is on after reset is [U]. (home: [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md)) | [V] fields · [U] bit 0 reset (TRM conflict) | RKNanoD TRM V1.0 ch4 register summary (GRF 0x00cc) and GRF_VREF_CON field table; § 17.4.1, § 17.4.2 |
| F.010607-7 | Stock ADC set-up: clock 24 MHz / 24 = 1 MHz; VREF trim 3 (≈ 2.486 V); band-gap select 5; **VREF bit 0 = 1**; ungates its clocks; sets CTRL bit 3 (power); the battery service computes mV = raw × 5000 / 1024. | [V stock V1.7.8 code] | stock firmware (ADC init, battery service) |
| F.010607-8 | Reference board: ADC0 through 200 kΩ / 200 kΩ (a 2:1 divider); key ladder on ADC1 with a 51 kΩ pull-up; key voltages 0 / 0.36 / 0.8 / 1.25 / 1.88 / 2.3 V. On the AP30 the divider is not measured (the 2:1 reading and a ≈ 1.52:1 reading both fit, § 3.5). (home: [A3.10.01 Key ladder: the circuit](../../board/10-key-ladder/01-circuit.md), [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md)) | [S EVK] · [U AP30] (C-12) | RKNanoD EVK schematic p. 6, p. 8 |
| F.010607-9 | On this player: the released ladder reads 1023; a full cell reads 4.29-4.30 V on battery with the stock formula. | [M REC:M5 2026-11-29, REC:M5b, one unit, room temperature] | REC:M5, REC:M5b |
| F.010607-10 | CTRL bit 3 = power up and reset; the start is asserted (DLY_PU_SOC + 2) converter clocks after power-up; DLY_PU_SOC is not documented. EOC (STAS bit 0) and the interrupt flag (CTRL bit 6) mark the end. (home: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md)) | [V] · [U] DLY_PU_SOC | RKNanoD TRM V1.0 § 17.4.2, § 17.6 |
| F.010607-11 | Cell curve ≈ 3 mV per percent between 45 % and 20 %; path resistance battery → SoC 0.15 Ω new, ≈ 0.45 Ω cold or old. (home: [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md)) | [S] | AP30 hardware research (battery and keys) |
| F.010607-12 | Charger candidate SC70562B: constant voltage at 4.35 V ± 1 %, terminates at I_chg/10, restarts 120 mV below the float voltage; STAT open-drain low while charging. The part identity is not proven. (home: [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md)) | [V] for the candidate · [S] identity | SC70562x DS (© 2022; no revision printed) |
| F.010607-13 | Spare channels ADC2-7: stock reads only ADC0/ADC1; a logged run of changes ≥ 64 codes found none related to the 4.4 mm plug; static values were not recorded. (home: [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../../chip/13-saradc/03-channels.md)) | [V stock V1.7.8 code] · [M REC:M5 R2, one unit] | stock firmware; REC:M5 R2 |

## 3. Derivation

### 3.1 SAR operation and conversion time
Sample-and-hold onto C_IN, then N comparisons against a capacitive or resistive DAC of V_ref, MSB first: code = ⌊2^N·V_in/V_ref⌋ [S, converter texts].
Time per conversion: 10 clocks (t3-6) or 11 (the feature list's 11 × Fs), plus at least 2 start clocks after a power-up (F.010607-2, -10): **11-13 µs at
the TRM's 1 MHz** [D]. At 750 kHz: 14.7-17.3 µs. The datasheet's 2.2 MHz would give 5-6 µs but exceeds the TRM's maximum: not used. *Condition:*
DLY_PU_SOC = 0 (undocumented; a larger value lengthens only a first conversion after power-up).

### 3.2 Settling against source impedance
The sample phase charges C_IN through R_s: the error after t is e^(−t/τ), τ = R_s·C_IN. ½ LSB at N bits needs t_s ≥ (N + 1)·ln 2·τ = 7.6 τ at N = 10 [D].
A 200 kΩ / 200 kΩ divider has R_s = 100 kΩ → τ = 0.1 µs, t_s ≥ 0.76 µs; with a sample phase of at least one 1 MHz clock (1 µs = 10 τ) the error is
e^−10 ≈ 5·10⁻⁵ ≪ 1 LSB (10⁻³) [D]. *Conditions:* the sample phase lasts ≥ 1 clock (not documented: [U]); R_s of the AP30's divider [U] (the EVK's
value [S EVK]). A board filter capacitor (10-100 nF) makes the source stiff (τ = 1-10 ms against the load) and charge sharing negligible.

### 3.3 Charge sharing between channels
Switching from channel A to B, C_IN still holds A's voltage; B's source receives ΔQ = C_IN·(V_A − V_B) and moves by ΔV_B = ΔQ/C_B [D]. The ladder node
(≈ 0.5 µF) moves by 1 pF / 0.5 µF = 2 ppm: negligible. A battery divider without a capacitor is the disturbed one: with only its own ≈ 10 pF of trace,
ΔV ≈ 10 % of (V_A − V_B) for the first sample, recovering with τ = R_s·C. So the first conversion after switching to a high-impedance channel is
suspect until T.03.241-W shows otherwise [D].

### 3.4 Ratiometry
If the measured voltage is a fraction of V_ref (a pull-up from the reference), code = 2^N·R_k/(R_p + R_k), independent of V_ref [D]. If it is an absolute
voltage, code ∝ V/V_ref: the reading is wrong by the reference's error (trim range ± 4 %; supply ± 10 %) [D]. Consequences: the key ladder is immune
only if pulled up from the reference ([A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](../07-electromechanics-and-perception/03-resistor-ladder-keypads.md) § 3.4); the battery reading needs a known, stable reference and per-device calibration.

### 3.5 Which reference? Three readings
| Reading | Requires | Fits the stock formula (2.5 V × 2)? | Fits "released = 1023" with the 2.75 V abs max? |
|---|---|---|---|
| **R1** internal 2.5 V source (ADC_REF_OUT tied to ADC_VREF); bit 0 = 1 means "on" in practice (TRM text inverted) | a board link G9-H9 | yes, with the 2:1 divider | only if the ladder's pull-up is ≤ 2.75 V (e.g. the 2.5 V reference itself: ratiometric); the EVK's top key 2.3 V fits |
| **R2** ADC_VREF from the 3.3 V supply (or the supply reference of fig 17-1); stock powers the 2.5 V source down (bit 0 = 1 as written) | a divider of 5000/3300 ≈ 1.52:1 (not the EVK's 2:1) | yes, if the AP30's divider differs | yes, but a 3.3 V pull-up above the 2.75 V abs max is then a datasheet contradiction |
| **R3** an external reference IC | a part not seen on the board | — | — |

[D]. The TRM conflict on bit 0's reset state (F.010607-6) decides whether the reference is powered before any code runs, hence what the first battery
reading after reset means. munix@8e4d7b4's battery conversion assumes R1 (a 2:1 divider and 2.5 V full scale, services/input/input.c:433); that is an
assumption in code, not evidence.

### 3.6 The ratiometric trap (under R2)
In regulator dropout (V_bat < 3.3 V + V_do) the reference sags with the battery: code = 1024·(V_bat/k)/V_ref with V_ref = V_bat − V_do. With k = 1.515 and
V_do = 0.15 V [D]:

| True V_bat | V_ref | code | stock formula reads |
|---|---|---|---|
| 3.60 V | 3.30 | 737 | 3599 mV |
| 3.45 V (dropout edge) | 3.30 | 707 | 3452 mV |
| 3.40 V | 3.25 | 707 | **3452 mV** |
| 3.30 V | 3.15 | 708 | **3457 mV** |
| 3.20 V | 3.05 | 709 | **3462 mV** |

Below the dropout edge the reading stops falling and rises: a 3450 mV cut-off may trigger late or never, running the cell into the regulator's and the SoC
IO's limit (the brown-out region, [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md)) [D]. Under R1 the band-gap reference is independent of the 3.3 V rail while its own supply has headroom: no
trap. *Conditions:* R2; an LDO-fed 3.3 V rail with V_do ≈ 0.15 V (the AP30's regulator topology is A3.00.05's).

### 3.7 Resolution and averaging
1 LSB = 5000/1024 = **4.88 mV** in battery terms (stock formula); at the ADC input 2.44 mV (R1) or 3.22 mV (R2). ENOB 9.9: noise ≈ 1 LSB. Averaging N
samples improves by √N only while noise (or dither) is ≥ ≈ 1 LSB [S]: 16 samples gain ≈ 4× (to ≈ 1.2 mV) if the noise dithers, otherwise nothing. At
≈ 3 mV per percent (45-20 %), 1 LSB = 1.6 %: voltage alone cannot do better than a few percent there [D].

### 3.8 Load-synchronous errors
ΔV = ΔI·R_path (0.15 Ω new): backlight on-phase 60-80 mA → 9-12 mV (2-2.5 LSB); SD write busy ≤ 80 mA → 12 mV (2.5 LSB); a Bluetooth burst ≈ 10-30 mA [U] →
2-5 mV; a core clock rise tens of mA [U] → a few mV. A sample taken in a pulse reads low [D]. So average over at least one backlight PWM period and several
ms (or low-pass with τ ≈ 60 s), and never take the one-shot boot sample during an SD write or at full backlight. With the path resistance of an old cell
(0.45 Ω) each figure triples.

### 3.9 Self-calibration against the charger
In constant voltage near termination the cell sits at V_float (4.35 V ± 43 mV) with only I_term flowing: a reading just before STAT goes open with VBUS
present is a ± 1 % calibration point, k_cal = 4350 / reading. This player reads 4.29-4.30 V full: ≈ 1.2 % low (k_cal ≈ 1.012), plausible within divider and
reference tolerance [D + M]. If the charger is not the SC70562B (V_float may be 4.2 or 4.4 V), cross-check against the rest reading.

### 3.10 Converter energy and duty
The typical currents hold while the block is powered (F.010607-4); this document plans with **343 µA (1.13 mW)**, the itemized table at a stated supply
and the larger figure, because the feature list's < 900 µW gives no condition [D]. Per conversion: 1.13 mW × 11-13 µs = 12-15 nJ (at 900 µW: 10-12 nJ).
Duty: n conversions per second × 13 µs; e.g. the ladder every 1 ms and the battery every 50 ms ≈ 1,020 conversions/s = 1.3 % duty. Powered only around
conversions, the block costs ≈ 343 µA × 1.3 % ≈ 4.5 µA plus each power-up's start clocks, against 343 µA when left powered: a saving of ≈ 0.34 mA of
3.3 V rail current ≈ **8 mAh/day** [D]. At the battery the rail current maps ×1.0 through an LDO and ≈ ×0.9 through a buck at 3.8 V (3.3/3.8/0.95) [D].
*Condition:* how fast the reference settles after a power-up is not documented: if the reference must stay up, only the analog and digital parts
(288 µA) can be switched.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010607-1 | Under R2 a battery reading stops falling below the 3.3 V rail's dropout edge (§ 3.6): until the reference is known, no battery decision below ≈ 3.5 V may rest on the reading alone; a rail-independent guard (the reading not falling while the run-time estimate says it should; a time limit below a threshold; storage errors near cut-off) must back it. The choice of guard and thresholds: C4.04.01 Battery cut-off and the write fence. | § 3.5-3.6 | RAM ≈ 8 B (guard state) · code ≈ 60 B [D] · cycles ≈ 20 per battery sample · battery 0 | brown-out during writes; the cell run into the regulator limit | OPEN C-12 |
| R.010607-2 | Load pulses move the reading by 2-2.5 LSB (× 3 on an old cell): a battery value must average over at least one backlight PWM period and several ms, and the boot check may not sample during an SD write or at full backlight. The window: C4.04.04 Current peaks on a low or cold cell. | § 3.8 | RAM ≈ 4 B (sum) · code ≈ 30 B · cycles ≈ 16 conversions × 13 µs per value · battery ≈ 16 × 15 nJ per value | readings 2-7 LSB low in pulses | WORKING |
| R.010607-3 | The divider and reference tolerances add ± 2-3 % (≈ ± 100 mV at 4 V), and only the charger's termination gives an in-circuit ± 1 % point: a per-device gain must be learned there to read better than that (median of several, clamped ± 3 %). The learning rule: C4.04.03 The player cannot measure its own consumption. | § 3.9 | RAM 2 B (gain) + ≈ 8 B samples · code ≈ 80 B · cycles negligible · battery 0 | ± 2-3 % chain error | WORKING |
| R.010607-4 | A powered converter draws 0.9-1.13 mW whether it converts or not: leaving it powered costs ≈ 0.34 mA of rail current (≈ 8 mAh/day). The lever: C4.02.05 ADC power. | § 3.10 | RAM 0 · code ≈ 10 B · cycles: ≥ 2 start clocks (2 µs) per conversion · battery saves ≈ 0.34 mA | ≈ 8 mAh/day | WORKING |
| R.010607-5 | GRF_VREF_CON and the clock divider set the scale (trim ± 4 %, bit 0 kills the reference) and a stray GRF write changes them silently: they must be re-asserted (or compared with a shadow) before each battery decision. The scrub: C10.05.03 Configuration scrubbing; the driver: C1.01.12 Converter (SARADC). | § 3.4; F.010607-6 | RAM 4 B (shadow) · code ≈ 20 B · cycles ≈ 2 APB accesses (≈ 4 pclk) per decision · battery 0 | readings shifted ± 4 % or a dead reference | WORKING |
| R.010607-6 | Charge sharing disturbs the first sample of a high-impedance channel after a switch (§ 3.3): the first conversion after switching to the battery channel is discarded until T.03.241-W proves it clean; never needed for the ladder. The driver: C1.01.12 Converter (SARADC). | § 3.3 | RAM 0 · code ≈ 10 B · cycles one conversion (13 µs) per battery value · battery ≈ 15 nJ per value | a battery offset | WORKING (T.03.241-W) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010607-1 | Reference sag (R2) near empty | the second guard of R.010607-1 | T.03.024-W |
| E.010607-2 | A conversion never ends (EOC missing) | time out, re-power the ADC, count; never feed a stale value to the cut-off logic | — |
| E.010607-3 | Divider drift or humidity leakage | recalibration (R.010607-3) | — |
| E.010607-4 | A battery sample while charging | inflated by I·R: lift compensation (C4.04.02 Software fuel gauge: the right curve, resistance, relaxation) | — |
| E.010607-5 | ESD on a key line | the ladder's TVS clamps; a 3-sample rule rejects spikes | — |
| E.010607-6 | A spare channel AIN3-7 used for a new measurement | only after T.03.025-W shows it converts (channels 2-7 [U], F.010607-1) | T.03.025-W |
| E.010607-7 | First reading after reset with the reference state unknown (F.010607-6) | set GRF_VREF_CON explicitly before the first battery reading; read it back | A2.13.02's read-back row |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010607-1 | Spare channels ADC2-7 as free instruments (a rail divider or the NTC) | a rail monitor or thermal sense that is missing today | RAM 0 · code ≈ 20 B · cycles one conversion per reading · battery ≈ 15 nJ per reading; usable only if the channels work [U] | C4.02.05 ADC power | PENDING T.03.025-W |
| O.010607-2 | End-of-charge calibration point | ± 1 % battery chain instead of ± 2-3 % | RAM ≈ 10 B · code ≈ 80 B · cycles negligible · battery 0 | C4.04.03 The player cannot measure its own consumption | WORKING |
| O.010607-3 | Converter powered only around conversions | ≈ 0.34 mA of rail current (≈ 8 mAh/day) | RAM 0 · code ≈ 10 B · cycles ≥ 2 start clocks per conversion · battery: a power-up's energy per conversion ([U] T.03.241-W) | C4.02.05 ADC power | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010607-1 | the power-off decision (late is the dangerous one) | a wrong battery reading (reference sag, drift, load pulse, stray VREF write) | the second guard; calibration drift | power off on the guard | R.010607-1..5 |
| C.010607-2 | every reading | GRF_VREF_CON corrupted | shadow compare | rewrite | R.010607-5 |

## 8. Protection and security

A wrong battery reading causes only an early or late power-off; late is the dangerous one (a brown-out during a write). The ADC and the GRF belong to
the kernel. No data flows through the ADC: no attack surface beyond denial of service by a program able to write GRF_VREF_CON, which only the kernel
can (the scrub restores it at the next decision: not persistent) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Which reference (R1/R2/R3); is the ladder ratiometric? | T.03.024-W: ADC0 and ADC1 (a key held) at VREF trim 0/4/7 and bit 0 = 0/1 | R1: readings shift ∓ 4 % with the trim and collapse or change with bit 0 | R2: no change | R.010607-1, C-12, [A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](../07-electromechanics-and-perception/03-resistor-ladder-keypads.md) |
| Is the battery channel disturbed by a channel switch? | T.03.241-W | equal within 2 codes | a systematic offset | R.010607-6 |
| Do ADC2-7 convert, and what do they see? | T.03.025-W: log ADC2-7 at idle, with USB, charging, full backlight | a channel tracking a rail, or steady values | all floating or stuck | O.010607-1, F.010607-1 |
| The AP30's divider values | T.01.615-C: resistance from BAT+ and ADC0's ball region (unpowered board) | 2:1 (R1) or ≈ 1.52:1 (R2) | another ratio | § 3.5, F.010607-8 |
| Reset state of the reference bit | A2.13.02's read-back of GRF_VREF_CON at image entry | one of 0x18 / 0x19 | — | F.010607-6, E.010607-7 |

## 10. Cross-links

- **Up:** [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](../08-energy-storage-and-heat/01-li-ion-cells.md) — the cell's voltage curve that the battery reading is compared with; [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md) — regulator dropout, the edge below
  which a rail reference sags.
- **Down:** [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md) — the SARADC block, its clocks and the contradictory timing rows; [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) — the reference and the TRM conflict on
  its reset state; [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../../chip/13-saradc/03-channels.md) — channels, bonding and the spare inputs; [A3.10.01 Key ladder: the circuit](../../board/10-key-ladder/01-circuit.md) — the ladder circuit on the ADC1 input; [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md) — the
  cell and its percent curve; C4.04.01 Battery cut-off and the write fence — the cut-off and its second guard; C4.02.05 ADC power — the ADC power lever; C1.01.12 Converter (SARADC) — the SARADC driver
  contract; R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — conflict C-12 (battery thresholds).
- **Sideways:** [A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](../07-electromechanics-and-perception/03-resistor-ladder-keypads.md) — resistor-ladder keys, immune to the reference only when pulled up from it; [A1.09.06 Entropy: min-entropy, physical sources on the RKNanoD, conditioning and health tests](../09-mathematics/06-entropy.md) — why ADC noise earns
  no entropy credit.

## 11. Sources

- RKNanoD TRM V1.0 ch4 (GRF register summary, GRF_VREF_CON), ch17 (§§ 17.1, 17.4.1, 17.4.2, 17.6, fig 17-1); RKNanoD DS V1.8 § 1.2 (SAR-ADC features),
  t2-2, t2-8, t3-1, t3-2, t3-6 (preliminary electrical tables); SC70562x DS (Southchip, © 2022); RKNanoD EVK schematic pp. 6, 8 ([S EVK]); SAR converter
  texts ([S]); REC:M5, REC:M5b; munix@8e4d7b4 soc/rknanod/adc/adc.c, soc/rknanod/include/rknanod/grf.h, services/input/input.c,
  services/power/include/munix/battery.h.
