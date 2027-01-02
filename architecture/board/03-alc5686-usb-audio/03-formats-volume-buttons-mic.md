# A3.03.03 ALC5686: formats, rates, volume, HID buttons and the microphone

> A3.03.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what can the ALC5686 play and record, how is its volume set, and can the player's wheel control it?
**Answer:** the chip supports USB full and high speed, UAC 1.0, 2.0 and 3.0, PCM 8-384 kHz up to 32 bit; **its firmware's descriptors
decide what the board's chip declares**, and its rate list was never saved (reviews report 24/48 as the maximum, not a hardware limit).
No DSD. Volume: digital volume plus 0 to −23.25 dB output gain in 1.5 dB steps, soft volume and zero-cross; set from the host only.
**The wheel cannot work in DAC mode** with what is known: the RKNanoD has no control channel to it. It enumerates HID (headset buttons)
and a mono microphone (MK1 on pin 4 or 5, boost 0-52 dB). Its full scale (0.94 Vrms) is about 6.6 dB below the CS43198's 2.0 Vrms, so
DAC mode is quieter at the same amplifier gain.
**Status:** the data-sheet facts SETTLED (forced by F.030303-1, F.030303-6); the declared descriptors unknown until T.03.131-D; the
wheel question WORKING (no control path), a USB audio class of the RKNanoD's own waits on an open decision.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030303-1 | USB full and high speed; UAC 1.0, UAC 2.0 and UAC 3.0 (the sheet writes "ADC3.0") with LPM/L1; PCM 8-384 kHz, up to 32-bit data; a crystal is optional ("non-crystal design"). This is the chip's ability; each product's firmware decides what is declared | [V prelim DS:ALC5686-R0.10 § 3 (p. 3, p. 5)] | `DS:ALC5686-R0.10` |
| F.030303-2 | Reviews report 24-bit / 48 kHz as the maximum in this mode: not explained by the hardware unless the I2S route were used (it is not, [A3.03.06 Could the ALC5686 feed the CS43198? (48 kHz only, not on this board)](06-feeding-the-cs43198.md)); descriptors or the reviewer's host setting | [S reviews; D] | `NOTES:research` |
| F.030303-3 | DSD is not mentioned in the data sheet; a user reports that an ALC5686 dongle does not play DSD or 352 kHz | [V prelim DS:ALC5686-R0.10, absence; S forum excerpt] | `DS:ALC5686-R0.10` · `NOTES:research` |
| F.030303-4 | The board's chip enumerates at high speed with two microphone terminals, one headphone terminal, HID and bcdDevice 0.02; its rate list was never saved | [M device enumeration 2026-11-18] | `NOTES:hardware` · `NOTES:research` |
| F.030303-5 | `0bda:4a35` appears in a Windows Realtek driver listing; no entry in Linux `sound/usb/quirks.c`, `mixer_maps.c`, `quirks-table.h`, `implicit.c`, `format.c` or `drivers/usb/core/quirks.c` (master, read 2026-12-31); no public lsusb dump was found | [S research reading; U dump] | `NOTES:research` |
| F.030303-6 | Digital volume plus an output gain of 0 to −23.25 dB in −1.5 dB steps ahead of the headphone amplifier; zero detection and soft volume for pop suppression | [V prelim DS:ALC5686-R0.10 § 4.3 Fig. 3 (p. 8), § 3 (p. 5)] | `DS:ALC5686-R0.10` |
| F.030303-7 | Reviewers: in DAC mode the volume comes from the host only and the wheel is dead | [S reviews] | `NOTES:research` |
| F.030303-8 | The RKNanoD's stock image has no control channel to it; its I2C is master-only (SCL pin 30, SDA pin 31, open drain); its GPIO8-11 pins share UART and I2S functions whose use depends on its firmware | [V stock V1.7.8, absence; V prelim DS:ALC5686-R0.10 Table 1 (p. 11)] | `STOCK:V1.7.8` · `DS:ALC5686-R0.10` |
| F.030303-9 | The HID part belongs to headset-button handling (in-line command detection, programmable thresholds, "Google 4 buttons"); which usages the board's chip declares is unknown | [V prelim DS:ALC5686-R0.10 § 3 (pp. 4-5); U usages] | `DS:ALC5686-R0.10` |
| F.030303-10 | Microphone: one analog input to one ADC, boost 0/13/20/30/35/40/44/50/52 dB, inputs IN1P_SLEEVE (pin 4) and IN1P_RING2 (pin 5), biases MICBIAS1 (47) and MICBIAS2 (45) at 2.7 / 2.4 / 2.25 / 1.8 V, 3 mA; mic-to-ADC SNR 99 dBA at 0 dB boost, > 66 dBA at 50 dB; maximum input 550 (printed "Vrms", plainly mVrms). Two identical capture channels fit a single mono capsule | [V prelim DS:ALC5686-R0.10 § 3 (p. 4), Table 2 (p. 12), Table 8 (p. 19); D unit reading; M two terminals F.030303-4] | `DS:ALC5686-R0.10` · `NOTES:research` |
| F.030303-11 | MK1 is the ALC5686's mono electret microphone: the capture device "AP30" follows taps and voice at the capsule (+45-50 dB) | [M capture on a computer 2026-12-06; M REC:M7d 2026-12-06 run R1] | `BOARD:recon` · `REC:M7d` |
| F.030303-12 | The ALC5686's full-scale output is 0.94 Vrms (into 32 Ω or 10 kΩ); the CS43198's is 2.0 Vrms with its +1 dB setting or 1.73 Vrms without (its home: F.030101-7 in A3.01.01) | [V prelim DS:ALC5686-R0.10 Table 8 (p. 18); D comparison with F.030101-7] | `DS:ALC5686-R0.10` · `DS:CS43198` |

