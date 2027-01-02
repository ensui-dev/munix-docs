# A1.04.09 Back-powering: current through ESD diodes into an unpowered chip

> A1.04.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What happens when a pin drives a level above the supply of the chip it connects to, in particular when that chip is unpowered,
and which boundaries on this board are exposed?
**Answer.** Every CMOS pin has protection diodes to its own supply and ground. A pin driven more than a diode drop (≈ 0.6 V) above that supply
conducts into it: the input leaves its recommended range, the unpowered chip is **partly powered through its inputs** (undefined state, a
failed power-on reset, possible latch-up when its real supply returns), and a standing current flows. On the AP30 the exposed boundaries are:
the **CS43198's digital interface, a VL domain (1.66-1.94 V; pins recommended within VL ± 0.3 V)**, against SoC I2S1A pins that share a domain
with the microSD bus and are therefore **3.3 V**: a direct connection would push ≈ 10-30 mA per pin into the DAC's VL clamp (the absolute
maximum allows ±10 mA), so a level translator (U9 `4576`) is the most likely build, but the level of the SoC-side lines stays [U]; the UART TX
into the powered-down Bluetooth chip; the microSD slot if its supply is ever cut; the ALC5686 (VBUS-powered) behind the analog switch and the
source selector. So: never drive an unpowered chip's pins high; power down with inputs low first, power up supply first.
**Status:** law [V] (CS43198 limits) + [S] (CMOS practice); board instances [U] (T.01.410-C, T.01.411-C, T.03.158-W, T.01.413-B).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010409-1 | Every CMOS pin has ESD protection diodes to its own supply and ground; a pin driven above its supply by more than a diode drop (≈ 0.6 V) conducts into that supply, limited only by the driver's output resistance. Effects: the pin leaves its rated range; back-powering (undefined state, latch-up when the real supply returns); standing leakage. | [S] | TI SCBA004; general CMOS practice |
| F.010409-2 | CS43198 VL ("typically +1.8 V") and VD, VA, VCP: 1.66-1.94 V **recommended** (t3-2, "functional operation is guaranteed within these limits"); VL-domain pins −0.3 V to VL + 0.3 V is the **recommended** range (t3-2). The **absolute maximum** table gives supplies ≤ 2.33 V and an input current of ±10 mA for any pin except supplies; transient currents up to ±100 mA on the analog input pins do not cause SCR latch-up (t3-3 note 1). VL domain = ADR, SCL, SDA, SCLK1, LRCK1, SDIN1, SCLK2/LRCK2/SDIN2, CLKOUT, XTI/MCLK, XTO. Ambient −20…+70 °C recommended. (home: [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)) | [V] | CS43198 DS1156F2 t1-1, t1-2, t3-2 p. 12, t3-3 p. 13 |
| F.010409-3 | CS43198 RESET, INT and HP_DETECT are in the VP domain (3.0-5.25 V); the datasheet gives no VIH for RESET. | [V] / [V absence] | CS43198 DS1156F2 t1-1, t3-11 |
| F.010409-4 | CS43198 power-down order: after RESET is asserted, VA/VCP/VL/VD may be removed in any order; VP last. t_PUD ≥ 1.5 ms after RESET release. (home: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)) | [V] | CS43198 DS1156F2 § 5.2, t3-20 |
| F.010409-5 | "Off configuration: Clock/data lines held low; RESET = LOW; VA = VD = VL = 0 V, VCP = 0 V, VP = 3.6 V." | [V] | CS43198 DS1156F2 t3-17 note 1 |
| F.010409-6 | SoC I2S1A pins (GPIO1_0-1_3) are in IO2 with the microSD bus (GPIO1_5-B2); the DAC's I2C pins on the SoC (GPIO2_12/13) are in the PMU domain with POWERHOLD, PLAYON, the Bluetooth UART and the RTC bus. (home: [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../../chip/06-grf/06-io-domains.md)) | [V prelim] | RKNanoD DS V1.8 t2-2 |
| F.010409-7 | The SD host has no 1.8 V signalling (no UHS, no CMD11); an SD card signals at its VDD (2.7-3.6 V) until a CMD11 switch, which never happens here; card VIH ≈ 0.625·VDD ≈ 2.06 V. | [V absence] / [S SD301] | RKNanoD TRM V1.0 ch. 10 (SDMMC); SD Physical Layer Simplified Specification 3.01 § 6.6 |
| F.010409-8 | U9 `4576` / `2610U`, QFN-16, sits between Y2 and U4 (the DAC); role unknown. (home: [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md)) | [M photo] / [U] role | board photographs |
| F.010409-9 | The DAC answers reliably at 100 kHz on the device and in the field at 400 kHz; after powering the DAC through the stock line order the first ID read timed out, later reads after a controller reset worked. With GPIO2_2 low the DAC NAKs and later returns with reset values. | [M REC:M7a 2026-11-30 R1, one unit] | REC:M7a |
| F.010409-10 | Stock drives UART1A TX/RX low whenever the Bluetooth module is off and during power-down; the boot loader prints its banner on UART1A TX at every boot; munix@8e4d7b4 drives GPIO2_16/17 low while the module is unpowered. | [V stock V1.7.8 code] / [S loader notes] / [V code] | stock firmware (analysed); [B2.00.01 The stock loader as a function, and the state it leaves](../../startup/02-loader/01-loader-as-a-function.md); munix@8e4d7b4:boards/ap30/base/board.c:16-21 |
| F.010409-11 | The ALC5686 takes all rails from VBUS (pin 44): unpowered without USB. Its USB pins reach the connector only through the SGM7227's HSD1 leg; with GPIO0_14 = 1 that leg is off and high-impedance (power-off leakage ≤ 1 µA). Its headphone outputs run towards U7 (selected by GPIO0_12). (homes: [A3.03.02 ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](../../board/03-alc5686-usb-audio/02-pins-reset-power.md), [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md)) | [V prelim] / [V] / [M photo] | ALC5686-CG Rev 0.10 (pinout); SGM7227 DS Rev B.2 p. 4; board photographs |
| F.010409-12 | Whether the microSD slot's VDD is switched is unknown; no switch seen on the board. SD spec: while VDD is off, drive CMD/DAT/CLK low (or high-Z without pull-ups) and keep VDD < 0.5 V for ≥ 1 ms. (home: [A3.06.04 microSD slot and card detect](../../board/06-microsd-cards/04-slot-and-detect.md)) | [U] board / [S SD301] | SD Physical Layer Simplified Specification 3.01 § 6.4.1.2, § 6.4.2 |
| F.010409-13 | Latch-up (a parasitic thyristor conducting supply to ground) is triggered by a pin beyond its rails (the JESD78 ±100 mA trigger class) and cleared only by removing power; with USB present POWERHOLD cannot remove it (the power latch holds the board on VBUS). (home: [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](../05-esd-latchup-emc/02-latch-up.md)) | [S] / [S EVK] latch | JESD78; [A3.11.01 Power key and the power latch](../../board/11-power-key-and-latch/01-latch-circuit.md) |

