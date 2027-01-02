# A2.12.02 PWM0 channel 0: the backlight channel

> A2.12.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which PWM channel and pad drive the AP30's backlight, how the stock firmware and today's MUNIX program it, and what the SoC side of
the backlight forces on any software. **PWM0 ch0 on GPIO2_A4 (pad pwm0, ball A3)**, continuous mode, frequency = pclk / PERIOD. The
counter runs on pclk (A2.12.01 D2), so a pclk change rescales every pulse: the channel must be recomputed on every pclk change, or
pclk held constant (25 MHz today; 36 MHz at the PV-36 point). The LED driver lights a 6.7 µs pulse and not a 3.3 µs one, which makes
the absolute pulse width, not the duty, the quantity to keep (the limit itself is the LED driver's, A3.08.01). The stock driver's
control word sets the inactive level **low**, so a disabled channel turns the backlight **off**, not full on.
Brightness changes write PERIOD/DUTY on the running channel in a safe order; the pad is a GPIO at the off level whenever the block
is set up or torn down. The channel can strobe the whole screen, so it is a physical-harm surface (C11.05.05 Photosensitive harm: backlight or screen flashing at 3-30 Hz; flash limits) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; flash safety needs one owner and a rate limit. Status: facts SETTLED
(TRM, stock image, today's code); the pulse limits WORKING until the LED-driver bench test.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021202-1 | The backlight is driven by PWM0 ch0 on GPIO2_4 = GPIO2_A4 (pad pwm0, ball A3); the LED driver is lit while the pin is high (GPIO low = off) | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8 (start routine muxes GPIO2_4); MUNIX@8e4d7b4 boards/ap30/base/board.c, boards/ap30/board.toml |
| F.021202-2 | The pad's default after reset is pull-down (backlight off when the pad floats) | [V] | RK-DS-1.8 pin table, ball A3 "down" |
| F.021202-3 | Stock's PWM start routine: for ch < 4 it ungates CRU id 0x90, pulses the **block** reset 0x17 for 1 ms and marks the channel running (else ungate 0x91, pulse 0x18); then sets CTRL bit 0, **always** muxes GPIO2_4 to pwm0 and sets bit 4 of GPIO2's direction register by read-modify-write | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021202-4 | Stock's duty routine (ch ≥ 4 → PWM1, ch − 4): pct 0 or 100 clears the enable bit and returns; 1-99: the period in counts from the APB clock and the frequency, DUTY = pct % of it, then CNT, PERIOD and CTRL written. Its CTRL word decoded against the TRM field table: enable, continuous, **duty_pol 0** (negative), **inactive_pol 0** (low), clk_sel 0, **prescale 0**, scale 1 (unused because clk_sel = 0), left aligned | [V stock V1.7.8] + [V RK-TRM-1.0 ch21.4.2 decode] | STOCK-V1.7.8; RK-TRM-1.0 ch21.4.2 |
| F.021202-5 | Stock's stop routine clears the enable bit; if no other channel of PWM0 runs it gates 0x90; it muxes the channel's pad back to GPIO, output, **low** | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021202-6 | Stock's brightness routine calls the duty routine with channel 0, a table value and 15,000 Hz; the table is 85 80 70 60 40 95 (% **off**-time); backlight on / off = start + duty / stop | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021202-7 | Stock's on-times are therefore 15/20/30/40/60/5 %: with duty_pol 0 the duty phase is low, so DUTY is the off time | [D from F.021202-4, F.021202-6] agreeing with [D from REC:M4] | STOCK-V1.7.8; REC:M4 |
| F.021202-8 | With stock's inactive_pol 0 and the LED lit while the pin is high (F.021202-1), a disabled but still-muxed channel drives the pin low: stock's pct 0 or 100 (and any disable) turns the backlight **off** | [D § 3 D4 from F.021202-4, F.021202-1] | — |
| F.021202-9 | Stock computes the period once from the APB clock of that moment; after an APB change the frequency follows the new APB clock (duty ratio unchanged) | [V stock V1.7.8] + [D] | STOCK-V1.7.8 |
| F.021202-22 | Stock's interface levels 1-5 select table entries 0-4 (off-time 85/80/70/60/40 % = on 15/20/30/40/60 %); the default is level 4 (stored as entry 3: 40 % on); the sixth entry (95 % off = 5 % on) is not reached from the brightness setting. The LED current per level is not measured | [V stock V1.7.8 (code)] / [U] (current) | STOCK-V1.7.8 |
| F.021202-10 | Today's PWM start call refuses block > 1, ch > 3, f = 0, f > pclk/2 or permille > 1000; for block 0 it ungates the clock and releases the reset (no pulse); PERIOD = pclk/f, DUTY = PERIOD·permille/1000. **If the channel already runs with the same CTRL value** it writes only DUTY and PERIOD, in the order that keeps DUTY ≤ PERIOD (shrinking: DUTY first; growing: PERIOD first). Otherwise CTRL = 0, CNT = 0 (read-only, ignored), PERIOD, DUTY, then CTRL = enable \| continuous \| polarity bits | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/pwm/pwm.c |
| F.021202-11 | Today's duty-only call writes DUTY alone (shadowed, glitch-free) and is not used by the board code; the stop call writes CTRL = 0 (output → inactive level 0 = low); neither gates pclk_pwm0 | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/pwm/pwm.c |
| F.021202-12 | Today's board code: every brightness change calls the start call with the current pclk, then muxes GPIO2_A4 to pwm0 ("after the start"); 0 % and 100 % drive the pin as a GPIO (low / high), mux it back to GPIO **before** stopping the channel; pclk_pwm0 stays ungated | [V munix@8e4d7b4] | MUNIX@8e4d7b4 boards/ap30/base/board.c |
| F.021202-13 | Today's brightness curve: on-time = 1000·(t/1160)³ per mille with t = (33,660 + 820·(p − 1)) / 99 for a level p = 1-100 % (integer; CIE-lightness-shaped; 25 ‰ at 1 %, 264 at 50 %, 1000 at 100 %); 15 kHz, and below 10 % on-time the frequency is on·150 Hz so the pulse stays 6.7 µs while the frequency falls, down to 3.75 kHz at the 2.5 % floor | [V munix@8e4d7b4] | MUNIX@8e4d7b4 boards/ap30/base/include/munix/backlight.h |
| F.021202-14 | On the device, with stock's polarity and a nominal 15 kHz (frequency computed from the assumed pclk of the run): visible from 10 % to 99 % on-time, off at 5 % and below; a 6.7 µs pulse lights the LEDs and a 3.3 µs pulse does not. Gaps longer than ~315-350 µs give no light | [D from REC:M4 at nominal 15 kHz] for the pulses; [S LED-driver notes] + [D] for the gap limit | REC:M4; A3.08.01 |
| F.021202-15 | The minimum pulse and the idle shut-off are properties of the (unidentified) LED driver's enable input, not of the SoC | [D] | A3.08.01 (chip home) |
| F.021202-16 | The 200 MHz set-up of the M4D run used APB ÷ 8 = 25 MHz; the stock firmware uses APB ÷ 4 | [M REC:M4D]; [V stock V1.7.8] | REC:M4D; STOCK-V1.7.8 |
| F.021202-17 | Backlight current by level (60-80 mA full, ~30-40 mA at 49 % on, ~2 mA at 2.5 %) is a fact of the LED string and its driver; its one home is the chip's energy page | [S → A3.08.03] | A3.08.03 |
| F.021202-18 | The PWM block's own power is negligible next to the LEDs' (no figure in the TRM or the datasheet) | [U: no figure] | RK-DS-1.8 (absent); test T.A4.001-B |
| F.021202-19 | WCAG 2.1 SC 2.3.1 limits flashes to "no more than three flashes in any one second" (photosensitive band 3-30 Hz) | [S WCAG21] | WCAG21 SC 2.3.1 |
| F.021202-20 | IEEE 1789-2015: low-risk modulation ≤ 0.08·f %, no-observable-effect ≤ 0.0333·f %, with exemptions above 1,250 Hz and 3,000 Hz for 100 % modulation; PWM backlights are 100 % modulated, so f ≥ 3 kHz meets both | [S IEEE1789 (recalled via secondary slides)] + [D] | IEEE1789 |
| F.021202-21 | 3.75-15 kHz lies inside the 20 Hz-20 kHz audio band; 3.75 kHz is near the ear's most sensitive region | [D]; [S ISO226] | ISO226 |

## 3. Derivation
**D1. Absolute pulse width under a pclk change.** On-time t_on = DUTY_on / pclk (counts ÷ clock) [A2.12.01 D2]. The brightness
curve holds t_on = 6.7 µs at the low end [F.021202-13]. If pclk rises by k with PERIOD/DUTY unchanged, t_on → 6.7/k µs:
- today → PV-36 (pclk 25 → 36, k = 1.44): 4.65 µs, between the lit 6.7 µs and the dark 3.3 µs [F.021202-14]: **[U] whether it lights**;
- 25 → 50 MHz (k = 2): 3.35 µs, **dark** [D].
If pclk falls, every pulse and gap grows by 1/k and the frequency falls by k:
- PV-36 → the 200 MHz way back (pclk 36 → 25, k = 0.69): 3.75 kHz → 2.6 kHz, below the IEEE 1789 3 kHz margin [F.021202-20], and the
  gap grows from 260 µs to 375 µs, beyond the ~315-350 µs idle shut-off [F.021202-14]: **dark at the lowest levels** [D];
- 25 → 12.5 MHz: 3.75 kHz → 1.9 kHz, gap 520 µs: dark [D].
The stock firmware (linear duty, 15-60 % on) keeps brightness after any change because the ratio is kept; only its frequency moves
[F.021202-9]. Hence R.021202-3. Breaks if the LED driver's limits differ from the record's (T.09.015-W, Q.021202-4).

**D2. Update without disable.** Disabling and re-enabling (CTRL = 0, then enable) drops the output to the inactive level (off) for
≈ 5 APB stores (≈ 10 pclk: 0.4 µs at pclk 25, 0.28 µs at pclk 36) and restarts the period — invisible, and unnecessary: the TRM
allows running updates (shadowed, A2.12.01 F.021201-15). Today's start call already updates a running channel without a disable
[F.021202-10]. The safe order (A2.12.01 D3) keeps every mixed period valid; even an invalid one would be a single 67 µs flash or gap
at 15 kHz, far below the eye's integration time [D]. The open point is C-24 (whether the order matters at all).

**D3. Minimum duty vs frequency.** d_min = t_min·f with t_min = 6.7 µs: 10 % at 15 kHz, 13.4 % at 20 kHz, 16.75 % at 25 kHz, 2.5 % at
3.75 kHz [D]. Moving the backlight above the audio band (> 20 kHz) removes its fundamental from the band [F.021202-21] but costs
dimming range; the choice (frequency by brightness band) is C8.02.02's. The SoC permits any of these: resolution ≥ 1/1000 at 25 kHz
needs PERIOD ≥ 1000, i.e. pclk ≥ 25 MHz (PERIOD 1000 at 25 MHz, 1440 at 36 MHz) [D].

**D4. Teardown order and the disabled level.** The level of a disabled but still-muxed channel is `inactive_pol`. Stock writes
inactive_pol 0 [F.021202-4] and today's code writes pol 0 [F.021202-10]; with the LED lit while the pin is high [F.021202-1], both
show **off** when disabled [D]. Either
way, muxing the pad to a GPIO at the off level **before** disabling or resetting the block removes the dependence on the polarity
setting [D]; on start, enable the channel first, then mux the pad — today's order [F.021202-12].

**D5. Cost.** A brightness change on a running channel = CTRL load + PERIOD load + 2 stores ≈ 8 pclk: ≈ 62 cycles at 200 MHz /
pclk 25, ≈ 32 cycles at 144 MHz / pclk 36 [D from A2.12.01 F.021201-24]. A periodic read-back (R.021202-6: CTRL, PERIOD, DUTY, the
GRF mux word) = 4 APB loads ≈ 8 pclk; once per second that is ~3·10⁻⁵ % of core A at either point [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021202-1 | PWM0 ch0 and its bit-band alias drive the whole screen at any frequency the block can make, 3-30 Hz included: whoever can store to them can cause photosensitive harm, drain the battery or blank the screen (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so flash safety (F.021202-19) requires exactly one owner for them | F.021202-19, § 8 | 0 at run time (checker range) | photosensitive hazard, battery drain, blanking; unsafe or wrong brightness | SETTLED (forced by F.021202-19 and the absent MPU) | C8.02.04 kernel-owned backlight policy (ownership); C5.03.01 the checker (address ranges) |
| R.021202-2 | Brightness changes write PERIOD/DUTY on the running channel in the safe order; a disable is never needed for a duty or frequency change | D2, A2.12.01 R.021201-1 | 0 B · ~8 B · ≈ 8 pclk per change · 0 | a 0.3-0.4 µs blip and a period restart per step | WORKING (C-24) | C1.01.11 pwm backlight contract |
| R.021202-3 | A pclk change rescales every backlight pulse and gap; PERIOD/DUTY must be recomputed from microseconds for the new pclk, or pclk held at the value the backlight was computed for | D1 | 0 B · ~40 B [E] · one recompute + 2 stores per pclk change; 0 while pclk is held (PV-36) | screen dark (pclk up by ≥ 2×; [U] at 1.44×) or below 3 kHz and past the idle shut-off (pclk down) | WORKING | C4.01.01 clock handler (pclk is part of the operating point; a regime switch notifies the backlight driver); B5.01.02 door op 2 divider |
| R.021202-4 | The pad is muxed to pwm0 only after the channel is enabled, and back to a GPIO at the off level before the channel is disabled or reset | D4 | 0 B · 0 · 1 GRF store per transition · 0 | a floating or wrongly-polarised pad during set-up; a flash if a future driver ever uses inactive_pol 1 | SETTLED (forced by F.021202-2, F.021202-4 and the mux) | C1.01.11 pwm backlight contract; B5.01.12 door op 12 PWM block start/stop |
| R.021202-5 | Nothing in the block limits the rate of brightness change: a caller can step it ≥ 3 times per second and make a flashing tool; a limit must be enforced in software at the single writer | F.021202-19 | one timestamp compare per call ≈ 10 cycles | the brightness interface itself becomes a flashing tool; flash limit not met | SETTLED (forced by F.021202-19 and F.021201-4) | C8.02.03 ordering and flash safety (the rate limit and its values) |
| R.021202-6 | A stray store to CTRL, PERIOD, DUTY or the GPIO2_A4 mux field persists unnoticed (no parity, no lock); only a periodic read-back against a shadow detects it | C.021202-1..3 | 16 B shadow · ~40 B · 4 APB loads ≈ 8 pclk per check · 0 | a strobe or dark screen persists until the next brightness change | WORKING | C10.05.03 configuration scrubbing |
| R.021202-7 | The backlight can be lit by a plain GPIO write (GPIO2_4 high, pad muxed as GPIO) without the PWM block or its clock | F.021202-1, F.021202-12 | 0 · ~12 B · 2 stores · backlight current while lit | a broken clock or PWM path leaves a panic screen dark | SETTLED (forced by F.021202-1) | C10 fault path (panic screen lit by GPIO, turned off after a timeout) |
| R.021202-8 | The channel drives whatever pad the mux names; the wrong pad in a board description makes the PWM toggle an unrelated board signal | E.021202-9 | 0 at run time; one build-time check | a fast toggling board line (A2.12.03) | SETTLED (forced by the mux) | C13 builder board checks |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021202-1 | GPIO2_A4 muxed to pwm0 while the channel is disabled | the pad shows inactive_pol (low = off): mux only after enable | — |
| E.021202-2 | pclk changed while the backlight runs | R.021202-3 | T.09.014-W |
| E.021202-3 | SYSRESETREQ with the backlight on | the PWM keeps running into the loader and the next image [U, A2.12.01 E.021201-9]; a planned reboot darkens the pad first | T.02.010-W |
| E.021202-4 | Watchdog reset | the PWM resets with the IP logic [D RK-TRM-1.0 fig. 3-5]; the pad reverts to its GPIO default pull-down → off [V F.021202-2]; dark until the next image lights it | T.02.010-W |
| E.021202-5 | Brightness 0 % / 100 % | GPIO low / high; the PWM channel disabled (clock gating optional, O.021202-2) | — |
| E.021202-6 | Frequency and duty changed together near the low end | both shadowed; with the safe order no invalid period; a truncated pulse (< the driver's turn-on delay) gives no light, harmless | T.A2.501-W |
| E.021202-7 | Screen-off while a brightness fade runs | the fade is cancelled, off wins | — |
| E.021202-8 | Fault during PWM set-up | the pin may be left as PWM with a wrong period; the fault path forces GPIO low | — |
| E.021202-9 | Wrong pad in the board description | the PWM drives an unrelated signal (A2.12.03): build check R.021202-8 | — |
| E.021202-10 | Boot | GPIO2_4 low until the first frame is shown (on last, off first; sequence in C8.02.03); the loader leaves it low [V loader notes] | — |
| E.021202-11 | Very low level in the cold | the LED driver's turn-on delay may grow [U]; the 2.5 % floor may go dark; margin or a raised floor below 0 °C | T.09.015-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021202-1 | Update without disable | 3 stores and a period restart saved per step; no 0.3-0.4 µs dark blip | 0 · ~8 B · −3 stores · 0 | high | R.021202-2 | adopted, built @ munix@8e4d7b4 (C1.01.11) |
| O.021202-2 | Gate `pclk_pwm0` and keep the pad a GPIO whenever the backlight is off or at 100 % | a few µA (leakage + clock tree) [U] | 0 · ~12 B · 4 stores to restart on wake · −µA [U] | medium | T.A4.001-B (meter) | deferred: C4.02.07 gate masks |
| O.021202-3 | Move the backlight above the audio band where the minimum duty allows (> 20 kHz for on-times ≥ 17 %) | removes an audible spur if present | 0 · ~20 B · 0 · LED-driver switching losses grow with f [S]; less dimming range | depends on T.03.021-W | T.03.021-W | deferred: C8.02.02 PWM frequency |
| O.021202-4 | Release the reset without stock's 1 ms pulse | ~1 ms per backlight-on | 0 · 0 · −1 ms · 0 | high | — | adopted, built @ munix@8e4d7b4 (B5.01.12; C1.01.11) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021202-1 | CTRL.pwm_en cleared | stray store | read-back (R.021202-6) | rewrite | single owner (R.021202-1). Effect: dark with both stock's and today's polarity (inactive low) |
| C.021202-2 | PERIOD/DUTY/prescale/scale → a 3-30 Hz waveform | stray store (or a native app's store) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | read-back compares with the shadow | rewrite | single owner, **mandatory**: a safety hazard, not a nuisance |
| C.021202-3 | frequency 100 Hz-3 kHz | stray store | read-back | rewrite | driver floor 3.75 kHz; visible / stroboscopic flicker otherwise [S IEEE1789] |
| C.021202-4 | duty 100 % on | stray store / bug | brightness ≠ setting in the check | rewrite | battery drain and heat; at a near-empty cell a deeper sag (a level cap below a cell voltage is C8.02.04's) |
| C.021202-5 | `pwm_mode` = 10 (capture) | stray store | CTRL check | rewrite | the pad's output enable is released → GPIO2_A4 floats → pull-down → off |
| C.021202-6 | GPIO2_A4 mux lost | stray GRF store | GRF shadow compare | rewrite | GRF single owner (A2.06.07) |
| C.021202-7 | backlight left on during a hang | firmware hang | watchdog / the 8 s hardware power cut | the reset path turns it off first | C10.04.01 watchdog period |
| C.021202-8 | APB divider (CRU_CLKSEL1_CON bits 9:8, not a PWM register) changed | clock bug or stray store | — | recompute | R.021202-3: at a higher pclk the 6.7 µs pulse shrinks (dark at ≥ 2×) |
| C.021202-9 | LED wear | long hours at high current | none | — | a chip fact (A3.08.01): irrelevant over the product's life |

## 8. Protection and security
- Code that reaches PWM0 (0x400F0000-0x400F0044, alias 0x43E00000-0x43E008FF [D]) can make the screen strobe at 3-30 Hz: a
  **physical-harm** vector (photosensitive seizures), plus battery drain and blanking (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). At 30 cm the 2.0" screen subtends ~9.7°
  diagonally [D: 2·atan(25.4/300)], close to the 10° field the guideline's area threshold uses, so the whole screen counts as a large
  flash [D]. Containment: the addresses are kernel-only in the checker and the VM (C5.03.01), no run-time cost.
- A hostile theme or app asking for "brightness" can only choose a level; the driver owns frequency and minimum pulse, and a rate
  limit at the single writer (R.021202-5; values in C8.02.03) keeps the interface from becoming a flashing tool (none is built yet: **MUNIX, not fixed**). Timeouts always apply
  (battery denial of service, C8.02.04).
- Full-screen content alternation (not the PWM) can flash too; limiting it in the display service for VM apps by comparing mean
  luminance of successive flushes is possible [D; usefulness U] (C11.05.05).
- Weakest path: a kernel bug or core-B code (trusted, reaches every byte) still reaches the block; detection, not prevention, is the
  read-back (R.021202-6). Persistence: none (the block resets with the IP logic).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021202-1 | T.03.021-W (bench): digital silence at a fixed volume; record the jack with an audio interface at 96 kHz while stepping the backlight 3.75 / 7.5 / 15 / 25 kHz and levels 100/60/20/floor | no line above the noise floor at f_pwm or its harmonics (or below −110 dBFS) | a line at f_pwm: ultrasonic PWM where possible becomes mandatory | O.021202-3, C8.02.02 |
| Q.021202-2 | T.09.014-W (device): scope GPIO2_4 at each clock point the kernel uses | 15.0 kHz ± 1 % | off by the APB divider ratio: R.021202-3 violated | R.021202-3 |
| Q.021202-3 | T.A2.501-W (device; see A2.12.01 Q.021201-1) | the change only at a period start | a mid-period change | C-24, R.021202-2 |
| Q.021202-4 | T.09.015-W (bench): scope GPIO2_4 and the LED current with single pulses 2-10 µs and gaps 100-500 µs, at room temperature and below 0 °C | turn-on delay 4-6 µs, shut-off 300-350 µs | other numbers: retune the minimum pulse and the 3.75 kHz floor | D1, D3; A3.08.02 |
| Q.A21202-1 | T.09.014-W (same run, extra step): at pclk 36 MHz with today's 25 MHz-computed counts, does the 2.5 % level still light? | [U] (4.65 µs pulse) | — | R.021202-3 at the PV-36 switch |

## 10. Cross-links
- Up: [A2.12.01 PWM block (PWM0 / PWM1)](01-block.md) — block facts, D2 pclk dependence, D3 write order; [A3.08.01 Backlight driver: identity and limits](../../board/08-backlight-driver/01-identity-and-limits.md) and [A3.08.02 Backlight driver: from PWM setting to LED current and light](../../board/08-backlight-driver/02-pwm-to-current.md) — the LED driver's minimum pulse and shut-off; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — the GPIO2_A4 mux field; [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md) — the direction-register read-modify-write in stock's start routine; [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) — a divider step that moves pclk must re-time the backlight.
- Up (physics): [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../../physics/07-electromechanics-and-perception/05-led-backlight-and-flicker.md) — flicker perception and risk bands.
- Down: C8.02.01 Perceptual curve: brightness in perceived lightness, effective on-time with the driver's delay — brightness in perceived lightness; C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band; C8.02.03 Backlight ordering and flash safety: on last, off first; ≤ 3 luminance flashes per second — on last, off first, the rate limit; C8.02.04 Kernel-owned backlight policy: programs cannot override it; C11.05.05 Photosensitive harm: backlight or screen flashing at 3-30 Hz; flash limits — flashing as a harm; C1.01.11 PWM for the backlight — the driver contract; [B5.01.12 PWM block start and stop for the backlight (door operation 12)](../../startup/07-door-operations/12-pwm-block.md) — PWM block start/stop; [A3.08.03 Backlight: energy](../../board/08-backlight-driver/03-energy.md) — current by level.
- Sideways: [A2.12.03 Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off](03-spare-channels.md) — the other outputs; C10.05.03 Configuration scrubbing — periodic read-back.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch21.4.2 (CTRL field table), fig. 3-5 (reset tree); RK-DS-1.8 pin table (ball A3).
- MUNIX@8e4d7b4: soc/rknanod/pwm/pwm.c, boards/ap30/base/board.c, boards/ap30/base/include/munix/backlight.h, boards/ap30/board.toml.
- STOCK-V1.7.8 (PWM start / stop / duty and backlight routines).
- REC:M4, REC:M4D (backlight pulse records).
- WCAG21 SC 2.3.1; IEEE1789 (2015); ISO226.
