# A3.00.03 Nets

> A3.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which connections between chips are known, and how was each one established?
**Answer:** the board reconstruction records 74 nets. **Confirmed** nets are proven by firmware behaviour or a device
measurement (the I2C, UART, LCD, microSD, wheel, key ADC, Bluetooth enable and microphone nets); **inferred** nets have at least
one guessed endpoint (everything in the analog audio path, the USB switch legs, the power path, the crystals); **single** nets
know only the SoC end (POWERHOLD, GPIO2_14, charger status, SRC_SEL, the reset ball, test pads). No net has been established
by a continuity measurement yet; the continuity tests under the open questions close the inferred ones, the analog ones first because they carry
the safety weight.
**Status:** WORKING; the far end of the mute net is OPEN C-2.


## 2. Facts
How a net is established: **confirmed** = firmware behaviour or a measurement proves the connection (the far pin number may
still be a placeholder); **inferred** = at least one endpoint guessed, named `INF_*`; **single** = only one end known.

| F-id | net(s) | endpoints | class | how established | mark | source key |
|---|---|---|---|---|---|---|
| F.030003-1 | DAC_SCL, DAC_SDA | U1.C1 (GPIO2_13), U1.C2 (GPIO2_12) ↔ U4 SCL/SDA | confirmed | stock opens I2C1 route C at 0x66 for the DAC; the DAC answers on the device | [V stock V1.7.8; M REC:M7b 2026-11-30 run R1] | `STOCK:V1.7.8` · `REC:M7b` |
| F.030003-2 | RTC_SCL, RTC_SDA | U1.D5, U1.E5 ↔ U3.6, U3.5 | confirmed (U3 pin numbers taken from the PCF85163 pinout of a relative) | stock reads and writes the RTC on I2C0 route A at 0xA2 | [V stock V1.7.8; S rel pin numbers] | `STOCK:V1.7.8` · `DS:PCF8563-R11.1(rel)` |
| F.030003-3 | ENC_A, ENC_B | U1.B5 (GPIO2_0), U1.C5 (GPIO2_9) ↔ SW1 A/B | confirmed | stock polls the wheel on these two pins | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030003-4 | KEY_ADC, INF_KEY_T1..T8 | U1.H5 (SARADC ch1) ↔ ladder RN1; taps to SW2-SW9 | KEY_ADC confirmed; taps inferred (which switch on which tap not traced; SW4 → D18 + R6 → R5 → R4 → SW3 seen in photos) | stock reads the key ladder on ADC channel 1; the reference board's 51k pull-up ladder | [V stock V1.7.8; V EVK schematic; M photo] | `STOCK:V1.7.8` · `EVK:rknanod` · `BOARD:recon` |
| F.030003-5 | BT_EN, BT_UART_TX, BT_UART_RX | U1.C3 (GPIO2_7) ↔ U17.EN; U1.D2 (GPIO2_16) ↔ U17 RX; U1.D3 (GPIO2_17) ↔ U17 TX (U17 pins unknown) | confirmed | stock's Bluetooth music mode opens UART1 route A at 115200 and drives GPIO2_7 | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030003-6 | LCD_RST, LCD_D0-D7, LCD_CS, LCD_WR, LCD_RS | U1.A4 (GPIO2_15), A11, A10, B11, C11, A9, B10, C9, A8, B8, B9, C8 ↔ J1 (pins unknown) | confirmed | stock resets the panel on GPIO2_15 and drives the VOP i8080 8-bit bus; the reference board's pin set | [V stock V1.7.8; V EVK schematic] | `STOCK:V1.7.8` · `EVK:rknanod` |
| F.030003-7 | SD_CLK, SD_CMD, SD_D0-D3, SD_DET | U1.F4, E4, G3, F2, F3, G2 ↔ J5; U1.B6 (GPIO0_11) ↔ J5.CD, active low | confirmed | stock's SDMMC host and card-detect read; the reference board | [V stock V1.7.8; V EVK schematic] | `STOCK:V1.7.8` · `EVK:rknanod` |
| F.030003-8 | INF_BL_PWM | U1.A3 (GPIO2_4, PWM0) ↔ J1.BL | inferred (a driver stage between SoC and panel is not excluded) | stock drives PWM0 at 15 kHz | [V stock V1.7.8; U stage] | `STOCK:V1.7.8` |
| F.030003-9 | INF_I2S1_MCLK / LRCK / SCLK / SDO | U1.G1, J3, H1, J2 ↔ U4 XTI/MCLK, LRCK1, SCLK1, SDIN1 | inferred: may pass through a translator (U9) or U8; the MCLK pin is not needed by the DAC (it plays with GPIO1_0 held high; Y2 clocks it) | stock opens I2S1 route A; sound plays | [V stock V1.7.8; M REC:M7b 2026-11-30 run R1; M REC:T24 2026-12-27] | `STOCK:V1.7.8` · `REC:M7b` · `REC:T24` |
| F.030003-10 | INF_DAC_RST | U1.B4 (GPIO2_2) ↔ U4.RESET | inferred: may drive a regulator enable instead | GPIO2_2 low = the DAC NAKs, and returns with reset values | [M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3; U target] | `REC:M5` · `REC:M7a` |
| F.030003-11 | INF_AMP_EN | U1.J1 (GPIO1_4) ↔ U6.EN | inferred: target pin unknown | GPIO1_4 low silences the wired output; the Bluetooth speaker plays only with GPIO1_4 high (low: "static, the tone hardly there"); on the Bluetooth path GPIO1_4 low still lets the tone through at about −52 to −60 dB | [M REC:M7b 2026-11-30 run R1; M REC:T36 2026-12-31 setting 2; M REC:T37B 2027-01-01 item 2] | `REC:M7b` · `REC:T36` · `REC:T37B` |
| F.030003-12 | INF_MUTE | U1.A5 (GPIO2_1) ↔ far end disputed (the amplifier's MUTE in the net list; U7's MUTE on the inferred route) | inferred, **OPEN C-2** | GPIO2_1 high = wired output muted, the DAC keeps answering; the Bluetooth speaker keeps the sound | [M REC:M7b 2026-11-30 run R1; M REC:T36 2026-12-31 setting 3; U target] | `REC:M7b` · `REC:T36` |
| F.030003-13 | SRC_SEL | U1.C6 (GPIO0_12) | single: likely U7's select (audio source), not the USB switch (a USB 2.0 switch cannot mute the headphones) | GPIO0_12 0 → 1 during playback silences the DAC's output; was drawn on U8.S until 2026-12-06 | [M REC:M7b 2026-11-30 run R1; D claim D1] | `REC:M7b` |
| F.030003-14 | INF_HP_DET_3V5, HP_DET2 | U1.B7 (GPIO0_13) ↔ J3.DET; U1.A6 (GPIO2_8) single | inferred / single | GPIO0_13 = 3.5 mm detect, 1 = plugged; GPIO2_8 stays 1 with the 4.4 mm plug in | [M REC:M5 2026-11-29; M REC:M7a 2026-11-30 run R3] | `REC:M5` · `REC:M7a` |
| F.030003-15 | INF_DAC_OUT_A/B, INF_HP_L/R | U4.AOUTA/B → U6.INL/INR; U6.OUTL/R → J3 tip/ring, J4 L+/R+ | inferred (the net list's drawing has no U7; the inferred route puts U7 between) | both jacks are live at once | [M REC:M7b 2026-11-30 run R1; U route] | `REC:M7b` · `BOARD:recon` |
| F.030003-16 | INF_EMMC_CLK | U1.G11 ↔ U2.CLK ↔ TP1 (`CLK` pad) | inferred: TP1 ↔ U2/U1 continuity unmeasured; photo batches disagree on a surface trace | storage sits on the eMMC controller (stock); pad position from photos | [V stock V1.7.8; M photo; U TP1] | `STOCK:V1.7.8` · `BOARD:recon` |
| F.030003-17 | INF_XIN24M / XOUT24M; INF_RTK_XI/XO; INF_BT_XI/XO; INF_RTC_X1/X2 | U1.D1/E2 ↔ Y1; U5 ↔ Y3; U17 ↔ Y4; U3.1/2 ↔ Y5 | inferred by adjacency | photo | [M photo; D from adjacency] | `BOARD:recon` |
| F.030003-18 | INF_VBAT_SENSE | U1.H6 (SARADC ch0) ↔ J6.BAT+ ↔ Q1.3 | inferred: the divider is not drawn; BAT+ → Q1 pin 3 copper seen in two batches (medium), not in a third | stock reads the battery on ADC channel 0; the reference board's 200k/200k divider | [V stock V1.7.8; V EVK schematic; M photo] | `STOCK:V1.7.8` · `EVK:rknanod` · `BOARD:recon` |
| F.030003-19 | INF_VBUS | U1.K4 ↔ J2.VBUS ↔ TP6 (`5V`) | inferred | the board boots on VBUS; TP6 silk | [V stock V1.7.8; M photo] | `STOCK:V1.7.8` · `BOARD:recon` |
| F.030003-20 | INF_USB_DP/DM, INF_USB_DP/DM_SOC, INF_USB_DP/DM_RTK, INF_USB_SEL | J2 D± ↔ U8 common D±; U1.L2/L1 ↔ U8 HSD2±; U5 ↔ U8 HSD1±; U1.A7 (GPIO0_14) ↔ U8.S | inferred: drawn to match the candidate's function table (OE = 0: S = 0 → HSD1, S = 1 → HSD2; OE = 1 → both off) and stock's polarity (GPIO0_14 = 1 = RKNanoD) | stock's USB DAC mode entry and exit; the host sees `0bda:4a35` in DAC mode | [V stock V1.7.8; V SGM7227 DS Rev B.2 p. 4 function table (for the candidate); M host enumeration] | `STOCK:V1.7.8` · `DS:SGM7227-B.2` · `NOTES:hardware` |
| F.030003-21 | MIC | MK1.1 ↔ U5.MIC_IN? | confirmed at signal level (U5 pin, MK1 terminal, bias and the D10 network untraced) | a host capture of the USB audio device follows taps and voice; nothing on the SoC's ACODEC MIC balls | [M host capture 2026-12-06; M REC:M7d 2026-12-06 run R1] | `NOTES:hardware` · `REC:M7d` |
| F.030003-22 | INF_BT_RF | U17.RF ↔ series 0402 ↔ ANT1 centre; two unfitted shunt footprints (NP2, pi match) + 2 × 2 empty group by Y4 (NP1) | inferred | photo | [M photo] | `BOARD:recon` |
| F.030003-23 | INF_PWR_KEY | U1.A2 (GPIO2_5) ↔ SW1.PUSH? | inferred: reviews say the wheel push is the power key; there is no edge switch on any board edge | GPIO2_5 = the power key in stock; the wheel press = PLAYON on the device | [V stock V1.7.8; M REC:M5 2026-11-29 (wheel press = PLAYON); S reviews; M photo (no edge switch)] | `STOCK:V1.7.8` · `REC:M5` · `BOARD:recon` |
| F.030003-24 | POWERHOLD, GPIO2_14, CHG_FULL (= charger STAT), SOC_RESET | U1.A1, U1.B3, U1.B1, U1.B2 | single | POWERHOLD: stock sets it to keep the supply on; the reference board's diode-OR. GPIO2_14: stock sets it at music start, no audible effect. B1: the net list still names it CHG_FULL "high = full": **wrong name**, it is STAT = "charging" (0 = charging, 1 = not charging) | [V stock V1.7.8; V EVK schematic; M REC:M7b 2026-11-30 run R1 (GPIO2_14); M REC:M5 2026-11-29 (STAT)] | `STOCK:V1.7.8` · `EVK:rknanod` · `REC:M7b` · `REC:M5` |
| F.030003-25 | TP_TX (TP4), TP_P / TP_M (TP7/TP8), TP_SCL / TP_VDD (TP9/TP11), INF_TP_SDA_U19 (TP10 ↔ U19.8?), TP12_PAD / TP13_PAD, GND (TP2, TP3, TP5, J6.BAT−) | — | single / inferred | photo only; the TP4 trace runs as the outer line of a 6-8-trace bus, endpoint unseen; TP12/TP13 traces join U8's short-side leads in raking light only | [M photo; U roles] | `BOARD:recon` |
| F.030003-26 | Side-B edge bundle (6-7 traces) and the J4 bundle (4-5 traces toward U6) | via clusters near J1 / U5 → area 3 / U7 / J3 corner; J4 top pins → around H5 → U6 | not drawn as nets (endpoints not followed) | photo batches 1, 2, 5, 6 | [M photo; U endpoints] | `BOARD:recon` |

The switch's own electrical figures (thresholds, switching times, supply): A3.18.01; U7's own properties: A3.17.02.

## 3. Derivation
**Claim D1 — SRC_SEL cannot be the USB switch's select.** A USB 2.0 data switch (7227) carries D±, not audio; switching it cannot
silence the headphones. GPIO0_12 high silences the DAC's output while the DAC keeps answering (F.030003-13), so GPIO0_12 controls
the analog path: an audio source select (U7 by position) or an amplifier-side line [D]. It breaks only if the measurement's
"silence" had another cause (none known).

**Claim D2 — GPIO0_14 on U8.S follows by polarity.** Stock sets GPIO0_14 = 1 for the player and 0 for USB DAC mode [V stock
V1.7.8]; the candidate's function table is S = 0 → HSD1, S = 1 → HSD2 with OE low, OE high = both off (F.030003-20); the loader
leaves GPIO0_14 an input reading 1 (pull-up) and loader mode's USB works [M] → the SoC sits on the leg selected by 1 [D]. What
would break it: GPIO0_14 on OE instead of S (then 1 = all off, contradicting the working loader-mode USB) [D]; so S is the only
consistent pin unless the switch is not of the 7227 type.

**Claim D3 — the inferred analog nets are the ones that carry safety weight.** The amplifier enable, mute, source select and DAC
power nets decide whether a click or a loud output reaches the jack (A3.00.15); all of them are inferred or single. Hence the
continuity items under the open questions have priority over the digital nets, which firmware already proves [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030003-1 | Software sequences that depend on an inferred net (mute position, source select, USB select, DAC power target) must be correct under every topology still open: e.g. the DAC muted in its register and the amplifier off before any analog switch moves, whatever sits where | F.030003-10..15, F.030003-20; C-2 | 0 · ~20 B (the extra line writes) · a few GPIO writes and the DAC's ramp wait per change · 0 | a pop or a loud burst if the guess is wrong | OPEN C-2 |
| R.030003-2 | The line the net list calls CHG_FULL is read as STAT "charging" (0 = charging); "full" is never inferred from it alone | F.030003-24; the candidate charger's pin table (A3.12.02) | 0 | "full" shown on a hot or cold cell that merely stopped charging | SETTLED (forced by F.030003-24) |
| R.030003-3 | Nets move from inferred to confirmed only by a continuity or measurement record or a firmware proof; the board description keeps the class per net so the builder can report which constraints rest on guesses | R.030001-2 | 0 · one class field per net · build-time only · 0 | silent reliance on a guess | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030003-1 | GPIO2_1 sits after the Bluetooth tap (C-2, the measured position) | Bluetooth playback must not rely on GPIO2_1 for silence, nor on GPIO1_4 alone (about −52 to −60 dB still passes); silence there = the DAC level and the module's gates | T.03.032-C |
| E.030003-2 | GPIO2_2 drives a regulator enable, not RESET | power-down / up sequences identical (supply off ≥ 1 ms covers both; the DAC needs RESET asserted once after its supply rises, A3.01.04); the back-powering question gets sharper (A3.00.08) | T.03.002-C |

## 6. Optimisations
None: nets are facts, not levers; the levers they carry are priced in A3.00.14.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030003-1 | board documentation / the schematic reconstruction | an inferred net drawn as confirmed | review against the net class column | re-classify | R.030003-3 |

## 8. Protection and security
Test pads on confirmed nets are physical attack points: TP4 (likely UART1A TX, the Bluetooth command line and the loader
banner), TP1 (storage clock: forcing it low at power-on may reach MaskROM), TP9-TP11 (I2C). Only an attacker of class K3 or
above, with the case open, reaches them; nothing there persists unless a write follows
(C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module — what the UART line gives;
C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence — what the storage clock
trick gives).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Analog route, mute and source select | T.03.032-C | GPIO0_12 → U7 select; ALC5686 HPO → U7; U7 → RT6863; mute position found | another topology | C-2, F.030003-12 / -13 / -15 |
| GPIO0_14 → U8 S; legs | T.03.036-C | as drawn | OE pin, or legs swapped | F.030003-20 |
| GPIO2_2 target | T.03.002-C | regulator EN or RESET | — | E.030003-2 |
| TP4 TX identity | T.03.033-D | loader banner at 115200 | no output | F.030003-25 |
| TP1 CLK | T.03.034-C | continuity to U2 CLK / U1 G11 | open | the MaskROM path (B2.00.04) |
| Level translator | T.03.001-C | SCLK passes U9 | direct | F.030003-9 |

## 10. Cross-links
- [A3.00.01 Board overview](01-board-overview.md) — the block diagram these nets fill in.
- [A3.00.02 Parts and identification](02-parts-and-identification.md) — which part each endpoint is.
- [A3.00.04 Pin table (board view)](04-pin-table.md) — every SoC pin with its net and board function.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](15-analog-audio-chain.md) — the analog nets in signal order.
- [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) — what GPIO1_4 and GPIO2_1 do at the amplifier.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the part SRC_SEL and perhaps INF_MUTE reach.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the USB switch on INF_USB_SEL.
- R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path — the open conflict on the mute net.
- R2.02.03 Tests of A3: board and chips — the continuity tests of the open questions.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1 (2026-01-19), a relative of the AT85163S ([S rel]); with HT85163A and HGSEMI PCF85163 sheets (relatives) |
| `DS:SGM7227-B.2` | SG Micro SGM7227 data sheet Rev B.2 (April 2024), sha256 e4ccbe9e…ec591 |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `REC:M7d` | device record M7d "M7d: microphone probe, second try (AU-A15)", run 2026-12-06; munix docs/m7d.md @8e4d7b4 (public) |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