## 3. Derivation

### 3.1 The SoC side of the DAC interface is 3.3 V
microSD on IO2 at default / High Speed signalling requires IO2 at 3.3 V (a 1.8 V output cannot meet a 3.3 V card's VIH ≈ 2.06 V, F.010409-7);
so **VCC_2 = 3.3 V** and the I2S1A outputs (same domain, F.010409-6) swing 0-3.3 V [D]. *Breaks if* the slot is never used at 3.3 V signalling
(it always is, F.010409-7).

### 3.2 A direct connection would violate the DAC's limits
The DAC's SCLK1/LRCK1/SDIN1 are recommended at most VL + 0.3 ≈ 2.1 V (F.010409-2). Connected directly, each pin clamps into VL with
I ≈ (3.3 − 1.8 − 0.6) V / R_out; with an SoC driver of a few tens of ohms [U] that is **≈ 10-30 mA per pin**, at or beyond the ±10 mA absolute
maximum: a design error a board maker would not ship knowingly [D]. Hence, in order of likelihood: **(A)** a level translator (U9; 4 channels
fit SCLK, LRCK, SDIN + a spare or MCLK); **(B)** VL fed from 3.3 V (beyond the 2.33 V absolute maximum: unlikely); **(C)** series resistors
limiting the clamp current (1 kΩ: (3.3 − 2.4)/1k ≈ 0.9 mA into VL) — inside ±10 mA but outside the recommended range, and it back-powers VL
when the DAC is off. Until T.01.410-C answers, the level of the SoC-side lines is [U] ([A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md)).

### 3.3 The I2C pair
Open drain: the SoC only pulls low; the high level is set by the external pull-ups. Pull-ups to 1.8 V: the DAC in spec, the SoC reads 1.8 V
against Vt+ max 1.86 V (works typically, not guaranteed). Pull-ups to 3.3 V: DAC pins at 3.3 V (outside the recommended range), clamp current
(3.3 − 2.4)/R_p ≈ 0.2 mA at 4.7 kΩ (inside ±10 mA) but it back-powers VL. VCC_PMU at 1.8 V would make the bus clean but make POWERHOLD, PLAYON,
the Bluetooth UART, panel reset and RTC all 1.8 V signals [U] ([A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md) § 3.2).

### 3.4 DAC power-off with inputs still driven
If GPIO2_2 switches the 1.8 V supply: any SoC pin still driving or pulling high into VL (I2S at 3.3 V without a translator, I2C pull-ups on a
non-switched rail) feeds the unpowered VL rail through the ESD diodes; the DAC can sit half-powered; the datasheet's order (F.010409-4) and off
configuration (F.010409-5, lines held low) assume no such feed. The device behaviour (NAK, then reset values, F.010409-9) is consistent with a
clean power-down: on one unit any feed is too weak to keep the logic alive [M, D]. A translator whose DAC-side supply follows GPIO2_2 isolates
both sides (typical translators go high-Z on an unpowered side [S]).

### 3.5 RESET in the VP domain
If GPIO2_2 drives RESET directly, a 3.3 V high must exceed a threshold referenced to VP (up to 4.35 V on a full cell, 5 V class with USB through
the power path). No VIH is given (F.010409-3); a CMOS threshold ≈ 0.5·VP ≈ 2.2-2.5 V would be met, a 0.7·VP (3.0-3.5 V) would not [D]. The
device behaviour (the DAC comes and goes with GPIO2_2) suggests the threshold is met or GPIO2_2 drives a regulator enable [M]; T.01.411-C
decides.

### 3.6 The Bluetooth chip
TX idle high into an unpowered module: I_inj = (V_OH − V_f − V_DD,module)/R_path; with a 3.3 V push-pull driver the module's rail can rise to
≈ 2.7 V if it draws little: half-powered, its POR may fail, latch-up risk (typically 5-10 mA per pin injection limit [S]; the AC6956C states
only −0.3 … VDDIO + 0.3 V), drain [D]. The loader's banner does this for tens of ms at every boot (survived by every unit: it bounds short
exposure only). Detailed in [A1.04.05 UART electrical: oversampling tolerance, idle level, and framing by silence](05-uart-electrical.md) § 3.3.

