# A3.09.01 ALPS wheel: mechanics and states

> A3.09.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the volume wheel electrically and mechanically: pins, detents, states, rest positions, and what it costs at rest?
**Answer:** an ALPS incremental encoder (SW1, frame `6M1`) with two rotation contacts: phase A = GPIO2_0 (ball B5), phase B = GPIO2_9 (ball C5),
both on the always-on GPIO2 bank and read with the SoC's pull-ups disabled (they read clean, so pull-ups exist outside the SoC). 12 detents
per revolution, endless; one detent toggles each phase once (2 states of a ×4 decoder), so a revolution is 6 Gray cycles = 24 states; rests are
mostly A = B (00 or 11), alternating from detent to detent. At a 00 rest both contacts are closed and current flows through both pull-ups
(0.1-0.7 mA estimated). The same part's push switch is the Power key (A3.11.01). A GPIO2 edge can wake the chip from its sleep mode.
**Status:** detents and states measured (SETTLED); pull-up location, value and rest current open.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030901-1 | Part: ALPS rotary encoder, frame `6M1`, body `ALPS`, in a board-edge notch; side A: 3 soldered terminals on the frame-left edge next to pads `P`/`M`; side B: 4 slotted plated pads (MP1..MP4) | [M photo] | `BOARD:recon` |
| F.030901-2 | Phase A = GPIO2_0 (GPIO2_A0, ball B5), phase B = GPIO2_9 (GPIO2_B1, ball C5); inputs; the pads' own pulls are "up" but are disabled; the lines read clean, so pull-ups exist outside the SoC (external or in the module) | [V DS:RKNANOD-1.8 Table 2-2 pp. 20-21 (B5, C5: pull up); V munix@8e4d7b4:boards/ap30/base/board.c board_early_init (pulls off); M REC:M5 2026-11-29 R1] | `DS:RKNANOD-1.8` · `CODE:munix@8e4d7b4` · `REC:M5` |
| F.030901-3 | 12 detents per revolution, endless rotation (pen mark, slow and fast: 12 both); an earlier count of 15 by feel was wrong | [M REC:T12 2026-12-21 R1] | `REC:T12` |
| F.030901-4 | One detent moves each phase once (2 steps of a ×4 decoder) | [M REC:M5 2026-11-29 R1] | `REC:M5` |
| F.030901-5 | Rest positions mostly A = B (00 or 11), alternating from detent to detent | [M REC:M5 2026-11-29; D § 3.2] | `REC:M5` |
| F.030901-6 | GPIO2 is in the always-on PD_PMU domain; the PMU's only wake sources from the low-power mode are GPIO2 and the GPIO2 interrupt; a wake event must last at least 200 µs | [V TRM:RKNANOD-1.0 § 5.2.1 p. 102, § 5.3.3 p. 103, § 5.5.2 p. 112] | `TRM:RKNANOD-1.0` |
| F.030901-7 | GPIO interrupts: active-high / active-low level or rising / falling edge, one type per pin, no both-edges type; edge interrupts are synchronised to pclk; the optional debounce (2 pclk periods) exists on port A only (GPIO2_0 has it, GPIO2_9 on port B does not) | [V TRM:RKNANOD-1.0 § 19.4.1 pp. 324-325] | `TRM:RKNANOD-1.0` |
| F.030901-8 | Volume 0..100; stock: one step per detent, 100 steps = 8.3 revolutions, the level goes to the DAC's volume register (0.5 dB steps); MUNIX: a detent is a step, two when turned fast (< 100 ms apart) up to the volume limit, 0.5 dB steps from level 41 to the limit, 1 dB above | [V stock V1.7.8; V munix@8e4d7b4:services/player/include/munix/player_vol.h lines 4-6, services/player/player.c:1387] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030901-9 | Direction: "volume up" counts negative on the ×4 position (A = low bit), so the board's up sign is −1; stock analysis had left it untested | [M REC:M5 2026-11-29; V munix@8e4d7b4:boards/ap30/board.toml (wheel_up_sign = -1)] | `REC:M5` · `CODE:munix@8e4d7b4` |
| F.030901-10 | Stock: TIMER0 every 200 µs (5 kHz) + the 10 ms tick; ×2 rule on A; backlog clamped to one step (a fast spin loses steps); wheel ignored 3 s after boot | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030901-11 | Pull-up current at a 00 rest: I = 2 × V_pu / R_pu (e.g. 0.66 mA at 3.3 V / 10 kΩ); R_pu unknown; half the rest positions are 00 | [D; U R_pu] (T.03.238-C, T.03.237-B) | `NOTES:research` |
| F.030901-12 | If the SoC's own pull-ups were used: 53-100 µA per closed contact (3.3 V over Rpu 33-62 kΩ) | [V DS:RKNANOD-1.8 Table 3-3 p. 36 (Rpu 33 / 41 / 62 kΩ at 3.3 V) fact; D current] | `DS:RKNANOD-1.8` |
| F.030901-13 | The wheel's metal knob (side B) is an ESD entry point | [D] | `NOTES:research` |

