# A1.09.05 Cryptographic primitives: hashes, MACs, signatures and constant time on a cacheless core

> A1.09.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What do hashes, MACs and signatures cost on this core, what security do they give, and which code may handle secrets?
**Answer.** SHA-256 costs **≈ 2,200 cycles per 64-byte block (≈ 34 cycles/B) hand-scheduled, 80-120 cycles/B in portable C**: a 256 KiB image hashes in 62-218 ms at
144 MHz. HMAC-SHA-256/128 bounds forgery by q · 2⁻¹²⁸ plus the PRF advantage. For signature **verification** (the only operation on the device): Ed25519 (2-5 M cycles
optimised, 10-50 M portable, 3-6 KB) or hash-based LMS-W4 (≤ 1,060 compressions = 2.3-8.2 M cycles, ≈ 1 KB, but the **signer** is stateful); ECDSA adds a nonce hazard
and nothing else. With no cache, no speculation and uniform SRAM rows, the only data-dependent timings are early-terminating long multiplies and divides, branches and
the RAM an address falls in: **constant-time code for secrets** bans secret-dependent branches, long multiplies and divides on secrets, and tables straddling a RAM
boundary. A verifier holds no secret, so variable-time bignum is fine there.
**Status:** costs [D]/[S]/[E] (device measurement T.14.012-W); the scheme an open decision, the floor an open decision.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010905-1 | Data-dependent timing on the Cortex-M3 r2p0: `UMULL`/`SMULL` 3-5 ("ABS(inputs) < 64K terminates early"); `UMLAL`/`SMLAL` 4-7 (signed one longer); `MUL` 1, `MLA`/`MLS` 2, fixed; `SDIV`/`UDIV` 2-12 ("when dividend and divisor are similar in size, divide terminates quickly"); a branch not taken 1, taken 2-4 (refill 1-3 by target width and alignment); `IT` folding 0-1; loads 2 for the first, +1 per extra in `LDM`; an unaligned access split in two; exception entry 12 cycles, tail-chain 6. (home: [A2.01.02 Pipeline, buses and the timing model](../../chip/01-cortex-m3-cores/02-pipeline-and-timing-model.md)) | [V] | DDI 0337H t3-1 and notes a-c; DDI 0337G t18-1 notes a-e, §§ 5.5-5.6 |
| F.A10905-1 | Which RAM an address falls in changes its cost: own RAM load 1.24 cycles at 48 MHz, 2.27 at 200 MHz with the response cycle; core A → HIGHRAM 7.76-9.37 at 48 MHz, 11.76-14.51 at 200 MHz; a collision with another master on the same port adds a slot. (home: [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md)) | [M REC:T10 2026-12-21/22, core A 48 / 200 MHz, one unit, room temperature] | REC:T10 rows A, F1-F4 |
| F.010905-2 | The M3 has no cache, no branch predictor with history, no out-of-order execution and no speculative data access; it fetches branch targets speculatively only | [V] | DDI 0337G ch2, ch12, ch18 |
| F.010905-3 | Each RAM has one AHB port and one SRAM converter in front of all its macros; an SRAM read takes the same time for every row. (home: [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../../chip/02-bus-matrix-and-bridges/01-topology.md)) | [V] fig · [D] uniform row timing | RKNanoD TRM V1.0 fig 12-1, § 12.2 |
| F.010905-4 | SHA-256 uses only 32-bit ADD, EOR, AND, BIC/ORN, ROR (all 1 cycle) and loads at indices fixed by the round number | [V] + [D] | FIPS 180-4 § 6.2 |
| F.010905-5 | munix@8e4d7b4 links a portable SHA-256 (1,522 B of code in the linked image) and checks an app's hash by OR-accumulating the XOR of all 32 bytes, testing once; a device MAC routine measured 266 B; the C SHA-256 at -Os is estimated at 80-120 cycles/byte (size measured, speed not) | [V] code · [S] size and speed estimate | munix@8e4d7b4 services/apps/sha256.c, services/apps/app_loader.c:23-33; our size estimate |
| F.010905-6 | SHA-256 ≈ 1.65 µs/byte at 48 MHz = 79 cycles/byte in the emulator | [E] | our emulator measurement |
| F.010905-7 | Ed25519 (RFC 8032): 32 B public key / 64 B signature; optimised assembly on a Cortex-M4 ≈ 720 k cycles (STM32F407, signed-comb paper); the M3 lacks `UMAAL` and its long multiplies take 3-7 cycles with early termination | [S] · [V] | signed-comb Ed25519 paper; DDI 0337G t18-1 |
| F.010905-8 | LMS/HSS (RFC 8554; NIST SP 800-208), LMOTS_SHA256_N32_W4, tree height 10: 56 B public key / ≈ 2.5 KB signature; p = 67 Winternitz chains, w = 4; 1,024 signatures per tree; each one-time key may be used once | [S] | RFC 8554 parameter tables; NIST SP 800-208 |
| F.010905-9 | HMAC-SHA-256 truncated to 128 bits: forgery ≤ q · 2⁻¹²⁸ plus HMAC's PRF advantage | [S] | Bellare, CRYPTO 2006 |
| F.010905-10 | Internal flash read with DMA: 19.8 MB/s | [M REC:M6b, one unit] | REC:M6b |
| F.010905-11 | The only secrets the kernel could create are a device MAC key K_dev (32 B) and an epoch key HMAC(K_dev, build id or format version); signing private keys never live on a player or on the builder site | [D] | § 3.4; C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7 |
| F.010905-12 | No OTP, eFuse, TRNG, crypto engine or unique ID on the chip. (home: [A2.28.01 What the chip lacks for security](../../chip/28-absent-security-hardware/01-what-the-chip-lacks.md)) | [V] (absence in every chapter) | RKNanoD TRM V1.0 chs 1-3 (block list, address map) |

