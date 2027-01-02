# A3.07.08 JD9853 panel: energy

> A3.07.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What does the panel (controller + glass, without the backlight) cost, and which states move it?
**Answer.** **~15 mA displaying, ~30 µA asleep** (the reference module's figures; the JD9853 sheet's current rows are "TBD"). At a playback
draw of ~115 mA, sleeping the panel while the screen is off saves 13 % of the current (~15 % more playback). A still picture costs the SoC
nothing (the panel refreshes from its own frame memory); the bus costs 14-93 µJ per full frame, independent of bus speed. One second of
backlight equals about 1,100-3,200 full-frame transfers at a 3.3 V bus, so the backlight and the panel's own awake current dominate. Lower
frame rates (42 Hz) cut only the dynamic part (≤ 30 % of an unknown share).
**Status:** WORKING (relative figures; T.03.224-B measures).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030708-1 | 15 mA displaying, 30 µA asleep (the reference module with the same controller and glass); the JD9853 sheet gives its sleep-in and IOVCC currents only as "TBD" | [S rel reference module's sheet § 4.3; V prelim DS:JD9853-V1.01 § 10.2 p. 156 (TBD)] | `NOTES:research` · `DS:JD9853-V1.01` |
| F.030708-2 | Bounds from typical controllers: 5-15 mA × V_panel → ~17-50 mW awake | [S typical controller class; U this module] | `NOTES:research` |
| F.030708-3 | Asleep ~30 µA → ~0.1 mW | [S rel reference module's sheet § 4.3; D] | `NOTES:research` |
| F.030708-4 | One byte over the 8080 bus: 0.1-0.65 nJ (3 rises × C V², C 10-20 pF, V_IO 1.8-3.3 V [U which]); a full frame of 142,080 B: 14-93 µJ for the bus alone (47-93 µJ at 3.3 V); the SoC side (DMA + SRAM reads, 35,520 words) 1.5-3 µJ | [D] | `NOTES:research` |
| F.030708-5 | Rendering a full frame on core A (5-20 cycles a pixel, 71,040 px): 12-85 µJ; 60 fps full-screen animation all-in: 1.7-11 mW | [D; cycles U] | `NOTES:research` |
| F.030708-6 | Bus energy is independent of bus speed (energy per transition) | [D] | `NOTES:research` |
| F.030708-7 | Sleep break-even: E_tr ≈ a few mJ of re-init and blank frames against a 15 mA saving: T_be ≪ 1 s | [D] | `NOTES:research` |
| F.030708-8 | Partial, idle (8-colour) and sleep modes rank below normal mode in power, without figures | [V prelim DS:JD9853-V1.01 § 8.6.1 p. 83] | `DS:JD9853-V1.01` |
| F.030708-9 | The IO voltage of the panel bus (1.8 or 3.3 V) is unknown; it changes the bus term 3.4× | [U] | `NOTES:research` |
| F.030708-10 | Playback average ~115 mA (1200 mAh / 10-11 h, reviewers' figures) | [D from S reviewers] | `NOTES:research` · `VENDOR:hidizs-ap30` |

## 3. Derivation
**3.1 Sleep saving.** 15 / 115 = 13 % of the playback current; runtime × 1 / (1 − 0.13) ≈ +15 % [D]. Conditions: the reference module's 15 mA
applies to this module; the playback average is a reviewers' figure.

**3.2 Frame-rate saving.** Dynamic part ∝ α C V² f; 42 / 60 → −30 % of the dynamic share; the static share (oscillator, bias, pumps) is
unchanged; the split is unknown [D].

**3.3 Screen energy ranking.** One second of backlight at the default level ≈ 100-150 mJ ([A3.08.03 Backlight: energy](../08-backlight-driver/03-energy.md)).
At a 3.3 V bus (47-93 µJ a frame) that is 100 / 93 ≈ 1,100 to 150 / 47 ≈ 3,200 full-frame transfers; at a 1.8 V bus (down to 14 µJ) up to
~10,700 [D]. The panel's own awake current (~55 mW at 3.7 V) and the backlight dominate; transfer optimisations move ≤ 5-10 % of screen-on
energy [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030708-1 | An awake panel behind a dark backlight costs ~15 mA for nothing: the panel must sleep whenever the screen is off | § 3.1, F.030708-7 | 8 B · ~40 B [E] · 2 commands per off · saves ~15 mA while off | ~15 % of runtime lost with the screen off | SETTLED (forced by F.030708-1, F.030708-7) |
| R.030708-2 | Display energy is set first by the time lit and the brightness, second by changed pixels (choice of budgeting: C4.03.02 Screen on) | § 3.3 | 0 · 0 · 0 · 0 | effort spent where energy is not | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030708-1 | Quick re-checks of the screen (off / on within seconds) | a grace-period policy ([A3.07.03 JD9853 panel: the sleep state machine](03-sleep-state-machine.md) O.030703-2) | none |
| E.030708-2 | Idle mode with the backlight off | useless (it only saves with the light on) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030708-1 | 42 Hz on still screens | part of 15 mA × 30 % | flicker risk | low | T.03.223-W, T.03.224-B | C4.02.10 Screen |
| O.030708-2 | Changed-pixel flushes only | bus energy ∝ changed pixels | dirty tracking | high | C8.08.03 | C8.08.03 Optimisations across display and input: every lever of C8 in one list, with the energy ranking |

## 7. Corruption modes
None known: energy states do not corrupt data; an awake panel behind a dark backlight risks image retention
([A3.07.03 JD9853 panel: the sleep state machine](03-sleep-state-machine.md) C.030703-2).

## 8. Protection and security
Battery denial by keeping the panel awake: prevented by the kernel-owned screen policy
(C8.02.04 Kernel-owned backlight policy: programs cannot override it). Cost: none. No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Panel current awake / asleep / 60 against 42 Hz (F.030708-1, -2) | T.03.224-B | 15 mA order, SLPIN ~0 | > 25 mA, or no difference awake against asleep | § 3.1-3.2 |
| Panel bus IO voltage (F.030708-4, -9) | T.03.004-B | VCC_1 3.3 V | 1.8 V (bus term × 0.3) | F.030708-4, § 3.3 |
| Render cycles per pixel (F.030708-5) | none (a software figure; measured with the UI, not the chip) | 5-20 cycles | — | F.030708-5 |

## 10. Cross-links
- [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../../physics/01-cmos-and-logic/01-switching-energy.md) — the C V² law behind the bus term.
- [A3.07.03 JD9853 panel: the sleep state machine](03-sleep-state-machine.md) — sleep timing and what sleep keeps.
- C4.03.02 Screen on — the screen-on budget.
- C4.02.10 Screen — the screen as an energy lever.
- A4.01.02 Per-chip power: what each part draws in each state — the measured power of each consumer.
- [A3.08.03 Backlight: energy](../08-backlight-driver/03-energy.md) — the backlight, the larger consumer.
- [A3.07.05 JD9853 panel: bus timing limits](05-bus-timing.md) — the bus whose energy F.030708-4 counts.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 8.6.1, § 10.2 |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page (battery capacity, playback time) |
| `NOTES:research` | AP30 project research notes (private; the reference module's sheet, reviewers' figures); conclusions re-derived in § 3 |
