# A2.03.03 Sub-block (32 KiB) clock gating

> A2.03.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which parts of each RAM can have their clock switched off, what happens to the contents and to an access while gated, and when may the
kernel gate? **Answer:** each 32 KiB macro has its own clock gate in CRU_CLKGATE3-7 (HIGHRAM1 8 gates, HIGHRAM0 4, PMU-SRAM 2, SYSRAM1 8, **SYSRAM0
only 8 gates for 10 macros**, plus one interface gate per RAM); there is no per-macro power switch. Gating stops the macro's clock edges only: the
cells keep their data (measured on HIGHRAM over 1 ms). What an access to a gated macro does is **unknown**: the possible stall (open, REC:M3) was with PD_HIGH
on and its domain clock (`hclk_cal_core`) gated, not a bank gate, while two later runs found an unpowered domain and a gated APB block answering silently (PD_HIGH off: reads 0;
an APB block with pclk gated: old value, store lost). A gated bank is a powered RAM with its clock stopped, nearer to the open case than to the two silent ones, so neither outcome is the likelier; the silent one is the worse, so only banks the builder proves
unused may be gated. The SYSRAM0
gate map is contradictory in the TRM (table: 8 gates; fig. 3-4: 10 gates with SYSRAM0/1 names swapped; feature list: "64KB/bank") and needs a device
test. The energy gain is small and unmeasured (≤ 15 mW worst for all macros, likely 1-3 mW). Stock never gates SYSRAM or PMU-SRAM banks and gates all
HIGHRAM banks whenever core B is off. Status: gates exist **SETTLED** [V TRM ch3.7, ch12.1]; contents kept **[M]** (HIGHRAM); SYSRAM0 map and gated-access
behaviour **[U]** (T.02.130-W, T.02.131-W); gain **[U]** (T.01.107-B).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020303-1 | "ALL the SRAMs consist of several 8192X32(32KB) sub blocks and the clock of each 32KB block can be disabled to save power when the corresponding address area is not used. CRU_CLK3~7_CON contains the fields for embedded SRAM clock gating." | [V] | TRM-RKNanoD-1.0 ch12.1 |
| F.020303-2 | Gate ids (register table; id = register × 16 + bit; 1 = clock off): HIGHRAM1 `hdram0-7` CLKGATE3 bits 0-7 (0x30-0x37), interface bit 8 (0x38); HIGHRAM0 `hiram0-3` CLKGATE4 bits 0-3 (0x40-0x43), interface bit 8 (0x48); PMU-SRAM interface CLKGATE5 bit 6 (0x56), `pmu_ram0/1` bits 7/8 (0x57/0x58); SYSRAM1 `dram0-7` CLKGATE6 bits 0-7 (0x60-0x67), interface bit 8 (0x68); SYSRAM0 `iram0-7` CLKGATE7 bits 0-7 (0x70-0x77), interface bit 8 (0x78); boot ROM `hclk_bootrom` CLKGATE7 bit 9 (0x79) (register home [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md)) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020303-3 | **SYSRAM0: 8 gate bits for 10 macros** (320 KiB = ten 32 KiB blocks); bits 8-9 of CLKGATE7 are the interface and boot ROM in the table | [V] | TRM-RKNanoD-1.0 ch3.7 table vs table 12-1 |
| F.020303-4 | Fig. 3-4 names G6_x "hclk_sysram0_x" and G7_x "hclk_sysram1_0..9" (10 gates), i.e. the SYSRAM0/1 names swapped against the table and ten gates drawn; it also swaps HIGHRAM0/1 against the table. The table agrees with the sizes, so the table is used | [V] | TRM-RKNanoD-1.0 fig. 3-4 p. 23 vs ch3.7 |
| F.020303-5 | The ch1.1 feature list says "64KB/bank clock gating": a third version | [V] | TRM-RKNanoD-1.0 ch1.1 |
| F.020303-6 | Clocks only, no per-bank power switch; only PD_HIGH (as a whole) can be powered off | [V] | TRM-RKNanoD-1.0 ch3.7, ch12.1, ch5 |
| F.020303-7 | Gated HIGHRAM keeps its contents: all 12 banks intact after 1 ms gated; PD_HIGH powered off loses all 12 banks after 10 ms | [M] | REC:M3 |
| F.020303-8 | A HIGHRAM store with `hclk_cal_core` (the PD_HIGH bus/core clock) gated never completed; watchdog reset (REC:M3 run 2, PD_HIGH on; T35 did not test this case: a possible stall, open). With PD_HIGH off (also its clock off) HIGHRAM reads returned 0 and stores were lost, no fault (REC:T35, one run); an APB store with pclk gated was lost and the read gave the old value (REC:T22, one run). An access to a gated **bank** (bank gate only) has not been tried on any RAM | [M] [U] | REC:M3 run 2 · REC:T35 2027-01-01 · REC:T22 2027-01-01 |
| F.020303-9 | Stock gates: all SYSRAM and PMU-SRAM banks on at boot (CLKGATE5 bits 7/8, CLKGATE6/7 bits 0-8 left on); all HIGHRAM banks off until core B starts and whenever core B is off (boot G3 = 0x3FF, G4 = 0x1FFF) | [V] | stock-V1.7.8 |
| F.020303-10 | MUNIX gates no SYSRAM or PMU-SRAM bank; HIGHRAM bank gates follow core-B power (the core-B power-up ungates all HIGHRAM bank gates, the power-down gates them) | [V] | munix@8e4d7b4:soc/rknanod/coreb/coreb.c (rk_coreb_gate_ram) |
| F.020303-11 | Energy of a clocked but unaccessed macro: depends on whether the compiled macro gates internally on chip-enable (then only the clock-pin load remains) [U]; bound 0.01-0.5 mW per macro at a 200 MHz bus clock [U, wide]; all ≤ 15 mW worst, likely 1-3 mW [D/U] | [U] [D] | — |
| F.020303-12 | Gating the iram block that holds the vector table: the next exception fetches its vector from a gated bank: core A may hang or fetch garbage before the handler (which one is open) | [D] [U] | — |



