# A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register

> A2.02.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** can bit-banding give MUNIX atomic bit operations or a cross-core lock on this chip? **Answer:** **no RAM bit-banding exists**:
the Cortex-M3's SRAM bit-band region is 0x2000_0000-0x200F_FFFF and the RKNanoD puts nothing there (all RAM sits in the Code region, whose
DCode bus has no lock signal). The peripheral region 0x4000_0000-0x400F_FFFF covers only I2S0 … PWM0; its alias at 0x4200_0000 reads work on
this chip, writes are untested. A bit-band **write** is a read-modify-write of the whole register that re-writes every other bit with the value
just read; the core marks it HMASTLOCKS so other masters stay out (whether the matrix honours that is undocumented), but the lock does not stop
the peripheral's own logic. On write-1-to-clear flags, read-sensitive fields or hardware-updated bits it corrupts state. And even a perfectly
locked bit write is only an atomic write, not a test-and-set: it cannot raise the cross-core consensus number above 1. The kernel needs no
bit-band addresses: the CRU/GRF write masks and one owner per register cover the useful cases (munix@8e4d7b4 defines the alias macro but uses
it only in the T0 probe image). Status: **SETTLED** [V TRM fig. 2-1, Cortex-M3 TRM §12.10, table A-7/A-8; M REC:T34 alias reads];
matrix lock and alias writes **[U]** (T.02.113-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020209-1 | ARMv7-M bit-band: SRAM region 0x2000_0000-0x200F_FFFF aliased at 0x2200_0000; peripheral region 0x4000_0000-0x400F_FFFF aliased at 0x4200_0000; alias address = alias base + (byte offset × 32) + (bit × 4) | [V] | v7M B3.1 · ARM-DDI0337H §12.10 |
| F.020209-2 | The RKNanoD places nothing at 0x2000_0000-0x3FFF_FFFF: RAM bit-banding (and FPB remap) are impossible | [V] | TRM-RKNanoD-1.0 fig. 2-1 · NOTES:specs |
| F.020209-3 | The peripheral bit-band region holds I2S0, I2S1, I2C0-2, SPI0/1, ACODEC, UART0-2, SARADC, TIMER, PWM0 (0x4002_0000-0x400F_FFFF); PWM1, MAILBOX, WDT, UART3-5, GPIO0/1 and CRU (0x4010_0000+) get **no** alias; 0x4000_0000-0x4001_FFFF is empty | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020209-4 | Alias **reads** at 0x4200_0000 + … work; alias writes untested | [M] | REC:T34 |
| F.020209-5 | A bit-band write is turned by the core into read + write of the whole register, asserting **HMASTLOCKS** ("a transaction that must be atomic on the bus … only for bit-band writes") on the System bus | [V] | ARM-DDI0337H §12.5.2, §12.10, table A-8 |
| F.020209-6 | The DCode bus (which carries all RAM data here) has no lock signal at all | [V] | ARM-DDI0337H table A-7 |
| F.020209-7 | Whether the RKNanoD's matrix honours HMASTLOCKS is not documented | [U] | TRM-RKNanoD-1.0 ch1, 2, 4, 7 |
| F.020209-8 | The stock firmware never uses alias addresses; CRU and GRF registers have per-bit write masks instead | [V] | stock-V1.7.8 · TRM-RKNanoD-1.0 ch3.7, ch4 |
| F.020209-9 | No hardware semaphore, spinlock or global exclusive monitor exists; LDREX/STREX exclude only the own core | [V] [S] | TRM-RKNanoD-1.0 absence · NOTES:hardware (device test 2026-11-25; no kernel record) |



## 3. Derivation
**D1. What a bit-band write does to a register.** By F.020209-5 the write is `r = read(reg); write(reg, r with bit b set/cleared)`.
Every other bit is re-written with the value just read. Hence: on registers with write-1-to-clear flags it clears every flag that read as 1;
on registers whose read has a side effect (FIFO data, read-to-clear status) it consumes data; on registers the hardware updates between the
read and the write it loses the hardware's change. HMASTLOCKS only keeps *other masters* out of the pair, not the peripheral's own logic [D].

**D2. Why no RAM bit-banding.** F.020209-2: the region is empty; and even if RAM were there, RAM data here travels on DCode,
which has no lock (F.020209-6).

**D3. Why bit-band cannot build a cross-core lock beyond Peterson [D].** Even if the matrix honours HMASTLOCKS (T.02.113-W row 2 passes), a
bit-band write returns nothing: it is an atomic *write* of one bit, not a read-modify-write that reports the old value. Objects whose only
operations are reads and (atomic) writes have consensus number 1 [S Herlihy, "Wait-free synchronization", ACM TOPLAS 13(1), 1991]; so no
wait-free two-party test-and-set can be built from them, exactly as with plain words (theorem home C3.07.02 Theorem: the cross-core consensus number is 1). What a locked bit write does
give is lost-update-free sharing of **different bits of one register** by two writers, which the CRU/GRF write masks already give where it
matters (F.020209-8). Mutual exclusion from plain reads and writes is possible with Peterson's algorithm (fallback home C3.07.11 P8: Peterson's two-party lock (fallback, no user)), which needs
only single-copy atomic word stores and a `DMB` — and it is that algorithm, not bit-banding, that row 1 of T.02.113-W proves on silicon.

