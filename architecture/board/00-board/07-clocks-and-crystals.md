# A3.00.07 Clocks and crystals

> A3.00.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which crystals are on the board, who consumes each, how do the clock domains relate, and what does that force?
**Answer:** five crystals: Y1 24.000 MHz (SoC, the only SoC clock source), Y2 24.576 MHz (CS43198, direct crystal mode), Y3
24.000 MHz (ALC5686, runs whenever VBUS is present), Y4 24.000 MHz (JieLi Bluetooth), Y5 32.768 kHz (RTC). The audio path spans
**two unrelated crystals** (the SoC sends SCLK/LRCK derived from Y1 through its audio PLL; the DAC converts with Y2), which plays
without errors because the DAC tracks LRCK. Crystal tolerances (± tens of ppm) matter only for the RTC (≈ 1.7 s/day at 20 ppm) and
the panel's own RC oscillator (±5 %, so display pacing must follow the measured 59.95 Hz). Odd harmonics of 24 / 24.576 / 25 MHz
and of the 48 MHz card clock fall in the 2.4 GHz Bluetooth band.
**Status:** WORKING.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030007-1 | Y1 `24.000 MHZ` 4-pad, below U1: on the SoC's XIN24M (D1) / XOUT24M (E2), a PMU-domain crystal-oscillator pad with internal resistor; the only SoC clock source; the PLL input is fixed at 24 MHz | [M photo; V RKNanoD DS V1.8 tables 2-2, 2-8, 3-2] | `BOARD:recon` · `DS:RKNANOD-1.8` |
| F.030007-2 | Y2 `24.576 MHZ` 4-pad, above U4 next to U8: on the DAC's XTI/XTO in direct crystal mode (stock's clock setting); Y2's maker and size are unknown; the DAC's crystal requirements (load, ESR, C0, start-up, drive level, bias per maker) are the DAC's own facts in A3.01.05 | [M photo; V stock V1.7.8 (clock setting); D pointer to F.030105-3] | `BOARD:recon` · `STOCK:V1.7.8` · `DS:CS43198` |
| F.030007-3 | Y3 `24.000 MHZ` beside U5: the ALC5686's crystal; it runs whenever VBUS is present (the chip is VBUS-powered, A3.03.02) | [M photo; D from F.030302-2] | `BOARD:recon` |
| F.030007-4 | Y4 `24.000 MHZ` by U17 (side B): the JieLi chip's crystal; runs while the Bluetooth chip is powered | [M photo] | `BOARD:recon` |
| F.030007-5 | Y5 `AQQT / T53F` 2-pad next to U3: 32.768 kHz by position; the RTC's oscillator behaviour (runs from ~1.0 V, CLKOUT on after power-up at ~0.3 µA extra, no digital trim register, VL flag below ~0.9 V) is the RTC's own fact, from its relatives, in A3.15.01 / A3.15.02 | [M photo; D from F.031501-7, F.A31501-1, F.031502-1] | `BOARD:recon` · `DS:PCF8563-R11.1(rel)` |
| F.030007-6 | On-chip clocks fed by these crystals (their own homes): the SoC's APLL (Fin 24 MHz, VCO 400-1600 MHz, lock ≤ 1500 Fref cycles; stock 200 MHz at REFDIV 6, VCO 400 MHz; lock measured at 82 µs) in A2.04.02; the SoC's audio PLL feeding I2S0/I2S1 (stock VCO per rate family, a usable VCO window of ≈ 184-369 MHz found on a sister player) in A2.24.02; the DAC's internal RC oscillator (the default MCLK_INT source after POR) and its unused fractional-N PLL in A3.01.05 | [D from F.020402-4, F.022402-13, F.030105-5; M REC:M4 part 2 (lock time), run date not stated; S sister-player study (VCO window)] | `TRM:RKNANOD-1.0` · `DS:CS43198` · `REC:M4` · `NOTES:research` |
| F.030007-7 | Measured audio rates: 44.1, 48, 88.2, 96, 192 kHz exact within ±15 ppm (method noise; both clocks from Y1); **176.4 kHz plays at 177,606 Hz (+6837 ppm)** with stock's VCO 564.48 MHz entry | [M REC:M7b 2026-11-30 run R1] | `REC:M7b` |
| F.030007-8 | Playback works at all six tested rates with no ASP error bits (EARLY / LATE / NOLRCK) over several minutes; the 44.1 kHz family has a non-integer MCLK_INT / fs ratio (24.576 MHz / 44.1 kHz = 557.3) | [M REC:M7b 2026-11-30 run R1; D ratio] | `REC:M7b` |
| F.030007-9 | The DAC plays on with GPIO1_0 (I2S1A MCLK out) held high as a GPIO: it clocks from Y2, not from the SoC's MCLK pin | [M REC:T24 2026-12-27] | `REC:T24` |
| F.030007-10 | The panel runs on its own RC oscillator (10 MHz ± 5 % at 25 °C, A3.07.06); its measured frame rate here is 59.95 Hz; no TE line is known to reach the SoC | [D from F.030706-1; M REC:M4, run date not stated (59.95 Hz)] | `DS:JD9853-V1.01` · `REC:M4` |
| F.030007-11 | Bluetooth band 2402-2480 MHz; adaptive frequency hopping avoids noisy channels | [S Bluetooth core specification (no copy on file)] | `NOTES:research` |
| F.030007-12 | The crystal nets are high-impedance analog nodes; software can affect them only through the DAC's crystal bias setting and by powering oscillators down | [D] | `NOTES:research` |
| F.030007-13 | The SD card clock measured on the device is 48 MHz (High Speed, PLL 96 MHz / 2), not 50 MHz (A2.18.04) | [D from F.021804-11, F.021804-27] | `TRM:RKNANOD-1.0` |

