# A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)

> A2.06.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** for each of the 56 bonded LFBGA121 pins, what does it do on the AP30, who owns it, and what must it hold when its owner is
absent, crashed or not yet started? **Answer:** the table in § 2.1 — stock configuration, role (measured / code / guess), the one owning
component, the **safe state** chosen so that no external part is harmed, powered wrongly or made audible, and a danger class (P power /
recovery, A audio / ear, S storage, D display, X feeds an external chip that may be unpowered, I input only). The board designer made
"input + built-in pull" the safe state of every control line, so any reset that leaves pins as inputs is **silent and power-safe**; a hang
that leaves pins *driven* keeps whatever was last driven, which is the case the kernel designs for. Boot sets pins in the class order
P → A (mute first) → S → D → X → I. Pin roles are **[M]/[V]** except where marked **[U]**; the safe states are **WORKING**; the mute line is
**OPEN C-2**; DAC-mode use of two never-touch pins is **an open decision** (the DAC-mode exception, open).



## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020603-1 | LFBGA121 bonds 56 GPIOs: GPIO0_0-0_25 (26), GPIO1_0-1_11 (12), GPIO2_0-2_17 (18) | [V] | DS-RKNanoD-1.8 table 2-2 · munix@8e4d7b4 (code) |
| F.020603-2 | All 56 bonded pins have a known or suspected use except EMMC_PWREN / EMMC_RSTN and the four eMMC D4-D7 stubs | [D] | from § 2.1 |
| F.020603-3 | eMMC D4-D7 (GPIO0_7-0_10) route to the unpopulated eMMC BGA footprint = open stubs [V photo: traces from U2b to U1]; earlier notes had inferred "probably not connected" from the 8-pad LGA SD NAND (CLK, CMD, D0-D3, VCC, GND) | [V] [D] | photo · U |
| F.020603-4 | Stock's board pin set-up (start routine) first parks the Bluetooth module (GPIO2_7 low, its UART pins low while it is off), then drives **POWERHOLD** high, sets PLAYON, the jack and card detects and the RTC bus as inputs, muxes the storage, LCD and card pins, keeps the backlight off, releases the LCD reset, **clears force_jtag**, muxes the I2S1A pins with the amplifier off and the DAC supply low, and ends with GPIO2_14 low and the source select on the RKNanoD path (pin levels per pin in § 2.1); pull words per the TRM reading (0 = on), contested in [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) | [V] | stock-V1.7.8 |
| F.020603-5 | Loader stage C: GPIO2A_IOMUX = 0x3000_0000 (GPIO2_6 → GPIO), then POWERHOLD out 1 (GPIO2 direction and data bit 6 set early in stage C), so at image entry GPIO2_6 is a GPIO output driven high; UART1A TX on GPIO2_16 (banner at 115200, idles high); nothing else on GPIO2 is set | [V] | NOTES:loader |
| F.020603-6 | Stock pin users after boot: the stock music start (GPIO1_4, GPIO0_12, GPIO2_1, GPIO2_2, GPIO2_14), the stock USB-mode entry (GPIO1_4, GPIO0_14, GPIO2_1, GPIO1_0, GPIO0_12), the stock charge start (GPIO1_0), BT overlay (GPIO2_7, 2_16, 2_17), the stock wheel poll (GPIO2_0, 2_9 by polling), the stock jack poll (GPIO2_8, 0_13), the stock card-detect check (GPIO0_11), the stock charge-full check (GPIO2_3), LCD reset (GPIO2_15), the stock power-key read = a level read of GPIO2_5 (high = pressed) | [V] | NOTES:hardware |
| F.020603-7 | MUNIX's `board_early_init` (`boards/ap30/base/board.c:14-32`): GPIO0-2 gates/resets off; POWERHOLD output high **before** touching its IOMUX (relies on the loader's mux); IOMUX2A mask 0xCF00 (A4, A5, A7 → GPIO); BT power low; backlight low; `INTER_CON0 = RK_MASKED(1, 0)`; IOMUX2B B6/B7 → GPIO; A0, A5, B1 → GPIO; pulls off on 2_0, 2_5, 2_9. Gaps: does not re-assert GPIO2_6's IOMUX (00) explicitly (after a warm reset by a foreign image it could be 01/10/11); does not write the remaining safe states of § 2.1 (left to each driver) **MUNIX, partly fixed** | [V] | munix@8e4d7b4 (code) |
| F.020603-8 | MUNIX's `board_power_drop` (`board.c:47`) writes DR bit 6 = 0 via `gpio_write`: the only power-off writer; MUNIX's `rk_reboot` leaves pins untouched (POWERHOLD stays high through the reset: better than stock) | [V] | munix@8e4d7b4 (code) |
| F.020603-9 | Board safe states from pad pulls with software absent (every GPIO an input with its pull after reset): GPIO2_6 POWERHOLD down → low = "do not hold power" (power follows key/VBUS); GPIO2_5 PLAYON down → not pressed; GPIO2_4 backlight down → dark; GPIO2_1 mute **up** → high = muted; GPIO2_2 DAC supply/reset down → DAC off; GPIO1_4 amp enable down → off; GPIO0_12 source select **up** → high = source away from the RKNanoD/CS43198 (the ALC5686 side); GPIO0_14 USB switch **up** → high = USB lines on the RKNanoD (recovery depends on it); GPIO2_7 BT power down → off; GPIO2_15 panel reset up → out of reset (neutral); GPIO2_14 up → high (neutral); GPIO1_0 down → low (charging works without driving it [M]); GPIO2_3 up → pull-up for the open-drain STAT | [V] [M] | DS-RKNanoD-1.8 pulls · REC:M4 · REC:M5 · REC:M7a · REC:M7b · fw |
| F.020603-10 | GPIO0_12 high at reset selects the ALC5686's output path; the ALC5686 is powered from VBUS, so with USB present and the player rebooting the Realtek path is selected while the amp is off (GPIO1_4 low): still silent | [M] [V] [D] | REC:M7b · ALC5686 DS |
| F.020603-11 | With GPIO0_12 = 1 and no VBUS, U7 connects the amplifier input to the outputs of an unpowered chip: silence, possibly a DC offset step at the switch; with GPIO0_14 = 1 the ALC5686's USB leg of the 7227 switch is off and high-impedance, so the unpowered chip is not fed from the bus | [D] from the switch and DAC facts | A3.03.05 USB switch 7227 (truth table) · NOTES:hardware (board photo) |
| F.020603-12 | The loader prints its banner on UART1A TX (GPIO2_16) at 115200, so at every boot the TX line idles **high** into the unpowered BT chip, until the firmware parks it; MUNIX uses GPIO2_16 as its console TX with BT off, idling high into the unpowered chip for the whole run | [V] [D] | NOTES:loader · NOTES:hardware |
| F.020603-13 | GPIO2_14: stock drives it 1 then 0 at boot and 1 in the stock music start (one reading); stock drives it low ~0.5 s after each track start (another reading): both orders may hold in sequence; no audible effect [M M7b R1]; JTAG0 TMS | [V] [M] | fw |

