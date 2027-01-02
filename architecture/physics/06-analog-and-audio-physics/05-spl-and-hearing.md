# A1.06.05 SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity

> A1.06.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How loud can the AP30 make a headphone, how fast does that exhaust a safe daily dose, and what does that force on the volume path?
**Answer.** SPL = S + 20·log10(V/1 V) for a headphone of voltage sensitivity S (dB SPL/Vrms; in-ears ≈ 105-125), or S_mW + 10·log10(V²/(R·1 mW)). The DAC's
high-gain full scale is 2 Vrms; what reaches the jack depends on the amplifier's gain [U]: the vendor's own figures are 1.40 Vrms single-ended and 2.09 Vrms
balanced at 32 Ω. That is **108-131 dB SPL** on typical in-ears. With the NIOSH criterion (85 dB(A) for 8 h, 3 dB exchange), T = 8 h / 2^((L − 85)/3): at
118-121 dB a day's dose is spent in **6-14 s**; at the start cap (level 81 = −20 dB) a sine gives 101 dB at S = 115 (≈ 12 min) but a full-scale square wave,
3 dB louder for the same peak, gives 104 dB (≈ 6 min; ≈ 35 s at S = 125). One I2C write can make the jump and one flipped bit in a volume write adds up to
32 or 64 dB. So volume is a safety quantity: one writer, clamps in the writer, volume after the ring, a start cap, read-back before unmute or raise.
**Status:** law [S]; level figures [D] with the amplifier gain [U]; the cap value SETTLED by the owner's decision (81) with the crest-factor question open.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010605-1 | CS43198 full scale: 1.73 Vrms at OUT_FS = 11; 2.0 Vrms with +1dB_EN ("high" gain, 0x080000 = 0x31); stock's "low gain" 0x10 is a reserved code (the documented low option is 1.41 Vrms). (home: [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)) | [V] / [V stock V1.8.3 code] | CS43198 DS1156F2 § 7.5.1; stock firmware |
| F.010605-2 | The RT6863 stage's gain is unknown (external resistors, not traced); whether it current-limits is unknown; no analogue limiter is seen on the board. So "jack voltage = DAC full scale" assumes a gain of 1. (home: [A3.02.01 RT6863: identity, outputs and the level it can deliver](../../board/02-rt6863-amplifier/01-identity-and-outputs.md)) | [U] | board photographs; [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](04-headphone-amplifiers-class-h.md) |
| F.010605-3 | In-ear monitors: ≈ 105-125 dB SPL/Vrms (varies widely); sensitive IEMs ≈ 110 dB SPL/mW into 16 Ω are common. | [S] | headphone manufacturers' data |
| F.010605-4 | NIOSH criterion: 85 dB(A) for 8 h, 3 dB exchange rate. | [S] | NIOSH, *Occupational Noise Exposure* (1998) |
| F.010605-5 | Regulations for personal music players set output limits around 100 dB(A) (EN 50332 / EN IEC 62368-1 family; not read for this part). | [S] | EN 50332 family (cited, not read) |
| F.010605-6 | DAC volume: PCM_VOLUME_A/B in 0.5 dB steps, 0 … −127 dB, 0xFF mute; reset 0x78 (−60 dB). | [V] | CS43198 DS1156F2 §§ 4.2.1, 7.5.3-7.5.4 |
| F.010605-7 | The volume level 0..100 maps to −80 … −1 dB: 1 dB per level up to 41 (−40 dB), 0.5 dB per level from 41 to 81 (**level 81 = −20 dB**), 1 dB per level above 81; one wheel detent = one level (two on a fast turn below 81). (home: C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back) | [V code] | munix@8e4d7b4:sdk/include/munix/svc_player.h:53-64; services/player/include/munix/player_vol.h |
| F.010605-8 | The start-level decisions: every start at most level 81; after a crash the player waits for Play (definitions and values: D1.00.01 Start cap and wait for Play: the values, and what counts as a start). | [S] (a product decision, not a hardware fact) | the owner's decision (2026-12-31) |
| F.010605-9 | Stock's DAC initialisation writes 0 dB at step 10 and the listener's volume later. | [V stock V1.8.3 code] | stock firmware |
| F.010605-10 | No MPU on either core: any bug or hostile native code can write the PCM ring or reach the DAC's I2C. (home: [A2.28.01 What the chip lacks for security](../../chip/28-absent-security-hardware/01-what-the-chip-lacks.md)) | [M REC:T0, REC:M3] | REC:T0; REC:M3 |
| F.010605-11 | Vendor output: 61 mW per channel single-ended (1.40 Vrms at 32 Ω), 137 mW per channel balanced at 32 Ω (2.09 Vrms). | [V vendor specification] / [D] | vendor product specification; [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](04-headphone-amplifiers-class-h.md) § 3.6 |
| F.A10605-12 | A 0 dBFS square wave has RMS = peak: +3.01 dB over a 0 dBFS sine (≈ +2.9 dB band-limited). | [D] | Fourier series of a square wave |

