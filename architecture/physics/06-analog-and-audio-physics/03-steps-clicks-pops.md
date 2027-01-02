# A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear

> A1.06.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What makes a click, how loud is a given step at the ear, and what does a transition need so it is inaudible?
**Answer.** A click is a discontinuity in the signal or its slope. A step of height A has spectrum A/(j2πf): it falls only 6 dB per octave and carries
energy through 1-5 kHz, where hearing is most sensitive. A gain envelope multiplies the signal, so its spectrum convolves the music's: a hard step spreads
as 1/f, a linear ramp as 1/f², a raised cosine as 1/f³; a **5 ms raised cosine** spreads by ≈ 200 Hz and puts the step's broadband energy > 40 dB down
above ≈ 1 kHz. At the ear a sustained step ΔV into a headphone of sensitivity S (dB SPL/mW) and impedance R gives S + 10·log10(ΔV²/(R·1 mW)): **100 µV →
50 dB SPL** on a 115 dB/mW 32 Ω IEM, 1 mV → 70 dB, 1 V → 130 dB. So a DC step at the jack must stay **≲ 0.1 mV** (≈ 30-100 µV for ≤ 40-50 dB) on sensitive
IEMs, and every music ↔ silence transition needs a ramp, made in the samples (5 ms) rather than by the DAC's slow dB-linear ramp.
**Status:** law [D]/[S]; board event list WORKING; which line silences OPEN (C-2).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010603-1 | The unit step's spectrum is A/(j2πf) (plus DC): −6 dB/octave. | [D] | Fourier transform (§ 3.1) |
| F.010603-2 | A brick-wall band-limited step overshoots ≈ 9 % (Gibbs, 1.0895) and rings near fs/2; linear-phase filters ring from ≈ their group delay before the step (39.5/Fs = 0.9 ms at 44.1 kHz), minimum-phase (6.3/Fs) only after. | [D] / [V] | CS43198 DS1156F2 t3-7 (filter group delay) |
| F.010603-3 | Transition sidelobe decay: hard step 1/f (−6 dB/oct), linear ramp 1/f² (−12), raised cosine 1/f³ (−18); common practice is 2-10 ms fades. | [D] / [S] | window theory; audio-editing practice |
| F.010603-4 | CS43198 soft ramp: 1/8 dB steps at ≈ 1 dB/ms (PCM_SZC = 10); a ramp to mute is dB-linear: −20 dB after 20 ms, −40 after 40, ≈ 127 ms to the bottom; the datasheet's mute example waits 150 ms. (home: [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)) | [V] | CS43198 DS1156F2 §§ 4.2.1, 5.7.1 |
| F.010603-5 | DAC mute offset / click at PDN_HP: ± 50 µV typ / ± 100 µV max (A-weighted), TA = +25 °C; turn-on ≤ 12 ms. | [V] | CS43198 DS1156F2 t3-4 |
| F.010603-6 | High-gain full scale 2 Vrms (OUT_FS 11, +1dB_EN; stock writes 0x31). | [V] / [V stock V1.8.3 code] | CS43198 DS1156F2 § 7.5.1; stock firmware |
| F.010603-7 | While a tone plays: GPIO1_4 low silences, GPIO2_1 high silences, GPIO0_12 high silences, GPIO2_14 has no effect (headphones). With a Bluetooth speaker: GPIO1_4 low leaves the speaker nearly silent in one run but still passes the tone at about −52 to −60 dB in another, so it is no mute on that path; GPIO2_1 high with GPIO1_4 high: the speaker plays, the headphones are silent; the module taps the signal on the amplifier side, before GPIO2_1's switch. (home: [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md)) | [M REC:M7b] / [M REC:T36 2026-12-31] / [M REC:T37B 2027-01-01] | REC:M7b; AP30 hardware notes; REC:T36; REC:T37B |
| F.010603-8 | U7's candidate part (WSP6582C): select on 60 µs, break-before-make 50 µs, MUTE active high with pull-up, **mute-to-on 160 ms** (0.1 µF), on-to-mute 50 ns. (home: [A3.17.01 Unidentified chips and the GPIO2_14 line](../../board/17-unidentified-parts/01-unknown-chips-and-gpio2-14.md)) | [S rel: WSP6582C] | WSP6582C datasheet (candidate) |
| F.010603-9 | RT6863 (from its relative SRT6863): a dual op-amp; no turn-on time, no shutdown current, no pop suppression stated; pop protection must come from sequencing and the mute line (C-25). (home: [A3.02.01 RT6863: identity, outputs and the level it can deliver](../../board/02-rt6863-amplifier/01-identity-and-outputs.md)) | [S rel: SRT6863] | SRT6863 datasheet |
| F.010603-10 | Rate change measured in the MUNIX test image of REC:M7b (stock's PLL settings and a stock-like sequence; stock itself was not timed): 137-146 ms of output off; a pop-free order mute → PDN_HP → PLL → I2S → PDN_HP → unmute; PDN_DONE ≈ 81 ms with a 30 ms ramp. | [M REC:M7b] | REC:M7b |
| F.010603-11 | After USB power arrives the headphone output goes silent for 4.53-4.59 s with I2S, DAC and I2C running and no DAC error; unplugging is silent. | [M REC:T24] | REC:T24 |
| F.010603-12 | A 3.5 mm plug slides past contacts, shorting outputs to ground and channels together for ms; the 4.4 mm jack has no detect visible to the SoC or the DAC. (home: [A3.16.01 Headphone detect: the circuit](../../board/16-headphone-detect/01-detect-circuit.md)) | [S] (jack mechanics) / [M REC:M5, REC:M7a R3] | REC:M5; REC:M7a |

## 3. Derivation

### 3.1 Why a step is heard
A step's energy is spread over the band with −6 dB/octave (F.010603-1), so a large part lands at 1-5 kHz. The interpolation filter only shapes it (Gibbs
overshoot, pre-ringing for linear phase); the HPF turns a DC step into a decaying exponential (no lasting DC) [D]. *Size:* at high gain (2 Vrms FS), a
step from a −20 dBFS sample to zero is 0.2 × 2 × √2 ≈ **0.57 V peak** at the output: a loud tick on any headphone [D].