## 3. Derivation

### 3.1 SHA-256 on this core
**Statement.** One compression costs ≈ 2,200 cycles hand-scheduled (≈ 34 cycles/B), 2,200-7,700 cycles including portable C.
**Derivation [D from F.010905-1, -4].** 64 rounds, each ≈ Σ1 (3 ops, ROR folded into EOR via the barrel shifter), Ch (3: AND, BIC, EOR), Σ0 (3), Maj (3-4), 6 adds,
2-3 loads (K[t], W[t]): ≈ 22-26 cycles with register pressure (8 state words + temporaries exceed the 13 free registers: some spills). Message schedule 48 × ≈ 14.
Total ≈ 64 × 24 + 672 ≈ **2,200 cycles per block ≈ 34 cycles/B**. Portable C at -Os: 80-120 cycles/B (F.010905-5; emulator 79, F.010905-6). So **34-120 cycles/B,
2,200-7,700 per compression**. A 256 KiB image takes 9-31 M cycles = **62-218 ms at 144 MHz** (T-144), against 13 ms to read it (F.010905-10); 4 MiB ≈ 2.3 s at
144 MHz at 79 cycles/B. ∎ *Condition:* code and data in own RAM below the 150 MHz response-cycle switch (the counts above); at 200 MHz with the response cycle every load
costs ≈ 2.27 instead of ≈ 1.24 cycles (F.A10905-1), so the cycle count rises and the time is not 144/200 of the 144 MHz figure: re-measure (T.14.012-W).

