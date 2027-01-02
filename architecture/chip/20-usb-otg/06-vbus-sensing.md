# A2.20.06 VBUS sensing

> A2.20.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How does the RKNanoD learn that USB power is present or gone, what do the bits mean electrically, and which nearby bits can fake or
disturb VBUS? The PHY's session comparators report into `GRF_SOC_USB_STATUS` (bit 1 = B-session valid; the OTG supplement's threshold
is 0.8-4.0 V, the PHY's actual value is unmeasured) and keep working with the controller in reset, gated and its PHY suspended; stock
and MUNIX use bit 1, as does the loader. Bounce was 0 edges at 1 ms sampling; MUNIX debounces "present" 100 ms (≤ the host's own debounce),
stock 0.5 s. "Lost" can appear anywhere from tens of µs to seconds after the pull, depending on what drains the board's input capacitance.
VBUS is power, not proof of a host. The GRF also holds **force bits** that fake a VBUS level and **VBUS drive / charge / discharge**
requests: none is ever written; read-back against the charger's STAT pin (GPIO2_3) detects a stray write. BC1.2 charger detection is
impossible from documented registers. Status: facts SETTLED by the TRM and device records; unplug timing and the session-end interrupt
are open.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022006-1 | `GRF_SOC_USB_STATUS` (GRF 0x0E8, reset 0): utmisrp_sessend (3), utmiotg_avalid (2), **utmisrp_bvalid (1)**, utmiotg_vbusvalid (0) (register home: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md)) | [V TRM] | RK-TRM-1.0 ch4 p. 101 |
| F.022006-2 | TRM errata: bits 1-3 marked RW on a status register; summary name `GRF_SOC_USB_STAT` | [V TRM] | RK-TRM-1.0 ch4 p. 101 |
| F.022006-3 | Stock, the loader and MUNIX read bit 1 as "VBUS present"; stock polls it in the main loop with a 0.5 s debounce; MUNIX reads the same bit and starts the controller after 100 ms of stable VBUS ("the host debounces 100 ms itself") | [V stock V1.7.8] + [V munix@8e4d7b4] + [M loader behaviour] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/usb/usbd.c, services/usbdisk/usbdisk.c |
| F.022006-4 | OTG thresholds: **B-device session valid (VOTG_SESS_VLD) 0.8-4.0 V** in the OTG 2.0 supplement; the older OTG 1.3 values VBUS valid 4.4-4.75 V and session end 0.2-0.8 V are not in that document [S]; the PHY's actual comparator thresholds are unmeasured [U] | [V OTG-EH-2.0] + [S OTG 1.3 as quoted in DWC2-family manuals] + [U PHY values] | OTG-EH-2.0 § 5.1.5 and its threshold table; test T.A2.637-W |
| F.022006-5 | The comparators keep working with the controller in reset, `clk_usbphy` gated and the PHY suspended: stock and MUNIX both read bit 1 in that state and detect attach | [V stock V1.7.8] + [M REC:M13a] | STOCK-V1.7.8; REC:M13a |
| F.022006-6 | `GRF_USBPHY_CON6` (0x098, reset 0x0004) holds the session reference trims and **four force bits: force_vbus_valid (6), force_session_end (5), force_b_session (4), force_a_session (3)**; bit 2 is the PHY-suspend receiver bit used in [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) (field positions: A2.06.05) | [V TRM] | RK-TRM-1.0 ch4 p. 88 |
| F.022006-7 | `GRF_USBPHY_CON7` (0x09C, reset 0x68c0): **VBUS voltage detection power-down (15)**, VBUS-valid reference (2:0) (other fields: A2.06.05) | [V TRM] | RK-TRM-1.0 ch4 p. 89 |
| F.022006-8 | `GRF_UOC_CON2` (0x0B8; TRM reset 0, read after a power-on 0x0008: bit 3, the ID pull-up, is on and must stay on, [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md)): **utmi_dischrgbus (6), utmi_chrgbus (5), utmi_drvvbus (4)**; stock writes only bit 0 | [V TRM] + [V stock V1.7.8] + [M REC:T40] | RK-TRM-1.0 ch4 p. 96; STOCK-V1.7.8; REC:T40 |
| F.022006-9 | `utmi_dischrgbus` text "1'b1: disable, 1'b0: enable" with reset 0 would mean VBUS discharge enabled from reset; VBUS works normally, so the text is most likely inverted (TRM conflict with observed behaviour) | [V TRM] + [D] | RK-TRM-1.0 ch4 p. 96 |
| F.022006-10 | Controller-side witnesses: `GOTGCTL` BSesVld (19), ASesVld (18), ConIDSts (16), override enables/values for VBUS-valid (2/3), A-valid (4/5), B-valid (6/7); `GOTGINT.SesEndDet` (2, W1C); `GINTSTS.SessReqInt` (30, new session / VBUS rise); `GHWCFG4` bits 21-24: VBUS-valid, A-valid, B-valid and session-end input filters present | [S public driver] + [M REC:M13a GHWCFG4] | DWC2-public; REC:M13a |
| F.022006-11 | No DRVVBUS ball exists on the package; whether the PHY's "drive VBUS" request reaches any switch or charge pump on the AP30 is unknown | [V prelim DS] + [U] | RK-DS-1.8 ball list |
| F.022006-12 | VBUS bounce: **0 extra edges** in 300 ms after each plug and unplug, sampling every 1 ms | [M REC:M13a R1] | REC:M13a |
| F.022006-13 | GPIO2_3 = charger STAT (0 = charging); with the cable in it reads 0 in the same millisecond as VBUS rises; it also drops at battery-full or over-temperature (chip facts: [A3.12.02 Charger: the STAT pin (GPIO2_3)](../../board/12-charger/02-stat-pin.md)) | [M REC:M5] | REC:M5 |
| F.022006-14 | Board statement: VBUS feeds four consumers — the power diode-OR (plugging a cable boots a switched-off player; while VBUS is present POWERHOLD = 0 cannot switch the board off), the charger IC, these PHY comparators, and probably the USB-audio chip (its only supply); plus a load-sharing path if that is the circuit (board facts: [A3.00.05 Power tree](../../board/00-board/05-power-tree.md), [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](../../board/03-alc5686-usb-audio/02-pins-reset-power.md)) | [D from A3.00.05, A3.03.02] + [M REC:M5b] + [U nets] | REC:M5b |
| F.022006-15 | No BC1.2 primary detection is documented: the GRF exposes D+/D- pull-down enables (`UOC_CON2` 1-2) and VBUS charge/discharge enables (5-6); the PHY has "battery_charging_related" fields with "keeping the default value is greatly appreciated"; no VDP_SRC source and no comparator readout; the core has no battery-charger detection (`GHWCFG3` bit 14 = 0) | [V TRM] + [M REC:M13a GHWCFG3] | RK-TRM-1.0 ch4 GRF_USBPHY_CON, UOC_CON2; REC:M13a |
| F.022006-16 | Stock charger classification: after 0.5 s of VBUS start the controller, wait 3 s for "suspend followed by reset"; a reset without prior suspend, or a 3 s timeout while not in "suspend seen", ends as "charger"; in state "suspend seen, reset not yet" there is no timeout | [V stock V1.7.8] + [D flaw] | STOCK-V1.7.8 |
| F.022006-17 | Stock and MUNIX declare bus-powered 400 mA while the board charges from VBUS | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 services/usb/msc.c |
| F.022006-18 | A cable inserted while the player is off boots it (diode-OR); stock then shows the charge screen | [M device observation] + [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022006-19 | Stock starts charging without a host; a stock USB status routine returns garbage; seconds of silence and a PLAYON pulse at VBUS arrival are board effects, not this block | [V stock V1.7.8] + [M device records] | STOCK-V1.7.8 |
| F.022006-20 | Stock in USB DAC mode drives GPIO1_0 low and charging stops ("full" never reported) | [M stock behaviour] | STOCK-V1.7.8 |

## 3. Derivation
**D1. What bit 1 says** [D from F.022006-4]. B-session valid switches somewhere in 0.8-4.0 V: a sagging but live port (charger
input-limit at ≈ 4.45 V [S, chip A3.12]) stays far above 4.0 V, so there is no false "unplugged" from sag. Bit 0 (VBUS valid, 4.4-4.75 V in
OTG 1.3 terms) would flap on such a port, which is why bit 1 is the right witness. Assumption that would break it: the PHY's session
comparator set above the supplement's 4.0 V maximum [U].

**D2. Unplug detection delay** [D; C_in U]. After a pull, VBUS on the board is held by the input capacitance C_in and drained by the
charger and the system. With C_in ≈ 10 µF [U, typical charger input] and I ≈ 0.8 A (charging): slope I/C = 80 V/ms, 5 V → 4 V in ≈ 12.5 µs;
with only the system load (≈ 0.15 A, charge terminated) ≈ 67 µs; if the load-sharing path switches the system to the cell, the drain stops
and the decay stretches to the charger's quiescent current: ms to s [D, U]. **So "VBUS lost" can be seen from tens of µs to seconds after
the pull.** T.A2.637-W measures it.

**D3. Bounce and debounce** [D from F.022006-12]: bounce shorter than 1 ms was invisible to the sampling; 100 ms of stable "present" is ≤
the host's 100 ms attach debounce [V USB2.0 § 7.1.7.3], so the device loses nothing by waiting that long — the host will not talk earlier.
USB 2.0 puts the attach debounce in the host, so the device needs only "VBUS settled". The staged loss rule (the first low sample acts at
once, a confirmed loss tears down) is the link layer's (C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce); this block supplies a sample with no
debounce in hardware beyond the PHY filters (F.022006-10). Cost of sampling: one GRF load (APB, ≈ 80 ns at pclk 25, ≈ 56 ns at pclk 36) per
poll.

**D4. BC1.2 is impossible** [D from F.022006-15]: primary detection needs the device to drive VDP_SRC 0.5-0.7 V on D+ and sense D- [S BC 1.2
§§ 3.2, 4, not read first-hand]; neither source nor comparator readout is documented, so a dedicated charging port cannot be recognised by this
block. Consequences: C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower), C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on.

