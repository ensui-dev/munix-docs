# A3.00.10 IO power (what toggling and fighting pins cost)

> A3.00.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how much power do the board's wires cost when software drives them, and which of it can software stop?
**Answer:** by P = C·V²·f, the largest controllable IO costs are the **SD card clocks left running** (eMMC host at 50 MHz ≈ 8.2 mW,
microSD host ≈ 6.8-13.6 mW) and **MCLK on GPIO1_0** (2-4 mW, drives nobody: the DAC clocks from Y2). Stopping both saves ≈ 24-26
mW at the IO rail, **≈ 7-8 mA at the battery with LDO rails** (≈ 6-7 % of a 115 mA playback current). The LCD bus costs ≈ 116 µJ
per full frame (7 mW at 60 fps, 0 when the picture is static). Pull-fight currents of driven pins add ≈ 0.8-1.7 mA while playing (≈ 1.2 mA typical).
A suspended USB PHY saves up to ~1-20 mA depending on the state it is left in.
**Status:** WORKING (capacitances [U]; one meter session, T.03.010-B, sizes all of it).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030010-1 | A full charge / discharge of C from V takes C·V² from the supply (½CV² stored then dissipated, ½CV² in the driver while charging); a pin toggling full cycles at f draws P = C·V²·f (clock: f = the clock frequency; random data: f ≈ f_bit / 4) | [S Rabaey, *Digital Integrated Circuits*, ch. 5] | `NOTES:research` |
| F.030010-2 | Load C = SoC pad (≈ 3-5 pF [S]) + trace (≈ 0.1 pF/mm, 4-layer [S]) + connectors / FPC + receiver (≤ 10 pF per SD card [S SD spec]; 10 pF per DAC input pin, the DAC's own fact in A3.01.02); this board's values [U]; used here: 15 pF for a short on-board line, 25 pF to a socket or FPC | [S; D from the DAC's pin capacitance (DS1156F2 table 3-11); U board values] | `NOTES:research` · `DS:CS43198` · `SPEC:SD-PL-3.01` |
| F.030010-3 | Battery current: an LDO passes rail current unchanged (I_bat = I_rail); a buck at η gives I_bat = P / (η · V_bat); the tables use the LDO case at 3.8 V | [D] | `NOTES:research` |
| F.030010-4 | MUNIX sets CLKENA = 1 on both SD hosts (card clock always on, no low-power gating); the host's low-power bit (CLKENA bit 16, A2.18.04) stops the card clock while idle; the loader leaves 0x10001; a busy card needs clock edges to release DAT0, which the host's low-power mode provides during a command | [V munix@8e4d7b4:soc/rknanod/mshc/mshc.c (CLKENA = 1); M REC:M6a 2026-11-30 (loader value); V TRM V1.0 ch. 10 (CLKENA); S SD spec § 4.4] | `CODE:munix@8e4d7b4` · `REC:M6a` · `TRM:RKNANOD-1.0` · `SPEC:SD-PL-3.01` |
| F.030010-5 | Stock muxes GPIO1_0 to I2S1A_CLK at every track start; at munix@8e4d7b4 the I2S driver muxes only GPIO1_1..1_3 and leaves GPIO1_0 alone (the board file lists it never-touch); the DAC plays with the pin held high | [V stock V1.7.8; V munix@8e4d7b4:soc/rknanod/i2s/i2s.c:34; M REC:T24 2026-12-27] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `REC:T24` |
| F.030010-6 | Cards with the clock stopped draw 70-100 µA in standby (relatives' figures; the cards' own facts in A3.06.01, the internal chip's in A3.05.04) | [S rel] | `NOTES:research` |
| F.030010-7 | A full frame is 296 × 240 × 2 = 142,080 bytes | [S display notes; D] | `NOTES:spec-display` |
| F.030010-8 | The SoC's USB HS PHY (its own fact, A2.20.02): active ~2.2 mA (1.2 V) + 0.1 mA (3.3 V) typ; suspend 5 µA + 50 µA max | [V RKNanoD DS V1.8 table 3-7 (prelim)] | `DS:RKNANOD-1.8` |
| F.030010-9 | Pin leakage ≤ ±10 µA per pin (a spec limit, not typical); typical CMOS pad leakage is nA-scale at room temperature, ≈ ×2 per 10 °C | [V RKNanoD DS V1.8 table 3-4 (prelim); S typical leakage] | `DS:RKNANOD-1.8` · `NOTES:research` |
| F.030010-10 | The DesignWare MSHC updates the card clock with an "update clock" command only when the card is not busy (A2.18.04) | [V TRM V1.0 ch. 10] | `TRM:RKNANOD-1.0` |

## 3. Derivation
**D1 — clock pins software can stop** (3.3 V, LDO at 3.8 V):

| pin | frequency | C | P = C·V²·f | I_bat | who listens |
|---|---|---|---|---|---|
| **eMMC CLK (SD NAND), always on** | 50 MHz (19.8 MB/s fits it; 48 MHz in the test images: × 0.96) | 15 pF | 8.2 mW | 2.5 mA | the SD NAND only during commands |
| eMMC CLK at 25 MHz | 25 MHz | 15 pF | 4.1 mW | 1.2 mA | |
| **SDMMC CLK (microSD), always on** | 50 / 25 MHz | 25 pF | 13.6 / 6.8 mW | 4.1 / 2.1 mA | the card only during commands |
| **GPIO1_0 as MCLK out** (stock) | 11.29 / 12.29 MHz (44.1 / 48 k), 22.58 / 24.58 MHz (88.2-192 k) | 15 pF | 2.0 / 4.0 mW | 0.6 / 1.2 mA | **nobody** |
| I2S1 SCLK (64 fs) | 2.82-12.29 MHz | 15 pF | 0.5-2.0 mW | 0.15-0.6 mA | the DAC |
| I2S1 LRCK | 44.1-192 kHz | 15 pF | ≤ 0.03 mW | — | |
| I2S1 SDO (~f_bit / 4) | 64 fs / 4 | 15 pF | 0.1-0.5 mW | ≤ 0.15 mA | |

Gain with both SD clocks gated between transfers and MCLK off the pin: 8.2 + 13.6 + 2-4 mW ≈ **24-26 mW** with 50 MHz cards ≈ **7-8
mA** at the battery; with 25 MHz cards ≈ 13-15 mW ≈ 4 mA; the cards' own standby drop adds to it. C at the low end (10 / 15 pF) ⇒
≈ 40 % smaller (15.6 against 24.8 mW); high end (20 / 40 pF) ≈ 50 % larger (10.9 + 21.8 + 4 = 36.7 mW) [D]. Conditions: 3.3 V IO; × 0.30 at 1.8 V.

**D2 — the LCD bus.** Per full frame: WR one cycle per byte → 142,080 C V²; D0-D7 random data toggle each line with probability ½ per
byte → 8 × ¼ cycle per byte = 2 cycles per byte → 284,160 C V² (a flat colour toggles almost nothing, noise the most); RS, CS a few
cycles. With C = 25 pF, V = 3.3 V: (142,080 + 284,160) × 25e-12 × 10.89 = **116 µJ per frame** [D].

| update | frames/s | P | I_bat |
|---|---|---|---|
| full redraw at the panel rate | 60 | 7.0 mW | 2.1 mA |
| full redraw at 30 fps | 30 | 3.5 mW | 1.1 mA |
| a 40-row band (1/6 frame) at 10 fps | 10 | 0.2 mW | 0.05 mA |
| static screen | 0 | 0 | 0 |

The panel's internal scan (15 mA on) is separate and independent of our writes. If IO1 runs at 1.8 V, × 0.30 (2.1 mW at 60 fps).
This is the electrical argument for dirty-region updates [D].

**D3 — other buses.** I2C (open drain): each low phase dumps C·V² plus V²/R_p during the low time: R_p 4.7 kΩ ⇒ 3.3² / 4.7k = 2.3 mW
while low, ≈ 50 % duty over a 0.12 ms register write (400 kHz) ⇒ ≈ 0.14 µJ per register. DAC reads happen only at level changes,
before unmute and in silence (C-16); even a read every 50 ms would stay below 3 µW, so that rule is about sound, not power. UART
115200 < 0.1 mW. USB PHY: suspended whenever there is no session (F.030010-8) [D].

**D4 — pull-fight current (a pull opposing a driven output).** I_pull = V / R_pull with the SoC's pulls (A2.06.06): 3.3 / 41k = 80 µA
typ against a pull-up; 3.3 / 42k = 79 µA typ against a pull-down (49-100 µA over 68-33 kΩ); 3.6 / 33k = 109 µA worst; 1.8 / 93k = 19 µA.

| pin | pull | driven while playing | fight | current (typ, 3.3 V) |
|---|---|---|---|---|
| POWERHOLD | down | high | always | 79 µA |
| mute GPIO2_1 | up | low (unmuted) | while playing | 80 µA |
| DAC power GPIO2_2 | down | high | DAC on | 79 µA |
| amplifier enable GPIO1_4 | down | high | playing | 79 µA |
| source select GPIO0_12 | up | low (DAC path) | playing | 80 µA |
| GPIO2_14 | up | low while playing (stock, and the working level) | playing | 80 µA |
| Bluetooth enable GPIO2_7 | down | high | Bluetooth on | 79 µA |
| UART1A TX/RX, Bluetooth off | up | driven low (stock, today's code) | Bluetooth off | 2 × 80 µA |
| LCD D0-D7, CS, WR, RS | up | static low bits after a frame | bus rests with low bits | up to 11 × 80 µA, ~0.4 mA typical data |
| backlight GPIO2_4 | down | high during on-time d | lit | 79 µA × d |
| I2S1A pins | down | toggling, ~50 % high | playing | 3 × 40 µA (4 with MCLK) |
| microSD / SD-NAND bus | up | mostly high at idle | small | — |

Sum while playing, screen off, Bluetooth off (its enable pin then does not fight; the UART pins do): 6 fixed pins ≈ 0.48 mA + UART 0.16 +
I2S 0.12-0.16 + LCD 0-0.88 (≈ 0.4 typical) ≈ **0.8-1.7 mA, ≈ 1.2 mA typical** at the IO rails ≈ 0.7-1.5 % (≈ 1 %) of 115 mA; a larger share in a low-power playback mode [D].

**D5 — leakage.** ±10 µA × 56 bonded pins = 0.56 mA worst (spec limit); typical nA-scale; matters only for off and standby budgets;
not measurable per pin by software [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030010-1 | A card clock may be stopped only between commands and only once the card is not busy (the host updates the clock only then, and a busy card needs edges to release DAT0); a running idle clock costs ≈ 1.2-4.1 mA per host (D1). Whether and when to gate, and the per-card fallback, are choices (home: C4.02.02 SD clock gating) | D1; F.030010-4 / -10 | ~1 B per card (the fallback flag) · ~40 B · a register write per transfer · saves ≈ 4-7 mA | ≈ 4-7 mA; Bluetooth in-band noise; a command error if gated mid-command | SETTLED (forced by F.030010-10, D1) |
| R.030010-2 | MCLK on GPIO1_0 has no listener (the DAC clocks from Y2) and costs 0.6-1.2 mA; the board file forbids touching the pin (home: C4.02.03 MCLK and I2S pins) | D1; F.030010-5 | 0 | 0.6-1.2 mA, one emitter near the audio parts | SETTLED (forced by F.030010-5, REC:T24) |
| R.030010-3 | Every byte written to the panel costs ≈ 0.8 nJ (D2): an unchanged frame rewritten costs up to ≈ 2 mA at 60 fps for nothing; what to redraw is decided in C8 (home: C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit) | D2 | 0 (the cost sits in the compositor) | up to ≈ 2 mA | SETTLED (forced by D2) |
| R.030010-4 | When I2S stops, SCLK / LRCK / SDO should become GPIO outputs low rather than be left to the block (no clock power, no back-feed into an unpowered DAC, no pull fight) | D1, D4; A3.00.08 R.030008-4 | 0 · ~20 B · 2 GRF writes per stop · saves the SCLK power | clock power, pull fight, back-feed | SETTLED (forced by A3.00.08 D3, D4 here) |
| R.030010-5 | A USB PHY left active without a session costs up to ≈ 2.3 mA (and up to ~20 mA in some left-over states); suspending it is the lever (home: C4.02.04 USB PHY suspend) | D3; F.030010-8 | 0 · ~20 B · a resume latency on attach · saves 1-20 mA | 1-20 mA | SETTLED (forced by F.030010-8) |
| R.030010-6 | The board description records an estimated C per toggling net so the builder can report the predicted IO power of a product configuration and an added free-running clock is visible (home: C13.09.02 The board and SoC descriptions: every block and every chip with a driver or a written reason) | D1-D2 | 0 on the device · one field per net · build time only · 0 | silent power regressions | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030010-1 | Card clock stopped while the card is still busy after a write | DAT0 stays low until clocks arrive; the next command waits for not-busy with the clock running (the host's low-power mode keeps the clock during a command) | — |
| E.030010-2 | A card that does not tolerate a stopped clock in TRAN | a per-card fallback flag (the Linux driver sets low-power for every SD card; SD 2.0 cards [U]) | T.03.010-B |
| E.030010-3 | IO domains at 1.8 V | gains shrink to ~30 %; the constraints stay | T.03.004-B |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030010-1 | Gate both SD card clocks between transfers (R.030010-1) | 4-7 mA (50 MHz cards), ≈ 3 mA (25 MHz) + the card standby drop | ~1 B per card · ~40 B · a few register writes per transfer | medium (C unknown ±50 %) | T.03.010-B | C4.02.02 SD clock gating |
| O.030010-2 | MCLK off GPIO1_0 (R.030010-2) | 0.6-1.2 mA | 0 | high for "no listener" (REC:T24); medium for size | — (done at munix@8e4d7b4) | C4.02.03 MCLK and I2S pins |
| O.030010-3 | Dirty-region panel updates | ≈ 2 mA at a 60 fps redraw → near 0 static | compositor RAM and code (priced in C8) | high | — | C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit |
| O.030010-4 | Pulls off on non-safety driven outputs | up to ≈ 0.7 mA | 0 · ~20 B · GRF writes per mode change | medium | A3.00.04 R.030004-3 | C4.02.06 Pin table |
| O.030010-5 | USB PHY suspend without a session | 1-20 mA depending on the state left | 0 · ~20 B · a PHY resume latency on attach | medium | [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md) | C4.02.04 USB PHY suspend |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030010-1 | an SD transaction | the clock stopped / started mid-command | command error | retry | change the clock only between commands (F.030010-10) |

## 8. Protection and security
Free-running clocks are emission: a nearby receiver or a probe sees bus activity patterns (when the card is read, not what); nothing
persists. Whether this side channel matters:
C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM — what emissions reveal. No security lever
otherwise.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| What do running SD clocks and the MCLK pin cost? | T.03.010-B | 4-8 mA total saved | < 1 mA: capacitances far smaller; the constraints stay, lower priority | R.030010-1 / -2 priority |
| IO domain voltages | T.03.004-B | 3.3 V | 1.8 V somewhere (switching power × 0.30; the D4 pull currents × 0.24) | every figure here |
| Actual line capacitances | T.03.010-B (inferred from the current) | 15-25 pF | — | scale of D1-D2 |

## 10. Cross-links
- [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md) — the law behind D1-D3.
- [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md) — the card clock and its low-power bit.
- [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md) — the PHY's suspend.
- C4.02.02 SD clock gating — the gating decision.
- C4.02.03 MCLK and I2S pins — the MCLK pin lever.
- C4.02.04 USB PHY suspend — the PHY lever.
- C4.02.06 Pin table — the pull levers.
- A4.01.02 Per-chip power: what each part draws in each state — the measured and derived power of each chip.
- [A3.00.04 Pin table (board view)](04-pin-table.md) — the pulls behind D4.
- [A3.00.07 Clocks and crystals](07-clocks-and-crystals.md) — the same clocks as Bluetooth emitters.
- [A3.00.11 ESD, connectors and EMC](11-esd-connectors-emc.md) — emission.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:spec-display` | AP30 project notes: display and input specification (private, summarised on the AP30 site) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30; munix docs/m6a.md @8e4d7b4 (public) |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