### 2.1 AP30 pin-ownership table (every bonded LFBGA121 pin)
Columns: stock configuration (mux / direction / level / pull, [V stock's board pin set-up and drivers]); role (measured [M] / code [V] / guess
[U]); owner (the one component that may change the pin's IOMUX, PULL, DR and DDR bits); **safe state** = what the pin must hold whenever
its owner is absent, crashed or not yet started; class **P** power/recovery, **A** audio/ear, **S** storage, **D** display, **X** feeds an
external chip that may be unpowered, **I** input only.

| Pin | Stock | Role on the AP30 | Owner | Safe state | Class |
|---|---|---|---|---|---|
| GPIO0_0 | 01 emmc_pwren | EMMC controller power-enable output; whether the SD NAND's supply follows it is unknown [U]; PWREN = 1 at entry [M M6a] | storage | 01, controller PWREN = 1 | **S** |
| GPIO0_1 | 01 emmc_clk | SD NAND clock [V stock; M M6a] | storage | 01 | **S** |
| GPIO0_2 | 01 emmc_cmd | SD NAND command | storage | 01 | **S** |
| GPIO0_3-0_6 | 01 emmc_d0-d3 | SD NAND data 0-3 | storage | 01 | **S** |
| GPIO0_7-0_10 | 01 emmc_d4-d7 | muxed by stock, but the part is an 8-pad LGA SD NAND (CLK, CMD, D0-D3, VCC, GND), so D4-D7 are probably **not connected** [D from the 8-pad LGA package; U]; a board photo shows open stubs to the empty eMMC footprint [V photo] (F.020603-3) | storage | 01, or GPIO input with pull on | S (low) |
| GPIO0_11 | GPIO in, pull on (up) | microSD card detect, active low [V the stock card-detect check; M M5] | card driver | input, pull on | I |
| GPIO0_12 | GPIO out 0 | audio source select: 1 silences the RKNanoD/CS43198 path (USB-DAC hand-over) [M M7b R1] | audio | **out 0** | **A** |
| GPIO0_13 | GPIO in, pull off | 3.5 mm detect, 1 = plugged [M M5, M7a R3] | audio/jack | input | I |
| GPIO0_14 | GPIO out 1 | USB data switch: 1 = USB to the RKNanoD, 0 = to the ALC5686 [V stock USB code; role U; never touched by MUNIX] | USB (boot) | **out 1**: USB recovery needs it | **P** |
| GPIO0_15 | 01 lcd_csn | panel chip select | display | 01 | D |
| GPIO0_16-0_23 | 01 lcd_d0-d7 | panel data bus | display | 01 | D |
| GPIO0_24, 0_25 | 01 lcd_wrn, lcd_rs | panel write strobe, register select | display | 01 | D |
| GPIO1_0 | 01 i2s1a_clk; GPIO out 1 in the stock charge start, 0 in DAC mode | I2S1 master-clock pin / charge control [U]; the CS43198 plays on with it high [M T24] | audio (board.toml: never touched as GPIO by MUNIX; the DAC-mode exception is open) | 01 (stock boot state) | A |
| GPIO1_1-1_3 | 01 i2s1a_lrck, sclk, sdo | I2S to the CS43198 | audio | 01 | A |
| GPIO1_4 | GPIO out 0 (1 while playing / DAC mode) | amplifier enable, low = silent [M M7b R1]; **the measured silencer (C-2)** | audio | **out 0** | **A** |
| GPIO1_5-1_10 | 01 sdmmc cmd, clk, d0-d3 | microSD | card driver | 01 | **S** |
| GPIO1_11 | GPIO in, pull off | EMMC_RSTN-capable pin; connection unknown [U]; with pull off and nothing driving it, it may float | storage | input, **pull on** proposed (T.02.203-W) | I |
| GPIO2_0 | GPIO in (pull off in MUNIX, M5b) | wheel phase A [M M5] | input | input | I |
| GPIO2_1 | GPIO out | DAC mute, 1 = muted [M M7b R1]; **C-2 open** | audio | **out 1 (muted)** | **A** |
| GPIO2_2 | GPIO out 0 at boot | CS43198 supply or reset [M M5 + M7a R3] | audio | out 0 when idle; never dropped while unmuted (pop) | **A** |
| GPIO2_3 | GPIO in, pull off | charger "full" status: 0 while charging, 1 with no cable [M M5] | power | input | I |
| GPIO2_4 | GPIO out 0 → 01 pwm0_out when lit | backlight [V stock PWM start routine; M M4] | display | GPIO out 0 (dark) | D |
| GPIO2_5 | GPIO in, pull on (pad: down); MUNIX: pull off | **PLAYON** = the wheel press [M M5]; also starts the external 8 s reset | power | input | **P** |
| GPIO2_6 | GPIO out 1 (loader and stock) | **POWERHOLD**: 1 keeps the supply on [V loader; M M5b power-off] | power (kernel core) | **out 1, mux 00, always** | **P** |
| GPIO2_7 | GPIO out 0 | Bluetooth module power, 1 = on [V BT overlay] | bluetooth | out 0 | X |
| GPIO2_8 | GPIO in, pull off | second jack-detect input, stays 1 [M M5] | audio/jack | input | I |
| GPIO2_9 | GPIO in (pull off in MUNIX) | wheel phase B [M M5] | input | input | I |
| GPIO2_10, 2_11 | GPIO, DR 0, input; 01 i2c0a while used | RTC (AT85163S) I2C SCL/SDA [V stock RTC code] | rtc / i2c0 | input (bus released), DR 0 | I |
| GPIO2_12, 2_13 | 11 i2c1c_sda / scl | CS43198 I2C [V stock DAC init routine]; also JTAG1 TMS/TCK and UART0A | audio / i2c1 | 11 or input | A |
| GPIO2_14 | GPIO out (stock: 1 then 0 at boot; 1 in the stock music start) | unknown output; no audible effect [M M7b R1]; JTAG0 TMS | amp-lines driver (one writer; C-19, GPIO2_14 part) | out 1 with the sound off, 0 while playing (working position of C-19's GPIO2_14 part) | A |
| GPIO2_15 | GPIO out 1, pull on | panel reset (low = reset) [V stock]; JTAG0 TCK | display | out 1 | D |
| GPIO2_16 | GPIO out 0 (01 uart1a_tx when BT on) | UART1A TX → BT RX; loader banner (idles high during start-up) | bluetooth | out 0 while the module is off | X |
| GPIO2_17 | GPIO out 0 (01 uart1a_rx when BT on) | UART1A RX ← BT TX | bluetooth | out 0 while the module is off; **input before the module is powered** | X |



## 3. Derivation
**D1. Why the X-class safe state is "driven low".** A logic high on a pin of an unpowered chip
forward-biases that chip's ESD diode into its supply rail, feeding current limited only by the driver and possibly powering it half-way
("phantom powering"); low avoids it. Stock does exactly this for GPIO2_16/17 while GPIO2_7 is low. The converse hazard: GPIO2_17 driven low
while the module is powered and drives its TX high = two outputs fighting. So: mux to UART (input) **before** raising GPIO2_7, and GPIO2_7
low **before** driving 2_16/2_17 low. (The reverse order also works: the module's power (GPIO2_7) high, wait for its start time,
then mux the UART; both keep the rule "never a driven high into an unpowered chip, never a driven low against a powered TX" — with the UART
pins as inputs (pulls up) while the power rises the two orders agree; a driven-low GPIO2_17 at that rise is what both forbid.)

**D2. "Silent at reset".** With software absent, mute = 1, amp = off, DAC = off, source = away from the RK path
(F.020603-9): the analog path is off three times over (four with C-2's uncertainty about GPIO2_1). Any reset, crash or hang that leaves pins
as inputs is therefore silent. A hang that leaves pins **driven** (core stuck, GPIO registers intact) keeps whatever state was last driven:
that is the case the kernel must design for (mute whenever no audio flows; amp enabled only while a stream plays; the watchdog
handler, if it runs, mutes first → C7.09.04 Electrical quiet: no periodic I2C while music plays, C10.00.02 Silence first). ∎ What breaks it: a safety pin whose pull was switched off, then a reset
that keeps the GRF but resets the GPIO ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) D2, R.021003-3).

**D3. Class order at boot.** Power first (P: POWERHOLD, USB switch for recovery, PLAYON input), because every later step
is worthless if the supply drops; then ear safety (A, mute first) before any audio part powers; storage (S) next because the start stage
reads the SD NAND; then display (D), the back-powering class (X) and inputs (I). Each pin in the order DR → DDR → IOMUX ([A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) D1).

**D4. Audio pin order.** Up: GPIO2_1 = 1 (mute) → GPIO2_2 = 1 (DAC supply/reset) → I2C init of the CS43198 at a safe volume →
I2S1 pins = 01, clocks running → GPIO1_4 = 1 (amp) → GPIO0_12 = 0 (RK path) → GPIO2_1 = 0. Down: reverse (mute → amp off → stream stop →
DAC off). Stock follows the same idea (the stock music start and stop routines) [V]. Under C-2 (b) the amp enable GPIO1_4 is the line that silences;
the order raises it only after the DAC is running and drops it first after the mute. The DAC's own power-down order (I2S pins to GPIO output low before
GPIO2_2 low, ≥ 1.5 ms t_PUD after power-up) is the chip's ([A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)).

**D5. Teardown before a reset we cause vs the deliberate power-off.** Before SYSRESETREQ or the ROM's USB entry:
`noc_remap` = 0, UOC/USBPHY power-on values (UOC_CON2 0x0008, not the TRM's 0: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md)), GPIO0_14 = 1, **POWERHOLD kept high** (unlike stock's reboot routine, [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md)), audio muted and
amp off, backlight low. The deliberate power-off is a separate path: mute, amp off, backlight off, BT off and its pins low, then POWERHOLD
low and nothing after it (DR6 = 0 last).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020603-1 | Each bonded pin has one meaning at a time and the hardware has no owner concept: two writers of one pin (GPIO1_0: I2S master clock vs charge control) break each other; only a single pin table can prevent it | § 2.1 | 0 at run time (builder pin table; ≈ 56 entries × 4 B) [D] | two writers of one pin (GPIO1_0 I2S clock vs charge control) | SETTLED (forced by § 2.1, D1-D5) | C4.02.06 pin table; C1.01.04 pins; C1.00.06 |
| R.020603-2 | Reset values after a non-power-on reset are whatever the previous image left (A2.06.01 R.020601-4), and power and ear safety depend on pin states: every bonded pin needs an explicit safe state at start, power pins first (class order P → A → S → D → X → I, each DR → DDR → IOMUX) | D3; R.020601-4 | ≈ 24 batched masked stores + ≈ 10 DR/DDR writes at start (≈ 70 pclk) [D] | power or ear safety depends on a previous image | SETTLED (forced by § 2.1, D1-D5) | B3.02.04 first set-up: pins and board lines; B3.01.07 bring-up order |
| R.020603-3 | POWERHOLD (GPIO2_6) holds the board's power: a foreign image's mux on GPIO2_6 or DDR before DR powers the player off on battery, so its level and then its mux (GPIO2A_IOMUX bits 13:12 = 00) come before any other pin | F.020603-7; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) | 3 stores, first in the start stage [D] | a foreign image's mux on GPIO2_6 powers the player off | SETTLED (forced by § 2.1, D1-D5) | B3.02.04 (first pin written) |
| R.020603-4 | A UART1A pin driven high while the Bluetooth module is unpowered back-powers the module; GPIO2_17 driven low while the module is powered fights its TX | D1; F.020603-12 | a few stores per BT power change; saves ≈ 160 µA of pull current while BT is off [D] | phantom powering the BT chip; two drivers fighting | SETTLED (forced by § 2.1, D1-D5) | B5.01.14 door op 14 BT power and UART1; C9.05 Bluetooth link |
| R.020603-5 | GPIO1_4 (amp enable) low is the measured silencer on the wired path (C-2) and no mute on the Bluetooth path (REC:T37B) | D2, D4; C-2 | 2 GPIO writes per stream start/stop [D] | pops; unmuted output at the DAC's current volume | OPEN C-2 (the wired-path mute line); GPIO1_4 fact SETTLED by measurement | C1.01.23 amp lines; C7.09 volume limit mechanism |
| R.020603-6 | A reset leaves pins as they were (pin functions and GPIO2 levels measured kept across every restart tried, the watchdog included, REC:T40; GPIO0/1 across the watchdog still open, C-21): before a planned reset the recovery pins (USB switch GPIO0_14 = 1, remap 0), POWERHOLD high and the audio mute/amp-off levels must already be set; a deliberate power-off is DR6 = 0 with nothing after it | D5 | ≈ 8 stores before a planned reset (≈ 16 pclk) [D] | loader USB unreachable; unplanned power-off; noise | SETTLED (forced for the GRF and GPIO2 by REC:T40; conservative for GPIO0/1, C-21) | B3.02.11 planned-reboot teardown; B5.01.15 door op 15 |
| R.020603-7 | With GPIO0_12 = 1 and no VBUS, U7 connects the amplifier input to an unpowered chip's outputs (DC step or noise) | F.020603-11 | 0 (ordering only) [D] | DC step / noise from an unpowered chip's outputs | SETTLED (forced by § 2.1, D1-D5) | C9.02 USB session (DAC-mode hand-over); C1.01.24 USB switch and ALC5686 |
| R.020603-8 | GPIO1_0 serves both the I2S master clock (function 01) and stock's charge control (GPIO out): one function at a time | § 2.1; the DAC-mode exception | one request per charge-control change [D] | audio clock vanishes or charge control fails | an open decision | C1.01.04 pins (one owner); the DAC-mode exception |
| R.020603-9 | A bonded pin without a confirmed connection (EMMC D4-D7 stubs, GPIO1_11) floats as an input without its pull | F.020603-3; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) R.020602-4 | 0 (pull kept on) [D] | through current, crosstalk | SETTLED (forced by § 2.1, D1-D5) | C4.02.06 pin table (pull column) |

