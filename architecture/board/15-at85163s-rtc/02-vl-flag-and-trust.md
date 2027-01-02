# A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for

> A3.15.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** when is the RTC's time valid, and what can anything built on this board use it for?
**Answer:** the RTC loses the time when its supply falls below about 0.9 V (battery empty or cut off by its protection, if the RTC sits on
the cell side; or at every power-off, if it sits on a switched rail) and then sets its voltage-low flag VL (seconds register bit 7), which
stays until software writes the seconds. The time can be set to any value. So the hardware offers a
time that is neither monotonic nor authentic: it can serve as a display and a file-date hint, never as the order of records. With VL set the time is unknown.
**Status:** SETTLED as a constraint (forced by the register behaviour); VL behaviour on this exact part is a
relative's until T.03.257-W.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031502-1 | VL (02h bit 7) is set when the supply falls below Vlow (0.9 V typ, 1.0 V max at 25 °C) or the oscillator stops, and stays until software clears it (writing the seconds byte) | [S rel DS:PCF8563-R11.1 § 8.4.1.1 p. 14, Table 29 p. 32] | `DS:PCF8563-R11.1(rel)` |
| F.031502-2 | On the relative HT85163A the seconds bit 7 is VL, preset to 1 at power-up and set below 1 V (a copy cited earlier named it OSF) | [S rel DS:HT85163A register table] | `DS:HT85163A(rel)` |
| F.031502-3 | On the cell directly, the RTC runs as long as the protection does not cut the cell off (≈ 0.25-0.65 µA on the relative: nothing for 1200 mAh); whether it is on the cell or a switched rail is unknown | [D from F.031501-7; U rail] | `DS:PCF8563-R11.1(rel)` · `BOARD:recon` |
| F.031502-4 | After a protection trip (over-discharge) the RTC loses power if it is on the cell side, so VL is set | [D from F.031502-1, F.031502-3] | `NOTES:research` |
| F.031502-5 | Stock masks VL and can show a wrong time after an empty battery; the family's Linux driver refuses the time while VL is set | [V stock V1.7.8; V SRC:linux-rtc-pcf8563] | `STOCK:V1.7.8` · `SRC:linux-rtc-pcf8563` |
| F.031502-6 | FAT timestamps a computer writes are local time with 2 s resolution (no time zone) | [S FAT on-disk format, as described in the storage notes] | `NOTES:spec-storage` |
| F.031502-11 | The RTC's registers are plain I²C registers with no lock or write protection: the registers can be written at any time; the time survives power-off while the supply holds | [S rel DS:PCF8563-R11.1 § 8 p. 10 (no protection feature); D] | `DS:PCF8563-R11.1(rel)` |

The design rules that follow (records ordered by sequence number; an "unknown time" state) live in C6.06.06 Versions, migration and ordering
and C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time.

## 3. Derivation
**D1. The time is not monotonic.** Two independent ways break it: (a) a VL event resets or freezes it (F.031502-1, -4); (b) whoever sets
the clock can move it backwards (time zones, mistakes) [D]. Sequence numbers held with the
records themselves are monotonic by construction, so the order of records must come from them [D].
**D2. The time is not authentic.** It can be set by whoever sets the clock, so it is a display value, not proof of the real date [D from
F.031502-11].
**D3. Drift.** A 32.768 kHz tuning-fork crystal drifts by tens of ppm at room temperature and more at the temperature extremes (a
parabolic curve around its turnover point) [S general crystal data]; 20 ppm is ≈ 1.7 s per day [D]. The SoC's 24 MHz crystal can measure
it while running (T.03.259-W); correcting it is a convenience, not a constraint.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031502-1 | Nothing that needs a monotonic order (records, logs, "newest wins") can take it from the RTC; file times can only be compared for equality (the design rule: C6.06.06) | D1 | 0 · 0 · 0 · 0 | the newest record lost after a clock change | SETTLED (forced by F.031502-1, F.031502-11) |
| R.031502-2 | Nothing may treat the RTC's time as proof of the real date | D2 | 0 · 0 · 0 · 0 | a wrong date believed | SETTLED (forced by F.031502-11) |
| R.031502-3 | VL is read at every start; with VL = 1 the time is unknown (what the player shows and which dates files get is C3.03.06's and D's) | F.031502-1 | 0 · ~10 B [E] (part of the read, A3.15.01 R.031501-1) · 0 · 0 | a wrong time shown as right (stock's fault) | SETTLED (forced by F.031502-1) |
| R.031502-4 | VL is cleared only by writing a time someone confirmed (the seconds write clears it) | F.031502-1 | 0 · 0 · 0 · 0 | a "valid" flag on a garbage time | SETTLED (forced by F.031502-1) |

F.031502-7 to -10 were design statements under a fact id and are withdrawn as
facts (successors: R.031502-1..-3 here and the rules in C6.06.06 and C3.03.06).

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031502-1 | First start on USB after over-discharge | VL = 1 → the time is unknown | T.03.257-W |
| E.031502-2 | RTC on a switched rail (VL after every power-off) | time useful only while on; unknown after each cold start | T.03.257-W, T.03.258-C |
| E.031502-3 | The clock set backwards | nothing breaks (no ordering by time) | none |
| E.031502-4 | Time zone / daylight saving | a display concern only (FAT stores local time) | none |

## 6. Optimisations
None: the constraints make time irrelevant to correctness; there is nothing to optimise on the hardware side.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031502-1 | displayed time and file dates | supply loss or a mistaken setting | VL; range checks | the time is set again | R.031502-3 |

## 8. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| VL behaviour and the supply side | T.03.257-W | VL = 0 after 1 h off on battery, time ± 2 s | VL = 1 or a reset date | E.031502-2, F.031502-3 |
| Drift | T.03.259-W | tens of ppm | > 100 ppm | D3 |

## 9. Cross-links
- [A3.15.01 AT85163S RTC: identity and registers](01-identity-and-registers.md) — the chip, its bus and its register map.
- [A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md) — the protection trip that may cut the RTC's supply.
- C6.06.06 Versions, migration and ordering — records ordered by sequence numbers.
- C6.06.01 The settings store: the kernel's small whole-image store and its instances — the settings ring's sequence numbers.
- C3.03.06 Wall clock: RTC chip anchor plus TIMER interval; nothing ordered or secured by time — the "time unknown" state and the display.

## 10. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1 (2026-01-19), a relative ([S rel]) |
| `DS:HT85163A(rel)` | HT85163A data sheet (no revision printed), a relative ([S rel]) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `SRC:linux-rtc-pcf8563` | Linux kernel driver drivers/rtc/rtc-pcf8563.c (behaviour only) |
| `NOTES:spec-storage` | AP30 project notes: storage specification (private) |
| `NOTES:research` | AP30 project research notes (private) |