**D5. Cross-checks that expose a stray write** [D]: three independent witnesses exist — GRF bit 1 (comparator), GPIO2_3 (charger STAT,
same millisecond on plug [M REC:M5]) and, while the core runs, `GOTGCTL.BSesVld`. A forced session bit (CON6 3-6) or a powered-down
detector (CON7 bit 15) makes GRF disagree with GPIO2_3; `chrgbus` can make GRF show a session while GPIO2_3 says "no input". STAT also drops
at full charge and over-temperature, so a disagreement is a reason for a GRF read-back, not proof by itself.

**D6. Suspend current** [D]: USB 2.0 limits a suspended device to ≤ 2.5 mA from VBUS [V USB2.0 § 7.2.3]; the board keeps charging at up to
0.8 A in host suspend, so no SoC action meets the limit; the declaration (bus-powered 400 mA today, F.022006-17) is an open decision (the USB power claim) and the behaviour
in suspend is described in C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug. A suspend followed by VBUS loss within 50 ms counts as an unplug.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022006-1 | Only bit 1 (B-session valid) is both alive with the USB block off and immune to port sag: VBUS truth = `GRF_SOC_USB_STATUS` bit 1, sampled by the kernel's power/plug service with the USB block off or on; the USB driver subscribes to its events | F.022006-1, F.022006-3, F.022006-5, D1 | 0 · ~8 B · 1 GRF load per poll · 0 | plug events lost while USB is off; false unplug on a sagging port if bit 0 is used | WORKING | C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce |
| R.022006-2 | The comparator has no debounce beyond the PHY filters and bounce was < 1 ms: "present" = stable for 100 ms; "lost" reported on the first low sample and again when confirmed | D3, F.022006-12 | 8 B · ~20 B · 1 load per poll · 0 | false starts on bounce; a late mute in DAC mode | WORKING | C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce |
| R.022006-3 | VBUS comes from chargers too: its presence is never proof of a host; the host is recognised by a bus reset / SET_CONFIGURATION | F.022006-14, D4 | 0 · 0 · 0 · 0 | a wall charger treated as a computer | WORKING | C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on |
| R.022006-4 | The force bits and the detector power-down fake or hide VBUS: `GRF_USBPHY_CON6` bits 3-6 and `CON7` bit 15 are never written, read back at every VBUS poll (one load) and cleared at boot ([A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) R.022002-3); the `GOTGCTL` override bits are never written | F.022006-6, F.022006-7, F.022006-10 | 0 · ~12 B · 1 GRF load per poll · 0 | the kernel's VBUS detection sees a forced level (see § 7) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | WORKING | C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce, [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) |
| R.022006-5 | The drive / charge / discharge requests can put current onto or take it from VBUS: `GRF_UOC_CON2` bits 4-6 are never written and read back periodically with the GPIO2_3 cross-check | F.022006-8, F.022006-11, D5 | 0 · ~12 B · a few loads per second · 0 | current onto or out of VBUS; two sources on VBUS in the worst case (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | WORKING | C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good |
| R.022006-6 | STAT drops for three causes (unplug, full, over-temperature): GPIO2_3 and the GRF bit are read as one sample on plug/unplug; a GPIO2_3 edge (PD_PMU, interrupt-capable) is a wake hint only, confirmed by the GRF bit | F.022006-13, D5 | 0 · ~8 B · 2 loads per event · 0 | a charger-full or over-temperature drop mistaken for an unplug | WORKING | C1.01.33 Charger status (one wire) |
| R.022006-7 | VBUS through the diode-OR boots a switched-off player: a VBUS-caused boot starts from the boot state of [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) R.022002-2 and lets the plug service decide; a PLAYON high seen near the VBUS edge is masked per C-9's working position | F.022006-18, F.022006-19 | 0 · ~16 B · 0 · 0 | a ghost Power press; a full boot on every plug | OPEN C-9 | [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022006-1 | Cable inserted while the player is off | the start stage puts the block off first (R.022006-7), then the plug service decides (charge path [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md)) | — |
| E.022006-2 | VBUS from a charger (no data) | no suspend/reset sequence; start the controller, wait for `USBRst` with a timeout; a reset without a preceding suspend counts as host too (stock calls it charger: a stock quirk, not a law); "charger" stays revisable with the pull-up on | — |
| E.022006-3 | VBUS bounce at insertion | 100 ms debounce | — |
| E.022006-4 | VBUS lost mid-transfer | plug service → stop ([A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](04-interrupts-and-states.md) R.022004-5) within one poll + debounce; the class completes nothing more; storage writes already issued finish in the storage layer | T.A2.637-W |
| E.022006-5 | VBUS present, controller off (USB DAC mode: lines with the USB-audio chip) | the comparators still report (F.022006-5): unplug is seen, the DAC-mode mute works (C9.04.05 USB DAC mode: unplug, a sleeping computer, resets, power-off and a draining cell) | — |
| E.022006-6 | Host suspends, then VBUS goes within 50 ms | an unplug (D6) | — |
| E.022006-7 | Charging in USB DAC mode | board, not this block: stock drives GPIO1_0 low; left undriven until its role is known ([A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md) E.031201-5) | T.10.005-W |
| E.022006-8 | A charger-full or over-temperature STAT drop with the cable in | GRF bit stays 1: not an unplug (R.022006-6) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022006-1 | VBUS change as an interrupt: GPIO2_3 edge in PD_PMU | no polling; wake from sleep on plug-in | 0 · ~40 B · one interrupt per edge · fewer wake-ups; STAT also drops at full / over-temperature (hint only, R.022006-6) | medium | — | open: C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce |
| O.022006-2 | Session-end interrupt (`GOTGINT.SesEndDet`, via OTGInt in `GINTMSK`) while the core runs | unplug seen within the comparator time instead of the poll | 0 · ~20 B · one mask bit · 0; useless in DAC mode (core off) | medium (keep for file transfer) | T.A2.637-W | deferred (test): C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022006-1 | the kernel's VBUS view | `CON6` forces: a pull-up may be applied with no VBUS (back-drive into an unpowered host, which USB 2.0 forbids [S]); a forced "no VBUS" disconnects; the plug service never sees unplug (DAC-mode mute fails) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | GRF read-back; disagreement with GPIO2_3 | clear the bits | R.022006-4 |
| C.022006-2 | the kernel's VBUS view | `CON7` bit 15: VBUS never seen (no USB, no charging UI, no plug pause) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | GPIO2_3 says charging while GRF says no VBUS | clear | R.022006-4 |
| C.022006-3 | the charger / VBUS rail | `chrgbus` (bit 5): the PHY sources current onto VBUS; without a host VBUS rises toward the PHY's charge level, the comparators report a B-session, the USB-audio chip and the charger see a weak voltage; with a host, current flows from its 5 V back toward our rail through the PHY's charge resistor [D from OTG SRP; magnitudes U] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | GRF shows a session while GPIO2_3 says "no input" | clear | R.022006-5 |
| C.022006-4 | the host's VBUS | `dischrgbus` (bit 6): discharge through a PHY resistor loads the host's VBUS and can pull a weak VBUS below the session threshold (false unplug) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | VBUS flapping with the cable in | clear | R.022006-5 |
| C.022006-5 | VBUS | `drvvbus` (bit 4) / `HPRT0.PrtPwr`: the PHY's drive-VBUS request; with a wired switch, two sources on VBUS (the computer's 5 V and ours) [U: no DRVVBUS ball] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | read-back | clear; worst case physical stress [U] ⚠ **Can make the player unusable for good:** two 5 V sources on one line may damage the player or the computer's port [U]. | R.022006-5, [A2.20.01 DWC2 configuration (the USB OTG controller as built)](01-dwc2-configuration.md) R.022001-4 |

