# A3.05.06 TM3F04GUAI: the layout found on one unit

> A3.05.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

> ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). Nothing tested brings a player with a damaged loader back.

## 1. Summary
**Question.** What lies where on the chip's 983,040 sectors of the one player that was measured, and how do those regions sit against the 128 KiB
erase groups?
**Answer.** Physical sectors: 0x0000-0x003F empty; **0x0040-0x17FF boot area** (five loader copies, a factory FAT16 leftover); 0x1800-0x1BFF
stock "reserved area"; 0x1C00-0x1FFF erased; **0x2000-0x10FFF FW1** and **0x11000-0x1FFFF FW2** (30 MiB each) = the 60 MiB "system zone"
whose size comes from the boot area; **0x20000-0x83FFF part 1** (200 MiB, stock configuration, with **MUNIX's 1 MiB area at
0x83800-0x83FFF**); **0x84000-0xEFFFF part 2** (216 MiB, MBR + FAT32 user volume). "Loader LBA" = physical − 0x2000. FW1 also holds a
**stale factory header at loader LBA 0xE000** (28 MiB in), still there on 2027-01-01. Every region boundary is a multiple of 128 KiB, so no
erase group is shared by two regions; inside MUNIX's area the settings ring, theme copy and favourites half A share group 0.
**Status:** SETTLED (measured map); the layout policy inside the area is C6.03.03's.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030506-1 | Loader LBA = physical sector − 0x2000 (confirmed: loader LBA 0 = FW1 header) | [M full backup 2026-11-17] | `NOTES:loader-recovery` |
| F.030506-2 | 0x0000-0x003F (32 KiB): 53 sectors all 0x00, 11 all 0xFF; the ROM never reads below 64; reachable only by the loader's 32-bit wrap (**original Hidizs firmware**) | [M REC:M6a 2026-11-30 (R0 dump); S loader notes] | `REC:M6a` · `NOTES:loader-recovery` |
| F.030506-3 | 0x0040-0x17FF (~3 MiB): loader copies 0-4 at 0x40 + 0x400·i (sector 0 an RC4-scrambled header with the stage table; sector 1 plain, tag "NANO", system-zone size 60 MiB at +0x02; sector 2 chip information; sector 3 product identity, all zero in the copies read; stages A/B/C; a flash-info block at +0x38); a FAT16 boot sector and two empty FATs at op 0x1B0-0x2BF (factory leftover); three dumps of the area are identical | [S loader notes; M boot-area dumps 2026-11-18] | `NOTES:loader-recovery` |
| F.030506-4 | Stock firmware writes copy 0's sectors 1-2 when it finds the tag `FWUP` there; the loader's op 0x05 can write the whole area; per-sector CRC-16 words at +0x50 exist for stage A, checked by nobody | [V stock V1.7.8; S loader notes] | `STOCK:V1.7.8` · `NOTES:loader-recovery` |
| F.030506-5 | 0x1800-0x1BFF (512 KiB): stock "reserved area", content not identified; 0x1C00-0x1FFF (512 KiB): all 0xFF | [V stock V1.7.8; M REC:M6a 2026-11-30] | `STOCK:V1.7.8` · `REC:M6a` |
| F.030506-6 | 0x2000-0x10FFF (loader LBA 0x0000-0xEFFF), 30 MiB: **FW1 slot** (RKnanoFW header at 0, header copy at `header.size`, body) | [M full backup 2026-11-17; S loader notes] | `NOTES:loader-recovery` |
| F.030506-7 | A **stale factory header at loader LBA 0xE000** (28 MiB in), with a copy of the factory image's first 2 MiB behind it; re-read on 2027-01-01: magic present, dated 2026-08-19, version 5.0.0, identical to the factory image's first sector; it lies on a 1 MiB boundary inside the loader's forward FW2 search window for any FW1 with `header.size` ≈ 11.98-27.98 MiB | [M full backup 2026-11-17; M device session 2027-01-01 (T.03.220-D, read only); D] | `NOTES:loader-recovery` |
| F.030506-8 | The stock updater writes only `(header.size + 0x104000) & ~0xFFFFF` = 28 MiB per slot for stock images, so it never touches loader LBA 0xE000-0xEFFF: the stale header has outlived every install since the factory; the public recovery tool writes only loader LBA < 0xE000 per slot | [V stock V1.7.8; S recovery tool source] | `STOCK:V1.7.8` · `NOTES:loader-recovery` |
| F.030506-9 | 0x11000-0x1FFFF (loader LBA 0xF000-0x1DFFF), 30 MiB: **FW2 slot**; FW2 offset = half of the system zone | [V stock V1.7.8; S loader notes] | `STOCK:V1.7.8` · `NOTES:loader-recovery` |
| F.030506-10 | The loader checks a slot by magic + header == copy at `header.size` only; **no CRC** | [S loader notes] | `NOTES:loader-recovery` |
| F.030506-11 | 0x20000-0x83FFF (loader LBA 0x1E000-0x81FFF), 200 MiB: **part 1** (configuration partition; its size is a stock constant) | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-storage` |
| F.030506-12 | Part 1 contents: stock settings at part-1 sector 0 ("SAVE" / "INFO", 0x2F5 B in a 0x800 B block, CRC-8 poly 0x1D init 0x0F); e-book bookmarks at 0x400; favourites internal / microSD at 0x800 / 0xC00 (500 entries, magic 0x55AA55AA); the stock library from 0x1400; a stale older-layout user volume inside; 0x5CE00-0x637FF empty up to a 5,000-track library | [V stock V1.7.8; M full backup 2026-11-17; E library extent] | `STOCK:V1.7.8` · `NOTES:spec-storage` |
| F.030506-13 | **MUNIX's area: physical 0x83800-0x83FFF** (1 MiB = 2,048 sectors, the last MiB of part 1), byte 0x10700000 of the chip, a multiple of 128 KiB (0x10700000 / 0x20000 = 0x838): area sector s lies in erase group ⌊s / 256⌋ | [V munix@8e4d7b4:services/storage/include/munix/part.h (PART_MUNIX_SECTORS, part_munix_base); M REC:M12b 2026-12-27; D] | `CODE:munix@8e4d7b4` · `REC:M12b` |
| F.030506-14 | Area use as built: 0-63 settings ring (32 × 2 sectors, group 0); 64-79 theme copy (group 0); 80-127 the updater's trial record (group 0); 128-271 favourites half A (144 sectors: header, 128 record sectors, 15 log sectors; groups 0-1); 272-415 half B (group 1); 416-799 internal-volume library index (two copies of 128 plus 128 for sorting; groups 1-3); 800-2047 free (groups 3-7) | [V munix@8e4d7b4:services/storage/include/munix/part.h, area.h; services/favs/include/munix/favs.h (FAV_HALF)] | `CODE:munix@8e4d7b4` |
| F.030506-15 | 0x84000-0xEFFFF (loader LBA 0x82000-0xEDFFF), 216 MiB = 442,368 sectors: **part 2**, MBR + FAT32 at +0x40 = the user volume (the USB disk); computed start and size match the measured volume exactly | [V stock V1.7.8; M full backup 2026-11-17] | `STOCK:V1.7.8` · `NOTES:spec-storage` |
| F.030506-16 | The stock firmware mounts the user volume at boot and **formats it on failure** | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030506-17 | A full 476 MiB loader-visible backup exists off the device (checksummed), with the factory image; the three boot-area dumps are identical | [M] | `NOTES:loader-recovery` |

## 3. Derivation
**3.1 Region boundaries against erase groups.** Statement: no 128 KiB erase group is shared by two regions. Sketch: a group is 256 sectors;
every boundary in F.030506-2..15 except 0x40 is a multiple of 0x100: 0x1800, 0x1C00, 0x2000, 0x11000, 0x20000, 0x83800, 0x84000 [D]. The
exception: sectors 0x00-0x3F and the first loader copy share group 0 (0x00-0xFF); nobody writes 0x00-0x3F, so no write outside the boot area
can tear the loader through a shared merge [D]. What breaks it: the controller grouping logical sectors differently from the CSD's erase
unit [U].

**3.2 The area's internal grouping.** Group 0 = area sectors 0-255, group 1 = 256-511, … With the built layout, group 0 holds the whole
settings ring, the theme copy, the trial record and half A's header and first 127 record sectors; group 1 holds half A's last record sector,
all 15 of its log sectors, all of half B and the first 96 index sectors [D from F.030506-14]. A merge lost in group 1 damages both
favourites halves; lost in group 0 it takes the settings ring. The aligned layout that loses at most one copy per lost group is
C6.03.03 MUNIX's area: layout derived from the translation layer's.

**3.3 Why the stale header matters.** When FW1's magic is intact but FW1 fails the loader's check, the loader searches forward for FW2 from
a start derived from FW1's `header.size`, in 1 MiB steps, and takes the first magic it finds [S loader notes]. For search starts of
13-28 MiB that is this stale header at 28 MiB, which then fails the check (its copy at `header.size` is not there), so the search never
reaches FW2 at 30 MiB [D; from code reading, not device-tested]. A stock-sized image (header.size 0x1B90000) starts at
⌊0x1C94000 / 1 MiB⌋ = 28 [D]. The chip facts here are only that the stale header exists on the measured player, survives installs and was re-read on
2027-01-01 (F.030506-7/8); the search and the image rule are [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](../../startup/02-loader/02-fw2-search-and-stale-header.md)'s.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030506-1 | Never write physical 0x0000-0x1FFF (boot area, reserved area, erased tail): the loader there is the recovery path | F.030506-2..5 | 0 · ~16 B [E] (one compare in the lowest write path) · 1 compare per write · 0 | no D-pad Right recovery; MaskROM only (unproven) | SETTLED (forced by F.030506-3) |
| R.030506-2 | Writes to the internal chip outside the regions their owner may change destroy stock's part-1 data (settings, library, favourites) that a return to stock needs; a write guard at the lowest layer must check every write against a table of allowed regions (which regions MUNIX writes: C6.03.02 The internal flash, sector by sector) | F.030506-11..14 | 0 · ~60 B [E] · 2-4 compares per write · 0 | stock data in part 1 lost; a return to stock loses settings and library | WORKING |
| R.030506-3 | Never change the user volume's type, size or position: stock formats what it cannot mount | F.030506-16 | 0 · 0 · 0 · 0 | a return to stock erases the owner's files | SETTLED (forced by F.030506-16) |
| R.030506-4 | Read the system-zone size from the boot area's sector 1 like the loader does; refuse every internal write if it is missing, zero or implausible | F.030506-3, F.030506-9 | 1 KiB buffer at start · ~80 B [E] · 2 sector reads at start · 0 | part-1 writes land on FW1 | SETTLED (forced by F.030506-9) |
| R.030506-5 | The stale header at loader LBA 0xE000 stays until clearing it is decided (a write inside FW1's slot, beyond its 28 MiB image area) | F.030506-7 | 0 · 0 · 0 · 0 | an unrequested write inside FW1's slot | an open decision |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030506-1 | Another unit without the stale header, or with a different system-zone size | read the boot area, do not hard-code | none |
| E.030506-2 | Stock finds `FWUP` in loader copy 0 | stock resets its settings and probes the user disk, formatting on failure; MUNIX never writes the tag | none |
| E.030506-3 | A loader-mode read of LBA 0xE000 to confirm the stale header | read only, no write | T.03.220-D |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030506-1 | Use the free groups 3-7 of the area for second copies (settings mirror, favourites) aligned to groups | a lost group costs at most one copy | 0 RAM · layout only · 0 · one more write per change | high | C6.03.03 | C6.03.03 MUNIX's area: layout derived from the translation layer |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030506-1 | Loader copies | stray write, CMD38, CMD56, the loader's op 0x05 | the loader not starting | the ROM takes copy 1..4; all five: MaskROM only | R.030506-1, allow-list |
| C.030506-2 | A firmware slot | torn update, bit rot, collateral | the loader's magic + copy (no CRC); a per-section check at load | FW2; reinstall | B-part update rules, A3.05.03 |
| C.030506-3 | Stock's part-1 data | a write outside its owner's region | none by stock (CRC-8 only for settings) | backup | R.030506-2 |

## 8. Protection and security
The loader's USB service can read and write any sector by 32-bit wrap, so anyone with the player and a cable (D-pad Right + Power) can
rewrite the whole chip, boot area included (C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence) (**original Hidizs firmware**).
Within the firmware, the lowest-layer guard (R.030506-2) stops bugs and deputies, not K3 native code (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Nothing on the chip is secret: no keys
belong on it. Persistence: a write to the boot area persists across every reflash (updates never write it).

> ⚠ **Can make the player unusable:** a write or erase that reaches the loader area (the IDB copies in the first 0x2000 sectors of the internal flash) can destroy loader USB mode and with it the D-pad Right recovery. Nothing tested brings it back: only MaskROM USB with a matching loader, untested on the AP30.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Stale header still at loader LBA 0xE000, valid magic | T.03.220-D | answered 2027-01-01: RKnanoFW magic + the factory header bytes | — | B2.00.02 |
| Does the loader's forward probe test only the magic | T.12.002-H (B2 tests) | only the magic: the stale header captures search starts 13-28 | the probe also checks the header copy (then the stale header is skipped) | B2.00.02 |
| Content of the stock reserved area (F.030506-5) | none (read-only analysis of the backup; no device test needed) | stock configuration data | — | R.030506-1 (unchanged either way) |

## 10. Cross-links
- [A3.05.01 TM3F04GUAI: identity and geometry](01-identity-and-geometry.md) — capacity and the 128 KiB erase group.
- [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](../../startup/02-loader/02-fw2-search-and-stale-header.md) — how the loader's search meets the stale header, and the image rule.
- [B2.00.06 Read the IDB like the loader](../../startup/02-loader/06-read-the-idb-like-the-loader.md) — reading the system-zone size as the loader does.
- C6.03.02 The internal flash, sector by sector — which regions MUNIX may write.
- C6.03.03 MUNIX's area: layout derived from the translation layer — the aligned layout inside the 1 MiB area.
- C6.02.07 The internal user volume is never reshaped — the user volume stays as stock made it.
- C6.10.02 The install service: official stock from MUNIX, FW1 first — what a return to stock needs intact.
- R1.01.59 C-59 The stale factory header at loader LBA 0xE000: inert, or it defeats the FW2 search — C-59 and its 2027-01-01 correction.
- [A3.05.03 TM3F04GUAI: power loss and resets during a write](03-power-loss-during-write.md) — group-level loss.
- C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence — what anyone with a cable can do.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30 |
| `REC:M12b` | device record M12b "M12b: settings store, the first flash writes", run 2026-12-27 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `NOTES:spec-storage` | AP30 project notes: storage specification (private, summarised on the AP30 site) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; backups and device reads) |
