# A3.00.08 Voltage domains, level translation and back-powering

> A3.00.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** where do signals cross between chips with different supply voltages, and where can a driven pin feed an unpowered
chip?
**Answer:** the one design-level question of the board: **the DAC's whole digital interface is a 1.8 V domain** (VL 1.66-1.94 V;
its pins are specified to work within VL ± 0.3 V, with ±10 mA input current as the absolute maximum), while the SoC's I2S1A pins
share domain IO2 with the microSD bus, which needs 3.3 V signalling. A level translator must exist between them; U9 `4576` (QFN-16
between Y2 and U4) is the candidate; one continuity check (T.03.001-C) settles it. Back-powering risks: SoC pins into the DAC while
GPIO2_2 has it off; UART1A into the unpowered JieLi chip (the loader's banner idles high on it; today's code parks the pins low right
after POWERHOLD); the microSD bus if its supply were ever switched; U7 connecting the amplifier input to an unpowered ALC5686
without VBUS.
**Status:** WORKING (derivation from primary sheets; the board fact is untested); the Bluetooth pin order WORKING C-29.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030008-1 | The DAC's logic supply VL is a 1.8 V class rail (1.66-1.94 V recommended, 2.33 V abs max) and its VL domain holds ADR, SCL, SDA, SCLK1, LRCK1, SDIN1, SCLK2/LRCK2/SDIN2, CLKOUT, XTI/MCLK, XTO; VD, VA, VCP are also 1.66-1.94 V (the DAC's own facts, A3.01.02). So every SoC line into the DAC crosses into a 1.8 V domain | [D from F.030102-10] | `DS:CS43198` |
| F.030008-2 | The DAC's VL-domain pins are specified within −0.3 V to VL + 0.3 V as a **recommended operating condition** (functional operation is guaranteed within it; DS1156F2 table 3-2, p. 12); the **absolute maximum** gives only an input current of ±10 mA per pin (table 3-3, p. 13); RESET, INT, HP_DETECT are in the VP domain (A3.01.02) | [D from F.030102-11, F.030102-12] | `DS:CS43198` |
| F.030008-3 | The SoC's I2S1A pins GPIO1_0-1_3 sit in domain IO2 with the microSD bus (GPIO1_5-1_10); the DAC's I2C pins on the SoC side (GPIO2_12/13) sit in the PMU domain with POWERHOLD, PLAYON, the Bluetooth UART and the RTC bus | [V RKNanoD DS V1.8 table 2-2] | `DS:RKNANOD-1.8` |
| F.030008-4 | The SD host has no 1.8 V signalling (SD 2.0, no CMD11; A2.18.03); an SD card signals at its VDD (2.7-3.6 V) until a CMD11 voltage switch, which never happens here; card VIH ≈ 0.625 · VDD ≈ 2.06 V | [V TRM V1.0 (host); S SD spec (card levels)] | `TRM:RKNANOD-1.0` · `SPEC:SD-PL-3.01` |
| F.030008-5 | The SoC's input thresholds at a 3.3 V supply: Schmitt Vt+ 1.36 / 1.6 / **1.86 V** (min/typ/max), Vt− 0.93 / 1.09 / 1.3 V; non-Schmitt VIH ≥ 2.0 V; at 1.8 V: VIL ≤ 0.63, VIH ≥ 1.17 V, Vt+ 0.74-1.03, Vt− 0.52-0.73 V. The sheet does not say which input type GPIO2_12/13 use in I2C mode (pad types C/D in table 2-8 name no Schmitt input; A2.06.06) | [D from F.030102-14, F.020606-3; V RKNanoD DS V1.8 table 3-3, table 2-8] | `DS:RKNANOD-1.8` |
| F.030008-6 | The DAC's control port (its own facts, A3.01.02): up to 1 MHz; R_p ≥ 350 Ω at VL = 1.8 V; spike filter 50 ns; VIH ≥ 0.7·VL = 1.26 V, VIL ≤ 0.3·VL = 0.54 V; SDA VOL ≤ 0.2·VL | [D from F.030102-3] | `DS:CS43198` |
| F.030008-7 | The DAC answers reliably at 100 kHz (the M7a test image) and in the field at 400 kHz (stock; the player at munix@8e4d7b4 also uses 400 kHz); SCL and SDA idle high at image entry with the DAC unpowered, so the pull-ups sit on a rail not switched by GPIO2_2 | [M REC:M7a 2026-11-30 run R2; V stock V1.7.8] | `REC:M7a` · `STOCK:V1.7.8` |
| F.030008-8 | After powering the DAC through the stock line order the first ID read timed out; later reads after a controller reset worked (a marginal high level would show as sporadic errors, not one timeout: no evidence either way) | [M REC:M7a 2026-11-30 run R1] | `REC:M7a` |
| F.030008-9 | With GPIO2_2 low the DAC NAKs and comes back with reset values: consistent with a clean power-down (any feed through its pins too weak to keep its logic alive) | [M REC:M7a 2026-11-30] | `REC:M7a` |
| F.030008-10 | The DAC's power-down order (its own fact, A3.01.04): after RESET is asserted, VA / VCP / VL / VD can be removed in any order, VP last; its off configuration has the clock / data lines held low and RESET low | [D from F.030104-1, F.030111-3] | `DS:CS43198` |
| F.030008-11 | U9 `4576 / 2610U`, QFN-16, between Y2 and U4: unknown; a 4-channel translator would fit SCLK, LRCK, SDIN (+ one spare or MCLK) | [M photo; U role] | `BOARD:recon` |
| F.030008-12 | The JieLi chip is powered or enabled by GPIO2_7 (high = on); UART1A TX (GPIO2_16) and RX (GPIO2_17) run to it; stock drives both UART pins low whenever the module is off and during power-down | [V stock V1.7.8; M photo (net list); S platform notes] | `STOCK:V1.7.8` · `BOARD:recon` · `NOTES:spec-platform` |
| F.030008-13 | The loader prints its banner on UART1A TX at 115200, so at every boot TX idles high into the (unpowered) Bluetooth chip until the firmware parks it. At munix@8e4d7b4 the board's first set-up switches the module's power off and drives GPIO2_16/17 low right after POWERHOLD; the loader's banner window remains | [S loader notes; V munix@8e4d7b4:boards/ap30/base/board.c `board_radio_off`] | `NOTES:loader-recovery` · `CODE:munix@8e4d7b4` |
| F.030008-14 | Whether the microSD slot's VDD is switched (PWREN or a load switch) is unknown; no switch is seen on the board | [S project notes; M photo] | `BOARD:recon` · `NOTES:research` |
| F.030008-15 | The ALC5686 takes all its rails from its VBUS pin, so it is unpowered without USB (A3.03.02); its USB pins reach the connector only through the 7227's HSD1 leg, which is off (high-impedance) with GPIO0_14 = 1 (the candidate switch's function table, A3.18.01); its HPO_L/R (pins 14/15) run toward U7 (inferred) | [D from F.030302-2, F.030305-3; M photo; U route to U7] | `DS:ALC5686-R0.10` · `DS:SGM7227-B.2` · `BOARD:recon` |
| F.030008-16 | Translators in general go high-impedance on an unpowered side | [S translator data sheets in general] | `NOTES:research` |

