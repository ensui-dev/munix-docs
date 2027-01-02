# A3.10.01 Key ladder: the circuit

> A3.10.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what circuit turns the eight front keys into ADC codes, and what follows from its structure?
**Answer:** eight tact switches (SW2-SW9) on one resistor ladder (RN1) read by SAR-ADC channel 1: a pull-up R_p from a rail to the node, each key
connecting the node to ground through its own tap R_k. Released = code ≥ 950 (idle 1023); settled codes: Right 0, Up 121, Left 242, Down 365-366,
Select (the Function key) 487, Start (Play) 608-609, B 731, A 853-854. With the reference board's 51 kΩ pull-up the taps invert to 6.8 k … 256 k.
Two keys read as the lower-voltage one, so chords between ladder keys are physically impossible; a node capacitor makes every press a falling ramp
(A3.10.02). The node is an analogue-only ball: ladder keys cannot wake the chip. Whether a 3.3 V pull-up is allowed depends on a TRM / datasheet
conflict about the converter's reference and input ceiling (F.031001-14).
**Status:** codes and topology SETTLED; R_p, R_k, C and the pull-up rail open (C-12).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031001-1 | Eight ladder keys + Power: D-pad (4) + A + B + Function + Play on the ladder; Power is a GPIO (GPIO2_5) | [V stock V1.7.8 (raw key read); M REC:M5 2026-11-29] | `STOCK:V1.7.8` · `REC:M5` |
| F.031001-2 | Settled codes (one player): Right 0, Up 121, Left 242, Down 365-366, Select 487, Start 608-609, B 731, A 853-854; released ≥ 950 (idle 1023); a second player measured by others within 2 codes (A 855) | [M REC:M5 2026-11-29 R2; S public community measurement] | `REC:M5` · `NOTES:research` |
| F.031001-3 | Stock slots: 0-69 / 100-183 / 200-309 / 320-429 / 442-559 / 560-679 / 700-849 / 850-949 / ≥ 950 released, gaps ignored; key codes 0x004 Right, 0x010 Up, 0x008 Left, 0x020 Down, 0x002 Select (= Function), 0x100 Start (= Play), 0x040 B, 0x080 A; MUNIX's board description uses the same slots | [V stock V1.7.8; V munix@8e4d7b4:boards/ap30/board.toml (keys.ladder)] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.031001-4 | Two keys held read as the lower-voltage key: Right > Up > Left > Down > Select > Start > B > A | [S public community measurement; D from the ladder (§ 3.1)] | `NOTES:research` |
| F.031001-5 | Reference board: ladder on ADC1, 51 kΩ pull-up, six keys MENU 0 V, UP 0.36, FFD 0.8, FFW 1.25, DOWN 1.88, ESC 2.3 V (MENU = loader key) | [V EVK:rknanod schematic Sch22 p. 6] | `EVK:rknanod` |
| F.031001-6 | Board parts: RN1 = logical ladder block (resistors not identified); SW2-SW9 tact switches; 0402 parts R4-R11 along the ladder chain (R or C not told apart); D18 TVS ("88") at the SW4 ladder node; R1 0 Ω by SW6 | [M photo] | `BOARD:recon` |
| F.031001-7 | The converter the ladder uses (block facts: A2.13.01): 10-bit, 8 single-ended channels (all bonded on LFBGA121), single-sample mode START → EOC → DATA; ≤ 100 kS/s at ≤ 1 MHz (TRM) vs Fs 200 kHz with a clock > 11 × Fs and a main clock ≤ 2.2 MHz, data latency 10 clocks (DS): TRM / datasheet conflict on the clock limit | [V TRM:RKNANOD-1.0 § 17.1.1 p. 312, § 17.3; V DS:RKNANOD-1.8 § 1.2.13 p. 11, Table 3-6 p. 37] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` |
| F.031001-8 | Accuracy: DNL < 1 LSB, INL < 2 LSB; SINAD 61.49 dB, ENOB 9.92 bits (10 kHz input); input capacitance 1 pF; input range 0.01-0.99 × SAR_AVDD33; absolute maximum analog input 2.75 V; supply currents 278 µA analog, 10 µA digital, 55 µA reference | [V prelim DS:RKNANOD-1.8 § 1.2.13 p. 11, Table 3-1 p. 35, Table 3-6 pp. 37-38] | `DS:RKNANOD-1.8` |
| F.031001-9 | Reference: the TRM says the supply is the reference (fig 17-1 REFP = VDDA_SARADC); the DS has separate balls ADC_REF_OUT (G9, "reference voltage output") and ADC_VREF (H9, "reference voltage input") and an internal 2.5 V source (GRF_VREF_CON trim 2.4-2.6 V, reset 100b); stock's start code sets trim 3 (≈ 2.486 V), band-gap select 5 and bit 0 = 1, which the TRM names "ref_pwd: when high the block is power down"; MUNIX never writes GRF_VREF_CON (it keeps what the loader left) | [V TRM:RKNANOD-1.0 § 17.2 fig 17-1 p. 312, GRF_VREF_CON § 17.4 p. 314; V DS:RKNANOD-1.8 Table 2-2 p. 22, Table 2-7 p. 32; V stock V1.7.8; V munix@8e4d7b4 (no write: soc/rknanod/include/rknanod/grf.h defines GRF_VREF_CON only)] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.031001-10 | ADC clock: stock and MUNIX 24 MHz / 24 = 1 MHz (divider 23); reset divider 0x1f → 750 kHz; a conversion ≈ 13.3 µs at 750 kHz, ≈ 10-13 µs at 1 MHz (10 clocks + start) | [V stock V1.7.8; V munix@8e4d7b4:soc/rknanod/adc/adc.c rk_adc_init; V TRM:RKNANOD-1.0 CRU_CLKSEL6_CON p. 33; D] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `TRM:RKNANOD-1.0` |
| F.031001-11 | ADC1 is an analogue-only ball (H5); the PMU wakes from its low-power mode by GPIO2 only | [V DS:RKNANOD-1.8 Table 2-2 p. 22 (H5 ADC1, type A); V TRM:RKNANOD-1.0 § 5.3.3 p. 103] | `DS:RKNANOD-1.8` · `TRM:RKNANOD-1.0` |
| F.031001-12 | Released ladder reads 1023 | [M REC:M5 2026-11-29 R1/R2] | `REC:M5` |
| F.031001-13 | Passive drain: 0 at rest; while a key is held R_p carries V_p / R_p: 49 µA with the working 2.5 V pull-up at 51 kΩ (65 µA only if the pull-up sits at 3.3 V) | [D from F.031001-5 and F.031001-14; U R_p] (T.03.243-C) | `EVK:rknanod` · `NOTES:research` |
| F.031001-14 | **TRM / datasheet conflict on the converter's reference and input ceiling.** Reading 1: absolute maximum analog input 2.75 V (DS Table 3-1) with an internal 2.5 V reference (GRF_VREF_CON, ADC_VREF / ADC_REF_OUT balls). Reading 2: input range up to 0.99 × SAR_AVDD33 = 3.27 V at 3.3 V and a positive reference of 0.5-0.99 × SAR_AVDD33 (DS Table 3-6), the supply as the reference (TRM § 17.1.1, fig 17-1). The documents cannot both hold for a 3.3 V input | [V DS:RKNANOD-1.8 Table 3-1 p. 35, Table 3-2 p. 35 (external reference 0.2-0.9 × SAR_AVDD33), Table 3-6 pp. 37-38; V TRM:RKNANOD-1.0 § 17.1.1 p. 312; D conflict] | `DS:RKNANOD-1.8` · `TRM:RKNANOD-1.0` |
| F.031001-15 | The Function key is the Select slot (key code 0x002, settled 487, slot 442-559), a ladder key: it cannot wake the chip and reads as any lower key held with it; MUNIX's player turns it into the system's key (APP_KEY_FN) | [V stock V1.7.8; V munix@8e4d7b4:products/ap30-player/main.c:856, sdk/include/munix/app.h:139-141; D from F.031001-4, F.031001-11] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.031001-16 | MUNIX's battery conversion assumes a 2.5 V full scale and a 2:1 divider (mV = code × 5000 / 1024) | [V munix@8e4d7b4:services/input/input.c:433] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 Static model.** V_k = V_p × R_k / (R_p + R_k); c_k = 1024 × V_k / V_ref (clamped at 1023). Thevenin resistance with key k held: R_th,k = R_p ∥ R_k
= R_p × V_k / V_p [D]. With R_p = 51 kΩ [S reference board] and a ratiometric pull-up (V_p = V_ref): R_k = R_p × c_k / (1023 − c_k) → Up 6.8 k, Left
15.8 k, Down 28.3 k, Select 46.3 k, Start 74.7 k, B 128 k, A 256 k [D]. Non-ratiometric values differ (§ 3.3). Right ≈ 0 Ω (a direct short).
T.03.243-C measures R_p and R_k.

**3.2 "Released = 1023" and the input ceiling.** A released node sits at V_p and reads 1023, so V_p ≥ V_ref × 1023/1024 [D]. Under reading 1 of
F.031001-14 (2.5 V reference, 2.75 V ceiling), a 2.5 V pull-up reads 1023 without violating anything and a 3.3 V pull-up would exceed the 2.75 V
absolute maximum; the reference board's highest key at 2.3 V fits a 2.5 V pull-up [D]. Under reading 2 (supply reference, input to 0.99 × AVDD33) a
3.3 V pull-up is in specification and also reads 1023 [D]. So "a 3.3 V pull-up is a violation" holds only under reading 1. The working reading is
1 (C-12): MUNIX's battery arithmetic assumes a 2.5 V full scale with a 2:1 divider (F.031001-16) and shows plausible cell voltages (3.87 V, 4.30 V in
dated logs), which supports reading 1 only if the divider is 2:1 (not traced) [D]. Against it: stock sets the bit the TRM calls "ref power down"
(F.031001-9), which under the TRM's naming would leave no internal reference [D]. T.03.024-W settles it.

**3.3 Ratiometric or not.** If V_p = V_ref every code is independent of the reference: c_k = 1024 R_k / (R_p + R_k) [D]. If V_p is another rail, c_k
scales with V_p / V_ref: 1 % of drift moves every code 1 % (reference trim ± 4 %, analogue supply ± 10 %) [D]. Resistor tolerance moves codes per unit
even when ratiometric: Δc_k / c_k = (1 − V_k/V_p)(ΔR_k/R_k − ΔR_p/R_p); for A (V_k/V_p = 0.834) with 1 % parts ± 0.33 % = ± 3 codes, with 5 % ± 14
codes; two players within 2 codes suggest 1 % parts [D].

**3.4 Node capacitance (two estimates).** From the 20 ms tails: τ_k = C R_th,k with C R_p ≈ 16-30 ms → C ≈ 0.3-0.6 µF at 51 kΩ [D]. From a 13 ms settle
≈ 4 τ at ~25 kΩ → C ≈ 0.1 µF [D]. The two use different data (residual tail vs entry into the stock slot) and the fall has a fast start and a slow tail
(A3.10.02), which explains a factor of 3-6. T.03.239-W and T.03.243-C settle it.

**3.5 Channel rotation.** The converter's 1 pF sample capacitor against a ~0.5 µF node moves the node by 2 ppm of the difference to the previous channel:
battery conversions do not disturb the ladder; the battery divider, if it has no capacitor, is the one disturbed [D].

**3.6 Noise.** Quantisation σ = 0.29 LSB = 0.7 mV (at 2.5 V full scale); kT/C on 0.5 µF = 0.09 µV; settled codes repeat within 1-2 codes [D; M REC:M5].
Against margins ≥ 15 codes noise is irrelevant for classification [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031001-1 | A decoder treats two ladder keys at once as impossible (the lower-voltage key is read); Power + a ladder key is a legal chord (separate signal) | F.031001-4 | 0 · 0 · 0 · 0 | phantom chord features | SETTLED (forced by F.031001-4) |
| R.031001-2 | Ladder keys (Function included) cannot wake the chip from its low-power mode; only Power and the wheel (GPIO2) can | F.031001-11 | 0 · 0 · 0 · 0 | pocket controls that never answer | SETTLED (forced by F.031001-11) |
| R.031001-3 | Until T.03.024-W proves the pull-up ratiometric, key margins are sized for a non-ratiometric ladder (values: C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift) | § 3.3 | 0 · 0 · ~8 ms on B's decision (A3.10.02) · 0 | A read as B under rail drift | WORKING (C-12) |
| R.031001-4 | The converter's set-up (GRF_VREF_CON, divider) is part of every key and battery decision: a stray GRF write scales every code by up to ± 4 %, so it is set and checked by its owner | F.031001-9 | 4 B shadow · ~24 B [E] · one GRF read per scrub · 0 | misread keys (non-ratiometric case), wrong battery | WORKING |
| R.031001-5 | The ADC clock stays ≤ 1 MHz until T.03.242-W settles the TRM (1 MHz) / datasheet (2.2 MHz) conflict | F.031001-7 | 0 · 0 · 0 · 0 | conversion errors | WORKING |
| R.031001-6 | A board that drives the ladder node above 2.75 V is out of specification under reading 1 of F.031001-14; software cannot change the pull-up, so the reading decides only whether the board is in spec and whether codes are ratiometric | § 3.2 | 0 · 0 · 0 · 0 | none for software; a possibly overstressed input | WORKING C-12 |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031001-1 | Moisture leakage on the board | idle code < 1000 → raise the released threshold to the midpoint of idle and A; warn | none |
| E.031001-2 | A stuck low key | masks every higher key (ladder property); stop repeats, ignore it until released | none |
| E.031001-3 | ESD on a key line | D18 clamps; single spikes rejected by the 3-sample rule | none |
| E.031001-4 | Converter hung (no end-of-conversion) | a bounded wait, then reset and restart the converter | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031001-1 | Power the converter only around conversions | up to 0.34 mA (278 + 10 + 55 µA, F.031001-8) | 0 · ~16 B [E] · (power-up delay + 2) clocks per start · −0.34 mA | high | none | C4.02.05 ADC power |
| O.031001-2 | ADC clock 2 MHz (divider 11) | ~5 µs conversions instead of 10-13 | 0 · 0 · shorter parks · µA | low (TRM says 1 MHz max) | T.03.242-W | [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031001-1 | Key identity | rail / reference drift, resistor ageing, dirty contact (higher R_c) | settled code more than M from its calibrated value | count; lengthen the decision time; "button needs cleaning" | C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift |
| C.031001-2 | All key codes scaled | VREF trim corrupted by a stray write | GRF shadow compare | rewrite | R.031001-4 |

## 8. Protection and security
Input only: a program cannot fake a physical key except by writing the input service's state (code with the input service's rights; attacker class K3).
The hardware fact is which slot the Function key is on (F.031001-15) and that it shares the ladder, so a stuck lower key hides it. Who receives
Function, whether the interface app may remap it (C-56) and the trusted path are policy and kernel mechanism:
C5.06.07 The Function key and UI trust: the trusted key path, C8.07.02 Trusted path: the Function key as the secure attention key, and what no program can draw over,
D3.00.02 The system sheet: what Function opens over a running app, what it shows, and how it confirms. Nothing persists. Cost: none here.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Ratiometric pull-up / battery reference (F.031001-14) | T.03.024-W | codes unchanged at VREF trim 2.4 vs 2.6 V (ratiometric to the internal source) | codes shift ~4 %: non-ratiometric, margins ~40 codes; no change and the battery scaled: reading 2 | R.031001-3, R.031001-6, C-12 |
| R_p, R_k and C values, the pull-up rail | T.03.243-C | R_p ≈ 51 kΩ to the 2.5 V reference, taps as § 3.1, C 0.1-0.6 µF | other values or a 3.3 V pull-up: refit § 3.1 / § 3.4 | § 3.1, § 3.4, F.031001-13 |
| Ramp mechanisms | T.03.239-W | see A3.10.02 | see A3.10.02 | § 3.4 |
| Channel-switch disturbance | T.03.241-W | battery reading after a ladder conversion equal within 2 codes | systematic offset: discard the first conversion after switching | § 3.5 |
| ADC clock 2 MHz | T.03.242-W | same codes at divider 23 and 11 | errors at 2 MHz | O.031001-2, R.031001-5 |

## 10. Cross-links
- [A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](../../physics/07-electromechanics-and-perception/03-resistor-ladder-keypads.md) — the ladder physics.
- [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../../physics/06-analog-and-audio-physics/07-sar-adcs.md) — why ratiometry matters.
- [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md) — the converter block.
- [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) — the reference question of F.031001-14 on the block side.
- [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../../chip/13-saradc/03-channels.md) — channel sharing with the battery.
- [A3.10.02 Key ladder: measured ramps, drift and per-unit thresholds](02-measured-ramps-and-drift.md) — the ramps and the borders.
- [A3.10.03 Key ladder: D-pad Right as the loader key](03-right-key-loader-role.md) — the 0 V slot's role at boot.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md) — the battery channel on the same converter.
- C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key — the decoder.
- C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift — the borders and margins.
- C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source — polling rate at rest.
- C1.01.31 Key ladder (eight keys on one converter channel) — the driver contract.
- R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — the reference question.
- R1.01.56 C-56 Remapping the Function key vs Function as the secure attention key — who gets Function.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
