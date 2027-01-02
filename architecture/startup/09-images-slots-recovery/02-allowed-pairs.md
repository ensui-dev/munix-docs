# B7.00.02 Allowed slot pairs

> B7.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: which (FW1, FW2) combinations may exist on the player, given that stock reads all its resources from FW1 even when booted from FW2,
while MUNIX reads from the slot the marker names?
Answer: final states **(stock S, stock S)** and **(MUNIX, MUNIX)**; **(stock, MUNIX)** only as a transitional state; **never (MUNIX, stock)**:
stock booted from FW2 would read MUNIX's bytes in FW1 as fonts, strings and overlays, a crash or garbage that only a computer ends. Keeping the
official image in FW2 under a MUNIX FW1 therefore protects nothing. A second update order, "loader-native" (the new image stays in FW2, the old
one stays whole in FW1 behind one flipped magic byte), would add a sixth allowed final state; § 3 Claim 3 weighs it against today's copy-back
order (an open decision). Status: WORKING; the tools write one slot today (their change is an open decision).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120402-1 | Stock reads every overlay, image, font, string and its header itself from FW1, even when booted from FW2 (its "FW2 active" flag is written only by a check that is never called) | [V AP30-STOCK-FW resource reads] | AP30-STOCK-FW |
| F.120402-2 | Only what the loader copies itself (sections 0-2) comes from FW2 on a FW2 boot of stock | [V AP30-STOCK-FW; V AP30-LOADER-STUDY] | AP30-STOCK-FW |
| F.120402-3 | MUNIX reads from the slot the boot marker names (FW2 for 0x18CF, else FW1) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:79-80; services/inflash/inflash.c] | MUNIX@8e4d7b4 |
| F.120402-4 | FW1 magic broken with (V1.7.8, V1.7.8) → normal boot from FW2; stock ran normally because it only reads offsets from FW1's header | [M AP30-RECOVERY-RECORDS test 14, 2026-11-24] | AP30-RECOVERY-RECORDS |
| F.120402-5 | The stock firmware's "newer header date wins, copy FW2 over FW1" check exists but is not called in V1.7.8 or V1.8.3 | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.120402-6 | The public recovery tool's restore writes FW1 only by default (a slot option exists) | [V AP30-RECOVERY-TOOL] | AP30-RECOVERY-TOOL |
| F.B70002-1 | 0x18CF makes FW2 sticky across soft resets until a power loss; with FW1's magic broken the loader reaches FW2 after every power loss too (it tries FW1, fails, sets 0x18CF, tries FW2) | [V AP30-LOADER-STUDY § slot choice; M AP30-RECOVERY-RECORDS test 14] | AP30-LOADER-STUDY |
| F.B70002-2 | With both slots invalid the loader hangs; only D-pad Right + a computer gets out | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.B70002-3 | An update by copy-back writes B into FW2, then B over FW1, plus A's roll-back copy behind B in FW2's tail; content(B) + content(A) ≤ 0x1CFC000 must hold | [D design, C6.10.01; B7.00.05] | — |

## 3. Derivation
**Claim 1: the pair table [D from F.120402-1..5].**
| FW1 | FW2 | If FW1 fails its slot try | Allowed as | Mark |
|---|---|---|---|---|
| stock S | stock S (same) | FW2 boots; stock reads FW1's (intact) data: works if only the magic or the copy was hit | final state of a stock install | [M] test 14 |
| stock S | stock S' (other version) | S' runs reading S's overlays: mixed versions | **never**: an install writes both | [D] |
| stock | MUNIX | MUNIX boots from FW2 and reads FW2: works (if the search finds it, B2.00.02/B2.00.03) | **transitional only** (C6.10.02): a future stock with its date check enabled would copy the newer-dated FW2 over FW1 | [D] |
| MUNIX | stock | stock boots and reads FW1 = MUNIX bytes as fonts, strings, overlays: crash or garbage | **never** | [D], to be shown in the emulator (T.B7.002-E) |
| MUNIX A | MUNIX A | A from FW2 | final state after an update (copy-back) | [D] |
| MUNIX A | MUNIX B | B from FW2 (trial or fallback) | during an update (C6.10.01) | [D] |
| MUNIX A, magic flipped | MUNIX B | B from FW2 at every boot (F.B70002-1) | final state only under the loader-native order (Claim 3, the update-order decision) | [D] |

**Claim 2: why the rule follows from "which slot does each firmware read".** A fallback is useful only if the image booted from FW2 reads FW2
(MUNIX) or if FW1's data are intact and of the same version (stock, same S). MUNIX in FW1 with stock in FW2 satisfies neither [D]. The start
stage therefore never asks for a FW2 that is not a MUNIX image for this board (B6.00.04), and a stock FW2 behind MUNIX is a state to repair,
not to use.

