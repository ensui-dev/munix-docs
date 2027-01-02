# A3.05.01 TM3F04GUAI: identity and geometry

> A3.05.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What is the internal storage chip, how does it present itself on the bus, and which geometry numbers (capacity,
addressing, block lengths, erase unit) must everything above it respect?
**Answer.** An 8-pad LGA SD NAND marked `TM3F4GUAI` (Titan Micro TM3F04GUAI, 4 Gbit) on the SoC's EMMC host. It speaks **SD 2.0 as a
standard-capacity card** (CCS = 0: **byte addresses**), CSD structure 1.0, **983,040 sectors = 480 MiB**, 4-bit bus at most, High Speed
50 MHz accepted. Its CSD, read on the device, gives READ/WRITE_BL_LEN 1024, READ_PARTIAL 1, WRITE_PARTIAL 0 and SECTOR_SIZE 127 with
ERASE_BLK_EN 1, so the **erase unit is 128 KiB**; CCC = 0x535 (**no write-protect class 6, no lock class 7**, though the data sheet's
family table lists class 7); both write-protect bits are clear. The vendor rests on the package marking only (CID: MID 0xC8, "APPSD").
**Status:** SETTLED for the measured register values; the physical page and block sizes inside are unknown.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030501-1 | Package: 8-pad LGA, 4 pads per long side; pads 1 DAT2, 2 DAT3, 3 CLK, 4 GND, 5 CMD, 6 DAT0, 7 DAT1, 8 VCC. No DAT4-7: the EMMC host's 8-bit mode is unusable, 4-bit is the maximum | [V DS:TM3F-V1.5 § 4.2 p. 3; M photo] | `DS:TM3F-V1.5` · `BOARD:recon` |
| F.030501-2 | Marking `TM3F4GUAI` / `2613B`, logo stylised "TM"; read as Titan Micro **TM3F04GUAI** (the marking drops the 0); the family's part code is TM 3F (SD NAND) 04G (4 Gbit) U (3.3 V) A (version) I (−40 to 85 °C) | [S marking lookup (high confidence on the family); V DS:TM3F-V1.5 § 12 p. 16 (part code)] | `BOARD:recon` · `DS:TM3F-V1.5` |
| F.030501-3 | Body measured 5.2 × 7.6 mm; the data sheet gives LGA8 6 × 8 mm for this part, D 7.90-8.10 mm × E 5.90-6.10 mm, height 0.70-0.80 mm, pitch 1.27 mm: the measurement lies outside both tolerances (a smaller LGA variant, or the measurement); unresolved | [M photo; V DS:TM3F-V1.5 § 12 p. 16, § 13 p. 17] | `BOARD:recon` · `DS:TM3F-V1.5` |
| F.030501-4 | An empty BGA-153-style footprint sits next to it: an alternate eMMC fit on the same board | [M photo] | `BOARD:recon` |
| F.030501-5 | The chip answers CMD55, echoes CMD8 (SD 2.0), OCR 0x80FF8000 with **CCS = 0** (standard capacity, byte addresses) | [M REC:M6a 2026-11-30] | `REC:M6a` · `NOTES:spec-storage` |
| F.030501-6 | CID: MID 0xC8, OID 0x55AA, PNM "APPSD", PRV 0xC8 (serial and date deliberately not recorded); none of these name Titan Micro | [M REC:M6a 2026-11-30] | `REC:M6a` · `NOTES:spec-storage` |
| F.030501-7 | SCR 02A50000 00000000: SD_SPEC 2, bus widths 1 and 4 bit | [M REC:M6a 2026-11-30] | `REC:M6a` · `NOTES:spec-storage` |
| F.030501-8 | ACMD6 (4-bit) and the CMD6 switch to High Speed are accepted: 50 MHz | [M REC:M6a 2026-11-30] | `REC:M6a` · `NOTES:spec-storage` |
| F.030501-9 | CSD = `007F0032 535A80EF EEBBFF9F 168000BF` | [M REC:M6a 2026-11-30] | `REC:M6a` · `NOTES:research` |
| F.030501-10 | CSD decode: CSD_STRUCTURE 0 (v1.0); TAAC 0x7F = 8.0 × 10 ms = **80 ms**; NSAC 0; TRAN_SPEED 0x32 = **25 MHz**; CCC **0x535**; READ_BL_LEN 10 (1024 B); READ_BL_PARTIAL 1; WRITE/READ_BLK_MISALIGN 0; DSR_IMP 0; C_SIZE 959; C_SIZE_MULT 7; VDD_R_CURR_MIN/MAX codes 5/6; VDD_W_CURR_MIN/MAX codes 5/6; ERASE_BLK_EN 1; SECTOR_SIZE 127; WP_GRP_SIZE 31; WP_GRP_ENABLE 0; R2W_FACTOR 5 (×32); WRITE_BL_LEN 10 (1024 B); WRITE_BL_PARTIAL 0; FILE_FORMAT_GRP 0; COPY 0; **PERM_WRITE_PROTECT 0, TMP_WRITE_PROTECT 0**; FILE_FORMAT 0; CRC7 0x5F, end bit 1 | [D § 3.1 from F.030501-9; field layout V DS:TM3F-V1.5 § 9.3 p. 12 (same as S SPEC:SD-PL-3.01 § 5.3.2)] | `DS:TM3F-V1.5` · `SPEC:SD-PL-3.01` |
| F.030501-11 | Capacity = (C_SIZE + 1) × 2^(C_SIZE_MULT+2) × 2^READ_BL_LEN = 960 × 512 × 1024 = 503,316,480 B = **983,040 sectors of 512 B = 480 MiB**; equals the loader's own sector count | [D § 3.1; M loader flash-info count 983,040] | `NOTES:spec-storage` |
| F.030501-12 | CCC 0x535 = classes **0, 2, 4, 5, 8, 10**: basic, block read, block write, erase, application-specific, switch. **No class 6 (write protect: CMD28-30), no class 7 (lock: CMD42)**. CMD27 (PROGRAM_CSD) belongs to class 4, which the chip has | [D decode; class contents S SPEC:SD-PL-3.01 § 4.7.3] | `SPEC:SD-PL-3.01` · `NOTES:research` |
| F.A30501-1 | The data sheet's generic CSD table gives CCC = `01x110110101b` (classes 0, 2, 4, 5, **7**, 8, 10, class 9 open) and TRAN_SPEED "32h or 5Ah"; this chip reports 0x535 (bit 7 = 0: no class 7) and 32h: the part reports less than its family table | [V DS:TM3F-V1.5 § 9.3 p. 12; M REC:M6a 2026-11-30; D comparison] | `DS:TM3F-V1.5` · `REC:M6a` |
| F.030501-13 | A 512-byte block length is legal although WRITE_BL_LEN = 1024 and WRITE_BL_PARTIAL = 0: "Block Length set by CMD16 shall be 512 bytes regardless of WRITE_BL_LEN"; start address n × 512; the data sheet also states 512-byte sectors for the family | [S SPEC:SD-PL-3.01 § 4.3.4, Table 4-4; V DS:TM3F-V1.5 § 8 p. 9] | `SPEC:SD-PL-3.01` · `DS:TM3F-V1.5` |
| F.030501-14 | Erase unit (CSD "sector"): (SECTOR_SIZE + 1) × WRITE_BL_LEN = 128 × 1 KiB = **128 KiB**; ERASE_BLK_EN 1 = single write blocks may also be erased | [M REC:M6a 2026-11-30; D] | `REC:M6a` · `NOTES:research` |
| F.030501-15 | That the physical NAND block is also 128 KiB is stated nowhere; the page (program unit) size is not stated; 2 KiB pages are usual for SLC with 128 KiB blocks | [U] | `NOTES:research` |
| F.030501-16 | Endurance "P/E cycles with ECC: 100K", MTBF 1,000,000 h: an SLC-class figure (relatives: SLC 60-100 K, pSLC 30 K, MLC 5 K, TLC 3 K); the sheet does not name the cell type; ECC is internal and on by default | [V DS:TM3F-V1.5 § 2 p. 1, § 8.1 p. 9; S relatives; U cell type] | `DS:TM3F-V1.5` · `NOTES:research` |
| F.030501-17 | Rated speed of this 4 Gbit part: read 17 MB/s, write 10 MB/s sequential ("different testing environments can lead to differences"); 1-4 Gbit parts support only 50 MHz and SD 2.0 (the family text also claims SD 3.0, UHS-I and 208 MHz for bigger parts); SD or SPI mode | [V DS:TM3F-V1.5 § 2 p. 1 (note), § 12 p. 16] | `DS:TM3F-V1.5` |
| F.030501-18 | Wear levelling is "an intrinsic part of the Erase Pooling"; the wear-level command is a NOP; § 8.2 (bad blocks, "read one word of the first spare") is raw-NAND text that does not fit an SD part | [V DS:TM3F-V1.5 § 8.4, § 8.2 p. 9; U quality] | `DS:TM3F-V1.5` |
| F.030501-19 | DAT3 carries a card-internal **50 kΩ pull-up** after power-up that "should be disconnected by the user during regular data transfer" with ACMD42; the init example lists ACMD42 as optional ("if necessary"); stock sends ACMD42; MUNIX sends it not and its allow-list does not even admit it (only ACMD6, 13, 41, 51); no fault known from it | [V DS:TM3F-V1.5 § 4.2 p. 3, § 7 p. 6; V stock V1.7.8; V munix@8e4d7b4:soc/rknanod/mshc/mshc.c (mshc_allowed)] | `DS:TM3F-V1.5` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.A30501-2 | Reference design: 10-100 kΩ pull-ups on CMD and on all of DAT0-3 "even if the host uses the SD NAND as 1-bit mode only", 2.2 µF on VCC, 0-120 Ω in the clock line; which of these the board fits is unknown | [V DS:TM3F-V1.5 § 11 p. 15; U board] | `DS:TM3F-V1.5` · `BOARD:recon` |
| F.030501-20 | The loader's flash-info answer reports a fixed eMMC identity (a large maker's name), block 512 KiB, page 8 KiB: a default, not a read of this chip | [M loader flash-info; S loader notes] | `NOTES:spec-storage` · `NOTES:loader-recovery` |
| F.030501-21 | The stock driver auto-detects (CMD0, CMD8 0x1AA, CMD5, CMD55 probes, then SD or MMC initialisation); its forced-MMC mode has no caller; the boot area lives in the user area from sector 64 (no eMMC boot partitions) | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-storage` |
| F.030501-22 | The loader identifies the chip at 375 kHz as an SD card (this chip answers the operating-condition query with OCR 0x80FF8000; the loader accepts only a few exact OCR values), then reads at 24 MHz, 1-bit, interrupt-driven PIO | [S loader notes] | `NOTES:loader-recovery` |
| F.030501-23 | Host state the loader leaves: CTRL 0x10, CTYPE 0 (1-bit), CLKDIV 0, **CLKENA 0x10001** (low-power clock on), FIFOTH 0x300F0010, PWREN 1, TMOUT 0xFFFFFF40; CRU CLKSEL7 0x8007 (24 MHz crystal, divider 1) | [M REC:M6a 2026-11-30] | `REC:M6a` · `NOTES:spec-storage` |
| F.030501-24 | Supply VCC 2.7-3.6 V (3.3 V typical); applied IO voltage 0 to VCC × 1.1; IO leakage ≤ 5 µA; the chip sits on the SoC's VCC_0 IO bank (balls E9, F9), whose 3.3 V class is 2.97-3.6 V; no 1.8 V signalling is needed (SD 2.0 only) | [V DS:TM3F-V1.5 § 10.1, § 10.2 p. 14; V prelim DS:RKNANOD-1.8 Table 2-6 p. 27, Table 3-2 p. 35] | `DS:TM3F-V1.5` · `DS:RKNANOD-1.8` |
| F.A30501-3 | Temperature: the feature list gives operation −25 to 85 °C, the absolute-maximum table and the part code "I" −40 to 85 °C: the sheet contradicts itself; −25 °C is the safe reading | [V DS:TM3F-V1.5 § 2 p. 1, § 10.1 p. 14, § 12 p. 16; D] | `DS:TM3F-V1.5` |

## 3. Derivation
**3.1 CSD decode (F.030501-10/11).** Statement: the 128-bit CSD read on the device decodes to a CSD v1.0 standard-capacity card of
480 MiB. Assumptions: the value was read correctly [M REC:M6a 2026-11-30] (it passes its own CRC7: the low byte 0xBF = CRC 0x5F, end bit
1); the field layout is the one in the data sheet's CSD table, which matches the SD Physical Layer layout [V DS:TM3F-V1.5 § 9.3 p. 12].
Sketch: bits 127:126 = 00 → the v1.0 formula applies; C_SIZE (bits 73:62) = 959, C_SIZE_MULT (49:47) = 7, READ_BL_LEN (83:80) = 10.
Equation: capacity = (959 + 1) × 2^(7+2) × 2^10 = 960 × 512 × 1024 = 503,316,480 B = 983,040 × 512 B. This equals the loader's own count
[M], which is independent evidence. Breaks if a later production run fits a different chip (same footprint, or the empty BGA eMMC
footprint): then CCS, CSD structure and capacity differ, and the driver must keep auto-detecting.

**3.2 Time limits from the CSD.** TAAC 80 ms and R2W_FACTOR ×32 give a nominal read of 80 ms and a write of 80 × 32 = 2.56 s; both exceed
the SD caps, so the spec caps apply: **100 ms read, 250 ms write busy** for standard capacity [S SPEC:SD-PL-3.01 § 4.6.2]. The CSD tells the
host nothing useful about timing; the measured 95 ms ([A3.05.02 TM3F04GUAI: write and read behaviour](02-write-behaviour.md)) is the real
figure.

**3.3 Byte addressing.** CCS = 0 means every command argument is a byte address. Largest byte address = 983,040 × 512 − 1 = 0x1DFFFFFF
< 2^32, so a 32-bit argument covers the chip with no overflow [D]. The stock driver multiplies sector × 512 for standard-capacity cards and
uses block addresses when OCR CCS is set [V stock V1.7.8]. The addressing rule (CCS 0 → byte address; CCS 1 → block; clip at 2^32 sectors)
lives in C6.00.04 Addressing: byte addresses on the internal chip, blocks on cards, the 32-bit clip.

**3.4 Erase unit and what it protects.** The CSD "sector" (128 KiB) is the size in which CMD38 erases and, by convention, the size the card
optimises for [S SPEC:SD-PL-3.01 § 5.3.2]. Whether the controller keeps this logical group together physically is [U]. The design
consequence (copies ≥ 1 erase group apart, aligned layouts) is derived in C6.01.02 The torn-write model and the damage radius
and C6.03.03 MUNIX's area: layout derived from the translation layer from this number.

**3.5 Classes and lasting harm.** The CCC field advertises what the card supports; commands of unsupported classes are illegal
[S SPEC:SD-PL-3.01 § 4.7.3]. So on this chip CMD42 (lock) and CMD28-30 (group write protect) should be answered with ILLEGAL_COMMAND,
and CMD27 (PROGRAM_CSD, class 4) is supported. The data sheet's family table lists class 7 (F.A30501-1): the measured register, not the
family table, describes this part, but it also shows that the controller family implements the lock command somewhere. Whether this
controller honours its own advertisement is a question no safe test can answer (the test would be the destructive command itself); the driver's command allow-list admits none of these commands (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**):
[A3.05.05 TM3F04GUAI: lock and write-protect support](05-lock-and-write-protect-support.md).

> ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again. The driver never sends these commands; native code built into the image could.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030501-1 | Software that addresses the internal chip must use **byte addresses** while the OCR says CCS = 0, and must take CCS from the OCR (auto-detect SD or MMC) rather than assume it, because the board has an eMMC footprint and another run may fit another part | F.030501-4, F.030501-5, § 3.3 | 0 · ~8 B [E] (shift chosen by the CCS bit) · 1 shift per command · 0 | wrong sectors read or written (a block address taken as a byte address lands 512× lower: inside the boot area) | SETTLED (forced by F.030501-5) |
| R.030501-2 | Use 4-bit mode at most on this chip; never probe 8-bit | F.030501-1 | 0 · 0 · 0 · 0 | bus errors, undefined DAT4-7 behaviour (those balls are muxed to another function during the loader's probe) | SETTLED (forced by F.030501-1) |
| R.030501-3 | Set CMD16 = 512 once; use 512-byte sectors in every command (legal despite WRITE_BL_LEN 1024) | F.030501-13 | 0 · ~12 B [E] · one command at init · 0 | BLOCK_LEN_ERROR / ADDRESS_ERROR | WORKING (single-sector writes confirmed by T.03.200-W) |
| R.030501-4 | Take time limits from the SD caps (100 ms read, 250 ms write busy) and the measured 95 ms, never from TAAC / R2W | § 3.2 | 0 · 0 · 0 · 0 | limits of 80 ms (too short for a merge) or 2.56 s (too long for sound) | SETTLED (forced by F.030501-10) |
| R.030501-5 | Treat 128 KiB (erase unit) as the smallest damage radius of a merge: copies that must survive together a merge loss need different, aligned 128 KiB groups (choice of layout: C6.03.03 MUNIX's area: layout derived from the translation layer) | F.030501-14 | flash space: one extra group per doubled structure · 0 · 0 · 0 | a torn merge takes both copies | WORKING |
| R.030501-6 | Never identify the vendor from the CID (it names none); the board description names the part, the driver reads only capabilities (CCC, CCS, SCR) | F.030501-6 | 0 · 0 · 0 · 0 | wrong quirks applied to another part | SETTLED (forced by F.030501-6) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030501-1 | A production run with the BGA eMMC fitted instead | auto-detect MMC (CMD1 path), JEDEC legacy timing (≤ 26 MHz until switched) | none (no such unit) |
| E.030501-2 | A run with a different SD NAND (high capacity, CCS = 1) | block addresses; CSD v2 capacity; erase unit from the new CSD | none |
| E.030501-3 | 1-sector write with WRITE_BL_LEN 1024, PARTIAL 0 | legal by Table 4-4 of the SD spec | T.03.200-W |
| E.030501-4 | High Speed switch refused, or a CRC error in the CMD6 status | stay at 25 MHz; the SD spec asks for a power cycle, which does not exist ([A3.05.03 TM3F04GUAI: power loss and resets during a write](03-power-loss-during-write.md) F.030503-10) | none |
| E.030501-5 | The loader's flash-info answer taken by a tool as truth | tools read the CSD / CID, never the loader's flash-info | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030501-1 | Send ACMD42 (DAT3 pull-up off) after identification, as stock does and the data sheet advises | removes a possible ≤ 66 µA path if DAT3 sits low (50 kΩ at 3.3 V) [D] | 0 RAM · ~16 B [E] (one command + an allow-list entry) · one command at init · saves 0-66 µA | low (whether DAT3 sits low is [U]) | T.03.209-B | C4.02.02 SD clock gating |
| O.030501-2 | Skip the CMD5 / MMC probes when the board description names an SD NAND | a few ms of boot | 0 · 0 · fewer commands · 0; auto-detect stays as fallback on failure | medium | board description | C1.01.26 Internal SD NAND (TM3F04GUAI) (munix@8e4d7b4 already sends no CMD5 and tries MMC only when CMD55 fails) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030501-1 | Any sector | block address sent to a byte-addressed card (or the reverse) | read-back of self-identifying blocks (C6.01.02 The torn-write model and the damage radius) | restore from backup | R.030501-1 |
| C.030501-2 | The CSD itself | CMD27 (class 4, supported; the data sheet marks PERM_WRITE_PROTECT, COPY, FILE_FORMAT writable once and TMP_WRITE_PROTECT writable) with a bad image or a WP bit (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | CSD read at init (T.03.207-W) | TMP_WP: rewrite; PERM_WP: none ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again. | the driver's command allow-list ([A3.05.05 TM3F04GUAI: lock and write-protect support](05-lock-and-write-protect-support.md)) |

## 8. Protection and security
The chip's capabilities decide which lasting harms exist: no class 7 → no password lock of the internal chip by CMD42 (if the controller
obeys its CCC); class 4 → CMD27 reachable, including PERM_WRITE_PROTECT, the one-way freeze of the whole chip (A3.05.05). Reach: any
native code on core A can write the EMMC host's CMD register (no MPU) [V ARM:M3-TRM+ARMv7-M ARMv7-M ARM § B3.5 (MPU optional; absent
here)], so only the driver's const allow-list (C6.01.03 The hard command allow-list)
stops deputies; K3-class native code bypasses it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Detection: read the CSD WP bits and CMD13 CARD_IS_LOCKED at every init (a few words,
part of the init). Persistence: a PERM_WP freeze by hostile native code is permanent short of replacing the chip.

> ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again. MUNIX's command allow-list stops bugs and deputies; native code built into the image can bypass it.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Single-sector writes accepted | T.03.200-W | OK, no ADDRESS_ERROR / BLOCK_LEN_ERROR | either error bit | R.030501-3 |
| CSD / CID / SCR / SD Status re-read at init, AU_SIZE of this chip | T.03.207-W | values of F.030501-5..10; AU_SIZE defined | any WP bit set, CARD_IS_LOCKED | A3.05.05, C6.03.03 |
| Page and physical block size (F.030501-15) | T.03.200-W | a ~95 ms pause every 15-40 small writes, length independent of size | pause grows with size | A3.05.02 model |
| Cell type behind "100K P/E" (F.030501-16) | none (no safe test; the figure is the vendor's) | SLC | — | A3.05.03 § 3.2 (paired pages) |
| Package size (F.030501-3) and fitted pull-ups (F.A30501-2) | T.03.035-C (board survey with callipers and continuity) | 6 × 8 mm body; pull-ups on CMD and DAT | 5.2 × 7.6 mm confirmed (another variant) | F.030501-3 |
| DAT3 sits low with the pull-up on (F.030501-19) | T.03.209-B | ACMD42 changes the current by 0-66 µA | — | O.030501-1 |

## 10. Cross-links
- [A1.02.06 NAND cells: charge storage, program and erase](../../physics/02-memory-physics/06-nand-cells.md) — how SLC / MLC / TLC cells store bits and why P/E cycles wear them.
- [A1.02.08 NAND pages, erase blocks, erase groups and allocation units](../../physics/02-memory-physics/08-nand-pages-blocks.md) — pages, blocks and why erase units are larger than write units.
- [A1.02.09 Flash translation layers: mapping, merges, write amplification](../../physics/02-memory-physics/09-ftl-theory.md) — what a controller's translation layer does with small writes.
- [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../../chip/18-mshc/06-emmc-host.md) — the SoC block this chip hangs on.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — the VCC_0 bank and the chip's balls.
- [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md) — the 3.3 V IO domain it shares.
- C6.00.04 Addressing: byte addresses on the internal chip, blocks on cards, the 32-bit clip — the byte / block addressing rule built on F.030501-5.
- C6.00.02 SD protocol facts the kernel stands on — the SD protocol facts the kernel works with.
- C6.01.02 The torn-write model and the damage radius — the damage radius that uses the 128 KiB erase unit.
- C6.03.03 MUNIX's area: layout derived from the translation layer — the area layout aligned to erase groups.
- C1.01.26 Internal SD NAND (TM3F04GUAI) — the SD NAND driver contract.
- [A3.05.02 TM3F04GUAI: write and read behaviour](02-write-behaviour.md) — read and write times, the 95 ms pauses.
- [A3.06.01 microSD cards: variety and limits](../06-microsd-cards/01-variety-and-limits.md) — the other SD device, kept apart.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:TM3F-V1.5` | Titan Micro SD NAND TM3FxxxUXX data sheet V1.5 (lists TM3F04GUAI): § 2, § 4.2, § 7, § 8, § 9.3, § 10, § 11, § 12, § 13 |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Table 2-6, Table 3-2; electrical tables preliminary) |
| `ARM:M3-TRM+ARMv7-M` | Arm Cortex-M3 TRM and ARMv7-M Architecture Reference Manual |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:spec-storage` | AP30 project notes: storage specification (private, summarised on the AP30 site) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only) |
| `NOTES:research` | AP30 project research notes (private); conclusions re-derived in § 3 |
