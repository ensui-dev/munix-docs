# A2.01.05 Exception entry, return, tail-chaining and late arrival

> A2.01.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what does the core do, cycle by cycle, when an exception is taken and when it returns, and how long can it take
from a line asserting to the first handler instruction? **Answer:** hardware pushes 8 words (xPSR, PC, LR, R12, R3-R0; +1 padding
word for 8-byte alignment) on the stack in use while fetching the vector and the handler's first instructions in parallel on
I-Code; ≤ 12 cycles entry and 12 return on zero-wait memory, 6 for a tail-chain; late arrival and pop pre-emption reuse the work in
flight. Measured here: IRQ entry + return 21 / 26 cycles (48 / 200 MHz), SVC 26 / 29, two chained 30 / 37. The worst-case
hardware latency of a top-priority line is the maximum over the bus accesses core A may have in flight: ~29 cycles = 0.20 µs at
T-144's 144 MHz with pclk 36 (35 cycles = 0.24 µs if pre-emptible code loads from HIGHRAM), ~48 cycles = 0.24 µs at 200 MHz,
0.5-0.6 µs at 48 MHz, ~1-1.5 µs at 24 MHz: at the working clocks twenty times below one 192 kHz sample (3-5× at 24 MHz), so **latency on this chip is a software
problem (masking and interference)**, provided core A never writes the VOP FIFO by CPU in pre-emptible code (a stalled FIFO
store adds up to 2.3 µs, 18.75 µs worst). All lines
are level-high: a line still asserted at return pends again. **Status: SETTLED** [V]/[M]; the entry/exit split at 200 MHz and the
effect of a buffered APB store are open (T.02.069, T.02.076).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020105-1 | Exception table: (initial MSP at 0x00), 1 Reset −3 (0x04), 2 NMI −2 (0x08), 3 HardFault −1 (0x0C), 4 MemManage (0x10), 5 BusFault (0x14), 6 UsageFault (0x18), 7-10 reserved, 11 SVCall (0x2C), 12 DebugMonitor (0x30), 13 reserved, 14 PendSV (0x38), 15 SysTick (0x3C), 16 + n = line n (0x40 + 4n). Line 40, the last here, is exception 56 at 0xE0: the table is 57 words = 228 bytes | [V] | ARM-DDI0337H §3.9 · v7M B1.5.2-B1.5.4 |
| F.020105-2 | **Stacking:** eight words (xPSR, PC, LR, R12, R3, R2, R1, R0) go to the stack in use (MSP, or PSP in thread mode with SPSEL = 1) on the D-Code bus; Arm's timing diagram writes SP+0x18 (PC), SP+0x1C (xPSR), SP+0 (R0), +4, +8, +0xC, +0x10, +0x14 (LR). With CCR.STKALIGN (1 after reset on r2p0) one padding word is inserted when SP is not 8-byte aligned and stacked xPSR bit 9 records it. Stacking does not go through the write buffer | [V] | ARM-DDI0337G §5.5 fig 5-2 · ARM-DDI0337H §4.3.1 · ARM-DDI0337G §1.6 |
| F.020105-3 | **Vector fetch** at VTOR + 4 × exception number on I-Code, **in parallel** with stacking; the handler's first instructions are prefetched in parallel too | [V] | ARM-DDI0337G Table 5-4 · ARM-DDI0337H §3.9.1 |
| F.020105-4 | LR := EXC_RETURN (0xFFFFFFF1 handler/MSP, 0xFFFFFFF9 thread/MSP, 0xFFFFFFFD thread/PSP); mode Handler, stack MSP; IPSR := exception number; pending bit cleared, active bit set. A handler is therefore an ordinary AAPCS function: the hardware saved exactly what a C function may destroy | [V] | v7M B1.5.6 |
| F.020105-5 | The push is not restartable; the vector read and the pipeline load are (a late arrival can redirect them) | [V] | ARM-DDI0337G Table 5-4 |
| F.020105-6 | "A maximum of a 12 cycle latency from asserting the interrupt to execution of the first instruction of the ISR when the memory being accessed has no wait states"; returns "similarly take twelve cycles", the returned-to instruction fetched in parallel with the pop; tail-chaining 6 cycles on zero-wait memory, no push or pop, only the next ISR's first instruction fetched | [V] | ARM-DDI0337H §3.9.1 |
| F.020105-7 | **Tail-chaining:** if at the end of a handler a pending exception has higher priority than all stacked ones, pop and push are skipped and the next handler starts 6 cycles after the last instruction of the previous one | [V] | ARM-DDI0337G §5.6 fig 5-3 |
| F.020105-8 | **Late arrival:** a higher-priority exception arriving after stacking started but before the first handler instruction executes takes over the entry in flight; only the vector fetch and prefetch repeat ("8-cycle ISR entry latency" for the late one after the redirect) | [V] | ARM-DDI0337G §5.7 fig 5-4 |
| F.020105-9 | **Pop pre-emption:** an exception arriving during unstacking abandons the pop, rewinds SP and is taken as a tail-chain | [V] | ARM-DDI0337G §5.8 |
| F.020105-10 | At equal group priority the lower exception number is taken first; an equal group never pre-empts (priority facts: [A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md)) | [V] | v7M B1.5.4 |
| F.020105-11 | **Return:** `BX LR`, `POP {..,PC}`, `LDM` or `LDR` into PC with an EXC_RETURN value starts it; any other 0xFFFFFFFx value, or one inconsistent with the active state, is a UsageFault INVPC; unstacking pops 8 words and re-aligns SP if stacked xPSR bit 9 is set; exception entry and return act like an `ISB` | [V] | v7M B1.5.7, B1.5.8, A3.7.3 |
| F.020105-12 | **All RKNanoD interrupt lines are level, active high, not programmable.** A level line still asserted when its handler returns becomes pending again; a disabled line still becomes pending and runs as soon as it is enabled | [V] | TRM-RKNanoD-1.0 ch2.3, table 2-1 · ARM-DDI0337H §6.2.2 · v7M B3.4 |
| F.020105-13 | Interruptibility of long instructions: divides abandoned and restarted; long multiplies abandoned with ≤ 1 cycle latency; `LDM/STM` interrupted and **continued** later from the register noted in the ICI bits (EPSR); inside an `IT` block (ICI and IT share bits) or when faulting they restart from the beginning; an `LDRD/STRD` is restarted. `ACTLR.DISMCYCINT = 1` would make `LDM` (up to 1 + 16 cycles) and divides (12) uninterruptible | [V] | ARM-DDI0337H §3.9.1, §4.3.1 · ARM-DDI0337G Table 18-1 note |
| F.020105-14 | A single bus transfer already issued cannot be abandoned: an APB access (≈ 2 pclk: 86 / 78 ns at pclk 24 / 25 MHz, ≈ 56 ns at pclk 36), a load from the other core's RAM (7.8-9.4 cycles = 162-195 ns at 48 MHz, 11.8-14.5 cycles = 59-73 ns at 200 MHz + resp), a store into a full VOP FIFO (paced by the panel bus: up to 2.3 µs at 4/16/4 timing and 48 MHz, 18.75 µs worst, A2.21.03), or, if such a case exists, a transfer to a slave that never answers (then the interrupt is never taken). Whether any access on this chip stalls is [U]: the open case is the core-B side powered with its clock gated (PD_HIGH on, `hclk_cal_core` gated), the state of REC:M3's hanging images (run 2: HIGHRAM stores never completed), which T35 did not test; accesses with PD_HIGH off (± its clock) and to an APB block with its pclk gated returned at once, reads giving 0 or the old value (REC:T35, REC:T22, 2027-01-01, one run each) | [D] from A2.01.02 Laws L3, L4 · [M] stall case (one run) · [M] no-stall cases (one run each) | REC:T10 · REC:M3 run 2 · REC:T35 2027-01-01 · REC:T22 2027-01-01 |
| F.020105-15 | Measured extra cycles per pend over the same store + DSB + ISB loop without a pending line: IRQ entry + return **21.0 / 26.0**; SVC entry + return, empty handler **26.0 / 29.0**; two IRQs pended together **30.0 / 37.0** (48 MHz / 200 MHz + resp) | [M] | REC:T10 |
| F.020105-16 | VTOR: TBLOFF bits 28:7 plus TBLBASE bit 29 (Code = 0, SRAM region = 1) on r2p0 (bits 31:30 fixed 0; 31:7 came with r2p1); 128-byte granularity; the table must be aligned to the next power of two above its size (≥ 128 bytes): 57 words → 256-byte alignment. By the letter of the rule an NVIC built for 240 lines asks for 1,024 bytes | [V] | ARM-DDI0337G §8.2.2 · ARM-DDI0403E B3.2.5 · DUI0552 §4.3.4 draws 31:7 (Arm vs Arm) |
| F.020105-17 | The NVIC is built for up to 240 lines (ICTR 7): software can pend lines 41-239 through ISPR or STIR although nothing drives them; their vectors would be read beyond a 228-byte table. STIR is open to unprivileged code only when CCR.USERSETMPEND = 1 (reset 0) | [M] [V] [D] | REC:T0 · REC:M3 · v7M B3.2.8 |
| F.020105-18 | After a core reset MSP comes from word 0 and PC from word 1 of the table at VTOR = 0: the boot ROM on core A (remap 0), HIGHRAM0's alias on core B | [V] | v7M B1.5.5 · TRM-RKNanoD-1.0 fig 2-1 |
| F.020105-19 | Implementation-defined on r2p0: exceptions on stacking from HardFault to NMI lock up at NMI priority; exceptions on unstacking from NMI to HardFault lock up at HardFault priority (fault facts: [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md)) | [V] | ARM-DDI0337H §3.9.1 |



