# A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever

> A1.04.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does the AMBA 3 AHB-Lite protocol guarantee and refuse, and what follows for a kernel on a chip whose every RAM, DMA
engine and AHB peripheral hangs off AHB-Lite matrices joined by one bridge between two clock domains?
**Answer.** A transfer is a pipelined address phase + data phase; only the slave ends a data phase (HREADY high or an ERROR response): **no
timeout, no retry, no split**. So (1) a slave that never raises HREADY (clock gated, domain off, reset held) stalls its master for ever, and
on a Cortex-M3 that stall also blocks every exception entry: only the watchdog or a power cut ends it; (2) one outstanding transfer per
master makes a non-posting bridge's throughput 1 / its round trip; (3) NONSEQ vs SEQ decides who pays an SRAM wait state; (4) HPROT is
carried but nothing on this chip is documented to check it.
**Status:** protocol facts [S] (spec not read first-hand) and [V] (Cortex-M3 TRM); the hang [M]; constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010401-1 | One master per AHB-Lite bus. A transfer has an address phase and a data phase; the next transfer's address phase overlaps the current data phase, so a zero-wait slave delivers one transfer per cycle. | [S] (spec not read first-hand) | Arm IHI 0033A *AMBA 3 AHB-Lite Protocol Specification* |
| F.010401-2 | A slave extends the data phase by holding HREADY low (wait states); while HREADY is low the next address phase is held too. | [S] | IHI 0033A |
| F.010401-3 | AHB-Lite has no timeout and no RETRY/SPLIT; the only ways to end a data phase are HREADY high or an ERROR response from the slave. | [S] fact + [D] "nothing else can end a data phase" (§ 3.1) | IHI 0033A |
| F.010401-4 | HTRANS marks NONSEQ / SEQ / IDLE / BUSY; HBURST the burst type; HMASTLOCK a locked sequence an interconnect must not interleave; HPROT carries privileged/user, data/opcode, bufferable, cacheable. Whether any slave or interconnect uses HPROT is the integrator's choice. | [S] | IHI 0033A |
| F.010401-5 | Several masters share slaves through a multi-layer interconnect: one layer per master, one arbiter per slave port. Masters going to different slaves never wait for each other; masters going to the same slave port are served one after the other; the arbitration policy is the integrator's. | [S] | IHI 0033A |
| F.010401-6 | An AHB-to-AHB bridge between clock domains is a slave on one side and a master on the other; AHB-Lite has no transaction IDs and one outstanding transfer per master. | [S] | IHI 0033A |
| F.010401-7 | Cortex-M3 ICode: instruction and vector fetches from 0x00000000-0x1FFFFFFF, word wide, "all ICode transactions are performed as non-sequentials", cacheable, non-bufferable (hard-wired). DCode: data and debug accesses to the same range, core data before debug, hard-wired non-bufferable on HPROTD; unaligned accesses become 2-3 aligned ones. System bus: 0x20000000-0xDFFFFFFF and 0xE0100000+, data > fetch > debug priority; bit-band writes are read-modify-writes that stall later accesses; instruction fetches there are registered (pipelined). PPB per core. | [V] | DDI 0337G § 12.3, § 12.4, § 12.4.2, § 12.5 |
| F.010401-8 | Arm "strongly recommends" DCode priority over ICode in any external arbitration between them. | [V] | DDI 0337G § 12.3, § 12.4 note |
| F.010401-9 | Buffered stores to DCode and System go through a one-entry write buffer, used only if the bus waits the data phase; DMB/DSB wait for it to drain; "interrupt processing is a memory barrier operation". Only bufferable transactions use the store buffers; "stacking operations are inherently non-bufferable". Reading [D, U]: DCode transfers are hard-wired non-bufferable (F.010401-7), so on this chip, whose RAM is all on DCode (F.010401-11), RAM stores would not use the buffer and it serves System-bus (peripheral) stores only; § 12.11 names DCode among the buffered buses, so the reading is unconfirmed. | [V] fact + [D] reading | DDI 0337G § 12.11, § 1.6, § 12.4.2 |
| F.010401-10 | At an exception a load/store single "completes or abandons depending on bus status" and the exception is taken "depending on the bus wait states"; LDM/STM complete or abandon the current register and continue after return (ICI bits). | [V] | DDI 0337G § 5.10 t5-9, § 18.3 |
| F.010401-11 | On the RKNanoD all RAM sits in the ARMv7-M Code region (< 0x20000000), so every RAM access of a core goes over ICode/DCode; the System bus carries only peripheral traffic. (home: [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../../chip/02-bus-matrix-and-bridges/01-topology.md)) | [V] | RKNanoD TRM V1.0 fig. 2-1; DDI 0403E.e t B3-1 |
| F.010401-12 | Two AHB domains (PD_HIGH AHB, PD_LOGIC AHB) joined by one "AHB2AHB Bridge" (`hclk_async_brg`); masters: core A, DMAC1 (two master interfaces), SFC, EBC on PD_LOGIC; core B, DMAC2 on PD_HIGH; USB OTG is slave-only (GHWCFG2[4:3] = 0 read on one unit). (home: [A2.02.02 Masters and slaves: who can reach what](../../chip/02-bus-matrix-and-bridges/02-masters-and-slaves.md)) | [V] / [M one unit] | RKNanoD TRM V1.0 fig. 1-1, § 3.7.2 gate names; GHWCFG2 device read |
| F.010401-13 | A store to a target whose clock was gated never completed; only the watchdog reset the chip. (home: [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../../chip/02-bus-matrix-and-bridges/07-hang-on-gated-target.md)) | [M REC:M3 2026-11-25 run 2, one unit, room temperature] | REC:M3 |
| F.010401-14 | Undecoded holes on core A's PD_LOGIC side (0x02000000; boot ROM beyond 16 KiB) answer with an AHB ERROR → bus fault, not a hang; stores to the boot ROM are ignored without a fault. Holes on the PD_HIGH side and inside 64 KiB peripheral slots beyond the decoded registers are untested. | [M REC:T31, REC:T32 2026-12-29, one unit] / [U] | REC:T31, REC:T32 |
| F.010401-15 | The mailbox (PD_LOGIC by address) needs PD_HIGH powered and core-B clocks running to complete an access; the stall is measured, that it lasts past the watchdog is **not** proven. | [M REC:M3] / [U] | REC:M3 |
| F.010401-16 | Clock gates that sever a bus (gating makes every access behind them hang): hclk_apb_brg (CLKGATE6 bit 9), hclk_pmuapb_brg (G8_0), hclk_bus_matrix (G7_10), hclk_ahb_brg (G7_11), hclk_1tom_brg (G7_12), pclk_lgc_matrix (G9_8), hclk_async_brg (G4_12), pclk_async_brg (G9_7), hclk_high_matrix (G4_10), hclk_high (G4_9). | [V] names / [D] consequence (§ 3.1) | RKNanoD TRM V1.0 § 3.7.2 CRU_CLKGATE4-9 |
| F.010401-17 | Own-RAM load 1.24 cycles at 48 MHz (N independent loads pipeline to N + 1 cycles); dependent chain 2.99; own store 1.11. At 200 MHz with the response cycle: load 2.26, dependent chain 3.98, store 1.24-1.26. | [M REC:T10 2026-12-21/22 rows B1, B2, H2; 48 / 200 MHz, one unit] + [V] | REC:T10; DDI 0337G § 18.3 |
| F.010401-18 | Core-A APB accesses cost ≈ 2 pclk: load 4.12 cycles at 48 MHz (APB ÷ 2) and 15.51 at 200 MHz (APB ÷ 8), store 3.62 / 15.50; IRQ entry + return 21.00 / 25.98 cycles. (home of the APB law: [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](02-apb.md)) | [M REC:T10 rows A, H8, C2] | REC:T10 |

