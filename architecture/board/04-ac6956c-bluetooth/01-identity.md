# A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified

> A3.04.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which chip is the Bluetooth transmitter, how sure is that, and what kind of thing is it?
**Answer:** U17, marked `JL / …-56C4`, QFN-32 4 × 4 mm: a **JieLi AC6956C with 4 Mbit flash** (AC695N series, "BR23"), with its own
24.000 MHz crystal (Y4) and a coax pigtail to an FPC antenna. Its data sheet (V1.1) gives **Bluetooth 5.1** (the vendor advertises 5.3)
and **no enable or reset pin**, so the RKNanoD's "enable" line GPIO2_7 must switch the module's supply or act on a pin function; which
is not traced. It is a separate computer with a radio and its own firmware, joined to the RKNanoD by two UART wires (UART1A,
115200 8N1), that power line and an analog audio input that listens to our amplifier side. Its firmware very likely descends from
JieLi's emitter example (the search lasts 25.7 s, the example's 25.6 s); the UART command set is the module vendor's own. The Snowsky
Echo Mini uses the same chip with another firmware version (`CV15` against our `CV13`).
**Status:** WORKING (identification by marking, a distributor listing and the Echo Mini's module; no ID read-out is possible).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030401-1 | U17: JL logo, `…-56C4` (the production code before the dash not published), QFN-32, side B top edge; Y4 24.000 MHz beside it; D16 (marked `88`, a TVS?) by U17 / Y4 | [M photo] | `BOARD:recon` |
| F.030401-2 | The code after the dash is the chip: 56 = AC69**56**, C = variant, 4 = Mbit of flash; the characters before the dash are a production code | [S chip-mark guide] | `COMM:kagaimiq` |
| F.030401-3 | A distributor sells an "AC6956C4" in QFN-32 4 × 4 mm (LCSC C5339900) | [S distributor listing] | `COMM:distributor` |
| F.030401-4 | AC6956C data sheet V1.1 (2020-03-19): Bluetooth V5.1 + BR/EDR + BLE; 32-bit DSP with FPU up to 240 MHz; SBC and AAC decode; USB 2.0 full-speed OTG; three UARTs (UART0 and UART1 with DMA); ADC: three 16-bit channels, dynamic range 80 dB, S/N 90 dB, THD+N −70 dB (1 kHz, −60 dB); two 16-bit DAC channels (S/N 95 dB, 11 mW into 32 Ω); line inputs AMUX0 L/R (pins 28 / 27), AMUX1R (pin 8), AMUX2 L/R (pins 7 / 6); transmit power 4 dBm typ, 6 dBm max; receiver −90 dBm | [V DS:AC6956C-V1.1 Features (p. 2), Table 1-1 (pp. 3-5), Tables 2-6 / 2-7 / 2-8 / 2-10 (pp. 8-9)] | `DS:AC6956C-V1.1` |
| F.030401-5 | Hidizs advertises Bluetooth 5.3, which this chip's data sheet does not back (5.1); the Echo Mini's module also reports 5.1 | [V DS:AC6956C-V1.1 Features (p. 2); S vendor page; S Echo Mini notes] | `DS:AC6956C-V1.1` · `VENDOR:hidizs-ap30` · `COMM:gnarlyr` |
| F.030401-6 | The Echo Mini's module also carries `-56C4`: the same chip and the same command set; its firmware says `CV15`, ours says `CV13` about 1.3 s after power-up | [S Echo Mini hardware notes; M REC:T20 2026-12-31] | `COMM:gnarlyr` · `REC:T20` |
| F.030401-7 | The module firmware very likely descends from JieLi's emitter example: its service name is `JL_A2DP_SRC` (Echo); the example's search lasts 20 × 1.28 s = 25.6 s, against 13-26 s on the Echo and 25.7 s on ours (`CS00` → `CSEN`); the example's page timeout is 8000 ms, against a 5-8 s connect give-up on the Echo | [V SDK:jieli-ac695n (the example's values only); S Echo notes; M REC:T37B 2027-01-01 run 1; D lineage] | `SDK:jieli-ac695n` · `COMM:gnarlyr` · `COMM:gilb` · `REC:T37B` |
| F.030401-8 | The UART command set (`CS00`, `CQ00` …) is in neither JieLi's SDK nor its documents (English and Chinese searches): it is the module vendor's | [S research searches; U] | `NOTES:research` · `SDK:jieli-ac695n` |
| F.030401-9 | Antenna: the coax centre pad → a series 0402 → U17's pin row, two unfitted shunt footprints (NP2, a pi match) and two more next to Y4 (NP1); the braid on a large ground pad; an FPC antenna `B_1597-2.4G_A1` on the back cover | [M photo] | `BOARD:recon` |
| F.030401-10 | Nets: BT_EN from U1 ball C3 (GPIO2_7) to the module (which U17 pin or part is not known; the chip has no EN pin, F.A30401-1); BT_UART_TX from ball D2 (GPIO2_16) → U17 RX; BT_UART_RX ball D3 (GPIO2_17) ← U17 TX; stock sets UART1 route A at 115200 for the module | [V stock V1.7.8; S board nets] | `STOCK:V1.7.8` · `BOARD:recon` |
| F.030401-11 | Audio reaches it analog: it samples the amplifier-side signal (after GPIO1_4's enable, before GPIO2_1's mute) and encodes SBC itself; no digital audio path to it exists in the RKNanoD's stock firmware (level and the GPIO1_4 leak: A3.04.05) | [M REC:T36 2026-12-31 settings 1-3; V stock V1.7.8, absence] | `REC:T36` · `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030401-12 | Which AMUX pins the board uses is not traced | [U] | `NOTES:hardware` |
| F.030401-13 | Its firmware lives in its own flash (4 Mbit per the marking); the RKNanoD cannot verify or repair it (it sees only the UART) (**hardware** (no software can fix it)) | [D from F.030401-2, F.030401-10; U for this part's update path] | `NOTES:research` |
| F.A30401-1 | The AC6956C's 32 pins include no enable, chip-select or reset pin: power enters at VBAT (pin 10, 2.2-5.5 V), LDO_IN (pin 9, charger input, shared with PB5), BT_AVDD (11) and VDDIO (31, 2.2-3.6 V, "IO power 3.3 V"); pin 14 (PB1, pulled up by default) carries a "Long Press Reset" function and also UART1RXA; UART1 can also sit on PA0 / PA1 (the AMUX0 pins) or on USBDP / USBDM | [V DS:AC6956C-V1.1 Features (p. 2), Table 1-1 (pp. 3-5), Table 2-5 note 1 (p. 7); D reading of the multi-line cells] | `DS:AC6956C-V1.1` |

## 3. Derivation
**D1. Why a missing ID read-out does not weaken the identification much.** Three independent supports: the marking's code (56C4) decodes
to AC6956C / 4 Mbit by the chip-mark convention; a distributor lists exactly that part in this package; the Echo Mini's module with the
same code speaks the same command set [D]. What is not proven is the firmware vendor and version lineage; behaviour findings from the
Echo are hints, not facts about ours (F.030401-6). The 25.7 s search (F.030401-7) adds a fourth, weaker support for the lineage.

**D2. What "BT_EN" can be.** With no enable pin (F.A30401-1), GPIO2_7 high can only (a) switch the module's VBAT through a load switch,
(b) feed VBAT directly from the GPIO (then the module's whole draw, several mA to tens of mA in bursts, comes through the RKNanoD's pad),
or (c) drive a module pin such as PB1's long-press function [D]. Stock and MUNIX treat it as a supply switch (low = off, all pins low:
A3.04.07), which fits (a) and (b); the back-powering risk is the same in all three. Which one it is decides how much current the pad carries
(T.A3.401-C).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030401-1 | The RKNanoD reaches the module only through its power line (GPIO2_7), its UART (GPIO2_16 / 17) and the analog level it hears: software must treat everything the module sends as untrusted input and can control nothing else in it | F.030401-10, F.030401-11, F.030401-13 | 0 · 0 · 0 · 0 | a radio gateway trusted by the player | WORKING |
| R.030401-2 | Findings about the Echo Mini's `CV15` are hypotheses for `CV13` until measured on the board's module | F.030401-6 | 0 · 0 · 0 · 0 | wrong protocol assumptions | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030401-1 | A unit reports another `CVxx` | log the version; keep a protocol that does not assume the answer pattern ([A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md)); never send CV15-only commands (`C 86` / `C 87`) | T.03.161-W |

