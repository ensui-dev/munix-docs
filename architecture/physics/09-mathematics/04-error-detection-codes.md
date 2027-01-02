# A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check

> A1.09.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What exactly does a CRC detect, how strong are the CRCs in this system, what check value do on-flash records need, and what can a
CRC never do?

**Answer.** A received word passes a CRC iff the generator G divides the error polynomial E. Hence every burst ≤ k bits is caught, all odd-weight
errors iff (x + 1) | G, a 2-bit error iff its spacing is not a multiple of G's period, and a random pattern passes with ≈ 2⁻ᵏ. Computed for every
CRC here: CRC-32/IEEE has HD 6 ≤ 268, 5 ≤ 2,974, 4 ≤ 91,607 data bits, 3 beyond; Rockchip's RKCRC32 is divisible by x + 1 with period 714,429,611
bits; stock's settings CRC-8 passes random damage 1 in 256. Post-ECC flash errors are sector-shaped, so the random figure decides: ≥ 32 bits per
record. A CRC is affine over GF(2): anyone can restore any CRC by choosing n bits, so it detects accidents only.
**Status:** WORKING (algebra and computed tables [D], agreeing with Koopman [S]; MAC policy is C-42).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010904-1 | A k-bit CRC with generator G (degree k, constant term 1) appends the remainder of D(x)·xᵏ mod G; every codeword is a multiple of G; a received C + E passes iff G \| E | [S] | standard coding theory: Peterson & Weldon, *Error-Correcting Codes* 2nd ed., 1972 |
| F.010904-2 | CRCs in the system: stock settings CRC-8 (0x1D) [S]; SD data lines CRC-16/CCITT (0x1021) [S SD301], also used by the loader's IDB words at +0x50 and the MaskROM download [S]; MUNIX records and blobs CRC-32/IEEE 802.3 (0x04C11DB7, reflected 0xEDB88320) [V]; Rockchip image trailer RKCRC32 (0x04C10DB7, init 0, MSB-first, stored LE) [S] | [V] + [S] | munix@8e4d7b4:soc/rknanod/src/crc32.c:28, kernel/guard/src/guard.c:14; analyses of the stock image, the loader and the container format |
| F.010904-3 | SD bus: CRC-7 per command and response; CRC-16 (x¹⁶ + x¹² + x⁵ + 1) **per DAT line per block** (in 4-bit mode each line carries 1,024 bits of a 512-byte block); a bad block is discarded with all later blocks of the write | [S SD301] | SD301 § 4.5, § 4.3.4 |
| F.010904-4 | No CRC instruction in the ARMv7-M Thumb-2 set; no CRC or hash unit in the RKNanoD's block list | [V absence] | Arm DDI 0403E (ARMv7-M ARM) instruction set; RKNanoD TRM V1.0 ch1 block list |
| F.010904-5 | CRC-32 from a 1 KiB byte table ≈ 11 cycles/byte from SYSRAM [E]; with a 64-byte nibble table ≈ 15 cycles/byte [E]; SHA-256 ≈ 1.65 µs/byte at 48 MHz = 79 cycles/byte [S]; internal flash reads 19.8 MB/s with DMA [M] | [E] + [S] + [M] | munix@8e4d7b4:soc/rknanod/src/crc32.c:6 (ap30emu), kernel/guard/include/munix/kguard.h:8-9 (comments); our architecture notes; REC:M6b 2026-11-30, one unit |
| F.010904-6 | Record magics: `MXST` 0x5453584D (settings), `MXFV` 0x5646584D and `MXFL` 0x4C46584D (favourites header and log), `MRES` 0x5345524D (resource store) [V]; the firmware container's `RKnanoFW` at +0x1F8, which the loader checks [S]. The CRCs cover the magic and every header field: settings over the 12 header bytes then the image; favourites and index over 508 bytes from the magic [V] | [V] + [S] | munix@8e4d7b4:services/cfgstore/include/munix/cfgstore.h:25, services/cfgstore/cfgstore.c:46-48, services/favs/favs.c:8-9, :45, services/res/include/munix/res.h:17, tools/mkimage.py:72, services/library/index/idxfile.c:22 |
| F.010904-7 | The loader accepts a slot iff magic and header == copy at header.size; nothing checks the stage-3 table or the sections it copies | [S] | analysis of the stock loader (in prose) |
| F.010904-8 | Sequence, place and dependency fields: settings slot sequence; favourites header and log sequence and the log's `place`; index header sequence and `copy`; index identity (serial, size, folder signatures) [V]. A build identity of a blob was missing at the v1 snapshot [S] | [V] + [S] | munix@8e4d7b4:services/cfgstore/cfgstore.c:52, services/favs/favs.c:15-16, :75, services/library/index/idxfile.c:9, :21 |
| F.010904-9 | The public recovery tool compares SHA-256 of the slot bytes with the list of official images [S]; the resource store checks a container's SHA-256 and a module's CRC-32 [V] | [S] + [V] | ap30-recovery (public release); munix@8e4d7b4:services/res/include/munix/res.h:9 |
| F.010904-10 | HMAC-SHA-256 truncated to 128 bits: forgery probability ≤ q · 2⁻¹²⁸ plus the PRF advantage of HMAC | [S] | Bellare, CRYPTO 2006 |

