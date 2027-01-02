# A3.01.01 CS43198 DAC: identity and role on the board

> A3.01.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which chip converts the player's audio, how sure are we of it, and what is its job on this board?
**Answer:** a Cirrus Logic CS43198 (silicon revision A1) is U4: an I2C-controlled stereo delta-sigma DAC with 32-bit resolution and a
built-in Class H output stage sized for loads of 600 Ω or more. On the AP30 it is an I2S **slave** clocked by its own 24.576 MHz crystal
(Y2, direct XTAL mode). It feeds the RT6863 ([A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md)) through the analog path of
[A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md), never the headphones directly, and it is also the source the Bluetooth
module hears. It carries no firmware: its whole state is registers, lost when GPIO2_2 goes low. In USB DAC mode it is out of the path.
**Status:** identity SETTLED (marking and I2C ID read on the device). Which line mutes its output downstream is OPEN C-2.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030101-1 | U4 is marked `TWN / CIRRUS / CS43198 / XE2614`, QFN-40 5 × 5 mm, 0.4 mm pitch, 3.5 mm exposed pad (ground, GNDA for split grounds); pin 1 top-left | [V DS1156F2 § 10 p. 134 (package), § 8.4 p. 121 (thermal pad); M board photo (marking)] | `DS:CS43198` · `BOARD:recon` |
| F.030101-2 | On the device the chip answers with ID 43 19 80, revision A1, sub-revision 06, at 7-bit address 0x33 (8-bit 0x66) on I2C1 route C | [M REC:M7a 2026-11-30 runs R2/R3; REC:M7b 2026-11-30 (rev A1)] | `REC:M7a` · `REC:M7b` · `NOTES:spec-audio` |
| F.030101-3 | Address 0x33 means the ADR pin is tied to VL through 0 Ω, giving the last two address bits 11; the address is latched at power-on reset or at RESET release and the chip ignores I2C until t_PUD later | [V DS1156F2 § 4.12, Table 4-12 p. 51-52] | `DS:CS43198` |
| F.030101-4 | Datasheet revision used throughout: DS1156F2 (Dec 2022); revisions F1 → F2 changed one mask reset value and the temperature data only | [V DS1156F2 title page (revision); S for the F1 → F2 change list (the revision table is not in the text copy)] | `DS:CS43198` · `NOTES:research` |
| F.030101-5 | Output: one stereo pair AOUTA/AOUTB (pseudo-differential against REFA/REFB) for loads ≥ 600 Ω and ≤ 1 nF; the chip "requires an external opamp filter stage for driving headphone loads". An amplifier is therefore required on this board | [V DS1156F2 Table 3-4 p. 14 (RL, CL); § 5.4 p. 56 (quote)] | `DS:CS43198` |
| F.030101-6 | Dynamic range (PCM 24/32-bit, A-weighted) 130 dB typ / 124 dB min; THD+N at 0 dBFS −115 dB typ / −109 dB max; idle channel noise 0.55 µV typ; all at TA = +25 °C, VA = VCP = VL = VD = 1.8 V, VP = 3.6 V, 44.1 kHz, OUT_FS = 11, 10 kΩ / 200 pF or 600 Ω load | [V DS1156F2 Table 3-4 p. 13-14 (test conditions in its header)] | `DS:CS43198` |
| F.030101-7 | Full scale (OUT_FS = 11, HV_EN = 1) 4.90 Vpp typ (4.66-5.14) = 1.73 Vrms; 5.70 Vpp = 2.0 Vrms with `+1dB_EN`; 1.41 Vrms at OUT_FS = 10. Details: [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) | [V DS1156F2 Table 3-4 p. 13; § 4.2 p. 27-28; § 7.5.1 p. 111] | `DS:CS43198` |
| F.A30101-1 | The chip is specified as "32-bit resolution" with a "32-bit oversampled multibit modulator"; only the width of the volume and IIR multipliers is not stated | [V DS1156F2 p. 1-2 (features, description)] | `DS:CS43198` |
| F.030101-8 | The DAC runs in direct XTAL mode from the 24.576 MHz crystal Y2 (register `0x010006` = 0x04 at the end of the stock set-up); the chip's own PLL (`0x03xxxx`) is never used by stock (its set-up routine has no caller) | [V stock V1.7.8 (DAC set-up, step 15); M board photo (Y2)] | `STOCK:V1.7.8` · `BOARD:recon` · `NOTES:spec-audio` |
| F.030101-9 | With GPIO1_0 (the I2S1A MCLK pin) switched to GPIO and driven high during playback, the sound goes on: the DAC does not need the SoC's MCLK | [M REC:T24 2026-12-27] | `REC:T24` · `NOTES:hardware` |
| F.030101-10 | GPIO2_2 switches the DAC's supply or holds its reset (which of the two is not known): low → NAK on I2C; back high → reset values | [M REC:M7a 2026-11-30 runs R2/R3; REC:M5 2026-11-29] | `REC:M7a` · `REC:M5` · `NOTES:hardware` |
| F.030101-11 | The chip holds no firmware and no non-volatile state: all its registers are rewritten at each power-up, so software can check and repair its whole state | [V DS1156F2 § 4.1.6 p. 26 (registers reset at POR / RESET); D from F.030101-10] | `DS:CS43198` |
| F.030101-12 | Stock also carries a complete ALC5633 codec driver that nothing calls, and a 73-entry CS43198 register table with no caller in V1.7.8 | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030101-13 | In USB DAC mode the sound comes from the ALC5686's own DAC; stock leaves the CS43198 unpowered in that mode (GPIO2_2 untouched from boot's 0) | [S inferred with high confidence, not measured] | `NOTES:research` |
| F.030101-14 | The Bluetooth module hears the analog output behind the amplifier enable (volume-step clicks reach it too), so the CS43198 is also the Bluetooth source | [M REC:T36 2026-12-31 first build, settings 1-3] | `REC:T36` |
| F.030101-15 | The SoC's internal audio codec has a stereo DAC and a headphone amplifier; the AP30 leaves it unused and uses the CS43198 | [V TRM V1.0 ch. 1 feature list p. 15 (codec); S board use from the notes] | `TRM:RKNANOD-1.0` · `NOTES:hardware` |

