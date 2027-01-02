# A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts

> A2.06.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** in which supply domain does each bonded pad sit, at what voltage, and does the GRF select it? **Answer:** the LFBGA121 pads sit
in four IO supply domains: **PMU** (VCC_PMU, ball C4: all of GPIO2 + XIN/XOUT + RESET, the only wake-capable pins), **IO0** (VCC_0: the eMMC /
SD-NAND bank GPIO0_0-0_10 plus GPIO1_11 = EMMC_RSTN), **IO1** (VCC_1: GPIO0_11-0_25 = detects, source select, USB switch, LCD bus) and **IO2**
(VCC_2: GPIO1_0-1_10 = I2S1A, amp enable and the microSD bus). Each domain may run at 3.3 V (2.97-3.6) or 1.8 V (1.62-1.98); **the GRF has no
IO-domain voltage-select register** (checked against the TRM's GRF register list): the pad class follows the supply the board gives it. Which
voltage each AP30 domain has is not measured, but IO2 carries the microSD bus (SD 2.0, no 1.8 V switch), so **VCC_2 = 3.3 V** is derived, and
the I2S lines to the CS43198 (a 1.8 V interface) therefore swing 3.3 V unless a translator sits between. Facts **SETTLED** [V DS V1.8];
domain voltages **[U]** except IO2 [D]; rules **WORKING**. Board-side consequences (translator U9, the DAC's VL) live in [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) and
[A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020606-1 | IO power domains (LFBGA121, per-ball column of table 2-2, checked for every bonded GPIO ball): **PMU** (VCC_PMU, ball C4): GPIO2_0-2_17 (balls A1-A6, B1, B3-B5, C1-C3, C5, D2, D3, D5, E5) + XIN/XOUT + RESET; **IO0** (VCC_0, balls E9, F9): GPIO0_0-0_10 (H10, G11, G10, F10, F11, D9, E10, C10, D10, D11, E11) **and GPIO1_11 (H11)**; **IO1** (VCC_1, ball D7): GPIO0_11-0_25 (B6, C6, B7, A7, B8, A11, A10, B11, C11, A9, B10, C9, A8, B9, C8); **IO2** (VCC_2, balls G4, H4): GPIO1_0-1_10 (G1, J3, H1, J2, J1, E4, F4, G3, F2, F3, G2) | [V] | DS-RKNanoD-1.8 table 2-2 · DS-RKNanoD-0.1 power-ball table |
| F.020606-2 | PMU domain: "power supply for PMU (always on logic), the GPIOs of this power domain can wake up" the chip | [V] | DS-RKNanoD-0.1 ③ power domain notes |
| F.020606-3 | Supply classes per IO domain: Digital GPIO Power 3.3 V: 2.97 / 3.3 / 3.6 V; 1.8 V: 1.62 / 1.8 / 1.98 V. Which class each domain uses on the AP30 is not measured | [V prelim] [U] → T-IO-1 | DS-RKNanoD-1.8 table 3-2 |
| F.020606-4 | **No GRF register selects an IO domain's voltage**: the TRM's GRF register summary lists only IOMUX, PULL, PVTM, USBPHY, UOC, IOMUX_CON, INTER_CON0, VREF_CON, SOC_STATUS, SOC_USB_STAT, PRJ_ID, CPU_ID | [V] | TRM-RKNanoD-1.0 ch4 register summary (absence: searched, not found) |
| F.020606-5 | Input thresholds @ 3.3 V: VIL ≤ 0.8 V, VIH ≥ 2.0 V; Schmitt Vt+ 1.36 / 1.6 / 1.86 V, Vt− 0.93 / 1.09 / 1.3 V (min/typ/max). @ 1.8 V: VIL ≤ 0.63 V, VIH ≥ 1.17 V; Vt+ 0.74-1.03 V, Vt− 0.52-0.73 V | [V prelim] | DS-RKNanoD-1.8 table 3-3 |
| F.020606-6 | Outputs @ 3.3 V: VOL ≤ 0.4 V, VOH ≥ 2.4 V; **the drive current behind these is not stated**; no drive-strength or slew register | [V prelim] [V] | DS-RKNanoD-1.8 table 3-3 · TRM-RKNanoD-1.0 (absence: searched, not found) · TRM-RKNanoD-1.0 ch4 absence |
| F.020606-7 | Pull resistors per domain voltage: @ 3.3 V up 33 / 41 / 62 kΩ, down 33 / 42 / 68 kΩ; @ 1.8 V up 67 / 93 / 152 kΩ, down 64 / 92 / 170 kΩ (mechanics in [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md)) | [V prelim] | DS-RKNanoD-1.8 table 3-3 |
| F.020606-8 | Leakage ≤ ±10 µA per pin (input and tri-state, spec limit) | [V prelim] | DS-RKNanoD-1.8 table 3-4 |
| F.020606-9 | Other supplies sharing the analog side: SAR-ADC analog 2.97-3.63 V; USB OTG analog 3.3 V (USB_VCC33 "power supply for USB and ACODEC IO"); ACODEC analog 2.97-3.63 V | [V prelim] [V] | DS-RKNanoD-1.8 table 3-2 · DS-RKNanoD-1.8 § 2 pin table |
| F.020606-10 | The SD host has no 1.8 V signalling (SD 2.0, no CMD11); an SD card signals at its VDD (2.7-3.6 V) until a CMD11 voltage switch, which never happens here | [V] [S] | TRM-RKNanoD-1.0 · SD spec |
| F.020606-11 | The CS43198's whole digital interface (VL domain: ADR, SCL, SDA, SCLK1, LRCK1, SDIN1, SCLK2/LRCK2/SDIN2, CLKOUT, XTI/MCLK, XTO) is 1.8 V: VL 1.66-1.94 V recommended, 2.33 V abs max; VL-domain pins −0.3 V to VL + 0.3 V, input current ±10 mA abs max; RESET, INT, HP_DETECT are in the VP domain (3.0-5.25 V) (chip home [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)) | [V] | DS-CS43198-DS1156F2 tables 1-1, 1-2, 3-2, 3-3 |
| F.020606-12 | The DAC answers reliably at 100 kHz [M M7a] and in the field at 400 kHz [stock]: the I2C high level is read as 1 by the SoC on this unit. M7a R1: the first ID read after the stock power order timed out, later reads after a controller reset worked (no evidence either way on a marginal high) | [M] [V] | REC:M7a · stock-V1.7.8 |
| F.020606-13 | Candidate level translator U9 `4576` / `2610U`, QFN-16, between Y2 and U4 (a 4-channel translator fits SCLK, LRCK, SDIN + 1 spare or MCLK); role unconfirmed | [V] → T-LVL-1 | photo, role U |
| F.020606-14 | In the chip's low-power mode only PD_PMU stays powered; GPIO2 (PMU domain) keeps driving its pins; GPIO0/1's pad controls come from a powered-down domain through clamps (`pd_clamp_n`, fig. 5-3) whose clamp value is unknown | [V] [U] → T.02.233-W | TRM-RKNanoD-1.0 table 5-1, § 5.3, fig. 5-3 |

### 2.1 Bonded pins by domain, with the electrical notes that depend on the domain
(Uses from [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md); pulls from the datasheet.)

| Domain | Pins / balls | Uses | Electrical notes |
|---|---|---|---|
| PMU | GPIO2_0 B5, 2_9 C5 | wheel A / B | stock and MUNIX disable the pulls and count cleanly [M M5]: external pull-ups exist [D]; contacts to ground |
| PMU | GPIO2_1 A5 (up), 2_2 B4 (down), 2_7 C3 (down), 2_6 A1 (down), 2_5 A2 (down), 2_4 A3 (down) | mute, DAC supply/reset, BT power, POWERHOLD, PLAYON, backlight | GPIO2_2 drives the CS43198 RESET (VP domain) or a regulator enable [M]: a 3.3 V high vs a VP-referenced RESET threshold is open (T-LVL-2, [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)); PLAYON: external pull-down exists [D] |
| PMU | GPIO2_3 B1 (up) | charger STAT (open drain) | internal pull-up may be the only one (T-IO-2) |
| PMU | GPIO2_8 A6, 2_14 B3, 2_15 A4 (up) | second headphone detect (reads 1), unknown output / JTAG0 TMS, panel reset / JTAG0 TCK | — |
| PMU | GPIO2_10 D5, 2_11 E5 (up) | RTC I2C0A | external pull-up strength [U] ([A3.00.09 Signal integrity](../../board/00-board/09-signal-integrity.md)) |
| PMU | GPIO2_12 C2, 2_13 C1 (up) | DAC I2C1C SDA/SCL | the DAC's VL is 1.8 V: D2 |
| PMU | GPIO2_16 D2, 2_17 D3 (up) | UART1A to the BT chip | back-powering an unpowered BT chip ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) D1) |
| IO0 | GPIO0_0-0_10 (down A0, A1; up others), GPIO1_11 H11 (down) | eMMC host: PWREN, CLK, CMD, D0-D7; EMMC_RSTN | SD NAND uses CLK, CMD, D0-D3; D4-D7 open stubs; PWREN/RSTN role [U] |
| IO1 | GPIO0_11 B6, 0_12 C6, 0_13 B7, 0_14 A7 (up) | microSD detect, audio source select, 3.5 mm detect, USB switch | recovery depends on GPIO0_14's pull-up |
| IO1 | GPIO0_15-0_25 (up) | LCD i8080: CS, WR, RS, D0-D7 | panel IOVCC [U] ([A3.07.05 JD9853 panel: bus timing limits](../../board/07-jd9853-panel/05-bus-timing.md)) |
| IO2 | GPIO1_0 G1, 1_1 J3, 1_2 H1, 1_3 J2 (down) | I2S1A MCLK, LRCK, SCLK, SDO | swing = VCC_2 (D1); the DAC does not need MCLK [M T24] |
| IO2 | GPIO1_4 J1 (down) | amp enable | — |
| IO2 | GPIO1_5-1_10 (up) | microSD CMD, CLK, D0-D3 | the SD spec asks for 10-100 kΩ pull-ups on CMD and DAT ([A3.00.09 Signal integrity](../../board/00-board/09-signal-integrity.md)) |



## 3. Derivation
**D1. VCC_2 = 3.3 V.** The microSD bus is on IO2 (F.020606-1) and signals at the card's VDD (2.7-3.6 V) with no
voltage switch (F.020606-10). A 1.8 V host output cannot meet a 3.3 V card's VIH ≈ 0.625 · VDD ≈ 2.06 V [S SD spec, recalled]; so IO2 runs at
3.3 V, and therefore the I2S1A outputs in the same domain swing 0 to 3.3 V. ∎ What would break it: a card slot powered at 1.8 V (impossible
for SD 2.0 default/HS signalling) or a per-pin level shifter on the SD lines (none seen).

**D2. Consequences at the CS43198 (board/chip home [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md), [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)).** The DAC's SCLK1/LRCK1/SDIN1 tolerate at
most VL + 0.3 ≈ 2.1 V (F.020606-11). Connected directly, each 3.3 V pin would clamp into VL with ≈ (3.3 − 1.8 − 0.6) V / R_out; with an SoC
driver of a few tens of ohms [U], ≈ 10-30 mA per pin, at or beyond the ±10 mA abs max — a design error a board maker would not ship knowingly.
Hence, by likelihood: (A) a level translator (U9 candidate, F.020606-13); (B) VL fed from 3.3 V (out of spec, unlikely); (C) series resistors
limiting the clamp current (e.g. 1 kΩ: (3.3 − 2.4)/1k ≈ 0.9 mA into VL), which back-powers the DAC's VL rail when GPIO2_2 turns the DAC off. The
I2C pair (PMU domain, open drain) has its high level set by the external pull-ups (they exist, ≲ 10 kΩ): pulled to 1.8 V the DAC side is in spec
and the SoC reads a high of 1.8 V against Vt+ = 1.36 / 1.6 / **1.86 V** at a 3.3 V supply (F.020606-5): **works with typical parts, not
guaranteed at the max threshold**; pulled to 3.3 V the DAC's SDA/SCL see 3.3 V (clamp current (3.3 − 2.4)/R_p ≈ 0.2 mA at 4.7 kΩ: within ±10 mA
but back-powering VL). If VCC_PMU were 1.8 V the I2C bus would be clean, but then POWERHOLD, PLAYON, BT UART, panel reset and RTC would all be
1.8 V signals [U]. ∎

