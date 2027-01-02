# B2.00.04 Loader USB mode and MaskROM USB: what they expose

> B2.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what do the stock loader's Rockusb mode and the boot ROM's MaskROM USB mode give a computer, how are they entered, and what must
our tools and images respect?
Answer: **loader USB mode** (USB id 2207:262D, bcdUSB 0x0201) reads and writes the internal flash by sector with no authentication; its
+0x2000 / +0x40 offsets wrap in 32 bits, so every physical sector, the IDB included, is reachable (**original Hidizs firmware**); writes always answer a good status, so
only a read-back through op 0x14 proves a write; requests of about 62 sectors or more overwrite its stack (16 are proven) (**original Hidizs firmware**). **MaskROM USB** (2207:262D, bcdUSB 0x0200) downloads code to 0x03000000 and runs it (RC4 with a public key + CRC-16, nothing
signed). Loader mode is entered by D-pad Right + VBUS at boot, by markers 0x18AF / 0x18EF, or by a firmware that obeys the vendor command
(from software only with the USB PHY's GRF controls at their power-on values and the watchdog stopped by its own soft reset before the reset
request, F.120105-19); MaskROM only by a failed internal backend, the loader's 0x18BF branch (probable hang) or a firmware that jumps into
the ROM's MaskROM entry. Status: facts SETTLED; whether MUNIX keeps obeying the vendor command without presence is an open decision (the
vendor reboot command).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120105-1 | Loader USB mode resets the PHY and the DWC OTG core and serves while VBUS (GRF 0x500100E8 bit 1) is high; VBUS low → "power down" spin with POWERHOLD high until the 8 s reset | [V AP30-LOADER-STUDY § USB service mode] | AP30-LOADER-STUDY |
| F.120105-2 | It attaches at high speed. Early software entries attached only after a fresh plug-in (VBUS edge); that rule does not hold: with the USB PHY's GRF controls at their power-on values, a software entry attached with the cable left in, 3/3 (F.120105-19), which fits F.120105-1 (it serves while VBUS is high). A ≈ 2 s full-speed burst that fails to enumerate appears on every boot with USB power (source unknown: not the ROM, not the loader's stages) | [M AP30-RECOVERY-RECORDS 2026-11-17/18; M REC:T40] | AP30-RECOVERY-RECORDS; REC:T40 |
| F.120105-3 | Storage operations run with the USB interrupt masked: the loader NAKs everything meanwhile, and an unbounded storage wait hangs USB too | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120105-4 | Only the CBW signature, LUN < 4 and CDB length ≤ 16 are checked; all lengths come from the CDB; a CBW failing the check gets no CSW; unknown opcodes get status 1 | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120105-5 | Ops: 0x04 physical read (physical = address + 0x40, 528 B per sector of which 16 stale (**unconfirmed:** from code reading only, untested) (**original Hidizs firmware**), status always good); 0x05 physical write (up to physical 0x1800, i.e. all five IDB copies; status always good); 0x06 / 0x0B erase (no bounds (**original Hidizs firmware**); on this byte-addressed card about physical 2·block, so the IDB and sectors 0-63); 0x14 LBA read (LBA + 0x2000; read error → status 1, buffer still sent (**unconfirmed:** from code reading only, untested) (**original Hidizs firmware**)); 0x15 LBA write (status always good); 0x21 / 0x22 reserved view 0x1800-0x1BFF (a fixed range); 0xFE jumps into the middle of a ROM flash routine (never send) (**unconfirmed:** the effect was never tested) (**original Hidizs firmware**); 0xFF reset (sub-code ignored; AIRCR 0x05FA0007; REG3 not written) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). ⚠ **Can make the player unusable:** what op 0xFE does was never tested; at the least it crashes the loader until Power is held for about 8 s. Never send it. | [V AP30-LOADER-STUDY command table] | AP30-LOADER-STUDY |
| F.120105-6 | The +0x2000 and +0x40 offsets wrap in 32 bits before the capacity check: LBA (P − 0x2000) mod 2^32 reaches any physical sector P (**original Hidizs firmware**) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | [V AP30-LOADER-STUDY § protections] | AP30-LOADER-STUDY |
| F.120105-7 | One buffer of 32,396 B below the initial SP at the top of the loader's data region; ≈ 62 sectors (0x14/0x15), 60 (0x04/0x05) or > ≈ 31.5 KiB (0x21/0x22) overwrite the live stack and then PMU-SRAM; 128-sector reads wedged the loader; 16-sector commands proven (**original Hidizs firmware**) ⚠ **Can make the player unusable until reset:** a loader USB-mode request longer than the loader's buffer (about 62 sectors or more) overwrites its live stack and wedges it. Holding Power for about 8 s restarts the player; send at most 16 sectors per command. | [V AP30-LOADER-STUDY; M AP30-RECOVERY-RECORDS step 7c] | AP30-LOADER-STUDY, AP30-RECOVERY-RECORDS |
| F.120105-8 | No command deadline: a short OUT data phase waits forever and the next CBW is taken as payload; a bus reset clears packet state only | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120105-9 | No command reads a host-chosen address; op 0x1B returns only a fixed ROM word (zero); a rejected read still streams from the buffer window (buffer, live stack, PMU-SRAM) (**unconfirmed:** from code reading only, untested) (**original Hidizs firmware**) | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120105-10 | After a restore or a device reset command, the first restart returns to the loader and the second starts the firmware (marker 0x18EF) | [M AP30-RECOVERY-RECORDS 2026-11-18, 2026-12-29] | AP30-RECOVERY-RECORDS |
| F.120105-11 | MaskROM USB: entered by fall-through after every storage backend fails, or through the ROM's MaskROM entry; enumerates 2207:262D, interface FF/06/05, bulk 0x81/0x01, bcdUSB 0x0200 (HS) / 0x0110 (FS); download = vendor request 0x0C, wIndex 0x471, RC4 as one keystream with the public key, CRC-16/CCITT-FALSE big-endian trailer; 16-bit counter, destination not bounded; image entered at 0x03000000 with the USB interrupt and interrupts on ⚠ **Can make the player unusable:** a wrong download or a loader upgrade can overwrite the loader area. | [V AP30-LOADER-STUDY § MaskROM USB] | AP30-LOADER-STUDY |
| F.120105-12 | Keep a download below 4096 B total, or off multiples of 4096 and 4096k + 1 (one byte is dropped there); bus reset before a second try ⚠ **Can make the player unusable:** a wrong download or a loader upgrade can overwrite the loader area. | [V AP30-LOADER-STUDY § MaskROM USB] | AP30-LOADER-STUDY |
| F.120105-13 | The ROM word at 0x03050000 is MHz; both MaskROM callers (the loader's 0x18BF path, the stock firmware's reboot routine) store Hz; the loader path leaves the CPU on the PLL that the ROM then powers down: expected hang until the 8 s reset | [V AP30-LOADER-STUDY § MaskROM handover; U effect] | AP30-LOADER-STUDY |
| F.120105-14 | Both MaskROM paths release core B's reset with every clock on; if PD_HIGH is powered, core B starts on whatever HIGHRAM holds | [V AP30-LOADER-STUDY § MaskROM handover] | AP30-LOADER-STUDY |
| F.120105-15 | On the loader path GPIO2_6 (POWERHOLD) stays an output driven high. On the stock firmware's reboot path the reboot routine sets all three GPIO ports to input before it splits into its exits, so POWERHOLD is an input and its level is left to the board's pull (pull = "power hold off"). Corrected 2027-01-01 (was "on both paths") | [V AP30-STOCK-FW reboot routine; V AP30-LOADER-STUDY § MaskROM handover; U effect on battery] | AP30-STOCK-FW, AP30-LOADER-STUDY |
| F.120105-16 | MUNIX answers the vendor command `FF E0 FF FF FF FE 00 01` by rebooting into loader mode once the status has gone, without waiting for the owner (**MUNIX, not fixed**) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [V MUNIX@8e4d7b4 services/usb/msc.c:436-437; services/usbdisk/usbdisk.c] | MUNIX@8e4d7b4 |
| F.120105-17 | Stock obeys `FF E0 FF FF FF FE 00 01` (→ 0x18AF → loader mode, but the loader never shows on USB: F.120105-18) and `… 00 00` (→ MaskROM) with no confirmation ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [V AP30-STOCK-FW SCSI vendor commands] | AP30-STOCK-FW |
| F.120105-18 | Software loader entry from stock: the firmware obeys (black screen) but the high-speed 2207:262D never appears (retested on V1.8.3: 3 of 3); the button path works. Cause, a stock defect: its reboot into loader USB mode leaves the USB PHY suspended in the GRF (it wakes the PHY only on its MaskROM branch), the GRF outlives the reset and the loader does not wake the PHY (that the loader runs unseen is inferred) | [M AP30-RECOVERY-RECORDS 2026-11-17; V AP30-STOCK-FW; M device V1.8.3, 3 of 3; D (the loader does not wake the PHY, from REC:T40)] | AP30-RECOVERY-RECORDS |
| F.120105-19 | Software loader entry from MUNIX: with `GRF_UOC_CON2` bit 3 (`utmi_idpullup`) at 0, as a restore of the TRM's reset value leaves it, the USB controller takes itself for the host and USB is dead until the next power cut, the loader's USB too (the loader resets the PHY and the controller, not the GRF). With the USB PHY's GRF controls restored to their power-on values (USBPHY_CON0 0x8518, CON1 0xE007, CON2 0x02A7, CON3 0x0200, CON6 0x0005, UOC_CON1 0, UOC_CON2 0x0008), the restart reached loader USB mode without buttons 3/3, and USB answered after each of five restarts; a software loader entry also needs the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [M REC:T40 2027-01-01, one unit; D (loader leaves the GRF)] · [M REC:M13a] (watchdog) | REC:T40 · REC:M13a |

