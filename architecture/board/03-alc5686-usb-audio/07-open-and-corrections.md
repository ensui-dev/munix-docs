# A3.03.07 ALC5686 and USB DAC mode: what stays unknown, corrections for owners

> A3.03.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** after the research, what is still unknown about the ALC5686 and its switches, how is each item closed, and which earlier
statements about it are stale?
**Answer:** unknown: the declared rates, HID usages and feature unit (T.03.131-D, minutes, no flash write); pin 44's supply (T.03.039-C);
the HPO → U7 and GPIO0_12 / GPIO2_1 → U7 wiring (T.03.032-C); why stock stops charging in the mode (T.03.250-B, needs a never-touch
exception and a current meter); the cause of the 4.5 s silence after USB power arrives (T.03.020-B, scope); the start-up time and the
suspend behaviour. Corrections: the chip is 6.5 × 5 mm, not 6 × 6 mm; a (preliminary) data sheet with a pinout now exists; "GPIO0_12 =
Realtek enable / reset" and "the Realtek feeds the CS43198 over I2S" are no longer plausible; MK1's pin is 4 or 5.
**Status:** WORKING: a register of open items and fact corrections; each open row names one test in R2.02.03; three product questions
wait on open decisions.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030307-1 | The ALC5686 is 6.5 × 5 mm with 14 + 10 + 14 + 10 leads, not 6 × 6 mm as the board notes say; the rectified photo's scale check that used 6.0 mm for this part should be redone | [V prelim DS:ALC5686-R0.10 § 3 (p. 5), Fig. 8 (p. 21); M lead count on a board photo] | `DS:ALC5686-R0.10` · `BOARD:recon` · `NOTES:hardware` |
| F.030307-2 | The board's re-photo list (item 18) and the MIC net note say there is no ALC5686 data sheet: there is one now (Rev 0.10, preliminary), with a pinout | [V prelim DS:ALC5686-R0.10 Fig. 5 (p. 10); S board notes] | `DS:ALC5686-R0.10` · `BOARD:recon` |
| F.030307-3 | Orientation in the reference board photo (data-sheet top view): left edge down 1-10, lower edge left → right 11-24, right edge up 25-34, upper edge right → left 35-48 | [M photo; V prelim DS:ALC5686-R0.10 Fig. 5 (p. 10)] | `BOARD:recon` · `DS:ALC5686-R0.10` |
| F.030307-4 | The platform notes' "GPIO0_12 = Realtek enable / reset" is no longer plausible (the chip has no such pin); their "Realtek probably feeds the CS43198 over I2S" is unlikely | [V prelim DS:ALC5686-R0.10 § 6 Tables 1-4 (pp. 11-13); D from A3.03.06] | `DS:ALC5686-R0.10` · `NOTES:spec-platform` · `NOTES:hardware` |
| F.030307-5 | The emulator's USB audio model says "its descriptors and level are unknown": still true; the level now has an estimate (~6.6 dB below the CS43198, A3.03.03 D1) | [D] | `NOTES:research` |
| F.030307-6 | The board notes can replace "MIC_IN?" by "pin 4 or 5" (IN1P_SLEEVE / IN1P_RING2) | [V prelim DS:ALC5686-R0.10 Table 2 (p. 12)] | `DS:ALC5686-R0.10` · `BOARD:recon` |
| F.030307-7 | What DAC mode can and cannot do: wheel volume no; charging unknown (stock forces GPIO1_0 = 0); more than 24/48 maybe (descriptors); the CS43198's quality no; screen, battery and key lock on the RKNanoD's side yes; "the player knows the computer slept" no | [S reviews; V stock V1.7.8; D from A3.03.03 D2, A3.03.04 D2] | `NOTES:research` · `STOCK:V1.7.8` |
| F.030307-8 | The emulator already models the GPIO0_14 switch, `0bda:4a35` on its built-in computer and a 48 kHz WAV through GPIO0_12 / GPIO1_4 / GPIO2_1; not testable there: pops, levels, the Realtek's start time, suspend, real rates, charging | [E emulator] | `NOTES:research` |
| F.030307-9 | Useful emulator checks to add (its owner decides): a warning for a GPIO0_12 or GPIO2_2 change while unmuted with the amplifier on; a warning for GPIO0_14 changing without a software disconnect first; an output ~6 dB below the CS43198 as an option | [D] | `NOTES:research` |

