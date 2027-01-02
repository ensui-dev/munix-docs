# A2.01.03 Measured cycle table (T10) and the per-instruction constants

> A2.01.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what does each operation cost, in cycles of the measuring core, on this chip? **Answer:** the full T10 table
(core A at 48 MHz zero-wait and 200 MHz with response cycles and APB/8; core B at 48/100 MHz and 200 MHz + response), three runs
agreeing within 0.05 cycles, plus Arm's zero-wait table and the per-class worst-case constants the WCET analyser uses. Reading
rules: own data RAM ≈ 1.25, code RAM ≈ 1.9 (+0.63 slot penalty), other core's RAM 7.8-9.4 cycles at 48 MHz and 11.8-14.5 at
200 MHz (by clock pair), APB ≈ 2 pclk (86 / 78 ns at pclk 24 / 25 MHz; ≈ 56 ns at T-144's pclk 36); with the response cycle
loads and branches double, stores and bursts barely move. The WCET class constants are the maximum of their measured rows plus
a margin. **Status: SETTLED** [M] for every measured row; unmeasured rows carry tests.

## 2. Facts
**Method** F.020103-1 [M REC:T10; V procedure munix@8e4d7b4:docs/t10.md]: each item is a loop of 4,096 operations (8 per
pass), timed with TIMER ch1 (24 MHz), interrupts masked, best of 3, minus the same loop with NOPs; result in cycles of the core
that ran it. Core A code in SYSRAM1, data in SYSRAM0 unless noted. Set 1: core A 48 MHz (no response cycle, APB = hclk/2 =
24 MHz). Set 2: 200 MHz (response cycles on, APB = hclk/8 = 25 MHz, the M4D/M4N setting); core B started at 100 MHz (48 with the
system at 48); a last row runs core B at 200 MHz with the HIGHRAM response cycle (GRF_INTER_CON0 bits 15:14). Runs: R1
2026-12-21, R2 2026-12-22, R3 2026-12-26 (munix@8e4d7b4:tests/results/2026-12-2{1,2,6}-t10-ap30.toml); every row repeats within 0.05 cycles
(G4 at 48 MHz: R2 8.62, R1 8.70). C2 and D are the extra cycles per pend over the same store + DSB + ISB without a pending line.

F.020103-2 — **Core A, page 1 and page 5** [M REC:T10 R1-R3]. Where runs differ, the range is given (R2 / R3).

| Row | Operation | c @ 48 (APB ÷2) | c @ 200 (+resp, APB ÷8) | ns (48 / 200) |
|---|---|---|---|---|
| H1 | 32-bit `ADD.W` | 1.00 | 1.99 | 20.8 / 10.0 |
| B1 | `LDR`, SYSRAM0 (data RAM) | 1.24 | 2.24-2.27 | 26 / 11 |
| B2 | `STR`, SYSRAM0 | 1.11-1.12 | 1.25-1.26 | 23 / 6 |
| B3 | `LDR`, SYSRAM1 (the code RAM) | 1.87 | 3.48-3.52 | 39 / 17 |
| H2 | dependent `LDR` chain (the word holds its own address, SYSRAM0) | 2.99 | 3.98-4.01 | |
| H3 | register-offset `STR` | 2.99 | 2.97-3.02 | |
| H4 | `STR` + `LDR` pair (per pair) | 3.25 | 4.22-4.26 | |
| H5 / H5I / H5M | `DSB` / `ISB` / `DMB` (empty write buffer) | 1.00 / 2.99 / 1.00 | 1.99 / 3.98-4.01 / 1.99-2.01 | |
| H6 / H6R | `MSR` / `MRS` BASEPRI (value 0) | 1.00 / 1.00 | 1.99-2.00 / 1.98-1.99 | |
| H6C | `CPSID i` + `CPSIE i` pair | 2.99-3.00 | 3.10-3.13 | |
| H7 | `STR` to SYSRAM1 (code RAM, a word near the top of SYSRAM1) | 2.25 | 2.75 | |
| H8 | `STR` to an APB register (UART1 SCR), back to back | 3.62 | 15.50-15.51 | 75 / 78 |
| A | `LDR` from an APB register (TIMER ch1) | 4.12 | 15.51 | 86 / 78 |
| H9 | `PUSH {r4-r11}` + `POP {r4-r11}` pair | 19.99-20.00 | 20.99 | 416 / 105 |
| H10 | T13's FREE loop body: load, add, store in SYSRAM0 | 5.87 | 6.86-6.88 | |
| E1 | taken branch (B.N, word-aligned target per the procedure; once read as a not-taken conditional) | 1.99 | 3.97-4.01 | |
| E2 | taken branch (B.N, unaligned target per the procedure) | 2.00 | 4.26 | |
| E3 | taken branch, aligned target (B.W) | 1.99 | 4.01 | 41.5 / 20.1 |
| E4 | taken branch, unaligned (32-bit) target (B.W) | 2.87 | 5.98-6.01 | 59.8 / 29.9 |
| C1 | `SVC` entry + return, empty handler | 26.00 | 28.98-29.0 | 542 / 145 |
| C2 | IRQ entry + return (reserved line pended by software) | 21.00 | 25.98-26.0 | 438 / 130 |
| D | two IRQs pended together (tail-chained) | 30.00 | 36.97-37.0 | |
| F1 / F2 | core A `LDR` / `STR`, HIGHRAM0 | 8.37 / 7.75-7.76 | 12.5 / 11.74-11.75 | 174 / 63 ; 162 / 59 |
| F3 / F4 | core A `LDR` / `STR`, HIGHRAM1 | 9.37 / 8.75 | 14.49-14.5 / 13.76 | 195 / 73 ; 182 / 69 |

F.020103-3 — **Core A, page 6: memory by kind** [M REC:T10 R3 2026-12-26]. LDRB/STRB bytes, CHASE = dependent loads.

| Memory | LDR | STR | LDRB | STRB | CHASE |
|---|---|---|---|---|---|
| SYSRAM0 | B1 1.24 / 2.24 | B2 1.12 / 1.26 | J1 1.24 / 2.26 | J2 1.12 / 1.26 | H2 2.99 / 4.01 |
| SYSRAM1 (a data word near the top of SYSRAM1) | J3 1.87 / 3.50 | H7 2.25 / 2.75 | J4 1.87 / 3.52 | J5 2.25 / 2.75 | J6 4.12 / 5.90 |
| PMU-SRAM (a word at PMU-SRAM base + 0x100) | J7 1.24 / 2.26 | J8 1.12 / 1.26 | J9 1.25 / 2.26 | J10 1.12 / 1.26 | J11 2.99 / 3.97 |

PMU-SRAM costs core A the same as SYSRAM0 at both clocks [M REC:T10 R3 notes].

F.020103-4 — **Core B** [M REC:T10 R1-R3]. Core B at 48 MHz with the system at 48; at 100 MHz with the system at
200; last column core B at 200 MHz with the HIGHRAM response cycle.

| Row | Operation | 48 MHz | 100 MHz | 200 MHz + resp | ns (48 / 100) |
|---|---|---|---|---|---|
| G0 | `LDR`, own HIGHRAM1 | 1.24-1.25 | 1.24-1.25 | 2.25 | |
| G1 | `LDR`, SYSRAM0 (across the bridge) | 9.38-9.41 | 7.25-7.26 | 10.40 | 196 / 73 |
| G2 | `STR`, SYSRAM0 | 8.63-8.65 | 5.75-5.76 | 8.66 | 180 / 58 |
| G3 | `LDR`, APB (TIMER ch1) | 12.37-12.41 | 12.11-12.12 | — | 259 / 121 |
| G4 | `STR`, APB (UART1 scratchpad) | 8.62-8.70 | 7.62-7.63 | — | 181 / 76 |

F.020103-5 — **Arm's zero-wait table** (P = pipeline refill, 1-3 cycles by target alignment and whether the
branch started early; N = registers) [V H §3.3.1, §3.3.2, Table 3-1; G Table 18-1]:

| Instruction | Cycles | Note |
|---|---|---|
| ALU, shift (second operand free), bit field, `CLZ`, `RBIT`, `REV`, `SSAT`, `USAT` | 1 | |
| `MUL` / `MLA`, `MLS` / `UMULL`, `SMULL` / `UMLAL`, `SMLAL` / `SDIV`, `UDIV` | 1 / 2 / 3-5 / 4-7 / 2-12 | detail: [A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md) |
| `LDR` | 2, **1 next to other loads** | neighbouring single loads/stores pipeline address and data phases (note c) |
| `LDR Rx!,[..]` (base update) | ≥ 2 unless the next instruction writes no register | not normally pipelined |
| `STR Rx,[Ry,#imm]` | 1 | store buffer; delayed only if the buffer is full or disabled |
| `STR Rx,[Ry,Rz]` (register offset) | nothing overlaps the next instruction | |
| `LDRD`, `STRD` | 1 + N = 3 | do not overlap with neighbours |
| `LDM`, `STM`, `PUSH`, `POP` | 1 + N | |
| `POP {..,PC}`, `LDM` with PC, `LDR PC,[..]` | 1 + N + P; `LDR PC` ≥ 5 (load 2 + refill 3) | |
| `B`, `BL`, `BX` | 1 + P | |
| conditional branch, `CBZ`/`CBNZ` | 1 not taken (note d), 1 + P taken | |
| `TBB`, `TBH` | 2 + P in the table, ≥ 6 in the text | Arm vs Arm, see E.020103-6 |
| `IT` | 1, or 0 when folded onto a preceding 16-bit instruction (note e) | `ACTLR.DISFOLD` turns folding off |
| `LDREX`, `STREX` / `CLREX` | 2 / 1 | |
| `MRS`, `MSR`, `CPS` | 1-2 | |
| `DMB`, `DSB`, `ISB` | 1 + B (B = cycles to finish outstanding accesses); `ISB` also refills | |
| unaligned `LDR`/`STR` | +1 (halfword, or word on an even address), +2 (word on an odd address) | [V H §3.3.2] |