**Claim 3: two update orders, weighed [D].**
| Property | Copy-back (FW1 = FW2 = B, A's roll-back copy in FW2's tail) | Loader-native (B in FW2; A whole in FW1 with its magic flipped) |
|---|---|---|
| writes per update | ≈ content(B) twice + content(A) once + headers | ≈ content(B) once + one sector (the flipped magic) |
| difference for a ≈ 4 MiB image | — | ≈ 8 MiB fewer writes per update |
| room for one image | content(B) + content(A) ≤ 0x1CFC000 (≈ 14.5 MiB each) | ≈ 29 MiB per image |
| roll-back | copy A's roll-back copy to FW1 (content write, minutes) | restore FW1's magic (one sector) and set REG3 for FW1 (seconds) |
| steady-state redundancy against a damaged header pair | two valid slots: the loader falls back to the twin | one valid slot: a damaged FW2 header pair with FW1's magic flipped leaves both invalid → the loader hangs → the computer path (F.B70002-2) |
| allowed pairs | ends in (MUNIX B, MUNIX B) | ends in (MUNIX A flipped, MUNIX B) |
The trade is "fewer writes, instant roll-back, double room" against "the only automatic protection a CRC-less loader offers against a damaged
header". The SD NAND's own ECC and the header scrub (C6.06.09) make header damage rare but not measured [U → T.B7.003-D]. Today's images are a
few MiB, so room does not decide. Working position: keep copy-back; record loader-native as the alternative for the update-order decision, and revisit if images grow
past ≈ 14 MiB or if T.B7.003-D shows header damage is negligible.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120402-1 | Allowed pairs only: (stock S, S), (MUNIX, MUNIX); (stock, MUNIX) transitional; never (MUNIX, stock), never (S, S'); (MUNIX flipped, MUNIX) only under the loader-native order | Claims 1-3 | 0 | a fallback that crashes, or mixed versions | WORKING |
| R.120402-2 | Every install writes both slots (stock files: FW1 then FW2, C6.10.02; tools: both, B7.00.07) or refuses | Claim 1 | 0 · 0 · ≈ doubles the write time of a restore · 0 | (S, S') or (MUNIX, stock) left behind | an open decision (tools) / WORKING (install service) |
| R.120402-3 | MUNIX detects (MUNIX, stock) and (MUNIX A, foreign) at boot, shows a persistent warning while the pair exists, and offers to copy itself to FW2 | Claim 2 | 0 · ≈ 60 B (read FW2's header and manifest) · ≈ 1 ms per boot · 0 | a useless fallback unnoticed | WORKING |
| R.120402-4 | Never leave a MUNIX image in FW2 behind a stock FW1 as a final state | F.120402-5 | 0 | a future stock with its date check would overwrite FW1 by date | WORKING |
| R.B70002-1 | The update order (copy-back or loader-native) is chosen once, by the update-order decision; the allowed final pair follows from it | Claim 3 | — | two orders mixed on one player | an open decision |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120402-1 | an install by the recovery tool to FW1 only | the tool writes both slots; MUNIX also detects (MUNIX, stock) and offers to copy itself to FW2 | T.12.014-W |
| E.120402-2 | a developer keeps the official image in FW2 under a MUNIX FW1 | useless as a fallback (stock reads FW1): developer documents say so; the persistent warning shows | T.B7.002-E |
| E.120402-3 | a future official firmware enables its date check | never leave MUNIX in FW2 behind a stock FW1 | none (future stock; R.120402-4 avoids it) |
| E.B70002-1 | loader-native steady state and FW2's header pair damaged | both slots invalid, the loader hangs; computer path | T.B7.003-D |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B70002-1 | Loader-native update order | ≈ 8 MiB fewer writes per update (4 MiB image); roll-back in seconds; double room | loss of the second valid slot in the steady state | C6.10.01 | an open decision |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120402-1 | the meaning of FW1's bytes for a stock image booted from FW2 | a (MUNIX, stock) pair | stock crashes or shows garbage | restore stock to both slots | R.120402-1/2 |

## 8. Protection and security
None: a consistency rule. A party that can write slots (K3, K6) can create any pair; the rule protects against accidents and tool mistakes.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| The recovery tool writing both slots passes the player retest | T.12.014-W (after the tool change) | restores both in ≈ 160 s, boots | failure | the recovery-tool decision |
| Stock booted from FW2 under a MUNIX FW1, in the emulator running stock | T.B7.002-E | crash or garbage (it reads FW1) | stock runs normally (then the pair is only transitional-bad) | R.120402-1's "never" |
| How often does a slot's header pair go bad on this flash? | T.B7.003-D: read both header pairs and the stale-magic window at every device session and log differences (read-only) | no change over months | any change | Claim 3, the update-order decision |

## 10. Cross-links
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — the fallback rule.
- [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](../02-loader/02-fw2-search-and-stale-header.md) — whether FW2 is found at all.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — never switches into a stock FW2.
- [B7.00.05 Slot size: 28 vs 30 MiB](05-slot-size.md) — the room each order leaves.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](07-ap30-recovery.md) — both-slot writes.
- C6.10.01 The install service: MUNIX to MUNIX, step by step, with cut tables and proofs — the update order itself.
- C6.10.02 The install service: official stock from MUNIX, FW1 first — the transitional (stock, MUNIX) pair.
- C6.05.04 Proofs: two copies with the header last, and the firmware slots under a loader that checks only the header — the crash proofs.

## 11. Sources
### Public sources
AP30-STOCK-FW (resource reads, date check); AP30-LOADER-STUDY (slot choice); AP30-RECOVERY-RECORDS (test 14); AP30-RECOVERY-TOOL (restore);
MUNIX@8e4d7b4 (soc/rknanod/first/first.c, services/inflash/inflash.c).