## 3. Derivation
**Claim 1: in loader mode the tool is the only protection.** No view is a security boundary (F.120105-5/6): slots writable through 0x15,
erase unbounded, the IDB reachable by the wrap (**original Hidizs firmware**). So every limit (zones, counts, read-back) lives in the host tool and, for an own RAM
program, in that program [D]. B7.00.07 proves the public tool's requests cannot wrap (974,847 + 0x2000 < 2^32).

> ⚠ **Can make the player unusable:** a write or erase that reaches the loader area (the IDB copies in the first 0x2000 sectors of the internal flash) can destroy loader USB mode and with it the D-pad Right recovery. Nothing tested brings it back: only MaskROM USB with a matching loader, untested on the AP30.

**Claim 2: only an op 0x14 read-back proves a write.** Writes (0x05, 0x15, 0x22) report good whatever storage did (F.120105-5); 0x14 is the
one read that reports failures and is not answered from the stale buffer (**unconfirmed:** from code reading only, untested) (**original Hidizs firmware**) [D]. A broken data phase must be followed by a USB reset before
anything else (F.120105-8).

**Claim 3: of five paths that bypass FW1 (loader USB, MaskROM, microSD boot, SPI flash first, desoldering), FW1 decides only one:
whether it obeys the vendor command.** The others are opened by fixed or external hardware (**hardware** (no software can fix it)). That one is also the only door reachable **without** a
person holding the player (a computer or a charging host) [D] (**MUNIX, not fixed**). Hence the open decision on the vendor reboot
command [D].

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

