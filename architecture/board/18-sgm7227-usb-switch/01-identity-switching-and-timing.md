# A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)

> A3.18.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is U8, the switch that hands the USB-C data pair to either the SoC or the USB audio chip, and what do its electrical
limits demand from any software that flips it?
**Answer:** U8 is marked `7227`, the marking SG Micro gives the SGM7227 in its 1.8 × 1.4 mm 10-lead package (same-type parts exist; the
maker is not proven). It is a double-pole double-throw analog switch: OE = 0 enables it, S = 0 connects the HSD1 leg, S = 1 the HSD2
leg. It switches in tens of nanoseconds and breaks before it makes in 0.5-8 ns, far too fast for a USB host to see a change of device,
so the SoC's USB controller must disconnect in software before a flip and stay disconnected ≥ 100 ms after flipping back. Its 5-9 Ω
on-resistance leaves the high-speed eye about 4 mV of amplitude margin: the PHY's amplitude trim must never be raised.
**Status:** type WORKING (marking table primary, maker unproven); timings and limits primary for the SGM7227 only.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030305-1 | U8 is marked `7227`, 10-lead leadless (2 top, 3 left, 3 right, 2 bottom), pin-1 dot lower-left, body ≈ 1.8 × 1.4 mm, side A between the crystal Y2 and the SoC | [M photo] | `BOARD:recon` |
| F.030305-2 | SG Micro marks the SGM7227 in UTQFN-1.8×1.4-10L (SGM7227YUWQ10G/TR) exactly `7227`; the MSOP-10 version is marked otherwise; the size fits U8. Same-type parts (WAS7227Q, GS7227, UM7227) exist, so the maker stays unproven | [V DS:SGM7227-B.2 p. 2 package/ordering table; U maker] | `DS:SGM7227-B.2` · `BOARD:recon` |
| F.030305-3 | Function table: OE = 1 → both legs off; OE = 0: S = 0 → HSD1 on, HSD2 off; S = 1 → HSD1 off, HSD2 on. At VCC 3.3 V over −40 to +85 °C: turn-on 20 ns typ (1-35), turn-off 18 ns typ (1-30), break-before-make 4 ns typ (0.5-8), propagation 0.5 ns typ (≤ 5); VIH ≥ 1.6 V, **VIL ≤ 0.3 V**. (Older figures 15 / 20 / 3.5 ns and VIL 0.5 V came from another 7227-type sheet and are superseded for the SGM7227) | [V DS:SGM7227-B.2 p. 4 function table, p. 5 electrical characteristics] | `DS:SGM7227-B.2` |
| F.030305-4 | On-resistance 5 Ω typ, 8 Ω max at 25 °C, 9 Ω max over temperature (VCC 3.0 V, VIS 0-0.4 V, 8 mA); match between channels 0.3 typ / 0.8 Ω max; flatness 1 / 2 Ω; −3 dB bandwidth 500 MHz (CL 5 pF); on-capacitance 11 pF typ (4-15); channel skew 130 ps; off-isolation −51 dB and crosstalk −26 dB at 250 MHz | [V DS:SGM7227-B.2 p. 5] | `DS:SGM7227-B.2` |
| F.030305-5 | Pins (UTQFN-10): 1 D+, 2 D−, 3 GND, 4 HSD1−, 5 HSD1+, 6 HSD2−, 7 HSD2+, 8 OE, 9 VCC, 10 S. Which pads of U8 reach which nets on this board is not traced | [V DS:SGM7227-B.2 p. 3 pin configuration; U board pads] | `DS:SGM7227-B.2` · `BOARD:recon` |
| F.A31801-1 | Supply 1.8-4.3 V (absolute 4.6 V); every analog and digital pin −0.3 V to VCC + 0.3 V absolute; ±50 mA continuous, ±100 mA peak per switch; supply current ≤ 1 µA; +5 µA per control input held at 2.6 V with VCC 3.6 V; ESD 8 kV HBM | [V DS:SGM7227-B.2 p. 2 absolute maximum ratings, p. 5] | `DS:SGM7227-B.2` |
| F.030305-14 | Power-off protection: with VCC = 0 the D± pins leak ≤ 1 µA for 0-3.6 V and the part withstands a VBUS short on D± powered or unpowered. Which rail feeds U8's VCC on this board is unknown; with VCC absent the host sees the legs open (a disconnect) | [V DS:SGM7227-B.2 p. 1, p. 5 IOFF; U board rail] | `DS:SGM7227-B.2` · `BOARD:recon` |
| F.030305-10 | USB high speed drives 17.78 mA into 45 Ω at both ends: 400 mV nominal, 360-440 mV allowed at the transmitter; one unit interval 2.083 ns; an HS edge may be as fast as 500 ps | [V SPEC:USB-2.0 § 7.1.1.3, Table 7-3, Table 7-8] | `SPEC:USB-2.0` |
| F.030305-11 | Stock sets the SoC PHY's HS eye-height trim to its lowest code (000) and enables HS pre-emphasis outside the chirp state | [M stock register values; V TRM:RKNANOD-1.0 USB PHY field names] | `STOCK:V1.7.8` · `TRM:RKNANOD-1.0` |
| F.030305-12 | The player enumerates at high speed through the switch and moved gigabytes without errors | [M REC:M13a 2026-12-21 R1/R2] | `REC:M13a` |
| F.A31801-2 | The SoC's 3.3 V outputs: VOL ≤ 0.4 V, VOH ≥ 2.4 V (no load current stated in the table) | [V prelim DS:RKNANOD-1.8 Table 3-3, pp. 35-36] | `DS:RKNANOD-1.8` |

