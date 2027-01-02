# A1.01.07 Metastability and synchronisers: asynchronous inputs, MTBF, why a 2-pclk GPIO debounce is useless

> A1.01.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How do signals that are not synchronous to a clock (keys, the Power key, detect pins, the wheel, the other core)
enter synchronous logic safely, what can go wrong, and what does the GPIO block's "debounce" do?

**Answer.** A flip-flop sampling an input that changes inside its setup/hold window can go **metastable**: its output hangs between
levels for a random time whose tail falls off as e^(−t/τ). A synchroniser (two or more flops on the receiving clock) gives the
first flop a whole period to resolve; MTBF = e^(t_r/τ)/(T_w·f_clk·f_data) grows exponentially with the resolution time, so a two-flop
synchroniser on a tens-of-MHz clock makes failures practically impossible. The RKNanoD's GPIO presents a synchronised input
(`EXT_PORT`), synchronises edge detection to pclk and optionally level interrupts (`LS_SYNC`): software never sees a metastable
bit; it sees the *event-level* consequences (an event between two samples or during a re-arm; bits changing at different samples).
The GPIO "debounce" needs the level stable for **2 pclk periods (56 ns at pclk 36 MHz)**, three to five orders of magnitude shorter than
contact bounce (0.1-10 ms: 1.8 × 10³ to 1.8 × 10⁵ times 56 ns): it filters EMI spikes only; contact debouncing is a software sampling filter.
**Status:** theory SETTLED (forced by F.010107-1); chip synchroniser details [V]; MTBF parameters [U] (no source gives them).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010107-1 | A bistable sampled inside its setup/hold window can settle arbitrarily slowly; the probability that it is still unresolved after time t decays as e^(−t/τ) (τ = regeneration time constant of the cross-coupled stage). MTBF of a synchroniser = e^(t_r/τ) / (T_w · f_clk · f_data), T_w = the flop's vulnerable window, t_r = resolution time allowed before the next flop samples. τ and T_w for this chip's flops are [U]. | [S] + [U chip values] | Dally & Poulton, *Digital Systems Engineering*, ch. 10; R. Ginosar, "Metastability and synchronizers: a tutorial", IEEE D&T 28(5), 2011 |
| F.010107-2 | GPIO: `EXT_PORT` returns the pad's **synchronised** input level; edge detection is synchronised to pclk; level interrupts optionally (LS_SYNC bit 0, "synchronise level interrupts to pclk", ≤ 2 pclk of latency) (home: A2.07.03 interrupts, debounce, wake). | [V] | RKNanoD TRM V1.0 ch. 19 pp. 323-325 |
| F.010107-3 | GPIO debounce: "1 = input must be stable for 2 debounce (pclk) periods"; the TRM names pclk as the debounce clock (the IP family usually has a slow separate debounce clock: an integration choice here). Filter length = 2 / f_pclk: 56 ns at pclk 36 MHz (T-144 points), 80 ns at 25 MHz, 83 ns at 24 MHz, 40 ns at 50 MHz. | [V] + [D] | RKNanoD TRM V1.0 § 19.4.1 p. 325; test T.01.112-W (confirmation) |
| F.010107-4 | Mechanical contact bounce lasts typically 0.1-5 ms on make and break, outliers beyond 10 ms [S]. Measured: wheel rotation contacts showed edges 2 µs apart; the key-ladder code settles in 0-13 ms; raw wheel edge counting over-counts bounce 3-5× (law home: A1.07.01 contact bounce). | [S] + [M REC:M5 2026-11-29, core A 48 MHz, one unit] | J. Ganssle, "A Guide to Debouncing", 2004; REC:M5 R1/R2 |
| F.010107-5 | GPIO interrupts: per pin, edge **or** level, one polarity at a time (no both-edges mode); combined into one level interrupt line per bank (GPIO0 → 38, GPIO1 → 37, GPIO2 → 36). | [V] | RKNanoD TRM V1.0 §§ 19.3-19.4, t2-1 |
| F.010107-6 | Edge interrupts are cleared by writing 1 to `PORT_EOI`; level interrupts cannot be cleared at the GPIO (the source must go away or the pin be masked). Clearing INTEN discards a pending edge. Type and polarity must be set before enabling "to prevent spurious glitches". | [V] | RKNanoD TRM V1.0 ch. 19 pp. 323-325 |
| F.010107-7 | Asynchronous inputs on the AP30: PLAYON GPIO2_5 (high = pressed, pull disabled); wheel GPIO2_0 / GPIO2_9; jack detect GPIO2_8 / GPIO0_13; card detect GPIO0_11; charger STAT GPIO2_3; VBUS (GRF_SOC_USB_STATUS bit 1); key ladder through SARADC ch1; battery ADC ch0 (home: A3.00.04 pin table). | [AP30 board] + [V] | A3.00.04; RKNanoD TRM V1.0 ch. 4 (GRF_SOC_USB_STATUS) |
| F.010107-8 | GPIO2's interrupt logic must be clocked in the chip's low-power mode for the GPIO2-interrupt wake (WAKEUP_CFG0 bit 1); which clock it gets then is not documented. The PMU pulse wake (CFG1/CFG2) needs a pulse ≥ 200 µs. | [V] + [U] | RKNanoD TRM V1.0 § 5.4, fig. 5-4; test T.01.113-W |
| F.010107-9 | Crossings between the core-A and core-B domains go through an asynchronous bridge (`hclk_async_brg`, `pclk_async_brg`; SOFTRST3 bit 6 "async bridge") [V]. Measured: an access to the other core's RAM costs 6-15 cycles depending on the clock pair (core A → HIGHRAM 7.76-9.37 at 48 MHz, 11.76-14.51 at 200 MHz; core B → SYSRAM0 8.65-9.41 at 48 MHz, 5.76-7.26 at 100 MHz); an APB access costs ≈ 2 pclk (+ ≤ 1 hclk): row A 2.06 pclk at 48 MHz / APB ÷2, 1.94 pclk at 200 MHz / APB ÷8 [M]. No separate bridge/synchroniser time term is visible in the APB rows [D] (homes: A2.02.04 crossing cost, A2.02.05 apb access cost). | [V] + [M REC:T10 2026-12-21/22, clocks as stated, one unit] + [D] | RKNanoD TRM V1.0 § 3.7 gate and reset names; REC:T10 rows A, F1-F4, G1/G2 |
| F.010107-10 | USB insertion artefact: PLAYON read high by itself for ~0.2 s (≈ 197 ms) after the power arrived in 2 of 3 logged insertions, starting +4 to +375 ms after VBUS; 0 of 2 in an earlier run [M]. Stock ignores Power for 5 s after VBUS [AP30 stock]. | [M REC:T24 2026-12-27, one unit; REC:M5 R1 2026-11-29] + [AP30 stock analysis] | REC:T24; REC:M5 R1 |

