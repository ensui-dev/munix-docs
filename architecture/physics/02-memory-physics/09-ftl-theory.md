# A1.02.09 Flash translation layers: mapping, merges, write amplification

> A1.02.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does the controller inside an SD card or SD NAND do between our 512-byte sectors and its pages and blocks, what does that
cost, and what does it hide from the kernel?
**Answer.** Because NAND cannot be rewritten in place, the controller keeps a **map** from sectors to pages, writes every update into a fresh page
of an open **log block**, and later **merges**: a cheap *switch* (a sequential log becomes the data block), a *partial* or a costly *full*
merge (copy valid pages, erase). A log-block controller has WA ≈ (S_p / s)·(L + P)/L (≈ 8.7 for the internal chip's 1 KiB commits); the merge is
the ~95 ms pause. How logs are associated (one per block, or shared) decides which data a torn merge can take and where copies may live. The
controller hides when a write is durable, in which order writes persist, whether it landed where sent, what a merge carries, and whether
"erased" data is gone; none of this is published for our parts. So it is modelled as an adversary bounded by the SD specification.
**Status:** WORKING (model [D]; every parameter of our controllers [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010209-1 | Erase only by whole blocks, program by page: every update goes out of place, a translation layer maps it, and garbage collection copies valid pages and erases → write amplification and long pauses | [S] + [D] | Cai et al., Proc. IEEE 105(9) 2017; A1.02.06 § 3.3 |
| F.010209-2 | Internal chip: one ~95 ms pause (94.6-95.3 ms) about once per 19 two-sector commits; a 2-sector commit 1.13 ms min, 5-6.5 ms average | [M] | REC:M12b 2026-12-23, one unit |
| F.010209-3 | What the 95 ms are: the controller tidying up (small writes go to a spare block; when it is full, valid pages are copied and a block erased); 95 ms for one 128 KiB block = 1.5 ms per 2 KiB page; plausible, not proved | [D] | F.010209-2; methods described for cards in LWN 428584 |
| F.010209-4 | TM3F04GUAI: "Wear-leveling is an intrinsic part of the Erase Pooling functionality"; the wear-level command is a NOP; static levelling not stated; § 8.2 (bad blocks: "read one word of first page of first spare") is text for raw NAND and does not fit an SD part (home: A3.05.02 write behaviour) | [V] + [U] | TM3FxxxUXX DS V1.5 § 8.2, § 8.4 p. 9 |
| F.010209-5 | SD 2.0 has no cache commands (cache and its flush came with SD 5.0/6.0): a spec-conforming SD 2.0 card should not need a flush; the sheet states the 4 Gbit part is SD 2.0 only; whether its controller holds map updates in RAM is unknown | [S SD301] + [V] + [U] | SD specification history; TM3FxxxUXX DS V1.5 § 2 note p. 1 |
| F.010209-6 | "The SD Memory Card ensures that data is not destroyed during all the conditions except write or erase operations issued by the host even in the event of sudden shut down or removal" ("data", not "the data being written": collateral loss during writes is allowed) | [S SD301] | SD301 § 4.3.3 |
| F.010209-7 | SSDs under power faults: 13 of 15 lost data they should have kept; one lost a third of its space after 8 cuts; one died after 136; "unserializable writes" (a later write kept, an earlier one lost) and losses with volatile caches | [V] (SSDs, not cards) | Zheng et al., FAST '13 |
| F.010209-8 | Lost and misdirected writes occur in the field (enterprise disks); for flash cards [S] | [V] + [S] | Bairavasundaram et al., "An analysis of data corruption in the storage stack", FAST '08 |
| F.010209-9 | Time limits: read 100 ms per block; write busy 250 ms (SDHC) / 500 ms (SDXC), after CMD12 counted from its response; two blocks across a physical border 500 ms each; real cards up to 3 s (Linux raised 300 ms → 3 s in 2012: "crappy SD cards take much longer") | [S SD301] + [V] | SD301 § 4.6.2; Linux commit 3bdc9ba892d6 (mmc core) |
| F.010209-10 | One command per host at a time: a write's pause is a queued read's delay ("reads wait behind writes"); after a write a card may tidy up later, inside the next read (slowest read after a write 0.9 ms measured) | [D] + [M] | REC:T25 2026-12-27, one unit; REC:T33 measures it |
| F.010209-11 | Fake-capacity cards report more sectors than they store and alias high addresses onto low ones | [S] | widely documented, no figures |
| F.010209-12 | "Erase" commands are implemented by the card's controller as it likes; deleted files persist in the controller's old pages until garbage collection | [S] | Wei, Grupp, Spada, Swanson, "Reliably erasing data from flash-based SSDs", FAST 2011 |
| F.010209-13 | Energy: active ≤ 80 mA (CSD code), 40 mA typical operating (sheet), sleep ~100 µA after 5 ms; a commit ≈ 0.8 mJ, a 95 ms merge ≈ 12.5-16 mJ (40-50 mA at 3.3 V [U]) against ~16 kJ in the cell | [M] + [V] + [D] | REC:M6a (CSD); TM3FxxxUXX DS V1.5 § 2 p. 1, § 8.3 p. 9; arithmetic |
| F.010209-14 | ACMD23 (pre-erase count): if a write is stopped early, the unwritten blocks are **undefined**; CMD38 erase / discard is slow (≤ 250 ms per block by rule) and some cards report discard wrongly; CMD23 locks up some cards; one card model (11/2019) never ends a cache flush (Linux quirk lists) | [S SD301] + [V] | SD301 § 4.3.4; Linux mmc `sd.c` 309-314, `quirks.h` |
| F.010209-15 | A reset (CMD0) "will terminate any pending or active programming operation. This may destroy the data contents on the card" | [S SD301] | SD301 § 4.3 |
| F.A10209-1 | Log-block translation layers come in two association classes: block-associative (BAST: each log block serves one data block) and fully associative (FAST: shared random-write log blocks serve any data block, plus one sequential log for switch merges); merges are switch, partial or full | [S] | Kim et al., "A space-efficient flash translation layer for CompactFlash systems", IEEE Trans. Consumer Electronics 48(2) 2002 (BAST); Lee et al., "A log buffer-based flash translation layer using fully-associative sector translation", ACM TECS 6(3) 2007 (FAST) |

## 3. Derivation

### 3.1 The three mapping structures and where their costs come from

**Statement.** Every translation layer trades RAM for its map against write amplification and pause length.
**Sketch [D; S textbook taxonomy].**
* *Page-level mapping:* one entry per page; any page can go anywhere; lowest WA, but the map is large (for 480 MiB at 2 KiB pages, ~245,000
  entries: hundreds of KiB of controller RAM or a map paged from flash).
* *Block-level mapping:* one entry per block; a page's offset in its block is fixed; tiny map, but rewriting one sector means copying its whole
  block: WA up to P (pages per block).
* *Hybrid (log-block):* block mapping plus a few page-mapped log blocks that absorb updates; when a log fills, a merge folds it back. Small map,
  moderate WA, and pauses at merge time. Cheap SD controllers are of this kind; the 95 ms pauses every ~19 commits fit it (F.010209-2, -3).
  Cards keep a small number of open segments (AUs) in page-mapped form (A1.02.08 § 3.3).

### 3.2 Write amplification of a log-block controller

**Statement.** WA = bytes programmed in NAND / bytes written by the host ≈ (S_p / s) · (L + P) / L.
**Assumptions.** Page size S_p, P pages per block, host writes of s < S_p bytes each consuming one log page, a merge after L log pages that copies
the P pages of the target block (a full merge, § 3.5) [D; model].
**Derivation.** Each host write programs one whole page: S_p bytes for s requested (factor S_p / s). Every L log pages, a merge programs P more
pages. Pages programmed per host write = 1 + P / L = (L + P) / L. So WA = (S_p / s) · (L + P) / L. ∎
**Our internal chip [D]:** 1 KiB commits (s = 1 KiB), a merge every ~19 commits (L ≈ 19, F.010209-2), S_p = 2 KiB and P = 64 [U]:
WA ≈ 2 × 83 / 19 ≈ **8.7**. Lifetime consequences: A1.02.07 § 3.2 (1 commit/min = 1.4 MiB/day host ≈ 13 MiB/day NAND).
**What would break it.** A different page size or merge policy; a page-mapped controller (lower WA); switch merges (lower, § 3.5); static levelling
moves (higher). T.01.219-D measures the pause structure that fixes L and hints at S_p. Note L ≈ 19 is well below P = 64: a per-block log filled
sequentially would merge after 64 pages, so the observed period points to a shared or short log, or to slots spread over several groups [D, U].

### 3.3 What the controller hides, and the model the kernel must use instead

**Statement.** From the host interface, a read may return: the data last written; an error; **older data of the same LBA** (a write lost or rolled
back); **another LBA's data** (misdirected, map fault); all 0xFF / 0x00 (erased, unmapped); a mix of old and new inside a sector; garbage.
**Derivation [D].** (1) *Durability:* the card reports a write done (busy released, CMD13 `tran`) when its page is programmed, but the map entry
pointing to it may live in controller RAM until later; a cut then brings back the old mapping (F.010209-5, -7). SD 2.0 has no flush, so a conforming
card "should" persist at busy release; whether ours does is [U] → T.01.222-W. (2) *Order:* a controller that logs map updates in order loses only a
suffix at a cut (prefix model); one with a cache or parallel channels may lose any subset (F.010209-7). (3) *Place:* a map fault or a
fake-capacity alias returns another LBA's data (F.010209-8, -11). (4) *Collateral:* a merge in flight carries pages the host did not write
(F.010209-6 allows their loss during writes). (5) *Deletion:* old pages persist until garbage collection, erase is controller-defined
(F.010209-12). ∎
**Consequence.** Until durability is measured, every structure we own must be valid when **any subset of its writes since boot** reverts (the
subset model SM of A1.09.09), must carry its own sequence and place, and must never destroy an old copy on the strength of a new one younger than
the durability window.

### 3.4 Pauses are the controller's work made visible

**Statement.** A write's busy time is its own program time plus whatever merge it triggered; a read queued behind it waits the same.
**Derivation [D].** One command at a time per host (F.010209-10): any merge a write triggers delays the next command on that host. The SD spec caps
write busy at 250/500 ms (F.010209-9) but real cards exceed it (3 s), and cards may move their tidying into a later read. So the stall a reader sees
is bounded only by software limits; this is why writes on the host that feeds sound are paced or refused (C6.01.07), while writes to the other
host need no pacing (the two SD hosts are independent).

### 3.5 Merge types, log association, and what they mean for ring geometry and torn-merge exposure

**Merge types [S F.A10209-1; costs D].** For one logical block of P pages:
* **Switch merge:** the log block holds exactly pages 0…P−1 of that logical block, written in order. It becomes the data block; the old data block is
  erased. Cost: 0 copies, 1 erase. WA from merging ≈ 0, so WA → S_p / s.
* **Partial merge:** the log holds pages 0…k−1 in order (k < P). The remaining P − k valid pages are copied from the old data block into the log,
  which then switches. Cost: P − k copies, 1 erase. WA = (S_p / s)(1 + (P − k)/k).
* **Full merge:** the log holds pages out of order or several versions of one page. A free block receives the newest copy of every page; the log and
  the old data block are erased. Cost: P copies, 2 erases. WA = (S_p / s)(1 + P / L) (the § 3.2 formula).
Pause ∝ copies + erases: at ≈ 1.5 ms per copied page (F.010209-3) a full merge of 64 pages ≈ 95 ms, a switch merge ≈ one erase (~2 ms, A1.02.06
F.010206-5) [D].
**Association [S F.A10209-1; consequences D].**
* **Block-associative (BAST):** each log block belongs to one data block. Writes spread over many logical blocks exhaust the log blocks and force a
  merge per write (thrashing), but every merge touches one logical block: a torn merge endangers that logical group (and its log) only.
* **Fully associative (FAST):** shared random-write logs take writes for any logical block; when one fills, every logical block with pages in it is
  merged (several full merges in a row: long pauses), and a torn merge endangers all of those groups. Writes issued back to back to two different
  groups land in the same open log block.
**What this forces for ring geometry (the law; the layout is C6.06.01 / C6.03.03) [D on the log-block model]:**
1. A ring whose slots are program-unit sized and written in ascending order through **one aligned erase group**, with nothing else written in that
   group, presents one sequential stream per group: the controller can use switch merges, so WA → S_p / s, merges become rare (one erase per pass
   of the group) and the merge exposure falls by the ratio of pauses (≈ 2 ms per pass against ≈ 95 ms per ~19 commits).
2. A ring smaller than its group and sharing it with cold stores (the v1 32 KiB ring in a 128 KiB group: **MUNIX, not fixed**) forces partial or full merges that copy the
   cold data again and again: the worst case for WA and pauses, and every torn merge exposes the cold data as well.
3. **Redundancy by group separation holds only under block association.** Under BAST, two copies in different groups are merged separately, so one
   torn merge costs at most one copy. Under FAST, back-to-back mirror writes share one open log block, so one torn full merge can take both; then
   independence needs something the controller cannot merge together (another device or host, or a proven durability point between the two writes).
4. The slot size that achieves (1) is the program unit S_p [U]; which association our controllers use is [U]. Both are read from pause structure
   (T.01.219-D, extended below).
**Torn-merge exposure [D].** Exposure = merge duty = Σ merge time / total time. v1 settings ring (**MUNIX, not fixed**) at 1 commit/min: 95 ms per 19 min ≈ 8 × 10⁻⁵;
with switch merges only: ≈ 2 ms per 128 commits (one 128 KiB pass of 1 KiB slots) ≈ 2.6 × 10⁻⁷ [D, on the model].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010209-1 | The controller is an adversary bounded only by the SD specification: any subset of writes since the last proven durability point may revert; reads may return older, misplaced, erased or garbage sectors | § 3.3; F.010209-5..-8 | RAM: a sequence and place field per record (≈ 8 B) · code: the checks at open · cycles: negligible per record · battery 0 | a "header last" scheme that boots a valid header over a partly old body | SETTLED (forced by F.010209-6 [S SD301], F.010209-7 [V]) · the choice: C6.05.01 persistence model; C6.01.02 torn-write model |
| R.010209-2 | An old copy may be destroyed only after the new one has been durable for longer than the (unknown) durability window; until measured that needs a settle time, an unrelated write and a re-read | § 3.3 (1) | RAM 0 · code: the wait and re-read · cycles: one re-read (≈ 50 µs per KiB) · battery: ≈ 1 s extra awake time per install (≈ 0.1 J at ≈ 100 mW) [D] | both copies invalid after a cut (an updater invalidating FW1) | WORKING ([U] basis for the 1 s, T.01.222-W) · the choice: C6.05.06 destroying old copies; C6.10.01 MUNIX-to-MUNIX install |
| R.010209-3 | A read may return another LBA's data: records identify their own place and sequence; references to sectors and clusters are hints validated at use | § 3.3 (3) | RAM ≈ 8 B per record · code: compares at read · cycles ≈ 4 per record · battery 0 | misdirected or stale data accepted as current | SETTLED (forced by F.010209-8, -11) · the choice: C6.04.04 self-identifying records; C6.06.08 references as hints |
| R.010209-4 | A card's promised time limits are exceeded by real cards (up to 3 s): every wait on a card is bounded in software | § 3.4; F.010209-9 | RAM 0 · code: a timeout per wait · cycles: a timer read per poll · battery: sleeping waits cost ≈ 0 | an unbounded wait hangs the storage service (and every program waiting on it) on one dead card | SETTLED (forced by F.010209-9) · the choice: C6.01.04 bounded waits (read 200 ms, write busy ≤ 3 s asleep) |
| R.010209-5 | ACMD23, CMD23, CMD20, CMD38 and cache commands risk undefined blocks, lock-ups or never-ending flushes, and CMD0 during programming may destroy data: none are sent, and never CMD0 while the card is programming | F.010209-14, -15 | RAM 0 · code: an allow-list check per command · cycles ≈ 2 per command · battery 0 | undefined blocks, lock-ups, destroyed data | SETTLED (forced by F.010209-14, -15) · the choice: C6.01.03 command allow-list; C6.01.05 recovery from uncertain state |
| R.A10209-1 | The controller keeps old data below the block interface: no secure deletion; own files cleared before reuse | F.010209-12 | RAM 0 · code 0 · cycles: one clearing write per reuse · battery: that write | false promise; stale data in our files | SETTLED (forced by F.010209-12 [S]) · the choice: C11.01.08; C6.09.04 no secure deletion |
| R.A10209-2 | Merge cost and torn-merge reach depend on whether a group's writes are sequential and alone in it (switch merges) and on log association: ring geometry and copy placement must be derived from the controller model, and group-separation redundancy claimed only under block association | § 3.5 | RAM 0 · code 0 · cycles 0 · flash: one aligned erase group per hot store (128 KiB internal) · battery: the gain (fewer merges) | WA and pauses of full merges; both mirror copies in one torn merge (FAST) | WORKING ([D] on the log-block model; association and program unit [U], T.01.219-D) · the choice: C6.06.01 settings; C6.03.03 area layout; C6.05.02 ring proof |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010209-1 | A write that read back right disappears after a cut (map in controller RAM) | no check value can tell: only a sequence in a newer record or its absence; structures valid under SM | T.01.222-W |
| E.010209-2 | A later write kept, an earlier one lost | "header last" is not enough: invalidate header and copy first; the first stage re-checks every blob | — |
| E.010209-3 | Read returns another LBA's data | place field inside the record; the write guard refuses out-of-area writes (our bugs) | — |
| E.010209-4 | Fake-capacity card | our self-identifying blocks read back with a wrong LBA → stop writing to that card, warn | — |
| E.010209-5 | Card busy 500 ms-3 s on a write | slow, not failed | — |
| E.010209-6 | A card that tidies up inside the next read after a write | count such reads as write pauses in pacing | — |
| E.010209-7 | A card that never ends a cache flush | never turn the cache on (SD 2.0 path) | — |
| E.A10209-1 | Two mirror copies written back to back to a controller with a shared log | both may sit in one open log block and fall to one torn full merge | T.01.219-D |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010209-1 | Whole-image ring commits of ≤ 2 sectors, as few as possible (at most one per 2 s while values change, ~1 per minute in playback) | battery: at WA ≈ 8.7 each avoided 1 KiB commit saves ≈ 9 KiB of NAND programming and ≈ 0.8 mJ, plus 1/19 of a 95 ms merge (≈ 0.7-0.8 mJ) | RAM: the image in RAM (store-sized) · code 0 · cycles 0 · battery: the gain | C6.06.01 settings | WORKING [D] |
| O.010209-2 | Route background writes to the host not feeding sound | time: settings / log / theme writes at any time while playing from the card, with no pacing | RAM 0 · code 0 · cycles 0 · battery 0 | C6.01.07 stall budget and pacing | WORKING [D] (two hosts independent) |
| O.010209-3 | Let the card sleep between bursts (low-power clock, CLKENA bit 16) | battery: mA-scale [U] | RAM 0 · code: one register bit · cycles 0 · battery: the gain, if busy still releases (a busy card needs a clock edge to release DAT0) | C6.01.07; A3.05.04 sleep and energy | WORKING [U] |
| O.A10209-1 | A hot ring that fills one aligned erase group alone, slots = program unit, written in ascending order | battery and wear: merges become switch merges (WA → S_p / s ≈ 2 instead of ≈ 8.7; ≈ 2 ms erase per pass instead of 95 ms per ~19 commits); torn-merge exposure ≈ 2.6 × 10⁻⁷ instead of ≈ 8 × 10⁻⁵ | RAM 0 · code 0 · cycles: a 128 KiB read at open (≈ 6.6 ms at 19.8 MB/s) instead of 32 KiB (1.7 ms) · flash: a whole 128 KiB group per hot store | C6.06.01 settings; C6.03.03 area layout | WORKING [D on the model] (T.01.219-D extension) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010209-1 | data not being written | a merge / garbage collection / levelling move or the map itself torn by a cut; under a shared log, several logical groups at once | our CRCs (own data) | copies in other groups (block association) or on the other device; FW2 | few, short writes; R.010208-1; R.A10209-2 |
| C.010209-2 | a whole card | map loss (FAST '13: a third of an SSD after 8 cuts) | mount failure | none | keep writes few and short |
| C.010209-3 | a "committed" record | durability window: busy released, then the map lost | sequence numbers only | older record | R.010209-2 |
| C.010209-4 | a misdirected / aliased write | controller bug, fake card | self-identifying blocks | stop writing to the card | R.010209-3 |

## 8. Protection and security

The translation layer is firmware inside another chip: it cannot be audited, updated or trusted (C11.02.03). A vendor command (CMD56) could reflash
or reformat the controller [U]; the weakest path is any code that can send it, and the command allow-list keeps MUNIX from sending it (C6.01.03).
The controller keeps old data below the block interface: no secure deletion (R.A10209-1), and a forensic reader of the chip can recover deleted
pages (**persistence:** until garbage collection, unbounded). A hostile writer can exploit WA (full merges, many groups) to wear the chip faster
(A1.02.07 § 3.4).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| The durability window: can a write that read back right disappear after a cut? | T.01.222-W — test image: commit a slot, read it back, wait τ (0, 1, 10, 100, 1,000 ms), cut by the method T.01.223-B validates; 20 runs per τ; at the next boot check whether that commit is the newest | never lost for any τ ≥ 0 (SD 2.0 has no cache) | lost for small τ → settle time (R.010209-2) = 2 × the smallest safe τ | R.010209-2; A1.09.09 durability point D |
| Internal merge structure (L, page size) and log association | T.01.219-D (described in A1.02.08), extended with: merge pauses per 1,000 commits for a 32 KiB ring vs a 128 KiB aligned ring; commits alternating between two groups (flash-write steps need the go-ahead for a write test) | 128 KiB aligned ring: pauses ≪ 32 KiB ring (switch merges); alternating groups: no more pauses than one group (block association) | no difference (no switch merges); alternating groups pause on nearly every write (log thrashing) or pauses span both groups (shared log) | § 3.2 WA; § 3.5; R.A10209-2 |

## 10. Cross-links

- **Up:**
  - [A1.02.06 NAND cells: charge storage, program and erase](06-nand-cells.md) — why updates go out of place.
  - [A1.02.08 NAND pages, erase blocks, erase groups and allocation units](08-nand-pages-blocks.md) — pages, erase groups, AUs and the damage radius.
- **Down:**
  - C6.07.01 Lifetime math: write amplification, erases per block, years per store — bytes × WA per store.
  - C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move — the subset model the stores are proved against.
  - C6.01.02 The torn-write model and the damage radius — in-flight sectors and collateral loss at the block layer.
  - C6.01.04 Every storage wait is bounded, and waits sleep — software limits on every card wait.
  - C6.04.04 Records that say what, where, when and for whom they are — sequence and place inside each record.
  - C6.05.06 When an old copy may be destroyed — when an old copy may go.
  - C6.06.01 The settings store: the kernel's small whole-image store and its instances — the ring geometry chosen from § 3.5.
  - C6.08.01 Corruption modes at the host interface: the catalogue — what the host interface can return, as catalogue entries.
  - C11.01.08 Covert channels between apps; data after power-off (remanence) — no secure deletion.
- **Sideways:**
  - [A1.02.07 NAND wear, retention and read disturb](07-nand-wear-retention-disturb.md) — wear from bytes × WA.
  - [A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight](10-torn-write-physics.md) — collateral loss when a merge is cut.
  - [A1.09.09 Crash consistency: persistence models and atomicity by copies and logs](../09-mathematics/09-crash-consistency.md) — prefix vs subset models and the durability point.

## 11. Sources

- SD Physical Layer Simplified Specification 3.01 §§ 4.3, 4.3.3, 4.3.4, 4.6.2 (not held: [S SD301]).
- Titan Micro TM3FxxxUXX SD NAND datasheet V1.5 § 2 p. 1, §§ 8.2-8.4 p. 9.
- Linux mmc commit 3bdc9ba892d6, `quirks.h`, `sd.c`; LWN 428584.
- Zheng et al., FAST '13; Bairavasundaram et al., FAST '08; Wei et al., FAST 2011; Cai et al. 2017; Kim et al., IEEE TCE 48(2) 2002 (BAST);
  Lee et al., ACM TECS 6(3) 2007 (FAST).
- munix@8e4d7b4: services/favs/favs.c, services/library/index/idxfile.c.
- Device records: REC:M6a, REC:M12b (2026-12-23), REC:T25 (2026-12-27), REC:T33.