### 3.2 What a ramp does
g(t)·x(t) ⇒ the spectrum of x convolved with the spectrum of g: the transition spreads x by ≈ 1/τ; smoothness sets the sidelobe decay (F.010603-3). A
5 ms raised cosine: ≈ 200 Hz spread, step energy > 40 dB down above ≈ 1 kHz: inaudible as a click [D; S practice]. Cost on core B: fs × 5 ms multiplies
(960 at 192 kHz: microseconds) and ≈ 100 bytes of code [D].

### 3.3 The DAC's ramp is slow and perceptually asymmetric
dB-linear at ≈ 1 dB/ms: most loudness gone after 20-30 ms, true silence after > 100 ms (F.010603-4). A 30 ms mute before a flush leaves the music ≈ 30 dB
down (plus the volume's attenuation) and cuts it there: wait max(30, 90 − attenuation dB) ms, or better a ≤ 10 ms core-B fade before the flush [D]. So:
fades in the samples (user latency g + τ ≈ 3 + 5 ms), and the DAC muted only once the signal reaching it is already zero.

### 3.4 Audibility at the ear
SPL ≈ S + 10·log10(ΔV²/(R·1 mW)) for a sustained ΔV (an upper bound; a short click is perceived quieter) [S, standard headphone arithmetic]. Example:
100 µV into 32 Ω = 3.1·10⁻¹⁰ W = −65 dBm, so 115 − 65 = 50 dB SPL [D]:

| ΔV at the jack | 32 Ω, S = 100 dB/mW | 32 Ω, S = 115 (sensitive IEM) | 16 Ω, S = 115 |
|---|---|---|---|
| 100 µV (the DAC's PDN_HP click limit) | 35 dB | **50 dB** | 53 dB |
| 1 mV | 55 dB | 70 dB | 73 dB |
| 10 mV | 75 dB | 90 dB | 93 dB |
| 100 mV | 95 dB | 110 dB | 113 dB |
| 1 V (amplifier output jumps to a rail fraction) | 115 dB | 130 dB | 133 dB |

Anything above ≈ 40-50 dB in a quiet ear is audible ⇒ **a DC step at the jack must stay ≲ 0.1 mV on sensitive IEMs; ≤ 40-50 dB needs ≈ 30-100 µV** [D]. So
even the DAC's own PDN_HP click (≤ 100 µV, ≈ 50 dB) is audible in quiet on a sensitive IEM; a 1 mV step (70 dB) is clearly audible. (The first version's
table was 10 dB low and set the threshold at 1 mV.)

### 3.5 Where steps come from on this board, and what controls each

| Event | Step source | Control |
|---|---|---|
| Track ends non-zero, a rate change follows | last sample → zero fill | append 2-5 ms of added samples ramping to 0 |
| Same-rate gapless boundary | none | never fade a natural boundary (stock's 250 ms end fade is wrong for gapless) |
| Underrun | audio → zeros → audio | prevention; fade in the first 2 ms on resync (the gap's start cannot be faded) |
| Pause / stop / seek / skip | user-caused | a 5 ms raised-cosine fade in the ring |
| Filter change | filter swapped | PCM_RAMP_DOWN = 1 (stock writes 0xEC to 0x090003) |
| Volume change on music | gain jump | soft ramp (10) or soft ramp + zero cross (11); never 00 |
| DAC power up / down | HP stage, charge pump | the datasheet's pop-free sequences (0x99 unlock, 0x080032 = 0x20, ≥ 12 ms) |
| Amplifier enable / disable (GPIO1_4) | output-stage bias change (no pop suppression, F.010603-9) | only muted; enable after the DAC's HP stage is up and muted; disable **before** the DAC's HP stage powers down (C-27 (a)) |
| Source switch U7 (GPIO0_12) | DC difference between sources | only while muted |
| Mute release (GPIO2_1) | the switch's mute-to-on ramp (160 ms, candidate part) | wait it out before audio matters |
| DAC supply off (GPIO2_2) with output on | uncontrolled collapse | never ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../04-buses-and-signals/09-back-powering.md)) |
| I2S stop with output on | no LRCK: auto-mute, ASP error, a possible DC step | soft mute / PDN_HP before stopping clocks |
| Auto-mute release | unmute on the first non-static sample after 8,192 static ones | unknown ramp; possibly PCM_AMUTE = 0 ([A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md)) |
| USB power arrives | 4.5 s silence (F.010603-11), cause unknown (likely the ALC5686 booting and muting) | pause on VBUS arrival, resume after ≈ 5 s |
| 8 s hard cut, protection trip, brown-out | rails collapse in capacitor-set order | nothing at run time; the fence before the 8 s cut (C-8, C6.01.11 The power-off rule: last write finished, then 100 ms with the clock running) |
| Plug insertion (3.5 mm) | contacts short during the slide | mute on the detect edge within 10 ms; 4.4 mm: no detect, only the start cap protects |

[D].

### 3.6 Rate-change floor
Mute (signal already zero: immediate) → PDN_HP → PDN_DONE (≈ 0 after a mute ramp: 2.6 ms measured after a stepped fade; 87-95 ms after a plain
mute from −40 dB at every rate, 176.4 kHz included once its I2S clock is right: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) F.A30104-4) → port down → I2S stop → PLL (family change ≥ 0.2 ms by
the TRM; 0.5 ms tested; stock 5 ms) → CRU / clock dividers → ASP_SPRATE → port up → HP up (12 ms) → I2S running zeros → unmute; I2C ≈ 10 writes × 135 µs
≈ 1.4 ms; **floor ≈ 15 ms** (≈ 14 without a family change); the stock-like test image 137-146 ms; emulator 22 ms [D; E]. The 12 ms is the DAC's: no design gets below ≈ 14 ms
while the port must be down for ASP_SPRATE.

