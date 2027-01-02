# A2.21.01 VOP in MCU mode: the i8080 display controller

> A2.21.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What is the RKNanoD's display controller, how does it turn AHB stores into i8080 write cycles to the panel, and how do commands and pixels
differ? A Rockchip "VOP_MCU" block at 0x6007_0000 (13 registers, version 0x01022220), an AHB slave **without bus master** that emits
8-bit i8080 write cycles on 11 pads (CSN, WRN, RS, D0-D7: **no RDN, no TE, no D8-D15**). Stores to `VOP_MCU_CMD` (RS = 0) and `VOP_MCU_DATA`
(RS = 1) become bus cycles either directly (byte mode, `sw_wdata_bypass_en`) or through a FIFO whose split mode cuts each store into 2 or
4 bus bytes (pixels by CPU or by DMAC1 on request 14). Commands must go in byte mode: in a split mode one CMD store sends extra command
cycles, which can write any panel register. The panel controller is a separate chip with its own GRAM (its facts:
[A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md)); the VOP can neither read it nor see its scan. Status: facts SETTLED by the TRM and device records; the
command-order alternative and the TE wiring are open.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022101-1 | Base 0x60070000, 64 KiB window, 13 registers used (0x00-0x30); 0x34-0xFFFF unassigned | [V TRM] | RK-TRM-1.0 fig. 2-1 p. 17, ch15.4 |
| F.022101-2 | TRM chapter 15, pp. 284-294 | [V TRM] | RK-TRM-1.0 ch15 |
| F.022101-3 | IP: Rockchip "VOP_MCU" (register prefix `VOP_MCU_`, a "compatible with NanoC" path); `VOP_MCU_VERSION` reads 0x01022220 (TRM reset value 0) | [V TRM] + [M REC:M4 R1 2026-11-25] | RK-TRM-1.0 ch15.2, ch15.4; REC:M4 |
| F.022101-4 | AHB slave only, 32-bit; **no bus master**: pixels arrive by CPU stores or by DMAC1 writing `VOP_MCU_DATA` with handshake request 14 | [V TRM] | RK-TRM-1.0 ch15.1.1, table 2-2, ch15.3.2 fig. 15-4 |
| F.022101-5 | Power domain PD_LOGIC; no separate power switch | [V TRM] | RK-TRM-1.0 table 5-1, fig. 1-1 |
| F.022101-6 | Interrupt line 39 (`lcdc_int`), level, core A only; DMA request 14 on DMAC1 (details: [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md)) | [V TRM] + [M REC:M3b] | RK-TRM-1.0 tables 2-1, 2-2; REC:M3b |
| F.022101-7 | One instance: stock helpers take an instance index × 0x34, always 0; a second instance at 0x60070034 does not exist | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022101-8 | AP30 use: every pixel and every panel command goes through it (stock and MUNIX) | [V stock V1.7.8] + [V munix@8e4d7b4] + [M REC:M4, REC:M4D, REC:M4N, REC:T13] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/vop/vop.c |
| F.022101-9 | Not this block: the panel controller (240×320 native, own GRAM, MADCTL, scan oscillator) on the panel FPC, reset GPIO2_15; the backlight is PWM0 on GPIO2_4 | [V stock V1.7.8] | [A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md), [A2.12.02 PWM0 channel 0: the backlight channel](../12-pwm/02-backlight-channel.md) |
| F.022101-10 | Data paths (TRM fig. 15-1): (1) register path ("NanoC compatible"): with `sw_wdata_bypass_en` (CON bit 11) each store to CMD or DATA becomes bus cycles directly — used for panel commands and parameters (CON = 0x800); (2) RGB565 through the FIFO: CON bit 11 clear, input RGB565, DATA stores go through `vop_fifo` to `mcu_tcon`; (3) YUV420 through FIFO + line buffer ([A2.21.04 VOP paths and features the AP30 does not use](04-unused-paths.md)); (4) read path ([A2.21.04 VOP paths and features the AP30 does not use](04-unused-paths.md)) | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch15.2 fig. 15-1 |
| F.022101-11 | Write split (CON 2:1): none / two / three / four phases; two-phase = one pixel per 16-bit store (2 bus bytes), four-phase = two pixels per 32-bit store (4 bus bytes). Stock: 0x002 (two-phase) for CPU fills, 0x006 (four-phase) for DMA; MUNIX: PIX16 = 0x002, PIX32_HWS = 0x016 for DMA | [V TRM] + [V stock V1.7.8] + [V munix@8e4d7b4] | RK-TRM-1.0 ch15.4; MUNIX@8e4d7b4 soc/rknanod/vop/vop.c, services/display/disp.c |
| F.022101-12 | Two-phase sends the **high** byte of a 16-bit store first; four-phase sends the upper half-word first, the lower first with `hw_swap` (CON bit 4) | [M REC:M4 R7/R8] | REC:M4 |
| F.022101-13 | A CMD store in a split mode sends more than one command cycle; the extra 0x00 cycle (NOP) broke CASET/RAMWR | [M REC:M4 R6] | REC:M4 |
| F.022101-14 | `VOP_MCU_CON` (0x00, reset 0): 15:13 `sw_mcu_burst` (dummy-write masking for INCR4/8/16 burst stride: 000 single, 001 INCR4, 010 INCR8, 111 INCR16); 12 `sw_auto_ckg`; 11 `sw_wdata_bypass_en`; 10 `sw_dither_down_en`; 9 `sw_mcu_uv_swap`; 8 `sw_mcu_input_format` (0 RGB565, 1 YUV420); 7:6 `sw_mcu_y2r_mode` (00 BT601 limited, 01 BT709 limited, 10 BT601 full); 5 `sw_mcu_byte_swap`; 4 `sw_mcu_hw_swap`; 3 `sw_mcu_bits` (0 8-bit, 1 16-bit); 2:1 `sw_mcu_wr_phase` (none/2/3/4); 0 `sw_mcu_idle_dir` (0 data pins input when idle, 1 output). Values used: 0x800 / 0x002 / 0x006 / 0x016 | [V TRM] | RK-TRM-1.0 ch15.4 |
| F.022101-15 | Register list: 0x00 CON; 0x04 VERSION; 0x08 TIMING ([A2.21.02 VOP timing register](02-timing-registers.md)); 0x0C LCD_SIZE (20:12 height − 1, 8:0 width − 1, max 400; [A2.21.04 VOP paths and features the AP30 does not use](04-unused-paths.md)); 0x10 FIFO_WATERMARK ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md)); 0x14 SRT (bit 0 soft reset, self-clearing; A2.21.04); 0x18 INT_EN, 0x1C INT_CLEAR, 0x20 INT_STATUS, 0x24 STATUS (A2.21.03); 0x28 **CMD** (write: 7:0 command byte, 31:8 extra bytes in split mode; read: panel status byte); 0x2C **DATA** (write: data byte(s) / pixels; read: panel data byte); 0x30 START (A2.21.04); all reset 0 | [V TRM] | RK-TRM-1.0 ch15.4 |
| F.022101-16 | Maximum picture size 400 × 400 | [V TRM] | RK-TRM-1.0 ch15.1.1 |
| F.022101-17 | Pins (function 1 = `01` in the GRF iomux): `lcd_csn` GPIO0_B7 (GPIO0_15; `GRF_GPIO0B_IOMUX` 15:14; other functions I2S0_CLK (10), EBC_GDOE (11)); `lcd_d0..d7` GPIO0_C0..C7 (GPIO0_16..23; `GRF_GPIO0C_IOMUX` 1:0 … 15:14; SPI0A, UART2B (10), EBC_SDDO0-7 (11)); `lcd_wrn` GPIO0_D0 (GPIO0_24; `GRF_GPIO0D_IOMUX` 1:0; I2C2B_SCL (10), EBC_SDLE (11)); `lcd_rs` GPIO0_D1 (GPIO0_25; `GRF_GPIO0D_IOMUX` 3:2; I2C2B_SDA (10), EBC_SDOE (11)) | [V TRM] + [V prelim DS] | RK-TRM-1.0 table 15-1, ch4 GRF iomux; RK-DS-1.8 pin table |
| F.022101-18 | 11 outputs only: **no RDN, no TE input, no D8-D15**; the panel's tearing-effect output (enabled by stock with command 0x35) reaches no VOP input; whether TE or RD reach any GPIO is open | [V TRM] + [U] GPIO | RK-TRM-1.0 table 15-1; test T.03.222-B |
| F.022101-19 | Pad defaults: pull-up on all eleven; pull-up 33-62 kΩ at 3.3 V | [V prelim DS] | RK-DS-1.8 pin table ("default pull up"), electrical table |
| F.022101-20 | Clock `hclk_vop` (TRM table name `hclk_lcdc`) from `hclk_logic`, gate `CRU_CLKGATE7_CON` bit 15 (1 = off); reset `lcdc_srst` = `CRU_SOFTRST0_CON` bit 13 (1 = held); TRM reset values gate 0 (clock on), reset 0 (released) | [V TRM] | RK-TRM-1.0 ch3 CLKGATE7, SOFTRST0, reset values |
| F.022101-21 | Stock boot defaults: `CLKGATE7` = 0xffff4000 (bit 15 = 0: clock on); `SOFTRST0` = 0xffffe67f (bit 13 = 1: **held in reset** until display init) | [V stock V1.7.8] + [D decode] | STOCK-V1.7.8 |
| F.022101-22 | Stock's VOP routines: CON = value; CON bits 2:1 by read-modify-write — the **only VOP read** in the firmware; stores to +0x28 / +0x2C with no barriers and no waits; the window routine CON 0x800 → CASET (+24 column offset) → RASET → RAMWR → CON 0x002; standby / wake DISPOFF + SLPIN / SLPOUT 120 ms + DISPON with the clock gate off / on around them (reboot / power-off only). Never: LCD_SIZE, FIFO_WATERMARK, SRT, INT_*, STATUS, START, VERSION | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022101-23 | Stock's panel init: GPIO2_15 reset H 10 ms / L 100 ms / H 10 ms; SWRESET; the vendor table; TEON; MADCTL 0xA0; COLMOD 0x05; SLPOUT 120 ms; DISPON; then two-phase | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022101-24 | MUNIX today: pins to function 1, clock on, CRU reset pulse, DSB, timing 2/8/2, byte mode; a mode switch drains first unless the caller asserts "drained"; the display service runs the panel in native orientation (MADCTL 0x00), four-phase with half-word swap, DMA rows with request 14 and 16-item bursts of 32-bit words, one drain per flush; command callers switch to byte mode; VERSION is not read | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/vop/vop.c, services/display/disp.c |
| F.022101-25 | **TRM conflict**: application notes 15.6.2/3 pair "fig. 1-2a → hw_swap = 1 + four-phase; fig. 1-2b → hw_swap = 0 + two-phase"; the device shows four-phase works with either layout depending on the swap bit (no swap: upper half-word first; swap: lower first). This page builds on the device result | [V TRM] + [M REC:M4 R7/R8] | RK-TRM-1.0 ch15.6; REC:M4 |
| F.022101-26 | TRM errata: table 15-1 gives `lcd_csn`'s iomux as `GRF_GPIO2B_IOMUX[15:14]`, the GRF chapter's `GRF_GPIO0B_IOMUX` 15:14 = 01 is right (stock and MUNIX mux it there); table 15-1 pad names `lcd_d1` "SPI0Atx" (GRF / EBC table / pin table: SPI0A_RX), `lcd_d5` "UART2Brx" (UART2B_TX), `lcd_d7` "UART2Brts" (UART2B_CTS); CON bit 5 `byte_swap` described with the same words ("half-word swap") as bit 4; figure references "figure 1-1 / 1-4 / 4-1" mean figs. 15-1 / 15-4 / 15-8 | [V TRM] | RK-TRM-1.0 p. 286 vs pp. 60, 288 |
| F.022101-27 | Panel-side constraints on the VOP (panel facts in A3.07): refresh from its own GRAM at 59.95 Hz (16.68 ms ± 0.01), scan along screen columns right to left, crossing the visible width in ≈ 15 ms; any write the scan front crosses shows a tear; GRAM kept in sleep; hardware scroll moves horizontally in landscape | [M REC:M4N, REC:M4 R10] | [A3.07.06 JD9853 panel: refresh and scan](../../board/07-jd9853-panel/06-refresh-and-scan.md) |
| F.022101-28 | Merging windows per string cut busy samples by 46 %; batching by pixel mode is today's display-service policy | [V munix@8e4d7b4] + [M] | MUNIX@8e4d7b4 services/display/disp.c |
| F.022101-29 | GPIO2_15 (panel reset) is also JTAG0 TCK | [V TRM] (pin functions) | RK-TRM-1.0 ch4 GRF iomux; [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../../board/07-jd9853-panel/04-reset.md) |
| F.022101-30 | After a watchdog reset the GPIO2 block's IP logic is reset: GPIO2_15 becomes an input; with its pad pull it reads high or floats | [D from TRM fig. 3-5] + [U] level | RK-TRM-1.0 fig. 3-5 |
| F.A22101-1 | A missing power or clock never shows as a correct answer on this chip: zeros with PD_HIGH off, a lost store and an old value for a gated APB block, a hang for a clock-gated AHB target (the VOP is AHB; the APB result does not cover it). So a VOP set-up is confirmed only by a non-zero read of a known value (VERSION 0x01022220) with the queue empty, the clock gate known to be open | [M REC:T35 2027-01-01] + [M REC:T22 2027-01-01] + [M REC:M3] + [D] | REC:T35; REC:T22; REC:M3 |