F.020103-6 — **Arm against Arm** [V]: `TBB/TBH` 2 + P in [H §3.3.1] vs at least 6 in [H §3.3.2] (we use 6 with a
full refill); `LDM` of three registers: 5 in [H §3.3.2] vs 1 + N = 4 in [H §3.3.1] (and 9 for a store of eight in the same
paragraph) (we use 4).

F.020103-7 — **Per-class worst-case constants for the WCET analyser** (named RAM, no contention; contention adders
from [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) apply on top) [D from the rows above].
**Rule: a class constant = the maximum over its measured rows, rounded up to the next whole cycle when a row exceeds an integer
by more than the 0.05-cycle run-to-run spread, plus a margin for contexts the loop did not exercise; Arm's table only where no row
exists.** The rows that force each constant are named. c0 applies at every zero-wait point (48 MHz and T-144 144/72/36),
c1 only in the 200 MHz response-cycle regime (the way back):

| Class | c0 worst (zero-wait) | c1 worst (response cycle) | Forcing rows (c @ 48 / c @ 200) |
|---|---|---|---|
| 16-bit ALU | 1 | 1 [U, T.02.067; **use 2 until measured**] | H1 class; no 16-bit row |
| 32-bit ALU | 1 | 2 | H1 1.00 / 1.99 |
| load, data RAM, not paired | 2 | 3 | B1 1.24 / 2.27; J1, J7, J9 |
| load, code RAM | 2 | 4 | B3 1.87 / 3.52; J3, J4 |
| dependent load, data RAM | 3 | 4 | H2 2.99 / 4.01; J11 2.99 / 3.97 |
| dependent load, code RAM | **5** | **6** | J6 4.12 / 5.90 |
| store, immediate offset, data RAM | 1 (2 if the buffer is full) | 2 | B2 1.12 / 1.26 |
| store, code RAM | **3** | **3** | H7, J5 2.25 / 2.75 |
| store + load pair | **4** | **5** | H4 3.25 / 4.26 |
| store, register offset | 3 | 3 | H3 2.99 / 3.02 |
| `LDM/STM` N (one instruction) | **2 + N** | **3 + N** | H9 PUSH+POP of 8 = 20.00 / 20.99 = 2 × (2 + 8) / 2 × (2.5 + 8); ≈ 2.5 / 2.6 cycles per register of the pair |
| branch / taken conditional, aligned / unaligned | 2 / 3 | 4 / 6 | E3 1.99 / 4.01, E4 2.87 / 6.01, E2 2.00 / 4.26 |
| not-taken conditional | 2 (charged as taken until T.02.084; Arm: 1) | 4 (same) | none |
| `UMULL`/`SMULL`, `UMLAL`/`SMLAL` | 5, 7 | 5, 7 (+fetch) | Arm (T22 not run) |
| `SDIV`/`UDIV` | 12 | 12 | Arm (T22 not run) |
| APB access (APB = hclk/k) | 2k + 1 | 2k + 1 | A 4.12 (k 2) / 15.51 (k 8); H8 3.62 / 15.50; k = 4 at T-144 144 MHz with pclk 36 → 9 |
| other core's RAM | 10 | 15 | F1-F4 7.76-9.37 / 11.74-14.50; G1 9.41 (core B, 48); per clock pair in A2.02.04; at T-144 unmeasured: use 15 until T.02.065 [U] |
| `DSB` after an APB store | 2k + 2 | 2k + 2 | H8 + H5 |
| `ISB` | 3 | 4 | H5I 2.99 / 4.01 |

