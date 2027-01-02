# A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)

> A3.04.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how long does the module wait for things, and how should the player feed its analog input so the Bluetooth stream sounds
as good as the chip allows?
**Answer:** timeouts (JieLi's example; the module's own values are hints from it): page 8 s, link supervision 8 s, a disconnect waits for
the link to end with no limit; no stop-on-silence on the sending side was found. The module hears our analog output behind the amplifier
enable (GPIO1_4) and before the wired mute (GPIO2_1), with a 16-bit ADC of only **80 dB dynamic range** (≈ 13 bits at full level, ≈ 10 bits
at −20 dB): every dB of attenuation before its ADC costs a dB of stream SNR, and the clip point is the missing number (T.03.159-W).
**GPIO1_4 low is no mute on this path:** with both of the module's gates open the tone still passes at about −52 to −60 dB; only the DAC
turned down (or the module's gates) silences it. Stock drives the DAC 5-15 codes louder while a receiver is connected.
**Status:** timeouts WORKING (the example's values, not ours); the level rule WORKING until T.03.159-W; where the tap sits relative to the
mute OPEN C-2; the analog path stays powered in Bluetooth mode (SETTLED C-28).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030405-1 | JieLi's example timeouts: page 8 s, link supervision 8 s (the general default is 20 s); a disconnect waits for the link to end in a loop of 100 ms steps with no limit. What our module's vendor build uses is not known | [V SDK:jieli-ac695n (the example's values); S default; U ours] | `SDK:jieli-ac695n` · `NOTES:research` |
| F.030405-2 | Stop on silence: nothing was found in the example for the sending side (it keeps encoding an open line input); the library's energy check belongs to receiving; JieLi's line-input emitter example was not opened | [V SDK:jieli-ac695n headers (the example); U vendor build] | `SDK:jieli-ac695n` · `NOTES:research` |
| F.030405-3 | JieLi FAQ: a speaker in its power-saving state is slow or silent on start: stop, 10 ms, start, wait about 1 s | [S JieLi FAQ as quoted] | `NOTES:research` |
| F.030405-4 | ADC: three 16-bit channels, dynamic range 80 dB (1 kHz, −60 dB), S/N 90 dB typ / 91 max, THD+N −70 dB, crosstalk −80 dB; the input full scale is not in the data sheet | [V DS:AC6956C-V1.1 Table 2-7 (p. 8), Features (p. 2); U full scale] | `DS:AC6956C-V1.1` |
| F.030405-5 | The Echo Mini's stock firmware tops out at −5 dB ≈ 1.12 Vrms at the DAC while streaming (calculated) | [S Echo notes] | `COMM:gnarlyr` · `NOTES:research` |
| F.030405-6 | On the board: clean at −20 and −10 dB DAC volume with a −6 dBFS tone, slight static at −30 dB | [M REC:T36 2026-12-31 first build] | `REC:T36` |
| F.030405-7 | The module taps after the amplifier enable and before the wired mute: GPIO2_1 high → Bluetooth plays, the wired output is silent; GPIO1_4 low → "static, the tone hardly there" on the speaker, headphones silent (the same on the Echo) | [M REC:T36 2026-12-31 settings 2-3; S Echo notes] | `REC:T36` · `COMM:gnarlyr` |
| F.030405-8 | Volume-step clicks (2 dB wheel steps on a steady tone) reach the stream too, as they reach the headphones | [M REC:T36 2026-12-31] | `REC:T36` · `NOTES:hardware` |
| F.030405-9 | Stock lowers the DAC attenuation code by 15 / 10 / 5 (up to 7.5 dB louder) for codes ≥ 71 / 41-70 / 21-40 while a receiver is connected | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030405-10 | Reviewers: Bluetooth loudness follows the Gain setting | [S reviews] | `NOTES:spec-audio` |
| F.030405-11 | Bluetooth Classic transmits in 625 µs slots (1600 slots/s); the radio's supply current pulses at that rate and its harmonics | [S Bluetooth Core specification as quoted] | `NOTES:research` |
| F.030405-12 | Latency: SBC encoding plus the sink's jitter buffer typically 100-200 ms, plus the module's input buffering, plus a speaker's ≈ 1 s wake from power saving; gapless holds by construction (the analog signal is continuous) | [S typical; U module buffering] | `NOTES:research` |
| F.030405-13 | SBC at bitpool 53 is roughly transparent for many listeners | [S] | `NOTES:research` |
| F.A30405-1 | **GPIO1_4 low is no mute on the Bluetooth path:** with both gates open the tone still comes through at about −52 to −60 dB against GPIO1_4 high (1100 Hz level 3-7 against 2000-2900) and was heard; with GPIO1_4 low **and the DAC turned down** nothing of the tone was found, on connecting or at rest (level under 1, the room's noise) | [M REC:T37B 2027-01-01 item 2; M REC:T37C 2027-01-01 item 1] | `REC:T37B` · `REC:T37C` |

## 3. Derivation
**D1. "Over 10 s" to disconnect.** Our command can be one or two polls late (3 s each) plus up to 8 s if the speaker does not answer
(F.030405-1) [D]. Condition: the example's page / supervision values hold for the vendor build.

**D2. SNR of the Bluetooth path.** The module's noise floor is fixed after any attenuation, so stream SNR = 80 dB − (dB below the ADC's
full scale) [D from F.030405-4]. 80 dB ≈ 80 / 6.02 = 13.3 bits at full level; at −20 dB ≈ 10 bits [D]. The SBC encoder adds its own floor
(bitpool-limited), so the analog stage should not be the weaker link: drive the module near full scale with 1-3 dB headroom for
inter-sample peaks [D]. REC:T36's static at −30 dB fits [M]. Conditions: the data sheet's dynamic range at 1 kHz, 25 °C; the module's
input gain is its firmware's and unknown.

**D3. Radio buzz.** 1.6 kHz current pulses (F.030405-11) that couple into the analog path or its ground appear as a buzz at 1.6 kHz and
multiples, in the wired output (if unmuted) and in the module's own ADC input [D]. Audibility at normal levels is unknown (T.03.160-W).

**D4. What passes with the amplifier off.** The tone at −52 to −60 dB with GPIO1_4 low (F.A30405-1) vanishes when the DAC is turned
down, so it is the DAC's own signal passing the disabled stage (a disabled op amp's feedback network or output still couples the input to
the node the module listens on), not radio pickup [D]. The "static" of REC:T36 setting 2 fits the same leak plus an input left
high-impedance [D]. Consequence: silence on the speaker needs the DAC level down or a module gate closed; GPIO1_4 alone is not enough.
Condition: one speaker, one DAC volume (−24 dB) in REC:T37B.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030405-1 | Every dB of attenuation before the module's ADC costs a dB of stream SNR and the clip point is unknown: software that drives the module must know the clip point (T.03.159-W) before it fixes a level (the level chosen, and whether the user's volume acts at the speaker: D1.00.03 Bluetooth level policy: the level the module hears, when it may rise, where the listener's volume acts; the mechanism: C9.05.07 The analog path into the Bluetooth module: fixed level mechanism, the mute lines, the order at entry and exit) | D2 | 0 · 0 · 0 · 0 | up to 20-30 dB of stream SNR lost at low listening levels, or clipping | WORKING |
| R.030405-2 | While streaming, GPIO1_4 must be high (the module listens behind it) and the wired output is silenced by GPIO2_1 high | F.030405-7 | 0 · 0 · 0 · 0 | Bluetooth silent or static; an unexpected wired output | OPEN C-2 |
| R.A30405-1 | On the Bluetooth path GPIO1_4 low is no mute: software that must silence the speaker must close the module's output gate or turn the DAC down, not rely on GPIO1_4 | F.A30405-1, D4 | 0 · 0 · 1 command or 1 I2C write · 0 | a faint tone on the speaker at −52 to −60 dB | SETTLED (forced by F.A30405-1) |
| R.030405-3 | The example keeps encoding an open line input with no stop on silence, so digital silence does not pause the stream; a pause must close a gate (what it closes: A3.04.04 R.030404-1) | F.030405-2 | 0 · 0 · 0 · 0 | hiss; a speaker that never sleeps | WORKING |
| R.030405-4 | A connect may last the 8 s page, and a command sent into it made the module miss the connect (REC:T27 first build): a second connect attempt must wait past the page; a `CHER` / `CLER` after `CH` undoes "connected" unless a poll has shown `CQO` (the wait chosen: C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check) | F.030405-1 | 0 · 0 · 0 · 0 | a missed connect; a speaker left in pairing mode | WORKING |
| R.030405-5 | After a report or a silent start, `CY0 00` → `CYOK` → `CY0 14` reopens only the output gate; a stream the speaker stopped needs a counted `CC00` (the JieLi FAQ's "stop, 10 ms, start" on `CV13`) | F.030405-3; A3.04.02 F.A30402-1 | 0 · ≈ 20 B code [E] · 2 commands · 0 | "connected but no sound" | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030405-1 | Connect to a switched-off device | `CLER` 5-8 s after `CL` (Echo); ours not recorded | T.03.156-W |
| E.030405-2 | 60 s of digital silence, then a tone | the tone is there at once, no message in between | T.03.157-W |
| E.030405-3 | USB DAC mode entered while Bluetooth streams | the source becomes the Realtek; the module, listening behind GPIO1_4, would stream the computer's audio; whether Bluetooth goes off is an open product choice (C9.04.03 Bluetooth off on USB DAC mode entry; the amplifier on and the CS43198 path down while the mode runs) | none |
| E.030405-4 | The SD card's clocks running during streaming | possible radio degradation (harmonics in the Bluetooth band) | T.03.019-W |
| E.A30405-1 | Streaming with GPIO1_4 low (the amplifier off to save power) | a faint tone leaks at −52 to −60 dB: neither silence nor usable sound; do not stream so | none (measured) |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030405-1 | A fixed DAC level just under the module's clip point, the user's volume at the sink | up to 20-30 dB more stream SNR at low listening levels | 0 · ≈ 50 B code [E] · 0 · 0; clipping if the clip point is wrong | medium | T.03.159-W | C9.05.07 The analog path into the Bluetooth module: fixed level mechanism, the mute lines, the order at entry and exit, D1.00.03 Bluetooth level policy: the level the module hears, when it may rise, where the listener's volume acts |

## 7. Corruption modes
None: no stored state; a wrong level distorts the stream (clipping) or adds noise, recoverable at once.

## 8. Protection and security
The analog input is an input on the module's side only: nothing flows from the module into our analog path (the board's settings in
REC:T36 2026-12-31 changed what the speaker heard, never what the headphones heard from the module). No defence needed; no persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| The module's input clip point | T.03.159-W | connected; 0 dBFS 1 kHz; DAC level in +1 dB steps from −30 dB; recorded on the receiver: a clear clip onset at L_clip | no clipping up to the DAC's 0 dB → run the DAC at full | R.030405-1, F.030405-4 |
| 1.6 kHz radio buzz | T.03.160-W | connected, streaming digital silence, wired unmuted, volume high: no audible tone | a 1.6 kHz-family buzz → keep the wired output silenced while streaming and check the stream itself | D3 |
| Connect to an absent device | T.03.156-W | `CLER` 5-8 s after `CL` | later than 9 s → the second try must wait longer | R.030405-4 |
| Suspend on silence | T.03.157-W | the tone at once after 60 s of silence | a pause or a message | R.030405-3, F.030405-2 |
| SD clocks against Bluetooth dropouts | T.03.019-W | fewer dropouts with the clocks gated, or no difference | more with the clocks gated | E.030405-4 |
| Where the module's AMUX input taps | T.03.032-C | after the amplifier enable, before U7's mute | elsewhere | C-2, D4 |

## 10. Cross-links
- [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](01-identity.md) — the chip's ADC and its AMUX pins.
- [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md) — the module's output gate and stream gate.
- [A3.04.04 Bluetooth profile rules (A2DP, AVDTP, AVRCP) that bind the player](04-profile-rules.md) — what a pause should close.
- [A3.04.06 Bluetooth module: the measured lag and why play/pause inverts](06-lag-and-inverted-play-pause.md) — the player-side timing around the stream.
- [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) — GPIO1_4 and GPIO2_1 on the wired path.
- [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) — the switch and the disputed mute.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — where the module's tap sits in the chain.
- [A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](../01-cs43198-dac/06-ramps-and-auto-mute.md) — why volume steps click, on the wire and in the stream.
- [A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../../physics/05-esd-latchup-emc/03-emc-and-coexistence.md) — the physics behind the buzz and the card clocks.
- C9.05.07 The analog path into the Bluetooth module: fixed level mechanism, the mute lines, the order at entry and exit — the kernel's analog-level mechanism for Bluetooth.
- C7.09.05 Levels and headroom: full scale, gain settings, the low gain 0x20 — levels and headroom across the audio path.
- D1.00.03 Bluetooth level policy: the level the module hears, when it may rise, where the listener's volume acts — the product's fixed Bluetooth level.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:AC6956C-V1.1` | Zhuhai JieLi AC6956C data sheet V1.1 (2020-03-19), sha256 23827805…c0eb |
| `SDK:jieli-ac695n` | JieLi AC695N soundbox SDK 3.1.0 (public; facts only, no code) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `COMM:gnarlyr` | community hardware notes on the Snowsky Echo Mini (public web) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:T27` | device record T27 "T27: the talk with the Bluetooth module", run 2026-12-31; munix docs/t27.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37C` | device record T37C "T37C: corrected Bluetooth driver (26/26 presses)", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
