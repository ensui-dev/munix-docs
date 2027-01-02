# A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness

> A2.11.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does the kernel get a hardware interrupt at a chosen future time, how late can it be, and what limits the spacing of
two alarms? **Answer:** the block has no compare register: an alarm is a **countdown** — disable ch0, clear INTSTATUS, load
`when − now` (at least 1 tick), enable with the interrupt unmasked; at zero line 19 fires. The alarm can only be late, never early.
Hardware lateness is ≈ 0.5 µs (programming) + 0.08-0.13 µs (synchroniser) + 21-26 cycles (entry/exit); the measured end-to-end maximum
including scheduling is **20.8 µs** over 200 wake-ups of a 10 ms timer; the hardware part (IRQ entry + exit) is 21.0 / 26.0 cycles measured at 48 / 200 MHz (T10) — the Arm figure of 12 cycles holds only on zero-wait memory — i.e. ≈ 0.4-0.7 µs at M2's clock, so masking and the scheduler dominate by ≈ 30×, not by two orders of magnitude.
Alarms closer than the handler's own cost are served by one entry that runs every due timer (T.02.322-H checks the interface); a deadline in
the past loads 1. Because a lost ch0 interrupt would leave the system looking hung while idle still kicks the watchdog, every kernel entry
checks that the earliest deadline is not overdue by more than a bound. Status: mechanism **SETTLED** [V]; off-by-one and the synchroniser
delay **[U]** (T-TM3).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021103-1 | The block has LOAD/CURRENT/CONTROL/INTSTATUS only — no compare or match register; a deadline is a countdown from LOAD | [V] | TRM-RKNanoD-1.0 ch18.4 |
| F.021103-2 | MUNIX `port_deadline` (ktime.c:66-76): disable, clear status, load (when − now, at least 1), enable + unmask (mode 0); `rk_irq19_handler`: disable, clear status, `k_timer_isr` | [V] | munix@8e4d7b4 (code) |
| F.021103-3 | `d = when − now` can be close to 2^64 for a far-future `when`: harmless (the counter takes 24,356 years); `now` is read before the five stores, so the deadline can only be late, never early | [D] | — |
| F.021103-4 | Lateness terms: t_prog = read `now` to the enabling store = 5 APB stores + call overhead ≈ 5 × 15.5 + ~20 ≈ 100 cycles = 0.5 µs at 200 MHz; t_sync = enable crossing into the timer_clk domain ≈ 2-3 counter clocks = 0.08-0.13 µs [U: typical two-flop synchroniser]; t_irq = exception entry 12 cycles + bus wait, measured 21-26 cycles entry + return; t_mask = longest time line 19 is masked (unbounded by hardware) | [D from M T10 H8] [U] [M] | REC:T10 |
| F.021103-5 | Measured end to end including scheduling: max 20.8 µs over 200 wake-ups of a 10 ms timer; the hardware entry + exit alone is 21.0 cycles at 48 MHz and 26.0 at 200 MHz (T10), the DDI 0337H figure 12 cycles only with zero-wait memory | [M] [V] | REC:M2 · REC:T10 2026-12-21/22 · ARM-DDI0337H (interrupt latency) |
| F.021103-6 | Whether a period is LOAD or LOAD + 1 ticks is not documented. Measured for a channel started with a given count, in both modes: **0 never expires** (not within 1 ms), **1 expires at once** (before the first poll), 2400 (100 µs at 24 MHz) rang 101.3 to 101.8 µs after the start | [U] (period) / [M REC:T43, one unit] | REC:T43 |
| F.021103-7 | In mode 0 a handler delayed longer than the period finds the counter reloaded and counting again; INTSTATUS stays set (one bit): the number of expiries cannot be counted | [V] [D] | TRM-RKNanoD-1.0 ch18.3 |
| F.021103-8 | A tiny LOAD in mode 0 gives a 24 MHz/(N+1) interrupt storm (N = 1: ≈ 12 M interrupts/s; LOAD 0 never expires, F.021103-6) | [D] | — |
| F.021103-9 | The block gates its counter clock while disabled, so ch0 between deadlines costs only leakage; no energy figure for the block exists | [V] [U] | TRM-RKNanoD-1.0 ch18.5 |
| F.021103-10 | Stock's 5 kHz ch0 wheel poll costs 5000 × ~50 cycles = 250 k cycles/s ≈ 0.125 % of 200 MHz, plus wake-ups that defeat WFI; MUNIX samples only while the wheel moves (low-wake mode) | [D] [V] | munix@8e4d7b4 (code) |



## 3. Derivation
**D1. Never early.** After the enabling store, the counter needs LOAD ticks to reach 0 (plus the synchroniser), and LOAD ≥ when − now with
`now` read before the stores; so the interrupt cannot precede `when`. ∎ [D]

**D2. Lateness bound.** L = t_prog + t_sync + t_irq + t_mask (F.021103-4). The hardware terms sum to < 1 µs at 200 MHz; the measured 20.8 µs
(F.021103-5) is dominated by t_mask and the scheduler, so the alarm's precision is set by the kernel's masking discipline (BASEPRI ceilings,
C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values), not by the timer.