## 3. Derivation
**3.1 Physical reading of the 12.** 8 stack writes on D-Code take 8 bus cycles minimum (one word per cycle, sequential); the vector
read and two handler fetches go over I-Code meanwhile; the remaining cycles are interrupt synchronisation and prioritisation in
the NVIC (sampled on FCLK) and the pipeline fill [D from V G fig 5-2: writes occupy cycles 4-11]. The floor is set by the 8 writes:
**if stack and vectors/handler code share one single-port SRAM, the I-Code accesses collide with the 8 writes** and entry grows by up
to 3 slots (vector + 2 fetches) [D from single-port RAMs]. Placement consequences: C2.01.05 Core A's vector table.

**3.2 Reading the measurements** [D]. C2 = 21 < 24 = 12 + 12: the loop's own `DSB; ISB` overlaps part of the entry (the
ISB refill is replaced by the vector fetch); the true entry + exit lies between 21 and 24 at c0. C1 − C2 = 5 cycles: an `SVC` is
synchronous, cannot overlap the preceding instruction, and its handler is entered from execute rather than the NVIC's asynchronous
path [U mechanism; the 5 cycles are M] (T.02.069). Tail-chain: 30 = 21 + 9, so the second handler costs 9 instead of 21, saving
12 at c0 (Arm predicts 18: 6 instead of 24; the measurement includes two empty `BX LR` bodies of ~3 cycles each); at c1 37 − 26 =
11 per chained handler, saving 15. At 200 MHz + resp the sequence costs only 3-7 cycles more than at 48 MHz although every SRAM
access is slower: the 8 stack writes are a sequential burst (Law L2), so only the vector read and the non-sequential fetches pay
the response cycle.

