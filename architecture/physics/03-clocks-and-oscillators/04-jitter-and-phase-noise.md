# A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect

> A1.03.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What is clock jitter, how much does it cost in audio SNR, which clock on the AP30 actually decides the conversion
instants, and can a kernel make it better or worse?
**Answer.** Jitter is the random (or periodic) deviation of clock edges from their ideal times (time-interval error); phase noise is
its spectrum; a constant frequency error (ppm) is not jitter but pitch. A sample converted ε late carries the error ε·x′(t), so for a
sine **SNR_jitter = −20·log10(2π·f·σ_t)**: 120 dB at 20 kHz needs **σ_t ≤ 8 ps**, 96 dB (16-bit) needs 126 ps. The conversion
instants on the AP30 belong to the **CS43198's own clock domain** (MCLK_INT from its 24.576 MHz crystal, typically low-ps jitter);
the SoC's SCLK/LRCK only transport samples (the DAC re-times them at a non-integer ratio) and the transport has a ≥ 25 ns timing eye
even at 192 kHz, so SoC clock jitter cannot cause bit errors; it can leak only through the DAC's rate tracking (undocumented).
Interrupt latency, scheduling and DMA timing change *when samples are moved*, never *when they are converted*: software can affect
sound only through **electrical coupling** (I2C traffic, periodic current steps) and rate exactness.
**Status:** law SETTLED (forced by F.010304-1, -3; § 3.1 is mathematics); leakage and spurs on this board [U] (T.08.015-B, T.08.016-B).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010304-1 | Time interval error (TIE) of a clock: deviation ε_k of edge k from its ideal time; RMS jitter σ_t = RMS(ε). Period jitter and cycle-to-cycle jitter are differences of TIE; phase noise L(f) (dBc/Hz) is its spectrum: σ_t² = (2/(2π f_0)²) ∫ L(f) df over the band of interest. | [D] standard relation | W. Kester / B. Brannon, ADI AN-756; § 3.1 |
| F.010304-2 | Frequency error (ppm) is not jitter: a constant rate offset (pitch). Wander/drift: TIE components below ~10 Hz (temperature): irrelevant to a player with one rate master. | [D] | § 3.1 |
| F.010304-3 | The conversion instants belong to the CS43198's domain: MCLK_INT from its own 24.576 MHz crystal [V]. A crystal oscillator's integrated jitter is typically in the low-ps range [S]. | [V] + [S] | CS43198 DS1156F2 § 4.5.1; crystal oscillator data (typical) |
| F.010304-4 | The DAC accepts MCLK_INT = 24.576 MHz for 44.1 kHz streams (so it re-times incoming samples into its own domain at a non-integer ratio) and advertises "low clock jitter sensitivity" [V]. How much SoC clock jitter leaks through the re-timing is not documented [U]. | [V] + [U] | CS43198 DS1156F2 § 7.1.7, feature list; test T.08.015-B |
| F.010304-5 | Our frame: 2 slots × 32 SCLK = 64 SCLK per frame, 24 significant bits left-justified: SCLK 2.8224 MHz (354 ns) at 44.1 kHz, 3.072 MHz (326 ns) at 48 kHz, 6.144 MHz (163 ns) at 96 kHz, 12.288 MHz (81.4 ns) at 192 kHz (home: C7.01.01 i2s frame math). | [V] + [AP30 stock] | RKNanoD TRM V1.0 § 13.3.1; CS43198 DS1156F2 § 4.8; stock DAC init |
| F.010304-6 | DAC slave-mode limits: SCLK ≤ 24.58 MHz, high/low ≥ 16 ns, SDIN setup 10 ns, hold 5 ns ("TA = +25 °C" conditions of the timing tables). The SoC cannot exceed 192 kHz. | [V] | CS43198 DS1156F2 t3-18; RKNanoD TRM V1.0 § 13.1 |
| F.010304-7 | The data sheet requires control-port pins to "remain static if no operation is required" to avoid interference. | [V] | CS43198 DS1156F2 § 4.12.1 |
| F.010304-8 | Switching MCLK_INT's source during playback "causes audible artifacts". | [V] | CS43198 DS1156F2 § 4.5.1 |
| F.010304-9 | SoC SCLK/LRCK come from the ACODEC PLL; its loop bandwidth is set by f_PFD (stock 960 kHz for the 44.1/48 k families, 480 kHz for 8/16/32 k; an exact 176.4 kHz entry needs 192 kHz: A1.03.02 plls § 3.8). | [V] + [D] | RKNanoD TRM V1.0 § 9.3.1; A1.03.02 |
| F.010304-10 | A fractional divider's edges jitter by up to one input period: ~2 ns peak at 491.52 MHz in, 42 ns at 24 MHz (A1.03.03 clock trees and dividers § 3.5). | [D] | A1.03.03 § 3.5 |
| F.010304-11 | Periodic digital activities at audio-band rates: DMA block IRQ at fs/512 (86 Hz at 44.1 kHz, 375 Hz at 192 kHz), decode bursts, panel refresh ~60 Hz, SysTick sweeps at 62.5 Hz [D]. munix@8e4d7b4's player reads the DAC's INT_STATUS2 every 500 ms while the DAC is up, during music [V code] (the settled rule reads DAC registers only at level changes, before unmute and in silence: C-16). | [D] + [V code munix@8e4d7b4] | munix@8e4d7b4:services/player/player.c:2980-2983 |

