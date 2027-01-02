# B5.00.02 Decision in C, mechanics in B: the pattern for every hardware resource managed at run time

> B5.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: when a hardware resource is managed while the player runs (clock speed, power domains, RAM banks, the backlight block, USB,
core B, the panel), who decides, who writes the registers, and what stays an ordinary kernel operation?
Answer: the **kernel decides** as a service from stated needs (work per period, latency, floors, bandwidth, transfers in flight; never a
frequency or a register value); the **door performs**: it runs the register sequence, keeps the register-level invariants, refuses what
breaks a hardware rule (answering with the best offer it can perform) and returns measured times. Start-up sets the first state through
the same door operation. Firmware (namix) only states needs. Hot-path operations (DMA arming, card commands, I2C transfers, GPIO
toggles, watchdog kick, timer deadlines, PWM duty) and the panic-path silence stay kernel operations because a door call there would cost
more than the work and the panic path must work when the door is the damaged thing. Status: the split is settled; each
resource's row is WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50002-1 | One PLL feeds core A, core B and every PLL-select peripheral through dividers; a change of PLL output or of a divider moves every consumer behind it | [V TRM-RKNANOD-V1.0 fig 3-2, CLKSEL0] | TRM-RKNANOD-V1.0 |
| F.B50002-2 | Several set-up registers have no write mask (PMU_PWRDN_CON, APLL_CON2, GPIO DR/DDR) and there is no atomic read-modify-write across the bus: each needs one writer | [V TRM-RKNANOD-V1.0 ch3.7, ch5.4; M REC:M3 no global monitor] | TRM-RKNANOD-V1.0 |
| F.B50002-3 | A core-A divider switch within the T-144 table costs 0.55-0.74 µs when pclk stays constant (PV-36) and 1.0-1.4 µs when pclk changes; a relock to another VCO ≈ 53 µs each way (≤ 124 µs bound); today's divider path costs 10.4-11.9 µs with 7.3-10.5 µs masked | [D] | AP30-CLOCK-STUDY-2027-01 |
| F.B50002-4 | Today the player calls its own slow-down function and fixes core B's clock as a number; no need is stated anywhere | [V MUNIX@8e4d7b4 products/ap30-player/main.c, soc/rknanod/coreclk/coreclk.c] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: decisions need knowledge the door must not hold; register writes need knowledge the kernel should not hold.** A decision
needs the needs, their owners and quotas, the transfers in flight, dwell timers and admission rules: kernel state that changes every
millisecond and is policy. A register sequence needs the ordering rules of this SoC (response bits before a rise, dividers set for the
new PLL output in slow mode, re-arm of dependants before interrupts reopen), the point table and the board's limits: constant data and
hardware rules. Putting the first in the door would put policy in the start-up layer; putting the second in the kernel would put set-up
back in the kernel (against the layer boundary). So the interface between them is one call "go to state s" that the kernel makes under its lock and
the door performs or refuses [D].

