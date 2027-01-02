# A2.03.01 The five RAMs and their ports

> A2.03.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what RAM does the chip have, how is it built and reached, and what does one access cost? **Answer:** five embedded SRAMs —
SYSRAM0 320 KiB and SYSRAM1 256 KiB (PD_LOGIC), HIGHRAM0 128 KiB and HIGHRAM1 256 KiB (PD_HIGH), PMU-SRAM 64 KiB (PD_PMU) — 1 MiB in
**32 SMIC 55 nm single-port macros of 32 KiB**, each RAM behind **one AHB2SRAM converter = one port**. The 32 KiB blocks are clock-gating
units only; two masters in the same RAM are served one after the other whatever blocks they touch. Byte, halfword and word writes are
native (byte enables). A core's own RAM costs ~1.25 cycles per load (pipelined loads on a zero-wait port), its code RAM +0.6-1.2 cycles per
data access (fetch collisions), the other core's RAM 7-15 cycles (the bridge). No parity, no ECC. Status: **SETTLED** [V TRM ch12, fig. 2-1;
M T10, M3]; whether the AHB2SRAM converter implements sub-word writes without a read-modify-write **[U]** (T.02.134-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020301-1 | "There're five embedded SRAMs for instruction and data storage. Dynamic configurable response cycle is supported … Byte/HALF WORD/WORD transactions are also supported. ALL the SRAMs consist of several 8192X32(32KB) sub blocks and the clock of each 32KB block can be disabled" | [V] | TRM-RKNanoD-1.0 ch12.1 p. 261 |
| F.020301-2 | Table 12-1: SYSRAM0 0x0300_0000-0x0304_FFFF (320 KiB, PD_LOGIC); SYSRAM1 0x0305_0000-0x0308_FFFF (256 KiB, PD_LOGIC); HIGHRAM0 0x0100_0000-0x0101_FFFF (128 KiB, PD_HIGH); HIGHRAM1 0x0102_0000-0x0105_FFFF (256 KiB, PD_HIGH); PMUSRAM 0x0309_0000-0x0309_FFFF (64 KiB, PD_PMU) | [V] | TRM-RKNanoD-1.0 table 12-1 |
| F.020301-3 | Block diagram: AHB → `AHB2SRAM` ("convert AHB access to SRAM access", with the `resp_cycle` input) → `SPRA8192X32_0..n` ("SMIC55 single port SRAM instance with 8192 depth and 32 bits width"); `MBIST_TOP` beside it (MBIST interface, no software-visible registers documented: a factory test path) | [V] | TRM-RKNanoD-1.0 ch12.2, figure p. 261 (caption "Figure 1.2-1") |
| F.020301-4 | Macros per RAM: SYSRAM0 10, SYSRAM1 8, HIGHRAM0 4, HIGHRAM1 8, PMU-SRAM 2 = **32 macros**, 1 MiB, **five AHB ports** | [D] from F.020301-2/3 | — |
| F.020301-5 | Contention is per RAM, not per 32 KiB block: one AHB port and one converter in front of all blocks of a RAM; different blocks of one RAM still collide | [V] [D] | TRM-RKNanoD-1.0 fig. p. 261 |
| F.020301-6 | TRM names per RAM: SYSRAM0 = "iram" / "IRAM for core 0", SYSRAM1 = "dram" / "DRAM for core 0", HIGHRAM0 = "hiram" / "IRAM for core 1", HIGHRAM1 = "hdram" / "DRAM for core 1"; soft resets SOFTRST0 bit 12 sysram0, bit 11 sysram1, SOFTRST2 bit 2 highram0, bit 1 highram1, PMU_SOFTRST_CON bit 0 PMU-SRAM; response-cycle bits GRF_INTER_CON0 12 / 13 / 14 / 15 / 6 (gates: [A2.03.03 Sub-block (32 KiB) clock gating](03-sub-block-gating.md); response cycle: [A2.03.02 SRAM response-cycle control](02-response-cycle-control.md)) | [V] | TRM-RKNanoD-1.0 ch3.7, ch4, ch12 |
| F.020301-7 | No parity, no ECC is described for any RAM; no error response for a data upset (home [A2.03.06 No ECC, no parity: silent corruption and what detects it](06-no-ecc-no-parity.md)) | [V] | TRM-RKNanoD-1.0 ch12 absence |
| F.020301-8 | No interrupts, no DMA requests, no registers of their own beyond the CRU gates/resets and GRF_INTER_CON0 bits | [V] | TRM-RKNanoD-1.0 ch12 |
| F.020301-9 | Own data RAM, core A: load 1.24 / 2.26 cycles, store 1.11 / 1.25 at 48 / 200 MHz (26 / 11 ns, 23 / 6 ns); byte load/store 1.24-1.25 / 1.12 (2.26 / 1.26); dependent chain 2.99 / 3.98; PMU-SRAM the same as SYSRAM0 | [M] | REC:T10 |
| F.020301-10 | Core A's code RAM (SYSRAM1) as data: load 1.87 / 3.48-3.52 (39 / 17 ns), store 2.25 / 2.75, dependent chain 4.12 / 5.90 | [M] | REC:T10 |
| F.020301-11 | Core B own HIGHRAM1 load 1.25 at 48 and 100 MHz, 2.25 at 200 MHz with the response cycle; the other core's RAM 7-15 cycles per access (home [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md)) | [M] | REC:T10 |
| F.020301-12 | "LDR any are pipelined when possible … one cycle is removed from the cost of the next instruction": N consecutive independent loads cost N + 1; "STR Rx,[Ry,#imm] is always one cycle" | [V] | ARM-DDI0337H §18.3 |
| F.020301-13 | Core B sees HIGHRAM0 also at 0x0000_0000-0x0001_FFFF (same cells); core B's reset reads SP and PC from its address 0 = HIGHRAM0's first two words | [V] | TRM-RKNanoD-1.0 fig. 2-1 · stock-V1.7.8 |
| F.020301-14 | Reserved gaps below the RAMs: 0x0108_0000-0x02FF_FFFF (core A; 0x0200_0000 faults [M REC:T31/T32]); 0x0002_0000-0x00FF_FFFF (core B; untested); above 0x030A_0000 reserved. The range between HIGHRAM1's end (0x0105_FFFF) and the gap is not unaccounted: 0x0106_0000 is HIFIACC and 0x0107_0000 DMAC2, 64 KiB each (A2.00.02 F.020002-5) | [V] [M] | TRM-RKNanoD-1.0 fig. 2-1 · REC:T31 · REC:T32 |
| F.020301-15 | The IDB loader occupies 0x0304_A000-0x0304_FFFF (its code copy, VTOR 0x0304_A000) and 0x0308_8000-0x0308_FFFF (variables from 0x0308_8000, stack top 0x0309_0000) while it loads the image; loaded sections must avoid them (NOLOAD use after entry is allowed) | [V] | stock-V1.7.8 · NOTES:loader |
| F.020301-16 | Total core-A RAM 640 KiB (SYSRAM0 + SYSRAM1 + PMU-SRAM); HIGHRAM adds 384 KiB only while PD_HIGH is on, shared with core B's work | [V] | TRM-RKNanoD-1.0 ch12.1 |
| F.020301-17 | Stock layout: code in SYSRAM1, data/stack in SYSRAM0 (main stack 0x0300_0000-0x0300_3FFF); overlay code windows run past the end of SYSRAM1 into PMU-SRAM; core-B code at 0x0100_0000, data at 0x0102_0000 | [V] | stock-V1.7.8 |
| F.020301-18 | Power-on contents undefined (random from cell mismatch); never relied on (physics [A1.02.05 SRAM power-up state and data remanence](../../physics/02-memory-physics/05-sram-power-up-state-and-remanence.md)) | [S] | — |



## 3. Derivation
**D1. Why "1.25" in the own RAM.** A zero-wait AHB slave plus the M3's load pipelining (F.020301-12): the loop of 8 loads costs
9-10 cycles → 1.12-1.25 per load; measured 1.24. Stores: 1.11 measured. A dependent chain cannot pipeline (the next address is the loaded
value): 2 + 1 = 3; 2.99 measured. At 200 MHz the NONSEQ rule adds one cycle per load and none per store ([A2.03.02 SRAM response-cycle control](02-response-cycle-control.md)).

**D2. Why +0.63 / +1.22 in the code RAM.** One port, two buses: every data access competes with instruction fetches; 5 fetch
slots per 8 loads predicts +0.63 (48 MHz), +1.25 (200 MHz); measured +0.63 / +1.22 ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) F.020203-3). Code placed in the data RAM pays
the same the other way round: an app whose code runs from SYSRAM0 makes every access to its stack, heap, the kernel's data and the frame
buffer collide with its own fetches (C-4).