## 6. Optimisations
None: identity offers no lever; the levers are the power line (A3.04.07) and the poll rate (A3.04.09).

## 7. Corruption modes
None on our side: its flash is unreachable from the RKNanoD.

## 8. Protection and security
A compromised module is a radio-side attacker (K5) sitting on UART1; no update path is known (the analysis: [A3.04.08 Bluetooth module as a closed radio computer: no update path, BrakTooth-class risk](08-closed-radio-computer.md)). Persistence: whatever is in its flash stays
for the device's life.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Which AMUX pins carry our audio, and where in the analog path they tap | T.03.032-C | AMUX0 L/R (28 / 27) to a node after the amplifier enable, before the wired mute | another input or tap point | C-2, the level budget (A3.04.05) |
| Version and answers of our firmware to the uncharted commands | T.03.161-W | see A3.04.02 | — | E.030401-1 |
| What GPIO2_7 drives (a load switch, VBAT directly, or a pin function) | T.A3.401-C (new: continuity from ball C3 to U17 pins 10 / 14 or to a load switch, module unpowered) | a load switch or VBAT | PB1 or another pin | D2, A3.04.07, A3.04.09 |

## 10. Cross-links
- [A3.00.01 Board overview](../00-board/01-board-overview.md) — where U17, Y4 and the antenna sit.
- [A3.00.02 Parts and identification](../00-board/02-parts-and-identification.md) — the parts table with U17's marking and evidence.
- [A3.00.03 Nets](../00-board/03-nets.md) — the BT_EN and UART nets.
- [A2.14.02 UART1 route A: the link to the Bluetooth module](../../chip/14-uart/02-uart1-for-bluetooth.md) — the SoC's side of the UART.
- [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md) — what the module understands and the two gates that decide its sound.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](05-timeouts-and-audio-input.md) — the analog input and its level.
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](07-power-and-back-powering.md) — the power line and the pin order.
- [A3.04.08 Bluetooth module as a closed radio computer: no update path, BrakTooth-class risk](08-closed-radio-computer.md) — the module as an attacker's foothold.
- [A3.04.09 Bluetooth module: energy by state](09-energy.md) — what the module costs the battery.
- C1.01.25 Bluetooth module (AC6956C): its power, its two serial lines and the model of its two gates — the driver contract.
- C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle — the UART's timing and interrupt load.
- C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check — the protocol the kernel speaks to the module.
- C11.02.03 Other chips' firmware and state: JieLi Bluetooth, ALC5686, SD NAND controller, and the register-only chips — the supply-chain view of firmware we cannot check.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:AC6956C-V1.1` | Zhuhai JieLi AC6956C data sheet V1.1 (2020-03-19), sha256 23827805…c0eb |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `COMM:kagaimiq` | community guide to JieLi chip markings (public web) |
| `COMM:distributor` | distributor listings (public web) |
| `COMM:gnarlyr` | community hardware notes on the Snowsky Echo Mini (public web) |
| `COMM:gilb` | community Bluetooth device notes for the Echo Mini (public web) |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `SDK:jieli-ac695n` | JieLi AC695N soundbox SDK 3.1.0 (public; facts only, no code) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T20` | device record T20 "T20: the Bluetooth module, listen only", run 2026-12-31; munix docs/t20.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