The board-level consequences of GPIO1_4 on the Bluetooth path (no mute there) live in [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md).

## 3. Derivation
**D1. The DAC's effective resolution is ~21 bits, so the 24-bit slot carries no audible loss.** Assumptions: DR 130 dB typ, 124 dB min
at 25 °C and 1.8 V rails [V F.030101-6]; the internal datapath is 32-bit [V F.A30101-1]. Resolution = (DR − 1.76) / 6.02 = 21.3 bits
typ, 20.3 bits min [D]. One 24-bit LSB at the output = 4.90 Vpp / 2²⁴ = 0.29 µV; its quantisation noise, LSB / √12 = 0.084 µV RMS,
lies 16.3 dB under the idle noise 0.55 µV (20·log10(0.55 / 0.084)) [D]. The earlier open question on the datapath width is answered by the data sheet; what stays open is only whether the
volume multiplier keeps the low bits at deep attenuation (Q row 1, T.03.116-B). Use: C7.10.02 Output truncation, dither and where gain belongs.

**D2. Why an amplifier stage exists at all.** The DAC drives ≥ 600 Ω and ≤ 1 nF [V F.030101-5]. A 32 Ω headphone at 1.73 Vrms would
draw 54 mA RMS (77 mA peak), far outside the rated load and close to the 120-160 mA output current limiter [V DS1156F2 Table 3-16
p. 21]. So the board needs the RT6863 (or another stage) between them [D]. Holds always: it is the data sheet's own rule.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030101-1 | Software must treat the CS43198 as a register-only chip with no memory across a supply cut: every power-up runs the full set-up of [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md); no setting may be assumed to survive GPIO2_2 low, a VD dip below the POR threshold or an ESD upset | F.030101-10, F.030101-11 | 0 RAM beyond the driver state (≈ 16 B [E]) · 0 extra code (the set-up exists anyway) · ≈ 32 writes + ≈ 10 reads ≈ 7 ms of I2C at 165 µs a write / 205 µs a read [M REC:T22 2027-01-01 page 9], plus the crystal start, per power-up · 0 | stale assumptions after a reset: wrong rate, −60 dB or full volume, a powered-down output | SETTLED (forced by F.030101-10, F.030101-11) |
| R.030101-2 | Exactly one driver addresses I2C1 route C address 0x33, and no other function uses those pins while the DAC is in use (UART0A and JTAG1 share them) | F.030101-2; [A2.15.04 I2C devices per bus and route](../../chip/15-i2c/04-devices-per-bus.md) | 0 · 0 · 0 · 0 | pin fight, lost writes to the safety registers | SETTLED (forced by F.030101-2) |
| R.030101-3 | While the ALC5686 is the analog source (USB DAC mode) the CS43198 serves nothing and may stay unpowered; when it is switched off, R.030101-1 applies on the way back. When to switch it off while idle is a choice (choice: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier) | F.030101-13 | 0 · 0 · one full set-up (≈ 7 ms I2C + crystal start) per restart · saves 8-15 mA while off ([A3.01.11 CS43198: energy per state](11-energy.md)) | 8-15 mA wasted | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030101-1 | A board revision carries a CS43131 or another CS431xx (same register map family) | the identify step reads the ID (43 19 8x) and refuses to start audio on another ID | none (code review) |
| E.030101-2 | First I2C access after GPIO2_2 high times out once | controller reset, retry after t_PUD; count it | T.03.117-W |

