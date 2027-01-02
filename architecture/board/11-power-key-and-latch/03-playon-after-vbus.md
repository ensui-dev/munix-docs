# A3.11.03 PLAYON rising by itself after VBUS

> A3.11.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** why does the Power input go high when USB is plugged in with nobody touching the wheel, and what does that impose?
**Answer:** measured: PLAYON read high for ≈ 197 ms, from +4 to +201 ms and from +178 to +375 ms after VBUS, in 2 of 3 insertions (0 of 2 in an earlier record at 1 ms sampling).
The circuit is not traced; the most likely cause is reverse leakage of the OR diode lifting a key node held low only by a weak external pull-down while VBUS
charges the enable node (a B5819W-class Schottky leaks µA, doubling per ~10 °C); capacitive coupling or the 8 s timer circuit are alternatives. Enabling
the pad's built-in pull-down (42 kΩ typ) should shunt the leakage (T.03.028-W). Until then a PLAYON high that begins within 500 ms of a VBUS change counts
only if it lasts > 400 ms (C-9).
**Status:** WORKING (C-9; the cause is open).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031103-1 | After VBUS insertion PLAYON read high ≈ 197 ms, from +4 to +201 ms and from +178 to +375 ms after VBUS (starts 4 and 178 ms, latest end 375 ms), in 2 of 3 insertions, nobody touching the wheel | [M REC:T24 2026-12-27 R1; S timings from the project's hardware notes] | `REC:T24` · `NOTES:hardware` |
| F.031103-2 | Not seen in the two insertions of an earlier record at 1 ms sampling (2 of 5 insertions over both records) | [M REC:M5 2026-11-29 R1] | `REC:M5` |
| F.031103-3 | Stock ignores Power for 5 s after VBUS appears | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.031103-4 | Regulator enable = diode-OR of PLAYON, POWERHOLD, VBUS (reference board); GPIO2_5's pad pull-down 42 kΩ typ, 33-68 kΩ; MUNIX reads the pin with the pull off (stock's setting is read two ways) | [V EVK:rknanod Sch22 p. 8; V prelim DS:RKNANOD-1.8 Table 2-2 p. 20, Table 3-3 p. 36; V munix@8e4d7b4:boards/ap30/base/board.c board_early_init; S stock reading disputed] | `EVK:rknanod` · `DS:RKNANOD-1.8` · `CODE:munix@8e4d7b4` |
| F.031103-5 | Schmitt input thresholds at 3.3 V: Vt+ 1.36 / 1.6 / 1.86 V, Vt− 0.93 / 1.09 / 1.3 V (min / typ / max) | [V prelim DS:RKNANOD-1.8 Table 3-3 p. 36] | `DS:RKNANOD-1.8` |
| F.031103-6 | B5819W-class Schottky: reverse leakage in µA at room temperature, doubling per ~10 °C | [S Schottky data sheets (class figures)] | `NOTES:research` |
| F.031103-7 | A USB-C plug's VBUS and GND make contact before or with the data pins; VBUS rises in microseconds and can ring on a long cable | [S USB Type-C specification (no copy on file)] | `NOTES:research` |
| F.031103-8 | On VBUS insertion the headphone output also goes silent for ≈ 4.5 s (4,528-4,592 ms by ear, four settings of the audio lines alike; another artefact, C9.01.07) | [M REC:T24 2026-12-27 R1] | `REC:T24` |
| F.031103-9 | MUNIX today: a Power press that begins within 1,000 ms before or after a VBUS *rise* and ends as a short press (released before the 400 ms long-press time) is dropped at its release; its press event still passes; a VBUS fall opens no window (**MUNIX, not fixed**) | [V munix@8e4d7b4:services/power/plug.c:6-11, 49-61, services/power/include/munix/plug.h:19; products/ap30-player/main.c:1228-1229] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 Mechanism (a): leakage through the OR diode.** If the key node is held low only by a weak external pull-down R_pd and a diode connects it to the EN node,
the diode's reverse leakage I_R while VBUS lifts EN raises the key node to V = I_R × R_pd; 2 µA × 1 MΩ = 2 V > Vt+ (1.86 V max) [D]. The ~200 ms would be the
EN node's charge-up through the system start; the "sometimes", temperature or the VBUS ramp. **(b)** Capacitive coupling during the ramp into a high-impedance
node gives µs-ms pulses: too short for 200 ms unless the node has a large RC (~50-100 ms with a large resistor) [D]. **(c)** The 8 s timer circuit, if it
shares the key node, resetting when its supply appears [D]. Conditions: a weak external pull-down (the pad pull is off today), room temperature.

**3.2 The decisive test.** With the built-in pull-down on, (a) gives 2 µA × 42 kΩ = 0.08 V (0.14 V at 68 kΩ) ≪ Vt− (0.93 V min): the pulses vanish; under
(b) / (c) they remain or only shorten [D]. Cost of the pull-down: V_key / R_pd = 79 µA typ (49-100 µA) only while the key is pressed; the EN path must still
work with that extra load (it should: < 0.1 mA) [D from F.031103-4].

