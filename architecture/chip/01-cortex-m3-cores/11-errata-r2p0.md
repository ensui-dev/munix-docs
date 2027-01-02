# A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip

> A2.01.11 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which published defects of the Cortex-M3 r2p0 can bite on the RKNanoD, under which conditions, and what prevents each?
**Answer:** both cores are r2p0, so every r2p0 erratum applies to both. One is *frequent* here rather than rare: **838469** (a handler
ending with a slow store right before its exception return, a lower-priority exception pending, and a third interrupt in the window →
one handler runs twice and a pulse interrupt is lost); on this chip every APB store waits ≈ 2 pclk (~78 ns at 200 MHz with APB/8, ≈ 56 ns at T-144's pclk 36) and almost every
kernel-aware handler pends PendSV, so the estimate is about one occurrence per 13-18 s of busy playback without the cure (`DSB`
before every exception return, ≤ 2 pclk). The others are prevented at build time (no `LDR SP`, `-mfix-cortex-m3-ldrd`, no `WFE`, no `UMULL…LR/MLA/BX LR` triple, no `SVC`
at a block end, no `BKPT`) or at boot (FPB cleared, FPB size probed). The ELF files scanned earlier contained none of the scanned patterns (not re-checked at munix@8e4d7b4). `WFE` is never used,
which is why neither 563915 nor 661722 applies.
**Status: SETTLED** [V SDEN]; rate estimate [D].

## 2. Facts
Source: Arm Cortex-M3 Software Developers Errata Notice ARM-ECM-0426803 v4 (until then ARM-EPM-039114), October 2026
[V SDEN n]. Category A = no workaround (none for r2p0), B = workaround, C = minor. Both cores are r2p0
(CPUID 0x412FC230) [M REC:T0, REC:M3].

| F-id | No. | Cat. | Condition | Effect | Applies here? | Mark |
|---|---|---|---|---|---|---|
| F.020111-1 | **838469** | B | handler A ends with an immediate-offset store to a bufferable location, then an exception-returning `BX`; the store is accepted ≥ 2 cycles after the `BX` (more if instructions sit between); an exception B of lower priority is pending; an interrupt C (priority between B and A) asserts before the store is accepted. Arm names `BX` returns only; `POP {..,PC}` returns are not named | C's pending state is cleared and **B's handler runs twice**, the first time at C's priority; a level-triggered C comes back, a pulse-type or software-pended C is lost | **yes**: APB stores are accepted ≈ 2 pclk later (15.5 cycles at 200 MHz with APB/8 [M REC:T10 H8]; ≈ 8 cycles at T-144's 144 MHz with pclk 36 [D]); B pending is routine (PendSV) | [V SDEN 838469]; [D] |
| F.020111-2 | 752419 | B | an interrupt during `LDR SP,[Rn],#imm` (or `LDR SP` with writeback) | the load is repeated; SP ends up wrong | only if code loads SP from memory | [V SDEN 752419] |
| F.020111-3 | 602117 | B | `LDRD Ra, Rb, [Ra]` (base = first destination): (1) interrupted → base may be lost; (2) second word faults → base always lost | a wrong base register afterwards | (1) needs code **and** data at ≥ 0x2000_0000: impossible here (all RAM below); (2) only if a fault handler re-executes the instruction | [V SDEN 602117] |
| F.020111-4 | 563915 | B | `WFE` with an interrupt just before it (exception entry/return does not set the event register) | sleeps through it | only if `WFE` is used; with `WFE`, the workaround is `SEV` at the start and end of every handler | [V SDEN 563915] |
| F.020111-5 | 740455 | B | `SVC` as the last word before an unfetchable address | the bus fault may be taken before the SVC | only for code placed at the very end of a RAM block (an app whose `SVC` is the last word before a hole); munix@8e4d7b4's fault path clears a waiting SVC (`arch/armv7m/user/src/user.c:119`) | [V SDEN 740455] |
| F.020111-6 | 789571 | B | FPB with 2 comparators | FP_CTRL reports 6 | if the FPB is used | [V SDEN 789571] |
| F.020111-7 | 641267 | B | bit-band, accesses of mixed sizes, big-endian | wrong data | no: little-endian | [V SDEN 641267] |
| F.020111-8 | 3922886 | C (new in v4) | `UMULL/SMULL Ra, LR, …` then `MLA/MLS …, LR` then `BX LR` at once | branch to the **old** LR | rare compiler output; can appear when a compiler uses `lr` as scratch in a leaf multiply kernel; the builds scanned earlier contained none | [V SDEN 3922886]; [V ELF scan of earlier builds, NOTES:specs] |
| F.020111-9 | 661722 | C | all of: PRIMASK set, FAULTMASK clear, the core in `WFI`, an external event (RXEV) arrives during the `WFI`, and a later `WFE` follows; workaround: an `SEV` between the `WFI` and the `WFE` | the event is lost (the later `WFE` sleeps although the event came) | no: `WFE` is never used; if it ever were, 563915 (F.020111-4: exceptions and debug do not set the event register, r2p0) applies beside it | [V SDEN 661722, v4 p. 26] |
| F.020111-10 | 674118 | C | `TBH` with an odd table address | no alignment fault | only matters when hunting unaligned accesses | [V SDEN 674118] |
| F.020111-11 | 1320266 | C | reset while the FPB is being programmed | garbage comparators | if the FPB is used | [V SDEN 1320266] |
| F.020111-12 | 616516 | C | ID registers | some fields wrong (table in [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md) F.020101-20) | always | [V SDEN 616516] |
| F.020111-13 | 607266 | C | ETM | a breakpoint traced as executed | no ETM here [M REC:T34] (A2.01.01 D2) | [V SDEN 607266] |
| F.020111-14 | — | — | Often quoted but **not** in r2p0: 548721, 532314, 511864, 463769, 463764, 463763 (r1p1 only), 806421 (r2p1 only) | — | no | [S NOTES:specs; V SDEN] |
| F.020111-15 | — | — | Checked earlier: the ELF files of the builds of that time (`ap30-player`, `t23`, `t29`, `m10b`, `first-stage`; read only) contained no `xMULL`/`MLx` pair of 3922886, no `LDRD` with the base as first target, no load into SP and no `WFE`; not re-run at munix@8e4d7b4 | — | — | [V ELF scan, earlier builds] |
| F.020111-16 | — | — | munix@8e4d7b4's port loads SP with `MSR PSP` (not `LDR SP`), builds with `-mcpu=cortex-m3` (GCC turns on `-mfix-cortex-m3-ldrd` by default for that CPU; the flag is not spelled out in the Makefile), uses `WFI` only (no `WFE` in the tree) | — | — | [V munix@8e4d7b4:Makefile:22, arch/armv7m/src/port.c:94-97] |
| F.020111-17 | — | — | All RKNanoD interrupt lines are level-high: a C lost by 838469 comes back while its source stays asserted; SysTick and software-pended exceptions (PendSV, STIR/ISPR pends) do not | — | — | [V TRM ch2.3]; [D] |



