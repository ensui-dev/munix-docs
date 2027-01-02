# A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit

> A2.01.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what do the core's sleep instructions and sleep bits actually do on this chip? **Answer:** the core has two clocks:
FCLK runs free and samples interrupts (and clocks the DWT); HCLK may be stopped while SLEEPING is high. `WFI` sleeps until an exception
that *would* pre-empt if PRIMASK were 0 (BASEPRI counts, PRIMASK does not), then, with PRIMASK set, resumes after the `WFI` with the
handler deferred until PRIMASK clears: this is what makes a race-free idle possible. `WFE` is broken on r2p0 (erratum 563915: exceptions
do not set the event register). Both are hints: the core may wake with no cause. SLEEPDEEP only raises a second signal whose effect
Rockchip does not document; SLEEPONEXIT sleeps on return from the last handler without unstacking. Whether Rockchip gates HCLK on
SLEEPING (so whether `WFI` saves power), whether a WIC exists, and whether core A's TXEV reaches core B's RXEV are unknown. The chip's own
low-power mode switches off VD_LOGIC and cannot be used during playback. **Status: SETTLED** for core semantics [V]; power effect open (T.02.075).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020108-1 | Two clocks: FCLK, free-running, samples interrupts and clocks the DWT; HCLK, the core and bus clock, may be stopped by the system while SLEEPING is high | [V] | ARM-DDI0337G §6.1 "FCLK … free running" · ARM-DDI0337G §7.2 fig 7-1 |
| F.020108-2 | `WFI` sleeps until an exception that would pre-empt if PRIMASK were 0 (BASEPRI counts: a line masked by BASEPRI does **not** wake it; PRIMASK does not count) or a debug request; with PRIMASK set, execution resumes after the `WFI` and the handler runs when PRIMASK clears | [V] | v7M B1.5.19 |
| F.020108-3 | `WFE` sleeps until an event (`SEV`, the external event input RXEV, or with SCR.SEVONPEND any newly pending interrupt) or an exception that can run; returns at once if the event register is already set (and clears it) | [V] | v7M B1.5.18 · DUI0552 §2.5.2 |
| F.020108-4 | Erratum 563915 (r2p0): exception entry/return does not set the event register, so `WFE` can sleep through an interrupt that occurred just before it ([A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md)); the architecture says exceptions do set it (Arm vs Arm: the erratum wins) | [V] | ARM-EPM039114 SDEN 563915 · v7M B1.5.18 |
| F.020108-5 | `SCR.SLEEPONEXIT`: on return from the last handler to thread mode the core sleeps without unstacking, and the next exception is taken without stacking; meant for programs that live only in handlers | [V] | ARM-DDI0337G §7.1 "Sleep-on-exit" |
| F.020108-6 | `SCR.SLEEPDEEP` only raises a second output signal (SLEEPDEEP); the chip decides what it does. With SLEEPDEEP the system may stop the PLL and must re-enable HCLK only after LOCK. The RKNanoD TRM describes the status bits but no reaction to the signal; no documented effect here | [V] | ARM-DDI0337G §7.2.2 · TRM-RKNanoD-1.0 p. 100 |
| F.020108-7 | WIC: optional on r2p0, no registers, invisible to software; only works with SLEEPDEEP set, SysTick stands still meanwhile, wake takes longer, a connected debugger turns it off; presence on the RKNanoD unknown | [V] [U] | ARM-DDI0337H §6 · DUI0552 §2.5.3 · not answerable by software |
| F.020108-8 | Both sleep instructions are hints: the core may wake with no cause; always sleep in a loop that re-checks the condition | [V] | v7M B1.5.18-19 |
| F.020108-9 | The RKNanoD's own low-power mode switches VD_LOGIC off (core A, SYSRAMs, DMAC1, I2S): it cannot run during playback; wake only by GPIO2 (home: [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md)) | [S] [V] | TRM-RKNanoD-1.0 ch5 |
| F.020108-10 | PLL lock: at most 1,500 reference cycles = 62.5 µs at refdiv 1 (home: [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md)) | [S] [V] | TRM-RKNanoD-1.0 ch3.8 |
| F.020108-11 | SCR 0xE000ED10: bit 1 SLEEPONEXIT, bit 2 SLEEPDEEP, bit 4 SEVONPEND; reset 0 | [V] | v7M B3.2.7 |
| F.020108-12 | SEV pulses the core's TXEV output; the RXEV input wakes `WFE`. The RKNanoD TRM never mentions them: whether core A's TXEV reaches core B's RXEV (or the reverse) is unknown | [V] [U] → T.02.082-W | ARM-DDI0337G pin table · SCR.SEVONPEND |
| F.020108-13 | The architecture does not promise that sleeping waits for stores still on their way: a store still in the write buffer when the core sleeps may complete late (HCLK may stop) | [V] | v7M B1.5.19 · B1.5.17 |
| F.020108-14 | GRF_SOC_STATUS0/1 bit 0 reports each core "sleeping", bit 1 "deep sleep" (documented; untested: T.02.063 in [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md)) | [V] [U] | TRM-RKNanoD-1.0 ch4 |
| F.020108-15 | `WFI` and `WFE` are hint instructions that thread code may execute at any privilege; neither changes a mask | [V] | v7M A7 WFI/WFE, B1.5.18-19 |