## 3. Derivation
**D1. Why gating keeps the data (physics [A1.02.01 SRAM cell and array](../../physics/02-memory-physics/01-sram-cell-and-array.md), [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../../physics/01-cmos-and-logic/05-power-gating-and-retention.md)).** Clock gating stops the edges that drive the decoder, precharge and
sense amplifiers; the cells' supply is untouched, and a 6T cell holds its bit as long as VDD exceeds its data-retention voltage, without refresh. So the
contents survive any gating time (1 ms measured; longer times safe [D]). Gating saves the dynamic power of the macro's internal clock network; it does
not cut leakage, which needs the supply off (only PD_HIGH).

**D2. Why an access to a gated bank must be treated as a hang.** The macro's converter still sits on the live AHB port (the interface gate is separate,
F.020303-2). With the macro clock off, the read data never arrives: either the converter waits for it (HREADY low for ever → stall, [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md)), or it
returns whatever is on the stopped output (zeros or stale data) [U]. The two nearest measured cases were silent (REC:T35: an unpowered domain reads 0;
REC:T22: a gated APB block returns the old value), the possible stall, open, is the domain-clock case with the power on (REC:M3 run 2). A gated bank is a powered RAM with its clock stopped, nearer to that open case than to the two silent ones, so
neither outcome is the likelier; the silent one is the worse, because nothing signals it. Neither is acceptable; the only safe policy is never to access a gated bank, proven at build
time and guarded at run time (T.02.131-W tells which failure it is); an ungated bank is proven live only by reading back a known value.

**D3. The SYSRAM0 map (F.020303-3/4/5).** Eight gates cannot cover ten 32 KiB blocks one-to-one. Possibilities: two gates each cover two blocks; blocks
8-9 cannot be gated; or the blocks are not 32 KiB (each gate covers 40 KiB). Until T.02.130-W, **no SYSRAM0 bank is gated** — and the bank holding the
MSP and the vector table (if ever placed in SYSRAM0) is in a never-gate set anyway.

