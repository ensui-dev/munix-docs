# B7.00.06 The stock updater installing MUNIX

> B7.00.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: an owner copies a MUNIX image named `HIFIYFnn.IMG` or `ECHOMINI.IMG` onto a player running stock; what happens, and what must
MUNIX's first boot do?
Answer: stock scans `ECHOMINI.IMG` first, else `HIFIYF00`-`89.IMG` (the last found wins); checks magic + header copy only (no CRC, no model, no
version); writes FW2 (its first 8 KiB invalidated, data, header last, each block verified), then copies FW2 over FW1 the same way, then deletes
the file. A cut during the FW1 rewrite leaves FW1 invalid and FW2 = MUNIX, which boots through the backward search and must **finish the stock
updater's copy itself**. With the B2.00.03 size each slot gets exactly 30 MiB. Because stock installs any correctly framed file on mere
presence, MUNIX's first boot also lists every other stock-named image left on the internal root and warns about it; renaming such files is
an open decision. Status: WORKING (stock behaviour read from its code; the 30 MiB acceptance is T.12.003-E).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120502-1 | Boot scan: `ECHOMINI.IMG` first, else `HIFIYF00.IMG` … `HIFIYF89.IMG`, the last found wins; no version or date check | [V AP30-STOCK-FW update scan] | AP30-STOCK-FW |
| F.120502-2 | Checks: magic at 0x1F8 and header == copy at header.size; no CRC; length written = (header.size + 0x104000) & ~0xFFFFF | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.120502-3 | Order: FW2's first 8 KiB to 0xFF → data → header last, each block verified; then FW1 ← FW2 the same way; then the file is deleted (only after success) | [V AP30-STOCK-FW update flow] | AP30-STOCK-FW |
| F.120502-4 | `ECHOMINI.IMG` works as an update name on the AP30; a custom image installed this way booted (2026-11-17), and a downgrade to the official V1.7.8 worked | [M AP30-RECOVERY-RECORDS steps 11-12] | AP30-RECOVERY-RECORDS |
| F.120502-5 | MUNIX reads its own slot (FW2 for 0x18CF) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:79-80] | MUNIX@8e4d7b4 |
| F.120502-6 | With FW1 invalid the backward search starts at the default 30 MiB | [V AP30-LOADER-STUDY; M AP30-RECOVERY-RECORDS test 14] | AP30-LOADER-STUDY |
| F.B70006-1 | Any stock-named image file on the internal root is installed by stock at its next boot, with no check and no question | [V AP30-STOCK-FW update scan] | AP30-STOCK-FW |

## 3. Derivation
**Claim 1: the cut table [D from F.120502-3/5/6].**
| Cut during | Boots | Then |
|---|---|---|
| the FW2 write | stock from FW1 (FW1 valid) | stock finds the file again and restarts the update (deleted only after success) |
| the FW1 rewrite | FW1 invalid → backward search → FW2 = MUNIX B, which reads its own slot | B finds FW1 invalid and no install journal: it completes the copy itself (verify FW2, copy to FW1 by B7.00.03, delete the file) |
| after both | B from FW1 | normal |
So MUNIX's first boot must treat "booted from FW2 (m = 0x18CF), FW1 invalid, no journal" as "finish the stock updater's copy" [D].

**Claim 2: size.** For header.size ∈ [0x1CFC000, 0x1DFBFFF] the stock length is exactly 30 MiB: FW2 = loader LBA 0xF000-0x1DFFF (ending where
SAVE begins), FW1 = 0x0000-0xEFFF (ending at FW2). Cost: 2 × 30 MiB written instead of 2 × 15 MiB; the file is 30 MiB + 4 (mostly zeros).
Requires stock to accept a 30 MiB total (T.12.003-E) [D].

**Claim 3: what stock does not check, and what MUNIX can do about it.** No CRC (a truncated file whose header copy survived is installed), no
model (an Echo Mini image named `ECHOMINI.IMG` is installed), installation on mere presence. These are stock's properties; MUNIX's own install
service refuses all three (C6.10.03). What MUNIX can do from its side: at its first boot, list every other stock-named image on the internal
root, since each would be installed by stock at the next stock boot (F.B70006-1), e.g. after the owner later goes back to stock; warn, and
(an open decision) offer to rename them into MUNIX's hidden folder. The hand-over to stock itself does the same check (C6.10.02) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120502-1 | MUNIX's first boot handles "booted from FW2, FW1 invalid, no journal" by completing the copy (verify FW2, write FW1 header-last, verify, delete the update file) | Claim 1 | 4 KiB piece buffer · in the install service · ≈ 7-14 s for 4 MiB · 0 | a half-installed player stays on its fallback | WORKING |
| R.120502-2 | MUNIX images distributed for the stock-updater path carry the B2.00.03 size and a correct RKCRC32; their first boot verifies both slots | Claim 2 | 0 · ≈ 40 B · two header-pair reads · 0 | FW2 unreachable later | WORKING |
| R.B70006-1 | MUNIX's first boot lists stock-named images (`ECHOMINI.IMG`, `HIFIYF00`-`89.IMG`) on the internal root and warns; renaming them needs the owner's confirmation and open decision | Claim 3; F.B70006-1 | 0 · ≈ 60 B · one directory scan of the root at first boot · 0 | an unattended install by stock of a file left by a computer | an open decision |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120502-1 | cut during the stock updater's install of MUNIX | MUNIX in FW2 completes the copy | T.12.003-E |
| E.120502-2 | the update file named `HIFIYFnn.IMG` is a MUNIX image | accepted by stock; MUNIX's first boot completes or verifies | T.12.003-E |
| E.120502-3 | two update files on the volume | stock installs the last found, then the next one at the next boot (an unintended chain); MUNIX's first boot lists the one left | T.B7.006-E |

## 6. Optimisations
None on the stock side.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120502-1 | FW1 during the stock copy | a cut | loader: FW1 invalid | MUNIX in FW2 finishes (R.120502-1) | — |

## 8. Protection and security
Stock's updater installs any correctly framed file (a host on stock's writable volume, K4; a card, K1): a property of stock that MUNIX cannot
change while stock runs (C11.02.01). R.B70006-1 keeps a file dropped during a MUNIX session from becoming a stock install later without the
owner knowing.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Stock accepts 30 MiB and writes only 0-0x1DFFF; a cut in the FW1 copy is finished by MUNIX | T.12.003-E (emulator running stock V1.8.3) | yes; MUNIX completes | refused, a write at ≥ 0x1E000, or no completion | Claim 2, R.120502-1 |
| MUNIX's first boot lists a second stock-named file | T.B7.006-E | listed with a warning | silence | R.B70006-1 |

## 10. Cross-links
- [B2.00.03 The header.size rule: 0x1CFC000, so the first FW2 probe is FW2](../02-loader/03-header-size-rule.md) — the size that makes stock write 30 MiB per slot.
- [B7.00.01 The RKnanoFW container](01-container.md) — what stock checks in a file.
- [B7.00.03 Slot write order](03-slot-write-order.md) — the order MUNIX uses to finish the copy.
- C6.10.02 The install service: official stock from MUNIX, FW1 first — the reverse direction and its stock-named file check.
- C6.10.05 Update edge cases — further cut cases.
- C11.02.01 Images and updaters: stock auto-installs any HIFIYFnn.IMG; MUNIX updater rules — stock's updater as an attack path.

## 11. Sources
### Public sources
AP30-STOCK-FW (update scan, update flow); AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS (steps 11-12, test 14); MUNIX@8e4d7b4
(soc/rknanod/first/first.c).