## 3. Derivation

### 3.1 What a CRC detects, from the algebra

From F.010904-1, four consequences, each a one-line proof [D]:
1. **Every burst of length ≤ k is detected.** A burst is E = xⁱ·B(x) with deg B < k, B(0) = 1. G has a constant term, so gcd(G, xⁱ) = 1; G | E would
   need G | B, impossible with deg B < deg G. ∎
2. **Every error of odd weight is detected iff (x + 1) | G.** E(1) = weight(E) mod 2; if (x + 1) | G then G | E ⇒ E(1) = 0. ∎
3. **Every 2-bit error xⁱ + xʲ = xⁱ(1 + x^(j−i)) is detected iff j − i is not a multiple of the order of x mod G** (the period). ∎
4. **A random error pattern passes with probability (2^(n−k) − 1)/(2ⁿ − 1) ≈ 2⁻ᵏ.** The multiples of G of degree < n form a subspace of dimension
   n − k: 2^(n−k) − 1 nonzero ones among 2ⁿ − 1 nonzero patterns. ∎ For k = 32: **2.33 × 10⁻¹⁰**.
**Condition for 4:** "random" means every nonzero error pattern equally likely; structured errors are covered by 1-3 and the HD table.
The **Hamming distance** at length n is the smallest weight of a nonzero codeword of length ≤ n: all errors of fewer bits are detected.

### 3.2 Hamming distances computed for every CRC in the system

**Method [D].** Let p_i = xⁱ mod G. A weight-w codeword of degree d exists iff some sum of w distinct p's (including p_d) is 0. Since x is invertible
mod G, any codeword can be shifted to contain x⁰: for w = 3 find b < d with p_b = 1 ⊕ p_d (one hash lookup per d); w = 4: for each c < d find b < c
with p_b = 1 ⊕ p_c ⊕ p_d (O(n²)); w = 5: one more loop (O(n³), small n). The period is the order of x mod G (baby-step giant-step, checked minimal by
x^(order/q) ≠ 1 for every prime q dividing it). About 80 lines of C and Python, run 2027-01-01.

