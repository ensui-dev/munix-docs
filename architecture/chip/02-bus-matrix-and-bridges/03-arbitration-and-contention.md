# A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time

> A2.02.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** when several masters want the same RAM port, peripheral or DMAC master, how long can one wait, and what does the chip
tell us about its arbiters? **Answer:** a RAM port serves one transfer per **slot** (one hclk of its domain; a NONSEQ read takes
2 slots with the response cycle, everything else 1). The slot model predicts the measured code-RAM penalty exactly for one core's
two buses. Rockchip does **not document the arbitration policy**: under round robin per transfer a core waits ≤ (k − 1)·s slots per
access (≤ 8 cycles on SYSRAM0 at 200 MHz); under burst-boundary arbitration ≤ (k − 1)·B·s (tens of cycles for a DMA burst of 16);
under fixed priority with a saturating master, unbounded — but one DW DMAC channel cannot request every slot (store-and-forward),
so it leaves the core ≥ 35 % of the port at MSIZE 4, ≥ 13 % at MSIZE 16. Measured DMA slow-downs beside core B (8-38 %) exceed the
pure slot model: PD_HIGH arbitration favours core B or collisions cost a synchroniser round. DMAC1 holds a master for one burst:
for a crossing burst of 16 ≈ 7.0 µs at 24 MHz, ≤ 3.5 µs at 48 MHz, ≈ 1.2 µs at T-144 (144/144), ≈ 1.25 µs at 200/100 MHz; a
VOP-paced burst on the I2S channel's master can hold it 8.6-36.7 µs at 48 MHz, so the I2S bound needs the VOP burst limit or the VOP
off that master. The bus adds ≤ 32 cycles to core A's interrupt latency at 200 MHz / APB 8 (≤ 16 at T-144 with pclk 36), unbounded only
if a target never answers ([U]: the possible case, open, is PD_HIGH on with `hclk_cal_core` gated, REC:M3 run 2). Status: slot model **SETTLED** for one master pair (validated), **WORKING** for
different masters; policy **[U]** (T.02.100-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020203-1 | Slot model: a RAM port serves one transfer per slot = one hclk of that RAM's domain; with the response cycle a NONSEQ read takes 2 slots, SEQ reads and all writes 1. Capacity C = f_hclk slots/s (5.1); law home [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../../physics/02-memory-physics/03-single-port-arbitration.md) | [D] | — |
| F.020203-2 | Capacities: SYSRAM0, SYSRAM1, PMU-SRAM at 200 MHz: 200 M slots/s each; HIGHRAM0/1 at 100 MHz: 100 M each; aggregate ≈ 800 M slots/s ≈ 2.4-3.2 GB/s of word transfers. At T-144 (both cores 144): 144 M slots/s per port, aggregate 720 M; core A at 72 / 36: 72 / 36 M per core-A port; at 24 MHz (PLL off): 24 M per port | [D] | — |
| F.020203-3 | Validation: B3 loop (8 × 16-bit `LDR` + loop branch from the code RAM) fetches ~4-5 words per pass; predicted extra per load 5/8 = 0.63 cycles (48 MHz), 1.25 (200 MHz); **measured +0.63 and +1.22** | [M] [D] | REC:T10 |
| F.020203-4 | Dependent chains pay more than the slot count (J6: +1.13 at 48 MHz): a collision delays the chain directly and the fetch unit refills its 3-entry queue during the stall, adding collisions; stores to the code bank (H7: +1.14) pay because a waited store fills the one-entry write buffer | [M] [V] [U] size not modelled exactly | REC:T10 · ARM-DDI0337H §12.3, §12.11 |
| F.020203-5 | Literal-pool loads (`LDR Rx,[PC,#imm]`) are DCode reads of the code RAM, "might add a cycle because of contention with the fetch unit"; here they always collide: +0.6-1.2 per literal | [V] [D] | ARM-DDI0337H §18.3 |
| F.020203-6 | The arbitration policy of the RAM ports, the matrices and the bridge is undocumented (fixed, round robin, or burst-boundary) | [V] | TRM-RKNanoD-1.0 ch1-3, ch12 absence |
| F.020203-7 | Measured hint: DMA copies across the bridge slowed by **8-12 %** (into HIGHRAM1) and **32-38 %** (into HIGHRAM0) while core B ran a 35 MB/s load loop with its code in HIGHRAM0; the pure slot model predicts ≈ 0.2 slots of delay per DMA word (core B occupies ~18 % of HIGHRAM1 slots) against ≈ 1.2 measured | [M] [D] | REC:M3b |
| F.020203-8 | A DW DMAC channel moves data store-and-forward per burst (reads MSIZE items into its FIFO, then writes them): one read and one write transfer per item that do not overlap; floor **2 bus cycles per item** even between two RAMs on two masters | [S] [D] | DesignWare AHB DMAC behaviour (databook not obtained) |
| F.020203-9 | DMAC1 copy costs at 48 MHz, words, MSIZE 4: PMU-SRAM ↔ SYSRAM0, different masters 2.2-2.4 cycles/word (47-50 µs per 1,024 words); same master 3.0-3.1; SYSRAM0 → SYSRAM0 masters 2/2 · 1/2 · 1/1 = 3.1 · 3.3 · 4.0-4.3 (66 · … · 86-92 µs); SYSRAM0 ↔ HIGHRAM0 9.3-10.8 (198-231 µs); SYSRAM0 ↔ HIGHRAM1 10.4-12.0 (222-257 µs) | [M] | REC:M3b |
| F.020203-10 | **Master 1 is slower than master 2 on SYSRAM0** (4.0-4.3 vs 3.1 cycles/word, reproducible in R1 and R2); cause unknown (extra stage, or a shared layer, candidate `hclk_1tom_brg`) | [M] [U] | REC:M3b |
| F.020203-11 | DMAC channel priority `CH_PRIOR` must be programmed within 0 … channels − 1 (DMAC1 ≤ 5, DMAC2 ≤ 1; a value outside is "erroneous behavior"), higher wins; the reset value is disputed (text vs table; register home A2.08.04); source and destination side arbitrate separately; at each burst boundary the highest-priority requester wins, ties to the lower channel number; `LOCK_CH` / `LOCK_B` (hold the master for a channel/block) reset 0; `MAX_ABRST` = 0 means no burst-length limit (register home [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md)) | [V] [S] [M] | TRM-RKNanoD-1.0 ch8.3 · Synopsys · REC:M3b |
| F.020203-12 | Equal priorities let a 4 KiB memory copy on channel 2 (225-352 µs) starve the I2S channel 5 into an underrun; reset priorities cured it | [M] | REC:M3b |
| F.020203-13 | The M3 takes an interrupt only between transfers: a transfer in its data phase must complete (AHB-Lite cannot abandon it); a pending address phase may be cancelled; LDM/STM are interruptible-continuable; exception entry waits for the write buffer | [V] | ARM-DDI0337H §12.2, §18.3, §12.11 |
| F.020203-14 | Relative (not this chip): ST's round-robin matrix gives one cycle's wait against a single load, up to 8 against an exception entry, 14 against LDM/STM | [V] | relative: ST AN4031 rev 3 §2.1.3 |
| F.020203-15 | I2S FIFO 32 words = 16 stereo frames with a half-full request: 8 frames of slack = 41.7 µs at 192 kHz, 10.4 µs at 768 kHz, 181 µs at 44.1 kHz | [V] [D] | TRM-RKNanoD-1.0 (I2S FIFO) · NOTES:specs |



## 3. Derivation
**D1. Wait bounds under each possible policy.** Let k = masters that can request the port at once, B = longest unbreakable
burst, s = slots per transfer (1-2).
- Round robin per transfer: **w_max = (k − 1)·s slots** (5.2). SYSRAM0 (k ≤ 5: core A D-side, core A I-side if code there, DMAC1 m1,
  DMAC1 m2, the bridge) at 200 MHz: ≤ 8 cycles.
- Burst-boundary arbitration (common in AHB multi-layer arbiters that grant until the burst ends [S Arm PL301/NIC-301 class]):
  **w_max = (k − 1)·B·s**. A DMAC1 burst of 16 beats on SYSRAM0: ≤ 16-17 slots per other master, i.e. tens of cycles.
- Fixed priority, DMA above the core: unbounded for as long as the higher master requests. But one DW DMAC channel cannot request
  every slot (F.020203-8): a SYSRAM0 → SYSRAM0 copy at 3.1 cycles/word uses 2 of every 3.1 slots, leaving the core **≥ 35 %** of the
  port; at MSIZE 16, 2 of 2.3 slots → **≥ 13 %**. Two channels on two masters copying in the same RAM could take it all [D].
Assumption: per-transfer arbitration at a RAM port [U]; slot model validated for one core's two buses only (F.020203-3).

**D2. Reading the measured hint (F.020203-7).** The pure slot model predicts ≈ 0.2 slots of delay per DMA word into HIGHRAM1; ≈ 1.2 was
measured. Either the PD_HIGH arbiter favours core B (fixed priority or burst holding), or each collision costs a whole extra
synchroniser round on the bridge [D, U]. T.02.100-W decides.

**D3. DMA cost per word.** Floor 2 slots per item (D8 of [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md)'s store-and-forward, F.020203-8). Measured 2.25 between
two RAMs on two masters → ≈ 1 cycle of handshake per 4-word burst pair. Same RAM or same master: 3.1 → ≈ 4.4 cycles overhead per burst
pair (two masters on one port hand it over twice per burst, or one master turns around between read and write bursts). Prediction for
MSIZE 16: 2 + 4.4/16 ≈ **2.3 cycles/word** SYSRAM0 → SYSRAM0 (−26 %), at the price of holding the port 16 beats at a time (T.02.107-W).
Across the bridge a burst gains nothing per beat: 10.4-12 cycles/word ≈ core A's own crossing 8.4-9.4 + the DMA's local half ([A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md)).

**D4. DMAC1 master hold bounds.** Hold time of one burst = MSIZE × cost per item on that master. hclk, the SRAMs and DMAC1 run at
core A's clock; the PD_HIGH side at core B's. Rows per operating point (core A / core B); T-144 = 144/144, the lowest audio point
24/24 (PLL off) [D]:

| Burst | Per item | 24/24 MHz (PLL off) | 48/48 MHz | 50/50 MHz | 144/144 MHz (T-144, pclk 36) | 200/100 MHz (APB/8, pclk 25) |
|---|---|---|---|---|---|---|
| M2M within PD_LOGIC, MSIZE 4 | 2-3 cycles | 0.3-0.5 µs | 8-12 cycles = 0.2 µs | 0.2 µs | 0.06-0.08 µs | < 0.1 µs |
| M2M crossing the bridge, MSIZE 16 | ≈ 10.5 cycles at 48/48 (DMA ≈ 1.25 × the core's crossing); ≈ 78 ns at 200/100 (62.5 ns core crossing × 1.25) | 168 cycles = **7.0 µs** | 168 cycles = **3.5 µs** | 3.4 µs | ≈ 16 × 72 ns ≈ **1.2 µs** [D: A2.02.04's 58 ns core crossing at 144/144 × 1.25] | ≈ 16 × 78 ns ≈ **1.25 µs** [D: 62.5 ns × 1.25, as A2.02.04 D4] |
| I2S feed from HIGHRAM1: crossing + APB write (2 pclk), MSIZE 16 | ≈ 14 cycles at 48 MHz with APB ÷2 | 224 cycles = **9.3 µs** | ≈ 14 × 16 = 224 cycles = 4.7 µs | 4.5 µs | (≈ 68 ns HIGHRAM1 + 56 ns APB) × 16 ≈ 2.0 µs | (72.5 ns HIGHRAM1 + 80 ns APB) × 16 = **2.44 µs** |
| VOP from SYSRAM0, MSIZE 16, FIFO not stalling | ≈ 2-3 cycles | ≈ 2 µs | ≈ 1 µs | ≈ 1 µs | 0.3 µs | 0.2 µs |
| VOP burst into a part-full VOP FIFO, paced by the panel bus: H = 16 × 4 × t_B (A2.21.03 D7) | 4 × t_B per item | — | **8.6 µs** at 1/1/1, **36.7 µs** at 4/16/4 | ≈ 8.2 µs at 1/1/1 | ≈ 2.9 µs at 1/1/1 | 2.1 µs at 1/1/1 |

The I2S-feed row uses HIGHRAM1's crossing, where the ring is (72.5 ns), and the measured regime APB/8 (2 pclk = 80 ns):
16 × (72.5 + 80) ns = 2.44 µs [D].

**Bound for the I2S channel:** with channel 5 highest on its master, its wait is at most one burst of any other channel on that master
(proof and preconditions: [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md)).
**Bound = max(other channels' bursts on that master, the VOP-paced burst if the VOP's peripheral side shares that master).**
Without the VOP on that master: ≤ 3.5 µs at 48 MHz against ≥ 10.4 µs of FIFO slack at 768 kHz (F.020203-15) → ≥ 3×; but at the lowest
clock that carries audio, 24 MHz, the crossing burst is 7.0 µs and the I2S channel's own burst 9.3 µs: against 10.4 µs at 768 kHz the
margin drops to ≈ 1.1-1.5×, below 2× (C4.01.05 PLL-off playback must therefore refuse the PLL-off state for high rates). With the VOP on
that master: 1/1/1 at 48 MHz **4.8×** at 192 kHz and **1.2×** at 768 kHz; 4/16/4 at 48 MHz **1.14×** at 192 kHz and fails at 768 kHz
(against the sustained limit of every burst, MSIZE/(2·fs) = 20.8 µs at 192 kHz with the audio channel's 8-word bursts (C7.02.01), it fails outright). So the bound holds only under a stated precondition: the
VOP burst limit b·w·t_B ≤ t_m/4 (A2.21.03), or the VOP's peripheral side off the I2S channel's master; putting the I2S channel's memory
side on a master no bulk channel uses removes the wait entirely (audio rule home C7.02.02 DMAC1 priority, hold times and master choice for the audio channel).
**Master time share** (metric: **% of one DMAC1 master's time**, not "% of the bus" and not "% of a RAM port"):
- scenario W at 200 MHz / APB 8 (24/192 from card, full-frame flushes, card burst 19.8 MB/s): I2S 384 k × (72.5 + 80) ns = 5.9 %; card
  4.95 M × ≈ 20 ns ≈ 10 %; display during a flush 7.64 M × ≈ 15 ns ≈ 11 % (at the out-of-spec 1/1/1 panel timing; 3.7-7.4 % at 2/6/2)
  → **≈ 27 % of one master**;
- at 50 MHz, screen off, 24/192 with staging: I2S feed 10.8 %, staging top-up 6.3 %, card burst ≈ 40 %: fits;
- at 48 MHz the I2S feed alone takes 11 % (14 cycles per word); at 24 MHz (PLL off) 22 % [D].

**D5. The bus part of interrupt latency.** From F.020203-13: **L_bus = t_drain(write buffer) + t_access(in flight)** (5.3).

| Worst case on core A | Cycles at 200 MHz, APB / 8 | APB / 4 (incl. T-144 at 144 MHz, pclk 36) |
|---|---|---|
| buffered APB store draining + an APB load in flight | 16 + 16 = 32 | 8 + 8 = 16 |
| HIGHRAM1 load in flight (core B's side busy) | ≈ 15 + contention | ≤ 15 + contention (no row at 144 MHz) |
| a slave that never answers, if one exists [U] | **unbounded** → watchdog; the possible case, open, is REC:M3 run 2's (PD_HIGH on, `hclk_cal_core` gated; not tested by T35); with PD_HIGH off or an APB block's pclk gated the access returned at once (REC:T35, REC:T22 2027-01-01) ([A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md)) | |

On core B: an APB load ≈ 12 cycles at 100 MHz (11-21 inside a loop) plus contention on PD_LOGIC, measured at up to 8 more cycles while core A
reads the same timer (REC:T45); core A's activity does not disturb core B's own-RAM accesses (REC:T45). Stacking during entry can lose one slot per competing
beat: with DMAC1 the only other master on SYSRAM0 the 8-word burst loses ≤ 8 slots = 8 / 16 cycles (B_bus; core entry
cost home [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md)). This is why DMA channels on a RAM that holds a stack or a vector table use a bounded burst length.

**D6. Why no deadline below ~1 µs may depend on a shared port.** The policy is unknown (F.020203-6), so a wait can only
be measured, not promised; the bounds of D1 and D4 reach 1-9 µs (up to 36.7 µs with a VOP-paced burst). All real deadlines here are ≥ 10 µs (I2S FIFO half 41.7 µs at
192 kHz), so the rule costs nothing today.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020203-1 | No timing by instruction counts and no hard deadline below ~1 µs on a port another master uses; time with TIMER | D1, D6 | RAM 0 · code 0 (TIMER reads instead of delay loops: one APB read ≈ 2 pclk per check) · battery 0 | missed deadlines under contention (C.020203-1) | SETTLED (forced by F.020203-6 and D1) | C3.03.01 time base; C12.03.03 bus interference |
| R.020203-2 | DMA channel priorities are distinct (`CH_PRIOR` within 0 … channels − 1), I2S highest (reset values do this); the I2S channel's memory side on a master no bulk channel uses; the VOP's peripheral side off the I2S channel's master, or the VOP burst limit b·w·t_B ≤ t_m/4 kept; memory side of SYSRAM0 traffic on master 2 until F.020203-10 is explained; MSIZE chosen per channel for hold time near deadlines; `LOCK_CH`/`LOCK_B` stay 0 | F.020203-10/11/12; D4; A2.21.03 | RAM 0 · code 0 (per-channel register fields) · cycles 0 · battery 0 | underrun (M3b R1) | WORKING | C7.02.02 DMAC1 priority, hold times and master choice; C1.01.06 DMAC1 service |
| R.020203-3 | The interrupt-latency bound includes the bus term: write-buffer drain + one access in flight (≤ 32 cycles on core A at 200 MHz / APB 8, ≤ 16 at APB 4; ≈ 12-21 core-B cycles per APB access, up to 8 more under core-A contention, REC:T45); keep APB sequences out of masked sections; never touch a block that may be unclocked or unpowered without the guard | D5 | RAM 0 · code 0 · the bound grows by ≤ 32 cycles at 200 MHz/APB 8, ≤ 16 at T-144 · battery 0 | unbounded latency on a dead target | WORKING | C3.01.03 critical sections; C3.05.01 response-time analysis on core A |
| R.020203-4 | DMA channels on a RAM that holds a stack or vector table use a bounded burst length (`MAX_ABRST` ≠ 0) | D5 | RAM 0 · code 0 (one CFG field per channel) · the copy gains ≤ 26 % less from long bursts · battery 0 | B_bus unbounded under burst-boundary arbitration | WORKING | C2.05.02 DMA interference on code, data and stack ports; C1.01.06 DMAC1 service |
| R.020203-5 | Design for latency and hold time, not bandwidth ([A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](08-bandwidth-per-port.md)) | D4; [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](08-bandwidth-per-port.md) | 0 · 0 · 0 · 0 (an analysis rule) | effort spent on the wrong bound | WORKING | C12.03.03 bus interference; C7.02.02 DMAC1 priority and hold |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020203-1 | Equal DMA channel priorities | tie to the lower channel; a long M2M copy starves I2S → distinct priorities, I2S highest | — |
| E.020203-2 | Core A polls a HIGHRAM word while core B runs a memory-bound loop | each poll 12-15+ cycles and PD_HIGH arbitration may delay more → mailbox interrupt or a SYSRAM mirror | T.02.100-W |
| E.020203-3 | DMA source/target in a gated bank or PD_HIGH off | untested for DMA [U]: CPU accesses with PD_HIGH off return 0 / lose stores (REC:T35), so the DMA probably moves zeros or loses data silently; if it stalls (as core A's HIGHRAM stores did with PD_HIGH on and its clock gated, M3 run 2), the stall holds the DMAC master and every other channel on it stops → I2S channel alone on its master limits the damage; a transfer is proven by reading back a known value | [A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md) |
| E.020203-4 | Interrupt during a stalled access | taken after the access completes (adds L_bus); never if the slave never answers → watchdog ([U]: possible with PD_HIGH on and its clock gated, REC:M3 run 2; open) | T.02.321-W |
| E.020203-5 | Exception entry while the write buffer holds an APB store | entry waits for the drain (interrupt processing acts as a memory barrier [V DDI 0337H § 3.5]; the size of the delay is open, T.02.076 [U]): +16 cycles at 200 MHz / APB 8, +8 at T-144 with pclk 36; counted in the bound as the worst case | T.02.076-W ([A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md)) |
| E.020203-6 | Two DMA channels on two masters copying in the same RAM | could take the whole port under fixed priority; never schedule two bulk copies into a RAM that holds a deadline consumer | T.02.100-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020203-1 | DMA master choice: memory side of SYSRAM0 traffic on master 2, peripheral side on master 1, I2S alone on its memory master | 66 vs 92 µs per 4 KiB (2/2 vs 1/1) = −28 %; no hold-up of the I2S feed by bulk bursts | none (per-channel fields) | [M] M3b R2 | — | adopted by C7.02.02 DMAC1 priority, hold times and master choice; price: 0 RAM · 0 code · −28 % time per 4 KiB copy · battery: fewer bus cycles |
| O.020203-2 | M2M with MSIZE 16 instead of 4 | SYSRAM0 → SYSRAM0 3.1 → ≈ 2.3 cycles/word (−26 %) | a burst holds port/master 4× longer: core share under fixed priority ≥ 35 % → ≥ 13 % during the copy; keep I2S on the other master | [D]; T.02.107-W | R.020203-2 | pending in C7.02.02 DMAC1 priority and hold (after T.02.107-W); price: 0 · −26 % cycles per copied word · hold 4× longer |
| O.020203-3 | `MOVW`/`MOVT` instead of literal loads in hot code | avoids +0.6-1.2 cycles of fetch-port collision per literal | +4 bytes per constant; at 200 MHz each 32-bit instruction costs 2 fetch cycles, roughly even there; a gain below the threshold (home C13.02.04 Literal pools against MOVW/MOVT) | [D]; to be measured (T.16.031-E) | — | rejected by C13.02.04 literal pools against MOVW/MOVT (C-64: global use rejected; hand fix per hot loop); price: +4 B per constant · 0.6-1.2 cycles per literal |
| O.020203-4 | Smallest allowed APB divider (shortens L_bus) | 16 → 8 → 4 cycles per APB access at a fixed core clock (APB ÷8 → ÷4 → ÷2) ([A2.02.05 APB access cost and byte lanes](05-apb-access-cost.md)) | WDT/TIMER re-programming on change | [D] from [M] | — | adopted by C4.01.01 clock handler in the PV-36 form (pclk fixed at 36 MHz at every T-144 point: APB ÷4 at 144, ÷2 at 72, ÷1 at 36); price: WDT/TIMER re-programming avoided by the fixed pclk · 8 cycles per APB access at 144 MHz · battery: pclk higher than ÷8 [U] |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020203-1 | deadlines (audio underrun, panel glitch, card timeout) | contention-induced timing change that software assumed fixed (a delay loop, a "fast enough" polling loop) | underrun counters, timeouts | protocol-level retry | never time by instruction counts; use TIMER (R.020203-1) |

## 8. Protection and security
A program can measure the latency of its own accesses to a port the other core or a DMA also uses and learn their activity (timing
channel, D8 of [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md)); of little value here, and it rules out constant-time secrets without a dedicated quiet RAM. A hostile
master that programs a DMA channel with equal or higher priority and long bursts can delay the audio feed (denial of sound) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; kernel-only DMA programming (R.020202-2) is what keeps it out.
No hardware arbiter setting is exposed to software, so none can be abused.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Core A times 100,000 loads from SYSRAM0 (code in SYSRAM1) alone; while DMAC1 copies SYSRAM0 → SYSRAM0 (MSIZE 4, then 16); while core B loads a different 32 KiB block of SYSRAM0 | T.02.100-W | alone 1.24; with DMA 1.6-2.5 (round robin per transfer); with core B ≈ 1.3-1.5 | > 3 with DMA MSIZE 16 → burst holding / fixed priority: adopt the ≥ 13 % bound, keep M2M at MSIZE 4 near deadlines; no change with core B → banks are separate ports (refutes the one-port-per-RAM reading) | D1, D2, policy |
| DMAC1 4 KiB copies SYSRAM0 → SYSRAM0 and PMU-SRAM → SYSRAM0 at MSIZE 1/4/8/16, masters 1/2, at 48 and 200 MHz | T.02.107-W (also T.01.206-D) | MSIZE 16 ≈ 2.3 cycles/word; 200 MHz ≈ same cycles/word (SEQ beats skip the response cycle) | ≥ 3 cycles at MSIZE 16 → per-burst overhead isn't the cost; keep MSIZE 4 | D3, O.020203-2 |
| Repeat the master-1 vs master-2 copy with core A idle in WFI and with core A spinning in SYSRAM0 | T.02.111-W (also T.01.212-D) | difference stays → structural (extra stage on master 1) | it follows core A's activity → master 1 shares a matrix layer with core A | F.020203-10 |



## 10. Cross-links
- Up: [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../../physics/02-memory-physics/03-single-port-arbitration.md) (single-port arbitration law), [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../../physics/04-buses-and-signals/01-ahb-lite.md) (AHB-Lite), [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](01-topology.md) (topology), [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) (exception entry).
- Down: C12.03.03 Bus interference: the bound per bank and per victim clock, and when there is none (bus interference in WCET), C7.02.02 DMAC1 priority, hold times and master choice for the audio channel (DMAC1 priority and hold for audio), C2.05.02 DMA interference on code, data and stack ports (DMA interference), C3.01.01 The priority table (one table for both cores) (priority table: latency), C13.02.04 Literal pools against MOVW/MOVT (literal pools).
- Sideways: [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md) (DMAC priority and hold: registers), [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md) (crossing), [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](08-bandwidth-per-port.md) (bandwidth), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md) (dead target), R1.01.04 C-4 Code and data in the same RAM (C-4).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T10, ARM-DDI0337H, TRM-RKNanoD-1.0, REC:M3b, REC:T35 2027-01-01, REC:T22 2027-01-01, munix@8e4d7b4, NOTES:specs, REC:M3, REC:T45.
