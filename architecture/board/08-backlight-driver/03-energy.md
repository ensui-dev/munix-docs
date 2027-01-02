# A3.08.03 Backlight: energy

> A3.08.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does the backlight cost, and how large is it next to the rest of the player?
**Answer:** **60-80 mA at full**, **29-39 mA at the default (level 70 = 48.4 % on)**, 16-21 mA at level 50, ~2 mA at the 2.5 % floor, against
~115 mA for playback. One second at the default costs ≈ 100-150 mJ, as much as 1,000-10,000 full-frame transfers; a minute 0.48-0.65 mAh of
1,200 mAh. A screen kept on at the default takes 20-25 % of the runtime. So lit time and brightness are the largest energy levers of the display
path; rendering and transfers are ≤ 5-10 % of screen-on energy.
**Status:** WORKING (peak current from a relative module; T.03.231-B measures).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030803-1 | Full: 60 mA typ, 80 mA max (4 LEDs, module total) | [S rel: ER-TFT020A1-4 module specification § 4.4 (no copy on file)] | `NOTES:hardware` |
| F.030803-2 | Earlier estimates: 49 % on-time (default 70) ~30-40 mA; 27 % (level 50) ~16-21 mA; 2.5 % ~2 mA; playback ~115 mA (the on-times are rounded; F.030803-3 has the exact ones) | [S project power notes; D] | `NOTES:research` |
| F.030803-3 | Level → on-time: 70 → 48.4 %, 60 → 36.3 %, 50 → 26.4 %, 1 → 2.5 % | [D from A3.08.02 F.030802-6 (munix@8e4d7b4 backlight.h)] | `CODE:munix@8e4d7b4` |
| F.030803-4 | 1 s of backlight at the default ≈ 96-148 mJ (29-39 mA × 3.3-3.8 V); per 16.7 ms frame period 1.6-2.5 mJ | [D] | `NOTES:research` |
| F.030803-5 | Efficiency: a resistor-limited string from 3.3 V wastes (3.3 − 3.0)/3.3 ≈ 9 %; a driver IC adds its own loss; PWM keeps LEDs at rated current (slightly lower efficacy than analogue dimming at low levels because of droop) | [D; S LED droop] | `NOTES:research` |
| F.030803-6 | LED wear: half brightness after ~20,000 h at 60 mA = 13.7 years at 4 h/day | [S rel: ER-TFT020A1-4 § 4.4; D years] | `NOTES:hardware` |
| F.030803-7 | The kernel controls duty and on/off only (no current setting, no light sensor known) | [D from A3.08.01 F.030801-3, F.030801-7] | `NOTES:research` |

## 3. Derivation
**3.1 Runtime share.** At the default: 29-39 mA on top of ~115 mA → I_bl / (115 + I_bl) = 20-25 % of the total; a screen left on cuts runtime by that
share [D]. Conditions: the relative's peak current, playback at ~115 mA, t_d ignored. An older figure of ~15 % came from a 20 mA default that the
code no longer has. Each minute at the default costs 0.48-0.65 mAh of 1,200 mAh; one hour 29-39 mAh [D].
**3.2 The screen's energy is lit time × brightness.** One second of default backlight ≈ 1,000-10,000 full-frame transfers (14-93 µJ each, from the
panel's energy page) [D]. Rendering savings matter only after the lit time and the level.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030803-1 | Display-energy work ranks lit time and brightness first, render and transfer savings second (the numbers of § 3 force the order) | § 3.2 | 0 · 0 · 0 · 0 | design effort where the energy is not | WORKING |
| R.030803-2 | Full brightness adds 60-80 mA to the peak load: below ~3.5 V it deepens the sag towards a brown-out; whether and how far the level is capped is policy (D6.00.05 Screen time and brightness: the largest energy choices the user sees) | A3.13.04 | 0 · ~20 B [E] · one compare per battery sample · −up to 40 mA near empty | deeper sag at the end of charge | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030803-1 | Backlight left on during a firmware hang | drains until the watchdog or the 8 s cut; the next start turns it off first | none |
| E.030803-2 | Charging with the screen on | the backlight's heat adds to the charger's ([A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md)) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030803-1 | Shorter default screen-on time; dim to 10 % after N s, off after M s | the largest single lever while the screen is used (~30 mA × seconds saved) | ~8 B RAM · ~100 B code [E] · one timer · −~30 mA while dimmed | high | policy | C4.02.10 Screen (mechanism), D6.00.05 (times) |
| O.030803-2 | Lower default level (the perceptual curve makes 50-60 look close to 70) | ~8-17 mA while lit | 0 · 0 · 0 · −8-17 mA | medium | policy | D6.00.05 screen time and brightness |
| O.030803-3 | Ambient-adaptive brightness | energy | no light sensor known on the board [U] (T.03.035-C board trace would show one) | — | a sensor | none yet |

## 7. Corruption modes
None: energy states damage nothing; LED wear is negligible (F.030803-6).

## 8. Protection and security
Battery drain by an app holding full brightness: timeouts always apply (kernel-owned policy,
C8.02.04 Kernel-owned backlight policy: programs cannot override it). Nothing persists. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Current per level | T.03.231-B | 100 costs 60-80 mA more than 1 | < 30 mA | § 3.1 |
| LED supply source (efficiency) | T.03.232-B | regulated rail (maximum brightness unchanged 4.1 vs 3.5 V) | lower at 3.5 V (cell) | F.030803-5 |
| A light sensor on the board | T.03.035-C | none | a sensor found | O.030803-3 |

## 10. Cross-links
- [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../../physics/07-electromechanics-and-perception/05-led-backlight-and-flicker.md) — why the current follows the duty.
- [A3.08.02 Backlight driver: from PWM setting to LED current and light](02-pwm-to-current.md) — the level table behind F.030803-3.
- [A3.07.08 JD9853 panel: energy](../07-jd9853-panel/08-energy.md) — the transfer energy used in § 3.2.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md) — the sag that R.030803-2 is about.
- A4.01.02 Per-chip power: what each part draws in each state — the backlight among the other consumers.
- C4.03.02 Screen on — the screen-on budget.
- C4.02.10 Screen — the screen lever (mechanism).
- D6.00.05 Screen time and brightness: the largest energy choices the user sees — the default level, timers and any cap.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
