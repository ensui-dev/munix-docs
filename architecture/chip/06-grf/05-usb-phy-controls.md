# A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass

> A2.06.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which GRF fields control the Innosilicon USB 2.0 PHY, which of them can silently close the player's USB recovery path (and so must keep their power-on values), and
how must they be written? **Answer:** `GRF_USBPHY_CON0-11` (0x080-0x0AC) are analog trims (squelch, eye height, slew, ODT, bias), the VBUS
comparator references, four **force bits** (CON6 6:3) and the **VBUS detector power-down** (CON7 bit 15); `GRF_UOC_CON0-2` (0x0B0-0x0B8) hold the
**UART0 bypass** of the USB pads, a **UTMI override** that lets software drive the PHY's suspend/opmode instead of the controller, the IDDIG
override, VBUS drive/charge/discharge requests and D+/D− pull-downs; `GRF_SOC_USB_STATUS` (0x0E8) reads the comparators, bit 1 (bvalid) being
"VBUS present" for the loader, stock and MUNIX alike. Because the GRF survives SYSRESETREQ, a forced or disabled VBUS bit, a bypass or a
GRF-suspended PHY **can outlive the image and blind the loader's button entry and Rockusb** until the 8 s power cut (measured once: M13a R2).
Rule: the USB driver writes only CON6 bit 2, UOC_CON1 bits 0-3 and UOC_CON2 bit 0, and stock's four tuning values on documented fields; the
force, bypass, IDDIG, VBUS-drive and pull-down bits belong to nobody at run time and are written to their **power-on values** at boot and
before every reset we cause: the values read after a power cut, which differ from the TRM's reset values in four of eight registers. The one
that decides is `UOC_CON2` bit 3 (`utmi_idpullup`): 1 after power-on (TRM: 0); written 0, the controller takes itself for the host, and USB
(the loader's USB included) stays dead until the next power cut (measured). Facts **SETTLED** [V TRM p. 83-101, M M13a, M REC:T40]; bvalid under
GRF suspend **[U]** (T.02.201-W); rules **WORKING**. Sequences
(PHY up/down, start/stop, hand-over to the ALC5686) and PHY power live in [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md); VBUS as a signal in [A2.20.06 VBUS sensing](../20-usb-otg/06-vbus-sensing.md).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020605-1 | USBPHY_CON0 (0x080), reset 0x8518 (read after a power-on: the same, F.020605-24): 15:13 squelch trigger bits 2:0 (bit 3 in CON1[0]; 1100 = 150 mV default); 12:11 non-driving control; 10:8 TX clock phase (256 ps steps); 7:5 RX clock phase; 4:3 FS/LS slew (eye); 2:0 HS pre-emphasis mode. Stock writes 0x0007_0004 (pre-emphasis in non-chirp state, bits 2:0 = 100) | [V] | TRM-RKNanoD-1.0 p. 83-86 · stock-V1.7.8 |
| F.020605-2 | USBPHY_CON1 (0x084), TRM reset 0xE001, **read after a power-on 0xE007** (reserved bits 1-2 set, F.020605-24): 15:13 HS eye height bits 2:0; 12:1 reserved; 0 squelch bit 3. Stock writes 0xE01F_0003 (eye 2:0 = 000, squelch bit 3 = 1, **and reserved bits 1-4**: bit 1 = 1); MUNIX leaves the reserved bits alone | [V] | TRM-RKNanoD-1.0 · stock-V1.7.8 · munix@8e4d7b4 (code) |
| F.020605-3 | USBPHY_CON2 (0x088), TRM reset 0x82A7, **read after a power-on 0x02A7** (bit 15, ODT comp bit 0, clear, F.020605-24): 15 ODT comp bit 0; 14:13 battery charging ("keep default"); 12 BG vref adj ("keep default"); 11:10 auto-compensation bypass (11 = manual); 9:5 HS/FS driver strength ("11111 largest … 10000 smallest", reset 0x15 = 10101); 4:0 HS eye height bits 7:3. Stock writes 0x0C00_0C00 (bypass = 11) | [V] | TRM-RKNanoD-1.0 p. 85 · stock-V1.7.8 |
| F.020605-4 | USBPHY_CON3 (0x08C), reset 0x0200 (read after a power-on: the same): 14 5 V tolerance detect control ("only active when bit[65] is set": a nonexistent bit, probably CON4 bit 1); 9 ODT auto refresh (active low, bypass mode only); 8 BG out adj ("keep default"); 7:5 compensation current ref; 4:2 bias current ref; 1:0 ODT comp bits 2:1. Stock writes 0x001C_0014 (bias ref 101 = 425 mV) | [V] | TRM-RKNanoD-1.0 p. 86 · stock-V1.7.8 |
| F.020605-5 | USBPHY_CON4 (0x090), reset 0x0002: bit 1 bypass 5 V tolerance detection. CON5 (0x094), reset 0: reserved. CON9-11 (0x0A4-0x0AC), reset 0: "reserve" (RW) | [V] | TRM-RKNanoD-1.0 |
| F.020605-6 | USBPHY_CON6 (0x098), TRM reset 0x0004, **read after a power-on 0x0005** (bit 0, undocumented, set, F.020605-24): 15:13 session-end ref; 12:10 B-session ref; 9:7 A-session ref; **6 force_vbus_valid; 5 force_session_end; 4 force_b_session_valid; 3 force_a_session_valid**; 2 differential receiver in suspend (active low, 1 = on) | [V] | TRM-RKNanoD-1.0 |
| F.020605-7 | USBPHY_CON7 (0x09C), reset 0x68C0: **15 vbus_vol_det power-down (1 = VBUS detection off)**; 14:11 host disconnect level; 7 bypass squelch auto in chirp; 6 half-bit pre-emphasis; 2:0 VBUS-valid ref | [V] | TRM-RKNanoD-1.0 |
| F.020605-8 | USBPHY_CON8 (0x0A0), reset 0x0020: 10:8 TX HS driver strength; 7:5 TX HS pre-emphasis strength; 4:0 battery charging ("keep default") | [V] | TRM-RKNanoD-1.0 |
| F.020605-9 | UOC_CON0 (0x0B0), reset 0: 2 bypasssel0; 1 bypassdmen0 (TRM "bypassdmem0"); 0 otgdisable0; all three 1 = OTG bypassed, USB pads become UART0 (TX on D−, RX from the D+ line state) | [V] | TRM-RKNanoD-1.0 p. 92 · TRM-RKNanoD-1.0 ch14.3 p. 282 |
| F.020605-10 | UOC_CON1 (0x0B4), reset 0 (read after a power-on: the same): 10 utmiotg_iddig value; 9 iddig select (1 = bit 10); 6 termselect; 5:4 xcvrselect; 3:2 opmode; 1 suspend_n (0 = suspend); **0 USB_CTRL_SEL (1 = bits 6:1 drive the PHY's UTMI inputs instead of the controller)** | [V] | TRM-RKNanoD-1.0 |
| F.020605-11 | UOC_CON2 (0x0B8), TRM reset 0, **read after a power-on 0x0008** (bit 3 set, F.020605-24, -25): 6 utmi_dischrgbus (TRM: "1'b1: disable, 1'b0: enable"); 5 utmi_chrgbus (1 = on); 4 utmi_drvvbus; **3 idpullup (1 after power-on; must stay 1)**; 2 DM pull-down; 1 DP pull-down; 0 usbphy_commonon (PHY PLL kept / powered down in suspend) | [V] / [M REC:T40] (power-on value) | TRM-RKNanoD-1.0 p. 96 · REC:T40 |
| F.020605-12 | SOC_USB_STATUS (0x0E8), reset 0, RO (TRM marks bits 3:1 "RW"; summary name `GRF_SOC_USB_STAT`): 3 utmisrp_sessend; 2 utmiotg_avalid; **1 utmisrp_bvalid (= VBUS present: the loader, stock and MUNIX read it)**; 0 utmiotg_vbusvalid | [V] | TRM-RKNanoD-1.0 p. 101 |
| F.020605-13 | The VBUS / session comparators keep working with the controller in reset, `clk_usbphy` gated and the PHY suspended: stock and MUNIX read bit 1 in that state and detect attach | [V] [M] | stock-V1.7.8 · REC:M13a |
| F.020605-14 | Stock's USB PHY set-up writes its tuning values (F.020605-1..-4) to USBPHY_CON2, CON1, CON3 and CON0, in that order: manual driver compensation, eye height and squelch, bias reference, pre-emphasis | [V] | stock-V1.7.8 |
| F.020605-15 | Stock's USB PHY mode routine, normal: clears `usbphy_commonon`, takes the PHY out of suspend with opmode normal, turns the suspend receiver on, then gives the UTMI inputs back to the controller. Suspend is the reverse: the GRF takes the UTMI inputs, suspends the PHY with opmode non-driving, sets `usbphy_commonon` and turns the receiver off. UOC_CON2 is written only through bit 0's write mask | [V] | stock-V1.7.8 |
| F.020605-16 | Stock's UART0 route routine switches the three UOC_CON0 bypass bits on or off together; UART0 is never initialised in V1.7.8 | [V] | stock-V1.7.8 · NOTES:hardware |
| F.020605-17 | Stock's VBUS check reads bvalid; main-loop poll with a 50-tick (0.5 s) debounce | [V] | stock-V1.7.8 |
| F.020605-18 | Stock never writes: UOC_CON0 (outside the bypass route), USBPHY_CON4-11, the forced-session bits of CON6, UOC_CON2 bits 1-6 (only bit 0), UOC_CON1 bits 9/10 | [V] | stock-V1.7.8 |
| F.020605-19 | A reboot to loader mode after the PHY had been suspended under GRF control (UOC_CON1 bit 0 = 1, suspend) left the loader invisible on USB | [M] | REC:M13a |
| F.020605-20 | MUNIX's `rk_reboot` at munix@8e4d7b4 set UOC_CON1/2 = 0 and USBPHY_CON6 = bit 2 only (the TRM's values); UOC_CON2 = 0 clears `utmi_idpullup` (F.020605-25), the write that left USB dead after its restarts; since munix@f475d31 the restart restores the power-on values instead (REC:T40) **MUNIX, fixed in main (f475d31; M-205, M-209)** ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). It did not clear UOC_CON0 or CON7 bit 15 explicitly (fine while nothing sets them). The first stage's give-up path reads VBUS (bit 1): present → POWERHOLD high and reboot to the loader, absent → POWERHOLD low; trusts bvalid. munix@8e4d7b4:soc/rknanod/usb/usbd.c reads VBUS from bit 1; `usbd.c:187-193` tunes documented fields only | [V] / [M REC:T40] (effect) | munix@8e4d7b4 (code) · REC:T40 |
| F.020605-21 | TRM contradictions: COMMONONN at `uoc0_con0[0]` (ch14.3 table, the same bit as OTGDISABLE0) vs `usbphy_commonon` at UOC_CON2 bit 0 (p. 96; the one stock uses); COMMONONN "a strapping option that must be set prior to a power-on reset and remain static" vs a RW GRF bit that stock toggles on every PHY up/down (stock works: the strap text is the PHY vendor's generic note); dischrgbus "1'b1: disable, 1'b0: enable" with reset 0 would mean VBUS discharge enabled from reset, yet VBUS works normally, so the text is most likely inverted; squelch code split over CON0 15:13 + CON1 bit 0 | [V] [D] | TRM-RKNanoD-1.0 p. 282 vs p. 96 |
| F.020605-22 | UART bypass order [TRM ch14.3]: OTG disable (UOC_CON0 bit 0), D+ pull-up off (OPMODE 01 via UOC_CON1 with USB_CTRL_SEL = 1), COMMONONN = 1, PHY suspend (SUSPEND_N = 0), BYPASSSEL (bit 2), then BYPASSDMEN (bit 1) to transmit. Leave: no USB activity, BYPASSSEL = 0, resume the PHY, COMMONONN = 0, OTG disable = 0. Untested on this SoC | [V] | TRM-RKNanoD-1.0 ch14.3 |
| F.020605-23 | GPIO2_3 (charger STAT) is 0 while charging, in the same ms as VBUS arrives: an independent witness of VBUS | [M] | REC:M5 |
| F.020605-24 | **Power-on values** (read after a power cut) of the USB PHY's GRF controls: USBPHY_CON0 0x8518, CON1 0xE007, CON2 0x02A7, CON3 0x0200, CON6 0x0005, UOC_CON1 0, UOC_CON2 0x0008. Of eight GRF/USB registers compared, the TRM's reset value is wrong for four: CON1 (TRM 0xE001), CON2 (0x82A7), CON6 (0x0004), UOC_CON2 (0); the record gives the seven values above, the eighth register matched the TRM | [M REC:T40 2027-01-01, one unit] / [V] (TRM values) | REC:T40 · TRM-RKNanoD-1.0 p. 83-96 |
| F.020605-25 | With `UOC_CON2` bit 3 (`utmi_idpullup`) at 0 the USB controller takes itself for the host, and USB is dead until the next power cut, the loader's USB too (the GRF survives every restart, [A2.06.01 GRF: register map and write masks](01-registers.md)). MUNIX's restart had written 0 (fixed since munix@f475d31) **MUNIX, fixed in main (f475d31; M-205, M-209)**. With the power-on values restored (F.020605-24), USB answered after each of five restarts and the loader came up without buttons 3/3; a software loader entry also needs the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14). Since those fixes a loader entry by software has worked every time in the device runs (each of the T39, T43, T44 and T45 images ended in loader USB mode by itself; REC:T39, REC:T43, REC:T44, REC:T45) **MUNIX, fixed in main (f475d31; M-205, M-209)**; the official firmware's own vendor command (its USB request to restart into loader mode), tried again on V1.8.3, still gives a black screen and no loader on USB (3 of 3): its reboot leaves the USB PHY suspended, a stock defect [V stock V1.7.8] + [M, device V1.8.3] ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [M REC:T40 2027-01-01, one unit] · [M REC:M13a] (watchdog) · [M REC:T39, REC:T43, REC:T44, REC:T45] (since the fixes) · [V stock V1.7.8] + [M, device V1.8.3] (stock PHY defect) | REC:T40 · REC:M13a · REC:T39 · REC:T43 · REC:T44 · REC:T45 |
| F.020605-26 | Stock writes UOC_CON2 only through the write mask of bit 0 (F.020605-15), so it never clears bit 3: its reboot leaves `utmi_idpullup` at its power-on 1 | [V] [D] | stock-V1.7.8 |



