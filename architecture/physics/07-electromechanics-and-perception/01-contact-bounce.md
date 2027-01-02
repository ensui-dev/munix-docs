# A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help

> A1.07.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does a mechanical contact do electrically when it closes or opens, and which filters turn it into exactly one event per
press, with what delay?
**Answer.** Contacts bounce: a push switch typically for 0.1-5 ms on make and break, with outliers beyond 10 ms; the AP30 wheel contacts
showed edges **2 µs** apart and up to 7 extra edges per detent. The RKNanoD's GPIO debounce needs the level for two pclk periods (56 ns at
pclk 36 MHz, 80 ns at 25 MHz): three to five orders of magnitude too short (0.1 ms / 80 ns = 1,250; 10 ms / 56 ns ≈ 1.8 × 10⁵), so debouncing is a software filter. Two families exist:
**integrators / m-of-m samplers** (a press = m consecutive equal samples at period T_s; rejects bursts shorter than (m − 1)·T_s, delays by
up to m·T_s) and **edge-started state machines** (an edge starts sampling; decisions only from samples). With T_s = 1 ms and m = 3, bursts
< 2 ms are rejected and events arrive 2-3 ms late. Raw edge counting is never a decoder (the wheel's raw edge interrupts counted 3-5× the
true edges).
**Status:** law [S]; instance [M]; constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010701-1 | Push-switch contacts bounce typically 0.1-5 ms on make and break, with outliers beyond 10 ms. | [S] | J. Ganssle, *A Guide to Debouncing* (2004), measurements of many switch types |
| F.010701-2 | RKNanoD GPIO interrupt debounce (port A only) counts **pclk**: "the signals must be active for a minimum of two cycles of the debounce clock (pclk)"; pulses shorter than one period are rejected, between one and two may or may not pass; it acts only on the interrupt path. (home: [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md)) | [V] | RKNanoD TRM V1.0 § 19.4.1 "Debounce operation", GPIO_DEBOUNCE |
| F.010701-3 | GPIO interrupts: per pin edge or level, one polarity at a time (no both-edge mode); flipping the polarity at each edge works. | [V] / [M REC:M5 2026-11-29] | RKNanoD TRM V1.0 §§ 19.3-19.4; REC:M5 |
| F.010701-4 | Wheel rotation contacts: up to 7 extra edges per detent on phase A (39 on B once), edges as close as 2 µs; raw edge interrupts count 3-5× the sampled edges; a 10 kHz sampled × 4 decoder lost no step. (home: [A3.09.02 ALPS wheel: contact bounce](../../board/09-alps-wheel/02-bounce.md)) | [M REC:M5 2026-11-29, one unit, room temperature] | REC:M5 |
| F.010701-5 | The push switch's (PLAYON, GPIO2_5) bounce is not measured; same family as the wheel contacts. | [U] | T.03.013-W |
| F.010701-6 | Ladder keys: contact bounce adds 0-5 ms of slot changes; the ladder code bounces **up** (towards released), never below the key's level. (home: [A3.10.02 Key ladder: measured ramps, drift and per-unit thresholds](../../board/10-key-ladder/02-measured-ramps-and-drift.md)) | [M REC:M5] / [D] | REC:M5; § 3.8 |
| F.010701-7 | Stock debounces the headphone jack for 0.5 s; a plug insertion takes tens of ms and shorts contacts on the way. | [V stock V1.8.3 code] / [S] | stock firmware (analysed); [A3.16.01 Headphone detect: the circuit](../../board/16-headphone-detect/01-detect-circuit.md) |
| F.010701-8 | A dome switch's contact resistance falls over milliseconds as the dome collapses and force rises. | [S] | tact-switch datasheets (typical) |
| F.010701-9 | Sleep-mode wake by GPIO2 needs pulses ≥ 200 µs; the PMU's wake counters reset to 0x5DC0 = 24,000 PMU-clock cycles each, which is 1 ms only while the PMU runs on the 24 MHz crystal (up to 0.51 s per counter on the slow clock). (home: [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../../chip/05-pmu/03-sleep-flow.md)) | [V] / [D] | RKNanoD TRM V1.0 § 5.5, § 5.5.2 |

