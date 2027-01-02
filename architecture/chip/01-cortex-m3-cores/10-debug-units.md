# A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports

> A2.01.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what debug hardware does each core have, what can firmware alone do with it, and what survives a
reset? **Answer:** core A has a DWT with **4 comparators** (address match with a mask up to 15 bits = 32 KiB windows, read / write /
both; DebugMonitor exception when no debugger halts the core), **no cycle counter, no profiling counters, no trace**; an FPB is present
(size 2 or 6 unknown; its remap/patching is impossible here); ITM, TPIU and ETM are absent. Watchpoints **report after** the store (the
next instruction; 3 later for a buffered store), cost nothing, catch unprivileged stores and stores inside BASEPRI sections, but are
**dropped** (not deferred) while PRIMASK is set. After a system reset requested with AIRCR = 0x05FA0004 (SYSRESETREQ alone), DEMCR and DWT_FUNCTION read 0 but DWT_COMP keeps
its value (Arm says debug units survive a system reset: the chip or the loader differs). Each core has an SWJ-DP with an AHB-AP that reaches all
memory even during reset; core A's SWD is forced onto its pads at every reset (`force_jtag`), and no fuse disables the ports (**hardware** (no software can fix it)); start-up clears it. Core B's
DWT/FPB are unmeasured. **Status: SETTLED** [M REC:T32, REC:T34]/[V]; core B, FPB size and SYSRESETREQ scope open (T.02.053, T.02.054, T.02.062).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020110-1 | Units: DHCSR (halt, step; needs a debugger), DEMCR (DebugMonitor on/off, TRCENA), FPB (breakpoints on code addresses), DWT (watchpoints on data addresses); streaming units ITM (software trace words), DWT packets, ETM (instruction trace), TPIU (pin output) | [V] | ARM-DDI0337H ch7-9 |
| F.020110-2 | Core A: DWT_CTRL = 0x4F000000 → 4 comparators, no trace packets, no ETM triggers, **no cycle counter, no profiling counters** (CYCCNT 0xE0001004 and CPICNT/EXCCNT/SLEEPCNT/LSUCNT/FOLDCNT 0xE0001008-18 absent) | [M] | REC:T32 |
| F.020110-3 | ROM table 0xE00FF000 (one word per unit, bit 0 = present): SCS 0xFFF0F003; DWT 0xFFF02003 / absent 0xFFF02002; FPB 0xFFF03003 / 0xFFF03002; ITM 0xFFF01003 / 0xFFF01002; TPIU 0xFFF41003 / 0xFFF41002; ETM 0xFFF42003 / 0xFFF42002; end 0x00000000. On core A: **DWT and FPB present, ITM, TPIU, ETM absent**. The table sits on the external PPB port; the chip maker may put its own table there, and a core without debug has none, so reads run with a fault handler | [V] [M] | ARM-DDI0337H §7.1.1 · REC:T34 |
| F.020110-4 | DWT comparator n: COMP 0xE0001020 + 0x10·n (address; must be a multiple of the window size), MASK 0xE0001024 + 0x10·n (bits 3:0 = number of ignored low bits, **≤ 15** = 32 KiB), FUNCTION 0xE0001028 + 0x10·n (3:0 action: 0 off, 4 instruction address, 5 read, 6 write, 7 read or write; 24 MATCHED, cleared by reading; 8 DATAVMATCH (comparator 1); 11:10 value size; 7 CYCMATCH (comparator 0)); DWT_PCSR 0xE000101C | [V] [M] | v7M C1.8 · ARM-DDI0337H §8.3 · ARM-DDI0337G Table 11-16 · REC:T32 |
| F.020110-5 | DEMCR 0xE000EDFC: 24 TRCENA (DWT, ITM on), 19 MON_REQ, 18 MON_STEP, 17 MON_PEND, 16 MON_EN; vector catch bits 0 CORERESET, 4 MMERR, 5 NOCPERR, 6 CHKERR, 7 STATERR, 8 BUSERR, 9 INTERR, 10 HARDERR. DHCSR 0xE000EDF0 (key 0xA05F in 31:16; 0 C_DEBUGEN **debug port only**, 1 C_HALT, 2 C_STEP, 3 C_MASKINTS, 5 C_SNAPSTALL; read: 16 S_REGRDY, 17 S_HALT, 18 S_SLEEP, 19 S_LOCKUP, 24 S_RETIRE_ST, 25 S_RESET_ST; reading clears the reset flag); DCRSR/DCRDR for a halted core | [V] | v7M C1.6 |
| F.020110-6 | DebugMonitor: exception 12, enabled by DEMCR.MON_EN, priority SHPR3 bits 7:0; an ordinary exception that obeys priorities. **A watchpoint hit while the current priority is the same or more urgent is dropped, not kept** | [V] | v7M C1.5 |
| F.020110-7 | Measured on core A, DebugMonitor at priority 0: catches every store tried (word, halfword, byte at 0x0, 0x8C, 0x3FFC; unprivileged; inside BASEPRI 0x40); exception **1 instruction later**, **3** with a buffered store (DFSR 0x4); a watched read also +1; **with PRIMASK set: no exception, also not once PRIMASK cleared; only DWT_FUNCTION.MATCHED set**; 1,000 stores take 4,007 cycles with the watch off and on (no cost); after a system reset (AIRCR = 0x05FA0004, SYSRESETREQ alone, munix@8e4d7b4:tests/images/t32/main.c `cpu_system_reset`) DWT_FUNCTION and DEMCR read 0, DWT_COMP keeps its value; controls: the word beside the watched one, the watch off, and a read with writes watched give nothing | [M] | REC:T32 |
| F.020110-8 | Set-up recipe (as tried on core A): DEMCR set TRCENA; DWT_CTRL bits 31:28 = count; DWT_FUNCTION0 = 0; DWT_MASK0 = 14 (16 KiB; read back, capped at 15); DWT_COMP0 = base (a multiple of the size); SHPR3 low byte = 0 (DebugMonitor priority); DWT_FUNCTION0 = 6 (write; 5 read, 7 both); DEMCR set MON_EN, clear MON_PEND. A hit raises exception 12 (vector 0x30); the handler checks DFSR bit 2 (DWTTRAP, write 1 to clear) and reads DWT_FUNCTION0 to clear MATCHED. With halting debug on (DHCSR.C_DEBUGEN) the core halts instead | [M] [V] | REC:T32 · v7M C1 |
| F.020110-9 | Watchpoint semantics: a DWT data-address match raises DebugMonitor after the matching access completes ("a debug watchpoint is asynchronous and behaves as an interrupt"): **detection, not prevention**; the store has happened | [V] | v7M C1.8, B1.5.1 |
| F.020110-10 | The DWT watches only its own core's data accesses: DMA (DMAC1, DMAC2, USB, hidden masters SFC/EBC) and the other core are invisible to it | [V] | ARM-DDI0337G ch11 DWT |
| F.020110-11 | Arm's rule: a system reset leaves the debug units alone, only power-on clears them; DEMCR.TRCENA should survive, only its monitor bits clear. **This chip differs:** after SYSRESETREQ (written alone, 0x05FA0004) all of DEMCR and FUNCTION read 0 when our code starts (COMP kept): either the chip drives the core's power-on reset too, or the boot ROM or loader clears them | [V] [M] [U] cause  → T.02.062-W | v7M C1.4, C1.6.5 · ARM-DDI0337G §6.2-6.3 · REC:T32 |
| F.020110-12 | FPB: breakpoints in the Code region (they cover all RAM and ROM of this chip) and patching (a replacement word read from a table instead of ROM); the remap table must lie in 0x2000_0000-0x3FFF_FFFF, where the RKNanoD has no memory, so **patching (also of the boot ROM) is impossible** | [V] | ARM-DDI0337H §7.3 · TRM-RKNanoD-1.0 fig 2-1 |
| F.020110-13 | FPB registers: FP_CTRL 0xE0002000 (0 ENABLE, 1 KEY must be 1 in a write, 7:4 code comparators, 11:8 literal comparators); FP_REMAP 0xE0002004 (28:5 table address, 29 RMPSPT); FP_COMP0-5 0xE0002008-1C (0 ENABLE, 28:2 address, 31:30: 1 lower halfword, 2 upper, 3 both); FP_COMP6-7 0xE0002020-24 literal comparators (patching only). On r2p0 FP_CTRL reports six code comparators even when two exist (SDEN 789571): write a non-zero value with bit 0 clear to FP_COMP2 (0xE0002010), read back; zero = the small unit | [V] [U] size  → T.02.054-W | v7M C1.11 · ARM-EPM039114 SDEN 789571 |
| F.020110-14 | Firmware alone (no debugger): halt and single step by DHCSR impossible (C_DEBUGEN only from the debug port); `BKPT` → DebugMonitor if enabled, else HardFault with HFSR.DEBUGEVT; FPB breakpoint → DebugMonitor; watchpoint → DebugMonitor (works on core A); single step by DEMCR.MON_STEP (one instruction per return from the monitor) possible architecturally, unchecked; vector catch debugger-only | [V] [M] | v7M C1.5.1, C1.6.2 · REC:T32 |
| F.020110-15 | ITM absent: a write to an ITM stimulus port never faults even when nothing is there; debug prints vanish silently. Neither the pin table nor the TRM lists a trace pin | [V] [M] | v7M C1.7 · ARM-DDI0337H §1.4, §8.3 · REC:T32 · REC:T34 |
| F.020110-16 | Debug ports: one SWJ-DP + AHB-AP per core ("invasive debug with core halted", SW-DP and JTAG-DP); the AHB-AP reaches "all memory and registers in the system … and access to debug control registers even while SYSRESETn is asserted". **SYS-JTAG (core A):** TCK GPIO2_B7 = GPIO2_15, TMS GPIO2_B6 = GPIO2_14, iomux 2'b10 in GRF_GPIO2B_IOMUX[15:12]; on the AP30 GPIO2_15 is the panel reset and GPIO2_14 an output of unknown role set high by stock; JTAG0's TDO/TRST/TDI share PLAYON (GPIO2_5), POWERHOLD (GPIO2_6) and the backlight (GPIO2_4). **CAL-JTAG (core B):** GPIO2_12/13, iomux 2'b10 in GRF_GPIO2B_IOMUX[11:8], reset value GPIO; no force bit; on the AP30 those pads carry the DAC's I2C | [V] | TRM-RKNanoD-1.0 ch6.1-6.5, table 6-1, 6-2, ch7.1.1 · DS-RKNanoD-1.8 pin table · stock-V1.7.8 |
| F.020110-17 | `force_jtag` = GRF_INTER_CON0 bit 0, reset value 1 ("if enabled, jtag0 will be connected to pad"): at every reset core A's SWD is on its pads until software clears it, whatever the iomux says; stock clears it in its pin set-up routine, munix@8e4d7b4 in `board_early_init` (`boards/ap30/base/board.c:39`). Register home and the open question whether it overrides the iomux for outputs: [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) | [V] | TRM-RKNanoD-1.0 ch4 GRF_INTER_CON0 (reset 0x00000001) · stock-V1.7.8 · munix@8e4d7b4 |
| F.020110-18 | No fuse or lock disables the debug access port (no OTP/eFuse in the TRM; **hardware** (no software can fix it)) | [V] | TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.020110-19 | Stock never touches DEMCR, DWT, ITM or FPB (no literal, movw/movt pair or large base offset for 0xE000EDFC or 0xE0000000-0xE0002FFF). munix@8e4d7b4 watches 0x0-0x3FFF for stores with a core-A DWT watchpoint and DebugMonitor when the null-watch option is on (`soc/rknanod/system/system.c:98-102`, `arch/armv7m/src/port.c:99-111`); its boot code clears all DWT functions, but only where DEMCR.TRCENA reads back (`soc/rknanod/system/system.c:85`; **app from storage: not reachable today · native app built into the image: MUNIX, partly fixed**) | [V] [S] | stock-V1.7.8 (literal search over the image) · NOTES:hardware · munix@8e4d7b4 |
| F.020110-20 | Core B's DWT, FPB, ROM table and ITM are unmeasured; a DWT on core B would compare the addresses core B issues (so it could watch core B's null window, which aliases HIGHRAM0's start) | [U] [V] → T.02.053-W, T.02.052-W, T.02.054-W | v7M C1.8 |