**D3. Reading inputs across domains.** A level read through the APB is sampled when the load executes; a level changing within a
few bus cycles may be read either way: no hazard for slow signals. A 1.8 V-driven signal into a 3.3 V-domain input (VIH 2.0 V) is below the
guaranteed high threshold; with typical Vt+ = 1.6 V it often works, not across parts and temperature. Inputs with only the internal pull
(41 kΩ) and a few pF recover slowly after being driven: τ = 41 kΩ × 10 pF = 0.4 µs — irrelevant for keys and detects, relevant for I2C.

**D4. Why a pin driven above its own domain matters.** Every CMOS pin has protection diodes to its own supply and ground; a pin
driven above its supply by more than a diode drop (~0.6 V) conducts into that supply: (a) abs max exceeded, (b) back-powering of an unpowered
chip (undefined state, latch-up when its real supply returns), (c) standing leakage current [S general CMOS practice; TI SCBA004-class notes].
For the SoC's own pads the rule is the same from the other side: never drive a pad's external net from a chip whose supply exceeds that pad's
domain by more than 0.3-0.6 V.

**D5. Pull currents scale with the domain (F.020606-7).** At 1.8 V a fought pull costs ≈ 19 µA typ instead of ≈ 80 µA at 3.3 V; so the
pull-fight budget of [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) D2 holds only per domain voltage, and the 3.3 V figures used throughout are an upper estimate until T-IO-1.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020606-1 | The SoC drives GPIO1_0-1_3 (I2S1A) and GPIO2_12/13 (I2C) at its domain voltage (3.3 V, D1); into a powered-down DAC or a 1.8 V VL rail a push-pull high feeds clamp current (back-powering) unless a translator sits between | D2 | 0 (ordering and pin-mode limits only) [D] | clamp current into an unpowered / 1.8 V VL rail | SETTLED (forced by D2) until T-LVL-1 | B5.01.13 door op 13 DAC power and I2S init; C1.01.22 CS43198 |
| R.020606-2 | The SoC's built-in pull-ups on GPIO2_12/13 (≈ 41 kΩ to 3.3 V) pull a 1.8 V-pulled bus toward 3.3 V (≈ 37 µA into the DAC's VL clamp) | D2, D4 | 0; saves ≈ 37 µA into the DAC's VL clamp if the bus pull-ups are at 1.8 V [D] | standing current into VL | WORKING (until T-LVL-1) | C1.01.14 I2C; C4.02.06 pin table |
| R.020606-3 | Without a level translator (cases B/C of T-LVL-1) the DAC's input highs are marginal and it can be back-powered whenever it is off | D2 | I2C at 100 kHz: a DAC register write ≈ 4× longer (≈ 0.4 ms instead of 0.1 ms) [D] | marginal highs; back-powered DAC | WORKING (conditional on T-LVL-1) | C1.01.14 I2C; A3.00.08 voltage domains |
| R.020606-4 | Pull and pad-leakage currents scale with each domain's voltage; the domain voltages are not measured (IO2 is derived) | D5 | 0 [D] | mis-sized idle budgets | SETTLED (forced by D5) | C4.03 budgets and accounting |

