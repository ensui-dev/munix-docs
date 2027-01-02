# A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)

> A3.17.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is U7, the 16-lead part marked `A80Q` beside the 3.5 mm jack, what can it do to the sound, and what does any software
that drives its lines have to respect?
**Answer:** U7 is unidentified. The best candidate is a stereo SPDT audio switch with pop suppression of the WSP6580Q type (package and
marking class fit; no marking table found); a mic-path part is not ruled out. If it is the source switch, GPIO0_12 selects its input
(1 = the USB audio chip, 0 = the DAC) and it may also hold the MUTE that GPIO2_1 drives; on a relative part the mute releases over
~160 ms. Measured behaviour limits what it can be: GPIO0_12 high silences the DAC's output, GPIO2_1 high silences the wired output but
not Bluetooth (REC:T36). Nothing may rely on U7's MUTE as the only silencer.
**Status:** identity OPEN (U: marking); route and mute position OPEN C-2; ends with the continuity test T.03.032-C.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031701-2 | U7 is marked `A80Q` on the first line and `QAMc` on the second (read as `GAMc` / `9AMc` in one photo set); 16 leads, 4 per side, body ≈ 1.8 × 2.5 mm, pin-1 dot towards the transistor Q2 (`K2N`, SOT-23); side B, left of the RT6863, by the gold 3.5 mm jack and beside the electret capsule MK1. Candidate (package fits; marking unconfirmed, low-medium confidence): a WSP6580Q stereo SPDT audio switch; by position a mic-path part (switch or pre-amplifier) is as plausible as a jack switch | [M photo sets, several batches; U marking] | `BOARD:recon` · `COMM:distributor` |
| F.030015-4 (= F.030202-9) | Candidate: a WSP6580Q-class stereo SPDT audio switch with pop suppression, QFN1826-16L, supply 3.0-4.5 V. Its relative WSP6582C: select on 60 µs, break-before-make 50 µs, off 60 ns, MUTE active high with an internal pull-up, **mute-to-on 160 ms** with a 0.1 µF timing capacitor, on-to-mute 50 ns | [S distributor text for the candidate; S rel WSP6582C Rev 1.4] | `COMM:distributor` · `DS:WSP6582C-1.4(rel)` |
| F.A31702-1 | Two leads on U7's board-edge side stub into vias at the body edge; the USB audio chip's HPO_L / HPO_R traces (its pins 14 / 15) run ~7 mm on side A to vias within ±1 mm of the same place (far end unproven) | [M photo; U continuity] | `BOARD:recon` |
| F.A31702-2 | GPIO0_12 (the net `SRC_SEL`, single-ended) going 0 → 1 during playback silences the DAC's output while the DAC keeps answering on I2C; stock sets it 1 in USB DAC mode (ALC5686 side) | [M REC:M7b 2026-11-30 R1; V stock V1.7.8] | `REC:M7b` · `NOTES:spec-audio` · `STOCK:V1.7.8` |
| F.A31702-3 | GPIO2_1 high silences the wired output while the DAC keeps answering; with GPIO1_4 high the Bluetooth speaker keeps the tone (GPIO2_1 acts after the point where the module listens) | [M REC:M7b 2026-11-30 R1; M REC:T36 2026-12-31 setting 3] | `REC:M7b` · `REC:T36` |
| F.A31702-4 | With both Bluetooth gates open and GPIO1_4 low, the tone still reaches the module at about −52 to −60 dB below the level with GPIO1_4 high; with GPIO1_4 low **and** the DAC turned down nothing was heard | [M REC:T37B 2027-01-01 item 2; M REC:T37C 2027-01-01 item 1] | `REC:T37B` · `REC:T37C` |

