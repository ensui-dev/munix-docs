# Opus CELT decoding: what RFC 6716's prose leaves open

Status: 2026-12-25, corrected after the first implementation (B2's split test, A1's equal costs). This is the
behaviour spec for the clean-room CELT decoder (D-036, F-007).

## How this spec is used

RFC 6716 § 4.3 describes CELT in prose, but several steps there point to the reference code instead of saying what
they compute. MUNIX writes its Opus decoder from the prose (D-036). This file supplies the missing behaviour: what
each open step computes, as rules and formulas, and how to test it.

- It was written by a party that read the RFC's appendix code. It says **what** is computed, not how that code is
  organised, and it uses none of the code's names.
- A second reader that did not have that code checked it for this (2026-12-25; its points are worked in).
- The CELT decoder is written by a separate writer that does not have the reference code (or any other Opus decoder's
  source). It works from:
  - RFC 6716's prose, with the appendix removed;
  - RFC 8251 without its code blocks;
  - this file.
- The errata that matter are stated here:
  - erratum 8881, the window's form (S1);
  - erratum 4853, which concerns only the range encoder of § 5.1.1.
- Everything else about the code (its structure, names, data layout and fixed-point design) is that writer's own.
  It is built for the RKNanoD (Cortex-M3 at 100 MHz, no FPU).
- **Where its content comes from.** Every rule this spec adds beyond the prose, with its exact constants (for
  example the coefficients of B2's `cq` and `λt`, A1's cost exception, A3's offsets and thresholds, B2's margins, the
  noise generator), was read in RFC 6716's code components (Copyright (c) 2007-2012 IETF Trust, CSIRO, Xiph.Org
  Foundation, Gregory Maxwell; Simplified BSD License) and written up here as behaviour. Those rules and constants
  are facts of the format, which any compatible decoder must use (decision D-038, amended by the user on
  2026-12-25).
- Four numeric tables below are not rules but data, copied from those code components: the coarse-energy model
  and the inter prediction coefficients (E2), the band means (E4) and the band caps (A2). Code that carries them
  must carry the RFC's notice and licence (in MUNIX: a third-party component, D-038). Every other table here is
  printed in the prose or defined by a rule.
