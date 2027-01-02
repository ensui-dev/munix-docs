# A1.09.02 Digital filters: IIR and FIR in fixed point

> A1.09.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** Which filter structures, coefficient precisions and error controls keep recursive (IIR) and non-recursive (FIR) filters stable,
overflow-free and below the DAC's noise on this integer core, and what do they cost?
**Answer.** In IIR biquads every finite-precision effect grows as the poles near z = 1 (low frequencies at high rates): coefficient sensitivity ~1/θ,
noise gain ~1/θ³, DC gain ~1/θ². **Direct form I with a 64-bit accumulator** is the structure (DF2's state needs +107-132 dB of headroom); **Q28
coefficients** suffice to 192 kHz (≤ 0.035 dB; Q15 is unstable, Q23 fails ≥ 96 kHz). The L1 proof needs Σ|c| < 16 at full scale, which **shelving
bands break** (up to 18.9); a **half-scale** cascade restores it (margin 1.7). Plain DF1 rounding noise reaches −99 dBFS for a 20 Hz shelf at 192 kHz;
**first-order error feedback** (1-2 cycles) brings every band to ≤ −154 dBFS and suppresses limit cycles. FIR: linear phase halves the multiplies;
polyphase, half-bands and **multistage** chains are near-optimal; the DSD byte-table filter is bit-exact and overflow-free.
**Status:** WORKING (laws [D] from stated formulas; device checks T.01.903-H, T.01.904-B, T.08.040-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010902-1 | munix@8e4d7b4's EQ: DF1, Q3.28 coefficients, int32 MSB-aligned samples, 64-bit accumulation started at 2²⁷, one rounding to int32 per band, saturation to int32, up to 10 bands per channel after a Q3.28 preamp, band after band over a block with state and coefficients in registers; coefficients computed on core A in fixed point for f0 ≥ 10 Hz, f0 < fs/2, fs 8-384 kHz, ±12 dB, peaking Q 0.1-20, shelves slope 1. Cost ≈ 48-50 cycles per band, channel and sample in the emulator. | [V] · [E] cost | munix@8e4d7b4 coreb/include/munix/peq.h:6-9, :18; coreb/dsp/peq/peq.c:36-57; services/eq/eqcoef.c:78 |
| F.010902-2 | The EQ header's overflow argument: "with gains up to +12 dB (\|b\| <= 4, \|a1\| <= 2, \|a2\| <= 1) the five products of a step cannot overflow" | [V] | munix@8e4d7b4 coreb/include/munix/peq.h:7-8 |
| F.010902-3 | The coefficients follow the Audio EQ Cookbook formulas (peaking, low and high shelf) | [S] | R. Bristow-Johnson, Audio EQ Cookbook (W3C Working Group Note) |
| F.010902-4 | The SoC's I2S stops at 192 kHz, so a 384 kHz EQ never runs on the AP30. (home: [A2.23.01 I2S block (I2S0 / I2S1)](../../chip/23-i2s/01-block.md)) | [V] | RKNanoD TRM V1.0 § 13.1 |
| F.010902-5 | DAC dynamic range 130 dB typ / 124 dB min (A-weighted, TA = +25 °C); rates below 32 kHz are outside the CS43198's documented ASP rates. (home: [A3.01.05 CS43198: clocking and sample rates](../../board/01-cs43198-dac/05-clocking-and-rates.md)) | [V] | CS43198 DS1156F2 t3-4, § 7.1.7 |
| F.010902-6 | A-weighting: −50 dB at 20 Hz, −19 dB at 100 Hz | [S] | IEC 61672 |
| F.010902-7 | munix@8e4d7b4's DSD module: S1 = a 152-tap (DSD64) / 136-tap (DSD128) FIR decimating by 16 through byte tables tab[k][b] (the response of taps 8k…8k+7 to the 8 bits of byte b, ±1 each), built at open for the stream's bit order; S2 (DSD128) 27-tap half-band 352.8 → 176.4 kHz; S3 35-tap half-band 176.4 → 88.2 kHz (7 and 9 multiplies after folding); Kaiser designs, 110 dB, flat to 20 kHz; output 88.2 kHz (96 kHz for the 48 kHz family); chain delay 11 frames (DSD64) / 13 (DSD128); a clamp to ±2²⁸ before the final 3-bit left shift. | [V] | munix@8e4d7b4 coreb/modules/dsd/dsd.c:3-27, :58-61, :75, :125, :429-430; coreb/modules/dsd/dsd_coef.h |
| F.010902-8 | A host test decodes DSD and checks seeks and gapless joins sample-exact (also with opposite bit orders across the join); another checks that an inactive EQ is bit-exact and that full-scale square waves through ten +12 dB bands saturate and never wrap | [V] | munix@8e4d7b4 tools/tests/test_dsd_host.py:11-12, :157, :221; tools/tests/test_peq_host.py:5, :152-158 |
| F.010902-9 | 176.4 kHz ran +0.68 % fast on this player with the stock divider chain (VCO 564.48 MHz, outside the measured usable 184-369 MHz); 44.1, 48, 88.2, 96 and 192 kHz were exact within ± 15 ppm. (home: [A3.01.05 CS43198: clocking and sample rates](../../board/01-cs43198-dac/05-clocking-and-rates.md)) | [M REC:M7b 2026-11-30, one unit, room temperature] | REC:M7b R1 |
| F.010902-10 | withdrawn in v2: merged into F.010902-8 (the same host test) | — | — |
| F.010902-11 | The EQ service leaves out bands at or above fs/2 after a rate change, recomputes coefficients before core B goes on at a new rate, resets state at FLUSH/SEEK, keeps it across gapless joins at the same rate, and takes new coefficients between decode calls | [S] | our EQ design notes |
| F.A10902-1 | A later EQ version than munix@8e4d7b4 clamps every band's output to ±2³⁰; its worst accumulator sum is 0.466 of 2⁶³ | [S] | our EQ notes (not in munix@8e4d7b4) |

## 3. Derivation

### 3.1 The biquad and its pole geometry
y[n] = b0 x[n] + b1 x[n−1] + b2 x[n−2] − a1 y[n−1] − a2 y[n−2] (a0 = 1). A pole pair r e^{±iθ} has a1 = −2r cos θ, a2 = r². A filter at f0 has θ ≈ 2π f0/fs
and, for moderate Q, 1 − r ≈ θ/(2Q) [D, standard]. Computed [D]:

| Case | θ (rad) | 1 − a2 |
|---|---|---|
| 1 kHz peak, Q 1, 44.1 kHz | 0.142 | 6.9e−2 |
| 20 Hz low shelf, 44.1 kHz | 2.85e−3 | 2.9e−3 |
| 20 Hz low shelf, 192 kHz | 6.5e−4 | 6.6e−4 |
| 60 Hz peak Q 5, 192 kHz | 2.0e−3 | 2.0e−4 |

Every finite-precision effect grows as the poles approach z = 1: coefficient sensitivity ~1/θ, noise gain ~1/θ³, DC gain ~1/θ² [D]. **Low frequencies at high
rates are the hard case.**

### 3.2 Structures

| Structure | Quantisation points | Internal dynamic range | Verdict |
|---|---|---|---|
| **DF1**, 64-bit accumulator, one rounding at y | 1 | none beyond y (the sum lives in 64 bits) | **use** |
| DF2 (canonical, w = x/A) | 1-2 | w carries the gain of 1/A: peak \|1/A\| **+107 dB** (20 Hz shelf, 44.1 kHz) to **+132 dB** (192 kHz): 18-22 bits above the signal | **excluded**: w overflows any 32-bit store |
| Transposed DF2 | 2 unless both states are kept in 64 bits (doubles the cost) | moderate | no gain over DF1 on this core |
| Coupled (Gold-Rader) / state-variable | 2-4 | low; uniform pole sensitivity | 1-3 more multiplies; only if DF1 + error feedback failed (it does not, § 3.6) |

[D; O&S §§ 6.4-6.9; peak |1/A| computed over 10 Hz-20 kHz.]

### 3.3 Coefficient quantisation and stability
Largest deviation of the quantised magnitude response from the exact one, 10 Hz-20 kHz [D, computed from the cookbook formulas]:

| Filter (+12 dB unless stated) | fs | Q15 | Q20 | Q23 | **Q28** |
|---|---|---|---|---|---|
| low shelf 20 Hz | 44.1 k | unstable | 0.22 dB | 0.032 dB | **0.0005 dB** |
| peak 30 Hz, Q 2 | 44.1 k | 7.8 dB | 0.13 | 0.055 | 0.0022 |
| peak 1 kHz, Q 1 | 44.1 k | 0.003 | 0.0001 | 0 | 0 |
| low shelf 20 Hz | 96 k | unstable | unstable | 0.15 | 0.0046 |
| peak 30 Hz, Q 2 | 96 k | unstable | 0.18 | 0.28 | 0.0059 |
| low shelf 20 Hz | 192 k | unstable | unstable | 0.59 | **0.035** |
| peak 30 Hz, Q 2 | 192 k | unstable | 0.17 | 1.03 | 0.035 |
| peak 100 Hz, Q 1, −12 dB | 192 k | 9.2 | 0.69 | 0.060 | 0.0030 |
| low shelf 10 Hz | 384 k | — | — | — | 0.38 |

Reading [D]: Q15 is unusable (this rules out the cheap 32-bit `MLA` path for EQ); Q23-class fails ≥ 96 kHz (up to 1 dB); **Q28 is adequate up to 192 kHz**
(≤ 0.035 dB, inaudible) and marginal beyond (0.38 dB at 384 kHz, 10 Hz; never runs here, F.010902-4).
**Stability.** A second-order denominator is stable iff (a1, a2) lies inside the stability triangle |a2| < 1, |a1| < 1 + a2 [S O&S]. With Q28 the smallest
1 − a2 in the accepted range (10 Hz, Q 20, 384 kHz) is ≈ 1.6e−5, i.e. ≈ 4,300 quantisation steps (one Q28 step = 2⁻²⁸ = 3.7e−9; ≈ 8,600 times the largest rounding error 2⁻²⁹) from
the boundary [D]; the triangle is still
checked on the **quantised** coefficients (one comparison per band).
**Delta form (documented escape) [D].** Write a1 = −2 + d1, a2 = 1 − ε, b1 = −2 b0 + β, b2 = b0 + γ and store d1, ε, β, γ (all ~1e−3 for LF bands) at Q36: the
192 kHz low-shelf error falls from 0.035 dB to 0.0002 dB for ≈ 10 more single-cycle instructions per sample. Not needed (0.035 dB is inaudible); kept for
sub-10 Hz filters or 384 kHz.

### 3.4 Overflow of the 64-bit accumulator: the shelving bands and the half-scale proof
**The L1 proof the EQ header implies.** Samples |v| ≤ 2³¹, Q28 coefficients: each product ≤ |c| · 2⁵⁹; five products ≤ Σ|c| · 2⁵⁹ < 2⁶³ iff Σ|c| < 16. With
|b0|, |b1|, |b2| ≤ 4, |a1| ≤ 2, |a2| ≤ 1 the sum is ≤ 15: the proof holds *if its premises hold* (F.010902-2).
**The premises fail for shelves [D].** Scanning the whole accepted range (fs 8-384 kHz, f0 10 Hz to just below fs/2, ±12 dB, peaking Q 0.1-20, shelves
slope 1):

| Band type | max Σ\|c\| | max \|b\| | where |
|---|---|---|---|
| peaking | 7.00 | 2.0 | never a problem |
| low shelf | 18.91 | 7.96 | f0 near fs/2 |
| high shelf | 18.92 | 7.96 | low f0 (already 18.4 for a 200 Hz high shelf at 44.1 kHz) |

A +12 dB high shelf has b ≈ 3.98 · (1, −2, 1) near its zeros: |b1| ≈ 7.96, double the claimed bound; 18.9 · 2⁵⁹ > 2⁶³.
**Reachable?** A search over all ±full-scale input sequences of length 16 through the exact saturating recurrence found a largest |acc| of **0.93 · 2⁶³**
(high shelf 10 Hz, 44.1 kHz), 0.91 (200 Hz high shelf), 0.90 (low shelf at 95 kHz / 192 kHz): no overflow found, a 7 % margin, and not a proof (non-extreme
inputs and longer sequences are not covered). A wrap would flip a full-scale sample's sign: a loud click.
**Half-scale proof [D].** Shift the samples right by 1 at the cascade's entry and saturate-shift left by 1 at its exit (2 instructions per sample for the
whole cascade). Then |v| ≤ 2³⁰, each product ≤ |c| · 2⁵⁸, and the sum ≤ 18.92 · 2⁵⁸ = 2^62.24 < 2⁶³ for **every** accepted band: proven by L1 with a factor
1.7 of margin. ∎ Cost: one of the 8 guard bits below a 24-bit source (rounding noise +6 dB, still ≥ 40 dB under the budget for ordinary bands). A per-band
check Σ|c| < 32 at coefficient time keeps a future parameter change from silently breaking the proof. Alternatives: Q4.27 coefficients (|c| < 16) give the
same proof at double the § 3.3 errors (0.07 dB at 192 kHz); clamping every band's output to ±2³⁰ (F.A10902-1) bounds the state instead of the input.
Applied to munix@8e4d7b4's EQ (which had neither half scale nor a band clamp; the chain runs at half scale since ff9c8df: **MUNIX, partly fixed**): C7.10.04 EQ overflow: the accumulator proof.

### 3.5 Round-off noise and DC offset of the recursion
With one rounding at y the error passes through 1/A(z); N = −194.4 + 10 log₁₀ NG dBFS ([A1.09.01 Fixed-point arithmetic](01-fixed-point.md) § 3.5); floor rounding would add a DC offset (q/2) ·
|1/A(1)|. Closed form for a two-pole recursion [D, standard]:

  NG = (1 + a2) / ((1 − a2)((1 + a2)² − a1²))                                              (3.1)

| Filter (+12 dB unless stated) | fs | NG of 1/A | rounding noise | peak \|1/A\| | DC gain 1/A(1) | offset if floor-rounded |
|---|---|---|---|---|---|---|
| peak 1 kHz Q 1 | 44.1 k | 25.7 dB | −168.7 dBFS | — | 34.2 dB | −158.5 dBFS |
| low shelf 20 Hz | 44.1 k | 76.4 dB | −118.0 dBFS | 106.9 dB | 107.8 dB | −84.8 dBFS |
| peak 60 Hz Q 5 | 192 k | 88.2 dB | −106.2 dBFS | 128.3 dB | 108.3 dB | −84.4 dBFS |
| low shelf 20 Hz | 192 k | **95.5 dB** | **−98.9 dBFS** | 132.4 dB | 133.4 dB | **−59.3 dBFS** |
| peak 100 Hz Q 1, −12 dB | 192 k | 68.6 dB | −125.8 dBFS | 99.3 dB | — | — |

Reading [D]: rounding (not floor) is mandatory in the recursion (floor would add up to −59 dBFS of DC). Plain DF1 breaks the ≤ −140 dBFS budget (NG ≤ 54 dB)
for LF bands at high rates: the 20 Hz shelf at 44.1 kHz already exceeds it (−118 dBFS); at 192 kHz the noise reaches −99 dBFS, 31 dB **above** the DAC's floor.
Its spectrum follows |1/A|², concentrated at 20-100 Hz where the ear is least sensitive (F.010902-6): audible only at high volume on bass-heavy quiet passages,
but measurable, and it breaks the budget. *Condition:* the § 3.2 uniformity of [A1.09.01 Fixed-point arithmetic](01-fixed-point.md).

### 3.6 Error feedback
**Statement.** Feeding the discarded fraction of each rounding into the next sample shapes the error by (1 − z⁻¹)ᵏ, cancelling near-DC poles.
**Derivation [D; Laakso & Hartimo, IEEE Trans. SP 40(5), 1992].** Keep e[n] = v − y_q · 2²⁸ (the low 28 bits of the accumulator, signed after rounding) and add
it to the next accumulator before rounding: the error reaching the recursion becomes −(1 − z⁻¹) e[n], a zero at DC that cancels one of the two near-DC poles
of 1/A. Second order adds 2e[n−1] − e[n−2], shaping by (1 − z⁻¹)². Computed impulse responses of (1 − z⁻¹)ᵏ / A(z):

| Filter | fs | NG plain | NG 1st-order EF | NG 2nd-order EF | noise with 1st-order EF + half scale |
|---|---|---|---|---|---|
| low shelf 20 Hz | 44.1 k | 76.4 dB | 22.4 dB | 0.0 dB | −166 dBFS |
| low shelf 20 Hz | 192 k | 95.5 dB | 28.8 dB | 0.0 dB | −160 dBFS |
| peak 60 Hz Q 5 | 192 k | 88.2 dB | 34.0 dB | 0.0 dB | −154 dBFS |
| peak 100 Hz Q 1, −12 dB | 192 k | 68.6 dB | 18.9 dB | 0.0 dB | −169 dBFS |

Cost [D]: extract e (`UBFX`/`BFC`: 1), add it (`ADDS`/`ADC`: 2), one more register (e[n−1], in `lr`, saved once per block). With error feedback the floor bias
is shaped away at DC too, so the rounding constant (2 instructions) can go: **≈ 1-2 cycles per sample and band, ≈ 3 %**, every accepted band within budget.
Second order needs a 15th register (a spill per sample, ≈ 3 more cycles) and is unnecessary.

### 3.7 Limit cycles
**Statement.** With rounding in a recursion a zero input can sustain a small periodic output; amplitude ≲ q / (2(1 − |a2|)).
**Sketch [S Jackson 1969; O&S § 6.9].** For small |y| rounding makes the effective a2 equal to 1 (the filter behaves as if its poles were on the unit circle
while |a2 y| rounds back to |y|); the largest y for which that holds is the bound. In 24-bit LSBs (q = 2⁻⁸ LSB₂₄ for int32 state) [D]: peak 1 kHz Q 1 at
44.1 k: 0.03; low shelf 20 Hz at 44.1 k: 0.7; peak 60 Hz Q 5 at 192 k: 9.9; low shelf 20 Hz at 192 k: 3.0. So at most ≈ 10 LSB₂₄ (20·log10(10/2²³) ≈ −118 dBFS), only after the
input falls to exact digital silence: inaudible, but **they defeat the DAC's auto-mute**, which needs 8,192 static samples ([A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](../06-analog-and-audio-physics/01-sampling-and-quantisation.md)). Error feedback
suppresses granular limit cycles as a side effect [S Laakso & Hartimo]; a zero-run reset removes any remainder. The half-scale cascade doubles the bound in
LSB₂₄; with error feedback on that does not matter.

### 3.8 Cost per band and the band budget
Loop [D, from [A1.09.01 fixed point](01-fixed-point.md) F.010901-1]: one `SMULL` (3-5) + four `SMLAL` (4-7) = 19-33; loads/stores 3; rounding constant 2; recombine `acc >> 28` 2; saturation
3-4; four state moves 4; loop 3-4 → **36-52 cycles**, consistent with the emulator's 48-50 [E] (no device figure yet). Reductions: unroll by 2 with renamed state
(−5-6 cycles, −12 %, ≈ 100 B more code, identical output); peaking bands have b1 = a1, so b1 x1 − a1 y1 = a1 (x1 − y1): one `SMLAL` less (−4-7, −13 %; needs
|x1 − y1| < 2³¹, true at half scale); drop the rounding constant with error feedback (−2); early-terminating multiplies (up to −10, only if one 16-bit operand
suffices: none in an LF band); 32-bit `MLA` with Q15 (−20, **rejected**, § 3.3). Combined **≈ 35-38 cycles** per band, channel and sample. Budget:

  bands_max = ⌊ U_EQ · f_B / (fs · ch · c_band) ⌋                                           (3.2)

With U_EQ = 25 % of core B, stereo [D]:

| fs | f_B = 100 MHz, c = 48 / 36 | f_B = 144 MHz (T-144), c = 48 / 36 |
|---|---|---|
| 44.1 kHz | 5.9 / 7.9 | 8.5 / 11.3 |
| 96 kHz | 2.7 / 3.6 | 3.9 / 5.2 |
| 192 kHz | 1.4 / 1.8 | 1.9 / 2.6 |

*Condition:* cycle counts taken as equal at 100 and 144 MHz (both below the 150 MHz response-cycle switch, own-RAM loads unchanged [D]); at 200 MHz with the
response cycle the loads cost more and the counts must be re-measured. Ten bands at 44.1 kHz = 10 × 88,200 × 36 = 31.8 M cycles/s = 32 % of core B at 100 MHz,
22 % at 144 MHz. U_EQ is a share chosen elsewhere: C7.10.06 EQ band cost: cycles per band, cost per format and rate, where the EQ runs.

### 3.9 FIR facts used everywhere
[D; Crochiere & Rabiner, *Multirate Digital Signal Processing*, 1983]:
- Linear phase ⇔ symmetric (or antisymmetric) coefficients: add pairs first, multiply once: ⌈N/2⌉ multiplies per output; the pre-add needs one bit of headroom.
- Decimation by M: compute only every M-th output: N/M multiplies per **input** sample.
- Interpolation by L: polyphase split into L sub-filters of N/L taps: N/L multiplies per **output** sample.
- Half-band (cut-off at a quarter of the higher rate): every second coefficient zero except the centre (0.5); with symmetry ≈ (N + 1)/4 multiplies per output of a
  ÷2 decimator (27 and 35 taps → 7 and 9 multiplies, F.010902-7).
- **Multistage is cheaper for large factors:** the first stage may be short because its transition band is wide relative to its rate.
- **Kaiser length** N ≈ (A − 7.95) / (14.36 Δf) + 1, A = stop-band attenuation (dB), Δf = transition width / the filter's rate [S O&S § 7.5.3]; length ∝ A − 8.
- Cost of one symmetric tap on the M3: two loads (≈ 3) + one add (1) + one `SMLAL` (4-7) ≈ **8-11 cycles**.
- History by copying the last N − 1 samples to the front after each block (N − 1 = 34, blocks of 256 frames: ≈ 34 × 2 cycles per block, < 1 %) beats a circular
  index (a mask per tap).

### 3.10 The DSD byte-table filter: exactness and overflow (theorems)
**Exactness.** For one output, Σ_{i<N} h_i s_i with s_i ∈ {−1, +1} splits over bytes as Σ_k Σ_{j<8} h_{8k+j} s_{8k+j}; the inner sum depends only on the byte's 8 bits
and equals tab[k][byte] by construction; integer coefficients give integer entries; integer addition is exact. So S1 is **bit-identical** to the direct 152-tap
convolution [D] (a host test agrees, F.010902-8). ∎
**Overflow (L1) [D], from the generated coefficients:**

| Stage | Σh (DC gain) | Σ\|h\| | bound | headroom |
|---|---|---|---|---|
| S1 DSD64 (Q28 integers) | 1.0000 · 2²⁸ | 1.3347 · 2²⁸ | \|y₁\| ≤ 3.58e8 | 2.6 bits |
| S1 DSD128 | 1.0000 · 2²⁸ | 1.2888 · 2²⁸ | \|y₁\| ≤ 3.46e8 | 2.6 bits |
| half-band S2 (Q31, centre + 2 × 7 sides) | 1.0 | 0.5 + 2 · 0.427 = 1.35 | ≤ 1.35 · \|input\| | pre-add of two inputs ≤ 7.2e8 < 2³¹ |
| half-band S3 (centre + 2 × 9 sides) | 1.0 | 0.5 + 2 · 0.470 = 1.44 | ≤ 1.44 · \|input\| | ≤ 2.8 · 2²⁸ after S1 → S2 → S3 |

The 64-bit half-band accumulator stays below 1.44 · 2³¹ · 3.6e8 · 2 ≈ 2.2e18 < 2⁶³ (9.2e18): every stage is overflow-free for every bit pattern; the final clamp to
±2²⁸ before the 3-bit left shift acts only on legal DSD peaks above 0 dBFS PCM (SA-CD 0 dB = −6 dBFS). ∎
**Cost [D].** S1 lookup = `LDRB` (1-2) + address `ADD` (1) + `LDR` (1-2) + `ADD` (1) ≈ 4.5-5.5 cycles (≈ 4.5 when four tables share a base register); S1 DSD64 ≈
19 × (4.5-5.5) + 4 ≈ 90-110 cycles per 176.4 kHz output; S1 DSD128 ≈ 17 × (4.5-5.5) + 4 ≈ 80-98 per 352.8 kHz output; S2 ≈ 7 × (8-11) + 10 ≈ 66-87 per 176.4 kHz
output; S3 ≈ 9 × (8-11) + 10 ≈ 82-109 per 88.2 kHz output. Stereo:

| Stream | M cycles/s | share of core B at 100 MHz | at 144 MHz (T-144) | emulator at 100 MHz |
|---|---|---|---|---|
| DSD64 | 46-58 | 46-58 % | 32-40 % | 72 % [E] |
| DSD128 | 94-120 | 94-120 %: does not fit | 65-83 % | 98-99 % with underruns [E] |

[D]; same cycle-count condition as § 3.8. A single stage ÷64 straight to 88.2 kHz (Kaiser ≈ 830 taps = 104 lookups, ≈ 41 M cycles/s per channel against ≈ 44 M for
three stages) gains nothing: the multistage chain is near optimal (C&R). Per-rate options: C7.10.10 DSD to PCM: the byte-table method, its proofs and its cost.

### 3.11 Integer-ratio rate conversion
**Statement.** Every rate below 32 kHz has a small integer up-factor to a clockable rate that keeps its whole band; 64 kHz has one (×3 → 192 kHz); 128 kHz has none
that keeps its band (×3/2 is fractional; ÷4 to 32 kHz cuts 16-20 kHz); so a fractional resampler is never needed, at the price of refusing or band-limiting 128 kHz.
**Derivation [D from F.010902-4, -5, -9].** 8 / 16 → 32 kHz (×4 / ×2), 11.025 / 22.05 → 44.1 kHz (×4 / ×2), 12 / 24 → 48 kHz (×4 / ×2); 64 → 192 kHz (×3); 128 kHz: the
only integer targets are ÷2 → 64 (not clockable), ÷4 → 32 (cuts 16-20 kHz) or ×3/2 (fractional); DSD decimates to 88.2 / 96 kHz (§ 3.10); 176.4 kHz is exact data on
a clock that ran inexact (F.010902-9): fix the clock first (0 cycles, full bandwidth; C-43, exact only once its test passes) or ÷2 by the 35-tap half-band
(88,200 × (9 × (8-11) + 10) ≈ 7.2-9.6 M cycles/s per channel: 14-19 % of core B stereo at 100 MHz, 10-13 % at 144 MHz; loses the 44.1-88.2 kHz octave). Up-sampling
costs at A = 100 dB (80 dB), 90 % passband, at 100 MHz: 22.05 → 44.1: 139 (109) taps, ≈ 17.5 (13.8) multiplies per output, 13 % (10 %); with a 9 kHz passband 71 (56)
taps, **7 % (5.5 %)**; 11.025 → 22.05 → 44.1: 139 + 24 taps, ≈ 8 %; 16 → 32: 103 taps, 7 %; 8 → 16 → 32: 103 + 26, ≈ 4 %; 24 → 48 / 12 → 24 → 48: 7 % / 4-8 %;
8 / 12 / 16 → 48: ×6 / ×4 / ×3 polyphase ≈ 100-140 taps, 3-7 % (divide by 1.44 for 144 MHz). For low-bandwidth material, 80 dB image rejection and a 9.9 kHz
passband for 22.05 kHz files are adequate. ∎
**64 → 192 kHz is the expensive case [D].** A passband to 0.45 fs_in = 28.8 kHz puts the first image at 35.2 kHz: Δf = 6.4/192 = 0.033; Kaiser at 90 dB → ≈ 172
taps, ≈ 58 per output phase; at ≈ 6-9 cycles per tap that is 350-520 cycles per output, **134-200 M cycles/s stereo**: more than core B at 144 MHz. With a 20 kHz
passband (image at 44 kHz, Δf = 0.125) ≈ 47 taps, ≈ 16 per phase, ≈ 37-55 M cycles/s = 26-38 % at 144 MHz. So the filter requirement, not the ratio, decides
whether 64 kHz fits. The targets and filter grades are chosen in C7.10.09 Rate conversion: integer ratios only and C7.01.04 Rates the DAC cannot take (C-44).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010902-1 | DF2's state needs 18-22 bits above the signal, Q15/Q23 coefficients fail at low frequencies and high rates, and floor rounding makes up to −59 dBFS of DC: a recursive filter must be DF1 with a 64-bit accumulator, ≥ Q28 coefficients and rounding in the recursion, and its quantised coefficients must lie inside the stability triangle. The structure: C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding. | § 3.2, § 3.3, § 3.5 | RAM 16 B state + 20 B coefficients per band and channel · code ≈ 100 B per loop · cycles 36-52 per band, channel and sample · battery ∝ cycles | DF2 overflow; Q15 instability; −59 dBFS DC offset | WORKING |
| R.010902-2 | Cookbook shelves reach Σ\|c\| = 18.9 > 16, so full-scale input has no L1 proof: the cascade must run at half scale (entry `ASR #1`, exit saturating `LSL #1`) or bound each band's state (a clamp), and a per-band check Σ\|c\| < 32 must guard the proof. The fix and its check: C7.10.04 EQ overflow: the accumulator proof. | § 3.4 | RAM 0 · code ≈ 8 B · cycles 2 per sample per cascade · battery ≈ 0; +6 dB rounding noise | an unproven accumulator (0.93 · 2⁶³ reached): a possible sign-flip click | WORKING |
| R.010902-3 | A band's rounding noise is −194.4 + 10 log NG dBFS and LF bands at high rates reach NG 95 dB: bands with NG > 54 dB (closed form 3.1, per band at coefficient time) need first-order error feedback (simplest: always), which also suppresses limit cycles. The noise rule: C7.10.05 EQ noise: round-off noise gain, error feedback, limit cycles. | § 3.5, § 3.6 | RAM 4 B per band and channel · code ≈ 10 B · cycles +1-2 per band and sample (−2 without the rounding constant) · battery ≈ 3 % of the EQ's | noise 31 dB above the DAC floor at 192 kHz; limit cycles defeat auto-mute | WORKING |
| R.010902-4 | Integer ratios keep one coefficient table per factor and a fixed, subtractable delay; a fractional resampler has neither: conversion must be by integer ratios (half-band / polyphase), only for rates with no exact clock, and a clock fix comes first where one exists. Rates below 32 kHz and 64 kHz have integer paths that keep their band; 128 kHz has none (§ 3.11). The targets and filter grades: C7.10.09 Rate conversion: integer ratios only, C7.01.04 Rates the DAC cannot take (C-44). | § 3.11 | RAM ≈ N words of history per channel · code ≈ 0.5-1 KiB per converter [D] · cycles 4-13 % of core B at 100 MHz for the low rates; 64 → 192 kHz 26-140 % at 144 MHz by filter grade · battery ∝ | a fractional resampler's cost and error; 14-19 % of core B for 176.4 kHz | WORKING (C-44) |
| R.010902-5 | A fixed-coefficient FIR can be proven overflow-free only from its generated coefficients: every FIR stage must carry its L1 bound. The DSD chain: C7.10.10 DSD to PCM: the byte-table method, its proofs and its cost. | § 3.10 | RAM 0 · code 0 (build-time) · cycles 0 · battery 0 | overflow on legal extremes | SETTLED (forced by F.010902-7 with § 3.10's proof) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010902-1 | A band at or above fs/2 after a rate change; a band just below fs/2 (20 kHz at 44.1 kHz) is legal and is the large-Σ\|c\| low-shelf case | left out / covered by the half-scale proof | T.01.903-H |
| E.010902-2 | Rate change mid-play | coefficients recomputed for the new fs before the first sample; state reset at FLUSH/SEEK | — |
| E.010902-3 | Gapless join at the same rate | keep state (a reset would click on a continuous waveform) | — |
| E.010902-4 | Coefficient update while playing | a jump with non-zero state can click; crossfade old and new outputs over one block (2× cost for one block) | — |
| E.010902-5 | Full-scale square waves through ten +12 dB bands | saturate, never wrap; the host test should add the § 3.4 worst-case shelving sequences | T.01.903-H |
| E.010902-6 | The input falls to exact digital silence with a high-Q LF band | limit cycles ≤ ≈ 10 LSB₂₄ keep the DAC from auto-muting: error feedback + a zero-run reset | T.08.040-W |
| E.010902-7 | DSD partial blocks at the end of a DSF file; bit-order change across a gapless join; rate-family change; DST-compressed DSDIFF | whole output frames only (< 4·m bytes per channel dropped); tables rebuilt on an order change; filters restart on a family change (re-clock); DST refused | — |
| E.010902-8 | Up-sampled sources across joins; a ÷2 decimator's constant delay (17 samples = 96 µs for 35 taps) | polyphase state continues at the same input rate; restart at another rate; chain delays subtracted in segment bookkeeping (DSD: 11/13 frames) | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010902-1 | Half-scale cascade | turns an unproven accumulator into a proven one; enables O.010902-3 | RAM 0 · code ≈ 8 B · cycles 2 per sample per cascade · battery ≈ 0; +6 dB rounding noise | C7.10.04 EQ overflow: the accumulator proof | WORKING |
| O.010902-2 | Unroll the biquad by 2 with renamed state | −5-6 cycles (−12 %) per band and sample | RAM 0 · code ≈ 100 B · cycles −5-6 · battery saves ∝ | C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding | WORKING |
| O.010902-3 | Peaking-band merge b1 = a1 | −4-7 cycles (−13 %) | RAM 0 · code ≈ 30 B · cycles −4-7 · battery saves ∝; needs half scale | C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding | WORKING (after O.010902-1) |
| O.010902-4 | First-order error feedback, dropping the rounding constant | the noise budget met for every band; −2 cycles back | RAM 4 B per band and channel · code ≈ 10 B · cycles +1-2 −2 · battery ≈ 0 net | C7.10.05 EQ noise: round-off noise gain, error feedback, limit cycles | WORKING |
| O.010902-5 | All of the above | 48-50 → ≈ 35-38 cycles per band (−25 %): 5 → ≈ 8 bands at 44.1 kHz in 25 % of core B at 100 MHz (≈ 11 at 144 MHz) | as above | C7.10.06 EQ band cost: cycles per band, cost per format and rate, where the EQ runs | PENDING T.01.903-H |
| O.010902-6 | Relax DSD S1 to 90 dB stop band | −20 % of S1 (≈ −12 % of the chain) | RAM −3.8 KiB of tables [D] · code 0 · cycles −12 % · battery saves ∝; alias rejection 90 instead of 110 dB (still nothing aliased into 0-20 kHz by design) | C7.10.10 DSD to PCM: the byte-table method, its proofs and its cost | WORKING |
| O.010902-7 | 176.4 kHz by the clock fix instead of the decimator | 14-19 % of core B at 100 MHz and the top octave | RAM 0 · code: one clock-table entry · cycles 0 · battery saves the decimator's energy | C7.01.04 Rates the DAC cannot take | PENDING T.08.031-W (C-43) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010902-1 | a full-scale output sample (sign flip: a loud click) | accumulator wrap on a shelving band without half scale or a band clamp | none | — | R.010902-2 |
| C.010902-2 | the output's low-frequency noise floor | plain DF1 on LF bands at high rates (−99 dBFS) | measurement (T.01.904-B) | — | R.010902-3 |
| C.010902-3 | the DAC's auto-mute | limit cycles after digital silence | DAC mute status | zero-run reset | R.010902-3 |
| C.010902-4 | the filter response | a coefficient change with live state | an audible click | — | crossfade (E.010902-4) |

## 8. Protection and security

EQ parameters come from settings (the listener) or, later, from apps and files: untrusted DSP parameters must be range-checked before coefficient computation (f0,
gain, Q inside the accepted range) so the stability-triangle and Σ|c| proofs hold (C7.13.03 Compute corruption and security). The DAC's own IIR takes kernel-validated coefficients only
(C7.10.08 The DAC's programmable IIR filter as a hardware EQ). Filter arithmetic is defined for any input (integer, saturating); no input-dependent slow paths exist (no denormals).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Can a shelving band overflow the EQ accumulator without the half-scale fix? | T.01.903-H: exhaustive reachable-set search (interval abstraction over x, y states) for the worst accepted shelves, or adopt O.010902-1 directly | no overflow (the search found 0.93 · 2⁶³) | any sequence beyond 2⁶³ → O.010902-1 is a bug fix, not hardening | R.010902-2's urgency |
| Is the LF-band round-off noise measurable as derived? | T.01.904-B: a 192 kHz silence-plus-−60 dBFS 1 kHz file, a +12 dB 20 Hz low shelf, record the line output, FFT 10-200 Hz; repeat with error feedback | noise at 20-40 Hz ≈ 30 dB above the EQ-flat floor; gone with error feedback | no difference → the analogue floor at the jack is above the DAC's 0.55 µV | R.010902-3's priority |
| Do EQ limit cycles keep the DAC from auto-muting? | T.08.040-W: a track ending in digital silence with a 60 Hz Q 5 +12 dB band at 192 kHz; watch the DAC's mute status | not muted after 8,192 silent samples without error feedback or a zero-run reset; muted with them | muted either way → limit cycles never reach the 24-bit LSB on real material | E.010902-6 |
| Is 176.4 kHz exact with the fixed clock entry? | T.08.031-W | within ± 15 ppm | still off | O.010902-7, C-43 |

## 10. Cross-links

- **Up:** [A1.09.01 Fixed-point arithmetic](01-fixed-point.md) — noise gain, the −194.4 dBFS constant and the L1 norm; [A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](../06-analog-and-audio-physics/01-sampling-and-quantisation.md) — quantisation, dither and the DAC's auto-mute after 8,192
  static samples; [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](../06-analog-and-audio-physics/02-delta-sigma-dacs.md) — the DAC's floor that sets the budget.
- **Down:** C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding — the EQ's structure (DF1, Q28, rounding); C7.10.04 EQ overflow: the accumulator proof — the EQ overflow proof applied to today's code; C7.10.05 EQ noise: round-off noise gain, error feedback, limit cycles — EQ noise and
  error feedback; C7.10.06 EQ band cost: cycles per band, cost per format and rate, where the EQ runs — how many bands fit per format; C7.10.09 Rate conversion: integer ratios only — rate-conversion targets and filter grades; C7.10.10 DSD to PCM: the byte-table method, its proofs and its cost — DSD processing per rate;
  C7.10.08 The DAC's programmable IIR filter as a hardware EQ — the DAC's IIR used as EQ; C7.13.03 Compute corruption and security — range checks on untrusted DSP parameters; C7.01.04 Rates the DAC cannot take — unsupported rates and the 176.4 kHz clock.
- **Sideways:** [A1.09.03 Transforms: MDCT, FFT and polyphase synthesis in fixed point](03-transforms.md) — transforms and their scaling; [A1.09.10 Worst-case execution time on a cacheless in-order core](10-wcet.md) — cycle bounds of the loops; R1.01.43 C-43 An exact 176.4 kHz clock: MDIV 0 (÷1) or an even divider only — conflict C-43 (exact 176.4 kHz);
  R1.01.44 C-44 Target rates and filter quality for converted inputs (8/16, 64, 128 kHz) — conflict C-44 (rate-conversion targets).

## 11. Sources

- CS43198 DS1156F2 t3-4, § 7.1.7; RKNanoD TRM V1.0 § 13.1; IEC 61672 (A-weighting); R. Bristow-Johnson, Audio EQ Cookbook (W3C WG Note); REC:M7b; munix@8e4d7b4
  coreb/dsp/peq/peq.c, coreb/include/munix/peq.h, services/eq/eqcoef.c, coreb/modules/dsd/dsd.c, dsd_coef.h, tools/tests/test_peq_host.py, test_dsd_host.py.
- Secondary: Oppenheim & Schafer, *Discrete-Time Signal Processing* 3rd ed. §§ 6.4-6.9, 7.5.3; Jackson, Allerton Conference 1969; Laakso & Hartimo, IEEE Trans. SP
  40(5) 1992; Crochiere & Rabiner, *Multirate Digital Signal Processing* (1983).
