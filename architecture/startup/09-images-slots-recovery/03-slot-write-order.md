# B7.00.03 Slot write order

> B7.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: in which order must a firmware slot be written so that a cut, a crash or a reverted write at any instant never leaves a slot that the
loader takes for complete while it is not?
Answer: **(1) invalidate the header and the header copy (read back); (2) write the body in checked pieces (≤ 8 sectors, each checked against the
manifest right before writing, then read back); (3) write the header copy; (4) write the header last; (5) verify the whole slot; (6) settle
before anything old is destroyed.** Every slot write also needs the pre-conditions of R.120403-2 (battery, no music, the other slot complete,
FW2 reachable). This is the order as the loader reads slots; the privileged writer that performs it is the kernel's install service (C6.10),
and the crash proofs live in C6.05.04. Status: WORKING (stock's updater and the public recovery tool already write header-last; neither
invalidates the old copy first).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120403-1 | The loader accepts a slot iff its magic is present and header == copy at header.size | [V AP30-LOADER-STUDY § slot try] | AP30-LOADER-STUDY |
| F.120403-2 | Stock updater: FW2's first 8 KiB set to 0xFF → data → the first 8 KiB (header) last, each block verified by read-back; then FW2 is copied over FW1 the same way (destination header invalidated first, written last); then the update file is deleted | [V AP30-STOCK-FW update flow] | AP30-STOCK-FW |
| F.120403-3 | The public recovery tool: first flips the magic's first byte and reads it back; then the body; the true header last, read back; then compares the whole slot; it does **not** invalidate the old header copy | [V AP30-RECOVERY-TOOL] | AP30-RECOVERY-TOOL |
| F.120403-4 | A torn sector reads as old, new, unreadable or (rarely) garbage | [S SD-PLS-3.01 § 4.3.3] | SD-PLS-3.01 |
| F.120403-5 | Flash translation layers have been observed to lose already-programmed pages during a power cut (on SSDs); the SD NAND's behaviour is not known | [S FAST13-POWERFAULT; U → T.B7.004-W] | FAST13-POWERFAULT |
| F.120403-6 | A write counts only when busy is released and CMD13 reports `tran` with no R1 error bit | [S SD-PLS-3.01] | SD-PLS-3.01 |
| F.120403-7 | RAM has no MPU; a value can be damaged between a check and its write | [V ARMV7M-ARM-DDI0403E (no MPU on this part: TRM-RKNANOD-V1.0); D] | TRM-RKNANOD-V1.0 |

## 3. Derivation
**Claim 1: header-last keeps the loader from accepting a partial slot (sketch; proofs in C6.05.04).** Order: invalidate header, body, copy,
header. A cut before the invalidation completes leaves the old valid slot or an invalid one; during body or copy the header is invalid, so the
loader rejects the slot and takes the other, which must already be a verified complete image; during the header write a torn sector reads old
(invalid), new or unreadable (F.120403-4); only "new" equals the copy, and "new" means the write finished [D].

**Claim 2: the copy must be invalidated too.** Under reordered or reverted persistence (F.120403-5) the header invalidation could revert while
body writes persist. If the old copy is intact, the old header matches it and the loader accepts a slot with a **mixed body**. Invalidating the
copy as well means both invalidations must revert together for this to happen, and then the start stage's self-check and blob CRCs catch it
(B3.01.04). The public recovery tool lacks this step (B7.00.07) [D].

**Claim 3: each piece is checked right before it is written.** The writer reads the file, checks each piece against the verified manifest and
writes **that RAM copy**; re-reading between check and write would let a host-writable volume change the bytes (a time-of-check/time-of-use
gap), and RAM damage after the check would be written faithfully (F.120403-7). Checking immediately before the write bounds the window to the
piece in hand [D].

**Claim 4: settle before destroying the old copy.** A read-back right after a write does not prove durability against a cut a few ms later
(C6.05.01); the settle time and a re-read of the verified header pair come before any step that invalidates the other slot (C6.05.06) [D].

