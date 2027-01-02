# A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build

> A1.09.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What can two Cortex-M3 cores with no global exclusive monitor, no cache and five single-ported RAMs build together, and what can they provably not
build?
**Answer.** The architecture promises almost no ordering between Normal accesses, but this chip's facts (no copies of any RAM word, one port per RAM, DMB waits for bus
responses, a bridge that most likely does not post writes) give **sequential consistency for aligned word accesses separated by DMB** (theorem SC-DMB). Every
cross-core primitive is a read/write register, so by Herlihy the **cross-core consensus number is 1**: no wait-free test-and-set, swap, fetch-and-add, CAS or
multi-producer queue exists; only blocking locks (Peterson). Consensus 1 allows what message passing needs: single-writer words, **Lamport's SPSC ring** (proved safe,
wrap-proof, kill-tolerant; bounded model checks agree), seqlocks, ownership tokens, request slots and doorbells. Lost wake-ups are excluded by three lemmas, the third
only when the sleeper re-checks **its own** condition under the mask.
**Status:** WORKING (no global monitor [M], single ports [V], proofs [D]; the non-posting bridge and the sub-word write mechanism [U], T.02.103-W, T.02.134-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010907-1 | ARMv7-M gives no ordering between two Normal accesses without a barrier (figure A3-8: every Normal cell "−"); writes to Normal memory are not multi-copy atomic; exclusives on non-shareable memory synchronise processes on the same processor only | [V] | DDI 0403E A3.7.2, A3.5.3, A3.7.1 |
| F.010907-2 | Single-copy atomicity is per aligned word; unaligned accesses are split; LDM/STM/PUSH/POP are interruptible-continued (ICI) and "not suitable for writes for the purpose of software synchronization" | [V] | DDI 0403E A3.5.3; DDI 0337G § 12.4; DDI 0337H p. 3-20 |
| F.010907-3 | Two Cortex-M3 r2p0 (CPUID 0x412FC230), in-order 3-stage, no cache, no MPU (DREGION 0), loads not executed speculatively. (home: [A2.01.01 Identity and build options of the two cores](../../chip/01-cortex-m3-cores/01-identity-and-options.md)) | [M REC:T0 2026-11-25, REC:M3 2026-11-25, 48 MHz, one unit] + [V] | REC:T0; REC:M3; DDI 0337G §§ 1.3-1.5 |
| F.010907-4 | All RAM lies in the Code region; data accesses go over DCode marked cacheable, non-bufferable, non-shareable (hard-wired); peripherals over the System bus; the SCS over the private PPB (Strongly-ordered, per core) | [V] | DDI 0403E B3.1 tables B3-1/B3-2; DDI 0337G § 12.4.2 |
| F.010907-5 | One-entry write buffer for buffered stores to DCode and System, used only when the slave waits the data phase; "if the write buffer is full, subsequent accesses to the bus stall until the write buffer has drained"; DMB and DSB wait for it; it is real here (a store to an empty address faulted imprecisely 6 instructions late); ACTLR.DISDEFWBUF switches it off | [V] + [M REC:T31 2026-12-29, one unit] | DDI 0337G § 12.11, § 4.3.1; REC:T31 |
| F.010907-6 | Barriers cost 1 + B cycles, B = the cycles to finish outstanding accesses; LDREX/STREX 2 cycles each, CLREX 1 | [V] | DDI 0337H t3-1 |
| F.010907-7 | The core has only a local exclusive monitor plus EXREQ/EXRESP side-band pins; a global monitor must be added by the chip; the RKNanoD has none: STREX succeeded after the other core's store in 4 RAMs | [V] + [M REC:M3 2026-11-25, 48 MHz, one unit] | DDI 0337G § 12.4.1, § 12.5.4; REC:M3 |
| F.010907-8 | Five RAMs, one AHB port each, single-port macros. (home: [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../../chip/02-bus-matrix-and-bridges/01-topology.md)) | [V] | RKNanoD TRM V1.0 fig 12-1, § 12.2 |
| F.010907-9 | No hardware semaphore, spinlock, global monitor, firewall or per-master filter. (home: [A2.28.01 What the chip lacks for security](../../chip/28-absent-security-hardware/01-what-the-chip-lacks.md)) | [V] (absence) | RKNanoD TRM V1.0 ch2.1, ch3, ch4, ch5 |
| F.010907-10 | Mailbox at 0x40110000: 4 channels per direction, each one CMD word, one DAT word and one status bit (write 1 to clear) raising a level-high IRQ (lines 9-12) on the receiving core only; a second write overwrites; with core B in reset no write raised a status bit; CMD-then-DAT doorbells work both ways with core B running; which of the two writes raises the bit is unknown. (home: [A2.09.01 Mailbox: registers and semantics](../../chip/09-mailbox/01-registers-and-semantics.md)) | [V] + [M REC:M3 2026-11-25, REC:M3b 2026-12-22, one unit] · [U] which write | RKNanoD TRM V1.0 ch1.1, § 2.3; REC:M3; REC:M3b |
| F.010907-11 | CRU/GRF registers mask each store by bits 31:16; DMAC `ChEnReg` has write-enable bits in its upper byte; channel registers have none; bit-band writes are read-modify-writes marked HMASTLOCK on the System bus, only for 0x40000000-0x400FFFFF; whether the matrix honours the lock is unknown | [V] · [U] lock | RKNanoD TRM V1.0 § 3.7, ch4, § 8.3; DDI 0337G § 12.10, t A-8 |
| F.010907-12 | Measured costs in cycles (core A at 48 / 200 MHz; core B at 48 / 100 MHz): core A SYSRAM0 load/store 1.24/1.11 · 2.27/1.25; core A HIGHRAM1 load/store 9.37/8.75 · 14.5/13.76; core A APB load 4.12 · 15.5 (≈ 2 pclk at APB = hclk/2 and hclk/8); core A IRQ entry+exit / two tail-chained 21.0/30.0 · 26.0/37.0; core B own HIGHRAM1 load 1.25 · 1.25; core B SYSRAM0 load/store 9.41/8.65 · 7.26/5.76; core B APB load/store 12.41/8.70 · 12.1/7.63; core B at 200 MHz with the response cycle: own HIGHRAM 2.25, SYSRAM0 load 10.4 / store 8.7. (home: [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md), [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../../chip/01-cortex-m3-cores/03-measured-cycle-table.md)) | [M REC:T10 R1 2026-12-21, R2 2026-12-22, one unit, room temperature] | REC:T10 rows A, F1-F4, G0-G4, H |
| F.010907-13 | A bridge store costs almost what a load costs at 48 MHz (8.75 vs 9.37; 8.65 vs 9.41), which suggests the bridge does not post writes; the larger store/load gap at 100 and 200 MHz (5.76 vs 7.26; 8.7 vs 10.4) weakens that reading | [D, weak] from [M] | F.010907-12 |
| F.010907-14 | Mailbox echo round trip core A → B → A: 42.2 µs min, 42.9 µs avg (both cores at 48 MHz). Core B start: release → first instruction 1.3 µs, → READY posted 45.3 µs at core B 48 MHz; 0.4-0.8 / 21.5-22.0 µs at 100 MHz; 0.4-0.9 / 17.5-18.0 µs at 200 MHz (the time to READY is the dispatcher's own start, so it changes with the build: an earlier build reached READY in 36.2 µs at 48 MHz) | [M REC:M3 2026-11-25, 48 MHz] · [M REC:T10 R2 2026-12-22, core B 48 / 100 / 200 MHz, five starts, one unit] | REC:M3; REC:T10 R2 (start split) |
| F.010907-15 | WFI wakes on a pending interrupt even with PRIMASK set | [V] | DDI 0403E B1.5.19 |
| F.010907-16 | On one core a processor sees its own accesses in program order ("uniprocessor semantics"); the local monitor is cleared on every exception entry and exit | [V] | DDI 0403E A3.7.2, A3.4.4 |
| F.010907-17 | Erratum 838469: a handler ending with a slow store, then return, can run twice; cure: DSB after the last store | [V] | Cortex-M3 SDEN v4 (838469) |
| F.A10907-1 | Bounded model checks (TLA+/TLC, exhaustive for small constants) of the SPSC ring find no lost, duplicated, reordered, torn or early-read record and keep H − T ≤ N with the counters wrapping, for N ∈ {1, 2, 4, 8}, under the architectural, the split-bus and the strict memory models; they fail, as intended, with N equal to the counter modulus, with an absolute (non-modular) full test, and (architectural model only) without the producer's DMB or either consumer DMB | [D] (bounded model check) | § 3.5; our model-check report |
| F.A10907-2 | The same checks find that a wait which tests its own condition **before** masking and then re-checks only another ring under the mask can sleep with its data already present and no doorbell pending (reached in 17 steps, also under the strictest memory model); only a periodic interrupt ends such a sleep; with the waiter's own condition re-checked after `CPSID i` the property holds without any periodic interrupt | [D] (bounded model check) | § 3.8; our model-check report |

## 3. Derivation

### 3.1 Theorem SC-DMB: sequential consistency at the RAM ports
**Claim.** If every cross-core access is an aligned word access, and every pair of a core's accesses whose order matters is separated by a DMB, all such accesses behave
as if executed in one total order respecting each core's program order (Lamport's sequential consistency, IEEE TC C-28(9), 1979).
**Assumptions.** (a1) No cache or other copy of any RAM word [V F.010907-3]. (a2) Each RAM has one port serving one access per cycle [V F.010907-8]. (a3) A core's DMB
completes only after all earlier accesses got their bus response [V F.010907-5; AHB-Lite: one outstanding transfer per bus]. (a4) A bus response means the access
was performed at the RAM port, i.e. no bridge posts writes [D, weak, F.010907-13; T.02.103-W]. (a5) DMA is not a party (C3.07.16 DMA coherence without a cache).
**Proof sketch.** Give each access the cycle at which its RAM port performs it. By (a2) accesses to one RAM get distinct cycles; accesses to different RAMs may share a
cycle: break ties arbitrarily. That orders all accesses totally. A read returns the last write to that word before it in this order, because by (a1) the port holds the
only copy. For x before y on one core with a DMB between, (a3) + (a4) say x was performed before y was even issued, so x precedes y in the order. Hence the order
respects program order for all DMB-separated pairs and every read sees the latest write: SC. ∎
**What breaks it.** A posting bridge (a4); a store split by misalignment (F.010907-2); a byte write done as a read-modify-write of the whole word in the SRAM converter,
which can lose a neighbour byte the other core wrote between its read and write ([A1.02.01 SRAM cell and array](../02-memory-physics/01-sram-cell-and-array.md) § 3.5, T.02.134-W); the **compiler** moving or merging accesses (the
main reorderer here: `volatile` word accesses and asm barriers with `"memory"`).
**Corollary (cost) [D].** On DCode a later access stalls until the buffered store has drained (F.010907-5) and loads are not speculated, so inside the RAM the hardware
already keeps program order; a DMB adds 1 cycle plus a drain the next access would wait for anyway: DMB ≤ 1 + 8.75 cycles after a bridge store and ≤ 2 after a local
one at 48 MHz; ≤ 1 + 13.76 after a bridge store at 200 MHz (F.010907-12). Its value is the architectural contract and the compiler barrier; the model checks agree that
on one bus the ring needs none of its DMBs, under the architectural model all three (F.A10907-1). Between buses (a RAM store on DCode, then a mailbox store on System)
the TRM does not say whether the second waits: hence **DSB before every doorbell**.

### 3.2 Theorem: the cross-core consensus number is 1
**Claim.** No wait-free test-and-set, compare-and-swap, swap, fetch-and-add or multi-producer queue shared by both cores can be built from the available hardware; locks
can be built, but only blocking ones.
**Proof sketch.** Every cross-core primitive available is a read/write register: RAM words (no global monitor, F.010907-7), mailbox status (set by one side, cleared by
the other; the write returns nothing), CRU/GRF masked stores (atomic per bit, return nothing), bit-band writes (atomic read-modify-write at best, return nothing)
(F.010907-9..-11). Herlihy (TOPLAS 13(1), 1991) proved read/write registers have consensus number 1 and test-and-set, swap, fetch-and-add and queues have 2, so none
has a wait-free implementation from registers. Mutual exclusion from registers is possible (Dijkstra, CACM 8(9) 1965; Peterson, IPL 12(3) 1981) but blocking. SPSC FIFOs
need only consensus 1 (Lamport, TOPLAS 5(2) 1983). ∎
**Escape hatch [D, untested].** A hardware queue with destructive reads shared by both cores is a consensus-2 object: e.g. an unused UART in loopback with its RX FIFO
pre-filled with one byte; each core's read pops atomically, so the reader who gets the byte holds the lock. Cost: one UART reserved and clocked, ≈ 2 pclk per APB access
(8-16 core cycles by clock). Only worth testing if a real lock ever appears (T.05.111-W).
**Consequence: a message-passing multikernel.** Barrelfish (Baumann et al., SOSP 2009) chose explicit messages and per-core state because cache-coherence traffic scales
badly; here the reason is stronger: no hardware could make shared mutable state cheap and safe. Same structure, derived from a different fact. LDREX/STREX and C11
read-modify-write atomics are atomic only against the own core (F.010907-7) and are banned on cross-core objects.

### 3.3 Litmus tests that decide the primitives
[Notation from Alglave et al., "Herding cats", TOPLAS 36(2) 2014; x, y = 0 at start.]

| Test | core A | core B | forbidden result | needed for | barrier used |
|---|---|---|---|---|---|
| MP (message passing) | x=1; y=1 | r1=y; r2=x | r1=1, r2=0 | rings, tokens | DMB on both sides |
| SB (store buffering) | x=1; r1=y | y=1; r2=x | r1=0, r2=0 | Peterson, doorbell suppression, sleep | DMB between store and load, both sides |
| LB (load buffering) | r1=x; y=1 | r2=y; x=1 | r1=1, r2=1 | slot reuse after pop | DMB before the index store (consumer) |

Under SC-DMB all forbidden results are impossible. T.05.106-W runs MP and SB **without** barriers to learn whether the hardware ever shows them; whatever it shows, the
barriers stay (their cost is only the drain, § 3.1).

### 3.4 P1 single-writer word
Writer: `DMB; STR v`. Reader: `LDR`, then `DMB` before dependent loads. Correct by single-copy atomicity (F.010907-2) and SC-DMB; each field fills its own aligned word
(no two writers, cores or DMA, share a word even as bytes). Cost: core A into HIGHRAM1 ≈ 1 + 8.75 cycles at 48 MHz (≈ 1 + 13.76 at 200 MHz); core B local read 1.25
[D]. Linearisable [D]: the single store is the operation's linearisation point.

### 3.5 P2 Lamport's SPSC ring, proved for this chip
**State.** N slots (a power of two), counters H (producer only) and T (consumer only), free-running 32-bit.
**Invariant I:** 0 ≤ (H − T) mod 2³² ≤ N, and slot s holds a published record iff s ∈ {T, …, H − 1} (mod N).
**Producer:** t = T (any past value t ≤ T, T only grows); if H − t < N: write the record into slot H & (N − 1); DMB; H = H + 1.
**Consumer:** h = H (h ≤ H); if h ≠ T: DMB; copy slot T & (N − 1); DMB; T = T + 1.
**Safety [D].** (S1) The producer writes only a free slot: occupied slots number H − T ≤ H − t < N, and slot H mod N is not among T…H − 1 (they are H − T < N consecutive
slots ending at H − 1); a stale t only makes the test stricter. (S2) The consumer reads only a complete record: its load of H observed the store H + 1, and the
producer's DMB put the record stores before it (MP). (S3) The producer never overwrites a slot still being read: the consumer's second DMB puts its record loads before
the T store, and the producer's later write is control-dependent on observing that store; ARMv7-M forbids a store being observed if it would not be written in
sequential execution (A3.7.2), and LB is forbidden by the DMB. (S4) I holds after every step: each side moves only its own counter by 1 and checks the bound first. ∎
The bounded model checks agree for N ≤ 8 with wrapping counters (F.A10907-1).
**Wrap.** With N ≤ 2³¹ (in general N ≤ M/2 for counter modulus M; N = M fails, F.A10907-1), (H − T) mod 2³² equals the true distance because it lies in [0, N]: wrap of
either counter is invisible [D]. Wrap times: PCM frames at 192 kHz 2³² / 192,000 = 6.2 h; input bytes at DSD512 stereo raw 5.6 MB/s: **12.7 min**, so any absolute
comparison of counters is a real bug within one album.
**Liveness.** Each operation is wait-free (bounded steps, no waiting on the peer). **Linearisable [D]:** the push's linearisation point is the H store, the pop's the
T store.
**Kill tolerance [D].** If the producer is reset at any instruction, H is old or new (one aligned word store): the consumer sees a prefix of complete records; a
half-written slot is beyond H and invisible (the model checks agree for a core-B producer with its DMB).
**Cost per 32-byte record, rings in HIGHRAM1 [D from F.010907-12], at 48 MHz:** core A push ≈ 8 × 8.75 + DMB (≤ 9.75) + 8.75 ≈ **88 cycles** with its own H kept privately
and T cached (+9.4 on a refresh); core B pop ≈ **20**; core B push ≈ 20; core A pop ≈ 9.4 + 1 + 8 × 9.37 + 1 + 8.75 ≈ **95 cycles**. At 200 MHz with the response
cycle the core-A figures scale with the 200 MHz rows (push ≈ 8 × 13.76 + 14.76 + 13.76 ≈ 139; pop ≈ 14.5 + 1 + 8 × 14.5 + 1 + 13.76 ≈ 146); at 144 MHz (T-144)
no row is measured and crossings may not be converted by ratio ([U], T.02.101-W). Byte-stream rings are the same proof with bytes or frames as records; copies crossing
the wrap split into two runs.

### 3.6 P4 seqlock, P5 ownership token, P6 request slot
**Seqlock.** Writer: s = s + 1 (odd); DMB; fields; DMB; s = s + 1 (even). Reader: s1 = s; DMB; copy; DMB; s2 = s; accept iff s1 == s2 and even. *Proof [D]:* if accepted,
no writer store to s happened between the reads (s only grows, one writer), so by SC-DMB no field store was performed between them (each lies between two s stores in
the writer's order): the copy equals one consistent state. ∎ Language-level subtleties: Boehm, MSPC 2012. Bounded retry: k = 6 words read by core B across the bridge
≈ (k + 2) × 9.4 + 2 ≈ 77 cycles = 1.6 µs at 48 MHz (≈ 60 cycles = 0.6 µs at 100 MHz); with a writer updating at most every ≈ 1 ms, P(retry) ≲ 1.6 × 10⁻³; after 4 failed
tries, or s odd beyond a timeout, the writer is dead (a reset mid-write leaves s odd).
**Ownership token.** Only the current owner writes the buffer and the `owner` word; hand-over: data; DMB (DSB if the new owner is told by doorbell or is a DMA);
owner = next. *Proof:* the token has one writer in every phase, so it is a P1 word per phase; the data follows by MP. Core A is the authority and takes back every token
after a kill.
**Request slot.** Client fills fields, DMB, req = req + 1, doorbell; server sees req ≠ done, DMB, reads, serves, answers, DMB, done = req, doorbell. Two P1 words, one
writer each; the client must not touch fields while req ≠ done; the server answers every request (also "0 bytes" on flush, card removal or error) or the client waits
until its timeout.

### 3.7 P8 Peterson's two-party lock (fallback only)
`flag[me] = 1; turn = other; DMB; while (flag[other] && turn == other) ;` … `DMB; flag[me] = 0`. Mutual exclusion and bounded bypass (each side waits at most one critical
section of the other) hold under SC (Peterson 1981), hence under SC-DMB; the DMB is the SB fence. Conditions: words in SYSRAM or PMU-SRAM (both cores reach them),
interrupts masked while held, a hold-time bound, an owner field; after killing core B, core A clears flag[B]. Uncontended acquire [D]: core A ≈ 2 × 1.11 + 1 + 2 × 1.24 ≈
6 cycles; core B ≈ 2 × 8.65 + drain + 2 × 9.41 ≈ 37 cycles at 48 MHz (≈ 27 at 100 MHz). No planned user (T.02.113-W is its device proof).

### 3.8 Lost wake-ups: three lemmas
**Lemma D1 (doorbell after publication).** Sender: publish (P2), DSB, write CMD/DAT. The status bit can rise only after the DSB finished, i.e. after the ring stores were
performed (a3, a4); the receiver's ring loads happen after its interrupt, hence see the data. ∎
**Lemma D2 (clear before read).** Receiver: clear status, **DSB**, then load H. Case 1: the next doorbell's status rose before the clear → its data was published before
(D1) and the load after the clear sees it. Case 2: it rose after the clear → the IRQ pends again and the handler runs again (maybe for nothing). Without the DSB, the
clear store (System bus, ≈ 8.7 cycles at 48 MHz) can still sit in the write buffer while the H load (DCode) is performed: the load sees old H, then the clear lands and
erases a doorbell that came between: **lost wake-up**. So the DSB is a correctness requirement (also the cure for erratum 838469, F.010907-17) under the architectural
model; if exception return drains the buffer ("interrupt processing is a memory barrier operation", DDI 0337G § 12.11) the model checks find it redundant on the split
bus. ∎
**Lemma D3 (sleep).** `CPSID i; if (the sleeper's own condition still says wait): DSB; WFI; CPSIE i`. An interrupt pending after the check wakes WFI although PRIMASK is
set (F.010907-15), so check and sleep are atomic against the doorbell. ∎ **Condition:** the check under the mask must be the condition the caller waits on. A wait that
tests its data before masking and re-checks only another ring under the mask can sleep with its data present and no doorbell pending; a periodic interrupt (e.g. a
1 ms tick) then bounds the delay, and without one it hangs until an unrelated doorbell (F.A10907-2). A sleep with BASEPRI raised instead of PRIMASK has no such guarantee
(C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB).
**Doorbell suppression (SB).** Producer: publish H, DMB, load the consumer's `sleeping` word; ring only if it may sleep. Consumer: store `sleeping = 1`, DMB, load H, sleep
only if still empty. With both DMBs at least one side sees the other's store: either the producer rings or the consumer does not sleep [D, SC-DMB].

### 3.9 Single-core primitives (task ↔ ISR, ISR ↔ ISR)

| Need | primitive | cost | proof idea |
|---|---|---|---|
| one writer, other reads | plain word + compiler barrier | 0 | uniprocessor order (F.010907-16) |
| read-modify-write | LDREX; op; STREX; retry | 2 + 1 + 2 + 1 ≈ 6 | monitor cleared on exception entry/exit: an intervening ISR makes STREX fail; ≤ 1 retry per interrupt |
| multi-word | BASEPRI raise / restore | 1 + 1 (+ ISB 1 + refill when lowering, only to take a pending IRQ at once) | masked levels cannot run |
| SPSC ISR → task | P2 without DMB, with compiler barriers | ≈ 10 | same proof, one observer |
| 64-bit counter | read hi, lo, hi again; retry if hi changed | 3 loads | the low word can wrap only once per window |

Never rely on LDM/STM/LDRD being atomic (ICI, F.010907-2).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010907-1 | With no global monitor (F.010907-7) a read-modify-write by two cores silently loses updates: no read-modify-write object may be shared between the cores; every shared word has exactly one writer core for its life or its ownership phase. The theorem's application: C3.07.02 Theorem: the cross-core consensus number is 1, R1.04.04 ADR: no cross-core locks; message passing and single writers. | § 3.2 | RAM: one word per writer per field · code 0 · cycles 0 · battery 0 | silent lost updates | SETTLED (forced by F.010907-7, F.010907-9) |
| R.010907-2 | LDREX/STREX and C11 read-modify-write atomics are atomic only against the own core: they are banned on cross-core objects; a build check lists every LDREX/STREX in both images against a list of core-local objects. The ban: C3.07.18 The exclusives ban: no LDREX/STREX or C11 RMW atomics on cross-core objects. | § 3.2; F.010907-7 | RAM 0 · code 0 on the device (build check) · cycles 0 · battery 0 | silent non-atomicity | SETTLED (forced by F.010907-7) |
| R.010907-3 | Consensus 1 leaves only register-built structures (§ 3.2): cross-core structures are single-writer words, SPSC rings, seqlocks, ownership tokens and request slots; Peterson only as a blocking fallback. The preference order and each protocol: C3.07.04 P1: the single-writer word (publish / observe) … C3.07.11 P8: Peterson's two-party lock (fallback, no user). | §§ 3.4-3.7 | RAM per structure (a ring: N × record + 2 words) · code ≈ 50-100 B per primitive · cycles per record as § 3.5 (core A push ≈ 88, core B pop ≈ 20 at 48 MHz) · battery ∝ | unproven or blocking protocols | WORKING |
| R.010907-4 | Atomicity is per aligned word and sub-word writes may be read-modify-writes in the converter: each single-writer field fills its own aligned 32-bit word; static asserts on alignment and size; never `packed`. The rule: C3.07.04 P1: the single-writer word (publish / observe). | § 3.1 (breakers); F.010907-2 | RAM: up to 3 B padding per field · code 0 · cycles 0 · battery 0 | torn or lost values | SETTLED (forced by F.010907-2) |
| R.010907-5 | ARMv7-M orders nothing without barriers (F.010907-1): producer payload, DMB, index; consumer index, DMB, payload, DMB, index; DSB before a doorbell, a DMA start or WFI. The ring: C3.07.05 P2: the SPSC ring (Lamport) with free-running counters. | §§ 3.1, 3.5 | RAM 0 · code ≈ 2 B per barrier · cycles 1 + drain per barrier (≤ 9.75 after a bridge store at 48 MHz, ≤ 14.76 at 200 MHz) · battery ≈ 0 | MP/LB violations; architecturally unordered accesses | WORKING ((a4) [U], T.02.103-W) |
| R.010907-6 | A clear still in the write buffer can erase a later doorbell, and a sleep that re-checks another condition can sleep on present data: a doorbell receiver clears status, DSBs, then reads the ring; every sleeper masks with PRIMASK, re-checks its own condition, DSBs and WFIs. The proofs' application: C3.07.15 Sleeping on a ring without losing a wake-up; doorbell suppression, C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB. | § 3.8 | RAM 0 · code ≈ 10 B per wait · cycles DSB (1 + ≤ 8.7 at 48 MHz) per doorbell IRQ + 1-2 loads per sleep · battery 0 | lost wake-ups (bounded only by a periodic tick, or hangs) | WORKING |
| R.010907-7 | Counter wrap is invisible only with modular arithmetic and N ≤ M/2 (§ 3.5; an absolute test fails at the first wrap): free-running 32-bit counters, power-of-two N ≤ 2³¹, index = counter & (N − 1) at use, differences as (uint32_t)(a − b), comparisons as (int32_t)(a − b) < 0; debug builds start counters at 0xFFFF0000. The ring: C3.07.05 P2: the SPSC ring (Lamport) with free-running counters. | § 3.5 | RAM 0 · code ≈ 2 B per use (AND) · cycles 1 per use · battery 0 | wrong full/empty within one album (12.7 min wrap at DSD512) | SETTLED (forced by F.A10907-1 with § 3.5) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010907-1 | The compiler caches an index in a register, merges or reorders stores | `volatile` word accesses, asm barriers with `"memory"` | — |
| E.010907-2 | A C11 read-modify-write atomic or a library lock on shared memory | the build check over both images | — |
| E.010907-3 | LDM/STM interrupted and continued | never used for synchronisation | — |
| E.010907-4 | A 64-bit value shared across cores | torn: 32-bit counters or a seqlock | — |
| E.010907-5 | Two writers in one word as bytes | forbidden (R.010907-4) | T.02.134-W |
| E.010907-6 | Producer reset mid-push / mid-seqlock / holding Peterson / holding a token | ring prefix property; seqlock dead-writer timeout; core A clears flag[B]; core A takes all tokens | — |
| E.010907-7 | Counter wrap | invisible with R.010907-7 | — |
| E.010907-8 | The receiver reads the ring before its clear lands; a producer suppresses a doorbell with a stale T | D2's DSB; the SB protocol or always ring | — |
| E.A10907-1 | A core-B data wait (input bytes, a read answer) tests its condition before masking and then sleeps in a routine that re-checks only the command ring | re-check the waiter's own word after `CPSID i` (1-2 loads per sleep); never rely on a periodic tick as the wake | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010907-1 | Keep the own index privately; cache the peer's index and refresh only at apparent full/empty (FastForward / MCRingBuffer: Giacomoni 2008, Lee 2009) | −9.4 core-A cycles per push at 48 MHz; one cross read per batch | RAM one word · code ≈ 10 B · cycles −9.4 per push · battery saves ∝ | C3.07.05 P2: the SPSC ring (Lamport) with free-running counters | WORKING |
| O.010907-2 | Batch k records per DMB + index store | barrier and index cost ÷ k | RAM 0 · code ≈ 0 · cycles −(k − 1)/k of (DMB + index) · battery ≈ 0; the first record waits | C3.07.05 P2: the SPSC ring (Lamport) with free-running counters | WORKING |
| O.010907-3 | Doorbell suppression by the SB protocol | ≈ −40 core-B and ≈ −15 core-A cycles per avoided doorbell; fewer core-B wakes | RAM one word · code ≈ 20 B · cycles one DMB + one cross load per push (≈ 10) · battery saves the avoided wakes | C3.07.10 P7: the mailbox as a doorbell | WORKING |
| O.010907-4 | Consumer-side placement of index and data (w_p·C_p(r) + w_c·C_c(r) minimised over RAMs r) | core B's cost ≈ 20 (HIGHRAM1) vs ≈ 85 (SYSRAM0) cycles per record at 48 MHz | RAM 0 · code 0 (a layout decision at build) · cycles as stated · battery ∝ | C3.07.13 Message passing between the cores, the placement equation, the revocation proof | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010907-1 | a shared counter or flag | a read-modify-write by two cores (no global monitor) | none (silent) | — | R.010907-1, -2 |
| C.010907-2 | ring indices (a peer bug, a stray write, a runaway DMA) | H − T > N observed | an invariant check on every read | kill and restart core B; re-queue at the last confirmed position | R.010907-7; trust rules (C3.07.17 The kernel trusts no value written from the other core) |
| C.010907-3 | a neighbour byte | sub-word writes by two writers with a read-modify-write converter [U] | none | — | R.010907-4 |

## 8. Protection and security

No MPU, no firewall, no global monitor: code on core B can reset core A, rewrite its RAM and program any DMA. Every protocol check above contains **bugs**, not a
compromised core B (core B runs trusted code only). What the protocol layer still guarantees: core A's control flow never depends on a core-B pointer (offsets masked at
use), no double fetch (copy, then validate), bounded waits, and a kill always available from core A (C3.07.17 The kernel trusts no value written from the other core, C3.07.13 Message passing between the cores, the placement equation, the revocation proof). One core's access pattern is visible to
the other as load latency (a covert channel; C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM); no secrets live on core B. No speculation hazards (loads are not speculated). Nothing here persists across a
reset.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does the hardware ever show MP/SB without barriers? | T.05.106-W: 10⁷ litmus runs each, SYSRAM0 and HIGHRAM1 placements, no DMB | 0 for both | non-zero → the barriers are load-bearing, not only contractual (they stay anyway) | § 3.1 corollary |
| Is Peterson correct on silicon? | T.02.113-W: 10⁶ `counter++` per core under P8 | 2,000,000 | other → SC-DMB wrong: stop and re-examine (a3)/(a4) | SC-DMB |
| Does the bridge post writes? | T.02.103-W: core A `STR X` (HIGHRAM1), `DSB`, `STR Y` (SYSRAM0); core B loops `y = Y; x = X` 10⁶ times, counts y = 1 ∧ x = 0 | 0 | any count > 0 → producers read the last index back once before the doorbell (≈ +9 cycles) | assumption (a4) |
| Is a destructive-read FIFO a consensus-2 object here? | T.05.111-W: a UART in loopback, one byte in the RX FIFO, both cores race 10⁶ rounds | exactly one winner per round | two winners → no consensus-2 object; only Peterson | § 3.2 escape hatch |
| Are sub-word writes read-modify-writes in the SRAM converter? | T.02.134-W (see [A1.02.01 SRAM cell and array](../02-memory-physics/01-sram-cell-and-array.md)) | byte stores from both cores to one word never lose a byte | a lost byte | R.010907-4's necessity |
| Crossing costs at 144 MHz (T-144) | T.02.101-W | a row between the 48 and 200 MHz figures, no response cycle | — | § 3.5 costs at T-144 |

## 10. Cross-links

- **Up:** [A1.02.01 SRAM cell and array](../02-memory-physics/01-sram-cell-and-array.md) — single-port macros and how byte writes are done; [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../02-memory-physics/03-single-port-arbitration.md) — one port per RAM and its arbitration; [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../04-buses-and-signals/01-ahb-lite.md) — AHB-Lite: one outstanding
  transfer per bus, the basis of (a3).
- **Down:** C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports — theorem SC-DMB as the kernel uses it; C3.07.02 Theorem: the cross-core consensus number is 1 — consensus number 1 and the single-writer rule; C3.07.03 Litmus tests on this chip: MP, SB, LB, IRIW — the litmus tests;
  C3.07.04 P1: the single-writer word (publish / observe) — P1 single-writer word; C3.07.05 P2: the SPSC ring (Lamport) with free-running counters — P2 SPSC ring; C3.07.07 P4: the seqlock snapshot (multi-word state, one writer) — P4 seqlock; C3.07.08 P5: the ownership token (hand-over of a buffer) — P5 ownership token; C3.07.09 P6: the request slot (one outstanding request) — P6 request slot;
  C3.07.10 P7: the mailbox as a doorbell — P7 doorbell; C3.07.11 P8: Peterson's two-party lock (fallback, no user) — P8 Peterson fallback; C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR — single-core primitives; C3.07.15 Sleeping on a ring without losing a wake-up; doorbell suppression — lost wake-ups, where E.A10907-1 is applied;
  C3.07.18 The exclusives ban: no LDREX/STREX or C11 RMW atomics on cross-core objects — the exclusives ban; C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB — the idle sequence proof; R1.04.04 ADR: no cross-core locks; message passing and single writers — the decision record "no locks, single writer".
- **Sideways:** [A1.09.08 Real-time scheduling theory](08-real-time-scheduling.md) — scheduling laws that rest on these primitives; [A1.09.09 Crash consistency: persistence models and atomicity by copies and logs](09-crash-consistency.md) — crash consistency, the same prefix/subset reasoning.

## 11. Sources

- Arm DDI 0403E (A3.4, A3.5.3, A3.7.1-A3.7.3, B1.5.19, B3.1); DDI 0337G (§§ 1.3-1.5, 4.3.1, 12.4-12.12, t A-8); DDI 0337H (p. 3-20, t3-1); Cortex-M3 SDEN v4; RKNanoD TRM
  V1.0 ch1.1, 2.1, 2.3, 3.7, 4, 5, 8.3, 12 (fig 12-1). REC:T0, REC:T10 (R1, R2), REC:T31, REC:M3, REC:M3b (munix@8e4d7b4 tests/results). munix@8e4d7b4 coreb/exec/exec.c.
- Secondary: Lamport 1979 and 1983; Dijkstra 1965; Peterson 1981; Herlihy 1991; Alglave et al. 2014; Boehm 2012; Baumann et al. 2009; Giacomoni et al. 2008; Lee et al.
  2009; Lamport, *Specifying Systems* (TLA+) for the model checks.
