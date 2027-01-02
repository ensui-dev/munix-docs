# A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults

> A2.02.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** when is a store on this chip complete and visible to another master, what does the write buffer change, and what must
barriers do? **Answer:** each core has **one** write-buffer entry in its bus matrix, used for bufferable stores **only when the bus
waits the data phase**; otherwise the store completes on the bus directly. A full buffer stalls the next bus access until it drains;
`DMB`, `DSB` and exception entry wait for the drain; stacking bypasses it. So a local unwaited store is in the RAM one cycle after issue,
a waited store (APB, crossing, busy port) sits in the buffer while the core runs on, and after `DSB` every earlier store has completed at
its slave. The buffer makes bus faults on stores **imprecise** (measured: 6 instructions late, BFAR invalid); `ACTLR.DISDEFWBUF` makes
them precise at a speed cost. Barriers cost 1-2 cycles (ISB 3-4) plus the drain that would happen anyway (≤ 2 pclk for an APB store: 16 cycles at
200 MHz / APB 8, 8 at T-144 with pclk 36; ≤ one crossing after a bridge store, 7.8-14.5 cycles by clock pair): never omitted. Status:
**SETTLED** [V Cortex-M3 TRM §12.11, §1.6; M REC:T10, REC:T31, REC:T32]; whether one
buffer serves both DCode and System (does an APB store stall a following SRAM load?) **[U]** (T.02.104-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020206-1 | One-entry write buffer in the core's bus matrix; used for *bufferable* stores, and only if the bus waits the data phase; otherwise the store completes on the bus directly | [V] | ARM-DDI0337G §12.11, §1.6 · ARM-DDI0337H |
| F.020206-2 | "If the write buffer is full, subsequent accesses to the bus stall until the write buffer has drained" | [V] | ARM-DDI0337G §12.11 |
| F.020206-3 | DMB and DSB wait for the write buffer to drain; exception entry is a barrier too | [V] | ARM-DDI0337G §12.11 |
| F.020206-4 | Exception stacking is non-bufferable | [V] | ARM-DDI0337G §1.6 |
| F.020206-5 | `ACTLR.DISDEFWBUF` (bit 1) turns default-map write buffering off: bus faults on stores become precise | [V] [M] | ARM-DDI0337H table 8-3, §4.3.1 · REC:T31 |
| F.020206-6 | With the buffer on, a store to an unmapped address (0x0200_0000, 0x4000, 0xFFFC) faulted **imprecisely, 6 instructions later** (`adds`; the very next one if that was an `sdiv`), BFAR invalid | [M] | REC:T31 · REC:T32 |
| F.020206-7 | Barrier costs with an empty buffer: `DMB` 1.00 / 2.01, `DSB` 1.00 / 1.99, `ISB` 2.99 / 3.98 cycles at 48 / 200 MHz; architecturally 1 + B (B = cycles to finish outstanding accesses, min 0) | [M] [V] | REC:T10 · ARM-DDI0337H table 3-1 |
| F.020206-8 | The M3 is single-issue, in order, no cache, no speculation of data loads, does not merge or reorder stores; on DCode a later access stalls until a buffered store has drained (ordering facts home [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md)) | [V] [S] | ARM-DDI0337H ch1, §12.11 · Arm AN321 |
| F.020206-9 | Whether the DCode and System buses share the one buffer (an APB store on System followed by SRAM loads on DCode) is not stated | [U] | — |
| F.020206-10 | The bridge probably does not post writes (home [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md); the store/load gap at 100/200 MHz weakens it); the APB bridge stalls the AHB side for the whole transfer ([A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md)) | [D, weak] from [M] | REC:T10 |
| F.020206-11 | A store still in the buffer when the core sleeps completes late (HCLK may stop) | [V] | v7M B1.5.17 · ARM-DDI0337H ch7 |



## 3. Derivation
**D1. When a store is visible to another master.** From F.020206-1..4 and F.020206-10:
1. Local, unwaited store (own RAM, free port): written at the end of its data phase, one cycle after issue.
2. Waited store (port busy, APB, crossing): sits in the write buffer until the slave accepts it; the core runs on until its next bus
   access needs the buffer.
3. Crossing store: the bridge probably does not post [D, weak], so the core's write buffer is the only place it can wait; once drained,
   the word is in the far RAM (T.02.103-W tests it).
4. After `DSB` returns, every earlier store has completed at its slave: for RAM, the word is in the cell array and any master's later read
   sees it. For a peripheral, the write was **accepted**, not necessarily acted on: a read-back of the same peripheral is the stronger test
   (ordered after the write on the same Device, completing after a second APB round trip) [D; V v7M A3.7.2-A3.7.3].

**D2. Barrier rules and their costs.** Cost = F.020206-7 plus the drain when the buffer holds a slow store (an APB store ≤ 2 pclk: 16
cycles at 200 MHz / APB 8, 8 at T-144 with pclk 36; after a bridge store ≤ 1 + the crossing row (8.75 at 48/48, 13.76 at 200/100, F4);
≤ 2 after a local one).

| Before … | Barrier | Why (trace) |
|---|---|---|
| starting a DMA that reads data the core just wrote | `DSB` (DMB is enough architecturally for the channel-enable store to follow the data stores; DSB also covers the System-bus/DCode split) | Normal data stores vs a Normal (0x6xxx_xxxx) or Device register store are unordered without a barrier [V v7M A3.7]; the buffer may hold the last data store [V §12.11] |
| reading data a DMA wrote, after its completion interrupt | none on M3 (the DMA's last write was accepted before it raised the status; the core's loads are in order) | [D]; [S DW DMAC raises block-complete after the last destination beat]; via the bridge: open (C3.07.16 DMA coherence without a cache) |
| publishing data to the other core (data, then index/flag) | `DMB` between data stores and the flag store; `DSB` before ringing the mailbox | message-passing order [V A3.7]; the mailbox is a Device store on a different bus [D] |
| `WFI` / `WFE` | `DSB` | F.020206-11 |
| writing `AIRCR.SYSRESETREQ` | `DSB` before and after, then loop | Arm's sequence [V v7M B1.5.16]; else the last log store may be lost (C.020206-1) |
| changing clocks, gates, resets or power of a block just written | `DSB` | the store must reach the block before its clock stops [D]; a store that arrives after the gate is lost (APB block with pclk gated: lost silently, REC:T22 2027-01-01) or, with PD_HIGH on and `hclk_cal_core` gated (HIGHRAM), may never complete until the watchdog [M REC:M3 run 2; a possible stall, open] ([A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md)) |
| after writing VTOR, or code into RAM that will run | `DSB; ISB` | [V v7M A3.7.3] |
| touching a register whose error should be precise (risky probe, PD_HIGH access) | `DSB` right after the store, or DISDEFWBUF during the probe | imprecise faults point at the wrong instruction [M REC:T31] |

None costs more than ~2 cycles plus a drain the next access would wait for anyway.

**D3. Why the barrier costs only the drain that would happen anyway.** On DCode a later access stalls until the buffered store
drained (F.020206-2) and loads are not speculated (F.020206-8): inside one RAM the hardware already keeps program order, so the DMB adds
1 cycle plus a drain the next access would wait for anyway. Its value is the architectural contract and the compiler barrier. Between buses
(a RAM store on DCode, then a mailbox store on System) the M3-TRM does not say whether the second waits: hence `DSB` before every doorbell. Expected bound: **DMB = 1 + max(0, L_store − elapsed)** [D, M T10].

**D4. The late-clear problem (home of the rule C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469, core facts [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md)).** A handler whose last action is a store
to an APB clear register: the store enters the buffer (t = 0), `BX LR` starts the return (t = 1), the APB write completes ≈ 2 pclk later
(78 ns at 200 MHz / APB 8, ≈ 56 ns at T-144 with pclk 36), and the level reaches the NVIC after a synchroniser; the return sampled the line ~75 ns before it fell, so the interrupt pends again
and the handler runs twice (erratum 838469 makes it worse on r2p0). `DSB` after the clear closes the buffer part; a read-back of the same
peripheral closes the synchroniser part too. Cost ≤ 2 pclk per interrupt; at 3,000 interrupts/s 0.024 % of one core at pclk 25, 0.017 % at pclk 36 [D].

**D5. Imprecise faults (F.020206-6).** A buffered store that faults is reported when the buffer drains, several instructions later, with BFAR
invalid: the handler cannot name the address. DISDEFWBUF or a `DSB` right after a risky store restores precision (attribution home
C10.03.06 Imprecise fault attribution, fault facts [A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md)).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020206-1 | Barriers are mandatory, never optimised away: `DSB` before DMA start, doorbell, WFI, SYSRESETREQ (and after it), clock/gate/power changes of a just-written block, and risky probes; `DMB` between data and flag for the other core; `DSB; ISB` after VTOR or code writes | D2, D3 | RAM 0 · code 2 B per barrier · 1-2 cycles + the drain the next access would wait for anyway (≤ 2 pclk after an APB store) · battery 0 [M H5] | stale DMA data, lost wake-up, lost last record, a store lost (or [U] stalled) at a gated block | SETTLED (forced by F.020206-1..4) | C3.07.01 theorem SC-DMB; C3.07.16 DMA coherence; B5.01.15 door op 15 reset-prepare |
| R.020206-2 | Every interrupt epilogue ends with `DSB`; drivers whose clear is the last store to a slow peripheral read back that peripheral before returning (rule home C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469) | D4 | RAM 0 · code 2-6 B per handler · ≤ 2 pclk per exit (a second APB round trip for the read-back variant) · battery 0 | double handler runs; lost pulses (838469) | WORKING | C3.01.05 interrupt epilogue |
| R.020206-3 | Diagnostic builds set `ACTLR.DISDEFWBUF`; production puts `DSB` right after risky stores (PD_HIGH accesses, probes) | D5 | RAM 0 · code 2 B per risky site · diagnostic builds: every slow store stalls ≈ 2 pclk instead of ~1 cycle · production: 1-2 cycles + drain per risky site · battery 0 | fault handler names the wrong instruction | WORKING | C10.03.06 imprecise fault attribution; C13.01.02 compiler levels and flags (diagnostic builds) |
| R.020206-4 | A DMA buffer belongs to the DMA from enable to completion; ownership returns to the CPU only on the completion interrupt | D1, D2 | 0 · 0 · 0 · 0 (an ownership rule) | stale or mixed data on the wire / on disk | WORKING | C3.07.16 DMA coherence; C1.01.06 DMAC1 service |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020206-1 | Imprecise bus fault from a buffered store | reported up to several instructions later, BFAR invalid → R.020206-3 | T.02.072-W ([A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md)) |
| E.020206-2 | Exception entry while the buffer holds an APB store | entry waits for the drain: +16 cycles at 200 MHz / APB 8, +8 at T-144 (pclk 36); counted in the latency bound ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md)) | T.02.076-W ([A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md)) |
| E.020206-3 | `WFI` with a store still buffered | `DSB` first (F.020206-11) | — |
| E.020206-4 | Reset requested or power lost with a store in the buffer | last record write lost or half-done → DSB before SYSRESETREQ; records two-slot with checksum | — |
| E.020206-5 | APB store followed by SRAM loads in a hot loop | if one buffer serves both buses, the loads wait one APB store (~16 cycles at 200 MHz / APB 8, ~8 at T-144) (T.02.104-W) | T.02.104-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020206-1 | Put independent local work between a slow store (APB, crossing) and the next bus access, instead of a back-to-back access | hides up to one store's latency (~16 cycles APB at 200 MHz / APB 8, ~8 at T-144; 7.8-14.5 crossing by clock pair) | scheduling discipline; only one store can be hidden | [D] from F.020206-1/2 | T.02.104-W (which buses share the buffer) | pending in C12.03.02 WCET cost model (after T.02.104-W); price: 0 RAM · 0 code · hides ≤ one slow store per access · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020206-1 | the last record write before a reset or power drop | store still in the buffer when the reset is requested or power drops | record checksum fails at next boot | keep the previous record (two slots) | `DSB` before `SYSRESETREQ`; records with magic + checksum + two slots |
| C.020206-2 | data on the wire or on disk | DMA reads a buffer the core is still writing (missing barrier), or the core reuses a buffer the DMA still reads | none at once | — | `DSB` before start; ownership hand-over on the completion interrupt only |

