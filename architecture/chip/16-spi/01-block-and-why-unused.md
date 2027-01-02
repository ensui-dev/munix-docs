# A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30

> A2.16.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Two Rockchip SPI controllers of an older layout (SPI0 0x4007_0000, SPI1 0x4008_0000; DesignWare-SSI lineage: Motorola / TI SSP /
Microwire, 4/8/16-bit frames, 32 × 16-bit FIFOs, master or slave, dedicated DMAC1 requests 4-7). **Unused on the AP30:** the stock
firmware never touches a register, no SPI part is on the board, and every pad route of both controllers lands on pins already used by
the panel bus, the RTC's I2C, the wheel, the microSD lines, the Bluetooth UART or the LCD reset. Today's MUNIX leaves both controllers as
the boot ROM left them: by the TRM's reset values clocked (PLL ÷ 8) and out of reset (**MUNIX, not fixed**). What the hardware forces: a route must never be
muxed; an inverted interrupt polarity (`SPI_IPR` = 1) asserts the idle controller's line permanently; a gated block drops stray writes
(measured on another APB block), so gating plus reset makes the controllers inert. Status: facts SETTLED; keep-off choices are B3's.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021601-1 | Bases SPI0 0x40070000, SPI1 0x40080000; 64 KiB windows, registers 0x00-0x4C | [V] | RK-TRM-1.0 fig. 2-1 p. 17, ch16.4.1 p. 299 |
| F.021601-2 | TRM chapter 16 "SPI", printed pp. 295-311 | [V] | RK-TRM-1.0 ch16 |
| F.021601-3 | An older Rockchip SPI layout (CTRLR0/CTRLR1/ENR/SER/BAUDR, FIFO thresholds and levels, SR, IPR/IMR/ISR/RISR/ICR, DMACR + levels, TXDR **0x48**, RXDR **0x4C**); Linux `spi-rockchip` uses the same names with data registers at 0x400/0x800, so this is an earlier version; the features follow the DesignWare SSI lineage | [V ch16.4.1, 16.1.1] + [S Linux spi-rockchip] | RK-TRM-1.0 ch16 |
| F.021601-4 | APB `pclk_spi0/1` (CLKGATE8 bits 6/7) plus a separate serial clock `clk_spiN`, asynchronous to pclk | [V] | RK-TRM-1.0 ch16.1.1; fig. 3-3 |
| F.021601-5 | Serial clock select/divider `CRU_CLKSEL8_CON` SPI0 bit 7 (0 PLL, 1 24 MHz), bits 5:0 (÷1-64); SPI1 bit 15, bits 13:8; reset 0x0707 = PLL ÷ 8; serial clock gates CLKGATE1 bits 10/11; soft resets SOFTRST0 bits 5/6; route `GRF_IOMUX_CON` bit 6 (SPI0A/B) and bit 7 (SPI1A/B) | [V] | RK-TRM-1.0 ch3 CLKSEL8 p. 33, CLKGATE1/8, SOFTRST0; GRF p. 96 |
| F.021601-6 | Power domain PD_LOGIC | [V] | RK-TRM-1.0 table 5-1 |
| F.021601-7 | Interrupt lines SPI0 → 28, SPI1 → 27 (level, active high at the NVIC, not programmable); reach to core B untested | [V] + [U] | RK-TRM-1.0 table 2-1, ch2.3 |
| F.021601-8 | DMAC1 requests 4/5 = SPI0 TX/RX, 6/7 = SPI1 TX/RX, dedicated (not shared) | [V] | RK-TRM-1.0 table 2-2 |
| F.021601-9 | Function: master or slave (`CTRLR0.OPM`); full duplex / TX-only / RX-only; frames 4/8/16 bits (Motorola all four CPOL/CPHA, TI SSP, Microwire); MSB/LSB first; big/little endian serial side; two 8-bit samples packed per 16-bit FIFO entry; RX sample delay 0-3 SPI clocks; one or two chip selects via `SER`; master SCLK = clk_spi / BAUDR (even 2-65534), stopped when TX is empty or RX full; f_clk_spi ≥ 2·f_sclk (master), ≥ 6·f_sclk (slave) | [V] | RK-TRM-1.0 ch16.1.1, 16.3, 16.4.2, 16.6 |
| F.021601-10 | The combined interrupt per controller = OR of TX FIFO empty (≤ TXFTLR), TX overflow, RX underflow, RX overflow, RX full (≥ RXFTLR + 1) after masking; `ICR` bit 0 clears all, bits 1-3 clear RX underflow, RX overflow, TX overflow (order differs from ISR) | [V] | RK-TRM-1.0 ch16.4.2 ISR/IMR/RISR/ICR |
| F.021601-11 | **`SPI_IPR` selects the interrupt polarity** (0 active high, 1 active low) | [V] | RK-TRM-1.0 ch16.4.2 IPR |
| F.021601-12 | At reset RISR = 0x1 (TX FIFO empty, raw) but IMR = 0: the combined line is low | [V reset values] | RK-TRM-1.0 ch16.4.2 |
| F.021601-13 | DMACR bit 1 TX enable, bit 0 RX enable; a request when the TX level ≤ DMATDLR or the RX level ≥ DMARDLR + 1 | [V] | RK-TRM-1.0 ch16.4.2 |
| F.021601-14 | Register map: 0x00 CTRLR0 (reset 0x2; 21 MTM, 20 OPM, 19:18 XFM, 17:16 FRF, 15:14 RSD, 13 BHT, 12 FBM, 11 EM, 10 SSD, 9:8 CSM, 7 SCPOL, 6 SCPH, 5:2 CFS, 1:0 DFS reset 10 = 16-bit); 0x04 CTRLR1 (15:0 NDM frames − 1); 0x08 ENR (0 enable; disabling clears both FIFOs); 0x0C SER (1:0); 0x10 BAUDR (even, bit 0 forced 0; 0 = SCLK off); 0x14 TXFTLR, 0x18 RXFTLR (4:0); 0x1C TXFLR, 0x20 RXFLR (5:0, RO); 0x24 SR (reset 0xC; 4 RFF, 3 RFE, 2 TFE, 1 TFF, 0 BSF); 0x28 IPR; 0x2C IMR (4 RFF, 3 RFO, 2 RFU, 1 TFO, 0 TFE; 1 = unmasked); 0x30 ISR; 0x34 RISR (reset 0x1); 0x38 ICR (WO); 0x3C DMACR; 0x40 DMATDLR; 0x44 DMARDLR; 0x48 TXDR (WO); 0x4C RXDR (reads pop; marked RW) | [V] | RK-TRM-1.0 ch16.4.2 |
| F.021601-15 | Pad routes: SPI0A = GPIO0_C0-C3 (**LCD D0-D3**, the panel data bus); SPI0B = GPIO2_B2/B3 (I2C0A = **the RTC**) + GPIO2_B1/B0 (the I2C1A pads; GPIO2_9 = GPIO2_B1 = **wheel phase B**); SPI1A = GPIO1_A5-A7, B0 (**SDMMC CMD/CLK/D0/D1**, microSD); SPI1B = GPIO2_C0/C1 (UART1A = **Bluetooth**) + GPIO2_B6/B7 (JTAG0; GPIO2_15 = **LCD reset**) | [V RK-TRM-1.0 tables 16-1..16-4] + [V munix@8e4d7b4 board.toml roles] | RK-TRM-1.0 ch16.5; MUNIX@8e4d7b4 boards/ap30/board.toml |
| F.021601-16 | Stock V1.7.8 makes **no SPI register access**: the four rows of a register-access trace at 0x40080000 (kind "parameter", in its core-B DSD overlays, inside the power function) are the high word of the IEEE-754 double **3.0** (0x4008000000000000) | [V stock V1.7.8] + [D: 3.0 = 1.5·2¹ → exponent 0x400, fraction 0x8000000000000] | STOCK-V1.7.8 |
| F.021601-17 | The stock image carries dead vendor-SDK SPI code with no callers (pad mux, route, clock init at 24 MHz, frequency set) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021601-18 | Stock's clock and interrupt init gates both controllers and holds them in reset (CLKGATE1 = 0xFFFFCF9F sets bits 10/11; CLKGATE8 = 0xFFFFFCFE sets bits 6/7; SOFTRST0 = 0xFFFFE67F sets bits 5/6) | [S platform notes] + [D bit check] | boot register table |
| F.021601-19 | Today's code has no SPI driver and never gates or resets SPI; the loader touches only the PLL, UART1, the ADC and the EMMC host, so SPI0/1 are as the boot ROM left them. By the TRM's reset values SPI0/1 are clocked (PLL ÷ 8) and out of reset; CLKGATE1 was read 0 at entry (A2.18.06 F.021806-11), so both SPI clocks were on then; their soft resets at entry are not read [U] | [V munix@8e4d7b4 (absence)] + [V RK-TRM-1.0 reset values] + [M REC:M6a] + [S loader notes] + [U] | MUNIX@8e4d7b4 (only base addresses in memmap.h); REC:M6a; test T.A2.533-D |
| F.021601-20 | No SPI part on the board is known | [S board part list] | A3.00.01 |
| F.021601-21 | The SFC uses a different clock (`clk_spi` from CLKSEL4 per fig. 3-3, gate G0_8) and is a separate block, not "SPI2" | [V] | RK-TRM-1.0 fig. 3-3; A2.19.01 |
| F.021601-22 | In slave mode the controller drives TXD only while its chip-select input is active | [V] | RK-TRM-1.0 ch16.3 |
| F.021601-23 | TRM slips: "Support one chip select signals in master mode" vs `ss_0_n`/`ss_1_n`, a 2-bit SER and `spi0_csn0/csn1` (only one CS pad per route in the interface tables); table 16-3 titled "PI1 Interface Description"; RXDR marked RW | [V] | RK-TRM-1.0 ch16 |
| F.021601-24 | Both controllers lie in the bit-band region: aliases SPI0 0x42E00000, SPI1 0x43000000 | [D: 0x42000000 + 0x70000·32, + 0x80000·32] | ARM-M3-TRM-r2p0 ch4.2 |
| F.021601-25 | Bus access ≈ 2 pclk per APB access | [M REC:T10 rows A, H8] | REC:T10 |
| F.A21601-1 | On the device, a store to a gated APB block (I2C0) was lost silently and a read returned the old value, with no stall | [M REC:T22 2027-01-01] | REC:T22; A2.02.07 |

