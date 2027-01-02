# A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)

> A2.18.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How do data move between the card and RAM? Through a 32-word FIFO at offset 0x200 (reads pop, writes push), in one of three modes:
polled PIO, PIO on FIFO-threshold interrupts (16 words per interrupt) or DMAC1 on request 12 (SDMMC) / 13 (EMMC) with FIFOTH's burst
equal to the DMAC burst. The FIFO never overruns: when it is full on a read or empty on a write the card side **stops the card clock**,
so a late CPU or a starved DMA costs time, not data. A 4-bit block is 1042 card clocks (21.7 µs at 48 MHz → 23.6 MB/s ceiling); measured
DMA streaming reaches 19.8-20.8 MB/s internal and 19-23 MB/s on the card, and per-command overhead decides small reads. Because the DMA
request is one wire per host, transfers shorter than a burst must go by PIO. Card writes fed by DMA are refused by a settled ruling.
Status: facts SETTLED by the TRM and recorded rates; the burst-tail and FIFO-alias questions are open.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021803-1 | **Back-pressure instead of overrun**: with the FIFO full during a read (or empty during a write) the CIU stops the card clock and, after the data timeout, sets HTO; data are never lost, the transfer only slows | [V TRM] | RK-TRM-1.0 ch10.5.2 "Data transfer commands" item 4; ch10.1 "FIFO over-run and under-run prevention by stopping card clock" |
| F.021803-2 | Every data block carries a CRC16 per DAT line; the host checks read-data CRC; the card checks write-data CRC and answers each written block with a CRC status token | [S SD301] + [V TRM] | SD301 § 4.5; RK-TRM-1.0 ch10.4 RINTSTS bit 15 ("write no CRC") |
| F.021803-3 | Modes: **PIO polled** (CPU reads/writes +0x200, paced by STATUS `fifo_count` bits 29:17; MUNIX today); **PIO interrupt** (RXDR when count > RX_WMark, TXDR when count ≤ TX_WMark; stock: 16 words per interrupt, 8 interrupts per 512-byte sector); **external DMA** (DMAC1 on request 12 SDMMC / 13 EMMC, same thresholds as `dma_req`, CTRL bit 5 = 1, FIFOTH MSIZE = DMAC burst) | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch10.4 FIFOTH, table 2-2; STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021803-4 | FIFO depth = **32 words**: TRM init step 6 "threshold … half the FIFO depth; that is RX_WMark=15; TX_WMark=16"; RX_WMark recommended (FIFO_DEPTH/2) − 1 and TX_WMark FIFO_DEPTH/2 | [V TRM] → [D] | RK-TRM-1.0 ch10.5.2 step 6, ch10.4 FIFOTH |
| F.021803-5 | Consistent with depth 32: stock pre-fills at most 0x20 words before a write command; the TRM says "start filling data the full depth of the FIFO" | [V stock V1.7.8] + [V TRM] | STOCK-V1.7.8; RK-TRM-1.0 ch10.5.2 block-write step 4 |
| F.021803-6 | The FIFOTH example in the TRM uses FIFO_DEPTH = 16: an example of the IP's rules, not this chip's depth | [D] | RK-TRM-1.0 ch10.4 FIFOTH |
| F.021803-7 | STATUS `fifo_count` has 13 bits (max 8191) → FIFO depth ≤ 4096 by field width | [V TRM] + [D] | [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) F.021802-46 |
| F.021803-8 | FIFO window +0x200: **reads pop, writes push** (side effects). The generic IP decodes every address from the FIFO base upward as the FIFO; whether 0x204-0xFFFC alias it on this chip is unknown | [V TRM] + [S public driver] + [U] | RK-TRM-1.0 ch10.4; DW-MSHC-public (data-register offset convention); test T.A2.604-W |
| F.021803-9 | FIFOTH (+0x4C): 30:28 MSIZE (DMA burst), 27:16 RX_WMark, 11:0 TX_WMark; reset 0; value **0x300F0010** (burst 16, RX 15, TX 16) used by stock and MUNIX; not to be changed during a transfer | [V TRM] | RK-TRM-1.0 ch10.4 FIFOTH, ch10.5.1 last line |
| F.021803-10 | MSIZE must equal the DMAC SRC/DST_MSIZE and divide (RX_WMark + 1) and (FIFO_DEPTH − TX_WMark): with depth 32, RX 15, TX 16, MSIZE 16 divides 16 and 16 | [V TRM] + [D] | RK-TRM-1.0 ch10.4 FIFOTH |
| F.021803-11 | Burst 4 / 8 / 16 measured identical in read rate | [M REC:T11 2026-12-21, core A 200 MHz] | REC:T11 |
| F.021803-12 | FIFOTH reset 0 → RX_WMark 0 → generic depth auto-detection would read depth 1 | [V TRM] + [S public driver] | RK-TRM-1.0 ch10.4; DW-MSHC-public |
| F.021803-13 | DMA handshake: one request per host, "high level" (table 2-2); the FIFOTH text speaks of burst requests plus single transfers at the end of a packet. With one wire per host, how a tail shorter than a burst is signalled is unknown | [V TRM] + [U] | RK-TRM-1.0 table 2-2, ch10.4 FIFOTH 27:16, 11:0; test T.A2.605-W |
| F.021803-14 | MUNIX uses DMA only when the byte count is a multiple of 64 and fits its descriptor chain (≤ 10 blocks of 4080 items), and splits DMAC blocks at 4080 items, a whole number of 16-item bursts | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c; soc/rknanod/dmac (RK_DMA_BLOCK_MAX) |
| F.021803-15 | `dma_enable` (CTRL bit 5) with the CPU also touching the FIFO: "data coherency is lost", no arbitration | [V TRM] | RK-TRM-1.0 ch10.4 CTRL bit 5 |
| F.021803-16 | BLKSIZ (+0x1C, reset 0x200, 15:0): 512 for every SD block command; 8 for SCR; 64 for SD status / CMD6 status. BYTCNT (+0x20, reset 0x200, 31:0) = BLKSIZ × blocks; **0 = open-ended** | [V TRM] | RK-TRM-1.0 ch10.4 BLKSIZ, BYTCNT; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) |
| F.021803-17 | TCBCNT (+0x5C): bytes CIU ↔ card, read in full 32 bits; after a failed write it tells how far the host got, **not** what the card programmed (ACMD22 tells that). TBBCNT (+0x60): bytes host/DMA ↔ FIFO | [V TRM] | RK-TRM-1.0 ch10.4 TCBCNT, TBBCNT; [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) |
| F.021803-18 | CTYPE (+0x18): bit 0 = 4-bit, bit 16 = 8-bit (EMMC pads only); must equal the card's width (ACMD6) | [V TRM] | RK-TRM-1.0 ch10.5 "Data Transfer Commands" |
| F.021803-19 | DTO on a DMA read comes only after the DMA has flushed; on a PIO read the driver drains the FIFO remainder after DTO | [V TRM] | RK-TRM-1.0 ch10.5.1 |
| F.021803-20 | Stock's PIO transfer drains the FIFO until empty after DTO, with byte-tail handling; its interrupt service on RXDR moves 16 words and clears, on TXDR moves ≤ 16 words and clears | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021803-21 | Stock's bus-width routine writes CTYPE for 1, 4 or 8 bits | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021803-22 | Stock's DMA start routine has **no callers** (dead): DMAC1 CTL_LO 0x00A12424 / 0x02112124, CFG_HI with SRC/DEST_PER 12/13; decoded with the DMAC1 register layout it is 32-bit with **MSIZE 32**, which does not match FIFOTH's burst 16: the dead path would break the MSIZE rule if ever used | [V stock V1.7.8] + [V TRM DMAC layout] + [D] | STOCK-V1.7.8; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) |
| F.021803-23 | MUNIX DMA and PIO read data phases: limit 200 ms + 2 × bus time (≤ 1 s); an optional slot-presence check (off by default; on in the player image, so a read under way when the card is pulled ends within about 4 ms); the PIO path ends with a short-read check (words left ≠ 0 → data error) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c, component option "presence", products/ap30-player/image.toml |
| F.021803-24 | MUNIX gives each host its own DMAC1 channel and descriptor chain in the player, so the card and the internal flash are read from two tasks at once; the start stage uses one shared channel | [V munix@8e4d7b4] | MUNIX@8e4d7b4 products/ap30-player/main.c; soc/rknanod/first/first.c |
| F.021803-25 | MUNIX sets CTRL bit 5 only inside the DMA path and clears it on every exit; changes FIFOTH only between transfers (before the command, when its burst setting differs from the default) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021803-26 | Measured: polled PIO reads 10.6 MB/s (internal) / 8.5-8.9 MB/s (card) with core A at 48 MHz; DMA 19.8 / 18.9 MB/s | [M REC:M6a, REC:M6b, core A 48 MHz] | REC:M6a; REC:M6b |
| F.A21803-1 | MUNIX's block writes (built only with the write option, which the player image turns on for MUNIX's own area) are PIO: the FIFO is pre-filled before the command, then refilled while it has room; no DMA write path exists in the code | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c, component option "writes" |

