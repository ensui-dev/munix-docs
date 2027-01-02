# A3.02.01 RT6863: identity, outputs and the level it can deliver

> A3.02.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the amplifier between the DAC and the jacks, what does it drive, and how loud can it get?
**Answer:** U6, marked `6863D / 2616C`, a 10-lead DFN: Richtek RT6863, **a dual audio operational amplifier with bipolar inputs and an
enable pin**, not a headphone driver with pop suppression (from a second-source relative's sheet; Richtek's own sheet was not obtained). It
has no gain pin (external resistors set the gain), no stated turn-on time, shutdown current or pop suppression. Both jacks (3.5 mm SE and
4.4 mm balanced) play at once, in parallel. Vendor output figures: **SE 61 + 61 mW at 32 Ω (headphones of 8-100 Ω supported), balanced 137 + 137 mW at
32 Ω → 1.40 Vrms SE, 2.09 Vrms balanced**. Those give up to ≈ 118-121 dB SPL on a 100 dB/mW headphone: the
amplifier's own limit is the only level bound that holds against hostile code.
**Status:** identity WORKING C-25 (relative's sheet); output figures SETTLED as vendor figures; the balanced topology OPEN C-26.



## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030201-1 | U6 marked `6863D / 2616C`, 10 leads (5 per side, two opposite sides), side B, 2-3 mm clear of the small jack J3, fully exposed; no inductor nearby (a linear stage) | [M board photo] | `BOARD:recon` |
| F.030201-2 | RT6863 = dual audio op amp with bipolar inputs; "6863D" = the 10-pin DFN version | [S (the maker's product listing)] | `NOTES:hardware` |
| F.030201-3 | From the Semiteh SRT6863 sheet (pp. 1-3, a relative): supply ±2.5 to ±17 V; 4.2 mA per amplifier = 8.4 mA per chip without load; enable on at ≥ 1.6 V, off at ≤ 0.6 V; no turn-on time, no shutdown current, no pop suppression, no gain pin given | [S rel] | `DS:SRT6863(rel)` |
| F.030201-4 | The maker's own data sheet was not obtained (a document site shows part of it; the maker's address gave 404; no distributor or mirror copy) | [U] | `NOTES:research` |
| F.030201-5 | Vendor specification: single-ended 61 mW + 61 mW at 32 Ω, THD+N 0.0008 %, DR 122 dB; balanced 137 mW + 137 mW at 32 Ω, DR 130 dB; supported headphone impedance 8-100 Ω. The specification image gives the SE figure beside the 8-100 Ω range; the maker's specification text (its Head-Fi product showcase, repeated by many reviews) names 32 Ω for both figures | [V vendor specification (product page image; Head-Fi showcase text)] | `VENDOR:hidizs-ap30` |
| F.030201-6 | Both jacks are live at once with the same signal; nothing switches between them | [M REC:M7b 2026-11-30 run R1] | `REC:M7b` |
| F.030201-7 | The 3.5 mm detect is GPIO0_13 (1 = plug); the 4.4 mm plug changes no GPIO0-2 input, no SAR-ADC channel 2-7 and not the DAC's HP_DETECT | [M REC:M5 2026-11-29, REC:M7a 2026-11-30 run R3] | `REC:M5` · `REC:M7a` |
| F.030201-8 | Reviews measure 10-11 h on 3.5 mm vs 8-9 h balanced; balanced costs +35-45 mA over SE | [S reviews; D for the current] | `NOTES:spec-audio` |
| F.030201-9 | Inferred nets: AOUTA/AOUTB → U6 INL/INR; U6 OUTL → J3 tip L and J4 L+ ("4.4 mm wiring balanced or parallel unknown"); the route may pass the analog switch U7 first (its own page: [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md)) | [S (inferred nets)] | `BOARD:recon` |
| F.030201-10 | The amplifier's input sees at most the DAC's full scale: 2.0 Vrms at stock "high gain" (0x31), 1.41 Vrms at OUT_FS 10 (the setting MUNIX uses today) | [D from F.030103-6 in [A3.01.03 CS43198: registers used, and the safety registers](../01-cs43198-dac/03-registers-used-and-safety-registers.md)] | `DS:CS43198` · `CODE:munix@8e4d7b4` |
| F.030201-11 | Supply rails of U6 are not known | [U] | `NOTES:research` |
| F.030201-12 | Short-circuit and thermal protection: usual for the class, not known for this part | [U] | `NOTES:research` |

## 3. Derivation
**D1. Output voltages from the vendor's power.** V = √(P·R). Balanced √(0.137 × 32) = **2.09 Vrms** at 32 Ω [D from V F.030201-5]. The SE
figure is at 32 Ω as well (F.030201-5): **1.40 Vrms** (√(0.061 × 32)) [D from V F.030201-5]; the same 61 mW would be 0.99 Vrms at 16 Ω
and 2.47 Vrms at 100 Ω, which the specification does not claim [D]. Every use of the SE milliwatts names 32 Ω.

**D2. What the power ratio says.** Both figures are at 32 Ω, and a true bridge doubles each half's voltage: 2 × 1.40 = 2.80 Vrms would be
245 mW (4× SE); the stated 137 mW is 2.25× SE power, 1.49× the voltage [D from V F.030201-5]. So the balanced output is limited by something
other than the DAC level (amplifier supply or current) if it is a bridge. But U6 is a dual op amp (F.030201-2): two channels can make a
stereo SE output or *one* bridged channel, not a stereo bridge [D]. So either (a) a second stage (not yet identified) drives the minus legs,
(b) the DAC's pseudo-differential REF side feeds the minus legs through passives, or (c) the 4.4 mm jack is wired pseudo-balanced (C-26).
Breaks (in favour of (a)) if continuity finds four driven legs (T.03.037-C).

**D3. Gain and clipping.** With DAC full scale 2.0 Vrms and the SE output 1.40 Vrms at 32 Ω (the stated load), either the amplifier's
gain is < 1 (e.g. ≈ 0.7 from a differential-to-single-ended stage with divider resistors) or the SE output clips at 1.40 Vrms (1.98 V
peak, which needs rails above about ±2.5 V with a bipolar-input op amp's headroom) [D]. Which one decides whether lowering OUT_FS to
1.41 V loses any maximum level (T.03.121-B).

**D4. Level bound for safety.** On a 100 dB/mW headphone: SE 100 + 10·log10(61) = 117.9 dB SPL (whatever its load, if the vendor's 61 mW
is reached); balanced 121.4 dB SPL (32 Ω) [D]. On a 110 dB/mW 16 Ω IEM, SE at 1.40 Vrms would be 122 mW → 130.9 dB SPL *if* the amplifier
can source 88 mA RMS; if it current-limits, less [D]. An earlier ~134 dB estimate assumed the DAC's 2 Vrms reached the IEM unchanged [D];
the amplifier's real limit sits below it. All are far above ≈ 85 dB SPL for 8 h [S].

**D5. Adapter hazard (if a bridge).** Joining the 3.5 mm sleeve (ground) to the 4.4 mm L−/R− contacts would short driven outputs to ground
[D]; with pseudo-balanced wiring it would be harmless. It matters for the output-fault edge case.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030201-1 | Level and pop reasoning must take the amplifier as a dual op amp with an enable and no stated pop suppression, and its output as the vendor's figures with their load condition (2.09 Vrms balanced and 1.40 Vrms SE, both at the stated 32 Ω) | D1, F.030201-2, F.030201-5 | 0 · 0 · 0 · 0 | wrong safety and level reasoning | WORKING C-25 |
| R.030201-2 | No pop protection may be expected from the amplifier: every switching step must be protected by the order and the silencing lines ([A3.02.03 RT6863: pops, and its order with the DAC and the mute](03-pops-and-sequencing.md)) | F.030201-3 | 0 · 0 · 0 · 0 | pops at every enable/disable | WORKING C-25 |
| R.030201-3 | Software cannot see a 4.4 mm plug (F.030201-7): the only protection at its insertion is the level already set (the driver's limit, C7.09.02 Start limit mechanism: the start clamp and the crash flag); what the player does on a 3.5 mm plug edge is a policy (D1.00.02 Headphone plug policy: what the player does after the debounce) | F.030201-7; C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request | 0 · 0 · 0 · 0 | full-level surprise on a balanced plug-in | SETTLED (forced by F.030201-7) |
| R.030201-4 | Until T.03.037-C shows the jack pseudo-balanced, an adapter that joins the 3.5 mm ground to the 4.4 mm minus legs may short driven outputs; where the listener is warned is product documentation (the D part) | D5 | 0 · 0 · 0 · 0 | a shorted output | OPEN C-26 |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030201-1 | Both jacks used at once | both play (parallel); level per jack depends on the load split | none (hardware) |
| E.030201-2 | 16 Ω IEM at full scale | amplifier clips or current-limits; the volume limit bounds it | T.03.121-B |
| E.030201-3 | Shorted cable / wrong adapter | amplifier behaviour unknown; no current measurement on the audio path; indirect sign = battery sag | T.03.121-B |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030201-1 | OUT_FS 1.41 V by default when the amplifier clips at 1.40 Vrms anyway | ~3 dB lower noise at the jack with no loss of maximum level | 0 · 0 · 0 · a small Class H rail saving | low | T.03.121-B, T.03.023-B | C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 |

## 7. Corruption modes
None: the amplifier holds no state beyond its enable level.

## 8. Protection and security
The amplifier's supply and current limits are the **only** level bound that holds against K3 native code (which can set the DAC to 0 dB,
2 Vrms and enable the amplifier). They are physics, not policy: ≈ 118 dB SPL SE / 121 dB SPL balanced on a 100 dB/mW headphone. Nothing
persists in the amplifier. Residual: hearing harm is possible from K3 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the defences are the software limits (C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back)
and keeping K3 out (the app checker, C11.03.11 Apps: native, VM, confined — the root list by class).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| 4.4 mm wiring: balanced (L±, R± separate) or parallel? | T.03.037-C | four separate legs | L−/R− on ground | D2, R.030201-4 (C-26) |
| Are the 4.4 mm minus legs driven (inverted signal)? | T.03.126-B | AC meter, 1 kHz tone: L− carries the inverted signal of L+ at equal level | ≈ 0 V on L− | D2 (C-26) |
| Max undistorted level into 16/32 Ω, short and thermal protection (F.030201-12) | T.03.121-B | ≈ 1.40 Vrms at 32 Ω SE, protection present (data sheet or bench) | much higher level, or no limit | D1's load, D3, D4, O.030201-1 |
| U6 supply rail voltages (F.030201-11) | T.03.122-B | a symmetric rail of ±2.5-5 V (charge pump) | single rail | D3 |
| The maker's data sheet (F.030201-4) | T.03.022-B (current per pause step, as a stand-in) | ≈ 8.4 mA for the chip | 1-3 mA (a headphone driver after all) | C-25 |

## 10. Cross-links
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — the whole route with U6 in it.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the switch ahead of U6.
- [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](../../physics/06-analog-and-audio-physics/04-headphone-amplifiers-class-h.md) — the physics of the stage.
- [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../../physics/06-analog-and-audio-physics/05-spl-and-hearing.md) — from volts to dB SPL.
- C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 — the gain staging chosen.
- C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request — what a plug edge does.
- C1.01.23 Amplifier, mute and source lines (RT6863 and the source switch U7) — the driver interface of the enable and mute lines.
- [A3.02.02 RT6863: the enable line and the disputed mute line](02-enable-and-mute-lines.md) — its lines; the rest of the chip up to [A3.02.05 RT6863: behaviour under brown-out, overload and heat](05-faults.md).
- [A3.01.03 CS43198: registers used, and the safety registers](../01-cs43198-dac/03-registers-used-and-safety-registers.md) — the level that reaches the amplifier.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `DS:SRT6863(rel)` | Semiteh SRT6863 figures as quoted by a relative's listing ([S rel]; no copy of the sheet on file) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
