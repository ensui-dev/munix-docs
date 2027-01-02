# A2.01.06 NVIC, priorities, masks and the system control registers

> A2.01.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what does the interrupt controller offer, and how do priorities, grouping and the three mask registers behave?
**Answer:** per core an NVIC with 41 wired level-high lines (built for up to 240), 5 priority bits (values 0x00, 0x08 … 0xF8, 32
levels), PRIGROUP splitting group (pre-empts) from subpriority (orders pending only), fixed priorities for Reset (−3), NMI (−2) and
HardFault (−1), and three masks: PRIMASK (execution priority 0), FAULTMASK (−1) and BASEPRI/BASEPRI_MAX (blocks group ≥ n). A raising
mask write acts on the next instruction, a lowering one needs `ISB` to guarantee that a now-enabled exception is taken at once. Masks
make synchronous faults and `SVC` escalate to HardFault. BASEPRI sections cost ~6 / 10 cycles, PRIMASK ~3 / 3.1. Stock V1.7.8 runs PRIGROUP 5
with faults and two lines at 0x00; munix@8e4d7b4 PRIGROUP 0. What a system reset request resets beyond core A is not measured
(inferred from a failed reboot; stock writes VECTRESET in the same store, which can suppress the request). **Status: SETTLED**
[V]/[M]; NMI source open (T.02.078); reset scope of SYSRESETREQ [D] until the canary test.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020106-1 | 5 implemented priority bits (bits 7:3; bits 2:0 always 0): usable values 0x00, 0x08, … 0xF8, 32 levels, on core A; core B by the TRM, not measured | [M] [V] | REC:T0 · TRM-RKNanoD-1.0 §7.1.1 |
| F.020106-2 | `AIRCR.PRIGROUP` (bits 10:8) splits the byte into group (may pre-empt a running handler) and subpriority (only orders pending ones). With 5 bits: PRIGROUP 0-2 → 32 group levels, 1 subpriority; 3 → 16 / 2; 4 → 8 / 4; 5 → 4 / 8 (stock); 6 → 2 / 16; 7 → 1 / 32 | [V] | v7M B1.5.4 |
| F.020106-3 | At equal group priority pending exceptions are taken by subpriority, then by lowest exception number; an equal group never pre-empts | [V] | v7M B1.5.4 |
| F.020106-4 | Fixed priorities: Reset −3, NMI −2, HardFault −1; all others programmable (SHPR1-3 for system handlers, IPR for lines) | [V] | v7M B1.5.2 |
| F.020106-5 | PRIMASK = 1 (`CPSID i`) raises execution priority to 0 (only NMI and HardFault run); FAULTMASK = 1 (`CPSID f`) raises it to −1 (only NMI runs) and is cleared by any exception return except NMI's; BASEPRI = n blocks group priority ≥ n (0 = off); `BASEPRI_MAX` writes only if the new value is stricter, so critical sections nest without a comparison (save BASEPRI, write BASEPRI_MAX, work, write the old value back) | [V] | v7M B1.4.3, B1.5.4 |
| F.020106-6 | A raising write to a mask takes effect for the next instruction; a lowering write (or `CPSIE i`) needs `ISB` to guarantee that a now-enabled pending exception is taken before the next instruction, otherwise one or two more instructions may run first | [V] | v7M B1.4.6, B5.2.1 |
| F.020106-7 | Unprivileged `MSR` to PRIMASK/FAULTMASK/BASEPRI is ignored (RAZ/WI); unprivileged `CPS` is ignored | [V] | v7M B5.2, B1.4.3 |
| F.020106-8 | `SVC` executed with execution priority ≥ SVCall's (PRIMASK set, BASEPRI ≤ SVCall's value, or inside a handler of equal or higher priority) escalates to HardFault | [V] | v7M B1.5.4 |
| F.020106-9 | A synchronous fault that cannot pre-empt the current execution priority, or whose handler is disabled in SHCSR, escalates to HardFault; at priority ≤ −1 it locks up (details [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md)). So masks make synchronous faults worse, not rarer | [V] | v7M B1.5.14, B1.5.15 |
| F.020106-10 | Measured: `MSR BASEPRI` 1 / 2 cycles, `MRS BASEPRI` 1 / 2, `ISB` 3 / 4, `CPSID`+`CPSIE` pair 3 / 3.1 (48 / 200 MHz + resp) | [M] | REC:T10 |
| F.020106-11 | NVIC per line: four states from two bits (pending, active). Registers (lines 0-40 use the first two words / bytes 0x400-0x428): ISER0-7 0xE000E100-11C (write 1: enable), ICER 0xE000E180 (disable), ISPR 0xE000E200 (set pending), ICPR 0xE000E280 (clear pending), IABR 0xE000E300 (read: active), IPR0-59 0xE000E400-4EC (one byte per line, byte access allowed), STIR 0xE000EF00 (bits 8:0 = line to pend, write-only; unprivileged only if CCR.USERSETMPEND). The last IPR address is 0xE000E4EC (60 registers), not 0xE000E41F as one place in [H §6.3] says | [V] | v7M B3.4 · ARM-DDI0337H §6.3 · ARM-DDI0337G §8.2.1 · DUI0552 §4.2 |
| F.020106-12 | A disabled line still becomes pending and runs as soon as it is enabled; clear old requests in ICPR before enabling | [V] | v7M B3.4 |
| F.020106-13 | SCB registers: ICSR 0xE000ED04 (31 NMIPENDSET, 28 PENDSVSET, 27 PENDSVCLR, 26 PENDSTSET, 25 PENDSTCLR, 23 ISRPREEMPT, 22 ISRPENDING, 21:12 VECTPENDING, 11 RETTOBASE, 8:0 VECTACTIVE); VTOR 0xE000ED08; AIRCR 0xE000ED0C (31:16 key 0x05FA, reads 0xFA05; 15 ENDIANNESS; 10:8 PRIGROUP; 2 SYSRESETREQ; 1 VECTCLRACTIVE; 0 VECTRESET); SHPR1 0xE000ED18 (bytes: 0x18 MemManage, 0x19 BusFault, 0x1A UsageFault), SHPR2 0xE000ED1C (byte 0x1F SVCall), SHPR3 0xE000ED20 (0x20 DebugMonitor, 0x22 PendSV, 0x23 SysTick); SHCSR 0xE000ED24 (enables 16 MEM, 17 BUS, 18 USG; pending 12 USG, 13 MEM, 14 BUS, 15 SVC; active 0 MEM, 1 BUS, 3 USG, 7 SVC, 8 MONITOR, 10 PENDSV, 11 SYSTICK). VECTPENDING's width differs between editions (21:12 G, 20:12 v7M, 17:12 DUI0552): no difference for exceptions up to 56 | [V] | v7M B3.2 · ARM-DDI0337G §8.2.2 · DUI0552 §4.3.3 |
| F.020106-14 | **Reset by AIRCR:** `0x05FA0004` (plus the wanted PRIGROUP) requests a system reset (SYSRESETREQ is only a signal to the chip: Rockchip decides what follows), then `DSB` and an endless loop (the reset is not immediate); a value written without PRIGROUP sets it to 0; VECTCLRACTIVE and VECTRESET are UNPREDICTABLE outside debug state, both together UNPREDICTABLE; Arm also warns that "asserting VECTRESET at the same time might cause SYSRESETREQ to be cleared in the same cycle … This might prevent the external system from seeing SYSRESETREQ". On this chip SYSRESETREQ works and restarts **core A only**: the peripheral blocks keep their registers and core B and a DMAC1 channel run on (measured, REC:T39), the GRF is kept (measured, REC:T40); that the CRU and the PMU are not reset either is **inferred** from a failed reboot (clocks left as they were) and from stock's restore of clocks and soft resets before it reboots, not measured (stock's own pre-reboot restore covers clocks, soft resets and pins but not the USB PHY: its reboot into loader USB mode leaves the PHY suspended (it wakes the PHY only on its MaskROM branch), the GRF outlives the reset and the loader does not wake it, so the stock command gives a black screen and no loader on USB, a stock defect [V stock V1.7.8] + [M, device V1.8.3, 3 of 3]); stock and the loader write 0x05FA0007 (VECTRESET + SYSRESETREQ), munix@8e4d7b4 writes SYSRESETREQ alone (0x05FA0004 with PRIGROUP, `arch/armv7m/include/armv7m.h:121-125`). Every survival observation must name the AIRCR value used (a 0x05FA0007 observation may be a core-local reset); the canary test T.A2.110-W settles it. Home: [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) | [V] Arm · [M REC:T39, REC:T40] peripherals, core B, GRF · [D] CRU and PMU scope, from REC:M13a's failure + stock's pre-reboot restore · [V stock V1.7.8] + [M] (stock PHY defect) | ARM-DDI0403E B3.2.6, B1.5.16 · ARM-DDI0337G p. 8-24/8-25 · REC:M13a · stock-V1.7.8 · REC:T39 · REC:T40 |
| F.020106-15 | Stock firmware and the loader write AIRCR `0x05FA0007` and `0x05FA0002` (VECTRESET / VECTCLRACTIVE set outside debug state: UNPREDICTABLE by the architecture) | [V] | stock-V1.7.8 · ARM-DDI0403E B3.2.6 |
| F.020106-16 | **Stock's priority setup:** PRIGROUP 5 (4 group levels), MemManage/BusFault/UsageFault enabled at 0, DMAC1 and WDT lines also at 0x00, SysTick 0x88, PendSV lowered to 0xE0. Putting lines at the faults' group means a fault inside the DMAC1 handler escalates to HardFault | [S] [D] | stock-V1.7.8 · NOTES:specs (stock priority table) |
| F.020106-17 | **munix@8e4d7b4:** PRIGROUP 0 (32 levels), kernel-unaware 0x00-0x38, kernel-aware 0x40-0xB8, BASEPRI_MAX = 0x40 critical sections, SVCall 0x80, PendSV 0xF8; MSR BASEPRI + ISB when unlocking; 0x00 not reserved for faults (SHCSR = 0, faults arrive as HardFault; **MUNIX, not fixed**); DebugMonitor priority 0 | [V] | munix@8e4d7b4:arch/armv7m/src/port.c:9-20, 81-85, 110 · munix@8e4d7b4:soc/rknanod/first/first.c:126 · munix@8e4d7b4:soc/rknanod/system/system.c:75 |
| F.020106-18 | Writing the priority of an active exception is allowed; the new priority applies to pre-emption decisions from then on | [V] | v7M B1.5.4 |
| F.020106-19 | **NMI:** exception 2, priority −2, cannot be masked by PRIMASK or BASEPRI; pended by ICSR.NMIPENDSET (privileged); no hardware source documented (intnmi drawn in TRM fig 7-1, absent from table 2-1) | [V] [U] wiring | v7M B1.5.2 · TRM-RKNanoD-1.0 fig 7-1, table 2-1 |
| F.020106-20 | The NVIC of the other core is not reachable (the SCS is private per core): a core can neither enable nor pend nor inspect the other's lines | [V] | v7M B3 (PPB core-local) |
| F.020106-21 | Stock uses the SCB, SysTick and NVIC only (no DEMCR, DWT, ITM or FPB) | [V] | stock-V1.7.8 |
| F.020106-22 | At hand-over from the loader: PRIMASK 0, SHCSR 0, SysTick off, NVIC lines disabled **with pending bits kept**; VTOR points at the image's table | [V] | NOTES:loader |