The 16-bit c1 row is also the assumption behind the break-even clock of [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md)
§ 3.6: 244 MHz with 1 cycle, 283 MHz with 2 [D].

F.020103-8 — Rows **not yet measured on the device**: `SMULL`/`SMLAL` by operand width (T22 B1-B10, built, not
run), `UDIV` by quotient length (T22 D0-D32), load-with-writeback pairing (T22 B13-B15) [V munix@8e4d7b4:docs/t22.md; no result file]; `CBZ/CBNZ`,
`TBB/TBH`, `LDR PC`/`POP {..,PC}`, not-taken conditional, `LDM` of three; PPB load/store cost; core-B IRQ entry. ap30emu figures exist
for the T22 rows [E] and are the source of every decode-load figure until the device runs [S].

F.020103-9 — Measured DMA rows (DMAC1 word copies, VOP and MSHC streams, M3b/M4D/M6b) are not T10 rows; their home
is [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md) and [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) [S].



## 3. Derivation
**3.1 Own RAM: "1.25" explained.** A zero-wait AHB slave plus the M3's load pipelining ("LDR any are pipelined when possible …
one cycle is removed from the cost of the next instruction" [V G §18.3]): N consecutive independent loads cost N + 1 cycles; the
loop of 8 loads gives 9-10 cycles → 1.12-1.25 per load; measured 1.24. Stores: "STR Rx,[Ry,#imm] is always one cycle" → 1.11. A
dependent chain cannot pipeline (the next address is the loaded value): 2 + 1 = 3 cycles; 2.99 measured [D]. With the
response cycle the NONSEQ rule ([A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md) Law L2) adds one cycle per load and none per store.
Three independent loads in a row cost 4 cycles; mixed with arithmetic up to 6 + the arithmetic; `LDRD` (3) = two `LDR` (3, less among
more loads); `LDM` and a row of single loads take the same time, `LDM` is shorter code [V H §3.3.2].

**3.2 The code-RAM penalty: one port, two buses.** In B3 (8 × 16-bit `LDR` + loop branch) the core fetches ~4-5 words per pass;
each fetch takes one port slot (two with the response cycle). Predicted extra per load: 5 slots / 8 loads = 0.63 cycles at
48 MHz, 1.25 at 200. **Measured +0.63 and +1.22**: the slot model holds for independent loads [D, M]. Dependent chains
pay more (J6: +1.13 at 48 MHz): a collision delays the chain directly and the fetch unit refills its 3-entry queue during the
stall, adding collisions [V G §12.3 fetch rule; mechanism D; size not modelled exactly U]. Stores to the code bank (H7 +1.14) pay
because a waited store fills the one-entry write buffer and the next store stalls [V G §12.11]. Literal-pool loads
(`LDR Rx,[PC,#imm]`) are D-Code reads of the code RAM ("might add a cycle because of contention with the fetch unit" [V G §18.3]):
here they always collide, +0.6-1.2 per literal [D]. Code placed in the data RAM pays the same the other way round (C-4).