### 3.7 The ALC5686 and the source selector
With GPIO0_14 = 1 the ALC5686's USB leg is high-Z: the unpowered chip is not fed from the bus. With GPIO0_12 = 1 and no VBUS, U7 connects the
amplifier input to the outputs of an unpowered chip: silence, possibly a DC step at the switch [D]. So the Realtek source is selected only with
VBUS present and the amplifier muted.

### 3.8 microSD power cycling
If a slot power cycle is ever implemented, the SoC's built-in pull-ups to VCC_2 would feed the card while VDD is off; the SD spec asks for the
lines low or high-Z without pulls and VDD < 0.5 V for ≥ 1 ms (F.010409-12).

### 3.9 Consequence of back-powering, in general
A back-powered chip can sit half-reset, ignore its RESET or produce garbage (latch-up at worst) [S]: it looks like a dead peripheral until a real
power cycle with all inputs low. Latch-up is cleared only by removing power (F.010409-13).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010409-1 | Never drive an unpowered chip's pins high: DAC off ⇒ its I2S/I2C/RESET lines low; Bluetooth off ⇒ UART1 TX low (or input without pull). The orders: [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md), C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off. | § 3.4, § 3.6; F.010409-5 | RAM 0 · code ≈ 20 B per chip [D] · cycles: a few GPIO stores per power-down · battery: saves the injection current (tens of µA to mA) | half-powered chips, POR failure, latch-up, drain | SETTLED (forced by F.010409-1, F.010409-5) |
| R.010409-2 | The DAC interface is a separate voltage domain; until the translator question is settled, GPIO1_0-1_3 and GPIO2_12/13 are never switched to a push-pull function that drives high while the DAC is down, and the I2C pins stay open-drain I2C or inputs. The board model: [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md). | § 3.2-3.3 | RAM 0 · code 0 · cycles 0 · battery 0 | 3.3 V into a 1.8 V part | PENDING T.01.410-C |
| R.010409-3 | If there is no translator (case B or C): I2C capped at 100 kHz, I2S stopped and its pins low whenever the DAC is off, and the board reported as out of spec. The response: [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md). | § 3.2 | RAM 0 · code 0 · cycles: a 4× slower DAC bus (≈ 0.57-0.68 ms per access) · battery 0 | continuous overstress | PENDING T.01.410-C |
| R.010409-4 | DAC power-down order: pop-free audio stop → I2S off, pins GPIO low → I2C idle → GPIO2_2 low. Power-up: GPIO2_2 high, wait ≥ 1.5 ms (t_PUD), I2C, then I2S. GPIO2_2 never toggles with I2S running. The sequence: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md), C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier. | § 3.4; F.010409-4 | RAM 0 · code ≈ 60 B [D] · cycles: a 1.5 ms wait per DAC start (sleeping) · battery 0 | back-fed VL; pops; a DAC that does not reset | SETTLED (forced by F.010409-4, F.010409-5) |
| R.010409-5 | Bluetooth power order: pins low, BT_EN high, wait the module's start time, then mux the UART; reverse on power-down. The sequence: C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off. | § 3.6 | RAM 0 · code ≈ 40 B · cycles: the module's start wait (sleeping) · battery 0 | the module starts fed through RX | SETTLED (forced by F.010409-1) |
| R.010409-6 | A microSD power cycle (if ever built): CLKENA = 0, CMD/DAT/CLK GPIO low with pulls off, PWREN = 0 ≥ 100 ms, PWREN = 1, ≥ 1 ms, restore pins and pulls, 74 clocks, identify. The recovery: C6.01.05 Recovery from an uncertain card state. | § 3.8 | RAM 0 · code ≈ 100 B [D] · cycles: ≥ 101 ms per cycle (sleeping) · battery 0 | a card fed through its pins; no clean reset | WORKING |
| R.010409-7 | The Realtek source (GPIO0_12 = 1) only with VBUS present and the amplifier muted. The hand-over: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back. | § 3.7 | RAM 0 · code ≈ 10 B · cycles: one VBUS read · battery 0 | a DC step into the amplifier; silence | SETTLED (forced by F.010409-11) |
| R.010409-8 | A chip that stops answering is power-cycled with all its inputs low before being declared dead. The fault path: C10.05.02 Faults of the other chips, each on its own. | § 3.9 | RAM 0 · code ≈ 40 B per chip · cycles: one power cycle (ms, sleeping) · battery 0 | a recoverable chip treated as dead | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010409-1 | USB hot-plug while the Realtek source is selected with no VBUS | a forbidden state (R.010409-7) | — |
| E.010409-2 | DAC powered down mid I2C transaction | NAK; SDA may float to the pull-up level; recovery ([A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md)) | — |
| E.010409-3 | SoC reset while the DAC is on | GPIO2_2 falls (pull-down), the I2S pins fall to their pull-downs: a clean power-down without the pop-free sequence; a click is possible if the amp enable did not fall first (both pulled down: the order is undefined at ns scale) | — |
| E.010409-4 | Loader banner into the unpowered Bluetooth module | unavoidable, short | — |
| E.010409-5 | RTC supply drops while the SoC runs | its SDA/SCL clamp into it: harmless at I2C currents | — |
| E.010409-6 | Panel (IOVCC [U]) stays powered while the system runs and sleeps by command | no rule beyond the panel's sequences | T.01.413-B |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010409-1 | UART1A low with the pull off while the module is off (instead of a console idling high) | battery: the injection current (tens of µA to mA) + 160 µA of pull fight [D]; sized by T.03.158-W | RAM 0 · code 0 · cycles 0 · battery: the gain; no console in product builds | C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010409-1 | a chip's internal state (DAC, Bluetooth module, card) | half-powered through its inputs; POR fails; half-reset | the chip does not answer or answers wrongly | power-off of that chip with all inputs low | R.010409-1, -4, -5, -6 |
| C.010409-2 | chip silicon | latch-up from a pin beyond its rails | current draw, heat, a dead function; abnormal drain (cell voltage slope beyond the model) | only power removal (impossible with USB present) | R.010409-1 |