## 3. Derivation
**D1. Block timing** [D]. 4-bit: 512·8/4 + 16 (CRC16) + 2 (start, end) = **1042 card clocks**; 1-bit: 4096 + 18 = **4114 clocks**. At
48 MHz 4-bit: 21.7 µs per sector → bus ceiling 23.6 MB/s; at 50 MHz: 24.6 MB/s. Check against a record: a 400 kHz 1-bit CMD17
measured 13.16 ms; the block alone is 4114 / 400 kHz = 10.29 ms; the rest (2.9 ms) is command + card access time [M REC:M6a; D]. These
figures depend on the card clock only, not on the core clock.

**D2. Cost model** [D from M REC:T11, cells 8 and 256 sectors; t = a + b·n]:
- internal SD NAND: a ≈ 0.30 ms, b ≈ 24.7 µs/sector (20.8 MB/s streaming; ≈ 3 µs ≈ 140 card clocks gap per block beyond the 21.7 µs
  ideal). From the model: **one sector ≈ 0.32 ms, eight ≈ 0.50 ms** [D, extrapolated]: the record never measured 1-sector reads, and its
  internal 8/32-sector cells are quantised by the 200 µs sleeps of the measuring loop, so `a` is approximate (± 0.2 ms). A read of eight
  sectors can never cost less than a read of one.