**3.3 Branches.** Taken branch 1 + P: P = 1 for an aligned target speculated early → 1.99 at 48 MHz; an unaligned 32-bit target
straddles a word and needs two fetches: +0.9 cycles zero-wait, +2 with resp (E4 − E3) [M]. With the response cycle each lost
fetch costs 2 cycles (4.01, 5.98). The earlier reading that a not-taken conditional branch also costs 1.99 (the speculative target
fetch stealing the next sequential fetch slot in a tight loop [D]) rests on E1 being a not-taken branch, which the test
procedure does not say. Until T.02.084 runs, the mechanism stays a hypothesis [U] and Arm's note (1 cycle not taken)
is the only primary figure; WCET uses the safe value (taken cost).

**3.4 Exceptions.** C2 = 21 < 24 = 12 + 12: the measuring loop's own `DSB; ISB` overlaps part of the entry; C1 − C2 = 5; D − C2 =
9 per chained handler at 48 MHz, 11 at 200 (readings and the latency bound: [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md)).

**3.5 APB and crossings.** c_APB ≈ 2·n hclk cycles (+ ≤ 1 for edge alignment), n = hclk/pclk: 48 MHz n = 2 → 4 predicted, 4.12
measured; 200 MHz n = 8 → 16 predicted, 15.5 measured; T-144 at 144 MHz with pclk 36 (PV-36) n = 4 → 8 predicted (56 ns), not
measured [D]; stores pace at 2 pclk per store (the write buffer hides one, the next waits)
[D]; model and divider limits in [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md). Core B to the APB
adds its crossing (259 ns at 48/48, 121 ns at 100/200). Crossings (~4 cycles of each clock + the far RAM's access, non-posted, one
outstanding): [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md). At 200 MHz core B gains little on cross-domain work:
SYSRAM0 load 10.4 cycles at 200 vs 7.26 at 100 = 52 vs 73 ns, 1.4× for 2× the clock [M].

**3.6 What the table says to a programmer** [D]: keep code and data in different banks (a load from the
fetch bank costs half as much again); at 200 MHz the RAM is the brake, not the core (loads and branches cost twice the cycles;
straight 16-bit code suffers least); align hot loops; unroll small loops (a taken branch at 200 MHz costs as much as three or four
additions); keep a copy of peripheral registers in RAM instead of reading them back (one APB load = 15.5 cycles at 200 MHz with APB/8,
≈ 8 at T-144 with pclk 36);
never let one core work in the other's RAM in a loop (copy the block with DMA or once).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020103-1 | A taken branch into a 32-bit instruction that straddles a word costs +0.9 cycles zero-wait / +2 with the response cycle; hot branch targets (loop heads, handler entries, the scheduler's fast path) that matter are 4-byte aligned by hand (`.balign 4` on the label, or `optimize("O2")` per hot function): GCC ignores loop alignment at `-Os`, so a global `-falign-loops` does not deliver it (C-64) | E4 − E3: +0.9 / +2 cycles per iteration | RAM 0 · code ≤ 2 B per aligned target [M] · saves 0.9 / 2 cycles per taken branch · battery 0 | 0.9-2 cycles per taken branch into a straddling 32-bit instruction; cost of the rule ≤ 2 bytes per target | WORKING C-64 (hand alignment of single labels; no global flag) | C13.02.05 branches, cross-core calls and the Thumb bit; C13.01.04 per-function hot set |
| R.020103-2 | A short conditional (1-4 instructions) uses an `IT` block, not a branch: `IT` costs 1 cycle, 0 when folded onto a preceding 16-bit instruction, against 2 / 4 for a taken branch here | F.020103-5 note e; E3 | RAM 0 · code −2 to 0 B per conditional · saves 1-2 / 3-4 cycles per conditional · battery 0 [D] | 1-2 / 3-4 cycles per conditional | SETTLED (forced by F.020103-5 and E3; the cost of a not-taken branch is [U], T.02.084) | C13.01.02 compiler levels and flags (compilers emit `IT` at -O2/-Os) |
| R.020103-3 | Switch dispatch: `TBB/TBH` (≥ 6 cycles) only above ~4 cases; below, a compare chain is cheaper at c0 but not at c1 (each compare-branch 2 / 4). The builder/compiler decides with this table, not by habit | F.020103-5, -6 | RAM 0 · code ±(0-8) B per switch · ≥ 6 vs 2-4 cycles per dispatch · battery 0 [D] | a slower dispatch | WORKING | C13.01.06 speed (dispatch choice in the compiler settings) |
| R.020103-4 | Group independent loads; in hot loops never follow a register-offset store by an access-heavy instruction; use immediate offsets | [V H §3.3.2]; M H3 | RAM 0 · code 0 · saves 2 cycles per register-offset store in hot loops · battery 0 [M H3] | 2 extra cycles per such store | SETTLED | C13.01.06 speed |
| R.020103-5 | Copy and save/restore paths use `LDM/STM`: bursts pay the response cycle once (~1.4 cycles/word at c1 against 2.27 for single loads) | Law L2; M H9 vs B1 | RAM 0 · code −(2-6) B per copy loop · saves ~0.8 cycles per word at c1, ~0 at c0 (T-144) · battery 0 [M] | ~0.8 cycles per word at c1 | SETTLED | C3.02.01 PendSV context switch (save/restore); C13.01.06 speed |
| R.020103-6 | WCET analysis uses the constants of F.020103-7 (each = the maximum of its measured rows + margin), including 2 cycles for a 16-bit ALU instruction at c1 and the taken cost for a not-taken conditional until T.02.067 / T.02.084 replace them | F.020103-7, -8 | RAM 0 · code 0 · cycles 0 at run time; bounds pessimistic by ≤ 1 cycle per unmeasured class · battery 0 [D] | an optimistic WCET (PUSH+POP, code-RAM loads/stores and the STR+LDR pair under-estimated) | WORKING | C12.03.02 WCET cost model |