## 3. Derivation
**D1. Level difference.** 20·log10(2.0 / 0.94) = 6.6 dB; against 1.73 Vrms, 20·log10(1.73 / 0.94) = 5.3 dB [D from F.030303-12]. So USB DAC
mode is ~6.6 dB (or 5.3 dB) quieter at full scale [D]. Assumptions: equal gain through U7 for both inputs and the same amplifier gain
(no gain pin, A3.02.01), typical data-sheet swings. It breaks if U7 or the amplifier path has a different gain per input (T.03.134-B).

**D2. Why the wheel cannot act.** To change the level the RKNanoD would need to reach the ALC5686 (I2C master-only, no known UART:
F.030303-8) or the host (the RKNanoD is off the bus while GPIO0_14 = 0: A3.03.05) [D]. The only lever left is the analog path after the
ALC5686, and the amplifier's gain has no pin ([A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md)).
So no wheel volume without a USB audio class on the RKNanoD itself (the alternative) [D]. Condition: the inferred board (no I2C or GPIO wiring from U5 to the SoC; T.03.139-C).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030303-1 | In DAC mode no RKNanoD-side action changes the level the ALC5686 outputs: the wheel has nothing to act on (what the product says about it: D1.00.04 USB DAC hearing policy: the computer sets the level, the player keeps the first sound and the new ear; what the keys do: C9.04.04 Keys and wheel in USB DAC mode: no level lever, so the amplifier waits for a key) | D2 | 0 · 0 · 0 · 0 | a wheel that seems broken | WORKING |
| R.030303-2 | Any statement of DAC-mode rates must come from the chip's declared descriptors (T.03.131-D), never from the data sheet's 8-384 kHz ability | F.030303-1, F.030303-4 | 0 · 0 · 0 · 0 | wrong product statements | WORKING |
| R.030303-3 | The microphone is reachable only by the computer, and only while GPIO0_14 = 0 (USB DAC mode); guarding that switch is the privacy boundary ([A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md); the policy: C11.03.14 The USB switch and the microphone) | F.030303-11 | 0 · 0 · 0 · 0 | a room microphone on the owner's computer without the owner knowing (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030303-1 | The host plays DSD or more than 48 kHz | the chip's firmware decides; nothing for the RKNanoD's side | T.03.131-D |
| E.030303-2 | Host volume at maximum | the ALC5686's full scale (0.94 Vrms) through the amplifier: quieter than local playback (D1) | T.03.134-B |

## 6. Optimisations
None: the chip's behaviour is its firmware's; the RKNanoD has no lever on it (D2).

## 7. Corruption modes
None on our side: nothing of ours is stored in or by the chip.

## 8. Protection and security
The ALC5686 enumerates HID on its own firmware (headset buttons); that interface is outside MUNIX. The microphone can be made to appear on
the owner's computer by any code that switches GPIO0_14 (attacker class K3) without the owner entering DAC mode (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the defence is in
[A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md) and C11.03.14 The USB switch and the microphone. Persistence: none; the exposure ends
when GPIO0_14 returns to 1 or at any reset.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Declared rates, HID usages, feature unit | T.03.131-D | save `lsusb -v -d 0bda:4a35` and `/proc/asound/card*/stream0` (serial removed; no flash write): 48 kHz / 24 bit highest | a higher rate → the limit is the host's | R.030303-2, F.030303-9 |
| DAC-mode level against local playback | T.03.134-B | host full-scale 1 kHz, AC voltmeter at the jack: ≈ 6.6 dB below stock high-gain local full scale | equal level → different gain per input | D1 |
| Does any U5 pin reach the SoC or the DAC's I2C? | T.03.139-C | no continuity | continuity → a control path may exist | D2 |

## 10. Cross-links
- [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](01-identity-and-role.md) — what the chip is and where its sound goes.
- [A3.03.06 Could the ALC5686 feed the CS43198? (48 kHz only, not on this board)](06-feeding-the-cs43198.md) — why the 48 kHz-only I2S route is not used on this board.
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](05-usb-switch-7227.md) — the switch that exposes the chip and its microphone to the computer.
- [A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md) — the amplifier after U7, with no gain pin.
- [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../01-cs43198-dac/02-interfaces.md) — the main DAC's interfaces, for the level comparison.
- C9.04.04 Keys and wheel in USB DAC mode: no level lever, so the amplifier waits for a key — what the player's keys and wheel do in DAC mode.
- C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline — the RKNanoD's own USB audio class as the alternative.
- C11.03.14 The USB switch and the microphone — the privacy rule for the microphone.
- D1.00.04 USB DAC hearing policy: the computer sets the level, the player keeps the first sound and the new ear — the product's text and hearing rules in DAC mode.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `REC:M7d` | device record M7d "M7d: microphone probe, second try (AU-A15)", run 2026-12-06; munix docs/m7d.md @8e4d7b4 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