## 3. Derivation
**D1 — a translator must exist (or the board is out of spec).**
1. microSD on IO2 at default / High Speed signalling needs IO2 at 3.3 V (a 1.8 V host output cannot meet a 3.3 V card's VIH ≈
   2.06 V) ⇒ **VCC_2 = 3.3 V** [D from F.030008-3 / -4].
2. ⇒ the I2S1A outputs (same domain) swing 0 to 3.3 V.
3. The DAC's SCLK1 / LRCK1 / SDIN1 are specified to work only within VL + 0.3 ≈ 2.1 V (F.030008-2, a recommended operating
   condition). Connected directly, each pin clamps into VL with ≈ (3.3 − 1.8 − 0.6) V / R_out; with an SoC driver resistance of a
   few tens of ohms [U] that is **≈ 10-30 mA per pin, at or beyond the ±10 mA absolute maximum**: a design error a board maker would
   not ship knowingly.
4. Hence, in order of likelihood: **(A)** a level translator between SoC and DAC (candidate U9); (B) the DAC's VL fed from 3.3 V
   (out of spec, abs max 2.33 V; unlikely); (C) series resistors limiting the clamp current (e.g. 1 kΩ: (3.3 − 2.4)/1k ≈ 0.9 mA
   into VL): works electrically but is outside the recommended range and back-powers VL when GPIO2_2 turns the DAC off (D3).
