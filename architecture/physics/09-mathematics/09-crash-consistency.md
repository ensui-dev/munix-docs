# A1.09.09 Crash consistency: persistence models and atomicity by copies and logs

> A1.09.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** When power can vanish at any instant and the flash controller may keep, lose or reorder recent writes, how must a persistent structure
be built so that reading it after a cut never yields an invented state, and never one older than what was surely durable?

**Answer.** State the persistence model: in the **prefix model** (PM) a cut loses a suffix of the writes; in the **subset model** (SM) any subset newer
than the last durability point D may revert. D is unknown for our parts, so structures are built for **SM within the power session**. Each pattern is
proved against SM: a **whole-image ring** with growing sequences; **base + log** with sequence binding; **two copies, header last** with per-block
CRCs; FAT updates in the order **data → FAT1 → FAT2 → entry** with FAT2 as pre-image and an **intent log** for shared sectors; **composition** by
dependent records naming what they depend on. An old copy may be destroyed only when the newest surviving state is durable: true by construction
for rings and copies, **false for an updater without D**.
**Status:** WORKING (proofs [D] with a 2⁻³² residual; D itself [U], T.01.222-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010909-1 | Each in-flight sector after a cut: new, old, unreadable or garbage; collateral loss outside the target with unknown probability; durability at busy release, CMD13 `tran`, no error bit | [S SD301] + [D] | A1.02.10 § 3.1 |
| F.010909-2 | SSDs show "unserializable writes" (a later write kept, an earlier lost) and loss of acknowledged writes with volatile caches | [V] (SSDs) | Zheng et al., FAST '13 |
| F.010909-3 | A torn or garbage record passes a CRC-32 with probability 2⁻³² | [D] | A1.09.04 § 3.1 |
| F.010909-4 | munix@8e4d7b4 settings store: N slots (N set by the caller); each commit writes the whole image with a new sequence into a slot other than the one holding the newest valid image ("good"); open takes the valid slot with the largest sequence; a commit tries at most three slots and advances the sequence by the tries used if all fail; an unreadable slot at open makes the sequence jump by 4 × N; sequences ≤ 0 as int32 are invalid; a newer-format slot makes the store read-only; "no slot readable" refuses writes | [V] | munix@8e4d7b4:services/cfgstore/cfgstore.c:53, :96-122, :224-255; services/cfgstore/include/munix/cfgstore.h:30 |
| F.010909-5 | In the v1 layout the 32 settings slots span 32 KiB and share one 128 KiB erase group (**MUNIX, not fixed**) | [M] + [S] | CSD (REC:M6a); our area layout notes at the v1 snapshot |
| F.010909-6 | munix@8e4d7b4 favourites (two halves): header {magic, version, seq, count, rec_crc, order, log_bad, crc}, record sectors, log sectors per half; a change writes one log entry {magic, seq = the half's seq, place, record, crc} and reads it back; a full log triggers a move into the other half: (1) clear the other header, (2) records, (3) zero and read back the log sectors, (4) header with seq = 1 + max of every sequence seen (unreadable sectors add 64); open: highest valid header, then its log entries whose seq matches, in place order | [V] + [S] | munix@8e4d7b4:services/favs/favs.c:11, :15-16, :75-77, :162; our library specification (move order) |
| F.010909-7 | In the v1 layout both favourites halves share 128 KiB erase group 1 (**MUNIX, not fixed**) | [S] | our area layout notes at the v1 snapshot |
| F.010909-8 | munix@8e4d7b4 library index: two copies; header {magic, version, seq, copy, used, table_crc, …, crc} and a table of CRC-32 per 8-sector block; a header is valid only with its CRC over 508 bytes, a matching copy, a nonzero sequence and bounded `used`; the highest valid sequence counts; a block failing its CRC later invalidates the copy and starts a rebuild; the index is a cache [V]. Update order (other copy's blocks, read back, table, then header) [S] | [V] + [S] | munix@8e4d7b4:services/library/index/idxfile.c:9, :21-25; our library specification |
| F.010909-9 | The loader accepts a slot iff magic and header == copy at header.size | [S] | analysis of the stock loader (in prose) |
| F.010909-10 | exFAT: create = VolumeDirty on, FAT, bitmap, entry, VolumeDirty back; delete = VolumeDirty on, entry, FAT, bitmap, VolumeDirty back; entry sets carry SetChecksum; FAT32 has no official order; FatFs names cross-links as the real danger | [S] | Microsoft exFAT file system specification; FatFs application notes (elm-chan) |
| F.010909-11 | Emulation: 78 cuts at 13 points of a create/write/delete loop, both formats: music files whole every time, worst result unused clusters or a wrong free count on FAT32; 6 cuts on the card: no damage seen | [E] + [M] | ap30emu; REC:T25 2026-12-27, one unit |
| F.010909-12 | A 2-sector internal commit ~5 ms average, 95 ms worst | [M] | REC:M12b 2026-12-23, one unit |
| F.010909-13 | Cross-store facts: a theme copy counts only while its name equals the theme setting; a resume source counts only when its song is the resume point's | [S] | our storage and library specifications |

## 3. Derivation

### 3.1 The model

**Writes.** A power session issues writes w_1 … w_m, each a set of sectors with new contents. After a cut, each sector of each write is `new`, `old`,
`unreadable` or `garbage` (F.010909-1).
* **PM, prefix model:** there is j such that every sector of w_1 … w_(j−1) is new, w_(j+1) … w_m are all old, w_j any mix (a controller that persists in
  order).
* **SM, subset model:** any combination for writes newer than the last durability point D; writes older than D are new, except collateral damage, which
  is outside both models and handled by redundancy (F.010909-2 is why PM cannot be assumed).
**D** = the newest write known to survive any cut; unknown for our parts → **SM within the current power session**: every write since boot may revert.
**Reader** = a function from bytes on flash to a state. A structure is **SM-safe** if, for every SM outcome, the reader returns a state the structure was
in at some commit (no invented state) or a documented "lost changes only" state, and never a state older than the one at D. A passing CRC is treated as
"written whole", with 2⁻³² carried as the residual (F.010909-3). **Condition:** the reader is total and deterministic for any bytes (§ 3.2 note; § 8).

### 3.2 Whole-image ring with sequence numbers (settings)

**Claim 1 (SM-safe, no invented state).** Under SM open returns the image of some commit.
*Proof.* A valid slot passed magic, length, CRC and entry checks, so (up to 2⁻³²) its bytes were written together by one commit; open returns one valid
slot's image. ∎
**Claim 2 (never older than D).** If commit c is older than D, open returns c or a newer commit.
*Proof.* c's slot was written before D, so it is new. Later commits never target the slot holding the newest valid image at their time (invariant I,
F.010909-4); a commit targeting c's slot happens only after a newer valid image exists elsewhere, which (if older than D) is itself durable. By induction
the maximum valid sequence on flash never drops below seq(c) through writes older than D; writes newer than D only add candidates or remove their own. ∎
**Claim 3 (ordering survives failed commits and unreadable slots).** Every slot open did not see has a sequence < the next sequence used.
*Sketch.* A commit issues at most three sequences and advances by the tries used if all fail; an unreadable slot may hold any earlier sequence; open jumps by
4 × N, which exceeds any sequence a ring slot could hold unless more than N consecutive failed tries happened since its last readable state. ∎ (Breaks if
one session issues > N failing tries and the store is reopened with all N slots unreadable save one: open refuses first.)
**Torn-commit form and its break.** After a cut open returns the last completed commit or the commit in flight, under A1 (durability as F.010909-1),
A2 (in-flight sectors as F.010909-1), **A3' no collateral loss to the slot holding the highest valid sequence**, the 2⁻³² residual and strictly increasing
sequences. Proof: invariant I (the slot s* with the highest valid sequence is never a write target); a commit writes only slot k ≠ s*; after the cut k is
invalid (ignored) or complete with seq(s*) + 1; all other slots are unchanged, so the maximum is ≥ seq(s*); unreadable slots are skipped with a sequence
jump. ∎ **Breaks if A3' fails:** with all slots in one erase group (F.010909-5; **MUNIX, not fixed**) a torn merge can take the whole ring. A second ring in another group closes
it (C-10: mirrored, every commit to both), **but only under block-associative logs**: under a shared log the two rings' back-to-back writes can sit in one
open log block and fall to one torn merge (A1.02.09 § 3.5).
**Liveness.** Sequences must stay below 2³¹ (int32): 2³¹ commits at one per 2 s = 136 years of continuous writing [D] (an unsigned 2³² counter at 1/min
would last 8,000 years).
**Reader requirements the proof needs [D].** (1) A lookup must be deterministic on any image, including one holding a key twice (a bug or a hand-made
slot): if a set deletes one occurrence and a get returns another, a setting silently reverts. (2) A sequence near the ceiling (written by a bug or by
hand) must be renumbered before the next commit would be invalid, or the store freezes. (3) A newer-format slot must keep an older firmware read-only
(the right default) with an explicit reset action for a user who stays on the older version. The audit of the stores against (1)-(3) is C6.05.02.
**Ring vs two slots [D].** N = 32 tolerates up to 31 bad slots before the store stops, at the price of a 32 KiB read at open (1.7 ms). It does **not**
lower wear: wear is bytes programmed × WA in the same erase group for both layouts (A1.02.07 § 3.2); the geometry that lowers WA is one aligned group
written sequentially (A1.02.09 § 3.5).

### 3.3 Base + log with sequence binding (favourites)

**Claim 4 (no invented base list).** The base list open returns is the record set of some completed move or the initial empty list.
*Proof.* A header is valid only if its own CRC passes, and records count only if rec_crc over them matches. Under SM a header from a move whose records partly
reverted fails rec_crc; a header that reverted while records persisted leaves the previous header, whose rec_crc then fails over the new records, so that
half is invalid and the other half (untouched by the move) is chosen. ∎
**Claim 5 (log entries never apply to the wrong base).** An entry applies only to the header whose sequence it carries, at the place it names.
*Proof.* Reading the log requires seq == the chosen header's seq and place == i (F.010909-6). Sequences are unique across halves: step (4) takes 1 + the
maximum over every valid header **and log entry** seen, unreadable sectors add 64; old entries left by a reverted step (3) carry an older sequence and cannot
match. ∎
**Guarantees [D].** Under PM: the list after the last persisted change, exactly. Under SM: every change applied or lost **as a unit**, independently
("lost changes only"; e.g. from {}, add X, add Y with only "add X" lost gives {Y}, a list that never existed (the states were {}, {X}, {X, Y}), but no record damaged and no change
half-applied). Never older than D except by collateral damage to the chosen half (then the other half gives the state before its last move, ≤ one log of
changes old). **Conditions:** headers carry no half identity (harmless: a misdirected header fails rec_crc unless both halves hold the same records); with
both halves in one erase group (F.010909-7; **MUNIX, not fixed**) collateral loss of that group damages both → the halves must lie in different groups (and not share a log).

### 3.4 Two copies, header last, block CRC table (library index) and firmware slots

**Claim 6.** Under SM every block the reader uses was written by the update whose header it reads, or the reader finds out and rebuilds.
*Proof.* The header's CRC covers table_crc; table_crc covers every block's CRC; each block's CRC covers its 8 sectors; a block that reverted or tore fails its
CRC with probability 1 − 2⁻³² when read. ∎ The index is a cache: the detected case costs a rebuild, never data. CRCs are forgeable, so the reader must be
total for any bytes (counts bound by part sizes, places recomputed: a parser property).
**Firmware slots differ essentially:** the loader (the reader of firmware slots) checks only the header pair (F.010909-9), so under SM **a valid header over a
partly old body boots**. Defences: invalidate header **and** copy first, write the copy just before the header, and let the first stage check its own bytes
and every blob (B7.00.03, B3.01.04).

### 3.5 File-system updates: invariants and orders

**Volume invariants.** I1 no cluster belongs to two chains (no cross-link); I2 every cluster reachable from an entry is allocated; I3 every allocated cluster
is reachable (no leak). I1, I2 are safety (violations destroy data later); I3 is space.
**Claim.** Create as data → FAT → entry and delete in the mirror order keep I1 and I2 after a cut at any point, **for writes that touch only the operation's
own records**.
*Proof [D].* Writing data into free clusters touches no invariant; marking the chain turns free into allocated-unreachable (I3 broken, I1/I2 kept); the entry
makes them reachable (I3 restored). Delete: remove the entry (unreachable, I3 broken), free the chain (I3 restored). Every prefix keeps I1 and I2. ∎ This is
the FatFs and Microsoft order (F.010909-10); evidence F.010909-11.
**The gap: shared sectors.** The restriction fails when a sector holds others' records: a torn FAT32 sector garbles 127 other entries, a torn directory sector
15 other entries, a torn bitmap sector 4,095 other bits → I1/I2 of **other** files can break.
**Closing the gap, per sector kind [D].** FAT32 FAT sectors: allocate where the FAT sector holds no foreign chain; else FAT1, read back, then FAT2: **until
FAT2 is written it is FAT1's pre-image**, so a torn FAT1 sector is restored from FAT2 (mount after an unclean stop compares FAT1/FAT2 only for the sector
the intent log names). exFAT entry sets: SetChecksum detects a torn set (the neighbour's too, but its content is lost) → pre-image.
**Intent log** (in MUNIX's internal area): record {magic, seq, device id (CID serial + volume serial), target LBA, CRC(old), CRC(new), old 512 B} = 2
sectors. Protocol: (1) write the record, (2) write the target, (3) the next record supersedes it. Recovery: target reads new or old → done; unreadable or
structurally invalid (bad exFAT checksum, impossible FAT entries) and the volume serial matches → write the pre-image back; valid but different → leave it
(another computer wrote it). **Correctness:** one writer per volume ⇒ at most one record pending; log and target are on different devices or in different
erase groups, so one collateral event cannot take both [D]. Cost: one 2-sector internal write (~5 ms average, 95 ms worst, F.010909-12; ≈ 0.8 mJ) per shared
metadata sector; nothing for sectors the operation owns alone. Setting VolumeDirty would add two writes to the card's most precious sector per change; the
worst result of a cut without it is space marked used.

### 3.6 Composition across stores

**Rule.** The dependent record carries an identity of what it depends on and is ignored when they disagree; then any interleaving of independent commits is
safe.
*Proof sketch [D].* Each store is individually safe (§§ 3.2-3.4). A cross-store reader sees (a, b), each some committed state of its store. If b's stored
identity of a differs from a, b is ignored: the composite is (a, default), a state reached when b was never written. If it matches, (a, b) were consistent
when b was written and a has not changed identity since. ∎ Instances: F.010909-13; an update journal names the image (size + CRC of its manifest) each phase
refers to.

### 3.7 When may an old copy be destroyed?

**Statement.** Destroying an old copy is safe iff the newest state that survives the destruction is durable.
**Application [D].** Ring, favourites, index: the overwritten copy is never the newest valid one (invariant I; the move targets the other half; the update
targets the other copy): losing it loses history, not state; safe without knowing D. **An updater is unsafe without D.** Invalidating FW1 leaves FW2 as the
only bootable slot; if FW2's newest writes (its header) revert afterwards, both slots are invalid. So FW2 must be durable first: until D is measured, wait
≥ 1 s after FW2's verify, perform at least one unrelated write (the journal record) before touching FW1, and re-read FW2's header immediately before the
invalidation [U basis for 1 s; the order costs nothing].

### 3.8 Guarantees, store by store

| Store | torn write | lost / reordered writes | collateral loss of one erase group | hostile bytes |
|---|---|---|---|---|
| settings ring | loses the commit in flight | an older commit, never invented | one group: the whole ring; with a mirrored second ring in another group: none (block association) | total parser; deterministic on duplicate keys |
| theme copy | file CRC fails → default theme | old or new file, checked by its CRCs and name | lost → default theme | the theme parser's totality |
| favourites | one change lost | each change applied or lost as a unit | halves in one group: both; halves apart: the state before the last move | total; count bounded |
| internal index | rebuild | rebuild on a bad block | rebuild | totality (every count and walk bounded) |
| card index | rebuild | rebuild | rebuild | totality; the card is hostile by default |
| firmware slots | slot invalid, other slot boots | **valid header over old body possible**: first-stage checks (B3.01.04) | other slot | out of scope here (C11.02.01 Images and updaters: stock auto-installs any HIFIYFnn.IMG; MUNIX updater rules) |
| user volume (FAT) | ≤ one step's clusters unowned | § 3.5 | intent log | hostile-volume rules |

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010909-1 | With D unknown, every multi-write structure must be valid when any subset of its writes since boot is lost or reverted; dependent records carry the sequence or identity of what they depend on | § 3.1, § 3.6 | RAM ≈ 8 B per dependent record · code: an identity compare at open · cycles negligible · battery 0 | invented or stale state after a cut | SETTLED (forced by F.010909-1, -2) · the choice: C6.05.01 persistence model; C6.05.05 composition |
| R.010909-2 | A torn write can destroy only the slot it targets: writers must never target the slot/copy/half holding the newest valid state, and sequences must only grow and jump over unreadable slots | § 3.2, § 3.3 | RAM 0 · code: slot choice and jump at open · cycles negligible · battery 0 | the newest state overwritten by a torn write | SETTLED (forced by F.010909-1) · the choice: C6.05.02 settings ring proof; C6.05.03 base + log proof |
| R.010909-3 | An old copy may be destroyed only after the surviving newest state is durable; until D is measured that means a settle time, an unrelated write and a re-read | § 3.7 | RAM 0 · code: the wait, write and re-read · cycles: one re-read · battery ≈ 1 s extra awake per install (≈ 0.1 J) [D] | both firmware slots invalid | WORKING ([U] basis, T.01.222-W) · the choice: C6.05.06 destroying old copies; C6.10.01 MUNIX-to-MUNIX install |
| R.010909-4 | Create as data → FAT → entry and delete in reverse keep I1/I2 only for sectors the operation owns alone; shared metadata sectors need a pre-image (FAT2 until written, or an intent log on another device or erase group) | § 3.5 | RAM 512 B (pre-image) · code: the intent log · cycles: one read-back per FAT sector · battery ≈ 0.8 mJ per shared metadata sector | cross-links in other files after a cut | SETTLED (forced by F.010909-1 with the § 3.5 proof) · the choice: C6.02.01 FAT32 order proof; C6.02.02 exFAT order proof; C6.02.03 intent log |
| R.010909-5 | A torn merge takes a whole erase group (or, under a shared log, the groups in one log block): copies and rings that must survive each other lie in different erase groups, and their independence is claimed only under the controller's association | § 3.2 (break of A3'); A1.02.09 § 3.5 | RAM 0 · code 0 · cycles: a second ring's write per commit · battery ≈ 0.8 mJ per mirrored commit · flash: one more 128 KiB group | a torn merge takes the whole ring | SETTLED (forced by A1.02.08 F.010208-3) · the choice: C6.06.01 settings (C-10: mirrored second ring) |
| R.010909-6 | The proofs hold only for readers that are total and deterministic on any bytes: duplicate keys resolved by one fixed rule, a sequence ceiling renumbered before it is reached, newer formats kept read-only | § 3.2 reader requirements | RAM 0 · code: a duplicate check at open (≤ 250² compares once) and a renumber path (~20 lines [D]) · cycles ≤ 62,500 compares once per open · battery 0 | silent setting revert; frozen store | WORKING · the audit and fixes: C6.05.02 settings ring proof; R4.02.01 findings register |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010909-1 | An image holds a key twice (bug or hand-made slot) | one fixed rule: refuse at open, or every operation acts on every copy | T.01.920-H |
| E.010909-2 | A sequence near 2³¹ | renumber via a fresh slot | — |
| E.010909-3 | A newer firmware's slot after a downgrade | read-only; an explicit reset action with a warning | — |
| E.010909-4 | Collateral loss of the settings ring's erase group | second ring (mirror) in another group | T.01.224-W |
| E.010909-5 | A log entry from a reverted move step | older sequence: never matches | T.01.921-E |
| E.010909-6 | Valid firmware header over a partly old body | the first stage checks its own bytes and each blob | — |
| E.010909-7 | Torn FAT sector shared with other files' chains | FAT2 pre-image / intent-log replay when the volume serial matches | — |
| E.010909-8 | Target sector valid but different at recovery | leave it (another computer wrote it) | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010909-1 | Ring of N = 32 instead of A/B | robustness: tolerates 31 bad slots (no wear gain: § 3.2) | RAM 0 · code 0 · cycles: a 32 KiB read at open (1.7 ms) + CRC (≈ 2.5 ms at 144 MHz) · battery: that read | C6.06.01 settings; C6.05.02 | WORKING [D] |
| O.010909-2 | FAT2 as pre-image | battery: no intent-log write (≈ 0.8 mJ, 5-95 ms) for most FAT32 FAT writes | RAM 0 · code: read-back order · cycles: one read-back per FAT sector · battery: the gain | C6.02.01 FAT32 order proof | WORKING [D] |
| O.010909-3 | Allocate in FAT sectors without foreign chains | battery and integrity: the shared-sector gap and its intent-log write avoided for most creates | RAM 0 · code: allocation policy · cycles: a free-sector search · battery: the gain | C6.02.01 | WORKING [D] |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010909-1 | a store's newest state | a write that reverted after a cut (durability window) | sequence comparison (only) | older commit | R.010909-1, -3 |
| C.010909-2 | a store whose copies share an erase group (or a log block) | collateral loss during a merge | CRC failures in both | none | R.010909-5 |
| C.010909-3 | a setting silently reverting | a non-deterministic lookup on a duplicate key | none | — | R.010909-6 |
| C.010909-4 | other files on a FAT volume | torn shared metadata sector | FAT1 ≠ FAT2; exFAT checksum; intent log CRCs | pre-image | R.010909-4 |

## 8. Protection and security

The proofs cover accidents (cuts, reverts, collateral). Against hostile bytes (a computer over USB, a card from elsewhere, a slot written in loader mode)
the guarantee is **totality**: every reader bounds every count and walk and recomputes places, so forged but CRC-valid records cause at most a rebuild or a
read-only mode (C6.06.07, C11.03.05). The weakest path is any writer of the medium, which can forge CRC-valid records (A1.09.04 § 3.7). Writes from MUNIX are
confined to its own area by the write guard; one writer per volume at block level. **Persistence:** a forged record persists until overwritten; totality
keeps it from doing more than a rebuild.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| The settings duplicate-key case | T.01.920-H — host test: an image with one key twice; `cfg_set(key, new)`; `cfg_get(key)` | the new value (every copy replaced), or the image refused at open | the old duplicate value returned | R.010909-6 |
| Are the stores SM-safe on the real code? | T.01.921-E — in ap30emu, after each store operation revert a random subset of the writes since boot (and tear the last), reopen, compare with the set of committed states; 10⁴ trials per store incl. the intent log's recovery | every reopen returns a committed state (or "lost changes only" for favourites), never older than the last forced-durable write | any invented or older state → the proof's model of the code is wrong | R.010909-1 |
| The durability window D | T.01.222-W (described in A1.02.09) | never lost for any τ | lost for small τ | R.010909-3 |

## 10. Cross-links

- **Up:**
  - [A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight](../02-memory-physics/10-torn-write-physics.md) — what a cut leaves in flight: old, new, unreadable, garbage, collateral.
  - [A1.02.09 Flash translation layers: mapping, merges, write amplification](../02-memory-physics/09-ftl-theory.md) — why durability and order are hidden, and what merge association does to copies.
  - [A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](04-error-detection-codes.md) — the 2⁻³² residual and why a CRC cannot order or place records.
  - [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](07-concurrency-theory.md) — the same prefix/subset reasoning for rings in RAM between cores.
- **Down:**
  - C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move — SM as the kernel's storage contract.
  - C6.05.02 Proof: the settings-store ring never goes back past the last durable commit (within a stated loss bound) — Claims 1-3 applied to today's store, with its audit.
  - C6.05.03 Proof: a base image in two halves plus a bound change log — Claims 4-5 applied to favourites.
  - C6.05.04 Proofs: two copies with the header last, and the firmware slots under a loader that checks only the header — Claim 6 and the firmware-slot gap.
  - C6.05.05 Composition: facts that span two stores — dependent records across stores.
  - C6.05.06 When an old copy may be destroyed — the durability condition before invalidating a copy.
  - C6.02.01 FAT32: the update order and its proof — data → FAT1 → FAT2 → entry with FAT2 as pre-image.
  - C6.02.02 exFAT: the update order, checksums and the bitmap — the exFAT order and SetChecksum.
  - C6.02.03 The pre-image intent log for shared metadata sectors, and who else wrote the volume — pre-images for shared metadata sectors.
  - C6.06.01 The settings store: the kernel's small whole-image store and its instances — ring geometry and the mirrored second ring.
  - [B7.00.03 Slot write order](../../startup/09-images-slots-recovery/03-slot-write-order.md) — invalidate first, header last, so one slot stays bootable.
  - R1.01.10 C-10 The settings' second ring: alternated or mirrored — mirrored over alternated: downgrade-safe.
- **Sideways:**
  - [A1.02.08 NAND pages, erase blocks, erase groups and allocation units](../02-memory-physics/08-nand-pages-blocks.md) — erase groups decide where copies may live.

## 11. Sources

- Zheng et al., FAST '13; Microsoft exFAT file system specification; FatFs application notes (elm-chan).
- munix@8e4d7b4: services/cfgstore/cfgstore.c, services/cfgstore/include/munix/cfgstore.h, services/favs/favs.c, services/library/index/idxfile.c.
- ap30emu (public emulator). Device records: REC:M6a (2026-11-30), REC:M12b (2026-12-23), REC:T25 (2026-12-27).