- microSD (a 512 GB exFAT card): a ≈ 0.82 ms, b ≈ 22.2 µs/sector (23.1 MB/s; ~0.5 µs gap per block: 22.2 − 21.7).
- Consequence: per-command cost, not bandwidth, decides small reads → reading ≥ 64 KiB per command where buffers allow gives +55 % on
  the card, +14 % internal [M REC:T11]. The read-size policy is C6.01.06 Read cost and large reads.

**D3. CPU cost of PIO vs DMA** [D; cycle figures labelled with their clock].
- PIO on interrupts (stock): one interrupt per 16 words (64 B), rate R/64. Cost per interrupt c ≈ 21-26 cycles entry + exit (measured
  IRQ row, 21.0 at 48 MHz, 26.0 at 200 MHz [M REC:T10]; Arm's 12-cycle entry holds only with zero-wait memory) + 16 × (FIFO load + RAM
  store) + bookkeeping ≈ 80-130 cycles. CPU share = (R/64)·c/f: at R = 10 MB/s (156,250 interrupts/s) and c = 100: **33 % at 48 MHz,
  11 % at 144 MHz, 8 % at 200 MHz**.
- Polled PIO (MUNIX): ≈ 18 cycles/word measured at 48 MHz ([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-24) → 4.5 cycles/byte: 10 MB/s needs ≈ 45 MHz of core
  time (the core spins for the whole read at any clock).
- DMA: setup ≈ 1-2 µs + one completion interrupt; the transfer costs the core only bus contention. At 20 MB/s = 5 M words/s the DMA
  takes 5 M of the RAM port's accesses per second: **10.4 % of one port at 48 MHz, 3.5 % at 144 MHz, 2.5 % at 200 MHz** (port clock =
  core A's clock; metric: share of one SRAM port's access slots) ([A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md)).

