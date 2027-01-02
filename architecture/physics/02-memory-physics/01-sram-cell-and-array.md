# A1.02.01 SRAM cell and array

> A1.02.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What physically stores a bit in the RKNanoD's 1 MiB of RAM, and what does that force on software?
**Answer.** Each of the five RAMs is a set of SMIC55 single-port macros (8192 × 32 bit = 32 KiB) behind **one** AHB port; the
cell is, by textbook, a 6T cell. A read is a round trip that waits for a weak cell to discharge a bit line; a write is a one-way
trip that ends at the cell, so reads, not writes, limit the clock (law in A1.02.02), and two masters on one RAM take turns
(A1.02.03). Gating a macro's clock keeps its data but an access to it stalls until the watchdog; cutting PD_HIGH loses HIGHRAM.
There is no parity and no ECC: timing violations and particle upsets are silent; power-on content is undefined.
**Status:** WORKING (primary and measured facts; textbook cell figures [S]); the SYSRAM0 gate map and the byte-write mechanism
are open (T.01.110-W, T.02.134-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010201-1 | Five embedded SRAMs: SYSRAM0 0x03000000-0x0304FFFF (320 KiB, PD_LOGIC), SYSRAM1 0x03050000-0x0308FFFF (256 KiB, PD_LOGIC), HIGHRAM0 0x01000000-0x0101FFFF (128 KiB, PD_HIGH), HIGHRAM1 0x01020000-0x0105FFFF (256 KiB, PD_HIGH), PMU-SRAM 0x03090000-0x0309FFFF (64 KiB, PD_PMU); boot ROM 16 KiB at 0 (remap 0) (home: A2.03.01 five RAMs and ports) | [V] | RKNanoD TRM V1.0 § 12.1 table 12-1 p. 261; fig 2-1 |
| F.010201-2 | Each RAM = n × `SPRA8192X32` "SMIC55 single port SRAM instance with 8192 depth and 32 bits width" behind **one** `AHB2SRAM` converter, with an MBIST block beside it. The macro is SMIC55; that the logic uses the same node is [D], not stated | [V] + [D] | RKNanoD TRM V1.0 § 12.2 (figure printed "1.2-1") p. 261 |
| F.010201-3 | Hence 10 + 8 + 4 + 8 + 2 = **32 macros** = 1 MiB and **five AHB ports**, one per RAM | [D] | § 3.3 |
| F.010201-4 | "Byte/HALF WORD/WORD transactions are also supported" | [V] | RKNanoD TRM V1.0 § 12.1 p. 261 |
| F.010201-5 | "The clock of each 32KB block can be disabled" (fields in CRU_CLKGATE3-7); there is no per-macro power switch | [V] + [V absence] | RKNanoD TRM V1.0 § 12.1, § 3.7 |
| F.010201-6 | Gate ids: SYSRAM0 ("iram") iram0-7 = 0x70-0x77 (**8 gates for 10 macros**), interface gate 0x78; SYSRAM1 ("dram") dram0-7 = 0x60-0x67, interface 0x68; HIGHRAM0 ("hiram") hiram0-3 = 0x40-0x43, interface 0x48; HIGHRAM1 ("hdram") hdram0-7 = 0x30-0x37, interface 0x38; PMU-SRAM pmu_ram0/1 = 0x57, 0x58, interface 0x56; boot ROM hclk_bootrom 0x79 (home: A2.03.03 sub-block gating) | [V] | RKNanoD TRM V1.0 § 3.7 CRU_CLKGATE3-7 field tables |
| F.010201-7 | Resets: SOFTRST0 bit 12 sysram0, bit 11 sysram1, bit 10 bootrom; SOFTRST2 bit 2 highram0, bit 1 highram1; PMU_SOFTRST_CON bit 0 PMU-SRAM | [V] | RKNanoD TRM V1.0 § 3.7, ch5 |
| F.010201-8 | No parity, no ECC, no error response for a data upset is described for any RAM; the TRM mentions parity only for the UARTs (home: A2.03.06 no ECC, no parity) | [V absence] | RKNanoD TRM V1.0 ch12; full-text search of the TRM |
| F.010201-9 | MBIST has no software-visible registers (a factory test path) | [V absence] | RKNanoD TRM V1.0 § 12.2 figure only |
| F.010201-10 | A clock-gated HIGHRAM bank kept its contents over 1 ms; PD_HIGH powered off for 10 ms lost all 12 HIGHRAM macros | [M REC:M3] | REC:M3 2026-11-25 run 1, one unit, room temperature |
| F.010201-11 | A HIGHRAM store with `hclk_cal_core` gated never completed; only the watchdog reset the chip | [M REC:M3] | REC:M3 2026-11-25 run 2, one unit, room temperature |
| F.010201-12 | PMU-SRAM survives the watchdog reset; it is lost at power-off (battery removal, the external ~8 s Power-hold cut) | [M REC:M2, REC:M5b] | REC:M2 2026-11-25; REC:M5b 2026-11-29; one unit, room temperature |
| F.010201-13 | PMU-SRAM keeps its contents with VD_LOGIC off (PD_PMU stays powered) but is reachable only after VD_LOGIC returns, since every bus master is in PD_LOGIC or PD_HIGH | [V] + [D] | RKNanoD TRM V1.0 table 5-1, table 12-1 |
| F.010201-14 | The PD_HIGH bus clock (`hclk_high_pre`) derives from core B's clock `fclk_cal_core`; the PD_LOGIC SRAM clocks follow core A's hclk | [V] + [M REC:T10] | RKNanoD TRM V1.0 fig 3-2..3-4 p. 23; REC:T10 2026-12-21/22 (SYSRAM costs scale with core A's clock, 48 and 200 MHz, one unit) |
| F.010201-15 | stock V1.7.8 leaves every SYSRAM and PMU-SRAM macro clock on and every HIGHRAM macro gated until core B starts; it holds the boot ROM in reset after boot (clock left on) | [S] | our analysis of the stock image (CRU writes); reset values RKNanoD TRM V1.0 § 3.7 |
| F.010201-16 | 6T cell: two cross-coupled inverters hold (Q, Q̄); two access transistors connect them to the bit-line pair when the word line is high | [S] | Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 12; Weste & Harris, *CMOS VLSI Design* 4th ed. ch. 12 |
| F.010201-17 | Textbook 55-65 nm values: bit-line capacitance C_BL ≈ 100-200 fF, cell read current I_cell ≈ 20-50 µA, sense threshold ΔV ≈ 50-150 mV, 32 KiB macro clock-to-data t_CQ ≈ 1.5-3 ns at nominal voltage, longer at the slow corner. The SMIC macro datasheet is not available | [S] order of magnitude | same textbooks |
| F.010201-18 | A 6T cell holds its bit as long as VDD exceeds its data-retention voltage (well below the operating minimum) and nothing writes it; no refresh; the clock is irrelevant to retention | [S] | Rabaey ch. 12 |
| F.010201-19 | Core supply VDD_LOGIC 1.2 V typ (1.08-1.32 V recommended, 1.32 V absolute maximum), set by a board regulator; 1.08 / 1.2 / 1.32 are the range's min / typ / max, not settings (home: A2.00.04 power domains) | [V prelim] | RKNanoD DS V1.8 t3-1, t3-2 (electrical tables preliminary, t3-2 note ①) |
| F.010201-20 | Power-on contents are undefined (set by cell mismatch and noise) | [S] | Holcomb, Burleson, Fu, IEEE Trans. Computers 58(9) 2009 (law in A1.02.05) |
| F.010201-21 | A single-port macro does one read or one write per cycle; the converter has one AHB port, so two masters on one RAM are served one after the other and the macros behind the port give no parallelism | [V macro type] + [D port] | RKNanoD TRM V1.0 § 12.2 ("single port", one AHB2SRAM) |
| F.010201-22 | TRM internal inconsistencies: 8 SYSRAM0 gates for 10 macros; feature list "64KB/bank clock-gate control" vs "each 32KB block" in § 12.1; fig 3-4 swaps the SYSRAM0/1 and HIGHRAM0/1 names against the register table. This document uses the register table and the 32 KiB macro | [V] | RKNanoD TRM V1.0 p. 12 (feature list), § 12.1, fig 3-4, § 3.7 |
| F.010201-23 | Every RAM is reachable by both cores and every bus master (DMAC1, DMAC2, SFC, EBC); the USB core is slave-only on this unit (GHWCFG2[4:3] = 0); no SRAM firewall | [V absence] + [M] | RKNanoD TRM V1.0 fig 2-1 (no firewall described); GHWCFG2 read on one unit |
| F.010201-24 | Measured load/store asymmetry: stores 1.11 → 1.25 cycles, loads 1.24 → 2.27 cycles between 48 MHz and 200 MHz with the response cycle | [M REC:T10] | REC:T10 R1-R3 2026-12-21/22/26 rows B1, B2; core A 48 MHz and 200 MHz + response; one unit, room temperature |

## 3. Derivation

### 3.1 A read is a round trip that waits for a weak cell; a write is a one-way trip

**Statement.** The critical path of an SRAM read is longer than that of a write, so a memory system that budgets one bus cycle for
both fails on reads first.
**Assumptions and their conditions.** (a) 6T cell as F.010201-16 [S]: holds for the SMIC55 macro only by textbook, its design is not
published. (b) Read with precharged bit lines and a sense amplifier [S]. (c) Write with full-swing drivers [S]. (d) The requester
samples read data at its next clock edge: the Cortex-M3 AHB inputs need "approximately 50 % of the clock period" of setup, a
synthesis budget the integrator meets, not a physical constant [V DDI 0337G § 12.13].
**Proof.** *Read:* both bit lines are precharged to VDD; the word line rises; the side storing 0 discharges its bit line through the
access and pull-down transistors in series. The cell must be weak relative to the access path because a strong discharge would
lift the 0 node far enough to flip the cell through the access transistor (the **read static-noise-margin** constraint), so the bit
line falls slowly. The sense amplifier may fire only when the differential reaches ΔV:

  t_bl = C_BL · ΔV / I_cell                                                          (3.1)

With F.010201-17: t_bl ≈ (100…200 fF · 50…150 mV) / (20…50 µA) ≈ 0.2-1.5 ns. Add address decode, word-line RC across the row, sense,
column mux, the read mux over 8-10 macros, the matrix and the requester's input setup: the 32 KiB macro alone has t_CQ ≈ 1.5-3 ns
[S]; the whole read path is a round trip requester → matrix → AHB2SRAM → macro → mux → matrix → requester.
*Write:* strong drivers force BL/BL̄ to full swing; the cell flips as soon as the word line rises (the **write margin** is the
opposite design constraint: the access transistor must overpower the pull-up). The macro latches address and data at the clock
edge and finishes inside its own cycle; nothing travels back. ∎
**What would break it.** A macro with a write-verify or a read-before-write (none is described); a converter that answers reads from
a buffer (none is described). The measured asymmetry (F.010201-24) agrees with the claim; the quantitative law is A1.02.02.

### 3.2 Read stability and write-ability pull against each other

**Statement.** The cell ratio that makes a read safe makes it slow; the one that makes a write fast makes a read unsafe.
**Sketch [S Rabaey ch. 12].** During a read the 0 node rises by the divider of access transistor and pull-down; the pull-down must
be stronger (cell ratio > 1) so the rise stays below the other inverter's trip point. During a write the access transistor must
pull the 1 node below the trip point against the pull-up (pull-up ratio < 1). The designer sizes for both margins at the worst
corner; the result is a cell whose read current is small, hence (3.1) is large. **Condition:** at low VDD (towards 1.08 V,
F.010201-19) and high temperature the current falls and t_bl grows: the read path is what shrinks the clock margin at the slow
corner (A1.01.08).

### 3.3 Macro and port count

**Statement.** The RAM has 32 macros and five ports, and software sees parallelism only between RAMs.
**Proof.** 320/32 + 256/32 + 128/32 + 256/32 + 64/32 = 10 + 8 + 4 + 8 + 2 = 32 macros of 32 KiB [D from F.010201-1, -2]. One AHB2SRAM
per RAM (F.010201-2) = five AHB slave ports. A single-port macro does one access per cycle and the converter has one AHB port
(F.010201-21), so even two macros of the same RAM cannot be accessed in the same cycle by two masters. ∎
**Condition.** Holds for the figure in TRM § 12.2; a converter with two ports would be a silicon fact the TRM does not show.
**Consequence.** Placement by RAM is the only way to get parallel access (cost law in A1.02.03; the placement choice is
C2.00.02 bank roles).

### 3.4 Clock gating keeps data; power gating loses it; an access to a gated macro stalls

**Statement.** (a) Gating a macro's clock keeps its contents indefinitely; (b) it saves the macro's dynamic clock power but not its
leakage; (c) an access to a gated macro does not complete; (d) PD_HIGH off loses HIGHRAM.
**Assumptions.** Retention needs VDD only (F.010201-18 [S]); clock gating stops edges, not the supply (F.010201-5 [V]); an AHB slave
extends a transfer by holding HREADY low and AHB-Lite has no timeout [V AMBA 3 AHB-Lite IHI 0033A; law in A1.04.01].
**Proof.** (a) Gating stops the edges that drive the decoder, precharge and sense amplifiers; the cells' supply is untouched, so by
F.010201-18 they keep their state (measured over 1 ms, F.010201-10). (b) Dynamic power is C·V²·f of the switched nodes; with no edges
the clock network inside the macro stops switching, but subthreshold and gate leakage flow while VDD is applied (A1.01.02); only
switching the domain off removes them, and among the RAM domains only PD_HIGH can be switched off [V TRM table 5-1]. (c) The
converter needs clock edges to complete a transfer; with none it never raises HREADY; the master's data phase never ends (measured:
F.010201-11, watchdog reset). (d) With VDD removed the cross-coupled pair loses both stable states; measured lost after 10 ms
(F.010201-10). ∎
**What would break it.** A gated SYSRAM macro that returns garbage instead of stalling (then the failure is silent, not a hang):
T.01.110-W. How short a PD_HIGH cut still keeps data (remanence) is A1.02.05's law and T.01.218-D.

### 3.5 Byte enables, and why sub-word sharing is still unproven

**Statement.** The RAM accepts byte and halfword writes (F.010201-4), but whether the converter implements them with the macro's
per-byte write enables or as a read-modify-write of the whole word is not documented.
**Consequence [D].** With byte write enables, two writers of two bytes of one word never interfere. With a read-modify-write in the
converter, a byte written by one master between the converter's read and write of the same word by another master is lost (the
sub-word case of A1.09.07, "what breaks SC-DMB"). Until T.02.134-W the forced part is: **one writer per aligned word across masters**;
the cross-core protocol that applies it is C3.07.04 single-writer word.