## 3. Derivation

### 3.1 Why a flip-flop can go metastable
*Statement.* If the data input changes within the aperture around the clock edge, the latch inside the flop is left near its
balance point and its output is undefined for a random time.
*Assumptions.* A regenerative (cross-coupled) storage stage with small-signal gain; the input not synchronised to the clock [S].
*Sketch.* Near balance the stage's differential voltage grows as v(t) = v_0·e^(t/τ); the time to reach a valid logic level is
τ·ln(V_valid/v_0). The initial imbalance v_0 is proportional to how far the input transition was from the balance instant; a
transition exactly at the balance instant gives v_0 → 0 and an unbounded resolution time. Averaged over uniformly distributed
arrival times, P(unresolved after t) ∝ T_w·f_data·e^(−t/τ), giving F.010107-1's MTBF. ∎ No design can remove metastability; it can
only give it time to resolve.
*Breaks if* the stage is not regenerative (not a flop), which no synchroniser uses.

### 3.2 Why a two-flop synchroniser is enough at these clock rates
*Statement.* MTBF grows as e^(t_r/τ); one extra clock period of resolution time multiplies it by e^(T/τ).
*Illustration* [D from F.010107-1 with assumed typical values, [U] for this chip]: with τ in the tens of ps (typical for sub-100 nm
flops [S]) and pclk 36 MHz (T = 27.8 ns), T/τ is several hundred, so e^(T/τ) is astronomically large: a correctly built two-flop
synchroniser on a tens-of-MHz clock does not fail in any product lifetime, and even a single flop with most of a period of slack is
far beyond the need. The risk in practice is **a path without a synchroniser**, not the synchroniser's MTBF.
*Consequence for software.* The GPIO presents synchronised levels (F.010107-2), so a software read of `EXT_PORT` returns a clean 0 or
1 per bit. The obligations are the event-level consequences in §§ 3.3-3.6, not bit-level metastability.
*What would break it.* A level interrupt with LS_SYNC = 0 (an unsynchronised path to the interrupt logic: glitches can produce
spurious interrupts); a peripheral that samples an asynchronous input on an undocumented path [U].

