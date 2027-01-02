# A3.00.04 Pin table (board view)

> A3.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** for every one of the 56 bonded LFBGA121 pins: what is it wired to, in which IO domain, with which pad pull, what
level is safe when software is absent, who owns it, and which pins must never be touched?
**Answer:** all 56 bonded pins have a known or suspected use except EMMC_PWREN / EMMC_RSTN (GPIO0_0 / GPIO1_11) and the four
eMMC D4-D7 stubs. The **pad pulls define the board's safe states** (mute up, amplifier / DAC / Bluetooth / POWERHOLD down, USB
switch up, source select up); silence with software absent rests on GPIO1_4 = 0 and GPIO2_2 = 0, never on GPIO2_1 (it reads 0 at
the loader's hand-over). The never-touch list is GPIO0_14 and GPIO1_0 outside USB DAC mode, plus any non-GPIO function on the
power pins GPIO2_5 / 2_6 and the charger STAT GPIO2_3. This is the **electrical** view; the register-level ownership (IOMUX /
PULL / DR / DDR fields, danger class) lives in A2.06.03.
**Status:** WORKING; GPIO2_1's place OPEN C-2; GPIO2_14's level OPEN C-19; what a watchdog reset keeps OPEN C-21; the USB DAC
mode exception (open decision).


## 2. Facts
The SoC's pad facts used by this table are the SoC's own (A2.06.02, A2.06.06; RKNanoD DS V1.8 table 2-2 ball information, table
2-8 IO types, table 3-3 DC characteristics; TRM V1.0 GRF pull registers): the pull direction is fixed per pad (software only
enables or disables it); GRF pull bit 0 = on (reset value), 1 = off; every GPIO resets to input with its pull on; there is no
drive-strength or slew register. Pulls at 3.3 V: up 33 / 41 / 62 kΩ, down 33 / 42 / 68 kΩ (min / typ / max); at 1.8 V: up 67 / 93 /
152 kΩ, down 64 / 92 / 170 kΩ. IO domains: **PMU** (VCC_PMU, C4) = all GPIO2 + XIN/XOUT + RESET; **IO0** (VCC_0, E9/F9) =
GPIO0_A0-B2 (eMMC bank); **IO1** (VCC_1, D7) = GPIO0_B3-D1 (detects, GPIO0_12, GPIO0_14, LCD); **IO2** (VCC_2, G4/H4) =
GPIO1_A0-B3 (I2S1A, GPIO1_4, microSD). Each domain is of the 3.3 V or the 1.8 V class; which one on this board is [U]
(T.03.004-B); IO2 must be 3.3 V because of the microSD bus (A3.00.08).

| F-id | pin / ball | domain | pad pull | board connection and use | level with software absent | safe? | owner (register view: A2.06.03) | mark | source key |
|---|---|---|---|---|---|---|---|---|---|
| F.030004-1 | GPIO2_6 / A1 | PMU | down | POWERHOLD into the regulator-enable diode-OR; JTAG0 TRST | low = "do not hold" (power follows key / VBUS) | yes | power (kernel core) | [V stock V1.7.8; S loader notes; M REC:M5b 2026-11-29] | `STOCK:V1.7.8` · `NOTES:loader-recovery` · `REC:M5b` |
| F.030004-2 | GPIO2_5 / A2 | PMU | down | PLAYON = wheel push, also in the enable OR; starts the external ~8 s cut; JTAG0 TDO | low = not pressed | yes | power / input | [M REC:M5 2026-11-29]; stock's own pull state: two traces of its set-up disagree; the pin reads clean with the pull off, so an external pull-down exists | `REC:M5` |
| F.030004-3 | GPIO2_4 / A3 | PMU | down | backlight PWM0 (15 kHz in stock); JTAG0 TDI | low = dark | yes | display | [V stock V1.7.8; M REC:M4, run date not stated] | `STOCK:V1.7.8` · `REC:M4` |
| F.030004-4 | GPIO2_1 / A5 | PMU | **up** | mute line (1 = wired output muted, the DAC unaffected; does not silence the Bluetooth path) C-2 | high = muted by the pad pull, **but reads 0 at the loader's hand-over** (cause open: the GPIO2 pulls switched off, an external pull-down, or a misread pull direction; T.03.015-W) | not by itself | audio | [M REC:M7b 2026-11-30 run R1; M REC:T36 2026-12-31 setting 3; M REC:M7a 2026-11-30 hand-over] | `REC:M7b` · `REC:T36` · `REC:M7a` |
| F.030004-5 | GPIO2_2 / B4 | PMU | down | CS43198 supply or RESET | low = DAC off | yes | audio | [M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3] | `REC:M5` · `REC:M7a` |
| F.030004-6 | GPIO2_3 / B1 | PMU | up | charger STAT (open drain, low while charging; 0 = charging, 1 = not charging) | high (pull-up) | yes; the alternate functions PWM1 / CLK_OBS / EBC_GDPWR1 would drive it | power | [M REC:M5 2026-11-29] | `REC:M5` |
| F.030004-7 | GPIO2_7 / C3 | PMU | down | Bluetooth module power / enable; its alternate function is PMU_IDLE (ball C3 "PMU_IDLE/GPIO2_A7"): a stray IOMUX write makes the module's enable follow the PMU idle signal (hazard home A3.04.07) | low = Bluetooth off | yes | bluetooth | [V stock V1.7.8; V RKNanoD DS V1.8 table 2-2 ball C3] | `STOCK:V1.7.8` · `DS:RKNANOD-1.8` |
| F.030004-8 | GPIO2_0 / B5, GPIO2_9 / C5 | PMU | up / up | wheel phases A / B; contacts to ground; stock and MUNIX disable the pulls and still count cleanly ⇒ external pull-ups exist | high | n/a (inputs) | input | [M REC:M5 2026-11-29; D from the clean count with pulls off] | `REC:M5` |
| F.030004-9 | GPIO2_8 / A6 | PMU | up | second "detect" input polled with GPIO0_13; not the 4.4 mm detect; reads 1 always (also with stock's pull off) | high | n/a | audio / jack | [M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3] | `REC:M5` · `REC:M7a` |
| F.030004-10 | GPIO2_10 / D5, GPIO2_11 / E5 | PMU | up / up | RTC I2C0A SCL / SDA; external pull-up strength [U] | bus high | yes | rtc / i2c0 | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030004-11 | GPIO2_13 / C1, GPIO2_12 / C2 | PMU | up / up | CS43198 I2C1C SCL / SDA (the DAC's VL = 1.8 V domain, A3.00.08); also JTAG1 TCK/TMS and UART0A | bus high | see A3.00.08 | audio / i2c1 | [V stock V1.7.8 (DAC on I2C1 route C)] | `STOCK:V1.7.8` |
| F.030004-12 | GPIO2_14 / B3 | PMU | up | unknown output (stock: high at music start, low ~0.5 s after the track starts); JTAG0 TMS; no audible effect | high by the pull, but reads 0 at the loader's hand-over | neutral (TAP hazard, A3.00.06) C-19 | unknown [U] | [V stock V1.7.8; M REC:M7b 2026-11-30 run R1; M REC:M7a 2026-11-30 hand-over] | `STOCK:V1.7.8` · `REC:M7b` · `REC:M7a` |
| F.030004-13 | GPIO2_15 / A4 | PMU | up | panel reset, active low; JTAG0 TCK | high = panel out of reset | neutral | display | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030004-14 | GPIO2_16 / D2, GPIO2_17 / D3 | PMU | up / up | UART1A TX / RX to the JieLi chip; the loader banner and stock's crash dump go out on TX | high (pull-up) into a possibly unpowered Bluetooth chip | **no** while Bluetooth is off (back-powering, A3.00.08) | bluetooth | [V stock V1.7.8; S loader notes] | `STOCK:V1.7.8` · `NOTES:loader-recovery` |
| F.030004-15 | GPIO0_0 / H10 | IO0 | down | EMMC_PWREN; whether the SD NAND supply follows it is [U]; PWREN = 1 at entry | low | [U] | storage | [M REC:M6a 2026-11-30; U supply] | `REC:M6a` |
| F.030004-16 | GPIO0_1-0_6 (G11, G10, F10, F11, D9, E10) | IO0 | down (A1) / up (others) | SD NAND CLK, CMD, D0-D3 (4-bit SD 2.0) | — | bus pulls required (SD 10-100 kΩ) | storage | [V stock V1.7.8; M REC:M6a 2026-11-30; S SD spec pull range] | `STOCK:V1.7.8` · `REC:M6a` · `SPEC:SD-PL-3.01` |
| F.030004-17 | GPIO0_7-0_10 (C10, D10, D11, E11) | IO0 | up | eMMC D4-D7 routed to the empty U2b footprint = open stubs | high (pull) | yes only with the pull on | storage | [M photo; D] | `BOARD:recon` |
| F.030004-18 | GPIO0_11 / B6 | IO1 | up | microSD detect, active low | high = no card | n/a | card driver | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030004-19 | GPIO0_12 / C6 | IO1 | **up** | audio source select (1 = away from the DAC path, the ALC5686 side) | high = Realtek side selected, amplifier off by its own pull ⇒ silent | yes (silent through GPIO1_4) | audio | [M REC:M7b 2026-11-30 run R1] | `REC:M7b` |
| F.030004-20 | GPIO0_13 / B7 | IO1 | up | 3.5 mm detect, 1 = plugged | — | n/a | audio / jack | [M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3] | `REC:M5` · `REC:M7a` |
| F.030004-21 | GPIO0_14 / A7 | IO1 | **up** | USB data switch U8 select (1 = USB to the RKNanoD) [inferred by polarity, A3.00.03 D2] | high = RKNanoD on the USB lines | **yes, recovery depends on it** (loader mode needs the lines) | USB (boot) | [V stock V1.7.8; M loader state reads 1] | `STOCK:V1.7.8` · `NOTES:loader-recovery` |
| F.030004-22 | GPIO0_15-0_25 (B8, B9, C8, A8-A11, B10, B11, C9, C11) | IO1 | up | LCD i8080 CS, WR, RS, D0-D7 to J1 | high | neutral | display | [V stock V1.7.8; V EVK schematic] | `STOCK:V1.7.8` · `EVK:rknanod` |
| F.030004-23 | GPIO1_0 / G1 | IO2 | down | I2S1A CLK (MCLK out) by stock's mux, or a GPIO "charge control" [U]: stock drives it high when charging starts and low in USB DAC mode; charging works without it; the DAC plays on with it held high | low | [U role] | audio / board (**never touch as GPIO**, board file) | [V stock V1.7.8; M REC:T24 2026-12-27] | `STOCK:V1.7.8` · `REC:T24` |
| F.030004-24 | GPIO1_1 / J3, 1_2 / H1, 1_3 / J2 | IO2 | down | I2S1A LRCK, SCLK, SDO to the CS43198 (level question: A3.00.08) | low | yes | audio | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030004-25 | GPIO1_4 / J1 | IO2 | down | output-stage (RT6863) enable; the Bluetooth tap lies behind it: with GPIO1_4 low the speaker gets "static, the tone hardly there", measured −52 to −60 dB below GPIO1_4 high with both Bluetooth gates open — no mute on that path | low = wired output silent | yes (wired path) | audio | [M REC:M7b 2026-11-30 run R1; M REC:T36 2026-12-31 setting 2; M REC:T37B 2027-01-01 item 2] | `REC:M7b` · `REC:T36` · `REC:T37B` |
| F.030004-26 | GPIO1_5-1_10 (E4, F4, G3, F2, F3, G2) | IO2 | up | microSD CMD, CLK, D0-D3 | high | pulls required | card driver | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030004-27 | GPIO1_11 / H11 | IO0 | down | EMMC_RSTN function; whether wired [U]; stock leaves it an input with its pull **off** (may float) | — | pull on proposed | storage | [V stock V1.7.8; U wiring] | `STOCK:V1.7.8` |
| F.030004-28 | unbonded pads GPIO0_D2-D7, GPIO1_B4-D7, GPIO2_C2-D7 | — | — | no ball: defined only by their pull | rail via pull | only with the pull on | nobody | [V munix@8e4d7b4:boards/ap30/board.toml `[board.bonded]`; V RKNanoD DS V1.8 table 2-2] | `CODE:munix@8e4d7b4` · `DS:RKNANOD-1.8` |
| F.030004-29 | SARADC ch0 / ch1 / ch2-7 | ADC | — | battery divider / key ladder / unknown (ch2-7 free on the reference board's header; static values never recorded) | — | — | power / input | [V stock V1.7.8; V EVK schematic] | `STOCK:V1.7.8` · `EVK:rknanod` |
| F.030004-30 | RESET / B2 | PMU | down | NPOR: what drives it is [U] | — | — | — | [V RKNanoD DS V1.8 table 2-2 ball B2; U driver] | `DS:RKNANOD-1.8` |
| F.030004-31 | VBUS / K4 | — | — | USB VBUS sense (5 V absolute maximum: the SoC's fact, A2.20.06); seen by software only as GRF_SOC_USB_STATUS bit 1 | — | — | usb | [V RKNanoD DS V1.8 table 3-1; M REC:M5 2026-11-29] | `DS:RKNANOD-1.8` · `REC:M5` |
| F.030004-32 | the board file's never-touch list | — | — | the board file lists GPIO0_14 and GPIO1_0 as never-touch; the I2S driver muxes only GPIO1_1..1_3 and leaves GPIO1_0 alone (the DAC runs on its own crystal) | — | — | — | [V munix@8e4d7b4:boards/ap30/board.toml `[board.never_touch]`; V munix@8e4d7b4:soc/rknanod/i2s/i2s.c:34] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**Claim D1 — "silent at reset".** With software absent every pin is an input with its pad pull. Then mute = 1 by the pull (but
measured 0 at the loader's hand-over, cause open: T.03.015-W), amplifier enable = 0, DAC supply / reset = 0, source = away from the DAC path
(pull-up), Bluetooth = off, POWERHOLD = low. The wired analog path is off at least twice over (DAC off, amplifier off) [D from
F.030004-4 / -5 / -19 / -25]. Any reset, crash or hang that leaves the pins as inputs is silent. A hang that leaves the pins
**driven** keeps the last driven state: that is the case software must design for (A3.00.06). Breaks if: GRF pull bits survive a
reset while GPIO direction resets and software had switched a safety pull off (then the pin floats) — hence R.030004-2 and C-21. The
watchdog keeps the GRF and GPIO2 (REC:T40), so this case is left only for pins on GPIO0/1.

**Claim D2 — pull-fight current of a driven safety pin.** I = V_CCIO / R_pull, with the SoC's pull figures (A2.06.06): a pin
driven against a pull-down at 3.3 V draws 3.3 V / 42 kΩ = 79 µA typ (49-100 µA over 68-33 kΩ); against a pull-up 3.3 V / 41 kΩ =
80 µA typ; worst 3.6 V / 33 kΩ = 109 µA; at 1.8 V 1.8 / 93 kΩ = 19 µA [D]. Safety pins driven against their pull while playing:
POWERHOLD, mute, DAC power, amplifier enable, source select (and Bluetooth enable when used) ≈ 0.4-0.5 mA. The full sum while
playing with the screen off ≈ 0.8-1.7 mA at the IO rails, ≈ 1.2 mA with typical LCD data (table in A3.00.10). All at 3.3 V IO; if a domain runs at 1.8 V its pull currents scale × 0.24 (19 against 79-80 µA) and its switching currents × 0.55
(I = C·V·f; switching power × 0.30).

**Claim D3 — floating inputs cost current and can toggle.** A CMOS input near mid-rail turns on both input transistors (tens
of µA to > 1 mA) and may oscillate; the Schmitt inputs (hysteresis typ 0.5 V: Vt+ 1.36 / 1.6 / 1.86 V, Vt− 0.93 / 1.09 / 1.3 V at
3.3 V, the SoC's table 3-3) stop oscillation but not the through current [S TI SCBA004 for the mechanism; D]. So an unbonded
pad, an eMMC stub or an undriven input with its pull off is a defect [D].

**Claim D4 — why DR before DDR.** The GPIO block has separate data (DR) and direction (DDR) registers (TRM V1.0 ch. 19, A2.07.01).
Writing DDR = out first drives the old DR value for the bus cycles until DR is written; for a safety pin that can be the wrong
level (e.g. the mute released for a few hundred ns). Writing DR first, then DDR, never shows a wrong level [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030004-1 | Software never disables the pull of an unbonded pad, an eMMC D4-D7 stub, SD CMD/DAT, or any input without an external driver; the board description lists per pin "pull required / allowed off / must stay on" | D3; F.030004-16 / -17 / -26 / -28 | 0 · ~1 B of board data per pin · 0 · 0 (a pull on an undriven input draws nothing) | through current, noise, random toggles | SETTLED (forced by D3, F.030004-28) |
| R.030004-2 | Software keeps the pad pull on for those of POWERHOLD, mute, DAC power, amplifier enable, source select, USB switch and Bluetooth enable that sit on GPIO0/1, also while driving them, until T.03.015-W shows what a watchdog reset leaves in GPIO0/1 (GPIO2 pins keep their driven level, REC:T40) | D1; C-21; A3.00.06 | 0 · 0 · 0 · ≈ 0.4-0.5 mA while playing (D2) [D] | a floating safety pin after a watchdog reset that keeps GRF but resets GPIO: power drop, unmuted pop, random USB side | OPEN C-21 |
| R.030004-3 | A pad pull may be turned off only on a pin that stays driven and is not a safety pin (UART1A while Bluetooth is off and driven low, the LCD bus once the VOP owns it, I2S1A while I2S drives it, GPIO2_14); each driven pin against its pull costs 79-80 µA (D2). Whether to turn them off is a choice (choice: C4.02.06 Pin table) | D2; A3.00.10 | 0 · ~20 B · a few GRF writes per mode change · saves ≈ 0.2-0.7 mA | ≈ 0.2-0.7 mA wasted if left on; a safety pin floating if turned off on the wrong pin | SETTLED (forced by D1, D2) |
| R.030004-4 | Software writes DR (the safe level) before DDR = output on every pin | D4 | 0 · 0 · one extra APB write per pin set-up · 0 | a glitch on a safety line | SETTLED (forced by D4) |
| R.030004-5 | Never select CLK_OBS, PWM1 or EBC_GDPWR1 on GPIO2_3; never a non-GPIO function on GPIO2_5 / GPIO2_6 in a product image; never PMU_IDLE on GPIO2_7 | A3.00.14 never list; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md); F.030004-7 | 0 | contention with the charger; a dead power key; a power drop; the Bluetooth module switched by the PMU idle signal | SETTLED (forced by F.030004-6 / -7, F.030004-1 / -2) |
| R.030004-6 | GPIO0_14 and GPIO1_0 are never touched outside the explicit USB DAC mode switch; GPIO1_0 is not needed as MCLK (the DAC plays without it); the board file's never-touch entry wins over any driver | F.030004-21 / -23 / -32; REC:T24 | 0 · 0 · 0 · saves the 2-4 mW of an MCLK emitter | loader USB path lost; a 2-4 mW emitter; a charger side effect [U] | an open decision (the DAC-mode exception) |
| R.030004-7 | Pin configuration of the power and audio pins happens only in one board module (boot and explicit mode switches); the builder checks that no other component names those GRF fields | mux hazards; A3.00.14 | 0 · build-time check · 0 · 0 | a wrong write in any component can cut power or unmute | WORKING |
| R.030004-8 | Edge interrupts only start sampling or wake; bouncing inputs are decoded by sampling; only GPIO2 pins wake the chip from low power (pulses ≥ 200 µs) | TRM V1.0 ch. 19 and § 5.5.2; measured bounce (REC:M5 2026-11-29) | 0 · 0 · the sampling cost, priced in C8.05.02 · 0 | missed or doubled events | SETTLED (forced by the TRM wake rule and the measured bounce) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030004-1 | A pin changed from input to output while an external driver drives the other way (GPIO2_3 while charging) | forbidden for STAT; for others read the input first | — |
| E.030004-2 | An output left driven into an unpowered chip (UART1A → Bluetooth, I2S/I2C → an unpowered DAC) | drive low or release per A3.00.08 | T.03.003-B |
| E.030004-3 | GRF written by both cores | safe for different bits thanks to the write mask; GPIO DR/DDR are read-modify-write and need one owner | — |
| E.030004-4 | GPIO1_11 left an input with its pull off (stock) | pull on unless proven driven | T.03.006-C |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030004-1 | Pulls off on non-safety driven outputs (R.030004-3) | up to ≈ 0.7 mA at the IO rails (UART1A 160 µA, LCD bus ≤ 0.4 mA, I2S 0.12 mA) | 0 · ~20 B · a few GRF writes per mode change · − 0.7 mA | medium (pad C and V typical) | none | C4.02.06 Pin table |
| O.030004-2 | Pulls off on safety pins while driven | ≈ 0.4-0.5 mA playing | 0 · ~20 B · a few GRF writes · loses the safe default after a watchdog reset that keeps GRF and resets GPIO | medium for GPIO2 pins (REC:T40), low for GPIO0/1 until T.03.015-W | GPIO2: met (REC:T40); GPIO0/1: T.03.015-W (C-21) | C4.02.06 Pin table |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030004-1 | pin state of power / audio / USB lines | stray or buggy GRF/GPIO write, an ESD flip | compare of mux / pull / DR / DDR of the board pins against the table (~20 APB reads, ≈ 1-2 µs at a 50 MHz APB) | rewrite, count in the health record | R.030004-7; the compare |
| C.030004-2 | two drivers on one net (contention heat in two dies) | wrong IOMUX value on STAT, PLAYON, the USB switch, the source select, the DAC I2C, or PMU_IDLE on GPIO2_7 | none electrical; indirect (charge display wrong, stuck key, Bluetooth switching by itself) | rewrite | R.030004-5 / -7 |

## 8. Protection and security
Without an MPU any code on core A, and core B through the APB bridge, can rewrite IOMUX / PULL / DR / DDR: cut POWERHOLD, unmute,
flip the USB switch (handing the microphone's USB device to the computer), or create contention [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: only checked code
runs natively (C5.00.01 What the silicon enforces
— card apps run checked or in the VM); the compare of C.030004-1 is **detection**, not prevention, and pin-register writes do not
persist across a power cycle. The GRF write mask protects other bits only against correct code. JTAG0 sits on five of these pins
with force_jtag = 1 at reset (A3.00.06;
C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins — what the debug port gives an attacker).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| IO domain voltages | T.03.004-B | 3.3 V on all four (or VCC_PMU 1.8 V) | any 1.8 V domain | pull currents × 0.24, switching power × 0.30, level analysis |
| External pull-up on STAT | T.03.005-W | reads 1 steadily with the internal pull off | 0 or toggling | the pull class of GPIO2_3 in R.030004-1 |
| EMMC_PWREN / RSTN wiring | T.03.006-C | not connected (or to U2b only) | an SD NAND supply switch | the power-cycle path for internal storage (C6.01.12 No reliable card power cycle: re-insertion is the last resort) |
| What survives a watchdog reset (GRF and GPIO2 answered, kept: REC:T40; left: GPIO0/1, CRU); GPIO2_1 / GPIO2_14 pull bits at hand-over; stock's GPIO2_5 pull | T.03.015-W | GPIO0/1 [no prediction], CRU reset | — | R.030004-2, O.030004-2, C-21, GPIO2_1's level at hand-over |
| GPIO2_14's net | T.03.264-C | a part's enable or nothing | — | C-19 |
| ADC2-7 | T.03.025-W | a rail visible on some channel | all fixed / floating | a new instrument |

## 10. Cross-links
- [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../../chip/06-grf/02-pin-mux-and-pulls.md) — the mux and pull registers behind every row.
- [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../../chip/06-grf/06-io-domains.md) — the pads' pulls, thresholds and domains.
- [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../../chip/07-gpio/02-rmw-and-ownership.md) — why each pin has one writer.
- [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../../physics/04-buses-and-signals/08-io-pads.md) — the physics of D2 and D3.
- [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../../chip/06-grf/03-pin-ownership-56-pins.md) — the register-level ownership table.
- [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md) — the mux values R.030004-5 forbids.
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../04-ac6956c-bluetooth/07-power-and-back-powering.md) — the PMU_IDLE hazard and back-powering on the module's side.
- C4.02.06 Pin table — the pin table as an energy lever (which pulls to turn off).
- C1.01.04 Pins: functions, pulls and routes (GRF) — the pin driver contract.
- C1.01.05 GPIO: levels, directions and pin interrupts — the GPIO driver contract.
- C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode — how USB DAC mode handles GPIO0_14 / GPIO1_0.
- [A3.00.06 Resets and safe states](06-resets-and-safe-states.md) — what each reset leaves on these pins.
- [A3.00.08 Voltage domains, level translation and back-powering](08-voltage-domains.md) — the level questions of the DAC and Bluetooth lines.
- [A3.00.14 Control surface (every electrical lever)](14-control-surface.md) — every lever these pins give, and the never list.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M4` | device record M4 "M4 self-test: the display", run date not stated; munix docs/m4.md @8e4d7b4 (public) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M5b` | device record M5b "M5b: input service, power-off and charge screen (M5 part 2, T3)", run 2026-11-29; munix docs/m5b.md @8e4d7b4 (public) |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30; munix docs/m6a.md @8e4d7b4 (public) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
