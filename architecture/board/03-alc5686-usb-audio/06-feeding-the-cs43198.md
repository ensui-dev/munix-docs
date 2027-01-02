# A3.03.06 Could the ALC5686 feed the CS43198? (48 kHz only, not on this board)

> A3.03.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** could USB DAC mode play through the CS43198 by having the ALC5686 drive it over I2S, and does the board do that?
**Answer:** in principle yes, at 48 kHz only: the ALC5686's I2S is **master only, 48 kHz only**, 16/20/24/32 bit; its I2C is master only
(≤ 2 MHz); its IF1_ADC mux can route USB playback to `I2S_ADCDAT` (pin 26); so its firmware could configure an external DAC itself. No
product doing this with a CS43198 / CS43131 was found, no surface trace leaves pins 25, 26, 28-31 on the board photo, and stock never
powers the CS43198 in the mode. So the board does not do it (working position), and the feared conflicts (two masters on the DAC's I2S
or I2C) do not arise. The rule is the same either way: while GPIO0_14 = 0 the RKNanoD's I2S1 stays stopped and its I2C1 idle.
**Status:** WORKING (data-sheet facts primary but preliminary; the board reading from a photo at medium confidence: traces could leave
under the chip, T.03.139-C); the CS43198's sound in DAC mode by another route waits on an open decision.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030306-1 | The ALC5686's I2S is master only, 48 kHz only, 16/20/24/32 bit; its I2C is master only, up to 2 MHz (SCL pin 30, SDA pin 31, open drain) | [V prelim DS:ALC5686-R0.10 § 3 (p. 3), Table 1 (p. 11)] | `DS:ALC5686-R0.10` |
| F.030306-2 | USB playback data can be routed to the I2S output: the IF1_ADC mux has UAC1_DAC as an input and feeds `I2S_ADCDAT` (pin 26). Realtek names the data pins after its own converters: `I2S_DACDAT` (pin 25) is an input, `I2S_ADCDAT` (pin 26) an output | [V prelim DS:ALC5686-R0.10 § 4.4 Fig. 4 (p. 9), Table 1 (p. 11)] | `DS:ALC5686-R0.10` |
| F.030306-3 | No product was found that drives a CS43198 or CS43131 from an ALC5686; dongles use its own output; for the relative ALC4050 one builder reports that the I2S port ships switched off and could not be enabled | [U searches; S builder's report 2021, relative part] | `NOTES:research` |
| F.030306-4 | No surface trace leaves pins 25, 26, 28-31 (the right edge) on the board photo; they could leave under the chip | [M photo reading, medium confidence] | `BOARD:recon` |
| F.030306-5 | Stock never powers the CS43198 for this mode (GPIO2_2 is left at boot's 0) | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030306-6 | The board nets once noted, as a guess, that the I2S1 nets "may pass through U8 (USB-DAC hand-over)"; that guess is superseded by U8's identification as a USB 2.0 data switch (A3.18.01) | [S board notes; D] | `BOARD:recon` |

## 3. Derivation
**D1. Why the two-master conflict would be dangerous if it existed.** If the ALC5686 drove SCLK / LRCK / SDIN into the CS43198 while the
RKNanoD also drove I2S1 (push-pull), two outputs would fight on one net (mA-scale contention, both dies heating) and the DAC would see
garbage; if both drove the DAC's I2C, writes would collide [D]. With the inferred route (no I2S / I2C wiring from U5 to U4) none of this
arises; keeping the RKNanoD's side idle costs nothing and is right in both cases [D]. Condition: F.030306-4's photo reading
(T.03.139-C).

**D2. What a 48 kHz-only route would mean.** Host streams at 44.1 kHz would need resampling inside the ALC5686; local DAC settings
(filter, volume) could then apply. It would match reviewers' "24/48" limit (A3.03.03 F.030303-2), but the four pieces of evidence for the
ALC5686's own output (A3.03.01 D1) argue against the route [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030306-1 | While GPIO0_14 = 0 the RKNanoD's I2S1 is stopped (its pins GPIO, driven low) and I2C1 idle, and the CS43198 is powered down, so that no second master meets the ALC5686 on either bus if a hidden route exists (the entry sequence: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back) | D1 | 0 · ≈ 16 B [E] in the entry sequence · a few register writes per entry · saves the DAC's and I2S's current | contention on I2S / I2C if a route exists | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030306-1 | A board revision wires U5's I2S to U4 | a mode where the CS43198 is powered and the RKNanoD stays off its buses would be needed | T.03.139-C |

## 6. Optimisations
None: the route is not present; the path to the CS43198's sound in DAC mode is the RKNanoD's own USB audio class (an open decision).

## 7. Corruption modes
None: nothing is stored on either side of this route.

## 8. Protection and security
If a route existed, a compromised ALC5686 firmware could configure the CS43198 over its own I2C (including the level registers) from the
computer's side; on the inferred board it cannot [D]. T.03.139-C confirms. No persistence either way (the DAC keeps nothing across power).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Do U5 pins 25, 26, 28-31 or GPIO8-11 reach U4 or the DAC's I2C? | T.03.139-C | no continuity to U4 pins 1, 39, 34, 38, 2 | continuity → the route exists | R.030306-1, D2 |
| Sound in DAC mode with the CS43198 off | T.03.130-D | the tone is audible while the DAC NAKs | the tone needs GPIO2_2 = 1 | the route question from the signal side |

## 10. Cross-links
- [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](01-identity-and-role.md) — the four pieces of evidence that the sound is the ALC5686's own.
- [A3.03.03 ALC5686: formats, rates, volume, HID buttons and the microphone](03-formats-volume-buttons-mic.md) — the reviewers' 24/48 limit and the chip's declared formats.
- [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../01-cs43198-dac/02-interfaces.md) — the DAC pins a hidden route would reach.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — U8 is a USB data switch, not an I2S path.
- [A3.00.03 Nets](../00-board/03-nets.md) — the inferred I2S1 and USB nets.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the entry sequence that stops I2S1 and powers the DAC down.
- C9.02.07 A USB audio class on the RKNanoD itself: FIFO layout, endpoint budget, the ≤ 250 µs deadline — the RKNanoD's own USB audio class.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
