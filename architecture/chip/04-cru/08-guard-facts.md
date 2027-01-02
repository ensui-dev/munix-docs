# A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write

> A2.04.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** who can write the clock and reset unit (CRU), and what on this chip can refuse or catch a stray write? **Answer:** no
MPU and no peripheral privilege: every CRU register is reachable by any code on either core that can form its address, and by any
DMA descriptor; only the Cortex-M3's own system control space refuses unprivileged access. Masked registers let several writers
change different bits without locks, but each bit's meaning still needs one owner; the six unmasked CRU registers tolerate one
writer only. Nothing in hardware keeps core B (which runs decoders fed by hostile files) away from the CRU (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**), so its requests go through core A; stock lets core B write
it. What the chip allows as checks: a table lookup per gate or reset call (≈ 10 cycles + the APB write), build-time checks at zero
run-time cost (every gate/reset id claimed once; no code outside the owner holds the CRU address range) and a periodic read-back
audit against shadows (≈ 1 µs per pass), which **detects** a stray masked write after the fact. Who owns each set-up register (the
door, one operation per register) is B5.00.03's register-ownership table; which block has which set-up, decision and operation
owner is C1.00.06. **Status:** facts SETTLED (no MPU; masks per the TRM; no per-block check documented in the TRM, and none refused an unprivileged read in T34 [M REC:T34], for unprivileged reach); the checks' costs [D].

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020408-1 | No MPU and no peripheral privilege: every CRU register is reachable by any code on either core that can form its address; only the PPB (which holds the SCS) faults unprivileged access; on the device no block refused an unprivileged read (writes to the CRU were not tried, REC:T34) **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | [V] [M] | TRM-RKNanoD-1.0 (absence: searched, not found) · REC:T0 · REC:M3 · REC:T34 · v7M-ARM B3.1.1 · ARM-DDI0337H §3.2.3 |
| F.020408-2 | Write-masked registers (CRU, GRF, some PMU) may have several writers for different bits without locks, but the meaning of each bit still needs one owner: a build-time `bit → owner` table | [V] [D] | TRM-RKNanoD-1.0 ch3.7, ch4 |
| F.020408-3 | Registers without a write mask are read-modify-write and there is no atomic RMW on this chip: one writer per non-masked register (in the CRU: APLL_CON2, FRACDIV_CON0/1, STCLK_CON0/1, GLB_SRST_FST_VALUE) | [V] [S] | NOTES:hardware (device test 2026-11-25; no kernel record) |
| F.020408-4 | Core B owns nothing global (no CRU, GRF, PMU, GPIO, WDT, DMAC1); core A powers, clocks and resets PD_HIGH. Stock lets core B write the CRU (its gate routine), and nothing in hardware limits core B to those bits; core B runs decoders fed by hostile files (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | [V] [D] | stock-V1.7.8 |
| F.020408-5 | MUNIX already does core B's HIFI/DMA2 toggles from core A (`coreb.c`); `cru_gate(id, off)` / `cru_reset(id, assert)` accept any id from any driver (no owner table) including the clock-death ids (**MUNIX, not fixed**) | [V] | munix@8e4d7b4 (code) |
| F.020408-7 | Builder checks (zero run-time cost): every CRU gate id and reset id claimed by exactly one owner or by "boot/off"; no code outside the owner references the block's address range (link-time symbol / literal scan); the RAM bank map (which 32 KiB blocks hold code, data, stacks, vectors, DMA buffers, crash records) fixes the gate set | [D] | — |
| F.020408-8 | Run-time checks: owner check per gate/reset call (one table lookup), refusal of the never-ids; periodic idle audit (~1 µs) of CRU gate/reset registers, GRF canary fields, NVIC enables, WDT TORR/CR, DMAC ChEnReg against the kernel's shadow | [D] | — |
| F.020408-9 | The whole-chip idle audit compares: CRU CLKGATE0-9 / SOFTRST0-3, GRF canary fields (INTER_CON0, GPIO2A iomux), GPIO2 DR/DDR bit 6, PMU_PWRDN_CON, PMU_SYS_REG3, WDT CR/TORR (+ CCVR decreasing), NVIC ISER/IPR, DMAC1/2 ChEnReg, MSHC CMDARG parked at 0xFFFFFFFF, USRID canaries; a mismatch is a stray writer: log, then policy (reboot into a known state) | [D] | — |
| F.020408-10 | Cost of the guard: one table lookup + compare per gate/reset call (~10 cycles + the APB write) | [D] | — |
| F.020408-11 | The device's power state is held in six places: CRU, PMU, GRF, GPIO2, PWM0 and the DAC's registers over I2C; a store to any of them changes power or clocks | [D] | TRM-RKNanoD-1.0 ch3-5 · A3 DAC facts |



## 3. Derivation
**3.1 Why one manager, not per-driver writes** [D]. (a) Six CRU registers have no mask (F.020408-3) and MODE_CON / CLKSEL0/1 / APLL_CON*
move every consumer at once ([A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md) § 3.2): any second writer of them breaks the change procedure of [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md). (b) Even masked
bits need one owner of *meaning* (F.020408-2): two drivers that both "own" clk_sdmmc would gate it under each other. (c) A single entry point
is where the never-ids ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md) R.020405-1) and the > 150 MHz rule (R.020405-5) can be enforced with one compare. (d) Drivers asking
for **rates** rather than register values lets the manager pick selects (24M vs PLL) by R.020403-1 and keeps the clock tree's consequences in
one place. The write mask makes a second writer *race-free* for different bits, not *safe*.