**3.3 Worst-case latency bound.** For an enabled interrupt at group priority p, from the line asserting to the first handler
instruction:
```
  R(p) = B_mask(p) + B_hp(p) + B_inst + E_entry + B_bus
```
B_mask(p): longest interval with the execution priority masked to p or more urgent (PRIMASK, FAULTMASK, BASEPRI ≤ p; listed per
critical section: C3.01.03 Critical sections: every masked section bounded and listed); B_hp(p): time in handlers of more
urgent group priority (interference: C3.05.01 Response-time analysis on core A: fixed priority, ceilings, suspension; the task set); B_inst: the
longest instruction that cannot be abandoned at assertion; E_entry: the hardware sequence; B_bus: extra cycles from other masters on
the stack RAM and the vector/code RAM during entry. With this chip's numbers:
- E_entry ≤ 12 cycles at c0 [V]; ~13-15 at c1 [D: C2 at 200 is 5 cycles above 48, split over entry and exit].
- B_inst = the maximum over the access classes core A may issue in pre-emptible code (divides abandoned; long multiplies
  abandoned with ≤ 1 cycle; `LDM/STM` continued): what cannot be abandoned is an issued bus transfer (F.020105-14) and a `DSB`
  draining such a store [D; U whether a DSB wait is abandoned: assume not, T.02.076]. Classes: **APB access** 2k + 1 cycles for
  APB = hclk/k (A2.01.02 Law L3); **load from the other core's RAM** by the T10 row for the clock pair (F3 9.37 cycles at 48 MHz,
  14.5 at 200 MHz + resp; no row at 144 MHz, the 200 MHz row bounds it [U, T.02.065]); **store into the VOP FIFO by CPU** up to
  2.3 µs (4/16/4, 48 MHz), 18.75 µs worst (A2.21.03 D4), which adds to every interrupt's latency. Keep
  `ACTLR.DISMCYCINT = 0` (else + full `LDM` and divide times).
