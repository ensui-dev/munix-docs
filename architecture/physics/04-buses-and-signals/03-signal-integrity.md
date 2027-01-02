# A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited

> A1.04.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** When does a board wire stop being a simple node, and which of this board's buses are limited by timing margins, pull-ups or
switching noise rather than by software?
**Answer.** A line needs termination when its round trip exceeds the edge's rise time: l_crit ≈ t_r / (2·t_pd) ≈ 70 mm for a 1 ns edge on
FR-4. The board is 42.6 × 56.6 mm, so its lines are **electrically short** (lumped): nothing to terminate, but ringing on the panel FPC and
crosstalk remain. What limits the buses is load capacitance, pull-up strength and the timing budget. The tightest case is an SD read at
50 MHz: ≈ **2 ns** of margin and no sample-phase tuning on this host, so heat or a low battery can turn it into CRC errors (detected by the
SD protocol). I2S has ≈ 25 ns. The panel bus is guaranteed only inside its datasheet minima, which hold at 25 °C and IOVCC 1.8 V; its 8
data lines switching together can bounce ground by ≈ 0.16 V [D, inputs U].
**Status:** WORKING (board values [U]; SD numbers [S SD301], spec not read first-hand).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010403-1 | Propagation on FR-4 ≈ 5.9 ps/mm (outer microstrip) to ≈ 7 ps/mm (inner stripline). | [S] | H. Johnson, M. Graham, *High-Speed Digital Design* (1993) ch. 5 |
| F.010403-2 | The AP30 board measures 42.6 × 56.6 mm; on-board routes ≤ ~50 mm; the panel FPC adds a few cm. (home: [A3.00.09 Signal integrity](../../board/00-board/09-signal-integrity.md)) | [M photo, one unit] | board photographs |
| F.010403-3 | The RKNanoD pads have **no drive-strength or slew-rate register**; pad rise time is not stated (≈ 1 ns assumed). (home: [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md)) | [V absence] / [U] t_r | RKNanoD TRM V1.0 ch. 4 (GRF); RKNanoD DS V1.8 t3-3 |
| F.010403-4 | SD host: a DesignWare-class MSHC with no sample/drive phase registers and no tuning; no UHS (no 1.8 V signalling, no CMD11). High Speed = 50 MHz card clock with divider 0. (home: [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md)) | [V absence] / [S] (IP class) | RKNanoD TRM V1.0 ch. 10 (SDMMC), ch. 11 (EMMC) register maps |
| F.010403-5 | Internal SD NAND read 19.8 MB/s by DMA, above the 12.5 MB/s ceiling of a 25 MHz 4-bit bus, so it runs at 50 MHz. | [M REC:M6b 2026-11-30, one unit] + [D] | REC:M6b |
| F.010403-6 | SD High Speed (≤ 50 MHz): card output delay t_ODLY ≤ 14 ns, output hold t_OH ≥ 2.5 ns; card input set-up t_ISU ≥ 6 ns, hold t_IH ≥ 2 ns; bus capacitance per line ≤ 40 pF; pull-ups on CMD and DAT0-3 of 10-100 kΩ; card VDD 2.7-3.6 V. Default Speed ≤ 25 MHz. | [S SD301] (not read first-hand) | SD Physical Layer Simplified Specification 3.01 § 6.7 |
| F.010403-7 | SDMMC and eMMC CMD/DAT pads have built-in pull-ups 33-62 kΩ at 3.3 V (inside the SD spec's 10-100 kΩ window). | [V prelim] | RKNanoD DS V1.8 t2-2, t3-3 |
| F.010403-8 | CMOS gate delay grows ≈ 0.3 %/°C. (home: [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md)) | [S] | N. Weste, D. Harris, *CMOS VLSI Design* 4th ed. § 7.5 |
| F.010403-9 | CS43198 serial port (slave): SCLK ≤ 24.58 MHz, high and low ≥ 16 ns each; SDIN and LRCK set-up ≥ 10 ns, hold ≥ 5 ns; stated at TA = +25 °C, CL = 60 pF, VL = 1.8 V ("parameters can vary with VL"). Stock inverts the SCLK polarity in the DAC. (home: [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)) | [V] / [V stock V1.7.8 code] | CS43198 DS1156F2 t3-18 p. 21; stock firmware (analysed) |
| F.010403-10 | JD9853 8080 write: cycle t_wc ≥ 66 ns, WR low and high ≥ 15 ns each, data set-up / hold ≥ 10 ns, CS set-up ≥ 15 ns, edges t_r ≤ 15 ns; stated at TA = 25 °C, IOVCC = 1.8 V, VCI = 2.8 V. IOVCC range 1.65-3.3 V; the AP30's IOVCC [U]. (home: [A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md)) | [V prelim] / [U] | JD9853 V1.01 § 10.3.1 p. 157, § 10.2 |
| F.010403-11 | Every strobe setting drew correctly at 200 MHz on one unit, 1/1/1 included (≈ 33 ns per byte, half the datasheet cycle). | [M REC:M4D 2026-11-25, 200 MHz, one unit, room temperature] | REC:M4D |
| F.010403-12 | USB HS: 480.00 Mb/s ± 500 ppm (unit interval 2.083 ns). The D± switch (SGM7227 class): R_ON 5 Ω typ, 8 Ω max at 25 °C, 9 Ω max at −40…85 °C (VCC 3.0 V, 8 mA); −3 dB bandwidth 500 MHz (CL 5 pF); break-before-make 0.5 / 4 / 8 ns min / typ / max; channel skew 130 ps. (home: [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md)) | [V] | USB 2.0 § 7.1.11, t7-3; SGM7227 DS Rev B.2 p. 4 |
| F.010403-13 | UART1A to the Bluetooth chip runs 115200 8N1: bit time 8.7 µs. | [V stock V1.7.8 code] | stock firmware (analysed) |

## 3. Derivation

### 3.1 Lumped or transmission line
*Statement.* A line is lumped while its round trip 2·l·t_pd is shorter than the edge: l_crit ≈ t_r / (2·t_pd). With t_r = 1 ns [U,
F.010403-3] and t_pd = 7 ps/mm [S]: l_crit ≈ 1 / (2 × 0.007) ≈ **70 mm** [D]. *Consequence:* all on-board routes (≤ 50 mm, F.010403-2) are
lumped; no termination is needed; the FPC's few cm are near the limit, so the panel bus can ring. *Breaks if:* pad edges are much faster
(t_r = 0.3 ns gives l_crit ≈ 21 mm; long SD and FPC routes would then reflect).

### 3.2 SD read timing budget at 50 MHz
*Statement.* margin = T − t_ODLY − 2·t_flight − t_su,host − t_skew.
*Inputs:* T = 20 ns (50 MHz); t_ODLY ≤ 14 ns [S SD301]; t_flight ≈ 0.3 ns for 50 mm [D from F.010403-1]; t_su,host 2-4 ns [S general; U for
this pad]; t_skew ≈ 0.5 ns [U]. *Result:* margin ≈ 20 − 14 − 0.6 − 3 − 0.5 ≈ **2 ns** [D]. At 25 MHz (T = 40 ns): ≈ **22 ns**.
*Consequences:* (a) the 50 MHz window is narrow and this host has no tuning knob (F.010403-4); (b) heat (+0.3 %/°C delay, F.010403-8) and
supply sag eat it: a card that works at 25 °C can give CRC errors hot or on a low battery; (c) t_ODLY is a maximum: real cards are often
faster [S], cheap cards near the limit exist [U]. *Breaks if:* the host set-up is well below 3 ns (more margin), or the host samples on a
delayed edge (whether any hold or delay setting affects input sampling is [U]).

### 3.3 Pull-ups on the SD bus
If the board has no external pull-ups [U], the built-in 33-62 kΩ ones (F.010403-7) are the bus's required pull-ups (inside 10-100 kΩ); so the
pulls on CMD and DAT0-3 must stay enabled, also with no card inserted (a floating bus picks up noise and the insertion transient).

### 3.4 I2S margin
Fastest case: 192 kHz × 64 = 12.288 MHz SCLK, period 81 ns; the SoC launches on one edge, the DAC latches on the other (inverted polarity,
F.010403-9): ≈ 40 ns half period against 10 + 5 ns needed → **margin ≈ 25 ns** [D]. The DAC's figures hold at 25 °C and VL 1.8 V with 60 pF;
even doubled they fit. I2S timing is not a constraint; the voltage-level question is ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md), [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md)).

