# A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem

> A1.07.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a mechanical incremental encoder encode motion, when does a sampled decoder count exactly, and what does that force on
sampling rate, interrupts and the volume path?
**Answer.** Two phases run through the Gray sequence 00 → 01 → 11 → 10 in one direction and backwards in the other, so one sample decides
direction and bounce on one phase toggles between two adjacent states. Three lemmas give exactness: (1) single-phase bounce telescopes to the
net Gray distance; (2) a table decoder that maps double changes to 0 never counts against the motion, each invalid sample loses at most one
detent, and detents stay aligned because the AP30 wheel has **exactly 2 states per detent** (12 detents, 24 states per revolution); (3)
counting a detent at |p − d| ≥ 2 ignores jiggles. **Theorem:** a sampled decoder sees no invalid transition if T_s < Δ_min − t_b (Δ_min = the
smallest edge-to-edge time between phases, t_b = the longest bounce): above ~1-2 kHz the bounce, not the rate, sets the speed limit. Edge
interrupts alone race bounce; sampling bursts started by an edge cost nothing at rest. Because a detent changes the volume by 0.5-2 dB (2
levels on a fast turn below the default limit, so 2 dB below level 41), any plausibility clamp must be stated in dB.
**Status:** lemmas [D]; instance [M] (10 kHz, no invalid sample, no lost step); sampling parameters WORKING (C-53, T.03.234-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010702-1 | Wheel phases A = GPIO2_0 (ball B5), B = GPIO2_9 (ball C5), PMU domain, read with the SoC pulls disabled and still clean: the pull-ups are external (or in the module). (home: [A3.09.01 ALPS wheel: mechanics and states](../../board/09-alps-wheel/01-mechanics-and-states.md)) | [V stock V1.8.3 pin use] / [M REC:M5 2026-11-29] / [D] | stock firmware; REC:M5 |
| F.010702-2 | 12 detents per revolution, endless; one detent moves each phase once (2 states of a × 4 decoder); rest positions mostly A = B (00 or 11), alternating detent to detent. | [M REC:T12 (pen mark, slow and fast), REC:M5] | REC:T12 2026-12-21; REC:M5 |
| F.010702-3 | Bounce: up to 7 extra edges per detent on A (39 on B once), edges as close as 2 µs; raw edge interrupts count 3-5× the sampled edges; very slow turns produce bursts 0.1-0.3 s apart. (home: [A3.09.02 ALPS wheel: contact bounce](../../board/09-alps-wheel/02-bounce.md)) | [M REC:M5, one unit, room temperature] | REC:M5 |
| F.010702-4 | A 10 kHz sampled × 4 decoder lost no step, also in fast spins; invalid samples (both phases changed between samples) = 0. | [M REC:M5, REC:T12] | REC:M5; REC:T12 |
| F.010702-5 | Stock: TIMER0 every 200 µs (5 kHz) + the 10 ms tick; a × 2 rule on A; the backlog clamped to one step (a fast spin loses steps); wheel ignored for 3 s after boot. | [V stock V1.8.3 code] | stock firmware (analysed) |
| F.010702-6 | munix@8e4d7b4: × 4 table decoder at INPUT_WHEEL_HZ = 10,000; a detent counted when the × 4 position has moved BOARD_WHEEL_STEPS_PER_DETENT = 2 from the last counted one; a GPIO2 edge starts sampling, 50 ms without a change stops it; sampler priority 0x20, above the kernel's BASEPRI 0x40, and its body never calls the kernel. | [V code] / [M REC:T12 R1] / [E] (10,000 samples/s → 0 at rest) | munix@8e4d7b4:services/input/input.c:11-12, :28-34, :65-66; services/input/include/munix/input.h:25 |
| F.010702-7 | GPIO interrupts: edge or level, one polarity per pin, no both-edges type; inputs synchronised to pclk; optional debounce of 2 pclk. GPIO2 is always-on and wakes the chip's sleep mode (pulses ≥ 200 µs). (home: [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md)) | [V] | RKNanoD TRM V1.0 §§ 19.3-19.4.1, § 5.5.2 |
| F.010702-8 | The volume is a level 0..100: 0 silent, levels 1-100 = −80 to −1 dB, in steps the DAC has exactly: **1 dB up to level 41 (−40 dB), 0.5 dB from 41 to 81 (−20 dB), 1 dB above 81**; the wheel stops at a user-set limit (default 81). One detent = one level step; detents less than 100 ms apart count twice while the level is below the default limit 81. | [V code] | munix@8e4d7b4:sdk/include/munix/svc_player.h:53-64; services/player/include/munix/player_vol.h:4-6, :15, :44-58 |
| F.010702-9 | Mechanical encoders of this class specify chatter in the low milliseconds at a rated speed; real encoders place phase edges unevenly around the detent. | [S] (typical encoder data; our part is not identified beyond its frame) | encoder datasheets of the class |
| F.010702-10 | Exception entry 12 cycles, tail-chain 6 cycles (Cortex-M3, zero-wait memory); return ≈ 10-12 cycles. | [V] / [S] (return) | Arm DDI 0337G § 5.5-5.6 |

## 3. Derivation

### 3.1 Model
Gray sequence 00 → 01 → 11 → 10 → 00 forward, reverse backwards. A full electrical cycle (4 states) = 2 detents: 6 cycles and **24 states per
revolution** [D from F.010702-2]. At ω rev/s the state rate is 24ω; for ideal quadrature Δ(ω) = 1/(24ω) between an A edge and the next B edge
(5 rev/s: 8.3 ms; 20 rev/s: 2.1 ms). Real Δ_min is smaller (uneven phase placement, F.010702-9) and [U]. Each edge is followed by a bounce
burst of length t_b.

### 3.2 Lemma 1: single-phase bounce cancels
*Claim.* If between two instants only one phase changes (any number of times), the × 4 table decoder's net count equals the Gray distance
between the first and last state (0 or ± 1). *Proof.* The state alternates between two adjacent Gray states S, S'; the table gives +1 for
S → S' and −1 for S' → S: the sum telescopes. ∎ [D] *Consequence:* bounce on one phase never accumulates error; raw edge counting (3-5× too
many) does.

### 3.3 Lemma 2: no wrong-direction count
*Claim.* The decoder never counts against the physical motion (beyond bounce that Lemma 1 cancels); an ambiguous sample loses steps, never
reverses them. *Proof.* Double changes (00 ↔ 11, 01 ↔ 10) map to 0. With θ the true Gray position and p the decoder's, valid single transitions
change both by the same ± 1, so p − θ is invariant; an invalid (double) transition changes θ by ± 2 and p by 0; hence |p − θ| ≤ 2·N_inv, and
every counted step's sign is that of a real adjacent transition. ∎ [D] *Corollary (detent alignment):* a detent is exactly 2 states and an
invalid transition skips exactly 2, so an invalid sample shifts p by one whole detent: boundaries stay aligned with rest positions; each invalid
sample loses at most one detent. (A 4-state-per-detent encoder would be misaligned by half a detent after one invalid sample.)

### 3.4 Lemma 3: detent hysteresis
*Claim.* Counting a detent only when |p − d| ≥ 2 (then d ← d ± 2) never counts a jiggle of amplitude 1 around a rest position, and counts a
full detent (p moves by 2) exactly once. *Proof.* A jiggle keeps |p − d| ≤ 1. ∎ [D]

### 3.5 Theorem: the sampling condition
*Claim.* No invalid transition is seen if T_s < Δ_min − t_b. *Proof.* An invalid sample needs both phases different from the previous sample.
After a clean edge on one phase at t1, its level is stable from t1 + t_b; the other phase's first edge comes at t1 + Δ_min; a sample in
[t1 + t_b, t1 + Δ_min) records the first phase settled and the second unchanged, and such a sample exists whenever T_s < Δ_min − t_b. ∎ [D]
*Speed limit:* ω_max = 1/(24·(t_b + T_s)) for ideal quadrature: t_b = 1 ms → T_s = 100 µs gives 38 rev/s, T_s = 1 ms gives 21 rev/s; t_b = 3 ms →
13 / 10 rev/s. So above ~1-2 kHz the bounce sets the limit. With Δ_min ≈ 2 ms (a 5 rev/s flick at a quarter to a half of the 8.3 ms average
for uneven phases) and t_b ≤ 1 ms, T_s < 1 ms and ≥ 1 kHz suffices; 5-10 kHz is a 5-10× margin [D]. *Breaks if:* very uneven phases
(Δ_min ≪ 1/(24ω)), long bounce (wear, cold), or a sampler stalled by higher-priority work (effective T_s longer than nominal). Rate with margin:
T_s ≤ (Δ_min − t_b)/4.

### 3.6 Interrupt strategies compared (cycle figures per clock)
- **Edge interrupts alone:** one polarity per pin (F.010702-7); re-arming the opposite polarity races bounce (the level returns before the
  re-arm: a missed edge desynchronises the decoder) [D]. Wrong.
- **Level trick:** arm each phase as a level interrupt on NOT(last read level): a change can never be missed, but each 2 µs bounce edge
  re-triggers it: ≈ 100 % of core A for t_b per edge, 24 bursts per revolution: at 5 rev/s and t_b = 1 ms, **12 % of core A** whatever its
  clock [D]. Storm-prone.
- **Continuous sampling:** 10 kHz × (entry/exit ≈ 24 cycles + body 20-60) ≈ 0.45-0.85 M cycles/s = 0.2-0.4 % of 200 MHz, 0.3-0.6 % of
  144 MHz, 0.9-1.8 % of 48 MHz, 1.3-2.4 % of 36 MHz [D]; and no sleep longer than 100 µs.
- **Hybrid (munix@8e4d7b4):** an edge on either phase only starts the sampler (and is masked); sampling stops after 50 ms without a change.
  Zero cost at rest [E]; correctness from the lemmas and the theorem (decoding is still sampled); start latency one sample period [D].

### 3.7 Rest current through the pull-ups
At a 00 rest position both contacts are closed: I = 2·V/R_pu continuously (e.g. 0.66 mA at 3.3 V / 10 kΩ) [D, R_pu U]; half the rest positions
are 00 [D]. Software cannot switch external pull-ups (unless on a switchable rail [U]); magnitude ≈ 0.3 % of playback current on average.

### 3.8 The volume path is a safety path
A detent moves the level by one step, and by two on a fast turn below level 81 (F.010702-8). The dB per detent therefore depends on where the
level is: 1 dB below 41 (2 dB on a fast turn: two 1 dB levels), 0.5 dB from 41 to 81 (1 dB on a fast turn), 1 dB above 81 (no double step)
[D]. A clamp of D_max detents per 100 ms bounds dB per 100 ms only if it is converted with the largest step, 2 dB: 10 detents give 5 dB per
100 ms in the 0.5 dB region counted slow, 10 dB there and above level 81 on a fast turn, and **20 dB below level 41 on a fast turn** (over a
6 dB per 100 ms bound) [D]. So a plausibility clamp must be stated **in dB per 100 ms** (≤ 6 dB → at most 3 fast detents below level 41, 6
from level 41 up; 3 if one detent count has to hold at every level), not in detents [D]. Lemma 2 makes the only *physical* failure mode "lost
steps", i.e. the safe direction; the clamp protects only against a corrupted counter.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010702-1 | Bounce makes raw edges over-count 3-5×, and Lemma 1 holds only for sampled states: the wheel must be decoded by sampling both phases with a Gray table (× 4); raw edges never count. The decoder: C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count. | § 3.2 | RAM ≈ 8 B · code ≈ 80 B (16-entry table + logic) [D] · cycles 20-60 per sample · battery 0 at rest (edge-started) | 3-5× counts | SETTLED (forced by F.010702-3, F.010702-4) |
| R.010702-2 | A double change cannot tell direction: it must count 0 (Lemma 2) and is the decoder's only health signal (an invalid-sample counter). | § 3.3 | RAM 4 B · code ≈ 10 B · cycles < 5 per invalid sample · battery 0 | wrong-direction steps; no health signal | SETTLED (forced by § 3.3) |
| R.010702-3 | This wheel has 2 states per detent, so a detent is counted at \|p − d\| ≥ 2 (Lemmas 2-3 keep boundaries aligned only for 2 states per detent). The value is a board constant: C8.05.03 Detents and plausibility: hysteresis, signed sums, a clamp above any human spin, and the faulty wheel. | § 3.3-3.4; F.010702-2 | RAM 4 B · code ≈ 20 B · cycles < 10 per detent · battery 0 | jiggle counts; misalignment | SETTLED (forced by F.010702-2) |
| R.010702-4 | The sampling period must satisfy T_s < Δ_min − t_b (theorem § 3.5), with Δ_min and t_b not yet measured; the rate and quiet time chosen (10 kHz, 50 ms stop, lowered by the 4× margin rule after measurement): C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it (C-53). | § 3.5-3.6 | RAM 4 B · code ≈ 60 B [D] · cycles 0.45-0.85 M/s while the wheel moves at 10 kHz (0.3-0.6 % of 144 MHz) · battery 0 at rest | lost steps (too slow) or wasted energy (always on) | WORKING (C-53) |
| R.010702-5 | A fast spin produces detents faster than a per-tick consumer takes them: only an accumulating counter keeps every detent (no backlog clamp); consumers take the signed sum. The consumer: C8.05.03 Detents and plausibility: hysteresis, signed sums, a clamp above any human spin, and the faulty wheel. | F.010702-5 | RAM 4 B · code 0 · cycles 0 · battery 0 | fast spins lose steps (stock) | WORKING |
| R.010702-6 | A corrupted counter can jump the volume by many steps, and the dB per detent varies 0.5-2 dB (2 levels on fast turns below level 81, so 2 dB below level 41): a plausibility clamp is only meaningful in dB per 100 ms (≤ 6 dB, i.e. 3 fast detents below level 41). The clamp: C8.05.05 Volume safety at the wheel: three independent bounds between a fault and the ear; hearing policy: D1.00.01 Start cap and wait for Play: the values, and what counts as a start. | § 3.8; F.010702-8 | RAM 4 B · code ≈ 40 B [D] · cycles < 20 per detent batch · battery 0 | a corrupted counter jumps the volume | WORKING |
| R.010702-7 | The first sample sets the reference, so no boot mask is needed to avoid phantom steps; a press of the wheel (its push switch) moves the phases slightly, so the line must be masked around a press (from the press edge to 100 ms after the release, C-55). The mask: C8.05.04 The PLAYON mask: wheel detents discarded from a counted press until 100 ms after its release. | § 3.2; F.010702-5 | RAM 4 B · code ≈ 30 B · cycles < 10 per sample · battery 0 | lost turns after boot (stock's 3 s); volume changed by pressing | WORKING |
| R.010702-8 | The theorem holds only at the *effective* T_s: the sampler must not be delayed by the kernel's critical sections (priority above BASEPRI, a body that never calls the kernel). The levels: C3.01.04 The kernel-unaware band: what may run above BASEPRI. | § 3.5 "breaks if" | RAM 0 · code 0 · cycles 0 · battery 0 | missed steps during long critical sections | WORKING |
| R.010702-9 | The wheel is the hearing-safety input: the level it can reach at start and the rule for turning above it are namix policy (start cap 81, wait for Play), the single choke point is the kernel's limit mechanism. Homes: D1.00.01 Start cap and wait for Play: the values, and what counts as a start, C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back. | § 3.8 | RAM 0 · code 0 here · cycles 0 · battery 0 | hearing harm | SETTLED (decided by the owner 2026-12-31: cap 81) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010702-1 | Turning during boot | the first sample sets the reference; earlier steps lost (harmless) | — |
| E.010702-2 | Turning with the screen off | per policy (volume in a pocket) or ignored; never wakes the screen unless the policy says | — |
| E.010702-3 | Turning while pressed | detents dropped from the press edge to 100 ms after the release (C-55) | T.03.236-W |
| E.010702-4 | Very slow turn (bursts 0.1-0.3 s apart) | Lemmas 1 + 3 count exactly one | — |
| E.010702-5 | USB DAC mode | the RKNanoD still reads the wheel; the ALC5686 owns audio (forwarding is C9.04.04 Keys and wheel in USB DAC mode: no level lever, so the amplifier waits for a key's question) | — |
| E.010702-6 | Sampler starved by a long critical section | effective T_s grows; the theorem may fail at fast spins | — |
| E.010702-7 | Counter overflow (int32, 24 states per revolution) | after 89 million revolutions: never | — |
| E.010702-8 | Encoder wear (bounce grows) | invalid-sample counter + adaptive rate | — |
| E.010702-9 | ESD into the metal knob | a single-phase glitch is cancelled (Lemma 1) or counted invalid (both phases) | — |
| E.A10702-10 | Fast turn above level 81 | each detent = 1 dB; a clamp in detents would let 10 dB per 100 ms through | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010702-1 | Lower f_s to 4 kHz if Δ_min ≥ 2 ms and t_b ≤ 1 ms | 2.5× less sampling cost while moving (0.27-0.51 M cycles/s saved) | RAM 0 · code 0 (a constant) · cycles −60 % while moving · battery small | C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it | PENDING T.03.234-W |
| O.010702-2 | Hybrid edge-started bursts | zero wheel cost at rest (10,000 samples/s → 0) | RAM 1 B · code ≈ 30 B (level arming) · cycles ≈ 15 per arm · battery: the idle wake-ups saved | C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it (munix@8e4d7b4 has it) | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010702-1 | volume (lost detents) | invalid samples (fast spin, long bounce, starved sampler) | invalid counter; sampler period jitter | raise f_s or priority; loss bounded by Lemma 2 | R.010702-4/8 |
| C.010702-2 | direction | impossible by Lemma 2 except a wiring sign error (board constant BOARD_WHEEL_UP_SIGN) | — | — | the board description |
| C.010702-3 | volume (jump) | counter corrupted by a stray write (no MPU) | value outside plausibility | clamp ≤ 6 dB per 100 ms | R.010702-6 |
| C.010702-4 | wheel input | a floating phase (cracked pull-up) | high invalid rate with no user and no PLAYON | disable the wheel after N invalid samples per second without motion; warn | — |

## 8. Protection and security

The wheel is the volume control, i.e. hearing safety. A hostile program must not inject wheel steps into the volume path nor raise the level
beyond the cap: steps come only from the input service and level requests from programs only through the limit mechanism (C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit).
Cost: none beyond R.010702-6.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Δ_min and t_b against speed | **T.03.234-W**: timestamped edges (1 µs) in slow, normal and fastest spins; then the sampler at 10, 4, 2, 1 kHz with invalid counts and detents against a pen-marked count; also burst decoding vs 10 kHz polling | t_b ≤ 1-2 ms, Δ_min ≥ 2 ms; 0 invalid down to 2-4 kHz; burst = polling counts | Δ_min < t_b + 100 µs; invalid samples at 10 kHz | R.010702-4, O.010702-1, C-53 |
| Accidental rotation on press | **T.03.236-W**: 50 presses, the × 4 position logged ± 300 ms around each PLAYON edge | ≤ 1 state mostly, 2 in a few, all within 150 ms | movement later than 300 ms | the mask length (C-55) |
| Pull-up value and rest current | **T.01.710-B**: battery current at a 00 vs 11 rest | 0.1-0.7 mA difference | none | § 3.7 |

## 10. Cross-links

- **Up:** [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](01-contact-bounce.md) — contact bounce and why decisions come from samples; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md) — pads, pulls and floating inputs; Gray code
  (textbook).
- **Down:** C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count — the Gray-table decoder; C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it — sampling rate and edge-started bursts; C8.05.03 Detents and plausibility: hysteresis, signed sums, a clamp above any human spin, and the faulty wheel — detents and
  plausibility; C8.05.05 Volume safety at the wheel: three independent bounds between a fault and the ear — the volume-safety clamp in dB; [A3.09.01 ALPS wheel: mechanics and states](../../board/09-alps-wheel/01-mechanics-and-states.md) — the wheel's mechanics and states; [A3.09.02 ALPS wheel: contact bounce](../../board/09-alps-wheel/02-bounce.md) — its measured
  bounce.
- **Sideways:** [A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](06-perception.md) — the wheel → sound latency; C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit — hearing harm and its defences; [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](../06-analog-and-audio-physics/05-spl-and-hearing.md) — what a dB per
  100 ms means for the ear.

## 11. Sources

- RKNanoD TRM V1.0 §§ 19.3-19.4.1, § 5.5.2; Arm DDI 0337G § 5.5-5.6; encoder datasheets of the class (chatter); munix@8e4d7b4
  services/input/input.c, services/input/include/munix/input.h, services/player/include/munix/player_vol.h, sdk/include/munix/svc_player.h;
  REC:M5, REC:T12.
