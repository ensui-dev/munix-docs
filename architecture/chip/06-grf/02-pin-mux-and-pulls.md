# A2.06.02 GRF: pin multiplexer, route selects and pull resistors

> A2.06.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does the GRF give a pad its function and its pull, what are the fields and reset values, and in which order must a pin
change hands? **Answer:** each bonded pad has one output driver, one output enable and one input buffer; a **2-bit IOMUX select** per pad
(00 = the GPIO controller, 01/10/11 = up to three functions) chooses who drives it; the GPIO's DR/DDR reach the pad only through 00.
Peripherals that exist on two or three pin groups take their **inputs** from the group chosen in `GRF_IOMUX_CON`; outputs still need
their own IOMUX select. One **pull-enable bit per pad** switches the pad's built-in resistor on (0, the reset value) or off (1); the
direction (up or down) is fixed by the pad type. All 56 bonded pins reset to GPIO input with pull on. The order of a hand-over decides
whether the pad glitches: **DR → DDR → IOMUX 00** when a pin becomes a GPIO output; peripheral idle first when handed to a function.
Facts **SETTLED** [V TRM ch4, DS V1.8] except the pull-bit polarity on this chip, which still needs a device test; rules **WORKING**.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020602-1 | Pad multiplexer: each bonded pad has one output driver, one output enable and one input buffer; `GRF_GPIOxy_IOMUX` holds a 2-bit select per pad choosing which block drives the pad's output/enable and which block's input is connected to the pad's input buffer: 00 = the GPIO controller, 01/10/11 = up to three functions | [V] | TRM-RKNanoD-1.0 ch4.2.2 p. 58-80 |
| F.020602-2 | The GPIO controller's DR/DDR reach the pad only when the select is 00 | [V] | — |
| F.020602-3 | Field layout: register `GPIOpX_IOMUX` (p = bank 0-2, X = port A-D), pin bit b (0-7) at bits 2b+1:2b, enable at bits 2b+17:2b+16; stock's iomux helper writes the field together with its write-enable bits | [V] | TRM-RKNanoD-1.0 p. 58-80 · stock-V1.7.8 |
| F.020602-4 | Route selects (`GRF_IOMUX_CON`, 0x0BC, reset 0, masked): peripherals on two or three pin groups ("I2C0A/B/C", "UART1A/B", "I2S1A/B") take their **input** signals from one group; output pads still need their own IOMUX select | [V] | TRM-RKNanoD-1.0 ch4 p. 96 · TRM-RKNanoD-1.0 ch13.5 p. 276-277 · TRM-RKNanoD-1.0 ch22.5 · TRM-RKNanoD-1.0 ch23 |
| F.020602-5 | IOMUX_CON fields: 12 i2s0_sel (1 = I2S0 to the ACODEC); **13 i2s1_sel (0 = A, 1 = B), documented only in ch13.5** (the register table marks 15:13 reserved/RO); 11:10 uart2 A/B/C; 9 uart1 A/B; 7 spi1 A/B; 6 spi0 A/B; 5:4 i2c2 A/B/C; 3:2 i2c1 A/B/C; 1:0 i2c0 A/B/C (3 = reserve) | [V] | TRM-RKNanoD-1.0 p. 96 · TRM-RKNanoD-1.0 ch13.5p. 276-277 |
| F.020602-6 | AP30 route values: i2c0 A (0), i2c1 C (2), uart1 A (0), i2s1 A (0); i2s0_sel = 1 only for the ACODEC capture path. I2S1A audio works with bit 13 = 0; stock's I2S1 route helper writes bit 13 (0x2000_0000 = A, 0x2000_2000 = B), and MUNIX's I2S driver uses it (`soc/rknanod/i2s/i2s.c`) | [V] [M] | stock-V1.7.8 · munix@8e4d7b4:soc/rknanod/i2s/i2s.c · audio plays (every playback record) |
| F.020602-7 | Pull registers `GPIOpX_PULL` (0x010-0x01C, 0x030-0x03C, 0x050-0x05C), reset 0: bit n = pad n: **0 = pull on, 1 = off**; enables in bits 23:16 | [V] (polarity contested: T.02.202-W) | TRM-RKNanoD-1.0 p. 64 |
| F.020602-8 | The pull **direction** is fixed per pad by the pad type (types C/D/E/F: "CMOS 3-state output pad with controllable input and controllable pull-down/up"), not programmable | [V] | TRM-RKNanoD-1.0 p. 64 · DS-RKNanoD-1.8 p. 33, table 2-8 |
| F.020602-9 | Pull resistance at 3.3 V I/O: up 33 / 41 / 62 kΩ, down 33 / 42 / 68 kΩ (min/typ/max); at 1.8 V: up 67 / 93 / 152 kΩ, down 64 / 92 / 170 kΩ | [V prelim] | DS-RKNanoD-1.8 table 3-3 p. 35-36 |
| F.020602-10 | After power-on reset every GPIO is an input with its pull on (GRF pull registers reset to 0, IOMUX 00) | [V] | DS-RKNanoD-1.8 § 1.2 · TRM-RKNanoD-1.0 |
| F.020602-11 | No register sets drive strength or slew rate | [V] | TRM-RKNanoD-1.0 ch4 register list, absence · NOTES:hardware |
| F.020602-12 | LFBGA121 bonds GPIO0_0-0_25, GPIO1_0-1_11, GPIO2_0-2_17: **56 pins**. GPIO1_12-1_15 (1B4-B7) have only "reserve" options; GPIO1C/1D, GPIO2_18-2_23 (2C2-C7), GPIO2D and GPIO0D2-D7 are reserved and unbonded (pads exist inside the die, no ball) | [V] | DS-RKNanoD-1.8 · munix@8e4d7b4 (code) |
| F.020602-13 | The JTAG0 pins (2_4, 2_5, 2_6, 2_14, 2_15) are also reachable through `force_jtag`, independent of the IOMUX ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md)) | [V] | TRM-RKNanoD-1.0 p. 97 |
| F.020602-14 | Stock's pull helper writes the pull bit together with its write-enable bit | [V] | stock-V1.7.8 |
| F.020602-15 | Stock's route helpers (I2C0/1/2, SPI0/1, UART1/2, I2S0, I2S1) write IOMUX_CON fields; the I2C0 helper uses a read-OR store: it can set but never clear a route bit (route 2 → 1 gives the reserved 3) | [V] | stock-V1.7.8 |
| F.020602-16 | Stock's reboot routine writes every IOMUX and PULL of banks 0-2 = 0xFFFF0000: all pins GPIO, all pulls **on** (then DDR = 0 on all three banks, [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md)) | [V] | stock-V1.7.8 |
| F.020602-17 | The loader's MaskROM branch writes 0xFFFF0000 to all IOMUX and PULL | [V] | NOTES:loader |
| F.020602-18 | Stock sets pins mux → DDR → DR (a glitch is possible for a few bus cycles when DR held the opposite level) | [V] | the stock board pin set-up |
| F.020602-19 | `munix@8e4d7b4:soc/rknanod/i2c/i2c.c` IOMUX for SCL/SDA, GPIO bus recovery, IOMUX_CON route (ok); `i2s.c:33-34, 99` IOMUX_CON bit 13 = 0 (I2S1A), GPIO1A 0x00FF → 0x0055, bit 12 for the ACODEC (ok); `mshc.c:252-253` SDMMC pins GPIO1A5-B2 = 01 (ok); `services/player/player.c:2735-2737` and `products/ap30-player/main.c:1292` write IOMUX(2,0) mask 0x003C, IOMUX(1,0) 0x0300, IOMUX(0,1) 0x0300 / 0x00C0 → GPIO: pin writes outside the board layer (**MUNIX, not fixed**) | [V] | munix@8e4d7b4 (code) |
| F.020602-20 | A CMOS input held near mid-supply turns on both transistors of its input stage: tens of µA to over a mA of through current, and oscillation if noise crosses the threshold. The RKNanoD's Schmitt inputs (hysteresis typ 0.5 V) stop oscillation but not the through current at a mid-rail level | [S] [D] | TI SCBA004 · from V thresholds |
| F.020602-21 | Unbonded pads sit at a rail with their reset pull on; disabling that pull makes a floating input. Stub lines to the empty eMMC footprint (GPIO0_A7, B0, B1, B2): a few cm of trace, no load; the default pull-up keeps them high; without it they float and pick up crosstalk from the busy SD-NAND lines beside them | [V] [D] | NOTES:hardware · board photo |
| F.020602-22 | Input and tri-state leakage ≤ ±10 µA per pin (spec limit, not typical) → worst 0.56 mA for 56 pins; typical CMOS pad leakage is nA-scale at room temperature, rising roughly ×2 per 10 °C; not measurable per pin by software | [V prelim] [S] | DS-RKNanoD-1.8 table 3-4 · general |