| CRC | G (normal form) | (x+1) \| G | period (bits) | first weight-3 / -4 / -5 codeword length | HD by data length |
|---|---|---|---|---|---|
| stock settings CRC-8 | 0x1D | no | 255 | 22 / — / — | HD 2 beyond 247 data bits |
| CRC-16/CCITT (SD lines, IDB +0x50, MaskROM download) | 0x1021 | yes | 32,767 | none (odd) / 17 / none (odd) | HD 4 up to 32,751; HD 2 beyond |
| **CRC-32/IEEE 802.3 (MUNIX)** | 0x04C11DB7 | no | 4,294,967,295 | 91,640 / 3,007 / 301 | **HD 6 ≤ 268, HD 5 ≤ 2,974, HD 4 ≤ 91,607, HD 3 beyond** |
| CRC-32C (Castagnoli) | 0x1EDC6F41 | yes | 2,147,483,647 | none / 5,276 / none | HD 6 ≤ 5,243; HD 4 beyond (to 2³¹) |
| Koopman 32K (0xBA0DC66B in his notation) | 0x741B8CD7 | yes | — | none / 16,393 / none | HD 6 ≤ 16,360; HD 4 beyond |
| **RKCRC32** | 0x04C10DB7 | yes | **714,429,611 = 7 · 23 · 73 · 89 · 683** | none / 1,082 / none | HD ≥ 6 up to 1,049 data bits (weight 6 not searched); HD 4 from 1,050 up to 714,429,579 data bits (85.2 MiB); HD 2 beyond |

Agrees with Koopman's published tables where they exist [S Koopman, DSN 2002; Koopman & Chakravarty, DSN 2004].
**Findings [D].** (1) RKCRC32 differs from IEEE in one coefficient (x¹²), which makes it divisible by x + 1 (all odd-weight errors caught) and
shortens its period; for files ≤ 85 MiB (every firmware ≤ 30 MiB) it catches every 1-, 2- and 3-bit error and every odd-weight error, random damage
passing with 2⁻³²: a sound transport check the loader never uses. (2) Stock's CRC-8 is the weak link of stock's data: a torn block passes 1 in 256,
two flips 255 bits apart always pass: one reason stock loses or mangles settings after bad power-offs (MUNIX never touches that block).

### 3.3 HD at the lengths MUNIX uses

| Record | data bits | CRC-32/IEEE | CRC-32C | Koopman 32K |
|---|---|---|---|---|
| a resource-store entry, a 32-byte record | ≤ 256 | HD 6 | HD 6 | HD 6 |
| one sector record (favourites header/log, index header: CRC over 508 B) | 4,064 | HD 4 | HD 6 | HD 6 |
| a settings slot (12 + ≤ 1,008 B) | ≤ 8,160 | HD 4 | HD 4 | HD 6 |
| an index block of 8 sectors; a 4 KiB monitor chunk | 32,768 | HD 4 | HD 4 | HD 4 |
| `main.code`, `main.data`, a module, an app (KB to MB) | 10⁵-10⁷ | HD 3 | HD 4 | HD 4 |

### 3.4 The error model decides: ≥ 32 bits per on-flash record, and CRC-32/IEEE is as good as the alternatives

**Claim [D].** For the error sources this system has, CRC-32/IEEE detects everything the alternatives detect except with probability 2⁻³²; an 8- or
16-bit check is too weak.
**Argument.** (1) After a card's ECC, residual errors are sector-shaped: a code correcting t errors with distance ≥ 2t + 1 miscorrects onto another
codeword, leaving ≥ 2t + 1 − (errors counted) wrong bits, in practice many (≥ 9 for t ≥ 4): HD 4-6 is irrelevant, only the random figure counts:
2⁻⁸ for CRC-8, 2⁻¹⁶ for CRC-16, 2⁻³² for all three 32-bit candidates. (2) Errors made outside the card's ECC are 1-2-bit flips (SRAM upsets in our
buffers, a stuck bus bit, DMA mishaps) or whole-word damage: CRC-32/IEEE catches **all** 1-3-bit errors in any record ≤ 91,607 bits (11.2 KiB) and
all 1-4-bit errors ≤ 2,974 bits (371 bytes); every non-blob record is shorter than 11.2 KiB. (3) SD transfer errors pass the per-line CRC-16 with
2⁻¹⁶, then ours with 2⁻³²: 2⁻⁴⁸ in series (independence holds: different polynomials over different groupings). (4) Switching needs a second 1 KB
table (no CRC instruction, F.010904-4) or rewriting every stored format: zero gain by (1)-(3). ∎
**What would break it.** A card ECC failing into few-bit residues (t ≤ 1), or a bus fault flipping exactly 3-5 chosen bits in long blobs; neither is
known [U]. If found, the blob CRCs (HD 3) switch first, to CRC-32C (HD 4 to 2³¹ bits).