## 3. Derivation

### 3.1 No timeout ⇒ a dead target is an unbounded stall
*Statement.* An access to a slave that cannot raise HREADY (clock gated, power domain off, held in reset, bridge behind a gated clock) never
completes. *Assumptions:* F.010401-3; the slave's HREADY and ERROR logic needs its clock ([D]: they are registered outputs of a synchronous
slave). *Proof.* The data phase ends only by HREADY high or ERROR; both are driven by the slave's clocked logic; with no clock neither
changes; the master has no other exit. ∎ *Instance:* F.010401-13 [M]. *Breaks if:* the integrator added a bus watchdog that answers ERROR
after N cycles (none documented: [V absence] RKNanoD TRM V1.0 ch. 2-3), or the slave's ERROR logic sits in an always-on domain (the PD_LOGIC
hole decoder does: F.010401-14, which is why holes fault and gated blocks hang).

### 3.2 A stalled access also blocks interrupts and faults
*Statement.* On the Cortex-M3 a stalled data phase delays every exception entry, NMI and HardFault included. *Assumptions:* F.010401-10 (the
exception is taken depending on the bus wait states; a transfer in its data phase completes or is abandoned "depending on bus status", and
an AHB-Lite master cannot abandon a data phase once HREADY is low, F.010401-2); F.010401-9 (interrupt processing is a barrier: it waits for
the write buffer). *Proof.* Exception entry needs the bus for stacking and the write buffer drained; both wait behind the stalled transfer. ∎
*Consequence:* only an agent outside the core ends it: the SoC watchdog (which counts pclk, so a dead pclk escapes it too: [A2.10.02 Watchdog: clocking](../../chip/10-watchdog/02-clocking.md)) or a power cut. *Breaks if:* the stalled access were on a different bus than stacking
(a System-bus store stalled while stacking goes to DCode); the core's internal bus matrix serialises its LSU, so the claim holds for loads
and stores of the same core [D]; the exact matrix behaviour is [U].