**D4. The useful cases are covered better.** A single control bit shared by two writers → CRU/GRF masks; everything else → one
owner per register. Cost of not using bit-band: none.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020209-1 | A bit-band write is a read-modify-write of the whole register that re-writes every other bit (W1C flags cleared, read-sensitive data consumed, hardware updates lost); so the kernel uses no bit-band alias addresses: one owner per register, CRU/GRF write masks for shared bits | D1, D3, D4 | 0 RAM · 0 code · at most one instruction more per bit update (a masked write) · battery 0 | flags cleared, FIFO data consumed, hardware updates lost (C.020209-1) | SETTLED (forced by F.020209-5 and D1) | B5.00.03 register-ownership table of the door; C1.01.01 driver contract template |
| R.020209-2 | Bit-band writes are never used to share a register between the cores, even after T.02.113-W passes, unless a documented need appears; cross-core sharing uses single-writer words | D3 | 0 · 0 · 0 · 0 | a false sense of atomicity | SETTLED (forced by D3: a locked bit write is not a test-and-set) | C3.07.04 P1 single-writer word; C3.07.18 exclusives ban |
| R.020209-3 | Address checkers treat the alias window 0x4200_0000-0x43FF_FFFF as peripheral space (reject for apps and core-B-facing pointers) | F.020209-1 | RAM 0 · code: one more range compare per checked pointer (≈ 2 cycles) · battery 0 | a wild pointer into the alias window rewrites a whole peripheral register | WORKING (with [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md) R.020202-3) | C5.03.02 checker guarantees; C1.02.01 syscalls (pointer checks) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020209-1 | A bit-band write issued anyway (ported code, a wild pointer) | corrupts W1C/read-sensitive/hardware-updated registers (C.020209-1) | — |
| E.020209-2 | Alias address for a block above 0x400F_FFFF (e.g. CRU at 0x4018_0000 → 0x4200_0000 + 0x18_0000 × 32 = 0x4500_0000+) | outside the alias-capable range: no alias exists; behaviour of that address unknown (hole) | T.02.004-D ([A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md)) |
| E.020209-3 | Bit-band read of a read-to-clear status bit | reads the whole register from the peripheral: clears every flag in it | — |



## 6. Optimisations
None worth doing: bit-banding saves at most one instruction per bit update on 0x4002_0000-0x400F_FFFF and adds corruption risks; the masks and
shadows (R.020205-2 in [A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md)) are cheaper and safe.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020209-1 | W1C flags, FIFO data, hardware-updated bits of a peripheral register | bit-band write = RMW of the whole register (D1) | none | — | no bit-band (R.020209-1) |
| C.020209-2 | a bit owned by the other core in a shared register | bit-band RMW from both cores if the matrix ignores HMASTLOCKS (lost update) | none | — | never share registers by bit-band (R.020209-2); T.02.113-W row 2 measures it |

## 8. Protection and security
The alias window widens the set of addresses that reach peripheral registers: a checker that rejected only 0x4000_0000-0x400F_FFFF but not
0x4200_0000-0x43FF_FFFF would let a store through that rewrites a whole register (R.020209-3). No security mechanism can be built on bit-band.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| One image, two rows (row 1 also raised as T.01.913-D; referenced from [A2.09.02 Mailbox: the ATOMIC_LOCK question](../09-mailbox/02-atomic-lock-question.md)): (1) both cores run Peterson around `counter++` in SYSRAM0, 10^6 times each; (2) each core toggles its own bit of a stopped PWM0 channel's period register through the alias 10^6 times and checks its bit after each write; control row: plain read-modify-write must lose some | T.02.113-W | (1) 2,000,000; (2) 0 lost, control loses some | (1) any other number → theorem SC-DMB wrong: stop and re-examine its assumptions (C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports); (2) any loss → the matrix ignores the lock: no bit-band sharing (already the rule); alias write with no effect → alias writes not wired | Peterson fallback validity; HMASTLOCKS; alias writes |



## 10. Cross-links
- Up: [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](01-topology.md) (Code-region placement), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (F.020113-21 points here), [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) (address map).
- Down: C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR (single-core primitives), C3.07.02 Theorem: the cross-core consensus number is 1 (consensus number 1), C3.07.11 P8: Peterson's two-party lock (fallback, no user) (Peterson fallback).
- Sideways: [A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md) (APB byte lanes), [A2.09.02 Mailbox: the ATOMIC_LOCK question](../09-mailbox/02-atomic-lock-question.md) (mailbox ATOMIC_LOCK question), [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md) (CRU write masks), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) (GRF write masks).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, TRM-RKNanoD-1.0, REC:T34, stock-V1.7.8, REC:M3, munix@8e4d7b4, NOTES:hardware, NOTES:specs.