### 3.3 Sampling: an asynchronous event has no defined relation to the samples
*Statement.* A change can occur at any instant relative to a sample; a sampled decoder sees it one sample late at most, and two bits
that change "together" may be seen in different samples.
*Assumptions.* Each bit is synchronised separately (F.010107-2) [V].
*Proof.* Two transitions δ apart with a sample edge between them appear in consecutive samples. ∎
*Consequences.* (a) For multi-bit inputs, encodings in which only one bit changes per step (Gray code: the wheel's quadrature, law
A1.07.02 quadrature encoders) make a one-sample skew unable to produce an illegal step; otherwise two identical consecutive samples
are needed before acting. (b) Event timestamps carry ± one sample period of uncertainty.

### 3.4 Synchronisers cost latency; crossings are priced by protocol and clock pair
*Statement.* Every synchronised crossing adds ~2 cycles of the receiving clock plus its handshake. On this chip the measured APB cost
is ≈ 2 pclk (the two APB phases; at pclk 36 MHz ≈ 56 ns = 8 core-A cycles at 144 MHz), and an access to the other core's RAM costs
6-15 cycles depending on both cores' clocks (F.010107-9; A1.01.06 timing limits of synchronous logic § 3.6).
*Assumptions.* F.010107-9 [M]; AMBA APB two-phase transfers [V].
*Consequence.* Cross-core signalling (mailbox, shared words) gains little from a faster core clock and its cost is never converted
between clock pairs by ratio; its correctness rests on whole aligned words crossing intact and on the ordering primitives of
A1.09.07 concurrency theory (C3.07.02 theorem consensus number 1), never on timing. The mailbox's own semantics are in A2.09.01
registers and semantics. Whether cross-core writes are posted is a weak reading [D, weak] (store/load gap at 100/200 MHz).
*Breaks if* the bridge reorders or splits aligned word accesses (no such behaviour documented or measured).

### 3.5 Why the GPIO's 2-pclk debounce is useless for contacts
*Statement.* The hardware debounce removes only pulses shorter than 2 pclk periods; contact bounce is 10³-10⁵ times longer.
*Assumptions.* F.010107-3 [V], F.010107-4 [S/M].
*Derivation* [D]: 2 × 27.8 ns = 56 ns at pclk 36 MHz (40-83 ns over 24-50 MHz); bounce 0.1-10 ms; ratio 0.1 ms / 56 ns ≈ 1.8 × 10³ to 10 ms / 56 ns ≈ 1.8 × 10⁵ (1.2 × 10³ to 2.5 × 10⁵ over
the 40-83 ns range). A bounce burst of
ms-length pulses passes the filter untouched, each bounce a valid level for thousands of pclk periods. ∎
*Consequence.* The filter removes EMI spikes; contact debouncing must be a software filter by sampling: a press is the level high for
m consecutive samples at period T_s, a release low for m samples; T_s = 1 ms, m = 3 rejects any burst < 2 ms and delays the event by
2-3 ms; for a power/screen key a 10-20 ms filter is invisible to the listener and rejects nearly all bounce (theory home A1.07.01
contact bounce). With DEBOUNCE = 1 a source shorter than 2 pclk periods is dropped and nothing else changes; the filter length also
moves with every pclk change.
*Breaks if* the debounce clock is not pclk after all (T.01.112-W would show fewer wheel edges with DEBOUNCE on).

