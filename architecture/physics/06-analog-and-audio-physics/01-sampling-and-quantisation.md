# A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither

> A1.06.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How much precision does a digital audio word carry, when does cutting it add audible error, and when is dither needed?
**Answer.** A full-scale sine in an n-bit word against uniform rounding noise (RMS q/√12) gives **SNR = 6.02·n + 1.76 dB**: 98.1 dB at 16 bits,
146.2 dB at 24, 194.4 dB at 32. The AP30's CS43198 resolves 130 dB typical (124 min) = **21.3 bits** (20.3 min) at 25 °C: its idle noise
(0.55 µV) *is* its dynamic range. One 24-bit LSB at the output is 0.29 µV and its rounding noise 0.084 µV RMS, 16.3 dB under the idle noise. So
**truncating any int32 signal to 24 bits without dither adds nothing the DAC can reproduce** (worst case +0.39 dB to the total noise; harmonics
≥ 10 dB under the analog floor), while TPDF dither would add **0.30 dB** of noise, a random generator per sample and **defeat the DAC's
auto-mute**. Dither becomes necessary only for a path that ends in 16 bits, or a DAC above ≈ 140 dB.
**Status:** law [D]/[S] (Lipshitz, Wannamaker & Vanderkooy 1992); instance [V] (CS43198 DS1156F2); constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010601-1 | Uniform rounding of step q gives an error of RMS q/√12 (variance q²/12); floor (truncation) adds a bias −q/2 (error in (−q, 0]). (home: [A1.09.01 Fixed-point arithmetic](../09-mathematics/01-fixed-point.md)) | [D] | § 3.1; B. Widrow, I. Kollár, *Quantization Noise* (2008) ch. 4 |
| F.010601-2 | CS43198, HV_EN = 1, OUT_FS = 11, RL 10 kΩ or 600 Ω: dynamic range PCM 24/32-bit A-weighted 130 dB typ, 124 dB min (16-bit: 97 / 91 dB); THD+N at 0 dBFS −115 dB typ, −109 dB max (16-bit −94 / −88 dB); idle channel noise (A-weighted) 0.55 µV typ; full-scale output 4.90 Vpp typ (4.66-5.14); all at TA = +25 °C, VA = VCP = VL = VD = 1.8 V, VP = 3.6 V, 20 Hz-20 kHz. The datasheet's example: 1.732 Vrms. (home: [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md)) | [V] | CS43198 DS1156F2 t3-4 p. 13, Ex. 5-5 |
| F.010601-3 | Accepted word lengths 24 and 32 bit. The AP30's path sets 24-bit slots in 32-bit frames and packs int32 samples into 24 significant bits. | [V] / [S] (our own audio description) | CS43198 DS1156F2 § 4.8; C7.10.02 Output truncation, dither and where gain belongs |
| F.010601-4 | DAC auto-mute after 8,192 consecutive samples of static +1, 0 or −1 per channel; one non-static sample releases it. (home: [A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](../../board/01-cs43198-dac/06-ramps-and-auto-mute.md)) | [V] | CS43198 DS1156F2 § 4.8 (PCM path signal control, PCM_AMUTE) |
| F.010601-5 | Only TPDF-class dither makes the first two moments of the quantisation error independent of the signal. | [S] | S. Lipshitz, R. Wannamaker, J. Vanderkooy, "Quantization and dither: a theoretical survey", JAES 40(5), 1992 |
| F.010601-6 | The CS43198 accepts 32-bit samples (ASP_SPSIZE = 00, 32-bit channel) and the I2S block can run 32-bit slots (VDW = 31). | [V] | CS43198 DS1156F2 § 4.8.6, § 7.1.8; RKNanoD TRM V1.0 § 13.4 |
| F.010601-7 | munix@8e4d7b4's MP3 decoder outputs Q26 clamped to 27 bits then shifted left by 5 (27 significant bits); a flat EQ is the identity (bit-perfect). | [V code] | munix@8e4d7b4:coreb/modules/mp3/mp3.c:1212-1222, coreb/dsp/peq/peq.c (peq_active) |
| F.010601-8 | The Bluetooth chip appears to sample the analog output; no 16-bit digital path exists today. (home: [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../../board/04-ac6956c-bluetooth/05-timeouts-and-audio-input.md)) | [U] / [S] | [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../../board/04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) |

## 3. Derivation

### 3.1 The SNR law
A full-scale sine in an n-bit word has amplitude 2^(n−1)·q, RMS 2^(n−1)·q/√2; rounding noise RMS q/√12; SNR_n = 20·log10((2^(n−1)q/√2)/(q/√12)) =
**6.02·n + 1.76 dB** [D]. 16 bit 98.1 dB; 20 bit 122.2; 24 bit 146.2; 32 bit 194.4. *Condition:* the error is uniform and independent of the
signal. *Breaks if:* it is not (low-level signals without dither: the error becomes harmonic distortion, § 3.4).