## 8. Protection and security
Reach: any code that forms GRF 0x50010098/9C/B8 (no MPU [M REC:T0, REC:M3]; no block refused an unprivileged read [M REC:T34]; weakest path: core-B code). A stray or hostile write can blind the
plug service (C.022006-1/2: no unplug → no DAC-mode mute, no write fence on VBUS loss), back-drive an unpowered host, or push current
onto VBUS (C.022006-3-5), with possible lasting physical stress [U] (C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The GRF bits themselves do not persist
past a power-on reset but do survive SYSRESETREQ. Defence: GRF kernel-only (C5.03.01 The checker in the kernel: passes, tables, where it runs), the bits are never written
(R.022006-4/5) and are read back against GPIO2_3 every poll — that read-back is **detection**, cost a few loads per second. VBUS arriving
from outside is untrusted as a signal of a host (R.022006-3). Residual: a kernel bug or core-B code.

> ⚠ **Can make the player unusable for good:** current pushed onto VBUS, or a pull-up back-driving an unpowered host, may stress the USB PHY, the charger or the USB-audio chip for good; the size of that stress is not known [U].

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022006-1 | T.A2.637-W: pull the cable during a transfer, log GRF bit 1, `GOTGINT.SesEndDet` and GPIO2_3 with timestamps (the mass-storage test's PULL row) | SesEndDet within ~1 ms of VBUS falling; GRF bit 1 low within µs-ms | SesEndDet absent (loss only by polling); GRF low only after seconds (decay held by load sharing) | D2, O.022006-2, E.022006-4 |
| Q.022006-2 | T.A2.638-W: read `GOTGCTL.BSesVld` and GRF bit 1 every 1 ms across plug/unplug in a mass-storage test image | identical edges | they differ: decide which is the VBUS truth | R.022006-1, D5 |
| Q.022006-3 | T.10.005-W: GPIO1_0's role with a current meter (needs the DAC-mode exception) | no effect on charge current | a charge-enable / current-select line | E.022006-7; C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower) |
| Q.022006-4 | T.11.044-B: a phone or tablet as host while charging (one iOS device, one Android phone) | session stays up | connect/disconnect loop (the phone cuts VBUS): VBUS edges counted by R.022006-2 | E.022006-2, C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower) |

## 10. Cross-links
- Up: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) — the register home; [A2.20.02 USB PHY, clocks, resets and suspend](02-phy-and-suspend.md) — PHY state while sensing; [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../../physics/04-buses-and-signals/09-back-powering.md); [A3.00.05 Power tree](../../board/00-board/05-power-tree.md).
- Down: C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce; C9.01.03 The USB current contract: the kernel cannot keep it; what to declare (bMaxPower); C9.01.04 USB suspend: keep the session, stop servicing; suspend followed by VBUS loss is an unplug; [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md);
  C9.02.04 Attach classification: POWERED → HOST/COMPUTER, or a revisable CHARGER after 1 s; the pull-up stays on; C1.02.07 Power for programs: needs, not registers; C1.01.33 Charger status (one wire).