### 3.6 Power-on state

**Statement.** The content at power-on is a function of each cell's inverter mismatch and of thermal noise at the moment of power-up:
stable and device-specific for strongly mismatched cells, random for balanced ones; neither zero nor a pattern [S F.010201-20]. Full
treatment, conditions and the entropy use: A1.02.05.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010201-1 | No code depends on RAM content at power-on or after a power-domain cut; everything is written before its first read. Power-up content may be used only as a health-tested entropy input (A1.09.06, A1.02.05) | F.010201-10, -20; § 3.4 (d), § 3.6 | RAM 0 · code 0 (the C start-up zeroes `.bss`; stacks and buffers are written by their users) · cycles ≈ 1 store per word initialised (≈ 0.26 M cycles for 1 MiB at 1.0-1.25 cycles/store, [D] from F.010201-24) once per boot · battery 0 | undefined behaviour that differs per unit and per boot | WORKING (forced by F.010201-10 [M]; F.010201-20 [S]) |
| R.010201-2 | A macro's clock may be gated only while no master (either core, DMAC1, DMAC2, SFC, EBC) can address it; an access to a gated macro is a hang that only the watchdog ends | § 3.4 (c); F.010201-11, -23 | RAM 0 · code: a per-macro gate table and a check in the gate path, [U] until C2.01.07 is written · cycles: one table look-up per gate change · battery 0 | a hang ended only by the watchdog (REC:M3 run 2) | SETTLED (forced by F.010201-11 [M], F.010201-23) · the choice: C2.01.07 sub-block alignment (which macros, proven unused by the builder); register facts A2.03.03 |
| R.010201-3 | Nothing that must survive core B's stop or a PD_HIGH cut lives in HIGHRAM | F.010201-10 | RAM: state that must survive moves to PD_LOGIC/PD_PMU RAM, size set by C2.00.05 · code 0 · cycles 0 · battery 0 | the data is gone after ≥ 10 ms off | SETTLED (forced by F.010201-10 [M]) · the choice: C2.00.05 lifetimes vs survival |
| R.A10201-1 | Two accesses proceed in the same cycle only if they target different RAMs: a core's hot code and hot data in the same RAM collide on its one port | § 3.3; F.010201-21 | RAM 0 · code 0 · cycles 0 when placed apart; +0.63 / +1.22 cycles per data access when not (REC:T10 B3 at 48 / 200 MHz) · battery 0 | up to ~1/3 slower load-heavy code | SETTLED (forced by F.010201-2, -21; cost measured in A1.02.03) · the choice: C2.00.02 bank roles |
| R.A10201-2 | Across masters, a shared field is written by one writer per aligned word until byte writes are shown not to be read-modify-write | § 3.5 | RAM: padding to a word per field ≤ 3 B each · code 0 · cycles 0 · battery 0 | a lost byte if the converter does RMW | WORKING (PENDING T.02.134-W) · the choice: C3.07.04 single-writer word |
| R.A10201-3 | Nothing in the array reports an upset or a late read: long-lived state that drives decisions needs a software check value to be detectable at all | F.010201-8 | RAM 4 B per protected object · code: one CRC routine shared (A1.09.04) · cycles ≈ 11-15 per byte checked (A1.02.04 F.010204-10) · battery negligible | a silent upset acted on | SETTLED (forced by F.010201-8) · the choice: C2.00.05 lifetimes vs survival; rates and detection law A1.02.04 |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010201-1 | Access (CPU or DMA) to a clock-gated macro, including "DMA into a gated bank" | never happens: the gate set comes from the build map and is checked before gating | T.01.110-W |
| E.010201-2 | A pointer into 0x01000000+ followed while PD_HIGH is off | the access stalls until the watchdog; every accessor checks a "PD_HIGH on and clocks on" state first | — |
| E.010201-3 | PD_HIGH switched off while a DMAC1 channel's source, target or LLI is in HIGHRAM | stop and drain those channels first; the DMA master would stall on the bridge and never end | — |
| E.010201-4 | A transfer crossing a RAM boundary (SYSRAM0 → SYSRAM1 at 0x03050000) | legal: the matrix routes each beat to its port [D]; crossing the end of PMU-SRAM (0x030A0000) hits a reserved gap → DMA error; a build-time check of every buffer's extent | — |
| E.010201-5 | Reading RAM before it was written after power-on (uninitialised `.bss`, stack, buffers) | values are per-unit noise or a fingerprint: initialise | — |
| E.010201-6 | SYSRAM or PMU-SRAM controller reset (SOFTRST0 bits 11/12, PMU_SOFTRST_CON bit 0) under running code | never: it resets the controller under the running code or the crash record | — |
| E.010201-7 | Core A and core B (or a DMA) in the same RAM | served one after the other, ~1-2 cycles lost per collision; placement rule | T.02.100-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010201-1 | Gate unused 32 KiB macros statically from the link map; gate HIGHRAM macros whose codec slot is empty | battery: the gated macros' clock-network dynamic power, [U] per macro (size law in A1.01.04) + T.01.110-W; speed 0 | RAM 0 · code: a builder gate table, [U] · cycles 0 at run time · battery: the gain | C2.01.07 sub-block alignment; C4 bank-gate decision | WORKING (gates [V], contents kept [M] for HIGHRAM; SYSRAM0 map [U] T.01.110-W) |
| O.010201-2 | Align rarely-live regions to 32 KiB macro boundaries so whole macros can be gated | enables O.010201-1 for more macros (battery, [U]) | RAM: padding up to 32 KiB − 1 per aligned region [D] · code 0 · cycles 0 · battery 0 | C2.01.07 sub-block alignment | WORKING [D] |
| O.010201-3 | Switch PD_HIGH off when core B is idle for long (screen-off stop) | battery: removes HIGHRAM and core-B leakage (≤ 0.1 mW class, A1.01.02) | RAM 0 · code: quiesce and reload path · cycles: dispatcher and module reload from flash after each cut (time and reads, [U]) · battery: reload energy (A1.02.09 F.010209-13 per read burst) | C4.02.08 PD_HIGH decision; A2.05.02 switching | WORKING ([M] loss after 10 ms) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010201-1 | a store that never completes; reads of unknown value [U]; HIGHRAM contents | a macro's clock gated or PD_HIGH off while a master still uses it | watchdog reset; a step mark in PMU-SRAM before risky accesses | reboot; HIGHRAM content reloaded from flash | accessors check the domain state; only build-proven unused macros gated |
| C.010201-2 | any bit in any RAM | no ECC/parity (F.010201-8): a particle upset or a timing violation returns a wrong value without a fault | software check values only | reload code from flash; discard volatile state | rates and detection law A1.02.04 (upsets); timing law A1.02.02 |
| C.010201-3 | running code or the crash record | a stray write to a SYSRAM/PMU-SRAM soft-reset bit | watchdog | reboot | nobody writes those bits (E.010201-6) |
| C.010201-4 | a neighbour byte in a shared word | a byte write implemented as read-modify-write racing another master's byte write [U] | none | none | one writer per aligned word (R.A10201-2); T.02.134-W |