## 6. Optimisations
None: identity and role give no lever; the levers live in [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) to [A3.01.11 CS43198: energy per state](11-energy.md).

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030101-1 | the DAC's register state | VD dip below the POR threshold (0.95 V), ESD, a stray I2C write | read-back at level changes, before an unmute and in silence ([A3.01.10 CS43198: faults, and scrubbing by read-back](10-faults-and-scrubbing.md)) | full set-up, muted, at the volume floor | one owner of the bus (R.030101-2) |

## 8. Protection and security
Who can reach the DAC: only code that drives I2C1 (K3 native code, or any bug in core-A kernel code; C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix).
A K1 file author or a K2 confined app cannot, unless they escape. The DAC holds no secret and no firmware, so nothing persists in the chip
across a power cycle; the harm is acoustic (level), handled in [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) and
C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back. Residual: K3 can set any level (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); only the amplifier's own limit
([A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md)) bounds it. Detection (not prevention): read-back at level changes,
before an unmute and in silence; never periodically while music plays (C-16 SETTLED).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Does the volume multiplier keep the low bits at deep attenuation (the datapath itself is 32-bit, F.A30101-1)? | T.03.116-B | −100 dBFS tone at 0 dB and −40 dB volume: noise floor unchanged in absolute µV | floor rises with attenuation | D1; where gain lives (C7.10.02 Output truncation, dither and where gain belongs) |
| Does the first I2C access after power-up time out reproducibly? | T.03.117-W | one timeout at most, then clean | repeated timeouts | E.030101-2 retry policy |
| Does GPIO2_2 switch the supply or hold RESET (F.030101-10)? | T.03.002-C (in [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md)) | a regulator enable | a RESET line | the power-up order of A3.01.04 |

## 10. Cross-links
- [A3.00.01 Board overview](../00-board/01-board-overview.md) — where U4 and Y2 sit on the board.
- [A3.00.02 Parts and identification](../00-board/02-parts-and-identification.md) — the parts list and how each marking was read.
- [A1.06.02 Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](../../physics/06-analog-and-audio-physics/02-delta-sigma-dacs.md) — the physics of the converter type.
- C7.00.01 Chips in the sound path, kept apart — the audio chain as the kernel sees it.
- C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences — the driver interface.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — the route behind the DAC.
- [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) — pins, supplies and their limits; the rest of the chip up to [A3.01.11 CS43198: energy per state](11-energy.md).
- [A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md) — the stage the DAC feeds.
- [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](../03-alc5686-usb-audio/01-identity-and-role.md) — the other analog source.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) — the module that hears the DAC's output.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
