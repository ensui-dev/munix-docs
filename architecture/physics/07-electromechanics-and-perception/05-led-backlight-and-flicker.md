# A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band

> A1.07.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How does a PWM-dimmed LED backlight produce perceived brightness, what limits its frequency and duty, and what does it cost in
energy, flicker and audio noise?
**Answer.** Above the flicker-fusion frequency the eye perceives the time average of the pulses (**Talbot-Plateau law**: luminance ∝ duty ×
peak), and PWM keeps the colour point fixed. The AP30's unidentified LED driver has a **turn-on delay between 3.3 and 6.7 µs** (shorter pulses
give no light) and an **idle shut-off** after a gap somewhere above 260 µs (260 µs still lights, ≥ 311-350 µs does not); so effective brightness is
f·max(0, t_on − t_d), the low end needs a fixed ≥ 6.7 µs pulse with a falling frequency (≥ 3.75 kHz floor), and a pclk change that shortens pulses
can put the light out. IEEE 1789 exempts 100 %-modulated PWM above 1,250 Hz (low risk) and 3,000 Hz (no observable effect). But 60-80 mA pulses at
3.75-15 kHz sit **inside the audio band**: 1 mΩ of shared impedance gives 60 µV (−84 dBV) against a 1-3 µV headphone noise floor. The trade-off
"ultrasonic PWM vs minimum duty" (d_min = 6.7 µs × f: 10 % at 15 kHz, 16.75 % at 25 kHz) is derived per brightness band below.
**Status:** laws [S]; driver limits [M]; coupling [U] (T.03.021-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010705-1 | 4 white LEDs in parallel, 3.0 V typ (3.2 V max), 60 mA typ, 80 mA max (module total); half brightness after 20,000 h at 60 mA. Reference circuit: a low-side MOSFET + 3.3 Ω from 3.3 V. (home: [A3.08.01 Backlight driver: identity and limits](../../board/08-backlight-driver/01-identity-and-limits.md)) | [S rel: ER-TFT020A1-4 module] | ER-TFT020A1-4 module data § 4.4 and wiring sheet |
| F.010705-2 | Our driver is not identified; pulses of 3.3 µs give no light, 6.7 µs do; gaps of 260 µs still light, gaps ≥ ≈ 311-350 µs give none. (home: [A3.08.01 Backlight driver: identity and limits](../../board/08-backlight-driver/01-identity-and-limits.md)) | [M REC:M4 R10, one unit, room temperature] | REC:M4 |
| F.010705-3 | Control pin GPIO2_4 as PWM0 channel 0; GPIO low = off; with stock settings DUTY is the off time; usable range at 15 kHz 10-100 % on-time, off at ≤ 5 %. | [V stock V1.8.3 code] / [M REC:M4 R1/R2, R10] | stock firmware; REC:M4 |
| F.010705-4 | Stock levels: DUTY 85/80/70/60/40/95 % = on-times 15/20/30/40/60/5 %. munix@8e4d7b4: on-time 1000 × (t/1160)³ per mille with t = (33,660 + 820·(p − 1)) / 99 for a level p = 1-100 % (integer arithmetic; t = 10·(L* + 16), the CIE lightness L* running from 18 at 1 % to 100 at 100 %) (25 at 1 %, 264 at 50 %, 1000 at 100 % [D from the code; its comment says 267]); below 10 % on-time the pulse stays 6.7 µs and the frequency falls (f = on‰ × 150 Hz: 15 kHz → 3.75 kHz at the 2.5 % floor); 100 % = GPIO high, PWM clock off. The default level 70 gives 48.4 % on-time; level 50 gives 26.4 %. | [V stock code] + [M] / [V code] | munix@8e4d7b4:boards/ap30/base/include/munix/backlight.h:15-19 |
| F.010705-5 | PWM: period and duty are shadow-buffered (applied at the end of the current period or on disable); clocked by pclk_pwm through a prescaler. **TRM conflict:** § 21.1.1 says "5 built-in channels", the register map gives 4 channels per block (two blocks; five outputs bonded: PWM0 ch0-3 and PWM1 ch0). (home: [A2.12.01 PWM block (PWM0 / PWM1)](../../chip/12-pwm/01-block.md)) | [V], contradictory | RKNanoD TRM V1.0 §§ 21.1.1, 21.3, register map |
| F.010705-6 | Backlight share: 60-80 mA at full; at the default level (48.4 % on) ≈ 29-39 mA; ≈ 1.5-2 mA at 2.5 %; playback ≈ 115 mA. | [D] | § 3.8 |
| F.010705-7 | LED light output ≈ proportional to forward current at moderate currents; efficacy falls slowly at high current (droop) and with junction temperature. | [S] | LED physics texts |
| F.010705-8 | Critical flicker fusion ≈ 60-90 Hz for steady fixation; the phantom array (a saccade trail) can be visible to some viewers above 1-2 kHz. | [S] | vision-science literature |
| F.010705-9 | IEEE 1789-2015: modulation ≤ 0.08·f % for low risk, ≤ 0.0333·f % for no observable effect; exempt above 1,250 Hz and 3,000 Hz respectively for 100 % modulation. | [S] (standard not held; a public summary) | IEEE 1789-2015 via US DOE LightFair 2015 slides |
| F.010705-10 | A good headphone output's noise floor is ≈ 1-3 µV (−110 to −120 dBV). | [S] | typical DAP specifications |
| F.010705-11 | WCAG 2.x SC 2.3.1: no more than three flashes per second above threshold. | [S] | W3C WCAG 2.x |

## 3. Derivation

### 3.1 Talbot-Plateau
Above fusion the eye integrates: perceived luminance ∝ duty × L_peak [S]. PWM at fixed peak current keeps the LED's colour point (analogue dimming
would shift it) [S]. Brightness resolution at 15 kHz: PERIOD = f_pclk/15 kHz counts: 2,400 at pclk 36 MHz (PV-36), 1,667 at 25 MHz → 0.04-0.06 %
steps; perception needs ≈ 100 steps over the range (≈ 1 L* unit JND [S]): the hardware has 16-24× more [D].