## 3. Derivation
**D1. The IPR trap.** The NVIC lines are level, active high [F.021601-7]; with IPR = 1 the combined output is high whenever **no**
unmasked source is active, i.e. permanently on an idle controller [D from F.021601-11/-12]. Enabled by mistake → an interrupt storm →
starvation → watchdog reset; disabled → a permanently pending bit (visible to an NVIC audit). T.A2.535-W checks whether the polarity
applies to masked sources too.

**D2. Why SPI is unusable on this board.** Every route collides with a used function [F.021601-15]; enabling a master with a route muxed
drives clock and data onto the panel bus (garbage), the RTC lines (a waveform the RTC could decode as a write — improbable but possible
[D]), microSD mid-transfer (torn writes), the module's RX, or toggles the LCD reset. In slave mode a floating CS pad could enable TXD
[D from F.021601-22].

**D3. Cost of leaving it on.** The serial clock tree at PLL/8 (25 MHz today at PLL 200; 18 MHz at T-144's PLL 144) plus pclk branches
toggle an idle state machine [D]; magnitude unknown [U]. The fix costs three masked CRU writes once. With the pclk gated, stray writes
are dropped [F.A21601-1, measured on I2C0], so gating alone already makes stray writes inert; the held reset adds a known state.

**D4. Bounds if ever used.** The maximum master SCLK = f_clk_spi/2: 12 MHz from 24 MHz ÷ 1; 72 MHz from T-144's PLL on paper [U divider
tolerance], far beyond what APB-fed FIFOs sustain [D]. At 12 MHz and 8-bit frames the TX FIFO empties in 32 × 8 / 12 MHz = 21 µs →
DMA (requests 4-7) is needed for continuous transfers [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021601-1 | Left clocked and out of reset, both controllers burn a clock tree and accept stray writes; the off-state is reset held, then serial and APB clocks gated (`CRU_SOFTRST0_CON` = 0x00600060, `CRU_CLKGATE1_CON` = 0x0C000C00, `CRU_CLKGATE8_CON` = 0x00C000C0) | D3, F.021601-19 | 0 B · ~12 B · 3 masked stores once · −µA [U] | clock power; a live target for stray writes | SETTLED (forced by F.021601-5/-19, F.A21601-1) | B3.02.05 unused blocks keep-off policy; C1.01.21 reasons unused blocks |
| R.021601-2 | Every SPI pad route lands on a used function; none may be selected on this board | D2 | 0 at run time; a build-time check | panel/RTC/microSD/BT/LCD-reset conflicts | SETTLED (forced by F.021601-15) | C13 builder pin table |
| R.021601-3 | `SPI_IPR` = 1 asserts an idle controller's line permanently | D1 | 0 (lines 27/28 stay disabled; IPR untouched) | a storm or a permanent pending line | SETTLED (forced by F.021601-11/-12) | C3 interrupt-line ownership |
| R.021601-4 | DMAC1 requests 4-7 belong to SPI only; a channel armed on them with SPI off waits forever | F.021601-8 | 0 | a channel waiting forever | SETTLED (forced by F.021601-8) | C1.01.06 dmac1 service |
| R.021601-5 | The SPI ranges and aliases have no hardware access protection: any code can reach them (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | F.021601-1 | 0 at run time (checker range) | stray configuration; a second gate lost | SETTLED (forced by the absent MPU) | C5.03.01 the checker |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021601-1 | block clocked and out of reset at entry | idle, uses clock power, accepts stray writes: gate + reset at start-up | T.A2.533-D |
| E.021601-2 | a stray IPR write on a clocked block | a permanent pending line 27/28: lines disabled, block in reset | T.A2.535-W |
| E.021601-3 | a future image muxes an SPI route by mistake | conflicts: the build rejects it | — |
| E.021601-4 | a DMA channel left with request 4-7 | waits forever: the DMAC1 owner checks requests against enabled peripherals | — |
| E.021601-5 | a write to a block held in reset (clock on) | expected lost [U] | T.A2.534-W |
| E.A21601-1 | a write to a gated block | lost silently; a read returns the old value; no stall [M REC:T22 on I2C0] | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021601-1 | Gate and reset both controllers at start-up (or adopt stock's whole boot baseline for every unused block) | clock power [U magnitude]; stray writes inert | 0 · ~12 B · 3 masked stores once · −µA [U] | high | — | deferred: B3.02.05 unused blocks |
| O.021601-2 | Reassign DMA requests 4-7 | none: they are dedicated | — | — | — | rejected (hardware-fixed) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021601-1 | microSD data | SPI1A muxed + master traffic mid-transfer | storage errors | filesystem layer (C6.05.02); torn data stays torn | R.021601-1/-2 |
| C.021601-2 | RTC registers | SPI0B muxed; a waveform decoded as an I2C write | implausible time | the owner sets the time | same |
| C.021601-3 | panel image / LCD controller state | SPI0A or SPI1B (LCD reset) | visible garbage | panel re-init | same |
| C.021601-4 | Bluetooth module state | SPI1B on the UART1A pads | status-poll disagreement | module power-cycle | same |
| C.021601-5 | nothing | while gated, reset and unmuxed | — | — | — |

## 8. Protection and security
The controllers reach no pin without the GRF. With both SPI1 and GRF access, native code could build a waveform generator on the BT UART
or microSD pads without CPU timing, or receive on them in slave mode; with DMA (requests 4-7) data could be streamed into the FIFO
(exfiltration still needs pins) [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Containment: the GRF is kernel-only (the real gate, A2.06.07); gating + reset and the checker range
are the second gate; cost: 3 stores at start-up. Lasting-harm class (pin fights): C11.05.04. Weakest path: kernel bugs, core-B code.
Persistence: none in the blocks; a planted route in the GRF survives warm resets.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021601-1 | T.A2.533-D (device, read-only): at image entry, before any CRU write, read CLKGATE0-9 and SOFTRST0-3 and show them | TRM reset values (0) except the loader's UART1/ADC/EMMC-related bits | the ROM gates unused blocks itself: the baseline is partly there | F.021601-19; the whole unused-block baseline (C1.01.21, B0.00.02) |
| Q.021601-2 | T.A2.534-W (device): hold SPI1 in reset with its clock on, write IPR = 1, release, read IPR | 0 (write lost) | 1: reset does not block APB writes; gating is needed too | E.021601-5 |
| Q.021601-3 | T.A2.535-W (device): SPI1 clocked, out of reset, IMR = 0, IPR = 1; read NVIC ISPR0 bit 27 (line disabled) | pending | not pending: the polarity gates only unmasked sources | D1 |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — the block list; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE1/8, SOFTRST0; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) and [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) — routes are the real gate; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — a gated write is dropped; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) — requests 4-7.
- Down: C1.01.21 Unused blocks: the keep-off policy and the reasons — the keep-off policy; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) — gating at start-up; [B0.00.02 The state the reset, the ROM and the stock loader leave: the start stage's input](../../startup/00-front/02-state-left-by-rom-and-loader.md) — what is on at image entry; C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good — pin fights.
- Sideways: [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) — the other serial block, not "SPI2"; C6.05.02 Proof: the settings-store ring never goes back past the last durable commit (within a stated loss bound) — what a torn microSD write costs.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch16 (pp. 295-311), ch3 (CLKSEL8, CLKGATE1/8, SOFTRST0, fig. 3-3), tables 2-1, 2-2, 5-1, 16-1..16-4; GRF p. 96.
- ARM-M3-TRM-r2p0 ch4.2. Linux spi-rockchip [S].
- MUNIX@8e4d7b4 (soc/rknanod/include/rknanod/memmap.h; boards/ap30/board.toml).
- STOCK-V1.7.8. REC:T10, REC:T22 (2027-01-01).