Rules elsewhere resting on this table: code/data bank separation (C-4) → C2.00.03 Code and data separation on core A (C-4);
literal pools → C13.02.04 Literal pools against MOVW/MOVT; barriers only where required →
[A2.01.13 The ARMv7-M memory model as it applies to these cores](13-armv7m-memory-model.md) R.020113-4; cost model → C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device.



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020103-1 | Literal-pool loads in a hot loop (code-RAM data loads) | +0.6-1.2 cycles each; replace by `MOVW/MOVT` only when ≥ 2 literals per iteration (O.020103-4) | T10 B3 [M] |
| E.020103-2 | Consecutive stores to the code bank | the second waits for the one-entry buffer (H7 +1.14) | H7 [M] |
| E.020103-3 | Dependent chain in the code bank | +1.13 cycles per step at 48 MHz (J6 4.12 vs H2 2.99), more than the slot model | J6 [M] |
| E.020103-4 | Run-to-run variation | ≤ 0.05 cycles between R1, R2, R3; numbers are quoted as ranges where runs differ | R1-R3 [M] |
| E.020103-5 | An instruction class without a measured row (CBZ, TBB, LDR PC, not-taken conditional, LDM of three) | use Arm's figure + the response-cycle adders of Law L2, worst case | T.02.084-W |
| E.020103-6 | `TBB/TBH` and `LDM`-of-three figures disagree inside Arm's manual | use 6 for TBB/TBH with a full refill, 4 for LDM of three, until measured | T.02.084-W |
| E.020103-7 | Core B works on SYSRAM0 at 200 MHz | 10.4 / 8.66 cycles per load / store: 200 MHz does not double its speed on memory-bound code | T10 R2 [M] |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020103-1 | Align hot branch targets to 4 bytes | 0.9 / 2 cycles per taken branch to a 32-bit target | ≤ 2 bytes per target | high [M] | — | adopted by C13.02.05 branches and the Thumb bit as hand alignment per hot label (C-64 rejected the global flag); price: RAM 0 · code ≤ 2 B per target · 0.9 / 2 cycles per branch · battery 0 |
| O.020103-2 | `IT` blocks instead of short conditional branches | 1-2 / 3-4 cycles per conditional | none; compilers do it at -O2 | high | — | adopted by C13.01.02 compiler levels and flags (default at -O2/-Os); price: 0 RAM · 0 code · 1-4 cycles per conditional · battery 0 |
| O.020103-3 | `LDM/STM` for multi-word moves and save/restore | ~0.8 cycles/word at c1, ~0 at c0 | none | high [M H9] | — | adopted by C3.02.01 PendSV context switch; price: 0 RAM · code smaller · ~0.8 cycles/word at c1, ~0 at T-144 · battery 0 |
| O.020103-4 | Replace literal-pool loads in hot loops by `MOVW/MOVT` when ≥ 2 literals per iteration (2 × 32-bit = 2 cycles c0, 4 c1) | ~0.9 / 1.5 cycles per literal (code-RAM load avoided) | 4 more bytes per constant | medium | — | rejected by C13.02.04 literal pools against MOVW/MOVT (C-64: +3.1 % size, ≤ 0.7 % gain on decoders, the confined-code packers refuse MOVW/MOVT); hand fix per hot loop only; price: 4 B per constant · 0.9 / 1.5 cycles per literal |
| O.020103-5 | `CLZ` on bitmaps (scheduler ready set, timer wheel, free-block bitmaps) | O(1) in 1 cycle vs a loop | none | high [V] | — | pending in C3.02.01 PendSV context switch and C3.03.02 alarms and tickless (ready set, timer wheel); price: 0 RAM · code −(10-30) B [E] · O(1) in 1 cycle · battery 0 |
| O.020103-6 | Keep shadow copies of peripheral registers in RAM; no read-modify-write over the APB | ≈ 2 pclk per avoided APB read (4 cycles at 48 MHz, ≈ 8 at T-144, 15.5 at 200 MHz/APB 8) | the shadow must stay consistent (single writer) | high [M A] | single owner per register | pending in B5.00.03 register-ownership table of the door (single owner per register makes the shadow safe); price: 4 B RAM per shadowed register · ≈ 2 pclk saved per read · battery 0 |
| O.020103-7 | Unroll small loops at 200 MHz + resp | a taken branch = 4-6 cycles = three or four additions saved per iteration | code size | medium | only in the response-cycle regime | pending in C13.01.06 speed (only if the 200 MHz way back is taken); price: code +size per unrolled loop · 4-6 cycles per iteration at c1 · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020103-1 | a WCET bound (hence a deadline proof) | an [U] row (16-bit ALU at c1, not-taken conditional) used as if measured | T.02.067 / T.02.084 contradicting the constant | re-run the analysis | R.020103-6 (safe constants) |