What would break it: IO2 at 1.8 V with the microSD bus on a separate translator (no such part seen) [D].

**D2 — the I2C pair.** Open drain: the SoC only pulls low; the high level is set by external pull-ups (they exist, ≲ 10 kΩ,
A3.00.09). If they go to 1.8 V: the DAC side is in spec and the SoC reads a 1.8 V high. Which input type the SoC uses on
GPIO2_12/13 in I2C mode is not stated (F.030008-5), so the guaranteed threshold is the non-Schmitt VIH ≥ 2.0 V: a 1.8 V high is
**out of spec**; if the input is a Schmitt type, Vt+ = 1.36 / 1.6 / 1.86 V: works with typical parts, not guaranteed at the max
threshold (1.86 > 1.8) [D]. If they go to 3.3 V: the DAC's SDA/SCL see 3.3 V (outside its recommended range; clamp current
(3.3 − 2.4) / R_p ≈ 0.2 mA at 4.7 kΩ, within ±10 mA but back-powering VL). If VCC_PMU were 1.8 V the bus would be clean, but then
POWERHOLD, PLAYON, the Bluetooth UART, the panel reset and the RTC bus would all be 1.8 V signals [U] (T.03.004-B). Conditions:
the SoC figures are its table 3-3 values at a 3.3 V supply (preliminary sheet); the DAC figures are at TA = 25 °C.

**D3 — DAC off with its inputs still driven.** If GPIO2_2 switches the 1.8 V supply (VA/VD/VL): any SoC pin driving or pulling high
into the DAC's VL pins (I2S at 3.3 V without a translator, I2C pull-ups on a non-switched rail) feeds the unpowered VL rail through
the ESD diodes; the DAC may sit half-powered; the data sheet's order (F.030008-10) assumes no such feed, and its requirement that VL
and VA come up together with VD (A3.01.04) makes such a back-feed a sequencing violation too. F.030008-9 suggests the feed on this
board is weak. With a translator whose DAC-side supply follows GPIO2_2, both sides are isolated when one is off (F.030008-16) [D].

**D4 — GPIO2_2 into RESET (VP domain).** If GPIO2_2 drives the DAC's RESET directly, a 3.3 V high must exceed the threshold of a pin
referenced to VP (up to 4.35 V on a full cell, 5 V class with USB through the power path). The data sheet gives no VIH for RESET
(F.030102-12) [V absence]; a CMOS threshold near 0.5·VP ≈ 2.2-2.5 V would be met, a 0.7·VP threshold (3.0-3.5 V) would not [D].
REC:M7a (the DAC comes and goes with GPIO2_2) suggests either the threshold is met or GPIO2_2 drives a regulator enable [M].
T.03.002-C.

**D5 — back-powering the JieLi chip.** Current = (3.3 V − V_diode − V_phantom) / R_out of the SoC pin, into the JieLi's IO supply;
how much its rail draws when phantom-fed is [U] (tens of µA to mA) [D]. Stock's rule (pins low while off) is the classic cure. The
converse hazard: GPIO2_17 driven low while the module is powered and drives its TX high = two outputs fighting. So RX must be an
input (muxed to the UART) **before** GPIO2_7 rises, and GPIO2_7 must be low **before** GPIO2_16/17 are driven low; TX is muxed only
after power is up (a high TX into an unpowered module feeds it) [D]. This is order (b) of C-29.