### 3.7 The 4.5 s USB silence
Candidates [D]: (a) the ALC5686 boots from VBUS (MCU + flash) and asserts a mute (U7 MUTE, amplifier shutdown) during its boot: length = its boot time,
independent of charger and battery: fits 4.5 s best; (b) a supply transient restarting a soft-start (hundreds of ms more likely); (c) U7 re-running its
mute-to-on (≈ 160 ms). Test T.01.606-B.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010603-1 | The DAC's ramp is dB-linear and slow (silence after > 100 ms): a click-free, fast transition can only be made in the samples (a 5 ms raised cosine), and the DAC may be muted only once the signal reaching it is zero. The fade: C7.06.03 Fades in the ring: pause in 5 ms, not up to 90. | § 3.2-3.3 | RAM 0 · code ≈ 100 B (core B) · cycles fs × 5 ms multiplies (960 at 192 kHz) per transition · battery 0 | clicks, or 30-150 ms of user latency | WORKING |
| R.010603-2 | A step at a stream's end is a click (§ 3.1) while a ramp across a natural boundary damages music: a ramp must be added where the signal ends non-zero and never applied across a gapless boundary. The ramps: C7.06.01 Ramps: no step without a ramp, no ramp inside music. | § 3.5 | RAM 0 · code ≈ 60 B · cycles ≈ 200 multiplies per stream end · battery 0 | clicks; damaged gapless albums | WORKING |
| R.010603-3 | Any analogue-path switch (amplifier enable, source select, DAC supply, OUT_FS, HV_EN) makes a step far above 0.1 mV: it may change only while the path downstream is muted, the amplifier off where the step is at its input, the DAC output off where the step is at the DAC; the amplifier goes off before PDN_HP (C-27 (a)). The sequencing: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier, [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../../board/02-rt6863-amplifier/03-pops-and-sequencing.md). | § 3.4-3.5 | RAM 0 · code ≈ 80 B · cycles: I2C/GPIO ordering only · battery 0 | steps ≫ 0.1 mV at the jack | WORKING (C-2 for which line) |
| R.010603-4 | Bringing up a chain of parts without pop suppression produces steps until every part is stable, and the switch needs up to 160 ms to un-mute: the output must be muted by default and unmuted last, after the chain is stable and the switch's ramp is over. The order: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier. | § 3.5 | RAM 0 · code ≈ 20 B · cycles 0 · battery 0; up to 160 ms of start latency | pops at start | WORKING |
| R.010603-5 | With the DAC's port up and no LRCK the DAC errors and may step; so the I2S must keep running (zeros on pause and underrun) while the port is up. The rule: C7.06.06 LRCK runs whenever the DAC's port is up. | § 3.5 | RAM 0 · code 0 · cycles: DMA of zeros while paused · battery: the I2S and DMA running (≈ tens of µA [U]) | no-LRCK behaviour with unknown analogue consequences | WORKING |
| R.010603-6 | A 3.5 mm insertion shorts the outputs for ms and only that jack has a detect: the detect edge must silence within 10 ms and keep silent until stable and resumed; for 4.4 mm only the start cap protects. The mechanism: C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request; the policy: D1.00.02 Headphone plug policy: what the player does after the debounce. | § 3.5; F.010603-12 | RAM 0 · code ≈ 40 B · cycles < 100 per edge · battery 0 | a scratch at the current volume | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010603-1 | Pause at a loud steady tone at level 81 | no tick with the fade / wait rule | T.03.104-W |
| E.010603-2 | PDN_DONE missing | keep PDN_ASP = 0 and the I2S running, set mute, count; cut GPIO2_2 to switch off | T.03.102-W |
| E.010603-3 | SoC reset while the DAC is on | GPIO2_2 and the amplifier enable both fall by pull-downs: order undefined at ns scale: a possible click | — |
| E.010603-4 | Output short / a wrong adapter joining 3.5 mm ground with 4.4 mm L−/R− | shorts inverted outputs; no current measurement; only brown-out handling | — |
| E.010603-5 | Bluetooth path | GPIO2_1 does not protect Bluetooth (the tap is before it) and GPIO1_4 low is no mute on it (REC:T37B); one fix (ramps in the samples) serves both | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010603-1 | Core-B 5 ms fades instead of DAC ramps for pause / seek | pause in 5 ms instead of up to 90 ms; no I2C during music | RAM 0 · code ≈ 100 B (core B) · cycles ≤ 960 multiplies per fade · battery 0 | C7.06.03 Fades in the ring: pause in 5 ms, not up to 90 | WORKING |
| O.010603-2 | Fixed output rate per family with integer upsampling | same-family boundaries gapless; no 15 ms re-clock | RAM: 2-4× ring traffic, shorter ring time [D] · code ≈ 2 KiB [U] · cycles: core-B interpolation · battery: more DMA and core-B energy; not bit-identical | C7.06.02 Rate switching: the sequence and its floor | an open decision (off by default) |
| O.010603-3 | Shorter first-play unmute delay (500 ms → 50-100 ms) | a faster start | RAM 0 · code 0 · cycles 0 · battery 0; thump risk (the DAC needs 12 ms, the amplifier [U]) | C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier | PENDING T.03.120-W |

