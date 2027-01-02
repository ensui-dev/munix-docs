# A3.16.01 Headphone detect: the circuit

> A3.16.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how can software know that a headphone is plugged in, and what happens electrically while a plug goes in?
**Answer:** only the 3.5 mm jack has a detect the SoC sees: GPIO0_13 (ball B7), 0 = empty, 1 = plugged. A second input stock polls with it,
GPIO2_8 (ball A6), reads 1 always, also with a 4.4 mm plug: its role is unknown. The 4.4 mm jack has no detect reaching the SoC or the DAC,
and the DAC's own HP_DETECT input sees neither jack. While a 3.5 mm plug slides in, it shorts outputs to ground and the channels to each
other for milliseconds and the detect changes during the slide, so any protection must act on the first edge, before a debounce settles.
GPIO0_13 cannot wake the chip from its sleep mode (only GPIO2 pins can).
**Status:** polarity and the missing 4.4 mm detect measured (SETTLED); nets untraced; the stock pull state OPEN C-19.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031601-1 | GPIO0_13 (GPIO0_B5, ball B7) is the **3.5 mm detect**: 1 = plugged, 0 = empty | [M REC:M5 2026-11-29; M REC:M7a 2026-11-30 R3] | `REC:M5` · `REC:M7a` |
| F.031601-2 | GPIO2_8 (GPIO2_B0, ball A6) is polled by stock together with GPIO0_13; it reads 1 always, also with a 4.4 mm plug; role unknown (on the related Echo Mini player the same pin is read as a second detect) | [V stock V1.7.8; M REC:M5 2026-11-29; M REC:M7a 2026-11-30 R3; S relative device] | `STOCK:V1.7.8` · `REC:M5` · `REC:M7a` · `NOTES:research` |
| F.031601-3 | The DAC's HP_DETECT input (VP domain) sees neither jack; stock disables it | [M REC:M7a 2026-11-30 R3; V stock V1.7.8] | `REC:M7a` · `STOCK:V1.7.8` |
| F.031601-4 | The 4.4 mm jack: no detect reaches the SoC (GPIO0_13 and GPIO2_8 unchanged by a 4.4 mm plug) or the DAC | [M REC:M7a 2026-11-30 R3] | `REC:M7a` |
| F.031601-5 | Stock's jack poll only posts a pause to the player: it writes no GPIO and no DAC register; there is no single-ended / balanced switch in the firmware; both jacks play at the same time | [V stock V1.7.8; M REC:M7b 2026-11-30 R1] | `STOCK:V1.7.8` · `REC:M7b` |
| F.031601-6 | Stock debounces the jack for 0.5 s | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.031601-7 | A 3.5 mm plug slides past the contacts: tip and ring touch the sleeve spring for milliseconds, shorting an output to ground and the channels to each other; a scratch is heard at the current volume; the detect changes during the slide | [S jack mechanics; M polarity (F.031601-1)] | `NOTES:research` |
| F.031601-8 | Jack switches bounce like any contact; an insertion takes tens of ms | [S contact physics] | `NOTES:research` |
| F.031601-9 | Jacks: J3, a small gold barrel (mark `Y`, 3.5 mm by size), and J4, a larger barrel (mark `B`, 4.4 mm by size), on the USB edge; `88`-marked parts (probably TVS diodes) near both (D11, D12 by J3; D19-D21 by J4) | [M photo; S TVS reading] | `BOARD:recon` |
| F.031601-10 | Detect drain: set by the jack switch and the pull; ≤ 100 µA per closed path (a 33-68 kΩ pad pull at 3.3 V gives 49-100 µA while the switch holds the line low, i.e. while empty) | [U; D from the pad pull range] | `NOTES:research` · `DS:RKNANOD-1.8` |
| F.031601-11 | The PMU's wake sources from the low-power mode are GPIO2 and the GPIO2 interrupt only: GPIO0_13 cannot wake the chip; GPIO2_8 (a GPIO2 pin) could | [V TRM:RKNANOD-1.0 § 5.3.3 Wakeup source] | `TRM:RKNANOD-1.0` |
| F.031601-12 | Unplugging while playing loud is harmless electrically (the amplifier is unloaded) | [D] | `NOTES:research` |
| F.031601-13 | The kernel's board file gives GPIO2_8 the role `hp_detect_a` and GPIO0_13 `hp_detect_b`, both inputs; the device `jack` is kind `todo` ("driver not written") | [V munix@8e4d7b4:boards/ap30/board.toml (pins GPIO2_8, GPIO0_13; device jack)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. Polarity.** GPIO0_13 reads 1 plugged and 0 empty; with a pull-up on the line (pad or external), the jack's normally closed switch
ties the line to ground while empty and the plug lifts it [D from F.031601-1]. If stock's pulls are off (C-19 position b), the clean 1
implies an external pull-up [D]. The drain then flows while the jack is *empty*, not while plugged (F.031601-10) [D; condition: pull-up
topology].
**D2. Why the edge, not the debounce.** The harmful part (shorts, a scratch at volume) happens during the slide, within tens of ms
(F.031601-7, -8), before any debounce can settle; so a protection that waits for the debounce (stock: 0.5 s) always comes after the
noise. Only an action on the first edge, within one input-poll period, can catch most of it; the debounce then decides plugged or
unplugged [D]. The 4.4 mm jack gives no edge at all (F.031601-4): nothing electrical can trigger a protection for it [D].
**D3. Sleep.** Because GPIO0_13 is not a wake source (F.031601-11), a plug change during the chip's sleep mode is seen only at the next
wake; the level must be read again then [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031601-1 | A protection against the 3.5 mm insertion noise must act on the first detect edge, within one input-poll period (≤ 10 ms), and hold until the detect has been stable for the debounce (0.5 s); what happens after (pause, resume, cap) is policy: D1.00.02 Headphone plug policy: what the player does after the debounce | D2 | 4 B [E] state · ~40 B [E] code · one GPIO read per poll · 0 | scratch and noise at volume during insertion | WORKING |
| R.031601-2 | No plug event exists for the 4.4 mm jack: any protection for it cannot be triggered by the plug (the start cap and wait-for-Play are the policy that covers it: D1.00.01 Start cap and wait for Play: the values, and what counts as a start) | F.031601-4, D2 | 0 · 0 · 0 · 0 | a 4.4 mm insertion at full level | SETTLED (forced by F.031601-4) |
| R.031601-3 | GPIO0_13 and GPIO2_8 are read as inputs only; never driven | F.031601-1, F.031601-2 | 0 · 0 · 0 · 0 | a pin fight with the jack switch | SETTLED (forced by F.031601-1) |
| R.031601-4 | The detect is read again on every wake from the sleep mode (GPIO0 is not a wake source) | D3, F.031601-11 | 0 · ~8 B [E] · one read per wake · 0 | a plug change during sleep is missed | SETTLED (forced by F.031601-11) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031601-1 | Headphones plugged into 3.5 mm during playback | act on the edge; after the debounce the policy decides (it may re-apply the start cap) | T.03.261-W |
| E.031601-2 | 4.4 mm plugged during playback | no detect; sound continues at the current volume | none (nothing to detect) |
| E.031601-3 | Both jacks used | both play (no switch) | none |
| E.031601-4 | Detect bounce during a slow insertion | many edges; each re-arms the hold; the decision after a stable 0.5 s | T.03.261-W |
| E.031601-5 | A plug change while the chip sleeps | seen at the next wake (R.031601-4) | T.03.261-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031601-1 | An edge interrupt on GPIO0_13 (both edges by flipping the level trigger) instead of polling | reaction below one poll period; no periodic wake for the jack | ~4 B RAM · ~30 B code [E] · one interrupt per edge · saves the poll's wake-ups | medium | [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md) | C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request |

## 7. Corruption modes
None for data: the detect holds no state. A stray write to GPIO0_13's direction or mux makes the detect read wrong; a read-compare of
the GPIO0 direction register catches it.

## 8. Protection and security
Hearing is the stake (C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit): the edge action reduces insertion
noise; the start cap and wait-for-Play limit the level for both jacks. The only attacker path is code that can mute or unmute the DAC or
remux the detect pins (attacker class K3); the detect holds nothing that persists. Cost: none beyond R.031601-1.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Detect nets: GPIO0_13 to J3's switch, GPIO2_8's destination, J4's detect pins | T.03.260-C | GPIO0_13 to the 3.5 mm switch pin with a pull-up; GPIO2_8 to an unpopulated or J4-unrelated net | GPIO2_8 to J4 (then a 4.4 mm detect exists but is wired wrong or unused) | R.031601-2, C-19 |
| Detect bounce and slide timing | T.03.261-W | GPIO0_13 logged at 100 µs through 30 insertions and removals: bursts ≤ 20-50 ms | bursts > 0.5 s | R.031601-1 |
| The detect's drain, empty and plugged | T.03.260-C (pull-up found) + a current reading | ≤ 100 µA empty, ~0 plugged | more, or while plugged | F.031601-10 |
| 4.4 mm wiring | T.03.037-C (J4 wiring) | balanced (L±, R± separate) | parallel wiring | C-26 (balanced topology) |

## 10. Cross-links
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — balls, domains and pulls of GPIO0_13 and GPIO2_8.
- [A3.00.12 Hot-plug events](../00-board/12-hot-plug.md) — the jack among the other hot-plug events of the board.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](../00-board/15-analog-audio-chain.md) — both jacks fed by one output stage, no switch between them.
- [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../../physics/07-electromechanics-and-perception/01-contact-bounce.md) — the bounce law behind F.031601-8.
- C7.09.03 Headphone plug: silence on the first edge, report after the debounce, clamp on request — the kernel mechanism that reacts to the edge.
- C1.01.36 Headphone detection (GPIO0_13, GPIO2_8) — the driver contract for the detect.
- D1.00.02 Headphone plug policy: what the player does after the debounce — what the player does after the debounce.
- C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit — hearing harm as an asset.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `REC:M7a` | device record M7a "CS43198 bring-up, silent", run 2026-11-30 (public) |
| `REC:M7b` | device record M7b "first sound", run 2026-11-30 (public) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (pad pull range) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private) |
