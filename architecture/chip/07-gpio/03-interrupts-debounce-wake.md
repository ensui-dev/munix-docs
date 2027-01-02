# A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source

> A2.07.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how do GPIO pin interrupts behave, what does the hardware debounce filter, and which pins can wake the chip? **Answer:** each
instance ORs its pins' enabled, unmasked status into **one level line, active high** (GPIO0 → 38, GPIO1 → 37, GPIO2 → 36), with no mask of its
own. Per pin: enable, mask, level/edge, polarity (one at a time: no both-edge mode), optional debounce. **Edge** interrupts are cleared by
writing 1 to PORT_EOI; **level** interrupts cannot be cleared at the GPIO — the source must go away or the pin must be masked before the ISR
returns, or the line re-fires forever (a storm that only the watchdog ends, and not even that if the WDT clock is gated). The debounce needs the
input stable for **2 pclk periods** (40 ns at 50 MHz, 56 ns at T-144's pclk 36, 80 ns at 25 MHz): it removes only EMI spikes, not contact bounce (0.1-10 ms), so contacts are debounced by
sampling in software. Edge detection runs on pclk: edges while pclk is gated are lost. **GPIO2 is the only wake source** of the chip's low-power
mode (edge pulses ≥ 200 µs through the PMU, or the GPIO2 combined interrupt). Whether lines 36-38 also reach core B is unmeasured (core B keeps
them disabled). Facts **SETTLED** [V TRM ch19, ch5]; debounce clock, core-B reach, sleep-mode clocking **[U]**; rules **WORKING**; the wheel
sampler's timer is **WORKING C-13**; the wheel rules follow C-53 / C-54 / C-55 and the stuck-PLAYON threshold C-52.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020703-1 | Lines: GPIO0 → 38, GPIO1 → 37, GPIO2 → 36; level, active high, not programmable at the NVIC side | [V] | TRM-RKNanoD-1.0 table 2-1 |
| F.020703-2 | Which of lines 36-38 also reach core B is **not measured**: M3b found lines 6, 11, 12, 19, 20 on core B and did not test 36-38; treat them as possibly visible to both cores | [M] [U] → T.02.056-W | REC:M3b |
| F.020703-3 | Per pin: INTEN (1 = interrupt source; ignored while DDR = 1), INTMASK (1 = masked; reset all unmasked but nothing enabled), INTTYPE_LEVEL (0 = level, 1 = edge), INT_POLARITY (0 = active low / falling, 1 = active high / rising), DEBOUNCE (1 = input must be stable for 2 debounce periods); INT_STATUS = raw & enabled & unmasked (RO); INT_RAWSTATUS before masking (RO); PORT_EOI write-1-to-clear edge interrupts (status + raw); LS_SYNC bit 0 synchronises level interrupts to pclk (costs ≤ 2 pclk of latency) | [V] | TRM-RKNanoD-1.0 p. 324-325 |
| F.020703-4 | The combined line is the OR of INT_STATUS; it has no mask of its own | [V] | TRM-RKNanoD-1.0 p. 324 |
| F.020703-5 | **Clearing:** edge interrupts by writing 1 to the bit in PORT_EOI; level interrupts cannot be cleared at the GPIO: the source must go away, or the bit must be masked / disabled before the ISR returns, else the line re-fires forever | [V] | TRM-RKNanoD-1.0 p. 324-325 |
| F.020703-6 | Switching a pin to output keeps a pending interrupt but generates no new ones | [V] | TRM-RKNanoD-1.0 p. 324 |
| F.020703-7 | "All interrupts are cleared when the I/O port is not configured for interrupts" (EOI description): clearing INTEN for a pin discards its pending edge | [V] | TRM-RKNanoD-1.0 p. 323 |
| F.020703-8 | Program type and polarity **before** enabling "to prevent spurious glitches" | [V] | TRM-RKNanoD-1.0 p. 325 |
| F.020703-9 | One polarity at a time: no both-edge mode; polarity flipped per edge works | [V] [M] | TRM-RKNanoD-1.0 ch19 · REC:M5 |
| F.020703-10 | **Debounce clock = pclk** ("debounce clock (pclk)", ch19.4.1); the DW IP normally has a separate slow `dbclk`, so this is a Rockchip wiring choice; another reading of the same TRM text is "an external clock, which clock is [U]" | [V] [S] [U] → T.02.232-W | TRM-RKNanoD-1.0 ch19.4.1 p. 325 · DW configurations |
| F.020703-11 | Edge detection is synchronised to pclk; level interrupts optionally (LS_SYNC). "pclk_intr" named in LS_SYNC (p. 324) exists nowhere else; read as pclk. Gating a GPIO block's pclk stops edge detection: edges while gated are lost | [V] [D] | TRM-RKNanoD-1.0 p. 325 |
| F.020703-12 | **Wake:** GPIO2 is the only wake source of the chip's low-power mode: per-pin edge pulses ≥ 200 µs through PMU_WAKEUP_CFG1 (rising, one byte per port A-D) / CFG2 (falling), or the GPIO2 combined interrupt through WAKEUP_CFG0 bit 1. In that mode GPIO2's interrupt logic must be clocked; which clock it gets is not documented | [V] [U] → T.02.231-W | TRM-RKNanoD-1.0 ch5.3.3, 5.4, 5.5.2 fig. 5-4 p. 112 |
| F.020703-13 | Stock's GPIO dispatcher reads INT_STATUS (+0x40), writes EOI (+0x4C) and calls per-pin handlers from a table of 28 slots per bank (although only 26/12/18 pins are bonded); only **IRQ 36 (GPIO2)** is registered, at start-up. EOI has no effect on level sources, so a level source would storm unless its handler masks it | [V] [D] | stock-V1.7.8 · NOTES:specs |
| F.020703-14 | Stock polls the wheel (its wheel poll routine, GPIO2_0, 2_9) at 5 kHz (TIMER0 every 200 µs) plus every 10 ms key tick | [V] | stock-V1.7.8 |
| F.020703-15 | munix@8e4d7b4 `services/input/input.c`: wheel edges on GPIO2_0/2_9: mask → edge type → polarity = opposite of the resting level → EOI → INTEN → unmask; re-check EXT_PORT after arming ("moved while arming"); IRQ 36 at `PRIO_FAST` (0x20); one interrupt per movement burst, then 10 kHz sampling on SysTick (edges masked) until 50 ms of quiet (`input.c:59-66`, `INPUT_WHEEL_HZ` 10,000); no storm guard for non-wheel bits ([E], emulator run) **MUNIX, not fixed** | [V] [E] | munix@8e4d7b4 |
| F.020703-16 | Wheel on the SoC side: phases A = GPIO2_0 (ball B5), B = GPIO2_9 (C5), PMU domain, read with the SoC pulls disabled and still clean (the board has external pull-ups). The encoder's own behaviour lives with the chip: [A3.09.01 ALPS wheel: mechanics and states](../../board/09-alps-wheel/01-mechanics-and-states.md) and [A3.09.02 ALPS wheel: contact bounce](../../board/09-alps-wheel/02-bounce.md); the figures this page uses, as a board statement: 12 detents per revolution, one detent toggles each phase once (2 states of a ×4 decoder), rest mostly at A = B; bounce up to 7 extra edges per detent on A (39 on B once), edges as close as **2 µs**; raw edge interrupts count 3-5× the sampled edges; a 10 kHz sampled ×4 decoder lost no step, also in fast spins | [V] pins · [D from A3.09.01, A3.09.02] encoder figures | REC:T12 · REC:M5 |
| F.020703-17 | A storm on GPIO2 (level interrupt on a held input) starves core A until the watchdog (a storm masks both watchdog kick paths, idle and timer, C-33); with the WDT clock also gated: a hang that only the 8 s Power hold ends (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable until reset:** an interrupt storm with the watchdog's clock also gated keeps core A in its handler and no watchdog restart comes. Holding Power for about 8 s cuts the power and restarts the player. | [E] | emulator test |



## 3. Derivation
**D1. Hardware debounce is not contact debouncing.** The GPIO debounce needs a level stable for 2 debounce-clock periods
(F.020703-3). With pclk = 50 MHz: 2 × 20 ns = 40 ns; at T-144's pclk 36 MHz: 56 ns; at 25 MHz (200/÷8): 80 ns; at 24 MHz: 83 ns. Mechanical contact bounce lasts 0.1-10 ms [S general switch data; M M5:
the ladder code settles in 13 ms; raw wheel edge counting over-counts bounce 3-5×]. Ratio ≥ 1.2·10^3 (0.1 ms / 83 ns) up to 2.5·10^5 (10 ms / 40 ns): the hardware debounce removes only EMI spikes.
Contact debouncing must be done in software by sampling (M5's ×4 decoder at 10 kHz, 20 ms key debounce) [M REC:M5, REC:M5b]. ∎ Physics: [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../../physics/07-electromechanics-and-perception/01-contact-bounce.md).
What would refute it: T.02.232-W showing fewer edges with debounce on (the clock is slower than pclk).

**D2. Wheel sampling bound.** A sampled decoder misses a step only if a valid state lasts less than one sample period after its
bounce has died: T_s < t_state,min − t_bounce,max, and the decoder must see each state at least once. At a fast spin: 2 states per detent × 12
detents = 24 states per revolution; a 5 rev/s flick [U, plausible human maximum] gives 120 states/s → t_state ≈ 8.3 ms average; a detented
encoder's phase offset makes some states shorter, a quarter to half of that [S]. With t_state,min ≈ 2 ms and t_bounce,max ≈ 1 ms: T_s < 1 ms →
**≥ 1 kHz suffices; 5-10 kHz is a 5-10× margin**. A sample in which both phases changed is the "lost step" signature (INVALID): a health metric.
∎ Decoder home C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it.

**D3. Interrupt load: edges vs bursts.** One detent = 2 phase edges; ~3 rev/s gives 72 edges/s nominal, × 3-5 with
bounce ≈ 360 interrupts/s at most if edge interrupts stayed armed. Continuous sampling at 10 kHz costs 10 kHz × (exception entry/exit ≈ 24-30
cycles + ≈ 30-60 cycles of work) ≈ 0.5-0.9 M cycles/s: 0.3-0.5 % of 200 MHz, 0.4-0.6 % of T-144's 144 MHz, 1.5-2.5 % of 36 MHz,
2-4 % at 24 MHz, and the core can never sleep longer than 100 µs. munix@8e4d7b4's low-wake design takes **one** interrupt per movement
burst, then samples (edges masked) until quiet: while turning ≈ 0.3-0.5 M cycles/s (~30-50 cycles per sample, 1 EXT_PORT read + table
step) ≈ 0.2 % of 200 MHz, 0.3 % of 144 MHz, 1 % of 36 MHz, 0 when idle [D].

**D4. The arming race and its cure.** Arming is INTMASK |= m → type / polarity → EOI = m → INTEN |= m → INTMASK &= ~m. An edge
arriving between the mask and the EOI is cleared by the EOI and lost; an edge while INTEN is being cleared is discarded (F.020703-7). Cure: after
arming, re-read EXT_PORT and compare with the expected resting level; if the level already moved, mask again and handle it by polling (input.c does);
after disarming, sample the level. ∎ Each RMW of INTMASK / INTEN / type / polarity in the bank critical section ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md)).