### 3.6 Arming an edge detector against an input that may already have moved
*Statement.* Any sequence "configure, clear, enable" has a window in which an edge is consumed or missed.
*Assumptions.* F.010107-5, -6 [V].
*Proof.* The arm sequence INTMASK |= m → type/polarity → EOI = m → INTEN |= m → unmask: an edge arriving between the mask and the
EOI is cleared by the EOI; clearing INTEN discards a pending edge (F.010107-6); with no both-edges mode (F.010107-5), re-arming for
the opposite polarity after an edge races a fast release. ∎
*Consequence.* After every arm or polarity flip the level must be re-read from `EXT_PORT` and compared with the expected resting
level; if it already moved, it is handled by polling once. Equivalent formulation: interrupt on "level ≠ last seen".

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010107-1 | Asynchronous inputs are clean only through a hardware synchroniser: GPIO reads through `EXT_PORT`; level interrupts need LS_SYNC = 1 to be glitch-free. The driver that applies it: A2.07.03 interrupts, debounce, wake (register facts) and C8.04.01 debounce and chords. | § 3.2; F.010107-2 | RAM 0 · code 0 (one configuration bit) · cycles: ≤ 2 pclk added interrupt latency (≈ 56 ns at pclk 36 MHz) · battery 0 | spurious level interrupts from glitches | SETTLED (forced by F.010107-2) |
| R.010107-2 | The GPIO debounce (2 pclk) cannot remove contact bounce; contact debouncing needs a software sampling filter. The filter: C8.04.01 debounce and chords, C8.05.02 sampling. | § 3.5 | RAM ≈ 4-8 B per input (last level, counter) [D] · code ≈ 40-80 B [D] · cycles ≈ 30-50 per sample (1,000 samples/s → 0.03-0.05 M cycles/s) [D] · battery 0 (inside an existing tick) | bounce bursts counted as presses (wheel over-counts 3-5×) | SETTLED (forced by F.010107-3, -4) |
| R.010107-3 | After arming an edge interrupt or flipping its polarity, an edge may already have been consumed; the level must be re-read. Edge interrupts can only start sampling, not decide an event by themselves. The procedure: A2.07.03, C8.05.02 sampling. | § 3.6 | RAM 0 · code ≈ 8-16 B (one re-read and compare) [D] · cycles: one APB read ≈ 2 pclk per arm · battery 0 | lost or doubled events | SETTLED (forced by F.010107-5, -6) |
| R.010107-4 | Multi-bit asynchronous inputs can be read skewed by one sample; only one-bit-per-step codes or two identical samples make a step legal. The decoder: C8.05.02 sampling. | § 3.3 | RAM 4 B (previous sample) [D] · code ≈ 16-32 B (transition table) [D] · cycles ≈ 5-10 per sample · battery 0 | an illegal transition decoded as a step | SETTLED (forced by F.010107-2) |
| R.010107-5 | Cross-core communication cannot rely on the relative timing of the two cores (crossings cost 6-15 cycles by clock pair); only whole aligned words and ordering primitives are safe. The primitives: C3.07.02 theorem consensus number 1. | § 3.4 | RAM 0 · code 0 · cycles: a DSB per publish (≈ 1-3 cycles + the drain) [D] · battery 0 | races that appear only at some clock ratios | SETTLED (forced by F.010107-9; proof C3.07.02) |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| PLAYON debounced in software (≥ 3 samples at 1 ms, or an edge interrupt that starts sampling) | C8.04.01 debounce and chords | WORKING |
| the PLAYON wake path is idempotent (a bounce burst may raise several wake requests) | C8.04.04 wake path | WORKING |
| PLAYON mask after VBUS | C8.04.02 vbus window | OPEN C-9 |
| burst-sampled wheel: edge → 10 kHz sampling → stop after 50 quiet ms; the whole line masked | C8.05.02 sampling | WORKING |
| GPIO arm order: mask → configure → EOI → enable → re-read → unmask | A2.07.03 interrupts debounce wake | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010107-1 | Interrupt arrives between INTMASK and EOI in the arm sequence | the EOI clears it: re-read `EXT_PORT` after arming | None: code reading |
| E.010107-2 | Edge interrupt while INTEN is being cleared | pending edge discarded: sample the level after disarming | None: follows from F.010107-6 |
| E.010107-3 | Polarity flip races a fast release (no both-edges mode) | "level ≠ last seen"; re-read after the flip | None: follows from F.010107-5 |
| E.010107-4 | A bounce burst wakes the chip from its sleep mode several times | idempotent wake path; debounce after wake; the first event is the press (the level is still high after wake if the press lasted > the wake time, ~1-3 ms) | T.03.013-W |
| E.010107-5 | A wheel edge used as a PMU pulse wake | may be shorter than 200 µs (bounce): use the GPIO2-interrupt wake if it is clocked in sleep, else the key | T.01.113-W |
| E.010107-6 | PLAYON's ~0.2 s pulse after USB insertion | not a synchronisation problem (an analog coupling through the regulator-enable OR, C8.04.02 vbus window); masked by a time window | T.03.028-W, T.03.244-B |
| E.010107-7 | A very short tap (< 3 samples) | rejected by the filter; a tap > 20 ms always counts | None: follows from § 3.5 |
| E.010107-8 | A level source that never clears (stuck jack switch, charger pin) | mask in the ISR; re-enable from a timer after the level returned (else an interrupt storm) | None: follows from F.010107-6 |
| E.010107-9 | pclk changes (a divider switch) while DEBOUNCE = 1 | the filter length changes with pclk (40-83 ns); harmless but not constant | None: follows from F.010107-3 |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010107-1 | Edge interrupt only to start sampling; sample at 10 kHz while moving, stop after 50 ms quiet (low-wake wheel) | 0 CPU while idle; while turning 10,000 samples/s × 30-50 cycles = 0.21-0.35 % of 144 MHz instead of up to ~360 interrupts/s of bounce | RAM ≈ 12 B (state, counters) [D] · code ≈ 100-200 B [D] · cycles as in the gain · battery 0 | C8.05.02 sampling | WORKING (munix@8e4d7b4: services/input/input.c:60-114) |
| O.010107-2 | Poll rarely-changing inputs (charger, jack) from an existing tick instead of arming interrupts | avoids storm risk and IRQ set-up | RAM 4 B per input · code ≈ 16 B · cycles ≈ 10 per tick · battery 0; latency ≤ one tick | C10.05.05 interrupt storms | WORKING |
| O.010107-3 | LS_SYNC = 1 for level sources | glitch-free level interrupts | RAM 0 · code 0 · cycles ≤ 2 pclk latency · battery 0 | A2.07.03 (register use), C8.04.01 | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010107-1 | input state (a missed or doubled key/wheel event) | an asynchronous edge consumed by a re-arm, or a bounce burst counted | plausibility checks (detent counts, key pairing) | next sample corrects the level | R.010107-2/-3 |
| C.010107-2 | CPU availability | a level interrupt on an input held at its active level storms (re-fires on every return) | IRQ rate counter; watchdog | mask, re-enable later | the ISR masks every pending bit it does not own; rate limit (C10.05.05 interrupt storms) |