**Cost.** Per slot: 2 header sectors invalidated + body in pieces of ≤ 8 sectors + 2 header sectors, each read back: ≈ 2 × content reads and
writes; for a 4 MiB image at ≈ 0.3-0.6 MB/s program rate ≈ 7-14 s of flash time per slot [D, rate labelled as an assumption → T.B7.004-W].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120403-1 | Slot writes: invalidate header **and** copy first (read back), body in checked pieces, copy, header last, full verify; settle before anything old is destroyed | Claims 1, 2, 4 | 4 KiB piece buffer · in the install service · ≈ 2 × content I/O · ≈ 7-14 s per slot for 4 MiB | a mixed slot accepted by the loader | WORKING |
| R.120403-2 | Pre-conditions: battery ≥ 30 % or USB power; no write below 3,400 mV; no music and no other queued writes (the update owns the internal flash); the other slot holds a complete verified image able to finish or undo; FW2 reachable (B2.00.03); each piece checked against the manifest immediately before writing | Claims 1, 3 | 0 · ≈ 80 B of checks · 0 · 0 | a cut with no complete slot left | WORKING (battery values: C-12) |
| R.120403-3 | Write the RAM copy that was checked; never re-read the file between check and write | Claim 3 | 0 | a time-of-check/time-of-use gap through a host-writable volume | WORKING |
| R.120403-4 | A piece counts only when busy is released, CMD13 reports `tran` with no error, and a read-back compares equal | F.120403-6 | 0 · ≈ 40 B · one extra read per piece · 0 | a lost write taken for good | WORKING |
| R.120403-5 | Pieces ≤ 8 sectors on the internal flash during updates (a bounded stall per command; the update owns the flash) | R.120403-2 | 4 KiB buffer | long stalls for other users of the flash | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120403-1 | cut during the header write | torn header → slot invalid (unless "new", which means finished) | T.12.006-E |
| E.120403-2 | header invalidation reverted, body persisted, copy intact (the tool today) | the loader may accept a mixed slot → start-stage self-check or CRC → the other slot | T.12.006-E |
| E.120403-3 | battery falls below 3,400 mV mid-write | the current write finishes (≤ 3 s); pause at a step boundary; resume on charge | T.B7.005-E |
| E.120403-4 | read-back mismatch | rewrite the piece (idempotent); after N failures abort with the other slot intact and report | T.B7.005-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120403-1 | Write only content + copy (sparse) | a few MiB instead of 30 MiB per slot | 0 | C6.10.01; B2.00.03 O.120104-1 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120403-1 | the slot being written | torn or reverted writes | the loader (header pair), start-stage self-check, blob CRCs, full verify | the other slot; resume from the install journal | R.120403-1 |
| C.120403-2 | a piece in RAM before it is written | a wild store, a soft error | manifest check right before the write | re-read the piece | R.120403-3 |

## 8. Protection and security
Order protects against accidents only; a hostile writer (K3, K6) writes any slot directly. Claim 3 closes the time-of-check/time-of-use path for
an update file on a host-writable volume (K4).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Fault injection across every step in the emulator | T.12.006-E | no mixed slot ever accepted | any | R.120403-1 |
| Durability after read-back, and the program rate | T.B7.004-W (cuts at τ after a read-back on a spare slot tail; needs an explicit decision for the writes) | never lost for τ ≥ settle; ≈ 0.3-0.6 MB/s | lost for small τ | settle time; cost figures |
| Low battery and read-back mismatch handling | T.B7.005-E | pause and resume; abort after N with the other slot intact | a half-written slot left as the only one | E.120403-3/4 |

## 10. Cross-links
- C6.10.01 The install service: MUNIX to MUNIX, step by step, with cut tables and proofs — the kernel's install service that performs this order.
- C6.05.04 Proofs: two copies with the header last, and the firmware slots under a loader that checks only the header — the proofs under the prefix and subset persistence models.
- C6.01.01 A write counts only when the card says it is finished — the completion rule.
- C6.01.02 The torn-write model and the damage radius — what a cut sector reads as.
- C6.05.06 When an old copy may be destroyed — the settle step.
- C6.01.08 Write admission and fences — the battery and key fences.
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — the acceptance test this order respects.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](07-ap30-recovery.md) — the tool's order and its gap.

## 11. Sources
### Public sources
AP30-LOADER-STUDY; AP30-STOCK-FW (update flow); AP30-RECOVERY-TOOL; SD-PLS-3.01 ([S]); FAST13-POWERFAULT ([S]: the FAST 2013 study
of SSD behaviour under power faults); TRM-RKNANOD-V1.0.