### 2.1 IOMUX options of every bonded pin (LFBGA121)
Flat name GPIOb_n = bank b, pin n = 8 × port + bit (A = 0 … D = 3). 00 = GPIO for every pin. Options [V TRM p. 58-80]; ball and pad pull
direction [V DS-RKNanoD-1.8 LFBGA121 pin table].

| Pin | Port | Ball | Pull | 01 | 10 | 11 |
|---|---|---|---|---|---|---|
| GPIO0_0 | 0A0 | H10 | down | emmc_pwren | i2s1b_clk | reserve |
| GPIO0_1 | 0A1 | G11 | down | emmc_clk | i2s1b_lrck | uart2c_tx |
| GPIO0_2 | 0A2 | G10 | up | emmc_cmd | i2s1b_sclk | uart2c_rx |
| GPIO0_3 | 0A3 | F10 | up | emmc_d0 | i2s1b_sdo | uart2c_cts |
| GPIO0_4 | 0A4 | F11 | up | emmc_d1 | i2s1b_sdi | uart2c_rts |
| GPIO0_5 | 0A5 | D9 | up | emmc_d2 | sfc_d3 | i2c0c_sda |
| GPIO0_6 | 0A6 | E10 | up | emmc_d3 | sfc_d2 | i2c0c_scl |
| GPIO0_7 | 0A7 | C10 | up | emmc_d4 | sfc_d1 | reserve |
| GPIO0_8 | 0B0 | D10 | up | emmc_d5 | sfc_d0 | jtg1_tdi |
| GPIO0_9 | 0B1 | D11 | up | emmc_d6 | sfc_clk | jtg1_tdo |
| GPIO0_10 | 0B2 | E11 | up | emmc_d7 | sfc_cs | jtg1_trst |
| GPIO0_11 | 0B3 | B6 | up | uart2a_rts | i2s0_sdi | ebc_vcom |
| GPIO0_12 | 0B4 | C6 | up | uart2a_cts | i2s0_sdo | ebc_sdclk |
| GPIO0_13 | 0B5 | B7 | up | uart2a_rx | i2s0_sclk | ebc_gdclk |
| GPIO0_14 | 0B6 | A7 | up | uart2a_tx | i2s0_lrck | ebc_gdsp |
| GPIO0_15 | 0B7 | B8 | up | lcd_csn | i2s0_clk | ebc_gdoe |
| GPIO0_16-0_19 | 0C0-C3 | A11, A10, B11, C11 | up | lcd_d0-d3 | spi0a_tx, rx, clk, cs | ebc_sddo0-3 |
| GPIO0_20-0_23 | 0C4-C7 | A9, B10, C9, A8 | up | lcd_d4-d7 | uart2b_rx, tx, rts, cts | ebc_sddo4-7 |
| GPIO0_24 | 0D0 | B9 | up | lcd_wrn | i2c2b_scl | ebc_sdle |
| GPIO0_25 | 0D1 | C8 | up | lcd_rs | i2c2b_sda | ebc_sdoe |
| GPIO1_0 | 1A0 | G1 | down | i2s1a_clk | ebc_gdrl | reserve |
| GPIO1_1 | 1A1 | J3 | down | i2s1a_lrck | uart1b_rx | ebc_sdshr |
| GPIO1_2 | 1A2 | H1 | down | i2s1a_sclk | uart1b_tx | ebc_sdce2 |
| GPIO1_3 | 1A3 | J2 | down | i2s1a_sdo | uart1b_cts | ebc_sdce1 |
| GPIO1_4 | 1A4 | J1 | down | i2s1a_sdi | uart1b_rts | ebc_sdce4 |
| GPIO1_5 | 1A5 | E4 | up | sdmmc_cmd | spi1a_cs | uart3_tx |
| GPIO1_6 | 1A6 | F4 | up | sdmmc_clk | spi1a_clk | uart3_rx |
| GPIO1_7 | 1A7 | G3 | up | sdmmc_d0 | spi1a_rx | uart4_tx |
| GPIO1_8 | 1B0 | F2 | up | sdmmc_d1 | spi1a_tx | uart4_rx |
| GPIO1_9 | 1B1 | F3 | up | sdmmc_d2 | i2c1b_scl | uart5_tx |
| GPIO1_10 | 1B2 | G2 | up | sdmmc_d3 | i2c1b_sda | uart5_rx |
| GPIO1_11 | 1B3 | H11 | down | emmc_rstn | reserve | reserve |
| GPIO2_0 | 2A0 | B5 | up | pwm4_out | i2c2a_sda | ebc_gdpwr0 |
| GPIO2_1 | 2A1 | A5 | up | pwm3_out | i2c2a_scl | ebc_sdce0 |
| GPIO2_2 | 2A2 | B4 | down | pwm2_out | ebc_gdpwr2 | pmu_st3 |
| GPIO2_3 | 2A3 | B1 | up | pwm1_out | clk_obs | ebc_gdpwr1 |
| GPIO2_4 | 2A4 | A3 | down | pwm0_out | jtg0_tdi | pmu_st2 |
| GPIO2_5 | 2A5 | A2 | down | i2c2c_scl | jtg0_tdo | pmu_st1 (DS: **PLAYON**) |
| GPIO2_6 | 2A6 | A1 | down | i2c2c_sda | jtg0_trst | pmu_st0 (DS: **POWERHOLD**) |
| GPIO2_7 | 2A7 | C3 | down | pmu_idle (TRM "pmu_idel") | reserve | reserve |
| GPIO2_8 | 2B0 | A6 | up | i2c1a_sda | spi0b_cs | ebc_sdce3 |
| GPIO2_9 | 2B1 | C5 | up | i2c1a_scl | spi0b_clk | ebc_border1 |
| GPIO2_10 | 2B2 | D5 | up | i2c0a_scl | spi0b_tx | ebc_sdce5 |
| GPIO2_11 | 2B3 | E5 | up | i2c0a_sda | spi0b_rx | ebc_border0 |
| GPIO2_12 | 2B4 | C2 | up | uart0a_rx | jtg1_tms | i2c1c_sda |
| GPIO2_13 | 2B5 | C1 | up | uart0a_tx | jtg1_tck | i2c1c_scl |
| GPIO2_14 | 2B6 | B3 | up | uart1a_rts | jtg0_tms | spi1b_cs |
| GPIO2_15 | 2B7 | A4 | up | uart1a_cts (TRM "ctx") | jtg0_tck | spi1b_rx |
| GPIO2_16 | 2C0 | D2 | up | uart1a_tx | i2c0b_sda | spi1b_clk |
| GPIO2_17 | 2C1 | D3 | up | uart1a_rx | i2c0b_scl | spi1b_tx |