## 8. Protection and security

Self-harm by software is the relevant class: output contention and back-powering are reachable by any code that can write GRF/GPIO (no MPU).
Containment: the board's pin table with allowed directions and levels, enforced by the pin driver ([A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md)
R.010408-8); only the kernel writes those registers. No attacker advantage beyond denial of service and wear (C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good). Residual: kernel
bugs. Persistence: latch-up damage can be lasting; a half-powered state ends at the next real power cycle.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Level translator between SoC and DAC? | T.01.410-C: continuity, power off, SoC ball H1 (I2S1A_SCLK) ↔ CS43198 pin 34 (SCLK1) | open; both reach U9 → case A | direct continuity → case B/C: report, R.010409-3 | R.010409-2, R.010409-3 |
| GPIO2_2 → DAC RESET or regulator enable? | T.01.411-C: continuity B4 ↔ DAC pin 28 and ↔ EN of U12/U15/U16 | regulator EN | RESET pin directly: check the VIH question (§ 3.5) | R.010409-4 |
| Cost / effect of TX high into the unpowered Bluetooth chip | T.03.158-W | ≥ 0.1 mA / hundreds of mV on module VDD | no difference | the size behind R.010409-1 |
| IO domain voltages | T.01.413-B | 3.3 V on all | a 1.8 V domain | § 3.1, § 3.3 |

