# A2.09.02 Mailbox: the ATOMIC_LOCK question

> A2.09.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** does the RKNanoD have any hardware lock usable between the two cores, in particular the 32 `ATOMIC_LOCK` registers that
Rockchip mailboxes of sister chips (rk3368/rk3399) carry at offset 0x100? **Answer:** unknown. No semaphore or spinlock block appears
anywhere in the TRM (address map, GRF, PMU, CRU chapters); the mailbox has no TRM chapter; LDREX/STREX are not atomic between the
cores (no global monitor; a device test of 2026-11-25 as the hardware notes record it, no kernel record); bit-band writes assert HMASTLOCKS but only for the peripheral alias region and the matrix's
obedience is undocumented. Test MB1 decides whether the mailbox instance has test-and-set lock registers. Until then MUNIX uses **no lock**:
one writer per word, SPSC rings, barriers; Peterson's two-party lock exists only as an unused fallback. Status: absence of other locks
**SETTLED**; ATOMIC_LOCK **[U]** (MB1); the no-lock design **SETTLED as direction** (no locks needed) regardless of MB1's answer.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020902-1 | No hardware semaphore or spinlock in the address map, GRF, PMU or CRU chapters | [V] | TRM-RKNanoD-1.0 ch2.1, 3, 4, 5 (absence) |
| F.020902-2 | Sister-chip Rockchip mailboxes have 32 lock registers: Linux patch 2015 `MAILBOX_ATOMIC_LOCK(x) (0x100 + (x)*8)`, "32 lock registers for software to use to indicate whether mailbox is occupied"; the rk3399 register crate lists 0x100 + 4n | [S] | Linux patch 2015 · rk3399-rs 0.1.2 |
| F.020902-3 | Whether the RKNanoD's instance has them is unknown; nothing of 0x50-0xFF is known either | [U] | — |
| F.020902-4 | LDREX/STREX between cores are not atomic: the core only offers EXREQ/EXRESP pins; the chip must add the monitor, and ours doesn't | [V] [S] | ARM-DDI0337H ch12, A.7, A.8 · NOTES:hardware (device test 2026-11-25; no kernel record) |
| F.020902-5 | A bit-band write is turned by the core into read + write with **HMASTLOCKS** asserted ("a transaction that must be atomic on the bus … only for bit-band writes"); usable only in 0x4000_0000-0x400F_FFFF (no RAM: RAM is in the Code region, whose DCode bus has no lock signal); whether the RKNanoD matrix obeys HMASTLOCKS is undocumented | [V] [U] [M] | ARM-DDI0337E (r1p1) tables A-7, A-8 (the r2p0 TRM DDI 0337H has no signal appendix: applicability to r2p0 [D]) · TRM-RKNanoD-1.0 fig. 2-1 · matrix · REC:T34 |
| F.020902-6 | CRU/GRF writes from both cores are safe for *different* bits (bits 31:16 write mask); not a test-and-set | [V] | TRM-RKNanoD-1.0 ch3.7, ch4 |
| F.020902-7 | Peterson's two-party lock works in plain RAM with single-copy atomic word stores and a barrier between the store and the load of the other flag: `flag[me] = 1; turn = other; DMB; while (flag[other] && turn == other);` … `DMB; flag[me] = 0`; used between an M4 and an M0 elsewhere | [D] [S] | NXP LPC4370 forum thread |
| F.020902-8 | The bridge between the domains does not seem to post writes: a store across it costs almost as much as a load at 48 MHz (core A 7.76 vs 8.37 cycles, core B 8.65 vs 9.41); at 100/200 MHz the gap widens (core B 5.76 vs 7.26 at 100 MHz; 8.66 vs 10.40 at 200 MHz with the response cycle), which weakens "not posted"; T10 row table in A2.02.04 | [M] [D, weak] | REC:T10 2026-12-21/22 |



## 3. Derivation
**D1. Why MUNIX needs no lock.** Every shared word has one writer for its life or its ownership phase (S5); the primitives single-writer
word, SPSC ring, seqlock snapshot, ownership token, request slot and doorbell each have correctness proofs under ARMv7-M ordering with
DMB/DSB only (C3.07.04 P1: the single-writer word (publish / observe)-C3.07.10 P7: the mailbox as a doorbell); consensus number 1 of plain loads/stores between the cores means no wait-free consensus is
possible anyway (C3.07.02 Theorem: the cross-core consensus number is 1), so the design avoids consensus. A hardware lock would only replace the Peterson fallback. ∎