## 3. Derivation
**D1. Why these bits keep their power-on values: they can close the recovery path.** The loader's button entry returns only with VBUS
present and its Rockusb loop runs only while VBUS is present; both read the same comparator output (bvalid) as the firmware ([B2.00.01 The stock loader as a function, and the state it leaves](../../startup/02-loader/01-loader-as-a-function.md)). These
bits survive a soft reset ([A2.06.01 GRF: register map and write masks](01-registers.md) F.020601-12). So: (a) force bits = 1 → bvalid reads 1 with no cable → the power logic never powers off,
the give-up path reboots to loader mode without a cable, and if the force survives the reset the loader stays in USB mode with no cable until the 8 s
reset; (b) CON7 bit 15 = 1 or detuned CON6/CON7 references → VBUS never seen → the loader's button entry fails while the bit persists;
(c) UOC_CON0 = 111 → the pads are UART0: USB vanishes, and kept across a soft reset it blocks Rockusb; (d) UOC_CON1 bit 0 = 1 with suspend →
the PHY detached under GRF control: measured to hide the loader after a reboot (F.020605-19); (e) UOC_CON2 bit 3 = 0 → no pull-up on the ID
line, which then reads as an A-device: the controller becomes the host (F.020605-25, measured both ways; the ID-line reading is [D]), and a full-word
write of the TRM's reset value 0 does exactly that. So they are written to their power-on values at boot and before every planned reset. Only a
power-on-class reset (the 8 s hold clears PD_PMU) is sure to undo a wrong setting. ∎ Hence R.020605-2/-3. A "restore to reset values" must
therefore use the power-on values (F.020605-24), not the TRM's.

