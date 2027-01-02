# A2.01.12 Privilege, CONTROL and the configuration register CCR

> A2.01.12 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does the privilege level of an ARMv7-M core enforce on this chip, how are modes and stacks selected, and what do the
CCR bits change? **Answer:** thread mode is privileged or not (CONTROL.nPRIV), handler mode is always privileged and always on MSP;
only an exception can raise privilege. Without an MPU, unprivileged code is stopped from exactly four things: accessing the PPB (BusFault;
STIR only if USERSETMPEND = 1), writing the mask registers or using `CPS` (ignored), clearing nPRIV (ignored), and raising exceptions
other than SVC. Every load and store outside the PPB, every peripheral, and execution from any RAM remain open (measured: the SCS is the
only block that refuses an unprivileged read [M REC:T34]; documented: no per-block check [V absence: RKNanoD TRM V1.0, no privilege or access check in any block chapter]; **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). So privilege is **fault containment, not a security boundary** (the theorem "unprivileged
≡ privileged in one store + one SVC" is C5.00.01 What the silicon enforces). CCR at
hand-over is 0x200 (STKALIGN only). **Status: SETTLED** [V]/[M REC:T31, REC:T34].

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020112-1 | Modes: **thread mode** (normal program code; privileged if CONTROL.nPRIV = 0, the reset state; unprivileged if nPRIV = 1) and **handler mode** (every exception handler; always privileged; always MSP). Thread mode uses MSP or PSP by CONTROL.SPSEL | [V] | ARM-DDI0337H §3.2 · v7M B1.3, B1.4.4 |
| F.020112-2 | Only an exception can raise privilege: thread code can set nPRIV = 1 itself, but clearing it needs handler mode (an unprivileged `MSR CONTROL` ignores the privilege bit) | [V] | v7M B1.4.4, B5.2.3 |
| F.020112-3 | CONTROL bit 0 nPRIV, bit 1 SPSEL. A handler writing nPRIV changes the privilege of the thread it returns to; a handler's write to SPSEL is ignored, because SPSEL follows EXC_RETURN | [V] | v7M B1.4.4 |
| F.020112-4 | After `MSR CONTROL` an `ISB` is required before the new state is guaranteed for following instructions | [V] | v7M B1.4.6 |
| F.020112-5 | Registers: R0-R3, R12 scratch and saved by hardware on an exception; R4-R11 preserved by functions (a context switch saves them); R13 SP = MSP or PSP, bits 1:0 always 0; R14 LR = return address or EXC_RETURN; R15 PC, bit 0 of a branch target must be 1 (Thumb). xPSR: N Z C V Q (31-27), ICI/IT (26:25, 15:10), T (24), IPSR (8:0). T must be 1: a branch to an even address through a register clears it and the next instruction raises INVSTATE. ICI/IT holds either the rest of an `IT` block or the register at which an interrupted `LDM/STM` continues. IPSR = running exception number, 0 in thread mode | [V] | v7M B1.4.2 |
| F.020112-6 | Exhaustive list of what unprivileged thread code **cannot** do: (1) access the PPB 0xE000_0000-0xE00F_FFFF (BusFault), except STIR when CCR.USERSETMPEND = 1; the PPB holds NVIC, SCB (VTOR, AIRCR, SHCSR, CCR), SysTick, DWT, FPB, the ROM table; (2) write PRIMASK, FAULTMASK, BASEPRI (RAZ/WI) or change masks with `CPS` (ignored); (3) clear CONTROL.nPRIV; (4) raise an exception other than SVC by itself (and faults) | [V] | v7M B1.4.3, B3.1.1 ("Unprivileged access to the PPB causes BusFault errors unless otherwise stated"), B5.2, B1.5 |
| F.020112-7 | Everything else is allowed unprivileged: every load and store outside the PPB, every instruction fetch from executable memory; all RAM here is in the Code region and executable (measured: code in SYSRAM1 at 0x03020000 runs unprivileged; **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [V] [M] | v7M B3.1 · TRM-RKNanoD-1.0 fig 2-1 · REC:T34 |
| F.020112-8 | Measured: an unprivileged-style access to the SCS faults precisely (REC:T31 control store: CFSR 0x8200, BFAR 0xE000E19C); in REC:T34 the SCS was the **only** block that refused an unprivileged read: no access outside the core ended in a bus fault (the clock unit, power unit, pins, screen, USB, DMA and both MSHC among them); 12 of 30 rows read 0 both ways (a silent refusal there is not excluded); no SoC block has a documented privilege or access check (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [M] [V] | REC:T31 · REC:T34 · TRM-RKNanoD-1.0 (absence: no privilege or access check in any block chapter) |
| F.020112-9 | Bus "privilege" bits carry no authority: DMAC PROTCTL maps to HPROT, no slave is documented to check HPROT (home: [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md); **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [V] [D] | TRM-RKNanoD-1.0 table 8-4 |
| F.020112-10 | What the core enforces against unprivileged code: no SCS access (precise BusFault); no `CPS`, no `MSR` to the masks, no CONTROL change except dropping privilege; privilege raised only by an exception; EXC_RETURN values special only in handler mode (a thread branching to 0xFFFFFFFx fetches from an XN region → MemManage); no execution from 0x4000_0000-0x5FFF_FFFF or above 0xA000_0000 (XN, for everyone); pre-emption: a thread cannot mask interrupts, so the scheduler always gets the CPU back **as long as the thread does not write kernel memory or peripherals** | [V] [M] [D] | v7M B3.2, B5.2, B1.4.4, B1.5.8, B3.1 · REC:T31 |
| F.020112-11 | CCR 0xE000ED14 bits: 0 NONBASETHRDENA (return to thread mode with exceptions still active), 1 USERSETMPEND (STIR open to unprivileged code), 3 UNALIGN_TRP, 4 DIV_0_TRP, 8 BFHFNMIGN, 9 STKALIGN; reset 0x00000200 (STKALIGN's reset value set by the STKALIGNINIT input). At hand-over from the loader CCR = 0x200: USERSETMPEND = 0, NONBASETHRDENA = 0 | [V] [M] | v7M B3.2.8 · ARM-DDI0337G p. 8-26 · REC:T34 |
| F.020112-12 | munix@8e4d7b4: tasks on PSP, kernel and handlers on MSP, CONTROL per task; `MSR CONTROL` + `ISB` as the architecture asks, on every switch (`arch/armv7m/src/switch.S:36-47`); the syscall path of that time was described as a two-SVC trampoline (not re-checked) | [V] code · [S] trampoline | munix@8e4d7b4 · NOTES:specs |
| F.020112-13 | Costs of software fault isolation instructions on this core (c0 / c1 cycles): a store into a 2^k region at base B: `BFI rA, rB, #k, #(32−k)` (bits 31:k replaced by the base; a reserved register holds B >> k), 1 / 2 per store (`BIC` with ~(2^k−1) is not encodable for all masks); a bounds compare instead (non-power-of-two regions) `CMP`/`IT`/`CMP`, 3-4 / 6-8; an indirect branch forced to an aligned bundle (`BIC`, `ORR #1`), 2 / 4; a verifier that proves bounds at install time, 0 at run time. For memory-heavy code with ~30 % stores, masking every store adds ~0.3 cycles per instruction (~25 % at c0); masking loads too roughly doubles that | [V] [D] [S] | ARM-DDI0337H Table 3-1 · Wahbe, Lucco, Anderson, Graham, "Efficient Software-based Fault Isolation", SOSP 1993 |



## 3. Derivation
**3.1 What the privilege level gives here** [D]. Without an MPU the default memory map applies to everyone [V v7M B3.1].

So the privilege level guards against **accidents** (a buggy app cannot mask interrupts or reprogram the NVIC by mistake through the
normal API), **not** against hostile native code (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Any security claim for native apps must come from software: an install-time checker
that proves the code touches only its region, or an interpreter/VM (decided 2026-12-31, planned; today only VM apps start from storage: from storage only checked native or VM apps start, checked native first, VM as the
alternative; unchecked native code from storage is refused). Formal statement and proof: C5.00.01 What the silicon enforces
(its theorem and corollaries: privilege is fault containment; core B, DMAC1, DMAC2 and possibly USB can write core A's SRAM
unseen by core A's DWT).

**3.2 Why dropping privilege needs no exception.** Setting nPRIV is allowed in thread mode (F.020112-2) and `ISB` makes it effective before
the next instruction (F.020112-4); if the thread is pre-empted between `MSR CONTROL` and the following branch, the switch saves its CONTROL
(nPRIV now 1) and restores it, so it resumes unprivileged [D]. That is what makes a one-SVC syscall with self-demotion valid;
the path design is C3.02.02 System-call paths: fast calls in handler mode, general calls by one SVC and self-demotion. A user jump into such a trampoline runs
unprivileged (nPRIV is only cleared by the SVC handler), so its privileged accesses bus-fault [D].

**3.3 Why USERSETMPEND and NONBASETHRDENA stay 0.** USERSETMPEND = 1 would let unprivileged code pend any line through STIR: spoofed
DMA-done, mailbox or UART interrupts, interrupt storms, and pends of lines 41-239 whose vectors lie beyond the table
([A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md) F.020105-17) [D]. NONBASETHRDENA = 1 allows returning to thread mode with handlers still
active, which breaks the "handler = kernel, thread = program" line (C3.00.02 Why the line is hardware: handler mode, one MSP, SRP on the NVIC) [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020112-1 | `CCR.USERSETMPEND = 0` and `CCR.NONBASETHRDENA = 0` (as found at hand-over) | F.020112-11; 3.3 | RAM 0 · code 0 (reset values kept; no write) · cycles 0 · battery 0 | software interrupt storms, spoofed device interrupts, vectors read past the table; a broken handler/thread line | SETTLED (forced by F.020112-11 and 3.3) | B3.02.07 first set-up: interrupts, vectors, debug; C10.05.03 configuration scrubbing |
| R.020112-2 | Every `MSR CONTROL` is followed by `ISB` before code that depends on the new privilege or stack | F.020112-4 | RAM 0 · code 2 B per `MSR CONTROL` · 3 cycles (c0, T-144) / 4 (c1) per `ISB` · battery 0 [M H5I] | a few instructions run with the old privilege/stack | SETTLED | C3.02.01 PendSV context switch; C3.02.02 system-call paths |
| R.020112-3 | CCR is written once at boot by the kernel (DIV_0_TRP per [A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md) R.020104-1, UNALIGN_TRP only in test builds, BFHFNMIGN only inside the crash dumper ([A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md) R.020107-3), STKALIGN kept 1) and read back; the idle audit re-checks it | F.020112-11 | RAM 0 · code ≈ 16 B (write + read-back + audit compare) · ≈ 6 cycles once per boot + 2 per idle audit · battery 0 | silently changed fault behaviour | SETTLED | B3.02.07 first set-up: interrupts, vectors, debug; C10.05.03 configuration scrubbing |
| R.020112-4 | Documentation and UI call privilege "fault containment"; no protection is claimed from it for native code | 3.1 | 0 · 0 · 0 · 0 (wording) | a false security claim | SETTLED | C5.00.01 what the silicon enforces; C11.00.03 attacker classes |

Rules elsewhere resting on these facts (not restated): apps unprivileged on PSP with CONTROL = 3 and "any native code
is trusted with the whole chip" (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) → C5.00.01 What the silicon enforces; syscall argument
range checks, SVC validation, fast/general paths → C3.02.02 System-call paths: fast calls in handler mode, general calls by one SVC and self-demotion;
CONTROL + ISB only on change in the switch and switch-in checks of SP/CONTROL/canary →
C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change; software isolation costs and the C2 format →
C5.00.01 What the silicon enforces and the C2 confined format (C5.02.01 overview and invariants, C5.02.02 windows by `BFI`, C5.02.10 costs).



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020112-1 | a thread branches to an EXC_RETURN value | fetch from XN → MemManage IACCVIOL | caught; ends the thread | — |
| E.020112-2 | a handler writes SPSEL | ignored (follows EXC_RETURN) | switch stacks through EXC_RETURN | — |
| E.020112-3 | `MSR CONTROL` without `ISB` | the next few instructions may run with the old state | R.020112-2 | — |
| E.020112-4 | a thread pre-empted between dropping privilege and its branch | resumes unprivileged (CONTROL saved and restored) | switch saves CONTROL per thread | — |
| E.020112-5 | unprivileged access to the SCS | precise BusFault (CFSR 0x8200, BFAR = address) | ends the thread | REC:T31 [M] |
| E.020112-6 | an unprivileged read of a block that returns 0 both ways | cannot be told from a silent refusal | never count "reads 0" as protection | T.02.085-W |
| E.020112-7 | unprivileged code writes the GRF response-cycle bits at 200 MHz | silent corruption of all memory (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | confinement (checker/VM) only | — |
| E.020112-8 | unprivileged code loads from a gated PD_HIGH block | with PD_HIGH off: 0 comes back, stores lost, no fault (REC:T35); with PD_HIGH on and `hclk_cal_core` gated: a possible stall of the whole core until the watchdog, open (REC:M3 run 2; not tested by T35) [U] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | confinement; watchdog last line | — |
| E.020112-9 | unprivileged code executes `SVC` with crafted arguments | the kernel acts on its behalf | argument checks (C3.02.02 System-call paths: fast calls in handler mode, general calls by one SVC and self-demotion) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020112-1 | Run everything that does not need the PPB unprivileged | removes the accidental paths (masks, NVIC) | 0 cycles | high | — | adopted by C5.00.01 what the silicon enforces (apps unprivileged on PSP, CONTROL = 3); price: 0 RAM · 0 code · 0 cycles (syscalls cost 26-29 cycles each, measured C1) · battery 0 |
| O.020112-2 | A checker that proves bounds statically where it can and inserts a `BFI` mask only where it cannot | the same guarantee as masking every store (0-25 % run time instead of ~25 %) | install-time work; decision in C5.02 (C2) | medium | the C2 format | adopted by C5.03.01 checker architecture and C5.02.02 windows by BFI (C2 format); price: install-time checker work · 0-25 % run time · battery in proportion |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020112-1 | a saved context in a task record (SP, R4-R11, CONTROL) | a stray store into kernel data (no MPU) | at switch-in: SP inside the task's stack range, CONTROL in the allowed set for the task's kind (privileged task 0; user task 1, or 0 only while in a syscall) | end the thread; if the record list is damaged, reset | C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change (~6-10 cycles per switch) |
| C.020112-2 | interrupt integrity | a stray privileged CCR write opens STIR to apps | CCR read-back audit | rewrite | R.020112-3 |

## 8. Protection and security
The privilege bit is the one place where the silicon enforces separation on this chip, and it covers only the PPB and the special
registers (F.020112-6, F.020112-8). Attack paths through the core's machinery:

| Path | Possible? | Answer |
|---|---|---|
| forge EXC_RETURN from a thread | no | none needed |
| overwrite the vector table, wait for an exception | yes without a checker (**app from storage: not reachable today · native app built into the image: MUNIX, partly fixed**) | checker/VM; DWT watch detects ([A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md)) |
| overwrite a saved context of a privileged thread | yes without a checker (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | checker/VM; switch-in checks catch CONTROL tampering for user tasks |
| `SVC` with crafted arguments | yes | argument checks |
| deny service: infinite loop | no effect on others (pre-emption) | time slicing |
| deny service: write CRU/PMU/WDT | yes without a checker (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | checker/VM |
| deny service: an access to a gated block | yes without a checker: silent zeros or lost stores (REC:T35, REC:T22), or in the possible, open case (PD_HIGH on, clock gated; REC:M3) the whole core until the watchdog [U] (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | checker/VM; watchdog as last line |
| PendSV/SVC storms | PendSV pending needs ICSR (privileged); SVC storms cost only the caller's time | none needed |
| use the DWT/FPB to patch kernel code | SCS is privileged-only | none needed |

Side channels and glitching: no cache, predictor or TLB state, so no classic timing channels; data-dependent multiply/divide time and
contention remain but there is no secret to leak; glitching needs physical access and the core has no glitch detector [U: none in the
TRM]; the software answer is duplicated critical checks (tens of cycles each) (C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter,
C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM).
Defences and costs summary: unprivileged apps 0; USERSETMPEND = 0; syscall argument checks 4-8 cycles per pointer; switch-in record checks ~10 cycles per switch; DWT watches 0 (1-2 stores per switch for
the thread band); errata/image scan build time; install-time checker install time + 0-25 %; VM/interpreter typically 10-50× slower [S]; MUNIX's VM measured on the device 165-170× native on a game's own work today and 73-75× in the kernel's next round, checked native 1.44-1.50× [M REC:T47] (C5.05.03 The VM's cost: interpreter speed and size).

## 9. Open questions
None.



## 10. Cross-links
- **Up:** [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md) (no MPU), [A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md) (masks), [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md).
- **Down:** C5.00.01 What the silicon enforces, C3.02.02 System-call paths: fast calls in handler mode, general calls by one SVC and self-demotion,
  C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change, C3.00.02 Why the line is hardware: handler mode, one MSP, SRP on the NVIC,
  C11.00.06 Boundaries: separate chips, the 8 s circuit, the ROM, software, privilege — and why privilege is none, C2.07.02 Who can write what: the reachability matrix.
- **Sideways:** [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md) (EXC_RETURN), [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md), [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md), C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, TRM-RKNanoD-1.0, v7M-ARM, REC:T34, REC:T31, ARM-DDI0337G, munix@8e4d7b4, REC:T35 2027-01-01, REC:T22 2027-01-01, NOTES:specs, REC:M3, REC:T47.