## 3. Derivation
**3.1 Why F.020108-2 makes a race-free idle possible.** The race: the kernel decides "nothing to do", an interrupt then makes a thread ready,
and the core executes `WFI` anyway and sleeps with work pending. With PRIMASK set a pending interrupt still wakes `WFI` but its handler
waits (F.020108-2); so "mask, check, sleep, unmask" cannot lose a wake-up. The sequence (`CPSID i; check; DSB; WFI; CPSIE i; ISB`), its
proof sketch and the rule "never `WFE`, never with BASEPRI raised" live in C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB;
the silicon facts it rests on are F.020108-2 (wake despite PRIMASK), F.020108-8 (hints → loop), F.020108-13 (`DSB` before sleeping) and
F.020108-4 (why not `WFE`). A masked-by-BASEPRI line does not wake the core, so idling with BASEPRI raised can sleep through the very
interrupt the kernel waits for [D from F.020108-2].

**3.2 What sleeping costs in latency.** With plain `WFI` the system only gates HCLK; FCLK keeps sampling interrupts, so wake-up adds no
clock restart: the latency from sleep is the normal one ([A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md) § 3.3) [V G §7.2.1; S]. Whether
Rockchip actually gates HCLK on SLEEPING (and so whether `WFI` saves power) is not documented (T.02.075; the energy side is
C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches). With the PLL off
during idle (F.020108-10) the core runs from the 24 MHz crystal at once and can switch back after ≤ 62.5 µs; interrupt latency in that
window is the 24 MHz row: ≈ 1 µs with APB ÷1, ≈ 1.5 µs with APB ÷8 [D].

**3.3 Sleep-on-exit, in numbers.** Saving per interrupt while idle: the unstack/stack pair, ~12 + 12 − 6 = 18 cycles [D from V H §3.9.1,
G §5.6]. At 1,000 interrupts/s while idle: 18,000 cycles/s = 0.012 % of 150 MHz (0.0125 % at T-144's 144 MHz, 0.05 % at 36 MHz). It requires all work to run in handlers (the thread never
resumes), which contradicts pre-emptible threads; the decision (rejected for both cores) is in C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable
[D].

**3.4 SLEEPDEEP and WIC.** SLEEPDEEP has no documented consumer on this chip (F.020108-6); setting it could interact with the PMU's sleep
flow in an unknown way. A WIC would only act with SLEEPDEEP set and would stop SysTick; nothing tells us it exists (F.020108-7).
So neither is worth a design dependency: their only benefit would be deeper clock stops, which the chip's PMU flow cannot use during
playback anyway (F.020108-9).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020108-1 | `SCR.SLEEPDEEP` stays 0 | F.020108-6; 3.4 | RAM 0 · code 0 (reset value kept) · cycles 0 · battery: forgoes a deep clock stop whose effect is undocumented (gain unknown, [U] T.02.075) | an undocumented interaction with the PMU sleep flow | SETTLED | C3.04.03 deep states (SLEEPDEEP rejected); C10.05.03 configuration scrubbing (audit read-back) |
| R.020108-2 | No design relies on a WIC | F.020108-7 | 0 · 0 · 0 · 0 | a wake path that may not exist | SETTLED | — (fact) |
| R.020108-3 | No cross-core signalling uses SEV/WFE (TXEV/RXEV) unless T.02.082 shows the wiring; the mailbox is the doorbell (C3.07.10 P7: the mailbox as a doorbell) | F.020108-3, -4, -12 | RAM 0 · code 0 · the doorbell costs a mailbox store + interrupt (≈ 2 pclk + entry) instead of a `SEV` (1 cycle) · battery 0 [D] | a wake that never arrives | SETTLED | C3.07.10 P7: the mailbox as a doorbell; C3.07.15 lost wake-up |

