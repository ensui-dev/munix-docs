# A2.13.03 SARADC channels: battery, key ladder, spare inputs

> A2.13.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What each SARADC input carries on the AP30 and what the converter's sampling physics means for each. ch0 = the battery through a
divider (the evaluation board's 200 k / 200 k; the AP30's values unknown), ch1 = the 8-key resistor ladder (D-pad Right = the 0 V slot
= the loader key), ch2-7 bonded but unidentified — and, by the datasheet's own input table, possibly not specified as analog inputs at
all. The sample-and-hold settles for source resistances up to ~131 kΩ in one converter clock, so both used channels settle; an unknown
high-impedance spare needs a discarded first sample after a channel switch. The battery accuracy is dominated by reference and divider
spread, not by the converter; load pulses (backlight, SD busy) bias single samples by 2-2.5 LSB. The ladder's tightest margin (A vs B)
is a few codes; the node is an RC (settle 0-13 ms) that sweeps through neighbouring slots on press and release, so a key is decided
only from a settled code. Decoding and battery policies are in C8.03 and C4.04; the ladder circuit in A3.10.01. Status: facts SETTLED
where measured; divider values and node capacitance [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021303-1 | ch0 = battery through a 2:1 divider on the evaluation board (200 kΩ / 200 kΩ); the AP30's ratio follows from the stock formula only if the reference is 2.5 V | [V stock V1.7.8 formula] + [S EVK] + [U AP30 values] | STOCK-V1.7.8; EVK schematic; A2.13.02 D1 |
| F.021303-2 | ch1 = key ladder, 8 buttons; on the evaluation board a 51 kΩ pull-up with keys switching resistors to ground; the 0 V slot = the top-priority key = D-pad Right = the loader key; the board's key voltages 0 / 0.36 / 0.8 / 1.25 / 1.88 / 2.3 V | [V stock V1.7.8 raw key read] + [S EVK] | STOCK-V1.7.8; EVK schematic; A3.10.01 |
| F.021303-3 | ch2-7 are unidentified; stock reads only ch0 and ch1; one device run logged changes ≥ 64 codes on ch2-7 and found none related to the 4.4 mm plug; their static values were not recorded. The datasheet specifies an input range only for "CH[2:0]" (A2.13.01 F.021301-4), so AIN3-7 may not be usable analog inputs at all | [U] + [V stock V1.7.8] + [M REC:M5 R2] + [V prelim RK-DS-1.8 table 3-6] | REC:M5; RK-DS-1.8; test T.03.025-W |
| F.021303-4 | Stock thresholds (code ranges; in parentheses a published measurement): Right < 70 (0), Up 100-183 (120), Left 200-309 (241), Down 320-429 (365), Function 442-559 (488), Play 560-679 (610), B 700-849 (733), A 850-949 (855), none ≥ 950; today's board description uses the same ranges | [V stock V1.7.8] + [S published AP30 emulator findings for the codes] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 boards/ap30/board.toml |
| F.021303-5 | One unit: the released ladder reads 1023; keys settle at 0, 121, 242, 365, 487, 608, 731, 853; settle time 0-13 ms, longest for the middle keys (Function/Play 13 ms), shortest for Right (direct short) and A; contact bounce adds 0-5 ms of slot changes | [M REC:M5, REC:M5b] | REC:M5, REC:M5b |
| F.021303-6 | Codes in the gaps between ranges (70-99, 184-199, 310-319, 430-441, 680-699) map to "no key" in stock | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021303-7 | Stock samples the ladder on 3 of 4 ticks (10 ms tick): ~27 ms debounce, 530 ms long press, 160 ms repeat; the battery on the 4th tick | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021303-8 | Today's input service samples the ladder every 1 ms, dropping to every 10 ms (the stock rate) after 200 ms at rest; a key is the lowest slot that stays for 3 samples, decided a fixed press time after the code left "released", and kept until 3 released samples; the battery is read every 50 ms (a 16-sample mean over 0.8 s) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/input/input.c |
| F.021303-9 | Two keys at once read as the lower-voltage key (Right > Up > … > A): chords cannot be read | [S published findings] + [M REC:M5] | REC:M5 |
| F.021303-10 | The stock loader's button check reads ch1 ≈ 500 times and enters loader mode if the code is ≤ 0x40 with VBUS present: only D-pad Right qualifies (held at power-on with USB connected, it enters the loader's USB mode) | [S loader notes] + [M] | B2 loader (B6.00.06); A3.10.03 |
| F.021303-11 | C_in ≈ 1 pF; absolute maximum input 2.75 V; a full 4.35 V cell gives 2.175 V at the pin through 2:1; with USB, BAT+ ≤ 4.4 V (the charger's constant-voltage level for the candidate part) | [V prelim RK-DS-1.8 tables 3-1, 3-6] + [V SC70562x DS for the candidate] + [D] | RK-DS-1.8; SC70562x DS |
| F.021303-12 | Battery path resistance ≈ 0.15 Ω new, ≈ 0.45 Ω cold/old; the cell curve ≈ 3 mV per percent between 45 % and 20 %; one ADC step 4.9 mV = 1.6 state-of-charge points in the flat region | [S cell notes] → A3 battery cell | A3 battery (chip home) |
| F.021303-13 | Tact-switch bounce is typically < 5-10 ms | [S general switch data] | — |
| F.021303-14 | A TVS (D18) clamps ESD on the ladder line | [S board notes] | A3.10.01 |

## 3. Derivation
**D1. Sample-and-hold settling.** To settle within ½ LSB of a full-scale step: t_acq ≥ R_s · C_in · ln(2¹¹) = 7.62 · R_s · C_in [D].
The acquisition window is undocumented [U]; with one converter clock (1 µs at 1 MHz) as a conservative guess: R_s ≤ 1 µs / (7.62 ×
1 pF) = **131 kΩ** [D].
- Battery, 200 k / 200 k → R_s = 100 kΩ → τ = 100 ns, settles in 0.76 µs: inside the bound, little margin if no capacitor sits at the
  pin [D] (≥ 10 τ in a ≥ 1 µs sample phase gives an error < e⁻¹⁰ ≈ 5·10⁻⁵).
- With an external capacitor C_ext (common, 10-100 nF), the hold capacitor draws its charge from C_ext: error = ΔV · C_in/(C_in +
  C_ext) = 10⁻⁵ ΔV for 100 nF; C_ext recharges through the divider with τ = 100 kΩ · 100 nF = 10 ms; each conversion removes
  Q = C_in · V ≈ 2 pC → ΔV = 20 µV ≪ 1 LSB (2.44 mV at the pin) [D]. The board's capacitor is unknown [U]; it also filters load noise.
- Channel switching (stock's 1,1,1,0 rotation): the first conversion after a switch starts with C_in at the other channel's voltage;
  with R_s ≤ 131 kΩ it settles as above; for an unknown high-impedance source on ch2-7, discard the first sample [D].

**D2. Divider drain.** 4.2 V / 400 kΩ = **10.5 µA** standing drain, also when "off" if the divider hangs on BAT+ [D] (the off-current
budget is C4.03.04's; the figure's home is A4.01.03).

**D3. Battery accuracy budget** (at the cell, 2:1):

| Source | Size | Mark |
|---|---|---|
| quantisation, 1 LSB | 4.88 mV (2.44 mV × 2) | [D] |
| converter INL | ≤ 2 LSB = ±9.8 mV | [V prelim RK-DS-1.8; D] |
| converter noise | ≈ 0.1 LSB rms beyond quantisation (SINAD 61.5 dB, A2.13.01 D1); averaging only helps if noise dithers the code | [D] |
| reference trim position vs 2.5 V | +0.57 % = +24 mV at 4.2 V (A2.13.02 D3) | [D, uniform steps] |
| reference unit spread (no calibration storage documented) | unknown; up to ±4 % = ±170 mV if untrimmed per unit | [U] |
| divider ratio (two 1 % resistors) | ±1 % worst = ±42 mV | [U tolerance] |
| input leakage × 100 kΩ | 1 nA → 0.1 mV; 1 µA → 100 mV | [U leakage unspecified] |

The reference spread dominates [D]; every 10 mV of systematic error ≈ 3 state-of-charge points in the flat region [D from
F.021303-12]. Voltage alone cannot do better than a few percent there [D]. Calibration: A2.13.02 D5.

**D4. Load-synchronous errors.** ΔV = ΔI · R_path:

| Load pulse | ΔI | ΔV at 0.15 Ω | LSB |
|---|---|---|---|
| backlight on-phase (PWM) | 60-80 mA | 9-12 mV | 2-2.5 |
| SD write busy | up to 80 mA (CSD max code) | 12 mV | 2.5 |
| Bluetooth transmit burst | ~10-30 mA [U] | 2-5 mV | ~1 |
| core clock step (today 50 → 200 MHz; planned 36 → 144 MHz) | tens of mA [U] | few mV | ~1 |

A sample inside a pulse reads low → average over ≥ one backlight PWM period and several ms (or low-pass with τ ≈ 60 s); no one-shot
boot-check sample during an SD write or with the backlight at full duty [D]. Today's 16-sample mean over 0.8 s averages over
thousands of PWM periods [F.021303-8].

**D5. Ladder margins.** 1 code = 2.44 mV at 2.5 V full scale; A at 853-855 = 2.08-2.09 V; the stock A/B edge at 850 is 3-5 codes =
7-12 mV below A [D, FC-40]. A ±1 % change of the reference moves A by ±8.5 codes; a −0.6 % change crosses the edge **if the ladder is
not ratiometric** (pull-up on a 3.3 V rail while the reference is the 2.5 V source); ratiometric (pull-up on the reference itself) is
immune [D]. Under R1 the board's highest key voltage 2.3 V and "released = 1023" with an absolute maximum of 2.75 V fit a pull-up to
the 2.5 V reference [D]; under R2 a 3.3 V pull-up reads 1023 but 3.3 V exceeds the 2.75 V absolute maximum (a datasheet
contradiction) [D]. T.A2.514-W decides. The border rule is C-17's (each border a margin M_k = 15 + 0.045·c codes below the next
higher key's settled code c — for A at 853: ≈ 800 — instead of midpoints), decided in C8.03.02.

**D6. Press and release transients.** The node is an RC low-pass: a key connects it to a ladder tap; C charges through
R_th(tap) ∥ pull-up; a direct short (Right) is fastest; middle taps have the largest R_th and swing, hence the longest time [D]. With
51 kΩ and a 13 ms settle (≈ 4τ): C ≈ 3 ms / ~25 kΩ ≈ **0.1 µF** [D, order of magnitude; FC-40 against a no-capacitor reading]. On
press the code ramps down through every higher slot; on release it rises through every slot above the key (releasing Right sweeps
Up, Left, Down, …): a single sample can decode a wrong key. Stock's ~27 ms rule rejects a sweep shorter than one tick [D]. Today's
rule (the lowest slot steady for 3 samples, then kept until 3 released samples) takes the settled code and ignores the release sweep
[F.021303-8]. Gap codes are transients, not "no key" [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021303-1 | Rail codes (0, 1023) on ch0 come from a divider fault, a wrong reference or a channel mix-up, not from a cell; a low-battery decision needs several consecutive plausible low readings | D3, C.021303-1 | ~8 B · ~40 B · one compare per sample · 0 | a single bad reading powers the player off | SETTLED (forced by F.021303-11 and the ADC's rails) | C4.04.01 battery cut-off |
| R.021303-2 | The ladder node sweeps through neighbouring slots for 0-13 ms on press and on release; only a settled code identifies a key | D6 | ~6 B · ~80 B · 3 samples per decision | phantom keys during sweeps | SETTLED (forced by F.021303-5) | C8.03.01 ladder decoding |
| R.021303-3 | A battery sample inside a backlight on-phase or an SD busy phase reads 2-2.5 LSB low; samples must be averaged over ≥ 1 PWM period and several ms | D4 | 32 B · ~40 B · 16 conversions per mean · 0 | a 2-2.5 LSB low bias → early cut-off | SETTLED (forced by F.021303-12 and the load pulses) | C4.04.01; C4.04.02 fuel gauge |
| R.021303-4 | After switching to a channel of unknown source impedance (ch2-7) the first conversion can still hold the previous channel's voltage and must be discarded | D1 | 1 conversion ≈ 13 µs per switch | a reading of the previous channel's voltage | WORKING (acquisition window [U]) | C1.01.12 saradc contract |
| R.021303-5 | The A/B margin is only 3-5 codes with the stock edges and crosses after a −0.6 % reference drift if the ladder is not ratiometric; borders must sit with a margin below each key's settled code | D5 | 0 at run time (a table) | A read as B after a small drift | WORKING (C-17) | C8.03.02 ladder thresholds (M_k = 15 + 0.045·c) |
| R.021303-6 | A drifted unit can settle a key in a gap range permanently; a persistent gap code must still resolve to a key | F.021303-6 | ~4 B · ~30 B · 0 | a key dead on a drifted unit | WORKING | C8.03.02 ladder thresholds |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021303-1 | reading 0 on ch0 | divider fault or misrouted channel: ignore (R.021303-1) | — |
| E.021303-2 | reading 1023 on ch0 | input ≥ reference (divider open at the bottom, wrong reference): a fault | — |
| E.021303-3 | ladder code in a gap | a transient; persistent → snap to the nearest range + log | — |
| E.021303-4 | key held through boot | the loader takes Right with VBUS (F.021303-10); the kernel cannot see it | — |
| E.021303-5 | VBUS plugged / charging | the battery reads I·R higher: the battery service compensates, not the ADC driver | — |
| E.021303-6 | supply droop during heavy load | see D4; with R2 the codes shift with the rail | T.03.024-W |
| E.021303-7 | two keys at once | the lower-voltage key wins; no chords (F.021303-9) | — |
| E.021303-8 | ESD on a key line | spikes on ch1 clamped by D18; the multi-sample decision rejects single spikes | — |
| E.021303-9 | divider drift / board leakage (humidity) | reading drift: recalibration (A2.13.02 R.021302-5) | — |
| E.021303-10 | EOC missing | never feed a stale value to the cut-off logic | — |
| E.021303-11 | very cold / very warm | slot centres drift with the resistors' temperature coefficients [U] | T.A2.515-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021303-1 | Average 4-16 conversions per battery sample | noise lower if dithered; load pulses averaged | 32 B · ~40 B · ≤ 200 µs per sample · 0 | high | — | adopted, built @ munix@8e4d7b4 (C4.04.02) |
| O.021303-2 | Use a spare channel as a rail monitor (VBUS, VSYS, 3.3 V, NTC) if one is wired | a measurement the kernel lacks (e.g. a rail-independent guard for C-12) | 4 B · ~60 B · 1 conversion per check · 0 | unknown (AIN3-7 may not be analog inputs, F.021303-3) | T.03.025-W | deferred: C4.04.01 battery cut-off |
| O.021303-3 | Ladder polling slower while "released", fast after the first non-released sample | wake-ups and ADC power | 4 B · ~40 B · −90 % conversions at rest · µA | high | — | adopted, built @ munix@8e4d7b4 (1 ms → 10 ms after 200 ms at rest; C8.03.03, C-50) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021303-1 | battery state (the kernel's and a stored percentage) | wrong reference / channel mix-up / rail code | plausibility window + consecutive-sample rule | recompute after reboot from fresh readings | R.021303-1 |
| C.021303-2 | the session (unwanted power-off) | one bad low reading trusted | N-of-M rule | — | R.021303-1 |
| C.021303-3 | UI actions (phantom keys) | DATA = 0 (Right) or a channel mix-up decoded as a key | tag check (A2.13.01 R.021301-1), settled-code rule | none needed | R.021303-2 |

## 8. Protection and security
ch1 readings are a keystroke side channel (10 ms timing of every press) and ch0 a weak activity side channel (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); both are kernel-only
(A2.13.01 R.021301-8). A damaged divider and a hostile channel mix-up are handled by the same plausibility rules (R.021303-1), at a
comparison per sample. The loader key (Right at boot) is physical-access only (B6.00.06). Weakest path and persistence: as A2.13.01 § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021303-1 | T.A2.514-W (device): hold A, read ch1 at trim 0 and 7 | ratiometric: code unchanged; not ratiometric: ≈ 8 % change | — (either answer sets the margins) | D5, R.021303-5 |
| Q.021303-2 | T.03.025-W (device): log raw ch2-7 (16 reads each) idle, with USB, while charging, backlight full | rail codes or noise for unwired pins; a channel tracking VBUS/VSYS/NTC = a rail monitor | — (inventory; also whether AIN3-7 convert at all) | O.021303-2, F.021303-3 |
| Q.021303-3 | T.A2.515-W (device): sample ch1 continuously (~75 kS/s polled) for 20 ms across a release of Right, at room temperature and in the cold | an exponential rise; τ / 51 kΩ gives C | a step (no capacitor): transients last one sample | D6, FC-40 |
| Q.021303-4 | T.01.615-C (board continuity): divider resistance | 200 k / 200 k | other values | F.021303-1, D1-D3 |

## 10. Cross-links
- Up: [A2.13.01 SARADC block, clock and conversion timing](01-block-and-timing.md) — converter and timing; [A2.13.02 SARADC reference: what the converter measures against](02-reference.md) — R1/R2 and calibration; [A3.10.01 Key ladder: the circuit](../../board/10-key-ladder/01-circuit.md) — the resistor ladder; [A3.10.03 Key ladder: D-pad Right as the loader key](../../board/10-key-ladder/03-right-key-loader-role.md) — why Right is the 0 V slot.
- Up (physics): [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../../physics/06-analog-and-audio-physics/07-sar-adcs.md) — settling and noise.
- Down: C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key — the settled-code rule; C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift — borders (C-17); C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source — rest polling (C-50); C4.04.01 Battery cut-off and the write fence — thresholds and guards; C4.04.02 Software fuel gauge: the right curve, resistance, relaxation — voltage to charge level; C4.03.04 Off and shelf — the divider's drain when off; [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](../../startup/08-boot-choice/06-keys-held-at-boot.md) — the loader key.
- Sideways: A4.01.03 State power: what the player draws in each state — the divider drain among the off-state figures.

## 11. Sources

### Public sources
- RK-DS-1.8 tables 3-1, 3-6 ([V prelim]); RK-TRM-1.0 ch17.
- SC70562x DS (candidate charger; sha256 537ae924…).
- MUNIX@8e4d7b4: services/input/input.c, boards/ap30/board.toml, services/power/include/munix/battery.h.
- STOCK-V1.7.8; the public AP30 emulator project's findings (published key codes).
- REC:M5, REC:M5b.