### 3.2 The driver's two limits
*Turn-on delay* 3.3 µs < t_d < 6.7 µs [M bounds]: each pulse gives light for ≈ t_on − t_d, so B ∝ f·max(0, t_on − t_d), not f·t_on [D]. At 15 kHz a
10 % pulse (6.7 µs) gives only (6.7 − t_d)/6.7 of the expected light: the low end is darker than the duty says (absorbed by the perceptual curve).
*Idle shut-off* somewhere between 260 µs (still lights) and 311-350 µs (does not): a period whose gap exceeds the shut-off restarts slower than t_d.
With the gap bounded by the 260 µs that is known to light, f_min = 1/(260 µs + 6.7 µs) = **3.75 kHz** for a 6.7 µs pulse: the floor is set by the
measured good gap, with no extra margin claimed beyond it [D]. Both limits are typical of drivers taking PWM on their enable pin [S].

### 3.3 Minimum duty vs frequency
d_min = 6.7 µs × f: 10 % at 15 kHz, 13.4 % at 20 kHz, 16.75 % at 25 kHz, 2.5 % at 3.75 kHz [D]. Ultrasonic PWM costs dimming range.

### 3.4 Flicker
PWM backlights are 100 % modulated, so f ≥ 3 kHz satisfies both IEEE 1789 limits (F.010705-9); the lowest 3.75 kHz is inside [D]. A higher frequency
also helps against the phantom array (F.010705-8).

### 3.5 Audio-band coupling (hi-fi specific)
60-80 mA peaks switched at 3.75-15 kHz through any shared impedance Z between the backlight return and the audio reference give V = I·Z: 60 mA ×
1 mΩ = 60 µV = −84 dBV square wave with odd harmonics, against 1-3 µV noise floors (F.010705-10): milliohms of shared ground or limited PSRR could
put an audible tone at f_PWM (15 kHz audible to young listeners; 3.75 kHz to everyone) [D]. Whether it happens is layout-dependent [U]. This is a
music-player constraint, not a phone's.