### 3.2 The converter's floor
Full-scale RMS 4.90/(2√2) = 1.732 V; 20·log10(1.732 V/0.55 µV) = 130.0 dB = the dynamic range: the idle noise is the limit [D]. Equivalent
resolution (130 − 1.76)/6.02 = **21.3 bits** typ, 20.3 min. One 24-bit LSB = 4.90 V/2^24 = **0.29 µV**; q/√12 = 0.084 µV, 16.3 dB under the idle
noise; one 16-bit LSB = 75 µV [D]. The 24-bit word is ≈ 3 bits finer than the converter: precision below the 24-bit LSB is inaudible; precision
lost above ≈ bit 21 is measurable. *Conditions:* the datasheet figures are typical at 25 °C with 1.8 V rails (F.010601-2); at other temperatures
and at another OUT_FS the floor moves [U]. The per-stage budget of −140 dBFS: C7.10.01 Word lengths and the precision budget.

### 3.3 Theorem: the 24-bit cut needs no dither here
*Claim.* Truncating an arbitrary int32 signal to 24 bits without dither adds no error the AP30's DAC can reproduce above its own noise.
*Argument* [D]: (1) |e| < q₂₄ = 0.29 µV: even the worst instantaneous error is 5.6 dB below the RMS idle noise. (2) Error power ≤ q²/12 + (q/2)² =
q²/3 → RMS 0.17 µV, 10.3 dB under the idle noise; total noise rises by 10·log10(1 + 10^−1.03) = **0.39 dB** at worst. (3) The correlated
distortion's total power is bounded by (2), so every harmonic is ≥ 10 dB under the analog floor and ≥ 25 dB under the converter's typical THD+N at full
scale (−115 dB of 1.732 V = 3.08 µV against 0.17 µV; 31 dB under the −109 dB maximum, 6.15 µV). (4) The −q/2 bias is a 0.15 µV DC offset: irrelevant. ∎ *Conditions:* the DAC's typical floor (F.010601-2). *Breaks if:* the DAC's
dynamic range exceeds ≈ 140 dB, or the path ends at 16 bits.

