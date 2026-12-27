# Display and input

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft (2026-11-23)

Sources: RKNanoD TRM V1.0 ch. 3 (CRU), ch. 8 (DMAC), ch. 15 (VOP), ch. 17 (SAR-ADC), ch. 19 (GPIO), ch. 21 (PWM);
datasheet pin table; the AP30 documentation (https://ap30.ensui.dev/: hardware, firmware, formats); public reviews
and forum threads; device observations on the AP30; the V1.7.8 stock firmware (panel driver; key, encoder, ADC, PWM
and frame-buffer routines; facts only, see Provenance); Echo Mini study (echo-mini-newfw ETUDE.md § 3.1,
https://github.com/iamcheyan/echo-mini-newfw) for [EM] comparisons.

Tags: [AP30] firmware V1.7.8 or device · [TRM] / [DS] Rockchip documents · [EVK] reference board · [EM] Echo Mini ·
[WEB] reviews and other public pages · [?] inference, unverified.

---

## Summary

* **Display:** a 2.0" IPS panel, 296×240, on a 22-pin FPC, driven over an **8-bit i8080 (MCU) bus** by the SoC's
  **VOP** (LCD controller, 0x60070000) [AP30, TRM ch15]. The controller IC has a vendor command set that starts with
  `DF 98 53` and switches pages with `DE`, which is the pattern of the **Jadard JD9853** family [?]. It behaves as a
  240×320 MIPI-DCS-style controller rotated to landscape, of which columns 24..319 are visible [AP30].
* Pixels are **RGB565**. The stock firmware keeps a full 296×240 RGB565 frame buffer in RAM (split into two pieces),
  tracks a dirty row band and pushes whole rows to the VOP data register with **DMAC1 (request 14)**, synchronously
  [AP30]. No tearing-effect sync is used, although the init sequence switches the controller's TE output on [AP30].
* **Backlight:** PWM0 channel 0 on GPIO2_4 at 15 kHz; panel reset on GPIO2_15 [AP30].
* **Input:** 8 face buttons on a **resistor ladder on SAR-ADC channel 1**, a **Power key on PLAYON (GPIO2_5)** and an
  **ALPS quadrature encoder** (volume wheel) on GPIO2_0 / GPIO2_9 [AP30]. Keys are scanned on a 10 ms tick, the wheel
  also from a 200 µs timer interrupt [AP30]. Volume runs 0..100, one wheel step per unit [AP30, WEB].
* The Power key has no tact switch of its own on the board. Reviewers describe the wheel press as the power button,
  which fits PLAYON being wired to a push switch in the encoder [AP30 photo + WEB, ?].
* **Screen off = key lock:** the stock firmware stops the backlight, suppresses drawing and filters keys according
  to the "Screen-Off Button Settings" (4 modes) [AP30]. There is no separate lock: "key lock" here means that the
  screen is off (one flag for both). This is the most-reported user pain area (7 reviews).
* A FOSS firmware needs **its own font** (font1's CJK glyphs are HZK16, with no licence) and its own artwork.

---

## [SoC] hardware

### VOP (TRM ch15, base 0x60070000)

| Register | Offset | Use (TRM ch15.4; stock use [AP30] in brackets) |
|---|---|---|
| `VOP_MCU_CON` | 0x00 | mode control: burst (15:13), auto clock gating (12), **write-data bypass (11)**, dither (10), UV swap (9), input format RGB565/YUV420 (8), YUV→RGB mode (7:6), byte swap (5), **half-word swap (4)**, bus width 8/16 (3), **write split phases (2:1)**: none / 2 / 3 / 4, idle data direction (0) [stock writes 0x800, 0x002, and changes bits 2:1 to 0, 1 or 3] |
| `VOP_MCU_VERSION` | 0x04 | read-only version |
| `VOP_MCU_TIMING` | 0x08 | i8080 timing in "processor clock" cycles: CS→strobe lead `csrw` (15:12), strobe width `rwpw` (10:5), strobe→CS trail `rwcs` (4:0); 0 is treated as 1 [stock: recomputed on every PLL change, see AP30 § Bus timing] |
| `VOP_MCU_LCD_SIZE` | 0x0c | height-1 (20:12), width-1 (8:0), max 400 [never written by stock] |
| `VOP_MCU_FIFO_WATERMARK` | 0x10 | almost-empty / almost-full levels, ≤ 16 recommended [never written] |
| `VOP_MCU_SRT` | 0x14 | soft reset, self-clearing [never written; stock uses the CRU reset instead] |
| `VOP_MCU_INT_EN/CLEAR/STATUS` | 0x18/0x1c/0x20 | frame done, FIFO empty, FIFO full [never used] |
| `VOP_MCU_STATUS` | 0x24 | current line / row, busy bit [never read] |
| `VOP_MCU_CMD` | 0x28 | write = one command cycle (RS low); low 8 bits, the high bits only in split mode |
| `VOP_MCU_DATA` | 0x2c | write = data cycles (RS high); **DMA target** |
| `VOP_MCU_START` | 0x30 | start a picture (FIFO path) [never written] |

* **Features [TRM]:** AHB slave; RGB565 or YUV420 input (UV swap, BT.601/709 conversion, RGB888→RGB565 dither);
  half-word and byte swap; i8080 output, 8-bit bus (the register field also offers 16-bit); max 400×400.
* **Four data paths [TRM fig 15-1]:** (1) RGB through the command/data registers ("NanoC-compatible"); (2) RGB565
  through the FIFO; (3) YUV420 through FIFO + line buffer + colour conversion; (4) read path.
* **TRM programming rules:** reconfigure registers and send commands only when the busy bit is clear; write
  `VOP_MCU_START` again before every new picture on the FIFO path. For RGB565 with two pixels per 32-bit word,
  set half-word swap and four-phase split; with one pixel per word, no swap and two-phase split. YUV420 needs
  two-phase split.
* **Pins [TRM table 15-1, DS]:** 11 outputs: `LCD_CSN` GPIO0_B7 (GPIO0_15), `LCD_WRN` GPIO0_D0 (GPIO0_24), `LCD_RS`
  GPIO0_D1 (GPIO0_25), `LCD_D0..D7` GPIO0_C0..C7 (GPIO0_16..23), all iomux function 1. **There is no RDN and no TE
  pin in the VOP pin list**, so the bus is write-only from the VOP's side [TRM, DS]. Reading the panel ID needs a
  bit-banged RD on a GPIO (the Echo Mini does this on GPIO0_12 [EM]).
* **Clock / reset [TRM ch3, AP30]:** `hclk_vop` = CRU gate id 0x7f (gate register 7 bit 15, TRM name hclk_lcdc);
  `lcdc` soft reset = CRU reset id 0x0d (register 0 bit 13). The stock firmware releases the reset at display init,
  gates the clock off in standby and on again at wake-up.
* **Second display DMA target:** 0x60090000 + 0x0c is referenced by two uncalled routines [AP30]. Probably the EBC
  (e-ink T-CON, TRM ch24) [?]; not used on the AP30.

### DMAC1 for the display (TRM ch8, base 0x60000000)

* DesignWare AHB DMAC, 6 channels; handshake **request 14 = VOP** [AP30].
* The stock pixel transfer is set up as [AP30, decoded with the TRM ch8 field names]: memory → peripheral with DMAC
  flow control; source and destination width **32 bits**; source address increments, destination fixed
  (`VOP_MCU_DATA`); bursts of 16 items on both sides; source on AHB master 2, destination on master 1; source
  handshake in software, destination hardware handshake on request 14; FIFO mode and flow-control mode set.
* **Block size limit:** one block carries at most 0xff8 (4088) items; longer transfers are chained with linked lists.
  The stock driver accepts up to 18 chained blocks (≈ 73,000 words) [AP30]. A full 296×240 frame is 35,520 words,
  so it needs ≥ 9 blocks [derived].
* **Stock register values and order [AP30, V1.7.8 driver]:** CTL low 0x0210D925 (the template 0x0210D924 plus
  INT_EN because a callback is registered), CFG low 0x800, CFG high 0x7007. Per transfer: clear the channel's
  transfer-done status, unmask its transfer-done interrupt (the mask register's write-enable bit plus the bit), store
  the callback, SAR = the frame-buffer address (core-A address, not translated), DAR = `VOP_MCU_DATA`, CFG; then
  either one block (CTL high = item count, LLP = 0) or a linked list (CTL low with both LLP enables, LLP = first
  item); then the controller enable bit (written on every transfer, there is no separate DMAC init) and the channel
  enable with its write-enable bit. No barriers. The block-done, source / destination transaction and error
  interrupts are never unmasked.
* **Stock linked lists [AP30]:** a fixed table per channel (6-word stride, 5 words written: SAR, DAR, LLP, CTL low,
  CTL high), up to 18 items. Every item but the last carries 0xFF8 items (SAR advancing by 0x3FE0 bytes); the last
  carries the rest and ends the chain with LLP = 0 while its LLP enables stay set (the TRM accepts either). The list
  is fetched through AHB master 1 (LMS = 0). A flush of rows 0-189 takes 7 items, rows 190-239 two.
* **Stock channel use and completion [AP30]:** the display takes the lowest free channel of 0-4 (channel 5 is audio)
  by reading the channel-enable register; the DMAC1 handler reads the transfer-done status, clears it, runs each
  finished channel's callback once and repeats until no bit is left. The display callback only sets a flag the blit
  sleeps on (WFI). With no free channel the blit would sleep forever (a stock bug). Around clock changes
  channels 0-4 are suspended (CH_SUSP, polling FIFO_EMPTY a bounded number of times) and resumed afterwards. The
  DMAC1 clock and reset are only set in the boot-time gate / reset tables (DMAC1 on, released), never pulsed.
* **Frame buffer [AP30]:** rows 0-189 and rows 190-239 in two separate RAM areas, 0x250 bytes per row; the two
  pieces are flushed one after the other with 1 ms between them.
* The same DMAC carries I2S1 audio (channel 5), SD/eMMC and USB [AP30]. Display transfers compete with them for
  channels and bus time (see Constraints).

### SAR-ADC (TRM ch17, base 0x400d0000)

* 8 channels, single-ended, 10-bit; reference = the analogue supply (no external reference); up to 100 kS/s at a
  1 MHz converter clock [TRM] (the datasheet says 200 kHz [DS]). Single-sample mode: start, wait for end of
  conversion, read [TRM].
* Stock register use [AP30, corrected 2026-11-23]: channel select bits 2:0, **power-up bit 3, start bit 4, interrupt enable bit 5**, status bit 6 in CTRL, i.e. the TRM ch17 layout: the stock driver writes channel | 0x28 (power + IRQ enable), then sets bit 4 to start and clears bit 6. The earlier "start 3 / power 4 / IRQ 6" reading came from the Echo Mini study and was wrong;
  DATA at +0; one conversion per request, with an end-of-conversion interrupt that stores the sample per channel.
* Ratiometric: a full-scale code is the supply voltage. The battery formula (mV = code × 5000 / 1024 behind a 2:1
  divider) implies a 2.5 V full scale [AP30 + EVK]. Ladder voltages below assume this [?].

### GPIO, PWM, timer

* **GPIO [TRM ch19]:** 3 banks × 32; per-pin direction, data, pull (in the GRF), and **configurable per-pin
  interrupts** (edge or level). The stock firmware never uses GPIO interrupts for keys or the wheel; it polls
  [AP30].
* **PLAYON** is a dedicated power-on input muxed with GPIO2_A5 (GPIO2_5); POWERHOLD with GPIO2_A6 (GPIO2_6) [DS].
  On the EVK the regulator enable is a diode-OR of PLAYON, POWERHOLD and VBUS [EVK].
* **PWM [TRM ch21]:** PWMB0 (0x400f0000) and PWMB1 (0x40100000), 4 channels each; per channel CNT (+0), PERIOD
  (+4), DUTY (+8), CTRL (+0xc). CTRL: enable (0), mode (2:1, 01 = continuous), duty polarity (3), inactive polarity
  (4), alignment (5), low-power (8), clock source (9), prescale (14:12), scale (23:16), repeat (31:24).
* **TIMER [TRM ch18]:** 2 channels at 0x400e0000, 64-bit load, clocked from 24 MHz in the stock setup [AP30].
  Channel 0's interrupt is NVIC line 0x23 [AP30].

---

## [board: AP30]

### Display wiring

| Signal | SoC pin | Notes |
|---|---|---|
| D0..D7, WRN, RS, CSN | GPIO0_16..23, GPIO0_24, GPIO0_25, GPIO0_15 (func 1) | muxed in the board pin init [AP30]; same as the EVK's 8-bit i8080 wiring [EVK] |
| Panel reset (active low) | **GPIO2_15** (GPIO2_B7, ball A4) | GPIO output; also the JTAG0 TCK pin [DS] |
| Backlight | **GPIO2_4** (GPIO2_A4, ball A3), PWM0 function | GPIO output low = off [AP30] |
| RD | none known | not wired to a VOP pin; on the Echo Mini RD is a GPIO (GPIO0_12) [EM]. On the AP30 GPIO0_12 is driven when the player enters USB DAC mode [AP30], so "RD on GPIO0_12" is unproven [?] |
| TE | none known | the controller's TE output is enabled (cmd 0x35), but no SoC input reads it [AP30] |
| GPIO2_14 | output, role unknown | candidate panel-related line [?]. Toggled 0/1 for 12 s with the panel running: no visible effect on the picture [measured, MUNIX M4 R1 2026-11-25]; so not panel reset, display enable or backlight |

* **FPC:** 22 pins, printed `FDT0201B015-V02`, date 2026/07/13; no controller marking visible [AP30 photo]. 8 data + WR + RS + CS + RESET + backlight anode/cathode + supplies + ground
  fits 22 pins [?]. Pinout unknown.

### Panel controller

* **Guess: Jadard JD9853-class** [?]. Evidence: the vendor "password" `DF 98 53`, page select `DE 00`/`DE 01`, vendor
  registers B2, B7, BB, C0-C4, C8, D0, D7, E6, BE; standard DCS commands for everything else [AP30]. The `DF`
  unlock with JD-style paging is not the ST7789 command set: the Echo Mini's two panels are ST7789-type and use
  E0/E1 gamma and no paging [EM].
* **Geometry:** the init sets MADCTL = 0xA0 (row/column exchange + row-address order flip, RGB order) and
  COLMOD = 0x05 (16 bpp) [AP30]. In that orientation the controller addresses 320 columns × 240 rows. The panel
  glass shows **columns 24..319** (the window routine adds 24 to every column address) and rows 0..239 [AP30].
  So the native controller frame is 240×320 portrait [?].
* **Coverage (DI-14) [measured, MUNIX M4 R1 and R9 2026-11-25]:** the 296 columns (controller 24..319) and 240 rows
  fill the visible area exactly: on the straight parts of all four sides the outermost pixel row / column is fully
  visible (the lit edge lies at -0.5 and 295.5 / 239.5 within about 1 px), and lines at controller columns 23 and 320
  are not visible. The visible area has **rounded corners, radius 60 px (±1)**, the same at all four corners within
  camera parallax. Measured twice: tangent-circle fits to a 10-pixel grid in close-ups (R9, R10: eight readings
  57-66, mean 61) and then a layout check (R11) that colours every pixel by its distance from a modelled outline of
  radius 58, 61 and 64: at 64 pixels 1-3 px outside the model were visible (model too large), at 61 only the
  half-cut pixels just outside it showed (as expected for a pixel whose centre lies within half a pixel outside the
  real edge), at 58 the model's own edge pixels were partly cut. The outline is the panel's own black mask, well
  inside the housing window; the edge cuts through pixels, so pixels along the arc are partly visible. Consequences:
  at the diagonal a corner hides about 18 px; for layout, treat a pixel (x, y) in the top-left corner region as
  hidden when (62 - x)² + (62 - y)² > 62² for x, y < 62 (two pixels of margin; mirror for the other corners).
  Keep UI content out of a 62 px corner circle; text on the first rows needs x ≥ ~30. The subpixel stripes run
  horizontally in this orientation (native portrait panel).
* **Native geometry and MADCTL [measured, MUNIX M4N 2026-11-25, sweep of all eight MY / MX / MV combinations]:**
  the panel is natively **240 columns × 320 rows**, portrait. Seen on the AP30 screen, physical **column** addresses
  run top to bottom and physical **row** addresses run from the **right** edge (row 0) to the left. MV (bit 5)
  exchanges logical rows and columns, MY (bit 7) reverses the physical row order (screen left / right), MX (bit 6)
  the physical column order (screen up / down); all eight values behaved exactly so. The stock 0xA0 maps logical
  column c to physical row 319 − c, so the visible logical columns 24..319 are physical rows **0..295** and the
  **24 off-glass lines are physical rows 296..319**, beyond the screen's left edge [measured, M4N R2: numbered
  8-row stripes in native order showed row 0 at the right edge, row 295 (white) as the last visible line at the left
  edge and nothing of row 296 (magenta)].
* **Scan direction [measured, M4N]:** the panel refreshes physical row by physical row, i.e. along screen
  **columns**. Written in screen order (0xA0, row-major over the screen), a moving vertical bar breaks into slanted
  pieces (tearing); written in native order (0x00 or 0x80, each physical row written in one go) the same bar stays
  perfectly straight. A horizontal bar moving down, written in screen order, forms a staircase that steps lower
  toward the screen's left, so the left side is refreshed later: the scan runs **from physical row 0 (screen right)
  toward row 319 (left)**. Confirmed by the 240 fps beat video: in every update cycle the repaint front moves from the
  right edge to the left (a fit with the opposite direction is four times worse). Content moving faster than one update per
  refresh still shows motion skew across the screen in every write order (the scan takes ~16 ms to cross).
* No colour inversion command (0x21) is sent [AP30]. The ST7789-type EM panels need it [EM]. JD9853 defaults
  presumably fit the IPS glass [?].

### Panel init sequence (stock, required as data) [AP30, stock panel driver init]

The bus is in byte mode for the whole sequence (VOP write-data bypass on, no split). Each data byte is one data
cycle. Delays are minimums used by the stock firmware.

| # | Command | Parameters (hex) | Delay after | Meaning |
|---|---|---|---|---|
| 0 | — (GPIO2_15) | reset high, low, high | 10 ms, 100 ms, 10 ms | hardware reset pulse (low phase 100 ms) |
| 1 | `01` | — | 10 ms | SWRESET |
| 2 | `DF` | `98 53` | | vendor command unlock [?] |
| 3 | `DE` | `00` | | select register page 0 [?] |
| 4 | `B2` | `25` | | vendor (page 0) |
| 5 | `B7` | `00 29 00 51` | | vendor |
| 6 | `BB` | `4F 1A 55 73 63 F0` | | vendor |
| 7 | `C0` | `44 A4` | | vendor (power?) [?] |
| 8 | `C1` | `12` | | vendor |
| 9 | `C3` | `7D 07 14 06 C8 71 6C 77` | | vendor |
| 10 | `C4` | `00 00 94 79 25 0A 16 79 25 0A 16 82` | | vendor |
| 11 | `C8` | `3F 32 2A 22 26 25 1E 1E 1C 1C 19 0E 09 02 06 00` then the same 16 bytes again (32 bytes) | | gamma tables (positive / negative identical) [?] |
| 12 | `D0` | `04 06 6B 0F 00` | | vendor |
| 13 | `D7` | `00 30` | | vendor |
| 14 | `E6` | `10` | | vendor |
| 15 | `DE` | `01` | | select page 1 [?] |
| 16 | `B7` | `03 13 EF 35 35` | | vendor (page 1) |
| 17 | `C1` | `14 15 C0` | | vendor (page 1) |
| 18 | `C2` | `06 3A` | | vendor (page 1) |
| 19 | `C4` | `72 12` | | vendor (page 1) |
| 20 | `BE` | `00` | | vendor (page 1) |
| 21 | `DE` | `00` | | back to page 0 |
| 22 | `35` | `00` | | TEON, V-blank only |
| 23 | `36` | `A0` | | MADCTL: landscape (see Geometry) |
| 24 | `3A` | `05` | | COLMOD: 16 bit/pixel RGB565 |
| 25 | `2A` | `00 00 00 EF` | | CASET 0..239 (left over, harmless: every draw sets its own window) |
| 26 | `2B` | `00 00 01 27` | | RASET 0..295 (same) |
| 27 | `11` | — | 120 ms | SLPOUT |
| 28 | `29` | — | 1 ms | DISPON |

After step 28 the stock driver switches the VOP to two-phase split mode for pixel data.
The vendor values (steps 2-21) are panel tuning: copy them as opaque data. Their individual meaning needs the
controller datasheet.

### Window, pixel transfer, orientation [AP30]

* **Set window:** CASET with (x0 + 24, x1 + 24), RASET with (y0, y1), each as two big-endian 16-bit values, then
  RAMWR (`2C`). Logical coordinates: x 0..295, y 0..239.
* **Single-pixel writes (CPU):** with two-phase split, one write of a 16-bit value to `VOP_MCU_DATA` sends one
  RGB565 pixel as two bus bytes. Used for clears and fills.
* **Byte and half-word order (DI-5) [measured, MUNIX M4 R7/R8 2026-11-25]:** two-phase sends the high byte of a
  16-bit store first (RGB565 as the panel expects). Four-phase without the swap bit sends the **upper** half-word
  first; with the half-word swap bit (CON bit 4) the **lower** half-word first. Both layouts work: the stock one
  (even-x pixel in the upper half, no swap) and the TRM one (even-x pixel in the lower half, swap bit set).
* **DMA block writes:** four-phase split, no half-word swap. Each 32-bit word sends two pixels. The stock frame
  buffer stores each pixel pair swapped inside its 32-bit word (the pixel with the even x sits in the upper half).
  So in this mode the VOP sends the upper half-word first [AP30, inferred from the pixel writer; confirmed by the
  device test above]. The TRM text pairs the swap bit with the other layout; both are consistent with the test.
* **Sequencing [AP30]:** the stock code never reads the VOP for drawing and never waits on it. A window is one
  burst of stores: CON = byte mode (0x800), CASET and its four bytes, RASET and its four bytes, RAMWR, CON = two-phase
  (0x002). A CPU fill follows with plain 16-bit DATA stores and simply ends; the next window starts at once with
  CON = 0x800. A DMA flush switches the mode bits to four-phase by a read-modify-write of CON (the only VOP read in the
  firmware), runs DMA1 and sleeps until the DMA-done flag; nothing waits for the VOP FIFO afterwards. The only pause
  is 1 ms between the two flush pieces. STATUS and INT_STATUS are never read; LCD_SIZE, START, SRT and INT_CLEAR are
  never written (an SDK routine writing LCD_SIZE is in the image but never called); the read routines are empty.
* **CON written right after a store** [measured, munix T10 2026-12-21, Q18; slowest bus timing 15/63/31]: a RAMWR already
  on the bus when CON = 0x002 is written **still completes** (square A drew), and a data byte queued behind it **went out
  too** (square B blue: the queued byte reached the panel before the mode change). So Aerogel's pattern (RAMWR, then CON
  about 5 cycles later) is safe by design, not by timing. M4 R5 lost whole queued bursts on a CON write; this run queued
  a single byte, so a deeper queue may still be cut [inferred, not measured].
  No barriers anywhere in this path.
* **Bus behaviour seen by MUNIX (M4 runs 2026-11-25) [measured]:** the STATUS busy bit (bit 0) never read 1 during
  CPU pixel writes; in four-phase mode the STATUS line field kept changing after the last CPU store (a FIFO still
  draining; up to ~44 µs at csrw/rwpw/rwcs 2/8/2, ~4 µs in two-phase mode). Stores to CMD, DATA and CON stay in
  order with that FIFO, so stock-style back-to-back windows and fills are safe. A VOP register **read** straight after
  a command store while the FIFO is not empty corrupted the transfer (lost windows, shifted bytes). The raw FIFO-empty
  interrupt bit rises before the last word is out and is no drain signal; a STATUS value stable for 2 µs plus 10 µs
  is. See https://github.com/ensui-dev/munix/blob/main/docs/m4.md § Revisions (R1-R4).
* **Panel features [measured, MUNIX M4 R10 2026-11-25]:**
  * **Hardware scroll** (VSCRDEF 0x33, VSCSAD 0x37) works and moves the picture **horizontally** in this orientation,
    wrapping over the controller's 320 columns, including the 24 off-glass columns (they show whatever GRAM holds
    there unless written). Use: TFA = 24 to keep those columns out of the scroll area, VSA = 296, BFA = 0. Good for
    horizontal slides and marquees, not for vertical list scrolling. NORON (0x13) and start 0 restore normal mode.
  * **Idle mode** (IDMON 0x39 / IDMOFF 0x38) works: 8 colours, each channel cut to its top bit.
  * **Sleep keeps GRAM:** after DISPOFF + SLPIN for 2 s and SLPOUT + DISPON, the old picture came back without a
    redraw. So screen-off by sleep needs no repaint on wake.
  * **Colour ramps** (photos): the green channel (64 levels) looks smooth; red, blue and grey (32 levels) show
    visible steps; the lowest levels of every channel are hard to tell from black (dark-end crush); white looks
    bluish in photos. Anti-aliased text and dark themes should avoid relying on the bottom few levels.
  * **Soak:** 30 s of random windows (about 34,000, random write mode each: two-phase, four-phase, four-phase +
    swap, byte) showed no glitch in a 240 fps video (largest frame-to-frame change at camera-noise level).
* **Orientation:** the panel stays at MADCTL 0xA0. A portrait mode (240×296) for the picture viewer, the boot logo
  and a main-menu animation is done in software by the pixel writer (coordinates rotated before they hit the
  buffer) [AP30].
* **Standby:** DISPOFF (`28`), SLPIN (`10`), 120 ms; then the VOP clock gate goes off. **Wake:** clock on, SLPOUT
  (`11`), 120 ms, DISPON (`29`) [AP30]. The stock firmware uses standby only for reboot and power-off. Screen-off
  only stops the backlight (see Behaviour).

### Bus timing [AP30]

* `VOP_MCU_TIMING` is rewritten after every PLL change from the system clock. With n = f_sys / 8 MHz: `csrw` ≈ n/16,
  `rwpw` ≈ n/12 (clamped 1..63), `rwcs` ≈ n/16 (clamped 1..31). Example: 200 MHz gives csrw 1, rwpw 2, rwcs 1.
  The idea is a strobe width that stays roughly constant in nanoseconds across clock levels.
* When the system runs from the 24 MHz crystal the register is not touched, so it keeps its reset value
  (all fields act as 1 cycle) [AP30 + TRM].
* **Measured (DI-4, MUNIX M4 R1-R8, 2026-11-25, clocks as the loader leaves them):** each step of `rwpw` adds
  20.8 ns per bus byte, so the VOP counts a **48 MHz** clock there (hclk). Full 296×240 frame by CPU stores
  (µs, two-phase / four-phase): 1/1/1 20733 / 19253, 1/2/1 23694 / 22216, 1/4/1 29617 / 28142, 1/8/1 41462 / 39994
  (csrw/rwpw/rwcs). Above 1/2/1 the bus sets the pace (about 4 extra clocks per byte beyond the three fields);
  at 1/1/1 the CPU loop does (~14 clocks per pixel). **1/1/1 (62.5 ns per byte) draws correctly** on this panel.
  The bus alone at 1/1/1 would allow about 9 ms per frame, which needs DMA. Frame rate at the 200 MHz clock level:
  not measured yet.
* **Measured with DMA (MUNIX M4D, 2026-11-25):** full 296×240 frame by DMAC1 in four-phase mode, µs:
  48 MHz: 1/1/1 19281, 1/2/1 22245, 1/4/1 28172, 1/8/1 40028 (the same as CPU stores: at 48 MHz the bus is the
  limit); 200 MHz (hclk 200 MHz): 1/1/1 4650, 1/2/1 5366 (the stock rule's 0x1041), 1/4/1 6796, 2/8/2 11089,
  4/16/4 19675. Each `rwpw` step adds one hclk per byte at both clocks (20.8 ns at 48 MHz, 5 ns at 200 MHz), so the
  VOP counts **hclk**; a byte costs about the three fields plus 3.5 hclk. **Every setting drew correctly at
  200 MHz, 1/1/1 included (about 33 ns per byte)**, so the stock 1/2/1 has margin. A 40-row band: 3.24 ms at
  48 MHz / 1/1/1. CPU stores at 200 MHz / 1/2/1: 5.70 ms per frame. [EM] 0x3083 and RECHO 0x1021 for 200 MHz are
  both slower settings and would work too.
* **CPU time during a DMA flush:** a low-priority task kept running at its full rate while a frame went out (no
  measurable slowdown at 48 MHz), with code in SYSRAM1 and the frame buffer in SYSRAM0 [measured]. A flush that
  sleeps on the DMAC1 interrupt costs the CPU almost nothing.
* **Tearing [measured, 240 fps video]:** full-frame flushes of a moving bar tear at both clocks (48 fps at 48 MHz,
  172 fps at 200 MHz). A vertical bar breaks along a horizontal line, a horizontal bar into vertically offset pieces:
  the panel scans along screen **columns** (its native portrait rows, MADCTL 0xA0 exchanges rows and columns),
  across our row-by-row writes [inferred from the tear shapes]. With no TE pin, a tear-free update would need writes
  in scan order (native orientation, rotated in software) faster than the scan; even then the scan phase is
  unknown. The LCD also shows visible response-time ghosting of a fast-moving bar.
* A full frame is 142,080 bytes on the 8-bit bus.
* **Panel refresh (DI-3) [measured, MUNIX M4N 2026-11-25]:** period **16.68 ms ± 0.01 (59.95 Hz)**, from 29 s of
  240 fps video of full-frame updates: the scan front (the line where the panel repaints changed rows) was located
  in 5,500 frames and its position against time fits one sawtooth of that period, the same in all six runs at
  update periods 15.4-16.4 ms. The front crosses the visible width in about 0.9 of a period (~15 ms), so vertical
  blanking is short. (An earlier estimate of ~63 Hz from M4 R10 was wrong.) With no TE pin, the phase is unknown to
  the firmware; a full-frame DMA write (4.7 ms at 200 MHz) is about 3.5× faster than the scan.
* **Tear-free updates [measured, M4N R2, 240 fps video]:** one full-frame update per period, a moving horizontal bar
  (which crosses the scan). Written **with the scan** (native order 0x00) at 16.68 ms, a tear was visible in only
  ~5 % of 7.6 s; written **against the scan** (0x80) at the same period, a fixed split stayed at the right edge
  (~16 %); at 16.66 / 16.70 ms the tear drifted across the screen (+0.19 / −0.09 screen widths per second, zero at
  16.69 ms, confirming the period) and was visible 36 / 43 % of the time. So native-order writes at the panel's
  period are close to tear-free, but which phase is safe stays unknown to the firmware: the panel's oscillator
  drifts against our timer by up to ~0.01 ms per period, and without TE or a readable scanline (RD is not on a VOP pin; whether a GPIO drives it is open question 1/2) the
  firmware cannot re-align. A practical display service: native-order DMA flushes paced at 16.68 ms.

### Backlight [AP30]

* PWMB0 channel 0, GPIO2_4 in PWM function; 15 kHz; PERIOD = PWM clock / 15000; DUTY = percent × PERIOD / 100;
  CTRL = enabled, continuous, duty polarity "negative". 0 % or 100 % disables the channel instead.
* **Levels:** a 6-entry table of 85 / 80 / 70 / 60 / 40 / 95 %, indexed by the saved brightness setting. The UI
  offers brightness 1-5 [WEB]. The mapping from UI level to table index is
  not checked.
* **Polarity (DI-6) [measured, MUNIX M4 R1/R2 2026-11-25]:** with the stock polarity settings the DUTY value is the
  **off** time, as on the Echo Mini [EM]: brightness falls steadily as DUTY rises from 5 % to 95 %, at both 15 kHz
  and 1.5 kHz (nominal, for a 24 MHz PWM clock). At 95 % the light was fully off at 15 kHz and dim at 1.5 kHz, so
  very short on-pulses are not passed at the higher frequency. So the stock on-times are 15 / 20 / 30 / 40 / 60 /
  5 %, and the brightest stock level is ~60 % on. That matters for sunlight readability (requirements). The real
  PWM clock and the on-time per level are still to be scoped.
* **Low end (R10):** at 15 kHz nominal the light stays on down to 10 % on-time (DUTY 900 ‰) and is fully off at
  5 % (950 ‰) and below; brightness rises steadily towards 99 % on-time (DUTY 10 ‰). So the usable range is about
  10-100 % on-time; the stock table's darkest level (95 % DUTY = 5 % on) would be off at this frequency [?: the
  real PWM clock, and so the real frequency, is not yet measured].
* **Off:** the PWM channel stops, its clock is gated when no other channel of the block runs, and GPIO2_4 returns
  to a GPIO output driven low.
* **Auto-off timeouts:** 15 / 30 / 60 / 180 / 300 / 1800 s (a saved setting).

### Key ladder (SAR-ADC channel 1) [AP30]

| ADC code range | ≈ volts (2.5 V FS) [?] | Key code | Button | Device measurement [ext] | Settled code, settle time [measured, M5 2026-11-29] |
|---|---|---|---|---|---|
| 0–69 | < 0.17 | `0x004` | D-pad Right (also the loader key, 0 V slot) | ~0 | 0, 0 ms |
| 100–183 | 0.24–0.45 | `0x010` | D-pad Up | 120–121 | 121, 5 ms |
| 200–309 | 0.49–0.75 | `0x008` | D-pad Left | 241 | 242, 8 ms |
| 320–429 | 0.78–1.05 | `0x020` | D-pad Down | 365 | 365–366, 11 ms |
| 442–559 | 1.08–1.36 | `0x002` | left pill button ("Select"; spec: Function) | 488 | 487, 13 ms |
| 560–679 | 1.37–1.66 | `0x100` | right pill button ("Start"; spec: Play) | 610 | 608–609, 13 ms |
| 700–849 | 1.71–2.07 | `0x040` | B | 733 | 731, 6 ms |
| 850–949 | 2.08–2.32 | `0x080` | A | **855: 5 codes from the edge** | 853–854 (3–4 codes from the edge), 0 ms |
| ≥ 950 | ≥ 2.32 | 0 | released | | 1023 idle |
| gaps (70–99, 184–199, 310–319, 430–441, 680–699) | | — | ignored (treated as "no new sample") | | |

* [ext] = measured by nkahoang/hidizs-ap30-game-emu `docs/FINDINGS.md` [WEB]; our unit (munix M5) agrees within 2 codes.
* **The code ramps, it does not step** [measured, M5 R1/R2]: while a key goes down, the reading passes through higher
  slots and settles 0-13 ms after leaving "released" (times in the table, 1 ms sampling); counting the release, a press
  shows 5-13 slot changes. A scanner that accepts the first slot steady for a few ms names the wrong key (M5 R1 read
  Down as Start and B as A). Rule that works: the **lowest** slot that stays for 3 samples at 1 ms, or wait about
  20 ms after leaving "released". The stock 10 ms tick mostly steps over the ramp.
* **At 20 ms the code is still falling inside the final slot** [measured, M5b]: the first steady samples of the right
  slot read 15-95 codes above the settled code (Up 136-138, Down 404, Left 278, Select 541, Start 661, B 824, A 929 vs
  121 ... 853). The slot is right, so a 20 ms decision works (all 8 keys in M5b); a threshold check on a single early
  sample would not be safe near the range edges.
* The ladder reads one key at a time. Two keys held together read as the lower-voltage key (priority
  Right > Up > Left > Down > Select > Start > B > A) [ext, follows from the ladder].
* **8 tact switches** on side A of the main board, no button flex [AP30 photo]. That matches the 8 ladder codes.
* The EVK ladder is the same circuit (ADC1, 51 kΩ pull-up, MENU on the 0 V slot = upgrade key) [EVK]. Hidizs put
  D-pad Right on the 0 V slot, so it is also the boot loader's button [AP30].
* Pill button roles from the stock UI: 0x080 acts as confirm and 0x040 as back in popups [AP30]. Reviewers say
  left pill = favourites / music settings / leave game, right pill = play/pause [WEB].

### Power key [AP30]

* **GPIO2_5 = PLAYON**, input, pull disabled, **high = pressed**. It is read before the ladder on every scan and
  wins over any ladder key (key code `0x001`).
* For **5 s after VBUS is inserted** the firmware ignores the Power input and reads only the ladder. The likely reason:
  **plugging USB in can raise PLAYON by itself**, for about 197 ms, starting within 0.2 s of VBUS (two of three insertions,
  nobody at the key) [measured, T24, 2026-12-27]. It does not happen every time: the third insertion and the two of
  M5 R1 (1 ms sampling) showed nothing. The cause is open [?]. So firmware has to ignore Power after VBUS appears.
* **External long-press reset:** holding Power ~8 s cuts power and reboots, repeating every ~10.5 s while held. It
  works under the loader and under the stock firmware alike, so it is hardware outside the SoC's software. It
  clears `PMU_SYS_REG3`. D-pad Right held through it lands in loader mode [AP30, measured].
* **Wheel press = Power: confirmed** [measured, M5 R1: GPIO2_5 high for each of 3 short wheel presses and a 3.57 s
  hold; no other place on the case changed it]. Earlier reasoning: the board has no tact switch for Power and nothing on any board edge; all
  8 tact switches are on the ladder [AP30 photo]. Six reviewers describe the wheel press as "screen on/off" and the
  wheel press-and-hold as "power on/off" [WEB]. That is exactly the
  firmware's PLAYON behaviour (short release = screen toggle, 2 s hold = power off; Behaviour below). So the ALPS
  encoder almost certainly has a **push switch wired to PLAYON**, and the spec page's "Power" button is the wheel
  press. To confirm: continuity from the encoder's switch pins to SoC ball A2, or log GPIO2_5 while pressing the
  wheel in a custom image.

### Volume wheel (ALPS encoder) [AP30]

* Phases **A = GPIO2_0** (GPIO2_A0, ball B5), **B = GPIO2_9** (GPIO2_B1, ball C5): GPIO inputs with the SoC pulls
  disabled. So the pull-ups are external or inside the encoder [?]. The `P` / `M` test pads next to the encoder may
  be its phases [AP30 photo, ?].
* Sampled from **TIMER0 every 200 µs** (5 kHz, interrupt line 0x23) and again on every 10 ms key tick.
* Decoding rule (×2 on phase A): every change of A counts one step; B alone is ignored. After an A edge, A ≠ B means
  direction "A" (event code `0x200`), A = B means direction "B" (`0x400`).
* **Direction:** `0x200` lowers the volume, `0x400` raises it (the volume handlers clamp to 0..100). So which
  physical direction is "up" follows from the encoder wiring.
* The wheel is ignored for the first **3 s after boot**.
* **Detents** [measured, M5 2026-11-29; per revolution T12 2026-12-21]: endless rotation (no end stop), **12 detents per
  revolution** (T12: a pen mark on the wheel, one revolution slow and one fast, 12 both times, INVALID 0; M5's 15 was a
  count by feel without a mark); one detent moves **each phase once** (2 steps of a
  ×4 decoder, 1 step of the stock ×2 rule: 10 detents gave a stock net of 10). So the stock 100-step volume needs about
  8.3 revolutions. Rest positions are mostly A = B (00 / 11). "Volume up" turns count negative with our table (×4, A =
  GPIO2_0 as the low bit); which stock event that is follows from the ×2 rule above.
* **Bounce** [measured]: up to 7 extra edges per detent on A (39 on B once) seen at 10 kHz, edges as close as 2 µs;
  raw edge interrupts count 3-5× the sampled edges. A 10 kHz sampled ×4 decoder lost **no** step, also in fast spins
  (no sample with both phases changed). Use sampling (≥ 5 kHz as stock), not raw edge counts.
* Steps accumulate in two per-direction counters. The UI gets **one step per key-event request**, and the backlog is
  clamped to one pending step, so a fast spin loses steps [AP30]. A wheel step also restarts the backlight idle
  timer.
* In USB DAC mode the RKNanoD keeps reading the wheel (the USB overlay re-registers the 200 µs poll), but audio
  then comes from the Realtek ALC5686. Reviewers note the wheel does nothing there [WEB, 2 reports].

### Echo Mini differences [EM]

320×170 ST7789-type panel in two variants (ID read by bit-banged RD), row offset 35, reset 50 / 150 / 120 ms,
pixels written by the CPU (no DMA) in the stock EM firmware; backlight PWM at 10 kHz in later work, DUTY = off time
(measured). Same VOP, same PWM block, same GPIO2_15 reset line (echo-mini-newfw ETUDE.md § 3.1).

---

## Behaviour

### Display bring-up (required order)

1. Pins: GPIO0_15..25 to the LCD function; GPIO2_15 as output; GPIO2_4 as GPIO output low (backlight off during
   init) [AP30].
2. Release the `lcdc` soft reset and ungate `hclk_vop` [AP30, TRM ch3].
3. Program `VOP_MCU_TIMING` for the current clock, before any bus cycle at a high clock (see Bus timing).
4. Hardware reset pulse on GPIO2_15, SWRESET, then the init table, SLPOUT + 120 ms, DISPON (table above).
5. Clear the visible area (296×240) before the backlight comes on. The stock firmware fills the frame buffer,
   flushes it, then draws the boot logo and only then starts the PWM [AP30]. This avoids showing GRAM garbage.
6. Start the backlight PWM at the saved level.

### Frame updates (stock model, partial)

* Drawing goes into the RAM frame buffer. Every pixel write widens a **dirty row band** (min y .. max y) [AP30].
* One flush per main-loop pass (skipped while a "no flush" message is set). It sends **full-width rows** of the band:
  rows 0-189 from the first buffer piece and rows 190-239 from the second, as one DMA transfer each, with a 1 ms
  pause between them. Then the band is reset [AP30].
* Each transfer sets the panel window, switches the VOP to four-phase mode, starts DMA and **sleeps (WFI) until the
  DMA-done callback** fires. The flush is synchronous [AP30].
* No flush while the key lock (screen off) is active, or while the picture viewer has suspended flushing [AP30].
* Effects done in software: list slide transitions, a popup background dimmed to 80 %, alpha-blended image draws,
  marquee text [AP30]. Only one frame-buffer layer exists; requests for other layers are refused [AP30].

### Screen off, wake, standby

* **Screen off** (auto-off timeout or a Power short press): PWM stopped and backlight GPIO low, key lock set,
  messages broadcast. The **panel stays in normal display mode** with its last picture, and no SLPIN is sent [AP30].
  The panel itself goes to sleep only at reboot or power-off.
* **Wake** (Power short press while locked): message to the UI and a request for a higher clock level. The backlight
  returns through the UI's wake hook [AP30].
* **MUNIX** (`services/power`, design_review P1-P3, device run T15 pending): Power's short release toggles and is
  consumed, long presses go to the app on or off; an idle timeout (default 30 s); while off only a policy's keys
  pass, by default play/pause, previous / next and the wheel (R-IN-3), the stock modes as presets. Steps while off:
  drawing held, backlight off, **panel to sleep** (SLPIN, unlike stock), input low-wake, core A down to 50 MHz; back in
  reverse with the backlight last [host-tested].
* **Power-off:** goodbye image drawn and flushed with the backlight on, about 0.5 s of redraws, backlight off, panel
  standby, ADC stopped, watchdog stopped, storage shut down, 1 s wait, POWERHOLD low, then spin until power drops
  [AP30].

### Key scanning [AP30]

* **Tick:** 10 ms (SysTick-driven software timer). Each tick polls the encoder, scans keys, then starts the next ADC
  conversion.
* **ADC rotation:** the conversion order is channel 1, 1, 1, 0 (keys three times, battery once). Ladder scans only
  advance on ticks with a fresh channel-1 sample. So ladder timings stretch by about 4/3 over the nominal tick
  counts [derived]. Power (a GPIO) advances on every tick.
* **Debounce and events,** counted in scan steps:

| Event type (top nibble) | Condition | Nominal (10 ms steps) | Ladder keys (≈ 4/3) [derived] |
|---|---|---|---|
| 1 press | same code for 2 steps | 20 ms | ~27 ms |
| 2 long press | held 40 steps | 400 ms | ~530 ms |
| 3 repeat | every 12 steps after the long press | 120 ms | ~160 ms |
| 4 short release | released before 40 steps | | |
| 5 long release | released after 40 steps | | |

* Event word = type in bits 31:28, key code in the low bits. Wheel steps arrive as type 4 (release) with code
  0x200 / 0x400.
* Moving from one ladder key to another after the debounce keeps the first key's identity until release.
* **One event slot:** scanning pauses while an event is waiting for the UI, so nothing is lost, but holds are not
  timed while the UI is busy.
* **Power key:** a short or long release requests screen off (unlocked) or wake (locked). If Power is still held
  at a repeat step after more than 200 steps (first at ~2.08 s), it requests power-off.
* **Media shortcuts:** when a media-active flag is set (message 0x1aa, meaning not identified) and the key lock is
  on, the short release of Right / Left / right pill becomes next / previous / play-pause messages. With the lock off
  the same mapping applies to Right / Left only if a saved config flag is set [AP30, ?].

### Screen-Off Button Settings (key filter while locked) [AP30]

Setting = a saved config byte; menu order from the V1.7.8 string table (records 215-218):

| Mode | Menu text | Ladder / Power keys accepted while the screen is off | Wheel |
|---|---|---|---|
| 0 | Prev/Next Enabled | Power, Right, Left, A (0x080) | blocked |
| 1 | Volume Keys Enabled | Power, Up, Down | **accepted** |
| 2 | All Buttons Disabled | Power only | blocked |
| 3 | All Buttons Enabled | everything except B (0x040) | **accepted** |

* A rejected key shows the "locked" hint. This filter applies only when a two-entry table {80, 100} indexed by
  another saved config byte yields 100; otherwise every key while locked raises the wake/hint message. The meaning of that
  config byte is open.
* **Quirk:** in mode 0 the right pill (play/pause) is not accepted, and the locked dispatcher swallows A and every
  Right / Left event except the short-release next / previous mapping. So play/pause with the screen off works only
  in mode 3 [AP30 from code, not tested on the device].
* **History:** early builds (reviewers' 1.2.9, pre-retail) disabled every control including the wheel with the
  screen off. The "Screen-Off Button" setting arrived in the update described by the HIFIYF26 changelog (2026-07-23
  image), and reviewers say 1.3.5 fixed pocket control [WEB, 7 reports].
* Other version differences reported: Start opens the playback screen, on some builds quick settings; holding
  Select opens Now Playing; in lists Left/Right page by one screen [WEB]. Not yet compared in code.

### Wheel decoding (requirement level)

Sample both phases fast enough to see every edge: the stock firmware samples at 5 kHz. Count transitions of A,
take the direction from B, and debounce by requiring a valid A/B relationship. Then drop steps that arrive in
the 3 s after boot. GPIO edge interrupts on GPIO2_0/2_9 are an alternative to polling [TRM ch19, ?]. MUNIX's
low-wake mode combines both: an edge interrupt only starts the sampled decoder, which stops after 50 quiet ms, so
the decoding stays the sampled one M5 proved and only the idle wake-ups go (munix T12, passed on the device 2026-12-21).

---

## How the stock UI draws (formats only)

* **Frame buffer:** 296×240 RGB565 = 142,080 bytes in two pieces: rows 0-189 (112,480 bytes) in section-0 data,
  rows 190-239 (29,600 bytes) elsewhere [AP30]. The second piece lives in a zero-initialised region of
  ≈ 56.5 KiB. That region also holds the 15-entry LCD driver table, a 20,000-byte AP30 backup buffer [?: popup
  background] and the 8 KiB favourites list. Pixels are native little-endian u16 in RAM, with pixel pairs swapped per 32-bit word for the DMA (see
  Window).
* **Images (imgres, [AP30 formats](https://ap30.ensui.dev/formats/)):** "ROCK26IMAGERES" container, 478 images in V1.7.8; per image width,
  height, default screen x, y, size, offset; pixels **RGB565 big-endian**, row-major, no compression. Original BMP
  names carry the position, e.g. `POWERON0_(0,0).BMP`. The firmware streams pixels from the firmware area of the
  storage in 1 KiB chunks and byte-swaps them into the frame buffer. Images are never loaded whole into RAM. Up to
  10 image sets per firmware header (themes) [AP30].
* **Fonts ([AP30 formats](https://ap30.ensui.dev/formats/)):** indexed directly by Unicode code point (BMP only). font0 is 12 px: 32-byte cells
  with 12 rows × u16, MSB = leftmost pixel. font1 is 16 px: 33-byte cells with 16 rows × u16. The last byte holds
  `0x80 | advance`. Both are 1 bit per pixel, so **no anti-aliasing is possible** with this format. Glyphs are
  read from storage per character. The text renderer joins Thai marks, reorders Hebrew runs and draws Hangul jamo
  full width [AP30].
* **Strings ([AP30 formats](https://ap30.ensui.dev/formats/)):** 21 languages × 307 records × 0x112 bytes (V1.7.8). Each record is a menu-tree
  header plus UTF-16LE text (≤ 99 units); records 124+ are the Settings tree. The layout changes between releases.
* **Licensing for a FOSS firmware:** font1's 6,763 GB2312 hanzi are bit-identical to **HZK16**, which carries no
  licence statement; font0's CJK source is unknown; the images are Hidizs artwork. A FOSS firmware must ship its
  own fonts (candidates with font-embedding exceptions: GNU Unifont, WenQuanYi Bitmap Song) and its own images
  [AP30, WEB].

---

## Interfaces (proposed, not the stock API)

**SoC layer (reusable on any RKNanoD board)**
* `vop_init(clock_hz)`: release reset, ungate the clock, program timing; `vop_retime(clock_hz)` on clock changes.
* `vop_cmd(u8)`, `vop_data(u8)` in byte mode. Pixel modes: `vop_mode(BYTE | PIXEL16 | PIXEL32_SWAPPED)`.
* `vop_dma_write(buf, words, done_cb)`: chained DMAC1 transfer on request 14. Asynchronous, with completion
  through a callback or semaphore; `vop_idle()`.
* `saradc_read(ch)` (asynchronous sample with a ready flag); `pwm_set(ch, freq_hz, on_permille)` that hides the
  duty polarity; GPIO with optional edge interrupts.

**Board layer (AP30)**
* `panel_init()`, `panel_window(x0, y0, x1, y1)` (applies the 24-column offset), `panel_sleep(bool)`, geometry
  constants 296×240, `panel_flush(rect, fb)`.
* `backlight_set(level)` / `backlight_off()` with a calibrated level table.
* `board_keymap`: ADC ranges → logical key IDs; the power key pin and polarity; encoder pins and the direction
  sign.

**Input service**
* An event queue (not a single slot) of `{key, type: press | long | repeat | short_release | long_release,
  timestamp}`, plus `wheel_delta(signed)` accumulated without loss.
* A remap table from logical key to action per context (global media actions vs. app actions).
* A screen-off policy: a set of allowed actions, a wake key set, and "first press only wakes".

---

## Constraints

* **RAM:** the internal SRAM is 1 MB in total and core A's share is smaller ([memory_map.md](memory_map.md)).
  A full frame buffer costs 142 KB. The stock split into two non-contiguous pieces suggests no single 142 KB block
  was free [?]. Alternatives: strip rendering (render-and-send bands), or a smaller dirty-rect buffer.
* **Storage-backed resources:** fonts are about 2 MiB each and the images about 29 MB, so glyphs and images must
  stream from flash. A glyph cache helps text-heavy screens.
* **DMA sharing:** display, I2S1 audio, SD/eMMC and USB share DMAC1. The audio channel must never starve. Keep
  display chunks bounded, or give audio priority. The stock flush blocks the CPU in WFI until done.
* **Core split:** display and input run on core A (system core); core B runs codecs only [AP30].
* **Overlay:** the stock panel driver is a separately loaded overlay, selected by an index in the stage3 config
  block [AP30]. A FOSS build can link the panel driver statically.
* **Timing:** the 200 µs encoder interrupt costs CPU time at low clock levels. Edge interrupts or a slower poll
  plus hardware debounce are worth evaluating. Do not run bus cycles at high clocks with timing values meant for
  24 MHz (the stock firmware retimes the VOP on every PLL change).
* **Power:** with the screen off the stock firmware leaves the panel in normal mode. Sending SLPIN (and gating
  `hclk_vop`) while the screen is off should save panel current [?, measure].
* **Recovery interaction:** D-pad Right (0 V slot) and Power are the loader-entry keys. Do not repurpose them in a
  way that makes a held Right at boot do something destructive.

---

## Requirements from users (input subsystem, and display where related)

Counts are distinct (author, thread) pairs in public reviews and forum threads (2026-11-23).

| ID | Requirement | Source |
|---|---|---|
| R-IN-1 | **Play/pause on a reachable key:** configurable; offer A (or a combination) as play/pause besides the narrow right pill button | desire: button remap ×2; pain: no button remap ×1; pain: small buttons ×1 |
| R-IN-2 | **Button remapping** per context, incl. using Start/Select in more apps | desire: button remap ×2 |
| R-IN-3 | **Pocket control with the screen off:** a configurable allowed set (prev/next, play/pause, volume); play/pause must be available alongside prev/next (stock mode 0 lacks it) | pain: controls with the screen off ×7, desire: controls with the screen off ×2, a reviewer's firmware feedback |
| R-IN-4 | **No accidental volume change when pressing the wheel:** ignore wheel steps in a short window around a wheel-switch (PLAYON) press or release, and optionally ignore the first steps right after wake | pain: accidental wheel turns ×1 |
| R-IN-5 | **Wheel scrolls lists** (optional, per context) | desire: wheel scrolling ×1, pain: wheel does not scroll ×1 |
| R-IN-6 | **Wheel works in USB DAC mode:** forward wheel steps to the Realtek chip (path unknown: HID, I2C or GPIO) | pain: wheel inactive in USB DAC mode ×2, desire: wheel volume in USB DAC mode ×1 |
| R-IN-7 | **Stiff, small buttons:** the firmware can't change actuation force, but it can make every press count: short debounce, act on press (not release) where safe, configurable long-press and repeat times, repeat acceleration | pain: stiff buttons ×3, desire: softer buttons ×1, pain: small buttons ×1 |
| R-IN-8 | **Wake from any key** (option), where the first press only wakes and performs no action | pain: only Power wakes ×1 |
| R-IN-9 | **No lost wheel steps** on fast turns (stock clamps the backlog to 1); optional volume acceleration across the 100 steps | derived from reviews of the volume steps and the stock decoder |
| R-IN-10 | **Volume limiter:** a configurable maximum applied where wheel steps become volume | pain: no volume limiter ×1 |
| R-IN-11 | **Robust ladder thresholds:** centre each range between neighbouring measured codes. Stock A (855) sits 5 codes from its edge; allow per-unit calibration | [ext] measurements, this spec |
| R-DSP-1 | **Brighter maximum for sunlight:** offer a level near 100 % on-time (stock max is ~60 % on: DUTY = off time, measured M4 R1/R2; the light works from ~10 % to 100 % on-time, R10) | pain: screen visibility ×4 |
| R-DSP-2 | **Anti-aliased text:** a grey-level font format (e.g. 2-4 bpp) with a FOSS font | pain: low-resolution screen ×3, a review note on the non-anti-aliased font |
| R-DSP-3 | **Dark theme / themes** | desire: dark theme ×1 |

---

## Open questions

| # | Question | How to answer |
|---|---|---|
| 1 | Exact controller part (JD9853?) | Compare the init table with a JD9853 datasheet / vendor init codes [WEB]. Read the ID (0x04 / 0xDA-0xDC) with a bit-banged RD, but only after confirming which pin RD is on (continuity FPC → SoC; the EM uses GPIO0_12, which the AP30 drives in USB DAC mode) |
| 2 | 22-pin FPC pinout (RD, TE, backlight, supplies) | Continuity with the panel unplugged; photos of the connector side |
| 3 | Is TE routed to any SoC pin? Panel frame rate (**59.95 Hz / 16.68 ms, measured**, see Bus timing)? | Scope the FPC's TE pin (TE is enabled, so pulses at the frame rate should appear) and trace it; if it is routed, flushes can sync to it |
| 4 | ~~WR timing in ns; which clock `VOP_MCU_TIMING` counts~~ **Answered:** hclk, at 48 and 200 MHz (see Bus timing) | — |
| 5 | ~~Byte and half-word order in two- and four-phase modes, and the effect of the half-word swap bit~~ **Answered** (see Window, pixel transfer) | — |
| 6 | Backlight polarity (**answered**: DUTY = off time), the real on-time per stock level, and the UI level → table index mapping | Scope GPIO2_4; read the stock settings brightness handler; or a test image sweeping the duty |
| 7 | Meaning of the config byte behind the {80, 100} gate on the screen-off key filter | Stock firmware: find every writer of that byte and the settings entry that sets it |
| 8 | ~~Encoder edges per detent, detents per turn, which direction is "up"~~ **Answered (M5, 2026-11-29):** one edge per phase per detent, 12 detents per revolution (T12, 2026-12-21; M5 said 15), "up" = negative ×4 count (see Volume wheel) | — |
| 9 | ~~Is the wheel push switch on PLAYON?~~ **Answered: yes** (M5 R1) | — |
| 10 | Why the Power input is masked for 5 s after VBUS insertion. **Likely answered (T24, 2026-12-27):** PLAYON rose by itself for about 197 ms in two of three insertions (none of the two in M5 R1); why the board does it is open | Scope GPIO2_5 during USB insertion; study the stock VBUS service |
| 11 | Role of GPIO2_14 (output, set by the stock firmware; **not** visibly panel-related, see Display wiring) | Continuity to the FPC; toggle it in a test image with the panel running |
| 12 | ~~Real ladder timings~~ **Answered (M5):** settle 0-13 ms with a downward ramp through higher slots (see Key ladder); the stock ADC rotation effect is from code only | — |
| 13 | Key mapping and lock behaviour across HIFIYF26 / HIFIYF05 / HIFIYF18 | Compare the key scan, key event and settings code of the three images |
| 14 | ~~Do the 24-column offset and MADCTL 0xA0 fully cover the glass?~~ **Answered: yes**, rounded corners of radius ~60 px (see Panel controller) | — |
| 15 | Is a full contiguous 142 KB frame buffer possible in a FOSS memory map? **Measured inputs (M4D):** full-frame DMA flush 4.65-5.37 ms at 200 MHz (19.3 ms at 48 MHz), CPU free during the flush, 142 KiB fits SYSRAM0 ([architecture.md](architecture.md) § 4.1 map). Decision: [decisions.md](decisions.md) D-006 review | Memory budget in [platform.md](platform.md) |
| 16 | Do the stock media shortcuts (message 0x1aa) hold play/pause in mode 0? (code says no) | Device test: lock mode Prev/Next, press the right pill with the screen off |
| 17 | **Answered (M4N R1 / R2, 2026-11-25):** native geometry, MADCTL bits, off-glass rows 296..319 (seen directly), scan along screen columns from right to left, period 16.68 ms (59.95 Hz), native-order writes remove the tearing of scan-parallel content and, paced at the panel's period, are close to tear-free (~5 % of the time). **Left:** a way to learn the scan phase without TE (would need RD for the scanline command, open question 1/2). **High priority (project decision, 2026-11-25).** Native-orientation writes: with MADCTL set so that our writes run along the panel's scan (portrait, rows = screen columns), rotated in software, can updates be tear-free? Which way does the scan run, and can its phase be found without a TE pin (e.g. from a write racing the scan)? Side findings expected: native geometry (240×320, which 24 columns are off-glass), MADCTL bits, GRAM layout | Test image: flush in native order at several speeds and start offsets, 240 fps video; a MADCTL sweep |
| 18 | ~~VOP CON write right after a store~~ **Answered (munix T10, 2026-12-21):** the entry on the bus completes and one queued byte goes out too (§ Behaviour, Sequencing) | — |

---

## Provenance

| Fact | Tag | Where from |
|---|---|---|
| VOP registers, fields, data paths, swap / split rules, max size, pins (no RDN / TE) | [TRM] [DS] | TRM V1.0 ch15 (§15.1-15.6), table 15-1; datasheet pin table |
| `hclk_vop` gate 0x7f, `lcdc` reset 0x0d | [TRM] + [AP30] | TRM ch3 CLKGATE7 bit 15, SOFTRST0 bit 13; ids used by the stock standby / wake / LCD init code |
| DMAC block limit, field meanings; request 14 = VOP | [TRM] + [AP30] | TRM ch8; stock DMA start routine (≤ 18 linked blocks); stock panel blit configuration words, decoded by us |
| SAR-ADC features | [TRM] [DS] | TRM ch17; datasheet V0.1 (200 kHz) |
| GPIO interrupts, PWM registers | [TRM] | TRM ch19, ch21 (PWM_PWM0_CTRL) |
| LCD pin mux, panel reset GPIO2_15 and timing, backlight GPIO2_4 | [AP30] | stock board pin init; stock panel driver init ([AP30 firmware](https://ap30.ensui.dev/firmware/)) |
| Init sequence (commands, parameters, delays) | [AP30] | stock panel driver init routine, transcribed as data |
| JD9853 guess | [?] | command-set pattern only; no part marking |
| 24-column offset, window procedure, standby / wake commands | [AP30] | stock panel driver window, standby and wake routines |
| Two- / four-phase pixel modes, pixel-pair swap in the frame buffer | [AP30] | stock panel driver blit + pixel writer; interpretation [?] |
| VOP timing rule, not applied at 24 MHz | [AP30] | stock timing routine called from the PLL setup |
| EM timing values, EM panels, EM PWM polarity | [EM] | echo-mini-newfw ETUDE.md § 3.1 and the backlight note |
| Backlight 15 kHz, duty table, timeouts, off behaviour | [AP30] | stock backlight code; table bytes in the image (85 80 70 60 40 95) |
| UI brightness 1-5, screen-off options | [WEB] + [AP30] | reviews of the settings tree; V1.7.8 string table records 214-218 |
| Ladder ranges and codes | [AP30] | stock key ladder routine |
| Ladder device measurements, key priority | [WEB] | nkahoang/hidizs-ap30-game-emu `docs/FINDINGS.md` |
| 8 tact switches, no power switch, FPC marking, encoder | [AP30 photo] | board photos of an opened unit |
| Wheel press = power | [WEB] + [?] | reviews of the key mapping (6 reviews); reconciliation is our inference |
| Power key polarity, VBUS 5 s mask, 2 s power-off | [AP30] | key ladder routine, VBUS service, key scan |
| Ladder settled codes and settle times, wheel detents and bounce, wheel press = PLAYON | [measured] | munix M5 R1 / R2, https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-29-m5-ap30.toml |
| Input-service timings on the device (20 ms decision, long 400 ms, repeat 120 ms), early-code offsets, endless wheel, turns while the wheel is held | [measured] | munix M5b R1, https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-29-m5b-ap30.toml |
| External 8 s reset | [AP30, device] | device tests on the AP30 |
| Encoder pins, 200 µs timer poll, ×2 decoding, 3 s boot mask, backlog clamp | [AP30] | stock encoder poll and event routines; stock key init (timer 0, period argument 200 µs) |
| Volume 0..100, 0x200 = down, 0x400 = up | [AP30] + [WEB] | volume handlers in the stock UI; reviews of the volume steps |
| Tick 10 ms, ADC rotation 1/1/1/0, debounce / long / repeat counts | [AP30] | stock key timer, ADC tick routine and its channel table |
| Screen-off modes and their key sets, {80, 100} gate, mode-0 quirk | [AP30] | stock key scan and key event routines |
| Screen-off history, version differences | [WEB] | reviews (screen-off controls, update changelogs, key mapping) |
| Frame-buffer layout, dirty band, flush order, no flush while locked | [AP30] | stock frame-buffer routines and the image's RAM layout |
| imgres, fonts, strings formats | [AP30] | [AP30 formats](https://ap30.ensui.dev/formats/) |
| HZK16, font licensing | [AP30] + [WEB] | licensing analysis of the stock fonts |
| End-user requirements and counts | [WEB] | public reviews and forum threads |