- Sideways: [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md); [A3.12.02 Charger: the STAT pin (GPIO2_3)](../../board/12-charger/02-stat-pin.md); [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](../../board/03-alc5686-usb-audio/02-pins-reset-power.md); C9.04.05 USB DAC mode: unplug, a sleeping computer, resets, power-off and a draining cell; C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch4 GRF pp. 88-101 (USBPHY_CON6/7, UOC_CON2, SOC_USB_STATUS).
- RK-DS-1.8 — ball list (no DRVVBUS ball).
- OTG-EH-2.0 — § 5.1.5 and the threshold table (VOTG_SESS_VLD 0.8-4.0 V).
- USB2.0 — §§ 7.1.7.3 (attach debounce), 7.2.3 (suspend current).
- BC 1.2 (§§ 3.2, 4) — [S], not read first-hand. OTG 1.3 thresholds — [S], as quoted in DWC2-family manuals.
- DWC2-public — GOTGCTL/GOTGINT/GINTSTS fields.
- STOCK-V1.7.8 — VBUS polling, charger classification, DAC-mode GPIO1_0.
- MUNIX@8e4d7b4 — soc/rknanod/usb/usbd.c, services/usbdisk/usbdisk.c, services/usb/msc.c.
- REC:M13a (R1), REC:M5, REC:M5b, REC:T34, REC:T0, REC:M3 (no MPU on either core), REC:T40 (2027-01-01, power-on value of UOC_CON2).
