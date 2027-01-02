# A1.02.08 NAND pages, erase blocks, erase groups and allocation units

> A1.02.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What are the units of NAND (page, block) and of the SD card abstraction above it (512-byte sector, erase group, allocation unit),
what are they on the AP30's internal chip and on cards, and why do they decide where copies may live?

**Answer.** A page is the program unit (2 KiB is usual for SLC, [U] on our chip), a block the erase unit. The SD protocol hides both behind
512-byte sectors; what leaks through is the **erase group** in the CSD (our internal chip: **128 KiB**, measured) and, on cards, the
**allocation unit** (AU, 16 KiB-64 MiB; ≤ 4 MiB for cards up to 32 GB), inside which cards are optimised for sequential writes. Because the
controller copies and erases in these units, a cut during its work can damage anything in the same unit (the "damage radius"). So copies that
must survive each other lie in different erase groups (and AUs), small writes are grouped, and big files are written AU-sequentially.
**Status:** WORKING (erase group [M]; page size and AU of the internal chip [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010208-1 | NAND programs by page and erases by block; every update goes out of place (law in A1.02.06) | [S] | Cai et al., Proc. IEEE 105(9) 2017 |
| F.010208-2 | Internal SD NAND: SD 2.0, standard capacity, **CCS = 0 (byte addressing)**, 983,040 sectors (480 MiB); the sheet: "1Gb-4Gb capacity only supports a clock of 50MHz and is an SD2.0 interface", sectors of 512 bytes (home: A3.05.01 identity and geometry) | [M] + [V] | REC:M6a 2026-11-30, one unit; TM3FxxxUXX DS V1.5 § 2 note p. 1, § 8 p. 9 |
| F.010208-3 | Its CSD (CSD 1.0) decoded: TAAC 80 ms; TRAN 25 MHz (high speed via CMD6 [M]); READ_BL_LEN = WRITE_BL_LEN = 1024; READ_PARTIAL 1, WRITE_PARTIAL 0, misalign 0; SECTOR_SIZE 127 → **erase unit 128 × 1 KiB = 128 KiB**; ERASE_BLK_EN = 1; WP_GRP_ENABLE 0; R2W ×32; VDD_W_CURR max code 6 = 80 mA | [M] | CSD `007F0032 535A80EF EEBBFF9F 168000BF`, REC:M6a 2026-11-30, one unit; field layout [S SD301] § 5.3.2, same slices in TM3FxxxUXX DS V1.5 CSD table p. 12 |
| F.010208-4 | CCC = 0x535: command classes 0, 2, 4, 5, 8, 10; **no class 6 (write protect), no class 7 (lock)** | [M] | CSD decode, REC:M6a |
| F.010208-5 | 512-byte writes with WRITE_BL_LEN 1024 and WRITE_PARTIAL 0 are allowed: "Block Length set by CMD16 shall be 512 bytes regardless of WRITE_BL_LEN"; start address n × 512. Single-sector writes are untested on this chip | [S SD301] | SD Physical Layer Simplified Spec 3.01 § 4.3.4, Table 4-4 (not read first-hand) |
| F.010208-6 | That the physical NAND block is also 128 KiB is an estimate; 2 KiB pages are usual for SLC with 128 KiB blocks; the program unit is not stated by the vendor | [D] + [V absence] | TM3FxxxUXX DS V1.5 § 8 p. 9 |
| F.010208-7 | The ~95 ms pause (1 commit in 19) read as the controller copying valid pages and erasing one 128 KiB block: 95 ms / 64 pages ≈ 1.5 ms per 2 KiB page; plausible, not proved | [M] + [D] | REC:M12b 2026-12-23, one unit |
| F.010208-8 | AU_SIZE (SD Status, ACMD13, a read): 16 KiB … 64 MiB; maximum 4 MiB for cards up to 32 GB, 64 MiB up to 2 TB | [S SD301] | SD301 § 4.10.2, Tables 4-41 / 4-42 |
| F.010208-9 | Cards are optimised for sequential writes inside an AU; how many places are written at once matters more than size: one SDHC card kept one 4 MB segment open, two written in turn fell to 33 KB/s; better cards keep five or more | [S] | A. Bergmann, "Optimizing Linux with cheap flash drives", LWN 428584 |
| F.010208-10 | Class 7 (lock) except CMD40 is mandatory for SDHC and SDXC (so every microSD over 2 GB can be locked by a stray CMD42); our internal chip is standard capacity and its CCC has no class 7 | [S SD301] + [M] | SD301 § 4.7.3; F.010208-4 |
| F.010208-11 | Damage radius of a write: the sector (512 B = 16 FAT32 directory entries, 128 FAT32 FAT entries, 4,096 exFAT bitmap bits), the page (controller read-modify-write, size [U]), the MLC/TLC cell group (cards), the erase block / AU (merge in progress), the controller's tables (whole card) | [D] | § 3.1 |
| F.010208-12 | In the v1 layout the 32 settings slots span 32 KiB, so they share one 128 KiB erase group (group 0) (**MUNIX, not fixed**); both favourites halves share erase group 1 (**MUNIX, not fixed**) | [M] + [S] | CSD (REC:M6a); our area layout notes at the v1 snapshot |
| F.010208-13 | Longest single writes: internal chip 95 ms; a 512 GB exFAT TLC-class microSD card 26.2 ms in ~2,000 single sectors, 10.5 ms for 64 KiB; published cards 10-250 ms, some cheap cards > 300 ms | [M] + [S] | REC:M12b 2026-12-23; REC:T25 2026-12-27 run 1 (one unit each); PJRC forum 54241, Arduino forum 620172; Linux commit 3bdc9ba892d6 |
| F.010208-14 | 1.7 ms for 1 sector, 7.0 ms for 128 sectors on the card (64 KiB pieces wear and stall less per byte than single sectors) | [M] | REC:T25 2026-12-27, one unit |

## 3. Derivation

### 3.1 Why the erase group, not the sector, is the unit of failure

**Statement.** A write of one 512-byte sector can, through the controller's work, put a whole erase group (and the controller's tables) at risk
during a power cut.
**Derivation [D].** The host writes 512-byte sectors; NAND programs whole pages and erases whole blocks (F.010208-1). To accept a sector the
controller writes it into a fresh page of an open (log) block; when the log fills it **merges**: copies the valid pages of a block into a new
one and erases the old (F.010208-7; merge types in A1.02.09 § 3.5). During a merge, pages holding data the host did not touch are in flight. A
cut can lose the copy and the source pointer at once (Zheng et al., FAST '13: 13 of 15 SSDs lost data they should have kept). So the damage
radius of any write is at least its erase group; for TLC/QLC cards also the cell group of paired pages; and the controller's map in the worst
case (F.010208-11). ∎
**Condition.** The radius "erase group" holds for a per-block log (each data block merges alone); with a shared log (A1.02.09 § 3.5) one merge
can carry pages of several logical groups, so the radius is the set of groups with pages in that log block [D].
**Consequence.** What cannot be shrunk is duplicated across radii; what can be shrunk is shrunk (fresh FAT sectors, fresh directory sectors);
what must be shared gets a pre-image (C6.01.02, C6.02.03).

### 3.2 Placement of copies

**Statement.** Two copies protect against a merge loss only if they lie in different erase groups (and, on cards, in different AUs).
**Proof.** A merge on a per-block log acts on one erase group at a time (§ 3.1); if both copies are in the same 128 KiB group one torn merge can
destroy both; if they are in different groups a single merge can reach at most one. ∎ **Condition:** per-block log association; under a shared
log, copies written back to back can sit in one open log block, so they must also not be written back to back into the same log (A1.02.09
§ 3.5). The v1 layout violates the placement twice (F.010208-12): the settings ring protects against a torn slot, not against a lost group (**MUNIX, not fixed**), and
the favourites halves share a group (**MUNIX, not fixed**). The choice of layout is C6.06.01 and C6.03.03 (C-10: a second settings ring in another group, mirrored).

### 3.3 Sequential inside an AU; few open streams

**Statement.** On cards, write throughput and wear depend on how many AUs are open at once.
**Derivation [D from F.010208-8, -9].** A card controller keeps a small number of open segments (AUs) with page-level mapping; writing a new AU
while its open slots are full forces a merge of an open one. Two alternating streams on a card with one open segment force a merge on nearly
every write: throughput collapses (33 KB/s measured by LWN). Front-to-back writes inside an AU and ≤ 2 open streams keep merges rare. ∎ The
library's "few parts, each front to back, in turn" is that pattern.

### 3.4 Why 512-byte writes on a 1024-byte WRITE_BL_LEN part are legal

**Statement.** The internal chip may be written in 512-byte sectors at 512-byte-aligned addresses even though its CSD says WRITE_BL_LEN 1024,
WRITE_PARTIAL 0.
**Proof.** SD301 § 4.3.4 and Table 4-4: for SD memory cards the block length set by CMD16 "shall be 512 bytes regardless of WRITE_BL_LEN";
addresses are n × 512 in byte-addressed (CCS 0) cards. ∎ **Condition:** the SD spec is [S SD301] (not read first-hand); the sheet's "sector size … is
512-byte" agrees [V]. Untested on this chip (T.01.219-D step "1 SECTOR"): an ADDRESS_ERROR or BLOCK_LEN_ERROR would refute it.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010208-1 | Copies that must survive each other lie in different erase groups (internal chip 128 KiB) and, on cards, in different AUs; areas we own are aligned to erase groups | § 3.1, § 3.2; F.010208-3, -12 | RAM 0 · code 0 · cycles 0 · battery: the second copy's writes (≈ 0.8 mJ per mirrored commit, A1.02.09 F.010209-13); flash: ≥ one 128 KiB group per copy | one torn merge destroys both copies | SETTLED (forced by F.010208-3 [M]) · the choice: C6.01.02 torn-write model; C6.03.03 area layout; C6.06.01 settings (C-10) |
| R.010208-2 | A card with few open segments collapses under interleaved streams: large writes are AU-aligned and front to back, with at most 2 open write streams per card | § 3.3 | RAM 0 · code: read AU_SIZE once · cycles 0 · battery 0 | throughput collapse (33 KB/s) and more merges | WORKING (AU of the test card [U]) · the choice: C6.01.06 read cost and large reads |
| R.010208-3 | Per byte, 64 KiB pieces stall and wear less than single sectors: small updates are grouped into one write where the store allows | F.010208-14 | RAM: a staging buffer (store-sized) · code 0 · cycles 0 · battery: the gain | more merges, pauses and wear | SETTLED (forced by F.010208-14 [M]) · the choice: C6.06.01 settings |
| R.A10208-1 | A standard-capacity chip (CCS 0) takes byte addresses, a high-capacity card (CCS 1) block addresses; a 32-bit sector count clips at 2³² sectors | F.010208-2 | RAM 0 · code: one branch per command · cycles ≈ 2 · battery 0 | wrong sectors written | SETTLED (forced by F.010208-2 [M]) · the choice: C6.00.04 addressing |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010208-1 | 1-sector write on the internal chip (WRITE_BL_LEN 1024) | legal by Table 4-4 | T.01.219-D |
| E.010208-2 | A card whose AU is 1-4 MiB or undefined (AU_SIZE 0) | use 4 MiB (or the reported value) for alignment; if the internal chip's AU is 1-4 MiB, put the mirror ring and journal B in another AU | T.03.207-W / T.03.208-W |
| E.010208-3 | Both copies of a structure in one erase group (the v1 settings ring: **MUNIX, not fixed**; the favourites halves: **MUNIX, not fixed**) | move one copy to another group | — |
| E.010208-4 | A write that crosses an internal erase-group border | two blocks open at once: up to 500 ms busy each by the SD rule for two blocks across a physical border | — |
| E.010208-5 | The internal chip's pause pattern comes from alternating places, not from the count | then the library must fill one part after the other | T.01.219-D |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010208-1 | AU-aligned, front-to-back writes for large files; ≤ 2 open streams | time and wear: avoids the 33 KB/s collapse of cards with few open segments; fewer merges | RAM 0 · code: read AU_SIZE once (ACMD13) · cycles 0 · battery 0 | C6.01.06 read cost and large reads | WORKING [S] (T.03.207-W / T.03.208-W) |
| O.010208-2 | Larger write pieces (32 KiB) | battery and wear: fewer merges per MB | RAM: a 32 KiB buffer · code 0 · cycles 0 · battery: the gain; a longer single busy, only where the stall budget allows | C6.01.07 stall budget and pacing | WORKING [S]/[D] (REC:T33 step 5) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010208-1 | every page of an erase group, including data not being written | cut during a merge / garbage collection of that group | our CRCs (own data only) | the copy in another group | R.010208-1 |
| C.010208-2 | neighbours sharing a sector (127 FAT entries, 15 directory entries, 4,095 bitmap bits) | torn sector write | FAT1 ≠ FAT2, exFAT SetChecksum, intent log CRCs | pre-image (FAT2 / intent log) | C6.02.01 FAT32 order proof; C6.02.03 intent log |

## 8. Protection and security

The erase-group and AU structure gives no access control. It matters for security only through lasting harm: a hostile writer chooses the
worst pattern (small scattered writes across many AUs) to maximise merges and wear (A1.02.07 § 3.4). Class 7 (lock) is absent on the internal
chip (F.010208-4), so a stray CMD42 cannot lock it; every SDHC/SDXC microSD has class 7 (F.010208-10), so the weakest path to a locked card is
any code that can send CMD42, and the command allow-list matters for the card (C6.01.03, C11.03.13). **Persistence:** a lock persists until the
password is supplied; wear is permanent.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Internal page size, merge period, and whether 512-byte writes are accepted | T.01.219-D — write 1, 8, 32, 128 sectors, in 1, 2, 5 places, same sector, with 20 ms rests, twice; read all back (REC:T28 procedure) | `ALL READ BACK OK`; longest write 90-100 ms; 1 sector: min 0.5-1 ms, average 3-8 ms, a 95 ms pause every 15-40 writes; 8/32 sectors same pause length, fewer per KiB; 128 sectors 6-10 ms without a pause (CPU copy 5.4 ms, 10 MB/s → 6.5); 2/5 places average ≤ 3× one place; rests change nothing; second run within 20 % | > 250 ms busy; no pauses at all (they come from alternating slots); pause length growing with size; every write near 95 ms with 2 places (one open block only); ADDRESS_ERROR / BLOCK_LEN_ERROR on 1 sector | § 3.1 model; E.010208-1, -5; A1.02.09 merge type |
| AU and erase size of the internal chip and of the test card | T.03.207-W / T.03.208-W — ACMD13 (read only) on both, log AU_SIZE, ERASE_SIZE, ERASE_TIMEOUT | internal AU ≤ 512 KiB; card AU 4 MiB or larger | internal AU of 1-4 MiB → mirror ring and journal B in another AU; card 0 → use 4 MiB | R.010208-1, -2 |

## 10. Cross-links

- **Up:**
  - [A1.02.06 NAND cells: charge storage, program and erase](06-nand-cells.md) — why the page is the program unit and the block the erase unit.
- **Down:**
  - [A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md) — the TM3F04GUAI's CSD, capacity and erase unit as chip facts.
  - C6.01.02 The torn-write model and the damage radius — the damage radius and copies at least one erase group apart.
  - C6.03.03 MUNIX's area: layout derived from the translation layer — MUNIX's area aligned to erase groups.
  - C6.00.04 Addressing: byte addresses on the internal chip, blocks on cards, the 32-bit clip — byte vs block addressing by CCS.
  - C6.01.06 Read cost and large reads — AU-sequential large transfers.
  - C6.06.01 The settings store: the kernel's small whole-image store and its instances — the settings rings and where their copies live.
  - R1.01.10 C-10 The settings' second ring: alternated or mirrored — the second ring in another group, mirrored.
- **Sideways:**
  - [A1.02.07 NAND wear, retention and read disturb](07-nand-wear-retention-disturb.md) — wear per erase block.
  - [A1.02.09 Flash translation layers: mapping, merges, write amplification](09-ftl-theory.md) — log blocks, merge types and their association.
  - [A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight](10-torn-write-physics.md) — what a cut in a merge destroys.

## 11. Sources

- SD Physical Layer Simplified Specification 3.01 §§ 4.3.4, 4.7.3, 4.10.2, 5.3.2, Tables 4-4, 4-41, 4-42 (not held: [S SD301]).
- Titan Micro TM3FxxxUXX SD NAND datasheet V1.5 § 2 p. 1, § 8 p. 9, CSD table p. 12.
- LWN 428584 (Bergmann); Zheng et al., FAST '13; PJRC forum 54241; Arduino forum 620172; Linux commit 3bdc9ba892d6; Cai et al. 2017.
- Device records: REC:M6a (2026-11-30), REC:M12b (2026-12-23), REC:T25 (2026-12-27), REC:T28, REC:T33.