## 8. Protection and security

- A program that can write GPIO interrupt configuration can create a storm (level type on an input held active); with the watchdog
  clock also gated, a permanent hang until the 8 s hardware cut. Defence: GPIO registers kernel-only; the ISR masks foreign pending
  bits; per-tick rate limit (A2.07.02 rmw and ownership, C10.05.05 interrupt storms). Weakest path: any native code can write the
  GPIO block (no MPU); the effect ends at reset (not persistent) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

> ⚠ **Can make the player unusable until reset:** with the watchdog's clock gated, an interrupt storm keeps the player hung. Holding Power for about 8 s cuts the power and restarts the player.

- The Power key path is hardware-filtered only for wake (≥ 200 µs pulse) and otherwise software-debounced; its 8 s hardware cut is
  outside software entirely and cannot be captured by an app (C8.04.03 eight second wall).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is the GPIO debounce clock really pclk (as the TRM names it)? | **T.01.112-W**: DEBOUNCE on GPIO2_0, feed it the wheel, compare edge counts with debounce on/off | equal counts (a 56 ns filter removes nothing) | fewer edges with debounce: the clock is slower than pclk | § 3.5; F.010107-3 |
| Is GPIO2's interrupt logic clocked in the low-power mode? | **T.01.113-W**: enter the sleep mode with only WAKEUP_CFG0 bit 1 (GPIO2_5 rising) enabled, press the wheel | wakes | no wake: use the pulse wake (CFG1/CFG2) only | E.010107-5; F.010107-8 |
| Push-switch bounce length | **T.03.013-W** (home A1.07.01 contact bounce): sample GPIO2_5 at 100 kHz through 50 presses/releases | bursts < 5 ms | > 10 ms: lengthen the filter | filter length |
| Cause and worst case of the USB artefact | **T.03.028-W**, **T.03.244-B** (home C8.04.02 vbus window) | pulses ≤ ~250 ms | > 500 ms | C-9 |
| τ and T_w of the chip's flops | None: no test can measure them from software, and § 3.2 holds for any τ below ~1 ns at these clocks | — | — | — |

