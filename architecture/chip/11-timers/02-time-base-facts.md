# A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read

> A2.11.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does TIMER ch1 offer as the kernel's clock, how is a consistent 64-bit value read from a counter running on an
asynchronous clock, and why not SysTick? **Answer:** on the 24 MHz select ch1 ticks every **41.67 ns**, wraps its 64 bits after
**24,356 years** and its low word after **178.96 s**; it is crystal-locked, unaffected by the kernel's clock changes, shared by both cores,
and kept across SYSRESETREQ [M REC:T34]. A consistent read takes (H1, L, H2) and accepts it when H1 = H2 — correct provided each 32-bit read returns a
value the counter really held, which depends on read synchronisation (T-TM1); MUNIX adds a second low read within 4096 ticks as a filter.
One checked read costs 4 APB loads ≈ 0.31 µs (core A, 200 MHz) or 0.48 µs (core B, 100 MHz). Drift follows the crystal (≈ 1.7 s/day at
±20 ppm), so wall time is re-synchronised from the RTC chip. SysTick (24-bit, follows every clock change, per core, reset by SYSRESETREQ)
is never the time base. Because a stopped ch1 freezes every timeout and the watchdog does not catch it, the idle task checks that time
advances. Status: **SETTLED** (facts and proof); read synchronisation **[U]** (T-TM1).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021102-1 | Tick = 1 / 24 MHz = 41.67 ns on the 24 MHz select | [D] [V] | CLKSEL2 |
| F.021102-2 | 64-bit wrap: 2^64 / 24·10^6 s = 7.686·10^11 s = 24,356 years — no wrap handling needed for the kernel's life | [D] | — |
| F.021102-3 | 32-bit low-word wrap: 2^32 / 24·10^6 = 178.96 s; code reading only CURRENT_VALUE0 must read at least every 179 s to extend it in software (observe at least every 89 s, a safety factor of 2) | [D] | — |
| F.021102-4 | Slowest legal clock: 24 MHz / 32 = 750 kHz (divider 31, 5-bit field) | [D] [V] | — |
| F.021102-5 | The counter clock is asynchronous to pclk (TRM: "timer_clk … asynchronous to the pclk"); whether the CURRENT_VALUE read path synchronises is not documented | [V] [U] | TRM-RKNanoD-1.0 ch18.5 |
| F.021102-6 | MUNIX `port_now`: up to 8 tries of (H1, L1, L2, H2), accepted when H1 = H2 and L1 − L2 < 4096 (the two low reads within 170 µs); returns ~count; fallback after 8 failures: one unchecked (H, L) pair | [V] | munix@8e4d7b4 (code) |
| F.021102-7 | Cost of one checked read: 4 APB loads = 4 × 15.5 = 62 cycles = 0.31 µs at 200 MHz; 4 × 4.12 = 16.5 cycles = 0.34 µs at 48 MHz; core B 4 × 12.1 = 48 cycles = 0.48 µs at 100 MHz | [D] from [M] | REC:T10 2026-12-21/22 (rows A, G3) |
| F.021102-8 | Drift = (tolerance + temperature + ageing) × elapsed time; with a typical ±20 ppm part (the AP30's 24 MHz part is not identified): 1.73 s per day, 52 s per 30 days | [U] [D] | part |
| F.021102-9 | The audio clock comes from the same crystal through the ACODEC PLL: audio position and TIMER1 drift together. M3b measured the 48 kHz stream at 47,999.7 Hz against TIMER1 = **−6.25 ppm** (−0.3 / 48,000; the record also writes "−4 ppm", which does not follow from its own numbers); the same run's soaks gave −3 … +4 ppm. The ACODEC PLL is integer (56.448 MHz = 24 MHz × 294/125 exactly, A2.24.02), so 0 ppm is expected and the offset is method noise inside the ±15 ppm limit of the method, not a PLL error | [M] [D] | REC:M3b 2026-12-22 |
| F.021102-10 | SysTick: 24-bit reload/current; clock FCLK or STCLK = core clock / (stclk_div + 1) (CLKSEL0 bits 6:4 core A, 10:8 core B), both follow every core-clock change; STCLK must stay below half of FCLK so stclk_div ≥ 2 (reset 3 legal); wrap 2^24 / 200 MHz = 83.9 ms; read on the private PPB (cycles not measured); one per core, counting different clocks; reset by SYSRESETREQ (part of the core's reset domain); SYST_CALIB.TENMS comes from the chip's STCALIB input, very probably CRU_STCLK_CON0/1 (24-bit "stick clk counter", reset 1) | [V] [U] | ARM-DDI0337H ch6, ch8, table 8-7 · TRM-RKNanoD-1.0 p. 53 · v7M B1.5.16 · T-TM4 |
| F.021102-11 | MUNIX SysTick use: 10 kHz wheel sampling on core A while the wheel moves (`input_set_core_hz` recomputes RVR after each core-clock change); core B's 1 ms heartbeat | [V] | munix@8e4d7b4 (code) |
| F.021102-12 | Stock's system tick is SysTick (10 ms, the stock SysTick period routine, re-applied after every clock change by the stock clock policy), not this timer; each re-programming restarts the current tick, so the RAM clock loses up to one tick (10 ms) per change | [V] | stock-V1.7.8 |
| F.021102-13 | A gated clk_timer1 (stray CRU store) freezes `port_now` forever without a fault: every kernel timeout loop using it (I2C, ADC, UART, clk) then spins forever; the idle task may still kick the WDT (**MUNIX, not fixed**), so timeouts need a check that time advances ⚠ **Can make the player unusable until reset:** with clk_timer1 gated every kernel timeout loop spins forever while the idle task may still kick the watchdog, so no watchdog restart comes. Holding Power for about 8 s cuts the power and restarts the player. | [D] [V] | munix@8e4d7b4 (code) |
| F.021102-14 | SCS accesses from unprivileged code fault on the M3 (except STIR when enabled), so SysTick is not an app-reachable clock, while TIMER1 is unless confined (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**) | [V] | v7M-ARM B3.2 |



## 3. Derivation
**D1. The 64-bit read.** *Claim:* the triple (H1 = hi, L = lo, H2 = hi) is consistent when H1 = H2, if each 32-bit read
returns a value the counter really held. *Proof sketch:* the counter counts down; hi changes only when lo passes 0 → 0xFFFF_FFFF, at most
once per 2^32 ticks = 179 s (F.021102-3). If H1 = H2 and the three reads took less than 179 s, no carry happened between the first and the
last read, so L belongs to H1. ∎ *What breaks it:* an individual read returning a value the counter never held — possible if the read path
samples the asynchronous counter without synchronising it to pclk (a binary counter caught mid-transition can show many wrong bits)
(F.021102-5). What MUNIX's extra check L1 − L2 < 4096 guarantees is an error bound, not a probability: a torn value sampled mid-transition mixes old and new bits, many torn values differ from the truth by less than 4,096 and pass, others fail; an accepted pair is within |L − true| < 4,096 ticks (**170.7 µs**) and may be non-monotonic, so readers must clamp to the last returned value (monotonic clamp). The earlier "≈ 1 − 4096/2^32" figure assumed a torn read uniform over 2^32 and is withdrawn. T-TM1 decides
whether the check is needed.

**D2. Why ch1 and not SysTick is the time base (rule R-TM1).** ch1 is (a) crystal-locked, (b) unaffected by the kernel's own clock
changes, (c) shared by both cores (core-A and core-B timestamps directly comparable, which the audio position logic needs), (d) wide
enough never to wrap, (e) kept across a software restart [M REC:T34]. SysTick fails (a), (b), (c), (d) (83.9 ms at 200 MHz) and (e)
(F.021102-10). ∎

**D3. Why the idle task must check that time advances.** From F.021102-13 a frozen ch1 hangs every timeout loop while the idle task may
keep kicking the watchdog (it need not call `port_now`), so neither the WDT nor the timeouts detect it (**MUNIX, not fixed**): no hardware reports it, so the idle task checks that time advances. Comparing two `port_now` reads
1 ms apart by SysTick in the idle task (or in the WDT handler: has `port_now` advanced since the last kick?) detects it; ~10
instructions per idle pass. On detection: restart the channel and add the last good value as an offset so time stays monotonic.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021102-1 | SysTick counts the core clock (FCLK or STCLK = core clock / divider), which changes with every clock change and differs between cores; TIMER ch1 on the 24 MHz select is the only counter independent of both | D2 | 0 [D] | time jumps with every clock change; cores disagree | SETTLED (forced by F.021102-1..-10, D1-D3) | C3.03 time (time base); C1.01.10 |
| R.021102-2 | The 64-bit value is read as two 32-bit words from an asynchronous counter: an unchecked pair can be wrong by up to 2^32 ticks (≈ 179 s); a reload or reconfiguration of ch1 is a time jump | D1 | 4 APB loads per checked read (62 cycles at 200 MHz; 0.34 µs at 48 MHz) [D] | torn or jumping time | SETTLED (forced by F.021102-1..-10, D1-D3) | C3.03 time |
| R.021102-3 | A gated or reset TIMER block freezes time silently (reads keep the old value, REC:T22): only a check that the clock advances shows it | D3 | 2 clock reads per idle check [D] | silent freeze of every timeout | SETTLED (forced by F.021102-1..-10, D1-D3) | C10.04.03 blind spots |
| R.021102-4 | A checked read that keeps failing has no correct value to return: the last good value is the only monotonic one | D1 | one compare + store per read (monotonic clamp) [D] | a 179 s time jump | SETTLED (forced by F.021102-1..-10, D1-D3) | C3.03 time |
| R.021102-5 | The 24 MHz crystal drifts (≈ 20 ppm ≈ 1.7 s/day): intervals are exact to it, wall time needs an external anchor (the RTC chip) | F.021102-8 | one RTC read per resync (≈ 0.2 ms of I2C) [D] | 1.7 s/day drift | SETTLED (forced by F.021102-1..-10, D1-D3) | C3.03.06 wall clock |
| R.021102-6 | A 41.7 ns-resolution counter readable by apps is a fine timing channel: it lets them time other activity finely (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**) | § 8 | ≈ 10 cycles per app time call [D] | fine timing side channel (apps timing other activity) | WORKING | C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.021102-1 | `port_now` called with interrupts masked for > 179 s | H1 = H2 check still works (independent of read frequency) | — |
| E.021102-2 | A torn single read (if T-TM1 shows they exist) | keep the L1/L2 check; fall back to the last good value | T.02.315-D |
| E.021102-3 | Clock gated or channel reset by a stray CRU store | time stops (gate) or jumps to ~0 = 2^64 − 1 (reset) | — |
| E.021102-4 | PD_LOGIC power-down (chip sleep) | counter lost → offset from the RTC | — |
| E.021102-5 | Watchdog reset | ch1 reset (expected) → time restarts; the record in PMU-SRAM carries the old value | T.02.010-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.021102-1 | Low-word-only reads for intervals < 179 s (unsigned subtraction is exact) | 1 APB read (15.5 cycles at 200 MHz) instead of 4 (62): ~46 cycles per poll | must never be used for absolute time | high [D] | applies to every driver polling loop (I2C, ADC, UART) | adopted by C3.03 (low-word reads for intervals < 179 s) |
| O.021102-2 | Keep the clock across a software restart: skip the ch1 reset pulse after SYSRESETREQ (PMU-SRAM marker written just before the reset) | continuous monotonic time ("uptime since power-on", audio resync after a crash-restart) | a marker check; risk: a corrupted LOAD from the previous image (rewrite LOAD only if disabled) | medium [M T34] | marker | pending in C3.03 / B4 hand-over record (clock kept across a restart) |
| O.021102-3 | Read the clock once per kernel entry | fewer APB reads | — (MUNIX does) | high | — | adopted by C3.03 (one read per kernel entry) |
| O.021102-4 | Core B: SysTick for local time, TIMER1 only to stamp events core A compares | saves 48 cycles per local read | two time domains on core B | high | — | pending in C3.06 dispatcher (local time) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021102-1 | monotonic time (kernel state) | stray CRU/TIMER write; torn read | clock-advance check; L1/L2 check | restart with offset | R.021102-2, -3 |
| C.021102-2 | timestamps in persistent data (file times, logs) | wrong time base after a clock fault | sanity window against the RTC at boot | discard / re-stamp | R.021102-5 |
| C.021102-3 | audio position / A-V sync | wrong TIMER rate | compare with the I2S frame count over 1 s (both crystal-derived: must agree to a few ppm; −6.25 ppm measured, F.021102-9) | resync position | CRU owner table |

## 8. Protection and security
TIMER1 gives 41.67 ns resolution to anyone who can read it. A hostile app with a precise clock can measure contention between cores and
masters (no cache, but per-RAM-port contention) to infer what core B or a driver does (key presses through ADC/IRQ activity,
decode load per track) **app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**. Defence: R.021102-6 (cost one call ~30 cycles; removes the fine clock). SysTick is not app-reachable
(F.021102-14). Reach of the block itself: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md) § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| T-TM1: is a CURRENT_VALUE read synchronised to pclk? Read ch1 CURRENT_VALUE0 10^7 times back to back with interrupts masked; count pairs whose difference is not in [0, 64] ticks | T.02.315-D | 0 bad pairs (each read 2 pclk ≈ 2 ticks apart) | any pair with a large or negative difference: keep the L1/L2 check forever | whether R.021102-2 needs the extra check |
| T-TM4: do CRU_STCLK_CON0/1 feed SYST_CALIB.TENMS? Write CRU_STCLK_CON0 = 0x123456, read SYST_CALIB on core A | T.02.057-W | SYST_CALIB & 0xFFFFFF = 0x123456 | unchanged | SysTick calibration source |
| T-TM5: does a watchdog reset reset the timer? | T.02.010-W | CONTROLREG = 0, counter = 0 | still counting (WDT reset narrower than fig. 3-5) | O.021102-2 across WDT resets |



## 10. Cross-links
- Up: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md) (the block), [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) (clock domains), [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../../physics/03-clocks-and-oscillators/01-crystal-oscillators.md) (crystal oscillators).
- Down: C3.03.01 The time base: one crystal-locked TIMER channel for both cores (time base), C3.03.03 SysTick's role: wheel sampler while the wheel moves, profiling counter otherwise (SysTick role), C3.03.04 Time units: one clock read per kernel entry; every timeout in µs from the 24 MHz timer (time units), C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time (wall clock), C7.00.02 Clock domains in the sound path (audio clock domains).
- Sideways: [A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md) (SysTick), [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](03-alarms.md) (alarms), R1.01.13 C-13 SysTick's role: profiling counter only, or the wheel sampler (C-13).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, munix@8e4d7b4, REC:M3b, ARM-DDI0337H, stock-V1.7.8, REC:T34.
