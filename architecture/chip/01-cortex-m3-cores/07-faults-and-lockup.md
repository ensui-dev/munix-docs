# A2.01.07 Faults, escalation, imprecise bus faults and lockup

> A2.01.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what does the core do when something goes wrong, what can a fault handler trust, and how does a core end up locked?
**Answer:** four fault classes (MemManage, BusFault, UsageFault, HardFault); the three configurable ones are disabled after reset and
escalate to HardFault (FORCED) when disabled or unable to pre-empt, CFSR still naming the cause. Bus faults on buffered stores are
**imprecise**: measured 6 instructions late (or at the next `SDIV`), BFAR invalid; `ACTLR.DISDEFWBUF` makes them precise. MMFAR and BFAR
are one register. A fault while stacking leaves an unwritten frame; a data bus fault at priority −1 locks the core, which then fetches
one address forever until reset, NMI, a debugger or the cause going away. Stores to the boot ROM vanish silently; reads behind it and
0x02000000 fault. A dead block is not a fault either: with PD_HIGH off its RAM and mailbox read 0 and lose stores, a gated APB block loses stores and reads its old value (one run each); the third case, the core-B side powered with its clock gated (PD_HIGH on, `hclk_cal_core` gated), stalled until the watchdog in REC:M3's hanging images and was not tested by T35: a possible stall, open. **Status: SETTLED** [V]/[M REC:T31, REC:T32]; lockup detection bit and the hole-overflow
sequence on the device are open (T.02.063, T.02.071).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020107-1 | Fault classes: **MemManage** (XN fetch, even without an MPU: only a jump into 0x4000_0000-0x5FFF_FFFF or above 0xA000_0000 here); **BusFault** (error response on fetch, data, stacking, unstacking; unprivileged PPB access; precise or imprecise); **UsageFault** (undefined instruction, INVSTATE, INVPC, unaligned trap or unaligned LDM/LDRD…, divide-by-zero trap, NOCP); **HardFault** (vector read error, escalation) | [V] | v7M B1.5.2, B3.5 |
| F.020107-2 | Configurable faults are disabled after reset (SHCSR bits 16-18 = 0); disabled or unable to pre-empt → HardFault with HFSR.FORCED, CFSR still names the cause | [V] | v7M B1.5.14, B3.2.13 |
| F.020107-3 | An imprecise BusFault (buffered store) does not escalate by priority: it pends until it can run; if BusFault is disabled it becomes a HardFault | [V] | v7M B1.5.14 |
| F.020107-4 | Measured: a store to an unmapped address (0x02000000) with the write buffer on faults **imprecisely** (CFSR 0x0400 = IMPRECISERR, BFAR not valid) **6 instructions later** in each of three runs, or at the very next instruction if that is an `SDIV`; a read, or a store with DISDEFWBUF = 1, faults **precisely** (CFSR 0x8200 = PRECISERR + BFARVALID, BFAR = the address). The delay is a time (how long the bus takes to say no), not an instruction count; `DSB` after a suspicious store forces the fault to arrive there | [M] [V] | REC:T31 · REC:T32 · ARM-DDI0337H §4.3.1 |
| F.020107-5 | A store to the boot ROM (0x0-0x3FFF, remap 0) is silently ignored: word, halfword and byte stores at 0x0, 0x8C, 0x3FFC and a buffered store, ROM unchanged afterwards. Reads behind the ROM (0x4000, 0xFFFC) bus-fault precisely; 0x02000000 faults on read and store. HFSR FORCED each time (BusFault not enabled separately in the test). 0x4001-0xFFFB is assumed to fault [?]; 0x00010000 and up not tried; under remap 1 address 0 is PMU-SRAM (a null store would really write) | [M] [V] remap case | REC:T31 · REC:T32 · TRM-RKNanoD-1.0 fig 2-1 |
| F.020107-6 | MMFAR (0xE000ED34) and BFAR (0xE000ED38) are **one physical register** on the M3: a second fault can overwrite the address of the first | [V] | ARM-DDI0337H §4.2 |
| F.020107-7 | Derived exception on entry (a fault while stacking): STKERR / MSTKERR; escalated to HardFault if the pre-empted priority ≥ the derived one's; may be taken by late arrival, the original exception stays pending; the frame is not written | [V] | v7M B1.5 p. B1-547 "Derived exceptions on exception entry" |
| F.020107-8 | At a priority below 0: a BusFault while stacking causes lockup only when taking NMI from priority −1; a precise data BusFault at −1 locks up unless `CCR.BFHFNMIGN` = 1 (then ignored); a fetch BusFault at −1 locks up | [V] | v7M B1.5.15 table "Possible faults when executing at a priority of less than 0" |
| F.020107-9 | In lockup the core repeatedly fetches the lockup address (PC shows 0xFFFFFFFE if a vector or the stack was the problem, else the failing instruction or fetch); exits: NMI (if locked in HardFault), reset, debugger halt, or the cause going away (another master fixing memory; Arm advises against relying on it). Typical causes: a fault inside the HardFault handler, `SVC` inside it, a broken vector table or MSP at reset | [V] | v7M B1.5.15 |
| F.020107-10 | Implementation-defined on r2p0: exceptions on stacking from HardFault to NMI lock up at NMI priority; on unstacking from NMI to HardFault at HardFault priority | [V] | ARM-DDI0337H §3.9.1 |
| F.020107-11 | GRF_SOC_STATUS0 / GRF_SOC_STATUS1 (0x500100E0 / 0x500100E4), per core: bit 0 sleeping, bit 1 deep sleep, bit 2 **lockup**, bit 3 halted by a debugger; documented, not tested | [V] [U] → T.02.063-W | TRM-RKNanoD-1.0 ch4 |
| F.020107-12 | The watchdog counts pclk, independent of the cores; interrupt-first mode resets on the second timeout (block facts: [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md)) | [S] [V] | TRM-RKNanoD-1.0 ch20 |
| F.020107-13 | No MPU on either core | [M] | REC:T0 · REC:M3 |
| F.020107-14 | CFSR 0xE000ED28 (three registers in one word; flags sticky until written with 1): 0 IACCVIOL (fetch from XN), 1 DACCVIOL (MPU only: cannot happen), 3 MUNSTKERR, 4 MSTKERR (MPU only), 7 MMARVALID; 8 IBUSERR (fetch bus error, counted only when the instruction would run), 9 PRECISERR, 10 IMPRECISERR, 11 UNSTKERR, 12 STKERR (usually SP left the RAM), 15 BFARVALID; 16 UNDEFINSTR, 17 INVSTATE (T bit/IT state: branch to an even address, null function pointer with an even vector), 18 INVPC (bad EXC_RETURN), 19 NOCP (FPU code), 24 UNALIGNED, 25 DIVBYZERO | [V] | v7M B3.2.15 |
| F.020107-15 | HFSR 0xE000ED2C: 1 VECTTBL (the vector itself could not be read), 30 FORCED (escalated: look in CFSR), 31 DEBUGEVT (a debug event such as `BKPT` without a debugger or monitor). DFSR 0xE000ED30: 0 HALTED, 1 BKPT, 2 DWTTRAP (seen here [M REC:T32]), 3 VCATCH, 4 EXTERNAL | [V] [M] | v7M B3.2.16-17 · REC:T32 |
| F.020107-16 | UsageFault works on both cores: core B reported exception 6 | [M] | REC:M3 |
| F.020107-17 | `CCR.BFHFNMIGN` lets code at −1 or −2 probe an address without dying (precise data bus errors ignored): the tool for a crash handler that dumps memory | [V] | v7M B3.2.8 |
| F.020107-18 | **An access to a block without power or clock raises no fault.** Measured: core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH off, also with its clock off, all returned (7/7): reads 0, stores lost, no bus fault, no reset [M REC:T35 2027-01-01, one run]; a store to an APB block with its pclk gated was lost, its read gave the old value, no stall [M REC:T22 2027-01-01, one run]. The third case stays open: with PD_HIGH **on** and `hclk_cal_core` gated, HIGHRAM stores never completed and the watchdog reset the player [M REC:M3 run 2]; T35 did not test that case, so it is a possible stall until T.02.284-W / T.A2.111-W / T.B3.020-D. A transfer that never completes would stall the core mid-instruction with no fault and no interrupt (it cannot be abandoned), the watchdog being the only way out; whether any access on this chip does that is [U] (home: [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md)) | [M] [U] stall | REC:T35 2027-01-01 · REC:T22 2027-01-01 · REC:M3 run 2 |
| F.020107-19 | RAM blocks whose lowest address borders a hole: SYSRAM0 at 0x03000000 (core A's data RAM; below: reserved down to 0x01080000) and HIGHRAM0 at 0x01000000 (core B's code RAM; below, in core B's map, reserved 0x00020000-0x00FFFFFF after the alias). Measured faulting addresses are only 0x4000, 0xFFFC and 0x02000000; whether the words right below the RAMs (0x02FFFFFC, 0x00FFFFFC) fault is untested (T.02.012-D, home [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md)) | [V] [M] | TRM-RKNanoD-1.0 fig 2-1 · REC:T31 |
| F.020107-20 | munix@8e4d7b4 leaves SHCSR = 0 (configurable faults disabled, so faults arrive as HardFault with FORCED) and does not reserve 0x00 for faults (**MUNIX, not fixed**) | [V] | munix@8e4d7b4:soc/rknanod/system/system.c:75 · munix@8e4d7b4:soc/rknanod/first/first.c:126 · munix@8e4d7b4:arch/armv7m/src/port.c |



## 3. Derivation
**3.1 Who is to blame: precise vs imprecise.** A precise fault has the culprit's PC in the stacked frame. An imprecise BusFault arrives
~6 instructions (about one APB round trip, ≈ 2 pclk: ~80 ns at pclk 24-25 MHz, ≈ 56 ns at pclk 36) after the store, at whatever instruction runs then [M REC:T31, REC:T32]. **Hazard [D]:** if
the faulting store was the last thing a thread did before an interrupt/PendSV, the error can arrive after the context switch and the
handler blames the new thread. **Claim:** if PendSV's first instruction is `DSB`, every imprecise BusFault caused by a store of the
outgoing thread is taken while `current` still names it. Assumptions: (1) `DSB` completes only after all earlier accesses completed,
including the buffered store and its error response [V v7M A3.7.3]; (2) BusFault at 0x00 outranks PendSV at 0xF8, so a BusFault pended
during PendSV pre-empts it at once (F.020107-3); (3) PendSV's own entry does not issue the thread's stores (stacking bypasses the write
buffer [V G §1.6]). Sketch: the last store S is buffered or in flight at PendSV entry; the `DSB` waits for S; if S errs, the BusFault
pends before any later PendSV instruction and pre-empts before `current` changes. ∎ **What breaks it:** band-U/K handlers running between
the thread's store and PendSV: their stores and the thread's are serialised by the one-entry buffer, so an error arriving in such a
handler blames its context. Full precision needs DISDEFWBUF = 1 (every store to slow memory then stalls for its full access: ≈ 2 pclk for an APB store). The rule (DSB first,
DISDEFWBUF in debug, records say precise/imprecise, both suspects in release) lives in C10.03.06 Imprecise fault attribution
and C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change.

**3.2 What happens when MSP runs into the hole below SYSRAM0** [D from F.020107-7, -8]:
1. A `PUSH` or local store below 0x03000000 → precise BusFault (PRECISERR).
2. BusFault entry stacks on MSP, also in the hole → derived STKERR. The pre-empted priority (the overflowing code's, ≥ 0x08) is lower
   than BusFault's (0x00), so the derived fault is not escalated; it has the same priority as the original BusFault, so late arrival
   does not apply and it merges with the pending BusFault. The handler starts with CFSR = PRECISERR | STKERR and **an unwritten frame**:
   SP points into the hole.
3. The BusFault handler's first `PUSH` faults: precise BusFault at its own priority → escalates to HardFault. HardFault entry stacks on
   MSP → derived fault on HardFault entry; HardFault is already the target, so the core enters HardFault with an unwritten frame (no
   lockup: stacking lockup happens only for NMI taken from −1).
4. The HardFault handler's first `PUSH` is a precise data BusFault at priority −1 → **lockup** (BFHFNMIGN = 0).

So the hole alone turns a silent overflow into a lockup unless the fault handlers never push before moving SP. The emergency-stack
design that follows (handlers switch SP first, emergency stack below the main stack, `MSR MSP` from a constant, never `LDR SP`
(erratum 752419)) is C2.04.04 The emergency stack and the fault entry; the DWT guard band and the stack-clash
argument are C2.04.05 Stack overflow detection without an MPU. Device check: T.02.071.

**3.3 Lockup on this chip.** The locked core fetches one address forever (F.020107-9): its code RAM sees one fetch per cycle (one per
2 with the response cycle), stealing slots from DMA on that RAM [D]. Lockup is therefore not quiet and must end fast. Exits available
here: reset (watchdog, or the other core resetting it through the CRU), NMI (no source documented, F.020106-19), or the cause going away.
Cross-core recovery [D from F.020107-9]: if core B locks up in HardFault on an undefined instruction, core A could overwrite that
instruction in HIGHRAM0 and core B would continue; Arm advises against relying on this; resetting core B through the CRU is simpler.
Detection: core A reads GRF_SOC_STATUS1 bit 2 (T.02.063) or watches a heartbeat word. Policy: C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help,
C10.03.05 HardFault, escalation and lockup.

**3.4 What a fault handler may trust** [D]:

| Item | Trust | Why |
|---|---|---|
| CFSR / HFSR / DFSR | yes, sticky until written | F.020107-14/-15 |
| BFAR / MMFAR | only if VALID is still set after reading the address | F.020107-6 |
| stacked frame | only if the fault was not STKERR/MSTKERR and SP was in range | F.020107-7 (frame not written) |
| stacked PC | exact for precise faults; "some instructions later" for imprecise | F.020107-4 |
| `current` thread | right for precise faults; right for imprecise ones only with DSB-first (3.1) | 3.1 |
| the vector table and kernel text | only if their CRC matches | stray writes are silent (C2.07.03 Guard, monitor and seals: detecting damage to kernel memory) |

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020107-1 | SHCSR enables MemManage, BusFault and UsageFault at boot (their priority: the faults' group in C3.01.01 The priority table (one table for both cores)); HardFault then means "fault in a fault handler, vector read error, or a fault under PRIMASK": a kernel error, not an app error | F.020107-2; F.020106-9 | RAM 0 · code ≈ 8-12 B (one SHCSR write + three SHPR bytes) · once per boot · battery 0 [D]; three more fault handlers ≈ 60-100 B [E] | every app fault arrives as HardFault FORCED and its handler cannot tell app from kernel | WORKING | B3.02.07 first set-up: interrupts, vectors, debug (SHCSR at hand-over); C10.03.05 HardFault, escalation and lockup |
| R.020107-2 | Fault handlers read BFAR/MMFAR **first**, then check that the VALID bit is still set, then clear the status bits (write 1) | F.020107-6 | RAM 0 · code ≈ 6 B · 2 loads per fault (PPB, 1-2 cycles each) · battery 0 [D] | a nested fault's address reported as the first one's | SETTLED | C10.03.05 HardFault, escalation and lockup; C10.08.01 breadcrumb record |
| R.020107-3 | `CCR.BFHFNMIGN = 1` only inside the crash dumper that walks memory at priority −1, cleared otherwise | F.020107-8, -17 | RAM 0 · code ≈ 8 B (set/clear around the dump) · 2 CCR writes per dump · battery 0 | real bus errors in HardFault ignored | SETTLED | C10.08.01 breadcrumb record (crash dumper) |
| R.020107-4 | A fault handler drains (`DSB`) and re-reads CFSR before returning (an imprecise BusFault can arrive while BusFault is active and pends behind it) | F.020107-3 | RAM 0 · code ≈ 6 B · one `DSB` + one CFSR load per fault handler exit (≈ 3 cycles + drain) · battery 0 | a second fault lost or taken after the handler believes it is done | SETTLED | C10.03.06 imprecise fault attribution |
| R.020107-5 | The fault path's reporting code (crash record to PMU-SRAM) uses only always-on PMU-SRAM with precomputed addresses and calls no drivers | F.020107-8 (a fault in HardFault → lockup) | RAM: the record's PMU-SRAM band (size owned by C10.08.01) · code 0 extra (no driver calls) · cycles 0 · battery 0 | lockup instead of a record | SETTLED | C10.08.01 breadcrumb record; C2.04.04 emergency stack and the fault entry |

Rules elsewhere resting on these facts (not restated): DSB first in PendSV/SVC, DISDEFWBUF in debug builds, precise/imprecise in the
record → C10.03.06 Imprecise fault attribution; MSP at SYSRAM0's bottom
above an emergency stack, handlers switch SP before pushing (core-B half under C-6) → C2.04.04 The emergency stack and the fault entry,
C2.04.03 Core B's stacks; DWT guard band and canary → C2.04.05 Stack overflow detection without an MPU;
watchdog kicked by the health path from idle and from the timer path (C-33), core A resets a locked core B → C3.04.02 Watchdog feed: health checks, from the idle path and the timer path,
C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help; fault handlers never resume a faulting instruction →
[A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md); power/clock guard and the read-back proof of a set-up → [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md).



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020107-1 | fault in a band-U/K handler | taken as itself (faults' group above) | R.020107-1 | — |
| E.020107-2 | fault in a fault handler | HardFault (FORCED) | HardFault = kernel failure path | — |
| E.020107-3 | fault in HardFault | lockup (most cases) | HardFault handler minimal, own stack; watchdog | T.02.071-W |
| E.020107-4 | imprecise BusFault while BusFault is active | pends, runs after | R.020107-4 | — |
| E.020107-5 | imprecise BusFault after a context switch | misattribution | DSB-first (3.1) | T.02.072-W |
| E.020107-6 | MMFAR/BFAR overwritten by a nested fault | wrong address | R.020107-2 | — |
| E.020107-7 | watchpoint hit inside the faults' band | DebugMonitor cannot pre-empt (same priority); a derived DebugMonitor on entry is ignored | accept: the emergency-stack watch is a debug aid, the hole is the backstop | — |
| E.020107-8 | lockup of core A | fetches one address forever, steals code-RAM slots | watchdog | — |
| E.020107-9 | lockup of core B | same, on HIGHRAM0 | core A detects (GRF bit or heartbeat), resets core B | T.02.063-W |
| E.020107-10 | fault in the fault handler's reporting code | HardFault → lockup | R.020107-5 | — |
| E.020107-11 | `CCR.BFHFNMIGN` left set | real bus errors in HardFault ignored | R.020107-3 | — |
| E.020107-12 | jump to an even address (corrupted pointer) | INVSTATE UsageFault | caught; ends the thread | — |
| E.020107-13 | jump to address 0 (null function pointer) | executes the boot ROM's vector words as code: undefined, likely a fault some instructions later | DWT comparator on the null page catches reads of 0-255 (C2.07.05 Null and low addresses on both cores) | — |
| E.020107-14 | jump into the XN region (peripheral addresses) | MemManage IACCVIOL | caught | — |
| E.020107-15 | store to the boot ROM / through a null pointer (remap 0) | silently ignored; reads return ROM bytes below 0x4000 | DWT null watch (C2.07.05 Null and low addresses on both cores) | REC:T31 [M] |
| E.020107-16 | fault during stacking (stack in a hole) | derived STKERR/MSTKERR, frame not written | fault handlers switch SP first | T.02.071-W |
| E.020107-17 | fault during unstacking (UNSTKERR) | derived exception on return, tail-chained | end the thread whose PSP is bad; kernel MSP bad → reset | — |
| E.020107-18 | NULL plus a large offset | real memory at 0x01000000 (HIGHRAM): silent corruption | null watch covers only the low window | — |
| E.020107-19 | an access crossing 0x3FFF/0x4000, core B's null, remap 1, DMA to address 0, a jump through a null pointer | not covered by REC:T31/REC:T32 | see C2.07.05 Null and low addresses on both cores | — |
| E.020107-20 | core A tries to "repair" a locked core B by rewriting its memory | works architecturally, advised against | reset core B instead | — |
| E.020107-21 | an access to a dead block (PD_HIGH off, a gated clock) | no fault: zeros or the old value, stores lost (REC:T35, REC:T22); with PD_HIGH on and `hclk_cal_core` gated a possible stall until the watchdog, open (REC:M3 run 2; not tested by T35) [U] | a set-up is proven by reading back a known non-zero or changed value, never by the absence of a fault; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) | — |
| E.020107-22 | The research notes disagreed on whether MUNIX enables the configurable faults; the code writes SHCSR = 0 | — | the code decides: today disabled (F.020107-20); v1: R.020107-1 | — |



## 6. Optimisations
None of its own: the fault machinery's cost matters only on the fault path. Keeping the write buffer in release builds and
DISDEFWBUF only in debug builds (release APB store ~1 cycle for the core instead of a 2-pclk stall: ~15 cycles at 200 MHz with
APB/8, ~8 at T-144 with pclk 36; imprecise faults handled by DSB-first) is a write-buffer setting with its home in [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020107-1 | fault diagnosis | MMFAR/BFAR shared, overwritten by a nested fault | read the address, then check VALID | report "address unknown" | R.020107-2 (2 loads) |
| C.020107-2 | fault attribution | imprecise BusFault arriving after a switch | DSB first in PendSV/SVC | — | C10.03.06 Imprecise fault attribution (1-16 cycles) |
| C.020107-3 | DMA throughput on a locked core's code RAM | the locked core's endless fetches take port slots | watchdog / GRF lockup bit / heartbeat | reset the core | fast lockup exit |
| C.020107-4 | fault behaviour | stray privileged write clears SHCSR enables (diagnosis poorer) or sets CCR.BFHFNMIGN / clears DIV_0_TRP | read-back audit | rewrite | written once at boot ([A2.01.12 Privilege, CONTROL and the configuration register CCR](12-privilege-and-control.md)) |

## 8. Protection and security
Faults are the hardware's only immediate reaction to bad accesses: bad instructions, bad EXC_RETURN, XN fetches, unprivileged PPB
access and bus errors on holes. They never fire for a wrong store into valid RAM, a write to a peripheral, or a store to the boot ROM
(silent) [D]. An attacker with native code can force faults at will (cheap denial of service only inside its own
context while the kernel ends the thread) or, in the possible, still open case (PD_HIGH on with its clock gated, REC:M3 run 2), stall the whole core with one access (no fault, watchdog only) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); with PD_HIGH off or an APB block's pclk gated the access returns zeros or the old value (REC:T35, REC:T22)
(C5.00.01 What the silicon enforces, C11.03.15 Containment analysis).
The crash path must not print into the powered Bluetooth module (its UART1 RX is the module's input: C11.03.09 Bytes from the Bluetooth module (UART1)).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does GRF_SOC_STATUS1 bit 2 show core B's lockup (core B runs `UDF` inside its HardFault handler; core A reads 0x500100E4, then resets core B); same for bit 0 with `WFI` and bits 0+1 with SLEEPDEEP | T.02.063-W | bit 2; bit 0; bits 0 and 1 | not set: use a heartbeat word | lockup detection of core B |
| Does an MSP overflow into the hole below 0x03000000 reach a naked fault handler that switches SP, without lockup? (MSP 64 bytes above 0x03000000, recursive function, handler switches to an emergency stack, writes CFSR/HFSR to PMU-SRAM, resets) | T.02.071-W | record shows PRECISERR and/or STKERR, no lockup, normal reset | watchdog reset, no record: the lockup path differs from 3.2; revise | C2.04.04 The emergency stack and the fault entry |
| Does `DSB` first in PendSV attribute an imprecise fault to the outgoing thread? Thread 1 stores to 0x02000000 then yields; record which `current` the BusFault handler sees, with and without the `DSB` | T.02.072-W | with DSB: thread 1 always; without: sometimes thread 2 | with DSB still thread 2: the error arrives after DSB completes; only DISDEFWBUF fixes it | C10.03.06 Imprecise fault attribution |



## 10. Cross-links
- **Up:** [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md), [A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md), [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md).
- **Down:** C10.03.05 HardFault, escalation and lockup, C10.03.06 Imprecise fault attribution,
  C10.03.04 Stack overflow without an MPU, C2.04.04 The emergency stack and the fault entry,
  C2.04.05 Stack overflow detection without an MPU, C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help, C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM.
- **Sideways:** [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md) (DebugMonitor, DFSR), [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md),
  R1.01.06 C-6 Core B's main stack: HIGHRAM0 bottom or HIGHRAM1, R1.01.07 C-7 Core A's four DWT comparators, five wishes.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T31, REC:T32, ARM-DDI0337H, TRM-RKNanoD-1.0, REC:T0, REC:M3, munix@8e4d7b4, REC:T35 2027-01-01, REC:T22 2027-01-01.