### 3.5 Panel bus: margin and ground bounce
*Margin.* The JD9853's minima are the only published guarantee, and they are stated for 25 °C and IOVCC 1.8 V (F.010403-10): a typical part
at room temperature with IOVCC above 1.8 V is faster [S], which is why every setting drew right on one unit (F.010403-11). Margin is lost
cold or hot, at a low IO rail, with a different panel batch [D]. So the only setting a design can call safe without a device measurement is
the smallest one inside the datasheet minima at the current hclk; the legal field values per hclk are derived in [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](07-i8080-parallel-bus.md).
*Simultaneous switching.* 8 data lines switching together into ≈ 25 pF each with t_r ≈ 2 ns: i = C·dV/dt = 25 pF × 3.3 V / 2 ns ≈ 41 mA per
line, 330 mA total for 2 ns; through ≈ 1 nH of shared ground return: L·di/dt ≈ 1e-9 × 0.33 / 2e-9 ≈ **0.16 V** [D, inputs U]. It shows as a
glitch on WR (a false strobe = a duplicated byte = a shifted image) when the strobe edge sits close to the data edges; wider strobes (set-up
and hold ≥ 2 bus clocks) separate the edges in time. *Breaks if:* the ground return inductance is much smaller (solid plane, several ground
pins on the FPC: [U]).