**D3. Why 7-15 cycles in the other core's RAM (7.8-9.4 at 48 MHz, 11.8-14.5 at 200 MHz for core A; T10 rows in A2.02.04).** Two-flop synchronisers in each direction across the async bridge plus the far RAM's
access; the bridge is taken as not posting writes [D, weak: the store/load gap at 100/200 MHz argues against it] ([A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md)).

**D4. Why one port per RAM forces bank roles (home of the rule C2.00.02 Bank roles (BM-1)).** From F.020301-5 and D2: hot code and hot data of one
core separate only by RAM. Roles: core A code SYSRAM1, data SYSRAM0 and PMU-SRAM; core B code HIGHRAM0, data HIGHRAM1. The four placement
properties (who accesses how often, access pattern, lifetime, failure consequence) and the full placement table live in C2.01.01 The placement table: every region's bank, role and owner.

**D5. Bytes in one word from two masters.** The RAM writes only the enabled byte lanes (F.020301-1), so two masters
writing different bytes of one word never corrupt each other — **if** the converter really writes sub-words natively. If it implemented a byte
write as read-modify-write of the word, a neighbour byte written by the other core between its read and write would be lost (one of the
"what breaks SC-DMB" items). One writer per whole aligned word is the rule either way (R.020301-2); T.02.134-W measures it.

