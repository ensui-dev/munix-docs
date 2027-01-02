# A3.07.01 JD9853 panel: identity and glass

> A3.07.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What is the display module, what shape does its glass have, and how does its controller's native geometry map onto the
296 × 240 screen the owner sees?
**Answer.** A **Jadard JD9853** controller (a 240 RGB × 320 single-chip driver with 172,800 bytes of 18-bit frame memory) driving a 2.0" IPS
glass tuned exactly like a public reference module, the ER-TFT020A1-4 (same init bytes and gamma tables; only MADCTL and the reset pulse
differ). The controller is natively **240 columns × 320 rows (portrait)**; 296 rows are lit, physical rows **296-319 lie beyond the glass**;
the screen is used landscape, so one native row is one screen column. The visible outline has **rounded corners of radius 60 ± 1 px** (the
panel's own black mask). The bus is 8-bit i8080, write only (no RD, no TE at the SoC), RGB565. The module's flex is another version (22 pins,
8-bit bus) than the reference module (15-pin SPI): "same glass and tuning", not "same module".
**Status:** SETTLED (measured geometry, the same init table as the reference module's except MADCTL).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030701-1 | Controller: Jadard **JD9853**; the stock init table equals the ER-TFT020A1-4 demo table byte for byte (all vendor registers, both gamma tables) except MADCTL (00 there, A0 here) and the reset pulse | [S research comparison with the reference module's demo init table; V munix@8e4d7b4:boards/ap30/panel/panel.c (the panel's init table)] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.030701-2 | The vendor command space is unlocked by `DF 98 53` and paged by `DE`; the data sheet leaves these "user commands" TBD | [V stock V1.7.8; V prelim DS:JD9853-V1.01 § 9.1.2 p. 92, § 9.3 p. 154 (TBD)] | `STOCK:V1.7.8` · `DS:JD9853-V1.01` |
| F.030701-3 | Glass: 2.0" IPS, natively 240 columns × 320 rows (portrait); 296 rows lit; physical rows 296..319 beyond the glass | [M REC:M4n 2026-11-25 R2 (MADCTL sweep, numbered stripes); V prelim DS:JD9853-V1.01 § 2 p. 9 (240 RGB × 320)] | `REC:M4n` · `DS:JD9853-V1.01` |
| F.030701-4 | Register `C4` third byte 0x94 = 296 lines (0x94 × 2); fits the off-glass rows | [S reference module's demo comment; V prelim DS:JD9853-V1.01 § 9.1.2 (register undocumented)] | `NOTES:research` · `DS:JD9853-V1.01` |
| F.030701-5 | Stock treats the controller as 320 wide with 296 used: a **24-column offset**; MUNIX uses the same offset | [V stock V1.7.8; V munix@8e4d7b4:boards/ap30/panel/include (PANEL_XOFF 24)] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030701-6 | Visible outline: rounded corners, radius 60 ± 1 px, the panel's own black mask | [M REC:M4 2026-11-25 R9-R11] | `REC:M4` |
| F.030701-7 | Pixels inside the four corner cut-outs: 4 × 60² × (1 − π/4) = 3,090 px of 71,040 (4.3 %) | [D § 3.3] | `REC:M4` |
| F.030701-8 | Pixel format used: RGB565 (COLMOD 0x05); the controller takes 16-bit (565) or 18-bit (666) pixels; stock resources are RGB565 big-endian | [V stock V1.7.8; V prelim DS:JD9853-V1.01 § 3 p. 10, § 9.2.30 p. 143] | `STOCK:V1.7.8` · `DS:JD9853-V1.01` |
| F.030701-9 | Interface: 8-bit i8080 (MIPI-DBI type B); **no RD and no TE reach a SoC pin**; the VOP has 11 pads (CSN, WRN, RS, D0-D7); the controller also offers 9-bit 8080, 6-bit RGB, 3/4-line SPI, 2-lane SPI and QSPI | [V TRM:RKNANOD-1.0 ch. 15 Table 15-1 p. 286; V prelim DS:JD9853-V1.01 § 2 p. 9, § 7.1 p. 22] | `TRM:RKNANOD-1.0` · `DS:JD9853-V1.01` |
| F.030701-10 | Frame memory: 240 × 320 × 18 bit = 1,382,400 bits = 172,800 bytes (the native depth is 18 bits); the picture sent at COLMOD 0x05 is 240 × 320 × 16 bit = 153,600 B | [V prelim DS:JD9853-V1.01 § 2 p. 9, § 3 p. 10; D] | `DS:JD9853-V1.01` |
| F.030701-11 | ID registers: RDID1 DAh default 98h, RDID2 DBh (version), RDID3 DCh; unreadable here (no RD) | [V prelim DS:JD9853-V1.01 § 9.2.35-9.2.37 pp. 151-153] | `DS:JD9853-V1.01` |
| F.030701-12 | Display FPC connector J1: 22 pins (silk `1`, `22`), panel FPC `FDT0201B015-V02` | [M photo] | `BOARD:recon` |
| F.030701-13 | Hardware scroll (VSCRDEF 33h / VSCRSADD 37h) moves the picture along native rows = horizontally on this screen; idle mode (39h) = 8 colours (the top bit of each channel); partial mode (12h / 30h) limits native rows = screen columns | [M REC:M4 2026-11-25 R10; V prelim DS:JD9853-V1.01 § 8.6.1 p. 83, § 9.2.13 p. 115, § 9.2.23 p. 128, § 9.2.27 p. 138, § 9.2.29 p. 141] | `REC:M4` · `DS:JD9853-V1.01` |
| F.030701-14 | A related player on the same SoC family has two panel variants; without RD the kernel cannot tell a controller apart | [S community notes on that player; D] | `NOTES:research` |
| F.030701-15 | Data-sheet revision used: JD9853 Preliminary V1.01 (2023-10-11); the vendor ("user") commands are "TBD" in it; the current-consumption rows too | [V prelim DS:JD9853-V1.01 p. 1, § 9.1.2 p. 92, § 10.2 p. 156] | `DS:JD9853-V1.01` |
| F.A30701-1 | MADCTL 36h: B7 MY (page address order), B6 MX (column order), B5 MV (page / column exchange), B4 ML (vertical refresh order), B3 BGR, B2 MH (horizontal refresh order); A0 = MY + MV | [V prelim DS:JD9853-V1.01 § 9.2.26 p. 136; D] | `DS:JD9853-V1.01` |
| F.A30701-2 | The controller has a tearing-effect output (modes 1 and 2, on / off by 34h / 35h), one-time-programmable memory (gamma 1×, VGMP/VGSP/VGMN/VGSN 3×, ID 2×) with an on-chip programming-voltage generator, an internal DC/DC and an RC oscillator; operation −40 to 85 °C | [V prelim DS:JD9853-V1.01 § 3 pp. 10-11, § 8.3 p. 66] | `DS:JD9853-V1.01` |

## 3. Derivation
**3.1 Orientation.** MADCTL A0 (stock) against 00 (the reference demo): bits MY and MV set the landscape view (F.A30701-1). The measurement
shows the controller scans native rows from row 0 at the screen's right edge towards the left ([A3.07.06 JD9853 panel: refresh and scan](06-refresh-and-scan.md)):
native rows are screen columns [M REC:M4n 2026-11-25]. So a screen-column-wise write is a native-row-wise write; streaming in native order is
the precondition for tear-free updates; MUNIX's display service therefore switches MADCTL from the table's A0 to 00 (native orientation)
and rotates in its own frame buffer [V munix@8e4d7b4:services/display/disp.c (disp_init)] (C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f).

**3.2 Off-glass rows.** 320 − 296 = 24 native rows are not on the glass; with a window covering 0..295 they are never sent [D]. They can serve
as scratch for hardware scrolling (24 rows only) [D].

**3.3 Corners.** A pixel (x, y) in a corner square of side r = 60 is outside the glass iff its distance from the corner circle's centre > r; the
area outside is r² (1 − π/4) per corner [D]. Content kept out of circles of 62 px leaves 2 px margin for the ± 1 px measurement
(C8.01.14 Rounded corners: interface content out of the 62 px corner circles).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030701-1 | With no RD, software cannot probe the panel controller: the image's board description must name it and its init table | F.030701-9, F.030701-14 | 0 · 0 · 0 · 0 | a wrong table on a future panel variant: garbage or a blank screen | SETTLED (forced by F.030701-9) |
| R.030701-2 | Windows cover native rows 0..295 only; rows 296-319 are never part of a visible update | F.030701-3 | 0 · 0 · 0 · saves 24 rows of bus per full frame | bytes sent to nowhere | SETTLED (forced by F.030701-3) |
| R.030701-3 | Content outside the 60 px corner circles is invisible; a 62 px keep-out covers the measurement's ± 1 px (choice: C8.01.14 Rounded corners: interface content out of the 62 px corner circles) | F.030701-6, F.030701-7 | 0 · 0 · 0 · 0 | clipped UI | SETTLED (forced by F.030701-6) |
| R.030701-4 | The controller holds one-time-programmable memory written through undocumented vendor commands: no app or file may supply panel commands; the init table is data built into the image | F.A30701-2, [A3.07.02 JD9853 panel: commands used and commands forbidden](02-commands-used-and-forbidden.md) | 0 · 0 · 0 · 0 | irreversible OTP writes | SETTLED (forced by F.A30701-2) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030701-1 | A later production batch with another controller | a new board description; the wrong table shows a wrong or black picture, no damage (no OTP command in the table) | none |
| E.030701-2 | A design that wants to read the frame memory (blending) | impossible: keep a RAM copy (C8.01.11 Frame-buffer strategies: memory vs CPU vs energy) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030701-1 | Skip corner pixels in full-frame sends | ≤ 4.3 % of the bytes | window splitting costs commands (4 extra windows per frame); worth it only for full frames | low (not worth it) | none | none yet |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030701-1 | Orientation (mirrored or rotated picture) | MADCTL bits corrupted (a reset back to 00, a stray write) | none (write only) | shadow + re-assert ([A3.07.07 JD9853 panel: consequences of a write-only bus](07-write-only-consequences.md)) | C8.01.01 Panel shadows: the shadow is the only truth |

## 8. Protection and security
The panel is reachable only through the VOP and GPIO2_15; any native code on core A can draw anything (spoof a system screen) (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, not fixed**), but no command
in the used set writes non-volatile memory [D]. Defence: the display service owns the VOP (builder MMIO scan) and trusted indicators are drawn
last (C8.07.02). Residual: spoofing by native code in the trusted part; none by confined apps. Persistence: only an OTP write would persist,
and no used command reaches OTP.

## 9. Open questions
None open for identity: the controller is settled by the init table, the same as the reference module's except MADCTL (F.030701-1), and the frame-memory depth by the data sheet (18 bit); no rule
depends on anything further here.

## 10. Cross-links
- [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](../../physics/07-electromechanics-and-perception/04-lcd-physics.md) — how an IPS cell and its drive work.
- [A2.21.01 VOP in MCU mode: the i8080 display controller](../../chip/21-vop/01-mcu-mode.md) — the VOP's i8080 (MCU) mode that drives the bus.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — the 11 VOP pads and GPIO2_15.
- C8.01.14 Rounded corners: interface content out of the 62 px corner circles — the corner keep-out in the UI.
- C8.01.01 Panel shadows: the shadow is the only truth — the register shadows kept for the panel.
- C1.01.28 LCD panel (JD9853 controller, 296×240) — the panel driver contract.
- [A3.07.02 JD9853 panel: commands used and commands forbidden](02-commands-used-and-forbidden.md) — which commands are sent and which never.
- [A3.07.03 JD9853 panel: the sleep state machine](03-sleep-state-machine.md) — sleep timing and what sleep keeps.
- [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](04-reset.md) — reset timing and GPIO2_15's JTAG role.
- [A3.07.05 JD9853 panel: bus timing limits](05-bus-timing.md) — the 66 ns write cycle and the VOP's fields.
- [A3.07.06 JD9853 panel: refresh and scan](06-refresh-and-scan.md) — the panel's own refresh and its scan direction.
- [A3.07.07 JD9853 panel: consequences of a write-only bus](07-write-only-consequences.md) — what can never be read back.
- [A3.07.08 JD9853 panel: energy](08-energy.md) — what the panel costs.
- [A3.08.01 Backlight driver: identity and limits](../08-backlight-driver/01-identity-and-limits.md) — the backlight, a separate part.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 2, § 3, § 7.1, § 8.3, § 8.6.1, § 9 |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 15, Table 15-1) |
| `REC:M4` | device record M4 "M4 self-test: the display", runs R1-R11 2026-11-25 |
| `REC:M4n` | device record M4N "native-orientation panel writes", runs R1-R2 2026-11-25 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (private; the reference module's sheet and demo table compared) |