## 3. Derivation
**3.1 Critical-section mechanisms, cost and what each hides** [D from F.020106-10]:

| Mechanism | Enter | Leave | c0 | c1 | Blocks | Hides |
|---|---|---|---|---|---|---|
| BASEPRI (`MRS` old, `MSR BASEPRI_MAX`) | 2 instr | `MSR` old + `ISB` | ~1+1+1+3 = 6 | ~2+2+2+4 = 10 | group ≥ the ceiling | nothing more urgent than the ceiling |
| BASEPRI without the closing `ISB` | | `MSR` old | 3 | 6 | same | a just-enabled exception may be taken 1-2 instructions late |
| PRIMASK (`CPSID i` / `CPSIE i`) | 1 | 1 | 3 | 3.1 | all but NMI, HardFault | configurable faults' pre-emption, DebugMonitor (watchpoints), the top band |
| none: `LDREX/STREX` loop on one word | | | 4 + retry | | nothing | single-word updates on one core only (the local monitor is cleared on every exception entry/return [V v7M A3.4.4]); fails between the cores [S NOTES:hardware: device test 2026-11-25, no kernel record] ([A2.01.13 The ARMv7-M memory model as it applies to these cores](13-armv7m-memory-model.md)) |

The `ISB` on leaving is not needed for correctness: an unmasked exception is taken "eventually", in practice within the next few
instructions (F.020106-6); it is needed only when the code relies on the exception having run before the next instruction (e.g. a
yield that pended PendSV inside the section). PRIMASK is cheaper but also masks the faults' pre-emption: a fault in a PRIMASK section is
a synchronous fault at execution priority 0, so it escalates to HardFault (F.020106-9), and a watchpoint hit is dropped, not deferred
(DebugMonitor is configurable-priority; measured: no exception, not even after PRIMASK cleared, only DWT_FUNCTION.MATCHED set
[M REC:T32]; [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md)). With the monitor at priority 0 a watchpoint still fires inside BASEPRI 0x40 sections [M REC:T32].