Datasheet vs TRM names: GPIO2_5 function 3 = "PLAYON" (DS V1.8) / "pmu_st1" (TRM); GPIO2_6 "POWERHOLD" / "pmu_st0" [V both]: suggests the
PMU can own power-hold in hardware through mux 11 (undocumented) [U] → T.02.207-W ([A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md)).



## 3. Derivation
**D1. Hand-over orders.** The pad follows the mux select at once; DR/DDR act only through mux 00 (F.020602-2).
(1) *Pin becoming a GPIO output:* write DR, then DDR, then IOMUX = 00. When the select switches, the GPIO's output already has the right
level and enable, so the pad never shows a wrong level. Stock's mux → DDR → DR (F.020602-18) exposes the old DR level for the bus cycles
between the DDR and DR stores. (2) *Pin handed to a function:* bring the peripheral to its idle output level first, then switch the mux
(same reason, mirrored). (3) *Pin taken back from a function:* stop the peripheral, set DR/DDR to the safe state, then mux 00. (4)
GPIO2_6's mux is never changed after boot; DR = 1 before DDR = 1. ∎ What breaks it: a function whose idle level cannot be set before the
mux switch (then the safe state of [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) must tolerate the glitch).

**D2. Pull current and energy.** I = V_IO / R_pull. At 3.3 V ([A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md)) with R = 33-62 kΩ up / 33-68 kΩ down (F.020602-9): I = 49-100 µA, typ 3.3 V / 41 kΩ ≈ 80 µA, worst 3.6 V / 33 kΩ = 109 µA;
at 1.8 V: 1.8 / 93 kΩ ≈ 19 µA typ. P ≈ 0.16-0.33 mW per pin **whenever the pull fights the external level** (card-detect pull-up with a
card inserted: the switch holds the line low; a safety output driven against its pull). Against a playback budget of the order of
12 mA × 3.3 V = 40 mW [S CNX 2015, conditions unknown] one such pin costs ~0.7 %; against a 1 mA standby budget, 8 % [D]. The AP30's
per-pin pull-fight table and the total (≈ 0.8-1.7 mA while playing with the screen off, ≈ 1.2 mA with typical LCD data: 0.7-1.5 % of a 115 mA playback current) are
board-level ([A3.00.10 IO power (what toggling and fighting pins cost)](../../board/00-board/10-io-power.md)); the rules that follow for the GRF pull bits are R.020602-4/-5.