## 3. Derivation
None of its own: this document is a register; each derivation lives with its fact in A3.03.01 (the route, D1), A3.03.02 (no reset, the
4.5 s candidates), A3.03.03 (the level difference, the wheel), A3.03.04 (silencing latency, suspend) and A3.03.06 (the I2S route).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030307-1 | Recovery in DAC mode rests on GPIO0_14's pin reset handing the USB lines back to the SoC (F.030305-7 in A3.03.05), proven only by T.03.133-D (8 s reset → loader mode); no image may keep DAC mode in longer use before that test has passed | F.030305-7 ([A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md)) | 0 · 0 · 0 · 0 | a player stuck with its USB lines on the Realtek | WORKING |
| R.030307-2 | Each correction in § 2 is a fact correction for the document that carries the stale statement, recorded in R1.05.01 Fact-level corrections; this page does not restate the owners' facts | F.030307-1..6 | 0 · 0 · 0 · 0 | stale facts spread | WORKING |

## 5. Edge cases
None of its own: the mode's edge cases live in A3.03.04 (suspend, unplug, VBUS glitches) and A3.03.05 (a reset in DAC mode, a watchdog
reset with the pull off).

## 6. Optimisations
None: a register of open items prices nothing; the emulator checks in F.030307-9 are its owner's choice.

## 7. Corruption modes
None: no stored state is involved.

## 8. Protection and security
Open security items: the switch and microphone rule (A3.03.05, C11.03.14); U6 — the Bluetooth module listens behind the amplifier enable
(REC:T36) and stock sets GPIO1_4 = 1 when entering DAC mode (A3.03.05 F.030305-13), so a module left on would stream the computer's audio
to whatever speaker it is linked to [D]. No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Declared rates, HID usages, feature unit | T.03.131-D | 48 kHz / 24 bit highest | higher → a host limit | product text |
| Pin 44's supply | T.03.039-C | VBUS | the battery rail | energy, the reset model |
| HPO vias → U7; GPIO0_12, GPIO2_1 → U7 (re-photo items 3, 17; C-2) | T.03.032-C | as A3.03.01 D1 | elsewhere | the route, C-2 |
| Why stock stops charging in the mode | T.03.250-B | GPIO1_0 changes the charge current | no change | the DAC-mode exception for GPIO1_0 |
| Cause of the 4.5 s silence | T.03.020-B | a line held by the ALC5686 or its supply | a supply dip and ramp | R.030302-3 |
| Mic pin (4 or 5) and its bias network (re-photo item 18) | T.03.140-C | MK1 → pin 4 or 5 via the D10 `88` network | another route | board notes |
| Stock's GPIO2_2 on DAC-mode entry | T.03.137-E | low | high | E.030301-1 |
| Recovery from DAC mode by the 8 s reset | T.03.133-D | loader mode appears | the computer still shows `0bda:4a35` | R.030307-1 |

## 10. Cross-links
- [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](01-identity-and-role.md) — the chip and its inferred route.
- [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](02-pins-reset-power.md) — the supply, the missing reset pin and the 4.5 s silence.
- [A3.03.04 ALC5686: host suspend and unplugging in USB DAC mode](04-suspend-and-unplug.md) — the mode's edge cases at unplug and suspend.
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md) — the recovery guarantee of the pin reset.
- R2.02.03 Tests of A3: board and chips — every test named in the open questions, with its procedure.
- R1.05.01 Fact-level corrections — where the corrections of § 2 are recorded.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the entry and exit steps of the mode.
- C9.04.03 Bluetooth off on USB DAC mode entry; the amplifier on and the CS43198 path down while the mode runs — Bluetooth when entering DAC mode.
- C11.03.14 The USB switch and the microphone — the microphone privacy rule.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:spec-platform` | AP30 project notes: platform, peripherals and power specification (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