The table itself damages nothing; timing facts only feed proofs (C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device).

## 8. Protection and security
Instruction time depends on data only for long multiplies and divides ([A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md)); everything else depends
on encoding, alignment, memory and contention (F.020102-16). Contention on shared RAMs and the APB is a possible channel between
activities, but the device holds no secret for it to leak (C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does `LDMIA r0,{r1-r8}` cost ~10 cycles at 200 MHz against ~18 for 8 single `LDR` (burst pays the response cycle once)? | T.02.068-W | LDM ~10, 8 LDR ~18 | LDM ~18: no burst benefit | R.020103-5 |
| Cost of a load/store to the PPB: 8 `LDR` from SYST_CVR, 8 `STR` to DWT_COMP0 | T.02.073-W | 1-2 cycles each | > 4: per-switch DWT reload costs more; revisit the guard-band rule in C2.04.05 Stack overflow detection without an MPU | PPB row of the WCET table |
| Extension rows: not-taken conditional branch, `CBZ/CBNZ`, `TBB/TBH`, `LDR PC`, `POP {..,PC}`, `LDM` of three | T.02.084-W | not-taken 1 at 48 MHz (Arm); TBB ≥ 6; LDM-3 4 | not-taken ≈ 2 (the earlier reading right) | R.020103-2's basis, R.020103-6, mix M in [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md) |
| Zero-wait rows at 144/150 MHz | T.02.065-W (in [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md)) | as 48 MHz | higher | the c0 column at the working clock |



## 10. Cross-links
- **Up:** [A1.02.02 The SRAM response-cycle model](../../physics/02-memory-physics/02-response-cycle-model.md), [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md) (the model these rows fit).
- **Down:** C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device, C13.02.04 Literal pools against MOVW/MOVT,
  C13.02.05 Branches, cross-core calls and the Thumb bit, C2.00.03 Code and data separation on core A (C-4),
  C3.02.01 The context switch in PendSV: O(1), DSB first, CONTROL + ISB only on change (switch cost uses these rows).
- **Sideways:** [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md), [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md),
  [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md), [A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md), [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): munix@8e4d7b4, REC:T10, ARM-DDI0337H, ARM-DDI0337G.