### 3.6 The trade-off by brightness band
The two wishes (ultrasonic PWM; a pulse ≥ 6.7 µs) conflict at low brightness: at 20-25 kHz the minimum duty is 13-17 %. Derivation [D]: the coupled
voltage scales with the pulse current × the duty-dependent harmonic content, and at low levels the average current is small (≈ 2 mA at 2.5 %); so
**ultrasonic PWM (≥ 25 kHz) in the upper band (d ≥ 16.75 %)** where currents are large, and the **fixed-pulse, falling-frequency scheme only in the
lowest band**, where the current (and thus the coupled tone) is smallest; if T.03.021-W shows no spur at 15 kHz, the single-band scheme stays. The band
edge and the audible residual are C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band's to set.

### 3.7 Efficiency and supply headroom
Four parallel LEDs at 3.0-3.2 V need a supply above V_f + driver headroom. From the battery: at 3.45 V only 0.25 V remains → maximum brightness falls
near empty (consistent with the observed dependence of the low end on battery and cable) [D + M]. A linear sink from 3.3 V: efficiency V_f/V_s =
3.0/3.3 = 91 %; from the cell: 3.0/(3.45-4.2) = 71-87 % [D]. Which applies is [U] (T.01.716-B).

### 3.8 Energy
I_bl ≈ I_peak × duty_effective: at 60-80 mA peak, level 50 (26.4 % on) ≈ 16-21 mA; the default level 70 (48.4 % on) ≈ **29-39 mA**; one minute of
screen-on at the default ≈ **0.48-0.65 mAh** of 1,200 mAh; one hour ≈ 29-39 mAh; screen always on during playback ≈ **20-25 %** of the energy
(29-39 / (115 + 29-39)) [D]. Screen time and brightness are the largest user-visible energy decisions (D6.00.05 Screen time and brightness: the largest energy choices the user sees).

### 3.9 pclk dependence
PERIOD and DUTY count pclk_pwm cycles: an unreprogrammed pclk change scales the frequency and the fixed short pulse. A pclk halving doubles the pulses
(brighter; the floor drops to 1.9 kHz: below the flicker margin and past the shut-off gap); a pclk doubling halves the 6.7 µs pulse to 3.35 µs: **the
light goes out** [D]. Under PV-36 pclk is fixed at 36 MHz across all core-A steps, so the PWM needs reprogramming only when pclk itself changes
(the way back to 200 MHz / pclk 25 MHz) [D].

### 3.10 Photosensitive safety
The 2.0" screen at 30 cm subtends ≈ 9.7° diagonal (2·atan(25.4/300)), close to the 10° field in the guideline's area threshold, so the whole screen
counts as a large flash [D]. Limiting large transitions to ≤ 3 per second makes the backlight safe at no cost (F.010705-11).