### 3.6 USB HS through the switch
Rise time of the switch alone: t_r = 0.35 / BW = 0.70 ns; with a 500 ps HS edge, root-sum-square 0.86 ns = 41 % of the 2.083 ns unit
interval; reflection at a 45 + 9 Ω end: Γ = 9/99 ≈ 0.09 (36 mV of a 400 mV edge, under the 100-150 mV squelch); 130 ps skew = 6 % of a unit
interval [D from F.010403-12]. Stock enables HS pre-emphasis to compensate. The full derivation: [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](06-usb-hs-fs-signalling.md).

### 3.7 UART
At 8.7 µs per bit, rise times are irrelevant [D]. The UART's electrical issue is back-powering ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md)), its timing issue the baud
budget ([A1.04.05 UART electrical: oversampling tolerance, idle level, and framing by silence](05-uart-electrical.md)).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010403-1 | SD at 50 MHz has ≈ 2 ns of margin and no tuning: identification must run at ≤ 400 kHz, data at 25 MHz until CMD6 reports High Speed support and success, and a card that gives CRC errors at 50 MHz must be runnable at 25 MHz. The threshold (two CRC errors in a short window), the scope of the fall-back (that card until re-insertion; the internal SD NAND until the next boot) and the record: [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md), C6.01.03 The hard command allow-list. | § 3.2 | RAM ≈ 4 B per card (flag + counter) [D] · code ≈ 100 B [D] · cycles 0 per block (a counter on the error path) · battery 0; the fall-back costs ≈ 12 vs 20 MB/s peak, still ≫ audio (192 kHz / 24-bit stereo = 1.15 MB/s) | CRC storms hot or at low battery | WORKING |
| R.010403-2 | SD CMD/DAT0-3 pulls always on, on both hosts, with or without a card (they may be the bus's only pull-ups). The pin set-up: [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md), [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../../chip/06-grf/02-pin-mux-and-pulls.md). | § 3.3 | RAM 0 · code 0 · cycles 0 · battery ≈ 0 with the lines idle high (a pull draws only when a line is low: 3.3 V / 33-62 kΩ = 53-100 µA per low line while the bus is active) | floating bus, false insertion edges, noise into the card | WORKING |
| R.010403-3 | Panel strobe: the datasheet minima (t_wc ≥ 66 ns, WR low/high ≥ 15 ns, set-up/hold ≥ 10 ns at 25 °C, IOVCC 1.8 V) are the only guarantee across temperature, IO rail and panel batch; a setting below them (stock's 1/2/1 at 200 MHz, 1/1/1) has margin only as measured on one unit at room temperature. So the default is the smallest setting inside the minima at the current hclk; a faster one is allowed only per unit after a soak test at temperature and low battery. The choice and the soak: C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option. | § 3.5; F.010403-10, F.010403-11 | RAM 0 · code 0 · cycles: the panel flush at the in-spec setting is longer (67.5-72.9 ns instead of 32.5-37.5 ns per byte: 9.6-10.4 ms instead of 4.6-5.3 ms for a 296 × 240 × 16-bit frame by DMA, CPU free; [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](07-i8080-parallel-bus.md) § 3.2) [D] · battery [U] (a longer active panel-bus time per frame) | shifted images, wrong pixels (recoverable by a redraw) | OPEN C-48 |
| R.010403-4 | USB HS through the switch uses 41 % of the unit interval before the cable: HS amplitude, pre-emphasis and bias stay at the stock values. The setting: C9.01.01 USB at the wire: connector, signalling consequences, the 7227 switch, the UART0 bypass. | § 3.6 | RAM 0 · code 0 · cycles 0 · battery 0 | eye-mask violation: HS link errors | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010403-1 | Card with t_ODLY close to 14 ns, hot device, low battery | CRC errors at 50 MHz only → runs at 25 MHz (R.010403-1) | T.01.408-D |
| E.010403-2 | Card answers CMD6 "High Speed" but is out of spec | same | T.01.408-D |
| E.010403-3 | Panel bus below the datasheet minima, cold | wrong pixels or a shifted image; recover by a redraw; never corrupts persistent data | T.03.009-W |
| E.010403-4 | ESD on the FPC | see [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../05-esd-latchup-emc/01-esd.md) | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010403-1 | Keep 50 MHz on cards that pass, fall back per card | full High Speed rate (≈ 20 vs 12 MB/s) where safe | RAM ≈ 4 B per card · code ≈ 100 B · cycles 0 per block · battery: shorter active transfers at 50 MHz [U] | [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md) | WORKING |
| O.010403-2 | Scan-matched or wider panel strobe | separates data and WR edges (less ground-bounce risk); tear-free pacing | RAM 0 · code ≈ 0 · cycles: a longer flush (CPU free with DMA) · battery [U] | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010403-1 | an SD data block in transfer | bit errors at the sampling edge | CRC16 per data line; a write with a CRC error is rejected by the card (CRC status token) [S SD301] | retry / fall back | R.010403-1 |
| C.010403-2 | an SD command frame | a corrupted command that still passes CRC7 by chance (wrong address) | none: 2^−7 per corrupted frame with random errors [D: CRC7 catches every error below its Hamming distance, random patterns with 1 − 2^−7] | none after the fact | keep the error rate low (fall back); command allow-list (C6.01.03 The hard command allow-list) |
| C.010403-3 | a DAC or RTC register | a corrupted I2C byte: I2C has no error detection (only ACK) [S UM10204] | read-back ([A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)) | rewrite | [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md) constraints |
| C.010403-4 | panel registers (orientation, gamma, sleep) or an image | a corrupted command byte on the i8080 bus (no detection, no read-back line wired [U]) | none | periodic re-assert (C10.05.03 Configuration scrubbing) | R.010403-3 |

## 8. Protection and security

A free-running clock or bus is an emitter: a probe or nearby receiver sees activity patterns (when the card is read, not what); judged in
C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM. Signal-integrity faults are accidents, not attacks; an attacker with a probe on the board already has full physical access
(C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix). Nothing here is a security boundary. Persistence: none (a corrupted transfer is detected or lasts until rewritten).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| SD CRC margin at 50 MHz | T.01.408-D: read 1 GiB from card and SD NAND at 50 MHz, (a) room temperature, full battery; (b) after 20 min of load, warm, ≈ 3.5 V | 0 errors | errors only in (b) | whether the fall-back of R.010403-1 is needed in practice |
| Panel strobe margin below the datasheet | T.03.009-W: soak at 1/2/1 cold and at low battery | no wrong pixel | errors at 1/2/1 → the in-spec default stays everywhere | R.010403-3 per-unit exception |
| The panel's IOVCC (which rail, which voltage) | T.01.413-B (DC voltage on the IO-domain decoupling capacitors, panel rail included) | 1.8 V or 3.3 V ≤ 3.3 V | > 3.3 V: outside the JD9853 range | which timing column applies; the IOVCC limit |
| Pad rise time and board capacitances | none direct (needs a scope) | — | — | scales § 3.1, § 3.5 and [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](10-dynamic-io-power.md) |

## 10. Cross-links

- **Up:** [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md) — the pad facts: no drive-strength or slew control, the pull values; [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](../01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md) — set-up and hold at corners;
  [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) — how delay moves with process, voltage and temperature.
- **Down:** [A3.00.09 Signal integrity](../../board/00-board/09-signal-integrity.md) — the board instance of these budgets; [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md) — the MSHC clock dividers and the 25/50 MHz steps;
  C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option — the panel bus timing policy and the soak test; C9.01.01 USB at the wire: connector, signalling consequences, the 7227 switch, the UART0 bypass — the USB connector and switch settings.
- **Sideways:** [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md) — pull-up rise times on the I2C bus; [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](06-usb-hs-fs-signalling.md) — the USB eye through the switch; [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](07-i8080-parallel-bus.md) — legal strobe
  fields per hclk; [A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](../09-mathematics/04-error-detection-codes.md) — what CRC7 and CRC16 detect.

## 11. Sources

- H. Johnson, M. Graham, *High-Speed Digital Design* (Prentice Hall, 1993); N. Weste, D. Harris, *CMOS VLSI Design* 4th ed.
- SD Association, *SD Physical Layer Simplified Specification* 3.01 § 6.7 (not held: [S SD301]).
- RKNanoD TRM V1.0 ch. 4 (GRF), ch. 10-11 (SDMMC, EMMC); RKNanoD DS V1.8 t2-2, t3-3 (preliminary).
- CS43198 DS1156F2 t3-18 p. 21; JD9853 Preliminary V1.01 § 10.2, § 10.3.1 p. 157; SGM7227 DS Rev B.2 p. 4; USB 2.0 § 7.1.11, t7-3;
  NXP UM10204 (I2C-bus specification).
- Device records REC:M4D, REC:M6b (munix@8e4d7b4: tests/results/); munix@8e4d7b4: boards/ap30/screen/screen.c:14, soc/rknanod/vop/vop.c:35.