The board roles of U7's lines (GPIO0_12 as source select, GPIO2_1 as the disputed mute) and the route through the amplifier are board
facts: [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — the two sources meet at U7, then the RT6863 drives both
jacks — and [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) — which
line silences what. The parts list row for U7 is F.030002-8 in [A3.00.02 Parts and identification](../00-board/02-parts-and-identification.md).

## 3. Derivation
**D1. What the candidate would mean, and its conditions.** If U7 is a WSP6580Q-class switch: (a) GPIO0_12 picks the amplifier's input
source; (b) its MUTE pin, if GPIO2_1 drives it, silences the amplifier's *input*; (c) an unmute takes on the order of the relative's
160 ms, which scales with the timing capacitor actually fitted (unknown), so any software that counts "sound is there" must wait for it
[D from F.030015-4, conditions: candidate identity U, relative timing S rel, capacitor U].
**D2. Measured behaviour against the two placements (C-2).** If GPIO2_1 were U7's MUTE *and* U7 sat ahead of the amplifier *and* the
Bluetooth module listened behind the amplifier, a muted U7 would silence Bluetooth too; REC:T36 heard Bluetooth with GPIO2_1 high
(F.A31702-3). So at least one of the three is false: the mute is elsewhere (between the output stage and the jacks), or the module
listens ahead of U7's mute, or U7 is not this kind of part [D]. REC:T37B adds that GPIO1_4 low does not fully cut what the module hears
(F.A31702-4): the module's input is not behind a hard switch controlled by GPIO1_4 alone [D].
**D3. Break-before-make.** Changing GPIO0_12 leaves the amplifier input open for the switch's break-before-make time (relative: 50 µs)
and then connects a source whose DC level may differ from the last one: a step at the amplifier input, audible if the amplifier is on and
unmuted [D from F.030015-4; condition: relative timing; DC offsets of the two sources U].
**D4. The unpowered USB audio chip.** With GPIO0_12 = 1 and no VBUS the switch would connect the amplifier input to the outputs of an
unpowered chip: silence, perhaps a DC step at the switch; this board case lives in [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md)
(its D6) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.A31702-1 | No silencing path may rest on U7's MUTE (GPIO2_1) alone: on the wired path GPIO1_4 low comes first; on the Bluetooth path the DAC level (and the module's gates) silence, since GPIO1_4 low still leaks −52 to −60 dB | D2, F.A31702-3, F.A31702-4 | 0 · 0 · one extra GPIO write per silencing step · 0 | a fault path that leaves the jacks or the speaker live | OPEN C-2 |
| R.A31702-2 | GPIO0_12 changes only while the output is silenced (amplifier off, or muted after GPIO1_4 low on the wired path) | D3 | 0 · 0 · 0 (ordering only) · 0 | a DC step (pop) at the amplifier input | WORKING |
| R.A31702-3 | After releasing a mute that may be U7's, "sound present" is counted only after the mute-to-on time of the fitted part (relative: 160 ms; measure it) | D1 | 0 · 0 · a 160 ms wait per unmute [S rel] · 0 | first notes lost or a UI that counts sound too early | WORKING |
| R.A31702-4 | GPIO0_12 and GPIO2_1 stay GPIO outputs (never muxed to a peripheral function) | F.A31702-2, F.A31702-3 | 0 · 0 · 0 · 0 | the source select or mute toggles at a clock rate | SETTLED (forced by F.A31702-2, F.A31702-3) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.A31702-1 | Source switched (GPIO0_12) while music plays unmuted | forbidden (R.A31702-2); if it happens, a step at the amplifier input | T.03.032-C |
| E.A31702-2 | U7 turns out to be a mic-path part | the source-switch reading of GPIO0_12 falls; GPIO0_12's measured effect (F.A31702-2) stays | T.03.032-C |
| E.A31702-3 | U7's supply rail is switched with VBUS or a regulator (unknown) | a mute-to-on sequence may re-run on every supply change; it would explain part of the silence after USB insertion | T.03.020-B |

## 6. Optimisations
None: U7 offers no lever beyond its select and (perhaps) mute lines; the only gain would be a shorter unmute wait once the fitted
part's timing is measured (R.A31702-3).

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.A31702-1 | the silence state | a stray write to GPIO0_12 / GPIO2_1 or their mux selects the other source or releases the mute | read-compare of the GPIO data, direction and mux registers | re-assert the levels | R.A31702-4, one owner for the pins |

## 8. Protection and security
Attacker class K3 (native code without the MPU) can drive GPIO0_12 / GPIO2_1 or remux them: the other source reaches the jacks, or a
mute releases (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). U7 itself holds no state that survives a reset (no persistence). Containment is only detection (read-compare) and one
owner of the pins; the weakest path is any code that can write the GPIO block.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| What is U7 (second marking line under magnification; pin count and which pins reach VBUS, GPIO0_12, GPIO2_1, HPO, the RT6863)? | T.03.032-C (= T.01.612-C) | a SPDT audio switch: two stereo inputs (HPO, DAC), select on GPIO0_12, outputs to the RT6863 | a mic-path part, or GPIO0_12 elsewhere | F.031701-2, C-2 |
| Is GPIO2_1 U7's MUTE, and where does the Bluetooth module listen? | T.03.032-C (= T.01.612-C) | GPIO2_1 reaches a mute after the amplifier, or the module taps ahead of U7 | GPIO2_1 = U7 MUTE and the tap behind the amplifier | C-2, R.A31702-1 |
| How long is the real unmute ramp? | T.03.032-C, then a scope shot of the jack at GPIO2_1 1 → 0 | 0.1-0.2 s | instant (no timed mute) | R.A31702-3 |

## 10. Cross-links
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — the route DAC / USB audio → U7 → RT6863 → both jacks, and its pop sources.
- [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) — what GPIO1_4 and GPIO2_1 silence, measured.
- [A3.00.02 Parts and identification](../00-board/02-parts-and-identification.md) — U7's parts-list row and the other unidentified parts.
- [A3.17.01 Unidentified chips and the GPIO2_14 line](01-unknown-chips-and-gpio2-14.md) — the other parts without a datasheet.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) — where the module listens.
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the other switch in the USB DAC path.
- R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path — the open conflict and its closing test.
- C1.01.23 Amplifier, mute and source lines (RT6863 and the source switch U7) — the kernel contract that drives these lines.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `COMM:distributor` | distributor listings (public web) |
| `DS:WSP6582C-1.4(rel)` | WSP6582C data sheet Rev 1.4, a relative of the U7 candidate ([S rel]; no copy on file) |
| `REC:M7b` | device record M7b "first sound", run 2026-11-30 (public) |
| `REC:T36` | device record T36 "sound over Bluetooth", run 2026-12-31 (public) |
| `REC:T37B`, `REC:T37C` | device records T37B / T37C (Bluetooth driver runs), 2027-01-01 (private; results published in R2.04.01) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (private, summarised on the AP30 site) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