## 8. Protection and security

Every RAM is reachable by both cores and by every bus master (DMAC1, DMAC2, SFC, EBC); there is no firewall and no MPU on either
core (F.010201-23). The weakest path into any cell is therefore any native code on either core (attacker class K3, and every bug in
privileged code) or any DMA programmed with a wrong address: the array offers no containment at all. Defences live elsewhere: the
builder's placement and gate proofs (R.010201-2), DMA descriptors built only by the kernel (C2.05.03), confinement of untrusted code (C5.00.01). **Persistence:** RAM content survives every soft reset (no reset on the cells), so after a watchdog reset or
SYSRESETREQ it is attacker-written input (law and rule in A1.02.05; **hardware** (no software can fix it)). The MBIST path has no software interface (F.010201-9): nothing
to defend or use.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does an access to a gated SYSRAM macro stall (as HIGHRAM in REC:M3 run 2) or return garbage? Which of the 8 iram gates covers which of the 10 SYSRAM0 macros? | T.01.110-W — from code in SYSRAM1, gate one SYSRAM0 macro holding a pattern, read it with the watchdog running and a step mark (may hang until the watchdog) | a stall → watchdog reset with the step mark; a gate-to-macro map | garbage returned → a gated macro fails silently: gating needs the builder's proof even more | whether O.010201-1 is safe for SYSRAM0, and its map |
| Are byte writes done with per-byte write enables or as read-modify-write in the converter? | T.02.134-W — both cores 10⁶ × store their own byte of one SYSRAM0 word (A byte 0, B byte 1), each checks its own byte after every store | 0 lost | any loss → RMW in the converter: R.A10201-2 is mandatory everywhere (it is already the rule) | C.010201-4; § 3.5 |
| SMIC macro t_CQ and retention voltage | none (datasheet not available) | — | — | stays [S] order of magnitude |