## 10. Cross-links

- **Up:** [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md) — EXT_PORT, LS_SYNC, the
  2-pclk debounce and the wake paths; [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../../chip/07-gpio/01-banks.md) — the three GPIO banks and their interrupt
  lines; [A2.09.01 Mailbox: registers and semantics](../../chip/09-mailbox/01-registers-and-semantics.md) — the cross-core
  doorbell; [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](06-timing-limits-of-synchronous-logic.md) — the setup/hold law and the
  APB / crossing costs.
- **Down:** C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist — the
  software filter for the Power key; C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press
  — masking the PLAYON artefact after USB insertion; C8.04.04 The wake path: one wake per burst, the waking press consumed, Power pressed during power-off
  — the idempotent wake; C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it — burst sampling of
  the wheel; C10.05.05 Interrupt storms: the breaker — rate
  limits against stuck level sources.
- **Sideways:** [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md) — bounce lengths and filter
  theory; [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](../07-electromechanics-and-perception/02-quadrature-encoders.md) — Gray-coded steps that
  tolerate one-sample skew; [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](../09-mathematics/07-concurrency-theory.md) — ordering without relative
  timing; R1.01.09 C-9 The PLAYON mask after a VBUS change
  — the open conflict on the mask length.

## 11. Sources

- RKNanoD TRM V1.0 ch. 19 (pp. 320-326, § 19.4.1), §§ 5.3.3-5.5.2, t2-1, § 3.7, ch. 4 (GRF_SOC_USB_STATUS).
- [S] Dally & Poulton, *Digital Systems Engineering* ch. 10; R. Ginosar, IEEE Design & Test 28(5), 2011; J. Ganssle, "A Guide to
  Debouncing", 2004; AMBA APB specification.
- Device records REC:M5 (2026-11-29), REC:T10 (2026-12-21/22), REC:T24 (2026-12-27).
- munix@8e4d7b4: services/input/input.c:60-114; soc/rknanod/coreclk/coreclk.c:14.