**3.2 Why core B gets nothing** [D]: core B executes the least trusted code on the chip (decoders fed by hostile files) and has the same reach as core A (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**): nothing in
hardware limits which CRU bits it can reach (F.020408-1); a core-B request through the mailbox protocol to core A keeps the same
functionality (HIFI/DMA2 gates) with core A's validation.

**3.3 Why the audit works and when it misfires** [D]. With one writer per bit, the CRU equals the shadow except (i) RO bits (APLL_CON1 lock),
(ii) self-clearing registers (GLB_SRST_FST_VALUE), (iii) the instant between the manager's store and its shadow update. So: compare only
CLKGATE0-9 / SOFTRST0-3 / MODE_CON / CLKSEL* with RO and self-clearing bits masked out; update the shadow *before* the store, and run the
audit at a priority that cannot preempt the manager (or have the audit re-read once on mismatch and compare a manager generation
counter). Cost: 14-20 APB reads ≈ 1.1-1.6 µs per pass. It is **detection**: a stray write is found after it took effect; against class C
it finds nothing (the audit never runs again; [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020408-1 | A single writer per CRU field is possible only by convention plus checks: the hardware refuses nobody, so the change procedure (A2.04.06) is safe only if one place issues every MODE_CON, APLL_CON*, CLKSEL0/1 and GLB_* write and gate/reset ids have one owner each | § 3.1; F.020408-2, -3 | ≈ 10 cycles + the APB write per gate/reset call (owner lookup) · code ≈ 40-60 B + a table of ≈ 160 ids × 1 B [D] | broken change procedure; drivers gating each other's clocks; no single place for the never-ids | SETTLED (forced by F.020408-1..-3) | B5.00.03 register-ownership table (door operations own set-up registers); C1.01.02 clock manager (gate/reset owners) |
| R.020408-2 | Core B has the same reach as core A: core B can reach every CRU gate and reset (and every class of A2.04.05) if its code stores there, a stray write too (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**), so core B's gate and reset needs go through core A; only its code, not the hardware, keeps it out | § 3.2; F.020408-4 | core A serves core B's toggles by request (≈ one cross-core round trip, ≈ 43 µs) [D] | a hostile or faulty decoder reaches every class of [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md); two writers on the CRU | SETTLED (forced by F.020408-1..-3) | B5.01.04 door op 4; C1.01.07 |
| R.020408-3 | Every gate id and reset id can be checked at build time for exactly one owner (or "boot/off") and the RAM-block gate set against the bank map, at zero run-time cost | F.020408-7 | 0 at run time · builder check [D] | an unowned or doubly owned id | SETTLED (forced by F.020408-1..-3) | C13.09.05 check registry (builder check); B5.00.03 |
| R.020408-4 | A link-time scan of literals and symbols can show that no code outside one owner contains the CRU address range (a pointer formed at run time escapes it) | F.020408-7 | 0 at run time · builder scan [D] | a hidden writer | SETTLED (forced by F.020408-1..-3) | C13.09.05 check registry |
| R.020408-5 | A stray masked store leaves no trace but the register contents: only a read-back against a shadow (CLKGATE0-9, SOFTRST0-3, MODE_CON, CLKSEL*, with read-only and self-clearing bits masked) notices it, after the fact | § 3.3; F.020408-9 | ≈ 1 µs per audit pass (≈ 20 APB reads + compares) · RAM ≈ 80 B of shadows · code ≈ 60 B [D] | stray masked writes go unnoticed until they bite | SETTLED (forced by F.020401-7, F.020408-9) | C10.05.03 configuration scrubbing |
| R.020408-6 | The CRU window is reachable from every core and every DMA channel (A2.04.01 R.020401-4) | F.020408-1 | see A2.04.01 R.020401-4 [D] | confinement escapes, a stray write and DMA descriptors reach the CRU (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by F.020408-1..-3) | C1.01.06; C5.02 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020408-1 | Core B issues CRU writes in stock-compatible modules | modules run without CRU access; requests via the mailbox to core A | - |
| E.020408-2 | The audit runs between the manager's store and its shadow update | shadow updated before the store; on mismatch re-read once and compare the manager's generation counter (§ 3.3) | - |
| E.020408-3 | A driver that owns a gate is unloaded (a loadable module) | its ids return to "boot/off"; the manager gates them in the module's close path | - |
| E.020408-4 | Audit finds a mismatch in a RAM-block gate | treat as a stray writer; the affected bank may be stalled (the next access may hang): log to PMU-SRAM before touching it, then policy | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020408-1 | Read CRU state from the manager's shadow instead of the APB ([A2.04.01 CRU registers and write-mask semantics](01-registers.md) O.020401-1) | ~80 ns per read | shadow kept exact (R.020408-1) | high | R.020408-1 | rejected by C1.01.02 unless a read-heavy caller appears (as A2.04.01 O.020401-1) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020408-1 | any gate/reset bit | a stray masked store (a kernel bug, an escaped app or a wrong DMA descriptor) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | idle audit (R.020408-5) | rewrite from the shadow or reboot by policy | R.020408-1, -4, -6 |
| C.020408-2 | the shadow itself (RAM corruption, no ECC) | soft error or wild store into the shadow | the audit reports a mismatch that the hardware does not explain | re-read the hardware, rebuild the shadow from the owner table | shadow with a checksum (optional) |

## 8. Protection and security
The owner model is software-only (no MPU, F.020408-1) **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**: it stops bugs in code that goes through it and confined principals (drivers, K1/K2 after confinement holds, modules,
DMA descriptors) but not trusted base code (class K3 by definition) or a stray store that bypasses it. Defence cost: ~10 cycles per call, ~1 µs per audit pass,
zero for the builder checks. The audit is **detection**, reported as such; it cannot recover from class C ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| None local: the guard is software; its stakes are measured by T.02.150-W (clock death, [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) | - | - | - | - |



## 10. Cross-links
- Up: [A2.04.01 CRU registers and write-mask semantics](01-registers.md), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md), [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md), [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) (ownership table).
- Down: C1.01.02 Clock manager: the CRU and the system PLL (clock driver contract, kernel owner), C12.01.05 Cross-core single writer, the exclusives ban, and the bus-master write-set table (B8) (cross-core single writer), C13.09.05 The check registry: every build check, the rule it enforces, its home, and whether it exists at munix@8e4d7b4 (builder check registry),
  C2.07.03 Guard, monitor and seals: detecting damage to kernel memory (guard, monitor, seals).
- Sideways: [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (dangerous registers), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (validated DMA), C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB (idle sequence, where the audit runs), C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T0, REC:M3, REC:T34, v7M-ARM, ARM-DDI0337H, stock-V1.7.8, munix@8e4d7b4, NOTES:hardware.