## 3. Derivation
**3.1 States per revolution.** 12 detents × 2 states = 24 states; a Gray cycle has 4 states → 6 cycles per revolution [D]. At angular speed ω (rev/s)
the state rate is 24 ω; for ideal quadrature the A-to-B edge spacing is Δ(ω) = 1 / (24 ω): 8.3 ms at 5 rev/s, 2.1 ms at 20 rev/s [D]. Real encoders
place edges unevenly around a detent [S]; Δ_min is [U] (T.03.234-W).

**3.2 Detent alignment.** Because a detent is exactly 2 states, the two rest positions of a detent pair are the Gray states 00 and 11 (or the reverse),
which is why rests alternate [D]. An invalid double change (which skips 2 states) therefore costs exactly one whole detent and keeps the alignment
(corollary in C8.05.01).

**3.3 Rest current.** At a 00 rest both contacts connect their phase line to ground through the pull-ups: I = 2 V_pu / R_pu; at 11 none flows [D]. With
R_pu = 10 kΩ at 3.3 V: 0.66 mA at half the rests → ~0.3 % of the playback current on average [D; U R_pu]. The kernel cannot switch external
pull-ups; if they sit on a switchable rail it could [U]. Condition: contacts closed to ground at 00 (the common wiring; the polarity is not traced).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030901-1 | GPIO2_0 and GPIO2_9 stay inputs at every boot step and in every scrub; their pad pulls stay off while external pull-ups exist | F.030901-2 | 0 · ~8 B [E] · 2 GRF stores at start · saves 53-100 µA per closed contact against a doubled pull | a pull fight with the external pull-ups; a driven phase line shorts a closed contact | SETTLED (forced by F.030901-2) |
| R.030901-2 | A decoder counts a detent per 2 ×4 states; the direction sign comes from the board description (−1 here) | F.030901-4, F.030901-9 | 0 · 0 · 0 · 0 | half or double counts; reversed volume | SETTLED (forced by F.030901-4) |
| R.030901-3 | The first sample after start is the reference state; correctness needs no blind period after boot (stock's 3 s is not forced) | § 3.2 | 1 B · ~4 B [E] · 1 read · 0 | lost turns for 3 s after boot (stock) | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030901-1 | Wheel resting at 00 during long standby | the rest current flows; nothing to do unless the pull-ups are switchable | T.03.237-B |
| E.030901-2 | Turning during boot | the first sample sets the reference; earlier steps are lost (harmless) | none |
| E.030901-3 | Wheel turned in the chip's sleep mode | a GPIO2 edge held ≥ 200 µs wakes the chip; bounce slivers shorter than that may not | none |
| E.030901-4 | Floating phase (pull-up open, solder crack) | a high INVALID rate with no motion: the wheel is treated as faulty (the response is C8.05.03's, C-54: the whole line is masked) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030901-1 | If the pull-ups are on a switchable rail: switch them off in deep standby and wake by PLAYON only | ≤ 0.66 mA at a 00 rest [D; U] | 0 · ~20 B [E] · 2 stores per standby · the wheel cannot wake the chip then | low | T.03.238-C, T.03.237-B | C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030901-1 | Volume level | contact wear, ESD glitches → spurious counts | INVALID counter; plausibility clamp (C8.05.03 Detents and plausibility: hysteresis, signed sums, a clamp above any human spin, and the faulty wheel) | ignore | C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count |

## 8. Protection and security
The wheel is the volume control, hence a hearing-safety input: only the input service turns wheel states into steps, apps cannot inject steps, and the
volume service clamps the rate (C8.05.05 Volume safety at the wheel: three independent bounds between a fault and the ear,
C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit). Code that can write GPIO2's direction or the wheel's pad pulls
(attacker class K3) can fake or hide turns; nothing persists (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Physically anyone holding the player can turn it: that is its purpose. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Pull-up rest current | T.03.237-B | battery current difference 00 vs 11 rest: 0.1-0.7 mA | none (pull-ups off at rest or very weak) | O.030901-1, F.030901-11 |
| Where the pull-ups are and their value | T.03.238-C | resistance from each phase pad to the 3.3 V net: 10-100 kΩ external | pull-ups inside the module only | O.030901-1, F.030901-11 |
| Δ_min and bounce vs speed | T.03.234-W | see A3.09.02 | see A3.09.02 | C8.05.02 |

## 10. Cross-links
- [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](../../physics/07-electromechanics-and-perception/02-quadrature-encoders.md) — the decoder lemmas used in § 3.2.
- [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md) — the interrupt types and the wake source.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — balls, domain and pulls of GPIO2_0 and GPIO2_9.
- [A3.09.02 ALPS wheel: contact bounce](02-bounce.md) — how the contacts bounce and what sampling that needs.
- [A3.09.03 ALPS wheel: pressing while turning](03-push-switch-interaction.md) — the push switch and its mechanical coupling.
- [A3.11.01 Power key and the power latch](../11-power-key-and-latch/01-latch-circuit.md) — the push switch is PLAYON.
- C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count — the decoder and its proofs.
- C8.05.03 Detents and plausibility: hysteresis, signed sums, a clamp above any human spin, and the faulty wheel — detent counting and the faulty-wheel response.
- C8.05.05 Volume safety at the wheel: three independent bounds between a fault and the ear — rate limits on volume changes.
- C1.01.30 Volume wheel (ALPS encoder, rotation) — the wheel driver contract.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `REC:T12` | device record T12 "input wake-ups", run 2026-12-21 (public) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