## 7. Corruption modes

None to stored data. Signal corruption (clicks) is handled above; the safety-relevant corruption (a flipped volume register) is in [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](05-spl-and-hearing.md).

## 8. Protection and security

A program that could write the ring or the analogue-control GPIOs could produce steps up to ≈ 130 dB SPL on sensitive IEMs (§ 3.4) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): the ring's writer is core
B only (trusted), the GPIOs belong to the kernel only; the start cap and volume-after-ring bound the signal ([A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](05-spl-and-hearing.md)). Residual: kernel bugs.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Cause of the 4.5 s USB silence | **T.01.606-B**: scope the amplifier enable and U7's mute during USB insertion | a mute asserted for the ALC5686's boot time | a short dip + ramp (a supply transient) | the pause-on-VBUS rule |
| Pause tick with a 30 ms wait vs the new rule | **T.03.104-W** | a tick with 30 ms, none with the new wait | a tick with both (look at the flush) | R.010603-1's urgency |
| Does PDN_DONE need clocks? (its 176.4 kHz timing part answered (REC:T22 second run): 86.9 ms as at the other rates; stopped clocks: A3.01.04 F.A30104-3) | **T.03.102-W** | within 5 ms with clocks; not within 500 ms without | comes without clocks | the power-down order ([A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md)) |
| First-play unmute delay | **T.03.120-W** | no difference at 500 / 100 / 50 ms | a thump at shorter delays | O.010603-3 |

