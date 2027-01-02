# A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band

> A1.05.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** Which periodic signals on the board emit into the 2.4 GHz band the Bluetooth radio uses a few centimetres away, which couple into the
audio band, and which of them can software switch off?
**Answer.** A clock of frequency f has harmonics at n·f; their strength falls with n and with slower edges, and **a clock that does not run emits
nothing**. Integer harmonics of the 24.000 MHz crystals (2424, 2448, 2472 MHz), the DAC's 24.576 MHz crystal (2408.4, 2433.0, 2457.6 MHz) and the SD
clock (50 MHz → 2450; 25 MHz → 2425, 2450, 2475) fall inside 2402-2480 MHz. Today's 200 MHz system clock has none inside (2400 just below); the T-144
point's core clocks (144, 72 MHz) are multiples of 24 MHz and land on 2448 MHz, the same channel the 24 MHz crystal already hits; its 36 MHz
pclk is a multiple of 12 MHz only and lands on 2448 and on 2412 MHz, which no crystal hits. Adaptive
frequency hopping avoids bad channels at the price of fewer channels. The strongest in-band sources software controls are a continuously running SD
clock and the LCD bus; stopping idle card clocks and not driving MCLK on a pin help both energy and the radio. Into audio: Bluetooth's 625 µs slots
pulse the supply; backlight PWM in the audio band couples through shared impedance. Effect sizes are [U] (T.03.019-W, T.09.023-W).
**Status:** WORKING.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010503-1 | The 2.4 GHz band used by the JieLi chip spans 2402-2480 MHz; adaptive frequency hopping avoids channels with interference; Bluetooth transmits in slots of 625 µs. | [S] (specification not read first-hand) | Bluetooth Core Specification |
| F.010503-2 | Board clocks: 24.000 MHz (Y1, Y3, Y4), 24.576 MHz (Y2, the DAC's), system PLL VCO 400 MHz with core/AHB 200 MHz today (T-144: VCO 432 MHz, cores 144/72/36 MHz, pclk 36 MHz), SD clock 25/50 MHz, I2S SCLK 3.072/12.288 MHz (and other rates). (homes: [A3.00.01 Board overview](../../board/00-board/01-board-overview.md), [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../../chip/04-cru/09-reachable-operating-points.md)) | [M photo] (crystals) / [V] (TRM clock tree) / [D] (T-144) | board photographs; RKNanoD TRM V1.0 ch. 3 |
| F.010503-3 | The Bluetooth receiver (the JieLi chip on side B, antenna on the back cover via coax) sits a few cm from the SoC and the SD lines. | [M photo] | board photographs |
| F.010503-4 | Controllable emitters: SD clocks (CLKENA low-power), MCLK on GPIO1_0 (pin function; left unmuxed at munix@8e4d7b4), the LCD bus (update policy, 11 lines, the FPC acts as an antenna), I2S SCLK (only while playing), backlight PWM (frequency choice: audio-band coupling, not RF), core/bus clocks (frequency policy; on-die, weak). | [D] / [V code] | munix@8e4d7b4:soc/rknanod/i2s/i2s.c:34-36 |
| F.010503-5 | The LCD strobe repeats at f_hclk/(S + 3.5): 30.8 MHz at the fastest setting and 200 MHz, 22.2 MHz at 144 MHz; edges are set by the pad (no slew control). | [D] / [V absence] | [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](../04-buses-and-signals/07-i8080-parallel-bus.md); RKNanoD TRM V1.0 GRF (no slew fields) |
| F.010503-6 | The Bluetooth module samples the analogue signal on the amplifier side and encodes SBC itself; GPIO1_4 low still passes its tone at about −52 to −60 dB, so it is no mute on that path. | [M REC:T36 2026-12-31, REC:T37B 2027-01-01] | AP30 hardware notes; REC:T37B |

## 3. Derivation

### 3.1 Harmonics in the band

| Clock | Harmonics in 2402-2480 MHz (n) |
|---|---|
| 24.000 MHz (Y1, Y3, Y4) | 2424, 2448, 2472 (101, 102, 103) |
| 24.576 MHz (Y2) | 2408.4, 2433.0, 2457.6 |
| system PLL VCO 400 MHz, core/AHB 200 MHz, pclk 25 MHz (today) | 2400 (just below), 2600: none from 200/400; pclk 25 MHz: 2425, 2450, 2475 |
| T-144: VCO 432 MHz, cores 144 / 72 / 36 MHz, pclk 36 MHz | VCO: none (2160, 2592); 144 → 2448 (17); 72 → 2448 (34); 36 → 2412, 2448 (67, 68) |
| SD clock 50 MHz | 2450 (49) |
| SD clock 25 MHz | 2425, 2450, 2475 |
| I2S SCLK 3.072 / 12.288 MHz | a dense comb, very weak at n ≈ 200-800 |

[D]. *Strength:* a square wave's odd harmonics fall as 1/n up to the corner set by the edge rate (≈ 0.35/t_r), then as 1/n² [S, standard EMC result];
with t_r ≈ 1 ns the corner is ≈ 350 MHz, so 2.4 GHz harmonics are already in the 1/n² region: weak, but a board trace next to the antenna feed can
still raise a channel's noise floor [D]. The crystals themselves are low-level analogue nodes; the strong emitters are the digital lines they clock
(the SD clock on a long route, the LCD FPC). T-144's in-band harmonic (2448 MHz) comes from on-die clocks and lands on a channel the 24 MHz crystal
family already occupies, so it adds no new affected channel; the pclk moves from 25 MHz's three channels (2425, 2450, 2475) to 36 MHz's two (2412,
2448) [D].

### 3.2 What software controls
Only which clocks and buses run (F.010503-4); no slew control exists ([A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md)). Stopping the card clock when idle (R.010410-1, [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../04-buses-and-signals/10-dynamic-io-power.md)) and
leaving MCLK off the pin (R.010410-2) remove the strongest controllable continuous sources; partial updates shrink LCD bus activity. These are the same
actions that save energy: no trade-off [D].

### 3.3 Radio into audio
Bluetooth transmit slots (625 µs) cause supply current pulses that reach the audio path through shared impedances ([A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../../board/00-board/15-analog-audio-chain.md)); the only software
levers are the module's power and the DAC's level (a higher DAC level improves SNR against fixed coupled noise) [D]. Backlight PWM in the audio band
couples similarly; its frequency trade-off is derived in [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../07-electromechanics-and-perception/05-led-backlight-and-flicker.md) § 3.6 and chosen in C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band.

### 3.4 Digital noise into the analogue path the Bluetooth module samples
The module samples the analogue signal on the amplifier side (F.010503-6): noise coupled into that node is encoded and sent; the same coupling paths as
§ 3.3 apply, and the amplifier-enable line does not silence that node (REC:T37B).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010503-1 | A clock that does not run emits nothing, and the SD clock, MCLK on a pin and the LCD bus are the strongest in-band emitters software controls: they should run only while their data is needed (card clock low-power, MCLK off the pin, partial panel updates). The levers: C4.02.02 SD clock gating, C4.02.03 MCLK and I2S pins, C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f. | § 3.1-3.2 | RAM 0 · code 0 (levers exist for energy) · cycles: a few µs per clock gate toggle · battery: −4-7 mA (SD clock gating, [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../04-buses-and-signals/10-dynamic-io-power.md)) | a raised noise floor on the 2424-2475 MHz channels; fewer usable Bluetooth channels | WORKING |
| R.010503-2 | Backlight PWM at 3.75-15 kHz sits in the audio band and couples through shared impedance; its frequency must be chosen against that coupling where the flicker / minimum-pulse trade-off allows. The bands: C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band (derivation [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../07-electromechanics-and-perception/05-led-backlight-and-flicker.md) § 3.6). | § 3.3 | RAM 0 · code 0 · cycles 0 · battery 0 | audible coupling | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010503-1 | Bluetooth streaming while a large file copy runs the SD clock continuously | accept; hopping copes; measure once | T.03.019-W |
| E.010503-2 | Full-rate panel redraw during Bluetooth streaming | prefer partial updates | — |
| E.010503-3 | Panel bus at a fast strobe during quiet passages on headphones | a possible spur (unknown) | T.09.023-W |
| E.A10503-4 | Core clock moved to T-144 | an on-die harmonic at 2448 MHz on a channel the 24 MHz crystals already affect; no new channel; pclk harmonics move from 2425/2450/2475 to 2412/2448 | T.03.019-W (repeat at the T-144 point) |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010503-1 | SD clock gating (the energy lever doubles as an EMC lever) | fewer in-band emitters + 4-7 mA | see [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../04-buses-and-signals/10-dynamic-io-power.md): RAM 0 · code ≈ 20 B · cycles a few µs per gate toggle · battery −4-7 mA | C4.02.02 SD clock gating | WORKING (radio effect PENDING T.03.019-W) |

## 7. Corruption modes

None: interference degrades radio channels and audio SNR; it damages no stored state. (Bus data errors from coupling are covered in [A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](../04-buses-and-signals/03-signal-integrity.md).)

## 8. Protection and security

Emissions reveal activity (when the card is read, when the screen redraws), not content; relevant only to a nearby probe (C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM). Software cannot
steer emissions without native code.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Do the SD clocks degrade Bluetooth? | **T.03.019-W**: Bluetooth playback to a receiver at a fixed distance, 5 min with the card clocks always on, 5 min with low-power on both hosts; count dropouts and link-quality reports | fewer dropouts with clocks gated, or no difference | more dropouts with clocks gated (unlikely) | the priority of R.010503-1 |
| Does the panel bus produce spurs in the audio output? | **T.09.023-W**: analogue out into a quiet line input, FFT while flushing full frames at 60 fps with the fastest vs a slow bus setting | no spur above the floor | a 60 Hz comb or a strobe-rate spur | slower strobes during playback |

## 10. Cross-links

- **Up:** [A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](../03-clocks-and-oscillators/04-jitter-and-phase-noise.md) — jitter and phase noise of the same clocks; [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../04-buses-and-signals/10-dynamic-io-power.md) — dynamic IO power and the SD clock lever; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md) — pads without
  slew control.
