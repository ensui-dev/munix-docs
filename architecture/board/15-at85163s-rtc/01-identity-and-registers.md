# A3.15.01 AT85163S RTC: identity and registers

> A3.15.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what keeps the wall-clock time on the AP30, how is it reached, and what does its register map look like?
**Answer:** an AnalogTek AT85163S (U3, MSOP-8, mounted rotated 180°, beside its 32.768 kHz crystal Y5) on the I2C0A bus (GPIO2_10 SCL,
GPIO2_11 SDA) at 7-bit address 0x51 — the bus and address of the PCF8563-compatible clock on Rockchip's reference board. No AnalogTek
data sheet exists in any source found; the number and package match the PCF85163 / PCF8563 family, and two sheets of same-numbered
relatives (HT85163A, HGSEMI PCF85163) give the same register map: control at 00h-01h, BCD time at 02h-08h (seconds bit 7 = VL, the
"time not guaranteed" flag, set at power-up), alarms 09h-0Ch, CLKOUT control 0Dh (clock output on after power-up), timer 0Eh-0Fh. On a
relative it keeps time from 1.0 V, needs 1.8 V for I²C, and draws about 0.25 µA with CLKOUT off. The SoC has no RTC of its own.
**Status:** WORKING (register map from relatives only; family identity high confidence).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031501-1 | Marking `AnalogTek` / `AT85163S` / `+2551M`, MSOP-8, pin-1 dot; mounted rotated 180° (pin 1 = the lead next to Y5); right of the storage chip on side A | [M photo, three views] | `BOARD:recon` |
| F.031501-2 | Bus I2C0A = GPIO2_10 (ball D5, SCL) / GPIO2_11 (SDA); 8-bit address 0xA2 (7-bit 0x51); stock reads and writes the time there | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.031501-3 | Rockchip's reference board V0.1 carries a HYM8563 RTC on I2C0A at 7-bit 0x51 with a 32.768 kHz crystal; its V2.2 I²C index no longer lists it | [S reference board schematic V0.1 p. 11] | `EVK:rknanod` |
| F.031501-4 | No AnalogTek data sheet was found (general, Chinese and distributor searches, twice); the number and MSOP-8 match the PCF85163 / PCF8563 family; relatives with the same number (HT85163A, HGSEMI PCF85163) have the same registers | [U AT85163S sheet; S rel] | `DS:HT85163A(rel)` · `DS:PCF85163-HG(rel)` · `NOTES:research` |
| F.031501-5 | Pinout assumed as the PCF85163's: 1 OSCI, 2 OSCO (by the crystal), pins 5-8 on the row with three 0402 parts | [S photo reading; U pinout] | `BOARD:recon` |
| F.031501-6 | Y5 `AQQT` / `T53F`, 2-pad, next to U3: the 32.768 kHz RTC crystal by position | [S position] | `BOARD:recon` |
| F.031501-7 | On the relative PCF8563: VL (02h bit 7) is set when VDD falls below Vlow (0.9 V typ, 1.0 V max at 25 °C) or the oscillator stops, and only the interface clears it; supply current with the interface idle and CLKOUT off 0.25 µA typ / 0.50 µA max at 3.0 V and 25 °C (0.40 / 0.65 µA over −40 to +85 °C), with CLKOUT at 32 kHz 0.55 / 1.0 µA; CLKOUT is enabled after power-up (0Dh bit 7 FE = 1) | [S rel DS:PCF8563-R11.1 § 8.4.1.1 p. 14, § 8.7 p. 19, Table 27 p. 23, Table 29 pp. 31-32] | `DS:PCF8563-R11.1(rel)` |
| F.031501-8 | The family's register map: 00h control_status_1 (TEST1, STOP, TESTC), 01h control_status_2 (TI/TP, AF, TF, AIE, TIE), 02h-08h seconds (VL bit 7), minutes, hours, days, weekdays, century/months, years (BCD), 09h-0Ch alarms (AE bit 7), 0Dh CLKOUT control, 0Eh timer control, 0Fh timer; the address auto-increments; a START latches the time into a read copy, so one burst read is consistent | [S rel DS:HT85163A register table; S rel DS:PCF8563-R11.1 § 8 p. 10] | `DS:HT85163A(rel)` · `DS:PCF8563-R11.1(rel)` |
| F.031501-9 | Supply on the relative: 1.0-5.5 V with the interface idle (at 25 °C), 1.8-5.5 V with I²C active at 400 kHz; reliable oscillator start above 1.3 V; inputs VIL ≤ 0.3 VDD, VIH ≥ 0.7 VDD | [S rel DS:PCF8563-R11.1 Table 29 pp. 31-32 and note 1] | `DS:PCF8563-R11.1(rel)` |
| F.031501-10 | Whether U3 sits on the cell or on a switched rail: unknown | [U] | `BOARD:recon` |
| F.031501-11 | The RKNanoD has no on-chip RTC (none in the TRM's block list or memory map) | [V TRM:RKNANOD-1.0 ch. 1 block list and address map (absence)] | `TRM:RKNANOD-1.0` |
| F.031501-12 | Stock masks VL, so it can show a wrong time after an empty battery; the Linux driver for the family refuses the time while VL is set | [V stock V1.7.8; V SRC:linux-rtc-pcf8563] | `STOCK:V1.7.8` · `SRC:linux-rtc-pcf8563` |
| F.031501-13 | The kernel's board file declares the device `rtc` ("AT85163S clock with its own crystal") on i2c0 at 7-bit 0x51 with the roles rtc_i2c_scl / rtc_i2c_sda, kind `todo` ("driver not written") | [V munix@8e4d7b4:boards/ap30/board.toml (pins GPIO2_10/11; device rtc)] | `CODE:munix@8e4d7b4` |
| F.031501-14 | Test pads `SCL`, `SDA`, `VDD` near U19 (below the encoder): whether they belong to I2C0A is not established (see A3.17.01) | [M photo; U net] | `BOARD:recon` |
| F.A31501-1 | On the relative HT85163A the bits FE (CLKOUT on), VL, TD1, TD0, TESTC and AE are preset to 1 at power-up, and VL is set when the supply falls below 1 V | [S rel DS:HT85163A functional description and register table] | `DS:HT85163A(rel)` |

## 3. Derivation
**D1. Why the PCF8563 map is a safe working model.** Three independent facts point the same way: the number (85163 ≈ PCF85163), the package
(MSOP-8, the PCF8563's TSSOP/MSOP class) and the reference board using a PCF8563-compatible part at the same bus and address; two
relatives with the same number confirm the layout [D from F.031501-3, -4, -8]. It breaks if T.03.259-W reads registers that do not behave
as BCD time. All electrical figures below are the relatives', not the AT85163S's [condition].
**D2. Reading the time.** One burst read of 00h-08h is consistent because the START latches the time (F.031501-8). The time is *not set*
if: no answer; VL = 1; STOP or TEST1 = 1; any BCD digit or range is wrong; or the year is before the build's year [D]. **Setting it:** write
00h = 0, then 02h-08h in one transfer (writing the seconds byte clears VL), read back, check that seconds move within 1.2 s; writing all
time registers in one transaction avoids a torn time across a reset [D].
**D3. CLKOUT.** On after power-up (F.031501-7, F.A31501-1): about 0.3 µA more on the relative (nothing against 1200 mAh: ≈ 0.2 mAh per
month) and a 32 kHz clock on a board trace near audio — an EMI source, and a spur whose harmonics fall in the audio band only if it
couples [D; conditions: relative figure; whether CLKOUT is wired is U (T.03.258-C)].
**D4. I²C levels.** If U3 is on the cell (VDD up to 4.35 V while charging) and the bus is pulled to the SoC's 3.3 V, VIH = 0.7 × 4.35 =
3.05 V: 0.25 V of margin; at 4.2 V, 0.36 V [D from F.031501-9; conditions: relative thresholds, cell side U, pull-up rail assumed 3.3 V].
Below 1.8 V the relative keeps time but may not answer on I²C, so a reply failure at a very low cell is not proof the time was lost [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031501-1 | Software reads 00h-08h in one transfer and treats the time as unset on no answer, VL = 1, STOP / TEST1 = 1, bad BCD or range, or a year before the build | D2, F.031501-7, F.031501-8 | 8 B RAM · ~120 B code [E] · one 9-byte I²C read (≈ 0.3 ms at 400 kHz) per read · 0 | a wrong time shown and used for file dates | WORKING |
| R.031501-2 | Setting the time: 00h = 0, then 02h-08h in one transaction, read back, verify the seconds move | D2 | 0 · ~80 B code [E] · two transfers + ≤ 1.2 s check · 0 | a torn time; VL left set | WORKING |
| R.031501-3 | CLKOUT is switched off (0Dh = 0) unless T.03.258-C shows it is used | D3 | 0 · ~20 B [E] · one I²C write per cold start · saves ≈ 0.3 µA [S rel] | ≈ 0.3 µA and a 32 kHz emitter near audio | WORKING |
| R.031501-4 | The RTC keeps its own state across SoC resets; a reset in the middle of a transfer can leave SDA held low, so the I2C0A bus needs the 9-clock recovery before first use | F.031501-2, F.031501-8 | 0 · 0 (shared bus recovery) · ≤ 9 SCL clocks per start · 0 | a stuck SDA blocks the bus | SETTLED (forced by F.031501-8) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031501-1 | No answer at 0x51 | time unset; no retry storm | T.03.257-W |
| E.031501-2 | Reset in the middle of a time write | one-transaction write; VL and consistency checked on read | none |
| E.031501-3 | A different RTC part on a later production run | the read checks (BCD, ranges) reject garbage | none |
| E.031501-4 | Cell below 1.8 V but above 1.0 V | the RTC may keep time without answering on I²C (D4) | T.03.257-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031501-1 | CLKOUT off | ≈ 0.3 µA off-state (≈ 1 % of the off drain); less EMI | ~20 B code · one I²C write · 0 | high | T.03.258-C | C1.01.35 Clock chip (AT85163S on I²C bus 0) |
| O.031501-2 | Read the RTC once at start, then keep time from the SoC timer; write back only when the time is set | fewer I²C transfers | 8 B RAM · drift between reads (T.03.259-W) | high | C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time | C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031501-1 | the stored time | supply below ~0.9 V; a torn write | VL flag; BCD and range checks | the time is set again | R.031501-1, R.031501-2 |

## 8. Protection and security
The RTC is writable by any native code (attacker class K3) and by whoever sets the clock; its contents **persist** across power-off and
reflashing as long as its supply holds. Nothing may depend on it for security or ordering: [A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](02-vl-flag-and-trust.md) — the RTC's time is neither monotonic nor authentic. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Does the RTC keep time while off? | T.03.257-W | set, power off 1 h on battery, start: VL = 0, time ± 2 s | VL = 1 or a reset date: a switched rail, the clock is useless while off | F.031501-10, A3.15.02 |
| RTC pins: VDD, CLKOUT and INT nets | T.03.258-C | VDD on the cell side; CLKOUT and INT unconnected (or INT to a GPIO) | CLKOUT to a SoC clock pin (then keep it on) | R.031501-3, D4 |
| Drift and register behaviour | T.03.259-W | seconds advance 1 per s; drift against the 24 MHz crystal within tens of ppm over 1 h | registers not behaving as BCD time (model wrong) or drift > 100 ppm | D1, O.031501-2 |

## 10. Cross-links
- [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../../chip/17-rtc/01-no-on-chip-rtc.md) — why the board needs this chip at all.
- [A2.15.04 I2C devices per bus and route](../../chip/15-i2c/04-devices-per-bus.md) — what else sits on I2C0A and I2C1C.
- [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../../physics/03-clocks-and-oscillators/01-crystal-oscillators.md) — why a 32.768 kHz tuning fork drifts.
- [A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](02-vl-flag-and-trust.md) — when the time is valid and what it may be used for.
- [A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md) — a protection trip that may cost the time.
- [A3.17.01 Unidentified chips and the GPIO2_14 line](../17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) — the `SCL`/`SDA`/`VDD` pads and U19.
- C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time — the kernel's wall-clock service built on this chip.
- C1.01.35 Clock chip (AT85163S on I²C bus 0) — the driver contract.
- C1.01.14 I2C: transactions for named devices — the bus driver and its recovery.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic (facts only) |
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1 (2026-01-19), a relative ([S rel]) |
| `DS:HT85163A(rel)` | HT85163A data sheet (no revision printed), a relative ([S rel]) |
| `DS:PCF85163-HG(rel)` | HGSEMI PCF85163 data sheet (2023-12-19), a relative ([S rel]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `SRC:linux-rtc-pcf8563` | Linux kernel driver drivers/rtc/rtc-pcf8563.c (behaviour only) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private) |