### 3.2 Constant time on a cacheless in-order core
**Statement.** On this core, code is constant-time for a secret iff it has no secret-dependent branch, no secret operand to an early-terminating instruction, and no
secret-dependent address that can cross a RAM or alignment boundary.
**Derivation [D].** By F.010905-1..-3 and F.A10905-1 time is a function of the instruction stream, the memory each access hits and other masters. The listed sources are the only
data-dependent terms. No transient-execution leaks exist: Spectre-class attacks need speculative loads whose effect persists in a cache an attacker can probe (Kocher et
al., IEEE S&P 2019); the M3 executes nothing transiently and has no data cache. A table lookup T[secret] on a cached CPU leaks which line was loaded (Bernstein 2005);
here one port and uniform row timing make it cost the same for every index **if the table lies wholly in one RAM, word-aligned, not across a RAM boundary**; contention
adds noise that depends on other masters, not on the index. ∎ SHA-256 and HMAC satisfy this by construction (F.010905-4). A MAC tag compare must not exit early
(OR-accumulate the XOR of all bytes, test once, as F.010905-5's app check does): an early-exit compare leaks the first wrong byte's position and allows forgery in
16 × 256 tries instead of 2¹²⁸ (the classic remote MAC-timing attack), if the forger can time it. If a multiply on secrets is ever needed: 1-cycle `MUL` on 16-bit
halves. *Condition:* no other bus master is controlled by the attacker in lock-step with the key code.

### 3.3 Signature verification: costs

| Scheme | public key / signature | verify cost on this M3 | time at 144 MHz | verifier code | signer-side hazard | mark |
|---|---|---|---|---|---|---|
| **Ed25519** (RFC 8032) | 32 B / 64 B | M4 asm ≈ 720 k cycles; no `UMAAL` and 3-7-cycle long multiplies → 2-5 M cycles optimised, 10-50 M portable C | 14-35 ms / 69-347 ms | 3-6 KB with SHA-512 | none (deterministic nonces) | [S], [D est] |
| ECDSA P-256 | 64 B / 64 B | same order or slower; needs a modular inversion | — | larger | a repeated or biased nonce leaks the private key (the 2010 console-signing failure) | [S] |
| **LMS/HSS**, LMOTS_SHA256_N32_W4, h = 10 | 56 B / ≈ 2.5 KB | 67 chains × ≤ 15 hashes of a 55-byte input (1 compression each) + ≈ 35 compressions for the key hash + 10 tree hashes ≈ **≤ 1,060 compressions = 2.3-8.2 M cycles** | 16-57 ms | ≈ 1 KB over the linked SHA-256 | **stateful**: each one-time key used once; restoring an old backup of the signer's state and signing again breaks security; 1,024 signatures per tree | [S] params; [D] |
| LMS W8 | 56 B / ≈ 1.4 KB | 34 chains × ≤ 255 ≈ 8,700 compressions ≈ 19-67 M cycles | 0.13-0.47 s | ≈ 1 KB | same | [D] |

[D from RFC 8554 (p = 67, w = 4) and § 3.1.] The verifier holds no secret, so variable-time code is acceptable there; time is uncritical (once per update). LMS-W4
fits the chip best (faster than portable Ed25519, a third of the code, reuses SHA-256, quantum-safe as a bonus); Ed25519 is operationally safer (no signer state to
lose): the trade is an open decision's. Either way a small **manifest** is signed, not the image: magic, format version, image version, security floor, build id, image length,
SHA-256 of each 64 KiB block of header + body (16-byte prefixes suffice under a full-hash root: 0.02 % of the size), SHA-256 of the whole image, signer key id, and a
signature over all preceding fields.

### 3.4 Where a primitive can mean anything here
**Statement.** A signature or MAC protects only against parties who cannot also rewrite the checker or read its key.
**Derivation [D].** No boot-time check can refuse an image from a party that can write the loader's area, and every party with its own write path to FW1 can write it;
no storage keeps a key from K3/K6/K7 (F.010905-12). So signatures help at **install** (computer tools: 0 B on the device; an updater app: 3-8 KB, against a file
dropped by K4 or on a card by K1), and MACs help against **other writers of the card** (K1, K4), never against K3/K6/K7. Anti-rollback cannot be enforced against
K3/K6/K7 (no monotonic counter); a security floor with an on-device downgrade prompt stops K4/K1 replays. **Verify the bytes you write:** hash each block once
in RAM and write that RAM copy, so a computer changing the file on a writable LUN between check and write changes nothing written (TOCTOU). The theorems' homes:
C11.04.04 No boot-time authenticity: the theorem and its consequence, C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7, C11.04.06 Manifest and rollback: the security floor and the downgrade prompt.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010905-1 | Branches, long multiplies, divides and cross-RAM addresses are the only data-dependent timings (§ 3.2): code that handles key material must have no secret-dependent branch, no `UMULL`/`SMULL`/`UMLAL`/`SMLAL`/`SDIV`/`UDIV` on secrets, no secret-dependent address that can cross a RAM or alignment boundary, and tags compared with an OR-accumulator (no early exit); a build check over the key functions' disassembly enforces it. The rule: C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM. | § 3.2; F.010905-1, F.A10905-1 | RAM 0 · code 0 (build check) · cycles ≈ 32 per 32-byte compare (no early exit) · battery 0 | tag forgery in 16 × 256 tries where timing is observable | SETTLED (forced by F.010905-1, F.010905-2) |
| R.010905-2 | A boot check cannot stop a party that writes the loader's area or FW1 (§ 3.4): signature verification belongs in the install path (the updater app and the computer tools), never in the kernel's boot path. The scheme and the place: C11.04.04 No boot-time authenticity: the theorem and its consequence, C11.04.05 Signature scheme: where signing means something, cycle counts, sizes, and the choice. | § 3.4 | RAM 0 · code 0 in the kernel (3-8 KB in the updater app) · cycles 0 at boot · battery 0 | wasted bytes, false assurance | SETTLED (forced by F.010905-12) |
| R.010905-3 | A file on a writable LUN can change between check and write, and hashing a whole image costs 62-218 ms at 144 MHz: sign a manifest of per-block SHA-256 values, not the image, and write exactly the RAM copy that was checked. The manifest: C11.04.06 Manifest and rollback: the security floor and the downgrade prompt. | § 3.3, § 3.4 | RAM one 64 KiB block buffer (or smaller blocks) · code ≈ 200 B · cycles 34-120 per byte once · battery ≈ 0.2 s awake per 4 MiB at 144 MHz | slow verification; TOCTOU through a writable LUN | WORKING |
| R.010905-4 | ECDSA leaks the key on a repeated nonce and gives nothing over Ed25519 here; LMS needs signer state: the scheme is Ed25519 or LMS-W4, never ECDSA. The choice: C11.04.05 Signature scheme: where signing means something, cycle counts, sizes, and the choice. | § 3.3 | RAM ≈ 0.5-1 KiB verify state · code 3-6 KB (Ed25519) or ≈ 1 KB (LMS-W4) in the updater · cycles 2-50 M per verify · battery negligible (once per update) | nonce-reuse key leak (ECDSA); lost signer state (LMS) | an open decision |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010905-1 | A cipher or bignum with a secret is added later | R.010905-1 applies; the build check flags it | — |
| E.010905-2 | A key table placed across a RAM boundary | lookup timing depends on the index (different port costs): never | — |
| E.010905-3 | LMS signer state restored from a backup | a one-time key reused: forgeries possible; the signer keeps a never-rolled-back counter (e.g. on a hardware token) | — |
| E.010905-4 | 1,024 LMS signatures used up | a new tree / HSS level; the tools carry the current and the next public key | — |
| E.010905-5 | A file changed on a writable LUN between hash and write | the written bytes are the checked RAM copy | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010905-1 | Hand-scheduled SHA-256 | 80-120 → ≈ 34 cycles/B (2.4-3.5×) | RAM 0 · code ≈ +0.5-1 KiB [D] · cycles −46-86 per byte · battery saves ∝; maintenance | C11.04.06 Manifest and rollback: the security floor and the downgrade prompt | PENDING T.14.012-W |
| O.010905-2 | LMS-W4 instead of Ed25519 | ≈ 1 KB instead of 3-6 KB; 16-57 ms instead of 14-347 ms at 144 MHz | RAM ≈ 0.5 KiB · code −2-5 KB · cycles −2-42 M per verify · battery negligible; signer state management | C11.04.05 Signature scheme: where signing means something, cycle counts, sizes, and the choice | an open decision |
| O.010905-3 | Hash each 64 KiB block while the next is read | hash time hidden behind 19.8 MB/s reads where the CPU allows | RAM +64 KiB (a second buffer) or smaller blocks · code ≈ 50 B · cycles 0 extra · battery: shorter awake time | C11.04.06 Manifest and rollback: the security floor and the downgrade prompt | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010905-1 | the signing key's security | LMS state rollback, ECDSA nonce reuse | none on the device | rotate to the next key (the tools carry it) | R.010905-4 |
| C.010905-2 | an installed image | TOCTOU between check and write | — | reinstall | R.010905-3 |

## 8. Protection and security

Attackers: K1 (card files) and K4 (a computer over mass storage) are what these primitives address; K3/K6/K7 are out of reach by theorem (§ 3.4). Timing observers:
a K2 app has only coarse clocks (system calls, its own counting loop) and no access to key code; K4 sees USB latencies; K7 could record a power trace but reads the key
from flash more cheaply, so no power-analysis countermeasures are justified. The constant-time rules therefore cost nothing on the device and protect the one compare
a forger could time (C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM). Nothing here persists beyond the keys themselves; a broken signing key persists until rotated (C.010905-1).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| SHA-256 speed on the device | T.14.012-W: time the linked SHA-256 over 64 KiB in SYSRAM0 at 144 MHz (and at 200 MHz with the response cycle) with TIMER, code in SYSRAM1 | 80-120 cycles/B (C, -Os); a hand-scheduled version ≈ 34 | > 150 → MAC open-time and updater budgets revisited | O.010905-1 |
| Verification cost of Ed25519 (portable and optimised) and LMS-W4 on this core | T.01.910-E: run both verifiers in the emulator on a real manifest (cycle counts) | Ed25519 10-50 M (portable) / 2-5 M (optimised); LMS-W4 2.3-8.2 M | outside these ranges → revise an open decision's table | U12 |
| Which multiply operand terminates early | T.02.079-W ([A1.09.01 Fixed-point arithmetic](01-fixed-point.md)) | one operand governs | both | R.010905-1's detail |

## 10. Cross-links

- **Up:** [A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](04-error-detection-codes.md) — a CRC detects faults, not forgeries; [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../02-memory-physics/03-single-port-arbitration.md) — one port per RAM, hence uniform timing inside one RAM; [A1.09.01 Fixed-point arithmetic](01-fixed-point.md) — multiply timings
  and early termination.
- **Down:** C11.04.05 Signature scheme: where signing means something, cycle counts, sizes, and the choice — the signature scheme; C11.04.06 Manifest and rollback: the security floor and the downgrade prompt — the manifest and the version floor; C11.04.04 No boot-time authenticity: the theorem and its consequence — no boot-time authenticity;
  C11.04.07 CRC is not integrity: the affine proof; HMAC or a signature against a party — CRC is not integrity; C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM — side channels and the constant-time rule; C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7 — keys and where they can live.
- **Sideways:** [A1.09.06 Entropy: min-entropy, physical sources on the RKNanoD, conditioning and health tests](06-entropy.md) — entropy for key generation, conditioned by SHA-256.

## 11. Sources

- Arm DDI 0337H t3-1; DDI 0337G t18-1, ch2, ch5, ch12, ch18; FIPS 180-4 § 6.2; RFC 8032; RFC 8554; NIST SP 800-208; RKNanoD TRM V1.0 chs 1-3, fig 12-1; REC:T10,
  REC:M6b; munix@8e4d7b4 services/apps/sha256.c, services/apps/app_loader.c.
- Secondary: Bellare, CRYPTO 2006; Kocher et al., IEEE S&P 2019; Bernstein 2005 (cache-timing); signed-comb Ed25519 on Cortex-M4 (STM32F407).
