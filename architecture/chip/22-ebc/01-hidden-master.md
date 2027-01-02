# A2.22.01 EBC: the e-paper controller as a hidden bus master

> A2.22.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What is the electronic-paper display controller, why does an unused block matter, and how is it kept off? A Rockchip EBC (e-ink T-CON)
at 0x6004_0000 with an AHB slave (registers, an 8 KiB LUT) **and an AHB master** that fetches frame data from any address in `WIN_MST0/1`
by itself. The AP30 does not use it: stock never addresses it, gates both clocks and holds its reset; the panel is an IPS LCD on the VOP;
and **every EBC pin function lands on a pin the AP30 already uses** (LCD bus, I2S1, amplifier enable, DAC supply and mute, USB switch, card
and headphone detect, wheel, charger status, RTC I2C), several of them inputs driven by external chips, so muxing any EBC function would
make outputs fight external drivers. After power-on it is clocked and out of reset but idle. The hardware forces: hold its reset, then gate
both clocks, before any other master runs (planned for the start stage; today the reset is held); never mux its pin codes; keep line 2 disabled; no code may form its
address. Status: facts SETTLED by the TRM, the stock image and the recorded pin roles; whether the master ever writes memory is open.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022201-1 | Base 0x60040000, 64 KiB window; registers 0x0000-0x0050, LUT window from 0x1000 (8 KiB) | [V TRM] | RK-TRM-1.0 fig. 2-1 p. 17, ch24.4.1 |
| F.022201-2 | TRM chapter 24, pp. 392-408 | [V TRM] | RK-TRM-1.0 ch24 |
| F.022201-3 | IP: Rockchip EBC (the e-paper T-CON family of Rockchip's e-reader SoCs) | [V TRM] + [S family] | RK-TRM-1.0 ch24.1 |
| F.022201-4 | Bus: **AHB slave** (registers, LUT) **and AHB master** ("AHB master for frame data transfer (DMA)") | [V TRM] | RK-TRM-1.0 ch24.1 |
| F.022201-5 | Power domain PD_LOGIC (clocks in the PD_LOGIC group, fig. 3-3 text "dclk_ebc … PD_LOGIC") | [V TRM] | RK-TRM-1.0 fig. 1-1, table 5-1 |
| F.022201-6 | Interrupt line **2** (`ebc_int`), level, active high; no DMAC request (its own master). Core A only by the routing measured for other lines; line 2 is not in the routing record's list | [V TRM] + [U] | RK-TRM-1.0 tables 2-1, 2-2; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) |
| F.022201-7 | AP30 use: **unused**. (1) stock never addresses 0x6004xxxx; (2) stock's boot defaults gate both EBC clocks and hold its reset; (3) the AP30 panel is an IPS LCD on the VOP's i8080 bus; (4) every EBC pin is already used for something else; (5) MUNIX today holds its reset from its DMAC1 set-up on (run by the first stage and again by the main image) and its clocks still run | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/dmac/dmac.c, soc/rknanod/first/first.c |
| F.022201-8 | Function: a **source driver** shifts in one row of pixel drive codes over an 8-bit bus (`SDO[7:0]`, 4 pixels of 2 bits per `SCLK`), latches it (`SDLE`), enables its outputs (`SDOE`, chip enables `SDCE0-5`); a **gate driver** steps row by row (`GDCLK`, start pulse `GDSP`, output enable `GDOE`, direction `GDRL`). Each drive code selects +V, −V or 0 for one frame; an image transition is a sequence of up to 64-128 frames per pixel (the "waveform"); `VCOM` sets the common electrode | [V TRM] | RK-TRM-1.0 ch24.1-24.3 |
| F.022201-9 | **Direct mode**: frame data already hold the 2-bit codes ("S-data, 2 bpp"), fetched by the internal DMA and shifted out. **LUT mode**: 4 bpp or 8 bpp grey (or RGB888 / RGB565) for the old and the new image (`WIN_MST0`, `WIN_MST1`); a LUT of **2048 × 32 bits = 8 KiB** gives, for each frame number (up to 128), current level (16) and next level (16), the 2-bit code | [V TRM] | RK-TRM-1.0 fig. 24-3 |
| F.022201-10 | Other modes: window (a sub-rectangle, the rest from `sdo_default_val`), single- or multi-frame scanning, single- or multi-phase (VCOM kept across phases), diff-update (only changed pixels driven), polarity inversion of every output, power-enable outputs (`GDPWR0-2`) for the panel's PMIC, border outputs | [V TRM] | RK-TRM-1.0 ch24.3-24.4 |
| F.022201-11 | Physics, briefly: electrophoretic particles move only while a field is applied and stay put without power; images need DC-balanced waveforms or the panel degrades. Not relevant to the AP30 beyond: the block can toggle the pins of the pin table at kHz-MHz rates if they are ever muxed to it | [S general e-paper practice] + [D] | — |
| F.022201-12 | Data formats (table 24-1): DSP_LUT_MODE 0 (direct) → S-data 2 bpp (4 pixels per byte); LUT mode with WIN_FMT 00 Y 4 bpp, 01 Y 8 bpp, 10 RGB888 (table) / **RGB565 (register text)**, 11 RGB565 (table) / **RGB888 (register text)** (TRM conflict, F.022201-59) | [V TRM] | RK-TRM-1.0 table 24-1 vs p. 404 |
| F.022201-13 | `hclk_ebc` (slave + master): `CRU_CLKGATE6_CON` bit 13 (1 = off), TRM reset 0 = **on**; stock boot default 1 = off (`CLKGATE6` = 0xffffec00) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch3 CLKGATE6; STOCK-V1.7.8 |
| F.022201-14 | `dclk_ebc` source gate: `CRU_CLKGATE1_CON` bit 7 (`dclk_ebc_src_gate_en`), TRM reset 0 = **on**; stock 1 = off (`CLKGATE1` = 0xffffcf9f) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch3 CLKGATE1; STOCK-V1.7.8 |
| F.022201-15 | `dclk_ebc` source / divider: `CRU_CLKSEL5_CON` bit 8 (0 PLL, 1 USB PHY 480 MHz), bits 7:0 divider (clk = src / (div + 1)); reset 0x0f: PLL / 16; not written by stock; with bit 8 = 1 it would depend on the USB PHY's PLL ([A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md)) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch3 CLKSEL5 |
| F.022201-16 | Reset: `CRU_SOFTRST1_CON` bit 13 (`ebc_srst`), TRM reset 0 = **released**; stock 1 = held (`SOFTRST1` = 0xfffffe32) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch3 SOFTRST1; STOCK-V1.7.8 |
| F.022201-17 | MUNIX today: reset asserted in its DMAC1 set-up ("until then none of them can write to memory"), with the SFC and DMAC2; the DMA write check reports "DMA may write" whenever the EBC is out of reset; no clock id exists for the EBC, so its clocks are **not** gated (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/dmac/dmac.c, soc/rknanod/include/rknanod/cru.h |
| F.022201-18 | After a **power-on** reset the EBC is **clocked and out of reset** until start-up code changes it; it is idle because `EBC_DSP_ST.frm_st` resets to 0, and its pins reset to GPIO function (GRF iomux reset 0). After a **watchdog** reset the EBC's IP logic is reset, but whether its CRU gates and reset bit return to TRM values is [U] (the watchdog joins after the chip-reset counter) | [V TRM] + [D] + [U] | RK-TRM-1.0 ch24.4.2, ch4, fig. 3-5, ch3.8; test T.02.010-W |
| F.022201-19 | Bus access cost: an AHB slave in the 0x6000_0000 region (System bus); not measured. Access with `hclk_ebc` gated or the block in reset: undocumented and unmeasured [U]. Recorded cases on this chip: PD_HIGH off → zeros, no hang; a powered but clock-gated AHB target → hung bus; a gated APB block → silent loss (APB evidence only, it does not cover this AHB slave) | [U] + [M REC:T35 2027-01-01] + [M REC:M3] + [M REC:T22 2027-01-01] | REC:T35; REC:M3; REC:T22; test T.A2.646-W |
| F.022201-20 | Interrupt sources in `EBC_INT_CTRL`: frame flag (status bit 2, mask 5, clear 8), display end (1, 4, 7), frame end (0, 3, 6); masks are **set** at reset (0x38); clears are W1C, self-clearing after one cycle | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-21 | The internal master fetches `WIN_MST0` / `WIN_MST1` frames with burst type `WIN_CTRL` 11:9 (reset 7) and "incr num" 16:12 | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-22 | Stock touches nothing at 0x6004xxxx; only the boot defaults (clocks gated, reset held); no GRF write selects an EBC function: the AP30 pin set-up muxes those pads to GPIO, LCD, I2S1 and I2C functions | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022201-23 | An earlier guess that the stock "DISPLAY2" target (0x60090000) "is probably the EBC" is **refuted**: wrong address, and the EBC has no push-data register | [V TRM] + [D] | [A2.20.05 The 0x6009_0000 "DISPLAY2" window](../20-usb-otg/05-display2-window.md) |

**Pins: every EBC function lands on a pin the AP30 uses** (EBC iomux codes per pad from TRM table 24-2 and the GRF chapter: `11` for most,
`10` for `gdrl` and `gdpwr2`; AP30 roles as recorded; board home [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md)):

| F-id | Statement (EBC signal · pad · AP30 role · what EBC muxing would do) | Mark | Source key |
|---|---|---|---|
| F.022201-24 | `vcom` · GPIO0_B3 (GPIO0_11) · **microSD card detect input** (active low) · drives a line the socket's switch pulls: contention, false insert/remove events | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 table 24-2, ch4 |
| F.022201-25 | `sdclk` · GPIO0_B4 (GPIO0_12) · **analog source switch** (1 = the DAC off the jacks) · toggles the audio switch at SCLK rate: noise / pops on the headphones | [V TRM] + [M REC:M7b] | RK-TRM-1.0 table 24-2; REC:M7b |
| F.022201-26 | `gdclk` · GPIO0_B5 (GPIO0_13) · **3.5 mm headphone detect input** · contention, false plug events | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 table 24-2 |
| F.022201-27 | `gdsp` · GPIO0_B6 (GPIO0_14) · **USB data switch select** (1 = SoC, 0 = the USB-audio chip) · flips the USB lines at GSP rate: the host sees devices appear / vanish | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 table 24-2 |
| F.022201-28 | `gdoe` · GPIO0_B7 (GPIO0_15) · **LCD_CSN** · panel bus garbage | [V TRM] | RK-TRM-1.0 table 24-2, table 15-1 |
| F.022201-29 | `sddo0-7` · GPIO0_C0-C7 (GPIO0_16-23) · **LCD D0-D7** · panel bus garbage | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-30 | `sdle` · GPIO0_D0 (GPIO0_24) · **LCD_WRN** · random writes into the panel (pixels and commands) | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-31 | `sdoe` · GPIO0_D1 (GPIO0_25) · **LCD_RS** · random command/data selection | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-32 | `gdrl` (code 10) · GPIO1_A0 (GPIO1_0) · **I2S1 CLK** / charge line (stock GPIO) [U role] · audio clock destroyed; charge behaviour | [V TRM] + [U] | RK-TRM-1.0 table 24-2 |
| F.022201-33 | `sdshr` · GPIO1_A1 (GPIO1_1) · **I2S1 LRCK** · audio framing destroyed | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-34 | `sdce2` · GPIO1_A2 (GPIO1_2) · **I2S1 SCLK** · audio bit clock destroyed | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-35 | `sdce1` · GPIO1_A3 (GPIO1_3) · **I2S1 SDO** · audio data destroyed | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-36 | `sdce4` · GPIO1_A4 (GPIO1_4) · **headphone amplifier enable** (low = silent) · amplifier switched on/off at line rate: **pops** | [V TRM] + [M REC:M7b] | RK-TRM-1.0 table 24-2; REC:M7b |
| F.022201-37 | `gdpwr0` · GPIO2_A0 (GPIO2_0) · **volume wheel A input** (encoder) · the pad drives a line the encoder contact shorts to ground: short-circuit current while the contact is closed | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 table 24-2 |
| F.022201-38 | `sdce0` · GPIO2_A1 (GPIO2_1) · **DAC mute** (1 = muted; role under C-2) · mute toggling | [V TRM] + [M REC:M7b] | RK-TRM-1.0 table 24-2; REC:M7b |
| F.022201-39 | `gdpwr2` (code 10) · GPIO2_A2 (GPIO2_2) · **DAC supply / reset** · DAC power-cycled by `pwr_en` | [V TRM] + [M REC:M5, REC:M7a] | RK-TRM-1.0 table 24-2; REC:M5; REC:M7a |
| F.022201-40 | `gdpwr1` · GPIO2_A3 (GPIO2_3) · **charger status input** (0 = charging) · contention with the charger chip's status output | [V TRM] + [M REC:M5] | RK-TRM-1.0 table 24-2; REC:M5 |
| F.022201-41 | `sdce3` · GPIO2_B0 (GPIO2_8) · second headphone-detect input · contention | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-42 | `border1` · GPIO2_B1 (GPIO2_9) · **volume wheel B input** · as `gdpwr0` | [V TRM] | RK-TRM-1.0 table 24-2 |
| F.022201-43 | `sdce5` / `border0` · GPIO2_B2 / B3 (GPIO2_10 / 11) · **RTC I2C0A SCL / SDA** · I2C bus garbage: possible spurious RTC writes | [V TRM] | RK-TRM-1.0 table 24-2 |

**Register map** (TRM ch24.4) and errata:

| F-id | Statement (offset · name · reset · fields · use) | Mark | Source key |
|---|---|---|---|
| F.022201-44 | 0x0000 `EBC_DSP_ST` · 0 · 8:2 `frm_total_num` (frames = n + 1, up to 128); 0 `frm_st` (write 1: start a frame; read: hold status) · never | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-45 | 0x0004 `EBC_EPD_CTRL` · **TRM conflict on the reset value**: the register summary gives 0x00006400, the field table gives `dsp_gd_end` (26:16) = 0x0d7, i.e. 0x00D76400 · 31:27 `dsp_gd_st`, 26:16 `dsp_gd_end`, 15:8 `dsp_sce_width` (0x64), 4:2 `pwr_en` (drives `GDPWR0-2`), 1 gate scan direction, 0 source scan direction. Nothing here depends on which reading holds (the block is kept in reset); a read after release decides | [V TRM] (both readings) | RK-TRM-1.0 ch24.4.1 summary vs ch24.4.2; test T.A2.648-W |
| F.022201-46 | 0x0008 `EBC_DSP_CTRL` · 0x00030000 · 31:30 `dsp_swap`, 29 diff-update, 28 LUT mode, 27 VCOM multi-phase, 26-20 output polarity inversions (GOE, GSP, GCLK, SCE, SOE, SLE, SCLK), 19:16 `sclk_div` (3), 15:0 `sdo_default_val` | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-47 | 0x000C / 0x0010 `EBC_DSP_HTIMING0/1` · 0x013b000a / 0x0139000d · 26:16 horizontal period (315) / active end (313); 7:0 hsync (SLE) width (10) / active start (13) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-48 | 0x0014 / 0x0018 `EBC_DSP_VTIMING0/1` · 0x026b0004 / 0x02610008 · 26:16 vertical period (619) / active end (609); 7:0 vsync (GOE) width (4) / active start (8) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-49 | 0x001C `EBC_DSP_ACT_INFO` · 0x025800c8 · 26:16 height (600), 10:0 width (200 = 800 pixels / 4 per SCLK) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-50 | 0x0020 `EBC_WIN_CTRL` · 0 (summary) · 17 `win_en`, 16:12 AHB incr num, 11:9 AHB burst type, 8:2 FIFO almost-full level, 1:0 `win_fmt` | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-51 | 0x0024 / 0x0028 `EBC_WIN_MST0` / `MST1` · 0 · old / new image start address (the master reads from here) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-52 | 0x002C-0x0034 `EBC_WIN_VIR` / `ACT` / `DSP` · 0x320 / 0x02580320 / 0x02580320 · virtual (stride) width 800; active and display height/width 600/800 | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-53 | 0x0038 `EBC_WIN_DSP_ST` · 0 (summary) · window start y (26:16) / x (10:0) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-54 | 0x003C `EBC_INT_CTRL` · 0x00000038 · 15:9 flag frame number; 8:6 W1C clears; 5:3 masks (1 = masked); 2:0 status | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-55 | 0x0040-0x004C `EBC_VCOM0-3` · 0 · 2-bit VCOM code per frame, 16 frames per register (frames 0-63) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-56 | 0x0050 `EBC_CONFIG_DONE` · 0 · 0: write 1 to copy the mirror registers into the working ones (applied at the next frame start) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-57 | 0x1000-0x2FFF `EBC_LUT_ADDR_MAP` · 0 · 8 KiB LUT RAM (2048 × 32 bits) · candidate scratch RAM (O.022201-2) | [V TRM] | RK-TRM-1.0 ch24.4.2 |
| F.022201-58 | Any other offset: unassigned · never | [V TRM] (absent) | RK-TRM-1.0 ch24.4.1 |
| F.022201-59 | **TRM conflicts and errata**: `win_fmt` encoding differs between table 24-1 and the `EBC_WIN_CTRL` text (unresolved [U]); `win_fmt` described as bits 1:0 but the bit table shows bit 1 "RO reserved" and the field at bit 0; `EBC_WIN_CTRL` reset: summary 0, field text burst type 7 and FIFO level 0x70 (= 0x00000FC0); `EBC_WIN_DSP_ST` reset: summary 0, text y 8 / x 13 (0x0008000d); `pwr_en` "Power enable[3:0]" over bits 4:2 (three bits, three `GDPWR` pins); SCLK formula "SCLK = (DSP_CLK_DIV + 1) × DCLK" (register text) vs table 24-3 "SCLK = 4 DCLK (8.3125 MHz)" with DCLK 33.25 MHz — the table means a period of 4 DCLK, i.e. SCLK = DCLK / (div + 1) [D]; frame counts: "up to 128 frames every scanning" and `frm_total_num` up to 128, but "the max display frame is 64" and VCOM0-3 cover frames 0-63 only; typos ("button to top", "copyright of the mirror register", VTIMING1 titled "setting0"); the VOP pin table names pad GPIO0_C1 "SPI0Atx", the EBC table "SPI0Arx" (correct per GRF); `dsp_width` 200 for 800 pixels is consistent (4 pixels per SCLK at 2 bpp × 8 bits) [D], not an error | [V TRM] + [D] | RK-TRM-1.0 pp. 392-407 |

## 3. Derivation
**D1. No EBC function can ever be muxed on the AP30** [D from F.022201-24..43]. Every EBC signal shares its pad with a used signal, and
several conflicts are outputs fighting external drivers (card detect, headphone detect, charger status, encoder contacts, RTC I2C): electrical
contention, not only wrong logic. This is the strongest reason to keep the EBC pin codes out of every GRF write: the pin table used for GRF
writes is generated, and EBC codes are not representable in it (R.022201-3; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md)).

**D2. Bandwidth if started by mistake** [D from the reset values]. Default timings, LUT mode 4 bpp, diff update reading both images:
frame = 800 × 600 × 0.5 B × 2 images = 480,000 B. Frame time = HTOTAL × VTOTAL / SCLK = 315 × 619 / f_SCLK; with dclk = PLL / 16 and
SCLK = dclk / (sclk_div + 1) = dclk / 4: at today's 200 MHz PLL, f_SCLK = 3.125 MHz → 62.4 ms per frame → 7.7 MB/s ≈ 1.9 M words/s = **share of
one RAM port's access slots 4 % at 48 MHz, 1.3 % at 144 MHz, 1 % at 200 MHz** (if `WIN_MST` points into SRAM; at reset it points to the
boot-ROM area); at T-144's PLL of 144 MHz the frame takes 86.7 ms and the rate falls to 5.5 MB/s. Not catastrophic for audio, but uncontrolled.