**D5. Why a level source storms and how to bound it (F.020703-5).** A level source at its active level keeps INT_STATUS set; the NVIC line
is level too; returning from the ISR re-enters it at once (tail-chain). If the handler clears only its own bits, a foreign enabled bit keeps the
line high forever. Bound: every GPIO ISR masks every pending bit it does not own before returning and counts interrupts per tick; a level source
that never clears is masked and re-enabled from a timer after the level returned [D].

**D6. Wake pulse.** GPIO2 pulse wake needs ≥ 200 µs: a key press (tens of ms) qualifies; a bouncing wheel edge (µs
scale, F.020703-16) may not; the GPIO2-interrupt wake (CFG0 bit 1) has no stated minimum [U].

**D7. The wheel rules the GPIO side must support (C-53, C-54, C-55).** The burst samples at **10 kHz** (a 10× margin over the 1 kHz
bound of D2) and stops after **50 ms without a change**, then re-arms the edge interrupts (C-53). While the wheel's push switch is held,
the **whole wheel line** is masked, not only volume-up (C-54); the mask window runs **from the press edge to 100 ms after release**, not a
symmetric ±W around the edge (C-55). The GPIO facts that make this possible: edges re-armable per pin (D4), polarity per edge (F.020703-9),
the push switch on PLAYON (GPIO2_5) readable at any time through EXT_PORT. The rules themselves live in
C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020703-1 | Arm a pin interrupt only through the kernel: INTMASK \|= m → INTTYPE_LEVEL / INT_POLARITY → EOI = m → INTEN \|= m → INTMASK &= ~m → re-read EXT_PORT against the expected resting level (if it moved: mask again and poll); all RMWs inside the bank critical section | D4; F.020703-8 | RAM 0 · code ≈ 30-40 B · 5 RMW/stores + 1 EXT_PORT read per arm (≈ 12 pclk ≈ 0.5 µs at pclk 25, 0.33 µs at 36) · battery 0 | lost edges; spurious interrupts | WORKING | C1.01.05 GPIO (arm operation); C8.05.02 wheel sampling |
| R.020703-2 | Level sources are cleared at the source or masked before the ISR returns; every GPIO ISR masks every pending bit it does not own; an interrupt-rate counter per tick masks a storming source and logs | D5 | RAM 4 B per line (rate counter) · code ≈ 20-30 B · a few cycles per interrupt · battery 0 | interrupt storm (core A starves; with WDT gated a permanent hang) | WORKING | C10.05.05 interrupt storms: the breaker; C3.01.06 storms and minimum inter-arrival |
| R.020703-3 | At boot, before enabling NVIC 36-38: INTEN = 0, INTMASK = all, EOI = all, DEBOUNCE = 0, LS_SYNC = 1 on every bank, then clear NVIC pending 36-38 (the loader keeps NVIC pending bits; a warm reset keeps GPIO interrupt configuration) | F.020703-6/-7 | RAM 0 · code ≈ 40 B · ≈ 15 APB stores + 1 NVIC store once per boot · battery 0 | a foreign image's armed pin fires into our handlers | WORKING | B3.02.07 first set-up: interrupts, vectors, debug; B3.02.04 first set-up: pins |
| R.020703-4 | DEBOUNCE stays 0 (useless for mechanical contacts, drops sources shorter than 2 pclk periods); contacts are debounced by software sampling | D1 | 0 · 0 · 0 · 0 (reset value kept) | none harmful; false confidence | SETTLED (forced by D1) | C8.04.01 power-key software debounce; C8.05.02 wheel sampling |
| R.020703-5 | Raw edge counting over-counts the wheel's bounce 3-5× (F.020703-16), and a sampled decoder needs ≥ 1 kHz (D2); so GPIO2 edge interrupts on both phases (polarity flipped per edge) only **start** a sampling burst: sample at **10 kHz**, ×4 decode, stop after **50 ms** without a change, re-arm the edge interrupts; never count raw edges | D2, D3, D7; C-13, C-53 | RAM ≈ 16 B (burst state) · code ≈ 150-250 B [E] · 0 cycles idle, ≈ 0.3-0.5 M cycles/s while turning (≈ 0.2-0.35 % at 144-200 MHz, 1 % at 36) · battery: no wake-ups while idle | bounce miscounts; idle CPU cost | WORKING C-53 | C8.05.02 wheel sampling; C3.03.03 SysTick's role |
| R.020703-6 | Core B keeps lines 36-38 disabled | F.020703-2 | 0 · 0 · 0 · 0 | core B servicing (or storming on) a core-A source | WORKING | C3.06.02 dispatcher; C1.00.06 block ownership table |
| R.020703-7 | Wake sources of the low-power mode are GPIO2 pins only (power key GPIO2_5, wheel GPIO2_0/2_9); key presses qualify for the ≥ 200 µs pulse wake, wheel edges may not; the ladder keys (ADC), card detect and the 3.5 mm detect cannot wake | D6; F.020703-12 | 0 · 0 · 0 · 0 (a fact for the wake design) | a wake source that never fires | SETTLED (forced by F.020703-12) | C4.05.01 power-state machine; C8.04.04 wake path |
| R.020703-8 | Rarely-changing inputs (charger STAT, jack detects) are polled from an existing tick rather than armed as interrupts, unless they are wake or mute-at-once sources (jack edge → mute at once, C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request) | D5 | RAM 0 · code 0 extra (the tick exists) · one EXT_PORT read per tick (2 pclk) · battery 0 | storm risk and IRQ setup for no gain | WORKING | C4.04.05 charge indication; C7.09.03 headphone plug |
| R.020703-9 | GPIO2's pclk is never gated while a GPIO2 edge source is armed (edges while gated are lost) | F.020703-11 | 0 · ≈ 8 B (deny-list bit) · 1-2 cycles per CRU write · battery: pclk_gpio2 stays on | missed power-key or wheel edges | WORKING | B5.00.03 register-ownership table of the door; C10.02.02 clock death |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020703-1 | Interrupt arrives between INTMASK and EOI in the arm sequence | the EOI clears it: the edge is lost; re-read EXT_PORT after arming | — |
| E.020703-2 | Edge interrupt while INTEN is being cleared | pending edge discarded; sample the level after disarming | — |
| E.020703-3 | Level source that never clears (stuck jack switch, charger pin) | storm: mask in the ISR; re-enable from a timer after the level returned | — |
| E.020703-4 | Warm reset with an interrupt configured and pending | NVIC pending kept by the loader, GPIO pending kept: R.020703-3 before enabling any line | — |
| E.020703-5 | Wheel turned while the wheel press is held | the whole wheel line masked by the input service from the press edge to 100 ms after release (C-54, C-55; the 100 ms from REC:M5b [M]); an input-service rule, not a GPIO matter | — |
| E.020703-6 | Encoder wear: bounce grows with age | the INVALID counter and an adaptive burst rate catch it | the burst-vs-polling test of C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it |
| E.020703-7 | ESD into the wheel (metal knob) | spurious edges; the sampled decoder rejects single spikes unless they fall exactly on two consecutive samples | — |
| E.020703-8 | Stock-style dispatcher (EOI for every pending bit, 28 slots per bank) used with a level source | EOI does nothing to it: storm unless the handler masks (F.020703-13) | — |
| E.020703-9 | PLAYON goes high for ≈ 197 ms after VBUS insertion with nobody touching the wheel (2 of 3 insertions) | a GPIO2_5 edge interrupt would report a false press: the input service's VBUS window applies (C-9, C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press) | the VBUS-pulse test of C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020703-1 | Low-wake wheel (edge IRQ → sampling → re-arm) | 0 CPU while idle instead of 10 kHz SysTick (0.3-0.5 % at 200 MHz, 0.4-0.6 % at 144, 2-4 % at 24 MHz, no sleep longer than 100 µs) | burst state machine | high (done in munix@8e4d7b4) | R.020703-5 | adopted by C8.05.02 wheel sampling (C-53); price: ≈ 16 B RAM · ≈ 150-250 B code · 0 CPU idle · battery: no 10 kHz wake-ups |
| O.020703-2 | LS_SYNC = 1 for level sources | glitch-free level interrupts | ≤ 2 pclk latency | high | — | adopted by B3.02.07 first set-up (LS_SYNC = 1 on every bank, R.020703-3); price: 0 · ≤ 2 pclk latency per level interrupt |
| O.020703-3 | Poll rarely-changing inputs from an existing tick instead of arming interrupts | avoids storm risk and IRQ setup | ≤ one tick latency | high | R.020703-8 | adopted by C4.04.05 charge indication and C7.09.03 headphone plug (polled except mute-at-once edges); price: ≤ one tick latency · 2 pclk per tick |
| O.020703-4 | Burst rate 2-5 kHz instead of 10 kHz | 2-5× fewer samples while turning | margin drops from 10× to 2-5× over the 1 kHz bound | medium | the burst-vs-polling test of C8.05.02 | rejected by C8.05.02 wheel sampling: C-53 keeps 10 kHz (10× margin over the 1 kHz bound; the measured decoder lost no step at 10 kHz); price had been: 2-5× fewer samples, margin 2-5× |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020703-1 | interrupt configuration | stray store enabling a level source | IRQ rate counter | mask, log | R.020703-2; kernel-only GPIO |
| C.020703-2 | availability (core A time) | storm on IRQ 36 (hostile or buggy) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | rate counter; watchdog if the idle task starves | watchdog reset (unless the WDT clock is gated: [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md)) | R.020703-2; WDT gate refused by the CRU owner |