> ⚠ **Can make the player unusable until reset:** with this set, USB (loader USB mode included) stays dead until the 8 s Power hold cuts power.

**D2. A second VBUS witness turns a forced bit into a detectable one.** GPIO2_3 drops to 0 while the charger draws from VBUS
(F.020605-23), through a path that shares nothing with the PHY comparators. A disagreement — bvalid = 1 with GPIO2_3 = 1 for long, or bvalid =
0 with GPIO2_3 = 0 — means a forced/disabled comparator or a wedged charger. Limits: STAT also drops at battery-full and over-temperature and
restarts at 120 mV below float ([A3.12.02 Charger: the STAT pin (GPIO2_3)](../../board/12-charger/02-stat-pin.md)), so the check is a plausibility test with a debounce, not proof [D]. Cost: one more load per
VBUS poll.

**D3. What the VBUS-drive bits could do physically.** `utmi_chrgbus` (SRP "VBUS charging") sources current onto VBUS from the
PHY's supply: without a host VBUS rises toward the PHY's charge level, the comparators report a B-session, the ALC5686 and the charger input see
a weak voltage; with a host, current flows back toward our rail through the PHY's charge resistor. `utmi_dischrgbus` loads the host's VBUS
through a resistor and can pull a weak VBUS below the session threshold (false unplug). `utmi_drvvbus` / `HPRT0.PrtPwr` request "drive VBUS";
no DRVVBUS ball exists, so whether anything is wired is unknown; worst case two sources on VBUS. D+/D− 15 kΩ pull-downs with our pull-up make a
3.3 V × 15/16.5 = 3.0 V divider: still "attached" but extra HS load; without the pull-up we look like a host port [D from the OTG SRP
mechanism; magnitudes U] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The AP30 needs none of them, so they are never used and stay at their power-on values [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020605-1 | USBPHY_CON0-3 carry eye and charger-detect tuning, with "keep default" and reserved fields: writing outside the documented fields changes the analog PHY in untested ways | F.020605-1..-4, -15 | 0 at run time (field set fixed at build) [D] | eye out of spec, charger-detect confusion, writes to reserved bits | SETTLED (forced by F.020605-1..-19, D1-D3) | B5.01.06 door op 6 USB core and PHY |
| R.020605-2 | The force, bypass, IDDIG, VBUS-drive and pull-down bits (CON6 bits 3-6, CON7 bit 15, UOC_CON0, UOC_CON1 bits 9/10 and UOC_CON2 bits 1-6) can force or blind the VBUS and session signals the loader's USB recovery reads (D1, D3) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**, so they have no run-time writer and keep their power-on values; UOC_CON2 bit 3 must stay 1 (at 0 the controller is a host, F.020605-25) | D1, D3; F.020605-25 | 0 at run time · builder ban [D] | loader recovery blinded (USB lost until a power cut); VBUS back-drive; host mode ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | SETTLED (forced by F.020605-1..-19, D1-D3) | B5.00.03; C13 builder ban; C11.01.03 loader and MaskROM |
| R.020605-3 | The PHY and UOC bits survive a soft reset (GRF survival): the loader's USB recovery needs them at their **power-on values** (as read after a power-on, F.020605-24; not the TRM's reset values, which clear `utmi_idpullup`) before any reset the firmware causes | D1; F.020605-19, -24, -25 | 5 masked stores at boot and before each planned reset (≈ 10 pclk) [D] | loader invisible after our reboot (measured both ways: F.020605-19, -25) | SETTLED (forced by F.020605-1..-25, D1-D3) | B3.02.05; B3.02.11 planned-reboot teardown; B5.01.15 |
| R.020605-4 | A forced VBUS bit looks like a real plug-in: only a read-back of the force bits plus a cross-check against the charger STAT line (GPIO2_3) tells them apart | D2 | ≈ 3 APB reads per VBUS poll (≈ 6 pclk) [D] | a forced VBUS bit undetected: no power-off, false loader entry | SETTLED (forced by F.020605-1..-19, D1-D3) | C9.01 USB power and VBUS; C10.05.03 |
| R.020605-5 | bvalid can bounce at plug-in: a power decision taken on one sample can flip | F.020605-17 | ≥ 10 ms of boot latency before the power decision when VBUS is present [U] [D] | policy flips on a bounce | WORKING (the ≥ 10 ms value is [U]) | B6.00.07 VBUS boot; C9.01 |
| R.020605-6 | Whether bvalid stays valid with the PHY suspended is [U] (T.02.201-W); stock and MUNIX read it suspended and it worked | F.020605-13 | 0 [D] | a frozen bvalid in suspend | WORKING (until T.02.201-W) | C9.01 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020605-1 | VBUS bit flips during boot | power policy flips (charge screen vs normal): debounce ≥ 10 ms [U] for the boot-time power decision; a USB session starts only after 100 ms of stable B-session valid (C9.01; the two are different decisions, not two values for one); cross-check GPIO2_3 | — |
| E.020605-2 | VBUS read with the PHY suspended under GRF control | comparators may or may not run [U]: R.020605-6 | T.02.201-W |
| E.020605-3 | Reboot to loader after a GRF-controlled PHY suspend | loader invisible on USB: restore the power-on values first (UOC_CON1 = 0, UOC_CON2 = 0x0008 with bit 3 = 1, CON0-3/6 as F.020605-24), with the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | REC:T40 |
| E.020605-4 | Tuning fields wrong | high-speed eye out of spec: enumeration fails or falls to full speed; the "battery charging" bits may turn on D+/D− sources and confuse a host or charger [U] | — |
| E.020605-5 | USB_CTRL_SEL = 1 with TERMSELECT / XCVRSELECT / OPMODE in a driving FS state | pull-up on while the controller thinks it is disconnected: host enumerates a device that never answers ("device not accepting address" loops); written only in the PHY up/down pair | — |
| E.020605-6 | UOC_CON1 bits 9/10 = (1, 0): IDDIG forced to "A-device" | the core becomes a host: pull-up dropped, host pull-downs on, host state machine starts; with PrtPwr it also asks the PHY to drive VBUS; detection `GINTSTS.CurMod` = 1 ([A2.20.01 DWC2 configuration (the USB OTG controller as built)](../20-usb-otg/01-dwc2-configuration.md)) | — |
| E.020605-8 | UOC_CON2 bit 3 (`utmi_idpullup`) not at its power-on value, e.g. after a full-word write of the TRM's reset value 0 (a write of 0 with bit 3's write-enable set) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | the controller becomes the host: no enumeration, and after a reset the loader's USB is dead too, until the 8 s power cut (F.020605-25); write UOC_CON2 only with the write mask of the bits meant, keep bit 3 at 1; detection `GINTSTS.CurMod` = 1 [D] ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | REC:T40 |
| E.020605-7 | Debug console on the USB pads (bypass) | only with no host on the cable (a host would see line noise), never in a release build; order F.020605-22 | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020605-1 | Boot puts the PHY in suspend through the GRF (with reset + gates, [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md)) | up to ~24 mW against a careless boot (DS max), ≈ 3 mW typical | 6 masked writes | high | R.020605-3 | adopted by B3.02.05 (PHY suspended from start; C4.02.04 USB PHY suspend) |
| O.020605-2 | Use GPIO2_3's edge (PD_PMU, GPIO2 interrupt) as a VBUS wake hint; confirm with bvalid | no 1 ms polling; wake from sleep on plug-in | GPIO2 interrupt; STAT also drops at full / over-temperature | medium | [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md) | pending in C9.01 (VBUS wake hint; STAT also drops at full / over-temperature) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020605-1 | USB recovery path | force / bypass / PHY bits not at their power-on values across a restart (they survive a soft reset); `utmi_idpullup` written 0 (F.020605-25; MUNIX's own restart did this until f475d31: **MUNIX, fixed in main (f475d31)**; by other code that can write the GRF: **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | USB invisible after a restart: the loader not visible on USB | 8 s hold (power-on reset clears PD_PMU) | R.020605-2/-3 |
| C.020605-2 | PHY analog state; charger / VBUS rail | wrong tuning; chrgbus / dischrgbus / drvvbus | enumeration failures; VBUS cross-check with GPIO2_3 | rewrite the stock values; core + PHY reset; clear the bits (worst case physical stress [U]) | R.020605-1, -2, -4 |

