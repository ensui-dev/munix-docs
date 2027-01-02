# A3.02.04 RT6863: idle power, and when the amplifier may be off

> A3.02.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does the amplifier cost when nothing is heard, and in which modes may software switch it off?
**Answer:** the relative's sheet gives 8.4 mA per chip without load (× the rail voltage: 84 mW at ±5 V, an example only, rails unknown).
Top-down, stock's playback total leaves a residual of **≈ 26-105 mA** for the amplifier, the analog output stage and the headphone load;
balanced costs +35-45 mA more. Nothing is measured yet. The amplifier may be off when nothing plays (after a pause hold time), but **not**
while Bluetooth streams (the module listens behind the amplifier enable; amplifier off gave static, and it is no mute there anyway) and
**not** in USB DAC mode (the ALC5686's output reaches the jacks through it).
**Status:** figures WORKING until T.03.022-B (C-25); the Bluetooth rule SETTLED C-28; the USB DAC rule WORKING (T.03.130-D).




## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030204-1 | 4.2 mA per amplifier = 8.4 mA per chip without load; supply ±2.5 to ±17 V (a relative's figures; the same row is F.030201-3 in [A3.02.01 RT6863: identity, outputs and the level it can deliver](01-identity-and-outputs.md)) | [S rel] | `DS:SRT6863(rel)` |
| F.030204-2 | Playing silence: amplifier ≈ 8.4 mA × total rail voltage (84 mW at ±5 V, example only; rails unknown); paused today: the same (all stays on); off with GPIO1_4 = 0: current unknown | [S rel; D; U off current] | `DS:SRT6863(rel)` |
| F.030204-3 | No current measurement of the AP30 exists; reviewers' runtimes give 105-122 mA for SE playback | [U measurement; S runtimes] | `NOTES:research` |
| F.030204-4 | Identified consumers sum to 16.4-79 mA; the residual (amplifier + analog output stage + headphone load) is ≈ 26-105 mA | [D from the power study's budget] | `NOTES:research` |
| F.030204-5 | Balanced output costs +35-45 mA over SE; nothing else in the list depends on the jack | [D from review runtimes] | `NOTES:research` |
| F.030204-6 | Headphone amplifiers typically draw 1-3 mA quiescent, below the relative's 8.4 mA; C-25's working position takes the 8.4 mA | [S general] | `NOTES:research` |
| F.030204-7 | Bluetooth needs GPIO1_4 = 1: amplifier off gave static with the tone hardly there on the speaker; and GPIO1_4 low does not silence the Bluetooth path (−52 to −60 dB remains with the module's gates open) | [M REC:T36 2026-12-31 first build setting 2; M REC:T37B 2027-01-01] | `REC:T36` · `REC:T37B` |
| F.030204-8 | In USB DAC mode stock sets GPIO1_4 = 1; the ALC5686's output reaches the jacks through the analog switch U7 and the RT6863 (inferred route) | [V stock V1.7.8; S route] | `STOCK:V1.7.8` · `NOTES:research` |
| F.030204-9 | Stock Bluetooth runtime 7+ h (one reviewer's measurement, A4.01.03 F.A40103-17) → ≤ 168 mA average | [S (published review); D] | published reviews |
| F.030204-10 | Turning the screen off changes nothing for the amplifier | [D] | `NOTES:research` |
| F.030204-11 | Device figures (their home is C4.03.03 Paused and standby): paused with the analog path on 41-120 mA (≈ 10-29 h); analog path down after a hold time, screen off, panel asleep, core B gated 2-10 mA (≈ 5-24 days) | [D from the power study] | `NOTES:research` |
| F.A30204-1 | Today the amplifier stays on while the player plays or is paused, until power-off or a failure; the Bluetooth service does not touch it | [V munix@8e4d7b4:services/player/player.c; services/bt/bt.c] | `CODE:munix@8e4d7b4` |
| F.A30204-2 | The Bluetooth module has two gates: the stream (turned over by every press of the speaker's key and every pause/play command sent, opened by a new connection, its state not reported: the replies alternate per press) and the output gate set by the player (it cannot start a stopped stream); a driver that counts every reply and command got 26 of 26 presses right | [M REC:T37B 2027-01-01, REC:T37C 2027-01-01] | `REC:T37B` · `REC:T37C` |

## 3. Derivation
**D1. Break-even of switching it off.** The waits of the power-down draw what staying on would draw, so the extra energy is only the
control traffic (a few ms of core A, [A3.01.11 CS43198: energy per state](../01-cs43198-dac/11-energy.md) D3); against the amplifier's 8.4 mA × rails (e.g. ≈ 25 mA at the battery for
±5 V through a 3.8 V conversion) plus the DAC's 8-15 mA, the break-even is milliseconds [D]. So energy says "off almost at once"; the hold
time is set by resume latency and pop risk, e.g. 2-10 s (the Echo Mini's open firmware uses 10 s [S]) [D].

**D2. Why the amplifier is a large share.** The residual of 26-105 mA and the +35-45 mA for balanced both scale with the output stage; a
bigger or doubled stage explains the balanced cost naturally [D]. If the quiescent part is only 8.4 mA × rails (e.g. 84 mW ≈ 25 mA at the
battery), the rest is load-dependent (volume, impedance) [D]. T.03.022-B splits it.

**D3. Bluetooth mode cost.** The amplifier's quiescent current is spent for nothing audible while streaming but cannot be saved: it carries
the signal the module samples [M REC:T36]. The DAC is likewise needed. Savings in Bluetooth mode come from the screen and from muting the
wired output (GPIO2_1), not from the analog path [D]. GPIO1_4 low is not even a mute there (F.030204-7): the module's gates and the DAC level
do the silencing.

**D4. Bluetooth paused.** With the player's output gate closed the module sends nothing, whatever the stream's state; the stream's state
cannot be read from the replies (F.A30204-2). So the amplifier may go off only while the output gate is closed, and must be back on, with its
start and the switch's mute-to-on time waited out, before the gate opens [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030204-1 | Going idle: mute → amplifier off → DAC output stage off (amplifier first, C-27); after minutes, DAC supply off. The hold time is a choice (choice: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier) | D1 | 0 · ≈ 30 B code · the resume latency (amplifier start + the switch's mute-to-on) per resume · saves 26-105 mA paused (upper bound) | 26-105 mA paused | WORKING C-27 |
| R.030204-2 | The amplifier must be on whenever Bluetooth streams or USB DAC mode is active; in Bluetooth mode the wired output is silenced with GPIO2_1, never with GPIO1_4 | F.030204-7, F.030204-8 | 0 · 0 · 0 · the amplifier's current for the whole session | no Bluetooth or USB DAC sound | SETTLED C-28 (Bluetooth); WORKING (USB DAC) |
| R.A30204-1 | While Bluetooth is paused the amplifier may be off only while the player's output gate to the module is closed, and must be on (and settled) before that gate opens | D4, F.A30204-2 | 0 · ≈ 20 B code · one GPIO write per gate change + the start wait · saves the amplifier's current while paused | a gap or a click at the start of the stream | WORKING |
| R.030204-3 | Amplifier current figures are unmeasured: any budget that uses them must carry them as [U] until T.03.022-B | F.030204-3 | 0 · 0 · 0 · 0 | decisions on invented figures | SETTLED (forced by F.030204-3) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030204-1 | Bluetooth paused for long (the output gate closed) | the amplifier may go off after the hold time; on again and settled before the gate reopens (R.A30204-1) | T.03.022-B |
| E.030204-2 | USB DAC mode with the computer asleep (VBUS on) | invisible to the SoC; amplifier stays on; screen off after the normal timeout | T.03.135-D |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030204-1 | Amplifier off after the pause hold time | 8.4 mA × rails (relative) up to a large part of 26-105 mA | 0 · ≈ 30 B code · resume latency: amplifier start [U] + the switch's mute-to-on time · saves the gain | medium | T.03.022-B, T.03.120-W | C4.02.09 Analog hold |

## 7. Corruption modes
None: the amplifier keeps no state.

## 8. Protection and security
K3 can keep the amplifier on (battery drain) or off (silence, Bluetooth dead) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). A nuisance, not lasting harm: nothing persists past the next
start.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Amplifier quiescent current and each pause step (F.030204-2/-3) | T.03.022-B | a clear drop at the amplifier step, larger than at the DAC step (≈ 8.4 mA × rails per C-25; a typical driver would give 1-3 mA) | < 1 mA everywhere → keep the simple pause | R.030204-1, C-25 |
| USB DAC route through the amplifier | T.03.130-D | tone audible while the CS43198 NAKs | tone needs GPIO2_2 = 1 | R.030204-2 (C-28 USB part) |
| The amplifier's start time after GPIO1_4 high | T.03.120-W | ≤ 8 ms (stock's wait) | longer | R.A30204-1's wait |

## 10. Cross-links
- [A3.02.01 RT6863: identity, outputs and the level it can deliver](01-identity-and-outputs.md) — the chip and its relative's current.
- [A3.02.02 RT6863: the enable line and the disputed mute line](02-enable-and-mute-lines.md) — the lines that switch it.
- C4.03.01 Playback, screen off — the playback budget.
- C4.03.03 Paused and standby — the paused budget and its device figures.
- C4.03.06 Bluetooth mode — the Bluetooth budget.
- C4.02.09 Analog hold — the lever as a run-time decision.
- C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — when the analog path goes down.
- [A3.01.11 CS43198: energy per state](../01-cs43198-dac/11-energy.md) — the DAC's share.
- [A3.04.09 Bluetooth module: energy by state](../04-ac6956c-bluetooth/09-energy.md) — the module's share.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) — where the module listens.
- C9.04.03 Bluetooth off on USB DAC mode entry; the amplifier on and the CS43198 path down while the mode runs — Bluetooth in USB DAC mode.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:SRT6863(rel)` | Semiteh SRT6863 figures as quoted by a relative's listing ([S rel]; no copy of the sheet on file) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T37C` | device record T37C "T37C: corrected Bluetooth driver (26/26 presses)", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