### 3.11 Write order and the mixed period
Period and duty are shadowed separately (F.010705-5): if a new period and a new duty are written in two stores and a period boundary falls between
them, one period runs with the new period and the old duty (or the reverse). That period is a valid pulse train, not a runt, but its on-time is
neither level's [D]; ordering the writes (duty first when the pulse shrinks, period first when it grows) keeps the mixed period's on-time between the
two levels (C-24).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010705-1 | The driver gives no light for pulses < 3.3-6.7 µs or after gaps > 260-350 µs: every pulse must be ≥ 6.7 µs and every gap ≤ 260 µs at every brightness (so f ≥ 3.75 kHz at the 6.7 µs floor), and brightness maps to the effective on-time f·(t_on − t_d). The curve: C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay (C-18). | § 3.2; F.010705-2 | RAM 0 · code ≈ 40 B (curve) [D] · cycles ≈ 30 per level change · battery 0 | dark or flickering low end | WORKING (C-18) |
| R.010705-2 | PERIOD and DUTY count pclk: every pclk change must reprogram them in µs, not counts, or the pulse shrinks below 6.7 µs (light out) or the frequency falls below the floor. Who is told of a clock change: C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores; the driver: C1.01.11 PWM for the backlight. | § 3.9 | RAM 0 · code ≈ 30 B · cycles ≈ 2 APB writes (≈ 4 pclk) per pclk change · battery 0 | light out or visible flicker | SETTLED (forced by F.010705-2, F.010705-5) |
| R.010705-3 | Only the shadowed path changes a level without a runt; disabling and re-enabling the block to change a level does not. A mixed period between two separately shadowed writes is possible and must be ordered (§ 3.11, C-24). The driver: C1.01.11 PWM for the backlight. | F.010705-5; § 3.11 | RAM 0 · code ≈ 10 B · cycles 0 · battery 0 | runt pulses; a period at neither level | SETTLED (forced by F.010705-5) |
| R.010705-4 | 60-80 mA switched at 3.75-15 kHz can couple an audible tone through milliohms: the PWM frequency must be chosen against the audio noise floor (ultrasonic where d_min allows, the fixed-pulse low frequency only in the lowest band, or one band if no spur is measured). The bands: C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band. | § 3.5-3.6 | RAM 0 · code ≈ 30 B · cycles 0 · battery 0; dimming range lost above 16.75 % | an audible tone at f_PWM | WORKING (T.03.021-W) |
| R.010705-5 | The whole screen is a large flash at viewing distance: large (≥ 50 % of range) brightness transitions above three per second are a photosensitive risk whatever asks for them. The limiter: C8.02.04 Kernel-owned backlight policy: programs cannot override it. | § 3.10 | RAM 4 B · code ≈ 40 B · cycles < 20 per change · battery 0 | photosensitive seizure risk | WORKING |
| R.010705-6 | GRAM is random until the first frame and a backlight left on in a hang drains the cell: the light must go on last and off first, and its timeouts and maximum cannot be left to programs. Policy: D6.00.05 Screen time and brightness: the largest energy choices the user sees; the limiter: C8.02.04 Kernel-owned backlight policy: programs cannot override it. | § 3.8; [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](04-lcd-physics.md) | RAM 0 · code ≈ 20 B · cycles 0 · battery: 29-39 mA per minute not left on | garbage shown at boot; battery drain | WORKING |
| R.010705-7 | Near the cut-off the LEDs' headroom vanishes (0.25 V at 3.45 V) and their peak current deepens the sag: full brightness on a low cell costs the margins of [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md). The cap chosen: C4.04.04 Current peaks on a low or cold cell. | § 3.7 | RAM 0 · code ≈ 20 B · cycles 0 · battery: ≈ 15-20 mA less at a 50 % cap | deeper sag, earlier brown-out | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010705-1 | Boot | GPIO2_4 low until the first frame is in GRAM (the loader leaves it low) | — |
| E.010705-2 | USB plugged or unplugged changes the LED supply | a brightness step; nothing unless objectionable | T.01.716-B |
| E.010705-3 | Very low levels in the cold (t_d may grow) | the floor may go dark: margin or raise the floor below 0 °C [U] | — |
| E.010705-4 | Frequency and duty changed together near the low end | both are shadowed, but as two stores a period boundary can fall between them: one mixed period (a valid pulse train at neither level); order the writes so its on-time lies between the levels (C-24) | T.09.015-W |
| E.010705-5 | Screen-off during a fade | off wins | — |
| E.010705-6 | Fault during PWM set-up | the reset path forces GPIO low; a panic screen uses plain GPIO high | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010705-1 | Shorter screen-on / dim before off | ≈ 29-39 mA × seconds saved at the default level | RAM 0 · code 0 · cycles 0 · battery gain only; user-visible | D6.00.05 Screen time and brightness: the largest energy choices the user sees | WORKING |
| O.010705-2 | Perceptual brightness curve | the same perceived level at a lower current than stock's linear levels | RAM 0 · code ≈ 40 B · cycles ≈ 30 per change · battery gain [U] | C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay (munix@8e4d7b4 has it) | WORKING |
| O.010705-3 | 100 % = GPIO high with the PWM clock gated; PWM block gated when off | clock-tree power, a few µA [U] | RAM 0 · code ≈ 20 B · cycles: re-init on wake (4 stores) · battery −µA | C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band (munix@8e4d7b4 has the first half) | WORKING |
| O.010705-4 | Ultrasonic PWM in the upper band | removes the audio-band risk | RAM 0 · code ≈ 30 B · cycles 0 · battery 0; d_min 16.75 % at 25 kHz | C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band | PENDING T.03.021-W |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010705-1 | brightness | a stray DUTY/PERIOD write (no MPU) | shadow compare each policy tick (one APB read ≈ 2 pclk) | rewrite | one owner |
| C.010705-2 | the backlight pin's function | a stray GRF write | GRF shadow compare | rewrite | R.010408-4 ([A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md)) |
| C.010705-3 | battery | backlight on during a hang | watchdog / the 8 s reset | the reset path turns it off first | — |
| C.010705-4 | LED brightness (wear) | long hours at high current: half after ≈ 20,000 h at 60 mA [S rel] | none | irrelevant (13.7 years at 4 h/day) | — |