Rules elsewhere resting on these facts (not restated): the idle sequence, never `WFE`, `DSB` before `WFI`, never idle with BASEPRI raised
 → C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB; watchdog kicked by the health path (from idle and from the timer path, C-33) and masks asserted in idle
→ C3.04.02 Watchdog feed: health checks, from the idle path and the timer path; sleep-on-exit rejected, deep states →
C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable; tickless because deeper idle needs long known stretches →
C3.03.02 Alarms and tickless operation; the timer interrupt's worst case.



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020108-1 | interrupt between the idle check and `WFI` | without PRIMASK: sleeps with work pending | the PRIMASK sequence (C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB) | — |
| E.020108-2 | `WFI` returns with no interrupt | hint semantics | the idle loop re-checks | — |
| E.020108-3 | `WFE` used | erratum 563915: sleeps through an interrupt | never | — |
| E.020108-4 | `WFI` with BASEPRI raised | a line below the ceiling cannot wake the core | never idle with BASEPRI raised | — |
| E.020108-5 | `WFI` with a store still buffered | the store is delayed during sleep (architecturally) | `DSB` before `WFI` | — |
| E.020108-6 | PRIMASK left set while idle | `WFI` still wakes, no handler ever runs | mask assertions in idle; watchdog | — |
| E.020108-7 | an external event during `WFI` with PRIMASK set, followed by `WFE` | the event is lost | no `WFE` | — |
| E.020108-8 | a debugger connected | would disable a WIC (if present); halting debug overrides | production images have no debugger | — |
| E.020108-9 | PLL off during idle, then an interrupt | core on 24 MHz at once; ≤ 62.5 µs to relock; latency ≈ 1-1.5 µs (APB ÷1 / ÷8) | budgets cover the 24 MHz row | — |
| E.020108-10 | `SLEEPDEEP` set by a stray write | unknown chip reaction | R.020108-1; audit read-back | — |



## 6. Optimisations
The only core-level sleep optimisation in the inputs, sleep-on-exit (~18 cycles per idle interrupt, 0.012 % at 1 kHz), is
rejected (3.3); its record is C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable. `SLEEPONEXIT` on core B is possible only if
the dispatcher on core B lives in handlers alone: with C-1's settled direction (decode handler + two thread contexts,
C3.06.03 The dispatcher's two contexts: decode as a handler, open/seek and jobs as threads) it does not. Energy levers are peripheral states, not the core's sleep
bits (C4.02.01 Ranked levers).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020108-1 | ordering of a store against whatever runs after the wake (e.g. a DMA start, a doorbell) | a store still buffered when the core sleeps completes late | none | none needed if prevented | `DSB` before every `WFI` (C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB) |

## 8. Protection and security
Sleep instructions give no attacker anything: they are hints usable at any privilege (F.020108-15) and cannot mask interrupts, so an
unprivileged `WFI` wakes on any interrupt that would pre-empt and the scheduler gets the CPU back [D from F.020108-2, -8]. The sleep bits
(SCR) are in the PPB, privileged only. A stray privileged SLEEPDEEP write has an undocumented effect (R.020108-1).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does `WFI` gate HCLK here (saves power), and is the latency from `WFI` the same as from a running loop? (a) current with core A in a `WFI` loop vs a `B .` loop, USB meter; (b) TIMER-stamped latency to a pended line from both | T.02.075-B | (a) lower in `WFI`; (b) equal within 1 cycle | (a) equal: Rockchip does not gate HCLK; (b) `WFI` slower: a clock restart exists | 3.2; idle energy (C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches) |
| Is core A's TXEV wired to core B's RXEV? Core B in a `WFE` loop counting wakes, core A executes 1,000 `SEV`, no interrupts enabled | T.02.082-W | 1,000 (± 1) | 0: no event path; keep the mailbox | R.020108-3 |
| GRF_SOC_STATUS bits 0/1 follow `WFI` / SLEEPDEEP | T.02.063-W (in [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md)) | bit 0 in `WFI`; bits 0+1 with SLEEPDEEP | not set | core-B idle detection |



## 10. Cross-links
- **Up:** [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md), [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md), [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md).
- **Down:** C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB, C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable,
  C3.03.02 Alarms and tickless operation; the timer interrupt's worst case, C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches, C3.07.15 Sleeping on a ring without losing a wake-up; doorbell suppression.
- **Sideways:** [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md) (563915, 661722), [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md), [A2.01.09 SysTick: the core's 24-bit timer](09-systick.md), [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](../../physics/09-mathematics/07-concurrency-theory.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337G, ARM-EPM039114, TRM-RKNanoD-1.0, ARM-DDI0337H, munix@8e4d7b4.