## 3. Derivation
**D1 — four independent domains matter to the player** (SoC Y1, DAC Y2, RTC Y5, Realtek Y3) plus the Bluetooth chip's Y4. They
share no PLL; any two differ by their tolerance sum [D].

**D2 — two unrelated crystals in one audio path.** SCLK/LRCK come from Y1 through the audio PLL; the DAC converts with MCLK_INT from
Y2. Two crystals of ±t1, ±t2 (typ ±10-30 ppm each [S]) differ by up to Δ = t1 + t2. A DAC re-timing samples with a fixed MCLK/fs
ratio would slip one sample every 1 / (Δ · fs): at Δ = 40 ppm and 48 kHz, **every 0.52 s** [D]. F.030007-8 (no ASP errors for
minutes, a non-integer ratio plays) ⇒ the DAC tracks LRCK rather than running a fixed ratio [D]. Whether that tracking adds jitter
or slips silently, and whether the analog conversion clock is the SoC PLL (through LRCK tracking) or Y2, is [U] and belongs to
C7.00.02 Clock domains in the sound path (the audio clock domains) and
[A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](../../physics/03-clocks-and-oscillators/04-jitter-and-phase-noise.md).
Breaks if: a long soak shows periodic ASP errors.

**D3 — pitch error of the stock 176.4 kHz entry.** 1200 · log2(1.006837) = **11.8 cents**, audible to trained ears in an A/B;
tempo +0.68 % (a 60-min album ends 24 s early) [D from F.030007-7]. The usable audio-PLL VCO window of ≈ 184-369 MHz found on a
sister player explains it (564 and 737 MHz sit above, 141 MHz below) [S]. The rule lives in
C7.01.02 PLL chain and exact rates (which
rates are reachable exactly); the PLL itself in
[A2.24.02 The ACODEC audio PLL: I2S1's master clock](../../chip/24-acodec/02-audio-pll.md).

**D4 — timing accuracies from Y1** (±30 ppm assumed):

| function | requirement | with Y1 | mark of the requirement |
|---|---|---|---|
| UART 115200 from 24 MHz | ±2-3 % total for 8N1 | divisor 24e6 / (16 × 115200) = 13.02 → 13 → 115,384.6 baud = **+0.16 %** | [S UART practice] |
| USB high speed | ±500 ppm | ±30 ppm: fine | [V USB 2.0 § 7.1.11] |
| I2S rates | inaudible below ~0.1 % pitch | ±30 ppm = 0.05 cents | [S] |
| timer / scheduler | relative only | ±2.6 s/day | — |
| panel scan vs our timer | panel RC 10 MHz ±5 % | pacing must track the measured 59.95 Hz, not assume 60 | [M REC:M4] |

**D5 — RTC drift.** A 32.768 kHz tuning fork has a parabolic curve ≈ −0.034 ppm/°C² · (T − 25 °C)² plus ±10-20 ppm initial
tolerance [S]. 20 ppm = **1.73 s/day = 52 s/month**; at 0 °C the curve adds −21 ppm [D]. No trim register: correction only by
setting the time; the SoC crystal cannot calibrate it usefully (both ± tens of ppm); a host connection can [D].

**D6 — harmonics in the Bluetooth band (2402-2480 MHz).** For a square wave of 50 % duty only odd harmonics are strong; even ones
are suppressed and grow only with duty-cycle error [S Fourier series]. In-band harmonics:

| clock | odd harmonics inside | even harmonics inside (suppressed at 50 % duty) |
|---|---|---|
| 24.000 MHz (Y1, Y3, Y4) | 2424 (n = 101), 2472 (n = 103) MHz | 2448 (n = 102) MHz |
| 24.576 MHz (Y2) | 2433.0 MHz (n = 99) | 2408.4 (n = 98), 2457.6 (n = 100) MHz |
| APLL VCO 400 MHz, core / AHB 200 MHz | none inside (2400 MHz just below, 2600 above) | — |
| SD clock 48 MHz (the measured card clock, F.030007-13) | 2448 MHz (n = 51) | — |
| SD clock 50 MHz (if ever used) | 2450 MHz (n = 49) | — |
| SD clock 25 MHz (default speed) | 2425 (n = 97), 2475 (n = 99) MHz | 2450 (n = 98) MHz |
| I2S SCLK 3.072 / 12.288 MHz | dense comb, very weak at n ≈ 200-800 | — |

Harmonic strength falls with n and with slower edges; a stopped clock emits nothing. A crystal's own node is close to a sine and
emits little; the squared clock after the oscillator's buffer carries the harmonics. The strongest in-band sources software
controls are a continuously running SD clock and the LCD bus; stopping the card clock when idle and not driving MCLK on a pin also
help the radio. Effect size [U]: T.03.019-W [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030007-1 | Display pacing must follow the panel's measured frame period, never an assumed 60 Hz (panel RC ±5 % ⇒ 57-63 Hz) (home: C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit) | D4; F.030007-10 | ~8 B (the measured period) · ~50 B · one timer read per frame · 0 | drift into tearing / uneven frame times | SETTLED (forced by F.030007-10) |
| R.030007-2 | Wall-clock time can be corrected only by setting it (host time from the install / USB tool); time is invalid when VL = 1. Turning CLKOUT off is a saving, not a correctness rule (O.030007-3) (homes: [A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](../15-at85163s-rtc/02-vl-flag-and-trust.md), C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time) | D5; F.030007-5 | 0 · ~30 B (the VL check) · one I2C read per time read · 0 | wrong time shown or used | SETTLED (forced by F.030007-5, D5) |
| R.030007-3 | A running clock or bus is an in-band emitter for Bluetooth (D6): software that leaves the SD card clock running when idle or drives MCLK on GPIO1_0 adds emitters; gating them is a choice priced in C4 (homes: C4.02.02 SD clock gating, C4.02.03 MCLK and I2S pins) | D6 | 0 · a few register writes per idle period · 0 · saves mA of IO power | Bluetooth channel noise; mA of IO power | WORKING |
| R.030007-4 | No bus-master activity across an APLL or divider switch except the I2S stream, whose clock is independent (stock suspends DMA channels around APLL changes; the T14 image pauses its SD DMA channel around each switch) (home: [A2.04.06 Frequency-change procedure](../../chip/04-cru/06-frequency-change-procedure.md)) | stock V1.7.8 behaviour; REC:T14 | 0 · ~20 B · a DMA pause per switch · 0 | a corrupted transaction | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030007-1 | APLL fails to lock (cold, supply low, bad setting) | stay on the 24 MHz crystal, report, keep audio (independent PLL) | — |
| E.030007-2 | Y2 does not start (cracked crystal, solder) | XTAL_ERROR; the DAC cannot play, its control port still works on the RC oscillator: report "DAC clock fault", amplifier off | — |
| E.030007-3 | RTC oscillator stopped (OSF / VL) | time frozen or invalid: treat as unset | — |
| E.030007-4 | Panel oscillator drift ±5 % | pace from the measured period | — |
| E.030007-5 | Temperature extremes | crystals shift tens of ppm, RC oscillators %-level: nothing needed except panel pacing and the RTC | — |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030007-1 | System on the 24 MHz crystal with the APLL powered down during deep playback idle (audio needs only the audio PLL) | ≈ 2 mW (≈ 0.5 mA at the battery, ≈ 0.5 % of 115 mA) | 0 · ~100 B · a clock switch and a bounded lock wait (≤ 1500 Fref cycles, 82 µs measured) on return | medium [D from the SoC's PLL figures] | — | C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches |
| O.030007-2 | DAC crystal off while the DAC is unused (part of the DAC power-down) | part of 8-14 mA | 0 · ~20 B · an RC-oscillator-first order on the way down (A3.01.05) | high | — | [A3.01.05 CS43198: clocking and sample rates](../01-cs43198-dac/05-clocking-and-rates.md) (the order) |
| O.030007-3 | RTC CLKOUT off | 0.3 µA | 0 · ~8 B · one I2C write | medium | CLKOUT routed nowhere (none seen in photos [U]) | none yet (the RTC driver is not written) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030007-1 | a bus transaction | a clock glitch during a frequency switch | CRC (SD) or none (I2C / panel) | retry / rewrite | R.030007-4 |
| C.030007-2 | stored timestamps | RTC drift or a VL-invalid time used for ordering | VL flag, plausibility | — | never order by RTC time ([A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](../15-at85163s-rtc/02-vl-flag-and-trust.md)) |

## 8. Protection and security
Clock glitching by an attacker needs access to Y1's pads (attacker class K3 or above); no on-chip clock monitor exists [V TRM V1.0
(absence)]; a glitched write persists in flash
(C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter — the glitching threat).
Free-running clocks are also an emission side channel that reveals bus activity timing, not content
(C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM — what emissions reveal).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Y2's maker and size | T.03.018-C | NX2016SA class (2.0 × 1.6 mm, NDK) → bias 0x02 is the listed value | another maker → 0x04 / 0x06 | the bias choice in A3.01.05 |
| Do running SD clocks degrade Bluetooth? | T.03.019-W | fewer dropouts with clocks gated, or no difference | more dropouts gated | R.030007-3 priority |
| Analog conversion clock source (LRCK tracking vs Y2) | owned by C7.00.02 | — | — | jitter analysis |

## 10. Cross-links
- [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../../physics/03-clocks-and-oscillators/01-crystal-oscillators.md) — the physics of Y1-Y5.
- [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../../physics/03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) — why the panel drifts by percent.
- [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../../chip/04-cru/02-plls.md) — the SoC PLL fed by Y1.
- [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../../chip/24-acodec/02-audio-pll.md) — the audio PLL and its VCO window.
- C7.00.02 Clock domains in the sound path — the audio clock domains and the LRCK-tracking question.
- [A3.01.05 CS43198: clocking and sample rates](../01-cs43198-dac/05-clocking-and-rates.md) — the DAC's crystal requirements and bias.
- [A3.07.06 JD9853 panel: refresh and scan](../07-jd9853-panel/06-refresh-and-scan.md) — the panel's oscillator and scan.
- [A3.15.01 AT85163S RTC: identity and registers](../15-at85163s-rtc/01-identity-and-registers.md) — the RTC and its oscillator.
- C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches — the user of O.030007-1.
- [A3.00.09 Signal integrity](09-signal-integrity.md) — clock edges on the board's buses.
- [A3.00.11 ESD, connectors and EMC](11-esd-connectors-emc.md) — emission and coexistence.
- [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](../04-ac6956c-bluetooth/01-identity.md) — the radio D6 is about.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1 (2026-01-19), a relative of the AT85163S ([S rel]); with HT85163A and HGSEMI PCF85163 sheets (relatives) |
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11), sha256 468044ed…90df; § 9.1.2 vendor commands "TBD" ([V prelim]) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `REC:M4` | device record M4 "M4 self-test: the display", run date not stated; munix docs/m4.md @8e4d7b4 (public) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:T14` | device record T14 "T14: core A's clock while the music plays", run date not stated; munix docs/t14.md @8e4d7b4 (public) |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
| `SPEC:USB-2.0` | USB-IF Universal Serial Bus Specification Revision 2.0 (2000-04-27) with errata, sha256 d39698a3…1f89f61 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