**D6. Stack against the reserved gap below a RAM (BM-12).** MSP at the bottom of SYSRAM0 grows down into 0x02FF_FFFC, a reserved gap:
an overflow faults instead of corrupting silently (core A, [M REC:T31] at 0x0200_0000; the words right below the RAM: T.02.012-D). For core B,
0x0000_0000-0x0001_FFFF aliases HIGHRAM0 and 0x0002_0000-0x00FF_FFFF is reserved: a dispatcher image that starts with only the two boot words,
followed by core B's main stack growing down toward 0x0100_0008, would overflow into 0x00FF_FFFC and fault (BusFault on the push, STKERR during
exception entry). Cost: the first ~4 KiB of HIGHRAM0 become stack instead of code, and the core-A loader rewrites the boot words before every
core-B start. That is C-6 position (a); the working position is (b).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020301-1 | Each RAM has one port shared by instruction fetch and data: hot code and hot data of one core in the same RAM collide on every data access (+0.63 cycles at 48 MHz, +1.22 at 200 MHz). Only separate RAMs separate them, which forces bank roles (core A code SYSRAM1, data SYSRAM0/PMU-SRAM; core B code HIGHRAM0, data HIGHRAM1) | D2, D4 | RAM: placement only, 0 extra · code 0 · cycles 0 when followed (the cost of breaking it is the collision) · battery 0 [D] | +0.63/+1.22 cycles per data access; up to ~1/3 slower load-heavy code | SETTLED (forced by F.020301-5, D2); the placement WORKING (C-4) | C2.00.02 Bank roles (BM-1); C2.01.01 The placement table: every region's bank, role and owner |
| R.020301-2 | Whether the AHB2SRAM converter writes bytes natively is [U] (T.02.134-W); if it does a read-modify-write, two masters writing different bytes of one word lose updates. A shared variable is safe either way only if it is naturally aligned, at most a word, with one writer per whole word | D5 | RAM: padding to a word per shared byte (≤ 3 B each) · code 0 · cycles 0 · battery 0 [D] | lost updates if the converter does RMW | SETTLED (forced by D5 until T.02.134-W) | C3.07.04 P1: the single-writer word (publish / observe); C12.01.05 Cross-core single writer, the exclusives ban, and the bus-master write-set table (B8) |
| R.020301-3 | The word below SYSRAM0 lies in a reserved gap (0x0200_0000 faults; 0x02FF_FFFC itself untested, T.02.012-D): only a main stack placed at the bottom of SYSRAM0 turns an overflow into a fault instead of a silent overwrite | D6 | RAM 0 (placement) · code 0 · cycles 0 · battery 0 [D] | silent overwrite below | SETTLED (forced by F.020301-14; the gap word [U] until T.02.012-D) | C2.04.01 The main stack (MSP) on core A |
| R.020301-4 | The loader overwrites itself if a loaded section covers its footprint (0x0304_A000-0x0304_FFFF, 0x0308_8000-0x0308_FFFF; it has no check), and a DMA transfer running off the end of PMU-SRAM hits a gap and errors: an image boots and its DMA completes only if loaded sections avoid the footprint and every DMA buffer lies inside one RAM | F.020301-15; E.020301-2 | RAM: 52 KiB not loadable (NOLOAD use after entry free) · code 0 · cycles 0 · battery 0 (a builder check) [D] | loader crashes mid-boot; DMA error at a RAM end | SETTLED (forced by F.020301-15, E.020301-2) | C13.02.03 Placement contracts; C2.05.03 Memory for DMA descriptors (linked-list items) |
| R.020301-5 | The linker cannot see the one-port collision: a hot object placed in the wrong RAM slows silently (D2). The cost is visible only if the layout is checked against the bank roles at build time, with the cycle cost per access reported | D2 | RAM 0 · code 0 on the device · cycles 0 · battery 0 (a builder report) [D] | silent slow-down | SETTLED (forced by D2); the report WORKING | C13.02.01 Only the bank matters, not the order; C13.02.06 The builder's hot/cold split |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020301-1 | Core A and core B in the same RAM | serialised on one port; ~1-2 cycles per collision → placement rule | T.02.100-W ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md)) |
| E.020301-2 | A DMA transfer crossing a RAM boundary (SYSRAM0 → SYSRAM1 at 0x0305_0000) | legal (ports change mid-transfer); crossing the end of PMU-SRAM (0x030A_0000) hits a gap → DMA error → builder check | — |
| E.020301-3 | Unaligned access spanning two RAMs (e.g. 0x0304_FFFE) | two transfers to two ports: works, slower, not atomic | — |
| E.020301-4 | Code/data growth past a RAM boundary | the linker may place hot code into the data RAM silently → builder checks | — |
| E.020301-5 | Loader footprint overwritten by image load | loader crashes mid-boot (no check) | — |
| E.020301-6 | Core B's pointer at 0x0000_xxxx given to core A or DMA | translate to 0x0100_xxxx first | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020301-1 | Code in SYSRAM1, data/stack in SYSRAM0; core B code HIGHRAM0, data HIGHRAM1 (hot code of any owner into SYSRAM1, cold code out, by a builder hot/cold split) | cycles: fetch and data in parallel: removes +0.63/+1.2 cycles per data access | RAM: ≈ 90 KiB of SYSRAM1 would be needed for the app's hot code, while SYSRAM1 already holds ≈ 200 KiB of the image's code at munix@8e4d7b4 (code ledger ledger-8e4d7b4: 204,722 B, of which kernel services + drivers + kernel 124,348 B, firmware 63,869 B, shared SDK/toolkit 6,865 B, compiler library 8,362 B, start-up 1,278 B); cold code moves to SYSRAM0 (C13.02.06 The builder's hot/cold split); how SYSRAM1 is split between kernel code, the loaded-code area and firmware code is C-70 (open), decided by one layout table · code 0 · battery 0 | [D] from [M] | builder hot/cold split; the C-70 border | pending in C2.01.01 The placement table: every region's bank, role and owner (C-70 border) and C13.02.06 The builder's hot/cold split |
| O.020301-2 | Constant tables read in inner loops (CRC tables, window functions, glyph metrics) copied at boot to SYSRAM0 or PMU-SRAM rather than read from SYSRAM1 | cycles: +0.6-1.2 saved per table read | RAM: the copy (e.g. 1 KiB for a CRC-32 table) · code ≈ 16 B (copy loop) · cycles once at boot · battery 0 | [D] | — | pending in C2.01.06 Literal pools and read-only data |
| O.020301-3 | Keep the response cycle off at ≤ 150 MHz | cycles: one wait state saved per NONSEQ read: ~45 % fewer cycles per load at the top of the no-response range (1.24 vs 2.27) | RAM 0 · code 0 · cycles 0; price: the clock ceiling (C-3, [A2.03.02 SRAM response-cycle control](02-response-cycle-control.md)) | [D] from [M] | T.02.066-W | adopted by C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back (T-144) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020301-1 | any RAM word | over-clock without response cycle ([A2.03.02 SRAM response-cycle control](02-response-cycle-control.md)), soft errors ([A2.03.06 No ECC, no parity: silent corruption and what detects it](06-no-ecc-no-parity.md)), DMA or wild stores (no MPU), remap misuse ([A2.03.04 Boot ROM and the remap bit](04-boot-rom-and-remap.md)) | only software checksums | reload code from storage (images on flash), discard volatile state | bank roles + guards + checksums on long-lived state |
| C.020301-2 | a byte written by the other master | sub-word write implemented as RMW in the converter (if T.02.134-W refutes) | none | — | one writer per whole word (R.020301-2) |

