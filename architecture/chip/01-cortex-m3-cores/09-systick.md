# A2.01.09 SysTick: the core's 24-bit timer

> A2.01.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what is SysTick on this chip, and what can it be trusted for? **Answer:** a 24-bit down-counter per core, clocked by the
core clock (CLKSOURCE 1) or by `stclk` (CLKSOURCE 0), which the CRU derives from the core clock ÷ (n+1) (n = 3 at reset): **it is not an
independent time base**. It reloads from RVR (period RVR + 1), optionally raises exception 15, wraps at most every 2²⁴ cycles
(83.9 ms at 200 MHz, 116 ms at 144, 349.5 ms at 48, 699 ms at 24), follows every core-clock change and stops when the core clock stops.
Reading CSR clears COUNTFLAG. It is a free, exact cycle counter for profiling (the DWT has none). Each core has its own. **Status:
SETTLED** [V]; SYST_CALIB contents open (T.02.057); role WORKING C-13.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020109-1 | SysTick: 24-bit down-counter; reloads from RVR when it reaches 0 (period = RVR + 1 counts) and optionally raises exception 15 (TICKINT) | [V] | v7M B3.3 |
| F.020109-2 | Registers (privileged, per core): SYST_CSR 0xE000E010 (0 ENABLE, 1 TICKINT, 2 CLKSOURCE (1 = core clock), 16 COUNTFLAG; reset 0); SYST_RVR 0xE000E014 (23:0 reload, reset unknown); SYST_CVR 0xE000E018 (23:0 current, reset unknown; any write clears it and COUNTFLAG); SYST_CALIB 0xE000E01C (23:0 TENMS, 30 SKEW, 31 NOREF; read-only) | [V] | v7M B3.3 · ARM-DDI0337H /G |
| F.020109-3 | Start sequence: write RVR, write anything to CVR (clears it and COUNTFLAG), then CSR. Reading CSR clears COUNTFLAG, so only one piece of code may read it | [V] | v7M B3.3 |
| F.020109-4 | Clock: the core clock (CLKSOURCE 1) or the reference `stclk` (CLKSOURCE 0). The RKNanoD makes `stclk` from the core clock divided by (n+1) in CRU_CLKSEL0 (core A's n = 3 at reset; core B's own divider CLKSEL0 bits 10:8, reset 3): **no independent time base** | [V] [S] | TRM-RKNanoD-1.0 ch3 · NOTES:specs (core-B clock table) |
| F.020109-5 | Arm's constraints on the reference: "it must be less than half the frequency of FCLK" [G §6.1 note] and "The core clock must be at least 2.5 times faster than the reference clock. If it is not, the count …" [G §8.2.2]. With the reset divider (÷4) both hold; ÷2 violates both; ÷3 satisfies both | [V] | ARM-DDI0337G §6.1 note, §8.2.2 |
| F.020109-6 | Wrap time 2²⁴ / f: **83.9 ms at 200 MHz**, 116 ms at 144 MHz, 349.5 ms at 48 MHz, 699 ms at 24 MHz | [V] [D] | v7M B3.3 |
| F.020109-7 | SysTick follows every change of the core clock (in either clock source) and stops when the core clock stops | [V] [D from F.020109-4] | v7M B3.3 |
| F.020109-8 | SYST_CALIB (NOREF, SKEW, TENMS) has not been read on either core; whether Rockchip drives TENMS from the CRU is unknown | [U] → T.02.057-W | — |
| F.020109-9 | Read cost: SYST_CVR is in the PPB inside the core; expected 1-2 cycles, unmeasured | [U] → T.02.073-W | — |
| F.020109-10 | No DWT cycle counter on core A: SysTick (or the 24 MHz TIMER) is the only cycle-resolution counter | [M] | REC:T32 |
| F.020109-11 | Each core has its own SysTick (core B's copy is powered with PD_HIGH and lost with it) | [S] | NOTES:specs |
| F.020109-12 | The shared TIMER block (0x400E0000): two 64-bit down-counters on the 24 MHz crystal (or pclk) with a 5-bit divider, IRQ 19 (ch0) / 18 (ch1), registers changed only while disabled; APB read ≈ 2 pclk (~80 ns at pclk 24-25 MHz, ≈ 56 ns at T-144's pclk 36); both cores can read it (core B ~12 cycles at 48 and 100 MHz, row G3). Roles (C-32): ch1 = the clock, ch0 = the deadline. Home: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md), [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) | [S] [V] [M] | NOTES:specs · TRM-RKNanoD-1.0 ch18 · REC:T10 |
| F.020109-13 | Stock: SysTick priority 0x88; stock modules register SysTick and take its period from a value set once per start, which stock never refreshes after a clock change, so core-B delays go wrong after any later frequency change | [V] [S] | stock-V1.7.8 · NOTES:specs |
| F.020109-14 | munix@8e4d7b4: SysTick is the 10 kHz wheel sampler, started by an edge on either wheel phase and stopped after 50 ms without a change (`services/input/input.c:59-72, 108-162`; `INPUT_WHEEL_HZ` 10,000 in `services/input/include/munix/input.h:25`); its reload is computed from the core clock when armed (`input.c:140`), no retime on a clock change found (**MUNIX, not fixed**); `rk_reboot` turns SysTick off before reboot (`soc/rknanod/include/rknanod/pmu.h:55`); the kernel's deadline is TIMER ch0, its clock TIMER ch1 (`soc/rknanod/kport/ktime.c:7-10`). (An earlier reading also listed SysTick as a one-shot deadline timer; not found at this snapshot.) | [V] | munix@8e4d7b4 |



## 3. Derivation
**3.1 Drift from a re-timed SysTick** [D]. If time is counted in SysTick periods and the core clock changes, the partial
period at the switch is mis-scaled unless the kernel reads CVR, converts the elapsed part at the old rate and reloads. Each uncompensated
switch loses up to one period (10 ms at a 10 ms tick). With a policy switching clocks several times a second, the wall clock drifts by
seconds per hour. TIMER on the 24 MHz crystal has no such error (its accuracy is the crystal's, tens of ppm). This is why time comes from
TIMER ch1, the clock channel (C-32) (C3.03.01 The time base: one crystal-locked TIMER channel for both cores) and why a SysTick user must be retimed on every clock change
(C-13 working position, C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen).

**3.2 SysTick against TIMER** [D]:

| Property | SysTick | TIMER ch0/ch1 |
|---|---|---|
| width | 24 bit | 64 bit |
| clock | core clock or core clock / (n+1) | 24 MHz crystal (or pclk), independent of the PLL |
| wrap | 2²⁴/f: 84 ms at 200 MHz, 116 ms at 144, 699 ms at 24 | 2⁶⁴/24 MHz ≈ 24,000 years (low word: 178.96 s) |
| follows frequency changes | yes: every clock change re-times it | no (with the 24 MHz source) |
| read cost | PPB, inside the core [U: 1-2 cycles, T.02.073] | APB, ≈ 2 pclk per 32-bit word (~80 ns at pclk 25, ≈ 56 ns at pclk 36) |
| stops when | the core clock stops | its clock gate or reset |
| per core | yes, one each | shared block, both cores can read it |

**3.3 SysTick as a cycle counter** [D]. With CLKSOURCE = 1, RVR = 0xFFFFFF and TICKINT = 0 it is a free 24-bit cycle
counter: an interval is `(start − end) mod 2²⁴` (down-counter), valid for intervals shorter than one wrap (84-116 ms at the working
clocks). That is how WCET claims are checked on the device without a DWT CYCCNT, and how T.02.069 measures entry/exit. It cannot serve
two purposes at once (a periodic tick and a free-running counter).

**3.4 The reference divider.** For CLKSOURCE 0 both of Arm's statements must hold (F.020109-5): FCLK/stclk ≥ 2.5 and stclk < FCLK/2.
With stclk = core/(n+1): n = 1 gives a ratio of 2 (violates both), n = 2 gives 3 (satisfies both), the reset value n = 3 gives 4 [D].
So any use of the reference keeps n ≥ 2.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020109-1 | If SysTick runs from `stclk` (CLKSOURCE 0), the CRU divider is n ≥ 2 (ratio ≥ 3); otherwise SysTick runs on the core clock | F.020109-5; 3.4 | RAM 0 · code 0 (the reset divider ÷4 already complies; a CLKSEL0 write only if changed) · cycles 0 · battery 0 | a miscounting SysTick (outside Arm's rule) | SETTLED | B3.02.01 first set-up: clocks (CLKSEL0 divider); C3.03.03 SysTick's role |
| R.020109-2 | Exactly one owner reads SYST_CSR (COUNTFLAG is cleared by the read); SysTick is started RVR → CVR (any write) → CSR | F.020109-3 | RAM 0 · code ≈ 12 B (three stores) · 3 PPB stores per start · battery 0 | a lost COUNTFLAG; a first period of unknown length | SETTLED | C3.03.03 SysTick's role (one owner) |
| R.020109-3 | Every SysTick user is retimed (period recomputed from the new clock, CVR converted) through the clock-change notification before interrupts reopen; nothing counts wall time in SysTick periods | F.020109-7; 3.1 | RAM 4 B (shadow of the period) · code ≈ 30-50 B for the notification hook [E] · ≈ 20 cycles per clock change (read CVR, scale, write RVR/CVR) · battery 0 [D] | drift up to one period per clock change | WORKING C-13 | C3.03.05 clock-change notification; C3.03.03 SysTick's role |
| R.020109-4 | Core-B code never takes time or delays from its own SysTick calibrated by a parameter that is not refreshed on clock changes (stock's flaw, F.020109-13) | F.020109-7, -13 | RAM 0 · code 0 (core B takes time from TIMER ch1: one 64-bit APB read ≈ 4 pclk) · battery 0 | wrong delays after any core-B clock change | SETTLED (derived from F.020109-7, -13) | C3.06.02 dispatcher; C3.03.01 time base (TIMER ch1 for both cores) |

Rules elsewhere resting on these facts (not restated): time from TIMER ch1, the clock channel (C-32) → C3.03.01 The time base: one crystal-locked TIMER channel for both cores;
SysTick never for time; the wheel sampler while the wheel moves, retimed on clock changes; profiling otherwise (C-13) → C3.03.03 SysTick's role: wheel sampler while the wheel moves, profiling counter otherwise; core B takes time from
TIMER ch1 too → C3.03.01 The time base: one crystal-locked TIMER channel for both cores; alarms and deadlines on ch0, tickless → C3.03.02 Alarms and tickless operation; the timer interrupt's worst case;
clock-change consumers (WDT, SysTick, UART, I2C, MSHC, VOP, PWM) → C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen.



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020109-1 | a core-clock change with SysTick running | re-timed: the period changes by the clock ratio; a partial period mis-scaled | R.020109-3 | — |
| E.020109-2 | SysTick reload with stclk ≥ FCLK/2 | outside Arm's rule | R.020109-1 | T.02.057-W |
| E.020109-3 | the core clock stops (HCLK gated in sleep, or a WIC deep sleep) | SysTick stops with it (WIC: "SysTick stands still") | no time or timeout on SysTick across sleep | T.02.075-B |
| E.020109-4 | two readers of SYST_CSR | one loses COUNTFLAG | R.020109-2 | — |
| E.020109-5 | a profiled interval longer than one wrap (> 84 ms at 200 MHz) | the modulo difference is wrong | profile only intervals known to be shorter, or use TIMER | — |
| E.020109-6 | PLL relock window (24 MHz) | SysTick slows with the core (3-6× against T-144's 72-144 MHz; 8.3× against 200 MHz) | same as E.020109-1 | — |
| E.020109-7 | core B's SysTick after PD_HIGH off/on | state lost with the domain | the dispatcher re-initialises it at every core-B start | — |
| E.020109-8 | SYST_CALIB used to derive a period | its TENMS may be absent or wrong (NOREF/SKEW unread) | never rely on CALIB; compute from the known clock | T.02.057-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020109-1 | SysTick as a free-running 24-bit cycle counter (CLKSOURCE 1, RVR 0xFFFFFF, TICKINT 0) for on-device timing of code paths | makes WCET claims checkable without DWT CYCCNT; exact to one cycle | SysTick unusable for anything else at the same time (C-13) | high | C-13 leaves it free (wheel idle or debug builds) | adopted by C3.03.03 SysTick's role (profiling when the wheel is idle or in non-release builds, C-13) and C12.03.01 why static WCET is tractable (device timing checks); price: 0 RAM · ≈ 12 B code · 1-2 cycles per read · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020109-1 | wall-clock time | SysTick re-timed at clock changes, counted as if constant | compare with TIMER | resync from TIMER | time from TIMER on 24 MHz (C3.03.01 The time base: one crystal-locked TIMER channel for both cores); cost none |
| C.020109-2 | the tick or sampler | a stray privileged write stops SysTick or changes its rate | time-base cross-check with TIMER | rewrite from the owner's shadow | kernel only |

## 8. Protection and security
SysTick is in the PPB: unprivileged code cannot read or write it (precise BusFault), so an app cannot use it as a timer or a timing
source without a syscall [V ARMv7-M ARM DDI 0403E.e B3.1.1; Cortex-M3 TRM r2p0 DDI 0337H § 3.2.3; M REC:T34: the SCS refuses unprivileged reads]. A privileged stray write only stops or retimes it
(C.020109-2). Core B's SysTick is private to core B; core A cannot see or reset it except by resetting core B.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| SysTick reference and calibration: read SYST_CALIB on both cores; count 24 MHz TIMER ticks for 1,000 SysTick ticks with CLKSOURCE 0; repeat with other CRU_CLKSEL0 bits 6:4 | T.02.057-W | core clock / 4 after reset; NOREF 0; some TENMS value | NOREF 1 (no reference); ratio ≠ n+1 | R.020109-1; whether CALIB is usable |
| PPB read cost of SYST_CVR | T.02.073-W (in [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md)) | 1-2 cycles | > 4 | profiling overhead |



## 10. Cross-links
- **Up:** [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) (CLKSEL0 dividers), [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md).
- **Down:** C3.03.03 SysTick's role: wheel sampler while the wheel moves, profiling counter otherwise, C3.03.01 The time base: one crystal-locked TIMER channel for both cores,
  C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen, R1.01.13 C-13 SysTick's role: profiling counter only, or the wheel sampler,
  C12.03.01 Why static WCET is tractable on the RKNanoD's Cortex-M3, and the few things that make it hard (device timing checks).
- **Sideways:** [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) (TIMER), [A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](08-sleep-hardware.md), [A2.01.14 Core B: how the second core differs](14-core-b-differences.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, TRM-RKNanoD-1.0, ARM-DDI0337G, REC:T32, REC:T10, stock-V1.7.8, munix@8e4d7b4, REC:T34.