### 3.3 The bus term of interrupt latency
*Statement.* The bus adds at most L_bus = t_drain(write buffer) + t_access(in flight) to interrupt latency, unbounded only for a dead target.
*Inputs:* APB access c_APB ≈ 2 pclk (+ ≤ 1 hclk) = 2·k core cycles for pclk = f_core/k ([A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](02-apb.md) § 3.1); a crossing ≈ 4 cycles
of each clock ([A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md)). *Instances* [D from F.010401-18]:

| Worst case on core A | T-144 / PV-36: 144 MHz, pclk 36 (k = 4) | 36 MHz, pclk 36 (k = 1) | measured point: 200 MHz, APB ÷ 8 |
|---|---|---|---|
| buffered APB store draining + APB load in flight | 8 + 8 (+2) ≈ 16-18 cycles ≈ 111-125 ns | 2 + 2 (+2) ≈ 4-6 cycles | 15.5 + 15.5 ≈ 31 cycles ≈ 155 ns [M] |
| HIGHRAM load in flight (core B's side busy) | [U] at this pair; 11.8-14.5 cycles measured at 200/100 | [U] | 11.76-14.51 + contention [M] |
| slave that never answers | unbounded → watchdog | same | same |

Cycle counts at another point are not converted by the clock ratio: the response cycle (on at ≥ 150 MHz) changes them. Core B: an APB load
12.11 cycles at 100 MHz and 12.41 at 48 MHz plus PD_LOGIC contention [M REC:T10 G3]. The core's own entry (12 cycles nominal, DDI 0337G
§ 5.5; measured IRQ entry + exit 21.00 / 25.98 cycles at 48 / 200 MHz) is added in C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469.

### 3.4 One outstanding transfer ⇒ bridge throughput = 1 / latency
*Statement.* Through a non-posting AHB-Lite bridge, one master's throughput = 1 / round-trip latency. *Assumptions:* F.010401-6; the bridge
does not post writes ([D, weak]: stores cost almost as much as loads, HIGHRAM0 store 7.76 vs load 8.37 cycles at 48 MHz, REC:T10 F1/F2).
*Proof.* With one outstanding transfer and no ID, transfer k+1's address phase cannot be accepted on the far side before transfer k's
response has returned. ∎ *Instance* [D]: the cross-domain ceiling ≈ 4 B × f_A / c, c = the round trip in core-A cycles at that clock pair: c ≈ 10.5 at 48/48 MHz →
**18 MB/s**; c ≈ 12.5 at 200/100 MHz (inside the measured 11.8-14.5) → **64 MB/s** (one c for both points would give 76 MB/s there); at T-144 not measured (the crossing costs 6-15 cycles depending on the clock pair, so the ceiling lies between [U], T.02.101-W). A DMA
burst gains nothing per beat (SYSRAM0 ↔ HIGHRAM1 at 10.4-12 cycles per word, REC:M3b). Every audio stream fits (DSD256 2.8 MB/s); a
full-rate SD stream into HIGHRAM at 48 MHz does not (19.8 > 18 MB/s).