**D3. Spacing.** For two alarms closer than the handler's own cost (T → 0): one hardware deadline is armed for the earliest;
the handler runs every timer that is due at its entry (MUNIX's timer handler, `kernel/src` `k_timer_isr`) and re-arms for the next future one; periodic timers that fell
behind skip periods instead of firing repeatedly. So the minimum useful spacing is "one handler run", and a burst of due timers costs one
entry, not one each. If the interface could re-enter in a loop instead (T.02.322-H refuting), the driver must enforce a T_min.

**D4. Overdue check.** A lost ch0 interrupt (ch0 disabled or masked by a stray store) leaves sleeping tasks asleep while idle still runs
and kicks the WDT. Comparing, at every kernel entry, the cached earliest deadline with `now` (one compare) and re-arming when overdue by
more than a bound (e.g. 10 ms) detects and repairs it. ∎

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021103-1 | ch0 counts down from LOAD; an enable with a stale INTSTATUS raises at once, LOAD 0 never expires (measured, F.021103-6), and a handler that does not clear and read back sees the level again (spurious re-entry) | D1, D3; [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md) R.021101-1 | ≈ 6 APB accesses per arm and per interrupt [D] | early/spurious/lost alarms | SETTLED (forced by F.021103-1..-8, D1-D4) | C1.01.10 timer contract |
| R.021103-2 | There is one alarm channel (ch1 is the clock): every deadline in the system shares it | D3 | one queue insert per timer (≈ 20-50 cycles) [D] | interrupt load | SETTLED (forced by F.021103-1..-8, D1-D4) | C3.03 time (timer queue) |
| R.021103-3 | A lost or stale ch0 interrupt leaves every later deadline waiting silently; nothing in hardware notices | D4 | one compare per kernel entry [D] | silent hang the watchdog misses | SETTLED (forced by F.021103-1..-8, D1-D4) | C3.03; C10.04.03 |
| R.021103-4 | In reload mode INTSTATUS is one bit: expiries between two reads are not counted | F.021103-7 | 0 [D] | lost periods | SETTLED (forced by F.021103-1..-8, D1-D4) | C1.01.10 |
| R.021103-5 | A tiny LOAD in reload mode from any code storms line 19 at its priority and starves everything below (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so LOAD has a minimum | F.021103-8 | one counter increment per interrupt [D] | undiagnosed reset loops | SETTLED (forced by F.021103-1..-8, D1-D4) | C10.05.05 interrupt storms |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.021103-1 | Deadline in the past when programmed | load 1 (interrupt within ~0.1-0.2 µs), or call the handler directly and skip the hardware | — |
| E.021103-2 | Two deadlines in the same tick | the queue holds both; the handler runs all due timers | T.02.322-H |
| E.021103-3 | Handler delayed longer than the period in mode 0 | disable first, then clear; do not count expiries | — |
| E.021103-4 | ch0 disabled/masked by a stray write | overdue check re-arms (R.021103-3) | — |
| E.021103-5 | LOAD = 0 | never programmed (minimum 1): a channel started with 0 never rings, so the deadline would be lost (measured, F.021103-6) | T.02.317-D · REC:T43 |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.021103-1 | Deadline coalescing: program ch0 only when the earliest deadline changes; batch timers within one tick window (e.g. 50 µs) | fewer interrupts and wake-ups | up to the window of added lateness | medium | R.021103-2 | adopted by C3.03 (coalescing) |
| O.021103-2 | No periodic polling interrupt for the wheel (sample only while it moves) | removes 0.125 % CPU and 5,000 wake-ups/s that defeat WFI | — (MUNIX does) | high | — | adopted by C8 wheel input (sample only while moving; C-13/C-53) |
| O.021103-3 | Using ch1's reload mode as a free periodic source | rejected: ch1 is the clock and must never reload | — | — | — | rejected by C3.03 (ch1 is the clock, never reloaded) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021103-1 | the deadline queue's progress | a lost ch0 interrupt | overdue check at kernel entry | re-arm | R.021103-3 |

## 8. Protection and security
A tiny LOAD in mode 0 from any native code storms line 19 at its priority (0x90 in the v1 table: USB 0x60, TIMER 0x90, UART1 0xA0, SARADC 0xB0; C-14) → everything below starves → watchdog reset (a denial of
service, class I); disabling ch0 freezes every sleeping task while idle still kicks the watchdog (class S) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defences: kernel-only access,
R.021103-3, R.021103-5. See [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md) § 8.

> ⚠ **Can make the player unusable until reset:** with TIMER ch0 disabled every sleeping task stays asleep while the idle task still kicks the watchdog, so no watchdog restart comes. Holding Power for about 8 s cuts the power and restarts the player.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| T-TM3: LOAD off-by-one — ch0 mode 0 LOAD = 239, count 100,000 interrupts against ch1 | T.02.317-D | 100,000 × 240 ticks (± a few) if the period is LOAD + 1; 100,000 × 239 if LOAD | neither: synchronisation adds ticks per period | exact LOAD formula (sub-µs precision) |
| Does the timer interface allow two deadlines closer than the handler's cost? Host: schedule two timers 1 tick apart and one already in the past; count handler entries per tick | T.02.322-H | one entry handles all due timers; periodic timers that fell behind skip periods | repeated entries in a loop (T_min must be enforced by the driver) | D3 |



## 10. Cross-links
- Up: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](01-block.md) (block), [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md) (time base).
- Down: C3.03.02 Alarms and tickless operation; the timer interrupt's worst case (alarms and tickless), C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values (ceilings), C3.02.03 Event-to-thread latency: ~1-2.5 µs plus masking; faster needs run in handlers (event-to-thread latency).
- Sideways: [A2.11.04 TIMER: stock quirks](04-stock-quirks.md) (stock quirks), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (class I/S rows).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, munix@8e4d7b4, REC:T10, REC:M2, REC:T43.