The TRM's internal errors (F.010201-22) are recorded as fact-level corrections in R1.05.01.

## 10. Cross-links

- **Up (laws this rests on):**
  - [A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](../01-cmos-and-logic/02-leakage-and-temperature.md) — leakage flows while VDD is applied, so clock gating saves dynamic power only.
  - [A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](../01-cmos-and-logic/04-clock-gating.md) — sizes what stopping a macro's clock saves.
  - [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../01-cmos-and-logic/05-power-gating-and-retention.md) — a domain switched off loses its state; retention needs VDD.
  - [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](../01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md) — a path must settle within one period minus setup; the read path is such a path.
  - [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) — slow corner, low VDD and heat lengthen the read path.
  - [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../04-buses-and-signals/01-ahb-lite.md) — a slave holds HREADY low as long as it likes; there is no timeout.
- **Down (documents that apply it):**
  - [A2.03.01 The five RAMs and their ports](../../chip/03-sram-and-boot-rom/01-five-rams-and-ports.md) — addresses, domains and the one port per RAM as register facts.
  - [A2.03.03 Sub-block (32 KiB) clock gating](../../chip/03-sram-and-boot-rom/03-sub-block-gating.md) — the CRU gate bits per 32 KiB macro.
  - [A2.03.05 PMU-SRAM: the RAM that survives resets](../../chip/03-sram-and-boot-rom/05-pmu-sram.md) — the 64 KiB that survives a watchdog reset and PD_LOGIC off.
  - [A2.03.06 No ECC, no parity: silent corruption and what detects it](../../chip/03-sram-and-boot-rom/06-no-ecc-no-parity.md) — the absence recorded as a block fact.
  - [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../../chip/02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — why an access to a gated slave never ends.
  - C2.00.01 Memory facts, applied — the kernel's summary of these facts for placement.
  - C2.00.02 Bank roles (BM-1) — chooses which RAM holds code and which holds data.
  - C2.00.05 Lifetimes against survival (BM-16) — what may live in HIGHRAM and what must carry a check value.
  - C2.01.07 Aligning rarely live regions to 32 KiB sub-blocks — aligns regions to macros so whole macros can be gated.
  - C10.02.03 SRAM timing violation (missing response cycle) — the fault path when a read comes late.
  - C10.03.02 Soft errors in SRAM — the kernel's detection and reaction for upsets.
- **Sideways:**
  - [A1.02.02 The SRAM response-cycle model](02-response-cycle-model.md) — turns the read path into the 150 / 300 MHz thresholds and the +1 cycle per NONSEQ read.
  - [A1.02.03 Single-port arbitration: what two masters on one RAM cost](03-single-port-arbitration.md) — what two masters on one port cost.
  - [A1.02.04 SRAM soft errors](04-sram-soft-errors.md) — upset rates and the detection-only policy.
  - [A1.02.05 SRAM power-up state and data remanence](05-sram-power-up-state-and-remanence.md) — power-up fingerprint and noise, remanence, RAM as attacker-written input.
  - [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](../09-mathematics/07-concurrency-theory.md) — sub-word writes and the single-writer discipline.

## 11. Sources

- RKNanoD TRM V1.0: p. 12 (memory organisation, feature list), § 3.7 (CRU_CLKGATE3-7, SOFTRST), fig 2-1, fig 3-2..3-4 p. 23, ch5 table 5-1,
  ch12 §§ 12.1-12.3 and table 12-1 p. 261.
- RKNanoD datasheet V1.8 t3-1, t3-2 (preliminary).
- Arm DDI 0337G (Cortex-M3 r2p0 TRM) § 12.13; AMBA 3 AHB-Lite (IHI 0033A).
- Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 12; Weste & Harris, *CMOS VLSI Design* 4th ed. ch. 12;
  Holcomb, Burleson, Fu, IEEE Trans. Computers 58(9) 2009.
- Device records (public): REC:M2, REC:M3, REC:M5b, REC:T10 (MUNIX tests/results and docs at munix@8e4d7b4).
