# A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound

> A1.07.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does the human side of the interface require — how bright is "twice as bright", how fast must a key press show and a wheel turn
be heard — and how much of that time is physics software cannot remove?
**Answer.** Perceived brightness follows a compressive power law (Stevens; CIE lightness L* ≈ cube root), so brightness levels must be spaced in
lightness, not in duty: a (t/1160)³ curve with t = 10·(L* + 16) puts half the perceived range (L* 59 of 18-100) at ≈ 27 % on-time. Responses under ≈ 100 ms feel instantaneous for discrete
actions. The key → photons chain is ≈ **31 ms best, ≈ 55 ms typical, ≈ 102 ms worst** (≈ 112 ms with scan-matched timing); two-thirds of the worst
case is physics: the ladder RC (≈ 10-17 ms), the invisible scan phase (0-16.7 ms) and the liquid-crystal response (10-30 ms). Wheel → sound is ≈ 1 ms
because volume acts in the DAC after the PCM ring; applied before the ring it would lag 43-186 ms. Wake from screen-off is ≈ 120-125 ms (the panel's
sleep rules) unless a grace period keeps the panel awake.
**Status:** thresholds [S]; chain [D] from [M]/[E]; end-to-end measurement open (T.09.019-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010706-1 | Responses under ≈ 100 ms are perceived as instantaneous for discrete actions. | [S] | R. B. Miller 1968; Card, Moran & Newell; Nielsen's 0.1 s limit |
| F.010706-2 | Perceived brightness is a compressive power function of luminance (Stevens); CIE L* (≈ cube root) approximates lightness; ≈ 1 L* unit is a just-noticeable difference. | [S] | S. S. Stevens (power law); CIE 1976 L*a*b* |
| F.010706-3 | munix@8e4d7b4 brightness: on-time = 1000 × (t/1160)³ per mille with t = (33,660 + 820·(p − 1)) / 99 for a level p = 1-100 % (integer arithmetic; t = 10·(L* + 16), the CIE lightness L* running from 18 at 1 % to 100 at 100 %) (25 at 1 %, 264 at 50 %, 1000 at 100 % [D from the code; its comment says 267]). (home: C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay) | [V code] | munix@8e4d7b4:boards/ap30/base/include/munix/backlight.h:15 |
| F.010706-4 | A ladder key is decided 20 ms after the code leaves released (20 / 25 / 30 ms best / typical / worst with 0-10 ms of rest polling); the physical floor is ≈ 10-17 ms ([A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](03-resistor-ladder-keypads.md) § 3.8). | [M REC:M5b] / [D] | REC:M5b |
| F.010706-5 | Event → app task: 6.5 µs median, 51 µs worst (display task wake, same mechanism), in the emulator at 200 MHz. | [E] | munix design review (event-path measurement) |
| F.010706-6 | Render at 200 MHz with the response cycle: a cursor row ≈ 0.5-3 ms; a full list page 8 ms; a song page with its cover 15 ms. At T-144 the cycle counts fall (no response cycle), so these times scale by at most 200/144 (cursor ≤ 0.7-4.2 ms, page ≤ 11 ms, cover page ≤ 21 ms) [D, upper bound]. | [E] / [U] (partial) / [D] | emulator render measurements |
| F.010706-7 | Flush: the cursor band (296 × 20 px) 0.44 ms at 1/2/1 and 200 MHz (0.61 ms at 144 MHz); a full frame 5.3 ms at 200 MHz (7.4 ms at 144 MHz); matched timing 15.3 ms at either clock. A pace wait of up to one period happens only if a flush ran less than T_f ago. | [D] / [M REC:M4D, REC:T13] | [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](04-lcd-physics.md) § 3.7 |
| F.010706-8 | The scan reaches the pixel after 0-16.7 ms (uniform phase, no TE); the LC settles to ≈ 90 % in 10/20/30 ms. | [D] / [S], [U] (our glass) | [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](04-lcd-physics.md) §§ 3.2-3.3 |
| F.010706-9 | Volume is written to the CS43198's volume register over I2C (3-4 bytes at 400 kHz ≈ 75-100 µs + a task wake); the 64 KiB PCM ring drains in 186 ms at 44.1 kHz and 43 ms at 192 kHz. | [V code] / [D] | munix@8e4d7b4:services/player/player.c:1394 (level → DAC attenuation); ring size (C7.03.03 The PCM ring: size, place and word format) |
| F.010706-10 | Panel sleep: SLPOUT legal 120 ms after SLPIN; 5 ms to the first command after SLPOUT; the picture takes up to 120 ms, starting with 2 blank frames. | [V prelim] | JD9853 V1.01 §§ 9.2.11-12 |

## 3. Derivation

### 3.1 Brightness in lightness units
With perceived brightness ∝ L^a (a ≈ 1/3 for lightness), equal perceptual steps need geometrically growing luminance steps; a cubic map from the
level p (through t, linear in lightness) to duty gives approximately uniform lightness steps (the inverse of the cube root) [D]. At level p = 50 % (t = 745) the on-time is 264‰, i.e. ≈ 16-21 mA
instead of ≈ 30-40 mA for a linear map at the same perceived level: the perceptual curve is also an energy lever [D]. The hardware's 0.04-0.06 % steps
give 16-24× the ≈ 100 steps lightness needs ([A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](05-led-backlight-and-flicker.md) § 3.1).

### 3.2 The key → photons chain

| # | Stage | Floor | best / typical / worst |
|---|---|---|---|
| 1 | contact → decided press (ladder) | RC + contact resistance ≈ 10-17 ms | 20 / 25 / 30 ms |
| 1' | contact → press (Power) | bounce filter | 3 / 3 / 20 ms |
| 1'' | detent → counted (wheel) | second state change + one sample | 0.1 / 0.1 / 0.2 ms |
| 2 | event → app task | interrupt + scheduler | 6.5 µs / — / 51 µs |
| 3 | render the change | CPU | 0.5 / 1 / 3 ms (cursor, 200 MHz) |
| 4 | pace slot | ≤ one period if a flush ran < T_f ago | 0 / 0 / 16.7 ms |
| 5 | flush | bytes × t_B | 0.44 ms (band) … 5.3 ms (frame) … 15.3 ms (matched) |
| 6 | scan reaches the pixel | 0 to T_f | 0 / 8.3 / 16.7 ms |
| 7 | LC settles (≈ 90 %) | glass | 10 / 20 / 30 ms |

Totals for "D-pad Down moves a list cursor", screen on [D]: best 20 + 0 + 0.5 + 0 + 0.4 + 0 + 10 = **≈ 31 ms**; typical 25 + 0 + 1 + 0 + 0.4 + 8.3 + 20
= **≈ 55 ms**; worst 30 + 0.05 + 3 + 16.7 + 5.3 + 16.7 + 30 = **≈ 102 ms** (≈ 112 ms matched). At T-144 rows 3 and 5 grow by at most 1.2 ms and 2.1 ms
in the worst case (F.010706-6/7): ≈ 105 ms. Floors software cannot move: ladder ≥ 10-17 ms, scan 0-16.7 ms, LC 10-30 ms: best ≈ 20 ms, typical ≈ 38 ms
[D]. The ladder floor is why Power and the wheel feel faster than the D-pad.

### 3.3 Wake from screen-off
Press → light ≈ 120-125 ms + LC, plus up to 120 ms more if the screen was switched off less than 120 ms earlier [D from F.010706-10]. A grace period
with the panel awake after the backlight goes off makes the wake ≈ 0 ms + LC at 15 mA × grace (10 s ≈ 0.042 mAh per screen-off) [D].

### 3.4 Wheel → sound
A detent is counted within ≈ 0.1 ms; the I2C volume write takes ≈ 75-100 µs + a task wake: the volume changes within ≈ 1 ms, plus the DAC's own soft
ramp ([A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)). If applied to decoded PCM the change is heard only after the ring drains: 186 ms at 44.1 kHz, 43 ms at 192 kHz: a perceptible lag
[D]. So volume is heard promptly only if it acts after the ring, in the DAC (C-45).

### 3.5 Where latency effort pays
The software-controllable part of the typical case is rest polling (0-10 ms at a 10 ms period, 0-20 ms at 20 ms), render (≈ 1 ms) and the order of
responses; the rest is physics. With the screen on, 1 ms polling costs ≈ 1,000 wake-ups/s, small against the backlight's ≈ 29-39 mA; with the screen
off, 20 ms polling bounds the extra delay at 20 ms where nobody watches a screen [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010706-1 | A level change applied before the PCM ring is heard only after the ring drains (43-186 ms): volume is prompt only if it acts after the ring, in the DAC's register. The mechanism: C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back (C-45). | § 3.4 | RAM 0 · code 0 (where it acts) · cycles: one I2C write (≈ 75-100 µs) per change · battery 0 | 43-186 ms volume lag | SETTLED (forced by F.010706-9) |
| R.010706-2 | Rest polling adds 0 to one period to every ladder press: with the screen on, a 1 ms period is the only one that adds nothing perceptible; with the screen off a 20 ms period is acceptable where ladder keys are allowed, and none in the sleep mode (C-50). The periods: C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source. | § 3.5 | RAM 0 · code 0 · cycles ≈ 200-400 per poll [U] (≈ 0.2-0.4 M/s at 1 ms) · battery: ≈ 11-15 µW of converter + wake-ups at 1 ms | up to 10-20 ms extra latency for no energy gain | WORKING (C-50) |
| R.010706-3 | A press's visible response waits behind whatever flush is in progress (up to 5.3-15.3 ms): flushing it first and alone (smallest rectangle, fast timing) is the only way to keep rows 4-5 near zero. The rule: C8.06.01 Press to photons: the chain, its floors (best ~31, typical ~51, worst ~97 ms at core A 144 MHz) and the levers. | § 3.2 rows 3-5 | RAM 0 · code ≈ 60 B [D] · cycles ≈ 0 (ordering) · battery 0 | 5-15 ms later responses on busy screens | WORKING |
| R.010706-4 | The pacing wait protects only against a second flush inside one period ([A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](04-lcd-physics.md) § 3.8): with no flush in the last period it adds up to 16.7 ms for nothing, so it must not apply then. The pacing: C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f. | row 4 | RAM 4 B · code ≈ 10 B · cycles < 10 per flush · battery 0 | up to 16.7 ms added for nothing | WORKING |
| R.010706-5 | The input path's share of the chain is microseconds only if it runs above every non-audio task; the display must not starve audio or the storage feeding it. The levels: C3.01.01 The priority table (one table for both cores), C8.06.03 Input priority: input above non-audio work, display below audio, the response flushed first. | § 3.2 | RAM 0 · code 0 · cycles 0 · battery 0 | input lag under load | WORKING |
| R.010706-6 | Lightness, not luminance, is what the eye steps through: levels specified in duty give uneven steps and more current at the same perceived level. The curve: C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay. | § 3.1 | RAM 0 · code ≈ 40 B · cycles ≈ 30 per change · battery: ≈ 14-19 mA less at the mid level [D] | uneven steps; more current | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010706-1 | Animation running when a key arrives | the response may preempt the animation's frame (R.010706-3) | — |
| E.010706-2 | Clock change in progress | add the switch time: a divider-only change (T-144) 0.55-1.4 µs, a relock ≈ 53 µs (C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay) | — |
| E.010706-3 | Library scan (storage-heavy) | display below storage: bounded by the response-time analysis (C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads) | — |
| E.010706-4 | Cold | LC response × 2-5 [S, U]: the settled picture comes later; nothing to do | T.03.226-W |
| E.010706-5 | Key with a long-press meaning | must wait for release or the long-press threshold; keys without one act on press | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010706-1 | 1 ms ladder polling with the screen on | −0..10 ms (average −5 ms) against 10 ms polling | RAM 0 · code 0 · cycles ≈ 900 extra wake-ups/s × 200-400 cycles [U] · battery: ≈ 10-14 µW of converter [D] | C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source | WORKING (C-50) |
| O.010706-2 | Adaptive ladder decision | ≈ −8 ms | see [A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](03-resistor-ladder-keypads.md) O.010703-4 | C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key | PENDING T.03.239-W |
| O.010706-3 | Panel grace period | wake 120 ms → ≈ 0 | RAM 4 B · code ≈ 20 B · cycles 0 · battery 15 mA × grace (10 s ≈ 0.042 mAh per screen-off) | D6.00.05 Screen time and brightness: the largest energy choices the user sees | WORKING |
| O.010706-4 | Act on press for keys without a long-press meaning | removes the hold time | RAM 0 · code ≈ 10 B · cycles 0 · battery 0; key-map discipline | C8.03.04 Press/release pairing: one release for every press, early releases, stuck keys | WORKING |
| O.010706-5 | LC overdrive (an exaggerated value for one frame) | LC transition 1.5-2× faster [S] | RAM: a second frame's worth of changed rows [U] · code ≈ 300 B [U] · cycles: one extra frame of writes · battery small; experimental, needs glass response curves | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f | PENDING T.03.226-W |

## 7. Corruption modes

None: perception thresholds damage no state. (Flash-induced harm is a safety matter in [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](05-led-backlight-and-flicker.md); volume safety in C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit.)

## 8. Protection and security

Latency is not a security property here; the trusted path (the Function key opening the system sheet) must be at least as responsive as program
paths, so the owner does not learn to distrust it (C8.07.02 Trusted path: the Function key as the secure attention key, and what no program can draw over). No attacker can raise the physical floors.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| End-to-end press → photon, and wheel → sound | **T.09.019-W**: 240 fps video of finger and screen over 50 D-pad presses on a list; headphone output + a contact microphone on the wheel over 20 detents on a steady tone | 40-80 ms from the end of key travel to a visible change; the level step 1-5 ms after the click | > 120 ms typical (log per-stage timestamps); > 20 ms for the wheel (DAC ramp or service path slower) | which stage to optimise; R.010706-1 |
| Wake latency with the shortened sleep sequence | **T.03.225-W** | light 120-130 ms after the press, the whole picture | white or garbage frames | panel sleep timing |

## 10. Cross-links

- **Up:** [A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](03-resistor-ladder-keypads.md) — the ladder's physical floor; [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](04-lcd-physics.md) — scan phase, LC response and pacing; [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](05-led-backlight-and-flicker.md) — the backlight and its
  energy; [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](01-contact-bounce.md) — debounce delay of the Power key.
- **Down:** C8.06.01 Press to photons: the chain, its floors (best ~31, typical ~51, worst ~97 ms at core A 144 MHz) and the levers — the press → photons budget and response-first flushing; C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source — ladder polling and wake (C-50);
  C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay — the perceptual brightness curve; C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — volume in the DAC after the ring (C-45); C8.06.03 Input priority: input above non-audio work, display below audio, the response flushed first — priorities of input and
  display.
- **Sideways:** [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](02-quadrature-encoders.md) — the wheel decoder's sub-millisecond share; C8.07.02 Trusted path: the Function key as the secure attention key, and what no program can draw over — the trusted path.

## 11. Sources

- R. B. Miller (1968), *Response time in man-computer conversational transactions*; Card, Moran & Newell, *The Psychology of Human-Computer
  Interaction*; J. Nielsen (response-time limits); S. S. Stevens (power law); CIE L* ([S]); JD9853 V1.01 §§ 9.2.11-12 ([V prelim]); munix@8e4d7b4
  boards/ap30/base/include/munix/backlight.h, services/player/player.c, the munix design review (event-path measurement); REC:M4D, REC:M5b, REC:T13.
