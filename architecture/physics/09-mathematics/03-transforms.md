# A1.09.03 Transforms: MDCT, FFT and polyphase synthesis in fixed point

> A1.09.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What do the audio codecs' transforms cost on a Cortex-M3 without FPU or SIMD, and how precise must a fixed-point implementation be?
**Answer.** Every MDCT codec's inverse transform is a **DCT-IV of size N** plus a fixed unfolding, and a DCT-IV is **one N/2-point complex FFT** between a pre- and
a post-twiddle (§ 3.1). So IMDCT cost = N complex rotations + one N/2 FFT: radix-2 ≈ 31 cycles per butterfly, radix-4 ≈ 80 per 4-point butterfly (25 % fewer
multiplies); an AAC long-block IMDCT at 44.1 kHz stereo costs 6-8 % of core B at 100 MHz (4-5 % at 144 MHz). For MP3 the dominant cost is the **polyphase
synthesis**: ≥ 512 multiply-accumulates per slot and channel, 8-12 % of core B at 100 MHz (§ 3.3). A fixed-point FFT with 32-bit data, ≥ Q30 twiddles and ½
scaling per stage keeps ≥ 143 dB at N = 1024; 16-bit data gives 46-60 dB and ~14-bit twiddles ~75 dB, both excluded from decoding. ISO's MP3 "full accuracy"
forbids, as a default, any engine emitting 16-bit samples with 1-2 LSB of error.
**Status:** WORKING (the identity and the accuracy proofs [D]; cycle figures [D] from instruction timings, device calibration pending).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010903-1 | munix@8e4d7b4 computes the 36-point MP3 IMDCT as an 18-point DCT-IV unfolded (9 complex pairs, a 3 × 3 FFT, about 100 multiplications instead of 324), and CELT's IMDCT as a DCT-IV through an N/2-point complex FFT | [V] | munix@8e4d7b4 coreb/modules/mp3/mp3.c:700-704, :741; coreb/modules/opus/celt_mdct.c:20-28 |
| F.010903-2 | Block structure (public standards): MP3 long block 18 coefficients per subband (N/2 = 9 = 3 × 3), short 6 × 3 windows; AAC-LC 1024 / 128 (FFT 512 / 64: powers of two); Vorbis 32-4096 (16-2048); Opus CELT 120 / 240 / 480 / 960 (FFT 60 / 120 / 240 / 480 = 15 · 2ᵏ, not a power of two) | [S] | ISO/IEC 11172-3, 13818-3, 14496-3; RFC 6716 (published structure only) |
| F.010903-3 | MP3 synthesis per time slot and channel: 64 matrixing values V from 32 subband samples, 16 such vectors kept, 32 PCM outputs as 16-tap windowed sums with 512 window coefficients D[i] | [S] | ISO/IEC 11172-3 annex B (Figure A.2, table 3-B.3), as restated in munix@8e4d7b4 coreb/modules/mp3/mp3.c:834-843 |
| F.010903-4 | munix@8e4d7b4 computes the 64 V values as a 32-point DCT-II read with its symmetries (V[32 − j] = −V[j], V[64 − j] = V[32 + j]) by Lee's recursive even/odd split (≈ (N/2) log₂ N = 80 multiplies instead of 2,048); outputs j and 32 − j share every V load (a tap pair = 6 loads + 4 `SMLAL`, hand-written Thumb-2) | [V] | munix@8e4d7b4 coreb/modules/mp3/mp3.c:777, :834-915; Lee, IEEE Trans. ASSP 32(6) 1984 |
| F.010903-5 | CELT n = 960 (prime-factor 15 × 32): about 60 k instructions and 95 k cycles per block (qemu instruction counts, a crude cycle model); it was about 146 k instructions and 200 k cycles with the earlier radix-5/3/4/2 FFT; CELT IMDCT at 48 kHz stereo ≈ 10.1 MHz of core B (25.3 MHz before) | [E] | munix@8e4d7b4 coreb/modules/opus/celt_mdct.c:33-35; our audio notes |
| F.010903-6 | Emulator profile before the speed work: synthesis 48 % of 77 % = 37 % (window 34 %, DCT 14 %); after the shared-load kernel the whole MP3 decoder is at 37 % of core B at 100 MHz on the hardest 320 kbit/s file; no device figure yet | [E] | REC:M8b (munix@8e4d7b4) |
| F.010903-7 | ISO/IEC 11172-4 "full accuracy": RMS error < 2⁻¹⁵/√12 and no sample error > 2⁻¹⁴, relative to ±1 full scale | [S] | ISO/IEC 11172-4, as quoted in REC:M8b part 3 (munix@8e4d7b4) |
| F.010903-8 | munix@8e4d7b4's MP3 decoder outputs 27-bit samples; RMS 0.208 and maximum 0.237 of the full-accuracy limits on its 320 kbit/s case (host tests) | [E] | REC:M8b (munix@8e4d7b4) |
| F.010903-9 | SYNTH accelerator: 16-bit PCM output, 1-2 LSB error; IMDCT36 returns the transform of Q28 input scaled by 2⁻¹² (a Q16 result, 99.99 % within 1 LSB); the HIFIACC FFT's twiddles are "about 14 bits"; IMDCT36 modes 1 and 3 differ by 16× in output level. (homes: [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../../chip/27-synth/01-synth-block.md), [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../../chip/26-imdct36/01-imdct36-block.md), [A2.25.01 HIFIACC: the block and its modes](../../chip/25-hifiacc/01-block-and-modes.md)) | [S] | a sister player's RKNanoD study, inferred from its stock code |
| F.010903-10 | MP3 clamps \|v\| at 8206 before the transform, skips subbands above the last nonzero line (their output is the overlap, then zero), and keeps one overlap buffer ov[2][32][18] in Q26 for both block sizes | [V] | munix@8e4d7b4 coreb/modules/mp3/mp3.c:127, :464-465, :924-940 |
| F.010903-11 | `SMULL` 3-5 cycles, `SMLAL` 4-7 (the r2p0 TRM's table; the group row elsewhere reads 3-7 with MLAL 4-7 and signed MLAL one cycle longer); no device measurement yet. (home: [A2.01.04 Multiply, divide and the arithmetic the core has](../../chip/01-cortex-m3-cores/04-multiply-divide.md)) | [V] | DDI 0337H t3-1; DDI 0337G t18-1 note c ([A1.09.01 Fixed-point arithmetic](01-fixed-point.md) F.010901-1) |
| F.010903-12 | A core-B access across the bridge costs 6-15 cycles depending on the clock pair: core B → SYSRAM0 load/store 9.41 / 8.65 at core B 48 MHz and 7.26 / 5.76 at 100 MHz; at 200 MHz with the response cycle load 10.4 / store 8.7; core-B APB load 12.4 cycles at 48 MHz, 12.1 at 100 MHz. SYNTH's registers are assumed to cost the same class of crossing [D]. (home: [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md)) | [M REC:T10 rows G1-G3, 2026-12-21/22, one unit, room temperature] · [D] SYNTH | REC:T10 (munix@8e4d7b4) |

## 3. Derivation

### 3.1 The MDCT family in one identity
**Statement.** The inverse MDCT of N coefficients equals a DCT-IV of size N followed by a fixed unfolding with sign changes; a DCT-IV of even size N equals one
N/2-point complex DFT between two twiddle rotations.
**Sketch [D; Britanak, Yip & Rao, *Discrete Cosine and Sine Transforms*, 2007].** The inverse transform without window is y[n] = Σ_{k=0}^{N−1} X[k]
cos(π/N (n + ½ + N/2)(k + ½)), n = 0 … 2N − 1, overlap-added with the neighbours (time-domain aliasing cancellation). The 2N outputs are the DCT-IV outputs c[m]
and their mirror images c[2N − 1 − m] = −c[m]. For the DCT-IV: pair a[j] = X[2j] + i·X[N − 1 − 2j], rotate by e^{−iπ(j + 1/8)/N}, take the N/2-point DFT, rotate the
outputs, read real parts as c[2p] and minus the imaginary parts as c[N − 1 − 2p]. ∎ **So IMDCT cost = 2 × N/2 complex rotations + one N/2-point complex FFT.**

### 3.2 Operation counts and Cortex-M3 cost of an FFT
[D; Duhamel & Vetterli, "Fast Fourier transforms: a tutorial review", Signal Processing 19, 1990]: radix-2: (M/2) log₂ M butterflies, each one complex multiply (4 real
`SMULL`, or 3 with Gauss) and two complex additions; radix-4: (M/4) log₄ M butterflies with 3 complex multiplies each (25 % fewer multiplies); split-radix ≈
M log₂ M − 3M + 4 real multiplies (4-multiply complex products).
**Cycle model [D, F.010903-11].** Radix-2 butterfly: 4 loads (5 pipelined), 4 `SMULL` high words (3-5 each, ≈ 16), 6 adds/shifts, 4 stores (4) ≈ **31 cycles**.
Radix-4: 8 loads, 3 complex products (12 `SMULL`, ≈ 48), 16 adds, 8 stores ≈ **80 cycles** per 4 points per stage, plus ≈ 6 loads when the twiddles do not fit the
register budget. Percent of core B = cycles/s ÷ f_B, at 100 MHz and at 144 MHz (T-144); the cycle counts hold at both (below the 150 MHz response-cycle switch;
own-RAM loads unchanged [D]) and must be re-measured at 200 MHz with the response cycle.

| Transform | count | estimate | share of core B at 100 / 144 MHz | mark |
|---|---|---|---|---|
| 512-point complex FFT, radix-2 | 2,304 butterflies | ≈ 71 k cycles | — | [D] |
| 512-point, radix-4 stages + one radix-2 | ≈ 576 r4-equivalents | ≈ 46-50 k cycles | — | [D] |
| AAC long IMDCT (1024 coefficients) = 512-pt FFT + 1,024 rotations (≈ 20 cycles) | | ≈ 66-91 k cycles per channel and frame | — | [D] |
| AAC long IMDCT, 44.1 kHz stereo (43.1 frames/s × 2) | | **5.7-7.8 M cycles/s** | **6-8 % / 4-5.4 %** | [D] |
| CELT n = 960 | | ≈ 95 k cycles per block; 10.1 M cycles/s at 48 kHz stereo | 10 % / 7 % | [E] |
| MP3 36-point IMDCT (18-pt DCT-IV: 22 complex rotations as `SMULL` + `SMLAL`, 6 three-point DFTs, 36 window products) | | ≈ 0.8-1.1 k cycles per transform | — | [D] from F.010903-1 |
| MP3 IMDCT, 44.1 kHz stereo, all 32 subbands active (38.3 frames × 2 granules × 2 channels × 32) | 4,900 transforms/s | 3.9-5.4 M cycles/s (less when high subbands are zero) | 4-5 % / 2.7-3.8 % | [D] |

**Consequences [D].** (1) FFT kernels are written for the register budget (radix-4, twiddles streamed from the data RAM); (2) powers of two: radix-4 plus one radix-2
stage; (3) non-powers of two: prime-factor (Good-Thomas) splits, so no twiddles between coprime factors, as CELT does (15 = 3 × 5 Winograd short DFTs, then 2ᵏ).
CELT's 2.5× reduction from that change [E] is the size of gain structure alone gives.

### 3.3 MP3 polyphase synthesis: the dominant cost and its lower bound
**Statement.** Synthesis costs ≈ 2,850-4,380 cycles per slot and channel, 8-12 % of core B at 100 MHz (5.5-8.4 % at 144 MHz) for 44.1 kHz stereo.
**Derivation [D].** 32 outputs × 16 taps = 512 multiply-accumulates per slot and channel; with `SMLAL` at 4-7 cycles that is 2,048-3,584 cycles (the upper end when
both operands are ≥ 64K, the usual case for 32-bit V and D), plus the DCT (≈ 80 × 5 + 200 additions ≈ 600) and loads (≈ 200). At 44.1 kHz stereo there are
2 × 44,100 / 32 = 2,756 slots/s:

  C_synth ≈ 2,756 × (2,850 … 4,380) = **7.9-12.1 M cycles/s**. ∎

Ways to cut it, each with its price [D]:

| Option | window cost per slot | gain at 44.1 kHz stereo | price |
|---|---|---|---|
| munix@8e4d7b4: 32-bit V × 32-bit D, `SMLAL` | 2,048-3,584 (≈ 3,400 at the upper end) | — | — |
| D as 16-bit (Q15), **if** early termination needs only that operand | ≈ 2,048-2,560 | ≈ 2.8-4.2 M cycles/s | coefficient error 2⁻¹⁶ per tap: ≈ −100 dBFS added noise (16 taps × (2⁻¹⁶/√12) × typical \|V\|), near the full-accuracy limit; operand rule [U] (T.02.079-W) |
| 32-bit `MLA` with V in 16 and D in 12 significant bits | ≈ 1,000-1,200 | ≈ 5-7 M cycles/s | ≈ 16-bit output precision: below the ≥ 24-bit lossy-output rule; at the full-accuracy limit |
| SYNTH accelerator: 32 stores + 32 loads across the bridge (6-15 cycles each by clock pair, F.010903-12) + interrupt | ≈ 450-1,050 CPU cycles | **≈ 5-11 M cycles/s** | 16-bit PCM, 1-2 LSB error: fails full accuracy (§ 3.5) and the 24-bit rule |

Full accuracy and ≥ 24-bit output stay the default; SYNTH is a battery-saver option that changes the sound by 1-2 LSB₁₆ (at −90 dBFS): C7.12.03 SYNTH and IMDCT36: accuracy cost vs battery (opt-in only).

### 3.4 Fixed-point FFT accuracy
**Statement.** With ½ scaling per stage the output noise-to-signal ratio grows ∝ N (3 dB per doubling); with coarse twiddles the twiddle error dominates (≈ 6 dB per
twiddle bit), nearly independent of N.
**Simulation [D]** (radix-2 DIT, ½ per stage via the high-word trick, floor rounding, against double precision / N; uniform noise at half scale / a full-scale complex
tone):

| N | 32-bit data, Q31 twiddles | 32-bit data, 14-bit twiddles | 16-bit data, Q15 twiddles |
|---|---|---|---|
| 64 | 155.5 / 162.6 dB | 75.5 / 78.0 | 59.9 / 65.7 |
| 128 | 152.4 / 159.6 | 74.3 / 77.5 | 55.6 / 62.7 |
| 256 | 149.2 / 156.0 | 74.8 / 76.6 | 53.0 / 59.5 |
| 512 | 146.1 / 152.9 | 74.6 / 76.8 | 49.7 / 56.5 |
| 1024 | 143.0 / 149.9 | 74.4 / 75.9 | 46.5 / 53.3 |

Theory agrees [S O&S § 9.7]: the 32-bit column falls 3.1 dB per step. So [D]: 32-bit data, ≥ Q30 twiddles, ½ per stage (or block floating point with a `CLZ` per
stage when the level is unknown): ≥ 143 dB at N = 1024: ≈ 3 dB short of an ideal 24-bit word (6.02 · 24 + 1.76 = 146 dB) and 13 dB above the DAC's 130 dB
dynamic range, so the transform is never the limit (CELT keeps intermediates < 2²⁸ with Q30 twiddles, within this).
16-bit data paths are excluded for any transform in the audio path (46-60 dB). A ~14-bit-twiddle engine (HIFIACC FFT, F.010903-9) gives ≈ 75 dB: a spectrum display,
not decoding.

### 3.5 MP3 accuracy classes and what they forbid
**Statement.** An engine that emits 16-bit samples with 1-2 LSB of error fails ISO full accuracy by construction.
**Proof [D].** A 16-bit output has its LSB at 2⁻¹⁵ of the ±1 range; plain rounding to 16 bits alone has RMS error 2⁻¹⁵/√12: **exactly** the full-accuracy RMS limit
(F.010903-7). A decoder rounding to 16 bits passes only if all other errors vanish; 1-2 LSB of extra error exceeds it. ∎ A 27-bit decoder at 0.208 / 0.237 of the
limits (F.010903-8) has room for small trade-offs measured case by case. IMDCT36 (Q16 result: rounding leaves RMS 2⁻¹⁶/√12 ≈ 0.29 · 2⁻¹⁶ of full scale, against the limit's 2⁻¹⁵/√12 ≈ 0.58 · 2⁻¹⁶;
truncation would leave 0.58 · 2⁻¹⁶, the whole limit) takes about a quarter of the full-accuracy error power before anything else and caps the decoder at ≈ 16-17 significant bits, for ≤ ≈ 2.5 % of core B at 100 MHz: not worth it.
**Short-coefficient precision [D].** Rounding a K-tap coefficient set to b bits adds an error filter of RMS gain √(K/12) · 2⁻ᵇ: the MP3 window (K = 16) at b = 15:
3.5e−5 ≈ −89 dB relative to the signal (−109 dBFS at −20 dBFS programme), inside the −101 dBFS RMS limit only for programme below ≈ −12 dBFS RMS: too tight without
the host suite's verdict. A DSD half-band (35 taps, 112 dB stop band) at b = 16: ≈ −90 dB coefficient noise would **cost the 110 dB stop band** (quantised zeros move).
Short coefficients are not free precision-wise even when free cycle-wise.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010903-1 | 16-bit data gives 46-60 dB and ~14-bit twiddles ≈ 75 dB against ≥ 143 dB with 32-bit data and ≥ Q30 twiddles: transforms in the audio path must use 32-bit data, ≥ Q30 twiddles and ½ scaling per stage (or block floating point); no 16-bit path and no ~14-bit-twiddle engine for decoding. The cost model and the accelerator policy: C7.11.02 The compute cost model per format and clock, C7.12.01 Accelerator choice policy (HIFIACC, SYNTH, IMDCT36). | § 3.4 | RAM 4 B per complex component (vs 2 B) · code 0 · cycles `SMULL` 3-5 per real product · battery ∝ | 46-75 dB signal-to-error | WORKING |
| R.010903-2 | An IMDCT is a DCT-IV through an N/2-point FFT (§ 3.1), and twiddles between coprime factors vanish in a prime-factor split: IMDCTs must be built that way (radix-4 + one radix-2 for powers of two, prime-factor splits otherwise), with kernels sized to the 13 free registers. The modules: C7.11.02 The compute cost model per format and clock. | § 3.1, § 3.2 | RAM: twiddle tables ≈ N words · code: one kernel per size class · cycles as § 3.2 · battery ∝ | 2.5× cycles (CELT before/after) | WORKING |
| R.010903-3 | Rounding to 16 bits alone uses up ISO's full-accuracy RMS budget (§ 3.5): MP3 must stay full accuracy with ≥ 24-bit output by default; SYNTH, IMDCT36 or shortened coefficients only as measured opt-ins. The module and the opt-in: C7.11.03 MP3 (MPEG-1/2/2.5 Layer III), C7.12.03 SYNTH and IMDCT36: accuracy cost vs battery (opt-in only). | § 3.3, § 3.5 | RAM 0 · code 0 · cycles 5-11 % of core B at 100 MHz kept on the CPU (44.1 kHz stereo) · battery ∝ those cycles | fails the standard's accuracy class | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010903-1 | All-zero blocks | skip the transform, output the overlap; an AAC/CELT silent frame = a memset | — |
| E.010903-2 | Maximum-amplitude spectra (hostile or clipped) | ½ per stage bounds internal growth for inputs within the format's headroom; clamp above the legal range **before** the transform | — |
| E.010903-3 | Block switching long ↔ short | an overlap buffer in a format valid for both sizes | — |
| E.010903-4 | Window-shape change (AAC KBD ↔ sine) | tables for both, chosen per frame | — |
| E.010903-5 | Accelerator output scaling mismatch (IMDCT36 modes 1 vs 3: 16× wrong level) | never use mode 1 | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010903-1 | Prime-factor CELT FFT | 25.3 → 10.1 M cycles/s at 48 kHz stereo (2.5×) | RAM and code: inside the CELT module at munix@8e4d7b4 (sizes: the code ledger) · cycles −15 M/s · battery saves ∝ | C7.11.10 Opus in Ogg | WORKING (in munix@8e4d7b4, F.010903-5) |
| O.010903-2 | Radix-4 + one radix-2 stage for AAC's 512-point FFT | ≈ 71 k → ≈ 46-50 k cycles per FFT | RAM 0 · code ≈ +0.5 KiB [D] · cycles −21-25 k per FFT · battery saves ∝ | C7.11.04 AAC-LC | WORKING (no AAC module yet) |
| O.010903-3 | Q15 MP3 window if early termination needs only that operand | ≈ 2.8-4.2 % of core B at 100 MHz | RAM −1 KiB (512 × 2 B) · code 0 · cycles −1,000-1,500 per slot · battery saves ∝; ≈ −100 dBFS added noise; must pass the host suite | C7.11.03 MP3 (MPEG-1/2/2.5 Layer III) | PENDING T.02.079-W, T.01.907-H |
| O.010903-4 | SYNTH as a battery saver (opt-in) | ≈ 5-11 % of core B at 100 MHz | RAM 0 · code ≈ 0.3 KiB driver [D est] · cycles −1,800-3,900 per slot · battery: core-B energy saved minus SYNTH's power ([U], no test id yet); 16-bit output, 1-2 LSB₁₆ | C7.12.03 SYNTH and IMDCT36: accuracy cost vs battery (opt-in only) | an open decision (opt-in) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010903-1 | output level (16× wrong) | accelerator mode mismatch | listening / host test | — | E.010903-5 |
| C.010903-2 | decoded samples (overflow inside the transform) | input above the format's legal range not clamped | host and fuzz tests | — | clamp before the transform |

## 8. Protection and security

Transform inputs come from hostile files: magnitudes are clamped to the format's legal maximum before the transform and every internal stage has a growth bound (½ per
stage), so no input can overflow or index outside tables (C11.03.01 Audio files, C7.13.03 Compute corruption and security). Accelerators reached through DMA (HIFIACC, SYNTH) need validated buffer
addresses (C7.12.02 Accelerator hygiene: bounded wait, teardown, CPU fallback, validated DMA; **MUNIX, fixed in main (at 8e4d7b4)**). Timing depends on data only through zero-skipping and early-terminating multiplies: no secret is processed here.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| HIFIACC FFT twiddle precision (only if an FFT use appears) | T.08.036-W: FFT of a full-scale tone on the accelerator against double precision | ≈ 75 dB signal-to-error (14-bit twiddles [S]) | ≥ 95 dB → usable for some decoding after all | R.010903-1 for HIFIACC |
| Does any change to the MP3 transform path keep ISO full accuracy? | T.01.907-H: run the ISO 11172-4 compliance set on every change of the transform or window code | RMS and maximum error below the limits (today 0.208 / 0.237 of them) | any case above the limit → revert or widen precision | O.010903-3; R.010903-3 |
| Which `SMULL`/`SMLAL` operand terminates early | T.02.079-W ([A1.09.01 Fixed-point arithmetic](01-fixed-point.md)) | one operand governs | both, or neither | O.010903-3 |

