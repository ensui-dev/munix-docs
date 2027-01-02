# A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem

> A1.07.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a resistor-ladder keypad behave as a circuit in time, what decides its decoding thresholds, and how fast and how reliably
can a key be named?
**Answer.** A pull-up R_p to a rail and key k grounding the node through a ladder tap R_k give V_k = V_p·R_k/(R_p + R_k). The node has a
capacitor, so a press is a **falling exponential from the released level** with τ_k = C·(R_p ∥ R_k), and a dome's contact resistance falls over
milliseconds; both approach V_k **from above**. On one unit (8 keys on SARADC channel 1) codes settle 0-13 ms after leaving released and still sit
15-95 codes high at 20 ms. Three laws follow: (1) "lowest slot stable for 3 samples at 1 ms, decided 20 ms after leaving released" is provably
correct when codes only fall during a press; (2) a boundary at the midpoint between two keys misnames the lower key during its tail (B reads 824
at 20 ms, inside A's midpoint slot), so boundaries must hug the higher key by a measured drift margin; (3) if the pull-up is not ratiometric to the
ADC reference, a 0.4 % rail move reads A as B with stock's boundaries. Ladder keys cannot wake the chip from its sleep mode (analogue ball).
**Status:** circuit law [D] from [M]; boundaries WORKING (C-17); ratiometry open (T.03.024-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010703-1 | SARADC: 10-bit successive approximation, single-sample START → EOC → DATA. The TRM and the feature list say 8 multiplexed channels selected by AIN[0..7]; the datasheet's electrical table gives the input range for "3-channel single-ended input CH[2:0]" and its IO table marks only SARADC_AIN[2:0] as analogue, so channels 2-7 are functionally [U] (only channels 0 and 1 have ever been used). 100 kS/s at a 1 MHz converter clock (TRM); datasheet: Fs 200 kHz, "ADC clock > 11 × Fs", main clock ≤ 2.2 MHz, data latency 10 clocks (the two disagree); input capacitance ≈ 1 pF; absolute-maximum input 2.75 V; DNL < 1, INL < 2 LSB; SINAD ≈ 61-61.5 dB (ENOB ≈ 9.9). (home: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md)) | [V] (TRM) / [V prelim] (DS), contradictory | RKNanoD TRM V1.0 §§ 17.1, 17.3, 17.6; RKNanoD DS V1.8 t2-8, t3-1, t3-6 |
| F.010703-2 | clk_saradc = xin24m / (saradc_div_con + 1): reset 0x1f → 750 kHz (≈ 13.3 µs per conversion); stock sets 24 MHz / 24 = 1 MHz (≈ 11-13 µs per conversion with the 10-clock latency plus start). The TRM caps the converter at 1 MHz; the datasheet allows 2.2 MHz. | [V] / [V stock V1.8.3 code] / [V prelim] | RKNanoD TRM V1.0 CRU, § 17.6 note; RKNanoD DS V1.8 t3-6 |
| F.010703-3 | Settled codes on one unit: Right 0, Up 121, Left 242, Down 365-366, Select 487, Start 608-609, B 731, A 853-854; released ≥ 950 (idle 1023); another unit within 2 codes. (home: [A3.10.01 Key ladder: the circuit](../../board/10-key-ladder/01-circuit.md)) | [M REC:M5 2026-11-29, one unit] / [S] (second unit, published emulator notes) | REC:M5; public game-emulator findings for the AP30 |
| F.010703-4 | Stock slots: 0-69 / 100-183 / 200-309 / 320-429 / 442-559 / 560-679 / 700-849 / 850-949 / ≥ 950; the gaps are ignored. munix@8e4d7b4 uses the same ranges. | [V stock V1.8.3 code] / [V code] | stock firmware; munix@8e4d7b4:boards/ap30/board.toml:166-177 |
| F.010703-5 | Codes ramp down through higher slots and settle 0-13 ms after leaving released (Right 0, A 0, Up 5, B 6, Left 8, Down 11, Select 13, Start 13 ms). | [M REC:M5 R1/R2] | REC:M5 |
| F.010703-6 | At ≈ 20 ms codes are still 15-95 above settled: Up 136-138, Left 278, Down 404, Select 541, Start 661, B 824, A 929. (home: [A3.10.02 Key ladder: measured ramps, drift and per-unit thresholds](../../board/10-key-ladder/02-measured-ramps-and-drift.md)) | [M REC:M5b 2026-11-29] | REC:M5b |
| F.010703-7 | Rule proven on the device: key = lowest slot stable for 3 samples (1 ms sampling), decided 20 ms after leaving released; released after 3 released samples; all 8 keys right; "first stable slot" failed (REC:M5 R1). Long press 400 ms, repeat 120 ms. munix@8e4d7b4 implements the lowest-steady-slot rule with a press time. | [M REC:M5 R1/R2, REC:M5b] / [V code] | REC:M5; REC:M5b; munix@8e4d7b4:services/input/input.c:6-7, :251-320 |
| F.010703-8 | Two keys held read as the lower-voltage key (Right > Up > Left > Down > Select > Start > B > A). | [S] (external measurement) / [D] (ladder) | public emulator notes; § 3.1 |
| F.010703-9 | Reference board: ADC1 with a 51 kΩ pull-up, key voltages 0 / 0.36 / 0.8 / 1.25 / 1.88 / 2.3 V; MENU on the 0 V slot (= the loader key); battery on ADC0 through 200 kΩ / 200 kΩ. The AP30's values are untraced. | [S EVK] / [U AP30] | EVK schematic pp. 6, 8 |
| F.010703-10 | D-pad Right held at boot enters loader mode (the recovery gesture): the loader reads it on ADC channel 1 and takes a value ≤ 0x40 over 500 reads, only with USB power present. (home: [B2.00.01 The stock loader as a function, and the state it leaves](../../startup/02-loader/01-loader-as-a-function.md)) | [V loader, analysed] | analysis of the stock loader (in prose) |
| F.010703-11 | Internal 2.5 V reference with trim 2.4-2.6 V (GRF_VREF_CON bits 3:1, reset 100b; stock trim 3 ≈ 2.486 V); the TRM also says the ADC uses the supply as reference (fig. 17-1); VREF range 0.5-0.99 × AVDD in DS t3-6 against 0.2-0.9 × in t3-2; the datasheet shows ADC_REF_OUT (G9) and ADC_VREF (H9) balls; analogue supply 3.3 V ± 10 %. The reference's reset state (bit 0) is itself a TRM conflict (ch4 field table 1 → 0x19 vs ch4/ch17 summaries 0x18 and ch17 ref_pwd 0) → [U], home [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md). | [V] (TRM, contradictory) / [V prelim] (DS, contradictory) / [V stock code] | RKNanoD TRM V1.0 §§ 17.1, 17.4, GRF_VREF_CON; RKNanoD DS V1.8 t3-2, t3-6, pin table |
| F.010703-12 | Wake from the chip's sleep mode is by GPIO2 only; ADC1 is an analogue-only ball. | [V] / [V prelim] | RKNanoD TRM V1.0 ch. 5; RKNanoD DS V1.8 pin table |
| F.010703-13 | Converter power while powered: the feature list says "less than 900 µW"; table 3-6 gives analogue 278 µA + digital 10 µA + reference 55 µA typ = 343 µA × 3.3 V = **1.13 mW**: the datasheet contradicts itself, so the power is 0.9-1.13 mW (the table, with its currents, is the more specific and is used for budgets). Power-up costs (DLY_PU_SOC + 2) clocks. | [V prelim, contradictory] / [V] | RKNanoD DS V1.8 feature list, t3-6; RKNanoD TRM V1.0 § 17.4 |
| F.010703-14 | A `88` TVS (D18) sits on one ladder node. | [M photo] | board photographs |

## 3. Derivation

### 3.1 Static model
V_k = V_p·R_k/(R_p + R_k); c_k = 1024·V_k/V_ref (clamped at 1023). Thevenin resistance with key k held: R_th,k = R_p ∥ R_k = R_p·V_k/V_p [D].
Inverting with R_p = 51 kΩ ([S EVK] for our board) and a ratiometric pull-up (V_p = V_ref): R_k = R_p·c_k/(1023 − c_k) → Up 6.8 k, Left
15.8 k, Down 28.3 k, Select 46.3 k, Start 74.7 k, B 128 k, A 256 k [D].

### 3.2 Dynamics: RC plus falling contact resistance
**(a) RC at the node.** A capacitor C to ground: on press an exponential from released to V_k with τ_k = C·R_th,k; on release a rise with
τ_rel = C·R_p (the largest). Evidence: codes pass through higher slots and approach V_k slowly from above; Right (R_k ≈ 0) settles at once; high
keys keep the longest tails [M]. From the 20 ms tails: τ = 20 ms / ln((1023 − c_k)/(c_20 − c_k)) → Up 5.0, Left 6.5, Down 7.1, Select 8.7,
Start 9.7, B 17.5, A 25 ms; τ_k/(c_k/1023) = 42, 27, 20, 18, 16, 24, 30 ms: roughly constant (16-30 ms) for the upper six, too large for Up [D].
**(b) Contact resistance.** A dome's contact resistance falls over ms as force rises [S]. A residual R_c in series with R_k raises the code by
ΔV ≈ V_p·R_p·R_c/(R_p + R_k)²; Up's +16 codes at 20 ms ↔ R_c ≈ 1.05 kΩ [D: (R_k + R_c) = 51 k × 137/886 = 7.89 k vs 6.84 k], plausible early in
travel [S]; for A the same 1 kΩ moves the code < 1; for Right ≈ 20 codes, still inside its slot [D].
**Conclusion** [D]: (a) for the upper keys plus (b) for the low keys; C·R_p ≈ 16-30 ms, i.e. C ≈ 0.3-0.6 µF if R_p = 51 kΩ. (A 13 ms settle ≈ 4τ
through ≈ 25 kΩ would give C ≈ 0.1 µF; the 20 ms tails are the later and more detailed data; both are inferences; T.03.239-W measures C.)

### 3.3 Release
On release the node rises with τ_rel ≈ 16-30 ms through every higher slot. Time to reach 950 from c_k (ratiometric): t_rel,k =
τ_rel·ln((1023 − c_k)/(1023 − 950)) → Right 2.64 τ_rel = **42-79 ms**, Up 2.51 τ_rel, Down 2.2 τ_rel, A 0.85 τ_rel = 14-25 ms. Releases of low
keys are seen 40-80 ms late with a 950 threshold [D, U until T.03.240-W]. (A pull-up rail above V_ref, e.g. 3.3 V = code 1351, crosses 950
sooner: Right 1.21 τ_rel.)

### 3.4 Ratiometric or not
If V_p = V_ref (pull-up from the reference), c_k = 1024·R_k/(R_p + R_k), independent of the reference value [D]. If V_p is another rail, c_k
scales with V_p/V_ref: 1 % on either moves every code 1 %. Reference trim range ± 4 %; analogue supply ± 10 % [V]; a regulated rail moves a few
tenths of a percent with load and temperature [S]. **Stock's slot A starts at 850, 3-4 codes (0.4 %) below the settled 853-854**: with a
non-ratiometric pull-up a 0.4 % rail drop reads A as B [D]. Resistor tolerance even when ratiometric: Δc_k/c_k = (1 − V_k/V_p)(ΔR_k/R_k −
ΔR_p/R_p): for A (V_k/V_p = 0.834), 1 % parts → ± 0.33 % = ± 3 codes; 5 % → ± 14 codes. Two units within 2 codes suggest 1 % parts [D]. The
battery side of the same question (the reference sagging in regulator dropout, "the ratiometric trap") is [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md)'s and C-12's.

### 3.5 Where the boundaries go
The code always approaches from above, so a boundary placed low (towards the lower key) makes the lower key enter its own slot late. Midpoint
B/A = (731 + 853)/2 = 792; B still reads **824** at 20 ms, inside A's midpoint slot: a 20 ms decision with midpoints names B as A [D from M].
Stock's 850 puts 824 inside B: stock trades A's static margin (3-4 codes) for B's speed. Other keys' 20 ms tails are inside their midpoint slots
by only 8 codes (Start 661 vs 669.5) and 6 (Select 541 vs 547.5).
*Law.* B_k = c_(k+1) − M_(k+1): the higher key keeps exactly the static margin it needs against drift, the lower key gets the rest for its
falling tail. M: ratiometric + 1 % parts → ≈ 3 (resistors) + 2 (noise) + 2 (INL), × 2 safety ≈ **15 codes**; non-ratiometric → add ≈ 4.5 % of
c_(k+1). In one formula (the working position of C-17): **M_(k+1) = 15 + 0.045·c_(k+1)** when the reference question is open: for A
(c = 853) M = 53 → B/A ≈ 800; ratiometric proven → M = 15 → B/A = 838. With B/A = 838, B's tail (824) is inside B at 20 ms; with B/A ≈ 800-813,
decide at ≈ 25-30 ms or B is misnamed [D].

### 3.6 Noise
Quantisation σ = 1 LSB/√12 = 0.29 LSB; INL < 2, DNL < 1; settled codes repeat within 1-2 codes [M]. kT/C noise of ≈ 0.5 µF: √(kT/C) ≈ 0.09 µV:
negligible. Charge sharing of the 1 pF sample capacitor against ≈ 0.5 µF: 2 ppm of the difference to the previous channel: channel rotation
(battery on ADC0) does not disturb the ladder; the battery divider without a capacitor is the one disturbed (T.03.241-W) [D].

### 3.7 The decision theorem
*Claim.* With sampling period T_s, "the key is the lowest slot observed for m consecutive samples, decided at t_dec after the code left released"
names the right key if (i) the code is non-increasing during a press up to t_dec, (ii) it reaches the key's slot before t_dec − m·T_s, and (iii)
noise never moves a sample by more than the distance from c_k to its slot's lower boundary.
*Proof.* By (i) the observed slot sequence is non-increasing without noise; it ends in slot(c_k) by (ii) and stays m samples before t_dec. A
lower slot would need a sample below slot(c_k)'s lower edge, excluded by (iii) because V(t) ≥ V_k for both mechanisms. A single noise sample
crossing an edge cannot form m consecutive samples unless the noise persists m·T_s (excluded by m = 3 at 1 ms against an ESD spike or chatter
< 2 ms). ∎ [D] (i) holds for both mechanisms; contact bounce makes the code jump *up* briefly, never below V_k ([A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](01-contact-bounce.md) § 3.8). (ii) is a
property of the boundaries (§ 3.5): t_dec = 20 ms proven on all 8 keys with stock's edges [M REC:M5b].
*Breaks if* a ladder has switches to the rail (codes approach from below: not this board), or a second key is pressed during the first's ramp
(the chord reads the lower key, by the circuit).

### 3.8 The latency floor
A single exponential with § 3.2's τ over-predicts settle times (B: τ_B·ln(292/118) = 16 ms predicted to cross 849 vs 6 ms measured): the fall has
a fast initial part and a slow tail [D vs M]. The floor comes from measurement: entry into stock's slots 0-13 ms, all keys right at 20 ms. **A
ladder press cannot be decided reliably in under ≈ 13-15 ms on this board; 20 ms holds only with boundaries that leave the tail room** [M + D].
The Power key (GPIO) has no such floor ([A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](01-contact-bounce.md)).

### 3.9 Polling, energy, wake
One conversion = 10-13 clocks = 11-13 µs at 1 MHz (13.3 µs at the 750 kHz reset clock); at 0.9-1.13 mW while powered → **11-15 nJ per
conversion** [D, F.010703-13]. The CPU cost per sample (interrupt + task wake) dominates: ≈ 200-400 cycles [U] = 1.4-2.8 µs at 144 MHz,
5.6-11 µs at 36 MHz. Ladder keys cannot wake the chip's sleep mode (F.010703-12), so screen-off control with ladder keys needs a WFI-level idle
with the ADC polled; during playback this costs nothing extra (the sleep mode cannot play: VD_LOGIC off) [D]. Polling at 1 ms costs 1,000
conversions/s = 11-15 µW plus the CPU wake-ups; at 20 ms, 50/s.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010703-1 | Codes approach from above and drift with resistor tolerance and (if not ratiometric) the rail: a slot's lower boundary must sit a measured drift margin below the **higher** key's settled code (B_k = c_(k+1) − M_(k+1); M ≈ 15 codes ratiometric, 15 + 0.045·c_(k+1) while the reference is unknown); midpoints misname the lower key. The boundaries, their per-unit refinement and where they are built: C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift (C-17). | § 3.4-3.5 | RAM 0 · code ≈ 36 B (9 boundaries as board data) · cycles ≈ 10 compares per sample · battery 0 | B named as A at 20 ms (midpoints); A read as B on a 0.4 % rail move (stock's edges, non-ratiometric) | WORKING (C-17) |
| R.010703-2 | Only "the lowest slot stable for m samples, decided after the tail has time" is correct (theorem § 3.7); "the first stable slot" is not (REC:M5 R1). With this board's tails: m = 3 at 1 ms, t_dec = 20 ms. The decoder: C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key. | § 3.7-3.8 | RAM ≈ 8 B · code ≈ 80 B [D] · cycles ≈ 30 per sample · battery: 1,000 conversions/s ≈ 11-15 µW while pressed | misnamed keys | SETTLED (forced by F.010703-5/6/7) |
| R.010703-3 | A release rises through every higher slot for 14-79 ms: a release must be recognised as leaving the held slot upwards by a hysteresis margin, and no new press may start before the code has reached released again. The rule: C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key. | § 3.3 | RAM 0 · code ≈ 20 B · cycles < 10 per sample · battery 0 | releases 40-80 ms late; the rising ramp read as other keys | WORKING |
| R.010703-4 | Because a chord reads as the lower key and the ramp passes higher slots, a consumer can be left with a press whose release never came unless the service pairs every press with a release (synthetic if needed). The pairing: C8.03.04 Press/release pairing: one release for every press, early releases, stuck keys. | § 3.7 | RAM 1 B · code ≈ 20 B · cycles 0 · battery 0 | a key stuck down for consumers | WORKING |
| R.010703-5 | D-pad Right is the loader key (ADC1 ≤ 0x40 at boot, F.010703-10): a key held at boot may be the recovery gesture, so nothing destructive may be bound to "Right held at boot" and held keys count only after a release (the rule chosen: [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](../../startup/08-boot-choice/06-keys-held-at-boot.md)). | F.010703-10 | RAM 1 B · code ≈ 20 B · cycles 0 · battery 0 | accidental loader entry or actions at boot | SETTLED (forced by F.010703-10) |
| R.010703-6 | Ladder keys cannot wake the chip (analogue ball) and a press needs ≈ 20 ms of samples: detecting them costs polling; the period is a choice between latency and wake-ups (C-50 working position: 1 ms with the screen on, 20 ms with the screen off where ladder keys are allowed, none in the sleep mode). The choice: C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source, C4.02.05 ADC power. | § 3.9; F.010703-12 | RAM 0 · code 0 · cycles ≈ 200-400 per poll [U] · battery: 1 ms polling ≈ 11-15 µW of converter + wake-ups; 20 ms ≈ 0.6-0.8 µW + wake-ups | wasted wake-ups or keys that do nothing | WORKING (C-50) |
| R.010703-7 | The 1 pF sample capacitor shares charge with the previous channel: on a high-impedance channel without a capacitor (battery divider) the first conversion after a switch is disturbed; the ladder node (≈ 0.5 µF) is not. Which readings are discarded: C4.04.02 Software fuel gauge: the right curve, resistance, relaxation. | § 3.6 | RAM 0 · code ≈ 10 B · cycles one extra conversion (11-13 µs) per battery read · battery ≈ 15 nJ per read | battery offset | WORKING (T.03.241-W) |
| R.010703-8 | The TRM caps the converter at 1 MHz while the datasheet allows 2.2 MHz: until a device test, the converter clock stays ≤ 1 MHz (divider ≥ 23). Block home: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md). | F.010703-2 | RAM 0 · code 0 · cycles 0 · battery 0 (the slower option) | wrong codes | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010703-1 | Key held at boot | ignore every key until read released once | T.09.157-E |
| E.010703-2 | Key held across screen-off / wake | the first press may only wake; its release still paired | — |
| E.010703-3 | Roll: second key pressed without releasing the first | code drops to the lower key; the first identity kept until release | — |
| E.010703-4 | A key pressed during another's 20 ms window | undefined by the ladder; the lower wins | — |
| E.010703-5 | Tap shorter than 20 ms | still reported, decided at release | — |
| E.010703-6 | Jack insertion or USB current transients coupling into ADC1 | one-sample disturbances rejected by the 3-sample rule | — |
| E.010703-7 | Cold: contact resistance and τ change, tails lengthen | if off-centre counts rise, lengthen t_dec per key | — |
| E.010703-8 | Battery read interleaved | delays one ladder sample by 11-13 µs: irrelevant | — |
| E.010703-9 | Stuck key (weld, dirt, liquid) | stop repeats after N; a stuck low key masks every higher key (physics of the ladder) | — |
| E.010703-10 | Moisture leakage: idle code < 1000 | raise the released threshold to the midpoint of idle and A; warn | — |
| E.A10703-11 | Boundaries at stock's edges (A from 850) on a non-ratiometric pull-up | A read as B after a 0.4 % rail move (§ 3.4) | T.03.024-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010703-1 | Fast release (R.010703-3) | Right's release from 42-79 ms to ≈ 1-2 ms (τ_rel·ln(1023/963) ≈ 0.06 τ_rel) | RAM 0 · code ≈ 20 B · cycles 0 · battery 0 (a hysteresis of ± 30 codes covers wobble) | C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key | WORKING |
| O.010703-2 | Interrupt-driven conversions | −10.6 % core-A busy samples [E] | RAM 0 · code ≈ 60 B · cycles: a lost interrupt costs up to 4 ms (bounded by a timeout) · battery 0 | C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key (munix@8e4d7b4 has it) | WORKING |
| O.010703-3 | Converter at 2 MHz (div 11) | 5 µs instead of 11-13 µs per conversion | RAM 0 · code 0 · cycles −6-8 µs per conversion · battery ≈ 0; sources conflict (TRM 1 MHz max) | C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key | PENDING T.03.241-W |
| O.010703-4 | Adaptive decision time (decide once inside one slot for 3 samples and the slot is the lowest reachable given the slope) | ≈ 8-12 ms for most keys instead of 20 ms | RAM 16 B (per-key τ) · code ≈ 150 B [U] · cycles ≈ 50 per sample · battery 0; a wrong extrapolation names a higher key | C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key | PENDING T.03.239-W |
| O.010703-5 | Power the converter only around conversions | up to ≈ 0.34 mA (0.9-1.13 mW) between conversions | RAM 0 · code ≈ 20 B · cycles: (DLY_PU_SOC + 2) clocks per conversion · battery −0.34 mA when idle-polled | C4.02.05 ADC power | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010703-1 | key identity (a wrong action) | rail or reference drift, resistor ageing, a dirty contact (higher R_c) | settled code more than M from its calibrated value | count; lengthen t_dec for that key; "button needs cleaning" after repeated off-centre presses | R.010703-1 |
| C.010703-2 | input availability | ADC hung (no EOC): clock gated, converter powered down | a conversion without interrupt within 4 ms | power-cycle the converter (CTRL bit 3), reset through the CRU | one owner of the CRU and SARADC registers |
| C.010703-3 | every code's scale (battery especially) | a stray GRF_VREF_CON write (trim ± 4 % or reference off) | GRF shadow compare | rewrite; re-assert before each battery decision | one GRF owner |

## 8. Protection and security

The ladder is input-only; a hostile program can fake a key only by writing the input service's state: events come only from the input service
and consumers get copies. The Function key (a ladder key, code 0x002) opens the system sheet; the interface app's own key table may remap it,
and with any other app in front Function always opens the sheet (C-56; the trusted path is the sheet, delivered to the system only;
C8.07.02 Trusted path: the Function key as the secure attention key, and what no program can draw over, D3.00.02 The system sheet: what Function opens over a running app, what it shows, and how it confirms). Holding a key physically is the owner's own denial of service; the screen-off policy limits what it can do.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| RC vs contact resistance; C and R_p | **T.03.239-W**: log ADC1 at 100 µs through 20 presses per key, slow and fast fingers | upper keys: the same exponential whatever the speed (τ 15-30 ms × c_k/1023); low keys: speed-dependent early part | identical curves everywhere (pure RC) or a step (no capacitor) | the τ model, O.010703-4, C |
| Release times | **T.03.240-W**: log at 1 ms from release until ≥ 950 per key | Right 40-80 ms, A 14-25 ms | all < 5 ms (no node capacitor) | O.010703-1's value |
| Ratiometric pull-up / which reference | **T.03.024-W**: read all settled codes and ADC0 at VREF trim 100b, 000b, 111b and with VREF bit 0 = 0/1, restore | ladder codes unchanged (pull-up from the reference); battery shifts ∓ 4 % with the trim | ladder codes up ≈ 4 % (another rail: M grows); no change anywhere (the supply is the reference) | M in R.010703-1; the battery trap ([A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md), C-12) |
| Battery channel disturbed by switching; converter above 1 MHz | **T.03.241-W**: ADC0 right after ADC1 vs after ADC0; codes and noise at div 23 and div 11 | equal within 2 codes; same codes at 2 MHz | a systematic offset; errors at 2 MHz | R.010703-7, O.010703-3 |
| Are ADC channels 2-7 usable? | T.03.241-W extended: static values of ADC2-7 | stable readings of whatever is bonded | noise or rail | spare-channel plans |

## 10. Cross-links

- **Up:** [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md) — SAR sampling, the reference and ratiometry; [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](01-contact-bounce.md) — bounce and debouncing (bounce is upward here);
  [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md) — analogue-only balls and pads.
- **Down:** [A3.10.01 Key ladder: the circuit](../../board/10-key-ladder/01-circuit.md) — the ladder circuit and its settled codes; [A3.10.02 Key ladder: measured ramps, drift and per-unit thresholds](../../board/10-key-ladder/02-measured-ramps-and-drift.md) — the measured ramps and drift; C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key — the decoder
  (lowest steady slot, release, pairing); C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift — the boundaries (C-17); [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md) — the SARADC block and its timing; [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) —
  the reference and its TRM conflict.
- **Sideways:** [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../05-esd-latchup-emc/01-esd.md) — single-sample rejection of ESD; R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — conflict C-12; R1.01.17 C-17 Key-ladder borders: midway or just below the higher key — conflict C-17.

## 11. Sources

- RKNanoD TRM V1.0 §§ 17.1, 17.3, 17.4, 17.6, CRU (clk_saradc), GRF_VREF_CON, ch. 5; RKNanoD DS V1.8 feature list, t2-8, t3-1, t3-2, t3-6, pin
  table (preliminary); EVK schematic pp. 6, 8 ([S EVK]); public AP30 game-emulator findings (a second unit's codes); munix@8e4d7b4
  boards/ap30/board.toml, services/input/input.c; REC:M5, REC:M5b.
