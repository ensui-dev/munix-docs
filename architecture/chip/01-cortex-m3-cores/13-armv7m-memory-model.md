# A2.01.13 The ARMv7-M memory model as it applies to these cores

> A2.01.13 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what ordering, atomicity and exclusivity does the architecture promise for these cores' memory accesses, and what does the
M3 implementation add? **Answer:** the default memory map fixes attributes by address and, without an MPU, they cannot change: all RAM is
*Normal* (Code region, write-through), APB/GRF/PMU are *Device* and execute-never, the PPB is *Strongly-ordered*, and — the trap — the AHB
peripherals at 0x6000_0000 (DMAC1, MSHC, VOP, USB, IMDCT, SYNTH) fall in a **Normal** region. The architecture orders Device accesses among
themselves but not Normal against Device, and allows Normal accesses to be reordered, merged or repeated; Normal writes are not multi-copy
atomic. The M3 itself is single-issue, in order, never speculates loads and never merges or reorders stores, but its one-entry write buffer
is real. Single-copy atomicity: bytes, aligned halfwords, aligned words; multi-word instructions are not atomic, unaligned accesses are
split. `LDREX/STREX` exclude only the own core's interrupts: there is **no global monitor** (device test of 2026-11-25 as the hardware notes record it; the kernel has no record of it, so [S], not [M]). Barriers: `DMB` orders, `DSB` waits
for completion, `ISB` refetches; exception entry/return act as barriers. **Status: SETTLED** [V]/[M REC:T31]/[S NOTES:hardware]; the theorem built on these
facts (SC-DMB) is C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020113-1 | **Default map and what the RKNanoD puts there:** 0x0000_0000-0x1FFF_FFFF Code, Normal, write-through: boot ROM (core A) / HIGHRAM0 alias (core B), HIGHRAM0/1 0x0100_0000-0x0105_FFFF, HIFIACC and DMAC2 registers 0x0106_0000-0x0107_FFFF, SYSRAM0/1 and PMU-SRAM 0x0300_0000-0x0309_FFFF (all RAM); 0x2000_0000-0x3FFF_FFFF SRAM, Normal write-back: nothing; 0x4000_0000-0x5FFF_FFFF Peripheral, Device, XN: APB peripherals (to 0x4018_FFFF), GRF, PMU, GPIO2 (0x5001-0x5003); 0x6000_0000-0x7FFF_FFFF RAM, Normal write-back write-allocate: **AHB peripherals** (DMAC1, IMDCT, SD/eMMC, EBC, SYNTH, SFC, VOP, USB); 0x8000_0000-0x9FFF_FFFF Normal write-through: nothing; 0xA000_0000-0xDFFF_FFFF Device, XN: nothing; 0xE000_0000-0xE00F_FFFF PPB, Strongly-ordered, XN (each core's own); 0xE010_0000+ vendor, Device, XN | [V] | v7M B3.1 tables B3-1, B3-2 · ARM-DDI0337H §3.4 · TRM-RKNanoD-1.0 fig 2-1 |
| F.020113-2 | Two register blocks sit in regions Arm calls Normal: HIFIACC/DMAC2 at 0x0106_0000 (Code region) and all AHB peripherals at 0x6000_0000. Without an MPU no range's attributes can be changed | [V] [M] | v7M B3.1 · REC:T0 · REC:M3 |
| F.020113-3 | Attributes: **Normal** (meant for RAM/ROM): order among themselves not promised, order against others not promised without a barrier, may be repeated or merged, unaligned allowed, stores go through the write buffer. **Device** (peripherals): order kept among accesses to the same device, kept against Strongly-ordered, never repeated or merged, unaligned UNPREDICTABLE, stores buffered. **Strongly-ordered** (the core's own registers): order kept, never repeated, unaligned not allowed, never buffered (the core waits) | [V] | v7M A3.2.1, A3.5.4-A3.5.7, A3.7.2 · ARM-DDI0337H §3.5 |
| F.020113-4 | Write-back vs write-through tells a cache outside the core what to do; the RKNanoD has none we know of, so it makes no difference here | [V] [?] | v7M B3.1 |
| F.020113-5 | 0x6000_0000-0x7FFF_FFFF is Normal write-back; from 0x8000_0000 it is write-through (no effect here: nothing there, no cache) | [V] | ARM-DDI0337H §3.4 · v7M B3.1 · DUI0552 §2.2.3 |
| F.020113-6 | The architecture gives **no ordering between two Normal accesses** without a barrier (figure A3-8), and writes to Normal memory are **not multi-copy atomic**; exclusives on non-shareable memory synchronise only "processes running on the same processor". So the architecture alone justifies no cross-core protocol on our RAM | [V] | v7M A3.7.2 (fig A3-8), A3.5.3, A3.7.1 |
| F.020113-7 | A core sees its own accesses in program order ("uniprocessor semantics"): task↔ISR sharing on one core needs only a compiler barrier unless DMA or the other core also touches the data | [V] | v7M A3.7.2 |
| F.020113-8 | **Implementation:** the M3 is single-issue and in order, has no cache, does not speculate data loads, and does not merge or reorder stores; DCode accesses to RAM are hard-wired "cacheable, non-bufferable, non-shareable" in [G §12.4.2], yet the store buffer is real on DCode [H §3.5] (Arm vs Arm; the measured late faults decide: buffered) | [V] [S] [M] | ARM-DDI0337G ch1, §12.4.2 · ARM-DDI0337H §3.5 · Arm AN321 · REC:T31 · REC:T32 |
| F.020113-9 | One-entry write buffer in the bus matrix for bufferable stores, used only if the slave waits the data phase; "if the write buffer is full, subsequent accesses to the bus stall until the write buffer has drained"; DMB and DSB wait for it to drain; exception entry is a barrier too; stacking is non-bufferable (store-completion details: [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md)) | [V] | ARM-DDI0337G §12.11, §1.6 |
| F.020113-10 | **Single-copy atomicity:** byte accesses; halfword accesses to halfword-aligned addresses; word accesses to word-aligned addresses. LDM, STM, LDRD, STRD, PUSH, POP are sequences of word accesses, each atomic, the sequence not; they are "not suitable for writes for the purpose of software synchronization" | [V] | v7M A3.5.3 |
| F.020113-11 | Unaligned `LDR`/`STR` and halfword forms are allowed on Normal memory and split by the bus matrix into 2-3 aligned transfers (DCode/System split): not atomic; penalty +1 cycle (halfword, or word on an even address) or +2 (word on an odd address), more if the memory stalls, stores hidden by the write buffer. `LDM`, `STM`, `LDRD`, `STRD`, `LDREX`, `STREX` always fault on an unaligned address (UsageFault). `CCR.UNALIGN_TRP` traps every unaligned `LDR`/`STR` | [V] | ARM-DDI0337H §3.3.2, §3.4.2 · ARM-DDI0337G §12.8 table 12-2, §12.9 · v7M A3.2.1, B3.2.8 |
| F.020113-12 | "An instruction that generates an unaligned memory access to Device or Strongly-ordered memory is UNPREDICTABLE" | [V] | v7M A3.2.1 |
| F.020113-13 | An unaligned access that crosses a region boundary: DCode wraps inside the Code region (0x1FFF_FFFF → 0x0000_0000); one crossing from a RAM into a reserved gap ends with a bus fault after part of the access happened | [V] [D] gap case | ARM-DDI0337G §12.9 |
| F.020113-14 | An interrupted `LDM/STM` is continued from the ICI state, but restarted from the beginning inside an IT block or when faulting; so an `LDM/STM` on a FIFO register may repeat accesses (a FIFO popped twice); Arm forbids them where a repeated access has side effects | [V] | ARM-DDI0337H §3.9.1 (p. 3-20) |
| F.020113-15 | Barriers: **DMB**: accesses before it are observed before accesses after it, execution continues; **DSB**: stops until every access before it has finished (the store left the core and was answered; not that the peripheral acted on it: a read-back is the stronger test); **ISB**: flushes fetched instructions so what follows is fetched in the new state. Cost 1 + B cycles (B = drain); measured `DMB` 1.00 / 2.01, `DSB` 1.00 / 1.99, `ISB` 2.99 / 3.98 at 48 / 200 MHz with an empty buffer; a drain adds up to one APB store (≈ 2 pclk: ~80 ns = 16 cycles at 200 MHz / APB 8, ≈ 56 ns = 8 cycles at T-144 with pclk 36) or a bridge store (7.8-9.4 cycles at 48 MHz, 11.8-14.5 at 200 MHz, by clock pair: A2.02.04) | [V] [M] | v7M A3.7.3 · ARM-DDI0337H Table 3-1 · REC:T10 |
| F.020113-16 | Exception entry and return act like an `ISB` (no barrier needed there); on DCode a later access stalls until a buffered store has drained, and loads are not speculated, so inside one RAM the hardware already keeps program order | [V] [D] | v7M A3.7.3 · ARM-DDI0337G §12.11 |
| F.020113-17 | **Exclusives:** `LDREX` reads and sets a mark; `STREX` stores only if the mark is still there and returns 0 on success; the local monitor is cleared by `CLREX`, any `STREX`, and every exception entry and return. LDREX/STREX 2 cycles, CLREX 1. The core has only a local monitor plus EXREQ/EXRESP side-band signals; a global monitor must be added by the chip | [V] | ARM-DDI0337H §3.6, Table 3-1 · v7M A3.4, A3.4.4 · ARM-DDI0337G §12.4.1, §12.5.4 |
| F.020113-18 | **No global exclusive monitor on the RKNanoD:** a `STREX` succeeded after the other core's store to the same word in HIGHRAM1, SYSRAM0, SYSRAM1 and PMU-SRAM. Inside one core the pair works and needs no masked interrupts | [S] [V] | NOTES:hardware (device test 2026-11-25; no kernel record) · TRM-RKNanoD-1.0 ch7 (references DDI0337G only) |
| F.020113-19 | GCC lowers C11 read-modify-write atomics (`fetch_add`, CAS, `exchange`) to LDREX/STREX loops on ARMv7-M: atomic only against the own core | [S] [V] | v7M A3.4.4 |
| F.020113-20 | The RAMs support byte and halfword writes natively (byte enables); one AHB port serves one transfer at a time, so a single-beat word transfer cannot interleave with another master's. Whether the SRAM converter implements sub-word writes as a read-modify-write of the word is unknown (owned by [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md)) | [V] [D] [U] | TRM-RKNanoD-1.0 ch12.1 · AHB-Lite |
| F.020113-21 | Bit-band writes are a read-modify-write marked HMASTLOCKS on the System bus, available only for 0x4000_0000-0x400F_FFFF (no RAM); whether the matrix honours the lock is unknown (home: [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md)) | [V] [U] | ARM-DDI0337G §12.10, table A-8 |
| F.020113-22 | APB before APB4 has no byte strobes: an `STRB`/`STRH` to a 32-bit APB register may write all 32 bits (inactive lanes carrying whatever the bridge drives) (home: [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md)) | [S] [U] | AMBA APB · which APB version |



## 3. Derivation
**3.1 Where barriers are required** (the table the kernel and drivers follow; cost of each ~2 cycles + the drain that would happen
anyway, so never omitted to save time) [V v7M A3.7.2-A3.7.3, B1.4.6, B1.5.16-B1.5.19]:

| Situation | Barrier | Why |
|---|---|---|
| write memory, then start a DMA that reads it | `DMB` architecturally; `DSB` also covers the DCode/System-bus split and the buffered last store | RAM is Normal, the start register Device or Normal-at-0x6000_0000: no promised order |
| reading data a DMA wrote, after its completion interrupt | none on the M3 (the DMA's last write was accepted before it raised the status; loads are in order) | [D]; [S DW DMAC block-complete after the last beat]; via the bridge: open (C3.07.16) |
| hand a buffer to the other core, then ring the mailbox | `DMB` between data and flag; `DSB` before the mailbox store | message-passing order; the mailbox is a Device store on another bus |
| read a mailbox flag, then the data | `DMB` between | same |
| pend PendSV and want it now | `DSB`, `ISB` | the store must finish; the core must notice before the next instruction |
| change `CONTROL` | `ISB` | [V v7M B1.4.6] |
| lower BASEPRI or `CPSIE i` and want the pending interrupt here | `ISB` | otherwise one or two more instructions run first |
| raise a mask | none | counts for the next instruction |
| change VTOR, SHCSR, priorities; load code into RAM and run it | `DSB`, `ISB` | [V v7M A3.7.3]; the fetch queue may hold old words |
| before `WFI`/`WFE` | `DSB` | sleeping does not wait for buffered stores |
| clear an interrupt in a slow peripheral, then return | `DSB` (read-back is stronger) | late-clear re-entry; erratum 838469 ([A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md), [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md)) |
| write AIRCR.SYSRESETREQ | `DSB` before and after, then an endless loop | the reset is not immediate; else the last log store may be lost |
| change clocks, gates, resets or power of a block just written | `DSB` | the store must reach the block before its clock stops (a store to an APB block with its pclk gated is lost, REC:T22 2027-01-01; HIGHRAM stores with PD_HIGH on and `hclk_cal_core` gated never completed, M3 run 2: a possible stall, open) |
| a risky probe whose error should be precise (PD_HIGH access) | `DSB` right after the store, or DISDEFWBUF during the probe | imprecise faults point at the wrong instruction ([A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md)) |
| a register write at 0x6000_0000 (Normal) whose side effect a later action depends on | `DSB` or a read-back before the dependent action | Normal may be buffered and reordered against Device; the M3 does buffer |
| exception entry and return | none | they act like an `ISB` |

**3.2 What the cross-core theorem rests on.** Sequential consistency at the RAM ports (Theorem SC-DMB, proof in
C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports) uses exactly these silicon facts: no cache or other copy of any
word (F.020113-8), one port per RAM serving one access per cycle (F.020113-20), `DMB` completing only after earlier accesses got their bus
response (F.020113-9), aligned word accesses single-copy atomic (F.020113-10), plus one implementation fact outside this document (the
bridge does not post writes: **[D, weak]**, the store/load gap at 100/200 MHz (5.76 vs 7.26; 8.66 vs 10.40 cycles) weakens it;
[A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md), test T.02.103-W). The consensus-number-1
result (no wait-free test-and-set, CAS, swap or fetch-and-add between the cores, only blocking locks) follows from F.020113-18 and is
C3.07.02 Theorem: the cross-core consensus number is 1.

**3.3 Consequences for shared data** [D]. Two masters writing different bytes of the same RAM word never corrupt each other if
the RAM writes only the enabled lanes (no RMW in memory) — unproven for the converter (F.020113-20), so one writer per word stays the rule.
A shared variable must be aligned and at most a word; a 64-bit value (TIMER's counter included) read while another master writes it can
tear between its two words (read high-low-high and retry, or a sequence counter); an unaligned shared word can tear even at byte
granularity across its two transfers.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020113-1 | Words shared between interrupt and thread code, or between the cores, are naturally aligned words (single-copy atomic); never unaligned, never wider than a word | F.020113-10, -11 | RAM: padding up to 3 B per shared field · code 0 · cycles 0 (aligned is the fast case) · battery 0 | torn values | SETTLED | C3.07.04 P1 single-writer word; C3.07.19 control-block layout |
| R.020113-2 | No unaligned access, `LDM`, `STM`, `LDRD`, `STRD` or `memcpy` on Device memory (0x4000_0000-0x5FFF_FFFF) or on the Normal-mapped register blocks (0x0106_0000-0x0107_FFFF, 0x6000_0000+); register structs are never `packed` | F.020113-12, -14, -2 | RAM 0 · code: word-wise copy loops instead of `memcpy` on registers (≈ +8 B per site) · cycles 0 (same number of accesses) · battery 0 | UNPREDICTABLE accesses; FIFOs popped or pushed twice | SETTLED | C1.01.01 driver contract template (register access helpers); C13.07.02 UB and compiler calls (no `memcpy` on registers) |
| R.020113-3 | Every register write at 0x6000_0000 (DMAC1, MSHC, VOP, USB, IMDCT, SYNTH, SFC, EBC) and at 0x0106_0000 (HIFIACC, DMAC2) whose side effect is depended on is followed by `DSB` (or a read-back) before the dependent action | F.020113-2, -3, -9 | RAM 0 · code 2 B per site · 1 cycle + the drain of the one outstanding store (≤ one AHB slave access) per site · battery 0 [D] | an action taken before the peripheral saw its configuration | SETTLED | C1.01.06 DMAC1 service, C1.01.15-16 MSHC, C1.01.17 USB device, C1.01.18 VOP (writes at 0x6000_0000); C3.07.16 DMA coherence |
| R.020113-4 | Barriers are placed exactly where the architecture requires them (3.1), nowhere "just in case", and never omitted to save time: a barrier costs 2-4 cycles plus the drain of whatever is outstanding, bounded by one APB access (≈ 2 pclk: ~80 ns at pclk 25, ≈ 56 ns at pclk 36) or one bridge store | F.020113-15, -16; 3.1 | RAM 0 · code 2 B per barrier · 2-4 cycles + drain per required barrier; 0 for the avoided ones · battery 0 [M H5] | either missing ordering, or 2-16 wasted cycles per blanket barrier (at 200 MHz / APB 8; 2-10 at T-144) | SETTLED | C3.07.01 theorem SC-DMB; C3.01.05 interrupt epilogue |
| R.020113-5 | Kernel data structures are naturally aligned; parsers of file formats assemble unaligned fields from bytes or `memcpy` into aligned locals instead of unaligned pointer casts (an unaligned store at the end of a buffer can half-complete into a gap) | F.020113-11, -13 | RAM: a few bytes of aligned locals per parser · code ≈ +4-8 B per field assembled from bytes · 2-4 cycles per field · battery 0 | split non-atomic accesses; a partial store before a bus fault | SETTLED | C11.03.01 hostile audio files; C5.04.01 readers as function calls |

Rules elsewhere resting on these facts (not restated): one writer per shared word, no cross-core RMW object, the producer/consumer barrier
protocol, doorbell `DSB` → C3.07.04 P1: the single-writer word (publish / observe) …
C3.07.10 P7: the mailbox as a doorbell; LDREX/STREX and C11 atomics banned on cross-core objects →
C3.07.18 The exclusives ban: no LDREX/STREX or C11 RMW atomics on cross-core objects; task↔ISR sharing → C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR;
APB accessed as aligned 32-bit words only → [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md); no bit-band →
[A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md); DMA coherence → C3.07.16 DMA coherence without a cache.



## 5. Edge cases
| E-id | Situation | What happens | Required behaviour | Test id |
| --- | --- | --- | --- | --- |
| E.020113-1 | `LDREX/STREX` (or a C11 RMW atomic, or a library lock) across cores | both succeed (no global monitor) | never across cores | NOTES:hardware [S] (device test 2026-11-25; no kernel record) |
| E.020113-2 | unaligned or packed shared field | split access, torn value | R.020113-1; `CCR.UNALIGN_TRP` in test builds | — |
| E.020113-3 | two writers in one word (bytes) | lost update if the converter does RMW | one writer per word | the RMW question of [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) |
| E.020113-4 | a 64-bit value shared across cores or with a device | torn | 32-bit counters, seqlock, or hi-lo-hi read | — |
| E.020113-5 | the compiler caches an index in a register, merges or reorders stores | hang or message-passing violation | `volatile` word accesses; asm barriers with a `"memory"` clobber | — |
| E.020113-6 | `LDM/STM` interrupted and continued (or restarted inside IT) | a multi-word snapshot torn against an ISR; a FIFO accessed twice | never use for synchronisation or on FIFOs | — |
| E.020113-7 | unaligned access with UNALIGN_TRP off | works, slower, non-atomic | R.020113-1, R.020113-5 | — |
| E.020113-8 | an unaligned access crossing from a RAM into a reserved gap | partly performed, then a bus fault | R.020113-5 | — |
| E.020113-9 | `STRB`/`STRH` to a 32-bit APB register | may write all 32 bits | word accesses only ([A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md)) | the byte-lane test of A2.02.05 |
| E.020113-10 | a register at 0x6000_0000 written, then a dependent action without `DSB` | the action may precede the write's effect | R.020113-3 | — |
| E.020113-11 | DMA complete → data in RAM across the bridge | assumed (DMA raises status after its last beat) | verify | open, owned by C3.07.16 DMA coherence without a cache |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020113-1 | `LDREX/STREX` loops for single-word counters and queues shared only between code on one core | no masked interrupts at all (4 cycles + retry) | single-word updates only; only within a core | high [V] | object is core-local (C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR) | adopted by C3.07.12 single-core primitives (core-local objects only; banned across cores by C3.07.18); price: 0 RAM · ≈ 10 B code per site · 4 cycles + retry · battery 0 |
| O.020113-2 | `DSB` only where 3.1 demands it, never blanket | 2-16 cycles per avoided barrier | correctness reviewed per site | high | R.020113-4 | adopted by C3.07.01 theorem SC-DMB (the barrier table of 3.1); price: 0 · −2-16 cycles per avoided barrier · battery 0 |
| O.020113-3 | `CCR.UNALIGN_TRP = 1` in development builds (GCC then needs `-mno-unaligned-access`) | finds every unaligned access for free | in release it would force all parsers to be alignment-clean | high | test builds | pending in C13.01.02 compiler levels and flags (test builds only); price: 0 RAM · code + (byte-wise field access with -mno-unaligned-access) · test builds only · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020113-1 | a peripheral FIFO's contents | an interrupted `LDM/STM` on Device memory repeats accesses; `memcpy` into a FIFO register | none at run time | none | R.020113-2 (build-time ban) |
| C.020113-2 | a device register | an unaligned access to Device memory (UNPREDICTABLE) | none at run time | none | no packed register structs; `-mno-unaligned-access` for driver code or UNALIGN_TRP in test builds |
| C.020113-3 | one core's data, by the other core | no MPU on either core; cross-core stores; no global monitor | ownership protocol (C3.07); per-region CRC for shared control blocks | per the ownership protocol | C3.07.13 Message passing between the cores, the placement equation, the revocation proof |
| C.020113-4 | a shared 64-bit or multi-word value | torn read/write (F.020113-10) | sequence counter mismatch | retry | seqlock / hi-lo-hi (C3.07.07 P4: the seqlock snapshot (multi-word state, one writer)) |

## 8. Protection and security
Memory attributes are fixed by address and cannot be changed without an MPU: no region can be made non-executable (all RAM in the Code
region executes), read-only or privileged-only, except the PPB which hardware guards ([A2.01.12 Privilege, CONTROL and the configuration register CCR](12-privilege-and-control.md)). Exclusives
offer no protection between the cores or against DMA (F.020113-18). So every cross-core and cross-master protection is software: single
writers, validated copies, and the kill path (C3.07.17 The kernel trusts no value written from the other core,
C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does the hardware ever show MP / SB outcomes without barriers? | owned by C3.07.03 Litmus tests on this chip: MP, SB, LB, IRIW | 0 for both | non-zero: barriers load-bearing (they stay anyway) | — |
| Does the bridge post writes? | owned by [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) | no | yes: producers read the index back once before the doorbell | assumption a4 of SC-DMB |
| Sub-word writes RMW in the SRAM converter? | owned by [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) | 0 lost | any loss | F.020113-20 |
| Barrier cost after a bridge store | owned by [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) | DSB alone 1; after a bridge store ≤ ~10 | larger | F.020113-15 drain figure |



## 10. Cross-links
- **Up:** [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](../../physics/09-mathematics/07-concurrency-theory.md) (Lamport, Herlihy), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md), [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md).
- **Down:** C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports, C3.07.02 Theorem: the cross-core consensus number is 1,
  C3.07.03 Litmus tests on this chip: MP, SB, LB, IRIW, C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR,
  C3.07.16 DMA coherence without a cache, C3.07.18 The exclusives ban: no LDREX/STREX or C11 RMW atomics on cross-core objects.
- **Sideways:** [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md), [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md), [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md),
  [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md), [A2.01.14 Core B: how the second core differs](14-core-b-differences.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, TRM-RKNanoD-1.0, REC:T0, REC:M3, ARM-DDI0337G, REC:T31, REC:T32, REC:T10, REC:T22 2027-01-01, munix@8e4d7b4, NOTES:hardware.