## 3. Derivation

### 3.1 Jitter → SNR for a sine
*Statement.* For white, signal-independent sampling jitter σ_t and a sine of frequency f, SNR_jitter = −20·log10(2π f σ_t).
*Assumptions.* First-order Taylor expansion: a sample converted at t + ε carries the error ≈ ε·x′(t) [D]; ε independent of x [D].
*Proof.* x = A·sin(2πft) → x′ = 2πfA·cos(2πft); error power E[ε²]·E[x′²] = σ_t²·(2πfA)²/2; signal power A²/2; ratio (2πfσ_t)². ∎

| σ_t needed | for 96 dB (16-bit) | for 120 dB |
|---|---|---|
| at f = 1 kHz | 2.5 ns | 159 ps |
| at f = 20 kHz | 126 ps | 8 ps |

*Breaks if* the jitter is correlated with the signal or periodic (§ 3.2), or so large that the first-order expansion fails (ε·f ≳
0.01).

### 3.2 Periodic jitter makes sidebands, not a floor
*Statement.* A sinusoidal TIE of peak Δt_pk at f_j phase-modulates a tone at f into sidebands at f ± f_j of level ≈ 20·log10(π f
Δt_pk) relative to the tone.
*Assumptions.* Narrow-band phase modulation (2πfΔt_pk ≪ 1) [D].
*Proof.* x(t + Δt_pk·sin 2πf_j t) ≈ A·sin(2πft) + A·π f Δt_pk·[sidebands at f ± f_j]; each sideband has amplitude (2πfΔt_pk)/2 =
πfΔt_pk. ∎ Consequence: a periodic disturbance (a current step at a fixed rate modulating a clock or the analog supply) appears as
discrete spurs at the activity frequencies around every tone (F.010304-11; T.08.016-B).

### 3.3 Which clock matters: conversion vs transport
*Statement.* Only the clock that times the DAC's conversion enters § 3.1; the transport clock (SCLK/LRCK from the ACODEC PLL) matters
only through whatever the DAC uses to track the incoming rate.
*Assumptions.* F.010304-3..-6 [V].
*Transport margin* [D]: at 192 kHz the SCLK half period is 40.7 ns; setup + hold need 15 ns (F.010304-6), leaving a 25.7 ns eye: the
link tolerates ~25 ns of skew (board traces of a few cm add < 1 ns at ~15 cm/ns); even nanoseconds of SCLK jitter cannot cause a
wrong bit. Signal integrity at these rates is a board matter (A3.00.09 signal integrity), not a kernel concern. The data-sheet
timing is stated at 25 °C; the 25 ns eye leaves room for its temperature drift [D].
*Instance: a fractional divider on the transport* [D from F.010304-10 and § 3.1, assuming RMS ≈ peak/3 for the pulse-swallowing
pattern [U]]: 2 ns peak ≈ 0.7 ns RMS → at 20 kHz SNR ≈ 81 dB if it timed conversion; 42 ns peak ≈ 14 ns RMS → ≈ 55 dB: unusable as a
master clock, harmless as a transport only inside the 25 ns eye at the low rates.
*Which is the conversion clock on the AP30* [U]: the DAC must track LRCK (no ASP errors in minutes at non-integer MCLK/fs ratios,
REC:M7b 2026-11-30; A1.03.01 crystal oscillators § 3.6), so the analog pitch follows the SoC's LRCK (T.03.114-W decides); whether
LRCK jitter within the tracking bandwidth leaks to the output is T.08.015-B.