**3.2 Why subpriority adds nothing.** Pending order at equal group is already decided by exception number (F.020106-3); subpriority
only adds a second key that never pre-empts. Using PRIGROUP 0 and expressing "same level" by equal values keeps the pre-emption
structure visible in one number per handler [D].

**3.3 Why stock's layout is fragile.** With MemManage/BusFault/UsageFault and the DMAC1/WDT lines all at 0x00 under PRIGROUP 5,
a fault inside the DMAC1 or WDT handler cannot pre-empt (equal group) and escalates to HardFault (F.020106-9): the fault's own
handler is lost and only CFSR names the cause [D]. The priority table reserves 0x00 for faults (C3.01.01 The priority table (one table for both cores)).

**3.4 Changing PRIGROUP or priorities at run time.** A new PRIGROUP changes the group/subpriority split and can create or remove
pre-emption between handlers that are already active (BASEPRI critical sections may stop masking what they should); a new priority
of an active exception applies from then on and can invert assumptions mid-handler (F.020106-18) [D]. Hence "written once at boot".

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020106-1 | PRIGROUP = 0 (all five bits are group bits), written once at boot; every AIRCR write carries the key and PRIGROUP 0 explicitly; "same level" is expressed by equal priority values | F.020106-2, -3, -14; 3.2, 3.4 | RAM 0 · code ≈ 8 B (one AIRCR read-modify-write at boot) · ≈ 6 cycles once · battery 0 [D] | hidden pre-emption structure; a reset-request write without PRIGROUP silently sets it to 0 | SETTLED | B3.02.07 first set-up: interrupts, vectors, debug; C3.01.01 priority table |
| R.020106-2 | All exception and line priorities are set once at boot and never changed at run time; a boot assertion reads them back | F.020106-18; 3.4 | RAM 0 (table in the image) · code ≈ 20-40 B for the read-back assertion [E] · ≈ 60 cycles once per boot (41 IPR bytes + SHPR) · battery 0 | pre-emption assumptions inverted mid-handler | SETTLED | C3.01.01 priority table; C10.05.03 configuration scrubbing |
| R.020106-3 | No `SVC` inside any masked region or inside a handler of equal or higher priority than SVCall; privileged kernel code calls kernel functions directly | F.020106-8 | RAM 0 · code 0 (direct calls are cheaper than SVC) · saves ≈ 26-29 cycles per avoided SVC · battery 0 [M C1] | HardFault | SETTLED | C3.02.02 system-call paths |
| R.020106-4 | The kernel never sets FAULTMASK; no handler uses `CPS` | F.020106-5 | RAM 0 · code 0 · cycles 0 · battery 0 | FAULTMASK masks everything but NMI until the next exception return | SETTLED | C3.01.03 critical sections |
| R.020106-5 | Before enabling a line: clear its pending bit in ICPR and clear the source in the peripheral; at boot clear **all** ICPR bits before enabling anything (the loader leaves pending bits) | F.020106-12, -22 | RAM 0 · code ≈ 16 B (two ICPR stores at boot, one per enable) · 2 APB-free PPB stores per enable (1-2 cycles each) · battery 0 [D] | a stale pend runs a handler at once with nothing to do (or wrong state) | SETTLED | B3.02.07 first set-up: interrupts, vectors, debug (clear all ICPR at hand-over) |
| R.020106-6 | A system reset is requested only by the kernel's one reboot function: `DSB`, AIRCR = 0x05FA0004 with PRIGROUP, `DSB`, endless loop; VECTRESET and VECTCLRACTIVE are never written | F.020106-14, -15 | RAM 0 · code ≈ 12 B · 2 `DSB` + 1 store once per reboot · battery 0 | a lost last log store; UNPREDICTABLE behaviour | SETTLED | B5.01.15 door op 15 reset-prepare (planned reboots); C10 panic path inline |
| R.020106-7 | The NMI handler is a panic path only (record, silence, reset); nothing pends NMI in normal operation | F.020106-19 | RAM 0 · code ≈ 40-80 B for the panic handler [E] · 0 in normal operation · battery 0 | an unmaskable handler running ordinary code | SETTLED (forced by F.020106-19; hardware source open, T.02.078) | C10.00.02 silence first (panic path) |
| R.020106-8 | SCS bring-up order: clear all ICPR → VTOR → PRIGROUP → CCR → SHPR → SHCSR → DWT watch → line priorities → enables. Before a reboot: SysTick off, all lines disabled and un-pended, VTOR = 0. The idle-task audit compares NVIC enables and priorities with the boot table | F.020106-12, -22; C3.04.02 watchdog feed (idle audit) | RAM 0 · code ≈ 60-100 B for the bring-up and teardown sequences [E] · ≈ 100 cycles once per boot/reboot; audit ≈ 1 µs per idle pass · battery 0 [D] | a handler running before its priority or its data exist; a silently disabled or lowered line | SETTLED | B3.02.07 first set-up: interrupts, vectors, debug (bring-up order); B5.01.15 door op 15 (teardown); C10.05.03 configuration scrubbing (audit) |