## 8. Protection and security
A storm is a denial of service reachable by any code that can write a GPIO interrupt register ([E], emulator run) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; with the watchdog's clock also
gated it becomes a permanent hang, so the storm defence depends on the CRU guard too ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)). Defence: kernel-only GPIO (confined apps and
VM modules cannot form the address), ISR masks foreign bits, rate limit per tick (a few cycles), watchdog kicked by the health path from idle and from the timer path (a storm masks both, C-33) ([A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md)).

> ⚠ **Can make the player unusable until reset:** an interrupt storm with the watchdog's clock also gated keeps core A in its handler and no watchdog restart comes. Holding Power for about 8 s cuts the power and restarts the player.

Inputs carry no data; their security relevance is denial of service (a stuck key) and the hardware 8 s cut, always available to a person holding
the device. A stuck PLAYON (ESD, mux error, leakage) is detected as "PLAYON high > 12 s but no cut happened" (C-52; impossible with a real
press: the cut fires at ~8 s, repeats ~10.5 s apart while held) → treat PLAYON as broken, power-off by POWERHOLD only, report [D from M] (C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Do lines 36-38 reach core B? | T.02.056-W ([A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md)) | either answer is the result (M3b method) | — | R.020703-6 necessity |
| Is the GPIO2 interrupt logic clocked in the chip's low-power mode?: enter the sleep mode with only WAKEUP_CFG0 bit 1 (GPIO2 interrupt, GPIO2_5 rising) enabled, press the wheel | T.02.231-W | wakes | no wake: use the pulse wake (CFG1/CFG2) only | a future sleep manager's wake design ([A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md)) |
| Debounce clock really pclk?: DEBOUNCE on GPIO2_0, feed it the wheel, compare edge counts with debounce on/off | T.02.232-W | equal counts (40 ns filter removes nothing) | fewer edges with debounce: the clock is slower than pclk | D1; R.020703-4 |
| Burst decoding vs 10 kHz polling | owned by C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it | same step count | missed steps | R.020703-5 rate |
| PLAYON pull-down vs VBUS pulses | owned by C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press | pulses vanish with the 41 kΩ pull-down | pulses remain | E.020703-9 |



## 10. Cross-links
- Up: [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](01-banks.md) (registers), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (lines 36-38, core-B reach), [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md) (sleep flow, wake registers), [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../../physics/07-electromechanics-and-perception/01-contact-bounce.md) (contact bounce),
  [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](../../physics/07-electromechanics-and-perception/02-quadrature-encoders.md) (quadrature encoders).
- Down: C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist (power-key debounce and chords), C8.04.04 The wake path: one wake per burst, the waking press consumed, Power pressed during power-off (wake path), C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it (wheel sampling), C3.01.06 Storms and minimum inter-arrival: every line has a spacing bound (storms and
  inter-arrival), C10.05.05 Interrupt storms: the breaker (interrupt storms), C3.03.03 SysTick's role: wheel sampler while the wheel moves, profiling counter otherwise (SysTick role, C-13).
- Sideways: [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md) (RMW of interrupt registers), [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../06-grf/06-io-domains.md) (PMU domain = wake domain), [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md) (watchdog clocking vs storms),
  R1.01.13 C-13 SysTick's role: profiling counter only, or the wheel sampler (C-13).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3b, REC:M5, stock-V1.7.8, REC:T12, munix@8e4d7b4, REC:M5b.
