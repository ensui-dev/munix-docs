# A3.04.09 Bluetooth module: energy by state

> A3.04.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does Bluetooth cost the battery, and what can software change?
**Answer:** the data sheet gives one figure only, 3 µA in the chip's soft-off mode; Bluetooth Classic SoCs of this class draw ≈ 5-15 mA
streaming SBC and tens to hundreds of µA idle (typical, not ours). Stock's Bluetooth runtime (7+ h, measured by one reviewer) bounds the whole player at
≈ 170 mA in that mode. The module must be unpowered whenever Bluetooth is off (and once powered it may connect and stream by itself);
a pause should close the radio stream, not only the module's output gate; polls every 3 s cost the module an answer each and nothing
measurable on the SoC's side. The amplifier and the DAC must stay on while streaming (the module listens behind the amplifier enable),
so "the analog path off in Bluetooth mode" saves nothing that can be had.
**Status:** WORKING: figures typical or unknown until T.03.162-B; the analog path in Bluetooth mode SETTLED C-28.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030409-1 | The module's current by state (on and idle, connected, streaming) is not in the data sheet | [U; V DS:AC6956C-V1.1, absence] | `DS:AC6956C-V1.1` |
| F.030409-2 | Typical Bluetooth 5.x audio SoCs draw ~5-15 mA streaming SBC and tens to hundreds of µA idle | [S typical; U this chip] | `NOTES:research` |
| F.030409-3 | Stock's Bluetooth runtime is 7+ h (one reviewer's measurement, A4.01.03 F.A40103-17), so the whole player draws ≤ ≈ 170 mA in that mode (1200 mAh / 7 h = 171 mA) | [S published review; D] | `NOTES:research` · published reviews |
| F.030409-4 | The Bluetooth chip off while Bluetooth is off is worth 0-5 mA in the stock budget (the module's idle draw, if it were left powered) | [U] | `NOTES:research` |
| F.030409-5 | Stock powers the module off after 45 s with no device outside the Bluetooth screen; today's driver does the same (ALONE_MS = 45 s unless asked to stay) | [V stock V1.7.8; V munix@8e4d7b4:services/bt/bt.c:25, 373-375] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030409-6 | A silent but open stream keeps both radios busy and the speaker awake | [D from A3.04.04 F.030404-9] | `NOTES:research` |
| F.030409-7 | Polls every 3 s cost the module one answer each (108 ms of its processing) and nothing measurable on the SoC's side | [D from F.030402-1] | `NOTES:research` |
| F.030409-8 | The amplifier must stay on during streaming (with it off the speaker hears only static, the tone leaking at −52 to −60 dB); its quiescent current is spent for nothing audible on the wire | [M REC:T36 2026-12-31 setting 2; M REC:T37B 2027-01-01 item 2; U figure] | `REC:T36` · `REC:T37B` |
| F.A30409-1 | The AC6956C's soft-off mode draws 3 µA; its internal 3.3 V LDO is rated for 150 mA load (at VBAT = 5 V) | [V DS:AC6956C-V1.1 Features (p. 2), Table 2-2 (p. 6)] | `DS:AC6956C-V1.1` |
| F.A30409-2 | Once powered the module may connect to a known speaker and stream by itself, so its streaming current can start with the power, before any user action | [M REC:T37 2027-01-01 items 1, 3; D] | `REC:T37` |

## 3. Derivation
**D1. Where Bluetooth-mode savings come from.** Not from the analog path (needed, F.030409-8, C-28) and little from the SoC's CPU; they
come from the screen (off), the wired output (silenced, no load current) and closing the stream on pause (both radios idle) [D]. The
module's own share is unknown until measured (T.03.162-B). Whether the module's soft-off (3 µA, F.A30409-1) is reachable at all depends on
how GPIO2_7 powers it (A3.04.01 D2): with its supply switched off it draws nothing, so soft-off matters only if the supply stays on [D].

**D2. What each powered minute costs.** With the typical figures (F.030409-2), a module left powered and idle costs tens to hundreds of µA (the stock
budget allows up to 5 mA for it, F.030409-4), streaming 5-15 mA: against the ≈ 170 mA of the whole player in Bluetooth mode that is 3-9 % while streaming [D from F.030409-2, F.030409-3;
conditions: typical, not this chip]. A module that connects by itself at power-up (F.A30409-2) streams from its first seconds, so powering
it only when the user turns Bluetooth on is also the energy rule [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030409-1 | The module must be powered only while Bluetooth is in use (the same constraint as R.030407-4 in A3.04.07; the idle timeout is the product's: D6.00.03 Auto power-off and timers: from a forgotten pause to off, the sleep timer, the Bluetooth idle timeout) | F.030409-4, F.030409-5, D2 | 0 · 0 · 0 · saves 0-5 mA idle [U] and any self-started stream | 0-5 mA (typical) all day; a stream nobody chose | WORKING |
| R.030409-2 | A pause that only closes the module's output gate may leave the radio stream open; to idle both radios and let the speaker sleep the stream must close (A3.04.04 R.030404-1) | F.030409-6 | 0 · ≈ 20 B code [E] · 1 command per pause · the streaming difference [U] (T.03.162-B) | both radios and the speaker kept awake | WORKING |
| R.030409-3 | In Bluetooth mode the DAC and the amplifier stay on; savings must come from elsewhere (screen, wired silencing, closing the stream) | D1, F.030409-8 | 0 · 0 · 0 · the amplifier's and the DAC's quiescent current while streaming | a silent stream | SETTLED C-28 |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030409-1 | A low-battery warning while streaming | the module stays as it is; at power-off it goes first, pins low (A3.04.07 R.030407-5) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030409-1 | A longer poll interval when nothing is owed | fewer module wake-ups (its energy, not the SoC's) | 0 · 0 · 0 · slower detection of silent failures | low | T.03.162-B | C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check, C4.03.06 Bluetooth mode |

## 7. Corruption modes
None: no stored state depends on the module's energy.

## 8. Protection and security
Attacker class K3 can keep the module powered (drain, radio exposure, streams by itself) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); see [A3.04.08 Bluetooth module as a closed radio computer: no update path, BrakTooth-class risk](08-closed-radio-computer.md). No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| The module's current by state: off, on and idle, connected, streaming, gate closed with the stream open, stream closed by `CC00` | T.03.162-B | USB meter, full cell, screen off: 5-15 mA streaming, < 1 mA idle-connected, a drop only when the stream closes | far higher → the Bluetooth budget changes; equal with the gate closed → `CY0 00` suspends the stream | R.030409-1, R.030409-2, C4.03.06 |
| How GPIO2_7 powers the module (soft-off reachable or not) | T.A3.401-C (continuity; A3.04.01) | a switched supply: 0 µA when off | the supply stays on → 3 µA soft-off matters | D1 |

## 10. Cross-links
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](07-power-and-back-powering.md) — the power line and when the module is on.
- [A3.04.04 Bluetooth profile rules (A2DP, AVDTP, AVRCP) that bind the player](04-profile-rules.md) — what a pause closes.
- [A3.02.04 RT6863: idle power, and when the amplifier may be off](../02-rt6863-amplifier/04-idle-power.md) — the amplifier's quiescent current that streaming keeps.
- [A3.01.11 CS43198: energy per state](../01-cs43198-dac/11-energy.md) — the DAC's current that streaming keeps.
- A4.00.01 Energy model facts: where the AP30's battery energy goes — the device's energy figures.
- C4.03.06 Bluetooth mode — the Bluetooth-mode budget.
- C4.02.01 Ranked levers — the power levers ranked by saving.
- D6.00.03 Auto power-off and timers: from a forgotten pause to off, the sleep timer, the Bluetooth idle timeout — the product's Bluetooth idle timeout.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:AC6956C-V1.1` | Zhuhai JieLi AC6956C data sheet V1.1 (2020-03-19), sha256 23827805…c0eb |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37` | device record T37 "T37: Bluetooth two-gate model check", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
