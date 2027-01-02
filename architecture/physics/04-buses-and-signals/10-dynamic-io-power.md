# A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)

> A1.04.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does a toggling board wire cost, which toggling wires can the kernel stop, and how much battery does that buy?
**Answer.** Each full charge and discharge of a load capacitance C from a supply V takes C·V² from the supply, so a pin toggling with full
cycles at f draws **P = C·V²·f** (a clock: f = its frequency; random data: f ≈ f_bit/4). Through an LDO the battery sees the rail current
unchanged. A running SD card clock costs ≈ 8 mW (SD NAND, 50 MHz, 15 pF) and ≈ 14 mW (microSD, 50 MHz, 25 pF); MCLK driven on GPIO1_0 reaches
nobody (the DAC clocks from its own crystal) and would cost 2-4 mW. Stopping both SD clocks between transfers and keeping MCLK off the pin
gives **≈ 24-26 mW, ≈ 7-8 mA at the battery** (≈ 6-7 % of a 115 mA playback current) with 50 MHz cards. The LCD bus costs ≈ 47-116 µJ per full
frame (≈ 2 mA at 60 frames/s) and nothing for a static picture. Board capacitances and IO voltages are [U]: every figure scales with C and V²
(× 0.30 at 1.8 V).
**Status:** law [S]; sizes [D] on [U] inputs (T.01.417-B, T.01.413-B); constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010410-1 | Each full charge/discharge of C from V takes C·V² from the supply (½CV² stored then dissipated, ½CV² dissipated in the driver while charging). (home: [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../01-cmos-and-logic/01-switching-energy.md)) | [S] | J. Rabaey et al., *Digital Integrated Circuits* 2nd ed. ch. 5 |
| F.010410-2 | C = SoC pad (≈ 3-5 pF) + trace (≈ 0.1 pF/mm on a 4-layer board) + connector/FPC + receiver input (≤ 10 pF for an SD card; 10 pF for a CS43198 pin). Board values unknown; the tables use 15 pF for a short on-board line, 25 pF for a line to a socket or FPC. | [S] / [V] / [U] board | Rabaey ch. 5; CS43198 DS1156F2 t3-11; SD Physical Layer Simplified Specification 3.01 § 6.7 ([S SD301]) |
| F.010410-3 | Battery current: an LDO passes the rail current (I_bat = I_rail); a buck at efficiency η gives I_bat = P/(η·V_bat). The tables use the LDO case at 3.8 V. (home: [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md)) | [D] | [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md) § 3.1 |
| F.010410-4 | The host's CLKENA register has a low-power bit (bit 16) that stops the card clock while the host is idle; the loader leaves 0x10001 (low-power on); munix@8e4d7b4 writes CLKENA = 1 (card clock always running). | [V] / [M REC:M6a 2026-11-30] / [V code] | RKNanoD TRM V1.0 ch. 10-11 (CLKENA); REC:M6a; munix@8e4d7b4:soc/rknanod/mshc/mshc.c:239 |
| F.010410-5 | The SD spec allows the clock to stop while idle; a busy card needs clock edges to release DAT0 (the host's low-power mode provides them while a command is issued). | [S SD301] | SD Physical Layer Simplified Specification 3.01 § 4.4 |
| F.010410-6 | GPIO1_0 can carry I2S1A_CLK (MCLK out). Stock muxes it at every track start; munix@8e4d7b4's I2S driver muxes GPIO1_1..1_3 only, not GPIO1_0; the board description lists GPIO1_0 as never-touch "charge control"; the CS43198 plays with the pin not driven (it clocks from its crystal Y2). | [V stock V1.7.8 code] / [V code] / [M REC:T24 2026-12-27, one unit] | stock firmware (analysed); munix@8e4d7b4:soc/rknanod/i2s/i2s.c:34-36, boards/ap30/board.toml:32; REC:T24 |
| F.010410-7 | Internal SD NAND DMA read 19.8 MB/s (fits 50 MHz High Speed). | [M REC:M6b 2026-11-30, one unit] | REC:M6b |
| F.010410-8 | USB PHY analog supply: HS active ≈ 2.2 mA (1.2 V) + 0.1 mA (3.3 V) typ; suspend 5 µA + 50 µA max. | [V prelim] | RKNanoD DS V1.8 t3-7 |
| F.010410-9 | A full frame is 296 × 240 × 2 = 142,080 bytes (296 × 240 pixels at 16 bit). (home of the panel size: [A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md)) | [S] (our own display description) + [D] arithmetic | [A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md) |
| F.010410-10 | Cards draw less with the clock stopped: 70-100 µA standby on relatives. Gap: no datasheet of the AP30's SD NAND or of a given microSD states its clock-stopped current. | [S rel: SD NAND / microSD datasheets of other parts] | vendor datasheets of comparable SD NAND parts |
| F.010410-11 | The host updates the card clock with an "update clock" command only when the card is not busy. (home: [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md)) | [V] | RKNanoD TRM V1.0 ch. 10 (CMD update_clock_registers_only) |

## 3. Derivation

### 3.1 The law on a pin
P = C·V²·f (F.010410-1); for random data each line toggles with probability ½ per bit, i.e. a full cycle every 4 bits on average: f ≈ f_bit/4
[D]. Energy per transition is independent of speed; power depends on f only through the number of transitions per second.

### 3.2 Clock pins the kernel can stop (C from F.010410-2, V = 3.3 V [U])

| Pin | Frequency | C | P | I_bat (LDO) | Who listens |
|---|---|---|---|---|---|
| eMMC CLK (SD NAND), always on | 50 MHz | 15 pF | 8.2 mW | 2.5 mA | the SD NAND only during commands |
| eMMC CLK at 25 MHz | 25 MHz | 15 pF | 4.1 mW | 1.2 mA | |
| SDMMC CLK (microSD), always on | 50 / 25 MHz | 25 pF | 13.6 / 6.8 mW | 4.1 / 2.1 mA | the card only during commands |
| GPIO1_0 as MCLK | 11.29 / 12.29 MHz (44.1/48 k), 22.58 / 24.58 MHz (88.2-192 k) | 15 pF | 2.0 / 4.0 mW | 0.6 / 1.2 mA | **nobody** (F.010410-6) |
| I2S1 SCLK (64 fs) | 2.82-12.29 MHz | 15 pF | 0.5-2.0 mW | 0.15-0.6 mA | the DAC |
| I2S1 LRCK | 44.1-192 kHz | 15 pF | ≤ 0.03 mW | — | |
| I2S1 SDO (≈ f_bit/4) | 64 fs / 4 | 15 pF | 0.1-0.5 mW | ≤ 0.15 mA | |

*Gain* [D]: both SD clocks stopped between transfers and MCLK off the pin: 8.2 + 13.6 + 2-4 mW ≈ **24-26 mW ≈ 7-8 mA at the battery** (LDO
rails), ≈ 6-7 % of a 115 mA playback current; with 25 MHz cards ≈ 13-15 mW ≈ 4 mA. Cards also draw less with the clock stopped (F.010410-10).
Sensitivity: C at the low end (10/15 pF) ≈ −40 %; at the high end (20/40 pF) ≈ +60 %. *Breaks if:* the IO rails are bucks (divide by
η·V_bat/V_rail), or a domain runs at 1.8 V (× 0.30).
*A second estimate of the same law* gives 5.2-21 mW per SD host (48 MHz, 10-40 pF, 3.3 V) and 0.37-1.5 mW for MCLK (assuming a 1.8 V pin);
the per-host values above lie inside that range; for MCLK the 1.8 V assumption is contradicted by the IO2 = 3.3 V derivation
([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md) § 3.1), so the 2-4 mW above stands. [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../01-cmos-and-logic/01-switching-energy.md) keeps the wider range as F.010101-20. T.01.417-B settles C.

### 3.3 The LCD bus (i8080, 11 lines)
Per full frame: WR one full cycle per byte → 142,080 C·V²; D0-D7 random data, each line toggling with probability ½ per byte → 8 × ¼ cycle per
byte = 2 cycles per byte → 284,160 C·V²; RS and CS a few cycles per frame. With C = 25 pF, V = 3.3 V: (142,080 + 284,160) × 25 pF × 10.89 V² =
**116 µJ per frame** [D].

| Update | Frames/s | P | I_bat (LDO) |
|---|---|---|---|
| full redraw at the panel rate | 60 | 7.0 mW | 2.1 mA |
| full redraw at 30 frames/s | 30 | 3.5 mW | 1.1 mA |
| a 40-row band (1/6 frame) at 10 frames/s | 10 | 0.2 mW | 0.05 mA |
| static screen | 0 | 0 | 0 |

Counting ≈ 3·C·V² per random byte with C = 10-20 pF gives 47-93 µJ per frame (2.8-5.6 mW at 60 frames/s) ([A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](07-i8080-parallel-bus.md)
§ 3.6): the same law with a different C and transition count; the two bracket the real value [D]. The panel's internal scan (≈ 15 mA on,
[A3.07.08 JD9853 panel: energy](../../board/07-jd9853-panel/08-energy.md)) is separate and independent of our writes. At 1.8 V IO: × 0.30 (2.1 mW at 60 frames/s). **Consequence:** the bus costs nothing
for an unchanged picture; dirty-region updates remove most of it — an electrical argument for partial updates.