Board role of U8 (which SoC pin drives S, which leg reaches which chip, what a reset leaves, the USB DAC hand-over) lives in
[A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../03-alc5686-usb-audio/05-usb-switch-7227.md) — GPIO0_14 drives S,
1 = SoC, and every reset gives the lines back to the SoC.

## 3. Derivation
**D1. High-speed amplitude margin through the switch.** The transmitter's current I = 17.78 mA sees 45 Ω at its own end in parallel
with (45 Ω + Ron) towards the receiver: V = I · (45 ‖ (45 + Ron)). Ron 0 → 400 mV; Ron 5 Ω → 17.78 mA × 23.7 Ω = 421 mV; Ron 9 Ω (the
sheet's maximum over temperature) → 17.78 × 24.5 = 436 mV, against the 440 mV limit: **4 mV of margin** at the worst switch
[D from F.030305-4, F.030305-10; conditions: VCC 3.0 V Ron figures, no other series resistance]. A higher amplitude trim could leave the
eye mask. Reflection at the device end: Γ = (54 − 45) / (54 + 45) = 0.09 → 36 mV on a 400 mV edge, below the 100-150 mV squelch level [D].
**D2. Edge rate.** The switch alone: t_r = 0.35 / 500 MHz = 0.70 ns; in series with a 0.5 ns HS edge √(0.5² + 0.7²) = 0.86 ns = 41 % of the
unit interval; stock's pre-emphasis compensates exactly this low-pass, so stock's trim and pre-emphasis values stay [D from F.030305-4,
F.030305-10, F.030305-11; condition: the bandwidth figure is for CL 5 pF, the board's trace capacitance is unknown].
**D3. Why a software disconnect comes first.** S flips in 1-35 ns (F.030305-3). If the SoC's controller still runs when S goes 1 → 0, its
pads float through the open leg: an SE0 longer than 2.5 µs is a bus reset to it and 3 ms of idle J a suspend — interrupts into a class that
believes it still has a host [V SPEC:USB-2.0 § 7.1.7.5-7.1.7.6; D]. The host side heals itself (the HS disconnect envelope within one
microframe, then a new full-speed device after its 100 ms debounce). On the way back (0 → 1) with the SoC's pull-up already on, a
full-speed host never sees SE0 (the audio chip's pull-up is replaced within the break-before-make plus turn-on time, < 45 ns), keeps
addressing "the audio chip" and errors for seconds; hence the SoC is soft-disconnected while S = 1 is set and its pull-up comes on no
earlier than 100 ms later [D].
**D4. Logic levels.** VIH 1.6 V is met with a wide margin by the SoC's VOH ≥ 2.4 V. VIL 0.3 V is **not** met on paper by the SoC's
VOL ≤ 0.4 V (F.A31801-2); with U8's control input drawing ≤ 1 µA the real low level is a few millivolts, so it works in practice, but the
guarantee rests on the light load, not on the two tables [D from F.030305-3, F.A31801-1, F.A31801-2; condition: no other load on the net].
If U8's VCC were below the SoC's 3.3 V output level, a high S would exceed VCC + 0.3 V (absolute maximum) [D; rail U].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030305-3 | Before S = 0: the SoC's USB controller is soft-disconnected, its interrupt masked and the PHY off; after S = 1: the SoC's pull-up comes on no earlier than 100 ms later (the step list is the kernel's: choice of order in C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back) | D3 | 0 · ~40 B [E] · a 100 ms wait per hand-back · 0 | host errors, "device malfunctioned", spurious resets in the device class | WORKING |
| R.030305-4 | The PHY's HS amplitude trim is never raised above stock's; stock's pre-emphasis and bias stay | D1, D2 | 0 · 0 · 0 · 0 | eye-mask failures: errors, fall-back to full speed | SETTLED (forced by F.030305-4, F.030305-10) |
| R.A31801-1 | The net driving S stays a light CMOS load (no added pull resistor that would lift the low level towards 0.3 V) | D4 | 0 · 0 · 0 · 0 | an undefined select level: the host sees either chip | SETTLED (forced by F.030305-3, F.A31801-2) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030305-3 | U8's supply absent (a brown-out of its rail) | the host sees a disconnect; no software signal; D± are protected (power-off protection) | T.03.141-C |
| E.030305-4 | S toggled with the SoC's pull-up still on | a full-speed host sees a change of identity without a disconnect; a high-speed host sees the envelope | T.03.136-E |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.A31801-1 | If OE (pin 8) reaches a GPIO, open both legs while no USB session exists | isolation of both chips from the connector (ESD, a host probing) | 0 · ~20 B [E] · 0 · ≤ 1 µA | low (OE is probably tied to ground) | T.03.141-C | none yet |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030305-1 | a host's view of the device (and a mass-storage session) | the switch flipped under a live SoC session | host errors | soft-disconnect, wait, re-attach | R.030305-3 |

## 8. Protection and security
U8 has no state of its own (no persistence); whoever drives S decides which chip the host sees. Attacker class K3 can drive the select
line (see A3.03.05 § 8) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The part's own protection is electrical: power-off protection and VBUS-short tolerance on D± (F.030305-14).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| OE (pin 8) tied to ground or to a GPIO; which rail feeds VCC (pin 9)? | T.03.141-C | OE to ground; VCC on the 3.3 V system rail | OE on a GPIO (an isolation lever) or VCC switched | E.030305-3, O.A31801-1, D4 |
| Which maker (second source with other timings)? | T.03.141-C (package underside, logo) | SG Micro | another 7227-type part: re-check F.030305-3/-4 against its sheet | F.030305-2 |
| Hand-over state machine in the emulator | T.03.136-E | order, waits, VBUS loss at every step, exit from every step | any violation | R.030305-3 |

## 10. Cross-links
- [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../03-alc5686-usb-audio/05-usb-switch-7227.md) — U8's board role, reset level and the USB DAC hand-over.
- [A3.00.02 Parts and identification](../00-board/02-parts-and-identification.md) — U8's row in the parts list.
- [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../../physics/04-buses-and-signals/06-usb-hs-fs-signalling.md) — the signalling law behind D1-D3.
- [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../../chip/06-grf/05-usb-phy-controls.md) — the SoC-side trim and pre-emphasis fields.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the kernel's step list for the hand-over.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the analog switch on the other side of the USB audio chip.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:SGM7227-B.2` | SG Micro SGM7227 data sheet Rev B.2 (April 2024), sha256 e4ccbe9e…ec591 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `SPEC:USB-2.0` | USB-IF Universal Serial Bus Specification Revision 2.0 (2000-04-27), sha256 d39698a3…1f89f61 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `REC:M13a` | device record M13a "USB mass storage, read-only", run 2026-12-21 (public) |
