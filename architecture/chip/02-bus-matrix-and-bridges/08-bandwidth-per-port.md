# A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA

> A2.02.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** how much of each RAM port do the device streams (display, card, audio) and the cores take, and when should a copy use the
DMA? **Answer:** the metric is **% of a port** (the fraction of one RAM port's slots, f_hclk of its domain, a stream occupies), not "% of the
bus" and not "% of a DMAC1 master's time" (A2.02.03 D4). In the worst realistic scenario at 200/100 MHz (24/192 playback from a card,
full-frame display flushes as fast as the panel takes them, a 19.8 MB/s storage burst) **no device stream takes more than ~4 % of any RAM
port**: display flush 4.1 %, card 2.5 %, audio < 1 %. The display share stays ≈ 4 % at every clock (the panel is paced by hclk); the card
is card-paced, so its share grows as the clock falls: 3.4 % at T-144's 144 MHz, 10.3 % at 48, 20.6 % at 24 MHz. HIGHRAM1's single port is
shared by the input-ring DMA, the PCM-ring DMA, staging copies and core B's data accesses; the streams take ≈ 1.5 % of it at core B
100 MHz, ≈ 4 % at 36 MHz. The dominant users of every port are the cores themselves; above the response-cycle threshold core A's own
fetches can saturate its code port. So the memory problem on this chip is never bandwidth; it is latency, collisions and hold
time ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md)). A core copy with `LDM`/`STM` takes ≈ 2.5 / 2.6 cycles per word (measured PUSH+POP of 8, row H9, at 48 / 200 MHz; Arm's 1 + N predicts
2.25), against DMA 3.1 at MSIZE 4 and ≈ 2.3 predicted at MSIZE 16: comparable, so DMA wins only when the core has something else to do, or
across the bridge. Status: **WORKING** [D from M rates REC:M4D, REC:M6b, REC:T10, REC:M3b]; LDM/STM at 200 MHz pending T.02.068-W.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020208-1 | Display: DMAC1 SYSRAM0 → VOP (4-phase, 1/1/1 timing), 142,080 B per 296×240×16-bit frame: 19.3 ms at 48 MHz (panel-bound; the CPU ran at full rate during a flush), 4.65 ms at 200 MHz (32.7 ns per byte) | [M] | REC:M4D · NOTES:specs |
| F.020208-2 | Storage: DMAC1 MSHC FIFO → RAM, 4-bit HS, burst 16: 19.8 MB/s internal SD NAND, 18.9 MB/s microSD (core at 48 MHz); wire rate 25 MB/s at a 50 MHz card clock (SD 2.0) | [M] [V] | REC:M6b · NOTES:specs |
| F.020208-3 | Audio: 192 kHz × 2 × 32 bit = 384 k words/s; 768 kHz (upper bound of any PCM the DAC could take) = 1.54 M words/s; DSD stereo input: DSD64 2.8224 MHz × 2 / 8 = **705.6 KB/s**, DSD128 1.41 MB/s, DSD256 **2.82 MB/s** (0.706 M words/s; the highest stream) | [D] | — |
| F.020208-4 | Core copies: `LDM`/`STM` of 8 words SYSRAM0 → SYSRAM0: Arm's 1 + N predicts (9 + 9)/8 = 2.25 cycles/word at 48 MHz and ≈ (10 + 9)/8 ≈ 2.4 at 200 MHz (SEQ rule); **measured** PUSH+POP of 8 (row H9) = 20.00 / 20.99 cycles = **2.5 / 2.6 cycles per word copied**; a word `LDR`/`STR` loop at 200 MHz ≈ 2.3 + 1 + loop ≈ 4 (munix@8e4d7b4's `memcpy` is a word loop unrolled by 4, `sdk/src/libc.c:40-52`); DMAC1 MSIZE 4, best masters 3.1; MSIZE 16 ≈ 2.3 predicted | [V] [M] [D] | ARM-DDI0337H §18.3 · REC:T10 (H9) · REC:M3b · munix@8e4d7b4 |
| F.020208-5 | An earlier budget (all DMA accesses at 2 cycles above 150 MHz): I2S 192 kHz 0.8 % of a port at 48 MHz / 0.4 % at 200; card at 20 MB/s 10 % / 5 %; panel 60 fps 2.1 M words/s 4.4 % / 2.1 %. Refined: the card row is 2.5 % at 200 MHz because DMA **writes** take one slot (NONSEQ rule, [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)) | [D] | — |
| F.020208-6 | Bandwidth per RAM for single (NONSEQ) reads ≈ f_hclk / (1 + r) words/s (r = response cycle): 48 M words/s at 48 MHz, 100 M words/s at 200 MHz with r = 1; sequential beats and writes run at f_hclk | [D] | — |
| F.020208-7 | At 24 MHz (PLL off) a 192 kHz stream takes 1.6 % of one RAM port | [D] | — |



