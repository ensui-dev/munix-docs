# A2.20.02 USB PHY, clocks, resets and suspend

> A2.20.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How is the USB block clocked, reset and powered, how is its PHY put to sleep, and which clock choices can stop the whole chip? Two
gates (`hclk_usbc` CLKGATE6 bit 10, `clk_usbphy` CLKGATE0 bit 7) and three soft resets (SOFTRST0 bits 0-2), all **on and released at
power-on reset**. The PHY's 1.2 V supply may draw up to **20 mA**, but the datasheet gives that maximum for HS transmit (quiescent), not
for an idle PHY with no cable; its suspend current is ≤ 50 µA + 5 µA; which state the PHY sits in at reset is undecoded. So the PHY is
put into suspend through the GRF, held in reset and gated whenever USB is not wanted. The PHY's own 480 MHz PLL can be selected as a
core/bus clock source, but it stops with the PHY, so no core clock may come from it. While the
controller runs, `hclk` must stay above the family's high-speed floor (≈ 30 MHz; 48 MHz proven). The GRF fields themselves are
[A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md)'s, with their power-on values (four differ from the TRM; the ID pull-up is on and must stay on); this page gives their use. Status: facts SETTLED by the TRM, the datasheet and device records; the
reset power state, the hclk floor and the PHY-clock stop are open.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022002-1 | `hclk_usbc` from `hclk_logic` (PD_LOGIC AHB), gate `CRU_CLKGATE6_CON` bit 10 (1 = off): register and FIFO-window access, the controller's logic | [V TRM] | RK-TRM-1.0 ch3 CLKGATE6 |
| F.022002-2 | `clk_usbphy` from `xin24m`, gate `CRU_CLKGATE0_CON` bit 7 (1 = off): the PHY PLL reference (24 MHz) | [V TRM] | RK-TRM-1.0 ch3 CLKGATE0 |
| F.022002-3 | `usbphy480m` (`USBPHY_480M_ORI`) = the PHY's 480 MHz PLL output, no gate of its own; `usb480m` = `CRU_MODE_CON` bit 4 (`usb480m_sel`): 0 = 24 MHz crystal, 1 = PHY 480 MHz; selectable as core B source (`CLKSEL0` bit 15), core A source (`CLKSEL0` bit 3), EBC dclk (`CLKSEL5` bit 8), UART1 (`CLKSEL9` 7:6 = 10) | [V TRM] | RK-TRM-1.0 ch3 MODE_CON, CLKSEL0/5/9, fig. 3-3 text |
| F.022002-4 | UTMI clock: 30 MHz from the PHY, controller side of UTMI | [V TRM] | RK-TRM-1.0 ch14.2.2 |
| F.022002-5 | TRM reset values: every CLKGATE register 0 (all clocks **on**); `SOFTRST0` = 0 (all **released**) | [V TRM] | RK-TRM-1.0 ch3 register summary |
| F.022002-6 | Stock boot defaults: `CLKGATE0` = 0x7fff1fa4 (bit 7 set: `clk_usbphy` off), `CLKGATE6` = 0xffffec00 (bit 10 set: `hclk_usbc` off), `SOFTRST0` = 0xffffe67f (bits 0-2 set: all three held) | [V stock V1.7.8] + [D decode] | STOCK-V1.7.8 |
| F.022002-7 | Figure-3-3 text: core A's clock = `PLL_MUX_CLK` or `usb480m` (mux S0_3) → divider S0_0 → `fclk/hclk_sys_core` and, through gate G0_3, `hclk_logic_pre`, from which `pclk_logic_pre` is divided | [V TRM] | RK-TRM-1.0 fig. 3-3 text |
| F.022002-8 | Stock has a routine that selects that source, with no callers | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022002-9 | Extracted fig. 3-3 text prints `hclk_usbc` beside `G8_13`; the register table and stock's gate id (register 6 bit 10) say CLKGATE6 bit 10 (an extraction artefact of two label columns) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 fig. 3-3, ch3 CLKGATE6 |
| F.022002-10 | Resets in `CRU_SOFTRST0_CON`: bit 0 `usbotg_srst` (controller logic), bit 1 `usbphy_srst` (PHY), bit 2 `usbglb_srst` ("usb glb": glue between them; scope [U]) | [V TRM] + [U] bit 2 scope | RK-TRM-1.0 ch3 SOFTRST0 |
| F.022002-11 | Stock and MUNIX release in the order PHY, glb, controller, 5 µs apart | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022002-12 | `GRSTCTL.CSftRst` (bit 0), self-clearing: resets the controller's logic, not the hardware configuration registers | [S public driver] + [V stock V1.7.8] | DWC2-public; STOCK-V1.7.8 |
| F.022002-13 | The PHY's analog part has its own supplies `USB_VDD12` and `USB_VCC33` (the latter shared with the audio codec IO: "USB: power supply for USB and ACODEC IO") | [V prelim DS] | RK-DS-1.8 § 2 pin table |
| F.022002-14 | PHY current (DS table 3-7): **HS transmit (quiescent supply current; Vin = 0 or 1)** USB_AVDD33 ≤ 0.1 mA, USB_DVDD12 ≤ **20 mA**; HS active (CL = 10 pF) 0.1 mA / 2.22 mA typ; FS transmit (50 pF) 10 mA typ 30 max / 5 mA typ 10 max; **suspend ≤ 50 µA / ≤ 5 µA**. The 20 mA maximum is the HS-transmit condition, not a no-cable idle state | [V prelim DS] | RK-DS-1.8 t3-7 |
| F.022002-15 | Whether the PHY sits in HS-idle quiescent at reset (no cable) is unknown; the GRF_USBPHY_CON0-7 power-on values (0x8518, 0xE007, 0x02A7, …; read after a power cut, three of them differ from the TRM: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) F.020605-24) are not decoded into a power state | [U] / [M REC:T40] (values) | test T.01.108-B |
| F.022002-16 | `PCGCCTL` (0xE00): StopPclk (0: stop the PHY clock), GateHclk (1), PwrClmp (2), RstPdwnModule (3) | [S public driver] | DWC2-public |
| F.022002-17 | Stock writes `PCGCCTL` = 0xF for 10 ms, then 0, after the core reset; MUNIX does the same unless a skip bit is set; **skipping it worked** (enumeration fine) | [V stock V1.7.8] + [V munix@8e4d7b4] + [M REC:M13a R1] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c; REC:M13a |
| F.022002-18 | `GHWCFG4` bit 4 = 0 (no "power optimisation" / partial power-down option): StopPclk may be a no-op on this core | [M REC:M13a] + [U] | [A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) F.022001-18 |
| F.022002-19 | The PHY's analog trims live in GRF_USBPHY_CON0-3 and CON8 (squelch, eye height, slew, ODT, bias, driver strength, pre-emphasis); CON4 bit 1 bypasses 5 V tolerance detection; CON5 and CON9-11 are reserved. Field positions and reset values: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) F.020605-1..-5, -8. Bits 31:16 of every GRF register are write enables | [V TRM] | RK-TRM-1.0 ch4 pp. 83-96 |
| F.022002-20 | `GRF_USBPHY_CON6` bit 2 keeps the differential receiver on in suspend (active low, 1 = on): the PHY up/down sequences toggle it (F.022002-26). The VBUS-related fields of CON6/CON7 are [A2.20.06 VBUS sensing](06-vbus-sensing.md)'s | [V TRM] | RK-TRM-1.0 ch4 pp. 88-89 |
| F.022002-21 | `GRF_UOC_CON0` (reset 0): bypasssel0, bypassdmen0, otgdisable0; all three high = the USB pads become UART0 (fields: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md)) | [V TRM] | RK-TRM-1.0 ch4 p. 96 |
| F.022002-22 | `GRF_UOC_CON1` (reset 0): **USB_CTRL_SEL (bit 0)** = 1 makes the GRF's IDDIG / TERMSELECT / XCVRSELECT / OPMODE / SUSPEND_N bits drive the UTMI inputs instead of the controller (fields: A2.06.05) | [V TRM] | RK-TRM-1.0 ch4 p. 96 |
| F.022002-23 | `GRF_UOC_CON2` (TRM reset 0; **read after a power-on 0x0008**): **usbphy_commonon (bit 0)**: 0 = PHY PLL kept, 1 = PLL powered down in suspend; bits 1-2 D+/D- pull-downs; **bit 3 ID pull-up, 1 after power-on: it must stay 1 for device mode** (at 0 the controller takes itself for the host and USB, the loader's included, is dead until the next power cut) (A2.06.05 F.020605-25); bits 4-6 VBUS drive / charge / discharge ([A2.20.06 VBUS sensing](06-vbus-sensing.md)) | [V TRM] + [M REC:T40] | RK-TRM-1.0 ch4 p. 96; REC:T40 |
| F.022002-24 | Stock's PHY routines (detect start/stop, PHY mode, PHY init, controller de-init) write the CRU gates/resets, `GRF_UOC_CON1/2` and `GRF_USBPHY_CON0-3/6` | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022002-25 | Stock tuning writes: `CON0` bits 2:0 = 100; `CON1` 15:13 = 000, bit 0 = 1 and **bit 1 = 1 (a reserved bit)**; `CON2` 11:10 = 11; `CON3` 4:2 = 101. MUNIX writes the same documented fields and leaves the reserved bit | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022002-26 | Stock power-down of the PHY: `UOC_CON1` bit 0 = 1 with bits 3:1 = 010 (SUSPEND_N = 0, OPMODE = 01 non-driving), `UOC_CON2` bit 0 = 1, `USBPHY_CON6` bit 2 = 0; power-up reverses it with 100 µs + 10 ms for the PHY PLL; a PLL-lock indication is not documented. MUNIX uses the same two sequences | [V stock V1.7.8] + [V munix@8e4d7b4] + [U] lock bit | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022002-27 | `GUSBCFG` (0x00C): TOutCal 2:0, PHYIf16 3, USBTrdTim 13:10 — **written by neither stock nor MUNIX**; left at hardware reset values; neither reads it | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022002-28 | The DWC2 family requires `USBTrdTim` to match the PHY width and the AHB clock: 5 for a 16-bit 30 MHz UTMI with a fast AHB (the public Linux driver sets 5 for 16-bit UTMI, 9 for 8-bit), larger at low AHB clocks (the RK312x manual lists the values); another vendor states an AHB minimum of 30 MHz for high speed | [S public driver] + [S rel: RK312x OTG chapter] + [S other vendor] | DWC2-public; RK312X-OTG |
| F.022002-29 | Stock runs USB at its 200 MHz level; MUNIX keeps core A's clock up while the USB device is up (the player refuses its low clock level while USB is on) | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 products/ap30-player/main.c |
| F.022002-30 | The mass-storage test ran at the image's clocks (the loader's 48 MHz is known to work for USB); the exact hclk during the USB run is not recorded | [M REC:M13a] + [U] | REC:M13a |
| F.022002-31 | On `USBSusp` MUNIX only records the state; the PHY stays clocked | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.022002-32 | **TRM conflict**: the ch14.3 table puts COMMONONN at `uoc0_con0[0]` (= OTGDISABLE0), while the GRF chapter has `usbphy_commonon` at `UOC_CON2` bit 0; stock uses the GRF location, which this page builds on | [V TRM] (both) + [V stock V1.7.8] | RK-TRM-1.0 p. 282 vs p. 96 |
| F.022002-33 | TRM ch14.3 calls COMMONONN "a strapping option that must be set prior to a power-on reset and remain static during normal operation", yet it is a RW GRF bit stock toggles on every PHY up/down (the PHY vendor's generic note) | [V TRM] + [V stock V1.7.8] | RK-TRM-1.0 ch14.3 |
| F.022002-34 | TRM errata in the PHY text: FSVPLUS0 described as "Single-Ended D- Indicator" then "indicates the state of the DP" (p. 282); `GRF_UOC_CON0-2` mark bits 31:16 "RW", `GRF_USBPHY_CON*` mark them "WO" (both act as write enables); the remaining field errata (CON3 bit 14's "bit[65]", `hfs_driver_strength` coding, the squelch code split over CON0/CON1) are listed with the fields in A2.06.05 | [V TRM] | RK-TRM-1.0 pp. 83-96, 282 |
| F.022002-35 | UART bypass order (TRM ch14.3): OTG disable (`UOC_CON0` bit 0), D+ pull-up off (OPMODE 01 via `UOC_CON1` with USB_CTRL_SEL = 1), COMMONONN = 1, PHY suspend (SUSPEND_N = 0), BYPASSSEL (bit 2), then BYPASSDMEN (bit 1) to transmit; leave: no USB activity, BYPASSSEL = 0, resume the PHY, COMMONONN = 0, OTG disable = 0. `GRF_INTER_CON0` bit 1 `dma_uart02_sel` matters only for the bypass UART | [V TRM] | RK-TRM-1.0 ch14.3, ch4 INTER_CON0 |
| F.022002-36 | SYSRESETREQ does not reset the CRU or GRF on this chip (gates, resets and PHY GRF state survive a soft reset); the GRF's survival is measured across every restart tried (the reset request, the global soft reset, the watchdog) | [M REC:M13a R2] + [M REC:T40] | REC:M13a; REC:T40; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) |
| F.022002-37 | After a **watchdog** reset the USB controller's and PHY's IP logic is reset (rstn_pre), the GRF PHY bits are **kept** (measured), and whether the CRU gates and SOFTRST0 return to their reset values is [U]: the watchdog joins the reset chain after the chip-reset counter, which drives the CRU | [V TRM fig. 3-5, ch3.8] + [D] + [M REC:T40] (GRF) + [U] (CRU) | RK-TRM-1.0 fig. 3-5, ch3.8; REC:T40; test T.02.010-W |
| F.A22002-1 | MUNIX touches the USB clocks, resets and PHY inside a USB session (start on a stable VBUS, stop on VBUS loss) and in its planned reboot | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c |
| F.A22002-2 | A missing power or clock never shows as a correct answer on this chip (zeros with PD_HIGH off, a lost store and an old value for a gated APB block, a hang for a clock-gated AHB target): a set-up shows success only through a read-back of a non-zero value just written; the GRF itself is always clocked, so a GRF read-back proves the write landed | [M REC:T35 2027-01-01] + [M REC:T22 2027-01-01] + [M REC:M3] + [D] | REC:T35; REC:T22; REC:M3 |

## 3. Derivation
**D1. A core clock must never come from the PHY's PLL** [D from F.022002-3, F.022002-7]. The CRU can select the USB PHY's PLL as
the source of the core and bus clocks (F.022002-3); that clock stops with the PHY (a PHY reset, suspend or its PLL powered down), and
every clock fed from it stops with it. What would break it: the CRU having a glitch-free fallback to the crystal when the PHY PLL stops
(undocumented; test T.02.157-W asks whether `MODE_CON[4]` with the PHY off stops a consumer).

**D2. PHY power and energy** [D from F.022002-14]. Active HS ≈ 2.22 mA × 1.2 V + 0.1 mA × 3.3 V ≈ **3.0 mW** typical; suspended ≤ 50 µA ×
3.3 V + 5 µA × 1.2 V ≈ **0.17 mW** max. The largest figure the datasheet allows, **24 mW** (20 mA × 1.2 V), holds only if the PHY is left
in HS-transmit quiescent; whether the reset state is that, HS idle, or lower is undecoded [U, T.01.108-B]. At the battery this bound is
**0-7.8 mA** through a buck regulator (24 mW / (3.6-4.2 V × 0.85) = 6.7-7.8 mA) or **0-20 mA** if the 1.2 V rail comes from a linear
regulator (which rail feeds USB_VDD12 is the board's, A4). Energy scale: 1 mW for an hour ≈ 0.023 % of a 1200 mAh × 3.7 V ≈ 4.44 Wh cell;
24 mW for an hour ≈ 0.54 %. So the boot step that suspends the PHY (R.022002-2) matters at up to the 0.1-0.5 %/h level; the lever's rank
is C4.02.04 USB PHY suspend, the energy figures are in A4.00.01 Energy model facts: where the AP30's battery energy goes. Stopping the PHY clock in bus suspend saves ≈ 3.0 − 0.17 ≈ 2.6-2.8 mW if
StopPclk acts on this core [U].

**D3. hclk floor while the controller runs** [D from F.022002-28, F.022002-29]. `hclk` follows core A's divider chain (F.022002-7).
Today core A runs at 200 MHz with hclk 200 MHz while USB is up; on T-144, PV-36's points give hclk 144 / 72 / 36 MHz: 144 and 72 are far
above the ≈ 30 MHz family floor, 36 MHz is above it by 20 %, below the proven 48 MHz; 24 MHz (PLL off) is below the floor. The turnaround
field is left at its reset value (F.022002-27), tuned (if at all) for an AHB clock we do not know: the lower the AHB clock, the more
likely the reset value is too small. Working floor: 48 MHz (the loader's clock, where USB is known to work) → on T-144 the USB session
holds core A at 72 MHz or above until T.10.010-W shows 36 MHz works.

**D4. Why PHY up and down go through the GRF override.** With `USB_CTRL_SEL` = 1 the GRF drives the UTMI inputs (F.022002-22): the PHY can
be put into a non-driving suspend (OPMODE 01, SUSPEND_N 0) while the controller is held in reset or unclocked, and brought back clocked
and resumed **before** the controller owns it (USB_CTRL_SEL = 0 last) [D from the stock order, F.022002-26]. Reason: a controller in
reset cannot command the PHY, and a PHY handed to the controller while suspended or without its PLL would start the controller on a
dead UTMI clock. After "up" `UOC_CON1` reads 0x0002 (SUSPEND_N = 1, OPMODE 00, USB_CTRL_SEL 0): a non-zero read-back that proves the GRF
write landed (F.A22002-2).

**D5. PLL change while connected** [D]: `hclk` pauses or changes during a PLL switch; the PHY keeps its own clock; the host may see a
missed microframe or a timeout and retries a missed bulk packet (bulk has handshakes, USB2.0 § 8.5.2). Stock does PLL changes with DMA
channels suspended; the clean constraint is "only while USB is stopped or between transfers". T-144's divider-only switches do not stop
hclk, but change it (D3).

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022002-1 | A core clock must never come from the PHY's PLL, because it stops with the PHY: `MODE_CON` bit 4 = 0 and `CLKSEL0` bits 3/15 = 0 must hold, checked at boot, with a builder proof that no code writes these bits | D1, F.022002-3, F.022002-8 | 0 B · ~12 B · 2 CRU loads at boot · 0 | a total hang | SETTLED (forced by F.022002-3, -7) | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md), [B3.02.01 First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point](../../startup/04-first-set-up/01-clocks.md) |
| R.022002-2 | Power-on leaves the PHY on and released (after a watchdog reset the PHY's GRF controls are as the last image left them, F.022002-37, and its CRU gates and resets unknown), possibly drawing up to the HS-transmit maximum: without VBUS / USB not wanted the PHY must be suspended through the GRF (`UOC_CON1` bit 0 = 1, bits 3:1 = 010; `UOC_CON2` bit 0 = 1; `USBPHY_CON6` bit 2 = 0), resets asserted (bits 1, 2, 0), `clk_usbphy` and `hclk_usbc` gated — early at **every** boot | F.022002-5, F.022002-14, F.022002-37, D2 | 0 B · ~40 B [E] · 6 masked GRF/CRU stores ≈ 6 APB stores (≈ 480 ns at pclk 25) once · saves 0 to 24 mW [U] | 0-7.8 mA (buck) / 0-20 mA (LDO) at the battery if left in HS-transmit quiescent | WORKING | [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) (USB core reset + PHY suspend at hand-over), C4.02.04 USB PHY suspend |
| R.022002-3 | SYSRESETREQ, the global soft reset and the watchdog keep the GRF (F.022002-36, -37): a previous image's bypass, forced mode, ID pull-up or VBUS bits survive, so the start stage must return them to their power-on values first (masked GRF writes: `GRF_UOC_CON0` = 0, `UOC_CON1` bits 9/10 = 0, `UOC_CON2` bits 1-2 and 4-6 = 0 **with bit 3 = 1**, `USBPHY_CON6` bits 3-6 = 0, `CON7` bit 15 = 0) | F.022002-23, F.022002-36, -37; forces: [A2.20.06 VBUS sensing](06-vbus-sensing.md) | 0 B · ~24 B · 5 APB stores once · 0 | pads stay a UART, a forced mode or VBUS level survives into the new image | WORKING | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md), [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md) |
| R.022002-4 | A controller in reset cannot command the PHY: PHY up order is clocks on → resets released PHY, glb, controller 5 µs apart → `UOC_CON2` bit 0 = 0 and bit 3 = 1 (ID pull-up, F.022002-23), `UOC_CON1` bits 3:1 = 001, `USBPHY_CON6` bit 2 = 1, `UOC_CON1` bit 0 = 0 → wait 100 µs + 10 ms (PLL) → tuning; down is the reverse with the override after the controller's soft disconnect; the up state is confirmed by reading `UOC_CON1` = 0x0002 | D4, F.022002-11, F.022002-23, F.022002-26, F.A22002-2 | 0 B · ~100 B [E] · ≈ 10 APB stores + 1 load, 10.1 ms of waiting (sleeping) per start · 0 | controller started on a dead UTMI clock; pull-up on while the controller believes it is off | WORKING | [B5.01.06 USB controller and PHY start and stop (door operation 6)](../../startup/07-door-operations/06-usb-core-and-phy.md) |
| R.022002-5 | High speed needs `hclk` above a floor (≈ 30 MHz family, 48 MHz proven): while the controller is started, core A's point must keep hclk ≥ 48 MHz (T-144: ≥ 72 MHz) | D3, F.022002-28..30 | 0 · 0 · holds core A at ≥ 72 MHz during a session · the extra core-A power during USB sessions | high-speed failures, enumeration loops | WORKING (floor lowered only by T.10.010-W) | C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores (FLOOR need of the USB session) |
| R.022002-6 | A PLL change pauses hclk under a connected controller: core-A PLL changes only while USB is stopped or between transfers | D5 | 0 · 0 · 0 · 0 | missed microframes, host timeouts (recoverable) | WORKING | C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen |
| R.022002-7 | The analog trims have no documented safe range beyond the stock values: tuning writes only the stock values to documented fields; never the reserved bits (stock's `CON1` bit 1 included); `CON4`, `CON5`, `CON8`, `CON9-11` and the battery-charging "keep default" fields untouched | F.022002-19, F.022002-25 | 0 · 0 · 4 APB stores per start · 0 | marginal analog levels, CRC errors, HS chirp failures, changed charger-detection behaviour [U] | WORKING | [B5.01.06 USB controller and PHY start and stop (door operation 6)](../../startup/07-door-operations/06-usb-core-and-phy.md) |
| R.022002-8 | The bypass turns the USB pads into UART0: `GRF_UOC_CON0` bypass bits only in a debug-console build, never in a release build, only with no host on the cable, in the TRM order | F.022002-21, F.022002-35 | 0 · 0 · 0 · 0 | the host sees garbage or a disconnect | WORKING | — |
| R.022002-9 | A suspended bus still needs `WkUpInt` and reset detection: in bus suspend keep `hclk_usbc` running and gate nothing USB-related; the PHY clock stop (StopPclk) only after T.10.009-W shows it is effective and resumes cleanly | F.022002-18, F.022002-31 | 0 · 0 · 0 · 0 | a device that misses resume/reset | WORKING | C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug |
| R.022002-10 | The turnaround field is unverified for this AHB clock: `GUSBCFG` is read once at start and reported (PHYIf16, USBTrdTim); set explicitly only if T.A2.630-D refutes the expected values | F.022002-27, F.022002-28 | 0 B · ~8 B · 1 AHB load per start · 0 | a turnaround wrong for the AHB clock goes unnoticed | WORKING | C1.01.17 USB device controller |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022002-1 | Host suspends the bus (laptop sleep) with VBUS kept | keep state; optional PHY clock stop; resume on `WkUpInt`; in DAC mode the RKNanoD cannot see suspend at all (the USB-audio chip owns the lines: [A3.03.04 ALC5686: host suspend and unplugging in USB DAC mode](../../board/03-alc5686-usb-audio/04-suspend-and-unplug.md)) | T.10.009-W |
| E.022002-2 | `hclk` lowered while connected | below ~30 MHz HS may fail; R.022002-5 refuses < 48 MHz | T.10.010-W |
| E.022002-3 | Core-A PLL relock while connected | R.022002-6; the host retries a missed packet | — |
| E.022002-4 | ESD on the USB pins latching the PHY: no `USBRst`, no SOF while VBUS present | stop/start cycle (R.022002-4 down then up, with a PHY reset) after N seconds of VBUS and no bus activity; a PHY reset is the strongest software lever (C10.06.01 ESD while running) | — |
| E.022002-5 | PHY suspended while a cable is attached but VBUS detection lags | the host would see a device that does not answer: wake the PHY on the VBUS edge, before the pull-up (start sequence in [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md)) | — |
| E.022002-6 | Watchdog reset while connected | USB IP logic reset; CRU/GRF state [U] (F.022002-37); the start stage's R.022002-2/3 puts it into a known off state regardless, then a fresh start | T.02.010-W |
| E.022002-7 | SYSRESETREQ with the PHY held in reset and gated | the next owner (loader) inherits it: before the reset, clocks on and resets released (TRM reset values) and the PHY's GRF controls at their **power-on** values, `UOC_CON2` = 0x0008 ([A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) R.022004-6); for the loader also the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | T.A2.634-W; REC:T40 |
| E.022002-8 | Core at 24 MHz (PLL off) with USB wanted | below the hclk floor: keep the PLL on while the controller is started (R.022002-5) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022002-1 | Boot puts the PHY in suspend + reset + gated (R.022002-2) | 0-24 mW against a careless boot (0-7.8 mA buck / 0-20 mA LDO at the battery, only if the reset state is HS-transmit quiescent); ≈ 3 mW if it is HS-active-like | 0 · ~40 B · 6 masked stores once · see gain | high that it saves something; magnitude [U] | T.01.108-B | adopted as a start-stage step: [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md); rank in C4.02.04 USB PHY suspend |
| O.022002-2 | Stop the PHY clock in bus suspend (`PCGCCTL.StopPclk`) | ≈ 2.6 mW while a host keeps the player suspended | 0 · ~40 B · restart the clock before `WkUpInt` handling [S family] · −2.6 mW; may be a no-op here (F.022002-18) | low | T.10.009-W | deferred (test): C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug |
| O.022002-3 | Skip the `PCGCCTL` 0xF / 10 ms pulse in the core reset | 10 ms off every connect | 0 · −code · −10 ms · 0 | high (the skip passed on the device) | — | open: [B5.01.06 USB controller and PHY start and stop (door operation 6)](../../startup/07-door-operations/06-usb-core-and-phy.md) |
| O.022002-4 | PHY clock stop while classified "charger" (pull-up kept) | PHY active → suspend current while a wall charger is attached | 0 · ~30 B · must still detect a reset when a sleeping host wakes [U on this chip] · up to −2.6 mW | low | T.10.009-W | deferred (test): C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022002-2 | PHY analog state | wrong tuning values (squelch, eye height, slew, ODT, bias) | host log errors; enumeration count rising | rewrite the stock values; core + PHY reset | R.022002-7 |
| C.022002-3 | pad function of D+/D- | the UART bypass selected: the pads become UART0 | GRF read-back | clear | R.022002-8 |
| C.022002-4 | UTMI control | the UTMI override left on in a driving state: pull-up on while the controller thinks it is disconnected; the host enumerates a device that never answers ("device not accepting address" loops) | host side only; the kernel sees no interrupts while VBUS is present | clear the override | written only inside the PHY up/down pair (R.022002-4) |
| C.022002-5 | pull state of D+/D- / ID | the D+/D- pull-downs switched on (with our pull-up the D+ divider gives 3.3 V × 15/16.5 = 3.0 V, still "attached" but an extra load on HS lines), or the ID pull-up switched off (the controller takes itself for the host) | read-back | pull-downs: clear; ID pull-up: restore to 1 | pull-downs never written, ID pull-up kept at 1 (R.022002-3) |

## 8. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022002-1 | T.A2.630-D: read `GUSBCFG` at the start of a mass-storage test image and show it | PHYIf16 = 1, TRDT = 5 (or 9) | PHYIf16 = 0 or TRDT outside the family's table: set it explicitly | R.022002-10, D3 |
| Q.022002-2 | T.10.009-W: suspend the host bus (autosuspend + idle) with StopPclk set, USB meter; then wake the host | current falls ~1 mA (PHY), resume / reset detected | no change (no-op on this core) or resume fails | O.022002-2/4, R.022002-9 |
| Q.022002-3 | T.10.010-W: mass-storage read rate at core A / hclk 200, 100, 50 MHz (and 144 / 72 / 36 on T-144) | works at all, rate falls with clock | failures at the lowest clock: raise the floor | R.022002-5 |
| Q.022002-4 | T.01.108-B: current with the PHY left in its reset state vs R.022002-2 applied, no cable | 0-20 mA difference at 1.2 V (reset state = HS idle or not) | — (any value measures the lever) | F.022002-15; the size of O.022002-1 |
| Q.022002-5 | T.02.157-W: does `MODE_CON[4]` usb480m with the PHY off stop a consumer (UART1 / EBC on usb480m, never a core clock) | the consumer stops | it keeps running (crystal fallback) | D1 (whether a clock fed from the PHY's PLL stops with it) |

## 9. Cross-links
- Up: [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) — `usb480m`; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE0/6, SOFTRST0; [A2.04.07 Stock V1.7.8's CRU settings, decoded](../04-cru/07-stock-defaults.md); [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) — the one home of the GRF fields;
  [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md); [A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](../../physics/01-cmos-and-logic/04-clock-gating.md).
- Down: C4.02.04 USB PHY suspend — the lever; C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug; [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md); C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen;
  [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md); [B5.01.06 USB controller and PHY start and stop (door operation 6)](../../startup/07-door-operations/06-usb-core-and-phy.md) — door operation 6; C1.01.17 USB device controller.
- Sideways: [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) — start/stop sequences using these steps; [A2.20.06 VBUS sensing](06-vbus-sensing.md) — the VBUS bits; C10.02.02 Clock death;
  C4.03.05 On USB and charging; A4.00.01 Energy model facts: where the AP30's battery energy goes.

## 10. Sources

### Public sources
- RK-TRM-1.0 — ch3 (MODE_CON, CLKSEL0/5/9, CLKGATE0/6, SOFTRST0, register reset values, fig. 3-3 text, fig. 3-5, § 3.8), ch4 GRF pp. 83-101 (USBPHY_CON0-11, UOC_CON0-2, INTER_CON0), ch14.2-14.3 (pp. 280-283).
- RK-DS-1.8 — § 2 pin table, t3-7 ([V prelim] electrical table).
- USB2.0 — § 8.5.2 (bulk handshakes and retries).
- RK312X-OTG — GUSBCFG turnaround values ([S rel]).
- DWC2-public — PCGCCTL, GUSBCFG, GRSTCTL fields; turnaround per PHY width.
- STOCK-V1.7.8 — boot gate/reset defaults, PHY routines, tuning values, USB clock level.
- MUNIX@8e4d7b4 — soc/rknanod/usb/usbd.c, services/usbdisk/usbdisk.c, soc/rknanod/include/rknanod/pmu.h, products/ap30-player/main.c.
- REC:M13a (R1, R2), REC:T0, REC:M3 (no MPU on either core), REC:T22 (2027-01-01), REC:T35 (2027-01-01), REC:T40 (2027-01-01: power-on values of the PHY's GRF controls, `utmi_idpullup`, GRF survival).