**3.3 Mask windows compared.** The two measured pulses ran from +4 to +201 ms and from +178 to +375 ms after VBUS (375 − 178 = 201 − 4 = 197 ms):
they start by 178 ms and the latest ends 375 ms after VBUS [D]. (Until 2027-01-01 this page took +375 ms as the latest start and added 197 ms again,
giving an end at ≈ 572 ms.) A 300 ms mask misses the later pulse's tail (300-375 ms, a 75 ms high that reads as a short press); a plain 500 ms mask
covers both with 125 ms to spare (an end up to 1.3× later); "begins within 500 ms and lasts ≤ 400 ms → ignore" covers every measured pulse too (start
≤ 178 ms, length ≈ 197 ms: a start 2.8× later and a pulse 2× longer still fit) and, unlike the plain mask, still accepts a real press held > 400 ms [D]. A real short tap inside the
window is lost in all variants; stock loses everything for 5 s [D]. Today's rule (F.031103-9) covers the measured pulses too (they begin within 1 s of the
rise and end as short presses); it does not cover a VBUS fall, and it lets the press event through before judging the release [D] (**MUNIX, not fixed**).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031103-1 | A PLAYON high that begins near a VBUS change can be a ghost (measured: starts ≤ 178 ms after the rise, ~200 ms long, ends ≤ 375 ms): software must not take it for a press; the window and duration rule are C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press's (working: begins within 500 ms of either edge and lasts ≤ 400 ms → ignored; stock's 5 s blanking is the safe fallback) | § 3.3 | 8 B [E] · ~40 B [E] · one compare per Power event · 0 | a screen toggle or a power-off request on every plug-in | WORKING (C-9) |
| R.031103-2 | If T.03.028-W confirms leakage: the internal pull-down on GPIO2_5 is enabled permanently and only a 500 ms rule is kept | § 3.2 | 0 · 4 B [E] · 1 GRF store at start · 79 µA typ while pressed | the ghost stays, or a pull fight if an external pull-up exists | WORKING (C-9) |
| R.031103-3 | A VBUS-caused start (key not pressed at start, VBUS present) runs the minimal charge path; a PLAYON ghost during that start must not count as "Power pressed" ([B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md)) | F.031103-1 | 1 B · ~20 B [E] · 0 · 0 | a full boot, or a power-off, on every plug-in | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031103-1 | Plug and unplug within the window | each VBUS edge restarts the window | none |
| E.031103-2 | Real Power press right after plugging in | accepted if held > 400 ms; a tap in the window is lost (stock loses it for 5 s) | none |
| E.031103-3 | Weak port: VBUS hovering near the charger's input limit, B-session-valid toggling | debounce VBUS (stock: 50 ticks); each edge a window | none |
| E.031103-4 | An artefact longer than 500 ms on some player | toggles the screen (harmless); if > 400 ms within the window it is accepted as a press | T.03.244-B |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031103-1 | A shorter mask than stock's 5 s | a real press right after plugging in works | 0 · 0 · 0 · 0; a rare long artefact toggles the screen | high | none | C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press |
| O.031103-2 | The pull-down fix (R.031103-2) | removes the artefact at its cause; the window can shrink | 0 · 4 B · 1 store · 79 µA typ while pressed | medium | T.03.028-W | [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031103-1 | Power state / UI state | the artefact read as a press (a toggle; a long one as a power-off request) | the VBUS edge timestamp | none needed | R.031103-1 |

## 8. Protection and security
Someone plugging a cable cannot turn the artefact into a harmful action beyond a screen toggle while the mask holds. A hostile charger could shape VBUS to
produce repeated ghosts: each costs at most a masked event [D]. Nothing persists. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Cause: does the pull-down remove the pulse? | T.03.028-W | GPIO2_5 internal pull-down on, 10 insertions logged at 1 ms: no pulse | pulses remain: coupling or the timer circuit | R.031103-1, R.031103-2, C-9 |
| Worst case and speed dependence | T.03.244-B | scope GPIO2_5 and VBUS, 30 insertions fast and slow: pulses ≤ ~250 ms, correlated with insertion speed | pulses > 500 ms (raise the window) or none on a scope (a firmware or loader effect) | R.031103-1 |

## 10. Cross-links
- [A3.11.01 Power key and the power latch](01-latch-circuit.md) — the latch and GPIO2_5's pulls.
- [A3.00.12 Hot-plug events](../00-board/12-hot-plug.md) — VBUS among the board's hot-plug events.
- [A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md) — the charger starts at the same moment.
- [A3.09.03 ALPS wheel: pressing while turning](../09-alps-wheel/03-push-switch-interaction.md) — a ghost press also masks the wheel.
- C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce — VBUS detection.
- C9.01.07 The 4.5 s silence after USB power arrives — the 4.5 s silence on plug-in.
- C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press — the mask window as designed.
- [B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md) — a cable start.
- R1.01.09 C-9 The PLAYON mask after a VBUS change — the window's working position.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T24` | device record T24 "USB power and the silent output", run 2026-12-27 (public) |
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
