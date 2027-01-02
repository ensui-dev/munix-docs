# A1.02.07 NAND wear, retention and read disturb

> A1.02.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How do program/erase wear, charge leakage and reads themselves degrade NAND, and how long do the AP30's flash and cards last
under normal use, under a bug, and under a hostile writer?

**Answer.** Each program/erase cycle traps charge in the tunnel oxide, narrowing the threshold window and shortening retention (SLC ~60-100 K
cycles, TLC ~3 K). Stored charge leaks faster when hot (Arrhenius, Ea ≈ 1.1 eV: 7.8× at 40 °C, ~90× at 60 °C against 25 °C). Reading a page
weakly programs the other pages of its block (read disturb; SLC thresholds of order 10⁵-10⁶ reads per block). Normal use does not wear the
internal chip out (one block survives 1.9 × 10⁶ settings commits with no levelling: 10.8 years at 480 a day), but a stuck-commit bug could
kill one block in 44 days without levelling and a hostile writer the whole chip in 16-62 days. So write work must be bounded per hour, the
firmware slots read periodically, no sector polled, and a read-only mode must exist for end of life.
**Status:** WORKING (laws [S]/[D]; the vendor's levelling [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010207-1 | Wear: oxide traps accumulate per P/E cycle, narrowing the Vt window and shortening retention; SLC ~60-100 K cycles, pSLC 30 K, MLC 5 K, TLC ~3 K | [S] + [S rel: SD NAND vendor guide] | Cai et al., Proc. IEEE 105(9) 2017; MK SD NAND selection guide 2025-04 (not our vendor) |
| F.010207-2 | TM3F04GUAI: "P/E cycles with ECC: 100K"; 4 Gbit = 512 MiB; "Wear-leveling is an intrinsic part of the Erase Pooling functionality … The Wear Level command is supported as a NOP"; static levelling not stated (home: A3.05.02 write behaviour) | [V] + [U static levelling] | TM3FxxxUXX DS V1.5 § 2 p. 1, § 8.4 p. 9, § 12 p. 16 |
| F.010207-3 | Erase unit of our chip = 128 KiB (CSD SECTOR_SIZE 127, WRITE_BL_LEN 1024, ERASE_BLK_EN 1); that the physical block is 128 KiB too is [est] | [M] | CSD `007F0032 535A80EF EEBBFF9F 168000BF`, REC:M6a 2026-11-30, one unit; field layout [S SD301] § 5.3.2 |
| F.010207-4 | On the internal chip one ~95 ms pause (interpreted as one 128 KiB block merge/erase) occurs about once per 19 two-sector commits | [M] + [D interpretation] | REC:M12b 2026-12-23, one unit |
| F.010207-5 | Retention acceleration: AF = exp[(Ea/k)(1/T_use − 1/T_hot)], Ea ≈ 1.1 eV | [S] | JEDEC JESD22-A117 |
| F.010207-6 | Charge leaks from floating gates over time, faster hot and when worn; the card's ECC absorbs it until the error count passes t; a controller reading a page with many corrected errors may rewrite it (read-refresh) | [S] + [U TM3F04] | JEDEC JESD47 / JESD218 classes; common controller practice |
| F.010207-7 | Read disturb: reading a page applies a pass voltage to the other word lines of its block; after many reads neighbours drift; SLC thresholds of order 10⁵-10⁶ reads per block between refreshes (vendor-dependent); the controller is expected to count reads and refresh | [S] + [U] | Cai et al., DSN 2015 |
| F.010207-8 | A player reads files whole, not one block a million times; no read-disturb figures exist for cards or our chip | [S] + [U] | our storage notes |
| F.010207-9 | Settings commits: at most once per 2 s while values change (rate limit), about once a minute in playback; 8 h of play at one a minute ≤ 480 commits/day | [S] + [D] | our storage specification (rate limit); arithmetic |
| F.010207-10 | Internal flash usable ≈ 480 MiB → ≈ 3,800 blocks of 128 KiB; the whole 512 MiB → 4,096 blocks | [D] | REC:M6a (983,040 sectors); arithmetic |
| F.010207-11 | Small random writes on such 4 Gbit SLC parts ≈ 90 IOPS (a relative part: 11 ms average) | [S rel: MK 4 Gbit SD NAND] | MK SD NAND data (gap: not our part) |
| F.010207-12 | An index rebuild for 20,000 songs writes 20,079 sectors once | [D] | our library index format |
| F.010207-13 | A worn card or chip starts failing writes, then may go permanently read-only | [S] | common SD behaviour |
| F.010207-14 | The microSD card used in the device tests (the owner's card, used in every device test): Kingston Canvas Select Plus microSDXC, 512 GB, UHS-I U3 V30 A1, exFAT with 256 KiB clusters, TLC class (3 K P/E typical) | [M] + [S] | REC:T25 2026-12-27, one unit |
| F.010207-15 | Firmware slots are written rarely and read at every boot; a player left in a drawer gets no refresh at all | [D] | F.010207-6 |

## 3. Derivation

### 3.1 Retention versus temperature

**Statement.** Charge loss is thermally activated; a warm player loses retention an order of magnitude faster.
**Derivation [D].** Ea/k = 1.1 eV / 8.617 × 10⁻⁵ eV/K = 12,765 K.
25 → 40 °C: 12,765 × (1/298.15 − 1/313.15) = 2.05 → **AF ≈ 7.8**.
25 → 60 °C (a car in summer): 12,765 × (1/298.15 − 1/333.15) = 4.50 → **AF ≈ 90**. ∎
**Conditions.** Ea ≈ 1.1 eV is the JEDEC model value for charge loss [S]; the real mix of mechanisms on our parts is [U]. The sheet's storage
range (−65 to 150 °C) says nothing about retention time.
**Consequence.** A retention spec given at 25 °C shrinks ~90× for time spent at 60 °C; worn blocks (F.010207-1) shrink further. The firmware slots
are little worn but get no refresh unless something reads them (F.010207-6, -15): a periodic read of both slots (the scrub, C6.06.09) is what
triggers the controller's read-refresh and finds rot while the other slot can still repair it.

### 3.2 Wear of one block without any levelling (the settings store)

**Statement.** One physical block survives 1.9 × 10⁶ two-sector commits.
**Derivation [D].** One 128 KiB erase per ~19 commits (F.010207-4, interpretation [D]) × 100,000 P/E (F.010207-2) = 1.9 × 10⁶ commits. At ≤ 480
commits/day (F.010207-9): **10.8 years** on one block. At one commit a minute non-stop: 3.6 years; at 2 h of play a day (120 commits): 43 years;
in hours of play at one a minute: > 30,000 h. With levelling over ~3,800 blocks (F.010207-10) the figure grows by three orders of magnitude. ∎
With write amplification (A1.02.09 § 3.2, WA ≈ 8.7 for 1 KiB commits): 1 commit/min = 1.4 MiB/day host ≈ 13 MiB/day NAND; levelled over only
80 spare blocks [U]: 80 × 10⁵ × 128 KiB ≈ 1 TiB → **~80,000 days**. An 8 MiB card index rebuilt daily, AU-sequential: ~3 GiB/year [D].
**Condition.** Wear depends on bytes programmed × WA, not on which logical sectors a layout uses: two layouts that program the same bytes in the
same 128 KiB group wear it equally (the geometry that lowers WA is A1.02.09 § 3.5).

### 3.3 The bug case decides the design

**Statement.** A stuck "always dirty" bug at the rate limit wears one block out in 44 days if the chip does not level.
**Derivation [D].** Rate limit one commit per 2 s → 43,200 commits/day → 43,200 / 19 ≈ 2,274 erases/day on one block → 100,000 cycles in
**44 days**. So the lifetime of the internal flash under a bug depends entirely on the controller's levelling [U] (F.010207-2). ∎
**Bound by an hourly limit [D].** A limit of L sectors per hour outside firmware installs bounds the damage whatever a service does: L = 2,048
sectors/h (1 MiB/h) → ≤ 1.8 × 10⁷ sectors/year and stretches the unlevelled bug case to ≈ 77 days (1,024 commits/h → 1,293 erases/day);
L = 256/h → ≈ 620 days. An index rebuild's 20,079 sectors (F.010207-12) need a class of their own. The cost of counting is a counter and a
timestamp. The forced part is that some bound must exist below the rate limit; its size, classes and action (refuse, report, or both) are C-41's
and C6.07.02's.

### 3.4 A hostile writer (K3)

**Statement.** Native code writing on purpose can wear the internal flash out in weeks.
**Derivation [D].** Blocks B = 512 MiB / 128 KiB = 4,096; total erases E = B × 10⁵ = 4.1 × 10⁸.
* One erase per small write at ~90 writes/s (F.010207-11), perfect levelling: T = E / 90 = 4.6 × 10⁶ s ≈ **53 days**.
* Dynamic levelling only (free blocks rotate) with a static fraction u = 0.7: T × (1 − u) ≈ **16 days**.
* Sequential at 10 MB/s (F.010207-2 sheet write speed), WA 1: 512 MiB × 10⁵ / 10 MB/s ≈ 5.4 × 10⁶ s ≈ **62 days**.
* Slow and hidden: 13 erases/s on average wears it out in **one year** (4.1 × 10⁸ / 3.15 × 10⁷ s).
A 512 GB TLC card like the test card (3 K P/E) takes years at full speed; a small 8 GB card about a month at 10 MB/s (8 × 10⁹ × 3,000 / 10⁷ B/s ≈ 28 days). ∎ Only K3
(raw host writes) can do this; the legal paths are bounded by rate limits and store design.

### 3.5 Read disturb exposure

**Statement.** Normal playback stays far below read-disturb thresholds; a polling bug does not.
**Derivation [D], against 10⁵-10⁶ reads per block (F.010207-7):**
(a) A bug polling one sector at 1 read/ms = 3.6 × 10⁶ reads/hour: past any SLC threshold within the hour.
(b) First stage and resource store read once per boot (≤ 20 boots/day): 73,000 reads in 10 years. Fonts and apps on demand (≤ 10³/day):
3.7 × 10⁶ in 10 years: near the threshold, relying on the controller's refresh.
(c) The library's lists: a page of 12 rows reads up to 66 single sectors; browsing an hour at one page a second = 240,000 reads, spread over the
index. ∎
**Remedy.** Read hot read-only data once and keep it in RAM (glyph cache, favourites log); a debug-build counter of reads per 128 KiB group of
our own areas flags > 10⁴/hour (one counter per group); never poll a sector for a state change.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010207-1 | Flash write work per hour outside firmware installs must be bounded below the rate limit by the layer every writer passes through, whatever any service does | § 3.3, § 3.4 | RAM ≈ 8-24 B per budget class (counter + timestamp) · code: a compare per write · cycles ≈ 10 per write · battery 0 | one block dead in 44 days under a stuck-commit bug without levelling | WORKING (forced by F.010207-2, -4 with [D] arithmetic) · the choice: C6.07.02 write budget (C-41: per class in the block layer; refuse above the class budget, e.g. 2,048 sectors/h for the internal flash, and report above ≈ 50 MiB/h; the intent log its own class) |
| R.010207-2 | Rarely written, often needed data (the firmware slots) gets no refresh unless read: both slots must be read and checked periodically, repair only toward the same build | § 3.1; F.010207-6, -15 | RAM: one read buffer · code: the scrub loop · cycles ≈ 15 per byte CRC (4 MiB ≈ 63 M cycles ≈ 0.44 s at 144 MHz) per pass · battery: a 4 MiB read ≈ 0.21 s of card activity per pass | rot found only when the slot is needed, possibly in both slots | SETTLED (forced by F.010207-6 [S], -15) · the choice: C6.06.09 scrub |
| R.010207-3 | Polling one sector crosses the read-disturb threshold within an hour: never poll a flash sector for a state change; read hot read-only data once and cache it | § 3.5 (a) | RAM: the cached bytes · code 0 · cycles 0 · battery: the gain | read disturb past the threshold within an hour | SETTLED (forced by F.010207-7 [S] with [D] rates) · the choice: C6.08.02 rot and disturb |
| R.010207-4 | A worn medium fails writes and may turn read-only: every store needs a read-only mode that keeps working from RAM and says why | F.010207-13 | RAM: the store's image (already held) · code: a read-only path per store · cycles 0 · battery 0 | a worn chip bricks the stores | SETTLED (forced by F.010207-13 [S]) · the choice: C6.06.07 degraded mode |
| R.A10207-1 | A merge erases a whole 128 KiB group: two copies of anything that must survive must lie in different erase groups | F.010207-3; merge loss (A1.02.10) | RAM 0 · code 0 · cycles 0 · battery: one extra write per mirrored commit | one merge loses both | SETTLED (forced by F.010207-3 [M]) · the choice: C6.01.02 torn-write model; C6.03.03 area layout |
| R.A10207-2 | Lifetime numbers per store follow from bytes programmed × WA per erase block (§ 3.2) | § 3.2 | RAM 0 · code 0 · cycles 0 · battery 0 | — | WORKING · the computation per store: C6.07.01 lifetime math |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010207-1 | Firmware slot bit rot after years in heat | per-section check at load; FW2 fallback; idle-time CRC sweep of FW1/FW2 | T.03.206-W |
| E.010207-2 | Player left in a drawer for years | no refresh: the first boot's scrub finds rot while the other slot may still be good | T.03.206-W |
| E.010207-3 | A service stuck "always dirty" | the budget must stop it (refuse above its class) and report it, with a logged reason | — |
| E.010207-4 | A chip or card at end of life (failing writes, read-only) | stores switch to read-only mode with a visible reason | — |
| E.010207-5 | Many reads of one block (fonts, apps, library browsing) | rely on controller refresh; cache in RAM; debug counter > 10⁴/h per group | — (vendor behaviour not testable) |
| E.010207-6 | Player stored hot (car, 60 °C) | retention ×90 faster: scrub at next boot | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010207-1 | Ring of N slots instead of an A/B pair for frequently committed stores | robustness: up to N − 1 slots may go bad before the store stops (31 of 32). Not a wear gain: wear = bytes programmed × WA in the same erase group for both layouts (§ 3.2 condition) | RAM 0 · code 0 · cycles: an N-slot read at open (32 KiB ≈ 1.7 ms) · battery: that read | C6.06.01 settings; C6.05.02 ring proof | WORKING [D] |
| O.010207-2 | Large AU-aligned, front-to-back writes for big files (index, copies); ≤ 2 open write streams per card | battery and wear: fewer merges per MB (lower WA); avoids the 33 KB/s collapse of cards with few open segments | RAM 0 · code: read AU_SIZE once (ACMD13) · cycles 0 · battery 0 | C6.01.06 read cost and large reads | WORKING [S] (T.03.207-W / T.03.208-W) |
| O.010207-3 | Scrub at idle, overlapping read and CRC (CRC on the DMA'd buffer behind the next read) | time: a 4 MiB slot in ≈ 0.21 s read + 0.44 s CRC (144 MHz), overlapped to ≈ max of the two | RAM: a second buffer · code 0 · cycles 0 · battery: shorter active time | C6.06.09 scrub | WORKING [D] |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010207-1 | any stored data, oldest first (firmware slots) | retention loss (charge leakage), faster hot and worn | card ECC until t is passed, then read error or our CRC | the other slot / copy; reinstall | scrub (R.010207-2); two copies |
| C.010207-2 | neighbours of a hot-read block | read disturb | card ECC / our CRC | controller refresh; other copy | R.010207-3 |
| C.010207-3 | a whole block, then the chip | wear-out (bug loop, hostile writer) | failing writes, read-only card | read-only mode; replace card | R.010207-1 budget; rate limits |

## 8. Protection and security

Wear is a **lasting harm** reachable by K3 (native code with raw host writes): 16-62 days for the internal chip at the full write rate (§ 3.4). The weakest path is any
native code that can drive the SD host directly: it bypasses any budget in the block layer, so against K3 the budget is detection at best (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), and the
real defence is keeping unchecked native code off the device (C5.00.01; card apps run only when checked). The budget counts and the store rate
limits are reported in the system record (C6.06.05); lasting-harm catalogue in C11.05.03. **Persistence:** permanent (worn cells do not recover).

> ⚠ **Can make the player unusable for good:** an internal flash worn out by endless writes cannot be repaired; MUNIX counts writes but cannot stop native code that drives the SD host itself.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does firmware-slot data rot measurably? | T.03.206-W — idle-time CRC sweep of FW1/FW2 on every boot for a month (read only) | 0 mismatches | any mismatch → shorter scrub period; reinstall policy | R.010207-2 |
| Static wear levelling and erase size of the TM3F04GUAI | none safe on the one unit (vendor question) | 128 KiB, dynamic only [U] | — | § 3.3, § 3.4 bounds |
| How the card reacts to many reads of one block | none within reason (vendor question) | — | — | stays [U] |

## 10. Cross-links

- **Up:**
  - [A1.02.06 NAND cells: charge storage, program and erase](06-nand-cells.md) — charge storage, ISPP and why erase is per block.
- **Down:**
  - C6.07.01 Lifetime math: write amplification, erases per block, years per store — bytes × WA per erase block, store by store.
  - C6.07.02 The write budget — the per-class budget in the block layer: refuse above it, report above ≈ 50 MiB/h (C-41).
  - C6.08.02 Retention loss and read disturb, in practice on this player — retention loss and read disturb in practice.
  - C6.06.09 Scrub: reading both firmware slots before rot wins, under either update order — the periodic read of both firmware slots.
  - C6.06.07 Degraded mode: read-only with RAM state, a visible reason, and no custody-dependent writes — stores keep working read-only and say why.
  - C11.05.03 Flash wear: a hostile writer wears the internal flash out in 16-62 days; the write budget — wear as lasting harm by a hostile writer.
- **Sideways:**
  - [A1.02.08 NAND pages, erase blocks, erase groups and allocation units](08-nand-pages-blocks.md) — erase groups and allocation units.
  - [A1.02.09 Flash translation layers: mapping, merges, write amplification](09-ftl-theory.md) — write amplification, merge types and levelling.
  - [A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight](10-torn-write-physics.md) — collateral loss in a merge.

## 11. Sources

- Titan Micro TM3FxxxUXX SD NAND datasheet V1.5 § 2 p. 1, § 8.4 p. 9, § 12 p. 16; SD Physical Layer Simplified Specification 3.01 § 5.3.2 (not held, [S SD301]).
- Cai et al., Proc. IEEE 105(9) 2017 and DSN 2015; JEDEC JESD22-A117, JESD47, JESD218; LWN 428584 (Bergmann); MK SD NAND selection guide 2025-04.
- Device records: REC:M6a (2026-11-30), REC:M12b (2026-12-23), REC:T25 (2026-12-27).