**Claim 2: the performer refuses, it never decides.** When a request breaks a hardware rule (a point not in the table, a divider that would
exceed a consumer's limit, a switch under an armed transfer the door can see), the door returns an error with the best state it could
perform instead; the handler decides what to do with that offer (admit at a lower rate, wait, refuse the need). The door never picks a
different state silently [D].

**Claim 3: invariants split along the same line.** For the clock: the handler owns "never below an armed floor", "no change under an armed
transfer (scheduling side)" and the rate limit; the performer owns response bits before rises, dividers set for the new PLL output, no
change under an open I2C transfer or card phase it can see, re-arm before interrupts reopen, lock before normal mode, one writer, the
never-list and the read-back (the invariants I1-I11 of C4.01.07: I1, I4 scheduling side, I9 are the handler's; I2, I3, I4 checking side,
I5-I8, I10, I11 the performer's) [D].

**Claim 4: the door is not the place for hot paths.** The call overhead is ≈ 20-40 cycles (B5.00.08). For a DMA block arm (≈ 20 cycles of
window check today) it would double the cost thousands of times a second; for a GPIO toggle or a watchdog kick it exceeds the work
itself; for the panic path it adds a dependency on the one part that may be damaged. So the criterion "chooses how a block is
configured, at most a few times a minute" marks the door's side (B5.00.01 Claim 3) [D].

### 3.1 The resources, one row each
| Resource | Start-up (first state) | Door op (performer) | Kernel decides (service, from needs) | Kernel operation (stays) | Firmware (namix) |
|---|---|---|---|---|---|
| System PLL, dividers, response bits | first point of the table (B3.02.01) | DOOR-1 regime, DOOR-2 divider | clock handler (C4.01.01): point for both cores | — | states needs only |
| Core B (power, resets, clock, HIGHRAM, vectors) | held, PD_HIGH off (B3.02.09) | DOOR-4 start/stop/hold | dispatcher placement, kill, restart bound (C3.06.08) | READY wait, mailbox protocol | — |
| ACODEC PLL | untouched | DOOR-3 | rate choice (C7.06.02) | — | gapless and pre-open policy |
| Power domains, RAM banks | PD_HIGH off; gates from the build map (B3.02.02-03) | DOOR-4, DOOR-11 | PD_HIGH policy (C4.02.08), bank gating (C4.02.12) | — | — |
| Storage hosts | internal card live in TRAN (B3.02.06) | DOOR-5 | block layer (C6.01) | card commands | its stores |
| USB core + PHY | core reset, PHY suspended (B3.02.05) | DOOR-6 | USB session (C9.02.04) | endpoints, classes | "USB pauses apps" policy |
| VOP, panel | panel reset low + t₀ (B3.02.10) | DOOR-7, DOOR-8 | display service (C8.01) | command/data stores | screen time, brightness |
| PWM / backlight block | backlight low | DOOR-12 | limiter, kernel-owned policy (C8.02.04) | duty | brightness choice |
| DAC supply, I2S1 | DAC supply off, amp off, mute on (B3.02.10) | DOOR-13, DOOR-8 | volume limit mechanism (C7.09.02) | amp/mute levels, register writes on level change | start cap and levels |
| Bluetooth module, UART1 | power off, pads low (B3.02.04) | DOOR-14, DOOR-10 | link state (C9.05.04) | protocol bytes | Bluetooth level, return after DAC mode |
| Pin functions | the pin table (B3.02.04) | DOOR-10 | each driver requests its function | level toggles by the owner | — |
| Watchdog, timers | armed early, TIMER1 started once (B3.02.08) | re-arm inside DOOR-1 | period and health checks (C10.04.01) | kick, deadlines | — |
| Planned reboot | — | DOOR-15 with teardown | when to reboot (C10) | panic path inline | — |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50002-1 | Every run-time resource decision is a kernel service computed from stated needs; no program, service or firmware names a frequency, a divider or a register value | Claim 1 | handler code in C (C4.01.01) · 0 here | policy scattered, races between callers | SETTLED |
| R.B50002-2 | Register writes for those decisions are door operations; the kernel holds none of the sequences | Claim 1 | RAM-neutral (code moves) | set-up back in the kernel | SETTLED |
| R.B50002-3 | The door refuses a request that breaks a hardware rule and returns the best state it could perform; it never substitutes a state silently | Claim 2 | ≈ 10-30 cycles per call (argument check) | the kernel believes a state that is not set | WORKING |
| R.B50002-4 | Each door operation returns the measured duration (TIMER1 ticks) and, where relevant, the masked time and the lock time | the handler's dwell and latency accounting | 4-8 B result · 2 timer reads | handler tuned on guesses | WORKING |
| R.B50002-5 | Hot-path operations and the panic path stay kernel operations (B5.01.17) | Claim 4 | 0 | doubled per-block cost; a damaged door silences nothing | WORKING |
| R.B50002-6 | The start-up sets every resource's first state through the same door operation the kernel later calls | B5.00.01 R.B50001-2 | 0 | two code paths for one resource | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50002-1 | The handler asks for a point the door's table lacks (e.g. a T-148 point on a T-144 door) | INVALID + best offer (nearest feasible point above the floors); the handler re-decides | T.B5.003-E |
| E.B50002-2 | A need arrives while a switch is running | the clock lock serialises; the need is decided after the running switch returns | T.B5.003-E |
| E.B50002-3 | A program that stated needs ends or is killed | its needs vanish; the handler steps down after the dwell; the door is called like any other time | (C4.01.01's tests) |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50002-1 | The point table as builder-generated data per SoC and board (register words per point) | a new board or table changes data, not code | table ≈ 8-16 B per point | B5.01.01 | WORKING |
| O.B50002-2 | Table-driven divider switch with pclk kept constant (PV-36) | ≈ 10 µs less per switch, ≈ 7-10 µs less masked time than today | table entries | B5.01.02, C4.01.07 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50002-1 | the handler's idea of the current state | a door call that failed halfway, or a stray writer | the door's read-back result; the idle audit (B5.00.03) | the handler re-reads the state from DOOR-16 or the registers | R.B50002-3/4 |

## 8. Protection and security
The split keeps policy (which an app could try to influence by stating needs) in one kernel service with owner quotas, and keeps the
register sequences constant and CRC-checked. A hostile need can at most raise power use within its owner's quota; it cannot name a
register value.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Handler + performer on today's table in the emulator: out-of-table request and concurrent needs | T.B5.003-E | refusal with best offer; serialised switches | silent substitution or overlap | R.B50002-3 |

## 10. Cross-links
- C4.00.02 Decision in C, mechanics in B: which handler decides what, and how it checks the door's result — the same pattern from the handler's side: needs, admission, dwell.
- C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores — sums needs and calls DOOR-1/2.
- C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay — the invariants I1-I11 and tests SC-1..13.
- C1.02.16 Needs interface: programs state needs, the kernel sets the hardware — how programs state WORK, LATENCY, FLOOR, BANDWIDTH, ARM.
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../07-door-operations/01-clk-regime-and-operating-points.md) — the performer and its table.
- [B5.01.17 What stays out of the door: hot paths and the panic path](../07-door-operations/17-what-stays-out-of-the-door.md) — the operations that remain the kernel's.
- F0.00.11 Layers and the boundary: start-up, kernel, firmware and the shared line — start-up before the kernel, MUNIX decides and offers, namix states needs.
- R1.04.17 ADR: the kernel decides, the door performs the writes — the decision record.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (fig 3-2, ch3.7, ch5.4); MUNIX@8e4d7b4; AP30-CLOCK-STUDY-2027-01 (operating points and switch costs).