## 3. Derivation

### 3.1 Volts to SPL
SPL = S_V + 20·log10(V) with S_V in dB SPL/Vrms; equivalently SPL = S_mW + 10·log10(V²/(R·1 mW)) [S, standard]. *Examples:* 2 V into a 110 dB/mW 16 Ω IEM:
P = 4/16 = 250 mW → 110 + 24 = **134 dB SPL** if the amplifier can deliver it [D]; balanced 137 mW into a 100 dB/mW 32 Ω: 100 + 21.4 ≈ **121 dB SPL** [D].
Even a tenth of that power is far above safe listening.

### 3.2 Time to a daily dose
T(L) = 8 h / 2^((L − 85)/3) [S, NIOSH]. Levels at the jack for S = 105 / 115 / 125 dB SPL/V; DAC at high gain (2 Vrms full scale) [D]:

| Output | V at the jack | SPL at S = 105 / 115 / 125 | Time to dose, S = 115 | S = 125 |
|---|---|---|---|---|
| DAC full scale, amplifier gain 1 [U] | 2.0 | 111 / 121 / 131 | ≈ 7 s | ≈ 0.7 s |
| Vendor single-ended maximum | 1.40 | 108 / 118 / 128 | ≈ 14 s | ≈ 1.4 s |
| Vendor balanced maximum | 2.09 | 111 / 121 / 131 | ≈ 6 s | ≈ 0.6 s |
| Start cap, level 81 (−20 dB), 0 dBFS sine | 0.20 | 91 / 101 / 111 | ≈ 12 min | ≈ 71 s |
| Start cap, level 81, 0 dBFS square wave (crest factor 1) | 0.283 | 94 / 104 / 114 | **≈ 6 min** | **≈ 35 s** |
| −40 dB, sine | 0.02 | 71 / 81 / 91 | no limit | ≈ 2 h |

So "at −40 dB, no limit" holds only up to S ≈ 119 dB/V; inside the in-ear range it does not. The start cap lands near the ≈ 100 dB(A) regulatory level for a
sine with typical in-ears, about 3 dB above it for a hostile square wave; energy placed at 2-4 kHz adds A-weighting and ear-canal gain on top [D]. A digital
limiter after the ring cannot fix this, because the ring's contents are untrusted (§ 3.4): the cap itself must be stated against crest factor 1 and true peak
(the choice of value: D1.00.01 Start cap and wait for Play: the values, and what counts as a start).

### 3.3 Bit flips in a volume write
Volume code steps are 0.5 dB, so flipping bit 6 of a code changes the level by up to 64 × 0.5 = **32 dB**, bit 7 by **64 dB**; 0x78 → 0x00 is +60 dB [D]. I2C has no
error detection ([A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](../04-buses-and-signals/04-open-drain-and-i2c.md)), so a corrupted write is silent without read-back.

### 3.4 Why volume must act after the ring
With volume in the DAC, the worst signal that can reach the ear at any instant is digital full scale **at the listener's current setting**; with software volume on
core B, a stray ring write (no MPU, F.010605-10) could be full scale at 0 dB, up to ≈ 134 dB SPL [D]. Also latency (I2C + soft ramp, independent of the ring
depth, [A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](../07-electromechanics-and-perception/06-perception.md) § 3.4) and resolution (the DAC attenuates in its 32-bit datapath; software attenuation of a 24-bit word discards low bits: −40 dB costs
6.6 bits unless the ring carries 32 bits).

### 3.5 Rate limiting, in dB
A valid large jump is still a pressure step; the DAC's soft ramp (≈ 1 dB/ms) shapes the step, and a bound of ≤ 6 dB per 100 ms bounds the rate. A clamp counted
in wheel detents does not: a detent is 1 dB below level 41, 0.5 dB from 41 to 81 and 1 dB above 81, and a fast turn counts two levels up to 81, so a fast
detent is 2 dB below level 41 and 1 dB from 41 to 81 (F.010605-7). 10 detents are then 5 dB in the 0.5 dB region counted slow, 10 dB there or above level 81
on a fast turn, and **20 dB below level 41 on a fast turn**; the 6 dB per 100 ms bound is only 3 fast detents below level 41 [D]. So the clamp must be
expressed in dB per 100 ms ([A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](../07-electromechanics-and-perception/02-quadrature-encoders.md) § 3.8) [D].