### 3.4 Other buses
- **I2C (open drain):** each low phase dumps C·V² plus V²/R_p while low: 3.3²/4.7 kΩ = 2.3 mW while low, ≈ 50 % duty during a 0.12 ms register
  transfer → ≈ 0.14 µJ per register; polling DAC status every 50 ms would cost < 3 µW [D] ([A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md) § 3.6).
- **UART1A at 115200:** ≤ 11.5 kB/s → < 0.1 mW.
- **USB HS PHY:** its own analog currents (F.010410-8); suspending it whenever VBUS is absent or USB unused saves ≈ 1-20 mA depending on the
  state it is left in [D].

### 3.5 Emission side
Every running clock is also an emitter; harmonics of 24 / 24.576 / 25 / 50 MHz fall in the 2.4 GHz band ([A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../05-esd-latchup-emc/03-emc-and-coexistence.md)). Stopping a clock saves
its power and its emission at once [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010410-1 | A running card clock costs C·V²·f whether or not a command is in flight; the host's low-power bit stops it between commands and the SD protocol allows that (F.010410-4/5). Whether and when to use it, and the per-card fall-back to a running clock, is the lever's choice: C4.02.02 SD clock gating, [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md). | § 3.2; F.010410-4, F.010410-5 | RAM ≈ 1 B per card (fall-back flag) · code ≈ 30 B [D] · cycles 0 per command (the host restarts the clock itself) · battery: saves ≈ 4-7 mA | ≈ 4-7 mA wasted; in-band emission | WORKING |
| R.010410-2 | MCLK on GPIO1_0 reaches no listener (the DAC runs from its crystal) and the board lists that pin as "charge control": it is not routed there. An exception for the USB-DAC mode waits on an open decision; the lever: C4.02.03 MCLK and I2S pins. | § 3.2; F.010410-6 | RAM 0 · code 0 · cycles 0 · battery: saves 0.6-1.2 mA | 0.6-1.2 mA; an emitter near audio; a possible conflict with "charge control" | an open decision |
| R.010410-3 | Energy is per transition: a panel write of unchanged pixels costs its full energy. What to skip: C8.01.01 Panel shadows: the shadow is the only truth, C4.02.03 MCLK and I2S pins. | § 3.3 | RAM: dirty-region state [U] · code [U] · cycles [U] · battery: saves ≈ 2 mA at 60 frames/s | ≈ 2 mA at 60 frames/s for nothing | SETTLED (forced by F.010410-1) |
| R.010410-4 | A stopped I2S still toggles if its pins stay muxed to a running block, and a pull fights a static level: when I2S stops, SCLK/LRCK/SDO become GPIO outputs low. The lever: C4.02.03 MCLK and I2S pins. | § 3.2; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md) § 3.2 | RAM 0 · code ≈ 20 B · cycles: 2 GRF stores per stop/start · battery: saves 0.5-2 mW + pull fight | clock power + pull fight | SETTLED (forced by F.010410-1) |
| R.010410-5 | The USB PHY draws its analog currents until suspended (F.010410-8): it is suspended when no USB session is active. The lever: C4.02.04 USB PHY suspend. | § 3.4 | RAM 0 · code ≈ 20 B · cycles: a few APB stores per session change · battery: saves up to ≈ 20 mA | up to ≈ 20 mA | SETTLED (forced by F.010410-8) |
| R.010410-6 | A new free-running clock is invisible in code review but costs C·V²·f: the board description records an estimated C per toggling net so the builder can report a configuration's predicted IO power. The builder: C13.00.01 Hardware facts for code generation. | § 3.1 | RAM 0 (build time) · code 0 on the device · cycles 0 · battery 0 | silent energy regressions | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010410-1 | Card clock stopped while the card is still busy after a write | DAT0 stays low until clocks arrive; the next command waits for not-busy with the clock running (the low-power mode keeps the clock during a command) | — |
| E.010410-2 | A card that does not tolerate a stopped clock in the transfer state | per-card fall-back flag ([U] for SD 2.0 cards; common hosts set low-power for every SD card [S]) | — |
| E.010410-3 | A 1.8 V IO domain | gains × 0.30; the rules stay | T.01.413-B |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010410-1 | SD clocks gated when idle (both hosts) | battery ≈ 22 mW / ≈ 6.6 mA with 50 MHz cards; ≈ 11 mW with 25 MHz [D, C U] | RAM ≈ 1 B per card · code ≈ 30 B · cycles 0 · battery: the gain; a wait-not-busy rule | C4.02.02 SD clock gating | PENDING T.01.417-B |
| O.010410-2 | MCLK off the pin | battery 2-4 mW / 0.6-1.2 mA [D] | RAM 0 · code 0 · cycles 0 · battery: the gain | C4.02.03 MCLK and I2S pins | WORKING |
| O.010410-3 | Dirty-region panel updates | battery up to 7 mW vs a full redraw at 60 frames/s [D] | RAM: region state [U] · code [U] · cycles: region tracking [U] · battery: the gain | C8.01.01 Panel shadows: the shadow is the only truth | WORKING |
| O.010410-4 | I2S pins low when stopped | battery ≈ 0.5-2 mW + pull fight [D] | RAM 0 · code ≈ 20 B · cycles: 2 GRF stores per stop/start · battery: the gain | C4.02.03 MCLK and I2S pins | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010410-1 | none if clocks start and stop between commands | the host updates the clock only when the card is not busy (F.010410-11) | — | — | stop and start only between commands |
| C.010410-2 | a write's completion | the clock stopped while the card is busy → the next command too early | busy not released | wait for not-busy with the clock running | E.010410-1 rule (C6.01.04 Every storage wait is bounded, and waits sleep) |