### 3.5 Pipelining and NONSEQ/SEQ set the cost of SRAM accesses
*Statement.* A zero-wait slave gives one transfer per cycle; M3 loads pipeline so N independent loads cost N + 1 (DDI 0337G § 18.3) →
measured 1.24 per load (F.010401-17). A slave that inserts one wait state on every NONSEQ beat (the SRAM response cycle, set from 150 MHz)
costs +1 per NONSEQ read and 0 per SEQ beat: every ICode fetch is NONSEQ (F.010401-7), so code fetch pays it always; LDM/STM bursts do not.
The wait state's law: [A1.02.02 The SRAM response-cycle model](../02-memory-physics/02-response-cycle-model.md); here only the protocol fact that
SEQ/NONSEQ is visible to the slave [S]. At T-144 the response cycle is off, so the distinction costs nothing.

### 3.6 Multi-layer: contention is per slave port, not per bus
*Statement.* Two masters meet only at a shared slave port (F.010401-5). *Consequence on this chip* [D]: because all RAM is on ICode/DCode
(F.010401-11), Arm's three-way concurrency (ICode fetch, DCode literal, System data) collapses; separation exists only by RAM port, i.e. code
and data in different RAMs (+0.63 cycles per data access at 48 MHz, +1.22 at 200 when they share: REC:T10 B3 vs B1); the vector fetch
(ICode) and stacking (DCode) overlap only if the vector table and the stack are in different RAMs; the two cores meet only at the bridge and
at the far side's ports.