**D3. Why a pull bit on an unconnected input matters.** F.020602-20: a floating CMOS input draws through current and may
toggle. An unbonded pad or an open stub is defined only by its pad pull; a store of 1 (off) makes it float. So a whole-register PULL store
(e.g. 0x00FF00FF) is not harmless: it floats every unbonded pad of that port [D].

**D4. Route bits decide inputs only (F.020602-4).** A route select picks which pin group drives the peripheral's *inputs*; the outputs are
wherever the pad IOMUX says. Hence two hazards: a wrong route makes a peripheral read the wrong pin (e.g. BT RX from GPIO1_1 = I2S LRCK) while
its outputs still appear where they were; and a right route with a pad still on GPIO drives nothing. Route and pad mux are owned by the
same driver and written together [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020602-1 | A pad follows its mux select at once and DR/DDR act only through mux 00: changing a pin between GPIO and a function glitches the line unless the safe level is set first (DR → DDR → IOMUX 00; peripheral idle before the mux moves) | D1 | ≈ 3 APB writes per hand-over (≈ 6 pclk) · code ≈ 12 B per sequence [D] | glitches on power, audio and reset lines | SETTLED (forced by F.020602-1..-21, D1-D4) | B5.01.10 door op 10 pin function; C1.01.04 pins |
| R.020602-2 | GPIO2_6's mux (function 3 = POWERHOLD) and its level hold the board's power: a wrong mux or DDR before DR can power the device off on battery (A2.06.07) | D1; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) | 1 masked store at boot [D] | power-off on battery | SETTLED (board facts) | B3.02.04 first set-up: pins and board lines |
| R.020602-3 | Unbonded pads (0D2-D7, 1B4-B7, 1C, 1D, 2C2-C7, 2D) have bits in the same registers: a whole-register PULL/IOMUX store reaches them and can float them | D3; F.020602-12 | 0 at run time · builder ban [D] | floating pads, crowbar current | SETTLED (forced by F.020602-1..-21, D1-D4) | C13 builder check; B5.01.10 |
| R.020602-4 | An unbonded pad, an eMMC D4-D7 stub or an input without an external driver floats when its pull is off (input current, crosstalk) | D3; F.020602-21 | 0 µA saved where a pull must stay; ≈ 80 µA per fought pull left on [D] | floating input current, crosstalk | SETTLED (forced by F.020602-21); pull polarity open (T.02.202-W, the root of C-19's jack-detect part) | C4.02.06 pin table (pull column) |
| R.020602-5 | A pull fought by an external driver or a driven output wastes current (up to ≈ 80 µA per pull, ≈ 0.7 mA total); the safety pins need their pulls whatever it costs (A2.06.07) | D2 | a few stores at idle entry / exit; saves up to ≈ 0.7 mA total [D] | up to ~0.7 mA wasted | SETTLED (forced by D2); pull polarity open (T.02.202-W, the root of C-19's jack-detect part) | C4.02.03 MCLK and I/O pins; C4.02.06 pin table |
| R.020602-6 | A route field written by read-OR can set but never clear a bit (route 2 → 1 gives the reserved 3); a masked store sets it exactly | D4; F.020602-15 | 1 APB read per set (≈ 2 pclk) [D] | routes that cannot be cleared; wrong input pins | SETTLED (forced by F.020602-1..-21, D1-D4) | B5.01.10; C1.01.04 |
| R.020602-7 | The AP30's route values are fixed by the board: i2c0 A, i2c1 C, uart1 A, i2s1 A, i2s0 to pads (IOMUX_CON = 0x3EFF0000 \| (2 << 2)); other values take inputs from the wrong pins | F.020602-5/6 | 1 masked store at boot [D] | inputs from the wrong pins (DAC I2C, BT RX, I2S) | SETTLED (forced by F.020602-1..-21, D1-D4) | B3.02.04 |
| R.020602-8 | Every IOMUX/PULL store changes a shared pin state: only one list (the pin table) can say which writer owns which field | F.020602-3; R.020601-3 | 0 at run time (one service owns the writes) [D] | the pin table stops being the one writer list | SETTLED (forced by F.020602-1..-21, D1-D4) | C1.01.04 pins; B5.01.10 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020602-1 | A 0xFFFFFFFF store to a PULL register | unbonded pads lose their pulls and float | — |
| E.020602-2 | GPIO2_10/11 left as I2C0A during a GPIO bus recovery | the toggles never reach the bus: switch to mux 00 before toggling | — |
| E.020602-3 | Route 2 → 1 with a read-OR helper | reserved value 3: peripheral inputs undefined | — |
| E.020602-4 | IOMUX_CON[13] (i2s1_sel) changed with the GPIO0A pad muxes untouched | only I2S1's inputs move (D4); whether it does anything else is untested | I2S Q6, home [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) |
| E.020602-5 | Changing a pin from input to output while an external driver drives it the other way (e.g. GPIO2_3 while charging) | contention until corrected; forbidden for STAT ([A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md)); for others read the input first | — |
| E.020602-6 | GRF write while the other core writes the same register | safe for different bits (mask, R.020601-2) | — |
| E.020602-7 | Stock's reboot routine and the loader's MaskROM branch leave every pin GPIO input with pull on | next image sees the reset-like pin state (not POWERHOLD-safe: [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md)) | T.02.208-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020602-1 | Pull management: pull off on driven non-safety outputs and on fought inputs in deep idle | up to ~80 µA per fought pull, ~0.7 mA total | a few stores at idle entry / exit; a timer poll for the affected inputs | medium (IO rail voltage U) | R.020602-5 limits | adopted by C4.02.03 / C4.02.06 (pull management in deep idle) |
| O.020602-2 | Per-register batches of IOMUX/PULL fields (8 pins per store) | boot pin setup ~24 stores instead of ~110 | build-time table | high | [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) | adopted by B3.02.04 (boot pin table) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020602-1 | a pad's function | stray IOMUX store; whole-register store | idle read-back of owned fields against the table (R.020601-6) | rewrite from the table | R.020601-3, R.020602-3 |
| C.020602-2 | input definition of unbonded / stub pads | its pull switched off (PULL bit set to 1) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | idle current above expectation (no direct detection) | switch the pull back on (rewrite 0) | R.020602-3/-4 |
| C.020602-3 | peripheral inputs | route field wrong | driver errors (I2C NAK, UART garbage) | rewrite; read-back after each set | R.020602-6 |

## 8. Protection and security
IOMUX and PULL registers are among the most dangerous register writes in the system: a wrong select creates two drivers on one net or
takes a power/audio pin away from its GPIO ([A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) holds the per-pin hazard list). The write mask limits a correct driver to its own
bits, so accidents between drivers are impossible; but **any code with GRF access can reconfigure every pin** [V TRM; D]. The
defence is the kernel-only rule and the builder's per-field mask list (R.020601-1, -3); detection by the idle read-back. A hostile pull-bit
write can only cost current or float an input; a hostile IOMUX write can cut power (GPIO2_6), tear a NAND command, or unmute audio (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Pull-bit polarity on this chip: GPIO0_13 input, no plug: PULL bit 5 = 0 then 1, read EXT_PORT each time | T.02.202-W | 0: reads 1 (pad pull-up on); 1: reads the external level 0 | inverted: the TRM text is wrong; fix every pull table | the pull polarity; every pull column of [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) |
| What does `pmu_st0` (GPIO2_6 mux 11) drive? | T.02.207-W ([A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md)) | — | — | R.020602-2 stays absolute either way |
| Does the stock-style "all GPIO, pulls on, DDR = 0, then SYSRESETREQ" survive on battery? | T.02.208-W ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md)) | — | — | E.020602-7 |



## 10. Cross-links
- Up: [A2.06.01 GRF: register map and write masks](01-registers.md) (register map, write mask), [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) (package LFBGA121), [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md) (pad electrical facts per domain).
- Down: [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) (pin ownership and safe states), [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) (mux hazards), [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) (board pin table), [A3.00.10 IO power (what toggling and fighting pins cost)](../../board/00-board/10-io-power.md) (IO power,
  pull-fight per net), C4.02.06 Pin table (pin table as an energy lever), C12.01.01 Build-time invariants: the catalogue (B1-B17), what the builder checks today, and its gaps (builder checks).
- Sideways: [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) (DR/DDR), [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md) (I2C bus recovery by GPIO), [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) (I2S route), [A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md) (UART1 route).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, DS-RKNanoD-1.8, munix@8e4d7b4.