## 8. Protection and security
Every RAM is reachable by both cores and by every bus master (DMAC1/2, SFC, EBC; the USB core is slave-only): there is no SRAM firewall
[V TRM absence; S MUNIX's app-security study] **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. The RAMs' only hardware "protection" is what the map around them gives: reserved gaps below SYSRAM0 (and, for core
B, below 0x0100_0000) fault, and stores to the boot ROM vanish. Confidentiality of RAM against code on either core is impossible ([A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md) § 8).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Both cores 10^6 × store their own byte of one SYSRAM0 word (A byte 0, B byte 1), check own byte after each | T.02.134-W (also T.01.209-D) | 0 lost | any loss → sub-word writes are RMW in the converter: R.020301-2 mandatory everywhere (it already is) | D5 |
| D1: core A times loads from SYSRAM0 while core B reads a *different* 32 KiB block of SYSRAM0 | T.02.100-W ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md)) | 1.24 → 1.3-1.5 cycles at 48 MHz | no change → blocks are separate ports | F.020301-5 |
| F1-T14: do the words right below the RAMs fault? | T.02.012-D ([A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md)) | BusFault on both cores | a value returned → no free stack guard; DWT instead | D6, C-6 |



## 10. Cross-links
- Up: [A1.02.01 SRAM cell and array](../../physics/02-memory-physics/01-sram-cell-and-array.md) (SRAM cell and array), [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../../physics/02-memory-physics/03-single-port-arbitration.md) (single-port arbitration), [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md), [A2.00.03 Address map, core B](../00-overview/03-address-map-core-b.md) (address maps), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains).
- Down: C2.00.01 Memory facts, applied (memory facts), C2.00.02 Bank roles (BM-1) (bank roles), C2.00.03 Code and data separation on core A (C-4) (code and data separation), C2.01.01 The placement table: every region's bank, role and owner (placement table), C2.04.01 The main stack (MSP) on core A (main stack), C2.04.03 Core B's stacks (core-B stack).
- Sideways: [A2.03.02 SRAM response-cycle control](02-response-cycle-control.md) (response cycle), [A2.03.03 Sub-block (32 KiB) clock gating](03-sub-block-gating.md) (gating), [A2.03.05 PMU-SRAM: the RAM that survives resets](05-pmu-sram.md) (PMU-SRAM), [A2.03.06 No ECC, no parity: silent corruption and what detects it](06-no-ecc-no-parity.md) (no ECC), [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) (crossing), R1.01.04 C-4 Code and data in the same RAM (C-4), R1.01.06 C-6 Core B's main stack: HIGHRAM0 bottom or HIGHRAM1 (C-6).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T10, ARM-DDI0337H, stock-V1.7.8, REC:T31, REC:T32, munix@8e4d7b4, MUNIX's app-security study.
