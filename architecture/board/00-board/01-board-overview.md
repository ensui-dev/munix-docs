# A3.00.01 Board overview

> A3.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is on the AP30 main board, how do the parts connect, and which of them does the kernel drive?
**Answer:** one double-sided board (42.6 × 56.6 mm) carries the RKNanoD-G SoC and the other active parts that matter to
software: the SD NAND, the CS43198 DAC, the RT6863 output stage, the U7 `A80Q` audio switch, the U8 `7227` USB switch, the
ALC5686 USB-audio chip with its microphone, the JieLi AC6956C Bluetooth SoC, the AT85163S RTC, the JD9853 panel (on an FPC), the
backlight LEDs, the ALPS wheel and the 8-key ladder, plus a discrete power section (charger, load-sharing FET, two switchers,
three LDO-class parts, an external ~8 s long-press cut of unknown part) and five unidentified chips. There is no PMIC. Each chip
has its own subdirectory (A3.01-A3.18); this page is the map. Every other chip is reached only through an SoC pin.
**Status:** WORKING (parts from photos and firmware; most inter-chip nets are inferred, see A3.00.03 Nets); the mute position
is OPEN C-2.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030001-1 | One main board, components on both sides; side A (screen / buttons) silk `HT9102_V2.1`, side B (battery) silk `HDS_YXJ_20260420_V2.1`; side B is side A mirrored left-right, jack edge at the bottom on both | [M photo, both sides] | `BOARD:recon` |
| F.030001-2 | Board size 42.55 × 56.55 mm (±0.3 mm); five plated mounting holes H1 (6.26, 1.43), H2 (36.88, 2.18), H3 (41.19, 44.80), H4 (2.58, 50.32), H5 (21.61, 38.79) mm | [M photo, rectified and scaled (see F.030001-3)] | `BOARD:recon` |
| F.030001-3 | The photo scale was fitted on four check parts. The ALC5686 check value used (6.0 mm) was wrong: its package is 6.5 × 5 mm (QFN48, 0.4 mm pitch; the chip's own fact, see A3.03.02), so the scale should be refit without it; the other three (RKNanoD 7.0 × 7.1, CS43198 4.85-5.0, USB-C shell 9.0 against the 8.94 mm standard) agree | [M photo; D from the ALC5686 package size (DS Rev 0.10 § 2 features and Fig. 8, [V prelim])] | `BOARD:recon` · `DS:ALC5686-R0.10` |
| F.030001-4 | No PMIC: power is discrete (charger, P-FET + Schottky load sharing, two switching converters, three SOT-23-5 LDO-class parts), as on the Rockchip reference board | [M photo; V EVK schematic power sheet] | `BOARD:recon` · `EVK:rknanod` |
| F.030001-5 | No FM tuner; no daughter boards; display on a 22-pin FPC (`FDT0201B015-V02`); battery soldered on with three wires (BAT+, BAT−, NTC) | [M photo] | `BOARD:recon` |
| F.030001-6 | Side A holds: U1 RKNanoD-G, U2 SD NAND, U2b empty eMMC BGA footprint, U3 RTC, U4 CS43198, U5 ALC5686, U8 `7227`, U9 `4576`, U11 charger candidate, U12-U14, U16, U19, U21, Y1-Y3, Y5, J1 (FPC), SW2-SW9 (tact keys), TP5-TP13, TP15 | [M photo] | `BOARD:recon` |
| F.030001-7 | Side B holds: U6 RT6863, U7 `A80Q`, U10 `mBJ3H`, U15, U17 JieLi, U18 `L2AOU`, U22, Q1 `AFCP`, D3, Y4, J2 USB-C, J3 small jack, J4 large jack, J5 microSD, J6 battery pads, MK1 microphone, ANT1 coax, TP1-TP4, TP14, the wheel SW1 in a board-edge notch (visible from both sides) | [M photo] | `BOARD:recon` |
| F.030001-8 | Date codes on parts 2551 … 2616, panel FPC 2026-07-13 (stamp 2026-10-11), cell 2026-08-17; board design date 20260420 by the silk (the same on every board of this design) | [M photo] | `BOARD:recon` |
| F.030001-9 | Both headphone jacks play the same signal at once; nothing switches between them (the tone played on the 4.4 mm jack alone and on both jacks together) | [M REC:M7b 2026-11-30 run R1] | `REC:M7b` |
| F.030001-10 | MK1 is the ALC5686's mono electret microphone: a host capture of the USB audio device follows taps and voice (+45-50 dB, L = R); the RKNanoD ACODEC MIC inputs show nothing with their amplifiers powered (taps and voice raise nothing, bias 2.5 vs 3.3 V gives the same DC) | [M host capture 2026-12-06 (project notes); M REC:M7d 2026-12-06 run R1] | `NOTES:hardware` · `REC:M7d` |
| F.030001-11 | The AP30 has no regulatory filing of its own; it is only a listed model in the AP80 PRO MAX filings (FCC 2A7ZP-AP80PROMAX, ISED 35096-AP80PROMAX, Giteki 222-260312), whose exhibits show a different board; they tell nothing about this board | [S project notes on the public filings] | `NOTES:hardware` |
| F.030001-12 | The AP30 follows the Rockchip reference board's wiring for battery ADC (ADC0, 200k/200k), key ladder (ADC1, 0 V slot = loader key), microSD detect (GPIO0_B3), i8080 LCD bus, PWM0 backlight, the PLAYON/POWERHOLD/VBUS latch, Bluetooth on UART1A and the 24 MHz crystal; it differs in the panel reset (GPIO2_15 vs RC), DAC, Bluetooth chip, the ~8 s cut and the charger status pin | [V EVK schematic sheet 22; V stock V1.7.8 pin use] | `EVK:rknanod` · `STOCK:V1.7.8` |

## 3. Derivation
**Claim D1 — the board has four supply classes and at least four clock domains.** Assumptions: the supply ranges each chip's
own document gives (the DAC's VL/VA/VD/VCP 1.66-1.94 V in A3.01.02; the SoC core 1.08-1.32 V and the 3.3 V IO class
2.97-3.6 V in A2.06.06; VP, the charger and the backlight from VSYS, see A3.00.05); the crystal inventory of A3.00.07. Then
VSYS, 3.3 V, 1.2 V and 1.8 V must all exist [D]. Five crystals feed the SoC, the DAC, the Realtek chip, the JieLi chip and the
RTC. Breaks if: an IO domain runs at 1.8 V (T.03.004-B), which changes the level analysis of A3.00.08 but not the count.

**Claim D2 — the kernel's electrical reach is the SoC's pins only.** Every other chip is reached through an SoC pin (GPIO,
I2C, I2S, SD, UART, VOP, ADC, PWM) or not at all (the ALC5686 except through the U7 / U8 selects; the charger except its STAT
line). So every board-level constraint is a constraint about a pin, and A3.00.04 (pin table) with A3.00.14 (control surface)
is the complete list of levers [D from F.030001-6 / -7 and the pin table].

Block diagram (electrical view; `?` = inferred, not traced):
```
                 VBUS (USB-C J2) ──┬──► D (SL) ─┐            ┌── U11 charger (SC70562B?) ──► cell 923033 1200 mAh (+protection U20)
                                   │            ├─► VSYS ◄──┤                                  │ BAT+ via Q1 AO3415? P-FET
                                   │            │            └───────────────◄─────────────────┘
                                   │            └─► U13/L1, U14/L2-L3 (switchers?)  U12, U15, U16 (LDOs?)  → 3.3 V, 1.2 V, 1.8 V rails (which part → which rail: [U])
   PLAYON (wheel push) ─┐          │
   POWERHOLD GPIO2_6 ───┼─ diode-OR ─► regulator enable          ~8 s long-press cut (part unknown) ──► cuts power / NPOR?
   VBUS ────────────────┘

   U1 RKNanoD-G ── eMMC host (4-bit SD 2.0) ── U2 TM3F04GUAI SD NAND          (D4-D7 stubs to empty U2b)
        │── SDMMC host ── J5 microSD (detect GPIO0_11)
        │── VOP i8080 8-bit ── J1 FPC ── JD9853 panel; reset GPIO2_15; PWM0 GPIO2_4 ── backlight (4 LEDs)
        │── I2C0A ── U3 AT85163S RTC ── Y5 32.768 kHz
        │── I2C1C + I2S1A ──(U9 translator?)── U4 CS43198 ── Y2 24.576 MHz ; GPIO2_2 supply/reset
        │                                          │ AOUTA/B
        │                     U5 ALC5686 (VBUS) ── HPO L/R ──► U7 A80Q (select GPIO0_12, MUTE GPIO2_1? C-2) ──► U6 RT6863 (EN GPIO1_4) ──► J3 3.5 mm + J4 4.4 mm
        │                          │ USB HSD1                                                                    └─► JieLi analog input (tap point C-2)
        │── USB HSD2 ── U8 7227 (S = GPIO0_14?) ── J2 USB-C D±
        │── UART1A + GPIO2_7 (enable) ── U17 AC6956C ── Y4 24 MHz ── ANT1
        │── SARADC ch0 ── battery divider ; ch1 ── key ladder SW2-SW9
        │── GPIO2_0 / GPIO2_9 ── SW1 ALPS encoder ; GPIO2_5 ── PLAYON (push)
        │── GPIO2_3 ── charger STAT ; GPIO0_13 3.5 mm detect ; GPIO2_8 unknown "detect" ; GPIO2_14 unknown output
        └── Y1 24.000 MHz
```
The measured placement of the Bluetooth tap: the module hears the tone with GPIO2_1 high and GPIO1_4 high (REC:T36 setting 3),
so the tap lies behind what GPIO1_4 switches and before what GPIO2_1 mutes; the exact net is still inferred.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030001-1 | Every chip on this board is its own part with its own A3 subdirectory and its own kernel entry (a driver or a written reason for none); board-level documents never restate chip facts, they link or state a board fact derived from the chip's fact | the rule "keep the chips apart"; one home per fact | 0 · one board-description entry per chip (~10 lines of data) · 0 · 0 | merged chip facts get lost or contradict each other (the same value with 2-4 homes and different marks) | SETTLED (decided by the owner 2027-01-01, one home per fact) |
| R.030001-2 | The board model (pin table, nets, rails, control surface) is one machine-readable description the builder checks; a net drawn from a photo guess stays marked inferred until measured or proven from stock firmware | D2; the board reconstruction's "inferred" net class | 0 · one status field per net / pin role · build-time check only · 0 | a guessed net treated as fact drives a wrong pin | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030001-1 | A second board revision appears (different silk or part set) | the board description carries the silk revision; the builder refuses a mismatch it can detect (e.g. the DAC's ID; the panel's ID is not readable: the JD9853 bus has no read line) | none (no board of another revision known) |
| E.030001-2 | Aluminium shell units vs plastic shell units | ESD entry differs (a metal shell is a large touchable conductor); software identical | none |

## 6. Optimisations
None at this level: board-wide optimisations are priced where they act, in A3.00.10 (IO power: toggling and fighting pins)
and A3.00.14 (control surface: the cheapest safe level per lever), and in the chip subdirectories.

## 7. Corruption modes
None at this level: the board's corruption modes as a circuit are in A3.00.05 (power tree: brown-out, back-feed), A3.00.06
(resets and safe states: undefined lines during reset), A3.00.09 (signal integrity: storage and panel bus errors), A3.00.11
(ESD, connectors and EMC) and A3.00.12 (hot-plug events).

## 8. Protection and security
The board offers no security hardware (no secure element, no OTP, no tamper switch) [M photo; the SoC side in
[A2.28.01 What the chip lacks for security](../../chip/28-absent-security-hardware/01-what-the-chip-lacks.md)]. Physical
access (attacker class K3 and up) reaches: the SWD/JTAG pads shared with power and panel pins, the UART1A line (TX test pad
candidate TP4), the storage clock test pad (TP1, a MaskROM-entry candidate), the I2C test pads TP9-TP11. None of this is
persistent by itself; a write through any of them persists in flash. Threat analysis:
C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins (what the debug pads give an attacker),
C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module (what the UART line gives),
C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence (what the loader and
MaskROM entries give).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Analog route and C-2 | T.03.032-C | U7 between ALC5686/CS43198 and RT6863; mute position settled | another topology | the diagram, A3.00.15, A3.02.02, A3.17.02 |
| USB switch select | T.03.036-C | GPIO0_14 → U8 S | GPIO0_14 elsewhere | A3.00.03 net INF_USB_SEL, A3.18.01 |
| Rail mapping | T.03.035-C | each LDO / switcher mapped to a rail | — | A3.00.05 |
| IO domain voltage | T.03.004-B | every SoC IO domain at 3.3 V | a domain at 1.8 V | D1, A3.00.08 |

## 10. Cross-links
- [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../../chip/00-overview/01-soc-overview.md) — the SoC this board is built around, block by block.
- [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../../chip/06-grf/03-pin-ownership-56-pins.md) — the 56 bonded pins and who owns each.
- A0.00.02 SoC and board at a glance: one line per chip and per block — a one-line description of every chip.
- Chip subdirectories, one per part:
  [A3.01.01 CS43198 DAC: identity and role on the board](../01-cs43198-dac/01-identity-and-role.md) — the DAC, volume and mute in the chip;
  [A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md) — the output stage;
  [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](../03-alc5686-usb-audio/01-identity-and-role.md) — the USB audio chip;
  [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](../04-ac6956c-bluetooth/01-identity.md) — the Bluetooth SoC;
  [A3.05.01 TM3F04GUAI: identity and geometry](../05-tm3f04guai-sd-nand/01-identity-and-geometry.md) — the internal SD NAND;
  [A3.06.01 microSD cards: variety and limits](../06-microsd-cards/01-variety-and-limits.md) — the card slot's cards;
  [A3.07.01 JD9853 panel: identity and glass](../07-jd9853-panel/01-identity-and-glass.md) — the panel;
  [A3.08.01 Backlight driver: identity and limits](../08-backlight-driver/01-identity-and-limits.md) — the backlight;
  [A3.09.01 ALPS wheel: mechanics and states](../09-alps-wheel/01-mechanics-and-states.md) — the wheel;
  [A3.10.01 Key ladder: the circuit](../10-key-ladder/01-circuit.md) — the eight keys on one ADC input;
  [A3.11.01 Power key and the power latch](../11-power-key-and-latch/01-latch-circuit.md) — PLAYON, POWERHOLD, VBUS;
  [A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md) — the charger candidate;
  [A3.13.01 Battery: the cell and its charge curve](../13-battery-and-protection/01-cell-and-percent-curve.md) — the cell;
  [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) — the regulators;
  [A3.15.01 AT85163S RTC: identity and registers](../15-at85163s-rtc/01-identity-and-registers.md) — the RTC;
  [A3.16.01 Headphone detect: the circuit](../16-headphone-detect/01-detect-circuit.md) — plug detection;
  [A3.17.01 Unidentified chips and the GPIO2_14 line](../17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) — the parts not yet named;
  [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the audio switch and its candidate;
  [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the USB data switch.
- R3.00.11 Chip index — every chip with its designator and home.
- [A3.00.02 Parts and identification](02-parts-and-identification.md) — how each part was identified and how sure that is.
- [A3.00.03 Nets](03-nets.md) — every net between the parts, with its evidence class.
- [A3.00.04 Pin table (board view)](04-pin-table.md) — every SoC pin with its board function.
- [A3.00.05 Power tree](05-power-tree.md) — the rails, the latch and the cut.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](15-analog-audio-chain.md) — the audio path end to end.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:M7d` | device record M7d "M7d: microphone probe, second try (AU-A15)", run 2026-12-06; munix docs/m7d.md @8e4d7b4 (public) |