## 8. Protection and security
The write buffer is not a security boundary. Its one relevance: an imprecise fault cannot be attributed to the faulting store, so a fault
handler must not make trust decisions ("which task did this") from the stacked PC of an imprecise BusFault; attribution needs DISDEFWBUF or
a `DSB` at the risky site (C10.03.06 Imprecise fault attribution).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| At 200 MHz / APB 8 (repeat at T-144, pclk 36), `STR` to an APB register followed by 8 `LDR` from SYSRAM0, timed; then the same with `DSB` between | T.02.104-W | loads overlap the APB store (the buffer holds it; DCode is a different bus) → ≈ 16 cycles total, not 16 + 10 | ≈ 26 → one shared buffer serialises both buses: APB stores in hot code cost their full time | F.020206-9, O.020206-1 |
| Time `STR HIGHRAM1; DSB` vs `STR; NOP` and `DSB` alone | T.02.112-W | DSB alone 1; after a bridge store ≤ ~10 | larger → revise the primitive costs (C3.07.04 P1: the single-writer word (publish / observe)-C3.07.11 P8: Peterson's two-party lock (fallback, no user)) | D3 bound |
| DMA complete ⇒ data in RAM, via the bridge | home C3.07.16 DMA coherence without a cache | always new | old seen → wait for a read-back of the last word | D2 row 2 |



## 10. Cross-links
- Up: [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (memory model: F.020113-9 points here), [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) (exception entry), [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../../physics/04-buses-and-signals/01-ahb-lite.md) (AHB-Lite data phase).
- Down: C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 (interrupt epilogue), C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports (SC-DMB), C3.07.16 DMA coherence without a cache (DMA coherence), C10.03.06 Imprecise fault attribution (imprecise attribution), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene: DSB before reset).
- Sideways: [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md) (non-posting bridge), [A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md) (APB stores), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md) (stores that never complete), [A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md) (faults).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, TRM-RKNanoD-1.0, REC:T31, REC:T32, REC:T10, ARM-DDI0337G, REC:T22 2027-01-01, REC:M3, munix@8e4d7b4.
