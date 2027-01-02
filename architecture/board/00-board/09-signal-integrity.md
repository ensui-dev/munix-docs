# A3.00.09 Signal integrity

> A3.00.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what limits the board's buses electrically (SD, I2C, I2S, panel, UART, USB), and with how much margin?
**Answer:** every on-board line is electrically short (lumped: l_crit ≈ 70 mm vs ≤ ~50 mm routes), so reflections do not matter;
load capacitance, pull-up strength and timing budgets do. Margins: **SD at 50 MHz ≈ 2 ns** read margin with no tuning knob on this
host (25 MHz: ≈ 22 ns); **I2C** needs external pull-ups ≲ 10 kΩ (the SoC's 41 kΩ alone gives ≈ 1 µs rise, outside Fast mode), and
the field-proven 400 kHz shows they exist; **I2S** ≈ 25 ns margin at 192 kHz (not a constraint; the level question is, A3.00.08);
the **panel bus** draws right at 33-38 ns per byte on one board at room temperature against a 66 ns minimum specified at 25 °C and
IOVCC 1.8 V, with a ground-bounce risk of false strobes; **UART** is irrelevant at 115200; **USB** through the 7227 switch enumerates
at high speed. Detection: SD has CRCs, I2C and the panel bus have none.
**Status:** WORKING; the panel bus default WORKING C-48.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030009-1 | Propagation on FR-4 ≈ 5.9 ps/mm (outer microstrip) to ≈ 7 ps/mm (inner stripline); termination is needed when the round trip exceeds the rise time: l_crit ≈ t_r / (2 · t_pd) | [S standard PCB references] | `NOTES:research` |
| F.030009-2 | Board 42.6 × 56.6 mm; on-board routes ≤ ~50 mm; the panel FPC adds a few cm; the SoC pad rise time is [U] (~1 ns assumed); the SoC has no drive-strength control | [M photo; V TRM V1.0 (absence)] | `BOARD:recon` · `TRM:RKNANOD-1.0` |
| F.030009-3 | SD hosts: DesignWare MSHC of the old Rockchip class: no sample / drive phase registers, no tuning, `use_hold_reg` = 1, no UHS (no 1.8 V, no CMD11); High Speed 50 MHz = 50 MHz CIU clock, divider 0 (the host's own facts: A2.18.03, A2.18.04) | [S project notes (storage spec, vendor BSP comparison)] | `NOTES:spec-storage` |
| F.030009-4 | The internal SD NAND reads 19.8 MB/s by DMA, above the 12.5 MB/s ceiling of a 25 MHz 4-bit bus ⇒ it runs above 25 MHz (48 MHz in the test images, A2.18.04) | [M REC:M6b 2026-11-30; D] | `REC:M6b` |
| F.030009-5 | SD spec: Default Speed ≤ 25 MHz; High Speed ≤ 50 MHz with card output delay t_ODLY ≤ 14 ns, output hold t_OH ≥ 2.5 ns, card input set-up t_ISU ≥ 6 ns, hold t_IH ≥ 2 ns; bus capacitance per line (host + bus + card) ≤ 40 pF; pull-ups on CMD and DAT0-3 of 10-100 kΩ; card VDD 2.7-3.6 V | [S SD spec, to be checked against the document before quoting as V] | `SPEC:SD-PL-3.01` |
| F.030009-6 | The SDMMC and eMMC data / command pads have built-in pull-ups of 33-62 kΩ at 3.3 V (inside the 10-100 kΩ window; the SoC's pad fact, A2.06.06); external pull-ups [U] | [D from F.020606-7; V RKNanoD DS V1.8 table 2-2 (pull direction)] | `DS:RKNANOD-1.8` |
| F.030009-7 | I2C: t_r(30-70 %) = 0.8473 · R_p · C_b; Standard mode ≤ 1000 ns, Fast mode ≤ 300 ns; C_b ≤ 400 pF; minimum R_p = (V_DD − V_OL) / I_OL = (3.3 − 0.4) / 3 mA = 967 Ω | [S NXP UM10204 (no copy on file)] | `NOTES:research` |
| F.030009-8 | Stock runs the DAC bus at 400 kHz, and so does the player at munix@8e4d7b4; the M7a test image used 100 kHz; a NAK leaves the SoC's I2C controller unusable until the block is reset | [V stock V1.7.8; V munix@8e4d7b4:services/player/player.c SCL_HZ; M REC:M7a 2026-11-30 runs R1 / R2] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `REC:M7a` |
| F.030009-9 | Standard bus recovery: up to nine SCL pulses until SDA is released, then a STOP; MUNIX does it after a failed transaction | [S UM10204 § 3.1.16; V munix@8e4d7b4:soc/rknanod/i2c/i2c.c `rk_i2c_recover`; M REC:M7a 2026-11-30 run R2] | `CODE:munix@8e4d7b4` · `REC:M7a` |
| F.030009-10 | The DAC's slave-mode serial port (its own fact, A3.01.02): SCLK ≤ 24.58 MHz, high and low ≥ 16 ns, SDIN set-up ≥ 10 ns, hold ≥ 5 ns; stock inverts the SCLK polarity in the DAC (an init step) | [D from F.030102-8; V stock V1.7.8] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030009-11 | The panel's write-cycle minima (its own facts, A3.07.05: write cycle ≥ 66 ns, WR low and high ≥ 15 ns, data set-up / hold ≥ 10 ns) hold only under the sheet's conditions, TA = 25 °C, IOVCC = 1.8 V, VCI = VCIP = 2.8 V (§ 10.3.1); the panel's IOVCC range is 1.65-3.3 V, while the SoC's 3.3 V class rail may run to 3.6 V (a missing limit on the shared panel rail, T.03.004-B). Measured on one board at room temperature: every strobe setting draws right at 200 MHz, including 1/1/1 ≈ 33 ns per byte | [D from F.030705-1, F.030705-5, F.020606-3; V JD9853 V1.01 prelim § 10.3.1 and the IOVCC range (pin list); M REC:M4 part 2, run date not stated] | `DS:JD9853-V1.01` · `DS:RKNANOD-1.8` · `REC:M4` |
| F.030009-12 | UART1A 115200 8N1, bit time 8.7 µs; the same line carries the loader's banner and stock's crash dump into the Bluetooth chip | [S loader notes; V stock V1.7.8] | `NOTES:loader-recovery` · `STOCK:V1.7.8` |
| F.030009-13 | USB D+/D− pass U8 `7227` (an inferred DPDT switch; its switching times, Rev B.2 of the candidate: on 20 ns typ (35 max), off 18 ns typ (30 max), break-before-make 4 ns typ (0.5-8), are U8's own facts in A3.18.01); 90 Ω routing and switch bandwidth [U]; enumeration at high speed works | [M photo; D from F.030305-3; M host enumeration] | `BOARD:recon` · `DS:SGM7227-B.2` · `NOTES:hardware` |
| F.030009-14 | SD protects commands with CRC7 and data with CRC16 per line; a write with a CRC error is rejected (CRC status token); I2C has no error detection (only ACK); the panel bus has none | [S SD spec; S UM10204] | `SPEC:SD-PL-3.01` · `NOTES:research` |

## 3. Derivation
**D1 — lines are short.** t_r = 1 ns ⇒ l_crit ≈ 1 / (2 × 0.007) ≈ **70 mm** > every on-board route ⇒ lumped; ringing on the FPC and
crosstalk between parallel bus lines remain [D].

**D2 — SD read budget at 50 MHz.** The card drives data after a clock edge; the host samples at the next corresponding edge, T = 20 ns
later: margin = T − t_ODLY − 2·t_flight − t_su,host − t_skew, with t_flight ≈ 0.3 ns (50 mm), t_su,host 2-4 ns [U, S general],
t_skew ≈ 0.5 ns [U]: 20 − 14 − 0.6 − 3 − 0.5 ≈ **2 ns**. At 48 MHz (T = 20.8 ns) ≈ 2.8 ns; at 25 MHz (T = 40 ns): ≈ **22 ns** [D].
CMOS slows ~0.3 %/°C [S] and supply sag slows it further: a card fine at 25 °C can give CRC errors hot or on a low battery, and there
is no sample-phase knob [D]. Cost of falling back to 25 MHz: ≈ 12 MB/s peak instead of ≈ 20, still ≫ any audio bit rate (192 kHz /
24-bit stereo = 1.15 MB/s) [D].

**D3 — I2C pull-ups must be external.** Only the SoC's 41 kΩ with C_b ≈ 30 pF: t_r = 0.8473 × 41k × 30p = **1.04 µs**: outside Fast
mode and at the Standard-mode limit. Stock's 400 kHz works on every board in the field ⇒ external pull-ups ≲ 10 kΩ exist (300 ns at
30 pF needs R_p ≤ 11.8 kΩ) [D]. Their rail (1.8 or 3.3 V): A3.00.08 D2.

**D4 — I2S margin.** Fastest case 192 kHz × 64 = 12.288 MHz, period 81 ns; launch on one edge, latch on the other ⇒ ≈ 40 ns of half
period against 10 + 5 ns needed: **≈ 25 ns** margin [D].

**D5 — why the panel works at half its data-sheet minimum, and where it stops.** Data-sheet minima cover process, voltage and
temperature corners; this sheet's are stated at 25 °C and IOVCC 1.8 V (F.030009-11), so they say nothing directly about other
temperatures or a 2.8-3.3 V IOVCC. A typical part at 25 °C with IOVCC above 1.8 V is faster. Margin shrinks cold or hot, with a low
IO rail, or a different panel batch [D]. **Simultaneous switching:** 8 data lines into ≈ 25 pF each with t_r ≈ 2 ns draw i = C ·
dV/dt = 25p × 3.3 / 2n ≈ 41 mA per line, 330 mA total for 2 ns; through 1 nH of shared ground return: L · di/dt ≈ 1e-9 × 0.33 / 2e-9 ≈
**0.16 V** ground bounce [D, inputs U]. It appears as a glitch on WR (a false strobe = a duplicated byte = a shifted image) when the
strobe edge is close to the data edges; wider strobes (1/2/1 and up) separate them.

**D6 — silent command corruption on SD.** A wrong-address command that passes CRC7 by chance: probability 2^−7 per corrupted command
frame (random patterns beyond the code's distance) [D]. Data are never silently corrupted by bus noise: errors show up as retries.

**D7 — USB switch flips are invisible to the host.** A few ns of break (4 ns typ on the candidate) ≪ the host's debounce: the
controller must soft-disconnect first (A3.18.01;
C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the disconnect before the switch) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030009-1 | A card may be run at High Speed only after CMD6 reports support and success (identify at ≤ 400 kHz); with ≈ 2 ns of read margin and no tuning knob, software must be able to fall back to 25 MHz on CRC errors. The ladder's thresholds (two CRC errors in a short window; until re-insertion, or the next boot for the internal chip) are a choice (home: C6.01.04 Every storage wait is bounded, and waits sleep) | D2 | ~4 B per host · ~60 B · one divider change · read speed ≈ 20 → 12 MB/s while degraded | CRC errors hot / on a low battery; data path stalls | SETTLED (forced by D2, F.030009-3) |
| R.030009-2 | Software never disables the pulls on CMD and DAT0-3 of either SD bus, also not with the card absent | F.030009-5 / -6 | 0 | a floating bus, noise, insertion transients | SETTLED (forced by F.030009-5) |
| R.030009-3 | I2C error path: reset the block, check SDA, 9-pulse recovery if SDA is low, retry once; a write to a safety register (volume, power-down, gain) is never retried without reading it back (homes: [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md), C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back) | F.030009-8 / -9 / -14 | 0 · ~150 B · up to 9 SCL pulses + one block reset per failure · 0 | a stuck bus; a silent wrong DAC level | SETTLED (forced by F.030009-8 / -14) |
| R.030009-4 | The DAC's I2C stays ≤ 400 kHz (field-proven) until the rise time is measured; 1 MHz needs T.03.007-W | D3 | 0 | a marginal bus | SETTLED (forced by D3) |
| R.030009-5 | No I2C transaction may straddle an APB clock change (the divider is computed from pclk) (homes: C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle, C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen) | `rk_i2c_init` divides pclk (munix@8e4d7b4), as stock | 0 · ~20 B · a re-init per clock change · 0 | a half byte at the wrong timing | SETTLED (forced by the divider from pclk) |
| R.030009-6 | A panel strobe outside the data sheet (< 66 ns a byte) is not covered by any specification: it may be used only after a soak at temperature and low battery on that board; which setting is the default is a choice (C-48, home: C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option) | D5; F.030009-11 | 0 · 0 · frame write 9.6 ms at the in-spec 2/6/2 vs 5.4 ms at 1/2/1 (200 MHz) · 0 | shifted / wrong pixels when cold or hot | WORKING C-48 |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030009-1 | Card with t_ODLY near 14 ns, device hot, battery low | CRC errors at High Speed only ⇒ fallback (R.030009-1) | T.03.008-W |
| E.030009-2 | Card answers CMD6 "High Speed" but is out of spec | the same fallback | T.03.008-W |
| E.030009-3 | I2C slave reset mid-byte (GPIO2_2 toggled during a transaction) | the transaction fails; R.030009-3 | — |
| E.030009-4 | Panel bus at 1/1/1, cold | wrong pixels / a shifted image, fixed by a redraw; never corrupts persistent data | T.03.009-W |
| E.030009-5 | ESD on the FPC | see A3.00.11 | — |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030009-1 | Panel 1/1/1 strobe (only per board after a soak, C-48) | ≈ 13 % faster full-frame writes than 1/2/1 (4.65 vs 5.37 ms per 142,080 B at 200 MHz, A3.07.05), ≈ 2× faster than the in-spec 2/6/2 | 0 · 0 · soak test; a risk of false strobes | low without T.03.009-W | T.03.009-W | C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option |
| O.030009-2 | DAC I2C at 1 MHz | 2.5× shorter transactions than at 400 kHz | 0 · 0 · unmeasured rise time | low | T.03.007-W | C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030009-1 | a DAC register (volume, power) | a corrupted I2C data byte (no CRC) | read-back compare at the write (level changes, before unmute) | rewrite, mute on mismatch | R.030009-3; C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back |
| C.030009-2 | panel registers (orientation, gamma, sleep) | a corrupted command byte on the write-only bus | none (no RD line) | blind re-assert of the panel's state | the refresh rule of A3.00.11; [A3.07.07 JD9853 panel: consequences of a write-only bus](../07-jd9853-panel/07-write-only-consequences.md) |
| C.030009-3 | a card block at a wrong address | a corrupted command passing CRC7 (2^−7 per corrupted frame) | none directly; record CRCs later | redundant copies | R.030009-1 keeps error rates low |

## 8. Protection and security
I2C has no error detection, so any chip answer is untrusted input
(C11.03.10 Bytes from the other chips: I2C answers, SD responses, ADC values — every value read
from a chip is checked before use); a physical attacker on the buses (class K3 or above) can inject bytes without detection, and a
wrong DAC or panel register persists only until the next re-assert. No software defence beyond read-back and plausibility checks.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| I2C rise time on both buses | T.03.007-W | crossing < 300 ns (external pull-ups ≲ 10 kΩ) | ≈ 1 µs (internal pulls only) ⇒ 100 kHz | R.030009-4 |
| SD CRC margin at High Speed | T.03.008-W | 0 errors in 1 GiB at room temperature and warm at 3.5 V | errors only warm ⇒ fallback needed | R.030009-1 |
| Panel strobe margin | T.03.009-W | no wrong pixel at 1/2/1 | errors ⇒ the in-spec default stays | R.030009-6, C-48 |
| The panel rail voltage vs its 3.3 V IOVCC maximum | T.03.004-B | VCC_1 ≤ 3.3 V | above 3.3 V | F.030009-11 |

## 10. Cross-links
- [A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](../../physics/04-buses-and-signals/03-signal-integrity.md) — the laws behind D1, D2, D5.
- [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](../../physics/04-buses-and-signals/04-open-drain-and-i2c.md) — the law behind D3.
- [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](../../physics/04-buses-and-signals/07-i8080-parallel-bus.md) — the panel bus physics.
- [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../../chip/18-mshc/04-clocking-and-low-power.md) — the SD host's clock and its 48 MHz setting.
- [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md) — the I2C divider from pclk.
- C6.01.04 Every storage wait is bounded, and waits sleep — the speed fallback's home.
- C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option — the panel bus default.
- [A3.07.05 JD9853 panel: bus timing limits](../07-jd9853-panel/05-bus-timing.md) — the panel's timing facts and measurements.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the USB switch's timing.
- [A3.00.08 Voltage domains, level translation and back-powering](08-voltage-domains.md) — the level questions of the same buses.
- [A3.00.11 ESD, connectors and EMC](11-esd-connectors-emc.md) — disturbances from outside.
- [A3.05.02 TM3F04GUAI: write and read behaviour](../05-tm3f04guai-sd-nand/02-write-behaviour.md) — the internal chip's bus behaviour.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:spec-storage` | AP30 project notes: storage specification (private, summarised on the AP30 site) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11), sha256 468044ed…90df; § 9.1.2 vendor commands "TBD" ([V prelim]) |
| `DS:SGM7227-B.2` | SG Micro SGM7227 data sheet Rev B.2 (April 2024), sha256 e4ccbe9e…ec591 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M4` | device record M4 "M4 self-test: the display", run date not stated; munix docs/m4.md @8e4d7b4 (public) |
| `REC:M6b` | device record M6b "M6b: storage read-only, part 2: partitions, file systems, DMA (T4)", run 2026-11-30; munix docs/m6b.md @8e4d7b4 (public) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