**D3. Clock power wasted while unused** [D]. Two clock branches toggle (`hclk` at the bus clock, `dclk` at PLL / 16 = 12.5 MHz at 200 MHz,
9 MHz at 144 MHz). CMOS dynamic power P = α·C·V²·f per clocked node; the EBC's flop count and clock-tree capacitance are unknown [U], so the
saving from gating is unknown in mA but strictly positive (T.A2.647-B).

**D4. Pin contention current if ever muxed** [D]. Limited by the pad's output drive into the external pull or switch: with a 33 kΩ-class
pull ≤ 0.1 mA (harmless); into a closed encoder contact or a push-pull external output it is the pad's short-circuit current [U value: the
datasheet's drive-strength table not read here].

**D5. Keep-off order, every reset type** (power-on, watchdog, SYSRESETREQ, CRU global soft reset):
1. **Assert `ebc_srst`** (SOFTRST1 bit 13 = 1) while its clocks still run — a synchronous reset needs the clock to take effect [D,
   synchronous-reset practice]; this also stops any master activity a previous image started.
2. **Gate `hclk_ebc`** (CLKGATE6 bit 13 = 1) and **`dclk_ebc_src`** (CLKGATE1 bit 7 = 1).
3. No GRF iomux of the pin table holds an EBC code (the normal pin set-up writes every one of those pads anyway).
4. NVIC line 2 disabled, pending cleared.
This belongs in the **start stage's first steps**, before DMAC1 and before any other master is enabled; today it happens in the first
stage's DMAC1 set-up (its fourth step), so until then, and after a watchdog reset until that point, the master is armed but idle; the
clocks stay on. Cost: 3 write-masked CRU stores + 1 NVIC store ≈ 4 APB stores (≈ 320 ns at pclk 25, ≈ 224 ns at pclk 36). The held state is
confirmed by reading SOFTRST1 back (always clocked), not the EBC. No teardown at run time: it is never brought up. Before a SYSRESETREQ to
the loader, returning these bits to TRM reset values (clock on, released) is not needed for the loader's known paths [U: loader use of the
EBC unknown; nothing suggests it]; the USB rule of "power-on state before handing over" ([A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](../20-usb-otg/04-interrupts-and-states.md): CRU bits at their reset values, GRF controls at the values read after a power-on) would say release and
ungate. Either is safe as long as the pins stay GPIO; today's planned reboot releases and ungates every block ([B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md)).

