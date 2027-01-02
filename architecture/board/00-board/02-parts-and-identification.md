# A3.00.02 Parts and identification

> A3.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which part is each reference designator, how sure is each identification, and which parts still need one?
**Answer:** seven ICs are identified with high confidence by marking plus firmware or measurement (U1, U2, U3, U4, U5, U6, U17),
two are medium-confidence candidates (U8, U11), the power section is mostly unknown by part number, and **five chips are
unidentified and have no kernel interface**: U7 `A80Q` (candidate audio switch, its own page A3.17.02), U9 `4576`, U10 `mBJ3H`,
U14 `DP1 165`, U19 (unmarked, 8 leads). The kernel needs a part number only where it drives the part or relies on its timing;
for the others a written reason suffices. U9 is the most valuable open identification: if it is not a level translator, the
DAC's 1.8 V interface is driven at 3.3 V.
**Status:** WORKING (identification moves with new photos and measurements; this table is the state of 2027-01-01).

## 2. Facts
Identification status words: **identified** = marking + evidence agree; **candidate** = plausible part number, not
confirmed; **unknown**. Designators are the reconstruction's own (there is no reference-designator silk on the board)
[M photo]. The table is the parts index: a chip's own properties live in its subdirectory (last column); a row here states
only what is on the board and how it was recognised.