Safety pins' built-in pull stays on while driven: that rule has its home in [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) , applied to POWERHOLD,
mute, DAC power, amp enable, source select, USB switch and BT power of this table.



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020603-1 | Entry into the chip's sleep mode (VD_LOGIC off) | GPIO0/1 (PD_LOGIC) fall to reset: inputs with pad pulls; GPIO2 keeps state. Pins of GPIO0/1 must be safe at their reset state: GPIO0_14 pull-up → 1 (USB to SoC: fine), **GPIO0_12 pull-up → 1 (Realtek path: audio silent)**, GPIO1_4 pull-down → 0 (amp off): acceptable since no audio plays in that mode [D from pad pulls]. The PMU clamps the domain's outputs (`pd_clamp_n`) with an unknown clamp value; if the clamp drives low, GPIO0_14 = 0 hands USB to the Realtek and the loader's USB path (the USB recovery) is unavailable until wake | T.02.233-W ([A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md)) |
| E.020603-2 | Power-off by POWERHOLD with VBUS present | board stays on (VBUS in the diode-OR) [V EVK; M M5b]: show the charge screen instead | — |
| E.020603-3 | GPIO2_12/13 muxed to JTAG1 / UART0A for debugging | DAC unreachable, possible contention with the CS43198: never in products; debug builds with audio off | — |
| E.020603-4 | Bonded but unconnected pins (EMMC D4-D7 [U], GPIO1_11 [U]) with pull off | floating input: keep pull on or drive as output | T.02.203-W |
| E.020603-5 | Stock's reboot routine leaves POWERHOLD as an input with pull-down on, then resets; on battery with the key released the supply depends on the rail's hold-up until the loader raises POWERHOLD again | MUNIX keeps POWERHOLD high through every reset it causes (R.020603-6) | T.02.208-W |
| E.020603-6 | SoC reset while the DAC is on | GPIO2_2 falls (pull-down), I2S pins fall to their pull-downs: a clean power-down without the pop-free sequence; a click is possible if the amp enable did not fall first (both pulled down: order undefined at the ns scale) | — |
| E.020603-7 | Repeated watchdog resets on battery | boot counter in PMU-SRAM; stop after N with the amp off | T.02.007-W |
| E.020603-8 | GPIO2_14 with `force_jtag` = 1 (TMS) driven low while GPIO2_15 (TCK) toggles | JTAG TAP walk possible ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) D2) | T.02.200-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020603-1 | Generate the boot pin writes from § 2.1 grouped per register (8 pins per store) | ~24 stores instead of ~110 ([A2.06.01 GRF: register map and write masks](01-registers.md) D3) | build-time generator | high | R.020603-1 | adopted by B3.02.04 (builder-generated boot table) |
| O.020603-2 | UART1A pins low with pulls off while BT is off; LCD bus pulls off once the VOP owns them; I2S1A pulls off while I2S drives them (GPIO output low when I2S stops) | 160 µA + up to 0.4 mA + ~0.1 mA | a few stores per mode change | medium | G-5 polarity (T.02.202-W) | adopted by C4.02.03 MCLK and I/O pins |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020603-1 | power state | the POWERHOLD pin's (GPIO2_6) function, level or direction changed (mux / DR / DDR) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | after the fact only (boot without a clean-shutdown record) | restart by key | R.020603-3; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md); [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md) |
| C.020603-2 | audio enables | out-of-order or stray writes on GPIO1_4 / GPIO2_1 / GPIO2_2 / GPIO0_12 | heard; periodic compare against shadows | rewrite from shadows | R.020603-5 |
| C.020603-3 | external chip state (BT, DAC) | back-powering through X-class or I2S pins | the chip does not answer or answers wrongly | full power-off of that chip with all its inputs low  | R.020603-4 |

