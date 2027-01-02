# B7.00.05 Slot size: 28 vs 30 MiB

> B7.00.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: how large is a firmware slot, and how much of it may one image use?
Answer: the flash has two **30 MiB regions**: FW1 = loader LBA 0x0000-0xEFFF and FW2 = 0xF000-0x1DFFF, ending exactly at stock's SAVE area
(0x1E000). Stock images use 28 MiB of each, leaving a 2 MiB tail per region; the factory leftover sits in FW1's tail at 0xE000. MUNIX images
with header.size 0x1CFC000 total exactly 30 MiB, so their header copy lies in the tail (at 28.98 MiB). Tools and the install service must use
30 MiB regions; the public recovery tool and MUNIX's own SoC description still say 28 MiB. How much one image may use depends on the update
order: with copy-back, content(B) + content(A) ≤ 0x1CFC000 so that A's roll-back copy fits; with the loader-native order the whole window is
one image's (the update-order decision). Status: WORKING (layout measured; tool change: an open decision).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120405-1 | Measured layout: FW1 from loader LBA 0 (28 MiB stock image, header copy at +size); at 0xE000 (28 MiB) a copy of the factory image's first 2 MiB (leftover); FW2 from 0xF000 (30 MiB), 28 MiB image, ends at 0x1D000 (58 MiB); SAVE area at 0x1E000 (60 MiB) | [M AP30-RECOVERY-RECORDS full dump 2026-11-17] | AP30-RECOVERY-RECORDS |
| F.120405-2 | The IDB's firmware area is 60 MiB (sector 1 +0x02); the FW2 default = half = 30 MiB | [V AP30-LOADER-STUDY § field names] | AP30-LOADER-STUDY |
| F.120405-3 | The public recovery tool uses 28 MiB slots: a write is accepted only if s ≤ lba and lba + count ≤ s + 0xE000 for s ∈ {0, 0xF000} | [V AP30-RECOVERY-TOOL] | AP30-RECOVERY-TOOL |
| F.120405-4 | With header.size ∈ [0x1CFC000, 0x1DFBFFF] the total is 30 MiB and the copy lies at 28.98 MiB: the tool refuses such an image as "impossible size" | [D from F.120405-3, B2.00.03] | — |
| F.120405-5 | The stock updater writes (header.size + 0x104000) & ~0xFFFFF per slot: 28 MiB for stock images, 30 MiB for MUNIX images in the window | [V AP30-STOCK-FW; D] | AP30-STOCK-FW |
| F.120405-6 | MUNIX images are a few MiB of content; with copy-back, B + A (the roll-back copy) ≤ 0x1CFC000 must hold | [D] | — |
| F.B70005-1 | MUNIX's SoC description states `slot_size = 0x1C00000` (28 MiB per slot) | [V MUNIX@8e4d7b4 soc/rknanod/soc.toml:71] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: 30 MiB is the largest region that never touches FW2 or SAVE.** FW1's region ends where FW2 begins (0xF000) and FW2's where SAVE
begins (0x1E000) (F.120405-1/2) [D]. A 28 MiB slot wastes the tail and, worse, makes the B2.00.03 window impossible (F.120405-4). Changing the
tool to 0xF000 keeps its no-wrap proof unchanged (974,847 + 0x2000 < 2^32, B7.00.07) because the read bound is unchanged and the write bound
stays below 0x1E000 [D].

**Claim 2: the tail's contents.** Stock never writes the tail (it writes 28 MiB from each slot's start), which is why the factory leftover
survived (F.120405-1). MUNIX's install service writes content + copy (the copy in the tail) and, with copy-back, A's roll-back copy behind B's
content in FW2, with its magic broken and never on a 1 MiB boundary with an intact magic (B2.00.02 R.120103-3) [D].

**Claim 3: room per image depends on the update order.** Copy-back keeps A's roll-back copy in FW2's window: ≈ 14.5 MiB per image if both are
equal. The loader-native order keeps A in FW1 and B in FW2: ≈ 29 MiB per image (B7.00.02 Claim 3) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120405-1 | Slot regions are 30 MiB: FW1 = loader LBAs 0x0-0xEFFF, FW2 = loader LBAs 0xF000-0x1DFFF; nothing at or beyond 0x1E000 is written by slot code | Claim 1 | 0 | SAVE area or FW2 damaged | WORKING |
| R.120405-2 | Tools and the install service accept totals up to 30 MiB + 4 and refuse more | F.120405-5; B2.00.03 R.120104-3 | 0 · one compare | a stock-updater overwrite of SAVE | an open decision (tool) / WORKING |
| R.120405-3 | With copy-back: content(B) + content(A) ≤ 0x1CFC000 for a roll-back copy in FW2; otherwise no roll-back copy, and the owner is told | F.120405-6; Claim 3 | 0 · one compare · 0 · 0 | the roll-back copy overlaps the header copy | WORKING (the update-order decision may replace it) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120405-1 | a MUNIX image with the new size given to the public tool | refused until the tool change; the error says why | T.12.014-W |
| E.120405-2 | the previous version was stock (28 MiB content) (home: E.120501-5 in C6.10.01) | the roll-back copy cannot hold it: the official file is needed | T.B2.002-H |

## 6. Optimisations
None beyond the update-order choice (an open decision).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120405-1 | the SAVE area | a slot write past 0x1E000 | none by stock | stock settings lost | R.120405-1/2 |

## 8. Protection and security
None: a layout rule.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| The tool with 30 MiB slots and both-slot writes passes the player retest | T.12.014-W (after the tool change) | restores and boots; nothing at ≥ 0x1E000 changed | any failure | the recovery-tool decision |

## 10. Cross-links
- [B2.00.03 The header.size rule: 0x1CFC000, so the first FW2 probe is FW2](../02-loader/03-header-size-rule.md) — why MUNIX images total 30 MiB.
- [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](../02-loader/02-fw2-search-and-stale-header.md) — the leftover in FW1's tail.
- [B7.00.02 Allowed slot pairs](02-allowed-pairs.md) — the two update orders and their room.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](07-ap30-recovery.md) — the tool's slot bound.
- C6.03.02 The internal flash, sector by sector — the map the install service uses.
- C6.10.01 The install service: MUNIX to MUNIX, step by step, with cut tables and proofs — the roll-back copy.

## 11. Sources
### Public sources
AP30-RECOVERY-RECORDS (full dump 2026-11-17); AP30-LOADER-STUDY (field names); AP30-STOCK-FW; AP30-RECOVERY-TOOL; MUNIX@8e4d7b4
(soc/rknanod/soc.toml).
