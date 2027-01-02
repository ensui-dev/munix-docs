# A3.14.01 Regulators and rails

> A3.14.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which supply rails does the board need, which parts make them, and at what battery voltage does the 3.3 V IO rail stop
being legal?
**Answer:** the chips need at least four supplies: VSYS (battery or USB through the power path), 3.3 V (SoC IO and analog, storage),
1.2 V (SoC core, PLL, USB digital) and 1.8 V (the DAC's low-voltage rails). The board makes them with discrete parts — two switching
converters (U13 + L1, U14 + L2/L3), three SOT-23-5 linear-regulator-class parts (U12, U15, U16), an unknown DFN (U18) and a buck inside the
USB audio chip; no PMIC. Which part makes which rail is unknown, and nothing on the SoC sets any regulator output (no voltage scaling). If
the 3.3 V rail is a linear regulator from the cell, the loaded cut-off of 3,450 mV at about 115 mA leaves the rail about 0.30 V above the SoC's
2.97 V minimum during a 0.3 A peak with a new cell and about 0.15 V with an aged or cold one: one formula, one margin table (§ 3, D2).
**Status:** rail needs SETTLED by the chips' sheets; the mapping PENDING T.03.035-C; the threshold values WORKING C-12.


## 2. Facts
Rail needs of each chip (board statements; each chip's own figure lives in its home):

| F-id | statement | mark | source key |
|---|---|---|---|
| F.031401-1 | SoC core VDD (balls C7, F8, H3, K3) and VDD_PMU (D4) need 1.08-1.32 V (1.2 V typ; 1.32 V is also the absolute maximum): a 1.2 V rail. SoC home: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../../chip/00-overview/01-soc-overview.md) | [D from V prelim DS:RKNANOD-1.8 Table 2-6 p. 27, Tables 3-1 / 3-2 p. 35] | `DS:RKNANOD-1.8` |
| F.031401-2 | SoC IO domains VCC_0 (E9, F9: internal storage bank), VCC_1 (D7: LCD bus, GPIO0_B), VCC_2 (G4, H4: microSD, I2S1A) and VCC_PMU (C4: all of GPIO2), each 3.3 V class 2.97-3.6 V or 1.8 V class 1.62-1.98 V; absolute 3.6 V | [D from V prelim DS:RKNANOD-1.8 Tables 2-2, 2-6, 3-1, 3-2] | `DS:RKNANOD-1.8` |
| F.031401-3 | SoC analog supplies: the 1.2 V PLL supply 1.08-1.32 V; the 3.3 V-class PLL supply 1.35-3.63 V (its minimum is lower than the other 3.3 V parts'); SAR-ADC, USB OTG analog and ACODEC analog (which feeds the audio PLL) 2.97-3.63 V; USB 1.2 V digital 1.08-1.32 V | [D from V prelim DS:RKNANOD-1.8 Table 3-2 p. 35] | `DS:RKNANOD-1.8` |
| F.031401-4 | The DAC needs a 1.8 V rail for VA, VCP, VD and VL (1.66-1.94 V) and VP 3.0-5.25 V (3.3-5.25 V with HV_EN = 1, as stock sets it): its own limits are F.030102-10 in [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../01-cs43198-dac/02-interfaces.md) and its power-up rules in [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) | [D from F.030102-10] | `DS:CS43198` |
| F.031401-5 | The USB audio chip makes its own 3.3 V and 1.8-2.0 V from its VBUS pin (3.0-5.5 V): F.030302-2 in [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](../03-alc5686-usb-audio/02-pins-reset-power.md) | [D from F.030302-2] | `DS:ALC5686-R0.10` |
| F.031401-6 | Storage needs 2.7-3.6 V (SD 2.0 signalling only on this host): F.030501-24 in [A3.05.01 TM3F04GUAI: identity and geometry](../05-tm3f04guai-sd-nand/01-identity-and-geometry.md) and [A3.06.01 microSD cards: variety and limits](../06-microsd-cards/01-variety-and-limits.md); the RTC runs from 1.0 V on a relative (F.031501-9, [A3.15.01 AT85163S RTC: identity and registers](../15-at85163s-rtc/01-identity-and-registers.md)); the backlight LEDs need Vf 3.0 V typ / 3.2 V max at 60 mA (F.030801-1, [A3.08.01 Backlight driver: identity and limits](../08-backlight-driver/01-identity-and-limits.md)); the panel's IO timing is given at IOVCC 1.8 V and IOVCC may be 1.65-3.3 V ([A3.07.05 JD9853 panel: bus timing limits](../07-jd9853-panel/05-bus-timing.md)) | [D from F.030501-24, F.031501-9, F.030801-1, F.030705-1] | `DS:TM3F-V1.5` · `DS:PCF8563-R11.1(rel)` · `DS:JD9853-V1.01` |
| F.031401-7 | Switching regulators by their inductors: U13 `06T2` (SOT-23-6) + L1; U14 `DP1 165` (leadless, 6 pads per long side) + L2 + L3; U21 is the inductor at the USB audio chip's buck pin; which rail each makes is unknown | [M photo; U roles] | `BOARD:recon` |
| F.031401-8 | Linear regulators by package: U12 `S2ZQ` (SOT-23-5), U15 / U16 `D00HAV` (SOT-23-5; O or 0 unclear); roles unknown; no marking-database hit | [M photo; U roles] | `BOARD:recon` |
| F.031401-9 | Other unknown small parts on the power side: U18 `L2AOU` / `3713` (DFN, below the encoder), Q4 / Q6 / Q7 `4J`, Q5 / Q8 `3T` (small transistors or voltage detectors), Q3 `K2N` (perhaps an MMST3904-class transistor), R3 0 Ω between U15 and Q1 | [M photo; U identities] | `BOARD:recon` |
| F.031401-10 | No PMIC: power is made by discrete parts, as on the reference board | [M photo; S reference board] | `BOARD:recon` · `EVK:rknanod` |
| F.031401-11 | No SoC register sets a regulator output (no DVFS interface in the clock, reset and power chapters) | [V TRM:RKNANOD-1.0 ch. 3-5 (absence)] | `TRM:RKNANOD-1.0` |
| F.031401-12 | Regulator quiescent currents, typical of the classes: 10-60 µA per buck in PFM, 1-100 µA per linear regulator; 0.1-1 µA each in shutdown if on the cell | [S typical class values] | `NOTES:research` |
| F.031401-13 | No regulator enable line to the SoC is identified, except the POWERHOLD latch for the whole board | [U] | `BOARD:recon` |
| F.031401-14 | Test pads: TP6 `5V`, TP11 `VDD`, several `G` (ground) | [M photo] | `BOARD:recon` |
| F.031401-15 | The DAC's 1.8 V interface against the SoC's 3.3 V IO2 makes U9 `4576` the likely level translator ([A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md), T.03.001-C) | [D from F.031401-2, F.031401-4] | `BOARD:recon` |
| F.A31401-1 | The battery cut-off is measured loaded: 3,450 mV at a system current of about 115 mA; path resistance cell → rail 0.15-0.20 Ω for a new cell (from the charge-lift measurement with the thermally limited charge current 0.60-0.67 A), about 0.45 Ω aged or cold; linear-regulator dropout 0.15 V (new, light load) to 0.25 V (peak, warm) | [M cut-off value at ≈ 115 mA; D path resistance (upper bound, includes polarisation); S rel aged-cell value; S dropout class values] | `NOTES:research` · `NOTES:spec-platform` |

## 3. Derivation
**D1. At least four supplies.** The allowed ranges have no overlap between 1.2 V (core, F.031401-1), 1.8 V (DAC, F.031401-4), 3.3 V (IO,
storage, F.031401-2/-6) and the battery-class VP [D]. Two switchers and three linear regulators are enough parts for that [D]; the mapping
is unknown.
**D2. The IO rail at the cut-off: one formula, one reference (home of this margin).** Reference point: the measured loaded cut-off,
V_cut = 3,450 mV at I_ref ≈ 115 mA (F.A31401-1). During a load peak I_peak the cell terminal drops by (I_peak − I_ref) · R_path, and a
linear 3.3 V regulator subtracts its dropout V_do:

  **V_rail,peak = V_cut − (I_peak − I_ref) · R_path − V_do**, which must stay ≥ 2.97 V (F.031401-2).

| case | R_path | V_do | I_peak | V_rail,peak | margin over 2.97 V |
|---|---|---|---|---|---|
| new cell, 25 °C | 0.15 Ω | 0.15 V | 0.3 A | 3,450 − 28 − 150 = 3,272 mV | **0.30 V** |
| new cell, upper R | 0.20 Ω | 0.15 V | 0.3 A | 3,450 − 37 − 150 = 3,263 mV | 0.29 V |
| aged or cold cell | 0.45 Ω | 0.25 V | 0.3 A | 3,450 − 83 − 250 = 3,117 mV | **0.15 V** |

[D from F.A31401-1, F.031401-2; conditions: the 3.3 V rail is a linear regulator from the cell (U, T.03.035-C); I_peak 0.3 A (U);
V_cut is read by the battery ADC, whose reference is itself open (C-12)]. The same inequality solved for an open-circuit floor gives the
older figures 3.17 V (new) / 3.36 V (aged): V_bat,OCV,min = 2.97 + V_do + I_peak · R_path — an OCV-type floor that must not be compared with
a loaded reading. Every document that quotes a battery margin uses this table. If the 3.3 V rail is a buck-boost, or fed only from VBUS,
the numbers change. The storage parts need only 2.7 V: the SoC IO class binds.
**D3. No voltage scaling.** VDD is fixed by a board regulator with no control line from the SoC (F.031401-11, -13), so energy is governed by
frequency, gating and switching consumers off, never by voltage [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031401-1 | No design may rely on voltage scaling: only frequency, clock gating and switching consumers off change energy | D3, F.031401-11 | 0 · 0 · 0 · 0 | a design that counts on a lever that does not exist | SETTLED (forced by F.031401-11) |
| R.031401-2 | The battery cut-off, measured loaded, stays high enough that the IO rail keeps ≥ 2.97 V during load peaks: at 3,450 mV loaded the margin is 0.15-0.30 V (D2); a lower cut-off needs the rail mapping first | D2 | 0 · 0 · one battery reading per check · gives up ≈ 2-5 % of the cell's capacity below the cut-off [E] | IO rail below 2.97 V near empty: undefined logic levels, storage errors | WORKING C-12 |
| R.031401-3 | No signal is driven into a chip whose rail may be off (DAC off ⇒ its I2S / I2C / RESET lines low; Bluetooth off ⇒ UART TX low) | F.031401-4, F.031401-6 | 0 · ~16 B [E] per off path · 2-4 GPIO writes · 0 | back-powering through ESD diodes | SETTLED (forced by F.031401-4) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031401-1 | Rails from a regulator that drops out before 3.45 V | the cut-off protects; if T.03.035-C shows another topology, re-derive D2 | T.03.035-C |
| E.031401-2 | A 1.8 V IO domain is found | bus power figures × 0.30; the I²C level analysis changes | T.03.004-B |
| E.031401-3 | VBUS step on plug-in (+0.5-1 V on VSYS) | a line transient for every regulator; nothing for software to do | none (no software action) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031401-1 | If an enable line to a regulator is found (e.g. GPIO2_2 to the enable of U12 / U15 / U16), switch that rail off while its consumer sleeps | µA to mA per rail | sequencing rules per rail · ~40 B code [E] | unknown | T.03.002-C, T.03.035-C | C4.02.01 Ranked levers |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031401-1 | computation and IO | a rail below its minimum (no brown-out detector: A3.14.02) | rising CRC errors, battery near cut-off | power off | R.031401-2 |

## 8. Protection and security
The regulators are out of software reach (no enable line known): nothing to attack from code. A physical attacker glitching VSYS meets no
on-chip detector (C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter). No persistence. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Which part makes which rail; the latch's enable node | T.03.035-C | U13 / U14 bucks for 3.3 V and 1.2 V; linear regulators for 1.8 V and analog | another mapping | D2 |
| IO domain voltages | T.03.004-B | 3.3 V on VCC_0 / 1 / 2 / PMU | any 1.8 V domain | E.031401-2 |
| GPIO2_2 → DAC RESET or a regulator enable | T.03.002-C | a regulator enable (supply switch) | RESET directly | O.031401-1 |
| DAC VP on VSYS or a fixed rail | T.03.014-C | VP on VSYS | a fixed rail | A3.13.04 § 3.2 |
| Peak system current | T.03.035-C with a current probe | ≈ 0.3 A | > 0.4 A (margin falls below 0.10 V aged: 3,450 − 128 − 250 = 3,072 mV) | D2 |

## 10. Cross-links
- [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../../physics/08-energy-storage-and-heat/04-regulators.md) — dropout and quiescent-current laws.
- [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](../../physics/01-cmos-and-logic/03-fixed-vdd-no-dvfs.md) — why a fixed VDD leaves only frequency and gating.
- [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../../chip/00-overview/01-soc-overview.md) — the SoC's own supply facts.
- [A3.00.05 Power tree](../00-board/05-power-tree.md) — how VBUS, the charger, the cell and the latch feed VSYS.
- [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md) — the 1.8 V / 3.3 V boundary.
- [A3.14.02 Hold-up time and the missing brown-out detector](02-hold-up-and-no-bod.md) — what happens when a rail collapses.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md) — the cell side of D2 (it uses this table).
- [A3.17.01 Unidentified chips and the GPIO2_14 line](../17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) — the unknown power parts.
- C4.04.01 Battery cut-off and the write fence — the battery service that applies the cut-off.
- C4.00.04 Slowest feasible clock — energy by frequency, since voltage is fixed.
- A4.01.02 Per-chip power: what each part draws in each state — the measured power of each consumer.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Tables 2-2, 2-6, 3-1, 3-2; recommended conditions marked preliminary) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022) |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (preliminary) |
| `DS:TM3F-V1.5` | Titan Micro TM3FxxxUXX SD NAND data sheet V1.5 |
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1, a relative of the RTC |
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic (facts only) |
| `NOTES:research` | AP30 project research notes (private) |
| `NOTES:spec-platform` | AP30 project notes: platform and power specification (private) |