### 3.7 Default-map attributes of the AHB peripherals
*Statement.* The AHB peripherals at 0x60000000 lie in the ARMv7-M default map's "RAM" region (0x60000000-0x7FFFFFFF, Normal, write-back
write-allocate), not in the Device region (DDI 0403E.e t B3-1). Architecturally only barriers order accesses there; the M3 issues in order
with at most one buffered store, so order holds on this core in practice [D]. Barriers are still required for other observers (DMA, the other
core) and to document the dependency ([A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../../chip/02-bus-matrix-and-bridges/06-write-buffer.md)).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010401-1 | No access to a target that may be unclocked, unpowered or held in reset without a guard that proves it live (PD_HIGH on, clocks on, resets released); the watchdog runs always, as the only exit from a stall. The guard per access path: [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../../chip/02-bus-matrix-and-bridges/07-hang-on-gated-target.md); the reaction: C10.03.01 Stuck bus: the access that never completes. | § 3.1, § 3.2; F.010401-13 | RAM ≈ 1 B per guarded block (live state) [D] · code ≈ 10-20 B per guarded path [D] · cycles ≈ 3 per guarded access (RAM flag) or ≈ 8-9 at T-144 if the guard reads a CRU register (2 pclk) [D] · battery 0 (the watchdog runs anyway) | a hang that masks every interrupt until the watchdog (or for ever if pclk is dead) | SETTLED (forced by F.010401-3, F.010401-13) |
| R.010401-2 | Interrupt-latency bounds include the bus term L_bus (§ 3.3), computed from the current pclk divider; masked sections hold no APB sequences beyond need. The forced part is the term; the divider is the choice: C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores; the bound: C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469. | § 3.3 | RAM 0 · code 0 · cycles 0 (an analysis term) · battery 0 | latency bound wrong by 16-18 cycles at T-144 for a draining store plus a load in flight, i.e. 8-9 per APB access (31 at 200 MHz ÷ 8) | SETTLED (forced by F.010401-9, F.010401-18) |
| R.010401-3 | Cross-domain streams are bounded by 1 / latency, not by bus width: a crossing in an inner loop costs 6-15 cycles per word. Where shared data lives is the choice: C2.00.02 Bank roles (BM-1). | § 3.4 | RAM 0 · code 0 · cycles 0 (placement) · battery 0 | 6-12× slower loops; a card stream into HIGHRAM at 48 MHz cannot keep up | SETTLED (forced by F.010401-6, REC:T10) |
| R.010401-4 | Hot code and hot data of one core on the same RAM port pay a collision per data access (the only concurrency this topology offers is by port). The placement is the choice: C2.00.03 Code and data separation on core A (C-4). | § 3.6 | RAM 0 · code 0 · cycles 0 (placement; bank pressure [U] + ledger) · battery 0 | +0.63 / +1.22 cycles per data access at 48 / 200 MHz (REC:T10 B3) | OPEN C-4 |
| R.010401-5 | On a shared port the arbitration policy is undocumented: no timing below ~1 µs may rest on instruction counts there. The applying rule: [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../../chip/02-bus-matrix-and-bridges/03-arbitration-and-contention.md). | F.010401-5 | RAM 0 · code 0 · cycles 0 (time from TIMER instead of counted loops) · battery 0 | timing that changes with unrelated traffic | SETTLED (forced by F.010401-5) |
| R.010401-6 | HPROT is not a protection mechanism here: no slave is documented to check it; privilege is enforced only by what the kernel lets code address (C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix). | F.010401-4; RKNanoD TRM V1.0 (absence) | RAM 0 · code 0 · cycles 0 · battery 0 | a design relying on HPROT-based denial would have none | SETTLED (forced by F.010401-4 + [V absence]) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010401-1 | Store to a block whose clock gate is off | guard first (R.010401-1); never probe "to see" | — (measured) |
| E.010401-2 | Gating a bridge or matrix clock (F.010401-16) | deny-list: never gated at run time | — |
| E.010401-3 | Both cores crossing the bridge in opposite directions at once | must complete (no deadlock), or the kernel serialises cross-domain traffic | T.01.402-W |
| E.010401-4 | Core B reset or PD_HIGH cut while core B has a transfer in flight on the bridge | kill order: stop masters, drain, then reset (C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help); the far side's transfer state is unknown | — |
| E.010401-5 | Read of an undecoded hole | bus fault (PD_LOGIC side measured); PD_HIGH holes and in-slot holes unknown: treat as a possible hang | T.01.406-D |
| E.010401-6 | Mailbox access with PD_HIGH off or core-B clocks stopped | stall (measured); treat the mailbox as a PD_HIGH accessor | — |
| E.010401-7 | Unaligned DCode access to a peripheral | split into 2-3 aligned transfers: two bus events on a FIFO or clear-on-read register; word-only accessors ([A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](02-apb.md) R.010402-1) | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010401-1 | Bulk moves as LDM/STM or DMA bursts (SEQ beats skip the response cycle) | at 200 MHz + response cycle ≈ 2.25-2.4 cycles per word vs ≈ 4 for a word loop [D from REC:T10 H9]; at T-144 (no response cycle) only the per-instruction overhead [D] | RAM 0 · code ≈ 0 · cycles: the gain · battery 0 | C2.00.02 Bank roles (BM-1) | WORKING |
| O.010401-2 | Vector table and active stack in different RAMs | vector fetch (ICode) and stacking (DCode) overlap: a shorter entry; gain [U] | RAM 0 · code 0 · cycles: the gain [U] · battery 0 | C2.01.05 Core A's vector table | WORKING |
| O.010401-3 | Shadow copies of write-only or slow registers in RAM | each avoided APB read saves ≈ 2 pclk: 56 ns ≈ 8 core-A cycles at T-144 / PV-36 (80 ns at pclk 25 MHz) [D] | RAM 4 B per register · code ≈ 0 · cycles: the gain · battery 0 | C8.01.01 Panel shadows: the shadow is the only truth (pattern) | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010401-1 | whole-system liveness | stall on a dead target (§ 3.1) masks all interrupts; DMA and peripherals run on; writes in flight may be torn | watchdog reset; PMU-SRAM step marks | reboot through the start stage | R.010401-1 |
| C.010401-2 | data in a FIFO register | a restarted multi-store (STM abandoned at an exception and restarted, or inside an IT block; an abandoned multi-access may repeat accesses to Normal memory) writes twice | none in hardware | next frame / transfer | single STR/STRH to FIFO registers; FIFO blocks mapped so no LDM/STM reaches them (DDI 0403E.e § A3.5; DDI 0337G § 5.10) |

