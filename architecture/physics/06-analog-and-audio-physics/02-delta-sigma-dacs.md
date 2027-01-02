# A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours

> A1.06.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a delta-sigma audio DAC turn a 24/32-bit word into an analog voltage, what limits its resolution, and which of its
automatic behaviours must a kernel set deliberately?
**Answer.** A delta-sigma DAC interpolates the input to a high rate (digital filter), requantises to a few levels with a noise-shaping loop that
pushes quantisation noise above the audio band, converts those few levels with a simple, inherently linear element, and removes the ultrasonic
noise with an analog filter. Its resolution is set by analog noise, not the word: the CS43198 reaches **130 dB typical = 21.3 bits** with
0.55 µV idle noise (at 25 °C, 1.8 V rails). Its digital front end acts on the signal in ways the kernel must configure explicitly:
interpolation filters (linear phase rings 0.9 ms *before* a step at 44.1 kHz, minimum phase only after), a DC-blocking high-pass, auto-mute after
8,192 static samples, soft-ramped volume (1/8 dB at ≈ 1 dB/ms), zero-cross modes, a programmable IIR (Q1.17), an undocumented DRE, and a Class H
output stage ([A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](04-headphone-amplifiers-class-h.md)).
**Status:** DAC architecture [S]; part facts [V] DS1156F2 (typical values at TA = +25 °C); DRE behaviour [S] (T.03.109-W); constraints SETTLED or
WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010602-1 | CS43198 rev A1 on one unit; 32-bit datapath; dynamic range 130 dB typ / 124 min (A-weighted, PCM 24/32-bit); THD+N −115 typ / −109 max dB at 0 dBFS; idle channel noise 0.55 µV typ (A-weighted); all at TA = +25 °C, VA = VCP = VL = VD = 1.8 V, VP = 3.6 V, 20 Hz-20 kHz, HV_EN = 1, OUT_FS = 11. (home: [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md)) | [M REC:M7b 2026-11-30] / [V] | REC:M7b; CS43198 DS1156F2 feature list, t3-4 p. 13 |
| F.010602-2 | Full scale (AOUT vs REF, pseudo-differential): OUT_FS 10 = 1.41 Vrms, 11 = 1.73 Vrms (4.90 Vpp typ, 4.66-5.14), +1dB_EN → 2.0 Vrms (5.70 Vpp typ, 5.42-5.99); 00 and 01 reserved on the CS43198 (stock's "low gain" write 0x10 sets OUT_FS = 01; on the relative CS43131, 01 = 2.81 Vpp = 1.0 Vrms). OUT_FS changes only with PDN_HP = 1. (home: [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)) | [V] / [S rel: CS43131] (the CS43198's reserved codes are undefined; the relative defines them) | CS43198 DS1156F2 § 7.5.1, t3-4; CS43131 DS1155F2 |
| F.010602-3 | Load ≥ 600 Ω, ≤ 1 nF: "requires an external op-amp filter stage for driving headphone loads"; mute offset / click at PDN_HP ± 50 typ / ± 100 µV max; turn-on ≤ 12 ms; output current limiter 120 typ / 160 mA max. | [V] | CS43198 DS1156F2 t3-4, t3-16, § 5.4 |
| F.010602-4 | Interpolation filter group delays: fast linear phase 39.5/Fs (0.9 ms at 44.1 kHz), minimum phase 6.3/Fs. A high-pass filter is on in every stock filter setting (0x090000 bit 1); its corner is a few Hz [U]. | [V] / [V stock V1.7.8 code] / [U] | CS43198 DS1156F2 t3-7, § 7.5.2; stock firmware (analysed) |
| F.010602-5 | Auto-mute after 8,192 static samples (+1, 0, −1) per channel; release on the first non-static sample; whether the release is ramped is unknown. (home: [A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](../../board/01-cs43198-dac/06-ramps-and-auto-mute.md)) | [V] / [U] ramp | CS43198 DS1156F2 § 7.5.5; T.01.604-B |
| F.010602-6 | PCM_SZC (0x090003 bits 5:4): 00 immediate, 01 zero cross, 10 soft ramp (reset), 11 soft ramp + zero cross; soft ramp in 1/8 dB steps at ≈ 1 dB/ms; volume codes 0.5 dB, 0 … −127 dB, 0xFF mute; reset volume 0x78 (−60 dB). No rate or timeout for the zero-cross modes is given; the relative CS4398 waits ≤ 512-1024 sample periods per step. | [V] / [M REC:M7a] / [S rel: CS4398] | CS43198 DS1156F2 § 4.2.1, § 7.5.3-7.5.5; REC:M7a; CS4398 DS568 |
| F.010602-7 | Programmable IIR: one first-order + three second-order sections at the input rate, coefficients Q1.17 over I2C (0x09000C-0x090041), per-section enables (0x09000A/0B); for normal PCM at single, double and quad speed; at 192 kHz MCLK_INT must be 24.576 MHz; off in wideband-flatness mode; the update behaviour while playing is undocumented. (home: [A3.01.07 CS43198: the internal IIR filter (a hardware EQ)](../../board/01-cs43198-dac/07-internal-iir-filter.md)) | [V] / [U] update | CS43198 DS1156F2 § 4.13, § 7.5.7-7.5.9 |
| F.010602-8 | DRE (dynamic range enhancement) is undocumented and on after reset; a level-dependent distortion band ≈ 6-36 dB below full scale is measured on many CS43131/CS43198 devices; NOS mode (DRE off) removes it; clicks at −7.5, −15, −22.5, −29 dBFS are reported on CS43131-type devices; the switch is 0x010010 = 0x99, 0x0C0001 = 0/1 (+ 0x0C0056 = 0x2F for on), 0x010010 = 0; a reset turns it on again; DRE off cost ≈ 12 dB of dynamic range on one device (132.7 → 120.5 dB). (home: [A3.01.09 CS43198: errata and known behaviour (DRE, NOS pop, reserved codes)](../../board/01-cs43198-dac/09-errata.md)) | [S] (community measurements; two open drivers' register sequences) | Audio Science Review forum thread 63038; reference-audio-analyzer.pro measurements |
| F.010602-9 | Losing the clock source with the output on can leave the part unresponsive; only a reset recovers it. PDN_HP ramps the output to mute by itself and needs clocks (PDN_DONE at once after a 150 ms mute, ≈ 50 ms after a 30 ms mute, never within 100 ms with the serial clock stopped first). (home: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)) | [V] / [M REC:M7b, REC:M7c, REC:T22] | CS43198 DS1156F2 § 4.5.1, § 7.1.10; REC:M7b, REC:M7c, REC:T22 § 6 |
| F.010602-10 | PSRR 75 dB (VA), 80 dB (VCP), 100 dB (VP) at 1 kHz, 100 mVpp ripple, typical, at TA = +25 °C with PCM_AMUTE = 0 ("can vary by approximately 6 dB below"). Quiescent playback (I2S, 22.5792 MHz MCLK, no signal): VA 7.8 mA + VCP 3.8 mA + VD 2.8 mA at 1.8 V + VP 28 µA at 3.6 V = 26.1 mW; standby with HP detect 0.58 mW; "Off": 6 µA from VP = 11 µW, **only** with VA = VD = VL = VCP = 0 V and VP = 3.6 V. VD below 0.95 V resets the part. (home: [A3.01.11 CS43198: energy per state](../../board/01-cs43198-dac/11-energy.md)) | [V] | CS43198 DS1156F2 t3-15 p. 20, t3-16, t3-17 p. 21 |
| F.010602-11 | NOS filter: a pop at pause on the CS43198, reproduced by the vendor (reported by a player maker's support); filter changes to or from NOS: soft mute, 150 ms, change, unmute. | [S] / [V] | player maker support note; CS43198 DS1156F2 § 5.8 |
| F.010602-12 | No public errata for the CS43198 / CS43130 / CS43131 were found. | [U] | — (search; T.03.100-W observes the symptoms) |

## 3. Derivation

### 3.1 How a delta-sigma DAC works, and why it fits a low-cost 130 dB part
*Structure* [S]: (1) an interpolation filter raises the rate by a large factor and removes images; (2) a noise-shaping loop requantises to a few
levels, filtering the quantisation error through a high-pass noise transfer function so in-band noise is tiny and out-of-band noise large; (3) a
few-level (often multi-bit with element shuffling) DAC converts; (4) an analog low-pass removes the shaped noise. *Why it works:* a k-th order loop
with oversampling ratio OSR lowers in-band quantisation noise by ≈ (6k + 3) dB per octave of OSR, so the digital part reaches far below the analog
noise; linearity comes from the few-level element, not from matched resistor ladders [S, Schreier & Temes]. *Consequence for the AP30:* the floor
is analog (0.55 µV, § 3.2); everything finer than ≈ 21 bits in the input word is inaudible ([A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](01-sampling-and-quantisation.md)
§ 3.3).

### 3.2 The real noise floor
Full scale 1.732 Vrms (OUT_FS 11) / 0.55 µV = 130.0 dB = 21.3 bits; at 2.0 Vrms (+1 dB) the same idle noise gives ≈ 131 dB; at 1.41 Vrms ≈ 128 dB
[D from F.010602-1/2]. *Conditions:* typical figures at 25 °C and 1.8 V rails; the idle noise at other OUT_FS settings is not stated separately
(assumed equal: [U]). A lower full scale loses little dynamic range at the DAC and lowers absolute noise at the jack only if the following stage's
gain is fixed [D]. Low-volume SNR is set by the analog gain structure (OUT_FS, HV_EN, the amplifier's gain), not by the digital side: lowering full
scale for quiet listening gains real dB; digital attenuation never does.

### 3.3 Where the gain belongs, by noise
At volume −G dB: in the DAC, the 24-bit word keeps the full signal and the analog floor stays 0.55 µV: SNR = 130 − G. In software then the 24-bit cut:
SNR = 130 − G − ≤ 0.4 dB. Noise does not decide (≤ 0.4 dB); CPU (one I2C write vs ≈ 6 cycles × 88,200/s = 0.53 M cycles/s: 0.4 % of core B at
144 MHz, 1.5 % at 36 MHz), smoothness (the DAC's soft ramp) and safety (volume after the ring, [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](05-spl-and-hearing.md)) do [D].

### 3.4 The interpolation filter shapes a step, it does not remove it
A brick-wall response to a step overshoots ≈ 9 % (Gibbs: 1.0895) and rings near fs/2; linear phase rings symmetrically (from ≈ 39.5/Fs before the
step), minimum phase only after (6.3/Fs) [D + V]. So the filter choice changes a click's shape, not its existence; the HPF turns a DC step into a
decaying exponential (no DC stays on the headphones). The physics of clicks: [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md).

### 3.5 Soft ramp and zero cross
Soft ramp: 1/8 dB per step = 1.45 % gain change, negligible zipper; dB-linear to mute: −20 dB after 20 ms, −40 after 40, −60 after 60, ≈ 127 ms to
the bottom (the datasheet's mute example waits 150 ms) [D]. Zero cross without a timeout can wait seconds on silence or deep bass (relative CS4398:
512-1024 sample periods per step): **never mute in mode 11** [D]. A 2 dB volume step in mode 10 lasts only 2 ms: simulated spreading −31 to −51 dB
vs the tone (220 Hz-3 kHz); mode 11 −54 to −56 dB; a 10 ms raised-cosine gain on core B −54 to −90 dB [D, simulation].

### 3.6 Automatic behaviours are part of the signal path
Auto-mute (8,192 static samples: 186 ms at 44.1 kHz), soft ramp, zero cross, ramp-down on filter change, HPF, DRE: each changes what reaches the ear;
none may be left at its reset default by accident (stock leaves HP detect disabled and auto-mute on without a stated reason) [D]. Dither or limit
cycles defeat auto-mute ([A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](01-sampling-and-quantisation.md) § 3.4, § 3.7).

### 3.7 The programmable IIR as a hardware EQ
Three parametric bands + a shelf at zero core-B cycles, after the ring. Coefficient resolution 2^−17 ≈ 7.6·10^−6 must resolve 1 − cos θ ≈ θ²/2 with
θ = 2πf₀/fs: usable bass bands need f₀ ≫ 3.9·10^−3·fs/2π: ≫ 27 Hz at 44.1 kHz, ≫ **120 Hz at 192 kHz** [D]. Quantised coefficients can leave the
unit circle: an unstable IIR oscillates to full scale (hearing hazard, an overflow-interrupt storm); stability ⇔ |a₂| < 1 and |a₁| < 1 + a₂, checked
on the quantised values, plus a cascade gain bound [D; [A1.09.02 filters](../09-mathematics/02-filters.md)].

### 3.8 Clock dependence
The conversion clock is the DAC's own crystal (Y2, 24.576 MHz); losing the clock with the output on can wedge the part (F.010602-9), and PDN_HP needs
clocks to complete. So the power-down order is: mute → PDN_HP → wait PDN_DONE → port down → clocks off; if PDN_DONE never comes, keep clocks running
and recover by the supply line [D]. Jitter physics: [A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](../03-clocks-and-oscillators/04-jitter-and-phase-noise.md).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010602-1 | Every automatic DAC behaviour (auto-mute, soft ramp, zero cross, ramp-down on filter change, HPF, DRE) changes the signal: each is set to a stated value with a stated reason. The values: C7.06.05 The DAC's automatic behaviours, set deliberately. | § 3.6 | RAM 0 · code ≈ 40 B (a few register writes at set-up) [D] · cycles: ≈ 6 I2C writes at set-up (≈ 0.9 ms) · battery 0 | accidental attenuation, clicks, DC | SETTLED (forced by F.010602-4..8) |
| R.010602-2 | Power-down needs clocks until PDN_DONE (F.010602-9): mute → PDN_HP → PDN_DONE → port down → clocks off; on a missing PDN_DONE keep clocks running and recover via the supply. The sequence: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md), C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier. | § 3.8; F.010602-9 | RAM 0 · code ≈ 60 B · cycles: PDN_DONE polls (≤ 150 ms, sleeping) · battery 0 | an unresponsive DAC | SETTLED (forced by F.010602-9) |
| R.010602-3 | A zero-cross mode has no timeout: never mute in one; volume steps during music use soft ramp (10) or soft ramp + zero cross (11), never 00. The ramps: C7.06.01 Ramps: no step without a ramp, no ramp inside music. | § 3.5; F.010602-6 | RAM 0 · code 0 · cycles 0 · battery 0 | seconds-long mutes; clicks | WORKING (T.03.100-W, T.03.101-W) |
| R.010602-4 | A quantised IIR can be unstable and oscillate to full scale: DAC IIR coefficients are validated kernel state (stability triangle on quantised values, gain bound), written muted or by a proven glitch-free path. The EQ: C7.10.08 The DAC's programmable IIR filter as a hardware EQ. | § 3.7 | RAM ≈ 60 B (coefficients) · code ≈ 200 B (validation) [D] · cycles ≈ 100 per validation · battery 0 | full-scale oscillation | SETTLED (forced by F.010602-7 + the stability law) |
| R.010602-5 | OUT_FS 00/01 are reserved on the CS43198: low gain = OUT_FS 10 (1.41 V, write 0x20), never 0x10; OUT_FS changes only with PDN_HP = 1. The register rules: [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md). | F.010602-2 | RAM 0 · code 0 · cycles 0 · battery 0 | an undefined output level | SETTLED (forced by F.010602-2) |
| R.010602-6 | The high-pass filter stays on: no DC into voice coils, even from a hostile DC stream. The output path: C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back. | § 3.4 | RAM 0 · code 0 · cycles 0 · battery 0 | DC on headphones | SETTLED (forced by F.010602-4) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010602-1 | A track starts after digital silence (auto-mute engaged) | if the release ramps at 1 dB/ms the first ≈ 20 ms are attenuated; possibly PCM_AMUTE = 0 and rely on our own mute | T.01.604-B |
| E.010602-2 | DAC reset or brown-out while playing (VD < 0.95 V) | registers back to reset: volume −60 dB, blocks powered down, OUT_FS 0x30: the failure direction is silence; detect by serial-port error / NAK / read-back; re-run the set-up | — |
| E.010602-3 | IIR update while playing | undocumented: write muted | T.A1.003-D (proposed) |
| E.010602-4 | NOS filter pause pop | mute 150 ms before a pause with NOS | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010602-1 | The DAC IIR as EQ | cycles: 0 core-B cycles for 3 bands + shelf (vs a software EQ) | RAM ≈ 60 B · code ≈ 200 B validation · cycles ≈ 100 per change · battery 0; bass bands poor at 96/192 kHz | C7.10.08 The DAC's programmable IIR filter as a hardware EQ | WORKING |
| O.010602-2 | DRE off as an option | removes the level-dependent distortion band / clicks (if T.03.100-W / T.03.109-W show them) | RAM 0 · code ≈ 20 B (3 writes) · cycles 0 · battery 0; ≈ 12 dB of dynamic range (one device) | C7.06.05 The DAC's automatic behaviours, set deliberately | PENDING T.03.109-W |
| O.010602-3 | Class H adaptive mode kept on (stock 0x1E) | battery: rail power saved at normal levels [V DS § 4.3] | RAM 0 · code 0 · cycles 0 · battery: the gain | [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](04-headphone-amplifiers-class-h.md) → C7.09.04 Electrical quiet: no periodic I2C while music plays | WORKING |
| O.010602-4 | DAC power-down on a long pause | battery 26 mW (8-14 mA at the battery, per topology) [V t3-17 + D] | RAM 0 · code ≈ 60 B · cycles 0 · battery: the gain; ≈ 35-195 ms to resume (≈ 35 ms without the analog switch's ramp) | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010602-1 | DAC configuration (volume, OUT_FS, IIR, automatic behaviours) | I2C corruption (no CRC), ESD, reset | read-back; serial-port error | rewrite / full set-up | the read-back rule ([A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)) |
| C.010602-2 | DAC responsiveness | clock lost with the output on | NAK | supply cycle (GPIO2_2) | R.010602-2 |

## 8. Protection and security

The DAC's registers are a safety surface (volume, gain, IIR stability): one kernel driver writes them; apps and core B have no path ([A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](05-spl-and-hearing.md),
C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit). A hostile DC stream is blocked by the HPF (R.010602-6). Persistence: the registers hold until the DAC's reset or power loss.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is DRE behind volume-step clicks / a distortion band? | T.03.109-W (with T.03.100-W): a 1 kHz tone fading 0 → −40 dBFS at fixed volume, DRE on vs off | ticks or a band with DRE on, none off | ticks with both | O.010602-2 |
| Auto-mute release ramp | T.01.604-B | unramped release | ≈ 1 dB/ms ramp | E.010602-1 |
| Stock 0x10 vs 0x20 level | T.01.605-B: 1 kHz full scale, AC voltmeter | 0x10 3.0 dB lower (± 0.3) | equal or silent | R.010602-5 wording |
| IIR update while playing | T.A1.003-D (proposed; change one section's coefficients during a tone, listen and record) | a click or none | — | E.010602-3 |

## 10. Cross-links

- **Up:** [A1.06.01 Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](01-sampling-and-quantisation.md) — the SNR law and why 24-bit words exceed this converter;
  [A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](../03-clocks-and-oscillators/04-jitter-and-phase-noise.md) — jitter of the conversion clock; [A1.09.02 Digital filters: IIR and FIR in fixed point](../09-mathematics/02-filters.md) — filter stability and limit cycles.
- **Down:** [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md) — the DAC's identity and performance; [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) — its registers and which are safety registers; C7.06.05 The DAC's automatic behaviours, set deliberately — the
  values chosen for each automatic behaviour; C7.10.08 The DAC's programmable IIR filter as a hardware EQ — the DAC IIR used as EQ.
- **Sideways:** [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md) — why a step is heard as a click; [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](04-headphone-amplifiers-class-h.md) — the Class H output stage after this DAC.

## 11. Sources

- Cirrus Logic CS43198 DS1156F2 (Dec 2022): feature list, t3-4 p. 13, t3-7, t3-15 p. 20, t3-16, t3-17 p. 21, t3-20, § 4.1.7, 4.2.1, 4.3, 4.5.1,
  4.13, 5.4, 5.6, 5.8, 7.1.10, 7.5.1-7.5.9; CS43131 DS1155F2 (relative); CS4398 DS568 (relative).
- R. Schreier, G. Temes, *Understanding Delta-Sigma Data Converters* (Wiley, 2005) ([S]).
- Audio Science Review forum thread 63038; reference-audio-analyzer.pro (community measurements, [S]).
- Device records REC:M7a, REC:M7b, REC:M7c, REC:T22 (munix@8e4d7b4: tests/results/, docs).