**D4. When gating pays.** The builder sees every byte: it can emit a static mask of banks that hold no
linked section, no allocator arena and no DMA buffer. A memory manager that gives memory back can ungate a bank before handing out its first byte and
gate it when its last byte returns; placement should pack live data into as few 32 KiB banks as possible (secondary to bandwidth placement), and align
rarely live activities (USB, library build, boot, browser) to whole sub-blocks. Gain bounded by T.01.107-B: if a gated bank saves < 50 µW,
keep only the static mask. Stock's policy (HIGHRAM banks off with core B) captures most of it with zero risk.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020303-1 | An access to a gated macro either stalls or returns zeros / stale data silently (D2; neither is the likelier): a macro may be gated only while it holds no linked section, no allocator arena and no DMA buffer, and must be ungated (with `DSB`) before its first byte is used | D2, D4 | RAM ≈ 1 bit per macro (32 macros: 4 B) · code ≈ 20-40 B (mask + gate/ungate) · cycles ≈ 2 pclk per gate write per transition · battery: saves the macro's clock power (≤ 0.5 mW each, likely far less) [D] | a hang (or silent garbage) on the first access | SETTLED (forced by D2); the gating policy WORKING | C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated; [B5.01.11 RAM macro clock gate (door operation 11)](../../startup/07-door-operations/11-ram-gate.md); C4.02.07 Gate masks |
| R.020303-2 | A gated bank holding the vector table, the MSP, the crash record or a live DMA buffer breaks the next exception, the stack, the record or the transfer at once: those banks can never be gated, and a gate change is safe only after the DMA ownership of the bank is checked | F.020303-12; D2 | RAM 0 · code ≈ 8-16 B (never-gate mask check) · cycles ≈ 3 per gate request · battery: those banks stay clocked [D] | core A may hang or fetch garbage before its handler; DMA may stall or stream garbage | SETTLED (forced by F.020303-12, D2) | C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated; C2.02.04 The activity gate (designed, then dropped for now) |
| R.020303-3 | The TRM gives three contradictory SYSRAM0 gate maps (8 gates for 10 macros; 10 gates with names swapped; "64KB/bank"): a SYSRAM0 gate cannot be used safely until T.02.130-W settles which blocks each gate covers | D3 | RAM 0 · code 0 · cycles 0 · battery: forgoes SYSRAM0 bank gating (≤ 1-3 mW for all RAMs, likely less) [D] | gating the wrong blocks | SETTLED (forced by F.020303-3..-5, until T.02.130-W) | C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated |
| R.020303-4 | Gating keeps HIGHRAM's contents (1 ms measured; physics: any time), power-off loses all of it within 10 ms: gating HIGHRAM banks with core B off costs nothing to undo, while a PD_HIGH power-off is worth it only when nothing in HIGHRAM is needed again (reload far above the 5 µs switch) | F.020303-7 | RAM 0 · code 0 · cycles: ungating ≈ 2 pclk per gate word; a reload after power-off ≈ 6.4-8.2 ms for 128 KiB by DMA at 48 MHz (A2.05.02) · battery [D] | reload cost far above the 5 µs switch | SETTLED (forced by F.020303-7); the decision WORKING in C4.02.08 | C4.02.08 PD_HIGH policy; [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020303-1 | Access to a gated 32 KiB bank | unknown (a stall, as the powered, clock-gated case of REC:M3 may; or silent zeros / stale data, as REC:T35, REC:T22 saw for their cases) → builder-proven unused banks only | T.02.131-W |
| E.020303-2 | DMA into a gated bank | DMA stalls and holds its master, or moves garbage silently → memory manager checks before gating | — |
| E.020303-3 | Gating the interface gate (0x38/0x48/0x56/0x68/0x78) of a RAM in use | the whole RAM unreachable (hang or silent garbage) → never outside the PD_HIGH sequence (HIGHRAM) or at all (SYSRAM, PMU-SRAM) | — |
| E.020303-4 | Bank ungated and immediately accessed | ordering: the CRU store must have completed (`DSB`) before the first access | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020303-1 | Gate unused 32 KiB banks statically from the link map; gate HIGHRAM banks whose codec slot is empty | battery only (≤ 15 mW worst for all, likely 1-3 mW); no speed effect | RAM 4 B (mask) · code ≈ 20-40 B · cycles once per transition · risk: SYSRAM0 map unknown (T.02.130-W); a mistaken access may hang or read garbage: the builder must prove the bank unused | [V] gates exist; [M] contents kept (HIGHRAM); gain [U] | T.02.130-W, T.02.131-W, T.01.107-B | pending in C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated |
| O.020303-2 | Pack live data into as few banks as possible so whole banks can be gated | battery: more gateable banks | RAM 0 · code 0 · cycles 0; price: a secondary placement constraint | [D] | O.020303-1 pays (> 50 µW per bank) | pending in C2.01.07 Aligning rarely live regions to 32 KiB sub-blocks |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020303-1 | progress (hang) or read data (silent zeros / stale data, the worse case) | a master accesses a gated bank | watchdog and step mark for a hang; none for garbage (read-back of a known value only) | reboot | builder-proven unused banks only (R.020303-1); guard in the memory manager |
| C.020303-2 | running code's RAM controller | SYSRAM reset (SOFTRST0 11/12) or PMU-SRAM reset (PMU_SOFTRST_CON 0) asserted by a stray write (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | watchdog | watchdog reset | never written; CRU owner refuses them |