## 3. Derivation
**D1. The budget table, scenario W.** Core A 200 MHz (response cycle on), core B 100 MHz, 24-bit/192 kHz from a card, display
full frames at the panel's pace (timing 1/1/1), storage burst 19.8 MB/s (internal SD NAND; microSD 18.9). Share = words/s × slots/word ÷ capacity (capacities: [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) F.020203-2).

| Stream | Port | Words/s | Slots/word | Share of port | Mark |
|---|---|---|---|---|---|
| Display flush (DMA reads, bursts of 16) | frame buffer's RAM (SYSRAM0 today) | 7.64 M | 1 + 1/16 (SEQ) | **4.1 %** at 200 MHz; 60 fps full frames 1.1 % | [M REC:M4D]; [D] |
| Card read, DMA writes | sector buffer's RAM | 4.95 M | 1 | **2.5 %** at 200 MHz; 10.3 % at 48 MHz | [M REC:M6b]; [D] |
| I2S DMA reads of the PCM ring | HIGHRAM1 | 0.384 M | 1 (+ the crossing on DMAC1's side) | **0.4 %** at 100 MHz | [D] |
| Core B PCM writes | HIGHRAM1 | 0.384 M | 1 | 0.4 % | [D] |
| Input ring fill (DSD256 2.8 MB/s, highest stream) | HIGHRAM1 | 0.7 M | 1 | 0.7 % | [D] |
| Core A instruction fetch, sequential code | code RAM (SYSRAM1) | up to 1 per 1-2 cycles | 2 at 200 MHz | **50-100 %** | [D from V Cortex-M3 TRM §12.3] |
| Core A data | data RAM | 0.2-0.4 per cycle (typical compiled code, 20-40 % loads/stores) | 1-2 | 20-60 % | [S Hennessy & Patterson 6th ed. ch. 2/A]; [D] |
| Core B fetch / data | HIGHRAM0 / HIGHRAM1 | similar | 1 at 100 MHz | 50-70 % / 20-40 % | [D] |

**Rows at other operating points** (% of a port; display paced by hclk, card by the card, audio by the sample rate; core A / core B
clocks) [D]:

| Stream (port) | 24/24 (PLL off) | 36/36 (T-144 low) | 48/48 | 50/50 | 72/72 | 144/144 (T-144) | 200/100 |
|---|---|---|---|---|---|---|---|
| Display flush, full frames at the panel's pace (frame buffer's RAM) | ≈ 4.1 % | ≈ 4.1 % | 4.1 % (19.3 ms per frame, M4D) | ≈ 4.1 % | ≈ 4.1 % | ≈ 4.1 % | 4.1 % |
| Storage burst 19.8 MB/s, DMA writes (sector buffer's RAM) | 20.6 % | 13.8 % | 10.3 % | 9.9 % | 6.9 % | 3.4 % | 2.5 % |
| Two storage hosts at once (card + internal SD NAND, 2 × 4.95 M words/s, into two buffers) | 2 × 20.6 % | 2 × 13.8 % | 2 × 10.3 % | 2 × 9.9 % | 2 × 6.9 % | 2 × 3.4 % | 2 × 2.5 % (same port: 5 %) |
| I2S DMA reads of the PCM ring (HIGHRAM1, core B clock) | 1.6 % | 1.1 % | 0.8 % | 0.8 % | 0.5 % | 0.27 % | 0.4 % |
| Input ring fill, DSD256 0.706 M words/s (HIGHRAM1) | 2.9 % | 2.0 % | 1.5 % | 1.4 % | 1.0 % | 0.5 % | 0.7 % |

**HIGHRAM1 port row** (the binding single port: input-ring DMA + PCM-ring DMA + core B's PCM writes + staging copies + core B's data
accesses) at core B 100 MHz: 0.7 % (DSD256 fill; the staging copy that feeds it is the same words) + 0.4 % (PCM DMA) + 0.4 % (core B PCM
writes) ≈ **1.5 % of streams** + core B's own data accesses 20-40 % ⇒ ≈ 21-42 % of the port; at core B 36 MHz the streams take ≈ 4 % (2.0 + 1.1 + 1.1)
(core B's own share is a fraction of its own cycles at any clock) [D]. The port fits; what binds is that every slot of the streams is a
slot core B's decode loses, and that core A's and DMAC1's crossings into HIGHRAM1 wait behind core B's accesses (A2.02.03 E.020203-2).

**Result:** no device stream uses more than ~4 % of any port at 200/100 MHz; at lower clocks the card-paced burst grows to 10-21 %
(48-24 MHz) and two storage hosts at once double it, still within a port; the HIGHRAM1 port is dominated by core B itself. What would break it: a stream placed in a port the core already saturates
(e.g. card DMA into the code RAM above the threshold, where core A's fetches take 50-100 %): the stream still fits, but each of its slots
is a slot the core loses (C-4).

**D2. Device-paced streams.** Display at 200 MHz: 32.7 ns per byte = 7.6 M words/s from SYSRAM0, 4 % of its slots; at 48 MHz the
panel bus sets the pace (19.3 ms per frame); the strobe timing counts hclk, so the share stays ≈ 4 % at every clock. The panel interface,
not RAM, is the limit (C8.01.07 Display DMA, bandwidth and audio: a small share of DMAC1's time; display burst × t_B ≤ t_m / 4: its "15 %" is a share of a DMAC1 master at the out-of-spec 1/1/1 timing, 3.7-7.4 % at 2/6/2, a different metric from the port share here). Storage: 19.8 MB/s = 4.95 M words/s, 10 %
of a port at 48 MHz, 3.4 % at 144 MHz, 2.5 % at 200 MHz. Audio: 768 kHz stereo = 1.54 M words/s = ≈ 1.5 % of HIGHRAM1 at 100 MHz, 3.2 % at 48 MHz.

**D3. Cross-domain streams** are capped by the bridge, not the ports: ≈ 18 MB/s at 48/48 MHz, ≈ 51 MB/s (HIGHRAM0) / ≈ 44 MB/s
(HIGHRAM1) at 200/100, ≈ 55 MB/s predicted at T-144, ≈ 9 MB/s at 24/24 ([A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md) D5). Every audio
stream fits; a full-speed card stream into HIGHRAM at 48 MHz does not quite.

**D4. Core vs DMA copies.** From F.020208-4: the core moves memory at ≈ 2.5-2.6 cycles/word (measured), the DMA at 3.1 (MSIZE 4) or
≈ 2.3 (MSIZE 16, predicted): comparable, not "as fast as" in general. LDM/STM bursts skip the response cycle on their SEQ beats
([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)), so above the threshold block moves should use them; at T-144 (no response cycle) the
word loop and LDM/STM differ by the loop overhead only. DMA buys parallelism only (the core can sleep or
work meanwhile) and is the only reasonable mover across the bridge where neither is fast.

**D5. Energy.** Every slot costs energy whether or not it carries useful data; NONSEQ reads above the threshold cost the same
energy and twice the time. The fewest slots for the work is the energy rule as well as the speed rule (C4.02.01 Ranked levers).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020208-1 | No device stream needs more than ~4 % of a RAM port at 200/100 MHz, ≤ 21 % (the card burst) down to 24 MHz; the design bounds are latency and hold time, not bandwidth (metric: % of a port) | D1 | 0 · 0 · 0 · 0 (an analysis rule) | work spent on the wrong bound | WORKING | C12.03.03 bus interference; C7.02.02 DMAC1 priority and hold |
| R.020208-2 | Move blocks with `LDM`/`STM` (or DMA bursts), not word loops, wherever the clock is above the response-cycle threshold | D4 | RAM 0 · code ≈ +20-40 B in the copy routines · saves ≈ 1.4-1.5 cycles per word at 200 MHz, ≈ loop overhead at T-144 · battery: fewer slots | ≈ 4 vs ≈ 2.4 cycles/word | WORKING (pending T.02.068-W) | C13.01.06 speed (library copy routines) |
| R.020208-3 | DMA targets of bulk streams live in PMU-SRAM if room, else SYSRAM0; never in SYSRAM1 (core A's code port) | D1 | RAM: the buffers move banks (bytes owned by C2.01) · code 0 · saves the stream's slot share of core A's code port (2.5-10 %) · battery 0 | core A slows by the stream's slot share during bursts | WORKING C-4 | C2.00.03 code and data separation (C-4); C2.01.02 core A's map; C2.01.04 PMU-SRAM allocation |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020208-1 | Card burst, display flush and 24/192 playback all at once (scenario W) | fits: ≤ 4 % per port at 200/100 MHz, ≈ 27 % of one DMAC1 master's time ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) D4) | — |
| E.020208-2 | Card DMA into SYSRAM1 while core A runs hot code at 200 MHz | the stream fits; core A loses the stream's slots (2.5 % at 200 MHz, 3.4 % at 144, 10 % at 48) | — |
| E.020208-3 | Playback at 24 MHz with the PLL off (deep idle) | a 192 kHz stream takes 1.6 % of a port: bandwidth no obstacle | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020208-1 | Block moves with `LDM`/`STM` of 8 words (memcpy/memmove/memset, ring copies) | ≈ 2.5-2.6 (H9) vs ≈ 4 cycles/word for word loops at 200 MHz | small library change; check T.02.068-W first | [D] from [M] H9 | — | pending in C13.01.06 speed (after T.02.068-W); price: ≈ 20-40 B code · −1.4 cycles/word at 200 MHz · battery: fewer slots |
| O.020208-2 | DMA buffers in PMU-SRAM (separate port, SYSRAM speed) | removes all DMA collisions with core A's code and data ports | PMU-SRAM 64 KiB, 98 % used today (folder tables, records) | [M REC:T10 R3]; [D] | room in PMU-SRAM | pending in C2.05.02 DMA interference (PMU-SRAM room owned by C2.01); price: up to 64 KiB of PMU-SRAM (98 % used) · 0 code · removes DMA collisions with core A's ports · battery 0 |
| O.020208-3 | Copy small buffers with the core, large ones (≥ a few hundred words) with DMA while the core sleeps or works | DMA only buys parallelism | DMA set-up + completion interrupt ≈ 50-100 cycles | [D] | — | adopted by C1.01.06 DMAC1 service (size threshold for DMA copies); price: DMA set-up ≈ 50-100 cycles per copy · parallelism only · battery: the core may sleep meanwhile |

**Not worth doing [D]:** chasing bandwidth (no stream uses > 4 % of a port); placing the PCM ring in SYSRAM to "save" DMAC1 time (moves the
cost onto core B, [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md)).



## 7. Corruption modes
None known at this level: bandwidth shares do not corrupt data; a deadline missed through hold time is C.020203-1 in [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md).

## 8. Protection and security
A hostile master cannot exhaust a port's bandwidth with one DMA channel (store-and-forward leaves ≥ 13-35 % to the core, [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) D1); two
bulk channels into one RAM could (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Only the kernel programs DMA (R.020202-2), so this is a bug class, not an attack surface. Port occupancy is
observable by timing (the channel of [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md) D8).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| At 200 MHz time `LDM` of 8 words vs 8 `LDR` from SYSRAM0; also `LDRD` | T.02.068-W ([A2.01.03 Measured cycle table (T10) and the per-instruction constants](../01-cortex-m3-cores/03-measured-cycle-table.md)) (also T.01.201-D, T.11.024-W) | LDM ≈ 10 cycles, 8 LDR ≈ 18, LDRD ≈ 4 | LDM ≈ 17 → every read pays; O.020208-1 shrinks; H9's 21 needs another explanation | R.020208-2 |
| DMA cost vs MSIZE | T.02.107-W ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md)) | MSIZE 16 ≈ 2.3 cycles/word | ≥ 3 | D4 DMA row |



## 10. Cross-links
- Up: [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](03-arbitration-and-contention.md) (slot model, capacities), [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md) (bridge ceiling), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (NONSEQ rule), [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../../physics/02-memory-physics/03-single-port-arbitration.md) (single-port law).
- Down: C8.01.07 Display DMA, bandwidth and audio: a small share of DMAC1's time; display burst × t_B ≤ t_m / 4 (display DMA bandwidth vs audio), C2.00.02 Bank roles (BM-1) (bank roles), C2.05.02 DMA interference on code, data and stack ports (DMA interference), C4.02.01 Ranked levers (energy levers).
- Sideways: [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](01-topology.md) (topology), [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md) (DMAC priority and hold), R1.01.04 C-4 Code and data in the same RAM (C-4).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M4D, REC:M6b, ARM-DDI0337H, REC:M3b, munix@8e4d7b4, REC:T10.