Rules elsewhere resting on these facts (not restated): the band layout, 0x00 reserved for faults + DebugMonitor, minimum number of
levels (C-14) → C3.01.01 The priority table (one table for both cores); BASEPRI ceilings →
C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values; BASEPRI_MAX sections, ISB only where something was pended, PRIMASK only
for listed few-instruction sequences → C3.01.03 Critical sections: every masked section bounded and listed;
masks asserted clear at thread return and idle → C3.04.02 Watchdog feed: health checks, from the idle path and the timer path;
USERSETMPEND = 0 → [A2.01.12 Privilege, CONTROL and the configuration register CCR](12-privilege-and-control.md); one NVIC per line → [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md).



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020106-1 | `SVC` with BASEPRI ≤ SVCall's priority value, or PRIMASK set | HardFault | R.020106-3 | — |
| E.020106-2 | `SVC` from a handler of lower priority than SVCall | allowed: SVC pre-empts | the SVC handler rejects handler-mode callers (C3.02.02 System-call paths: fast calls in handler mode, general calls by one SVC and self-demotion) | — |
| E.020106-3 | `SVC` from a handler of equal/higher priority | HardFault | same | — |
| E.020106-4 | PendSV pended inside a critical section | taken when BASEPRI is lowered, after `ISB` at the latest | C3.01.03 Critical sections: every masked section bounded and listed | — |
| E.020106-5 | PendSV pended several times before it runs | one pending bit: runs once | switch logic idempotent (C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change) | — |
| E.020106-6 | a thread yields from thread mode | pend PendSV, `DSB`, `ISB`: taken before the next instruction | yield path does exactly that | — |
| E.020106-7 | FAULTMASK set by mistake | everything but NMI masked; cleared on exception return | R.020106-4 | — |
| E.020106-8 | priority of an active exception changed | applies to later decisions | R.020106-2 | — |
| E.020106-9 | PRIGROUP changed at run time | split changes; may create or remove pre-emption between active handlers | R.020106-1 (AIRCR needs the 0x05FA key; a reset-request write without PRIGROUP sets it to 0) | — |
| E.020106-10 | `CPSIE i` inside a handler | allowed; unmasks only within the handler's priority | R.020106-4 | — |
| E.020106-11 | a line pends while disabled | runs as soon as enabled | R.020106-5 | — |
| E.020106-12 | stuck level line (interrupt storm) | handler re-entered forever; lower priorities starve | per-line "no work" counter; storm breaker (C3.01.06 Storms and minimum inter-arrival: every line has a spacing bound) | — |
| E.020106-13 | PRIMASK left set | only faults/NMI run; WFI still wakes the core but no handler runs | mask assertions; watchdog | — |
| E.020106-14 | BASEPRI left raised | K band starved, PendSV never runs: "alive" but no switching | mask assertions (C3.04.02 Watchdog feed: health checks, from the idle path and the timer path) | — |
| E.020106-15 | two handlers that share data placed at different levels without a lock | data race | builder check: handlers sharing state at different levels use single-core primitives (C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR) | — |
| E.020106-16 | loader leaves stale pending bits | a handler runs the moment its line is enabled | R.020106-5 | — |
| E.020106-17 | a fault inside a handler at the faults' group priority (stock: DMAC1/WDT at 0x00) | HardFault (FORCED), original cause only in CFSR | 0x00 reserved for faults (C3.01.01 The priority table (one table for both cores)) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020106-1 | Leave a BASEPRI section without `ISB` where nothing was pended inside it | 3 / 4 cycles per critical section | the path must know it pended nothing; the kernel API distinguishes the two leaves | high [M H5I] | C3.01.03 Critical sections: every masked section bounded and listed | adopted by C3.01.03 critical sections (two leave variants); price: 0 RAM · ≈ 4 B code for the second variant · −3 / −4 cycles per section · battery 0 |
| O.020106-2 | Deferred work through a privileged ISPR/STIR pend of a spare line at its own priority, instead of multiplexing it onto PendSV | one vector per deferred job; no common interrupt entry in PendSV | a spare line below 41 per deferred job; USERSETMPEND stays 0 | medium | C-14 table places the levels | pending in C3.01.01 priority table (C-14 places the levels); price: one spare line per deferred job · code −(dispatcher) · one PPB store per pend · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020106-1 | interrupt latency guarantees | BASEPRI or PRIMASK left raised | mask assertions at thread return points and idle (2 cycles per check) | report + reset, or clear and report | C3.04.02 Watchdog feed: health checks, from the idle path and the timer path |
| C.020106-2 | the interrupt configuration | a stray privileged write disables a line or re-prioritises it (audio DMA ISR lowered below UI → underruns) | periodic NVIC audit against the boot table (~1 µs) | rewrite from the table | R.020106-8 |
| C.020106-3 | driver state | a stray ISPR write runs a handler with no hardware event (a DMA-done handler re-arming a channel twice) | handlers read the block's status, not just the call | idempotent handlers (C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469) | — |
| C.020106-4 | the running system | a stray AIRCR SYSRESETREQ (core A reset; CRU/GRF/PMU probably not reset [D, T.A2.110-W], the loader runs on whatever clocks were left; a stale SYS_REG3 marker sends it to loader/MaskROM/FW2), a stray PRIGROUP, a stray VTOR (next exception vectors from garbage) | crash record absent; boot assertion; DWT watch on VTOR [U] | it is a reset / WDT | R.020106-1, R.020106-6; VTOR written once |