- B_bus: each competing master that wins a slot on the stack RAM delays the burst by one slot (1 cycle c0, 2 c1); in the worst
  interleaving the 8-word burst can lose 8 slots per competing master [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md)];
  with DMAC1 as the only other master on SYSRAM0: ≤ 8 slots = 8 / 16 cycles.

Result for a top-band interrupt (B_mask = B_hp = 0) [D]. Precondition P1: pre-emptible core-A code issues APB accesses and own-RAM
accesses only. Precondition P2: it may also load from HIGHRAM. Neither allows CPU stores into the VOP FIFO (those add up to
2.3 µs, 18.75 µs worst, to every row):

| Clock (APB divider, pclk) | E_entry | B_inst P1 (APB 2k + 1) | B_inst P2 (+ HIGHRAM) | B_bus | R P1 | R P2 |
|---|---|---|---|---|---|---|
| 24 MHz PLL off (÷1, pclk 24) | 12 | 3 | 10 [D: the 48 MHz row bounds it] | 8 | 23 c = 0.96 µs | 30 c = 1.25 µs |
| 24 MHz PLL off (÷8 slow mode, pclk 3) | 12 | 17 (708 ns) | 17 | 8 | 37 c = 1.54 µs | 37 c = 1.54 µs |
| 48 MHz (÷2, pclk 24) | 12 | 5 | 10 (F3 9.37) | 8 | 25 c = 0.52 µs | 30 c = 0.63 µs |
| 144 MHz T-144 (÷4, pclk 36, PV-36) | 12 | 9 | 15 [U: 200 MHz row used] | 8 | 29 c = 0.20 µs | 35 c = 0.24 µs |
| 200 MHz + resp (÷8, pclk 25) | 15 | 17 | 17 (F3 14.5 → 15 < 17) | 16 | 48 c = 0.24 µs | 48 c = 0.24 µs |


**What would break it:** a slave that never answers, if such a case exists [U] (R = ∞; only the watchdog ends it; the possible case, open, is PD_HIGH on with `hclk_cal_core` gated, REC:M3 run 2: [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md),
C10.03.01 Stuck bus: the access that never completes); DMA bursts without a length limit (DMAC `MAX_ABRST = 0`
= unlimited [S]) monopolising a RAM (C2.05.02 DMA interference on code, data and stack ports). **Against
audio:** one sample period at 192 kHz is 5.2 µs; ring blocks are milliseconds; the hardware latency (≤ 0.25 µs at the working
clocks under P1/P2) is 20× below one sample and four orders of magnitude below a block: **B_mask and B_hp dominate** [D].