## 3. Derivation
**3.1 Where a watchpoint fires relative to the store.** The DWT compares the address of an access as it completes (F.020110-9): an
unbuffered store is reported at the next instruction (+1), a buffered store when the write buffer delivers it (+3 measured) [M REC:T32].
So a guard band must absorb the largest single stack decrement before the watchpoint is taken plus the monitor's own frame (formula and
stack-clash argument in C2.04.05 Stack overflow detection without an MPU). The race between a vector-table store and an
immediately following `SVC` (who runs first, DebugMonitor or the hijacked SVCall) depends on DebugMonitor's priority and this latency
(the hijack theorem of C5.00.01 What the silicon enforces; T.02.074; **app from storage: not reachable today · native app built into the image: MUNIX, partly fixed**).

**3.2 Why PRIMASK blinds the DWT but BASEPRI does not.** DebugMonitor is a configurable-priority exception: with PRIMASK set the
execution priority is 0, equal to the monitor's priority 0, so the hit cannot pre-empt and is dropped (F.020110-6, measured F.020110-7).
BASEPRI 0x40 leaves priority 0 above the mask, so the monitor runs [M REC:T32]. Consequence: overflows during PRIMASK sections are invisible
to the DWT and need a canary: PRIMASK for long stretches also blinds the watchpoint; BASEPRI doesn't.