## 3. Derivation
**D1. Commands only in byte mode** [D from F.022101-13, F.022101-15]: in a split mode the VOP cuts a CMD store into 2 or 4 bus cycles; the
extra cycles carry RS = 0 and whatever bytes the store held (0x00 = NOP in the recorded run). A NOP ends a RAMWR and shifts parameters into
command positions, so a CASET/RASET/RAMWR sequence is lost; with other store contents the extra cycles are arbitrary commands, which can
reach any panel register (power, gamma, sleep, vendor pages: [A3.07.07 JD9853 panel: consequences of a write-only bus](../../board/07-jd9853-panel/07-write-only-consequences.md)). Hence one command function that forces byte
mode first (C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only); a proven two-phase command order (T.09.004-W) would be the only alternative.

**D2. Window overhead** [D]: a window = CASET (1 + 4 bytes) + RASET (1 + 4) + RAMWR (1) = 11 bytes; with the byte-time law (fields + 3.5
hclk per byte, [A2.21.02 VOP timing register](02-timing-registers.md) F.022102-4) 1/1/1 costs 6.5 hclk per byte: 11 × 6.5 = 71.5 cycles =
**0.36 µs at 200 MHz, 0.50 µs at 144 MHz, 1.49 µs at 48 MHz** (and × 2.4 at 2/8/2's 15.5 hclk per byte: 170.5 cycles = 0.85 / 1.18 /
3.55 µs), plus a mode switch (a drain, [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md)) if the pixel mode differs. Per-glyph windows therefore cost
drains, not bus time (F.022101-28).

