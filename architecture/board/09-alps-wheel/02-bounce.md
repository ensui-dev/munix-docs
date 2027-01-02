# A3.09.02 ALPS wheel: contact bounce

> A3.09.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how do the wheel's contacts bounce, and what sampling does that physically require?
**Answer:** measured: up to 7 extra edges per detent on A (39 on B once), edges as close as 2 µs; raw edge interrupts count 3-5× the sampled edges; a
10 kHz sampled ×4 decoder lost no step, also in fast spins (INVALID = 0). The GPIO's hardware debounce (2 pclk ≈ 80 ns, port A only) is four orders of
magnitude too short. Bounce on one phase cancels in a Gray-table decoder; missing a step needs both phases to change between two samples, so the bound
is T_s < Δ_min − t_b (Δ_min = A-to-B edge spacing, t_b = longest burst). With t_b ≈ 1 ms and Δ_min ≈ 2 ms a 1 kHz sampler suffices; 4 kHz keeps a 4×
margin and 10 kHz more. The burst duration itself was never logged.
**Status:** WORKING (T.03.234-W measures t_b and Δ_min; the rate is C-53's).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030902-1 | Bounce: up to 7 extra edges per detent on A (39 on B once), edges as close as 2 µs | [M REC:M5 2026-11-29 R1] | `REC:M5` |
| F.030902-2 | Raw edge interrupts count 3-5× the sampled edges | [M REC:M5 2026-11-29 R1] | `REC:M5` |
| F.030902-3 | 10 kHz sampled ×4 decoder: no step lost, also in fast spins; INVALID (both phases changed between samples) = 0 | [M REC:M5 2026-11-29 R1; M REC:M5b 2026-11-29 R1; M REC:T12 2026-12-21 R1] | `REC:M5` · `REC:M5b` · `REC:T12` |
| F.030902-4 | Very slow turns: bounce bursts 0.1-0.3 s apart (slow turning starts one or two sampling runs per detent) | [M REC:M5 2026-11-29; M REC:T12 2026-12-21 R1 (41 edge interrupts = 41 runs)] | `REC:M5` · `REC:T12` |
| F.030902-5 | Total burst duration per edge cluster: not logged | [U] (T.03.234-W) | `NOTES:research` |
| F.030902-6 | Mechanical encoders of this class specify "chattering" in the low milliseconds at a rated speed (our part is not identified) | [S typical encoder data] | `NOTES:research` |
| F.030902-7 | GPIO hardware debounce: a pulse must span two rising edges of pclk to register (~40-80 ns at 25 MHz); it exists on port A only, so GPIO2_0 has it and GPIO2_9 does not | [V TRM:RKNANOD-1.0 § 19.4.1 p. 325] | `TRM:RKNANOD-1.0` |
| F.030902-8 | Bounce grows with wear (and in the cold) | [S contact physics] | `NOTES:research` |
| F.030902-9 | Stock samples at 5 kHz (+ the 10 ms tick); MUNIX samples at 10 kHz on SysTick only while moving: an edge interrupt on either phase (GPIO2, IRQ 36, polarity opposite to the resting level) starts it, 50 ms without a change stops it and re-arms the edges; the handler runs at priority 0x20, above the kernel's BASEPRI 0x40, and never calls the kernel | [V stock V1.7.8; V munix@8e4d7b4:services/input/input.c lines 28, 60-135, services/input/include/munix/input.h:25; M REC:T12 2026-12-21 R1] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `REC:T12` |

## 3. Derivation
**3.1 Single-phase bounce cancels (Lemma 1, proof in C8.05.01).** With one phase changing, the state alternates between two adjacent Gray states; the
table gives +1 and −1 alternately, so the sum telescopes to the net change (0 or ±1) [D]. Hence bounce, however many edges, never accumulates, and
raw edge counting (3-5× too many) is wrong.

**3.2 Sampling bound.** A sampled decoder sees an invalid (double) transition only if no sample falls between "first phase settled" (t1 + t_b) and
"second phase's first edge" (t1 + Δ_min); one exists whenever **T_s < Δ_min − t_b** [D]. Speed limit for ideal quadrature: ω_max = 1 / (24 (t_b +
T_s)). With t_b = 1 ms: T_s = 100 µs → 38 rev/s, T_s = 1 ms → 21 rev/s; with t_b = 3 ms: 13 / 10 rev/s [D]. Above ~1-2 kHz the limit is set by t_b,
not by the rate [D]. With t_state,min ≈ 2 ms and t_bounce,max ≈ 1 ms, T_s < 1 ms → ≥ 1 kHz suffices [D]. 4× margin: T_s ≤ (Δ_min − t_b)/4; with
Δ_min ≥ 2 ms and t_b ≤ 1 ms, 4 kHz is enough (2.5× cheaper than 10 kHz) [D]. Conditions: Δ_min and t_b at room temperature on a new part; both
worsen with wear and cold (F.030902-8), which is why the rate stays 10 kHz until measured.

**3.3 Why interrupts alone fail.** One polarity per pin (F.030901-7): re-arming the opposite polarity in the handler races a 2 µs bounce (an edge is
missed, the decoder desynchronises). The level trick (polarity = NOT(level)) never misses but re-triggers on every bounce edge: ~100 % of core A
for t_b per edge, 24 bursts per revolution: 12 % of core A at 5 rev/s with t_b = 1 ms, at any clock [D]. So the edge only starts a sampling burst.

**3.4 Cost of sampling while moving.** About 50-60 cycles per SysTick sample [E] → 0.5-0.6 Mcycles/s at 10 kHz: 0.3 % of core A at 200 MHz, 0.4 % at
144 MHz, 1.5 % at 36 MHz; zero at rest [D; label: core-A clock].

**3.5 A noisy or broken wheel.** Single-phase glitches cancel (§ 3.1); double ones count as INVALID. An INVALID rate far above the measured 0 with no
deliberate motion means a fault (floating phase, worn contact). Freezing only "volume up" would still let a noisy wheel lower the level at random and
leave the decoder's state unreliable; masking the whole line removes both [D; choice: C-54, C8.05.03].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030902-1 | Software that reads the wheel decodes by sampling both phases; raw edges are never counted | § 3.1, F.030902-2 | 16 B [E] decoder state · ~100 B [E] · § 3.4 · 0 at rest | 3-5× too many steps (volume jumps) | SETTLED (forced by F.030902-2) |
| R.030902-2 | The sampling period satisfies T_s ≤ (Δ_min − t_b)/4 with the measured worst case (the rate itself: C-53, C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it) | § 3.2 | § 3.4 · 0 at rest | lost detents at fast spins | WORKING (C-53) |
| R.030902-3 | The GPIO hardware debounce is not a wheel debounce (and does not exist on GPIO2_9); nothing relies on it | F.030902-7 | 0 · 0 · 0 · 0 | bounce passes through | SETTLED (forced by F.030902-7) |
| R.030902-4 | The sampler runs above every interrupt mask the kernel uses and never waits, so its period is not stretched by critical sections | § 3.2 | 0 · 0 · 0 · 0 | effective T_s grows; lost detents | WORKING (C-13) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030902-1 | Worn contacts: longer bursts | an INVALID trend → a shorter T_s or the faulty-wheel response (C-54) | none |
| E.030902-2 | Cold: longer bounce | as E.030902-1 | T.03.234-W |
| E.030902-3 | Sampler starved by a long critical section | R.030902-4 | none |
| E.030902-4 | A clock change while sampling | the sample period is retimed with the new core clock (input_set_core_hz) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030902-1 | 4 kHz (or a 2-5 kHz burst) instead of 10 kHz | 2.5× less sampling cost while moving (§ 3.4: 0.3-1.5 % of core A at 10 kHz) | 0 · 0 · −60 % of § 3.4 · µA while turning | medium | T.03.235-W | C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030902-1 | Step count (lost detents) | invalid samples (fast spin, long bounce, starved sampler) | INVALID counter | none needed: the loss is in the safe direction (never a jump) | R.030902-2 |

## 8. Protection and security
An ESD event on the knob produces one-sample glitches: single-phase glitches cancel (Lemma 1), double ones count as INVALID. A noisy encoder must never
change the volume by itself: above a set INVALID rate the wheel is judged faulty and its whole line is masked (C-54; the threshold and the offer of
volume by keys are C8.05.03 Detents and plausibility: hysteresis, signed sums, a clamp above any human spin, and the faulty wheel's).
Cost: one counter (4 B) and one compare per second.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Δ_min and t_b vs speed | T.03.234-W | 1 µs edge timestamps (level trick) through slow, normal, fastest spins: t_b ≤ 1-2 ms; Δ_min ≥ 2 ms | Δ_min < t_b + 100 µs (even 10 kHz may miss at top speed) | R.030902-2, F.030902-5 |
| Lowest safe rate | T.03.235-W | spins at 10 / 4 / 2 / 1 kHz vs a pen-marked count: 0 invalid down to 2-4 kHz | invalid at 10 kHz | O.030902-1 |
| Burst decoding equals polling | T.03.027-W | 12 per revolution, INVALID 0, idle CPU ≈ 0; logs the burst duration | lost steps | C8.05.02 |

## 10. Cross-links
- [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../../physics/07-electromechanics-and-perception/01-contact-bounce.md) — the bounce law behind § 3.
- [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](../../physics/07-electromechanics-and-perception/02-quadrature-encoders.md) — Lemma 1 and the sampling theorem.
- [A3.09.01 ALPS wheel: mechanics and states](01-mechanics-and-states.md) — pins, detents and states.
- [A3.09.03 ALPS wheel: pressing while turning](03-push-switch-interaction.md) — the press that moves the wheel.
- [A3.11.02 The eight-second power cut](../11-power-key-and-latch/02-eight-second-cut.md) — the power key's own timing.
- C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it — the chosen rate and burst logic.
- C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count — the decoder lemmas and proofs.
- C3.03.03 SysTick's role: wheel sampler while the wheel moves, profiling counter otherwise — who owns SysTick.
- R1.01.53 C-53 Wheel sampling burst: rate and quiet stop — rate and stop time.
- R1.01.54 C-54 What a faulty wheel loses: volume-up only, or the whole line — masking the whole line.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `REC:M5b` | device record M5b "input service, power-off and charge screen", run 2026-11-29 (public) |
| `REC:T12` | device record T12 "input wake-ups", run 2026-12-21 (public) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
