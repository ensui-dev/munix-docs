# A3.06.03 microSD cards: cards from other players

> A3.06.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What does a card that lives in another player (typically an Android-based DAP) look like, and what does its hardware force on
any firmware that touches it?
**Answer.** Such a card arrives with its own exFAT layout (allocation units chosen by the other device or a computer; the measured card had
256 KiB clusters), other players' folders and databases, computer litter, and sometimes the "not cleanly removed" mark. File systems carry no
owner per sector: a torn write of a shared directory, FAT or bitmap sector can damage another file's entries, and on a TLC / QLC card a cut
during any write can disturb neighbouring data. So a card can go back unharmed only if writes stay inside the firmware's own folder and files,
nothing foreign is repaired or rewritten, and card writes are rare, large and off while music plays from that card unless allowed. The
rule itself is the decided one for cards from other players (decided 2026-12-28); its mechanics are C6.02.06's.
**Status:** SETTLED (decided 2026-12-28) for the rule; the hardware facts are SETTLED or WORKING row by row.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030603-1 | The rule in force for cards from other players: a card from another DAP (for example an Android-based one) must work as it is and go back unharmed; writes only into the hidden folder | [S decided rule, 2026-12-28] | `NOTES:research` |
| F.030603-2 | Example: the measured SDXC card, exFAT with 256 KiB clusters, carrying its owner's files from another player, arrived marked as not cleanly removed | [M REC:T25 2026-12-28 R1] | `REC:T25` |
| F.030603-3 | Cards from Android DAPs arrive with their own exFAT layout and, sometimes, VolumeDirty set | [S; M REC:T25 2026-12-28 R1 (one such card)] | `NOTES:research` · `REC:T25` |
| F.030603-4 | exFAT order when creating: VolumeDirty on, FAT, bitmap, entry, VolumeDirty back; when deleting: VolumeDirty on, entry, FAT, bitmap, back. MUNIX's writer keeps the data order but never sets VolumeDirty (it never writes the boot sector) | [V Microsoft exFAT specification § 8.1; V munix@8e4d7b4:services/storage/fsw.c ("never the boot sector")] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.030603-5 | Accepted consequence: a cut can leave clusters marked used in the bitmap with no entry: a bounded leak, never a cross-link | [D from F.030603-4] | `NOTES:research` |
| F.030603-6 | Reading is liberal: a foreign exFAT entry set with a wrong 16-bit checksum is tolerated (the file may still play); before a directory sector is modified, every entry set in it must pass its checksum and every FAT32 long-name chain its short-name checksum, else the writer writes elsewhere (a new directory cluster) or not at all | [D] | `NOTES:research` |
| F.030603-7 | A card's library index is one file per card in the hidden folder, created once at full size, contiguous, overwritten in place; `NEW.TMP` for creation; never written on a volume a computer did not eject unless the volume is found safe; two copies; a CRC per 8 sectors; counts bound to part sizes | [S library notes; V munix@8e4d7b4:services/library/index/libfile.c, include/munix/idxfile.h] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.030603-8 | Two players with different firmware versions on one card: each rebuilds and overwrites the other's index on every swap unless the file name carries the version (IDX6.BIN, IDX7.BIN) | [D] | `NOTES:research` |
| F.030603-9 | A `dd` clone, or two cards with the same serial and size, share an internal-volume index named after serial + size: correct but thrashing; adding volume label + volume serial separates them | [D] | `NOTES:research` |
| F.030603-10 | Cuts while the index file is created: ≤ 128 clusters (FAT32) or ≤ 1 MiB (exFAT) leak per cut; 140 cuts used 5 MB and no 8 MiB gap remained; the library says "repair on a computer" and never repairs on the device | [S library notes (host-model cut series)] | `NOTES:research` |
| F.030603-11 | TLC / QLC cards: a cut during an index write can disturb the owner's files on the same word line; card writes beside music only with the option `card_beside_music`, off until a device run shows a card's pauses make no gaps | [S FAST'13 § 2; V munix@8e4d7b4:services/appsrv/library_task/component.toml] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.030603-12 | The "removed while writing" volume check runs only for cards the firmware may have torn (a write-open record exists for that identity) | [D] | `NOTES:research` |
| F.A30603-1 | On the measured card the look before the first write took 20 ms; then 2 MiB were created in 63 ms, overwritten in 4 KiB pieces in 824 ms, deleted in 4.9 ms, a folder made in 129 ms; the volume list stayed identical in 57,000 lists of the top folder (DIFFERENT 0, WRONG SECTORS 0) | [M REC:T25 2026-12-28 R1] | `REC:T25` |

## 3. Derivation
**3.1 Why "only the own folder" is enough and necessary.** A file-system change outside the hidden folder touches structures the other
player indexes (its database, playlists by path, cluster chains) [D]. FAT / exFAT carry no per-file owner, so any write to a shared directory
or FAT sector risks another file's entries under the torn-write model (a 512 B directory sector holds 16 entries; a FAT32 sector 128 chain
links; an exFAT bitmap sector 4,096 clusters) [D]. Writing only inside the hidden folder confines the damage radius to the firmware's own
clusters **except** for the shared structures it cannot avoid: the FAT / bitmap sectors that describe its clusters and the parent directory
entry of the hidden folder. Hence the liberal-read / conservative-write rule (F.030603-6) and fresh sectors where possible [D].

**3.2 Why never set VolumeDirty.** Setting it adds two writes of the card's most precious sector (the boot sector) per change; the only benefit
is telling a computer to check the card, but the worst result of ordered writes is leaked clusters, which a check would fix anyway. So leaving
it is the smaller risk for someone else's card [D].

