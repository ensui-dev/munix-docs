# A2.11.04 TIMER: stock quirks

> A2.11.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does the stock firmware V1.7.8 use the TIMER block, and which of its habits must not be copied? **Answer:** stock uses
only ch0, as a 200 µs periodic interrupt (5 kHz) that polls the volume wheel, and relies on mode 0 reloading — the best evidence for the
mode-bit polarity. Its system tick is SysTick (10 ms), not TIMER. The stock timer start ungates **both** counter clocks
and pclk_timer and pulses **both** soft resets for 1 ms each whatever channel is started: starting ch1 would kill a running ch0. It is latent
in V1.7.8 (only ch0 is ever started). Status: **SETTLED** [V stock].

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021104-1 | The stock timer start (channel, period in µs and ns): ungates both counter clocks (0x0B, 0x0C) and pclk_timer (0x8E); pulses both soft resets 1 ms each (0x14, then 0x15) whatever channel is started; selects 24 MHz for the channel; computes the count from the period in 64-bit arithmetic; disables the channel, writes the 64-bit count to LOAD_COUNT0/1 in one store, then unmasks and enables by two read-modify-writes of CONTROLREG; mode bit left 0 | [V] | stock-V1.7.8 |
| F.021104-2 | The stock count read reads CURRENT_VALUE (both words, no carry check), divides by the channel clock; the stock interrupt clear: INTSTATUS = 1 | [V] | — |
| F.021104-3 | The stock key set-up registers its tick handler on IRQ 19, clear pending, enable, starts ch0 with a 200 µs period | [V] | stock-V1.7.8 |
| F.021104-4 | The stock tick handler clears the interrupt and calls the stock wheel poll — the wheel is polled every 200 µs = 5 kHz (24 MHz × 200 µs = 4800 counts); it only clears INTSTATUS and never re-enables, yet the wheel works: mode 0 reloads | [V] [D] [M] | stock-V1.7.8 · wheel works under stock |
| F.021104-5 | Stock's system tick is SysTick 10 ms (the stock SysTick period routine), re-applied after every clock change by the stock clock policy | [V] | stock-V1.7.8 |
| F.021104-6 | Stock boot state: the stock clock and interrupt set-up gates both counter clocks (CLKGATE0 = 0x7FFF1FA4) and holds both in reset (SOFTRST1 = 0xFFFFFE32) until the stock timer start | [V] | stock-V1.7.8 (boot-time gate table) |



## 3. Derivation
**D1. Why the shared-reset defect is latent.** Only one caller starts only ch0 (F.021104-3), so the both-channel reset never hits a running channel. If any
code started ch1 while ch0 polls the wheel, the ch0 reset would stop the wheel poll for 1 ms and leave ch0 disabled afterwards (the reset
returns CONTROLREG to 0). ∎ [D]

**D2. What the stock evidence settles.** F.021104-4 settles the mode-bit polarity on this silicon (0 = reload) against the TRM's
contradictory text ([A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md) F.021101-12); it is the strongest evidence short of T-TM2.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021104-1 | The timer soft resets and counter gates are per channel: pulsing both resets (as stock's start does) stops the other channel | D1 | 0 [D] | the other channel stops | SETTLED (forced by F.021104-1) | C1.01.10 timer contract |
| R.021104-2 | An unchecked two-word read of the asynchronous 64-bit counter can be wrong by up to 2^32 ticks (A2.11.02) | [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md) D1 | 4 APB loads per read instead of 2 [D] | ±179 s time errors | SETTLED (forced by A2.11.02 D1) | C3.03 time |
| R.021104-3 | A periodic polling interrupt (stock: 5 kHz for the wheel) wakes the core 5,000 times a second and defeats WFI | [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](03-alarms.md) O.021103-2 | saves 5,000 interrupts/s (≈ 0.125 % CPU) and lets the core sleep [D] | battery | SETTLED (forced by F.021104-4) | C8 wheel input (C-13, C-53) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.021104-1 | MUNIX booted warm after stock (SYSRESETREQ from stock) | ch0 may still run the 5 kHz poll with line 19 pending → full init (both resets pulsed once at boot, then per channel) | — |



## 6. Optimisations
None: the quirks are defects to avoid, not sources of gain.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021104-1 | a running channel's state | stock-style start of the other channel | the channel stops | restart | R.021104-1 |

## 8. Protection and security
None known: the quirks are reliability defects with no security consequence beyond [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md) § 8.

## 9. Open questions
None new.



## 10. Cross-links
- Up: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md), [A2.00.14 What stock V1.7.8 does with each block](../00-overview/14-stock-behaviour-per-block.md) (stock behaviour per block).
- Down: C1.01.10 Timer: the clock and the alarm (timer contract).
- Sideways: [A2.12.03 Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off](../12-pwm/03-spare-channels.md) (the PWM analogue of the same SDK pattern).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): stock-V1.7.8.