**D3. No read-back, no sync** [D from F.022101-18]: without RDN the panel's registers and GRAM cannot be read, so the driver's shadow is
the only truth (C8.01.01 Panel shadows: the shadow is the only truth); without TE the scan phase is unknown, so tearing is controlled by pacing and bus speed
([A2.21.02 VOP timing register](02-timing-registers.md) D4, C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f). The 16-bit bus mode (CON bit 3) drives pins that do not exist.

**D4. The clock must run for reset** [D]: the CRU reset of a synchronous block needs its clock to propagate; so the init order is gate on,
then reset pulse (≥ a few hclk), then release, DSB. A held reset would make VOP register reads return zeros or stale values (and a gated clock might stall
the bus, F.A22101-1), so with the gate known open the set-up is confirmed by a VERSION read that returns 0x01022220.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022101-1 | A CMD store in a split mode sends extra command cycles: panel commands and their parameters only in byte mode, through one function that forces CON = 0x800 first | D1, F.022101-13 | 0 · ~16 B · 1 AHB store (+ a drain if the mode changes) per command batch · 0 | stray command cycles → any panel register | SETTLED (forced by F.022101-13) | C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only |
| R.022101-2 | D8-D15 do not exist: `VOP_MCU_CON` bit 3 (16-bit bus) is never set (a constant) | D3, F.022101-18 | 0 · 0 · 0 · 0 | half of every word goes to absent pins: garbage | SETTLED (forced by F.022101-18) | C1.01.18 Panel bus (VOP) |
| R.022101-3 | A VOP read while the queue is busy corrupts the transfer ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) R.022103-1): CON is written from a shadow, never by read-modify-write on the hardware | F.022101-22 | 4 B · 0 · 0 · 0 | a read while the queue is busy corrupts the transfer | WORKING | C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain |
| R.022101-4 | Nothing about VOP or panel can be trusted after any reset (SYSRESETREQ keeps the CRU/GRF, a watchdog reset leaves the panel's registers): init is (1) GRF iomux of GPIO0_B7, C0..C7, D0/D1 to function 01 (masked writes); (2) clock on (`CLKGATE7` bit 15 = 0), reset pulse (`SOFTRST0` bit 13 = 1 for ≥ a few hclk, then 0), DSB; (3) VERSION = 0x01022220 read back (proof of life), CON = 0x800, TIMING safe for the current hclk **and** the highest hclk reachable before the next retime ([A2.21.02 VOP timing register](02-timing-registers.md)), INT_EN = 0; (4) panel reset GPIO2_15 high 10 ms / low 100 ms / high 10 ms, then SWRESET, vendor table, TEON, MADCTL, COLMOD, SLPOUT, 120 ms, DISPON (the panel's delays, copied from stock; home [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../../board/07-jd9853-panel/04-reset.md)); (5) pixel mode; first frame **before** the backlight turns on | D4, F.022101-20/21/23, F.A22101-1 | 0 · ~200 B [E] + the init table · ≈ 20 stores + 240 ms of panel delays (sleeping) · 0 | garbage flash; registers from an earlier image; a dead VOP taken as set up | WORKING | [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../../startup/04-first-set-up/10-board-chips.md) (panel reset low + t₀), [B5.01.07 VOP init and bus timing (door operation 7)](../../startup/07-door-operations/07-vop-init-and-timing.md), [B5.01.08 Chip sequences as data: the sequence runner (door operation 8)](../../startup/07-door-operations/08-chip-sequences-runner.md) (the panel table as data) |
| R.022101-5 | A gated VOP under a running DMA, and an unknown state handed to the loader, are both hazards: teardown (screen off for long, power-off, reboot) stops new frames, waits for the display DMA channel, drains; byte mode; DISPOFF (0x28), SLPIN (0x10), 120 ms (GRAM is kept in sleep); gate `hclk_vop` (optionally hold the CRU reset); **before a SYSRESETREQ to the loader return gate and reset to TRM values** (clock on, released) | F.022101-20..22, F.022101-27 | 0 · ~80 B · 120 ms (sleeping) + a few stores · saves the block's clock power | a gated slave under DMA ([A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md)); an unknown state for the loader | WORKING | C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last, [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md) |
| R.022101-6 | Registers, the request-14 channel and the panel command stream interleave badly: one writer (the display service on core A) owns them; the CRU gate/reset via the clock service on its request; GPIO2_15 and the backlight PWM via the GPIO / PWM drivers; apps hand pixels to the service; core B never | F.022101-6; § 8 | 0 · 0 · 0 · 0 | interleaved commands and pixel bursts; panel register writes by native code (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | WORKING | C1.01.18 Panel bus (VOP), C1.02.05 The display for programs |
| R.022101-7 | The LCD pins' other functions (I2C2B, UART2B, SPI0A, EBC) would toggle WRN, RS, D0-D7: the LCD pin iomux is a build constant in the kernel-only GRF | F.022101-17 | 0 · 0 · 0 · 0 | random writes into the panel | WORKING | [B5.01.10 Pin function changes with an owner check (door operation 10)](../../startup/07-door-operations/10-pin-function.md) |
| R.022101-8 | `VOP_MCU_VERSION` is a non-zero constant: read once at init with the queue empty (identity and proof of life) — the only permitted read besides the drain rules of [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) | F.022101-3, F.A22101-1 | 0 · ~8 B · 1 AHB load per init · 0 | a driver on an unexpected block revision or a dead block | WORKING | [B5.01.07 VOP init and bus timing (door operation 7)](../../startup/07-door-operations/07-vop-init-and-timing.md) |
| R.022101-9 | GPIO2_15 resets the panel and doubles as JTAG0 TCK: only the display service drives it; its mux and level are set by the start stage | F.022101-29 | 0 · 0 · 0 · 0 | panel loses its registers; debug-port interaction | WORKING | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md), [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../../startup/04-first-set-up/10-board-chips.md) |
| R.022101-10 | The panel cannot be read, so a corrupted command can only be repaired blind: after a suspected corrupted command (timing violation, split-mode CMD, pin reassignment) the panel reset and init table are re-run; a user-level "redraw" re-sends the init table | § 7 C.022101-1 | 0 · 0 (reuses init) · ≈ 240 ms per re-init · 0 | wrong colours / orientation / blank until reboot | WORKING | C8.01.01 Panel shadows: the shadow is the only truth |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022101-1 | Command sent in a split mode | extra command cycles → panel register writes; R.022101-1 | — |
| E.022101-2 | Watchdog reset mid-frame | panel GRAM half-written, panel registers intact until its reset; boot always resets and re-inits the panel | — |
| E.022101-3 | Brown-out while the panel is on | panel state undefined; same as E.022101-2 (C10.01.01 Brown-out) | — |
| E.022101-4 | Panel ESD upset, registers corrupted | wrong colours / orientation / blank; periodic or on-demand re-init (no read-back possible; C8.01.01 Panel shadows: the shadow is the only truth) | — |
| E.022101-5 | Screen off by backlight only for hours | VOP + panel powered: SLPIN + gate after a timeout | T.A2.639-B |
| E.022101-6 | LCD pins reassigned by a GRF bug | garbage writes to the panel; restore + panel re-init | — |
| E.022101-7 | Two windows back-to-back with different pixel modes | needs a drain between (CON change); batch by mode | — |
| E.022101-8 | GPIO2_15 after a watchdog reset | input, reads high or floats [U]; init step 4 resets the panel properly either way | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022101-1 | Gate `hclk_vop` (and hold the reset) while the screen is off | the block's clock-tree load and leakage | 0 · ~30 B · re-init of TIMING / CON on wake (a few stores) · small gain [U] | high (stock gates in standby) | — | open: C4.02.10 Screen |
| O.022101-2 | Fewer windows: one per string / rectangle batch | fewer commands and drains (−46 % busy samples) | 0 · 0 · fewer drains · less active time | high | — | adopted and built: munix@8e4d7b4 (C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit) |
| O.022101-3 | Single-mode command lists: whole flush in two-phase with 16-bit items; a command = a CMD store whose high byte is 0x00 (NOP) and low byte the command; parameters as 16-bit DATA stores; one DMA chain alternating DAR between CMD and DATA carries windows and pixels of many rectangles with no CON write and no CPU | zero CPU per rectangle, no drains, one interrupt per flush | ~200 B of lists [E] · 16-bit items double the AHB beats (< 5 % of the bus) · 0; depends on the split-mode CMD byte order (one order failed on the device); a NOP between RAMWR and the next command is harmless by DCS [S] | low | T.09.004-W | deferred (test): C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022101-1 | panel controller registers (power, gamma, MADCTL, sleep, vendor-page settings) | stray command bytes: split-mode CMD stores, a timing violation on a command ([A2.21.02 VOP timing register](02-timing-registers.md)), a stray CMD store, pin reassignment | wrong colours / orientation / blank screen (no read-back) | GPIO2_15 hardware reset + init table (≈ 240 ms: 10 + 100 + 10 ms reset, 120 ms after SLPOUT, plus the table) | R.022101-1, R.022101-7, R.022101-10 |
| C.022101-2 | panel non-volatile memory | many TFT controllers have an OTP/NVM program command behind a key sequence; a random byte stream is very unlikely to hit it and programming usually needs a programming supply [S general; U for this part, its user commands are undocumented] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | — | not recoverable if it ever happened ⚠ **Can make the player unusable for good:** a panel OTP/NVM write, if it ever happened, changes the panel's one-time memory for good; the screen may stay wrong until the panel is replaced. | commands only from the fixed init table and the window routine |
| C.022101-3 | panel registers after GPIO2_15 low | the panel loses its register settings (GRAM may survive or not [U]); full init ≥ 240 ms with stock delays (R.022101-4) | screen white/black | init | R.022101-9 |
| C.022101-4 | pixels in one window (garbage from the 16-bit mode) | CON bit 3 set | visual | clear, redraw | R.022101-2 |

