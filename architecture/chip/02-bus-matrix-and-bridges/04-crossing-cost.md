# A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH

> A2.02.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what does one access from a core into the other domain cost, why, and what throughput does the bridge allow?
**Answer:** a crossing costs about **4 cycles of each clock plus the far RAM's own access**: t ≈ 4.2·T_A + 4.1·T_B for core A → HIGHRAM0
(8.4 cycles at 48/48 MHz, 12.5 at 200/100), core B → SYSRAM0 9.4 / 7.3 cycles (B 48 / 100). Inside a short loop core B's timer load costs 11-21 cycles, up to 8 more while core A reads
the timer too (F.020204-10). That is two-flop synchronisation in each
direction, a fixed cost that no clock choice removes. **Stores cost almost as much as loads**, which suggests the bridge does **not post writes** ([D, weak]: the store/load gap at
100/200 MHz weakens it): one transfer in flight, throughput = 1 / latency ≈ **18 MB/s** at 48/48 MHz and, scaled by the measured DMA
cost, **≈ 51 MB/s** (HIGHRAM0) / **≈ 44 MB/s** (HIGHRAM1, where the rings are) at 200/100 MHz. A crossing inner loop runs 6-12× slower
than a local one. This page holds **the one table of T10 crossing rows** (F.A20204-1); other pages cite row ids. Status: costs
**SETTLED** [M REC:T10 F/G rows]; the two-clock fit is exact through two points and **not validated** (T.02.101-W); "non-posting" is
**[D, weak]** (T.02.103-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020204-1 | Core A → HIGHRAM0 load / store: 8.37 / 7.76 cycles at 48/48 MHz (174 / 162 ns); 12.5 / 11.75 at A 200 / B 100 (62.5 / 58.8 ns) | [M] | REC:T10 |
| F.020204-2 | Core A → HIGHRAM1 load / store: 9.37 / 8.75 at 48/48 (195 / 182 ns); 14.5 / 13.76 at 200/100 (72.5 / 68.8 ns) | [M] | REC:T10 |
| F.020204-3 | Core B → SYSRAM0 load / store: 9.41 / 8.65 at B 48 (196 / 180 ns); 7.26 / 5.76 at B 100, system 200 (72.6 / 57.6 ns); 10.4 / 8.66 at B 200 | [M] | REC:T10 |
| F.020204-4 | Core B → APB: TIMER load 12.41 cycles at 48/48 (259 ns), 12.11 at B 100 / A 200 (121 ns); UART1 SCR store 8.70 (181 ns), 7.63 (76 ns) (model in [A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md)) | [M] | REC:T10 |
| F.020204-5 | Core B → own HIGHRAM1 load: 1.25 cycles at 48 and 100 MHz, 2.25 at 200 MHz with the response cycle | [M] | REC:T10 |
| F.020204-6 | The bridge is asynchronous (clocked by both domains: `hclk_async_brg`, `pclk_async_brg`); AHB-Lite has no transaction IDs and one outstanding transfer per master | [V] | gate names TRM ch3.7 · AHB-Lite |
| F.020204-7 | DMA across the bridge: SYSRAM0 ↔ HIGHRAM0 9.3-10.8 cycles/word, ↔ HIGHRAM1 10.4-12.0 at 48 MHz (≈ core A's crossing + the DMA's local half) | [M] | REC:M3b |
| F.020204-8 | Metastability: the probability that a synchroniser flop is still unresolved after time t_r is e^(−t_r/τ); MTBF = e^(t_r/τ) / (T_w · f_clk · f_data) (3.1); τ ≈ 10-30 ps for 55-65 nm flops | [S] | Ginosar, "Metastability and Synchronizers: A Tutorial", IEEE D&T 28(5), 2011 |
| F.020204-9 | Mailbox echo core A → B → A: 42.2 µs min, 42.9 avg; "start to READY" 36 µs in that run (the mailbox itself: [A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md)). Start-up figures from different runs measure different spans and must not be mixed: M3 "start to READY" 36 µs; T10 R2 split at 48 MHz: release → first instruction 1.3 µs, first instruction → READY posted 45.3 µs, READY → seen by core A 15.5 µs (A2.01.14 F.020114-6); M3b "core_b_ready" 84 µs at 48 MHz; a module copy SYSRAM → HIGHRAM is a further span (D5). One table of every component with clock and record: C3.06.12 | [M] | REC:M3 · REC:M3b · REC:T10 |
| F.020204-10 | In short loops (a subtraction and a taken branch, the empty loop taken off), core B pays **4 cycles per load and 3 per store in its own RAM** at every clock setting, undisturbed by core A; a load of the timer over the bridge costs **11 to 21 core-B cycles** depending on the clock setting (core A / core B / APB 24/24/12, 100/100/25, 100/50/25, 100/100/12.5 MHz), and **up to 8 more** while core A reads the timer too. These loop figures sit beside the unrolled figures of F.020204-4 and -5 (1.25 cycles per own-RAM load, 12.1-12.4 per timer load): they measure one access inside a loop round, not the throughput of back-to-back accesses | [M REC:T45, one unit] | REC:T45 |

F.A20204-1 — **The one table of T10 crossing, APB and own-RAM rows** (other pages cite these row ids; cycles of the measuring core;
core-A rows: system 48 MHz with core B 48, system 200 MHz + response cycle with core B 100, APB ÷2 at 48 (pclk 24) and ÷8 at 200 (pclk 25);
core-B rows: core B 48 with the system at 48, core B 100 with the system at 200, core B 200 + HIGHRAM response cycle with the system at 200;
runs R1 2026-12-21, R2 2026-12-22 (raw ticks, the core-B-at-200 column), R3 2026-12-26; every row repeats within 0.05 cycles)
[M REC:T10]:

| Row | Access | Core | c @ 48 | c @ 100 | c @ 200 (+resp) | ns (48 / 100 / 200) |
|---|---|---|---|---|---|---|
| B1 | `LDR` own SYSRAM0 | A | 1.24 | — | 2.24-2.27 | 26 / — / 11 |
| F1 | `LDR` HIGHRAM0 (crossing) | A | 8.37 | — | 12.5 (B 100) | 174 / — / 62.5 |
| F2 | `STR` HIGHRAM0 (crossing) | A | 7.75-7.76 | — | 11.74-11.75 | 162 / — / 58.8 |
| F3 | `LDR` HIGHRAM1 (crossing) | A | 9.37 | — | 14.49-14.5 | 195 / — / 72.5 |
| F4 | `STR` HIGHRAM1 (crossing) | A | 8.75 | — | 13.76 | 182 / — / 68.8 |
| A | `LDR` APB (TIMER ch1) | A | 4.12 (2.06 pclk) | — | 15.51 (1.94 pclk) | 86 / — / 78 |
| H8 | `STR` APB (UART1 SCR), back to back | A | 3.62 | — | 15.50-15.51 | 75 / — / 78 |
| G0 | `LDR` own HIGHRAM1 | B | 1.24-1.25 | 1.24-1.25 | 2.25 | 26 / 12.5 / 11 |
| G1 | `LDR` SYSRAM0 (crossing) | B | 9.38-9.41 | 7.25-7.26 | 10.40 | 196 / 72.6 / 52 |
| G2 | `STR` SYSRAM0 (crossing) | B | 8.63-8.65 | 5.75-5.76 | 8.66 | 180 / 57.6 / 43 |
| G3 | `LDR` APB (TIMER ch1) | B | 12.37-12.41 | 12.11-12.12 | — | 259 / 121 / — |
| G4 | `STR` APB (UART1 scratchpad) | B | 8.62-8.70 | 7.62-7.63 | — | 181 / 76 / — |

Reading rule: the other core's RAM costs **7.8-9.4 cycles at 48 MHz but 11.8-14.5 at 200 MHz** (core A → HIGHRAM), 8.7-9.4 at 48 and
5.8-7.3 at 100 (core B → SYSRAM0), 10.4 / 8.7 at core B 200 + response: **6-15 cycles depending on the clock pair**, neither a fixed time
nor a fixed cycle count. No row exists at T-144 (144/144, 144/72, 72/72 …): D2's predictions until T.02.101-W / T.02.065-W measure them.




## 3. Derivation
**D1. Why ~4 cycles of each clock.** A signal changing in one clock domain is sampled in the other at an unrelated moment;
the receiving flop can go metastable. With τ ≈ 10-30 ps and one clock period (5-10 ns) of resolution, the exponent in (3.1) is in the
hundreds: MTBF far beyond the age of the universe, so two flops suffice [D]. The cost is therefore fixed: **request synchronised into the
far domain (≈ 2 far cycles + the far side's own AHB transfer), response synchronised back (≈ 2 near cycles + the near side's capture)**.

**D2. The two-clock fit.** Fitting t = x·T_A + y·T_B to core A's two measured clock pairs (48/48, 200/100):

| Row | t at 48/48 | t at 200/100 | x (core A cycles) | y (core B cycles) |
|---|---|---|---|---|
| F1 load HIGHRAM0 | 174 ns | 62.5 ns | 4.23 | 4.14 |
| F2 store HIGHRAM0 | 162 ns | 58.8 ns | 3.76 | 4.00 |
| F3 load HIGHRAM1 | 195 ns | 72.5 ns | 4.23 | 5.14 |
| F4 store HIGHRAM1 | 182 ns | 68.8 ns | 3.74 | 5.01 |

Two points, two unknowns: the fit is exact, not validated [D]. Its shape matches D1: about four cycles per domain. Core B into PD_LOGIC
(G rows): SYSRAM0 load 196 / 72.6 ns ≈ 5.1 B + 4.3 A cycles (the A side including SYSRAM0's response cycle at 200 MHz); store 180 /
57.6 ns. APB rows from core B do not fit two clocks (pclk is a third clock whose ratio changed between the points).
**Predictions** (T.02.101-W): A 100 / B 100 → 83 ns per HIGHRAM0 load; A 144 / B 144 (T-144) → 58 ns (8.4 core-A cycles); A 144 / B 72
≈ 87 ns; A 72 / B 72 ≈ 116 ns; A 36 / B 36 ≈ 232 ns; A 200 / B 200 with the HIGHRAM response cycle → ≈ 42 ns + one B cycle ≈ 47 ns.

**D3. The bridge probably does not post writes [D, weak].** A posting bridge would answer a store at once and a run of stores
would cost ~1-2 cycles each. Measured at 48 MHz: F2 vs F1 −0.5 A-cycle; core A 7.76 vs 8.37, core B 8.65 vs 9.41. So a store is acknowledged
only after it reached the far RAM; but at 100/200 MHz the store/load gap is larger (G2 5.76 vs G1 7.26 at B 100; 8.66 vs 10.40 at B 200),
which weakens the reading (a shallow posting stage cannot be excluded); the core's one-entry write buffer hides one store at most ([A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md)) [D]. Consequence for concurrency: a core's
`DMB` completes only after its earlier accesses were **performed at the far port** (assumption a4 of theorem SC-DMB, home C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports).
If refuted (T.02.103-W), `DMB` alone is not enough: producers read the flag/index back once before the doorbell (+~9 cycles; the safe
form).

**D4. HIGHRAM1 costs one more core-B cycle than HIGHRAM0** at both clocks (F3/F4 vs F1/F2): a further matrix stage, a different port
timing, or core B's own idle traffic on HIGHRAM1 [U]; T.02.102-W.

**D5. Throughput = 1 / latency.** AHB-Lite allows one outstanding transfer per master and the bridge serves one at a time
(F.020204-6, D3), so **throughput across the bridge = 1 / latency**, for cores and DMA (a DMA burst gains nothing per beat, F.020204-7).
Maximum cross-domain DMA rate ≈ f_A / 10.5 words/s at 48/48 MHz = **18 MB/s** (measured DMA cost, F.020204-7). At 200/100 the bare
core-A crossing would give 1 / 62.5 ns = 64 MB/s, but the DMA pays ≈ 1.25× the core's crossing (as at 48 MHz): **≈ 51 MB/s** into
HIGHRAM0, **≈ 44 MB/s** into HIGHRAM1 (72.5 ns × 1.25) [D; DMA at 200 MHz not measured]. At T-144 (144/144): ≈ 1 / (58 ns × 1.25) ≈ 55 MB/s
(HIGHRAM0, predicted) [D]; at 24/24 MHz (PLL off) ≈ 9 MB/s. Every audio stream fits (DSD256 needs 2.82 MB/s); a full-speed card stream
into HIGHRAM at 48 MHz does not quite (19.8 MB/s > 18 MB/s), nor at 24 MHz.
**Module load across the bridge** (one of the start-up spans of F.020204-9): ≤ 128 KiB = 32,768 words at 10.4-12 cycles per word =
7.1-8.2 ms at 48 MHz, ≈ 2.4-3 ms at 200/100, ≈ 2.4-2.9 ms at T-144 144/144 (predicted) [D].

**D6. Core B's clock buys little across the bridge.** SYSRAM0 load 10.4 cycles at B 200 vs 7.26 at B 100 = 52 ns vs 73 ns: 1.4× for 2× the
clock [M]. A crossing access costs 6-15 core cycles by clock pair (F.A20204-1); an inner loop that crosses runs 6-12× slower than one
that does not. The longest CPU access class in core A's interrupt-latency term B_inst is such a crossing (F3 9.37 cycles at 48 MHz,
14.5 at 200): [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) § 3.3.

**D7. Where shared data should live.** For a ring between producer p and consumer c in RAM r, cost per record ≈
w_p·C_p(r) + w_c·C_c(r) (w = value of one cycle of that core). With core B the decode bottleneck, C_b(HIGHRAM1) ≈ 20 vs C_b(SYSRAM0) ≈ 85
cycles per record puts both rings in HIGHRAM1 unless core A becomes the bottleneck; index words go in the consumer's RAM when both cores
are equally loaded (home C3.07.05 P2: the SPSC ring (Lamport) with free-running counters, placement C3.06.07 Placement: which core a job runs on). A poll across the bridge (7-15 cycles) becomes a local load (1-2) with a
mirror written on change.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020204-1 | Treat the other core's RAM as far: no crossing in inner loops; shared data on the side of its frequent accessor; rings written locally by the compute-bound side | D1-D6 | RAM 0 · code 0 (placement) · saves 6-14 cycles per avoided crossing · battery: fewer cycles | 6-12× slower loops; throughput capped at 18 MB/s (48/48) to ≈ 44-55 MB/s (200/100, 144/144) | WORKING | C3.06.07 placement; C3.07.05 P2 SPSC ring |
| R.020204-2 | A cross-domain access costs 6-15 cycles depending on the clock pair (F.A20204-1), neither a fixed time nor a fixed cycle count; kernel budgets take the measured row for the clock pair in use (or D2's prediction, marked, until measured), never one number for all clocks | D1, D6 | 0 · 0 · 0 · 0 (a budgeting rule) | budgets break on every clock change | SETTLED (forced by F.A20204-1) | C12.03.02 WCET cost model; C3.07.01 theorem SC-DMB |
| R.020204-3 | Cross-core publication assumes a non-posting bridge (DMB after a crossing store completes at the far port); if T.02.103-W refutes, producers read back the last index/flag once before the doorbell | D3 | RAM 0 · code ≈ 4 B per producer if the read-back is needed · +~9 cycles per publication if T.02.103-W refutes, else 0 · battery 0 | a consumer sees the flag before the data | WORKING (pending T.02.103-W) | C3.07.01 theorem SC-DMB; C3.07.10 P7 doorbell |
| R.020204-4 | A core-B reset or a PD_HIGH cut while core B has a transfer on the bridge may leave a half transfer or an open transfer [U]; so power-off parks core B first (the dispatcher acknowledges and stops touching PD_LOGIC), while a kill never waits on core B: forced reset, then reset of the masters core B could have armed (DMAC2, HIFIACC, DMAC1 channels not owned by a live core-A driver), and re-initialisation of every B-owned word | E.020204-2 | RAM 0 · code ≈ 20-40 B (park handshake on power-off; re-initialisation of B-owned words on kill) · park wait ≤ one dispatcher loop on power-off; 0 wait on kill · battery 0 | a half transfer or a hang on the bridge | WORKING C-34 | C3.06.09 core-B power and PD_HIGH (power-off parks first); C3.06.08 liveness and kill (no park, forced reset, re-initialise) |
| R.020204-5 | Card bursts at full HS rate land in a core-A-side buffer, not directly in HIGHRAM, when the clocks are at 48/48 MHz (or accept the ceiling: audio needs ≤ 2.8 MB/s) | D5 | RAM: a core-A-side staging buffer (size owned by C7.03.06) · code 0 · one extra DMA copy per block · battery: the extra copy's bus energy | DMA throttled below the card rate | WORKING | C7.03.06 staging extension (card bursts land core-A side) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020204-1 | Both cores crossing in opposite directions at once | deadlock would need one shared resource held while waiting for the other; internals undocumented; no hang seen in partial tests [M partial] | T.02.106-W |
| E.020204-2 | Core B reset or PD_HIGH cut while core B has a transfer in flight on the bridge | the far side may see a transfer that never completes or a half transfer [U] → R.020204-4 | T.02.119-W |
| E.020204-3 | Core A polls a HIGHRAM word while core B runs a memory-bound loop | 12-15+ cycles per poll, more under PD_HIGH arbitration → mailbox interrupt or SYSRAM mirror | T.02.100-W |
| E.020204-4 | Card stream into HIGHRAM at full HS rate, clocks 48/48 | exceeds the ≈ 18 MB/s ceiling → R.020204-5 | T.02.101-W |
| E.020204-5 | Core restart after a crash | HIGHRAM holds whatever core B left; nothing there trusted → reload code, re-zero data, recheck hashes | — |
| E.020204-6 | Clock change of either domain while crossings run | latency changes with both clocks (D2); no correctness effect, only timing | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020204-1 | Keep core B off PD_LOGIC in inner loops; data in by DMA (DMAC1 into HIGHRAM1, or DMAC2 from a staging buffer) | each avoided crossing saves 6-9 core-B cycles | DMA set-up per block (~20-50 cycles of core A) | [M] G rows | — | adopted by C3.06.07 placement (data in by DMA); price: ~20-50 core-A cycles per block · saves 6-9 core-B cycles per avoided crossing · battery: fewer core-B cycles |
| O.020204-2 | Shared fields on the side of the frequent accessor; mirrors written on change | a poll across the bridge (7-15 cycles) becomes a local load (1-2) | mirror consistency (one writer, C3.07.04 P1: the single-writer word (publish / observe)) | [D] | — | adopted by C3.07.04 P1 single-writer word (mirrors written on change); price: 4 B per mirrored word · 7-15 → 1-2 cycles per poll · battery 0 |
| O.020204-3 | Batch inter-core signals: one mailbox write per batch of ring entries | each core-B mailbox access ≈ 12 cycles, core A 2n | latency of the batch | [M] G3/G4 | — | adopted by C3.07.10 P7 doorbell (one mailbox write per batch); price: batch latency · ≈ 12 core-B cycles saved per suppressed mailbox access |
| O.020204-4 | PCM ring in HIGHRAM1 (core B writes locally, DMAC1 pays the crossing) rather than in SYSRAM0 | core B saves 5.8-8.7 cycles per store (G2); DMAC1's cost ≈ 5.9 % of one DMAC1 master's time at 200 MHz / APB 8 (A2.02.03 D4) | none; incompatible with "deep idle" (PD_HIGH off) (C2.00.02 Bank roles (BM-1)) | [D] from [M] | — | adopted by C7.03.03 PCM ring (ring in HIGHRAM1); price: 0 RAM extra · core B −5.8-8.7 cycles per store · DMAC1 ≈ 5.9 % of one master |

**Not worth doing [D]:** placing the PCM ring in SYSRAM to "save" DMAC1 time (moves the cost onto core B, the compute-bound side).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020204-1 | a word in the far RAM, or the bridge state | core-B reset in the middle of a bridge transfer (E.020204-2): a half-written word, or a transfer left open [U] | a stall, if one occurs [U] → watchdog; data: core A re-initialises every B-owned word after a kill | reset / re-init | power-off parks first, the kill re-initialises instead (R.020204-4); T.02.119-W |

## 8. Protection and security
The bridge carries every cross-domain access without any filter: it is the path by which a compromised core B (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) reaches core A's RAM,
DMAC1 and the CRU ([A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md) D3). Its fixed latency also makes core B's SYSRAM accesses visible to core A as timing (a weak channel).
No defence exists in the bridge; the defences are trusted core-B code and core A's right to reset core B.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Core A loads from HIGHRAM0 at A 100 / B 100 and A 144 / B 72 | T.02.101-W (also T.01.403-D) | 83.7 ns and ≈ 87 ns | off by > 15 % → a different bridge structure (e.g. registered stages per side); re-fit with three points | D2 |
| F1/F3 with core B held in reset (PD_HIGH on, clocks on) | T.02.102-W (also T.01.211-D, T.01.404-D) | the extra HIGHRAM1 cycle stays (structural) | it disappears → core B's idle traffic caused it; the slot model needs core B's background load | D4 |
| Core A: `STR X` (HIGHRAM1), `DSB`, `STR Y` (SYSRAM0); core B loops `y = Y; x = X` 10^6 times, counts y = 1 ∧ x = 0 | T.02.103-W (also T.01.914-D) | 0 | any count > 0 → the bridge posts: producers read the last index back before the doorbell (+~9 cycles) | D3, R.020204-3 |
| Opposite-direction crossings (may hang until the watchdog or a long Power press): core A loops 10^7 loads/stores on HIGHRAM1 while core B loops 10^7 on SYSRAM0, watchdog running, step mark in PMU-SRAM | T.02.106-W (also T.01.402-W, T.13.092-W) | completes; each side ≤ alone + 30 % | a hang (watchdog reset with the step mark) → serialise cross-domain traffic (never both directions at once) | E.020204-1 |
| Core B stores to SYSRAM0 in a loop; core A asserts/releases `cal_core` 10^4 times at random TIMER offsets, then reads and writes SYSRAM0 and HIGHRAM1 | T.02.119-W | no hang, no corruption outside the last written word | hang (watchdog) → the kill adds a bridge reset (`async_brg`) after the forced core-B reset; it still never waits on core B (C-34) | R.020204-4 |



## 10. Cross-links
- Up: [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../../physics/04-buses-and-signals/01-ahb-lite.md) (AHB-Lite: one outstanding transfer), [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../../physics/03-clocks-and-oscillators/03-clock-trees-and-dividers.md) (clock domains), [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](01-topology.md) (topology), [A2.00.03 Address map, core B](../00-overview/03-address-map-core-b.md) (core B's map).
- Down: C2.00.01 Memory facts, applied (memory facts), C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports (SC-DMB, assumption a4), C3.07.05 P2: the SPSC ring (Lamport) with free-running counters (SPSC ring placement), C3.06.07 Placement: which core a job runs on (core-B placement), C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help (liveness and kill).
- Sideways: [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) (arbitration), [A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md) (APB from core B), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md) (write buffer), [A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md) (mailbox), R1.01.06 C-6 Core B's main stack: HIGHRAM0 bottom or HIGHRAM1 (C-6).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T10, REC:M3b, REC:M3, munix@8e4d7b4, REC:T45.