Only PMU-domain pins (GPIO2) can wake the chip (F.020606-2, -14); that rule has its home in
[A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md).



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020606-1 | DAC powered down while the I2C controller is mid-transaction | the DAC stops acknowledging; with a translator the SoC side may see SDA float to its pull-up level; controller reports NAK | — |
| E.020606-2 | VD_LOGIC off (sleep mode): IO0/IO1/IO2 pads clamped, PMU pads still driven | GPIO0/1-controlled switches (USB, source) undefined during the sleep; never enter it with VBUS present (C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable) | T.02.233-W |
| E.020606-3 | The RTC's supply drops while the SoC runs | its SDA/SCL clamp into it: harmless at I2C currents | — |
| E.020606-4 | A domain supply (VCC_0/1/2) absent while VCC_PMU is present | undocumented pad behaviour; not expected on this board (all from the same rail tree, [A3.00.05 Power tree](../../board/00-board/05-power-tree.md)) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020606-1 | None at the SoC level: the domain voltages are fixed by the board; the only lever is the pull management of [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) O.020602-1, whose gain scales with the domain voltage (D5) | — | — | — | T-IO-1 | — (no SoC-level lever) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020606-1 | an external chip's state (DAC, BT) | back-powering through pads of a higher domain; half-reset, garbage, latch-up at worst [S] | the chip does not answer or answers wrongly | full power-off of that chip with all its inputs low  | R.020606-1/-2/-3; [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) R.020603-4 |