| F-id | ref | marking | package | status / part | evidence | mark | source key | home (kernel interface) |
|---|---|---|---|---|---|---|---|---|
| F.030002-1 | U1 | `Rockchip / RKNANOD-G / SBBEHP297 2606` | LFBGA121 | identified: RKNanoD-G dual Cortex-M3 | photo + firmware | [M photo; V stock V1.7.8] | `BOARD:recon` · `STOCK:V1.7.8` | [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../../chip/00-overview/01-soc-overview.md) (the whole SoC part) |
| F.030002-2 | U2 | `TM3F4GUAI / 2613B` | LGA-8 (measured 5.2 × 7.6 mm against the sheet's LGA8-6*8, unresolved) | identified family: Titan Micro TM3F04GUAI 4 Gbit SD NAND; pins 1 DAT2, 2 DAT3, 3 CLK, 4 GND, 5 CMD, 6 DAT0, 7 DAT1, 8 VCC | the sheet lists the part (TM3FxxxUXX V1.5, product description table: TM3F04GUAI, 4 Gb, LGA8-6*8); 512 MB fits the 476 MiB dump | [V TM3F DS V1.5 product table; M photo; S marking lookup] | `DS:TM3F-V1.5` · `BOARD:recon` | [A3.05.01 TM3F04GUAI: identity and geometry](../05-tm3f04guai-sd-nand/01-identity-and-geometry.md) |
| F.030002-3 | U2b | (empty) | BGA ~153 footprint | unpopulated alternate eMMC footprint; GPIO0 eMMC D4-D7 route to it as open stubs | photo | [M photo] | `BOARD:recon` | none (no part) |
| F.030002-4 | U3 | `AnalogTek / AT85163S / +2551M` | MSOP-8, mounted rotated 180° (pin 1 next to Y5) | identified: RTC of the PCF85163 / PCF8563 register class, on I2C0A at 0xA2 (7-bit 0x51); no datasheet of the part found, pinout taken from relatives | photo + stock firmware's RTC reads and writes | [M photo; V stock V1.7.8; S rel pinout] | `BOARD:recon` · `STOCK:V1.7.8` · `DS:PCF8563-R11.1(rel)` | [A3.15.01 AT85163S RTC: identity and registers](../15-at85163s-rtc/01-identity-and-registers.md) |
| F.030002-5 | U4 | `TWN / CIRRUS / CS43198 / XE2614` | QFN-40 5 × 5 mm, 0.4 mm pitch, 3.5 mm exposed pad | identified: Cirrus CS43198 DAC, I2C1C 0x66 (7-bit 0x33), rev A1 | photo + firmware + ID read on the device (43 19 80, REV A1, SUBREV 06) | [M photo; V stock V1.7.8; M REC:M7a run R1] | `BOARD:recon` · `STOCK:V1.7.8` · `REC:M7a` | [A3.01.01 CS43198 DAC: identity and role on the board](../01-cs43198-dac/01-identity-and-role.md) |
| F.030002-6 | U5 | `ALC5686 / KCEQ8G1 / GL03` | QFN-48 (the chip's size: A3.03.02) | identified: Realtek ALC5686 USB-audio chip, enumerates as `0bda:4a35` with its own firmware | photo + host enumeration | [M photo; M host enumeration] | `BOARD:recon` · `NOTES:hardware` | [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](../03-alc5686-usb-audio/01-identity-and-role.md) |
| F.030002-7 | U6 | `6863D / 2616C` | DFN-10 | identified: Richtek RT6863, an audio op-amp stage with an enable pin (not a headphone driver with pop suppression; corrected 2027-01-01); what the part can do: A3.02.01 | photo; maker listing; a relative's figures | [M photo; S listing; S rel] | `BOARD:recon` · `COMM:distributor` · `DS:SRT6863(rel)` | [A3.02.01 RT6863: identity, outputs and the level it can deliver](../02-rt6863-amplifier/01-identity-and-outputs.md) |
| F.030002-8 | U7 | `A80Q / QAMc` | QFN-16 | candidate only (audio switch class); marking, package, candidate part and relative's timings are U7's own facts in A3.17.02 | photo; distributor text | [D from F.A31702-1, F.030015-4] | `BOARD:recon` | **none: unidentified** — [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md); its board role in [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](15-analog-audio-chain.md) |
| F.030002-9 | U8 | `7227` | UTQFN 1.8 × 1.4-10L | candidate (medium-high): SG Micro SGM7227 USB 2.0 DPDT switch; the sheet's UTQFN-1.8×1.4-10L marking is exactly `7227` (Rev B.2, package/ordering information p. 2); WAS7227Q / GS7227 are the same type; the switch's own figures in A3.18.01 | ordering table; body size | [V SGM7227 DS Rev B.2 p. 2 ordering table (marking); S maker] | `DS:SGM7227-B.2` · `BOARD:recon` | [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) |
| F.030002-10 | U9 | `4576 / 2610U` | QFN-16 | **unknown**; candidate role: SoC ↔ CS43198 level translator | position between Y2 and U4; derivation in A3.00.08 | [U] | `BOARD:recon` | **none: unidentified** |
| F.030002-11 | U10 | `mBJ3H` | SOT-23-6 | **unknown**: ESD array, USB load switch or CC handling | photo, next to the USB-C connector | [U] | `BOARD:recon` | **none: unidentified** |
| F.030002-12 | U11 | `70562B` (last glyph A / B / 8 unsure) / `B1KUR` | 8 gull-wing (TSOT-23-8 / MSOP class) | candidate (medium): Southchip SC70562B linear Li-ion charger; the sheet lists only a DFN2×2-8 package, so the identity stays open; the candidate's figures in A3.12.01 | marking lookup; location behind J6 | [S lookup; U package mismatch] | `BOARD:recon` · `DS:SC70562x` | [A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md) |
| F.030002-13 | U12 | arc logo / `S2ZQ` | SOT-23-5 | unknown; LDO by package | photo | [U] | `BOARD:recon` | none needed (power part) |
| F.030002-14 | U13 + L1 | `06T2` | SOT-23-6 + moulded inductor | unknown; buck converter by layout | photo | [U] | `BOARD:recon` | none needed |
| F.030002-15 | U14 + L2, L3 | `DP1 / 165` | leadless, 6 pads per long side | **unknown**: DC-DC converter or charger | photo | [U] | `BOARD:recon` | **none: unidentified** |
| F.030002-16 | U15, U16 | `D00HAV` (O / 0 unclear) | SOT-23-5 | unknown; LDOs by package | photo | [U] | `BOARD:recon` | none needed |
| F.030002-17 | U17 | JL logo / `…-56C4` (the production code before the dash not published) | QFN-32 4 × 4 mm | identified (high, no ID read-out): JieLi **AC6956C** with 4 Mbit flash, AC695N family ("BR23"); the QFN32 4 × 4 mm package matches the sheet (AC6956C V1.1, package section) | the JieLi marking guide (the code after the dash); a distributor listing (AC6956C4) | [S marking guide; V AC6956C DS V1.1 package QFN32 4 × 4] | `COMM:kagaimiq` · `DS:AC6956C-V1.1` · `COMM:distributor` | [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](../04-ac6956c-bluetooth/01-identity.md) |
| F.030002-18 | U18 | `L2AOU / 3713` | DFN | unknown (an LDO guess, unconfirmed) | photo | [U] | `BOARD:recon` | none needed as far as known |
| F.030002-19 | U19 | (unmarked) | 8 gull-wing | **unknown**; "I2C device (EEPROM?)" only because of the SCL/SDA/VDD pad silk beside it; the pad-to-pin trace is seen in one photo batch and not in another | photo | [U] | `BOARD:recon` | **none: unidentified** |
| F.030002-20 | U20 | under kapton | protection strip on the cell | unknown: protection IC + dual MOSFET (DW01 + 8205 class by layout), resistors `101`, `201`/`102`, empty footprints | photo | [U; S class] | `BOARD:recon` | none needed ([A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md)) |
| F.030002-21 | U21 | (none) | 2-terminal moulded body | candidate: power inductor at the ALC5686's buck pin | photo | [D from position] | `BOARD:recon` | none |
| F.030002-22 | U22 | (not read) | ≈ 1.2 × 1.2 mm, 6 pads | unknown; populated or empty footprint disputed between photo batches (a grey square suggests fitted) | photo | [U] | `BOARD:recon` | none known |
| F.030002-23 | Q1 | `AFCP 18` | SOT-23 | candidate (medium-high): AO3415 20 V P-MOSFET at BAT+ | the maker's marking scheme | [S] | `BOARD:recon` | none (power path, [A3.00.05 Power tree](05-power-tree.md)) |
| F.030002-24 | D1-D3 | `SL` | SOD-123 | candidate (high on marking): B5819W / 1N5819HW 40 V 1 A Schottky | marking lookup | [S] | `BOARD:recon` | none |
| F.030002-25 | Q2, Q3 | `K2N` | SOT-323 | candidate (medium): MMST3904 NPN | marking lookup; body 1.6 × 1.0 mm | [S] | `BOARD:recon` | none known |
| F.030002-26 | Q4, Q6, Q7 / Q5, Q8 | `4J` / `3T` | SC-70 / SOT-23 class | unknown small transistors | photo | [U] | `BOARD:recon` | none known |
| F.030002-27 | D10-D21 (+ ~8 by U4, area 4) | `88` | SOD-523 | candidate by context only: single-line bidirectional TVS diodes at nearly every external contact; no database hit | photo | [U] | `BOARD:recon` | none ([A3.00.11 ESD, connectors and EMC](11-esd-connectors-emc.md)) |
| F.030002-28 | Y1 / Y2 / Y3 / Y4 / Y5 | `24.000` / `24.576` / `24.000` / `24.000` / `AQQT T53F` | 4-pad ×4, 2-pad | frequencies read from the cans; Y5 = 32.768 kHz by position; Y2's maker unknown | photo | [M photo; D Y5 from position] | `BOARD:recon` | [A3.00.07 Clocks and crystals](07-clocks-and-crystals.md) |
| F.030002-29 | J1 / J2 / J3 / J4 / J5 / J6 | FPC 22-pin / USB-C 16-pin / small jack `Y` / large jack `B` / microSD / battery pads | — | identified; J3 = 3.5 mm and J4 = 4.4 mm by size and by the GPIO0_13 measurement (3.5 mm detect polarity found; the 4.4 mm plug changes nothing on the detect lines) | photo; device records | [M photo; M REC:M5 2026-11-29; M REC:M7a run R3] | `BOARD:recon` · `REC:M5` · `REC:M7a` | [A3.16.01 Headphone detect: the circuit](../16-headphone-detect/01-detect-circuit.md), [A3.06.04 microSD slot and card detect](../06-microsd-cards/04-slot-and-detect.md) |
| F.030002-30 | SW1 / SW2-SW9 / MK1 / ANT1 | ALPS encoder `6M1` frame / 8 tact keys / electret mic / coax + FPC antenna `B_1597-2.4G_A1` | — | identified | photo; host capture of the microphone | [M photo; M host capture 2026-12-06] | `BOARD:recon` · `NOTES:hardware` | [A3.09.01 ALPS wheel: mechanics and states](../09-alps-wheel/01-mechanics-and-states.md), [A3.10.01 Key ladder: the circuit](../10-key-ladder/01-circuit.md), [A3.03.03 ALC5686: formats, rates, volume, HID buttons and the microphone](../03-alc5686-usb-audio/03-formats-volume-buttons-mic.md) |
| F.030002-31 | R1-R3 / R4-R11 | `0` / 0402 | — | 0 Ω jumpers; key-ladder passives (R6 may be a capacitor) | photo | [M photo; U R4-R11 values] | `BOARD:recon` | — |
| F.030002-32 | Panel, backlight driver | FPC `FDT0201B015-V02`; no controller marking visible | — | panel controller JD9853 (the stock init bytes are identical to a JD9853 module's demo code); backlight driver part unknown (on the FPC or the board) | firmware init comparison | [V stock V1.7.8 init bytes; S module demo; U driver] | `STOCK:V1.7.8` · `BOARD:recon` | [A3.07.01 JD9853 panel: identity and glass](../07-jd9853-panel/01-identity-and-glass.md), [A3.08.01 Backlight driver: identity and limits](../08-backlight-driver/01-identity-and-limits.md) |
| F.030002-33 | — | — | — | At munix@8e4d7b4 the board file lists every part with a driver or a reason. Without a driver of their own: the amplifier (the player service switches its pin itself), headphone detect and the RTC ("driver not written"), the Bluetooth chip (test images only), the USB audio chip with the microphone and the USB switch (blocked: USB DAC mode not built; loader mode needs the USB lines on the SoC), the GPIO2_14 line and the five unidentified chips (kind "unknown"). The charger's STAT line is read by the board's base component | board file | [V munix@8e4d7b4:boards/ap30/board.toml, `[[device]]` entries] | `CODE:munix@8e4d7b4` | C1.01.37 Parts without a driver: the reasons, and GPIO2_14 |

## 3. Derivation
**Claim D1 — which identifications the kernel actually needs.** A part needs a confirmed number only if software writes to it or
relies on a datasheet timing. Software writes to U1, U2, U3, U4, U17 and the panel, drives select / enable lines of U6, U7 and
U8, and reads U11's STAT line. U7's timing (the mute-to-on ramp of its relative, ~160 ms: A3.17.02) and U8's switching times
(A3.18.01; Rev B.2 of the candidate gives break-before-make 4 ns typ, 0.5-8 ns) enter sequences, so their identity matters for
timing margins, not for correctness if the sequences wait generously [D]. U9, U10, U14 and U19 are not driven by any known pin:
they need a written reason, not a driver (every chip has a driver or a written reason) [D]. Breaks if: U19 turns out to be an
I2C device on a bus in use (then it needs a driver or at least an address reservation) — test in
[A3.17.01 Unidentified chips and the GPIO2_14 line](../17-unidentified-parts/01-unknown-chips-and-gpio2-14.md).

**Claim D2 — U9 matters more than its "unknown" label suggests.** If U9 is not a level translator, the DAC's 1.8 V interface is
driven at 3.3 V (see A3.00.08, claim on the SoC-to-DAC lines): a design-level fault of the board. So U9's identification is
the highest-value open item of this table [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030002-1 | A part's status (identified / candidate / unknown) travels with every fact taken from its datasheet: a candidate's datasheet value is marked "[V …] for the candidate" and never sets a safety limit alone | the status words above; F.030002-8 / -9 / -12 | 0 (documentation and builder data only) | a wrong part's limit becomes a kernel constant | WORKING |
| R.030002-2 | Every unidentified chip has an entry with a written reason ("no known pin reaches it"; "role unknown, not driven") until it is identified; the list can only shrink | F.030002-33 | 0 · ~4 lines of board data per chip · 0 · 0 | a chip driven by accident, or a missing driver unnoticed | SETTLED (decided by the owner: every chip has a driver or a written reason) |
| R.030002-3 | Timings of candidate parts (U7's ramp, U8's switching) are used only with margin until the part is confirmed; the size of the margin is a choice (choice: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier for U7, C9.01.01 USB at the wire: connector, signalling consequences, the 7227 switch, the UART0 bypass for U8) | F.030002-8 / -9 | 0 RAM · 0 code · a wait on the unmute path (at 2× the relative's 160 ms: 320 ms [D]); U8: tens of ns, below any software step · 0 | pops (U7) or a confused USB host (U8) | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030002-1 | A production lot uses a second-source part (e.g. WAS7227Q instead of SGM7227, a different charger) | sequences tolerate the family's spread (R.030002-3); nothing keyed to one maker's quirk | none |
| E.030002-2 | U22 is an empty footprint on some boards and fitted on others | no software depends on it | T.03.038-C |

## 6. Optimisations
None: identification has no run-time cost; the gain is correct limits (A3.00.08 for the DAC's interface levels, A3.00.05 for
the supply path).

## 7. Corruption modes
None at this level: identification errors corrupt documents, not data; R.030002-1 keeps a wrong part's figure from becoming a
safety limit.

## 8. Protection and security
Unidentified parts on an I2C bus (U19?) or on the USB lines (U10, U22) could be unexpected listeners or drivers; none is known
to be reachable by software. Bytes from any chip are untrusted input:
C11.03.10 Bytes from the other chips: I2C answers, SD responses, ADC values — every value read
from a chip is checked before use.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Is U9 a translator? | T.03.001-C | the SCLK path passes through U9 | direct SoC-DAC continuity | A3.00.08, the design-fault report |
| U22 fitted? | T.03.038-C | fitted (grey body) | empty | parts list |
| Unknown chips' roles and U19 on a used I2C bus | the tests listed in A3.17.01 | no reachable part | a part on I2C0/I2C1 | A3.17.01, an address reservation |

## 10. Cross-links
- [A3.00.01 Board overview](01-board-overview.md) — the map of the board and its block diagram.
- [A3.17.01 Unidentified chips and the GPIO2_14 line](../17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) — what is known of U9, U10, U14, U19 and the GPIO2_14 line.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — U7's marking, candidate and what it can do to the sound.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — U8's candidate, its thresholds and switching times.
- C1.01.37 Parts without a driver: the reasons, and GPIO2_14 — the kernel's written reason per part without a driver.
- R3.00.11 Chip index — every chip with its designator and home.
- [A3.00.03 Nets](03-nets.md) — how the identified parts connect.
- [A3.00.05 Power tree](05-power-tree.md) — the power parts (U11-U16, Q1, D1-D3) in their places.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `DS:TM3F-V1.5` | Titan Micro SD NAND TM3FxxxUXX data sheet V1.5 (lists TM3F04GUAI), sha256 3b882705…1d40 |
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1 (2026-01-19), a relative of the AT85163S ([S rel]); with HT85163A and HGSEMI PCF85163 sheets (relatives) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `COMM:distributor` | distributor listings (public web) |
| `DS:SRT6863(rel)` | Semiteh SRT6863 figures as quoted by a relative's listing ([S rel]; no copy of the sheet on file) |
| `DS:SGM7227-B.2` | SG Micro SGM7227 data sheet Rev B.2 (April 2024), sha256 e4ccbe9e…ec591 |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
| `COMM:kagaimiq` | community guide to JieLi chip markings (public web) |
| `DS:AC6956C-V1.1` | Zhuhai JieLi AC6956C data sheet V1.1 (2020-03-19), sha256 23827805…c0eb |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