## 8. Protection and security
All NVIC and SCB registers are in the PPB: unprivileged code cannot reach them (precise BusFault) and its `MSR` to the masks is
ignored, so a thread cannot mask interrupts and the scheduler always gets the CPU back, **as long as the thread does not write kernel
memory or peripherals** (no MPU) [V v7M B3.2, B5.2; D]. STIR is the only PPB register unprivileged code can use, and only with
USERSETMPEND = 1 (kept 0: [A2.01.12 Privilege, CONTROL and the configuration register CCR](12-privilege-and-control.md)). PendSV/SVC storms: pending PendSV needs ICSR (privileged); an SVC storm
costs only the caller's time [D]. NMI cannot be masked: if a hardware source exists (T.02.078), it bypasses every
critical section.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Connected lines (ISER0/1 write-ones/read-back with PRIMASK set, undo with ICER, ICPR after) and core B's priority bits | T.02.055-W | ISER0 `FFFFFFFF`, ISER1 `000001FF` (41 lines); core B IPR `F8` | fewer or more lines; other priority width | the NVIC tables of both cores |
| What drives NMI? Valid NMI handler counting occurrences over a long playback with all peripherals | T.02.078-W | never fires | fires: identify the source | R.020106-7 |
| What does SYSRESETREQ reset? Canary: set a CRU bit and a GRF bit that reset would clear (e.g. a spare gate and a spare GRF_SOC_CON field), request a reset with AIRCR = 0x05FA0004 (SYSRESETREQ alone), read both at the next entry; repeat with 0x05FA0007 | T.A2.110-W | both bits survive 0x05FA0004 | a bit cleared: the reset reaches the CRU/GRF; a difference between the two values: VECTRESET suppresses the request | F.020106-14's scope; entry hygiene in B3.01.02; reset classification |



## 10. Cross-links
- **Up:** [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (41 lines, level-high), [A2.01.01 Identity and build options of the two cores](01-identity-and-options.md).
- **Down:** C3.01.01 The priority table (one table for both cores), C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values,
  C3.01.03 Critical sections: every masked section bounded and listed, C3.00.02 Why the line is hardware: handler mode, one MSP, SRP on the NVIC,
  C3.04.02 Watchdog feed: health checks, from the idle path and the timer path, [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md), R1.01.14 C-14 One priority table for every interrupt and handler level.
- **Sideways:** [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md), [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md), [A2.01.12 Privilege, CONTROL and the configuration register CCR](12-privilege-and-control.md), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T0, TRM-RKNanoD-1.0, REC:T10, ARM-DDI0337H, ARM-DDI0337G, REC:M13a, stock-V1.7.8, munix@8e4d7b4, ARM-DDI0403E, REC:M3, REC:T32, REC:T39, REC:T40, NOTES:hardware, NOTES:specs.
