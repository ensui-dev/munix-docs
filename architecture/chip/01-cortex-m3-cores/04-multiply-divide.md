# A2.01.04 Multiply, divide and the arithmetic the core has

> A2.01.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what arithmetic does the core offer for decoding and DSP, at what cost, and with which data-dependent timing?
**Answer:** one wide multiply-accumulate (`SMLAL`/`UMLAL`, 4-7 cycles, signed one cycle longer), one cheap narrow one (`MLA`,
2 cycles), `MUL` in 1 cycle, long multiplies 3-5 with early termination on small operands, divides 2-12 with early termination;
long multiplies and divides are abandoned by an interrupt and restarted. No saturating add, no SIMD, no 16-bit or dual MACs, no
`SMMUL`, no `UMAAL`, no FPU. Division by zero returns 0 unless trapped; `0x80000000 / −1` returns `0x80000000` silently. 13-14
registers for a loop. **Status:** SETTLED for Arm's figures [V]; early termination details and device cycle counts of the
multiplies/divides are open (T22 rows built, not run); the trap rule is WORKING C-22.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020104-1 | `MUL` (32 × 32 → 32, low word): 1 cycle; exact when the true product fits 32 bits | [V] | ARM-DDI0337H Table 3-1 · ARM-DDI0337G Table 18-1 |
| F.020104-2 | `MLA`, `MLS` (32 × 32 ± 32): 2 cycles; `MUL` + `ADD` takes the same and can be scheduled apart | [V] | ARM-DDI0337H Table 3-1 |
| F.020104-3 | `UMULL`, `SMULL` (32 × 32 → 64): 3-5 cycles; `UMLAL`, `SMLAL` (64 + 32 × 32): 4-7 cycles. [G] adds: "MLAL versions take four to seven cycles and MULL versions take three to five cycles. For MLAL, the signed version is one cycle longer than the unsigned"; the only reading consistent with the 4-7 range is **unsigned 4-6, signed 5-7** | [V] [D] reading | ARM-DDI0337H Table 3-1 note a · ARM-DDI0337G Table 18-1 note |
| F.020104-4 | Early termination: the long multiplies "use early termination depending on the size of the source values", "ABS(inputs) < 64K terminates early"; they are **interruptible (abandoned and restarted) with a worst-case latency of one cycle** | [V] | ARM-DDI0337H Table 3-1 note a · ARM-DDI0337G Table 18-1 note |
| F.020104-5 | `SDIV`, `UDIV`: 2-12 cycles; early termination "based on the number of leading ones and zeroes in the input operands" (quick when dividend and divisor are close in size); **abandoned on any pending interrupt and restarted from the beginning** after the handler | [V] | ARM-DDI0337H Table 3-1 note b · ARM-DDI0337H §3.9.1 |
| F.020104-6 | Divide by zero writes 0 to Rd unless `CCR.DIV_0_TRP` = 1, which raises UsageFault DIVBYZERO (CFSR bit 25) | [V] | ARM-DDI0403E A7 SDIV/UDIV pseudocode · ARM-DDI0403E B3.2.8 |
| F.020104-7 | `SDIV 0x80000000 / 0xFFFFFFFF` overflows to +2³¹; no indication is produced and Rd = `0x80000000` | [V] | ARM-DDI0403E p. A7-350 SDIV "Notes, Overflow" |
| F.020104-8 | Present at 1 cycle: ALU, shifts (second-operand shift free), `CLZ`, `RBIT`, `REV`, `REV16`, `UBFX`, `SBFX`, `BFI`, `BFC`; `SSAT`, `USAT` (set the Q flag) | [V] | ARM-DDI0337H Table 3-1 · ARM-DDI0337G Table 18-1 |
| F.020104-9 | Absent (ARMv7E-M only): saturating add/sub (`QADD`, `QSUB`, `QDADD`), 16 × 16 multiplies and dual MACs (`SMULxy`, `SMLAD`, `SMLALD`), most-significant-word multiplies (`SMMUL`, `SMMLA`), `UMAAL`, SIMD (`SADD16`, `UADD8`, …); no FPU | [V] | v7M A5.3.13-17 (v7E-M rows) · ARM-DDI0337G ch1 |
| F.020104-10 | `IT` (up to 4 conditional instructions) costs 0-1 cycle (foldable); `TBB/TBH` for parser switch tables (cost: [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md)) | [V] | ARM-DDI0337H note e |
| F.020104-11 | Registers for a leaf loop: 13 general (r0-r12) + `lr` once saved (14); `sp`, `pc` fixed. A spill costs a store (1) and a reload (2, or 1 next to other loads); saving r4-r11 around a kernel ≈ 20 cycles per call | [V] [M] | v7M B1.4.1 · REC:T10 |
| F.020104-12 | Device measurements of `SMULL`/`SMLAL` by operand width (T22 part 8.6 rows B1-B10: (7, 7), (0x12345, 7), (7, 0x12345), (0x12345, 0x89ABCDEF), a 24 × 12-bit pair), `UDIV` by quotient length (T22 D0-D32) and load-with-writeback pairing (B13-B15) are built but not run; ap30emu models `SMLAL` as 4-6 cycles | [V] [E] | munix@8e4d7b4:docs/t22.md · no result file · REC:T22 |
| F.020104-13 | The module ABI keeps samples "int32, MSB-aligned" | [V] | munix@8e4d7b4:coreb/include/munix/coreb_module.h |
| F.020104-14 | An EQ band today costs about 48 cycles per band, channel and sample (five long MACs at 4-7 cycles each = 20-35 cycles, plus ~18 single-cycle instructions: 38-53 by count; "23 instructions") | [E] [V] | munix@8e4d7b4:docs/m12a.md (EQ share, instruction count) |



