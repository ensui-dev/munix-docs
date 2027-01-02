# A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)

> A3.03.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the second audio chip, and where does the sound come from in USB DAC mode?
**Answer:** U5 is a Realtek **ALC5686** USB audio codec (`0bda:4a35`, Product "AP30") with its own MCU, 56 KB ROM and 256 KB embedded
flash, its own 24.000 MHz crystal, a full stereo DAC with a class-G headphone output (0.94 Vrms full scale) and one analog microphone ADC
(the side-B electret capsule MK1). Its only datasheet is a preliminary Rev 0.10. In USB DAC mode the computer talks to it directly
through the USB switch U8; **the sound comes from its own DAC**, through the audio switch U7 and the RT6863 to the jacks, with the
CS43198 unpowered and out of the path. The RKNanoD has no control channel to it and sees only VBUS.
**Status:** identity SETTLED (forced by F.030301-1, F.030301-4); the audio route WORKING (inferred from four pieces of evidence, not
measured: T.03.130-D); a USB audio class on the RKNanoD itself is an open decision.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030301-1 | U5 is marked `ALC5686 / KCEQ8G1 / GL03`, QFN-48, with its own 24.000 MHz crystal Y3 beside it | [M photo] | `BOARD:recon` · `NOTES:hardware` |
| F.030301-2 | Package per datasheet: QFN48 6.5 × 5 mm, pitch 0.4 mm, 14 + 10 + 14 + 10 leads (the board notes say 6 × 6 mm: a correction for their owner, listed in A3.03.07) | [V prelim DS:ALC5686-R0.10 § 3 (p. 5), Fig. 5 (p. 10), Fig. 8 (p. 21); M lead count on a board photo agrees] | `DS:ALC5686-R0.10` · `BOARD:recon` |
| F.030301-3 | The Realtek ALC5686-CG/-CGT datasheet Rev 0.10 (25 Feb 2019, "Preliminary version release", 26 PDF pages of which 21 numbered content pages) holds block diagrams, pinout and electrical tables; **no register map, firmware description, start-up time or suspend current** | [V prelim DS:ALC5686-R0.10 revision history (p. ii), contents] | `DS:ALC5686-R0.10` |
| F.030301-4 | It enumerates as `0bda:4a35`, high speed, bcdDevice 0.02, Manufacturer "Realtek", Product "AP30", a serial string; interfaces: audio (interface 2 has a descriptor quirk "no altsetting 3/6"), HID (interface 3, HID 1.11), two microphone terminals, one headphone terminal | [M device enumeration 2026-11-18 (kernel log, lsusb)] | `NOTES:hardware` · `NOTES:research` |
| F.030301-5 | No Realtek string and no `0bda:4a35` anywhere in the RKNanoD's stock image: the chip runs its own firmware | [V stock V1.7.8, absence] | `STOCK:V1.7.8` · `NOTES:hardware` |
| F.030301-6 | It holds an MCU with 56 KB ROM, 2 KB cache and 4 KB SRAM, and 256 KB embedded flash; an external flash is supported through FLASH_CS (pin 27, pulled high 100 kΩ to VDD_IO); the board has no separate flash beside it | [V prelim DS:ALC5686-R0.10 § 3 (p. 3), Fig. 1 (p. 6), Table 1 (p. 11); M photo] | `DS:ALC5686-R0.10` · `BOARD:recon` |
| F.030301-7 | It has a complete stereo DAC and a class-G headphone output on pins 14 HPO_L and 15 HPO_R: full-swing output 0.94 Vrms typ. at 0 dBFS into 32 Ω and into 10 kΩ (0.9 Vrms into 16 Ω); SNR 124 dBA, DNR 113 dBA, THD+N −94 to −95 dB (the feature list rounds the swing to "FSOV = 1 Vrms") | [V prelim DS:ALC5686-R0.10 § 3 (p. 4), Table 2 (p. 12), Table 8 (p. 18)] | `DS:ALC5686-R0.10` |
| F.030301-8 | Pins 14 and 15 are routed away on the board: counting from pin 11 at the left of the lower edge, the 4th and 5th leads are two traces running ~7 mm to two vias near (4.5, 41.2) and (4.7, 42.2), suspected to be at U7; the far end is unproven | [M photo reading; V prelim DS:ALC5686-R0.10 Fig. 5 (p. 10) for the pin order] | `BOARD:recon` · `DS:ALC5686-R0.10` |
| F.030301-9 | Stock never powers the CS43198 for this mode: its USB-DAC entry and service paths do not touch GPIO2_2, and boot sets it 0; with GPIO2_2 low the DAC does not answer on I2C. After playback, stock's music teardown powers the DAC down only under two state flags | [V stock V1.7.8; M REC:M7a 2026-11-30] | `STOCK:V1.7.8` · `REC:M7a` |
| F.030301-10 | GPIO0_12 = 1 takes the CS43198 off the jacks while the DAC keeps answering: an analog source select (the select itself is U7's, A3.17.02) | [M REC:M7b 2026-11-30] | `REC:M7b` · `NOTES:research` |
| F.030301-11 | One reviewer writes that in this mode audio "goes through its CS43198 chip", without a measurement | [S review] | `NOTES:research` |
| F.030301-12 | MK1 (round brass-top capsule, ~3.2 mm) is the ALC5686's mono electret microphone: USB DAC mode capture follows taps and voice at the capsule (+45-50 dB), mono; nothing appears on the RKNanoD's MIC balls | [M capture on a computer 2026-12-06; M REC:M7d 2026-12-06 run R1] | `BOARD:recon` · `REC:M7d` |
| F.030301-13 | The SDK's own USB audio class (one stock overlay: UAC1 48 kHz/16 bit → I2S1 → CS43198) is present in the stock image but never selected on the AP30 (its class selector is only ever 0); the Snowsky Echo Mini uses that class as its USB DAC | [V stock V1.7.8; S Echo Mini firmware study] | `STOCK:V1.7.8` · `NOTES:spec-audio` · `NOTES:hardware` |
| F.030301-14 | The ALC5686's firmware can be changed only by a computer in USB DAC mode if Realtek's update path is exposed, or by a person with the case open (K7); the RKNanoD cannot verify or repair it (no control path) (**hardware** (no software can fix it)) | [D from F.030301-6, F.030303-8; U update path] | `DS:ALC5686-R0.10` · `NOTES:research` |

## 3. Derivation
**D1. The sound is the ALC5686's own.** Four independent pieces of evidence: (1) it has a full DAC and headphone output (F.030301-7);
(2) its HPO pins are routed towards U7 (F.030301-8); (3) stock leaves the CS43198 unpowered in the mode (F.030301-9); (4) GPIO0_12 is an
analog source select (F.030301-10). Together they make "ALC5686 → U7 → RT6863 → jacks" the only consistent route [D, high confidence].
Against: one unmeasured review (F.030301-11). Consequences: no two masters on the DAC's I2S or I2C; DAC-mode sound does not sound like
the CS43198; local filter, volume and EQ settings cannot apply. Conditions: the inferred U7 wiring (T.03.032-C) and stock's behaviour
as traced. It breaks if T.03.130-D hears the tone only with GPIO2_2 = 1.

**D2. Why the chip stays outside the kernel's trust.** It runs its own firmware from its own flash (F.030301-5, F.030301-6), has no reset
or enable pin (F.030302-1) and no channel the RKNanoD can talk on (F.030303-8), so no software on the RKNanoD can observe, verify or
restart it; only VBUS removal restarts it [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030301-1 | Software that enters USB DAC mode must treat the analog source as the Realtek: the CS43198 powered down, the RKNanoD's I2S1 stopped and I2C1 idle while GPIO0_14 = 0 (the entry sequence itself: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back) | D1 | 0 · ≈ 24 B [E] in the entry sequence · a few register writes per entry · saves the DAC's 8-15 mA [S] while in the mode | 8-15 mA wasted; if D1 is wrong: silence, no damage | WORKING |
| R.030301-2 | The RKNanoD has no control path to the ALC5686 (its I2C is master-only, no UART is known), so any driver contract for it can cover only the pins around it (GPIO0_12, GPIO0_14, VBUS) and must say why it has no driver (the contract: C1.01.24 USB switch (marking 7227) and USB audio chip (ALC5686): the hand-over of the port) | F.030301-5, D2 | 0 · 0 · 0 · 0 | a driver written against a channel that does not exist | SETTLED (forced by F.030301-5, F.030306-1) |
| R.030301-3 | Nothing the kernel trusts may depend on the ALC5686's behaviour; the computer-side risk (it sits on the computer's USB) can be stated, not defended, from the RKNanoD | D2, F.030301-14 | 0 · 0 · 0 · 0 | a trust assumption on a chip nobody can check (**hardware** (no software can fix it)) | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030301-1 | DAC mode entered after playback (the CS43198 may still be on under stock's two flags) | the entry sequence powers the CS43198 down (R.030301-1) | T.03.137-E |
| E.030301-2 | The user expects the CS43198's sound or the wheel in DAC mode | neither is possible with this chip (no control path, D1); what the product says about it is D1.00.04 USB DAC hearing policy: the computer sets the level, the player keeps the first sound and the new ear; a USB audio class on the RKNanoD itself would be the way | none |

## 6. Optimisations
None: at the identity level there is no lever; the chip's power comes from VBUS, not the battery (A3.03.02), and the RKNanoD-side savings
in DAC mode belong to the power-state documents.

## 7. Corruption modes
None on the RKNanoD's side: the chip's firmware is not ours and the RKNanoD cannot reach it (F.030301-14).

## 8. Protection and security
A compromised ALC5686 (K8 supply chain, or K4 through an exposed update path) sits on the **computer's** USB, not on the SoC; it can reach
the RKNanoD only through the analog line (audio) and VBUS. It can record the room through MK1 toward the computer whenever the switch points
at it: that is why the switch is a privacy boundary ([A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md),
C11.03.14 The USB switch and the microphone). Detection: a
companion program on the computer can notice an unexpected `0bda:4a35` enumeration. Cost on the device: none. Persistence: whatever is in
its flash survives every power cycle and cannot be removed from our side.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Sound from the ALC5686 with the CS43198 unpowered? | T.03.130-D | stock, mode entered after a fresh start without playing, tone from the computer: audible while the DAC NAKs (probe, or an I2C read of 0x33 from a test image in the stock pin state) | the tone needs GPIO2_2 = 1 | D1, R.030301-1 |
| Stock's GPIO2_2 on DAC-mode entry after playback (the two teardown flags) | T.03.137-E | an emulator run of stock logs GPIO2_2 low on entry | high | E.030301-1 |
| Do the HPO vias reach U7? | T.03.032-C | HPO_L/R → U7 inputs | elsewhere | D1 |
| Is there an update path for its firmware from the computer? | none yet (no test planned; a computer-side question) | unknown | — | F.030301-14 |

## 10. Cross-links
- [A3.00.01 Board overview](../00-board/01-board-overview.md) — where U5, Y3 and MK1 sit on the board.
- [A3.00.02 Parts and identification](../00-board/02-parts-and-identification.md) — the parts table with U5's marking and evidence.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — the inferred route from either DAC through U7 to the jacks.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the switch GPIO0_12 drives and its own limits.
- [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](02-pins-reset-power.md) — why nothing on the RKNanoD can start or stop it.
- [A3.03.03 ALC5686: formats, rates, volume, HID buttons and the microphone](03-formats-volume-buttons-mic.md) — what the chip declares and why the wheel cannot act.
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md) — which SoC line hands the USB pair to this chip.
- [A3.03.07 ALC5686 and USB DAC mode: what stays unknown, corrections for owners](07-open-and-corrections.md) — the open items and stale statements in one register.
- [A3.01.01 CS43198 DAC: identity and role on the board](../01-cs43198-dac/01-identity-and-role.md) — the main DAC that this mode leaves unpowered.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the kernel's entry and exit steps for USB DAC mode.
- C1.01.24 USB switch (marking 7227) and USB audio chip (ALC5686): the hand-over of the port — the driver contract and its written reason for no driver.
- C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline — what a USB audio class on the RKNanoD itself would cost.
- C11.02.03 Other chips' firmware and state: JieLi Bluetooth, ALC5686, SD NAND controller, and the register-only chips — the supply-chain view of firmware we cannot check.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:M7d` | device record M7d "M7d: microphone probe, second try (AU-A15)", run 2026-12-06; munix docs/m7d.md @8e4d7b4 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