## 10. Cross-links

- **Up:** [A1.09.01 Fixed-point arithmetic](01-fixed-point.md) — fixed point: the free high-word shift, the Gauss product, noise gain and multiply timings; [A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](../06-analog-and-audio-physics/01-sampling-and-quantisation.md) — quantisation and what a 24-bit
  output needs; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md) — the crossing cost per clock pair used for SYNTH.
- **Down:** C7.11.02 The compute cost model per format and clock — the cost model per format; C7.11.03 MP3 (MPEG-1/2/2.5 Layer III) — the MP3 module and full accuracy; C7.11.04 AAC-LC — the AAC-LC module; C7.11.10 Opus in Ogg — Opus and its
  prime-factor FFT; C7.12.01 Accelerator choice policy (HIFIACC, SYNTH, IMDCT36) — when an accelerator may be used; C7.12.03 SYNTH and IMDCT36: accuracy cost vs battery (opt-in only) — SYNTH / IMDCT36 as opt-ins; C7.12.02 Accelerator hygiene: bounded wait, teardown, CPU fallback, validated DMA — accelerator buffer hygiene;
  C7.13.03 Compute corruption and security — compute corruption; C11.03.01 Audio files — hostile audio files.
- **Sideways:** [A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md) — FIR and polyphase filters; [A1.09.10 Worst-case execution time on a cacheless in-order core](10-wcet.md) — cycle bounds and the calibrated cost model.

## 11. Sources

- Standards (published structure only): ISO/IEC 11172-3 (annex B), 11172-4, 13818-3, 14496-3; RFC 6716. Arm DDI 0337H t3-1; DDI 0337G t18-1 note c. REC:T10
  (munix@8e4d7b4); munix@8e4d7b4 coreb/modules/mp3/mp3.c, coreb/modules/opus/celt_mdct.c, REC:M8b.
- Secondary: Duhamel & Vetterli, Signal Processing 19 (1990); Britanak, Yip & Rao (2007); Lee, IEEE Trans. ASSP 32(6) 1984; Oppenheim & Schafer § 9.7.
