# A3.05.02 TM3F04GUAI: write and read behaviour

> A3.05.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** How long does the internal chip take to read and to write, where do the long pauses come from, and which numbers must the
storage and sound layers plan with?
**Answer.** Reads are bus-bound: **19.8 MB/s** with DMA at 50 MHz, 4-bit; a DMA read of n sectors costs t(n) ≈ 0.30 ms + n × 24.7 µs
(0.32 ms for one sector, 0.50 ms for eight), an upper bound that includes the host's own set-up. Writes are dominated by the chip's
housekeeping: a 2-sector commit takes 1.13 ms at best, 5-6.5 ms on average, and **about one commit in 19 takes 94.6-95.3 ms**, most likely
a block copy and erase inside the controller. The data sheet states no worst write time; the SD specification allows 250 ms. So the
planning figure is **95 ms seen, 250 ms by rule**, and at 192 kHz / 24 bit no write to this chip can be hidden under playback from it.
**Status:** WORKING (T.03.200-W fixes the pause model: period, size dependence).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030502-1 | DMA read rate 19.8 MB/s (internal chip), at 50 MHz 4-bit, core A at 48 MHz; bursts of 4, 8 or 16 words make no difference (all within 0.5 %); sleeping during the DMA costs 1.8 % | [M REC:M6b 2026-11-30; M REC:T11 2026-12-21 R1] | `REC:M6b` · `REC:T11` |
| F.030502-2 | PIO read (polled, core A at 48 MHz): CMD17 160-185 µs per sector | [M REC:M6a 2026-11-30] | `REC:M6a` · `NOTES:spec-storage` |
| F.030502-3 | REC:T11 (best of 3, n sectors per CMD18, internal chip): 8 sectors 8,000 KiB/s (0.50 ms), 32 sectors 16,000 KiB/s (1.00 ms), 128 sectors 18,287 KiB/s (3.50 ms), 256 sectors 19,350 KiB/s (6.62 ms). The straight line through n = 8 and n = 256 gives **t_sec = 24.7 µs, t_cmd = 0.30 ms**. The record's build slept in 200 µs steps while the DMA ran, so each cell is quantised; single-sector DMA reads were not measured | [M REC:T11 2026-12-21 R1; D fit] | `REC:T11` |
| F.030502-4 | Bus floor: one 512 B block on 4 lines at 50 MHz = 1,024 data + 16 CRC + start + end = 1,042 clocks = 20.8 µs; t_sec = 24.7 µs is 1.19 × the floor, so the sustained rate is bus-bound and t_cmd is the variable | [D] | `NOTES:research` |
| F.030502-5 | Half efficiency at n½ = t_cmd / t_sec = **12 sectors**; 90 % at 9 n½ ≈ 108 sectors ≈ 55 KiB | [D from F.030502-3] | `REC:T11` |
| F.030502-6 | Rated speeds of the 4 Gbit part: read 17 MB/s, write 10 MB/s sequential | [V DS:TM3F-V1.5 § 12 p. 16] | `DS:TM3F-V1.5` |
| F.030502-7 | 2-sector commit (the settings slot) with its read-back: **1.13 ms min, 5-6.5 ms average, 94.6-95.3 ms about 1 commit in 19** | [M REC:M12b 2026-12-27] | `REC:M12b` |
| F.030502-8 | Worst write time: not stated by the TM3F sheet, nor by two relatives' sheets (another SD NAND maker's 4 Gbit part and a third maker's 1 Gbit part) | [V DS:TM3F-V1.5 (absence); S relatives; U value] | `DS:TM3F-V1.5` · `NOTES:research` |
| F.030502-9 | A relative 4 Gbit SLC part is rated 90 random-write IOPS ≈ 11 ms on average: many small writes are slow on this kind of part | [S relative's catalogue 2025-04] | `NOTES:research` |
| F.030502-10 | SD write limits: busy 250 ms for standard capacity at a gap; last busy 250 ms (SDHC) / 500 ms (SDXC); two blocks across a physical border 500 ms each; after CMD12 counted from its response | [S SPEC:SD-PL-3.01 § 4.6.2.2] | `SPEC:SD-PL-3.01` |
| F.030502-11 | SD read limit: 100 ms per block, also between blocks | [S SPEC:SD-PL-3.01 § 4.6.2.1] | `SPEC:SD-PL-3.01` |
| F.030502-12 | Real cards exceed the write rule: Linux raised its last-busy wait from 300 ms to **3 s** in 2012 ("crappy SD cards") | [V Linux commit 3bdc9ba892d6, drivers/mmc/core/core.c] | `NOTES:research` |
| F.030502-13 | No read command may be issued while the card is programming; CMD13 is legal at any time, also while programming | [S SPEC:SD-PL-3.01 § 4.3, § 4.3.4] | `SPEC:SD-PL-3.01` |
| F.030502-14 | A busy card needs a clock edge to release DAT0; the clock may stop while busy | [S SPEC:SD-PL-3.01 § 4.4] | `SPEC:SD-PL-3.01` |
| F.030502-15 | SD 2.0 has no command that tells the card "now is a good time to clean up"; the chip enters sleep by itself when no command arrives for 5 ms ("the host does not have to take any action") | [S SPEC:SD-PL-3.01 (absence); V DS:TM3F-V1.5 § 8.3 p. 9] | `SPEC:SD-PL-3.01` · `DS:TM3F-V1.5` |
| F.030502-16 | A write block that fails its CRC16 is discarded with every later block of the same write | [S SPEC:SD-PL-3.01 § 4.3.4] | `SPEC:SD-PL-3.01` |
| F.030502-17 | A CPU-fed copy of 128 sectors is planned at ≈ 5.4 ms; the data sheet's 10 MB/s gives 6.5 ms for 64 KiB | [S REC:T28 plan figure (not yet run); D from F.030502-6] | `REC:T28` · `DS:TM3F-V1.5` |
| F.030502-18 | Write energy ≈ 10-26 nJ/B (10 MB/s, 30-80 mA at 3.3 V); a 95 ms clean-up ≈ up to 25 mJ (95 ms × 80 mA × 3.3 V) | [D from V DS:TM3F-V1.5 § 10.2 p. 14 and M CSD current code 6 (F.030501-10)] | `DS:TM3F-V1.5` · `REC:M6a` |

## 3. Derivation
**3.1 What the 95 ms are.** Statement: the 95 ms pauses are the controller merging a log block: small writes go to a spare block; when it is
full, valid pages are copied into a fresh block and a block is erased. Assumptions: a log-block translation layer (the usual scheme for cards
[S LWN 428584]); 2 KiB pages [U]; 128 KiB block [U physically]; SLC tPROG ≈ 200-300 µs, tBERS ≈ 2 ms [S generic SLC sheets]. Sketch:
64 pages × (tR 25 µs + tPROG ~1.4 ms including controller overhead) + erase ≈ 95 ms → ≈ 1.5 ms per 2 KiB page [D]. Plausible, not
proved. What breaks it: T.03.200-W shows pauses that grow with the write size (then the pause is per byte, not a merge) or no pauses with a
fixed slot (then they come from alternating slots, not from the count).

**3.2 Merge period.** 1 in 19 commits [M REC:M12b 2026-12-27]. With 2-sector (1 KiB) commits and 2 KiB pages, a 64-page log block holds
~64-128 commits if each commit took a fresh page; 19 suggests a smaller log area, a per-commit overhead of several pages (metadata), or
merges triggered by the slot alternation [D, U]. T.03.200-W's "2 / 5 places" and "same one" rows decide it.

**3.3 Write amplification (chip view).** WA ≈ (S_p / s) × (L + P) / L for a host write of s < S_p bytes and a merge after L log pages in a
block of P pages [D]. With s = 1 KiB, S_p = 2 KiB [U], P = 64 [U], L = 19 [M]: WA ≈ 2 × 83 / 19 ≈ 8.7 [D].

**3.4 Lifetime (wear does not bind).** 1 commit a minute = 1.4 MiB/day from the host ≈ 12 MiB/day of NAND (1.41 × 8.7). Levelled over only 80 spare
blocks [U]: 80 × 10^5 × 128 KiB ≈ 1 TiB → ~80,000 days. With no levelling at all: one block erased per 19 commits, 100,000 erases → 1.9 M
commits ≈ 3.6 years non-stop at one a minute, 43 years at 2 h/day [D, with the 100 K P/E of F.030501-16]. **Pauses and tears bind, wear
does not.**

**3.5 Pauses against sound.** Sound never waits iff T_hand ≥ T_stall + t(n) + T_sched. One command runs at a time per host, so a read
behind a write waits for the whole busy. Full input buffers hold 0.53 / 0.18 / 0.08 s at 44.1/16, 96/24, 192/24 [S storage notes]; the
need for this chip is 95 + 30 = 125 ms [D]. Met at 44.1/16 and 96/24; **not at 192/24** (80 ms in hand, of which 7/8 is usable) [D]. This
is the physical root of the "never" verdict in C6.01.07 The stall budget and the pacing of work that can wait,
not a tuning choice. The second host (microSD) is independent: a 95 ms internal busy cannot delay a card read
(C6.00.03 The two hosts are independent).

**3.6 Read cost.** t(n) = t_cmd + n × t_sec with t_cmd ≈ 0.30 ms, t_sec ≈ 24.7 µs (F.030502-3): **one sector ≈ 0.32 ms, eight ≈ 0.50 ms**,
64 KiB ≈ 3.5 ms [D]. Energy and time per byte fall with n: E/byte ∝ t_cmd / (512 n) + t_sec / 512 [D]. Conditions: DMA at 50 MHz 4-bit,
core A at 48 MHz, a build that slept in 200 µs steps during the DMA. The fit's cells are quantised by those sleeps and the one-sector value
is extrapolated, not measured; a polled PIO CMD17 took 160-185 µs (F.030502-2), half the model's t(1), so the 0.30 ms intercept holds the
DMA path's own set-up and sleep rounding, and is an upper bound for the chip's access time. The 8-sector metadata window and ≥ 64 KiB stream
reads follow (C6.01.06 Read cost and large reads).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030502-1 | Software writing the internal chip must plan with **95 ms** as the seen busy and **250 ms** as the legal busy, and must not declare the chip silent before about 3 s of busy (waiting asleep) | F.030502-7, F.030502-10, F.030502-12 | 0 · ~40 B [E] · one sleep per 0.5 ms of busy · ≈ 0 | declaring a slow-but-legal chip dead → re-identify → CMD0 → destroyed programming ([A3.05.03 TM3F04GUAI: power loss and resets during a write](03-power-loss-during-write.md)) | WORKING |
| R.030502-2 | A write counts only when the final busy is released and CMD13 reports `tran` with no error bit | F.030502-13 | 0 · ~60 B [E] · 1-n CMD13 per write · 0 | a cut after "DMA done" loses an acknowledged write | SETTLED (forced by F.030502-13) |
| R.030502-3 | At rates whose full input buffer cannot cover 125 ms (192/24), a write to the internal chip cannot be hidden under playback **from the internal chip**; writes while music plays from the card meet no such limit (choice of pacing: C6.01.07 The stall budget and the pacing of work that can wait) | § 3.5 | 0 · 0 · 0 · 0 | an audible gap | WORKING |
| R.030502-4 | Keep the card clock running (or gate it only in a way that still gives edges) while waiting for busy | F.030502-14 | 0 · 0 · 0 · the clock's pin power during the busy (A3.05.04) | busy never released; false timeouts | SETTLED (forced by F.030502-14) |
| R.030502-5 | Fewer, larger transfers cost less time and energy per byte (t_cmd amortised; fewer merges); single-sector writes pay the merge rate most (choice of sizes: C6.01.06 Read cost and large reads) | § 3.3, § 3.6 | ring RAM for the larger piece · 0 · fewer commands · less | more merges, more pauses, more energy | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030502-1 | A write busy > 250 ms (out of spec) | slow, not failed; keep waiting asleep up to 3 s; record it; raise the pacing figure | T.03.200-W |
| E.030502-2 | Alternating two write places (two rings, log + target) | expected average ≤ 3× single place; if every write ≈ 95 ms the chip keeps one open block only: fill one part after the other | T.03.200-W |
| E.030502-3 | Rest of 20 ms before a write | expected no change (no "good time" command; sleep after 5 ms) | T.03.200-W |
| E.030502-4 | Read issued while the chip still programs (after a timeout) | wait for DAT0 / CMD13 `tran` first | none |
| E.030502-5 | Bad CRC status in the middle of a CMD25 | the host keeps sending all blocks: stop at once, FIFO reset, CMD12, rewrite ([A2.18.09 Known DesignWare MSHC faults and their covers](../../chip/18-mshc/09-known-dw-faults.md)) | none |
| E.030502-6 | Clock change requested while busy | refuse, retry after the busy | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030502-1 | 64-128 KiB stream reads instead of 8 sectors | efficiency from 0.40 (n = 8) to ~0.91 (64 KiB) - 0.95 (128 KiB) [D from t_cmd 0.30 ms] | 60-124 KiB more ring RAM (64-128 KiB against 8 sectors = 4 KiB) · 0 · fewer commands · less energy per byte | high | C6.01.06 | C6.01.06 Read cost and large reads |
| O.030502-2 | Busy-end interrupt instead of 0.5 ms sleep-and-look | fewer wake-ups, up to 0.5 ms less latency per write | 0 RAM · ~30 B [E] (unmask MINTSTS bit 16) · one interrupt per write · fewer wakes | medium | T.03.204-W | C6.01.04 Every storage wait is bounded, and waits sleep |
| O.030502-3 | Spread small writes over fewer places (one open stream at a time) if T.03.200-W shows a one-open-block chip | avoids a merge on every write | layout discipline only | unknown until T.03.200-W | T.03.200-W | C6.03.03 MUNIX's area: layout derived from the translation layer |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030502-1 | The write in flight | timeout declared too early → re-identify → CMD0 during programming | self-identifying records, CRC | older copy | R.030502-1, C6.01.05 |
| C.030502-2 | Later blocks of a CMD25 | one block's CRC16 fails: that block and all later ones discarded | CMD13 / write status | rewrite the request | R.030502-2 |

## 8. Protection and security
Slow writes are a denial-of-service lever: a program that writes continuously to the internal chip can keep it in merges (95 ms each) and
starve internal-chip playback at high rates. Defence: one turn for background writes (pace.c,
C6.01.07 The stall budget and the pacing of work that can wait) and write budgets per hour
(C11.05.03). Wear as harm: at 100,000 P/E even a write loop needs years to wear out a levelled chip (§ 3.4), so flash wear is a matter of
detection (count writes per hour in the system record) rather than prevention. Cost: a counter. No persistence beyond the wear itself.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Write-time series: 1, 8, 32, 128 sectors; 2 / 5 places; jumps; same slot; 20 ms rest; second run | T.03.200-W | all read back OK, REFUSED 0; longest 90-100 ms; 1 sector min 0.5-1 ms, avg 3-8 ms, a 95 ms pause every 15-40 writes; 128 sectors 6-10 ms, no pause; 2 / 5 places ≤ 3× 1 sector; same slot like 1 sector; 20 ms rest no change; second run within 20 % | any write > 250 ms (raise the internal pacing figure); no pauses at all; pause length grows with size; every write ≈ 95 ms with 2 places; > 20 ms average at 128 sectors; drift > 20 % | R.030502-1/3, § 3.1-3.2 |
| Worst write time of this part (F.030502-8) | T.03.200-W | ≤ 100 ms seen | > 250 ms | R.030502-1 |
| One-sector DMA read time (§ 3.6 extrapolation) | none yet (proposed for R2: timed single CMD17s on the internal chip, as REC:T22 part 6 did for the card) | 0.15-0.32 ms | > 0.4 ms | C6.01.06 window size |
| Busy-end interrupt fires | T.03.204-W | interrupt within 10 µs of DAT0 high | never set | O.030502-2 |
| Does the data-timeout counter run during write busy | T.03.205-W | a write with busy > 335 ms (slow card, 50 MHz): no data-timeout bit | DRTO raised: software limits only (they are) | R.030502-1 |

## 10. Cross-links
- [A1.02.08 NAND pages, erase blocks, erase groups and allocation units](../../physics/02-memory-physics/08-nand-pages-blocks.md) — why a page write can cost a block copy.
- [A1.02.09 Flash translation layers: mapping, merges, write amplification](../../physics/02-memory-physics/09-ftl-theory.md) — log-block merges and write amplification in general.
- [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](../../chip/18-mshc/03-data-path.md) — the host's side of t_sec.
- [A2.18.09 Known DesignWare MSHC faults and their covers](../../chip/18-mshc/09-known-dw-faults.md) — the host keeps sending after a CRC-status error.
- [A3.05.01 TM3F04GUAI: identity and geometry](01-identity-and-geometry.md) — erase unit, CSD limits, rated speeds.
- C6.01.07 The stall budget and the pacing of work that can wait — how the 95 / 250 ms become the pacing rule.
- C6.01.06 Read cost and large reads — read sizes chosen from t(n).
- C6.01.04 Every storage wait is bounded, and waits sleep — the 3 s busy bound and its sleeping wait.
- C6.01.01 A write counts only when the card says it is finished — the CMD13 `tran` rule as a kernel rule.
- C6.00.03 The two hosts are independent — why an internal busy never delays a card read.
- C7.03.07 Writes beside playback — the audio side of § 3.5.
- C4.00.06 Storage bursts — energy side of large transfers.
- [A3.05.03 TM3F04GUAI: power loss and resets during a write](03-power-loss-during-write.md) — what a cut or reset does during the busy.
- [A3.05.04 TM3F04GUAI: sleep and energy](04-sleep-and-energy.md) — the 5 ms sleep rule and write energy.
- [A3.06.01 microSD cards: variety and limits](../06-microsd-cards/01-variety-and-limits.md) — the card's own, different figures.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:TM3F-V1.5` | Titan Micro SD NAND TM3FxxxUXX data sheet V1.5: § 8.3, § 10.2, § 12 |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30 |
| `REC:M6b` | device record M6b "M6b: storage read-only, part 2: partitions, file systems, DMA (T4)", run 2026-11-30 |
| `REC:T11` | device record T11 "T11: storage read tuning", run 2026-12-21 |
| `REC:M12b` | device record M12b "M12b: settings store, the first flash writes", run 2026-12-27 |
| `REC:T28` | device record T28 "T28: how long writes to the internal flash take" (planned; no run yet) |
| `NOTES:spec-storage` | AP30 project notes: storage specification (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (private; relatives' sheets, Linux commit, LWN); conclusions re-derived in § 3 |
