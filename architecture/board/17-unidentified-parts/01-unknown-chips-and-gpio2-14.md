# A3.17.01 Unidentified chips and the GPIO2_14 line

> A3.17.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which chips on the board are still unidentified, what could each be, how is each identified without risk, and what is
the line GPIO2_14?
**Answer:** five chips have no identity and no software interface: U7 `A80Q` (its own page, A3.17.02), U9 `4576` (most likely the SoC ↔ DAC
level translator), U10 `mBJ3H` (ESD array or USB switch), U14 `DP1 165` (a DC-DC or charger part) and U19 (unmarked 8-lead, an I²C device
by the pad silk only); further unknown power parts belong to the rails page. GPIO2_14 is an output of unknown role that stock (and the
MUNIX release) drive high with the sound off and low about 0.5 s into playback; while force_jtag = 1 (its reset value) the same pad is
JTAG0 TMS. Each part is identified by board continuity or an address-only read, never by guessing in code.
**Status:** identities PENDING the continuity tests; GPIO2_14's safe level OPEN C-19.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031701-1 | The interface inventory of the design names GPIO2_14 and five chips (U7 `A80Q`, U9 `4576`, U10 `mBJ3H`, U14 `DP1 165`, U19 unmarked 8-lead) as parts without an identity or interface | [S project inventory] | `NOTES:research` |
| F.031701-3 | **U9**: marked `4576` / `2610U`, QFN-16, side A near the audio crystal Y2 (24.576 MHz) and the DAC U4; "4576" is not a frequency marking here; no marking-database hit | [M photo; U identity] | `BOARD:recon` |
| F.031701-4 | U9's candidate role is a SoC ↔ DAC **level translator**: the DAC's I2C and audio-port pins are VL-domain pins (VL 1.66-1.94 V; the pin levels VL ± 0.3 V are recommended operating conditions), while the SoC's I2S1A pins share the IO2 domain with the microSD bus (3.3 V signalling). The DAC's own limits: F.030102-11 in [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../01-cs43198-dac/02-interfaces.md) | [D from F.030102-11 and the SoC pin table; S role] | `DS:CS43198` · `DS:RKNANOD-1.8` |
| F.031701-5 | **U10**: marked `mBJ3H`, SOT-23-6, side B next to USB-C; a metal strap over the 4.4 mm jack's housing is soldered to a pad in front of U10 | [M photo; U identity] | `BOARD:recon` |
| F.031701-6 | **U14**: marked `DP1` / `165` (upside down), leadless, 6 pads per long side (one photo set saw 6 + 2), side A right edge by the gold strip, between the inductors L2 (above) and L3 (left), small plated holes H7 / H8 either side | [M photo; U identity] | `BOARD:recon` |
| F.031701-7 | **U19**: unmarked, 8 gull-wing leads, side A below the encoder, beside a row of round gold pads silk-marked `SCL`, `SDA`, `VDD` (TP9-TP11); a via or stub sits between one pad and U19's upper pin. "I²C device (EEPROM?)" rests only on that silk | [M photo; U identity] | `BOARD:recon` |
| F.031701-8 | Known I²C devices: on I2C0A (GPIO2_10 / GPIO2_11) the RTC at 7-bit address 0x51; on I2C1C (GPIO2_13 / GPIO2_12) the DAC at 7-bit 0x33 (8-bit 0x66) | [V stock V1.7.8; M REC:M7a 2026-11-30 (DAC answers at 0x33)] | `STOCK:V1.7.8` · `REC:M7a` |
| F.031701-9 | Other unknown parts (power side): U12 `S2ZQ`, U13 `06T2`, U15 / U16 `D00HAV`, U18 `L2AOU` / `3713` (DFN below the encoder), U20 (protection, under kapton), U22 (a 6-pad ≈ 1.2 mm part by the USB-C connector: populated or an empty footprint, photo sets disagree), Q4 / Q6 / Q7 `4J`, Q5 / Q8 `3T` | [M photo; U identities] | `BOARD:recon` |
| F.031701-10 | **GPIO2_14** = GPIO2_B6, ball B3, PMU domain, pad pull-up; its other functions are UART1A_RTS, JTG0_TMS and SPI1B_CS | [V DS:RKNANOD-1.8 Table 2-2 p. 20-21] | `DS:RKNANOD-1.8` |
| F.031701-11 | GPIO2_14 high has no audible effect on the output | [M REC:M7b 2026-11-30 R1, by ear, tone playing] | `REC:M7b` |
| F.031701-12 | Stock drives GPIO2_14 as an output: high when music starts up (with the mute set) and low about 0.5 s after each track start (with the unmute) | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.031701-13 | GPIO2_14 reads 0 as an input at the loader's hand-over (although its pad pull is up) | [M REC:M7a 2026-11-30] | `REC:M7a` |
| F.031701-14 | With software absent the pad pull-up would hold GPIO2_14 high (the datasheet's reset pull) — contradicted on one point by F.031701-13 (see C-21 for what a reset keeps) | [V DS:RKNANOD-1.8 Table 2-2 p. 20-21; D] | `DS:RKNANOD-1.8` |
| F.031701-15 | `force_jtag` (GRF_INTER_CON0 bit 0) resets to 1 and then connects JTAG0 to the pads: GPIO2_14 is TMS and GPIO2_15 (the panel reset line) TCK. TMS held low while TCK toggles (panel resets) walks the TAP state machine towards Shift-DR, where TDO (GPIO2_5, the PLAYON input) is driven | [V TRM:RKNANOD-1.0 § 4.2.2 GRF_INTER_CON0; S IEEE 1149.1 TAP state machine; D] | `TRM:RKNANOD-1.0` |
| F.031701-16 | The board brings JTAG0 out as SWD on these pads (TMS = GPIO2_14, TCK = GPIO2_15), as on the reference board's SWD header | [S project notes; S reference board schematic] | `NOTES:hardware` · `EVK:rknanod` |
| F.031701-17 | The kernel's board file lists GPIO2_14 with the role `gpio2_14_unknown` ("JTAG0 TMS; board role unknown") and the devices `pin_gpio2_14`, `u7`, `u9`, `u10`, `u14`, `u19` as kind `unknown` with the reason "not identified" | [V munix@8e4d7b4:boards/ap30/board.toml (pins GPIO2_14; devices pin_gpio2_14, u7, u9, u10, u14, u19)] | `CODE:munix@8e4d7b4` |
| F.A31701-1 | The MUNIX release clears force_jtag in its first board set-up, after switching the amplifier and DAC off and the radio and backlight off; its player drives GPIO2_14 high with the audio lines on / off and low at the unmute, from the player task only | [V munix@8e4d7b4:boards/ap30/base/board.c (board_early_init); munix@8e4d7b4:services/player/player.c] | `CODE:munix@8e4d7b4` |

U7 `A80Q` (marking, candidate part, what it can do to the sound) lives in [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](02-u7-a80q-audio-switch.md) (F.031701-2 moved there).

## 3. Derivation
**D1. What each chip could be, and the test that decides.**

| part | hypotheses (ranked) | why | deciding action |
|---|---|---|---|
| U7 | see A3.17.02 | — | T.03.032-C |
| U9 | (1) level translator SoC (3.3 V) ↔ DAC (1.8 V) for I2S1 / I2C1; (2) a clock buffer for Y2 | 1.8 V VL-domain pins against 3.3 V IO2 signalling need a translator; position between Y2 and U4 | continuity ball H1 (I2S1A_SCLK) ↔ DAC pin 34: open, and both reach U9 (T.03.001-C) |
| U10 | (1) ESD array on USB D± / CC; (2) a second USB switch | SOT-23-6 next to USB-C; ESD arrays commonly come in SOT-23-6 | continuity from the connector's D+ / D− / CC pads to U10's pins |
| U14 | (1) a buck converter (with L2 / L3) making one rail; (2) part of the charger / power path | inductors beside it; leadless power package | rail mapping (T.03.035-C) |
| U19 | (1) I²C EEPROM (factory data?) on the `SCL` / `SDA` / `VDD` pads; (2) another I²C sensor; (3) unrelated | pad silk only | pin continuity to TP9-TP11 and to the SoC's I²C balls (T.03.263-C); an address-only read on both buses (T.03.262-W) |
| GPIO2_14 | (1) a control line to U7, the amplifier or the Bluetooth module's audio input; (2) UART1A_RTS towards the Bluetooth module; (3) an unused leftover | stock toggles it with the mute, 0.5 s into playback; RTS is one of its functions | net trace from ball B3 (T.03.264-C) |

[D from F.031701-1..-16]. Each row is a hypothesis; no software uses it.

**D2. Why "no interface" is the safe default.** An unidentified output driven to the wrong level can fight another driver (pin damage)
or enable something audible; an unidentified input has no meaning. "Every chip has an interface or a written reason why not" is met by the
reason "unidentified" until continuity settles it [D]. For GPIO2_14 the safe level depends on force_jtag: while it is 1, TMS held high keeps
the TAP in Test-Logic-Reset on any TCK edge (five TCK edges with TMS high reach it from any state) [S IEEE 1149.1; D]; after it is cleared,
the pin is a plain output whose safe level is unknown (C-19): the working position follows stock (high with the sound off, low while
playing) because that is the only behaviour shown to be harmless on this board [D from F.031701-11, F.031701-12].

**D3. The reset level disagrees with the pull.** The datasheet pull is up, yet the pin reads 0 at the loader's hand-over (F.031701-13, -14):
either the loader switched the GPIO2 pulls off, an external pull-down wins, or something drives the net low. The same pattern holds for
GPIO2_1 ([A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md)); so nothing
about GPIO2_14's level with software absent may be assumed [D; condition: which of the three is true is unknown].

**D4. Probing I²C without harm.** An address-only probe (START, address + R, read one byte or NACK, STOP) writes nothing to any device;
EEPROMs and sensors ignore reads of their first byte [S I²C protocol]. It can still confuse a device left mid-transaction by a reset, so the
9-clock bus recovery runs first ([A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md)) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031701-1 | No software drives or configures an unidentified chip; each stays listed with the reason "unidentified" until continuity or an address-only read identifies it | D2 | 0 · 0 · 0 · 0 | pin fights, audible effects, wrong assumptions | SETTLED (forced by F.031701-1..-9: no identity) |
| R.031701-2 | While force_jtag = 1, GPIO2_14 is never driven low (held high, or an input with its pull-up) | F.031701-15 | 0 · 0 · 0 · 0 | the TAP walks into Shift-DR and drives PLAYON | SETTLED (forced by F.031701-15) |
| R.031701-3 | After force_jtag is cleared, GPIO2_14 has one writer and follows the only level pattern shown harmless: 1 with the sound off, 0 while playing (C-19 working position); a product that drops stock-compatible audio lines must still pick a level, not leave the pin as found | F.031701-11, F.031701-12, D2, D3 | 0 · ~8 B [E] · 1 GPIO write per mute change · ≈ 80 µA while driven low against the pull-up [D] | unknown (the role is unknown) | OPEN C-19 |
| R.031701-4 | I²C probes for identification are address-only reads after a bus recovery; never a write to an unknown address | D4 | 0 · ~60 B [E] for a one-off probe · ≤ 1 ms per bus · 0 | corrupting an EEPROM's contents | SETTLED (forced by D4) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031701-1 | U19 turns out to be an EEPROM with factory data | read only; never written | T.03.262-W |
| E.031701-2 | GPIO2_14 turns out to control the Bluetooth module's audio input or U7 | it joins the audio path's silencing order (C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back) | T.03.264-C |
| E.031701-3 | U9 absent (direct SoC ↔ DAC wiring) | an out-of-spec board: 3.3 V swing on 1.8 V pins; report it | T.03.001-C |
| E.031701-4 | U22 is an empty footprint | nothing to do | T.03.038-C |

## 6. Optimisations
None until the parts are identified; an identified EEPROM or rail switch may open energy or board-identity options later (no user yet).

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031701-1 | an unknown device's state (e.g. EEPROM contents) | a write to an unknown I²C address by a bug | none | none | R.031701-4; an I²C address allow-list per bus |
| C.031701-2 | pins on the GPIO2_14 net | driving against another output | none | none | R.031701-1, R.031701-2 |

## 8. Protection and security
Unknown parts are unknown attack surface: an EEPROM on I²C could hold a board identity that a hostile app might rewrite (if writable) —
that would be **persistence** across power loss and reflashing; a switch could route the microphone. With no driver and an I²C address
allow-list in the bus driver, only attacker class K3 (native code, no MPU) reaches them, and the weakest path (any code that can write the
I²C controller) decides. Cost of the allow-list: a few bytes per bus.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| I²C address scan of I2C0A and I2C1C (address-only reads) | T.03.262-W | 0x51 on I2C0A, 0x33 on I2C1C, perhaps one more (U19) | nothing else: U19 is not on these buses | F.031701-7 |
| U19 pin continuity | T.03.263-C | pins to TP9 SCL, TP10 SDA, TP11 VDD, GND; the TPs to the SoC's I²C balls | unrelated nets | F.031701-7 |
| GPIO2_14 net | T.03.264-C | ball B3 to U7 / the amplifier / the Bluetooth module | no connection (unused) | R.031701-3, C-19 |
| U9 as level translator | T.03.001-C | H1 ↔ DAC pin 34 open; both reach U9 | direct continuity | F.031701-4 |
| U7's routes (C-2) | T.03.032-C (= T.01.612-C) | GPIO2_1 → a U7 control pin; U7 in the output path | U7 only in the mic path | C-2 |
| U14 and the rails | T.03.035-C | U14 a buck for one rail | other | F.031701-6 |
| U22 populated? | T.03.038-C | a part or an empty footprint, seen under magnification | — | F.031701-9 |
| Why does GPIO2_14 read 0 at the hand-over? | T.03.015-W (pin states and GRF pull bits at image entry) | the loader left the GPIO2 pulls off | the pull is on and something drives the net | D3, F.031701-14 |

## 10. Cross-links
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](02-u7-a80q-audio-switch.md) — one of the five unidentified parts, with its own page.
- [A3.00.02 Parts and identification](../00-board/02-parts-and-identification.md) — the full parts list with markings and confidence.
- [A3.00.03 Nets](../00-board/03-nets.md) and [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — where GPIO2_14 and the I²C buses go, as far as traced.
- [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md) — why U9 is probably a level translator.
- [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../07-jd9853-panel/04-reset.md) — the TCK side of the TMS hazard.
- [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) — the unknown power parts.
- [A3.15.01 AT85163S RTC: identity and registers](../15-at85163s-rtc/01-identity-and-registers.md) — the known device on I2C0A.
- C1.01.37 Parts without a driver: the reasons, and GPIO2_14 — the kernel's "no interface, reason" entries.
- R2.01.03 Board continuity tests (C) — the continuity tests that settle these parts.
- R1.01.19 C-19 Jack-detect pulls in stock, and GPIO2_14's safe level — the open conflict on GPIO2_14's level.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Table 2-2 ball information) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `REC:M7a` | device record M7a "CS43198 bring-up, silent", run 2026-11-30 (public) |
| `REC:M7b` | device record M7b "first sound", run 2026-11-30 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (private) |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic (facts only) |