- **Down:** C4.02.02 SD clock gating — SD clock gating; C4.02.03 MCLK and I2S pins — MCLK and IO pins; C8.02.02 PWM frequency: ≥ 3.75 kHz, pulse ≥ 6.7 µs, outside the audio band while playing — frequency by brightness band — backlight PWM bands; [A3.00.11 ESD, connectors and EMC](../../board/00-board/11-esd-connectors-emc.md) — connectors, protection
  and EMC on this board; [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../../board/00-board/15-analog-audio-chain.md) — the analogue chain and the module's tap.
- **Sideways:** [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../07-electromechanics-and-perception/05-led-backlight-and-flicker.md) — the backlight trade-off; C9.05.07 The analog path into the Bluetooth module: fixed level mechanism, the mute lines, the order at entry and exit — the Bluetooth analogue level; [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../../chip/04-cru/09-reachable-operating-points.md) — the reachable clock points whose
  harmonics § 3.1 lists.

## 11. Sources

- Bluetooth Core Specification (band, AFH, slot length, [S]); the spectrum of a trapezoidal wave (Ott, *Electromagnetic Compatibility Engineering*,
  [S]); RKNanoD TRM V1.0 ch. 3 (clock tree), GRF; munix@8e4d7b4 soc/rknanod/i2s/i2s.c; REC:T36 (munix test record T36, munix docs/t36.md); REC:T37B (the second build of T37; public record: the munix test record T37, munix docs/t37.md).