## 10. Cross-links

- **Up:** [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md) — the delta-sigma DAC's automatic behaviours (soft ramp, auto-mute, PDN sequence); [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](04-headphone-amplifiers-class-h.md) — the output stage and its
  sequencing; [A1.06.06 Analog switches and mute: switch transients, mute FETs, charge injection, break-before-make](06-analog-switches-and-mute.md) — analogue switches and mute lines.
- **Down:** C7.06.01 Ramps: no step without a ramp, no ramp inside music — ramps at stream ends; C7.06.02 Rate switching: the sequence and its floor — rate switching and its 15 ms floor; C7.06.03 Fades in the ring: pause in 5 ms, not up to 90 — fades in the ring; C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier —
  holding the analogue path during switches; C7.06.06 LRCK runs whenever the DAC's port is up — LRCK always on; C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request — headphone plug handling; [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../../board/02-rt6863-amplifier/03-pops-and-sequencing.md) — the amplifier's pops
  and sequencing; [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../../board/00-board/15-analog-audio-chain.md) — the analogue chain.
- **Sideways:** [A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](05-spl-and-hearing.md) — SPL and the hearing dose; R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path — conflict C-2; R1.01.27 C-27 Order of the amplifier enable and the DAC's output stage — conflict C-27.

## 11. Sources

- CS43198 DS1156F2 t3-4, t3-7, §§ 4.1.7, 4.2.1, 5.6.1, 5.7.1, 7.5.1, 7.5.5; WSP6582C datasheet ([S rel], candidate for U7); SRT6863 datasheet ([S rel]);
  standard headphone arithmetic and Fourier results ([S]/[D]); munix@8e4d7b4 drivers/cs43198/cs43198.c; REC:M5, REC:M7a, REC:M7b, REC:T22, REC:T24, REC:T36 (munix test record T36, munix docs/t36.md), REC:T37B (the second build of T37; public record: the munix test record T37, munix docs/t37.md).
