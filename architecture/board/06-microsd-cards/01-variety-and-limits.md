# A3.06.01 microSD cards: variety and limits

> A3.06.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** The microSD slot takes any card its owner has. What range of behaviour must the kernel expect from "a microSD card", as
opposed to what the SD specification promises?
**Answer.** A card is a class of parts, not one chip: SDSC (≤ 2 GB, byte addresses, FAT12/16), SDHC (4-32 GB, FAT32), SDXC (32 GB-2 TB,
exFAT), SDUC (> 2 TB: refused). On this host all run at 3.3 V in Default or High Speed (the host is SD 2.0: no UHS). The specification
bounds a read at 100 ms and a write busy at 250 ms (SDHC) / 500 ms (SDXC); **real cards exceed the write rule** (Linux waits 3 s), and many
small writes in different places can collapse a cheap card's throughput (33 KB/s with two alternating segments). Cards are nearly all
TLC / QLC, so a cut during a write can damage earlier data in the same cells; every card over 2 GB supports the password lock (class 7).
Measured on one SDXC exFAT card: 26.2 ms worst single-sector write, 18.9 MB/s DMA reads, 0.12-0.13 ms per near single-sector read.
**Status:** WORKING (card behaviour is per make; T.03.211-W, T.03.212-W and T.03.208-W confirm for the measured card).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030601-1 | Classes: SDSC ≤ 2 GB (byte addressing, FAT12/16), SDHC 4-32 GB (FAT32), SDXC 32 GB-2 TB (exFAT), SDUC > 2 TB (needs commands this host lacks: refused by the 32-bit clip) | [S SPEC:SD-PL-3.01 § 1, § 5.3; D] | `SPEC:SD-PL-3.01` |
| F.030601-2 | No UHS on this host: the SDMMC controller supports SD 2.0; every card runs at 3.3 V Default / High Speed; HS 50 MHz, 4-bit; the slot's pins are on the VCC_2 IO bank | [V TRM:RKNANOD-1.0 ch. 10.1-10.2 p. 185; V prelim DS:RKNANOD-1.8 Table 2-2 pp. 21-22; M REC:M6a 2026-11-30] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` · `REC:M6a` |
| F.030601-3 | Read limit 100 ms per block, also between blocks | [S SPEC:SD-PL-3.01 § 4.6.2.1] | `SPEC:SD-PL-3.01` |
| F.030601-4 | Write limits: 250 ms at a gap; last busy 250 ms (SDHC) / 500 ms (SDXC), the host waiting "more than 500 ms"; two blocks across a physical border 500 ms each | [S SPEC:SD-PL-3.01 § 4.6.2.2] | `SPEC:SD-PL-3.01` |
| F.030601-5 | Linux moved its last-busy wait from 300 ms to **3 s** in 2012 because "crappy SD cards take much longer" | [V Linux commit 3bdc9ba892d6, drivers/mmc/core/core.c] | `NOTES:research` |
| F.030601-6 | Longest single writes published or measured: the measured SDXC card **26.2 ms** in 2,048 single sectors, 10.5 ms for a 64 KiB piece, 10.9 ms for a 4 KiB piece of a 2 MiB overwrite; published: a 4 GB Class 10 card 94-106 ms for nearly every size, once 193 ms; a 32 GB UHS-I card 32-58 ms; an old 2 GB / a newer 16 GB card 125-250 / 10-25 ms; "crappy" cards > 300 ms (none named) | [M REC:T25 2026-12-28 R1; S forum measurements (PJRC 54241, Arduino 620172); V Linux commit 3bdc9ba892d6] | `REC:T25` · `NOTES:research` |
| F.030601-7 | Writes on the measured card (averages, min-max): 1 sector 1.73 ms (0.92-13.99), 8 sectors 1.43 ms (1.05-6.00), 32 sectors 2.10 ms (2.06-4.87), 128 sectors 7.01 ms (6.92-9.20); slowest read right after a write 0.9 ms | [M REC:T25 2026-12-28 R1] | `REC:T25` |
| F.030601-8 | DMA read 18.9 MB/s; a fit to 8- and 256-sector CMD18 reads (core A at 48 MHz, the build sleeping in 200 µs steps) gives t_sec = 22.1 µs, t_cmd = 0.82 ms; it predicts 17,535 KiB/s at n = 128 (measured 17,289); n½ = 37 sectors; 90 % efficiency at 167 KiB; 8-sector reads ran at 4,007 KiB/s (about 1 ms a command) | [M REC:M6b 2026-11-30; M REC:T11 2026-12-21 R1; D fit] | `REC:M6b` · `REC:T11` |
| F.A30601-1 | Single reads timed alone (DMA, 50 MHz ×4 HS, core A at 200 MHz), µs min / p10 / p50 / p90 / max / mean: 256 CMD17 on consecutive sectors 116 / 124 / 125 / 125 / 655 / 126; the same with a read 1 MiB away between each two 120 / 128 / 128 / 129 / 378 / 128 (the far reads mean 128, max 137); 256 CMD17 1 MiB apart 118 / 126 / 378 / 380 / 389 / 253, alternating 380 and 126; 256 CMD17 of one sector 121 / 126 / 126 / 126 / 378 / 126; 256 CMD18 of one sector 119 / 130 / 130 / 131 / 382 / 131. The first read of a series takes 378-655 µs; means by offset within 16 sectors are flat (no slow read every 4 KiB) | [M REC:T22 2027-01-01] | `REC:T22` |
| F.A30601-2 | Single-sector reads in another build (path and clock not stated in the record): average 295 µs (265-624); 8 sectors 592 µs (517-687); 128 sectors 5,606 µs (5,564-5,670) | [M REC:T25 2026-12-28 R1] | `REC:T25` |
| F.030601-9 | How many places are written at once matters more than the size: a tested SDHC card kept one 4 MB segment open; two in turn fell to 33 KB/s; better cards keep five or more | [S LWN 428584 (Bergmann)] | `NOTES:research` |
| F.030601-10 | AU_SIZE (SD Status via ACMD13, a read): 16 KiB … 64 MiB; at most 4 MiB for cards up to 32 GB, 64 MiB up to 2 TB; cards are optimised for sequential writes inside an AU | [S SPEC:SD-PL-3.01 § 4.10.2, Tables 4-41 / 4-42; S LWN 428584] | `SPEC:SD-PL-3.01` · `NOTES:research` |
| F.030601-11 | Cards are mostly TLC / QLC: programming one page can damage a page written earlier in the same cell group | [S FAST'13 § 2] | `NOTES:research` |
| F.030601-12 | Class 7 (lock), except CMD40, is mandatory for SDHC and SDXC: every microSD over 2 GB can be password-locked by a stray CMD42 | [S SPEC:SD-PL-3.01 § 4.7.3] | `SPEC:SD-PL-3.01` |
| F.030601-13 | Read disturb is real in NAND and handled inside the card by rewriting; no figures for cards [U]; a player reads files whole, not one block a million times | [S Cai et al.; U card figures] | `NOTES:research` |
| F.030601-14 | Published stalls of a *read by itself* beyond 100 ms: none found for SD cards; after a write a card may tidy up later, inside the next read | [U] | `NOTES:research` |
| F.030601-15 | Commands that lock up some cards: CMD23 (Linux quirk entries for two makers' cards); CMD38 / discard misreported by one maker (a "broken discard" quirk); a cache flush that never ends on one 64 GB card (11/2019); ACMD23 leaves unwritten pre-erased blocks **undefined** if a write stops early | [V Linux drivers/mmc/core/quirks.h; S SPEC:SD-PL-3.01 § 4.3.4] | `NOTES:research` · `SPEC:SD-PL-3.01` |
| F.030601-16 | Card energy varies: active 20-100 mA for SD 2.0 HS cards, sleep ~0.1-0.5 mA, some never sleep | [S vendor sheets; U per card] | `NOTES:research` |
| F.030601-17 | ACMD41 ready within 1 s of the first one; host limit "more than 1 second"; poll < 50 ms if the clock stops; VDD within 250 ms, then ≥ 1 ms and 74 clocks before CMD0; ramp 0.1-35 ms advised | [S SPEC:SD-PL-3.01 § 4.2.3, § 4.4, § 6.4.1] | `SPEC:SD-PL-3.01` |
| F.030601-18 | CMD6 limit 100 ms; after a CRC error in its status "the host should issue a power cycle" (none exists here) | [S SPEC:SD-PL-3.01 § 4.3.10] | `SPEC:SD-PL-3.01` |
| F.030601-19 | Bus integrity: CRC7 per command, CRC16 per DAT line per block; CRC-16-CCITT over 1,040 bits has Hamming distance 4, so an undetected transfer error needs ≥ 4 flips on one line in one block, then passes with ≈ 2^-16 | [S SPEC:SD-PL-3.01 § 4.3.4; S Koopman CRC tables; D] | `SPEC:SD-PL-3.01` · `NOTES:research` |
| F.030601-20 | A write-protect switch is not a microSD feature; the CSD bits TMP_WRITE_PROTECT / PERM_WRITE_PROTECT exist | [S SPEC:SD-PL-3.01 § 5.3] | `SPEC:SD-PL-3.01` |

## 3. Derivation
**3.1 The sound budget per card class.** Rule: sound in hand ≥ longest pause + the read + a margin. With full input buffers of 530 / 180 /
80 ms at 44.1/16, 96/24, 192/24 [S storage notes]: usual cards (100-200 ms) are covered at 44.1/16 and just at 96/24; an SDHC at its rule
(250 ms + margin) only up to about 48/24; an SDXC at its rule (500 ms) only at 44.1/16 [D]. Writes beside music on the playing card are
therefore measured per card (the pacing asks for the slowest seen), not assumed
(C6.01.07 The stall budget and the pacing of work that can wait).

**3.2 Why "few places, each front to back" is the card-friendly pattern.** A card with k open write segments handles k streams at full
speed; stream k+1 forces a segment close (a merge of up to an AU) per write [S LWN 428584]. So a writer with ≤ 2 open streams and AU-aligned
sequential runs stays in the fast regime on every card [D]. AU_SIZE is a read (ACMD13), so it can be learnt per card.

**3.3 Read efficiency and what t_cmd is.** η(n) = n t_sec / t(n). With the fit of F.030601-8, ½ at n = 37 sectors; one sector 0.84 ms,
eight 1.0 ms: 8× the data for +19 % [D]; streams ≥ 128 KiB reach η ≈ 0.87-0.9. Conditions: core A at 48 MHz and 200 µs sleep steps in the
build. The single reads timed alone at 200 MHz (F.A30601-1) cost 0.12-0.13 ms for a near sector, so the card's own access is ≈ 0.1 ms and
most of the 0.82 ms intercept belongs to the host path at 48 MHz [D]. Two card behaviours are real and must be planned: the first read of a
series (0.38-0.66 ms) and a far jump (0.38 ms every second jump) [M REC:T22 2027-01-01]. At 200 MHz with t_cmd ≈ 0.1 ms, n½ ≈ 5 sectors and
8-sector windows are already ≈ 64 % efficient [D]. Either way, large stream reads stay the efficient choice.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030601-1 | A card write busy is "slow", not failed, up to 3 s (waiting asleep); a sound planner that assumes the 250 ms rule meets cards that break it, so the planner must use the slowest busy seen on that card | F.030601-4..6 | ~8 B per card · ~40 B [E] · one sleep per 0.5 ms of busy · ≈ 0 | a false "card dead"; or gaps from a 250 ms assumption | WORKING |
| R.030601-2 | A driver must never send CMD23, ACMD23, CMD20, CMD38 / discard, cache flush, CMD27, CMD42, CMD56 to a card (contents of the list: C-39) | F.030601-12, F.030601-15 | 0 · 16-24 B [E] · one compare per command · 0 | a card lock-up, undefined blocks, a permanent lock | SETTLED (forced by F.030601-12, F.030601-15) |
| R.030601-3 | Card writes that are AU-aligned, front-to-back, with ≤ 2 open write streams stay in every card's fast regime; AU from ACMD13 (4 MiB if undefined) (choice of writer pattern: C6.03.04 What MUNIX keeps on a card) | § 3.2 | 0 · ~60 B [E] · one ACMD13 per mount · 0 | the 33 KB/s collapse on cheap cards | WORKING |
| R.030601-4 | Single-sector reads waste most of the command cost; stream reads ≥ 128 KiB and metadata windows ≥ 8 sectors amortise it (choice of sizes: C6.01.06 Read cost and large reads) | § 3.3 | ring RAM · 0 · fewer commands · less energy per byte | about 5× (200 MHz: 0.12 ms against 0.0225 ms a sector) to 33× (48 MHz: 0.84 ms against (0.82 + 256 × 0.0221) / 256 = 0.025 ms) the time per byte | WORKING |
| R.030601-5 | A card is hostile content and a possibly hostile controller (it can answer differently on two reads): what is used must be checked in the RAM copy that is used | F.030601-19 | 0 · 0 · 0 · 0 | time-of-check / time-of-use attacks | SETTLED (forced by F.030601-19: the bus only protects transfers) |
| R.030601-6 | A card whose CSD write-protect bit is set cannot be written: mount read-only and say so instead of retrying | F.030601-20 | 0 · ~30 B [E] · 0 · 0 | endless retries | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030601-1 | Card busy 500 ms-3 s on a write | slow, not failed | T.03.211-W |
| E.030601-2 | Card tidies up inside the next read (> 50 ms) | count such reads as write pauses | T.03.212-W |
| E.030601-3 | SDSC card claiming > 2 GB, or SDUC | byte-address overflow check; > 2^32 sectors clipped | none |
| E.030601-4 | Card that never finishes identification (dead, wrong voltage, SDUC) | give up after the SD limits (ACMD41 ≥ 1 s), "card not readable", stop the clock | none |
| E.030601-5 | CRC error in the CMD6 status | stay at 25 MHz (no power cycle exists) | none |
| E.030601-6 | First read of a series, or a far jump | 0.38-0.66 ms, not the near 0.13 ms; plan the window for it | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030601-1 | Learn AU_SIZE once per card (ACMD13) | right alignment per card | 64 B buffer · ~40 B [E] · one read per mount · 0 | high | T.03.208-W | C6.03.04 What MUNIX keeps on a card |
| O.030601-2 | 32 KiB write pieces instead of 8 KiB where the buffer allows | fewer merges per MB | 24 KiB more buffer · 0 · fewer commands · a longer single busy | medium | T.03.212-W | C7.03.07 Writes beside playback |
| O.030601-3 | Low-power card clock after identification | the card can sleep between bursts (relatives 70-100 µA clock-stopped) | 0 · ~8 B [E] · 0 · risk of a stuck busy | medium | T.03.203-W | C4.02.02 SD clock gating |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030601-1 | Earlier data sharing cells with the page written | cut / removal during a write (TLC / QLC paired pages) | only if the data is ours (CRC) | the owner's computer / backups | few, large, rare writes; none beside music unless allowed |
| C.030601-2 | Card controller tables | a cut during a write or background clean-up | mount failure | none | as above |
| C.030601-3 | Transfer data | ≥ 4 bit flips on one line in one block | passes CRC16 with ≈ 2^-16 | own CRCs | negligible next to card faults |

## 8. Protection and security
Lasting harms through the card protocol: CMD42 lock or forced erase (class 7 on every card > 2 GB) and CMD27 PERM_WP; only K3 native code or a
deputy with a RAM-held command index can send them (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: const allow-list (16-24 B), detection of locked / protected cards at init. A
hostile card controller can lie per read, return huge counts, loops or out-of-volume pointers: bounded walks and overflow-checked LBA
arithmetic (C6.02.04 Hostile volumes: every field checked, every walk bounded). A slow card is a denial of
service (3 s per command): timeouts and a UI that never waits on storage. Persistence: a lock or PERM_WP outlives the player; the card's
owner loses it everywhere.

> ⚠ **Can make the card unusable for good:** a CMD42 lock or forced erase, or a CMD27 permanent write protection, outlives the player: the card stays locked, wiped or read-only in every device. MUNIX's command allow-list stops bugs and deputies, not native code built into the image.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| 100,000 card writes: distribution | T.03.211-W | most < 5 ms, a few dozen > 20 ms, none > 250 ms | any > 500 ms (the SDXC rule broken) | R.030601-1 |
| Writes beside music on the card | T.03.212-W | GAPS 0; slowest write 10-50 ms; read after write 1-5 ms; 192/24 copy crawls or shows NEVER once a pause > ~40 ms is seen; Play/Pause 10× no gap; 32 KiB pieces faster per MB with equal slowest | > 100 ms note; > 500 ms a finding at once; reads after writes > 50 ms; gaps with NEVER shown (rule error) | C7.03.07, O.030601-2 |
| Card registers: CSD, SCR, SD Status (AU_SIZE), CARD_IS_LOCKED | T.03.208-W | class 7 present; WP 0; AU ≥ 4 MiB | AU 0 (undefined): use 4 MiB | O.030601-1 |
| Damage outside the target when a card write is cut or the card pulled | T.03.210-W | 59 yanks / cuts during 64 KiB writes to a scratch file: 0 damaged files outside the target (< 5 % at 95 %) | any damage outside the target: no card writes beside the owner's files | C.030601-1 |
| Read disturb and read stalls on cards (F.030601-13, -14) | T.03.212-W (reads > 50 ms counted) | no read > 50 ms without a preceding write | a lone read > 100 ms | E.030601-2 |
| Card read cost per command at both clocks (new conflict) | none yet (proposed for R2: timed CMD18 of 1, 8, 32, 128 sectors at 48 and 200 MHz, no sleeps) | t_cmd ≈ 0.1-0.15 ms at 200 MHz | ≥ 0.5 ms at 200 MHz (the card, not the host, is slow) | § 3.3, C6.01.06 |
| Card energy, sleeping or not (F.030601-16) | T.03.209-B (card part) | 0.1-0.5 mA clock-stopped | > 1 mA | O.030601-3 |

## 10. Cross-links
- [A1.02.06 NAND cells: charge storage, program and erase](../../physics/02-memory-physics/06-nand-cells.md) — TLC / QLC cells and their paired pages.
- [A1.02.07 NAND wear, retention and read disturb](../../physics/02-memory-physics/07-nand-wear-retention-disturb.md) — wear, retention and read disturb.
- [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../../chip/18-mshc/07-sdmmc-host.md) — the SoC's SD 2.0 host that bounds every card.
- C6.00.02 SD protocol facts the kernel stands on — the protocol facts the kernel relies on.
- C7.03.02 Sizing the input ring (the home of C-5) — input buffers sized against card pauses.
- C6.01.07 The stall budget and the pacing of work that can wait — pacing from the slowest busy seen.
- C6.01.03 The hard command allow-list — the allow-list.
- C6.02.04 Hostile volumes: every field checked, every walk bounded — a card as hostile input.
- C1.01.27 microSD card and slot — the microSD driver contract.
- C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends — lock and PERM_WP as lasting harms.
- [A3.06.02 microSD cards: fake capacity](02-fake-capacity.md) — cards that claim more than they store.
- [A3.06.03 microSD cards: cards from other players](03-cards-from-other-players.md) — cards that come from another device.
- [A3.06.04 microSD slot and card detect](04-slot-and-detect.md) — the slot and its detect line.
- [A3.05.02 TM3F04GUAI: write and read behaviour](../05-tm3f04guai-sd-nand/02-write-behaviour.md) — the internal chip, kept apart.
- R1.01.39 C-39 Contents of the SD command allow-list — C-39.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 10 SDMMC) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Table 2-2) |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30 |
| `REC:M6b` | device record M6b "M6b: storage read-only, part 2: partitions, file systems, DMA (T4)", run 2026-11-30 |
| `REC:T11` | device record T11 "T11: storage read tuning", run 2026-12-21 |
| `REC:T22` | device record T22 "T22: emulator calibration probes", part 6 (card), run 2027-01-01 |
| `REC:T25` | device record T25 "T25: the first files written on a microSD card", run 2026-12-28 |
| `NOTES:research` | AP30 project research notes (private; Linux commit and quirks, LWN, FAST'13, forum measurements); conclusions re-derived in § 3 |