**D4. Why back-pressure makes PIO safe** [D from F.021803-1]. The CIU can never push a word into a full FIFO or take one from an empty
FIFO: it stops the card clock instead. So the only failure of a slow mover is time (up to HTO after TMOUT[31:8], [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) D2), never
lost or duplicated data. This is why polled PIO works under interrupts and a busy bus, and why HTO on a write is not an error.

**D5. The burst-tail rule** [D from F.021803-10, F.021803-13]. With one request wire, a transfer that is not a whole number of bursts may
leave a tail that never moves (if the host raises only burst requests) or moves as singles (if it can signal them). The rule that
avoids the question: DMA only for whole bursts (16 words = 64 bytes at the stock burst). Every 512-byte sector qualifies; SCR (8 B) goes
by PIO; SD status (64 B) is exactly one burst.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021803-1 | One request wire per host: only transfers that are a whole number of FIFOTH bursts can be relied on by DMA; anything else (SCR) by PIO | D5, F.021803-13, F.021803-14 | 0 B · ~8 B [E] · one modulo test per transfer · 0 | a tail that never moves: DMAC never completes, timeout | WORKING (until T.A2.605-W) | C1.01.15 Storage host for the internal flash (EMMC controller), C1.01.16 Storage host for the card slot (SDMMC controller) |
| R.021803-2 | FIFOTH MSIZE must equal the DMAC burst and divide both watermarks (0x300F0010 for burst 16); FIFOTH may change only between transfers | F.021803-9, F.021803-10 | 0 B · 0 B · 1 AHB store when the burst changes · 0 | DMA waits for a burst that never comes, or reads past the data | SETTLED (forced by F.021803-9, -10) | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (the DMAC1 service sets the matching burst) |
| R.021803-3 | BYTCNT = 0 means open-ended: BLKSIZ and BYTCNT must be computed in one place from (n, 512) or the fixed small sizes, and BYTCNT never 0 | F.021803-16; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) C.021808-5/6 | 0 B · 0 B · 0 · 0 | an open-ended transfer reads or writes until stopped; oversize reads overrun RAM | WORKING | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021803-4 | The FIFO has no arbitration between CPU and DMA: CTRL bit 5 set only while DMA moves the data, cleared on every exit; no CPU FIFO access while it is set | F.021803-15, F.021803-25 | 0 B · ~8 B [E] · 2 AHB read-modify-writes per DMA transfer · 0 | "data coherency is lost" | SETTLED (forced by F.021803-15) | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021803-5 | An aborted transfer can leave words in the FIFO: FIFO reset before every data command | E.021803-1 | 0 B · ~8 B [E] · 1 AHB store + poll per data command · 0 | stale words read as data / sent to the card | WORKING | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021803-6 | DMAC1 may stall or lose data on HIGHRAM when PD_HIGH is off or gated (the CPU read zeros and lost stores with PD_HIGH off, a clock-gated AHB target hung the bus; DMAC1 itself not measured): DMA buffers for the hosts only in SYSRAM0 / PMU-SRAM | E.021803-4; [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) | 0 B · 0 B (placement) · 0 · 0 | a stalled DMAC1 or lost data | WORKING | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| R.021803-7 | CTYPE must equal the card's width: 4-bit only after ACMD6 was answered; 1-bit on every identification | F.021803-18, E.021803-5 | 0 B · 0 B · 1 AHB store per identification · 0 | SBE/DCRC on every read, writes rejected | WORKING | C1.01.16 Storage host for the card slot (SDMMC controller) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021803-1 | FIFO not empty before a data command | FIFO reset first | — |
| E.021803-2 | DMA channel stopped but the host still requesting | TRM DMA reset sequence (wait `dma_req` = 0) ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) D1) | — |
| E.021803-3 | DMA length not a multiple of the burst | PIO for such lengths | T.A2.605-W |
| E.021803-4 | DMA buffer in HIGHRAM with PD_HIGH off / clocks gated | DMAC1 may stall or lose data; forbid by placement | — |
| E.021803-5 | Bus-width mismatch after a card swap at the same CTYPE | reset CTYPE to 1-bit on every identify | — |
| E.021803-6 | PIO reader held off for > TMOUT[31:8] (0.34 s at a 50 MHz card clock) | HTO, then the read fails; read again | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021803-1 | DMA for writes (DMAC1 memory-to-peripheral on request 12/13, burst = FIFOTH) | CPU free during writes; ~2× PIO rate; CPU free during the 1-95 ms internal commits | ~160 B descriptors · ~200 B [E] · −4.5 cycles/byte · ≈ 0; BYTCNT must stay exact (R.021803-3) | medium | — | **refused (C-20)**: DMA-fed card writes are ruled out; writes stay PIO (C6.01.08 Write admission and fences) |
| O.021803-2 | Larger reads: 64 KiB per command | +55 % on the card, +14 % internal [M REC:T11] | 64 KiB buffer RAM · 0 · fewer commands · less active time | high | buffer RAM | adopted as policy in C6.01.06 Read cost and large reads |
| O.021803-3 | DMA instead of PIO on interrupts | 33 % → ~0 % CPU at 10 MB/s and 48 MHz (11 % → ~0 % at 144 MHz) (D3) | one DMAC1 channel per host · ~40 B [E] · 0 · less core time | high | — | adopted for reads: C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021803-1 | RAM after a read buffer | BYTCNT/BLKSIZ larger than the buffer: DMA/PIO writes past it | canaries, the DMAC1 service's descriptor check | restart | R.021803-3 |
| C.021803-2 | data read back | a stale FIFO word from an aborted transfer | none at the bus | re-read | R.021803-5 |
| C.021803-3 | data of a read or write | CPU and DMA both moving the FIFO | mismatch / short transfer | retry | R.021803-4 |