### 3.4 What dither would cost, and when it is needed
TPDF ± 1 LSB adds variance q²/6 (RMS 0.119 µV; with the rounding noise the requantiser's total is q²/4, RMS 0.146 µV): it removes the
signal-correlated part of § 3.3 (3) but raises the output noise from 0.55 µV to √(0.55² + 0.146²) = 0.569 µV, **+0.30 dB**; it needs a random
generator per sample (an LFSR ≈ 3 cycles), and it **breaks auto-mute** (dither is non-static, so the output stage never mutes in digital silence,
F.010601-4) [D; LWV]. Necessary when: a path ends in 16 bits (a future SoC-side SBC encoder, a 16-bit export, a 16-bit USB stream): TPDF (or
noise-shaped TPDF) by F.010601-5; a DAC above ≈ 140 dB.

### 3.5 Noise shaping
Requantisation error can be fed back through a filter so its spectrum moves out of the band of interest (error feedback, [A1.09.02 Digital filters: IIR and FIR in fixed point](../09-mathematics/02-filters.md)); total
noise power rises, in-band noise falls. It is how a delta-sigma DAC gets 21 bits from a few-level quantiser ([A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md)).
For the 24-bit cut it is unnecessary (§ 3.3); for a future 16-bit end it would buy in-band SNR above 98 dB at the cost of ultrasonic noise
[S, LWV; D].

### 3.6 Source word lengths

| Source | Precision into the int32 path | Consequence |
|---|---|---|
| 16-bit PCM/FLAC/ALAC | exact; bit-perfect with no DSP (a flat EQ = identity) | no stage that does not ask may alter bits |
| 24-bit PCM/FLAC | exact | same |
| 32-bit PCM | low 8 bits cut at the I2S word (or kept with 32-bit transport) | § 3.3: inaudible |
| MP3, AAC, Opus | as many bits as the decoder keeps (munix@8e4d7b4's MP3: 27 bits, F.010601-7) | rounding to 16 would add a −98 dBFS floor to material whose own coding noise follows the music |
| DSD → PCM | filter arithmetic Q28/Q31 | ≥ 24 bits |

### 3.7 Digital silence and the DSP chain
Limit cycles of a recursive filter in digital silence (up to ≈ 10 LSB₂₄ at 192 kHz for low-frequency DF1 bands) produce non-static patterns that
release the DAC's auto-mute; floor-rounding offsets settle to a constant (still static: harmless). So after a run of exact zeros longer than the
filters' settling time, the chain must output exact zeros (count zero input frames; past 8,192, zero the filter state) [D from F.010601-4 and the
limit-cycle law of [A1.09.02 Digital filters: IIR and FIR in fixed point](../09-mathematics/02-filters.md)].

### 3.8 32-bit transport
Sending DSP output at full 32 bits (F.010601-6) removes every requantisation in the chain; the gain is structural, not audible (24-bit truncation
noise ≈ −144 dBFS, below the DAC's 124-130 dB) [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010601-1 | On the 24-bit (or 32-bit) path to this DAC, dither buys nothing audible and costs auto-mute; on any future path ending in 16 bits, TPDF dither is required. The truncation stage: C7.10.02 Output truncation, dither and where gain belongs. | § 3.3-3.4 | RAM 0 · code 0 (no dither) · cycles 0 (saves ≈ 3 per sample) · battery 0; a 16-bit path: RAM 4 B · code ≈ 40 B · ≈ 3 cycles per sample [D] | dither at 24 bits: +0.30 dB noise, no auto-mute, cycles; no dither at 16 bits: correlated distortion | SETTLED (forced by F.010601-2, F.010601-4, F.010601-5) |
| R.010601-2 | Lossy decoders keep ≥ 24 bits: a 16-bit output adds a −98 dBFS floor. The decoder contract: C7.11.01 The codec module contract: a decode step that never waits, programs for open and seek. | § 3.6 | RAM 0 · code 0 · cycles 0 · battery 0 | a −98 dBFS floor added | SETTLED (forced by § 3.1, F.010601-2) |
| R.010601-3 | Any stage that alters bits without being asked loses bit-perfect playback: with no DSP running, samples pass unaltered. The budget: C7.10.01 Word lengths and the precision budget. | § 3.6 | RAM 0 · code 0 · cycles 0 · battery 0 | loss of bit-perfect playback | WORKING |
| R.010601-4 | A recursive filter in digital silence can limit-cycle and keep the DAC from auto-muting: after digital silence longer than the filters' settling time the chain outputs exact zeros (zero the state after 8,192 zero input frames). The DSP continuity: C7.10.07 DSP continuity across joins and parameter changes. | § 3.7 | RAM 4 B per stream (zero counter) · code ≈ 30 B [D] · cycles ≈ 2 per frame · battery 0 (keeps auto-mute, saving the DAC's output-stage current in silence [U]) | limit cycles keep the DAC from auto-muting | SETTLED (forced by F.010601-4) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010601-1 | Digital silence inside a track with EQ on | zero the filter state past 8,192 zero frames | — |
| E.010601-2 | A 32-bit integer source | truncate to 24 or send 32 (both inaudible) | — |
| E.010601-3 | A future 16-bit digital Bluetooth path | TPDF dither | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010601-1 | 32-bit transport to the DAC | removes every requantisation (structural; cycles: the packing step, ≈ 1-2 per sample [D]) | RAM: 2× ring bytes vs packed 24 in some layouts, 0 if slots are already 32-bit · code ≈ 0 · cycles: the gain · battery 0 | C7.10.02 Output truncation, dither and where gain belongs | WORKING |
| O.010601-2 | Skip dither entirely | cycles ≈ 3 per sample saved; auto-mute kept [D] | RAM 0 · code 0 · cycles: the gain · battery 0 | C7.10.02 Output truncation, dither and where gain belongs | WORKING |

## 7. Corruption modes

None: quantisation is deterministic; corrupted samples belong to the ring and decoder documents (C7.03.03 The PCM ring: size, place and word format, C7.11.01 The codec module contract: a decode step that never waits, programs for open and seek).

## 8. Protection and security

None: word length carries no attack surface; hostile files reach the decoders (C11.03.01 Audio files), not the quantiser. Persistence: none.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| The DAC's internal word width for volume and filters | T.01.601-B: a −100 dBFS tone at volume 0 dB and −40 dB, analyser | noise floor unchanged in absolute µV | the floor rises with attenuation (internal width < ≈ 24 bits) | [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md) / C7.10.01 Word lengths and the precision budget gain placement |
| Board and amplifier noise at the jack vs the DAC's 0.55 µV | T.01.602-B | ≥ the DAC's noise | below | relaxes the −140 dBFS per-stage budget by the excess |

## 10. Cross-links

- **Up:** [A1.09.01 Fixed-point arithmetic](../09-mathematics/01-fixed-point.md) — rounding and Q formats, the error law used here.
- **Down:** C7.10.02 Output truncation, dither and where gain belongs — where the int32 path is cut to the DAC word; C7.10.01 Word lengths and the precision budget — word lengths and the per-stage noise budget;
  C7.10.07 DSP continuity across joins and parameter changes — continuity of the DSP chain through silence and changes; [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md) — the DAC's identity and its performance table.
- **Sideways:** [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md) — how the converter reaches 21 bits with noise shaping; [A1.09.02 Digital filters: IIR and FIR in fixed point](../09-mathematics/02-filters.md) —
  limit cycles and error feedback.

## 11. Sources

- S. Lipshitz, R. Wannamaker, J. Vanderkooy, "Quantization and dither: a theoretical survey", JAES 40(5), 1992 ([S]); B. Widrow, I. Kollár,
  *Quantization Noise* (Cambridge, 2008).
- CS43198 DS1156F2 (Dec 2022) t3-4 p. 13, Ex. 5-5, § 4.8, § 4.8.6, § 7.1.8; RKNanoD TRM V1.0 § 13.4.
- munix@8e4d7b4: coreb/modules/mp3/mp3.c:1212-1222, coreb/dsp/peq/peq.c, coreb/dsp/peq/peq_stage.c:33-35.
