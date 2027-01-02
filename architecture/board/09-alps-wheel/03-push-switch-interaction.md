# A3.09.03 ALPS wheel: pressing while turning

> A3.09.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** the wheel is also the Power key (its press is PLAYON): what do press and rotation do to each other?
**Answer:** the press switch is electrically separate (GPIO2_5) from the rotation contacts (GPIO2_0 / GPIO2_9) but mechanically coupled: pressing
applies a force that can rotate the wheel by part of a detent, and a turn while held is possible. A movement of < 2 states is absorbed by the
decoder's detent hysteresis; a press that moves 2 states counts a detent. So detents from the press edge until 100 ms after the release are
dropped (C-55; an edge-only window of ±100 ms let a turn while held through on the device). How long the press transient lasts is open.
**Status:** WORKING (C-55; T.03.236-W measures the press-induced rotation).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030903-1 | The wheel press is PLAYON (GPIO2_5): 3 short presses and a 3.57 s hold logged; pressing anywhere else on the case changes nothing | [M REC:M5 2026-11-29 R1] | `REC:M5` |
| F.030903-2 | Pressing the wheel applies a force that can rotate it by part of a detent (accidental volume changes on a press) | [S public user reports] | `NOTES:research` |
| F.030903-3 | A window of 100 ms around each press edge alone let a turn made while the wheel was held reach the volume; the fix drops detents while PLAYON reads high and for 100 ms after it goes low (the fix image was checked in the emulator, not yet on the device in that run) | [M REC:M5b 2026-11-29 R1 (finding); V munix@8e4d7b4:services/input/input.c lines 340-343, input.h:52 (wheel_mask_ms 100)] | `REC:M5b` · `CODE:munix@8e4d7b4` |
| F.030903-4 | The mask must cover the press's mechanical transient: likely 50-200 ms after the release edge | [U] (T.03.236-W) | `NOTES:research` |
| F.030903-5 | Rotation and press contacts are separate signals: a chord Power + turn is electrically possible (Power + a ladder key too: the player uses Power + B) | [D from F.030903-1 and A3.09.01 F.030901-2; V munix@8e4d7b4:products/ap30-player/main.c:1250] | `CODE:munix@8e4d7b4` |
| F.030903-6 | Side A of SW1: 3 soldered terminals on the frame-left edge next to `P`/`M` pads (presumed push-switch terminals) | [M photo; S role presumed] | `BOARD:recon` |
| F.030903-7 | PLAYON is read on the input task's tick: every 1 ms while anything is pressed or within 200 ms of it, every 10 ms at rest (low-wake mode, on by default) | [V munix@8e4d7b4:services/input/input.c lines 395-413] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 What the hysteresis already absorbs.** Detents are counted when |p − d| ≥ 2 states; a jiggle of amplitude 1 never counts (Lemma 3, C8.05.01) [D].
So only presses that move the wheel ≥ 2 states need the mask.
**3.2 Why the mask covers the whole hold.** An edge-only window (± W around each edge) misses a turn made while the wheel is held, which the device
showed (F.030903-3); a pre-edge part would need every detent held back W before delivery, adding W to the wheel-to-sound latency, or undone after the
fact [D]. Covering press edge → release + 100 ms has neither cost [D].
**3.3 Cost of the mask.** A deliberate turn while Power is held, or within 100 ms of its release, is lost: rare by design; at normal speeds ≤ 1-2
detents in 0.1 s [D]. The mask starts at the first PLAYON sample that reads high: up to one input tick (10 ms at rest, F.030903-7) after the press edge,
so rotation in those first milliseconds is not masked [D]; the hysteresis of § 3.1 covers it unless the press moves 2 states within one tick.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030903-1 | Because a press can rotate the wheel, software that turns detents into volume must drop detents caused by a press; the mask's shape is C8.05.04's choice (working: from the press edge to 100 ms after release) | F.030903-2, F.030903-3, § 3.1-3.2 | 4 B [E] (mask end time) · ~20 B [E] · one compare per counted detent · 0 | volume changes when the user only meant to press | WORKING (C-55) |
| R.030903-2 | Press and rotation are separate signals, so "press + turn" is electrically a chord; under the mask such turns never reach the volume, and any use of them as a gesture is a choice for C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist | F.030903-5 | 0 · 0 · 0 · 0 | a gesture that also changes the volume | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030903-1 | A press that rotates the wheel 2 states later than 100 ms after the release | counted as a detent; if common, the after-release part grows | T.03.236-W |
| E.030903-2 | Held press in a pocket while the wheel is rubbed | all detents masked for the whole hold; the PLAYON rules of A3.11.02 dominate | none |
| E.030903-3 | PLAYON reads high by itself after USB power arrives (~0.2 s, A3.11.03) | the ghost also masks the wheel for ~0.3 s (harmless) | none |
| E.030903-4 | Press at rest (10 ms tick) with an immediate 2-state rotation | may count one detent before the mask starts (§ 3.3) | T.03.236-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030903-1 | Distinguish "wheel press" from "press with rotation" (masked detents counted per press) | fewer accidental volume changes; data for the window | 4 B · ~30 B [E] · 0 · 0 | medium | T.03.236-W | C8.05.04 The PLAYON mask: wheel detents discarded from a counted press until 100 ms after its release |
| O.030903-2 | A GPIO2_5 edge interrupt starts the mask at the press edge instead of the next tick | closes the ≤ 10 ms gap of § 3.3 | 0 · ~40 B [E] · one interrupt per press · 0 | medium | none | C8.04.04 The wake path: one wake per burst, the waking press consumed, Power pressed during power-off |

## 7. Corruption modes
None: the interaction causes at worst one extra or one lost detent, bounded by the mask and the plausibility clamp
(C8.05.03 Detents and plausibility: hysteresis, signed sums, a clamp above any human spin, and the faulty wheel); nothing is stored.

## 8. Protection and security
Hearing safety: an accidental "up" detent on a press is one volume step (0.5 dB, or 1 dB above the limit); the start cap and the rate limiter bound any
accumulation (C8.05.05 Volume safety at the wheel: three independent bounds between a fault and the ear). Nothing persists. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Rotation caused by a press | T.03.236-W | 50 presses with the ×4 position logged ±300 ms: ≤ 1 state in most, 2 in a few, all within 150 ms of an edge | movements later than 300 ms after the release | R.030903-1, F.030903-4 |

## 10. Cross-links
- [A3.09.01 ALPS wheel: mechanics and states](01-mechanics-and-states.md) — the decoder states and hysteresis.
- [A3.09.02 ALPS wheel: contact bounce](02-bounce.md) — the sampling the mask acts on.
- [A3.11.01 Power key and the power latch](../11-power-key-and-latch/01-latch-circuit.md) — the PLAYON circuit.
- [A3.11.03 PLAYON rising by itself after VBUS](../11-power-key-and-latch/03-playon-after-vbus.md) — the ghost press that also opens the mask.
- C8.05.04 The PLAYON mask: wheel detents discarded from a counted press until 100 ms after its release — the mask as designed.
- C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist — power-key debounce and chords.
- R1.01.55 C-55 Shape of the wheel mask around a PLAYON press — the mask's working position.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `REC:M5b` | device record M5b "input service, power-off and charge screen", run 2026-11-29 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
