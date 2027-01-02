# B3.01.04 Start-stage self-check and the manifest build id

> B3.01.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: the loader copies the start stage with no check beyond the header pair (B2.00.01); how does MUNIX avoid running a damaged start stage, or a
main image that does not belong to it?
Answer: (1) the image builder stores the CRC-32 of the start stage's loaded code + data in a reserved word of the image; the start stage's
first ≈ 40 instructions after the essential entry stores compute the CRC of its own sections and compare; on mismatch it takes the slot
fallback of B6.00.04 (the other slot). (2) A `manifest` blob carries a build id; the start stage and the main image compare their compiled-in
build id with it, so an older consistent store table over older blobs cannot pass. Cost: ≈ 60 B of code and ≈ 2 ms at the entry clock of 48 MHz
(≈ 0.75 ms at 144 MHz); 8 B and one compare for the build id. Today only the per-blob CRC-32 of main exists (**MUNIX, not fixed**). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120205-1 | The loader copies stage3 records 0-2 (MUNIX: the start stage, ≈ 9.9 KB code + data, snapshot n36) with no check beyond the header pair; their integrity is the start stage's to prove | [V AP30-LOADER-STUDY § slot try; V MUNIX@8e4d7b4 soc/rknanod/first/first.c] | AP30-LOADER-STUDY |
| F.120205-2 | The start stage loads `main.data` and `main.code` from the slot's store and checks each against its store entry's CRC-32 | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:56-84; services/res/res.c] | MUNIX@8e4d7b4 |
| F.120205-3 | The image builder already uses a reserved word of the main image's vector table (word 7) to carry data the start stage reads (today: where main's code goes, not a CRC). | [V MUNIX@8e4d7b4 tools/mkimage.py:60; soc/rknanod/first/first.c:36, :83] | MUNIX@8e4d7b4 |
| F.120205-4 | The CPU runs at 48 MHz at start-stage entry | [V AP30-LOADER-STUDY § stage A] | AP30-LOADER-STUDY |
| F.120205-5 | CRC-32 by table costs ≈ 11 cycles per byte on this core | [D from the measured table loop] | AP30-INTEGRITY-NOTES |
| F.120205-6 | Manifest: `{magic "MXMF", u16 version 1, u16 count, u64 build id, u32 product id, u32 board id, u32 image version, count × {char name[16], u32 size, u32 crc32, u8 sha256[32]}}`; build id = the first 8 bytes of SHA-256 over the entry list. | [D design] | — |

## 3. Derivation
**Claim 1: without a self-check, two damage modes run damaged code.** A valid header over an older body (a write that reverted under a header
that persisted), and rot in a page of the start stage. The loader passes both (F.120205-1); the start stage's CRC checks of main (F.120205-2)
run *in* the damaged code [D].

**Claim 2: the self-check is cheap and early enough.** 9.9 KB × 11 cycles ≈ 0.11 Mcycle ≈ 2.3 ms at 48 MHz (F.120205-4/5), ≈ 0.75 ms at
144 MHz [D]. Placed right after the entry stores that make the board safe (B3.01.02), its own code is the only unchecked part; keeping that
part tiny bounds the residual.

**Claim 3: per-blob CRCs cannot detect a consistent old set.** Each blob's CRC sits in the store table of the same slot: an older table over
older blobs passes every check. A build id compiled into the start stage and main, compared with the manifest's, detects any mix of builds
[D]. Cost: 8 B in each image, one 64-bit compare.

**What it cannot do.** A CRC detects accidents, never a party (C11.04.07 CRC is not integrity: the affine proof; HMAC or a signature against a party): a hostile writer recomputes it (**hardware** (no software can fix it)). Damage inside the ≈ 40 unchecked
instructions is not detected: that residual is the one only the computer path covers (B2.00.05 R.120106-2).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120205-1 | The start stage checks its own loaded bytes (CRC-32 stored by the image builder) before anything but the essential entry stores; on mismatch → the slot fallback of B6.00.04 | Claim 1, 2 | 0 · ≈ 60 B · ≈ 0.11 Mcycle per boot · ≈ 2 ms of boot energy | damaged code runs | WORKING |
| R.120205-2 | Both the start stage and main compare their compiled-in build id with the slot's manifest; mismatch = slot invalid | Claim 3 | 8 B per image · ≈ 20 B · one compare · 0 | mixed builds run | WORKING |
| R.120205-3 | The unchecked prefix (entry stores + the CRC loop) stays minimal, straight-line and fault-tested | § 3 | 0 | the residual grows | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120205-1 | rot in the running slot's start stage | self-check fails → boot the other slot | T.12.006-E |
| E.120205-2 | a valid header over an older body in FW1 during an update | self-check or blob CRC fails → FW2 (m = 0x18DF → 0x18CF, reset) | T.12.006-E |
| E.120205-3 | manifest missing (an old MUNIX image) | refused as a slot for a trial; a running old image is handled by the install service's version rules | T.B3.207-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120205-1 | The CRC table used where the start stage already has it (shared with main's check) | no second table (1 KiB) | 0 | B3.01.04 itself | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120205-1 | start-stage bytes | reverted write under a valid header; rot | self-CRC | other slot | header-last order (B7.00.03); scrub (C6.06.09) |
| C.120205-2 | the blob set of a slot | a consistent older table over older blobs | build id | other slot | R.120205-2 |

## 8. Protection and security
Detection of accidents only. A party that writes the slot also rewrites the CRC and the manifest; authenticity at boot is impossible on this
chip (C11.04.04).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Fault injection: bad start-stage CRC, bad blob CRC → other slot | T.12.006-E | bounded entries (B6.00.04), then a running image or the give-up path | a longer loop | R.120205-1 |
| Old image without a manifest offered as a trial slot | T.B3.207-E | refused with a reason | accepted | E.120205-3 |

## 10. Cross-links
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — what runs before the start stage.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — what a failed self-check triggers.
- [B7.00.01 The RKnanoFW container](../09-images-slots-recovery/01-container.md) — which reader checks which part of an image.
- C6.10.03 The update envelope and the one manifest — the manifest's home.
- C6.04.02 One check per use: CRC-32/IEEE for records, SHA-256 only for identity, no MAC assumed — why CRC-32/IEEE.
- C11.04.07 CRC is not integrity: the affine proof; HMAC or a signature against a party — the limit of any CRC.
- C13.09.01 The builder: its role, what it reads, decides, generates and checks, and its budget report per owner — stores the CRC word and the build id.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (slot try, stage A); MUNIX@8e4d7b4 (soc/rknanod/first/first.c, services/res/res.c, tools/mkimage.py); AP30-INTEGRITY-NOTES
(CRC cost).