**D2. What MB1 would show.** If the registers exist with rk3368 semantics, a read returns the previous state and sets the flag
(test-and-set), a write of 0 releases: first read 0, second read 1, after write 0 the next read 0. A bus fault or constant 0 means no
locks. Any other pattern is documented as found.

**D3. If Peterson is ever used**: hold it with interrupts masked, a few words long, with a timeout and an owner field, because
core B can be reset while holding it; put lock words in SYSRAM or PMU-SRAM, not HIGHRAM (lost / unreachable with PD_HIGH off); if the
bridge posted writes (F.020902-8 says it seems not to), `DMB` alone would not suffice — safe form: read the own flag back once before
looking at the other's. Core A clears flag[B] after a core-B kill.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020902-1 | There is no global exclusive monitor (LDREX/STREX not atomic across cores) and the mailbox locks are unverified: no hardware-backed lock between the cores is known | D1 | 0 (no lock code) [D] | deadlock / priority problems of locks across a killable core | SETTLED (forced by F.020902-4; direction C-1) | C3.07.02 consensus number 1; C3.07 cross-core |
| R.020902-2 | If the 0x100+ region holds hardware locks, a write may seize one that nothing releases (no documented release path) | F.020902-3 | 0 [D] | a stuck lock | WORKING (until MB1) | C1.01.08 mailbox |
| R.020902-3 | Whether the matrix obeys HMASTLOCKS on bit-band writes is undocumented: a bit-band write shared by both cores may lose bits | F.020902-5 | 0 [D] | lost bits | WORKING (until T.02.113-W) | C3.07 |
| R.020902-4 | A software lock between the cores must survive one side being killed mid-section: only a bounded, owner-tagged, kill-cleared algorithm (Peterson) works without hardware help | D3 | ≈ 3 words of RAM + ≈ 20-40 cycles per acquisition (with cross-core accesses) [D] | a lock held by a dead core | WORKING | C3.07.11 P8 Peterson fallback |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020902-1 | Core B reset while holding a (fallback or hardware) lock | core A clears it after kill | — |
| E.020902-2 | MB1 shows locks but with unknown reset semantics across a core-B reset | lock words reset with the mailbox reset (0x1E) only? test before use | T.02.280-D |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020902-1 | Replace the Peterson fallback by a hardware lock (if MB1 passes) | fewer words, no turn variable, one APB read per attempt (~80 ns) | mailbox must be powered (PD_HIGH on) to use it | low until MB1 | T.02.280-D | pending in C3.07.11 (only if MB1 passes) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020902-1 | mutual exclusion | LDREX/STREX used across cores (not atomic) | none | none | never use exclusives across cores (F.020902-4) |

## 8. Protection and security
A hardware lock region, if it exists, is writable by any native code on either core (no privilege check on SoC blocks): a hostile core B
could seize every lock. Lock-free design (R.020902-1) leaves no such lever.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| MB1: core A, PD_HIGH on, fault handler armed: read 0x4011_0100 twice, write 0, read twice; same at 0x104 and 0x108 | T.02.280-D | bus fault / constant 0 (no locks), or a test-and-set pattern (first read 0, second 1; write releases) | anything else: document as found | whether a real inter-core lock exists (replaces Peterson) |
| (1) both cores run Peterson around `counter++` in SYSRAM0, 1,000,000 times each; (2) each core toggles its own bit of a stopped PWM0 channel's period register through the bit-band alias 1,000,000 times (control: plain RMW must lose some) | T.02.113-W (home [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md)) | (1) 2,000,000; (2) 0 lost | any other number / a loss | Peterson correctness here; HMASTLOCKS obeyed |



## 10. Cross-links
- Up: [A2.09.01 Mailbox: registers and semantics](01-registers-and-semantics.md), [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) (bit-band), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (exclusives are local).
- Down: C3.07.02 Theorem: the cross-core consensus number is 1 (consensus number 1), C3.07.11 P8: Peterson's two-party lock (fallback, no user) (Peterson fallback), R1.05.01 Fact-level corrections (fact-level corrections register).
- Sideways: [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) (absent hardware).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, ARM-DDI0337H, REC:M3, REC:T34, REC:T10, NOTES:hardware.