## 8. Protection and security

Photosensitive harm (R.010705-5) and battery drain (R.010705-6) are the reachable harms; the backlight service enforces both. The same
three-flashes limit on full-screen content alternation is possible in the display service for untrusted (VM) apps by comparing the mean luminance
of successive flushes (cost: one sum per rectangle; usefulness [U]). A panic screen uses a plain GPIO write, with the fewest dependencies.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does backlight PWM reach the headphone output? | **T.03.021-W**: headphone out into a quiet line input, volume 50, digital silence, screen white; FFT at brightness 100/60/20/floor, PWM 15 kHz, 3.75 kHz, 25 kHz | no spur above the floor | a spur: R.010705-4 bands become necessary | the band scheme |
| LED supply source | **T.01.716-B**: maximum brightness by light meter at 4.1 V vs 3.5 V | unchanged (a regulated rail) | lower at 3.5 V (from the cell) | § 3.7; R.010705-7 |
| Driver t_d and shut-off | **T.09.015-W**: scope GPIO2_4 and the LED current with single 2-10 µs pulses and 100-500 µs gaps | t_d 4-6 µs, shut-off 300-350 µs | other numbers: retune R.010705-1 | the limits (C-18) |
| Real PWM frequency at each clock level | **T.09.014-W** | as programmed ± 1 % | off by the APB ratio | R.010705-2 compliance |
| Backlight current per level | **T.01.719-B** | level 100 costs 60-80 mA more than level 1 | < 30 mA | the energy figures |

## 10. Cross-links

- **Up:** [A3.08.01 Backlight driver: identity and limits](../../board/08-backlight-driver/01-identity-and-limits.md) — the LEDs and the driver's measured limits; [A2.12.01 PWM block (PWM0 / PWM1)](../../chip/12-pwm/01-block.md) — the PWM block, shadow registers and its TRM conflict;
  [A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](06-perception.md) — perception: what brightness steps the eye resolves.
- **Down:** C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay — the perceptual curve and the pulse floor; C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band — frequency bands against the audio floor; C8.02.04 Kernel-owned backlight policy: programs cannot override it — the
  limiter (flashes, maximum, timeouts); C1.01.11 PWM for the backlight — the PWM driver contract; D6.00.05 Screen time and brightness: the largest energy choices the user sees — screen time and brightness policy.
- **Sideways:** [A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../05-esd-latchup-emc/03-emc-and-coexistence.md) — EMC and coexistence in the audio and radio bands; [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](04-lcd-physics.md) — the panel the light sits behind; [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md) —
  the supply headroom near the cut-off.

## 11. Sources

- RKNanoD TRM V1.0 §§ 21.1.1, 21.3 and the PWM register map; IEEE 1789-2015 (via US DOE LightFair 2015 slides); W3C WCAG 2.x SC 2.3.1; LED and
  vision-science texts ([S]); ER-TFT020A1-4 module data § 4.4 ([S rel]); munix@8e4d7b4 boards/ap30/base/include/munix/backlight.h; REC:M4.