### 3.6 The unprotected paths
The 4.4 mm jack has no detect ([A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md)): an insertion during playback cannot trigger a mute; only the start cap and the current level protect [M + D].
Attacker class K3 (native code writing I2C1 directly) bypasses every software limit (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); no analogue limiter exists [U] (F.010605-2): this residual is why the
boundary for native code matters most for this asset (C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010605-1 | A stray ring write can reach the ear at full scale if volume acts before the ring: volume, mute and pause must act after the ring, in the DAC, through one writer (the kernel's DAC driver); programs and core B have no path to the DAC. The mechanism: C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back. | § 3.4 | RAM 0 · code 0 (where volume acts) · cycles one I2C write per change (≈ 75-100 µs) · battery 0 | full scale at 0 dB from one stray ring write (≈ 134 dB SPL) | SETTLED (forced by F.010605-10, § 3.4) |
| R.010605-2 | A limit enforced by callers is bypassed by one caller bug: every volume write must be clamped to min(user limit, current cap) inside the driver. The driver: C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences; the limit mechanism: C7.09.02 Start limit mechanism: the start clamp and the crash flag. | § 3.2 | RAM 2 B · code ≈ 20 B · cycles < 10 per write · battery 0 | a caller bug bypasses the cap | WORKING |
| R.010605-3 | A start at full scale spends a day's dose in seconds (§ 3.2): every start must be muted and capped, and a crash or watchdog reset must not restore a loud level without a deliberate act. The values (cap 81, wait for Play) and the definition of "start": D1.00.01 Start cap and wait for Play: the values, and what counts as a start; the mechanism: C7.09.02 Start limit mechanism: the start clamp and the crash flag. | § 3.2 | RAM 2 B · code ≈ 30 B · cycles 0 · battery 0 | a day's dose in seconds at start | SETTLED (decided by the owner 2026-12-31: cap 81, wait for Play; open for the crest factor) |
| R.010605-4 | A DAC reset returns −60 dB, but an init that writes 0 dB on the way (stock) makes a transient at full scale: the target volume must be written before the HP stage powers up, 0 dB never as an intermediate step, and after any DAC reset or re-power the full init must run muted until the volume is verified. Register home: [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md). | § 3.3; F.010605-9 | RAM 0 · code ≈ 20 B · cycles one read-back (≈ 0.15 ms) · battery 0 | a 0 dB transient at init | WORKING |
| R.010605-5 | I2C has no error detection and one flipped bit adds 32-64 dB: the safety registers (volume, OUT_FS, HV_EN, power-down) need write + read-back compare before every unmute or raise, with mute and rewrite on a mismatch; not periodically during music (C-16: at level changes, before unmute and in silence). The scrubbing: C10.05.03 Configuration scrubbing. | § 3.3 | RAM ≈ 8 B · code ≈ 60 B · cycles ≈ 0.15 ms of I2C per register per event · battery 0 | a flipped bit = +32 / +64 dB | WORKING (C-16) |
| R.010605-6 | Steps of 0.5-2 dB per detent (two levels on fast turns below level 81, so 2 dB below level 41) make a detent clamp an unreliable dB bound: the upward rate must be limited in dB (soft ramp, ≤ 6 dB per 100 ms) at the single choke point. The limiter: C8.05.05 Volume safety at the wheel: three independent bounds between a fault and the ear, C7.09.02 Start limit mechanism: the start clamp and the crash flag; re-cap on a plug: an open decision, D1.00.02 Headphone plug policy: what the player does after the debounce. | § 3.5 | RAM 4 B · code ≈ 40 B · cycles < 20 per change · battery 0 | pressure steps | WORKING |
| R.010605-7 | A crash can leave garbage playing at the current level: the fault path's first store must silence the wired output; which line does that is C-2 (working position GPIO1_4 low, which is no mute on the Bluetooth path, REC:T37B). The fault path: C10.01.01 Brown-out; entry at start-up: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md). | § 3.6 | RAM 0 · code ≈ 8 B (one GPIO store) · cycles ≈ 5 · battery 0 | loud garbage during a crash | OPEN C-2 |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010605-1 | 4.4 mm plug inserted during loud playback | no detect: only the current level and the cap protect | — |
| E.010605-2 | 3.5 mm plug inserted during playback | mute within 10 ms; re-cap: an open decision | — |
| E.010605-3 | DAC reset / brown-out mid-play | failure direction = silence (reset volume −60 dB); re-init muted at ≤ the cap | — |
| E.010605-4 | Corrupted wheel counter | ≤ 6 dB per 100 ms accepted | — |
| E.010605-5 | Inter-sample overs with EQ boost | a pre-gain of −(max boost) or a limiter; DAC_OVFL counted only on events or while muted | — |
| E.A10605-6 | A hostile file of full-scale square waves (or noise) at the cap | ≈ 3 dB above the sine figure: 104 dB at S = 115, a day's dose in ≈ 6 min | T.A1.004-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010605-1 | Optional −3 dB "digital headroom" pre-gain on core B | avoids DAC interpolator clipping of true-peak overs | RAM 0 · code ≈ 30 B · cycles ≈ 6 per sample · battery ≈ 0 | C7.10.03 EQ structure: direct form I, Q3.28 coefficients, rounding | WORKING |
| O.010605-2 | Optional dose tracking (integrate level × time against the NIOSH curve) | a warning before a daily dose | RAM ≈ 8 B · code ≈ 100 B · cycles one multiply per volume change · battery 0; headphone sensitivity unknown (an estimate) | D1.00.01 Start cap and wait for Play: the values, and what counts as a start | an open decision |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010605-1 | the listener's hearing (lasting harm) | a volume register flipped or written too high; hostile native code | read-back at level changes, before unmute and in silence (detection, bounded by those events) | mute; rewrite | R.010605-1..6; the native-code boundary (C5.00.01 What the silicon enforces) |
| C.010605-2 | volume state | counter corruption (no MPU) | plausibility | clamp | R.010605-6 |

## 8. Protection and security

Reach: any native code (attacker class K3) can write I2C1 and set 0 dB + high gain: full output (121 dB on a 100 dB/mW 32 Ω through the balanced output)
(**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).
Defence: only checked trusted code runs natively; apps from storage run checked or in the VM with no I2C path; the DAC driver is the single writer; all else is
detection (read-back at the events above). Residual: K3; no analogue limiter. Cost: a few bytes and one read-back per write (≈ 0.15 ms at 400 kHz). How this
residual is worded to owners: C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does the RT6863 path current-limit into 16 Ω? (the real maximum SPL) | **T.01.611-B**: AC voltage into a 16 Ω dummy load at full scale, high gain | limited below 2 Vrms | 2 Vrms delivered | the top rows of § 3.2 for 16 Ω IEMs |
| Level of a square wave at the cap | **T.A1.004-W** (new): a 0 dBFS square-wave file played at level 81, gain 0x31, AC volts into a 32 Ω and a 16 Ω dummy load (device test) | ≈ 0.28 Vrms (≈ +3 dB over the sine) | ≥ 0.4 Vrms (amplifier gain > 1) or ≤ 0.2 V (limiting) | the cap's SPL against crest factor 1 |
| Stock's 0x10 level | **T.01.605-B** (shared with [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](02-delta-sigma-dacs.md)) | −3 dB | — | the gain table |

## 10. Cross-links

- **Up:** [A1.06.04 Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](04-headphone-amplifiers-class-h.md) — the output stage, its levels and the unknown amplifier gain; [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](03-steps-clicks-pops.md) — steps at the ear (the same arithmetic); [A1.07.02 Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](../07-electromechanics-and-perception/02-quadrature-encoders.md) — the
  wheel's dB per detent.
- **Down:** C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — the volume path after the ring; C7.09.02 Start limit mechanism: the start clamp and the crash flag — the start-limit mechanism; C8.05.05 Volume safety at the wheel: three independent bounds between a fault and the ear — the dB rate clamp; C10.05.03 Configuration scrubbing — read-back at
  the events of C-16; D1.00.01 Start cap and wait for Play: the values, and what counts as a start — the start cap 81 and wait for Play; D1.00.02 Headphone plug policy: what the player does after the debounce — the headphone-plug policy; C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit — hearing harm and its
  defences.
- **Sideways:** [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) — the DAC's volume and gain registers; R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path — conflict C-2; R1.01.16 C-16 DAC registers read during music, or not — conflict C-16.

## 11. Sources

- NIOSH, *Criteria for a Recommended Standard: Occupational Noise Exposure* (85 dB(A), 3 dB exchange, [S]); EN 50332 / EN IEC 62368-1 (cited, not read, [S]);
  CS43198 DS1156F2 §§ 4.2.1, 7.5.1, 7.5.3-7.5.4; ITU-R BS.1770 (true peak, [S]); the vendor's product specification; munix@8e4d7b4 sdk/include/munix/svc_player.h,
  services/player/include/munix/player_vol.h; REC:M3, REC:T0, REC:T37B.
