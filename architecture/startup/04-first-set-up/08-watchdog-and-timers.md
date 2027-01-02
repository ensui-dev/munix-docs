# B3.02.08 First set-up of the watchdog and the timers: armed early with a start-up period, TIMER1 started once

> B3.02.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: who starts the watchdog and the time base before the kernel, with which period, and what does the kernel take over?
Answer: neither the ROM nor the stock loader touches the watchdog or the timers, so **nothing guards ROM + loader time** (≈ 0.3-0.4 s;
only the 8 s Power hold ends a hang there), except that a watchdog the previous image left armed keeps counting across a reset request
(measured, F.B30208-8) and can bite in the loader. Today the first stage starts TIMER1 but arms no watchdog, the kernel **restarts TIMER1** at its
entry (which breaks any time stamp the first stage took) and arms the watchdog last (**MUNIX, not fixed**). **Proposed:** the start-up starts TIMER1 **once**, as
the time origin of the whole boot (every start-up timeout and the panel's t₀ use it), and arms the watchdog in its first steps with a
**start-up period** (reset ≈ 5.5-8 s at whatever pclk is in force, longer than the start-up's ≈ 5 s worst case; the pre-warning line left disabled because the start-up has no use for
it), recording TORR and the pclk. DOOR-1 re-arms the watchdog on every pclk change. The kernel never reloads TIMER1; it re-arms the
watchdog with its run-time period, enables the pre-warning, and kicks it from its health path (idle and the timer path). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30208-1 | No watchdog or timer access in the ROM or the loader; the watchdog is not running at image entry after a power-on or the 8 s cut (after a reset request it still runs if the previous image armed it, F.B30208-8); the timers are at reset values after a power-on | [V AP30-LOADER-STUDY § main flow, boot ROM] | AP30-LOADER-STUDY |
| F.B30208-2 | Watchdog period = 2^(16 + TORR) pclk cycles; TORR takes effect at the next counter restart (kick); in interrupt-first mode the reset comes at the second timeout; once enabled the watchdog cannot be disabled except by resetting its block | [V TRM-RKNANOD-V1.0 ch20.3-20.4] | TRM-RKNANOD-V1.0 |
| F.B30208-3 | The watchdog reset enters the chip's reset tree after the chip-reset stage (IP reset); the GRF, GPIO2's levels and PMU_SYS_REG0-2 are measured kept across it; GPIO0/1 and the CRU are not measured | [V TRM-RKNANOD-V1.0 fig 3-5; M REC:T40; U] | TRM-RKNANOD-V1.0; REC:T40 |
| F.B30208-4 | Today's time-base init: timer gates on, resets released, both timers on the 24 MHz crystal select ÷1, TIMER1 loaded with all ones and enabled free-running (64-bit down-counter), TIMER0 stopped and cleared, its interrupt line enabled | [V MUNIX@8e4d7b4 soc/rknanod/kport/ktime.c:29-49] | MUNIX@8e4d7b4 |
| F.B30208-5 | It is called from the first stage and again from the kernel's entry | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:129, soc/rknanod/system/system.c:103] | MUNIX@8e4d7b4 |
| F.B30208-6 | Today's watchdog start: gate on, reset released, TORR, kick, pulse length 7, interrupt mode, enable; the kernel uses TORR 9 after the firmware has started, with the pre-warning line (IRQ 8) at the highest priority | [V MUNIX@8e4d7b4 soc/rknanod/kport/ktime.c:88-95, soc/rknanod/system/system.c:110-114] | MUNIX@8e4d7b4 |
| F.B30208-7 | At pclk 25 MHz TORR 9 gives 2^25 / 25 MHz ≈ 1.34 s per timeout, ≈ 2.7 s to the reset; at pclk 36 MHz (T-144, PV-36) ≈ 0.93 s and ≈ 1.9 s | [D from F.B30208-2] | — |
| F.B30208-8 | After a SYSRESETREQ the timer block keeps its old state [M REC:T34]; the watchdog keeps running across SYSRESETREQ: since nothing in the ROM or the loader kicks it, a loader entered by software was cut off after ≈ 1.9 s; a pulse on its own soft reset just before the request stopped it (loader 62 s, one run; [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14) | [M REC:T34 (timer state); M REC:M13a 2027-01-01] | REC:T34, REC:M13a |
| F.B30208-9 | Whether a watchdog reset on battery powers the player off (POWERHOLD released) instead of rebooting is not measured | [U] | T.12.008-W |
| F.B30208-10 | The start-up's worst case: three load tries, each with an ACMD41 budget of up to ≈ 1.5 s, plus reads: ≈ 5 s; typical ≈ 31 ms | [D from MUNIX@8e4d7b4 soc/rknanod/mshc/sdcard.c; E] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the watchdog should guard the start-up, not only the kernel.** A hang in the start-up (a wait outside the bounded driver waits,
a fault loop) today ends only with the 8 s hold (F.B30208-1). Arming it in the start-up's first steps with a period longer than the
start-up's worst case (≈ 5 s, F.B30208-10) adds a bound for ≈ 40 B and one store sequence. A watchdog reset then goes through the attempt
counter like any other failed boot (B6.00.04) [D].

**Claim 2: the start-up period, concretely.** Reset-after-two-timeouts with the pre-warning line disabled (the start-up has no handler
for it; interrupt-first mode is kept so the kernel can later enable the line without a mode change). Target: reset ≈ 5.5-8 s after the last
kick at the pclk in force, longer than the start-up's ≈ 5 s worst case (F.B30208-10). At pclk 24 MHz (the loader's 48/2, in force at entry): TORR 10 → 2^26 / 24 MHz ≈ 2.8 s per timeout, ≈ 5.6 s to
the reset. After DOOR-1 moves pclk to 36 MHz: TORR 11 → ≈ 3.7 s, ≈ 7.5 s. With a lock failure (slow mode, pclk = 24 MHz / 4 = 6 MHz):
TORR 8 → ≈ 2.8 s, ≈ 5.6 s. DOOR-1 performs the re-arm as part of every pclk change (new TORR, then a kick, because TORR loads only at a
restart; kick first on a rise so the running count never spans the faster clock) [D from F.B30208-2].