## 3. Derivation
**3.1 Early termination is a design parameter, but its rule is not known.** What the text does not say [U]: whether **both**
inputs must be below 2¹⁶ or only one (and which register, `Rn` or `Rm`); whether "ABS" means |x| < 2¹⁶ for signed operands or a
sign-extended 16-bit pattern (|x| < 2¹⁵); how many cycles each intermediate width costs (the 3-5 range suggests steps at 16 and 24
bits). Why it matters [D]: an EQ band costs five long MACs per sample, 20-35 of its ~48 cycles (F.020104-14). At 7 cycles each the band costs
35 + 18 = 53; if a 16-bit coefficient operand alone triggered the 5-cycle form, it would cost 25 + 18 = 43: 53/43 = 1.23, **up to 23 % more
bands** for the same core-B budget (on the emulator's ~48, i.e. ~6 cycles per MAC: 48/43 = 1.12). The same lever applies to the MP3 synthesis window (512 MACs per 32 output samples), the DSD half-band filters and the
64-bit FLAC predictor. With samples MSB-aligned in int32 (F.020104-13) the sample operand is never small, so only a small
*coefficient* could help; Q15 is unusable for low-frequency biquads (coefficient quantisation moves the poles:
[A1.09.02 Digital filters: IIR and FIR in fixed point](../../physics/09-mathematics/02-filters.md)), so the realistic use is FIR kernels with short
coefficients (DSD half-bands, MP3 window), where a 16-bit coefficient keeps ~96 dB of coefficient accuracy [D: 6.02 dB per bit].
T22's five operand pairs separate "either operand", "Rn only" and "Rm only" (T.02.079).

**3.2 Restarted divide and progress.** A divide is abandoned by every interrupt and restarted (F.020104-5). It could starve only
if fewer than 12 cycles passed between handler returns. Interrupt rates here are kHz at most (≥ 50,000 cycles apart at 150 MHz, ≥ 48,000 at T-144's 144 MHz, ≥ 12,000 at 36 MHz),
so no starvation is possible [D]. WCET: each pre-emption adds one restart (≤ 12 cycles) to the interrupted code.

**3.3 Multiply-bound speed at 200 MHz.** A biquad has five 4-7-cycle `SMLAL` (5-7 by the signed reading of F.020104-3) and ~18 single-cycle instructions per
sample. Multiplies keep their cycles and hide their fetch (c_exec ≥ 2 + 2p, [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md) § 3.4);
only the ~18 others slow down: c₁₀₀ ≈ 48, c₂₀₀ ≈ 48 + 18p ≈ 57 → **S = 2·c₁₀₀/c₂₀₀ ≈ 1.7** [D]. ap30emu reports EQ shares
implying S ≈ 1.1-1.15 (ten bands 42 % at 100 MHz vs 37 % at 200 MHz, munix@8e4d7b4:docs/m12a.md) [E]: the emulator appears to charge fetch stalls
behind multi-cycle multiplies that the prefetch queue hides on silicon. **Disagreement → T.02.080**: if the 200 MHz
`SMLAL` rows cost the same cycles as at 48 MHz, the fetch is hidden and the derivation holds.

**3.4 Division costs.** Per-frame division (one per 1,152 samples, MP3) is noise; per-sample division costs up to 12 × 88,200 =
1.06 M cycles/s = 1 % of core B at 100 MHz, 0.7 % at T-144's 144 MHz, 2.9 % at 36 MHz [D]. A division by a constant is a multiply by the reciprocal (`UMULL` high word, 3-5
cycles vs `UDIV` up to 12: up to ~8 cycles saved), exact for the needed range when the reciprocal is rounded up with one extra
bit ([S] Granlund & Montgomery, "Division by invariant integers using multiplication", PLDI 1994); compilers do it for literal
constants, and the builder can precompute reciprocals for divisors fixed at build time (sample rates, frame sizes). The Opus/CELT
range coder does one `UDIV` per general symbol and none for binary or table symbols [V munix@8e4d7b4:coreb/modules/opus/opus_ec.c]: the right shape.

**3.5 Register budget per kernel** (count live values before writing a per-sample loop):

| Kernel | Live values in the loop | Fits 13-14? | Source |
|---|---|---|---|
| DF1 biquad, stride constant | 5 coefficients + 4 state + 2 pointers + 2 accumulator words = 13 | exactly | [V munix@8e4d7b4:coreb/dsp/peq/peq.c `band_loop` (state pointer parked on the stack)] |
| MP3 window, two outputs per tap | 4 accumulator words + 3 data + 3 pointers = 10 | yes | [V munix@8e4d7b4:coreb/modules/mp3/mp3.c:887 (inline asm: GCC spilled the shared values)] |
| FLAC LPC order 32, 64-bit | 2 accumulator + pointer + index + coefficient + sample + count ≈ 7 (coefficients streamed) | yes | [V munix@8e4d7b4:coreb/modules/flac/flac.c:349-354 (`int64_t acc`, SMLAL)] |
| FLAC LPC order ≤ 8, coefficients in registers | 8 + 2 acc + 3 = 13 | at the limit | [D] |
| radix-4 complex butterfly with 3 twiddles | 8 data + 6 twiddle + pointers > 14 | **no**: twiddles reloaded | [D]; munix@8e4d7b4 CELT uses a hand-written radix-4 (`coreb/modules/opus/celt_mdct.c` header) |

**3.6 Three design questions per kernel** [D]: the instruction set offers exactly one wide multiply-accumulate
(`SMLAL`), one cheap narrow one (`MLA`) and no saturating or SIMD arithmetic, so every kernel answers: does the exact product fit
32 bits (then `MUL`/`MLA`); does the sum need 64 bits (then `SMLAL`); can the scaling be taken from the high word for free (the
high register of `SMULL` replaces `SMMUL`, at the cost of one register). Saturation costs instructions: avoid it inside loops by
headroom, clamp with `SSAT`/`USAT` after the arithmetic. Packed 16-bit data gives no arithmetic gain. Multi-word products cost two
`UMLAL`. Unaligned `LDR` plus `REV` makes big-endian bit readers with one load ([A2.01.13 The ARMv7-M memory model as it applies to these cores](13-armv7m-memory-model.md)).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020104-1 | `CCR.DIV_0_TRP = 1` in every build, **and** every divisor derived from stream data is checked before the divide (flag § 1) | F.020104-6; 3.4 | RAM 0 · code 4 B (one CCR store per core at start) + ≈ 4-6 B per guarded divisor (compare + branch) [E] · 1-2 cycles per guarded divide · battery 0 [D] | a hostile file produces a silent 0 (no trap) or an avoidable fault (no guard) | WORKING C-22 | B3.02.07 first set-up: interrupts, vectors, debug (CCR at hand-over); C3.06.02 dispatcher (core B's CCR); C11.03.01 hostile audio files (divisor guards) |
| R.020104-2 | No division per sample; a division by a constant becomes a multiply by a precomputed reciprocal (`UMULL` high word, round-up method) | F.020104-5; 3.4 | RAM 4 B per precomputed reciprocal · code ≈ 0 (a `UMULL` replaces a `UDIV`) · saves up to ~8 cycles per division · battery 0 [D] | up to 1 % of core B per 44.1 kHz stream at 100 MHz | SETTLED | C13.06.01 precompute exchange rates (reciprocals at build time); C7.10.01 word lengths and precision budget |
| R.020104-3 | Every per-sample loop is designed for at most 13-14 live values, counted before it is written | F.020104-11; 3.5 | RAM 0 · code 0 · 0 cycles when it fits; each spill costs a store + a reload (2-3 cycles) per value per iteration · battery 0 [D] | spills: a store + a reload per value per iteration | SETTLED | C7.10.06 EQ band budget; C3.06.11 core-B capacity per format |
| R.020104-4 | No design decision (coefficient width, band count) rests on early termination until T.02.079 has run on the device | F.020104-4, -12; 3.1 | RAM 0 · code 0 · cycles 0 (a planning rule) · battery 0 | a DSP budget up to 23 % off (53 vs 43 cycles per band) | SETTLED | C7.10.06 EQ band budget |
| R.020104-5 | WCET analysis uses the upper bounds (`UMULL`/`SMULL` 5, `UMLAL`/`SMLAL` 7, `SDIV`/`UDIV` 12) and adds one divide restart (≤ 12 cycles) per pre-emption of code that divides | F.020104-3, -5; 3.2 | RAM 0 · code 0 · cycles 0 at run time; bound + ≤ 12 cycles per pre-emption of dividing code · battery 0 [D] | an optimistic bound | SETTLED | C12.03.02 WCET cost model |
| R.020104-6 | Signed division of stream-derived values guards the `INT_MIN / −1` case where the result's sign matters (the hardware gives `0x80000000` without a fault) | F.020104-7 | RAM 0 · code ≈ 6-8 B per guarded signed divide (two compares) [E] · 2 cycles per divide · battery 0 | a silently wrong sign in a parser or decoder | WORKING (derived from F.020104-7) | C11.03.01 hostile audio files (parser arithmetic) |

Related: hand-written kernels never use `lr` as the high word of a long multiply right before a return (erratum 3922886) →
[A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md); word lengths and the DSP budget → C7.10.01 Word lengths and the precision budget;
fixed-point theory → [A1.09.01 Fixed-point arithmetic](../../physics/09-mathematics/01-fixed-point.md).



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020104-1 | Divide by zero | 0 silently, unless DIV_0_TRP (then UsageFault DIVBYZERO) | — |
| E.020104-2 | Interrupt during a divide | divide abandoned, restarted after return; WCET counts the restart (12 cycles per pre-emption) | — |
| E.020104-3 | Interrupt during `UMULL`/`SMLAL` | abandoned, restarted, ≤ 1 cycle added latency | — |
| E.020104-4 | `SDIV` of `INT_MIN` by −1 | result `0x80000000`, no flag, no fault | — |
| E.020104-5 | A product that exceeds 32 bits computed with `MUL`/`MLA` | low 32 bits only, no flag: use `SMULL`/`SMLAL` when the exact product can exceed 32 bits | — |
| E.020104-6 | `SSAT`/`USAT` clamps | set the sticky Q flag; nothing reads it unless code does | — |
| E.020104-7 | A per-sample loop with more than 14 live values (radix-4 butterfly) | values reloaded per iteration; count and restructure (R.020104-3) | — |
| E.020104-8 | Emulator vs silicon multiply timing | decode-load figures from ap30emu may overstate 200 MHz multiply cost (S 1.1-1.15 vs 1.7) | T.02.080-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020104-1 | Replace division by build-time constants with reciprocal multiply (builder precomputes) | up to ~8 cycles per division (12 → 3-5) | a table or a constant per divisor | high [V] | — | adopted by C13.06.01 precompute exchange rates (R.020104-2); price: 4 B per reciprocal · up to ~8 cycles per division · battery 0 |
| O.020104-2 | 16-bit coefficients in FIR kernels (DSD half-bands, MP3 window) if early termination triggers on one small operand | up to 23 % more EQ-band-equivalents per core-B budget (53 → 43 cycles per band) | ~96 dB coefficient accuracy; unusable for low-frequency biquads | unknown | T.02.079 | pending in C7.10.06 EQ band budget (after T.02.079); price: RAM −(½ per coefficient) · code 0 · −10 cycles per band [U] · battery: fewer core-B cycles |
| O.020104-3 | Scaling from `SMULL`'s high word instead of a shift or `SMMUL` | a free ">> 32" | one more register | high [V] | register budget | pending in C7.10.01 word lengths and precision budget; price: one register · −1 cycle per scaling · battery 0 |
| O.020104-4 | `CLZ`, `RBIT`, `REV`, `UBFX` in bit readers, unary codes and normalisation | 1-cycle primitives replace loops | none | high [V] | — | adopted by C13.01.02 compiler levels and flags (compilers emit them; hand use in bit readers, C11.03.01); price: 0 · loops → 1 cycle · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020104-1 | decoded values / parser state | a stream-derived zero divisor with DIV_0_TRP off gives 0; `INT_MIN / −1` gives `0x80000000` | none in hardware (no flag) | none | R.020104-1, R.020104-6 |
| C.020104-2 | the return address | `UMULL/SMULL Ra, LR, …` then `MLA/MLS …, LR` then `BX LR` | image scan | — | [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md) R.020111-5 |

## 8. Protection and security
Long multiplies and divides take operand-dependent time (F.020104-3 to -5). For a signature check the time depends on public data
only: the device holds no secret key (signature verification uses public keys), so this is no side channel of concern
(C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM) [D]. A hostile file can choose divisors and operands:
the silent results of F.020104-6/-7 are data-corruption paths inside confined readers, not control-flow paths (on core B a division by zero still gives 0: **MUNIX, not fixed**); R.020104-1 and
R.020104-6 close them (C11.03.01 Audio files).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Early termination: which operand, what "ABS < 64K" means, cycles per width (T22 8.6 rows B1-B10) | T.02.079-W | one of "either operand", "Rn only", "Rm only" with 3/4/5-cycle steps | no early termination seen | O.020104-2; R.020104-4 |
| Is the fetch hidden behind multi-cycle multiplies at 200 MHz + resp? T22 B6-B10 at 200 MHz and M12a's C4 row (EQ share 100 vs 200 MHz) | T.02.080-W | `SMLAL` rows at 200 MHz = 48 MHz cycles; S ≈ 1.7 for a biquad | more cycles at 200 (ap30emu right, S ≈ 1.1) | core-B clock choice for DSP (C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler) |
| `UDIV` cost by quotient length (T22 D0-D32) and load-with-writeback pairing (T22 B13-B15) | T.02.081-W | 2-12 by leading bits; writeback load not pipelined | other | divide and load constants of the WCET table |



## 10. Cross-links
- **Up:** [A1.09.01 Fixed-point arithmetic](../../physics/09-mathematics/01-fixed-point.md), [A1.09.02 Digital filters: IIR and FIR in fixed point](../../physics/09-mathematics/02-filters.md), [A2.01.02 Pipeline, buses and the timing model](02-pipeline-and-timing-model.md).
- **Down:** C7.10.01 Word lengths and the precision budget, C7.10.06 EQ band cost: cycles per band, cost per format and rate, where the EQ runs, C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM,
  C11.03.01 Audio files, C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device, C3.06.11 Capacity of a core per format and clock, U_max, admission, and the table for restarting a core.
- **Sideways:** [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md), [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md), [A2.01.07 Faults, escalation, imprecise bus faults and lockup](07-faults-and-lockup.md) (UsageFault).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337H, ARM-DDI0337G, REC:T10, REC:T22, ARM-DDI0403E, munix@8e4d7b4.
