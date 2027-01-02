# B2.00.03 The header.size rule: 0x1CFC000, so the first FW2 probe is FW2

> B2.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: which header.size must every MUNIX image carry so that the stock loader finds FW2 reliably on every player, including those
with a stale factory header at 28 MiB?
Answer: **header.size ∈ [0x1CFC000, 0x1DFBFFF], concretely 0x1CFC000 (28.98 MiB)**. Then the search starts at 30 MiB, so the loader's
first forward probe is FW2 itself: no stale magic before 30 MiB can win, a failed probe read becomes harmless, the stock updater writes
exactly 30 MiB per slot (ending exactly at FW2 and at the SAVE area), and the header copy never sits on a 1 MiB probe boundary. It
replaces the builder's `--reach-fw2` size (0xDFC000), which is not enough where the stale header exists. Status: WORKING (derived; needs
T.12.003-E and T.12.004-W). Ends with: T.12.003-E (stock accepts 30 MiB) and open decision (recovery tool with 30 MiB slots).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120104-1 | Search start = ⌊(header.size + 0x104000) / 2^20⌋ MiB; the first magic wins | [V AP30-LOADER-STUDY § FW2 search] | AP30-LOADER-STUDY |
| F.120104-2 | The stock updater writes (header.size + 0x104000) & ~0xFFFFF per slot; it writes FW2 and then copies FW2 over FW1 with that length | [V AP30-STOCK-FW § update flow, container format] | AP30-STOCK-FW |
| F.120104-3 | FW1 = loader LBA 0 up to FW2; FW2 = loader LBA 0xF000 (30 MiB); stock's SAVE area at loader LBA 0x1E000 (60 MiB) | [M AP30-RECOVERY-RECORDS full dump 2026-11-17] | AP30-RECOVERY-RECORDS |
| F.120104-4 | A header copy is a full header including the magic | [V AP30-STOCK-FW container format] | AP30-STOCK-FW |
| F.120104-5 | The `.IMG` file length = ((header.size + 0x104000) & ~0xFFFFF) + 4 (the RKCRC32 trailer) | [V AP30-STOCK-FW container format] | AP30-STOCK-FW |
| F.B20003-1 | Today's image builder rounds header.size up to 8 KiB after the content and, with `--reach-fw2`, raises it to ((30 − 16 + 1) << 20) − 0x104000 = 0xDFC000; the total written is (size + 0x104000) & ~0xFFFFF; the SoC description still gives 28 MiB slots | [V MUNIX@8e4d7b4 tools/mkimage.py:386-414; soc/rknanod/soc.toml:71] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: start = 30 ⟺ 0x1CFC000 ≤ header.size < 0x1DFC000.** start = 30 ⟺ 30·2^20 ≤ size + 0x104000 < 31·2^20 ⟺ 0x1E00000 −
0x104000 ≤ size < 0x1F00000 − 0x104000 ⟺ 0x1CFC000 ≤ size < 0x1DFC000 [D from F.120104-1].

**Claim 2: this window is the robust choice [D].**
1. No position before 30 MiB is ever probed, so no stale magic in 13-29 MiB (the factory copy at 28, any future leftover) can win.
2. A failed first probe read becomes harmless: the buffer still holds FW1's header (magic present) and the loader records FW2 at the
   probed position, 30 MiB, which **is** FW2's position.
3. The stock updater's length (F.120104-2) is exactly 0x1E00000 = 30 MiB for every size in the window, so a stock-updater install of a
   MUNIX image writes FW2 = loader LBA 0xF000-0x1DFFF (ending where the SAVE area begins) and FW1 = 0x0000-0xEFFF (ending at FW2). One
   MiB more (size ≥ 0x1DFC000) makes it 31 MiB and overwrites stock's settings block and FW2's first MiB: **the upper bound is hard**.
4. 0x1CFC000 is not a multiple of 1 MiB, so the header **copy** (F.120104-4) never sits on a probe boundary: the backward search (run when
   FW1 has no magic) cannot mistake FW1's copy for FW2.
Breaks if: the stock updater refuses a 30 MiB total (then a smaller size plus the cleared 0xE000 magic, plus a cleared probe window),
or a future loader uses another search rule (only by an IDB write).

**Claim 3: why `--reach-fw2` (0xDFC000) is not enough.** It gives start 15, which reaches FW2 on a clean flash, but the stale factory
header at 28 MiB wins first where it exists (B2.00.02 Claim 2). Necessary, not sufficient [D].