- The full text of that notice and licence:
  [LICENSES/BSD-3-Clause-RFC6716.txt](https://github.com/ensui-dev/munix-docs/blob/main/LICENSES/BSD-3-Clause-RFC6716.txt).

**Proof.**
- Steps marked **[parse]** change the range decoder's state. The test vectors prove them: after each packet, the
  decoder's final range must equal the value stored for it (M).
- Steps marked **[signal]** change only the output. Unit tests prove them, and so does the PCM measure (M).

## Symbols

Each symbol means one thing in this file. Indices `i` and `j` are bands, and `c` is a channel.

| Symbol | Meaning |
|---|---|
| `nb`, `T` | the frame's length in bytes, and `T = 8 nb` in bits. For hybrid frames, the whole frame shared with SILK |
| `tell`, `tell8` | bits used so far (§ 4.1.6), in whole bits and in eighth-bits |
| `LM`, `M` | `LM = log2(frame samples / 120)` (0-3), `M = 2^LM` |
| `C` | coded channels (1, 2) |
| `edge_i`, `w_i`, `n_i` | band edges at `LM = 0` (Table 55's first column, as running sums), `w_i = edge_(i+1) − edge_i`, `n_i = w_i M` bins per channel |
| `start`, `end` | the coded bands `[start, end)`: `start` 0, or 17 in hybrid frames; `end` 13 (NB), 17 (MB, WB), 19 (SWB), 21 (FB) |
| `E`, `Ê`, `H1`, `H2` | a band's energy (log2 amplitude, relative to its mean), the previous frame's, and the two history values (E5) |
| `v` | a coarse energy residual (E1, E2) |
| `f0`, `d` | the Laplace-like model's zero frequency and decay (E1) |
| `α`, `β`, `p` | the energy predictor's coefficients and its in-frame state (E2) |
| `Φ_i`, `π_i` | fine energy bits per channel and the final-pass priority (A3, E3) |
| `cost(N, q)`, `K(q)`, `q_max(N)` | codebook cost, pulse count and largest index (A1) |
| `cap_i` | band cap (A2) |
| `Ω` | the allocation budget (F, A3) |
| `a_i` | a band's shape allocation (A3) |
| `nc` | the number of coded bands (A3) |
| `I` | the intensity band (A3) |
| `γ` | the allocation's balance and the band loop's surplus (A3, B1) |
| `R` | shape bits still free in the band loop (B1, B2) |
| `B` | short blocks in a frame or part of a band |
| `F` | the occupancy mask (B2) |
| `Q`, `t`, `θ` | split-angle resolution, index and angle (B2) |
| `tr`, `o_i` | the allocation trim and band boosts (F) |
| `Tp`, `G` | post-filter period and gain (F, S2) |
| `W(m)` | the 120-sample window (S1) |
| `α_d` | the de-emphasis coefficient (S3) |

**Arithmetic.**
- `⌊x⌋` is the floor.
- `a quot b` is integer division that truncates toward zero; for non-negative values it is the floor.
- `x >> k` on a negative `x` is the floor of `x / 2^k`.
- `[cond]` is 1 if the condition holds, else 0.

**The reset state** (a new stream, or a decoder reset):
- every band's `Ê = 0`, `H1 = H2 = −28`, both channels;
- the overlap tail (S1) and the post-filter's output history (S2) are zeros;
- both post-filter parameter sets are `(Tp = 15, G = 0, tapset 0)`;
- the de-emphasis memory (S3) is 0;
- the "previous final range" that seeds the noise generator (B3) is 0.

## E. Energies

### E1. The Laplace-like distribution [parse]

The § 4.3.2.1 prose names this distribution but does not define it. Each coarse energy residual `v` (a signed
integer) is one symbol of a distribution over the integers, with total frequency 32768. It has two parameters:
- `f0`, the frequency of 0;
- `d`, a decay with `d/16384` the rate at which the frequencies fall.

The frequency of each value:
- `freq(0) = f0`.
- For magnitudes `k ≥ 1`, each sign has the same frequency `g_k`:
  - `g_1 = ⌊(32736 − f0) · (16384 − d) / 32768⌋ + 1`
  - `g_(k+1) = ⌊(2 g_k − 2) · d / 32768⌋ + 1`

  So once `g_k = 1`, every larger magnitude has frequency 1.

The intervals are laid out in order, starting at 0:
- `[0, f0)` is 0;
- then for `k = 1, 2, …`: `−k` takes the next `g_k` values, then `+k` the next `g_k`.

The value decoded is the one whose interval contains the 15-bit value from § 4.1.3's binary decode
(`ec_decode_bin()` with 15 bits). The interval passed to the update is clipped above at 32768.

- The tail of frequency-1 magnitudes can be long. Reach a magnitude in it directly, not one at a time.
- Every 15-bit value falls in some interval, so decoding never fails.

### E2. Coarse energy [parse for the symbols, signal for the values]

The order is band by band from `start` to `end − 1`, and within a band channel 0 then channel 1.

**The symbol.** Let `r = T − tell`, measured just before the symbol.
- If `r ≥ 15`: an E1 symbol. Its parameters are band `b = min(i, 20)`'s pair `(x, y)` in the table below, chosen by
  `LM` and the intra flag: `f0 = 128x` and `d = 64y`.
- Otherwise if `r ≥ 2`: one symbol of the probabilities `{2, 1, 1}/4` (inverse CDF `{2, 1, 0}`, `ftb = 2`). Values
  0, 1 and 2 mean `v = 0, −1, +1`.
- Otherwise if `r ≥ 1`: one bit with `logp = 1`; `v = −bit`.
- Otherwise `v = −1`, with nothing read.

**The value** (E's units are log2 amplitude):
- Raise `Ê` (this band and channel's energy as the previous frame left it, E5) to at least `−9`.
- Then `E = α · Ê + p + v`.
- The in-frame predictor `p` starts at 0 for each channel at `start`. After each band, `p ← p + (1 − β) · v`.
- Inter frames use `α_LM` and `β_LM`:

  | LM | 0 | 1 | 2 | 3 |
  |---|---|---|---|---|
  | α (× 32768) | 29440 | 26112 | 21248 | 16384 |
  | β (× 32768) | 30147 | 22282 | 12124 | 6554 |

- Intra frames use `α = 0` and `β = 4915/32768` (the prose gives these two).
- An energy below `−28` may be held at `−28` (inaudible; this bounds a fixed-point range).

**The model table**: pairs (probability of 0, decay) in 1/256 for bands 0-20, by LM (120, 240, 480, 960 samples),
each first for inter frames, then intra:

```
LM 0 inter: 72,127, 65,129, 66,128, 65,128, 64,128, 62,128, 64,128, 64,128, 92,78, 92,79, 92,78, 90,79,
            116,41, 115,40, 114,40, 132,26, 132,26, 145,17, 161,12, 176,10, 177,11
LM 0 intra: 24,179, 48,138, 54,135, 54,132, 53,134, 56,133, 55,132, 55,132, 61,114, 70,96, 74,88, 75,88,
            87,74, 89,66, 91,67, 100,59, 108,50, 120,40, 122,37, 97,43, 78,50
LM 1 inter: 83,78, 84,81, 88,75, 86,74, 87,71, 90,73, 93,74, 93,74, 109,40, 114,36, 117,34, 117,34,
            143,17, 145,18, 146,19, 162,12, 165,10, 178,7, 189,6, 190,8, 177,9
LM 1 intra: 23,178, 54,115, 63,102, 66,98, 69,99, 74,89, 71,91, 73,91, 78,89, 86,80, 92,66, 93,64,
            102,59, 103,60, 104,60, 117,52, 123,44, 138,35, 133,31, 97,38, 77,45
LM 2 inter: 61,90, 93,60, 105,42, 107,41, 110,45, 116,38, 113,38, 112,38, 124,26, 132,27, 136,19, 140,20,
            155,14, 159,16, 158,18, 170,13, 177,10, 187,8, 192,6, 175,9, 159,10
LM 2 intra: 21,178, 59,110, 71,86, 75,85, 84,83, 91,66, 88,73, 87,72, 92,75, 98,72, 105,58, 107,54,
            115,52, 114,55, 112,56, 129,51, 132,40, 150,33, 140,29, 98,35, 77,42
LM 3 inter: 42,121, 96,66, 108,43, 111,40, 117,44, 123,32, 120,36, 119,33, 127,33, 134,34, 139,21, 147,23,
            152,20, 158,25, 154,26, 166,21, 173,16, 184,13, 184,10, 150,13, 139,15
LM 3 intra: 22,178, 63,114, 74,82, 84,83, 92,82, 103,62, 96,72, 96,67, 101,73, 107,72, 113,55, 118,52,
            125,52, 118,52, 117,55, 135,49, 137,39, 157,32, 145,29, 97,33, 77,40
```

### E3. Fine and final energy [parse]

§ 4.3.2.2 describes both passes. What it leaves open:
- **The first fine pass** comes right after the allocation (A3), before the band shapes.
  - For each band with `Φ_i > 0`, each channel reads `Φ_i` raw bits (§ 4.1.4) as `f`.
  - `E += (f + ½)/2^(Φ_i) − ½`.
- **The final pass** comes after the band shapes and the anti-collapse bit. It may use `T − tell` bits, measured
  there.
  - For priority 0 then priority 1: go through the bands from `start` up, while at least `C` bits are left.
  - A band takes part if `π_i` matches and `Φ_i < 8`.
  - Each channel then reads one raw bit `f`, and `E += (f − ½)/2^(Φ_i + 1)`.

### E4. Band means and amplitude [signal]

The coded energies are relative to a fixed per-band mean that the prose never states. The mean of band `i`, in
log2 units, is `μ_i / 16` (band 0's is 6.4375), with `μ` =
`103, 100, 92, 85, 81, 77, 72, 70, 78, 75, 73, 71, 78, 74, 69, 72, 70, 74, 76, 71, 60`.

A band's amplitude is `2^(E + μ_i/16)`, with the exponent capped at 32 (RFC 8251 § 8). That amplitude multiplies
the band's unit-norm shape (D1).

### E5. Energy history across frames [signal]

The history never changes what is read. E1's parameters depend only on `LM`, the intra flag and the band.

Each channel keeps `Ê`, `H1` and `H2` per band. In order:
1. **At the start of a frame with `C = 1`:** each band's channel-0 `Ê` becomes the larger of the two channels'.
   E2 predicts from that.
2. **A silent frame**, after its bands: every coded channel's `E` is `−28` for all bands.
3. **After the frame** (after the final fine bits, anti-collapse and step 2):
   1. If `C = 1`, channel 1's energies become a copy of channel 0's.
   2. If the frame is not transient: `H2 ← H1` and `H1 ← E` (this frame's). If it is transient:
      `H1 ← min(H1, E)`, and `H2` stays.
   3. Bands outside `[start, end)`, in both channels: `E = 0` and `H1 = H2 = −28`.
   4. `Ê ← E`.

## F. The frame's flags and budgets [parse]

The decoding order is Table 56's. These are its conditions, which the prose does not give. Each `tell` is measured
just before the symbol.

1. **Silence.**
   - If `tell ≥ T`, the frame is silent.
   - Else if `tell = 1`, one bit with `logp = 15`.
   - Else the frame is not silent, and nothing is read.

   From here on a silent frame is treated as if all `T` bits had been read: `tell` reports `T` afterwards. The
   range decoder's state is not touched, so the frame's final range is the one after the silence bit.
2. **Post-filter**, only if `start = 0` and `tell + 16 ≤ T`. One bit (`logp = 1`). If it is set:
   - the octave, `ec_dec_uint` with `ft = 6`, so 0..5. (The prose says "between 0 and 6"; Table 56's "uniform (6)"
     and the 15-1022 period range agree with 0..5.)
   - The fine pitch, `4 + octave` raw bits. `Tp = 2^(4 + octave) + fine − 1`.
   - The gain, 3 raw bits `k`. `G = 3(k + 1)/32`.
   - The tapset, only if `tell + 2 ≤ T` (else 0): inverse CDF `{2, 1, 0}` with `ftb = 2`.

   If the bit is 0 or not read, the frame's post-filter is off: `(Tp = 15, G = 0, tapset 0)`.
3. **Transient**, only if `LM > 0` and `tell + 3 ≤ T`: one bit with `logp = 3`. Otherwise 0.
4. **Intra**, only if `tell + 3 ≤ T`: one bit with `logp = 3`. Otherwise 0.
5. **Coarse energy** (E2).
6. **TF** (F1).
7. **Spread**, only if `tell + 4 ≤ T`: inverse CDF `{25, 23, 2, 0}` with `ftb = 5`. Otherwise 2 ("normal").
8. **Band boosts** (§ 4.3.3), measured in `tell8`, with a budget `T8 = 8T` that each granted boost lowers.
   - The first flag of the frame has `logp = 6`.
   - For band `i`, the quantum is `min(8 C n_i, max(48, C n_i))`.
   - While `tell8 + 8 logp < T8` and the band's boost is below `cap_i` (A2): read a flag with the current `logp`.
     - If it is 0, stop.
     - If it is 1, add the quantum to the band's boost `o_i` and subtract it from `T8`. Each further flag in the
       same band has `logp = 1`.
   - After a band whose boost is non-zero, the first-flag `logp` for later bands becomes `max(2, logp − 1)`.
9. **Trim** `tr`, only if `tell8 + 48 ≤ T8` (with `T8` after the boosts): inverse CDF
   `{126, 124, 119, 109, 87, 41, 19, 9, 4, 2, 0}` with `ftb = 7`. Otherwise 5.
10. **The allocation budget.** `Ω = 8T − tell8 − 1`, without the boosts subtracted (they are the `o_i`).
    - An anti-collapse reserve of 8 is taken from `Ω` if the frame is transient, `LM ≥ 2` and `Ω ≥ 8(LM + 2)`.
    - Then the allocation (A3), which may itself read skip, intensity and dual-stereo symbols.
11. **Fine energy** (E3), then the **band shapes** (B1, with `T_s = 8T − reserve`).
12. **Anti-collapse**: if the reserve was taken, one **raw** bit (§ 4.1.4), even though Table 56 lists it as
    `{1, 1}/2`.
13. **Final fine energy** (E3).

**The prose's boost description differs from the code twice.** The vectors follow the code, as written above:
- § 4.3.3's loop compares against "total_bits plus total_boost". The decoder compares against the budget with the
  boosts already taken off.
- Its quantum is given per channel's `N`. It is `C n_i`.

### F1. TF changes [parse]

Tables 60-63 give the TF resolution. The budget rules are left open.
- **`logp` per band:** for the first band (`start`), 2 if transient, else 4. For every later band, 4 if transient,
  else 5, whether or not an earlier flag was read.
- **The selector reserve** of 1 bit is taken if `LM > 0` and `tell + logp + 1 ≤ T`, with the first band's `logp`
  and `tell` measured before the first flag.
- **Each band's flag** is read only if `tell + logp ≤ T − reserve`.
- **The raw TF value** `r_i`: a running value, 0 at `start`. Each decoded bit is XORed into it, and each band takes
  the running value as it stands, whether or not its own flag was read.
- **The selector bit.** Let `f* = OR of all r_i`. The selector (`logp = 1`) is read only if the reserve was taken
  and the table entry for (`LM`, transient, selector 0, `f*`) differs from the one for selector 1. Otherwise the
  selector is 0. Over Tables 60-63 this is the case § 4.3.1 calls "can have an impact".
- **Each band's TF change** is the table entry for (`LM`, transient, selector, `r_i`).

## A. Allocation [parse]

### A1. Codebook costs

`V(N, K)` is § 4.3.4.2's codebook size.
- **Pseudo-pulse counts.** A band uses only counts from the sequence `K(q)`: `K(q) = q` for `q < 8`, and
  `K(q) = (8 + (q mod 8)) · 2^(⌊q/8⌋ − 1)` for `q ≥ 8`. Index `q` runs from 0 to `q_max(N)`, the largest `q ≤ 40`
  with `V(N, K(q)) < 2^32`.
- **The cost** of index `q > 0` in a vector of `N` bins is `cost(N, q) = ⌈8 · log2 V(N, K(q))⌉` eighth-bits, with
  one exception: the format uses `cost(11, 9) = 178`, one more than that formula. `cost(N, 0) = 0`, and for `N = 1`,
  `cost = 8` for every `q > 0`.
  - Costs never decrease with `q`, but they are not strict: for `N = 2`, `q` = 15 and 16 have equal costs, and so
    do 23/24, 31/32 and 39/40 (for example, `V(2, 15) = 60` and `V(2, 16) = 64` both give 48).
  - `N` takes 23 distinct values: the `w_i · 2^j / 2` for `j = 0..4` that are not 0. Precompute the costs at build
    time.
- **Bits to pulses.** For a budget of `b` eighth-bits, `q` is the index in `[0, q_max]` whose cost is nearest to
  `b`, with ties going to the smaller (that also covers equal costs). If `b ≤ 0`, `q = 0`. Above the largest cost, `q = q_max`.
- **Pulses to bits** is `cost(N, q)`.
- **Vectors of one bin** (`N = 1`) have no codebook beyond a sign (B2).

### A2. Band caps

Each band has a cap, the most bits it can use, in eighth-bits. `cap_i = ⌊(κ[LM][C][i] + 64) · C · n_i / 4⌋`, with
`κ` this table (per LM 0-3: the 21 bands for `C = 1`, then for `C = 2`):

```
LM 0, C 1: 224,224,224,224,224,224,224,224,160,160,160,160,185,185,185,178,178,168,134, 61, 37
LM 0, C 2: 224,224,224,224,224,224,224,224,240,240,240,240,207,207,207,198,198,183,144, 66, 40
LM 1, C 1: 160,160,160,160,160,160,160,160,185,185,185,185,193,193,193,183,183,172,138, 64, 38
LM 1, C 2: 240,240,240,240,240,240,240,240,207,207,207,207,204,204,204,193,193,180,143, 66, 40
LM 2, C 1: 185,185,185,185,185,185,185,185,193,193,193,193,193,193,193,183,183,172,138, 65, 39
LM 2, C 2: 207,207,207,207,207,207,207,207,204,204,204,204,201,201,201,188,188,176,141, 66, 40
LM 3, C 1: 193,193,193,193,193,193,193,193,193,193,193,193,194,194,194,184,184,173,139, 65, 39
LM 3, C 2: 204,204,204,204,204,204,204,204,201,201,201,201,198,198,198,187,187,175,140, 66, 40
```

This was checked against the RFC's table data value for value. § 4.3.3 says to use it as data, and gives the same
conversion.

### A3. The allocation

This is the procedure that § 4.3.3 lists but does not define.

**Inputs:**
- the budget `Ω` (F step 10);
- the boosts `o_i`, the caps and the trim `tr`;
- `C`, `LM`, `start` and `end`.

**Outputs, per band:**
- a shape allocation `a_i` in eighth-bits;
- fine bits `Φ_i` and a priority `π_i`;
- `nc`, `I`, the dual-stereo flag, and a balance `γ` for B1.

**Two tables:**
- `λ(k) = ⌈8 log2(k + 1)⌉` for `k = 0..23`:
  `0, 8, 13, 16, 19, 21, 23, 24, 26, 27, 28, 29, 30, 31, 32, 32, 33, 34, 34, 35, 36, 36, 37, 37`.
- `ℓ_i = ⌈8 log2 w_i⌉`: 0 for bands 0-7, 8 for 8-11, 16 for 12-14, 21 for 15-16, then 24, 29, 34, 36.

The steps:
1. **Reserves.**
   - `Ω ← max(Ω, 0)`. A skip reserve `r_S = 8` is taken from `Ω` if `Ω ≥ 8`, else `r_S = 0`.
   - If `C = 2`, an intensity reserve `r_I = λ(end − start)`.
     - If `r_I > Ω`, then `r_I = 0`.
     - Otherwise take it from `Ω`. Then a dual-stereo reserve `r_D = 8` is taken if `Ω ≥ 8`, else `r_D = 0`.
   - With `C = 1`, both are 0.

   (§ 4.3.3 says "greater than 8" for both one-bit reserves; the vectors require `≥ 8`.)

   `r_I` covers the uniform intensity symbol of step 9, which has `nc + 1 − start` values: `λ` of the band count
   is its cost. The prose's "log2 of the number of coded bands" is this, rounded up in eighth-bits.
2. **Per band, for `start ≤ i < end`:**
   - a threshold `ξ_i = max(8C, ⌊3 n_i / 2⌋)`;
   - a trim offset `τ_i = ⌊C · w_i · (tr − 5 − LM) · (end − i − 1) · 2^(LM+3) / 64⌋` (floor, also when negative),
     and `8C` less when `n_i = 1`.
3. **A quality's per-band value.** With Table 57's entry `A[i][ψ]` for quality `ψ`:
   - `y_i(ψ) = ⌊C · w_i · A[i][ψ] · M / 4⌋`;
   - if that is positive, `y_i(ψ) ← max(0, y_i(ψ) + τ_i)`;
   - then `+ o_i`.
4. **The total `S(x)` of band values `x_i`.** Find the highest band (from `end − 1` down) with `x_i ≥ ξ_i`.
   - That band and every band below it count `min(x_i, cap_i)`.
   - Each band above it counts `8C` if `x_i ≥ 8C`, else 0.
   - `S` never decreases when the `x_i` grow, because `cap_i ≥ 25C` and `ξ_i ≥ 8C`. So any search finds the values
     defined in steps 5 and 7.
5. **The quality.** `ψ_hi` is the smallest `ψ` in 1..10 with `S(y(ψ)) > Ω`, or 11 if there is none.
   `ψ_lo = ψ_hi − 1`.
6. **The two ends**, for every band:
   - The lower end `x1_i` is step 3 for `ψ_lo`, without `o_i` when `ψ_lo = 0`.
   - The upper end `x2_i` is step 3 for `ψ_hi`. When `ψ_hi = 11` (past the table), `cap_i` stands in for the table
     value and the trim rule and boost still apply: `x2_i = max(0, cap_i + τ_i) + o_i`.
   - `Δx_i = max(0, x2_i − x1_i)`.
   - The skip floor `z` is the highest band with `o_i > 0`, or `start` if none has one.
7. **The interpolation.** `m*` is the largest `m` in 0..63 with `S(x1 + ⌊m Δx / 64⌋) ≤ Ω`, or 0 if there is none.
   Each band's value is then `x_i = x1_i + ⌊m* Δx_i / 64⌋`, and:
   - the bands above the highest one that reaches `ξ_i` get `8C` if `x_i ≥ 8C`, else 0;
   - the rest keep `x_i`;
   - every band is then capped at `cap_i`.

   These are the `a_i`. Their sum is `U`. **The pool** is `Ω − U`, the bits not yet given out: a return to the
   pool lowers `U` or raises `Ω`, with the same effect.
8. **Skipping**, from the top. `nc` starts at `end`. Repeatedly, with `j = nc − 1`:
   - If `j ≤ z`: return `r_S` to the pool and stop.
   - What band `j` would get with the bits not yet used: let `Δe = edge_nc − edge_start`, `left = Ω − U`,
     `per = ⌊left / Δe⌋` and `rem = max(left − per · Δe − (edge_j − edge_start), 0)`. Then
     `bb = a_j + per · w_j + rem`.
   - If `bb ≥ max(ξ_j, 8C + 8)`: read one bit (`logp = 1`).
     - If it is 1, stop: band `j` is coded.
     - If it is 0, the bit was paid for: `U += 8` and `bb −= 8`.

     A band below that level is skipped without a bit.
   - The skipped band's allocation returns to the pool: `U −= a_j`.
   - If `r_I > 0`, the intensity reserve shrinks to `λ(j − start)` (fewer bands to choose from), and the
     difference returns to the pool.
   - The band keeps one fine bit per channel if it can: if `bb ≥ 8C`, `a_j = 8C` (taken from the pool); else
     `a_j = 0`.
   - `nc ← nc − 1`, and repeat.
9. **Stereo parameters.**
   - If `r_I > 0`: `I = start + ec_dec_uint(ft = nc + 1 − start)`. Otherwise `I = 0`.
   - If `I ≤ start`, `r_D` returns to the pool and is 0.
   - If `r_D > 0`, the dual-stereo flag is one bit (`logp = 1`); otherwise 0.
10. **The rest.** `left = Ω − U` and `Δe = edge_nc − edge_start`. Every coded band (`start ≤ j < nc`) gets
    `⌊left/Δe⌋ · w_j` more. What remains of `left` then goes, from `start` up, `min(remaining, w_j)` to each band.
11. **Fine bits.** Go through the coded bands from `start` up, carrying the previous band's excess `χ0` (0 at the
    start). First `a_j += χ0`. Then:
    - **If `n_j > 1`:**
      - `χ = max(a_j − cap_j, 0)` and `a_j −= χ`.
      - `η = C n_j`, plus 1 if `C = 2`, `n_j > 2`, the frame is not dual stereo and `j < I`.
      - `Λ = η (ℓ_j + 8 LM)` and `ω = ⌊Λ/2⌋ − 21η`. Add `2η` to `ω` if `n_j = 2`.
      - Then, if `a_j + ω < 16η`, `ω += ⌊Λ/4⌋`; otherwise, if `a_j + ω < 24η`, `ω += ⌊Λ/8⌋`.
      - `Φ_j = max(0, (a_j + ω + 4η) quot (8η))`.
      - If `C Φ_j > ⌊a_j / 8⌋`, then `Φ_j = ⌊a_j / (8C)⌋`.
      - `Φ_j ← min(Φ_j, 8)` and `π_j = [8η Φ_j ≥ a_j + ω]`.
      - `a_j −= 8 C Φ_j`.
    - **If `n_j = 1`:** `χ = max(0, a_j − 8C)`, `a_j −= χ`, `Φ_j = 0` and `π_j = 1`.
    - **If `χ > 0`:**
      - `e = min(⌊χ / (8C)⌋, 8 − Φ_j)`; `Φ_j += e`.
      - `π_j = [8Ce ≥ χ − χ0]`.
      - `χ −= 8Ce`.
    - `χ0 ← χ`.

    After the last coded band, `γ = χ0`.
12. **Skipped bands** (`nc ≤ j < end`): `Φ_j = ⌊a_j / (8C)⌋`, `π_j = [Φ_j < 1]` and `a_j = 0`.

## B. Band shapes

§ 4.3.4 gives the PVQ codebook (decode it as § 4.3.4.2 writes), and the ideas of spreading, splitting, TF changes
and folding. What follows is the exact behaviour around them.

### B1. The band loop [parse + signal]

Let `T_s = 8T − (anti-collapse reserve)` and `t_start` = `tell8` at the first band.

For each band `i` from `start` to `end − 1`, with `t_i` = `tell8` at the band's start:
1. **The free bits.** `R = T_s − t_i − 1`.
2. **The surplus.** `γ_i = γ + Σ_(start ≤ j < i) a_j − (t_i − t_start)`: the balance plus what earlier bands were
   given but did not use.
3. **The band's budget.**
   - Coded bands (`i < nc`): `b = a_i + (γ_i quot min(3, nc − i))`, clamped to `[0, min(R + 1, 16383)]`.
   - Other bands: `b = 0`.
4. **The fold memory.** Each channel has a vector over every bin of the frame. Each band leaves its output there
   (B2's fold output), and later bands fold from it.
   - The fold band `φ`: 0 at the frame's start, meaning no fold band yet.
   - At band `i`, `φ` becomes `i` when two things hold:
     - `M·edge_i − n_i ≥ M·edge_start`, or `i = start + 1` (RFC 8251 § 9);
     - band `i − 1`'s budget `b` exceeded `8 n_(i−1)`, or `φ = 0`.
   - RFC 8251 § 9 also copies at `i = start + 1`. With `n_a = n_start` and `n_b = n_(start+1)`, each channel's fold
     memory gets the `n_b − n_a` values starting at bin `M·edge_start + 2n_a − n_b`, copied to bin
     `M·edge_start + n_a` onwards. Nothing is copied when `n_b ≤ n_a`, as in CELT-only frames.
5. **The fold source and the collapse estimate.**
   - A fold source is used only if `φ ≠ 0` and (spread ≠ 3, or the frame is transient, or the band's TF change is
     negative).
   - It starts at bin `e0 = max(M·edge_start, M·edge_φ − n_i)` and is `n_i` long.
   - Its collapse estimate per channel is the OR of the collapse masks of the bands `[f_lo, f_hi)`:
     - `f_lo` is the largest band below `φ` whose `M·edge` is `≤ e0`;
     - `f_hi` is the smallest band from `φ` up whose `M·edge` is `≥ e0 + n_i`, and at most `i` (RFC 8251 § 9).
   - Without a fold source, the estimate is all `B` bits set. `B` is the frame's block count: `M` if transient,
     else 1.
6. **Intensity and dual stereo.** If the frame is dual stereo and `i = I`, dual stereo ends from this band on.
   Each of channel 0's fold-memory bins from `M·edge_start` up to `M·edge_i` becomes the mean of the two channels'.
7. **Decoding** (B2), at depth 0 with gain 1:
   - **Dual stereo:** channel 0, then channel 1, as two mono calls with budget `⌊b/2⌋` each. Each call uses its
     channel's fold memory and collapse estimate.
   - **Otherwise:** one call. It gets `Y` if `C = 2`, and the estimate is the OR of both channels'. It writes
     channel 0's fold memory, and both channels take its collapse mask.

### B2. Decoding one band or part of a band [parse + signal]

**A call's inputs:**
- a vector `X` of `N` bins, and for a joint stereo band a second vector `Y`;
- a budget `b`;
- the block count `B`, the band's TF change `tf` and the band index `i`;
- a fold source `L` of `N` values (or none) and a fold output `O` (or none);
- a depth (0 for a band, and for each of the two halves of a joint stereo split; one more per split below);
- a gain `g` (1 at depth 0);
- the occupancy mask `F` (`B` bits; the collapse estimate at depth 0);
- the split level `ν`, which starts at `LM`.

**What it returns and spends.** It returns a collapse mask of `B` bits: bit `k` set means short block `k` has
energy. It lowers `R` by the bits it spends, counted as stated below and not by `tell` (except the angle's).
- Costs are A1's for the current length `N`.
- `ν` steps down by one with each mono split, to −1 at the lowest.

**N = 1.**
- For `X`, then `Y` if there is one: if `R ≥ 8`, read one raw bit, and `R −= 8`, `b −= 8`. The value is −1 if the
  bit is 1, else +1. With no bit left, +1.
- If `O` is given, `O[0] = X[0]`. Return 1.

**TF at depth 0** (mono calls only, not joint stereo). The transforms below act on a private copy of the fold
source. The fold memory never changes here. Let `ρ = max(tf, 0)` and `B_in = B`.
1. **Recombination**, for `k = 0..ρ−1`:
   - apply `H(N/2^k, 2^k)` to the source;
   - merge the occupancy mask's bit pairs (new bit `j` = old bit `2j` OR old bit `2j + 1`).

   Then `B ← B / 2^ρ`. The block length is `J = N/B`.
2. **Time division.** `nd = min(−tf, the number of times 2 divides J)` when `tf < 0`, else 0. For `k = 0..nd−1`:
   - apply `H(J/2^k, B · 2^k)` to the source;
   - `F ← F | (F << (B · 2^k))`.

   Then `B ← B · 2^nd` and `J ← J / 2^nd`.
3. **The block count.** `B* = B` (the call's `B` on entry for a joint stereo call or below depth 0).
4. **Reordering.** If `B* > 1` (at depth 0, mono), reorder the source with `Γ(J / 2^ρ, B* · 2^ρ, h)`, where `h`
   means `B_in = 1`.

**The two transforms.**
- `H(n, s)` is a Haar step on a vector seen as `s` interleaved sub-vectors of `n` values each. For each `k < s`
  and `j < n/2`, the pair `x = v[s·2j + k]`, `y = v[s(2j+1) + k]` becomes `((x + y)/√2, (x − y)/√2)`.
- `Γ(n, s, h)` gathers each of the `s` interleaved sub-vectors into one run: value `v[j·s + k]` goes to
  `u[ord(k)·n + j]`.
  - Without `h`, `ord(k) = k`.
  - With `h`, `ord` is the sequency order: `ord(k) = s − 1 − c(k)`, where `c(k)` is the number of sign changes
    along row `k` of the natural-order Hadamard matrix of size `s` (entry `j` is `(−1)^popcount(k AND j)`). For
    `s = 2`: 1, 0; `s = 4`: 3, 0, 2, 1; `s = 8`: 7, 0, 4, 3, 6, 1, 5, 2;
    `s = 16`: 15, 0, 8, 7, 12, 3, 11, 4, 14, 1, 9, 6, 13, 2, 10, 5.
  - `Γ⁻¹` scatters the runs back.

**The split decision.**
- A joint stereo call always splits, into mid and side, with `N` unchanged.
- A mono call splits in halves if `ν ≠ −1`, `b ≥ cost(N, q_max(N)) + 12` and `N > 2`. Then:
  - `N ← N/2` (the length used from here on in this call), and the second half becomes `Y`;
  - `ν ← ν − 1`;
  - if `B = 1`, `F ← (F & 1) | (F << 1)`;
  - `B ← ⌈B/2⌉`.

  `B*` keeps its value.

**The split.**
1. **The angle's resolution `Q`.** With the current `N` and `ν`:
   - `ζ = ℓ_i + 8ν` and `σ = ⌊ζ/2⌋ − (16 for a stereo split with N = 2, else 4)`.
   - `N2 = 2N − 1`, or `2N − 2` for a stereo split with `N = 2`.
   - `ub = min(b − ζ − 32, (b + N2 σ) quot N2, 64)`.
   - If `ub < 4`, `Q = 1`. Otherwise `Q = ⌊e8[ub mod 8] / 2^(14 − ⌊ub/8⌋)⌋`, rounded up to even, with
     `e8[k] = ⌊16384 · 2^(k/8)⌋`, that is `16384, 17866, 19483, 21247, 23170, 25267, 27554, 30048`.
   - For a stereo split of a band with `i ≥ I`, `Q = 1`.
2. **The angle.** Note `t8 = tell8` first.
   - **If `Q > 1`**, an index `t` in `0..Q`:
     - **Stereo with `N > 2`:** values `0..Q/2` have frequency 3 each and the values above have 1 each, in order
       (`ft = 3(Q/2 + 1) + Q/2`).
     - **Otherwise, if `B* > 1` or stereo:** uniform, `ec_dec_uint` with `ft = Q + 1`.
     - **Otherwise:** triangular. `ft = (Q/2 + 1)²`; value `t` has frequency `t + 1` for `t ≤ Q/2` and `Q + 1 − t`
       above, in order. (An integer square root finds `t` exactly.)
     - Then `θ = ⌊16384 t / Q⌋`.
   - **If `Q = 1` in stereo:** a phase flag, one bit with `logp = 2`. It is read only if `b > 16` and `R > 16`,
     otherwise 0. `θ = 0`.
   - **If `Q = 1` in mono:** `θ = 0`.
   - The angle's cost is `q_a = tell8 − t8`; `b −= q_a`. Keep `F0 = F`.
3. **The gains and the bit offset.** The mid gain `m` and side gain `s` are in 1/32768.
   - `θ = 0`: `m = 32767`, `s = 0`, `F ← F & (2^B − 1)`, `δ = −16384`.
   - `θ = 16384`: `m = 0`, `s = 32767`, `F ← F & ((2^B − 1) << B)`, `δ = 16384`.
   - Otherwise `m = cq(θ)`, `s = cq(16384 − θ)` and `δ = μ16((N − 1) · 128, λt(s, m))`.

   These are exact integer functions, because they decide bits:
   - `μ16(a, b) = ⌊(16384 + a·b) / 32768⌋`, with `a` and `b` taken as signed 16-bit values;
   - `cq(x)`: with `x2 = ⌊(4096 + x²) / 8192⌋`,
     `cq(x) = 1 + (32767 − x2) + μ16(x2, −7651 + μ16(x2, 8277 + μ16(−626, x2)))`;
   - `λt(s, m)`: let `ls` and `lm` be the bit lengths of `s` and `m`, `s' = s · 2^(15 − ls)` and
     `m' = m · 2^(15 − lm)`; then
     `λt = 2048 (ls − lm) + μ16(s', μ16(s', −2597) + 7932) − μ16(m', μ16(m', −2597) + 7932)`.
4. **Stereo with `N = 2`.**
   - The side's bits `b_s = 8`, unless `θ` is 0 or 16384 (then 0). The mid's are `b_m = b − b_s`.
     `R −= q_a + b_s`.
   - The larger half `Vh` is `Y` if `θ > 8192`, else `X`; the other is `Vo`.
   - If `b_s > 0`, read one raw bit `zb` and let `zs = 1 − 2 zb`; otherwise `zs = +1`.
   - Decode `Vh` as a mono call: `b_m`, the same `B`, `tf`, fold source, `O`, depth and `g`, and occupancy `F0`.
     Its mask is the result.
   - Then `Vo = (−zs · Vh[1], zs · Vh[0])`.
   - Then `X ← (m/32768) X` and `Y ← (s/32768) Y`, and per element `(X, Y) ← (X − Y, X + Y)`.
5. **Every other split.**
   - **Mono with `B* > 1` and `θ` not 0 or 16384:** if `θ > 8192`, `δ ← δ − (δ >> (4 − ν))`; otherwise
     `δ ← min(0, δ + (8N >> (5 − ν)))`.
   - `b_m = max(0, min(b, (b − δ) quot 2))` and `b_s = b − b_m`; `R −= q_a`.
   - **The mid:**
     - vector `X`, with fold source `L` (in mono, its first `N` values);
     - fold output `O` if stereo, else none;
     - depth: the same (0) if stereo, else one deeper;
     - gain 1 if stereo, else `g · m / 32768`;
     - occupancy `F`.
   - **The side:**
     - vector `Y`;
     - fold source: `L`'s second `N` values if mono and `L` is given, else none;
     - no fold output; depth as for the mid;
     - gain `g · s / 32768`; occupancy `F >> B`.
   - The side's mask is shifted left by `⌊B*/2⌋` in mono, and not shifted in stereo.
   - **The larger budget goes first.**
     - If `b_m ≥ b_s`: decode the mid. If it used less than `b_m` (measured on `R`) by more than 24 and `θ ≠ 0`,
       the side gets `b_s += (b_m − used) − 24`. Then decode the side.
     - Otherwise, the side first. If it used less than `b_s` by more than 24 and `θ ≠ 16384`, the mid gets the
       excess over 24. Then the mid.
   - The mask is the OR of both.

**A leaf (no split).**
1. **The pulse index.** Take `q` from `b` by A1's bits to pulses. If `cost(N, q) > R`, lower `q` to the largest
   index whose cost is at most `R` (0 if none). Then `R −= cost(N, q)`.
2. **`q > 0`:**
   - decode the PVQ codeword `y` for `K(q)` pulses (§ 4.3.4.2);
   - `X = g · y / |y|`;
   - undo the spreading (B4) with `N`, `K(q)` and the call's `B`.

   The mask is 1 if `B ≤ 1`. Otherwise bit `k` is set if any of `y`'s values `k·N/B … (k+1)·N/B − 1` is non-zero.
3. **`q = 0`:** `F ← F & (2^B − 1)`.
   - If `F = 0`: `X = 0` and the mask is 0.
   - Otherwise, without a fold source: each value is noise. Advance the generator (B3) and take its 32-bit state as
     signed, divided by `2^20` and floored. The mask is all `B` bits.
   - With a fold source: `X[k] = L[k] ± 1/256`. Advance the generator for each `k`: `+` if bit 15 of the new
     state is set, else `−`. The mask is `F`.
   - In both cases, renormalise `X` to norm `g`.

**After the split or the leaf.**
- **Joint stereo with `N ≠ 2`.** `X` is the unit-norm mid and `Y` the side, already scaled by `s/32768`. With
  `m̄ = m/32768`:
  - `xy = m̄ (X·Y)`, `ql = m̄² + |Y|² − 2 xy` and `qr = m̄² + |Y|² + 2 xy` (the squared norms of the two
    results).
  - If either is below `6·10⁻⁴`, `Y ← X`.
  - Otherwise `X ← (m̄X − Y)/√ql` and `Y ← (m̄X + Y)/√qr`.
- **Joint stereo, any `N`:** if the phase flag is 1, negate `Y`. RFC 8251 § 10 allows a decoder that downmixes to
  mono to skip this.
- **Mono at depth 0.** Start from `B = B*` and `J` as the TF step left it.
  - If `B* > 1`, apply `Γ⁻¹(J / 2^ρ, B* · 2^ρ, h)`.
  - Undo the `nd` time divisions, one at a time: `B ← B/2`, `J ← 2J`, `mask ← mask | (mask >> B)`, apply
    `H(J, B)`.
  - Undo the recombinations, for `k = 0..ρ−1`: double every bit of the mask (bit `j` → bits `2j` and `2j + 1`),
    and apply `H(N0/2^k, 2^k)`, where `N0` is the call's `N` on entry.
  - `B ← B · 2^ρ`. If `O` is given, `O[k] = X[k] · √N0`. Keep only `B` bits of the mask.

### B3. What the bands leave

- **The normalised spectrum**, for denormalisation (D1).
- **The collapse masks:** per band and coded channel, `B` bits.
- **The fold memory:** band outputs scaled to unit RMS per bin (the `√N0` above).
- **The noise generator's state**, which anti-collapse continues (D2).
  - The generator is `seed ← 1664525 · seed + 1013904223 (mod 2^32)`.
  - At each frame's first band it starts from the previous frame's **final range**: the range decoder's `rng`
    after that frame's last symbol. That is the value § 6 compares, 0 after a reset.

### B4. Spreading [signal]

§ 4.3.4.3 is right about the gain `g_r` and the angle `θ_r = π g_r² / 4`. In them, `N` is the leaf's length and `K`
its pulse count `K(q)`. What it leaves open:
- **No rotation** when `2K ≥ N` or the spread value is 0.
- **Blocks.** The leaf is `B` contiguous blocks `[k·N/B, (k+1)·N/B)`. Each is rotated on its own.
- **The decoder rotates the other way** from the § 4.3.4.3 formula. A step on the pair `(x_i, x_j)` gives
  `(ca·x_i − sa·x_j, sa·x_i + ca·x_j)`.
- **Per block, with `nbk = N/B` and a stride `k_s`**, one pass is:
  - forward, for `i = 0, 1, …, nbk − k_s − 1`: a step on `(i, i + k_s)`;
  - then back, for `i = nbk − 2k_s − 1` down to 0: a step on `(i, i + k_s)`.
- **The two passes per block, in this order:**
  1. if `N ≥ 8B`: one pass with stride `k_s` and `(ca, sa) = (sin θ_r, cos θ_r)` (that is, the angle `π/2 − θ_r`);
  2. one pass with stride 1 and `(ca, sa) = (cos θ_r, sin θ_r)`.
- **The stride** `k_s` is the smallest `k ≥ 1` with `(k² + k) · B + ⌊B/4⌋ ≥ N`. This is § 4.3.4.3's
  round(√(N/B)), with its rounding at the half-way points as stated here.

## D. From shapes to a spectrum [signal]

### D1. Denormalisation

For each coded channel, every bin of band `i` in `[start, end)` is its shape value times `2^(E_i + μ_i/16)` (E4).
Bins below `M·edge_start` and from `M·edge_end` up are 0. In a silent frame the whole spectrum is 0.

**Channels.**
- If the output has two channels and the frame codes one, both output channels use that spectrum. Each keeps its
  own synthesis state (S1-S3).
- If the output has one channel and the frame codes two, the spectrum is the mean of the two.

### D2. Anti-collapse

§ 4.3.5 gives the idea. It is applied after the final fine energy, before denormalisation, and only when the
anti-collapse bit is 1. For each band `i` in `[start, end)`, then each coded channel:
- **Depth.** `depth = ⌊(1 + a_i) / n_i⌋`. Here `a_i` is the band's shape allocation passed to B1 (after A3's fine
  split; for both channels together when `C = 2`), and `n_i` is one channel's bins.
- **The ceiling.** `r_max = ½ · 2^(−depth/8)`.
- **The energy drop.** From E5's history, take `H1` and `H2` for the band; for `C = 1`, each is the larger of the
  two channels'. Then `Δ = max(0, E − min(H1, H2))`, with `E` this frame's energy.
- **The level.** `r = 2 · 2^(−Δ)`, times `√2` when `LM = 3`. Then `r ← min(r_max, r) / √(n_i)`.
- **Filling.** For each short block `k` (0..`M − 1`) whose bit is clear in the band's collapse mask, set the
  block's values (bins `j·M + k` of the band, `j < w_i`) to `+r` or `−r`.
  - Advance the generator once per value, block by block and in order within a block.
  - `+` if bit 15 of the new state is set.
- If any block was filled, renormalise the band to unit norm.

The generator continues from the state the bands left (B3). Bands are taken in order, and channels within each
band.

## S. Synthesis [signal]

### S1. The inverse MDCT

A frame of `N = 120 M` bins per channel gives `N` new output samples per channel.

**Blocks.** A transient frame has `B = M` blocks of `n = 120` bins; block `b` takes bins `k·B + b`. Otherwise there
is one block of `n = N` bins.

**One block's output**, for `0 ≤ u < n + 120`:

`y_b(u) = w(u) · Σ_(k=0)^(n−1) X_b(k) · cos( π/n · (u + (n − 120)/2 + n/2 + ½) · (k + ½) )`

The window:
- `w(u) = W(u)` for `u < 120`;
- `1` for `120 ≤ u < n`;
- `W(n + 119 − u)` for `u ≥ n`;

with `W(m) = sin(π/2 · sin²(π/2 · (m + ½)/120))`, `m = 0..119`. That is erratum 8881's form; § 4.3.7 prints it
wrongly.

**The scale is 1.** With D1's spectrum, this sum is in output units (1.0 = one LSB of 16-bit output), with no other
factor.
- § 4.3.7's "scaling by 1/2" is relative to a transform convention it does not state. This formula replaces it.
- Checked against the reference's own transform: equal within 10⁻⁶ relative, for 120 to 960 bins and short blocks.

**Overlap-add.**
- Block `b`'s output is added at frame position `120 b` into a buffer of `N + 120` samples.
- The buffer's first 120 samples also get the previous frame's last 120 (the overlap tail).
- Samples `[0, N)` are the frame's output. Samples `[N, N + 120)` are the next frame's overlap tail.

Any fast algorithm (for instance a complex FFT of `n/2` points with pre- and post-twiddles) is fine if a unit test
shows it equals this sum.

### S2. The post-filter

§ 4.3.7.1 gives the parameters and the taps' values. Its formula prints `y(n−T+1)` and `y(n−T+2)` twice each.
The taps are symmetric:

`y(n) = x(n) + G · ( g0 y(n−Tp) + g1 (y(n−Tp+1) + y(n−Tp−1)) + g2 (y(n−Tp+2) + y(n−Tp−2)) )`

`y` is the filter's own output, so this is a comb IIR on the output history. Keep at least `1024 + 2` past output
samples per channel.

**Parameter changes.** The decoder keeps two parameter sets: `P_old` and `P_cur`, both `(15, 0, 0)` after a reset.
A frame decodes `P_new` (F step 2: off is `(15, 0, 0)`).
1. Samples `[0, 120)` are a cross-fade from `P_old` to `P_cur`.
2. If `LM > 0`: samples `[120, N)` use `P_new`, and their first 120 are a cross-fade from `P_cur` to `P_new`.
3. Then `P_old ← P_cur` and `P_cur ← P_new`. If `LM > 0`, also `P_old ← P_new`.

So a 2.5 ms frame's new parameters take effect from the next frame.

**The cross-fade.** At position `m` of the 120 samples, with `f = W(m)²`, the filtered term is
`(1 − f) ×` (the term with the first set) `+ f ×` (the term with the second set).
- Each term uses its own `Tp`, `G` and taps.
- Each sample is computed in turn, so the history it reads is already filtered.
- When both gains are 0, the samples pass unchanged.

### S3. De-emphasis

`out(n) = y(n) + α_d · out(n − 1)` per channel, with `α_d = 0.8500061035` (§ 4.3.7.2). The state carries across
frames.

### S4. Output

For 16-bit output, round each sample to an integer and clamp it to 16 bits. Wider outputs keep more of the
fraction.

A CELT-only stream's output is this. In hybrid frames, it is added to the SILK part (§ 4.5, later work).

## M. The tests

**Final range [parse].**
- A vector's `.bit` file is a sequence of records, each:
  - the packet's length (4 bytes, big-endian);
  - the encoder's final range after that packet (4 bytes, big-endian);
  - the packet's bytes.
- After decoding each packet, the decoder's final range (the range decoder's `rng` after the packet's last frame)
  must equal the stored value.
- This proves every [parse] step in this file.

**The PCM measure [signal].** This is ours, written from § 6's description (48 dB SNR is the pass level).
- Decode each vector at 48 kHz stereo and compare the output with the `.dec` file sample for sample. `.dec` files
  are 16-bit little-endian, stereo interleaved, 48 kHz.
- It reports:
  - the SNR over the whole file;
  - the worst 20 ms window's SNR, over windows whose reference has an RMS of at least 64 LSB.
- Pass: both at least 48 dB. Aim: a whole-file SNR of 70 dB or more.

**Which vectors.** Use RFC 8251's (SHA-1 checked against RFC 8251 § 11).
- Their `.bit` files equal RFC 6716's; the `.dec` files follow RFC 8251 §§ 9-10.
- `testvectorNN.dec` applies B2's phase flag; `testvectorNNm.dec` does not (§ 10's mono-friendly choice).
- A decoder passes with either.
- RFC 6716's original `.dec` files predate § 9 and are not the target.

**Unit tests:** the cost table against `V(N, K)` computed in the test, S1 against the direct sum, and S2's
cross-fade against a direct per-sample formula.