## 10. Cross-links

- **Up:** [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md) — the pad's diodes and pulls; [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](../05-esd-latchup-emc/02-latch-up.md) — the latch-up mechanism and why only power removal
  clears it.
- **Down:** [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) — the board's voltage domains and the translator question; C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off — the Bluetooth module's power order;
  [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) — the DAC's interface pins and their domains; C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the USB-DAC hand-over and source select; C6.01.05 Recovery from an uncertain card state — storage
  recovery that may power-cycle a card; [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — the pin states the start stage sets at entry.
- **Sideways:** [A1.04.05 UART electrical: oversampling tolerance, idle level, and framing by silence](05-uart-electrical.md) — the idle-high TX case in detail; [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md)
  — where the I2C pull-ups go; R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path — the mute-line conflict.

## 11. Sources

- CS43198 DS1156F2 t1-1, t1-2, t3-2 p. 12, t3-3 p. 13, t3-11, t3-17, t3-20, § 5.2; RKNanoD DS V1.8 t2-2, t3-3 (preliminary); RKNanoD TRM V1.0
  ch. 10; ALC5686-CG Rev 0.10 (preliminary); SGM7227 DS Rev B.2; AC6956C DS V1.1 t2-1.
- SD Physical Layer Simplified Specification 3.01 § 6.4.1.2, § 6.4.2, § 6.6 (not held: [S SD301]); JEDEC JESD78 (latch-up); TI SCBA004.
- Device record REC:M7a (munix@8e4d7b4: tests/results/); munix@8e4d7b4: boards/ap30/base/board.c:16-33.