FIFO injection and stray FIFO loads (silent, valid CRC): [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) C.021808-9/10.


## 8. Protection and security
The data path itself moves at most BYTCNT bytes and the DMA descriptor bounds the destination, so a hostile card cannot make the host
write RAM beyond a request [D from BYTCNT semantics and the descriptor check; [A2.18.07 SDMMC host (0x6002_0000)](07-sdmmc-host.md) § 8]. The FIFO window is the silent path for a
stray store (valid CRC on injected words): [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 8. Weakest path: core-B code (no MPU) can load or store the FIFO
window and steal or inject words without any trace in the host's status. RAM safety rests on DMAC1's validated transfers
(C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked); injected data persists on the card.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021803-1 | T.A2.604-W: after a CMD17 (512 B in the FIFO, PIO, no DMA), read `base+0x400` once and STATUS before and after | `fifo_count` drops by 1 (alias) | count unchanged: only 0x200 is the FIFO, the window is narrower | F.021803-8; stray-load reach in [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) |
| Q.021803-2 | T.A2.605-W: DMA read of SCR (8 B) with burst 16 | DMAC never completes (one request wire) | completes → single requests exist | R.021803-1 |

## 10. Cross-links
- Up: [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) — BIU and FIFO; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) — the DMA engine; [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md) — requests 12/13; [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) — what the DMA costs the core; [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) — interrupt cost.
- Down: C6.01.06 Read cost and large reads — read-size policy; C6.01.07 The stall budget and the pacing of work that can wait — stalls; C6.01.08 Write admission and fences — writes stay PIO; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked — validated DMA; C1.01.15 Storage host for the internal flash (EMMC controller), C1.01.16 Storage host for the card slot (SDMMC controller) — driver contracts.
- Sideways: [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) — where host buffers may lie; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) — FIFO stray stores; [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) — DTO, HTO, FRUN.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch10.1, ch10.4 (FIFOTH, BLKSIZ, BYTCNT, TCBCNT, TBBCNT, CTYPE, CTRL bit 5, RINTSTS), ch10.5.1, ch10.5.2; table 2-2.
- SD301 — § 4.5 (data CRC, CRC status token) ([S], not read first-hand).
- DW-MSHC-public — FIFO data-register convention, depth auto-detection.
- STOCK-V1.7.8 — PIO transfer, interrupt service, bus width, dead DMA start.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c; soc/rknanod/dmac; products/ap30-player/main.c; soc/rknanod/first/first.c.
- REC:M6a, REC:M6b (core A 48 MHz), REC:T10 (IRQ rows), REC:T11 (2026-12-21).
