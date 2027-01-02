# A1.09.01 Fixed-point arithmetic

> A1.09.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How must numbers be represented and rounded on a Cortex-M3 with no FPU so that decoding and DSP are exact where the format is exact,
below the DAC's noise where it is lossy, and defined on hostile input?
**Answer.** Signals are int32, MSB-aligned (Q0.31), with 64-bit accumulators; Q formats are chosen so the wanted result is the **high word of `SMULL`**
(a free, exact ÷2³²). Every rounding mode has error variance q²/12 when the discarded bits are uniform; only the **mean** differs, and floor's −q/2
becomes a DC offset inside a recursion, so recursions round (free, by seeding the accumulator). Headroom is proven with the **L1 norm**; L∞ sizes gains
for steady tones; L2 gives the **noise gain** NG: an error at the int32 LSB lands at **−194.4 dBFS + 10 log NG**. Budget: ≤ −140 dBFS per stage (NG ≤
54 dB with one rounding). Exact integer codecs compute in **uint32**: the wrapped result equals the exact one whenever that fits int32. FLAC's 32-bit
condition bps + prec + ⌈log₂ N⌉ ≤ 32 is **tight**.
**Status:** WORKING (theorems [D] with stated conditions; textbook results [S]; instruction timings [V]; early-termination operand [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010901-1 | `MUL` 1 cycle, `MLA`/`MLS` 2; `SMULL`/`UMULL` 3-5; `SMLAL`/`UMLAL` 4-7 (Cortex-M3 r2p0 table); the r2p0 TRM's timing table gives the long-multiply group as 3-7 with the note "MLAL versions take four to seven cycles and MULL versions three to five; for MLAL the signed version is one cycle longer than the unsigned"; early termination when "ABS(inputs) < 64K"; `SDIV`/`UDIV` 2-12; no FPU, no SIMD, no saturating `QADD`; `SSAT`/`USAT` 1 cycle; `CLZ` present. Which operand governs early termination is not stated. (home: [A2.01.04 Multiply, divide and the arithmetic the core has](../../chip/01-cortex-m3-cores/04-multiply-divide.md)) | [V] · [U] operand | DDI 0337H t3-1 and notes a-b; DDI 0337G t18-1 row "Multiply with 64-bit result" and note c |
| F.010901-2 | Formats in munix@8e4d7b4's core-B code: decoder output int32 MSB-aligned; EQ coefficients and preamp Q3.28; MP3 spectrum and PCM inside the decoder Q26; MP3 18-point DCT-IV internals Q24, 32-point DCT-II Q22 data × Q27 factors; MP3 requantisation table \|v\|^(4/3) in Q17 (35 bits needed at the top); DSD first stage Q28 coefficients, half-bands Q31; CELT Q30 gains and twiddles, Q26 band shapes, Q24 log energies, Q11 time samples; FLAC and WAV integers at the stream's bit depth until the output shift | [V] | munix@8e4d7b4 coreb/include/munix/coreb_module.h:73-74; coreb/include/munix/peq.h:6, :19; coreb/modules/mp3/mp3.c:126, :132, :454, :460, :701, :777; coreb/modules/dsd/dsd_coef.h:16-17; coreb/modules/opus/celt_fixed.h:7-12 |
| F.010901-3 | The EQ starts its 64-bit sum with 2²⁷ (round half up for the Q28 shift) and saturates when the high word leaves ±2²⁷ | [V] | munix@8e4d7b4 coreb/dsp/peq/peq.c:44-52 |
| F.010901-4 | FLAC takes the 32-bit `MLA` predictor when bps + prec + ceil_log2(order) ≤ 32, else the 64-bit `SMLAL` one; ≈ 3.5 cycles per tap on the 32-bit path, ≈ 7.5 on the 64-bit path [D, from F.010901-1 with two loads per tap] | [V] · [D] | munix@8e4d7b4 coreb/modules/flac/flac.c:349-358, :363-368, :443 |
| F.010901-5 | FLAC's sample arithmetic is written to wrap modulo 2³² ("a corrupt one must not be undefined behaviour") | [V] | munix@8e4d7b4 coreb/modules/flac/flac.c:303-304 |
| F.010901-6 | GCC defines `>>` of a negative signed value as arithmetic (floor); C before C23 leaves it implementation-defined; the CELT code pins it with a compile-time assertion (−3 >> 1) == −2 | [V] (GCC manual; ISO C) · [V] code | munix@8e4d7b4 coreb/modules/opus/celt_fixed.h:22 |
| F.010901-7 | A left shift of a negative value is undefined in C (a sanitizer run once found one in the EQ's 2^x); a 64-bit shift by ≥ 64 or a negative count is undefined; the MP3 code guards `sh > 30` and `sh < −63` | [V] ISO C · [S] sanitizer finding · [V] code | ISO/IEC 9899 § 6.5.7; our EQ notes; munix@8e4d7b4 coreb/modules/mp3/mp3.c:481, :483 |
| F.010901-8 | MP3 keeps Q26 with range ±32 because a requantised line can reach 8206^(4/3) · 2^(gain) and the synthesis has gains above 1; requantisation clamps \|v\| at 8206 (8191 + 15, the largest legal value) | [V] | munix@8e4d7b4 coreb/modules/mp3/mp3.c:126, :454-489, :464-465 |
| F.010901-9 | CS43198 dynamic range 130 dB typ / 124 dB min, A-weighted (24-bit, 32-bit, DSD), TA = +25 °C; idle noise 0.55 µV typ with a full-scale output of 4.90 Vpp. (home: [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](../06-analog-and-audio-physics/02-delta-sigma-dacs.md)) | [V] | CS43198 DS1156F2 t3-4 |
| F.010901-10 | The EQ lowers its preamp by the sum of the kept bands' boosts (neighbouring boosts add up; a preamp of only the largest would let loud music clip) | [V] | munix@8e4d7b4 services/eq/eq.c:96-110 |
| F.010901-11 | CELT's complex products by a unit twiddle use three high-word multiplies (the Gauss form) | [V] | munix@8e4d7b4 coreb/modules/opus/celt_mdct.c:25, :59 |

## 3. Derivation

### 3.1 Notation and products
A signed Qm.n number is an integer v of 1 + m + n bits read as v · 2⁻ⁿ; range [−2ᵐ, 2ᵐ − 2⁻ⁿ], step q = 2⁻ⁿ; on a 32-bit register m + n = 31 ("Q28" =
Q3.28, range ±8). A product Qa.b × Qc.d = Q(a+c+1).(b+d) in 64 bits. A 24-bit source in int32 has 8 guard bits below its LSB, a 16-bit source 16: free
precision for processing [D].

### 3.2 Rounding modes: same variance, different mean

**Statement.** Reducing an exact x to step q gives error e = Q(x) − x with

| Mode | Thumb-2 | e range | mean | variance | cost |
|---|---|---|---|---|---|
| floor (two's-complement truncation) | `ASR` | −q < e ≤ 0 | −q/2 | q²/12 | 1 cycle, or free as the high word of `SMULL` |
| round half up | add 2^(s−1), `ASR` | −q/2 < e ≤ q/2 | ≈ 0 (+q/2^(k+1) bias from ties when only k bits are discarded) | q²/12 | +1 cycle, or free folded into the accumulator's start |
| round half to even | test the discarded bits | −q/2 ≤ e ≤ q/2 | 0 | q²/12 | 3-4 cycles |

**Proof sketch [D; Widrow & Kollár, *Quantization Noise*, ch. 4-5].** When the discarded bits are uniformly distributed, e is uniform over one step of
width q, so Var(e) = q²/12 whatever the offset of the interval; only the mean depends on where the interval sits. ∎
**Condition and what breaks it.** Uniform discarded bits. Silence, constant inputs and periodic exact signals violate it: the error is deterministic,
floor gives a constant −q/2 per stage (a DC offset: harmless at the 24-bit output at −150 dBFS, but multiplied by a recursion's DC gain, [A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md)),
and limit cycles can appear. Hence: round inside recursions (fold +2^(s−1) into the accumulator's initial value at zero cost, F.010901-3); floor is
acceptable at the final output.

### 3.3 The free shift and the Gauss product
- `SMULL lo, hi, a, b`: reading only `hi` is an exact floor shift by 32. Qa.31 data × Q0.31 constant → the high word is Qa.30 scaled by ½: exactly the
  ÷2 per radix-2 FFT stage that keeps butterflies from overflowing ([A1.09.03 Transforms: MDCT, FFT and polyphase synthesis in fixed point](03-transforms.md)), at no instruction. Q1.30 × Q1.30 → high word Q3.28; `>> 30` instead
  keeps 2 more bits but needs `LSR` + `ORR` (2 cycles) to recombine (the MP3 code's `mq30`, munix@8e4d7b4 coreb/modules/mp3/mp3.c:679) [D].
- Gauss: (a + ib)(c + id) with k1 = c(a + b), k2 = a(d − c), k3 = b(c + d); re = k1 − k3, im = k1 + k2: 3 multiplies and 3 extra additions instead of 4
  multiplies. With `SMULL` at 3-5 cycles and an add at 1, the saving is 0-2 cycles per complex product; it needs one bit of headroom in (a + b) and
  (c + d) [D]. *Condition:* the early-termination term (F.010901-1) can make the 4-multiply form as fast when operands are small.
- Multiply hierarchy: `MUL`/`MLA` when the exact product fits 32 bits; `SMULL`/`SMLAL` otherwise; the high word as a free ÷2³²; no division per
  sample (`SDIV` 2-12 cycles and data-dependent, [A1.09.10 Worst-case execution time on a cacheless in-order core](10-wcet.md)).

### 3.4 Headroom: three norms, three guarantees
For a linear stage y = h ∗ x with |x| ≤ X (int32 full scale X = 2³¹) [D; Oppenheim & Schafer, *Discrete-Time Signal Processing* 3rd ed., § 6.9]:

| Bound | Formula | Guarantees | Use |
|---|---|---|---|
| L1 | \|y\| ≤ X · Σ\|h[k]\| | **no overflow for any input** | the only bound accepted as a proof for an accumulator |
| L∞ (frequency response) | \|y\| ≤ X · max_ω \|H(ω)\| for steady sinusoids | no overflow for steady sine waves; transients can exceed it | sizing an EQ preamp (F.010901-10) |
| L2 (energy) | σ_y ≤ σ_x · √(Σ h²) | statistical, noise-like signals | the noise gain of rounding errors (§ 3.5) |

L1 can be well above L∞ for resonant or shelving filters (a +12 dB high shelf at 10 Hz, 44.1 kHz: Σ|h[k]| ≈ 7.6 against L∞ = 4 [D]; the 18.9 of
[A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md) § 3.4 is the sum of the shelf's coefficient magnitudes, the bound for one direct-form-I accumulator step, not
the L1 norm of its response). So an accumulator's width is proven
with L1 or a written reachable-set argument; saturation at the stage output handles what L∞ predicts for loud music [D].

### 3.5 Noise gain and the −194.4 dBFS constant
**Statement.** A white rounding error of variance q²/12 injected at a point with impulse response g[n] to the output appears with variance
σ²_out = (q²/12) · Σ g[n]² (the noise gain NG = Σ g²) [D; O&S § 6.8]. For an error at the int32 LSB (q = 1, X = 2³¹), relative to a full-scale sine
(RMS X/√2):

  N_dBFS = 20 log₁₀( √(NG/12) · √2 / 2³¹ ) = **−194.4 dB + 10 log₁₀ NG**                              (3.1)

**Proof.** 20 log₁₀(√(1/12) · √2 / 2³¹) = 20 log₁₀(1.901 × 10⁻¹⁰) = −194.4; the factor √NG adds 10 log₁₀ NG. ∎ *Condition:* the § 3.2 uniformity.
For a feed-forward stage NG ≈ 1 (−194 dBFS); inside a recursion g is the impulse response of 1/A(z) and NG can be huge (up to 95 dB for a 20 Hz shelf at
192 kHz, [A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md)). It reaches the 24-bit floor (−146 dBFS) only for NG ≥ 48 dB and the DAC's noise (−130 dB) only for NG ≥ 64 dB.

### 3.6 The precision budget
**Statement.** Every processing stage may add noise ≤ −140 dBFS; with one rounding at the int32 LSB this allows NG ≤ 54 dB per stage.
**Derivation [D].** The DAC's dynamic range is 130 dB typ, 124 dB min (F.010901-9). Ten stages at −140 dBFS sum to −130 dBFS (powers add: 10 × 10⁻¹⁴ =
10⁻¹³), the DAC's floor; the margin is then the A-weighting of their spectrum. From (3.1): −194.4 + 10 log NG ≤ −140 ⇒ NG ≤ 54.4 dB. Stages above that
(low-frequency biquads at high rates) need error feedback or extended-precision state ([A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md) § 3.6). Working word 32 bits, accumulators 64
bits; no 16-bit data path in processing (a 16-bit FFT gives 46-60 dB; Q15 biquads are unstable, [A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md) § 3.3). ∎ *Condition:* ≤ 10 stages; the
DAC's typical figure at +25 °C.

### 3.7 Theorem: modular arithmetic for exact integer codecs
**Claim.** Let a computation be a sequence of additions, subtractions and multiplications of integers done modulo 2³² (unsigned C, or the M3's `ADD`/
`SUB`/`MUL`/`MLA`, which wrap). If the exact final result r satisfies −2³¹ ≤ r < 2³¹, the wrapped result read as int32 equals r, whatever the
intermediate values did.
**Proof [D].** Reduction mod 2³² is a ring homomorphism ℤ → ℤ/2³²ℤ: (a + b) mod m = ((a mod m) + (b mod m)) mod m, and likewise for products. So the
wrapped computation yields r mod 2³². The int32 reading is the unique representative in [−2³¹, 2³¹), which is r itself when r lies there. ∎
**What breaks it.** A right shift, a division, a comparison or a saturation in the middle is **not** a ring operation; the theorem covers only the part
before the first such operation. In FLAC's `s[i] += (Σ c·s) >> shift` the shift follows the sum, so the **sum** must fit 32 bits exactly (§ 3.8); only
the final addition of the residual may rely on wrapping (F.010901-5).
**Why use it.** On hostile input exact values can be anything; `uint32_t` arithmetic makes every overflow a defined wrap (no undefined behaviour the
compiler could exploit to delete checks), costs nothing on the M3 (same instructions), and is bit-exact on valid input.

### 3.8 FLAC's 32-bit predictor bound is tight
**Claim.** With samples |s| ≤ 2^(bps−1) (bps-bit two's complement, including a side channel's extra bit), coefficients |c| ≤ 2^(prec−1) and order N, the
sum Σ c_j s_j lies in [−2³¹, 2³¹) for all inputs **iff** bps + prec + ⌈log₂ N⌉ ≤ 32 when N is a power of two; for other N the condition is sufficient.
**Proof [D].** Each product |c s| ≤ 2^(prec−1) · 2^(bps−1) = 2^(bps+prec−2), with equality only for c = −2^(prec−1), s = −2^(bps−1), giving the **positive**
value +2^(bps+prec−2). The sum of N terms is ≤ N · 2^(bps+prec−2) ≤ 2^(⌈log₂N⌉+bps+prec−2). If bps + prec + ⌈log₂ N⌉ ≤ 32 this is ≤ 2³⁰ < 2³¹: safe. If it
equals 33 and N is a power of two, all-extreme inputs give exactly 2³¹, which wraps to −2³¹: unsafe. So the bound cannot be loosened by one bit in
general. ∎
**Refinement [D].** A per-subframe bound with the actual coefficients, 2^(bps−1) · Σ|c_j| < 2³¹, is never looser and usually tighter by 1-3 bits
(Σ|c_j| ≪ N · 2^(prec−1) for a real predictor). Cost N additions once per subframe (≈ N cycles against n · N for the filter); gain: some 16-bit
subframes move from the 64-bit path (≈ 7.5 cycles per tap) to the 32-bit one (≈ 3.5). How many is unmeasured (T.01.902-H).

### 3.9 Saturation without `QADD`

| Need | Sequence | Cycles |
|---|---|---|
| clamp a 32-bit value to n bits | `SSAT Rd, #n, Rm` | 1 |
| clamp a 64-bit accumulator to 32 bits after a shift by s | test the high word against ±2^(s−1) (2²⁷ for s = 28; `CMP`, `IT`, two `MOV`) as the EQ does, else the shifted value | 4-5 |
| saturating 32-bit add | `ADDS`; `IT VS`; `MOVVS` with the sign-dependent limit (one more `ASR` for the sign) | 3-4 |

Design for headroom so no saturation is needed inside loops; saturate once per stage output. A decoder's internal format must leave enough integer bits
for the worst legal value (MP3: Q26 with range ±32, F.010901-8) [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010901-1 | Floor rounding has mean −q/2, which a recursion multiplies by its DC gain: inside recursions every rounding must be round-half-up or better, seeded into the accumulator. The structure: C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding. | § 3.2 | RAM 0 · code 0 · cycles 0 (seeded accumulator) · battery 0 | a DC offset × the recursion's DC gain (up to −59 dBFS, [A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md)) | WORKING |
| R.010901-2 | A wrap flips a full-scale sample's sign, and only L1 (or a written reachable-set argument) proves an accumulator safe for every input: every inner-loop sum needs such a bound, checked by the builder or a host test; a data-dependent path choice must use the tight bound (§ 3.8). The checks: C7.10.01 Word lengths and the precision budget, C7.10.04 EQ overflow: the accumulator proof. | § 3.4, § 3.8 | RAM 0 · code 0 on the device (build/host check) · cycles ≈ N per FLAC subframe for the tight bound · battery 0 | a loud click from a sign flip | WORKING |
| R.010901-3 | Signed overflow is undefined in C while unsigned wraps, and the M3 uses the same instructions for both: exact integer codecs must compute in uint32 so valid input is bit-exact and hostile input is defined. The module contract: C7.11.13 Exact integer decoding: defined arithmetic on hostile input. | § 3.7 | RAM 0 · code 0 · cycles 0 · battery 0 | compiler-exploited undefined behaviour on hostile files | WORKING |
| R.010901-4 | With 130/124 dB at the DAC and −194.4 dBFS + 10 log NG per rounding, a 16-bit path (46-60 dB) cannot meet the budget: the signal path is int32 MSB-aligned with 64-bit accumulators and each stage adds ≤ −140 dBFS (NG ≤ 54 dB with one rounding). The word lengths: C7.10.01 Word lengths and the precision budget. | § 3.5, § 3.6 | RAM 4 B per sample per channel (vs 2 B) · code 0 · cycles `SMLAL` 4-7 vs `MLA` 2 per tap (+2-5) · battery ∝ those cycles | noise above the DAC floor | WORKING |
| R.010901-5 | C leaves `>>` of negatives implementation-defined and makes a left shift of a negative value and a 64-bit shift by ≥ 64 undefined: every module that shifts signed values carries the (−3 >> 1) == −2 assertion, never left-shifts a negative value (multiply by 2ᵏ or use unsigned), takes \|x\| of full-range values by unsigned negation and guards 64-bit shift counts. The rules: C7.11.13 Exact integer decoding: defined arithmetic on hostile input. | § 3.2; F.010901-6, -7 | RAM 0 · code 0 (compile-time) · cycles ≈ 2 per guarded shift · battery 0 | undefined behaviour | WORKING |
| R.A10901-1 | `MUL`/`MLA` take 1-2 cycles against 3-7 for long multiplies and `SDIV` is data-dependent: use `MUL`/`MLA` when the exact product fits 32 bits, `SMULL`/`SMLAL` otherwise, the high word as the free ÷2³², and no division per sample. The cost model: C7.10.01 Word lengths and the precision budget. | § 3.3 | RAM 0 · code 0 · cycles saves 1-5 per product · battery ∝ saved cycles | 2-3× the cycles per tap; data-dependent time | SETTLED (forced by F.010901-1) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010901-1 | Silence, constants, periodic exact signals | the white-noise model fails; floor gives −q/2 per stage; round in recursions; limit cycles handled in [A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md) | T.08.040-W |
| E.010901-2 | Arithmetic shift of a negative value | pinned by a compile-time assertion in every module that shifts signed values | — |
| E.010901-3 | Left shift of a negative value | forbidden (undefined) | — |
| E.010901-4 | INT32_MIN: −(−2³¹) overflows, `abs` undefined | requantisation takes \|v\| of Huffman values (≤ 8206): safe; full-range \|x\| by unsigned negation | — |
| E.010901-5 | A 64-bit shift by ≥ 64 or a negative count | guarded | — |
| E.010901-6 | A FLAC subframe at bps + prec + ⌈log₂ N⌉ = 33 (N a power of two) with all-extreme samples | the 64-bit path (exactly 2³¹ would wrap) | T.01.902-H |
| E.010901-7 | A hostile stream with out-of-range values | clamp before transforms; wrap-defined arithmetic; only the final output saturates | — |
| E.010901-8 | Denormals, NaN, slow paths | do not exist in integer arithmetic; the only input-dependent times are early-terminating multiplies and `SDIV` | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010901-1 | Per-subframe Σ\|c\| bound for FLAC path selection | subframes moved from ≈ 7.5 to ≈ 3.5 cycles per tap | RAM 0 · code ≈ 40 B [D] · cycles ≈ N per subframe · battery saves ∝ moved taps | C7.11.05 FLAC | PENDING T.01.902-H (share [U]) |
| O.010901-2 | Formats chosen so the result is the `SMULL` high word | 1-2 shift/recombine cycles fewer per product | RAM 0 · code 0 · cycles −1 to −2 per product · battery saves ∝ cycles; precision: 2 bits fewer than `>> 30` | C7.10.01 Word lengths and the precision budget | WORKING |
| O.010901-3 | Rounding constant folded into the accumulator's start value | rounding at 0 cycles | RAM 0 · code 0 · cycles 0 · battery 0 | C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding | WORKING (in use, F.010901-3) |
| O.010901-4 | Gauss three-multiply complex product | 0-2 cycles per complex product | RAM 0 · code ≈ 0 · cycles +3 adds −1 multiply · battery saves ≤ 2 cycles per product; one headroom bit | C7.11.02 The compute cost model per format and clock | PENDING T.02.079-W |
| O.010901-5 | Keep one operand < 64K where precision allows (early termination) | up to 2 cycles per `SMULL`, ≈ 10 per EQ band if one 16-bit operand suffices | RAM 0 · code 0 · cycles up to −2 per multiply · battery ∝; precision (unusable for low-frequency EQ coefficients) | C7.10.01 Word lengths and the precision budget | PENDING T.02.079-W (which operand [U]) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010901-1 | output samples (a full-scale sample's sign flips: a loud click) | an accumulator wraps because its bound was not proven | none at run time | — | R.010901-2 |
| C.010901-2 | decoder control flow | signed overflow (undefined) on hostile input lets the compiler delete a check | fuzzing; sanitizers in host tests | — | R.010901-3, -5 |
| C.010901-3 | a DC offset in the output | floor rounding inside a recursion | measurement (T.01.904-B) | — | R.010901-1 |

## 8. Protection and security

Hostile files control every input value of a decoder (attacker class K1). Defined wrap (R.010901-3), clamping to the format's legal range before
transforms (E.010901-7) and masked table indices (C7.13.03 Compute corruption and security) make arithmetic unable to index outside tables or to trigger undefined behaviour; this is
a parser-totality property (C11.03.01 Audio files). Early-terminating multiplies leak operand magnitude through timing: irrelevant for audio, relevant for key
material ([A1.09.05 Cryptographic primitives: hashes, MACs, signatures and constant time on a cacheless core](05-cryptographic-primitives.md)).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Which operand governs `SMULL`/`SMLAL` early termination, and the exact cycle counts | T.02.079-W: operand pairs (7, 7), (0x12345, 7), (7, 0x12345), (large, large) timed at 48 MHz and at 144 MHz | `SMULL` 3-5, `SMLAL` 4-7; (7, 7) fastest; one of the mixed pairs at the minimum → that operand governs | all pairs cost the same, or counts outside 3-7 | O.010901-4/-5; every c_tap in the cost model |
| Share of real 16-bit FLAC subframes on the 64-bit path, and how many the Σ\|c\| bound moves | T.01.902-H: instrument the module, decode a real library sample (≥ 100 albums, several encoders), count per path with both bounds | 10-40 % on the 64-bit path at `-8` [U]; Σ\|c\| moves most | < 5 % → O.010901-1 not worth its code | O.010901-1 |

## 10. Cross-links

- **Up:** [A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](../06-analog-and-audio-physics/01-sampling-and-quantisation.md) — sampling and quantisation: SNR = 6.02 N + 1.76 dB for a full-scale sine; [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](../06-analog-and-audio-physics/02-delta-sigma-dacs.md) — the DAC's real noise floor (130 dB
  typ) that sets the precision budget; [A2.01.04 Multiply, divide and the arithmetic the core has](../../chip/01-cortex-m3-cores/04-multiply-divide.md) — the multiply and divide timings of this core.
- **Down:** C7.10.01 Word lengths and the precision budget — word lengths and the −140 dBFS budget per stage; C7.11.13 Exact integer decoding: defined arithmetic on hostile input — exact integer decoding in uint32; C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding — the EQ's
  structure and rounding; C7.10.04 EQ overflow: the accumulator proof — the EQ's overflow proof; C7.11.05 FLAC — the FLAC module and its predictor paths; C7.13.03 Compute corruption and security — compute
  corruption and masked indices; C11.03.01 Audio files — hostile audio files.
- **Sideways:** [A1.09.02 Digital filters: IIR and FIR in fixed point](02-filters.md) — the noise gain of recursions and the shelving L1 norm; [A1.09.03 Transforms: MDCT, FFT and polyphase synthesis in fixed point](03-transforms.md) — the free ½ per FFT stage; [A1.09.05 Cryptographic primitives: hashes, MACs, signatures and constant time on a cacheless core](05-cryptographic-primitives.md) —
  constant-time code bans long multiplies on secrets; [A1.09.10 Worst-case execution time on a cacheless in-order core](10-wcet.md) — data-dependent latency in WCET bounds.

## 11. Sources

- Arm DDI 0337H (Cortex-M3 r2p0 TRM) t3-1 and notes; Arm DDI 0337G t18-1 and note c; ISO/IEC 9899 § 6.5.7 (shifts); GCC manual (integer
  implementation); CS43198 DS1156F2 t3-4; munix@8e4d7b4 coreb/ (peq.c, peq.h, coreb_module.h, mp3.c, flac.c, dsd_coef.h, celt_fixed.h, celt_mdct.c),
  services/eq/eq.c.
- Secondary: Oppenheim & Schafer, *Discrete-Time Signal Processing* 3rd ed. (2010) §§ 6.7-6.9, 9.7; Widrow & Kollár, *Quantization Noise* (2008)
  ch. 4-5.