**D6. Owner.** The start stage holds it off; after that nobody owns it: reset held, both clocks gated, never muxed. Reason: no AP30 function
needs it (D1), it is a bus master (F.022201-4), its pins collide with used signals (D1). The kernel only reads the hardware record and audits the CRU
bits (R.022201-4); a future board that uses the EBC would give it to a display driver on core A.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022201-1 | The EBC is a bus master that power-on leaves clocked and released: `ebc_srst` must be asserted (clock running), then `hclk_ebc` and `dclk_ebc_src` gated, in the start stage's first steps before DMAC1 or any master; repeated after every reset type | D5, F.022201-18 | 0 B · ~16 B · ≈ 4 APB stores once per boot · removes idle clock power | master armed; clock-tree power wasted | WORKING | [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) |
| R.022201-2 | Masks cleared plus a set status bit make a level storm on line 2: NVIC line 2 is never enabled and its pending bit is cleared at boot | F.022201-20 | 0 · ~8 B · 2 NVIC stores once · 0 | level storm once a status bit is set with masks cleared | WORKING | [B3.02.07 First set-up of interrupts, vectors and debug units: NVIC, VTOR, SysTick, SHCSR, DWT and FPB at hand-over](../../startup/04-first-set-up/07-interrupts-vectors-debug.md) |
| R.022201-3 | Every EBC pin code lands on a used pin, several against external drivers (D1): no GRF write may select an EBC code (11, or 10 for `gdrl`/`gdpwr2`) on any pad of the pin table; the pin table is generated and cannot represent EBC codes | D1 | 0 · 0 · 0 · 0 | LCD garbage, audio destroyed, amplifier pops, USB switch flapping, RTC writes, output-vs-external-driver contention | SETTLED (forced by F.022201-24..43) | C4.02.06 Pin table, [B5.01.10 Pin function changes with an owner check (door operation 10)](../../startup/07-door-operations/10-pin-function.md) |
| R.022201-4 | One CRU store re-arms the master: the held state (SOFTRST1 bit 13, CLKGATE6 bit 13, CLKGATE1 bit 7) is read back at boot and periodically (3 loads); the DMA write check treats a released EBC as a writer (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | § 8, F.022201-4, F.022201-17 | 0 · ~16 B · 3 APB loads per audit (≈ 240 ns at pclk 25) · 0 | a live, unowned bus master, outside the DMA checks | WORKING | [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| R.022201-5 | No MPU and an unknown gated-access behaviour: no code may form 0x6004_0000-0x6004_FFFF (a build-time scan) | F.022201-19 | 0 run time · build-time scan · 0 · 0 | a stall on a stray access, or an armed master | WORKING | C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022201-1 | Power-on or watchdog reset, before the first CRU writes | EBC clocked, out of reset, idle (frm_st = 0, pins GPIO): harmless; D5 as early as possible (after a watchdog reset the CRU state is [U]: D5 regardless) | T.02.010-W |
| E.022201-2 | The loader leaves EBC state | unknown [U]: D5 regardless | — |
| E.022201-3 | A bug accesses 0x6004xxxx while gated | stall → watchdog, or a completed access [U]; the build-time address scan prevents it | T.A2.646-W |
| E.022201-4 | A bug releases the reset and starts a frame | the master reads the ROM area (WIN_MST = 0); bandwidth (D2); CRU audit | — |
| E.022201-5 | A GRF pin-table bug selects code 11 on GPIO0_B6 | USB switch flaps at GSP rate: pin table generated, never hand-written | — |
| E.022201-6 | CRU global soft reset (0xFDB9) | CRU reset → EBC clocked/released, GRF kept (GRF/GPIO survive): pins stay GPIO; D5 again | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022201-1 | Gate `hclk_ebc` and `dclk_ebc_src` at boot | clock-tree power of an unused block [U amount] | 0 · ~8 B · 2 masked CRU stores once · small gain | high (do) | T.A2.647-B for the size | adopted as a start-stage step: [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) |
| O.022201-2 | **8 KiB LUT RAM as extra scratch memory** | +8 KiB of RAM in PD_LOGIC (0.8 % of the chip's 1 MiB), e.g. for rarely used buffers | needs `hclk_ebc` on and the reset released (master idle); word access cost unknown; the LUT may be narrower than 32 bits or write-only [U]; a released EBC is a bus master to audit | low priority | T.A2.645-W first | deferred (test): C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated |
| O.022201-3 | Reuse as a pattern generator (8-bit parallel output from memory at SCLK rate) | none on the AP30: every pin is taken (D1) | — | — | — | rejected (no free pins) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022201-1 | bus bandwidth, interrupts | released, clocked and started by stray stores: the master reads frames from its window addresses (0 at reset → the boot-ROM region) and runs the panel timing; interrupts if unmasked; pins unaffected unless muxed (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | CRU read-back audit | reset | R.022201-1, R.022201-4 |
| C.022201-2 | RAM | its frame address pointing at RAM: the master reads that RAM; if diff-update mode writes back the "old" image [U], it **writes** RAM: memory corruption by DMA (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | memory checks only | reset; data maybe not | as above; the DMA-write audit counts the EBC as a writer |
| C.022201-3 | external chips | `EBC_EPD_CTRL.pwr_en` with any `GDPWR` pad muxed to the EBC drives GPIO2_0 (wheel), GPIO2_2 (DAC supply), GPIO2_3 (charger status) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | wheel stuck / DAC gone / charge status wrong | restore pins ⚠ **Can make the player unusable for good:** the EBC's panel-power outputs on GPIO2_0, GPIO2_2 and GPIO2_3 fight the wheel, the DAC supply switch and the charger's status output; a lasting contention may damage those pads or chips. | R.022201-3 |
| C.022201-4 | external chips and pads | GRF iomux code 11 (or 10) on any pad of the pin table: LCD garbage, audio destroyed, amplifier pops, USB switch flapping, I2C/RTC garbage (spurious RTC register writes: re-set the time), output-vs-external-driver contention on card-detect, headphone-detect, charger-status, encoder and I2C lines (pad short-circuit current while it lasts, D4) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | symptoms per row | logic yes; physical stress from contention while it lasts ⚠ **Can make the player unusable for good:** EBC outputs driven against the card-detect, headphone-detect, charger-status, encoder and I2C lines carry short-circuit current while it lasts and may damage those pads or the chips behind them. | R.022201-3 |
| C.022201-5 | nothing while gated | `CRU_CLKSEL5` bit 8 = 1 (`dclk_ebc` from the USB PHY PLL) | — | — | irrelevant while gated |
| C.022201-6 | availability | `EBC_INT_CTRL` masks cleared + NVIC line 2 enabled: level storm once a status bit is set (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | — | — | R.022201-2 |
| C.022201-7 | availability | a bug accessing 0x6004xxxx with the block gated / in reset: a stall [U] → watchdog | via watchdog | — | R.022201-5 |
| C.022201-8 | nothing | LUT RAM contents (unused) | — | — | — |

## 8. Protection and security
- **A bus master outside DMAC1's audit** [V TRM ch24.1]: any code that can write the CRU bits and the EBC registers (core-B code is the
  weakest path; no MPU) can make the EBC read arbitrary memory (`WIN_MST0/1` take any 32-bit address). It cannot put that data anywhere a
  remote attacker sees (its outputs are pins, all taken on the AP30), so the read is useless without physical probing; a write-back (diff
  mode) [U] would make it a DMA writer able to bypass software memory protection (T.A2.644-W; gadget view C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).
  Persistence: none by itself (RAM only).
- **Defence:** reset held + clocks gated from the start stage's first steps; the address range and the EBC CRU bits kernel-only (no MPU:
  confinement by the app checker, C5.03.01 The checker in the kernel: passes, tables, where it runs); today's DMA-write check treats a released EBC as a writer. Cost: nothing at
  run time.
- **Physical attacker with the board:** nothing to reach (the pins are wired to other parts).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022201-1 | T.A2.644-W (test image, needs approval before a player run): pins left GPIO; WIN_MST0/1 → two SYSRAM0 buffers with known patterns + guard words, diff + LUT mode, one frame, compare | buffers unchanged (read-only master) | any changed word: the EBC is a DMA writer (keep the audit) | R.022201-4 |
| Q.022201-2 | T.A2.645-W: release + ungate, write 2048 distinct words to the LUT, read back | all 32-bit words read back | narrower / write-only / zeros: drop the scratch idea | O.022201-2 |
| Q.022201-3 | T.A2.646-W: watchdog seen counting, step mark in PMU-SRAM, read `EBC_EPD_CTRL` with `hclk_ebc` gated | stall → watchdog reset (as the clock-gated AHB precedent) | a value returned (0 or stale) or a bus fault | F.022201-19, [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| Q.022201-4 | T.A2.647-B: USB meter, idle screen-off state, EBC gates on vs off, 1 min each | a small drop (tens of µA?) | no measurable difference | O.022201-1, D3 |
| Q.022201-5 | T.A2.648-W: read `EBC_EPD_CTRL`, `EBC_WIN_CTRL` / `EBC_WIN_DSP_ST` after release | field-text values (0x00D76400, 0xFC0, 0x0008000d) | summary values (0x00006400, 0, 0) | F.022201-45, F.022201-59 |

## 10. Cross-links
- Up: C1.01.21 Unused blocks: the keep-off policy and the reasons; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 2; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE1/6, SOFTRST1; [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md); [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md); [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md).
- Down: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md); [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) — EBC held from the start stage on; C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention; C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width; C4.02.07 Gate masks; C4.02.06 Pin table.
- Sideways: [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) — the other hidden master; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md); [A2.20.05 The 0x6009_0000 "DISPLAY2" window](../20-usb-otg/05-display2-window.md) — not the EBC;
  [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md) — card detect on GPIO0_B3; C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch24 (pp. 392-408), tables 2-1, 2-2, 24-1, 24-2, 24-3, fig. 24-3; ch3 CLKGATE1 bit 7, CLKGATE6 bit 13, CLKSEL5, SOFTRST1 bit 13, § 3.4, fig. 3-5, § 3.8; ch4 GRF iomux tables; table 5-1.
- RK-DS-1.8 — pin table.
- STOCK-V1.7.8 — boot defaults (clocks gated, reset held); register-access list (no EBC access).
- MUNIX@8e4d7b4 — soc/rknanod/dmac/dmac.c, soc/rknanod/first/first.c, soc/rknanod/include/rknanod/cru.h.
- REC:M5, REC:M7a, REC:M7b, REC:M3, REC:T22 (2027-01-01), REC:T35 (2027-01-01).