## 8. Protection and security
A hostile store into these registers cannot read data (the USB core is slave-only: [A2.20.01 DWC2 configuration (the USB OTG controller as built)](../20-usb-otg/01-dwc2-configuration.md)), but it can: make the player unrecoverable
over USB until the 8 s hold (force / bypass / suspend bits surviving a soft reset); fake or hide VBUS (no power-off; false loader entry; the
USB-DAC-mode mute rule failing); possibly stress VBUS (drive/charge bits, [U]); or turn the pads into a UART0 on D−/D+ (with UART0 TX
enabled, D− toggles at UART rate) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. A K4 attacker on the USB host cannot set these bits; a K3 attacker (code on the SoC) gains nothing beyond what
the flash already gives it. Defence: kernel-only GRF, R.020605-2 builder ban, R.020605-4 read-back + cross-check (detection);
no hardware lock exists.

> ⚠ **Can make the player unusable until reset:** with this set, USB (loader USB mode included) stays dead until the 8 s Power hold cuts power.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is bvalid valid while the PHY is suspended under GRF control?: suspend the PHY (stock mode 1), plug / unplug the cable, read SOC_USB_STATUS | T.02.201-W | bit 1 follows the cable | bit 1 frozen: read VBUS only with the PHY in normal mode | R.020605-6 |
| Does `GOTGCTL.BSesVld` agree with GRF bit 1? | U-Q9, home [A2.20.06 VBUS sensing](../20-usb-otg/06-vbus-sensing.md) | identical edges | they differ | which is the VBUS truth |
| Answered 2027-01-01: does the vendor reboot reach the loader after the restore? With the TRM's values: no (UOC_CON2 bit 3 cleared); with the power-on values: yes, 3/3 without buttons (F.020605-25); the second condition, the watchdog stopped by its own soft reset before the reset request, from REC:M13a ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14); since the fixes it has worked every time in the device runs (REC:T39, REC:T43, REC:T44, REC:T45), the official firmware's own vendor command still fails on V1.8.3 (3 of 3: its reboot leaves the PHY suspended, a stock defect; F.020605-25) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | REC:T40 (was U-Q10, home [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md)) | `2207:262d` appears | — | R.020605-3 (power-on values) |



## 10. Cross-links
- Up: [A2.06.01 GRF: register map and write masks](01-registers.md) (register map, write mask), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (GRF survives SYSRESETREQ).
- Down: [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md) (PHY up/down sequences, suspend, power), [A2.20.06 VBUS sensing](../20-usb-otg/06-vbus-sensing.md) (VBUS sensing), C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce (VBUS), [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md) (VBUS at boot),
  C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back (hand-over to the ALC5686), [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md) (recovery path), [B2.00.01 The stock loader as a function, and the state it leaves](../../startup/02-loader/01-loader-as-a-function.md) (loader as a function: button entry reads VBUS).
- Sideways: [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) (INTER_CON0[1] for the bypass UART's DMA), [A3.12.02 Charger: the STAT pin (GPIO2_3)](../../board/12-charger/02-stat-pin.md) (charger STAT), C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence (loader and MaskROM),
  C11.03.08 USB host as a hostile input (and the player as a hostile device) (USB host as attacker).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, munix@8e4d7b4, REC:M13a, REC:M5, REC:T40, REC:T39, REC:T43, REC:T44, REC:T45.