### 3.4 What software cannot affect
*Statement.* Interrupt latency, task scheduling and DMA timing jitter change when samples are *moved*, never when they are
*converted*.
*Assumptions.* The ring never underruns (Theorem S0 of the audio proofs, C7.05.01 port continuity; ring C7.02.03 llp ring) [D].
*Proof.* Between the CPU and the conversion instant sit the ring, the I2S FIFO and the DAC's re-timing; as long as the ring never
underruns, a sample written 40 ms early or 40 µs early is converted at the same instant. ∎ Also fixed by the board: the DAC crystal's
phase noise, the modulator, the analog noise floor, the amplifier's noise; the source files carry no timing. A claim that a
"low-jitter kernel" improves sound on this architecture can only be true through electrical coupling (§ 3.5), never through timing.
*Breaks if* the ring underruns (then the DAC plays a gap or a repeat, a different failure than jitter).

### 3.5 What software can affect: electrical coupling and rate exactness
*Assumptions.* F.010304-7..-9, -11 [V/D]; the supply rejection of the DAC/amplifier against periodic loads is [U].

| Lever | Mechanism | What the hardware forces | Mark |
|---|---|---|---|
| Rate exactness | an inexact PLL entry is a pitch error (176.4 kHz +0.68 % [M]), not jitter | rates by construction, measured afterwards (C7.01.02 pll chain and exact rates, C7.01.05 played rate measurement) | [M], [D] |
| ACODEC PLL operating point | f_PFD and VCO choice set the loop bandwidth and the residual VCO phase noise on LRCK | the highest exact f_PFD leaves the least VCO noise; the 192 kHz-f_PFD setting for 176.4 kHz needs a leakage measurement | [S PLL theory], [U] |
| I2C activity during playback | control-port activity couples into the DAC (F.010304-7) | DAC registers read only at level changes, before unmute and in silence; volume writes user-paced (C-16) | [V] |
| Periodic digital load | current steps on shared rails modulate the analog supply; a periodic pattern at audio-band rates (F.010304-11) can appear as spurs if the DAC/amp's supply rejection is insufficient | measure first (T.08.016-B); if spurs appear, move the periodicities (larger blocks) or spread them; the power tree is the board's (A3.00.05 power tree) | [D], [U] |
| DAC MCLK source | switching MCLK_INT's source during playback causes artifacts (F.010304-8) | never with the HP stage up (A1.03.01 R.010301-2) | [V] |
| MCLK_INT setting vs crystal | stock declares 22.5792 MHz with a 24.576 MHz crystal | T.03.108-W; until then stock's value | [V AP30], [U] |
| Core-B clock switching / PD_HIGH switching | a step of tens of mA on a rail during music may be audible | T.08.016-B measures; until then clock changes are allowed (frequent in stock) | [U] |

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010304-1 | The conversion instants are set by the DAC's clock domain; software timing (latency, scheduling, DMA) cannot move them, so it needs bounding only for underrun freedom, never "jitter tuning". The underrun proof: C7.05.01. | § 3.3, § 3.4 | RAM 0 · code 0 · cycles 0 · battery 0 | design effort on a non-mechanism | SETTLED (forced by F.010304-3, -4) |
| R.010304-2 | A fractional divider jitters by one input period (2-42 ns), so no audio master or conversion clock can come from one at hi-fi quality; only integer PLL paths qualify. The clock chain: C7.01.02 pll chain and exact rates. | § 3.3 instance; F.010304-10 | RAM 0 · code 0 · cycles 0 · battery 0 | 55-81 dB jitter-limited SNR | SETTLED (forced by F.010303-8 via F.010304-10) |
| R.010304-3 | Control-port activity and periodic digital loads can couple into the analog output; the DAC's control pins must stay static when no operation is needed. The rule that follows (DAC registers read only at level changes, before unmute and in silence; user-paced volume writes) is C-16, applied in C7.08.01 what the kernel can affect. | § 3.2, § 3.5; F.010304-7 | RAM 0 · code 0 · cycles 0 · battery 0 (fewer reads) | unquantified spurs (T.08.016-B) | SETTLED (forced by F.010304-7; rule C-16 settled) |