## 3. Derivation
**3.1 Why 838469 is frequent here** [D]. Two of Arm's conditions are the normal case on this chip: (a) **B pending is
routine**: every kernel-aware handler that wakes a thread pends PendSV (lower priority) before it returns, so "PendSV runs twice, first at
a driver's priority" is the likely form; (b) **the long store is routine**: every APB store is accepted ≈ 2 pclk later
(15.5 cycles = 78 ns at 200 MHz with APB/8 [M REC:T10 H8]; ≈ 8 cycles = 56 ns at T-144's 144 MHz with pclk 36 [D]), so a handler
whose last store is a peripheral write opens a window of ~8-15 cycles. Rate: with C-type interrupts at λ_C = 1,000/s, the chance one
lands in a 75 ns window is λ_C × 75 ns = 7.5 × 10⁻⁵ per qualifying exit; with 1,000 qualifying exits/s that is ~0.075
occurrences/s, **about one every 13 s of busy playback** at 200 MHz/APB 8; with the 56 ns window at T-144 ≈ 0.056/s, one every
18 s (independent arrivals assumed). Arm's "rare"
is about chips with short store waits; here it would happen within minutes, and a pulse-type C (SysTick, a software-pended line) would be
lost. Arm's workarounds: `DSB` between the last store and the `BX`, or `ACTLR.DISDEFWBUF` on r2 cores without an MPU. Cure cost: the `DSB`
waits for the store, ≤ 2 pclk per exit (at 3,000 interrupts/s 0.024 % of a core at pclk 25, 0.017 % at pclk 36). The same `DSB` also closes the late-clear re-entry
([A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md) § 3.4); the epilogue rule lives in C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469.

**3.2 Why 602117 case (1) cannot happen.** It needs instruction fetch and data on the System bus at ≥ 0x2000_0000; every RAM of the
RKNanoD is in the Code region below it [V TRM fig 2-1]. Case (2) needs a fault handler that resumes the faulting `LDRD`; kernel fault
handlers end the thread instead of resuming [D].

**3.3 Compute code and 3922886**. Hand-written DSP kernels that keep the high word of a long multiply in `lr` and return at
once reproduce the triple; so the scan runs over every module as well as core-A images.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020111-1 | Never load SP from memory: load a register, then `MSR MSP/PSP` or `MOV SP`; the builder scans every image for `LDR SP` | F.020111-2 | RAM 0 · code +2 B where used (a register load + `MSR`) · +1 cycle where used · battery 0 | SP off by a word after an interrupt | SETTLED (forced by F.020111-2) | C13.08.02 post-link scans; C3.02.01 PendSV context switch |
| R.020111-2 | Build with `-mfix-cortex-m3-ldrd`; fault handlers never resume a faulting instruction | F.020111-3; 3.2 | RAM 0 · code ≈ 0-2 B per affected `LDRD` (the compiler splits it) · ≤ 1 cycle per affected `LDRD` · battery 0 | a lost base register | SETTLED (forced by F.020111-3) | C13.01.02 compiler levels and flags; C10.03.05 HardFault, escalation and lockup |
| R.020111-3 | The linker leaves ≥ 4 bytes after the last code in each RAM block, or the builder checks that no `SVC` is the last instruction before a block end | F.020111-5 | RAM 0 · code ≤ 4 B per RAM block · cycles 0 · battery 0 | a bus fault taken before an SVC | SETTLED (forced by F.020111-5) | C13.02.03 placement contracts; C13.08.02 post-link scans |
| R.020111-4 | Probe FP_COMP2 before trusting FP_CTRL's comparator count | F.020111-6 | RAM 0 · code ≈ 12 B · 2 PPB accesses once per boot · battery 0 | breakpoints assumed that do not exist | SETTLED | B3.01.06 debug units at boot |
| R.020111-5 | The builder's image scan rejects the 3922886 triple; hand-written kernels never use `lr` as the high word of a long multiply in the last instructions before a return | F.020111-8; 3.3 | RAM 0 · code 0 · cycles 0 at run time (host scan) · battery 0 | a return to a stale address | SETTLED (forced by F.020111-8) | C13.08.02 post-link scans; C7.10.01 word lengths (hand-written kernels) |
| R.020111-6 | At boot the FPB is disabled and its comparators cleared before anything else uses debug hardware | F.020111-11 | RAM 0 · code ≈ 20 B (FP_CTRL + 8 comparator stores) · ≈ 10 PPB stores once per boot · battery 0 | garbage breakpoints after a reset during programming | SETTLED (forced by F.020111-11) | B3.01.06 debug units at boot |
| R.020111-7 | The builder runs an errata scan over **every** linked image (kernel, drivers, apps, dispatcher and modules): no `LDR SP`, no `LDRD` with base = first target outside `-mfix` code, no `WFE`, no 3922886 triple, no `SVC` at a block end; a hit fails the build | F.020111-1 to -8; F.020111-15 | RAM 0 · code 0 · cycles 0 at run time (build-time scan of every image) · battery 0 | any of the above in the field | SETTLED (forced by F.020111-1 to -8) | C13.08.02 post-link scans; C13.09.05 check registry |

Rules elsewhere resting on these facts (not restated): the 838469 cure, `DSB` (or read-back) before every exception return and idempotent
handlers → C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469; no `WFE` →
C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB; no decisions from ID fields (616516) → [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md)
R.020101-1; the scans themselves → C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width.



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020111-1 | the 838469 triple (handler ends with an APB store + `BX LR`, PendSV pending, a mid-priority interrupt in the window) | PendSV's handler runs twice, first at C's priority; a pulse C lost | `DSB` before return; idempotent handlers | T.02.070-W |
| E.020111-2 | the same with a `POP {..,PC}` return | Arm does not name it [U] | treat as affected (same cure) | T.02.070-W (variant) |
| E.020111-3 | `LDR SP` in an image | R.020111-1 scan fails the build | — | host scan |
| E.020111-4 | `LDRD` with base = first destination | R.020111-2 | — | host scan |
| E.020111-5 | `WFE` in an image | R.020111-7 | — | host scan |
| E.020111-6 | UMULL/MLA/BX LR triple | R.020111-5 | — | host scan |
| E.020111-7 | `SVC` as the last instruction of a RAM block | R.020111-3 | — | host scan |
| E.020111-8 | a pulse-type exception lost to 838469 (SysTick tick, a software pend) | never comes back | design: no protocol depends on counting pulse exceptions; level lines re-assert (F.020111-17) | — |
| E.020111-9 | a reset while boot code programs the FPB | 1320266 garbage comparators | R.020111-6 at the next boot | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020111-1 | Cure 838469 with the generated `DSB` epilogue (≤ 2 pclk per exit, only where the last store is slow) instead of Arm's alternative `ACTLR.DISDEFWBUF` (every store to slow memory stalls ≈ 2 pclk: an APB store ~15 cycles at 200 MHz/APB 8, ~8 at T-144, instead of ~1) | the write buffer stays on in release builds | the epilogue must cover every handler (builder-generated) | high | C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 | adopted by C3.01.05 interrupt epilogue (generated `DSB` epilogue; write buffer stays on); price: 0 RAM · 2 B per handler · ≤ 2 pclk per exit where the last store is slow · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020111-1 | handler state machines | 838469 (B runs twice), late-clear re-entry | idempotence by design; a per-line count of entries with nothing to do (storm/spurious counter, ~3 cycles per entry) | none needed when idempotent | `DSB` epilogue (C3.01.05) |
| C.020111-2 | SP | 752419 | build-time scan | n/a | R.020111-1 |
| C.020111-3 | a base register | 602117 | compiler flag, scan | n/a | R.020111-2 |
| C.020111-4 | the return address | 3922886 | image scan | n/a | R.020111-5 |

## 8. Protection and security
None known: every erratum here affects correctness of code that triggers it; none gives unprivileged code a capability it does not
already have on a chip without an MPU (C5.00.01 What the silicon enforces) [D] (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). A hostile app
could deliberately trigger 838469 only against itself; the kernel's protection is that its own handlers are idempotent and its images are
scanned. The app checker's decoder must apply the same scan to checked native apps (C2, C5.00.01 What the silicon enforces).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Late-clear and 838469 behaviour with plain / `DSB` / read-back / `POP {..,PC}` returns | T.02.070-W (in [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md)) | plain: excess entries; DSB/read-back: none | plain shows no excess (keep DSB anyway for 838469) | epilogue form |
| FPB size (789571) | T.02.054-W (in [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md)) | 6 or 2 | — | R.020111-4 outcome |



## 10. Cross-links
- **Up:** [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md) (r2p0 on both cores), [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md) (H8: APB store cost).
- **Down:** C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469, C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width,
  C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB, C13.02.05 Branches, cross-core calls and the Thumb bit.
- **Sideways:** [A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md) (3922886 in kernels), [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md), [A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](08-sleep-hardware.md), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-EPM039114, munix@8e4d7b4, REC:T0, REC:M3, REC:T10, REC:T34.
