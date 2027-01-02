# A3.01.11 CS43198: energy per state

> A3.01.11 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how much does the DAC cost the battery in each state, and what can software change?
**Answer:** playing (quiescent) 26.1 mW at its 1.8 V rails (VA 7.84, VCP 3.81, VD 2.79 mA, VP 28 µA; TA 25 °C, VP 3.6 V, 44.1 kHz, no
signal, 600 Ω / 1 nF, external MCLK) = **8.07 mA at the battery through a buck … 14.5 mA through an LDO**, i.e. 7-14 % of the
≈ 105-122 mA playback current; standby (RCO, detect on) 0.58 mW; off 11 µW as tabled (the row's own numbers give 21.6 µW), and only if
VA, VD, VL and VCP are really removed. Paused, stock keeps it fully on. Powering the output stage down after a pause, and the whole chip
after minutes, is one of the largest levers after the screen; energy alone would power it down within milliseconds, so the hold time is a
latency choice. While Bluetooth plays, the DAC must stay on: it is the module's source.
**Status:** figures SETTLED (data sheet Table 3-17); the battery conversion WORKING (regulator type unknown); Bluetooth SETTLED C-28.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030111-1 | Playback quiescent (external MCLK 22.5792 MHz, I2S, stereo AOUT, 600 Ω / 1 nF load, no signal, PDN_XTAL = 1): iVCP 3808 µA, iVA 7835 µA, iVD 2786 µA, iVL 0, iVP 28 µA; total 26,074 µW. This page is the one home of the 26.1 mW figure | [V DS1156F2 Table 3-17 p. 21 row 3A, note 3] | `DS:CS43198` |
| F.030111-2 | Standby (HP detect enabled, RESET high, PDN_XTAL = 1, RCO as MCLK, clock/data lines low): iVD 256 µA, iVP 32 µA; total 576 µW | [V DS1156F2 Table 3-17 p. 21 row 2, note 2] | `DS:CS43198` |
| F.030111-3 | Off (clock/data low, RESET low, VA = VD = VL = VCP = 0 V, VP = 3.6 V): iVP 6 µA; total given as 11 µW (6 µA × 3.6 V would be 21.6 µW: the row is inconsistent, [A3.01.09 CS43198: errata and known behaviour (DRE, NOS pop, reserved codes)](09-errata.md) F.030109-13) | [V DS1156F2 Table 3-17 p. 21 row 1, note 1; D for the product] | `DS:CS43198` |
| F.030111-4 | Test conditions: VA = VCP = VD = VL = 1.8 V, VP = 3.6 V, TA = +25 °C, 44.1 kHz mode, MCLK_INT = 1, `+1dB_EN` = 1, control port inactive; measured values exclude current delivered to external loads | [V DS1156F2 Table 3-17 p. 21 (header)] | `DS:CS43198` |
| F.030111-5 | Signal adds load current through VCP (the charge pump feeds the output stage); on the AP30 AOUT drives the amplifier's input, not headphones, so the load current is small | [V DS1156F2 Table 3-17 header (loads excluded); D for the board] | `DS:CS43198` |
| F.030111-6 | At the battery: 14.4-14.5 mA if the 1.8 V rail is an LDO from VSYS; 8.07 mA through a buck at 85 % from 3.8 V | [D (D1)] | `DS:CS43198` |
| F.030111-7 | Stock keeps the DAC powered while the player task lives, also when paused; it powers down only on music-task exit | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030111-8 | The quiescent figure is with PDN_XTAL = 1 (external MCLK); on the AP30 the crystal driver runs (bias 0x02 = 15 µA), adding a small, untabled amount | [V DS1156F2 Table 3-17 note 3; V stock V1.7.8; D] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030111-9 | No current measurement of the AP30's DAC exists; the playback total of 105-122 mA comes from reviewers' runtimes | [U for the DAC's share; S for the total] | `NOTES:research` |
| F.030111-10 | The power-down wait draws no more than staying on (the DAC ramps at its playing current), and the extra work is ≈ 10-40 I2C accesses (2-8 ms of core A); against 8-15 mA saved at the battery the energy break-even is a few milliseconds | [D (D3)] | `NOTES:research` |
| F.A30111-1 | Today the DAC stays powered while the player plays or is paused; its supply goes off at power-off, after a failed stop and on a core restart. The Bluetooth service touches neither the DAC nor the amplifier | [V munix@8e4d7b4:services/player/player.c (`dac_cut` callers); services/bt/bt.c] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. Battery current.** 26.07 mW / (3.8 V × 0.85) = 8.07 mA (buck); with an LDO the battery supplies the rail current: 14.43 mA + 28 µA ≈
14.5 mA [D]. Against 105-122 mA total: 7-14 % [D]. Conditions: 25 °C, 1.8 V rails, no signal; the regulator type comes from T.03.035-C (rail
mapping). The crystal driver (F.030111-8) and the signal's load current (F.030111-5) add a little on top.

**D2. Which state when.** Output stage off (PDN_HP, standby-like, ~0.6 mW) keeps the registers and costs 12 ms to resume; supply off
(11-22 µW, if the rails really go) costs a full set-up (~27 ms DAC-side, [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) D4). Both beat staying on after a
break-even of milliseconds (F.030111-10), so the choice is latency and pop risk [D].

**D3. The break-even.** Going down takes the PDN_HP → PDN_DONE wait (87-95 ms at every rate from −40 dB, 107 ms from −20 dB,
≈ 3 ms after a stepped fade; a first run's 272.5 ms at 176.4 kHz was the I2S clock at twice the rate, the divider error of munix@8e4d7b4, fixed in munix@f475d31, corrected 86.9 ms: [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) F.A30104-4). During that wait the DAC draws what it would
draw anyway, so it is latency, not extra energy. The extra energy is the control traffic: ≈ 10 accesses down, ≈ 40 up (with a full set-up)
at ≈ 0.2 ms each = 2-8 ms of core A awake [D]; at ~30 mW for core A that is ≈ 0.1-0.25 mJ, repaid by 8-15 mA × 3.87 V = 31-58 mW of DAC
saving in ≈ 2-8 ms [D]. The amplifier's own share is in [A3.02.04 RT6863: idle power, and when the amplifier may be off](../02-rt6863-amplifier/04-idle-power.md).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030111-1 | Powering the output stage down follows the data sheet's order ([A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) R.030104-2), and a supply cut needs a full set-up after it. When, after a pause, to power down is a choice (choice: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier) | D2, D3, F.030111-7 | 0 · ≈ 50 B code · 12 ms (output) or ≈ 27 ms (supply) per resume · saves 8-15 mA while off | 8-15 mAh wasted per paused hour | WORKING |
| R.030111-2 | DAC unpowered in USB DAC mode (it is out of the path) | F.030101-13 ([A3.01.01 CS43198 DAC: identity and role on the board](01-identity-and-role.md)); [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](../03-alc5686-usb-audio/01-identity-and-role.md) | 0 · 0 · one full set-up when leaving the mode · saves 8-15 mA | 8-15 mA | WORKING |
| R.030111-3 | DAC **powered and playing** in Bluetooth mode: the module samples the analog output, so there is no energy lever on the DAC while Bluetooth plays; silencing the wired output there cannot use GPIO1_4 (no mute on that path, [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md)). The level sent to the module is a policy (D1.00.03 Bluetooth level policy: the level the module hears, when it may rise, where the listener's volume acts) | F.030101-14 ([A3.01.01 CS43198 DAC: identity and role on the board](01-identity-and-role.md)) | 0 · 0 · 0 · 8-15 mA for the whole Bluetooth session | no Bluetooth sound | SETTLED C-28 |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030111-1 | Very short pauses (< hold time) | stay on (resume in < 50 ms) | T.03.022-B |
| E.A30111-1 | Pause at 176.4 kHz | with the I2S clock right the power-down wait is 86.9 ms, as at the other rates (F.A30104-4); a resume inside any power-down wait must wait for PDN_DONE or cut the supply | T.03.103-W: answered (REC:T22 second run) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030111-1 | Output stage off after the hold time | ≈ 25.5 mW at the rails → 7.5-14 mA at the battery | 0 · ≈ 50 B code · 12 ms resume + the pop-free sequence · saves the figure in "gain" | high | [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier |
| O.030111-2 | Supply off after minutes | a further ~0.56 mW | 0 · ≈ 20 B code · ~27 ms full set-up on resume · saves ≈ 0.15-0.3 mA | high | R.030104-2 | C4.02.09 Analog hold |
| O.030111-3 | Keep Class H adaptive (stock 0x1E) | rail power saved at normal listening levels (most music < −11 dBFS RMS) | 0 · 0 · 0 · saves rail power | high | none | C7.06.05 The DAC's automatic behaviours, set deliberately |
| O.030111-4 | Low gain (OUT_FS 0x20) for sensitive IEMs | lower noise at the jack, less time on the high Class H rail | 0 · 0 · the PDN_HP sequence per change · a small rail saving | medium | R.030103-5 | C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 |

## 7. Corruption modes
None: energy states hold no data; a wrong state costs current, not integrity.

## 8. Protection and security
K3 can keep the DAC on (drain) or off (silence) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); neither is lasting harm, and nothing persists. No defence beyond one owner.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Real battery cost of each pause power-down step (F.030111-9) | T.03.022-B | a clear drop at the DAC step (7-15 mA) and another at the amplifier step | < 1 mA everywhere | R.030111-1 priority |
| 1.8 V rail regulator type (LDO or buck) | T.03.035-C | a buck or an LDO found on the rail | — | D1 conversion |
| Does GPIO2_2 remove VA, VD, VL and VCP (the off row's condition)? | T.03.002-C | the rails go with it | only RESET: the off figure does not apply | F.030111-3 use |

## 10. Cross-links
- [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) — the sequences whose cost and timing are priced here.
- [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../../physics/01-cmos-and-logic/01-switching-energy.md) — the physics of the current.
- A4.01.02 Per-chip power: what each part draws in each state — the device's energy figures per chip.
- C4.02.09 Analog hold — the lever as a run-time decision.
- C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — when the output goes down.
- [A3.02.04 RT6863: idle power, and when the amplifier may be off](../02-rt6863-amplifier/04-idle-power.md) — the amplifier's share.
- [A3.04.09 Bluetooth module: energy by state](../04-ac6956c-bluetooth/09-energy.md) — the module's share while Bluetooth plays.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