**D6 — U7 and an unpowered ALC5686.** With GPIO0_12 = 1 and no VBUS, U7 connects the amplifier input to the outputs of an unpowered
chip: silence, possibly a DC offset step at the switch [D]. With GPIO0_14 = 1, U8's HSD1 leg is high-impedance, so the unpowered
chip is not fed from the bus [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030008-1 | The DAC interface is a separate voltage domain in the board model, with which of (A)/(B)/(C) holds recorded once T.03.001-C settles it; until then software never switches GPIO1_0-1_3 or GPIO2_12/13 to a push-pull function that drives high while the DAC is powered down, and keeps the I2C pins as open-drain I2C or inputs | D1, D3 | 0 · 0 · 0 · 0 | an overstressed or half-powered DAC | WORKING |
| R.030008-2 | The SoC's built-in pull-ups on GPIO2_12/13 stay as they are until T.03.001-C; if the bus pull-ups turn out to go to 1.8 V, the internal ones pull toward 3.3 V through 41 kΩ (≈ 37 µA into the DAC's VL clamp) and must be off while the I2C controller owns the pins | D2 | 0 · ~8 B · one GRF write · saves ≈ 37 µA per pin if off | a small VL back-feed | WORKING |
| R.030008-3 | If T.03.001-C finds no translator (case B or C): the DAC I2C is capped at 100 kHz, I2S stays stopped with its pins low whenever the DAC is off, and the board is reported out of spec | D1 | 0 · 0 · I2C 4× slower (a register write ≈ 0.5 ms) · 0 | a design fault left unmitigated | WORKING (conditional on T.03.001-C) |
| R.030008-4 | DAC power-down order: (1) pop-free audio stop, (2) I2S off and its pins to GPIO output low, (3) I2C idle, (4) GPIO2_2 low. Power-up: GPIO2_2 high, wait ≥ 1.5 ms (t_PUD), I2C, then I2S. GPIO2_2 is never toggled with I2S running (chip-level home: [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md)) | D3; F.030008-10 | 0 · ~40 B · a 1.5 ms wait per power-up · 0 | pops; a half-powered DAC | SETTLED (forced by F.030008-10, D3) |
| R.030008-5 | While Bluetooth is off, nothing may drive UART1A high into the module: the pins are GPIO outputs low (pulls off allowed once driven); a console on that line in a development image accepts the measured back-feed current | D5; F.030008-13 | 0 · ~20 B · 3 writes at boot · saves the 160 µA pull fight and the phantom feed | a phantom-powered Bluetooth chip; 160 µA pull fight; stray bytes taken as Bluetooth commands | SETTLED (forced by D5) |
| R.030008-6 | Bluetooth power order: no driven-low RX against a powered module's TX and no high TX into an unpowered module (D5). The working order (C-29 (b)): up = pins low 100 ms → RX muxed (input) → GPIO2_7 high → TX muxed at once → wait for the module's start (`CV1x`, ≈ 1.3 s; TX is not held low meanwhile, A3.04.07 R.A30407-3); down = TX low → GPIO2_7 low → RX low (chip-level home: [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../04-ac6956c-bluetooth/07-power-and-back-powering.md); link home: C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off) | D5 | 0 · ~30 B · 100 ms low + the module's start wait per power-up · 0 | a fight or a back-powered start | WORKING C-29 |
| R.030008-7 | A card power cycle, if ever implemented: CLKENA = 0, CMD/DAT/CLK to GPIO output low (pulls off), PWREN = 0 ≥ 100 ms, PWREN = 1, ≥ 1 ms, restore pins and pulls, 74 clocks, identify (home: C6.01.12 No reliable card power cycle: re-insertion is the last resort) | F.030008-14; SD spec § 6.4.1.2, § 6.4.2 [S] | 0 · ~60 B · ≥ 101 ms per cycle · 0 | a back-powered card stays half-reset | WORKING (the slot's switch is [U]) |
| R.030008-8 | The Realtek source (GPIO0_12 = 1) is selected only with VBUS present and the amplifier muted / off (home: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back) | D6 | 0 · ~10 B · one VBUS check · 0 | a DC step, silence | SETTLED (forced by F.030008-15, D6) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030008-1 | USB hot-plugged while the Realtek source is selected without VBUS | a state forbidden by R.030008-8 | — |
| E.030008-2 | DAC powered down mid I2C transaction | the unpowered DAC stops acknowledging; with a translator SDA may float to its pull-up level; the controller reports NAK; recovery per A3.00.09 | — |
| E.030008-3 | SoC reset while the DAC is on | GPIO2_2 and the I2S pins fall to pull-downs together: a clean power-down without the pop-free sequence | — |
| E.030008-4 | Loader banner into an unpowered Bluetooth chip at every boot | accepted (the loader is not ours); the first image instructions park UART1A low | T.03.003-B |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030008-1 | UART1A low with pulls off while Bluetooth is off (R.030008-5) | 160 µA pull fight plus the phantom-feed current [U] | 0 · ~8 B · one GRF write · loses the console in product images | medium | T.03.003-B sizes it | C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off |
| O.030008-2 | DAC I2C at 400 kHz (stock) instead of 100 kHz | 4× shorter transactions (a register write ≈ 0.12 ms) | 0 · 0 · 0 · needs the level margin of D2 | medium (field-proven by stock; used by the player at munix@8e4d7b4) | T.03.007-W rise time; T.03.001-C | C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030008-1 | a chip's internal state (half-reset, ignores RESET, garbage, latch-up at worst) | back-powering through its inputs | the chip does not answer or answers wrongly | full power-off of that chip with all its inputs low | R.030008-4 / -5 / -7 |
| C.030008-2 | DAC pin reliability (long term) | continuous clamp current if no translator exists (case C) | none | none | T.03.001-C, then R.030008-3 |

## 8. Protection and security
None specific to domains beyond the pin owner: code that reaches the GRF can create the overstress cases (a push-pull mux on
GPIO2_12/13 or the I2S pins while the DAC is off, a UART high into an unpowered Bluetooth chip); the defence is the single board
module that owns these pins (A3.00.04 R.030004-7) and checked code only. An overstress can persist as damage (the only lasting
effect reachable from software here):
C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good
— which pin settings could damage a chip.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Level translator between SoC and DAC? | T.03.001-C | open SoC H1 ↔ DAC pin 34; both reach U9 ⇒ case (A) | direct continuity ⇒ case (B)/(C), out-of-spec report, R.030008-3 | R.030008-1 / -2 / -3 |
| GPIO2_2 → RESET or regulator EN? | T.03.002-C | regulator EN (supply switch) | RESET directly ⇒ the VIH question D4 | R.030008-4 |
| Cost of UART TX high into the unpowered Bluetooth chip | T.03.003-B | difference ≥ 0.1 mA | no measurable difference ⇒ R.030008-5 cosmetic for current (keeps the command-safety reason) | R.030008-5 |
| IO domain voltages | T.03.004-B | 3.3 V all (or VCC_PMU 1.8 V) | any 1.8 V domain | D2, all IO power figures |
| microSD VDD switched? | T.03.040-C | not switched | switched | R.030008-7 relevance |
| I2C rise time on the DAC bus | T.03.007-W | within 300 ns at 400 kHz | slower | O.030008-2 |

## 10. Cross-links
- [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../../physics/04-buses-and-signals/08-io-pads.md) — the pad physics behind D2.
- [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../../physics/04-buses-and-signals/09-back-powering.md) — the law behind D3 and D5.
- [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../../chip/06-grf/06-io-domains.md) — the SoC's IO domains and thresholds.
- [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../01-cs43198-dac/02-interfaces.md) — the DAC's pin limits.
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../04-ac6956c-bluetooth/07-power-and-back-powering.md) — the module's side of D5.
- [A3.06.04 microSD slot and card detect](../06-microsd-cards/04-slot-and-detect.md) — the slot and its supply.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the switch leg that isolates the ALC5686.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — how USB DAC mode hands the audio path over.
- C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off — the Bluetooth power order in the link layer.
- R1.05.01 Fact-level corrections — corrections to the hardware notes from this page.
- R2.01.03 Board continuity tests (C) — T.03.001-C and the other continuity checks.
- [A3.00.09 Signal integrity](09-signal-integrity.md) — the I2C pull-ups and rise times.
- [A3.00.14 Control surface (every electrical lever)](14-control-surface.md) — the levers these domains constrain.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:spec-platform` | AP30 project notes: platform, peripherals and power specification (private, summarised on the AP30 site) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `DS:SGM7227-B.2` | SG Micro SGM7227 data sheet Rev B.2 (April 2024), sha256 e4ccbe9e…ec591 |