## 8. Protection and security

Free-running clocks reveal bus activity to a nearby receiver or probe (when the card is read, not what); judged in C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM. A program that
could keep clocks running or redraw at full rate could drain the battery: power state is a kernel-owned resource (C4.00.01 Stated shares, summed by the kernel: the principle for every run-time resource) and per-task
energy accounting attributes it. Persistence: none (the drain stops with the program).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What do running SD clocks and the MCLK pin cost? | T.01.417-B: full cell on a USB meter (or mV drop over 30 min), screen off, playing: CLKENA 1 vs low-power on both hosts; then MCLK on GPIO1_0 vs GPIO | 4-8 mA total saved | < 1 mA: capacitances far smaller than assumed; rules stay, lower priority | the priority of O.010410-1/2 |
| IO domain voltages | T.01.413-B | 3.3 V | 1.8 V somewhere: × 0.30 | all tables |

## 10. Cross-links

- **Up:** [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../01-cmos-and-logic/01-switching-energy.md) — αCV²f inside the chip, the same law; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md) — pad capacitance and pull fights.
- **Down:** C4.02.02 SD clock gating — the SD clock-gating lever; C4.02.03 MCLK and I2S pins — MCLK and IO pin states as levers; C4.02.04 USB PHY suspend — USB PHY suspend;
  [A3.00.10 IO power (what toggling and fighting pins cost)](../../board/00-board/10-io-power.md) — the board's IO power instance; [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md) — the host's clock control and low-power bit.
- **Sideways:** [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](07-i8080-parallel-bus.md) — the panel bus's energy per byte; [A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../05-esd-latchup-emc/03-emc-and-coexistence.md) — running clocks as
  emitters in the 2.4 GHz band; [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](../08-energy-storage-and-heat/02-capacity-math.md) — turning mA into minutes of battery.

## 11. Sources

- J. Rabaey, A. Chandrakasan, B. Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 5 ([S]); SD Physical Layer Simplified Specification 3.01
  § 4.4, § 6.7 (not held: [S SD301]).
- CS43198 DS1156F2 t3-11; RKNanoD DS V1.8 t3-7 (preliminary); RKNanoD TRM V1.0 ch. 10-11.
- Device records REC:M6a, REC:M6b, REC:T24 (munix@8e4d7b4: tests/results/); munix@8e4d7b4: soc/rknanod/mshc/mshc.c:239,
  soc/rknanod/i2s/i2s.c:34-36, boards/ap30/board.toml:32.