**Claim 4: the hand-over to the ROM that the ROM's cold boot expects** is: CPU on the crystal (CRU_MODE_CON slow); the word at 0x03050000 =
24 (MHz), or 48 with the PLL really at 48 MHz; core B held in reset or PD_HIGH off; DMA channels disabled; watchdog never armed or its pclk
gated; REG3 = 0xFFFF0000; ROM at 0 (noc_remap 0), VTOR = 0, every NVIC line and SysTick off; the stack outside the download area (from
0x03000000) and outside 0x03050000-0x03050FFF; then a branch into the ROM's MaskROM entry [D from F.120105-11/13/14].

> ⚠ **Can make the player unusable:** in MaskROM USB the internal flash is unreachable until a loader is downloaded into RAM, and a wrong download or a loader upgrade can overwrite the loader area. Holding Power for about 8 s leaves MaskROM when the loader area is intact.

**Claim 5: a planned restart, a software loader request included, leaves POWERHOLD driven.** The loader sets POWERHOLD again at the start
of its main routine, but until then (ROM time plus the loader's stage A) the level is whatever the reset left: after SYSRESETREQ the GPIO
keeps its state (A2.00.12), so a POWERHOLD still driven high holds the supply, and one left as an input (as the stock firmware's reboot
routine does, F.120105-15) falls to the pull's "off" on battery [D; effect on battery U → T.B2.003-W].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120105-1 | Tools talking to the loader: ≤ 16 sectors per command; a time limit on every transfer; address checked against capacity **before** any offset; only ops 0x14 and 0x15 for slots (0x04 for read-only IDB views); no other op (never 0x05, 0x06, 0x0B, 0x22, 0xFE) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | F.120105-5..8 | host only | wedged loader, overwritten stack, IDB damage | SETTLED (forced by F.120105-5..8) |
| R.120105-2 | A write counts only after a read-back through 0x14 compares equal; after a broken data phase, USB reset first | Claim 2 | host only; doubles transfer time | a failed write taken for good | SETTLED (forced by F.120105-5) |
| R.120105-3 | Any path by which a party outside the player can cause a flash write needs physical presence | Claim 3 | 0 · 40-80 B for an on-device prompt or negative for removal · 0 · 0 | unattended reflash by any computer ⚠ **Can make the player unusable:** a write can replace the firmware or reach the loader area (see the warning in § 3); holding Power does not undo it. | an open decision (an open decision) |
| R.120105-4 | Our own entry into MaskROM (later recovery steps, an explicit decision per step) uses Claim 4's hand-over in the firmware-path style, never marker 0x18BF ⚠ **Can make the player unusable:** a wrong download or a loader upgrade can overwrite the loader area. | Claim 4; F.120105-13 | 0 · ≈ 60 B · ≈ 1 µs · 0 | hang until the 8 s reset | WORKING |
| R.120105-5 | A developer command that requests loader mode (marker 0x18AF) goes through the planned restart (B3.02.11): writes finished, the CRU and the USB PHY's power-on values restored, the watchdog stopped through its own soft reset before the marker (the watchdog has no off switch; measured: a running watchdog keeps counting over the reset request and cut the loader off after ≈ 1.9 s, and a pulse on its soft reset just before the request stopped it, [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14; holding the block in reset works by the same mechanism [D]), POWERHOLD an output driven high through the reset ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | Claim 5; B3.02.11; F.120105-15, -19 | 0 · ≈ 12 B · 0 · 0 | player off on battery, or loader mode cut short by a watchdog reset inside the loader | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120105-1 | VBUS lost while in loader mode during a restore (home: E.120601-1 in B7.00.07) | the loader spins powered; re-plug and repeat the command | none (observed behaviour) |
| E.120105-2 | the host crashes mid-transfer | as a pulled cable if the link drops; else the loader waits in a data phase forever: re-plug, repeat | none (follows from F.120105-8) |
| E.120105-3 | USB autosuspend on the host | the idle loader drops off the bus on reset-resume: turn autosuspend off and re-plug first | none (host setting) |
| E.120105-4 | a computer sends the vendor command repeatedly (under a prompt option of the vendor-reboot decision) | show the prompt once per connection; ignore further commands until re-plugged | T.10.102-W (after that decision) |
| E.120105-5 | restart after a restore | first restart returns to the loader, the second boots (0x18EF); tools say so | none (observed) |
| E.B20004-1 | a loader request on battery from code that left POWERHOLD as an input | the supply may drop before the loader re-asserts POWERHOLD: the player is off instead of in loader mode | T.B2.003-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120105-1 | Drop the vendor command handler (one option of the vendor-reboot decision) | removes code; closes the computer-only door | 0 · −(handler) · 0 · 0; a one-click reflash for a future companion app is lost | C9.03.06 | an open decision (an open decision) |
| O.120105-2 | On-device confirmation (the other option of the vendor-reboot decision) | presence by construction | 0 · 40-80 B + one string [D estimate] · 0 · 0 | C9.03.06 | an open decision |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120105-1 | a slot written through loader mode | a write lost with a good status | read-back 0x14 | repeat (idempotent) | R.120105-2 |
| C.120105-2 | IDB copies / sectors 0-63 | an erase op (0x06/0x0B) or a wrapped address (**original Hidizs firmware**) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | none by the loader | MaskROM + backup only (not proven) | R.120105-1; never a generic tool's erase, download-boot or upgrade-loader commands |
| C.120105-3 | loader stack and PMU-SRAM | an oversized request (**original Hidizs firmware**) | the loader wedges | the 8 s hold | ≤ 16 sectors |

## 8. Protection and security
Who reaches loader USB mode: (a) D-pad Right + VBUS: a person holding the player; (b) the markers: code on the player (one PMU store + a
soft reset; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); (c) the vendor command: **a computer** while the firmware obeys it (**MUNIX, not fixed**). It gives read and write of the whole internal flash, IDB
included, erase without bounds, no authentication. MaskROM: a person with the case open and a probe, or code on the player after destroying
the IDB; it runs any RAM image. No defence exists in the hardware (no OTP, no fuse, no signature); the only MUNIX-controlled door is (c), an
open decision (the vendor reboot command). The owner override ("every image can be installed by a person
holding the player") holds by construction and must be kept by any future change (C11.01.03, C11.01.04).

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

> ⚠ **Can make the player unusable:** a write or erase that reaches the loader area (the IDB copies in the first 0x2000 sectors of the internal flash) can destroy loader USB mode and with it the D-pad Right recovery. Nothing tested brings it back: only MaskROM USB with a matching loader, untested on the AP30.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Software loader entry from the firmware (0x18AF path) attaches? Answered for MUNIX with the power-on PHY values: yes, 3/3, cable left in, once the watchdog is stopped before the reset request as well (F.120105-19); the stock firmware's path: no, 3 of 3 with V1.8.3 (F.120105-18) | T.12.016-W: answered | high-speed 2207:262D with the cable left in | never attaches | whether tools may rely on it (they do not) |
| MaskROM entry by software and the 8 s press from MaskROM | T.12.017-W (an explicit decision on the exact steps first) | enumerates 0x0200; the 8 s press leaves MaskROM | hang without exit | later recovery steps |
| Does the buffer-window read leak PMU-SRAM? (**unconfirmed:** from code reading only, untested) (**original Hidizs firmware**) | none planned (no decision depends on it) | — | — | — |
| Does a loader request with POWERHOLD as an input end in "off" on battery? | T.B2.003-W: on battery, cable out, a test image that requests 0x18AF once with POWERHOLD driven and once as input; observe whether the loader comes up (re-plug) or the player is off ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | driven: loader mode; input: off | input also reaches loader mode (the supply holds through ROM and stage A) | R.120105-5's POWERHOLD clause; E.B20004-1 |

## 10. Cross-links
- [B2.00.01 The stock loader as a function, and the state it leaves](01-loader-as-a-function.md) — the marker branches that lead here.
- [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](05-recovery-path.md) — the button entry, proven on the device.
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](../09-images-slots-recovery/07-ap30-recovery.md) — the host tool that is the only protection in loader mode.
- [B7.00.08 The install tool](../09-images-slots-recovery/08-install-tool.md) — checks before a loader-mode write.
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../04-first-set-up/11-planned-reboot-teardown.md) — the teardown a loader request runs first.
- C9.03.06 The Rockchip vendor reboot (FF E0 … FE): loader entry from a computer, and the confirmation — where the vendor command is handled.
- C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence — the attacker classes that reach these modes.
- C11.01.04 The vendor reboot CDB: K4 → K6 escalation without a button — the vendor-reboot options from the security side.
- [A2.20.01 DWC2 configuration (the USB OTG controller as built)](../../chip/20-usb-otg/01-dwc2-configuration.md) — the USB block both modes drive.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (USB service mode, MaskROM USB, MaskROM handover, protections); AP30-RECOVERY-RECORDS (device results, steps 6, 7c; REC:T40; REC:M13a);
AP30-STOCK-FW (SCSI vendor commands, reboot routine); MUNIX@8e4d7b4 (services/usb/msc.c, services/usbdisk/usbdisk.c,
soc/rknanod/first/first.c); USB-2.0.
