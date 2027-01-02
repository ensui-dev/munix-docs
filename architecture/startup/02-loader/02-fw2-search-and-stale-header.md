# B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000

> B2.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: how does the stock loader find FW2, and why does a leftover factory header at 28 MiB matter?
Answer: with a valid FW1 magic the loader probes 16 positions forward from start = ⌊(header.size + 0x104000) / 2^20⌋ MiB and takes the
**first** position that carries the magic. FW2 sits at 30 MiB. On players that shipped with the factory image and were later updated by
the stock updater, loader LBA 0xE000 (28 MiB, a 1 MiB boundary) still holds the factory image's header (re-read 2027-01-01). Every search
starting at 13-28 MiB hits it first, fails the slot try there and never reaches FW2. This breaks stock's own forward FW2 fallback (start
28) and any MUNIX image with a search start in 15-28. The backward search (FW1 without magic) is not affected. The fix needs no flash
write: the header.size window of B2.00.03. Clearing the sector is open decision (the stale factory header). Status: WORKING (derivation from the loader's
search rule; one desk check open).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120103-1 | With a valid FW1 magic the search starts at FW1 + ⌊(header.size + 0x104000) / 1 MiB⌋ MiB and probes 16 positions 1 MiB apart; with no FW1 magic it runs backward from the IDB default (30 MiB = loader LBA 0xF000: half of the 60 MiB firmware area named in IDB sector 1 +0x02) | [V AP30-LOADER-STUDY § FW2 search] | AP30-LOADER-STUDY |
| F.120103-2 | The first position with the magic wins. A failed probe read leaves FW1's header in the buffer (magic present), so FW2 is "found" at the probed position. The stock firmware's own search (never called) also stops at the first magic | [V AP30-LOADER-STUDY; V AP30-STOCK-FW] | AP30-LOADER-STUDY, AP30-STOCK-FW |
| F.120103-3 | Stock header.size = 0x1B90000 → start 28 → probes 28, 29, 30; found at the third probe on a clean flash | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120103-4 | MUNIX today: header.size is the content rounded to 8 KiB (about 0x74000) → start 1 → probes 1-16: FW2 never found; the image builder reports "does not find the second slot" unless `--reach-fw2` raises the size to 0xDFC000 (start 15) | [V MUNIX@8e4d7b4 tools/mkimage.py:386-395, :407-408, :441] | MUNIX@8e4d7b4 |
| F.120103-5 | Loader LBA 0xE000 holds the factory image's header (2026-08-19, version 5.0.0), followed by a copy of the factory image's first 2 MiB; LBA 0x1BC80 holds image data; LBA 0x1CC80 holds the V1.7.8 header copy | [M AP30-RECOVERY-RECORDS step 9, 2026-11-17; M REC:T.03.220-D 2027-01-01 (read-only re-check: still present, identical to the factory file's first sector)] | AP30-RECOVERY-RECORDS |
| F.120103-6 | Nothing since has written loader LBA 0xE000-0xEFFF: the stock updater writes 28 MiB from each slot's start; the public recovery tool refuses writes at or above 0xE000 in FW1 (28 MiB slots); the loader-mode writes of the recovery tests wrote 28 MiB images; MUNIX has no slot writer | [D from V sources] | AP30-RECOVERY-TOOL, AP30-STOCK-FW, MUNIX@8e4d7b4 |
| F.120103-7 | The stock firmware's own FW2 check would hit the stale header at 0xE000 and treat FW2 as invalid; it is never called in V1.7.8 or V1.8.3 | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.120103-8 | FW2 fallback is proven only through the **backward** search: FW1 magic broken → normal boot from FW2 | [M AP30-RECOVERY-RECORDS test 14, 2026-11-24] | AP30-RECOVERY-RECORDS |
| F.120103-9 | The recovery notes judged the leftover "inert, don't clean it up" on 2026-11-17 (only the never-called stock check was considered) and were corrected on 2027-01-01 by code reading, not device-tested: "not inert for images with a smaller header.size; own images should use header.size in [0x1CFC000, 0x1DFBFFF]" | [V AP30-RECOVERY-RECORDS § update flow, both versions] | AP30-RECOVERY-RECORDS |

## 3. Derivation
**Claim 1: reach condition.** FW2 at 30 MiB is probed iff start ≤ 30 ≤ start + 15, i.e. 15 ≤ start ≤ 30:
- start ≥ 15 ⟺ header.size + 0x104000 ≥ 15·2^20 ⟺ **header.size ≥ 0xDFC000** (13.98 MiB);
- start ≤ 30 ⟺ header.size + 0x104000 < 31·2^20 ⟺ **header.size < 0x1DFC000** (29.98 MiB). [D from F.120103-1]
Breaks if: the search step or count differs from the notes (T.12.002-H reads it once more).

**Claim 2: the stale header wins for starts 13-28.** For a FW1 with a valid magic and start ∈ [13, 28] (header.size ≈ 11.98-27.98 MiB),
the probe at 28 MiB comes before 30 MiB and carries a magic (F.120103-5), so by F.120103-2 it wins: the FW2 position becomes 0xE000. The
slot try there reads the stale header (size 0x1B90000) and compares it with LBA 0xE000 + 0xDC80 = 0x1BC80, which lies inside FW2 and
holds image data (F.120103-5) → mismatch → failure [D]. (Starts 13 and 14 do not reach FW2 anyway; starts 15-28 would have reached it.)

| FW1 holds | start | Effect on an affected player [D] |
|---|---|---|
| stock (28 MiB images) | 28 | **FW2 fallback broken** whenever FW1's magic is intact but its header copy, stage3 or a read fails: the loader tries 0xE000, fails, hangs. Only a FW1 with a broken *magic* reaches FW2 (backward search, F.120103-8) |
| MUNIX with `--reach-fw2` (0xDFC000) | 15 | **an update trial cannot start**: m = 0x18CF → try 0xE000 fails → REG3 := 0x18EF → FW1 boots → the next soft reset (crash, watchdog, restart) enters loader USB mode; without a cable it ends in the "power down" spin until the 8 s hold |
| MUNIX today (≈ 0x74000) | 1 | no FW2 at all; a trial cannot start either |

**Claim 3: why the 2026-11-17 "inert" judgement changed.** It considered only the never-called stock check (F.120103-7) and FW2 reached
through the backward search (F.120103-8), which runs only when FW1 has no magic: it starts at 30 MiB, so its first probe is FW2 itself
and it stops there before it could reach 28 MiB. The forward search with an intact FW1 magic was not considered; Claim 2 shows it is
affected. So the leftover is inert for the backward path and harmful for the forward path [D]. The recovery notes now say the same
(F.120103-9), so the two written sides of the old contradiction agree; what remains is the desk check of the probe criterion.

**What breaks these claims.** (a) If the forward probe checks more than the magic (e.g. the header copy), the stale header is skipped and
Claim 2 fails (T.12.002-H). (b) If 0xE000 were overwritten (re-checked present on 2027-01-01, F.120103-5). Either way the window of B2.00.03
costs nothing.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120103-1 | No MUNIX image may rely on a search start in 13-28; every image uses the header.size window of B2.00.03 (first probe = FW2) | Claim 2 | 0 · builder check only · 0 · 0 (file 30 MiB, mostly zeros) | a trial cannot start; next soft reset → loader mode, "power down" spin | WORKING |
| R.120103-2 | Clearing the magic at loader LBA 0xE000 is a one-sector flash write done once per player, only after a read-only re-check and a decision to clear it (open decision) | F.120103-5 | 0 · ≈ 20 lines in the recovery tool · one sector write · 0 | stock's forward FW2 fallback stays broken on affected players | an open decision |
| R.120103-3 | No tool or update may leave an intact RKnanoFW magic on a 1 MiB boundary from 13 MiB up to (not including) 30 MiB of FW1's region (rollback copies carry a broken magic, C6.10.01) | Claim 2 generalised | 0 · one byte flipped per rollback copy · 0 · 0 | a future leftover re-creates the hazard | WORKING |
| R.120103-4 | A read-only player check reports stale magics on every 1 MiB boundary from 13 MiB up to (not including) 30 MiB | F.120103-5 | host only · ≈ 17 one-sector reads | hazard found only when it bites | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120103-1 | stale magic at loader LBA 0xE000 | the B2.00.03 window always; clear once only after that decision | T.12.001-D (done as T.03.220-D) |
| E.120103-2 | a FW1 image with header.size < 0xDFC000 | no FW2 at all: MUNIX refuses to build or install such an image for a product with an updater | T.12.004-W |
| E.120103-3 | a probe read fails | with the B2.00.03 window harmless: the stale buffer names the probed position, which is FW2's | T.12.006-E |
| E.120103-4 | a backward search (FW1 without magic) meets a header copy on a 1 MiB boundary (home: E.120104-2 in B2.00.03) | choose header.size not a multiple of 1 MiB (0x1CFC000) | T.12.015-H |
| E.120103-5 | stock installed over MUNIX with the stale header present | stock's forward fallback broken until cleared; stock never reads FW2's resources anyway (B7.00.02) | none (stock behaviour; follows from Claim 2) |

## 6. Optimisations
None: the search is loader code. The only lever without a loader write is header.size (B2.00.03).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120103-1 | the slot the loader believes is FW2 | a stale or leftover magic earlier in the probe window | entry marker 0x18EF after a requested FW2 boot | REG3 cleared at once, "FW2 failed" recorded (B6.00.04) | R.120103-1, R.120103-3 |

## 8. Protection and security
Not a security boundary: anyone who can write FW1's region can place a magic at a probe position and steer the FW2 search. The
effect is availability (a wrong or no fallback), not code execution beyond what that writer already has.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Is the factory header still at loader LBA 0xE000? | T.12.001-D (= T.03.220-D): loader mode, one-sector read at LBA 0xE000 through op 0x14, read only | `RKnanoFW` at +0x1F8, date 2026-08-19, version 5.0.0 | no magic | whether to clear it, open decision (done 2027-01-01: present) |
| Does the forward probe test only the magic? | T.12.002-H: a desk reading of the loader notes' storage-start routine | magic only | a header-copy check too | clearing (open decision) becomes moot if refuted |
| Does the loader find FW2 at the first probe with the new window? | T.12.004-W (writes FW2: needs an explicit decision first) | "booted FW2" | "booted FW1" with 0x18EF | R.120103-1 on the device |

## 10. Cross-links
- [B2.00.01 The stock loader as a function, and the state it leaves](01-loader-as-a-function.md) — the slot choice that consumes "FW2 found".
- [B2.00.03 The header.size rule: 0x1CFC000, so the first FW2 probe is FW2](03-header-size-rule.md) — the window that puts the first probe on FW2.
- [B7.00.05 Slot size: 28 vs 30 MiB](../09-images-slots-recovery/05-slot-size.md) — the 2 MiB tail where the leftover lives.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](../09-images-slots-recovery/07-ap30-recovery.md) — the tool-side `clear-stale` and `check-player` changes.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — what the start stage does on 0x18EF (the repeat marker).
- C6.10.01 The install service: MUNIX to MUNIX, step by step, with cut tables and proofs — the update trial that needs FW2 reachable.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (FW2 search, storage); AP30-RECOVERY-RECORDS (step 9, test 14, update-flow note and its 2027-01-01 correction,
REC:T.03.220-D); AP30-STOCK-FW; AP30-RECOVERY-TOOL (slot bound); MUNIX@8e4d7b4 (tools/mkimage.py).