**Claim 3 (finding): the kernel's second time-base init restarts the time origin.** It reloads TIMER1 with all ones and re-enables it
(F.B30208-4/5), so the time restarts at the kernel's entry. Every time stamp the first stage took (start-up duration, the panel's t₀)
becomes meaningless unless the kernel leaves TIMER1 alone [V code; D].

**Claim 4: TIMER1 starts once, as the origin.** At entry the start-up first reads TIMER1 (a running counter means a soft reset kept the timer
block's state; recorded as evidence), then pulses both timers' resets, starts TIMER1 free-running on the 24 MHz select and stops TIMER0.
TIMER1 on the crystal select survives every later clock change, so it is never touched again; `t_entry` and `t_handover` in the record are
its readings (B4.00.01) [D].

**Claim 5: what recurs.** The watchdog is re-armed after each pclk change (inside DOOR-1) and kicked by the kernel's health path, from idle
and from the timer path behind the same health check (an interrupt storm or a kernel spin masks both; a busy app is ended by its time
budget). TIMER0's deadline is programmed per timer event by the kernel (hot path). Only "re-arm after a clock change" is set-up [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30208-1 | The start-up starts TIMER1 once; the kernel never reloads it | Claims 3-4 | 0 (moves ≈ 112 B out of the kernel) | a lost boot timeline, a broken t₀ | WORKING |
| R.B30208-2 | The start-up arms the watchdog in its first steps with a start-up period (reset ≈ 5.5-8 s at the pclk in force, above the ≈ 5 s worst case; pre-warning line disabled) and records TORR and the pclk divider | Claims 1-2 | ≈ 40 B · one sequence | a hung start-up needs the 8 s hold | WORKING |
| R.B30208-3 | Every pclk change re-arms the watchdog inside DOOR-1: new TORR, then a kick (kick first on a rise) | Claim 2, 5 | ≈ 10 stores per switch | an early or late bite | WORKING |
| R.B30208-4 | The kernel takes over: run-time period, pre-warning enabled, kicks from idle and the timer path behind one health check | Claim 5; C-33 | the kernel's | — | SETTLED C-33 (kick paths); WORKING (hand-over) |
| R.B30208-5 | If the watchdog was left armed by the previous run (SYSRESETREQ), the start-up reprograms TORR and kicks it first | E.B30208-1 | 2 stores | a short old period bites mid-start | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30208-1 | The watchdog was left armed with a short period by the previous run (it stays armed across a reset request, F.B30208-8) | the start-up sets its period and kicks it first | T.12.011-W: answered (REC:M13a) |
| E.B30208-2 | TIMER1 not counting at kernel entry | the record is refused (B4.00.02 step 6) | T.S1-05 |
| E.B30208-3 | A watchdog reset on battery | the loader re-asserts POWERHOLD in time, or the player turns off; either way the next boot counts it | T.12.008-W |
| E.B30208-4 | The PLL does not lock (pclk 6 MHz in slow mode) | DOOR-1 re-arms with TORR 8 (≈ 5.6 s to the reset) | T.S1-04 |
| E.B30208-5 | The start-up hangs in a storage wait longer than its bound | the watchdog resets after ≈ 5.6-7.5 s; counted | T.B3.013-E |

## 6. Optimisations
None: ≈ 150 B leave the kernel (time init and watchdog start move; the re-arm lives in DOOR-1).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30208-1 | the boot timeline | TIMER1 reloaded | the record's t₀ later than now | full panel wait (soft) | R.B30208-1 |

## 8. Protection and security
The watchdog is the last line against hangs software cannot end; once armed, no code gates its clock (the clock operations refuse it;
its pclk is on the never-gate list).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Watchdog across SYSRESETREQ. **Answered (REC:M13a):** still enabled (F.B30208-8) | T.12.011-W: answered | still enabled (observed) | — | R.B30208-5's urgency: needed |
| Watchdog reset on battery | T.12.008-W | reboots | off | the start-up period on battery |
| A hung start-up is reset by the watchdog (emulator) | T.B3.013-E | reset within ≈ 5.5-8 s; counted | no reset | R.B30208-2 |

## 10. Cross-links
- [A2.10.01 Watchdog: registers and modes](../../chip/10-watchdog/01-registers-and-modes.md) — TORR, modes, the one-way enable.
- [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) — what the watchdog reset resets.
- [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../../chip/11-timers/02-time-base-facts.md) — TIMER1 on the crystal select.
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../07-door-operations/01-clk-regime-and-operating-points.md) — re-arms the watchdog on pclk changes.
- C3.04.02 Watchdog feed: health checks, from the idle path and the timer path — the kernel's kicks from idle and the timer path.
- C10.04.01 Watchdog period design — the run-time period.
- C1.01.10 Timer: the clock and the alarm — TIMER1 never restarted by the kernel.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch20.3-20.4, fig 3-5, timers); AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS (REC:T40, REC:M13a); REC:T34 (device record T34 "T34: what can an app reach without privilege?", run 2026-12-31; munix docs/t34.md @21eced8, public; timer state only); MUNIX@8e4d7b4.