## 8. Protection and security

Every master reaches every slave: no MPU on either core [M REC:T0, REC:M3], no documented bus firewall, HPROT unchecked (R.010401-6) [V
absence]. A bug or hostile code that can form an address can (a) write any RAM or register, (b) gate a bridge or matrix clock and hang the
chip (availability), (c) program a DMA master and write anywhere as that master. Reach: any native code on core A or core B has full reach;
the containment is that only the trusted program and checked code run natively (C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix)
and that the kernel is the only programmer of CRU gates, DMA and bridges. Residual: a kernel bug. Detection: watchdog + step marks
(detection, not prevention). Persistence: none from the bus itself; a hang ends at the next reset.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Do opposite-direction crossings complete? (may hang until the 8 s hold) | T.01.402-W: core A loops 10^7 loads/stores on HIGHRAM1 while core B loops on SYSRAM0, watchdog running, step mark in PMU-SRAM | completes; each side ≤ alone + 30 % | watchdog reset with the step mark | whether the kernel must serialise cross-domain traffic |
| Bridge latency at a third clock pair (incl. T-144) | T.02.101-W | F1 at A100/B100 ≈ 83.7 ns; A144/B72 ≈ 87 ns | > 15 % off: a different bridge structure | crossing cost model in A2.02.04 |
| Why HIGHRAM1 costs one core-B cycle more than HIGHRAM0 | T.02.102-W | the extra cycle stays with core B in reset | disappears: core B's idle traffic | slot model of core-B RAM |
| Are holes inside 64 KiB peripheral slots decoded? | T.01.406-D | high offsets read 0 or fault | mirrors of live registers | syscall address checks |
| Is the mailbox stall longer than the watchdog period? | T.01.402-W (same image, mailbox step) | stall ends with core-B clocks back | watchdog reset | E.010401-6 |

## 10. Cross-links

- **Up:** [A1.02.02 The SRAM response-cycle model](../02-memory-physics/02-response-cycle-model.md) — the one wait state per NONSEQ read that SEQ beats
  avoid; [A1.01.07 Metastability and synchronisers: asynchronous inputs, MTBF, why a 2-pclk GPIO debounce is useless](../01-cmos-and-logic/07-metastability-and-synchronisers.md) — why a crossing costs ≈ 4
  cycles of each clock.
- **Down:** [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../../chip/02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — the gated targets of this
  chip and the guard per access path; [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../../chip/02-bus-matrix-and-bridges/01-topology.md) — the two AHB domains and
  their bridge; [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../../chip/02-bus-matrix-and-bridges/03-arbitration-and-contention.md) — who waits
  for whom at a shared port; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md) — measured crossing cycles
  per clock pair; [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../../chip/02-bus-matrix-and-bridges/06-write-buffer.md) — the one-entry buffer and barriers;
  C2.00.02 Bank roles (BM-1) — which RAM holds code, data and shared
  buffers; C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 — the latency bound
  that adds L_bus; C10.03.01 Stuck bus: the access that never completes — what the kernel does
  about a stall (watchdog, step marks).
- **Sideways:** [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](02-apb.md) — the APB behind the AHB2APB bridge and its 2-pclk law; [A1.09.10 Worst-case execution time on a cacheless in-order core](../09-mathematics/10-wcet.md)
  — where the bus term enters a worst-case execution time.

## 11. Sources

- Arm IHI 0033A, *AMBA 3 AHB-Lite Protocol Specification* (not held: [S]).
- Arm DDI 0337G, *Cortex-M3 TRM r2p0*, § 1.6, § 5.5, § 5.10 t5-9, ch. 12 (§ 12.3, 12.4, 12.4.2, 12.5, 12.11), § 18.3; Arm DDI 0403E.e
  *ARMv7-M ARM*, § A3.5, t B3-1.
- RKNanoD TRM V1.0 fig. 1-1, fig. 2-1, § 3.7.2 (CRU_CLKGATE4-9).
- Device records REC:T0, REC:T10 (2026-12-21, 2026-12-22), REC:T31, REC:T32, REC:M3, REC:M3b (munix@8e4d7b4: tests/results/).