## 8. Protection and security
None specific to the domains: a stray or hostile pin write can create the back-powering cases above (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) only by reaching the GRF/GPIO, which
the kernel-only rule covers ([A2.06.01 GRF: register map and write masks](01-registers.md) § 8). The domains decide which pins can wake the chip (PMU only), which no app can change.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| IO domain voltages: meter on VCC_0/1/2/PMU, or inferred from the I2C level test | T-IO-1, home [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) | IO2 3.3 V (D1); others 3.3 V likely | a 1.8 V domain | D2's cases; R.020606-4 |
| Translator between SoC and DAC: continuity, power off, SoC ball H1 (I2S1A_SCLK) ↔ CS43198 pin 34 (SCLK1) | T-LVL-1, home [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) | open, both pins reach U9 (translator) | direct continuity (no translator) | R.020606-1..-3 |
| GPIO2_2 to the DAC's RESET pin 28 or to a regulator enable | T-LVL-2, home [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) | — | — | the 3.3 V-vs-VP threshold question |
| GPIO0/1 pad state during VD_LOGIC power-down | T.02.233-W ([A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md)) | clamp value observed | — | E.020606-2 |



## 10. Cross-links
- Up: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains of the logic), [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) (pad pull mechanics), [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../../physics/04-buses-and-signals/08-io-pads.md) (IO pad physics), [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](../../physics/05-esd-latchup-emc/02-latch-up.md) (latch-up, back-powering).
- Down: [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) (voltage domains on the board: translator, VL, back-powering), [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) (CS43198 interfaces), [A3.00.10 IO power (what toggling and fighting pins cost)](../../board/00-board/10-io-power.md) (IO power),
  [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md) (wake from GPIO2 only), C4.02.06 Pin table (pin table lever).
- Sideways: [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) (pin roles), [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md) (SDMMC host on IO2), [A2.15.01 I2C controllers (I2C0-2)](../15-i2c/01-block.md) (I2C on the PMU domain), [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) (I2S1 on IO2).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): DS-RKNanoD-1.8, DS-RKNanoD-0.1, TRM-RKNanoD-1.0, DS-CS43198-DS1156F2, REC:M7a, stock-V1.7.8.
