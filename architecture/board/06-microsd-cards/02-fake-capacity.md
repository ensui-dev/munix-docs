# A3.06.02 microSD cards: fake capacity

> A3.06.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** Counterfeit cards report more sectors than they store and alias high addresses onto low ones. What does that do to the player,
and can it be found before damage?
**Answer.** On a fake card, a write "near the end" lands on an earlier block: a library index written high can overwrite music at the start.
Reads cannot reveal it (an aliased block just returns whatever is there). Only a write followed by a read-back at an address that aliases a
known block shows it. Without such a probe, blocks that record their own location (magic, index, sequence, CRC) read back with the wrong
location after aliasing, which detects the fake card at the first damaged block, after which writing to that card stops.
**Status:** an open decision (the probe writes to the owner's card, a product decision); the detection facts are SETTLED.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030602-1 | Fake-capacity cards report more sectors than they store and alias high addresses onto low ones (writes beyond the real size wrap onto earlier blocks) | [S widely documented counterfeit behaviour; no figures] | `NOTES:research` |
| F.030602-2 | A library index written "near the end" could overwrite music at the start | [D from F.030602-1] | `NOTES:research` |
| F.030602-3 | Detection by probe: on the first use of a new card identity, write and read back a signature at a few spread-out LBAs inside the firmware's own file's clusters only (never foreign data); a mismatch → refuse writes on that card; cost: a few sector writes once per card | [D § 3.2] | `NOTES:research` |
| F.030602-4 | Detection after the fact: self-identifying blocks (magic, index, sequence, CRC) read back with a wrong location → stop writing to that card, warn | [D § 3.3] | `NOTES:research` |
| F.030602-5 | Card identity = CID (manufacturer, serial) + volume serial; a fake card may carry a forged or copied CID | [S SPEC:SD-PL-3.01 § 5.2 (CID); D] | `SPEC:SD-PL-3.01` |
| F.030602-6 | The host sees only the CSD capacity; SDHC / SDXC capacity = (C_SIZE + 1) × 512 KiB | [S SPEC:SD-PL-3.01 § 5.3.3; V munix@8e4d7b4:soc/rknanod/mshc/sdcard.c (csd_sectors)] | `SPEC:SD-PL-3.01` · `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 Why reads cannot find it.** Let the real capacity be R sectors and the claimed C > R, with address a mapped to a mod R (the common
scheme) [S]. A read of a ≥ R returns the content of a mod R: valid-looking data. Only if the host knows what it wrote at a and compares can
it see the alias [D]. Hence detection needs a write (the probe) or a structure that records its own location.

**3.2 Probe design within the foreign-card rule.** The rule for cards from other players (decided 2026-12-28; [A3.06.03 microSD cards: cards from other players](03-cards-from-other-players.md))
allows writes only inside the hidden folder. A probe that writes to free space outside it breaks the rule. So the probe writes only into
clusters already allocated to the firmware's own index file, placed at spread LBAs: pick k clusters of the file whose LBAs differ in the high
address bits (e.g. one in each eighth of the claimed capacity, if the file can be allocated there), write a signature {card id, LBA, random
nonce, CRC} to each, then read all back [D]. If any returns another cluster's signature, the card aliases. Cost: k sector writes and reads
once per card identity. Limitation: it only probes where the file lives; a fake card whose real size exceeds the file's highest cluster passes
(harmless for the firmware: it never writes above that) [D].

**3.3 Why self-identifying blocks suffice as a fallback.** A block that stores its own index / LBA exposes aliasing: an aliased write puts
block j's content where block i is read, so the check (stored LBA ≠ read LBA) fails at the first read of a damaged block [D]. A per-block CRC
alone detects the damage but not its cause, so it cannot tell "this card aliases" from "this block is torn" [D]. The owner's music may already
be damaged by then (the aliased write happened), which is what the probe, if adopted, would prevent.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030602-1 | Reads alone cannot reveal aliasing: a firmware that writes to cards can detect a fake card only through blocks that record their own location (or a probe); a location mismatch must stop all writes to that card identity (choice of block format: C6.03.04 What MUNIX keeps on a card) | § 3.1, § 3.3 | 4 B per block header · ~30 B [E] · one compare per block read · 0 | repeated overwrites of the owner's files | SETTLED (forced by F.030602-1) |
| R.030602-2 | If the probe is adopted: probe once per new card identity, only inside the firmware's own file clusters, spread over the claimed range | § 3.2 | 512 B buffer · ~150 B [E] · k writes + k reads once per card · k writes' energy | a probe into foreign data (breaks the foreign-card rule) | an open decision |
| R.030602-3 | The aliased region of a fake card is its high part: a write there lands on low addresses, where the owner's files usually sit (C.030602-1); writes to low addresses are real, so firmware files allocated low never wrap onto other data (choice of allocation: C6.03.04 What MUNIX keeps on a card) | F.030602-1 | 0 · 0 · 0 · 0 | the index lands in the wrap zone | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030602-1 | Fake card whose CID copies a genuine card's | identity also includes the volume serial; still only a hint | none |
| E.030602-2 | Fake card detected after the index was written | stop writes; keep reading music; tell the owner the card is not what it claims | T.03.216-E |
| E.030602-3 | Card reformatted on a computer after detection | new volume serial → new identity → probe again (if the probe is adopted) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030602-1 | Fold the probe into the index file's creation (the file is written anyway) | no extra writes | a few bytes per cluster header | high | the probe adopted | C6.03.04 What MUNIX keeps on a card |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030602-1 | The owner's files at low addresses | a firmware write above the real capacity | only the blocks' location check | the owner's backups | R.030602-1..3 |
| C.030602-2 | The firmware's own index | aliased by the owner's later copies from a computer | block CRC + location | rebuild | — |

## 8. Protection and security
A fake card is a supply-chain fault, not an attack; a hostile card could also alias on purpose to make "verify then use" fail. Defence: verify
RAM copies (C9.06.07 Verify the RAM copy, never re-read after verifying; cards from elsewhere come back unharmed); location in every
block. Residual: the owner's own files on a fake card are at risk from any writer, computers included; the firmware can only avoid adding to
it. Persistence: damage written through an alias stays on the card.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Probe and fallback work on an aliasing card model | T.03.216-E | emulated card of claimed 64 GB, real 8 GB (a mod R): the probe flags it; without the probe the first index read-back flags it | no detection | R.030602-1/2 |
| Probe on a real counterfeit card | T.03.217-W (needs the probe adopted and a known fake card) | flagged at first use, no foreign cluster written | a foreign cluster changed | R.030602-2 |

## 10. Cross-links
- [A3.06.01 microSD cards: variety and limits](01-variety-and-limits.md) — the range of genuine cards.
- C6.00.02 SD protocol facts the kernel stands on — CID and CSD as the kernel reads them.
- C6.03.04 What MUNIX keeps on a card — the block format and allocation of the firmware's card files.
- C9.06.04 The persistent "write open" record per card identity, and the card-identity rule — card identity as used after a removal.
- C9.06.07 Verify the RAM copy, never re-read after verifying; cards from elsewhere come back unharmed — why the RAM copy is checked.
- [A3.06.03 microSD cards: cards from other players](03-cards-from-other-players.md) — the foreign-card write rule that bounds the probe.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private); conclusions re-derived in § 3 |