### 3.5 The undetected-error budget

P(an accepted corrupt record) = Σ (reads of corrupted records) × 2⁻³². Worst case for the settings ring: all 32 slots corrupt at every open, 20 boots a
day for 10 years = 2.3 × 10⁶ corrupt reads → **5.4 × 10⁻⁴ over the life** [D]; the realistic figure is orders smaller. No record needs more than 32 bits
of check value **against accidents**.

### 3.6 What a CRC cannot know: magics and self-identifying fields

A magic types a sector, the CRC protects it [D]: 32 bits; never 0x00000000 or 0xFFFFFFFF (zeroed and erased flash); the CRC covers the magic and every
header field (then the Hamming distance between two magics is irrelevant: MXFV and MXFL differ in 3 bits). A CRC answers "were these bytes written
together?", not "is this the newest?" (a sequence that only grows, checked against every other copy), "the right place?" (the record's index in its
structure), "depends on what?" (the sequence of the record it extends), "the right object?" (identity of the volume or file), "the right build?" (the
image's build id, F.010904-8).

### 3.7 Theorem: a CRC is affine over GF(2), so it is no integrity check against anyone

**Claim.** For any CRC with generator g of degree n and any message m, an adversary can change m arbitrarily and restore any chosen CRC value by choosing
n consecutive bits.
**Proof [D; Stigge, Plötz, Müller, Redlich, "Reversing CRC — theory and practice", HU Berlin 2006].** CRC(m) = (m(z)·zⁿ + I(z)) mod g(z) ⊕ X for constants
I, X (init, xorout) is affine over GF(2): CRC(a ⊕ b) = CRC(a) ⊕ CRC(b) ⊕ CRC(0) for equal lengths. The map from an n-bit window at a fixed position to the
CRC is a linear map on GF(2)ⁿ given by multiplication by zᵏ mod g, which is invertible because g has a nonzero constant term (z is a unit mod g). So for
any target there is exactly one window value. ∎
**Consequences.** CRCs (RKCRC32 of images, CRC-32 of settings slots, the monitor's CRC) detect accidents only. A check against a party uses a MAC
(HMAC-SHA-256/128: forgery ≤ q · 2⁻¹²⁸ + PRF advantage, F.010904-10) or a signature (A1.09.05). Where the question is **identity** ("is this exactly
the file Hidizs published / we built?") SHA-256 is needed: the official-image list, a signed manifest listing each blob's SHA-256, app containers
(F.010904-9). Whether MUNIX-written files on user-writable volumes also get a device-keyed MAC is C-42 (the key's life cycle is an open decision); the algebra here
holds either way.

### 3.8 Costs, and the loader's own check

At T-144 (core A 144 MHz) with CRC-32 ≈ 11 cycles/B (byte table) and SHA-256 ≈ 79 cycles/B (F.010904-5) [D]:

| Check | bytes | read time (19.8 MB/s) | CRC-32 | SHA-256 |
|---|---|---|---|---|
| settings ring open (32 slots) | 32 KiB | 1.7 ms | 2.5 ms | — |
| favourites open (2 headers + 30 log sectors) | 16 KiB | 0.8 ms | 1.3 ms | — |
| first stage: `main.code` + `main.data` (~400 KB) | 400 KB | 20 ms | 31 ms | 219 ms |
| scrub one MUNIX slot (~4 MiB used) | 4 MiB | 0.21 s | 0.32 s | 2.3 s |
| verify a stock image before install (28 MiB) | 28 MiB | 1.5 s | 2.2 s | 16 s |

With a nibble table (≈ 15 cycles/B) the CRC column grows by ≈ 36 %; at 200 MHz + response the cycle counts change with the regime (A1.02.02 R.010202-2),
so the table is not converted by the clock ratio. Read and CRC overlap when the CRC runs on the DMA'd buffer behind the next read. Consequence: CRC-32 at
boot and in the scrub; SHA-256 once per install. **The loader's check as a code [D]:** header == copy detects any damage confined to one of the two
512-byte sectors with certainty, passes identical damage to both and a stale identical pair; it covers 1,024 of up to 31 million bytes (F.010904-7).
The gap is closed from inside by a first-stage self-check (B3.01.04).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010904-1 | Post-ECC errors are sector-shaped, so only the random escape 2⁻ᵏ matters: every on-flash record needs a ≥ 32-bit check value; 8- and 16-bit checks pass torn blocks 1 in 256 / 65,536. Identity questions need a hash (SHA-256), not a CRC | § 3.2-3.5 | RAM 4 B per record · code: one table-driven CRC (64 B or 1 KiB table) · cycles 11-15 per byte checked · battery: proportional (≈ 2.5 ms of core A per settings open) | 1-in-256 acceptance of torn blocks (stock CRC-8) | SETTLED (forced by F.010904-1 and the § 3.4 error model) · the choice of polynomial: C6.04.02 CRC-32/IEEE choice |
| R.010904-2 | A CRC cannot tell erased, stale, misplaced or foreign bytes from current ones: every record needs a typed 32-bit magic (≠ 0 / ~0), version, bounded length, a CRC over all of it, and a sequence or place field binding it to its structure | § 3.6 | RAM ≈ 12-16 B per record · code: compares at open · cycles ≈ 10 per record + CRC · battery 0 | stale, misplaced or erased sectors taken as current | SETTLED (forced by F.010904-1 with A1.02.09 § 3.3) · the choice: C6.04.04 self-identifying records |
| R.010904-3 | A CRC is affine: it is never an authentication; checks against a party need a MAC or a signature, and nothing CRC-checked may be called "verified" | § 3.7 | RAM 0 · code 0 (a wording rule) · cycles 0 · battery 0 | forgery with n chosen bits | SETTLED (forced by § 3.7 proof) · the choice: C11.04.07 CRC is not integrity; MAC policy C-42 |
| R.A10904-1 | Long blobs have only HD 3 under CRC-32/IEEE (vs HD 4 to 2³¹ bits under CRC-32C): if a few-bit residue mechanism is ever found, blob CRCs must change first | § 3.4 "what would break it" | RAM 0 · code +1 KiB table if switched · cycles 0 · battery 0 | HD 3 on long blobs | WORKING ([U] mechanism) · the choice: C6.04.01 Hamming distances |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010904-1 | Erased (0xFF) or zeroed sector | rejected at the magic before any CRC | — |
| E.010904-2 | Torn record whose bytes happen to pass the CRC | probability 2⁻³²; carried as the residual in every proof (A1.09.09) | — |
| E.010904-3 | Valid CRC, older record (lost write) | only a sequence number tells | — |
| E.010904-4 | Valid CRC, wrong place (misdirected) | place field | — |
| E.010904-5 | Identical damage to the loader's header and copy (stale pair) | loader accepts; the first stage checks its own bytes | — |
| E.010904-6 | A crafted file with a correct CRC (card written by a computer) | readers are total for any bytes (every count and walk bounded, places recomputed); the CRC proves nothing about the writer | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010904-1 | CRC on the DMA'd buffer behind the next read | time: read and CRC overlap (4 MiB scrub ≈ 0.32 s instead of 0.53 s at 144 MHz) | RAM: a second buffer (e.g. 4 KiB) · code 0 · cycles 0 · battery: shorter active time | C6.06.09 scrub | WORKING [D] |
| O.010904-2 | Keep one CRC polynomial (CRC-32/IEEE) and one table | code/RAM: no second 1 KiB table | RAM 0 · code 0 · cycles 0 · battery 0 | C6.04.02 | WORKING [D] |
| O.010904-3 | CRC table in the data RAM | cycles: ≈ 12 % fewer than with the table in the code RAM | RAM 0 (placement) · code 0 · cycles: the gain · battery 0 | C2.00.02 bank roles | WORKING [E] |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010904-1 | stock settings | torn block passes CRC-8 (1 in 256) | none | — | MUNIX never reads or writes that block |
| C.010904-2 | any record whose CRC is computed over damaged RAM | end-to-end gap | end-to-end CRC (A1.02.04 § 3.5) | reload from flash | C6.04.05 end to end |
| C.010904-3 | an image or record deliberately altered with its CRC restored | affine CRC (§ 3.7) | none by CRC | — | MAC/signature; totality |

## 8. Protection and security

CRCs defend against accidents only (§ 3.7). Against K1 (card-file authors) and K4 (a computer over USB mass storage), MUNIX's own files rely on totality
and bounds and, if C-42 chooses it, a device MAC. Against K3/K6/K7 nothing stored can be authenticated at boot (no root of trust, C11.04.04); signatures
help only at install (A1.09.05). The weakest path against any CRC-protected structure is any writer of the medium: it can recompute the CRC. CRC-based
code scans detect upsets and bugs, never an attacker who can also rewrite the expected value. **Persistence:** a forged record persists until
overwritten.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Are the computed HD tables reproducible? | T.01.908-H — rerun the weight-3/4/5 search and period computation for all six polynomials with an independent implementation | the table of § 3.2 exactly | any difference → examine both implementations before relying on either | R.010904-1 |
| A CRC or hash unit on the chip? | none needed (the TRM block list shows none, F.010904-4) | — | — | O.010904-2 |

## 10. Cross-links

- **Up:** coding theory (Peterson & Weldon; Koopman) is textbook, not a document of this tree.
- **Down:**
  - C6.04.01 Hamming distances of every CRC in the system — HD per record length, applied to the stores.
  - C6.04.02 One check per use: CRC-32/IEEE for records, SHA-256 only for identity, no MAC assumed — chooses the one polynomial and states "no MAC on flash records" (C-42 position).
  - C6.04.03 RKCRC32, the container's check value — the image trailer CRC and where it is checked.
  - C6.04.04 Records that say what, where, when and for whom they are — magic, version, length, sequence, place.
  - C6.04.06 The undetected-error budget, per store and per year — the 2⁻³² residual summed over a life.
  - C11.04.07 CRC is not integrity: the affine proof; HMAC or a signature against a party — the affine theorem applied to security claims.
  - [B3.01.04 Start-stage self-check and the manifest build id](../../startup/03-start-stage/04-self-check.md) — the first stage checks its own bytes, closing the loader's gap.
- **Sideways:**
  - [A1.09.05 Cryptographic primitives: hashes, MACs, signatures and constant time on a cacheless core](05-cryptographic-primitives.md) — hashes, MACs and signatures for checks against a party.
  - [A1.09.09 Crash consistency: persistence models and atomicity by copies and logs](09-crash-consistency.md) — the 2⁻³² residual carried through every crash proof.
  - [A1.02.04 SRAM soft errors](../02-memory-physics/04-sram-soft-errors.md) — the code scan and end-to-end CRC against upsets.

## 11. Sources

- Peterson & Weldon, *Error-Correcting Codes* 2nd ed. 1972; Koopman, DSN 2002; Koopman & Chakravarty, DSN 2004; Stigge et al., HU Berlin 2006;
  Bellare, CRYPTO 2006.
- SD Physical Layer Simplified Specification 3.01 §§ 4.3.4, 4.5 (not held: [S SD301]); Arm DDI 0403E; RKNanoD TRM V1.0 ch1.
- munix@8e4d7b4: soc/rknanod/src/crc32.c, kernel/guard/src/guard.c, kernel/guard/include/munix/kguard.h, services/cfgstore/, services/favs/favs.c,
  services/library/index/idxfile.c, services/res/include/munix/res.h, tools/mkimage.py; ap30-recovery (public release).
- Device record: REC:M6b (2026-11-30).