**3.4 The late-clear problem (silicon behaviour; the epilogue rule lives in C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469).**
A handler clears its source with an APB store as (nearly) its last action, then returns. At 200 MHz + resp with APB/8 (pclk 25)
[D from Law L3 and H §3.9.1; at T-144 with pclk 36 read 56 ns for 78 ns]:
```
 t = 0       STR to the clear register enters the write buffer; the core continues
 t = 1       BX LR: return begins; active bit cleared; the NVIC re-samples the line
 t ≈ 78 ns   the APB write completes; the peripheral drops its request
 t ≈ 78 ns + synchroniser: the level reaches the NVIC low
```
The return sampled the line ~75 ns before it fell: it pends again (F.020105-12), the handler runs a second time, finds nothing,
returns: ~30 cycles wasted plus the check; a non-idempotent handler corrupts state. Erratum 838469 makes it worse
([A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md)). A `DSB` after the last store completes only when the store completed on the bus [V v7M A3.7.3]; the
remaining gap is the peripheral's request logic and the pclk→FCLK synchroniser (2 flops = 2 core cycles: 10 ns at 200 MHz, 14 ns at 144 MHz, plus 1 pclk of
registered output: 40 ns at pclk 25, 28 ns at pclk 36) [D; U per block], against ≥ 6 cycles = 30 ns before the NVIC decides the next state at return [D from G §5.6]:
thin margin. A read-back of a register of the same peripheral is stronger: ordered after the write (Device accesses to one
peripheral keep order, v7M A3.7.2) and a second APB round trip (≈ 2 pclk: 78 ns at pclk 25, 56 ns at pclk 36) exceeds any 2-3 flop synchroniser [D]. Cost
≈ 2 pclk per interrupt; at 3,000 interrupts/s = 0.24 ms/s = 0.024 % of one core at pclk 25, 0.17 ms/s = 0.017 % at pclk 36.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020105-1 | Handlers never depend on the order in which two near-simultaneous interrupts *start*: late arrival runs the more urgent one first even if the other asserted earlier; at equal group priority the lower exception number wins. Inter-handler protocols use state, not arrival order | F.020105-8, -10 | RAM 0 · code 0 · cycles 0 (a design discipline) · battery 0 [D] | a protocol that breaks under late arrival | SETTLED | C3.01.01 priority table; C3.01.05 interrupt epilogue (state-based protocols) |
| R.020105-2 | `ACTLR.DISMCYCINT` stays 0 | F.020105-13 | RAM 0 · code 0 (reset value kept; no write) · cycles 0 · battery 0 [D] | + up to 17 cycles (LDM) / 12 (divide) in B_inst | SETTLED | B3.02.07 first set-up: interrupts, vectors, debug (ACTLR left at reset) |
| R.020105-3 | Only the three architected EXC_RETURN values are ever produced; software never rewrites a stacked xPSR's ICI/IT bits; a new thread's initial frame carries xPSR 0x01000000 (details C2.04.02 Thread stacks (PSP)); the switch path always returns with 0xFFFFFFFD | F.020105-4, -11, -13 | RAM 0 · code 0 (the switch path writes one constant) · cycles 0 · battery 0 [D] | INVPC UsageFault, or an `LDM` resumed mid-way with wrong registers | SETTLED | C3.02.01 PendSV context switch; C2.04.02 thread stacks (PSP) |
| R.020105-4 | VTOR is set once per stage; the table lives in a RAM that is always clocked and powered while the core runs; RAM-gating never gates the table's 32 KiB block (a vector read from a gated or unclocked RAM faults, and for HardFault/NMI's own vector locks up) | F.020105-3; E.020105-9 | RAM 0 · code 0 · the table's 32 KiB block can never be given back while the core runs (228 B used of it) · battery: that block's retention/leakage [U T.02.064] | HardFault VECTTBL; for HardFault/NMI's own vector: lockup | SETTLED | C2.01.05 core A's vector table; B5.01.11 door op 11 RAM gate (never the table's block); C4.02.12 RAM bank gating |

Rules elsewhere that rest on these facts (not restated): epilogue `DSB` / read-back and idempotent handlers →
C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469; every masked section bounded →
C3.01.03 Critical sections: every masked section bounded and listed; check power/clock before touching a block (a dead block answers with zeros or the old value, or, with PD_HIGH on and `hclk_cal_core` gated, may stall: possible, open)
→ [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md); bounded DMA bursts on stack/vector RAMs →
C2.05.02 DMA interference on code, data and stack ports; clear pending before enable →
[A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md) R.020106-5; vector table placement, alignment, size, valid entries →
C2.01.05 Core A's vector table; generated direct vectors (C-11) → C3.01.07 Direct vectors: generated at build time, one per source; lines of loaded modules;
36 bytes per frame in stack budgets → C2.04.01 The main stack (MSP) on core A.



## 5. Edge cases
| E-id | Situation | What the hardware does | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020105-1 | SP not 8-byte aligned at an interrupt | pads one word, sets stacked xPSR bit 9 | budget 36, not 32 bytes per frame | — |
| E.020105-2 | interrupt during `LDM/STM` | stops, records the next register in ICI, continues after return | never rewrite ICI/IT (R.020105-3) | — |
| E.020105-3 | interrupt during `LDM/STM` inside an IT block | restarts the instruction from the beginning | the reason device FIFOs are never accessed with LDM/STM ([A2.01.13 The ARMv7-M memory model as it applies to these cores](13-armv7m-memory-model.md)) | — |
| E.020105-4 | interrupt during an APB access | waits for it (≈ 2 pclk: 56-86 ns by divider) | included in B_inst | — |
| E.020105-5 | interrupt during an access to a slave that never answers [U] (possible, open, with PD_HIGH on and `hclk_cal_core` gated, the state of REC:M3's hanging images; PD_HIGH off and a gated APB block do not stall, REC:T35 / REC:T22) | never taken; the core stalls | check power/clock first; watchdog | T.02.321-W |
| E.020105-6 | higher-priority interrupt during stacking | late arrival: its vector is fetched instead; stacking not repeated | R.020105-1 | — |
| E.020105-7 | interrupt during unstacking | pop abandoned, tail-chain | none | — |
| E.020105-8 | fault during stacking / unstacking | derived exception (STKERR, UNSTKERR); frame not written on entry | see [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md) | T.02.071-W |
| E.020105-9 | vector read fails (VTOR wrong, table in a gated RAM) | HardFault VECTTBL; for HardFault/NMI's own vector: lockup | R.020105-4 | — |
| E.020105-10 | vector entry with bit 0 clear | INVSTATE UsageFault at the handler's first instruction | builder generates the table (C3.01.07 Direct vectors: generated at build time, one per source; lines of loaded modules) | — |
| E.020105-11 | handler returns with a corrupted LR | INVPC, or a return to the wrong mode/stack if it is another valid EXC_RETURN | handlers are AAPCS functions; LR saved by the compiler | — |
| E.020105-12 | EXC_RETURN 0xFFFFFFF1 with no other exception active | INVPC | R.020105-3 | — |
| E.020105-13 | a line above 40 pended by software | vector read past the 57-entry table | USERSETMPEND = 0; the kernel never pends > 40 (C2.01.05 Core A's vector table) | — |
| E.020105-14 | level line still high at return | re-pends, the handler runs again | C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 | T.02.070-W |
| E.020105-15 | two lines at the same group priority pending together | lower exception number first | no assumption beyond that | — |
| E.020105-16 | a buffered APB store outstanding when an interrupt asserts | interrupt processing acts as a memory barrier [V DDI 0337H § 3.5], so the store completes before or during stacking; how much it delays stacking is [U] | bound B_inst with the measured answer | T.02.076-W |
| E.020105-17 | PLL relock window: core on 24 MHz | the 24 MHz row of 3.3: ≤ ~1 µs | budgets cover it | — |
| E.020105-18 | Where today's vector table lives: two readings disagreed (a const `rk_code_vectors` in .text in SYSRAM1, or the table at 0x03004000 in .data in SYSRAM0); munix@8e4d7b4:soc/rknanod/first/first.c sets VTOR = 0x03004000 (`MAIN_DATA`, line 101) on one path and the const `rk_code_vectors` (line 127; defined in `soc/rknanod/src/vectors.c:75`) on the other | — | C-31 option (a): live vectors at 0x03004000; settle in C2.01.05 Core A's vector table / | T.02.064-W (placement cost) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020105-1 | Let completions that happen together tail-chain (order by priority, don't merge unrelated drivers) | ~12 / 15 cycles per chained handler, automatic in hardware | none | high [M D vs 2 × C2] | — | adopted by C3.01.01 priority table (completions ordered by priority, drivers not merged); price: 0 RAM · 0 code · −12 / −15 cycles per chained handler · battery 0 |

Placement of the vector table in the code RAM (1 / 2 cycles per interrupt) → C2.01.05 Core A's vector table;
direct vectors (5 / 10 cycles per interrupt) → C3.01.07 Direct vectors: generated at build time, one per source; lines of loaded modules; direct
switch from handlers (rejected) → C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change; sleep-on-exit
(rejected) → C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020105-1 | an exception frame on a stack | overflow from below, stray pointer store | wrong PC/xPSR on return: INVSTATE (T bit 0), INVPC (bad EXC_RETURN), jump into data; UsageFault catches some; DWT guard band; canary (C2.04.05 Stack overflow detection without an MPU) | end the thread; a kernel frame → reset | stack proofs; 0 (hardware) / 3-6 cycles per switch (canary) |
| C.020105-2 | the vector table (in RAM, writable) | stray store, DMA overrun | wrong handler at interrupt time, often much later than the store; DWT write-watch over the table, or a CRC compared in idle (228 bytes, ~700 cycles) | rewrite the table from a copy in the image; reset if the copy is also bad | table in a DMA-forbidden bank (C2.01.05 Core A's vector table); 0 (DWT) / ~700 cycles per check |

## 8. Protection and security
A thread cannot forge an exception return: EXC_RETURN values are special only in handler mode, and a thread branching to
0xFFFFFFFx fetches from an execute-never region → MemManage [V v7M B1.5.8, B3.1] ([A2.01.12 Privilege, CONTROL and the configuration register CCR](12-privilege-and-control.md)). The
vector table is the classic hijack point: one store into the SVCall slot and an `SVC` give privileged execution of chosen code (the
theorem in C5.00.01 What the silicon enforces); a DWT write-watch only detects it after
the store ([A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md)); DMA and core B writes are invisible to core A's DWT. Level-high lines limit erratum
838469's damage (a lost level interrupt returns) but not for pulse-type or software-pended exceptions.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Entry/exit split at 200 MHz: SysTick free-running as a cycle counter, CVR read just before pending a line and as the handler's first instruction, best of 1,000; also SVC's +5 cycles | T.02.069-W | entry 12-15 cycles | > 18: a hidden cost in the vector or fetch path | E_entry in 3.3 |
| Vector table in SYSRAM1 vs SYSRAM0 (T10 C2 and D rows with VTOR in each, stacks in SYSRAM0) | T.02.064-W | SYSRAM1 lower by 1 cycle at 48 MHz, 2 at 200 | no difference: placement doesn't matter | C2.01.05 Core A's vector table |
| Does clear-then-return re-enter on a level line, and do `DSB` / read-back stop it? TIMER ch1 at 10 kHz, handler counts entries and real events; variants plain / + DSB / + read-back / return by `POP {..,PC}`; 10 s each at 200 MHz | T.02.070-W | plain: entries > events; DSB: equal or nearly; read-back: equal | plain shows no excess (bridge clears faster than modelled; keep DSB for 838469) | C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 |
| Does an outstanding buffered APB store delay stacking, and is a `DSB` drain abandoned by an interrupt? Store to UART1 SCR then a pended line (or a DSB), latency by the method of T.02.069 | T.02.076-W | equal to T.02.069 (different buses) | +~15 cycles: add to B_inst | B_inst in 3.3 |
| Core B's IRQ entry cost (T10 extension row) | T.02.083-W | as core A at the same clock and memory | larger (async bridge on the vector path?) | core-B latency budgets ([A2.01.14 Core B: how the second core differs](14-core-b-differences.md)) |
| Which ACTLR bits exist and what each costs: write 7, read back; time a loop of `IT` blocks (DISFOLD), APB stores (DISDEFWBUF), a long `LDM` under interrupts (DISMCYCINT) | T.02.058-W | reads 7; each setting a little slower | a bit reads 0 (absent) | R.020105-2's cost figure; DISDEFWBUF cost for [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) |
| VTOR width: interrupts off, write all ones, read, restore (three instructions) | T.02.059-W | `0x3FFFFF80` (TBLOFF 28:7 + TBLBASE 29) | bits 31:30 writable (r2p1-like) | F.020105-16; table alignment rule in C2.01.05 Core A's vector table |



## 10. Cross-links
- **Up:** [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md), [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md) (C1, C2, D), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (41 level lines).
- **Down:** C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469, C3.01.07 Direct vectors: generated at build time, one per source; lines of loaded modules,
  C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change, C3.02.03 Event-to-thread latency: ~1-2.5 µs plus masking; faster needs run in handlers,
  C2.01.05 Core A's vector table, C2.04.01 The main stack (MSP) on core A, C12.03.04 Kernel paths: interrupt entry, the longest critical section, context switch, time reads,
  R1.01.11 C-11 Interrupts of loadable kernel modules: run-time registration or generated vectors.
- **Sideways:** [A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md), [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md), [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, ARM-DDI0337G, TRM-RKNanoD-1.0, REC:M3, REC:T10, REC:T0, REC:T35 2027-01-01, REC:T22 2027-01-01, ARM-DDI0403E, munix@8e4d7b4, REC:T34.