Rules that apply this law (home elsewhere): electrical quiet while music plays (C7.08.01 what the kernel can affect, C7.09.01 volume
path); rates by construction and measured (C7.01.02, C7.01.05); DAC clock order (A3.01.05 clocking and rates); backlight PWM outside
the audio band while playing (C8.02.02 pwm frequency).

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010304-1 | 176.4 kHz exact entry at f_PFD 192 kHz (narrower loop) | adopt only after leakage is measured; otherwise refuse or decimate to 88.2 kHz | T.03.107-W, T.08.015-B |
| E.010304-2 | DAC status polled periodically during playback | move to events / muted windows (C-16) | T.08.016-B |
| E.010304-3 | Core-B clock or PD_HIGH switching during music | allowed until T.08.016-B shows spurs | T.08.016-B |
| E.010304-4 | Backlight PWM in the audio band (3.75 kHz floor) | an audio-band coupling question | T.03.021-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010304-1 | Larger DMA blocks (fewer block IRQs) to move the fs/512 periodicity below or out of the band where spurs would sit | spur avoidance if T.08.016-B finds any | RAM: larger ring blocks [U] · code 0 · cycles: fewer interrupts (saves ≈ 26 cycles of entry/exit per avoided IRQ, REC:T10) · battery 0 | C7.02.03 llp ring | PENDING T.08.016-B |
| O.010304-2 | Highest exact f_PFD per rate family | least residual VCO phase noise on LRCK | RAM 0 · code 0 (rate-table values) · cycles 0 · battery 0 | C7.01.03 rate table | PENDING T.08.015-B |

## 7. Corruption modes

None at the bit level: jitter cannot corrupt a transported sample inside the 25 ns eye (§ 3.3). Its only damage is to analog quality
(a noise floor or spurs), and an inexact rate is a pitch error (A1.03.02 plls C.010302-3).

## 8. Protection and security

None: no attacker-reachable lever on the conversion clock exists short of physical access to Y2; I2C access to the DAC is kernel-only,
so an app cannot generate control-port traffic during music (C7.08.01).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does the analog pitch follow LRCK or the DAC crystal? | **T.03.114-W**: 1 kHz tone at the stock 176.4 kHz entry, record the jack | 1006.8 Hz: the DAC follows LRCK | 1000 Hz: resamples to its crystal; then look for slips | which clock converts (§ 3.3) |
| Does SoC clock jitter leak to the output? | **T.08.015-B**: J-test-style 11.025 kHz tone at 44.1 kHz with f_PFD 960 kHz (Q 25) vs 480 kHz (Q 50, P 588); 24-bit capture; compare sidebands | no difference above the capture floor | sidebands change with f_PFD | O.010304-2; E.010304-1 |
| Spurs from digital activity? | **T.08.016-B**: output noise spectrum (zero stream and a 1 kHz tone) under screen on/off, core B idle/busy at 72/144 MHz, 16 vs 4 ring blocks, 10 ms I2C polling on/off | spurs, if any, at the activity frequencies below −110 dBFS | spurs above −100 dBFS | R.010304-3 strength |

## 10. Cross-links

- **Up:** [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](01-crystal-oscillators.md) — the DAC crystal and the two audio domains; [A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](02-plls.md)
  — the ACODEC PLL loop and which rates can be exact; [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](03-clock-trees-and-dividers.md) — why a
  fractional divider jitters by one input period; C7.01.01 I2S frame math
  — SCLK and LRCK per rate.
- **Down:** C7.08.01 Jitter: what the kernel can and cannot affect — the
  electrical-quiet rules applied; C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back —
  user-paced DAC writes; [A3.01.05 CS43198: clocking and sample rates](../../board/01-cs43198-dac/05-clocking-and-rates.md) — the DAC's
  MCLK source and rate handling; C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band —
  keeping the backlight PWM out of the audio band.
- **Sideways:** [A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](../06-analog-and-audio-physics/01-sampling-and-quantisation.md) — the noise
  floor jitter competes with; [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](../06-analog-and-audio-physics/02-delta-sigma-dacs.md) — how the DAC's
  modulator uses its clock; C7.02.03 The free-running LLP ring — the ring that decouples
  software timing from conversion.

## 11. Sources

- CS43198 DS1156F2 §§ 4.5.1, 4.8, 4.12.1, 7.1.7, t3-18; RKNanoD TRM V1.0 §§ 9.3.1, 13.1, 13.3.1.
- [S] B. Brannon, "Sampled systems and the effects of clock phase noise and jitter", ADI AN-756; standard narrow-band PM analysis.
- Device record REC:M7b (2026-11-30); munix@8e4d7b4: services/player/player.c:2980-2983.