Queue-level corruption (CON change with data queued, reads, resets mid-transfer) is in [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md) § 7.

## 8. Protection and security
A bug or hostile app with VOP access (no MPU [M REC:T0, REC:M3]; no block refused an unprivileged read [M REC:T34]; weakest path: core-B code) can **draw anything**, including fake system dialogs.
That matters for every security decision confirmed on screen — the physical confirmation proposed for the USB vendor reboot
([A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](../20-usb-otg/04-interrupts-and-states.md) § 8) or an app-permission prompt: an app that can draw can imitate the prompt, so the confirmation must rest on
a key event the kernel delivers only to itself (the system sheet on Function, a decided policy) and on a screen region apps cannot write (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, not fixed**).
It can also send panel commands: sleep, display off, inversion (denial of service), or panel register writes (C.022101-1), which persist
until the next panel reset (C.022101-2 would persist for good). The VOP reads no memory (no master), so it leaks nothing by itself; covert
channels: none of note (the panel is write-only). Defence: apps never touch 0x60070000 or the request-14 channel; they hand pixels to the
display service, whose copy into its buffer is the confinement boundary; cost one copy per app frame region, or a shared buffer the service
validates by bounds only (pixels are data, never instructions) (C1.02.05 The display for programs). Native apps are checked for MMIO stores, VM apps cannot
reach MMIO (C5.03.01 The checker in the kernel: passes, tables, where it runs). Residual: a kernel bug or core-B code.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022101-1 | T.03.222-B: a test image samples every unused GPIO input at 10 kHz for 1 s with the panel running (TEON on), lists any pin toggling at 59.95 Hz; scope the FPC TE pin | none (stock never reads one) | a pin toggles at ~60 Hz: TE found, closed-loop tear-free sync possible | D3; C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f |
| Q.022101-2 | T.09.004-W: two-phase CASET/RASET/RAMWR sent as CMD = 0x002A vs 0x2A00 (parameters as 16-bit DATA), then a red square | exactly one of the two orders draws the square | neither: commands need byte mode, O.022101-3 is dead | R.022101-1's alternative, O.022101-3 |
| Q.022101-3 | T.A2.639-B: USB meter, SLPIN vs backlight-only screen-off, 1 min each | sleep lower by the panel driver current | no difference: SLPIN not worth its wake time | E.022101-5; [A3.07.08 JD9853 panel: energy](../../board/07-jd9853-panel/08-energy.md) |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md); [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md); [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE7, SOFTRST0; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md); [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md);
  [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](../../physics/04-buses-and-signals/07-i8080-parallel-bus.md).