## 3. Derivation

### 3.1 Why contacts bounce
Two metal surfaces meeting under a spring force collide elastically: the moving contact rebounds and recloses several times while kinetic
energy is dissipated; surface films and asperities make the contact resistance erratic for the first part of closure and it falls with rising
force (F.010701-8). On opening, arc-free low-voltage contacts break cleanly but a wiping or rolling contact chatters. The result is a burst of
transitions lasting µs to ms, whose length grows with wear [S].

### 3.2 Hardware debounce at pclk rates is useless
A debounce that requires a level for 2 pclk periods rejects pulses shorter than 2/f_pclk: 56 ns at pclk 36 MHz (the T-144 / PV-36 point),
80 ns at 25 MHz (today's 200 MHz ÷ 8 and 48 MHz ÷ 2 points), 20 ns at 100 MHz. Bounce lasts 0.1-10 ms: 10³-10⁵ times longer at every
pclk the chip can run [D from F.010701-1/2]. The TRM offers no ms-scale option. So debouncing is software.

### 3.3 The m-of-m sampler
*Claim.* Sampling at period T_s and declaring a state when m consecutive samples agree (i) rejects any burst shorter than (m − 1)·T_s,
(ii) delays a clean transition by between (m − 1)·T_s and m·T_s, (iii) never produces two events for one press if the bounce burst is
shorter than (m − 1)·T_s.
*Proof.* A burst shorter than (m − 1)·T_s cannot contain m consecutive equal samples of the new state before it ends, and alternating samples
reset the count; after the burst ends the level is stable and m samples follow within m·T_s. An event needs m agreeing samples of the
opposite state to be undone, which a burst < (m − 1)·T_s cannot provide. ∎ [D]
*Instance:* T_s = 1 ms, m = 3: bursts < 2 ms rejected; delay 2-3 ms.
*Breaks if* the bounce lasts ≥ (m − 1)·T_s (the outliers > 10 ms): then m·T_s must grow to 10-20 ms for keys where latency does not matter
(a power or screen key: invisible to the listener).

### 3.4 Integrator form
An up/down counter clamped to [0, N], incremented on a high sample and decremented on a low one, with the output switching at the ends, is a
discrete integrator: it tolerates isolated opposite samples inside a burst (unlike m-of-m, which resets), at the price of a delay between N
samples and the burst's net duration [S, Ganssle]. Both forms satisfy § 3.3's guarantees with (m − 1)·T_s replaced by N·T_s.

### 3.5 Edge-started state machine
*Statement.* An edge interrupt only **starts** a sampling burst; decisions come only from samples; the interrupt is re-armed after a quiet
period. Idle CPU cost ≈ 0 (no periodic wake-ups); decisions as in § 3.3. Because the controller has no both-edge mode (F.010701-3), a
fixed-polarity re-arm can miss a release faster than the re-arm; arming on "level ≠ last seen" (level-sensitive) removes that race [D]. A
bounce burst at wake-up can raise several wake requests, so the wake path must tolerate being entered twice.

### 3.6 Raw edge counting is not a decoder
Counting edges counts bounce: the wheel's raw edge interrupts counted 3-5× the true edges (F.010701-4). A decoder must be driven by sampled
states ([A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](02-quadrature-encoders.md) for the encoder) [M + D].

### 3.7 Debounce is also the ESD filter
A discharge produces one glitch of ns to µs ([A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../05-esd-latchup-emc/01-esd.md)); any m ≥ 2 sampler with ms spacing rejects it unless the glitch hits m consecutive
samples, which one event cannot [D]. The debounce constraint and the ESD constraint on inputs are the same constraint.

### 3.8 Ladder keys bounce upwards only
On the key ladder, bounce opens the contact momentarily, so the code jumps towards released (up), never below the key's settled level; this is
why the ladder decision (the lowest slot stable for m samples) survives bounce ([A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](03-resistor-ladder-keypads.md) § 3.7) [D].

### 3.9 Debounce and latency budgets
Debounce delay adds directly to key → action latency ([A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](06-perception.md)): 2-3 ms for a 1 ms, m = 3 filter on a GPIO key; the ladder's physical
floor (13-20 ms) dominates its own filter; for jack detect a 0.5 s debounce is acceptable only because the safe first action (mute) happens on
the raw edge [D].

### 3.10 A press already active at boot
A contact that is closed when sampling starts (a held key, a jammed wheel) produces no edge; an m-of-m sampler started at boot sees a stable
"pressed" state at once and cannot tell a new press from one held through the reset [D]. Only its release tells the two apart.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010701-1 | Mechanical inputs must be debounced in software: the GPIO debounce spans 2 pclk (≤ 80 ns) against 0.1-10 ms of bounce; a filter of ≥ 3 samples at 1 ms (or an edge that starts such sampling) is the smallest that rejects typical bursts. The filter per input: C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist. | § 3.2-3.3 | RAM ≈ 4 B per input · code ≈ 60 B [D] · cycles ≈ 20 per sample (≈ 20,000/s while sampling at 1 kHz, 0.014 % of 144 MHz) · battery 0 with edge-started sampling | double or phantom events | SETTLED (forced by F.010701-1, F.010701-2) |
| R.010701-2 | Raw edges over-count by 3-5×: no decoder may count edges; decisions come only from sampled states. The decoders: C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count, C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it. | § 3.6 | RAM 0 · code 0 (a way to decode) · cycles 0 · battery 0 | 3-5× counts on the wheel | SETTLED (forced by F.010701-4) |
| R.010701-3 | A single ESD glitch can only be rejected by requiring ≥ 2 agreeing samples separated in time for every input decision (keys m = 3, wheel sampled, detects debounced). | § 3.7 | RAM 0 · code 0 beyond R.010701-1 · cycles 0 · battery 0 | phantom presses from ESD | WORKING |
| R.010701-4 | With one polarity per interrupt, an edge-started sampler must arm on "level ≠ last seen", and every wake path must tolerate duplicate entry (a burst raises several requests). | § 3.5; F.010701-3 | RAM 1 B per input · code ≈ 30 B [D] · cycles ≈ 15 per arm · battery 0 | lost releases; duplicate wake handling | WORKING |
| R.010701-5 | A detect contact bounces and shorts during a plug insertion (tens of ms): the only action safe on the raw edge is the silencing one; any state decision must wait for the debounce. The policy: D1.00.02 Headphone plug policy: what the player does after the debounce; the mechanism: C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back. | § 3.9; F.010701-7 | RAM 0 · code ≈ 20 B [D] · cycles < 50 per edge · battery 0 | sound into a half-inserted plug, or a decision on a bouncing contact | WORKING |
| R.010701-6 | A press held through boot cannot be told from a new one until it is released (§ 3.10): an input already active at boot may not count until it has been read released once. The rule chosen (release-based, C-51): [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](../../startup/08-boot-choice/06-keys-held-at-boot.md). | § 3.10 | RAM 1 B per input · code ≈ 20 B [D] · cycles 0 · battery 0 | a power-off started by the boot press; a recovery gesture turning into commands | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010701-1 | Tap shorter than 3 samples | rejected; a tap > 20 ms always counts | — |
| E.010701-2 | Bounce outlier > 10 ms on an aged switch | lengthen the filter per key if double events are counted | T.03.013-W |
| E.010701-3 | Press during the chip's sleep mode | wake + debounce; the level is still high after wake if the press lasted longer than the wake (≈ 1-3 ms on the 24 MHz PMU clock, longer on the slow clock, F.010701-9) | T.03.013-W (wake latency) |
| E.010701-4 | Wheel pressed: PLAYON edges with slight rotation | the wheel line is masked from the press edge until 100 ms after the release (C-55) | T.03.236-W |
| E.010701-5 | Jack insertion shorting contacts on the way | mute on the first edge; decide after debounce | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010701-1 | Edge-started bursts instead of continuous polling (Power key and wheel) | no periodic wake-ups at rest: continuous 10 kHz polling costs 60-100 cycles per sample = 0.3-0.5 % of core A at 200 MHz, 0.4-0.7 % at 144 MHz, 1.7-2.8 % at 36 MHz, and forbids sleeps longer than 100 µs [D from REC:T12] | RAM 1 B per input · code ≈ 30 B (level arming) [D] · cycles ≈ 15 per arm · battery: the idle wake-ups saved | C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist, C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it | WORKING |
| O.010701-2 | Integrator instead of m-of-m on noisy contacts | tolerates isolated opposite samples | RAM 0 · code ≈ 0 (same size) · cycles 0 · battery 0; a variable delay | C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010701-1 | the event stream (duplicate or missing events) | filter shorter than the bounce; raw edge counting | invalid / duplicate counters per input | adapt the filter length | R.010701-1/2 |
| C.010701-2 | the power state | a stuck press (jammed wheel): a 2 s software power-off, the 8 s hardware cut repeating every ≈ 10.5 s | press already high at boot; PLAYON high for > 12 s with no cut ⇒ PLAYON broken (C-52) | start no power-off timer until released once; treat PLAYON as broken and power off by POWERHOLD only | R.010701-6 |

## 8. Protection and security

Inputs carry no data; their relevance is denial of service (a stuck key) and the hardware 8 s cut, always available to a person holding the
device and never capturable by a program (C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input). Defence: events come only from the input service.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Push-switch (PLAYON) bounce | **T.03.013-W**: sample GPIO2_5 at 100 kHz (edge interrupts + timer) through 50 presses and releases | bursts < 5 ms | > 10 ms: lengthen the filter | R.010701-1 parameters |
| Wheel bounce duration (only edge spacing is logged) | **T.03.027-W**: log burst durations during the burst-decoding test | ≈ ms | > 2 ms at fast spins | [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](02-quadrature-encoders.md) sampling bound |

## 10. Cross-links

- **Up:** [A1.01.07 Metastability and synchronisers: asynchronous inputs, MTBF, why a 2-pclk GPIO debounce is useless](../01-cmos-and-logic/07-metastability-and-synchronisers.md) — asynchronous inputs and synchronisers (why a sample, not an edge, is the unit of decision).
- **Down:** C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key — ladder decoding from stable samples; C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist — the Power key's debounce and chords; C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count — Gray
  decoding of the wheel from samples; [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md) — the GPIO block's interrupts, pclk debounce and wake; [A3.09.02 ALPS wheel: contact bounce](../../board/09-alps-wheel/02-bounce.md) — the wheel's measured
  bounce; [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](../../startup/08-boot-choice/06-keys-held-at-boot.md) — keys held at boot.
- **Sideways:** [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](02-quadrature-encoders.md) — the quadrature lemmas the sampled wheel relies on; [A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](03-resistor-ladder-keypads.md) — the ladder's RC ramp and decision theorem;
  [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../05-esd-latchup-emc/01-esd.md) — ESD glitches the same samplers reject; [A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](06-perception.md) — the latency budget debounce delay counts against.

## 11. Sources

- J. Ganssle, *A Guide to Debouncing* (2004) ([S]); RKNanoD TRM V1.0 §§ 19.3, 19.4, 19.4.1 (GPIO interrupts and debounce), § 5.5, § 5.5.2
  (PMU wake); REC:M5, REC:M5b, REC:T12 (munix@8e4d7b4: tests/results); munix@8e4d7b4 services/input/input.c:340-343 (wheel mask).