## 8. Protection and security
A stray or hostile store to CLKGATE3-7 can gate the bank holding running code, the stack or the vector table: an immediate hang (denial of service) or,
if gated reads return garbage (T.02.131-W refuting case), silent wrong execution (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Only the kernel's CRU owner forms these writes ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)); an idle
audit of the gate registers against their shadow detects strays. No data is exposed by gating (contents stay inside).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| CR2 / SR1 / B2: from code in SYSRAM1, gate `iram0..7` one at a time, probe each 32 KiB of SYSRAM0 for a stall (WDT armed, step mark), then ungate and check the contents | T.02.130-W (also T.01.110-W, T.01.208-W, T.11.052-W) | contents intact after ungating; one or two gates cover two blocks (or blocks 8-9 ungateable) | any changed word (gating loses data); each gate covers exactly one 40 KiB range (blocks are not 32 KiB) | D3, R.020303-3 |
| F1-T15 (with B2; may hang until the 8 s hold): gate one SYSRAM0 bank holding a test pattern, read it with the watchdog running and a step mark | T.02.131-W | zeros or stale data without a fault (as the unpowered and gated cases of REC:T35 / REC:T22) | a stall → watchdog reset (as HIGHRAM in REC:M3 run 2) | D2, E.020303-1 |
| T-E5: value of bank gates (current) | T.01.107-B ([A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../../physics/01-cmos-and-logic/05-power-gating-and-retention.md)) | 0-1.5 mA for all banks | < 0.05 mA → drop dynamic gating, keep the static mask | O.020303-1 |



## 10. Cross-links
- Up: [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../../physics/01-cmos-and-logic/05-power-gating-and-retention.md) (power gating and retention), [A2.03.01 The five RAMs and their ports](01-five-rams-and-ports.md) (the five RAMs), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (gate ids), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) (hang on a gated target).
- Down: C2.01.07 Aligning rarely live regions to 32 KiB sub-blocks (sub-block alignment), C4.02.07 Gate masks (gate masks), C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag (core-B power), C2.03.01 The planner's algorithm (planner).
- Sideways: [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md) (CRU guard and owner), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH switching), C1.01.21 Unused blocks: the keep-off policy and the reasons (unused blocks).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3, stock-V1.7.8, munix@8e4d7b4, REC:T35, REC:T22.