**3.3 Why clearing at boot is mandatory.** The debug units are, by Arm's rule, not reset by a system reset (F.020110-11); on this chip
FUNCTION and DEMCR read 0 but COMP survives. Either way an image must treat any debug state found at entry as written by an unknown
party (a previous image, an attacker, a debugger) and clear it before arming its own tripwires (today: **MUNIX, fixed in main (at 8e4d7b4)**; the FPB: **MUNIX, fixed in main (9b1920e; M-195)**); erratum 1320266 adds that a reset during
FPB programming can leave garbage comparators. The procedure (clear force_jtag, DEMCR, every DWT function and comparator, disable the FPB and clear its comparators, at start-up
before any tripwire is armed) is [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020110-1 | DebugMonitor's handler and priority are set before MON_EN; a comparator is armed FUNCTION = 0 → MASK (read back) → COMP (a multiple of the window) → FUNCTION; the handler clears DFSR.DWTTRAP (write 1) and reads FUNCTION to clear MATCHED | F.020110-4, -8 | RAM 0 · code ≈ 30-40 B per armed comparator (five PPB stores + read-back) [E] · once per arm · battery 0; the handler ≈ 20 B | spurious or missed hits; a monitor entered with no handler | SETTLED | C2.07.04 DWT budget; C2.07.05 null and low addresses |
| R.020110-2 | No code relies on CYCCNT, the profiling counters, ITM/SWO, ETM, TPIU or FPB remap | F.020110-2, -3, -12, -15 | 0 · 0 · 0 · 0 (profiling uses SysTick or TIMER instead, A2.01.09) | silent zeros, lost output, a patch that never applies | SETTLED | C13.08.02 post-link scans; C12.03.01 why static WCET is tractable |
| R.020110-3 | Release images contain no `BKPT` (the builder's post-link scan, C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width); with DebugMonitor enabled a stray `BKPT` goes to the monitor, otherwise HardFault DEBUGEVT | F.020110-14 | RAM 0 · code 0 · cycles 0 at run time (host scan at build time) · battery 0 | a HardFault or a monitor entry in the field | SETTLED | C13.08.02 post-link scans |
| R.020110-4 | DEMCR, DWT and FPB registers are written only by the kernel's debug-unit owner; the FPB stays disabled in production; the owner re-reads DEMCR and FUNCTION in the idle audit | F.020110-5, -13 | RAM 0 · code ≈ 20 B for the audit · ≈ 10 PPB loads per idle audit (1-2 cycles each, T.02.073) · battery 0 | a disabled watch (silent), or breakpoints raising DebugMonitor/HardFault at chosen addresses | SETTLED | B3.01.06 debug units at boot; C10.05.03 configuration scrubbing (idle audit) |
| R.020110-5 | Memory that must be watched is never written inside a PRIMASK section longer than a few instructions; where that cannot be avoided a canary covers it | F.020110-6, -7 | RAM 4-8 B per canary · code ≈ 8 B per check · 2-3 cycles per check · battery 0 [D] | an overflow or stray store the DWT never reports | SETTLED (derived from F.020110-6, -7 and 3.2) | C3.01.03 critical sections (PRIMASK only for listed few-instruction sequences); C2.04.05 stack overflow detection |

Rules elsewhere resting on these facts (not restated): the comparator allocation (C-7) → C2.07.04 The DWT budget: four comparators, five wishes;
clear force_jtag, DEMCR, DWT, FPB at start-up (a start-stage duty) → [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md);
probe FP_COMP2, disable FPB and clear comparators at boot → [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md); never mux CAL-JTAG in a product,
SWD threat → C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins; debug units survive reset as a threat →
C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching; null watch on both cores → C2.07.05 Null and low addresses on both cores.



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020110-1 | watchpoint hit while PRIMASK is set | no exception, not even after PRIMASK clears; only MATCHED set | R.020110-5; canary | REC:T32 [M] |
| E.020110-2 | watchpoint hit inside the faults' band (same priority as DebugMonitor) | cannot pre-empt; a derived DebugMonitor on entry is ignored | the emergency-stack watch is a debug aid; the hole is the backstop | — |
| E.020110-3 | after SYSRESETREQ | DEMCR and FUNCTION 0, COMP kept | re-arm from scratch at boot | T.02.062-W |
| E.020110-4 | core B or DMA writes memory core A watches | not seen by core A's DWT | periodic integrity comparison (C2.07.03 Guard, monitor and seals: detecting damage to kernel memory) | — |
| E.020110-5 | ROM table or ITM/ETM register read on a core that has none or a vendor table | bus fault possible (hang unlikely [?]) | read with a fault handler; ITM/ETM reads last | T.02.052-W |
| E.020110-6 | a `BKPT` with no debugger and no monitor | HardFault DEBUGEVT | R.020110-3 | — |
| E.020110-7 | FPB programmed as if 6 comparators exist on a 2-comparator unit | breakpoints 2-5 silently absent | probe FP_COMP2 | T.02.054-W |
| E.020110-8 | reset while the FPB is being programmed | garbage comparators | disable FPB and clear comparators at boot | — |
| E.020110-9 | an SWD probe attached while MUNIX runs with force_jtag cleared | GPIO2_15 driven as the panel reset fights the probe's TCK driver (series resistors normally limit it) [U] | — | — |
| E.020110-10 | a debugger halts core A | the core stops; (vector catch at reset halts before any code of ours) | — (threat in C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins) | — |
| E.020110-11 | DWT window wanted larger than 32 KiB or not power-of-two aligned | cannot be expressed by one comparator | split, or cover the most critical part | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020110-1 | Use the idle comparators as tripwires (red zone under a stack, vector-table guard, "who writes this variable") | detection at zero run-time cost | 1-2 PPB stores per switch for a per-thread band (PPB cost unmeasured, T.02.073) | high [M REC:T32] | C-7 allocation | adopted by C2.07.04 DWT budget (C-7 allocation); price: 0 RAM · ≈ 30 B code per tripwire · 1-2 PPB stores per switch for a per-thread band · battery 0 |
| O.020110-2 | A software debugger over UART or USB using MON_STEP and FPB breakpoints, without SWD pins | field debugging with no probe | a larger piece of work; unprivileged access impossible, kernel-resident only | low | T.02.054, T.02.061 | pending in C13.09.07 companion role (field debugging); price: kernel-resident code [U] · 0 cycles when idle · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020110-1 | the null-store watch / tripwires | a stray privileged write clears DEMCR or a FUNCTION | periodic read-back | re-arm | R.020110-4 |
| C.020110-2 | control flow at chosen addresses | leftover or planted FPB breakpoints raise DebugMonitor / HardFault (denial of service) | monitor sees DFSR.BKPT from the FPB | disable FPB | FPB disabled, comparators cleared at boot (erratum 1320266; **MUNIX, fixed in main (9b1920e; M-195)**) |
| C.020110-3 | the next image's assumptions | debug state left by a previous image, an attacker or a debugger (COMP values survive; FUNCTION/DEMCR may survive on other paths) | — | clear at boot (**MUNIX, fixed in main (at 8e4d7b4)**; the FPB: **MUNIX, fixed in main (9b1920e; M-195)**) | [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md) |

## 8. Protection and security
The debug units are in the PPB, so unprivileged code cannot use the DWT or the FPB to patch or spy on kernel code
[V ARMv7-M ARM DDI 0403E.e B3.1.1; Cortex-M3 TRM r2p0 DDI 0337H § 3.2.3; M REC:T34]. The DWT is the only hardware **watch** on data stores, and it is detection, not prevention (F.020110-9); it is blind
to DMA, core B and PRIMASK sections (**app from storage: not reachable today · native app built into the image: MUNIX, partly fixed**). ITM/TPIU/ETM absence closes trace as a leak path. The debug ports are the strongest
physical attack (**hardware** (no software can fix it)): somebody with the case open and a debug probe on the debug pins can halt core A at a reset, before any code of ours,
and then has full access to SRAM, the peripherals, the boot ROM and the whole flash; no software in FW1 can prevent it (force_jtag re-arms at every reset, no fuse exists). Clearing force_jtag early only stops
attaching to a running player (live RAM extraction) and is needed anyway because GPIO2_15 is the panel reset
(C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins, C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Core B's DWT: DEMCR.TRCENA = 1; read DWT_CTRL on core B; write 0xF to MASK0, read back; arm a null-window watch | T.02.053-W | 0x4F000000; 0xF; a null store on core B caught | no DWT: core B relies on canaries and holes only | core-B guard design (C2.04.03 Core B's stacks, C-6) |
| FPB size on both cores (FP_COMP2 write/read-back, enable bit clear) | T.02.054-W | non-zero → 6 | 0 → 2 | O.020110-2 budget |
| Data-value match, cycle counter, PC sampling: set DATAVMATCH in FUNCTION1, read; set CYCCNTENA, read CYCCNT twice; read PCSR | T.02.060-W | DATAVMATCH open; CYCCNT stays 0; PCSR open | CYCCNT counts (contradicts T32) | profiling options |
| Breakpoints and stepping without a debugger: monitor on, FP_COMP0 on a test function, a `BKPT`, MON_STEP over five instructions | T.02.061-W | exception 12; DFSR bit 1 for both, bit 0 for steps | no monitor entry (a wrong handler loops: watchdog) | O.020110-2 |
| What does SYSRESETREQ reset? Fill DWT_COMP0, FP_COMP2 and a word each in PMU-SRAM, SYSRAM1, HIGHRAM; leave a DFSR flag set; reset; read at entry | T.02.062-W | DFSR gone = power-on-class reset (or loader clears) | DFSR kept: Arm's rule holds, loader clears DEMCR | F.020110-11's cause; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) |
| ROM table and ITM/TPIU/ETM on core B | T.02.052-W (in [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md)) | as core A | trace units present on core B | core B's kit |
| Store → DebugMonitor latency against an `SVC` right after the store (vector-table hijack race) | T.02.074-W | DebugMonitor at priority 0 enters on the next instruction after an unbuffered store (3 later for a buffered one), so it runs before SVCall when the store is not buffered | a later entry: SVCall runs first and the watch only detects after the fact | the hijack theorem (C5.00.01); the watch budget: C2.07.04 The DWT budget: four comparators, five wishes |



## 10. Cross-links
- **Up:** [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) (force_jtag).
- **Down:** C2.07.04 The DWT budget: four comparators, five wishes, C2.04.05 Stack overflow detection without an MPU,
  C2.07.05 Null and low addresses on both cores, [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md),
  C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins, C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching, C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width,
  R1.01.07 C-7 Core A's four DWT comparators, five wishes.
- **Sideways:** [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md) (DFSR, HardFault DEBUGEVT), [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md) (789571, 1320266), [A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md),
  [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, REC:T32, REC:T34, ARM-DDI0337G, TRM-RKNanoD-1.0, ARM-EPM039114, DS-RKNanoD-1.8, stock-V1.7.8, munix@8e4d7b4.