## 8. Protection and security
Who can reach the pins: only through the GRF and GPIO registers ([A2.06.01 GRF: register map and write masks](01-registers.md) § 8, [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) § 8). What a hostile pin write achieves per
class: **P** power-off ([E]) or loader-recovery loss; **A** unmuted output at the DAC's level (hearing, C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit); **S** a torn
NAND command; **D** a frozen or reset panel; **X** a back-powered BT chip; **I** a driven input fighting its source ([A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defence:
the pin service is the only writer, with the builder-generated owner and input-only marks (R.020603-1, [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md)); the safe states
themselves make every reset silent (D2). Residual: a hung core with driven outputs (E-RST-2 in C7.09.04 Electrical quiet: no periodic I2C while music plays); a physical attacker with access to the board (**hardware**: no software can fix it).

> ⚠ **Can make the player unusable until reset:** with this set, USB (loader USB mode included) stays dead until the 8 s Power hold cuts power.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is GPIO1_11 (and EMMC D4-D7) connected?: pull off, read EXT_PORT bit 11 every 1 ms for 10 s | T.02.203-W | constant (driven externally) | random toggling: floating; keep pull on | R.020603-9 |
| EMMC_PWREN / EMMC_RSTN / D4-D7 wiring by continuity ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md)) | T.02.204-C | RSTN and D4-D7 end at the empty eMMC footprint | a connection to the SD NAND or a supply switch | R.020603-9; GPIO0_0's class |
| Does the stock-style "DDR = 0 then SYSRESETREQ" survive on battery?: test image: GPIO2 DDR bit 6 = 0, then SYSRESETREQ, no cable, key released | T.02.208-W | player switches off (hold-up shorter than ROM + loader time to POWERHOLD) | player reboots: the rail holds ≥ the loader's start time (then the stock reboot routine's DDR = 0 is harmless) | E.020603-5; hold-up time ([A3.14.02 Hold-up time and the missing brown-out detector](../../board/14-regulators-and-rails/02-hold-up-and-no-bod.md)) |
| Does a watchdog bite on battery power the player off? | T.02.007-W ([A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)) | player reboots | player turns off | E.020603-7 |
| GPIO2_1's role (C-2) | continuity, hardware session (R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path) | — | — | R.020603-5 wording |



## 10. Cross-links
- Up: [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) (mux options, pull mechanics), [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md) (domains per pin), [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) (DR/DDR), [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) (board pin table),
  [A3.00.06 Resets and safe states](../../board/00-board/06-resets-and-safe-states.md) (resets and safe states on the board).
- Down: C1.01.04 Pins: functions, pulls and routes (GRF) (kernel pin interface), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene: POWERHOLD, silence), C4.05.02 The power-off sequence (power-off sequence),
  C7.09.04 Electrical quiet: no periodic I2C while music plays (electrical quiet), C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode (never-touch pins in DAC mode), C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off (Bluetooth power order), C8.02.03 Backlight ordering and flash safety: on last, off first; ≤ 3 luminance flashes per second (backlight
  ordering), C4.02.06 Pin table (pin table as energy lever).
- Sideways: [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) (mux hazards), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) (watchdog reset scope, E-RST-1), [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md) (amp enable and mute lines),
  [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../../board/04-ac6956c-bluetooth/07-power-and-back-powering.md) (BT back-powering), [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) (USB switch 7227), R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path (C-2).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): DS-RKNanoD-1.8, munix@8e4d7b4, stock-V1.7.8, REC:M4, REC:M5, REC:M7a, REC:M7b, REC:T40.