**Costs [D].** The `.IMG` is 30 MiB + 4 B (mostly zeros; compresses to about the content's size). A stock-updater install writes 2 × 30
MiB instead of 2 × 15 MiB. MUNIX's own install service writes only content + header copy (sparse, O.120104-1). Preconditions: the stock
updater accepts a 30 MiB total (T.12.003-E) and the recovery tool uses 30 MiB slots (an open decision, B7.00.05).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120104-1 | **Every MUNIX image: header.size ∈ [0x1CFC000, 0x1DFBFFF], concretely 0x1CFC000**; the image builder enforces it (replaces `--reach-fw2`) | Claim 1, 2 | 0 · a few lines in the builder · 0 on the device · 0 | FW2 unreachable where the leftover exists; a trial cannot start and the next soft reset falls into the loader-mode trap | WORKING |
| R.120104-2 | The install service and the tools refuse any MUNIX image whose header.size is outside the window (it would hide FW2 from the next trial) | Claim 2 | 0 · ≈ 20 B compare in the install service · 0 · 0 | next trial cannot start | WORKING |
| R.120104-3 | header.size ≥ 0x1DFC000 is refused for every image, stock or MUNIX (31 MiB per slot overwrites FW2's first MiB and the SAVE area) | Claim 2 point 3 | 0 · one compare · 0 · 0 | stock settings and FW2 destroyed by a stock-updater install | WORKING |
| R.120104-4 | header.size is never a multiple of 1 MiB | Claim 2 point 4 | 0 · 0 · 0 · 0 | the backward search can take FW1's copy for FW2 | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120104-1 | header.size ≥ 0x1DFC000 | refuse (R.120104-3) | T.12.015-H |
| E.120104-2 | backward search meets a header copy on a 1 MiB boundary | cannot happen with 0x1CFC000 | T.12.015-H |
| E.120104-3 | the content grows beyond 0x1CFC000 − the rollback copy | the rollback copy no longer fits (C6.10.01): refuse the rollback copy and say so | T.B2.002-H |
| E.120104-4 | a future official stock image whose total is not 28 MiB | write (size + 0x104000) & ~0xFFFFF as stock does; refuse if > 30 MiB | T.B2.002-H |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120104-1 | The install service writes only content + header copy, not the zero padding | 30 MiB → a few MiB written per slot; ≈ 50-100 s less flash busy time per install [D at ≈ 0.3-0.6 MB/s] | 0 · 0 · 0 · saves battery | C6.10.01, B7.00.03 | WORKING (padding is never read by the loader: header, copy, table, records only) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120104-1 | SAVE area and FW2's first MiB | a stock-updater install of an image with header.size ≥ 0x1DFC000 | none by stock | reinstall stock; stock settings lost | R.120104-3 |

## 8. Protection and security
None: a size rule, not a defence. A hostile image can choose any header.size; the tools' refusal protects against mistakes only.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does the stock updater accept a 30 MiB total and write only loader LBA 0-0x1DFFF? | T.12.003-E: the emulator running stock V1.8.3 with a test `HIFIYF50.IMG` of header.size 0x1CFC000; log every write | both slots written, 0x1E000 untouched, file deleted, boot from FW1 | refused, or a write at ≥ 0x1E000 | whether the window is usable for stock-updater installs |
| First probe hits FW2 on the device? | T.12.004-W: FW1 = FW2 = a MUNIX image with 0x1CFC000 (written by the tool once changed, open decision), marker 0x18CF written by the image, soft reset ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | "booted FW2" | "booted FW1" + 0x18EF | R.120104-1 on hardware |
| Builder refusals and the rollback-copy fit | T.B2.002-H: host test of the builder and install-service checks over sizes 0x1CFBFFF, 0x1CFC000, 0x1DFBFFF, 0x1DFC000, a 1 MiB multiple, and content + rollback sums | refuse outside the window, refuse multiples of 1 MiB, refuse the rollback copy when it does not fit | any accepted bad size | R.120104-2/3/4, E.120104-3/4 |

## 10. Cross-links
- [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](02-fw2-search-and-stale-header.md) — why starts 13-28 fail where the leftover exists.
- [B7.00.01 The RKnanoFW container](../09-images-slots-recovery/01-container.md) — where header.size sits and how the file length follows.
- [B7.00.05 Slot size: 28 vs 30 MiB](../09-images-slots-recovery/05-slot-size.md) — 30 MiB regions, which this window fills exactly.
- [B7.00.06 The stock updater installing MUNIX](../09-images-slots-recovery/06-stock-updater-installing-munix.md) — the path that writes 30 MiB per slot.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](../09-images-slots-recovery/07-ap30-recovery.md) — the tool still on 28 MiB slots until its change is decided (open decision).
- C6.10.01 The install service: MUNIX to MUNIX, step by step, with cut tables and proofs — the install service that needs FW2 reachable for its trial.
- C13.09.01 The builder: its role, what it reads, decides, generates and checks, and its budget report per owner — the builder enforces the window.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (FW2 search); AP30-STOCK-FW (container format, update flow); AP30-RECOVERY-RECORDS (layout from the full dump);
MUNIX@8e4d7b4 (tools/mkimage.py, soc/rknanod/soc.toml).