- Down: C8.01.01 Panel shadows: the shadow is the only truth; C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only; D4.00.02 The boot screen: the first picture as a firmware hook, charged to namix; C1.01.18 Panel bus (VOP) — the VOP driver contract; C1.01.28 LCD panel (JD9853 controller, 296×240); [B5.01.07 VOP init and bus timing (door operation 7)](../../startup/07-door-operations/07-vop-init-and-timing.md) — door operation 7.
- Sideways: [A2.21.02 VOP timing register](02-timing-registers.md); [A2.21.03 VOP write queue, drain and DMA target](03-queue-and-dma.md); [A2.21.04 VOP paths and features the AP30 does not use](04-unused-paths.md); [A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md) … [A3.07.07 JD9853 panel: consequences of a write-only bus](../../board/07-jd9853-panel/07-write-only-consequences.md) — the panel chip;
  C8.00.01 Parts kept apart: where each display and input part meets the SoC; C11.05.05 Photosensitive harm: backlight or screen flashing at 3-30 Hz; flash limits; R3.00.12 Register index.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch15 (pp. 284-294: 15.1.1, 15.2 fig. 15-1, 15.3.2 fig. 15-4, 15.4, 15.6), tables 2-1, 2-2, 5-1, 15-1, figs. 1-1, 2-1, 3-5; ch3 CLKGATE7, SOFTRST0; ch4 GRF_GPIO0B/0C/0D_IOMUX.
- RK-DS-1.8 — pin table (pulls), electrical table (pull-up values) ([V prelim]).
- STOCK-V1.7.8 — VOP routines, panel init, boot gate/reset defaults.
- MUNIX@8e4d7b4 — soc/rknanod/vop/vop.c, services/display/disp.c, soc/rknanod/include/rknanod/vop.h.
- REC:M4 (R1-R10, 2026-11-25), REC:M4N, REC:M4D, REC:T13, REC:M3b, REC:T34, REC:T22 (2027-01-01), REC:T35 (2027-01-01).