**3.3 Large clusters shrink the exposure.** With 256 KiB clusters one cluster is 512 sectors, a whole 8 MiB index is 32 clusters, and the bitmap
holds one bit per cluster: one 512-byte sector per GiB of card (≈ 466 sectors for the measured 512 GB card with about 1.9 M clusters, ≈ 1,900 for a 2 TB card) [D]. So the index touches only a handful of bitmap sectors and few FAT
entries (exFAT contiguous files need no FAT chain when NoFatChain is set) [D, Microsoft exFAT specification].

**3.4 A marked volume.** A volume marked "not cleanly removed" may show used clusters as free. Writing into space that only looks free can hit
another file. A look that proves every file's clusters are marked used, and that the folders and files to be written are not shared, makes the
write safe without repairing anything; the mark stays so a computer still offers its own check [D; the check is munix@8e4d7b4's fswcheck].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030603-1 | A card goes back unharmed only if writes stay inside the firmware's own folder and files, nothing foreign is repaired, no dirty flag is cleared and no other file's entry is rewritten (the rule for cards from other players; mechanics: C6.02.06 Host litter and cards from other players) | F.030603-1, § 3.1 | 0 · ~100 B [E] (path and owner checks) · per write · 0 | the other player's library or the owner's files damaged | SETTLED (decided 2026-12-28) |
| R.030603-2 | Before a directory sector is modified, every entry set in it must pass its checksum; otherwise write in a fresh directory cluster or not at all | F.030603-6 | 0 · ~80 B [E] · one checksum per entry set · 0 | damage that looks like the firmware's | WORKING |
| R.030603-3 | A volume marked not cleanly removed may be written only after a look proves the written folders and files are unshared and every file's clusters marked used; an exFAT with two FATs (TexFAT) or a failing-medium flag, or a FAT32 that keeps only one FAT up to date, must be read-only | § 3.4 | a sector of buffer · ~1 KiB [E] (the check) · 20 ms once per mount (measured) · 0 | writing into an inconsistent volume | WORKING |
| R.030603-4 | Two firmwares sharing a card overwrite each other's index unless the file name carries the version (choice: D2.00.01 The library index: a namix cache on the kernel's record mechanism) | F.030603-8 | 0 · 0 · 0 · 0 | rebuild storms on every card swap | WORKING |
| R.030603-5 | Card writes beside music from the same card risk gaps and paired-page damage during playback: off unless the option is on after a device run shows no gaps | F.030603-11 | 0 · 0 · 0 · 0 | gaps; paired-page damage during playback | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030603-1 | Card with VolumeDirty set by the other device | look first; write only if found safe, else read only (play music; the index on the internal volume as fallback) | T.03.218-W |
| E.030603-2 | The owner deletes the hidden folder on a computer | rebuild | none |
| E.030603-3 | The other player writes files while the hidden folder exists | the walk finds changes, rebuilds what changed | none |
| E.030603-4 | Card defragmented on a computer | the index is found by name after every mount | none |
| E.030603-5 | The card returns to the other player | nothing outside the hidden folder changed (hash-tree compare) | T.03.218-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030603-1 | Internal-volume index for cards that are pulled often or are read-only | zero writes to foreign cards | internal space (~8 MiB per card) | high | the internal index path | D2.00.01 The library index: a namix cache on the kernel's record mechanism |
| O.030603-2 | Allocate the hidden folder's files contiguous, with NoFatChain on exFAT | fewest shared sectors touched | 0 · small · 0 · 0 | high | exFAT writer | C6.02.06 Host litter and cards from other players |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030603-1 | Another file's directory entry | torn write of a shared directory sector | exFAT SetChecksum | none on the device (computer repair) | R.030603-2 |
| C.030603-2 | Bitmap / FAT of other files | torn shared sector | an intent log (C6.02.03) | pre-image | fresh sectors; intent log |
| C.030603-3 | The owner's files on the same word line | a cut during a firmware write (TLC / QLC) | none | the owner's backup | R.030603-5; rare, large writes |

## 8. Protection and security
A foreign card is hostile input: forged file-system structures, looped folders, a forged index that fits together (bounded by the walk's own
count). The firmware reads it liberally but writes conservatively; files from it (apps, fonts, themes) pass the checkers
(C11.02.04 Cards and files from elsewhere: cards from other devices as input; fake-capacity cards). The player
must also not become an attacker of the other player's data: R.030603-1 is that guarantee. Cost: none beyond the rules. Persistence: damage
to a foreign card persists on that card wherever it goes.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| The measured card comes back unharmed | T.03.218-W | hash list of every file and directory outside the hidden folder identical before and after a week of use (library build, favourites, playback) | any difference outside the hidden folder | R.030603-1/2 |

## 10. Cross-links
- [A3.06.01 microSD cards: variety and limits](01-variety-and-limits.md) — what any card may do.
- C6.02.02 exFAT: the update order, checksums and the bitmap — the write order that leaks but never cross-links.
- C6.02.06 Host litter and cards from other players — the mechanics of the foreign-card rule.
- C6.03.04 What MUNIX keeps on a card — the firmware's files on a card.
- C6.02.05 Hints and dirty bits: FSInfo, VolumeDirty, the clean bit and write sessions — dirty marks and free-space hints.
- C11.02.04 Cards and files from elsewhere: cards from other devices as input; fake-capacity cards — files from a foreign card as hostile input.
- D2.00.01 The library index: a namix cache on the kernel's record mechanism — the library index, a firmware store.
- [A3.06.02 microSD cards: fake capacity](02-fake-capacity.md) — the probe bounded by this rule.
- [A3.06.04 microSD slot and card detect](04-slot-and-detect.md) — insertion and removal.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T25` | device record T25 "T25: the first files written on a microSD card", run 2026-12-28 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private; exFAT specification, FAST'13, library notes); conclusions re-derived in § 3 |
