# A3.04.08 Bluetooth module as a closed radio computer: no update path, BrakTooth-class risk

> A3.04.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what can an attacker in radio range do through the module, and what can the player do about it?
**Answer:** the module is a separate computer with its own closed BR/EDR stack and flash, and **no known update path**: its bugs stay. A
compromised module is a **K5 attacker sitting on UART1**: it can send arbitrary bytes (≤ 11.5 kB/s), flood (bounded), lie about state or
stay silent. It has no bus access, no DMA and no memory shared with us, and its analog pins only listen to our output. So the UART parser
is the trust boundary, no privileged action follows a UART frame without a matching action on the device, and the power pin is the last
control (Bluetooth off = no radio surface). Powered, the module may connect to a known speaker by itself and stream what it hears. The
2021 BrakTooth disclosure listed three other JieLi chips; the AC6956C is not listed, and whether they share code is unknown.
**Status:** WORKING (the narrow channel follows from the board; the risk assessment is derived); the BrakTooth wording SETTLED FC-49.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030408-1 | The module keeps mutable firmware in its own flash; who can change it: the radio side if its stack has bugs, its UART update protocol if one exists, a person with the case open (K7) on its pads; MUNIX cannot verify or repair it | [U for this part; D] | `NOTES:research` |
| F.030408-2 | No update path is known for the board's module; JieLi fixed AVRCP and message-pool issues in 2025-11 and 2026-07 emitter builds that cannot reach it | [U; S JieLi emitter changelog] | `NOTES:research` |
| F.030408-3 | A community hardware page has a few lines on updating the Echo Mini's module; seen in search results, not used | [S, unused] | `COMM:gnarlyr` |
| F.030408-4 | The BrakTooth disclosure (Garbelini et al., 2021) covered 13 chipsets from 11 vendors and listed JieLi AC6366C, AC6905X and AC6925C; the AC6956C is not in it | [S research reading of the disclosure] | `NOTES:research` |
| F.030408-5 | The module reaches the RKNanoD only through bytes on GPIO2_17 (≤ 11,538 B/s at 115200 8N1), through its power pin (ours), and not through the analog line (its AMUX pins listen to our output; nothing of ours listens to it) | [D from F.030401-10, F.030401-11] | `NOTES:research` · `BOARD:recon` |
| F.030408-6 | A flood costs at most 11,538 / 8 ≈ 1,442 receive interrupts per second (the FIFO interrupt at a quarter full) ≈ 0.14 M cycles/s = 0.07 % of core A at 200 MHz, ≈ 0.1 % at 144 MHz; it can only fill the 256-byte receive ring (the rest counted as lost) and the parser's error counter | [D; V munix@8e4d7b4:soc/rknanod/uart/uart.c:19, 38, 57] | `CODE:munix@8e4d7b4` · `NOTES:research` |
| F.030408-7 | The pairing keys live in the module; the SoC side stores the addresses and names of known devices in its settings (personal data) | [U keys; V munix@8e4d7b4:services/bt/known.c] | `CODE:munix@8e4d7b4` |
| F.030408-8 | A nearby device can take the paired speaker's address; the module would connect and stream the user's music to it (low value: they hear the music) | [D] | `NOTES:research` |
| F.030408-9 | Device names are attacker-chosen text: the renderer must take any code point; MUNIX cuts names to 31 bytes on a character boundary and turns control characters into `?` | [D; V munix@8e4d7b4:services/bt/bt.c (device)] | `CODE:munix@8e4d7b4` |
| F.030408-10 | Attacker classes here: K5 radio attacker (seconds to minutes in range; reaches the JieLi stack, then UART1 bytes); K7 open case (the module's pads); K8 supply chain (the module's firmware) | [D] | `NOTES:research` |
| F.030408-11 | Stock and the RKNanoD SDK print fault dumps in hex on UART1 (both cores, with no coordination with the Bluetooth service), so a fault dump reaches a powered module as command bytes (**original Hidizs firmware**; a functional fault, no memory-safety fault known) | [V stock V1.7.8; S SDK as read by the research] | `STOCK:V1.7.8` · `NOTES:research` |
| F.A30408-1 | Once powered, the module may connect to a known speaker by itself and stream what reaches its analog input, with no user action (2 of 2 starts in one run); MUNIX learns of it only when the search ends (A3.04.07; **MUNIX, not fixed**) | [M REC:T37 2027-01-01 items 1, 3] | `REC:T37` |

## 3. Derivation
**D1. The narrowness argument.** With no bus-master role, no DMA and no shared memory, the module's only write path into our system is the
byte stream (F.030408-5) [D]. Therefore every bug it can exploit on our side is in the parser or in what the player does with parsed state;
bounding the parser and refusing privileged actions on UART input leaves a hostile module able to annoy (pause, resume, drain, restart
loops) but not to take control [D]. Condition: the analog line really is one-way (the module's DAC pins are not known to be wired).

**D2. What "no update" means.** A stack bug found later stays exploitable for the device's life; the only mitigations are exposure time
(power the module only when used) and the narrow channel (D1) [D].

**D3. What the module can send out by itself.** Powered, it may link to a known device and stream (F.A30408-1); whoever holds a paired
speaker's address receives what the DAC plays (F.030408-8) [D]. The remedy is the same as D2: unpowered unless the user uses Bluetooth.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030408-1 | Every byte from the module is untrusted: a bounded frame parser, a timeout on every multi-byte frame, no length or index used unchecked, tested host-side (where the service runs and how it is confined: C11.03.09 Bytes from the Bluetooth module (UART1)) | D1 | ≈ 200 B code [E] · ≈ 1 k cycles per frame [E] · 0 · 0 | a radio-reachable memory bug in privileged code | WORKING |
| R.030408-2 | The module can send any byte sequence at any time, so nothing privileged (volume above the start cap, storage writes, reboot) may follow from a UART frame without a matching action on the device (the list: C11.03.09) | D1 | 0 · 0 · 0 · 0 | remote control of the player through the radio | WORKING |
| R.030408-3 | The module must be unpowered whenever Bluetooth is not in use (the same constraint as R.030407-4 in A3.04.07): exposure time is the only mitigation of stack bugs | D2, D3 | 0 · 0 · 0 · saves the module's idle current | radio exposure all day; streams nobody chose | WORKING |
| R.030408-4 | No fault output on UART1 while the module is powered (the same constraint as R.030402-1 in A3.04.02) | F.030408-11 | 0 · 0 · 0 · 0 | fault text parsed as commands | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030408-1 | The module floods UART1 | the ring fills, the overflow is counted as lost, parser errors are counted; the CPU cost stays bounded (F.030408-6) | none (C9.05.01) |
| E.030408-2 | A hostile device name (control characters, long UTF-8) | sanitised and cut; the renderer stays safe | none (C11.03.09) |

## 6. Optimisations
None: the protections are bounds and power; nothing to trade.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030408-1 | the module's firmware (K5 / K8) | a radio exploit or a vendor image | none from our side | none (no known update path) | R.030408-3 limits exposure |
| C.030408-2 | stored Bluetooth addresses and names in the settings | hostile names written into the settings | bounded write | rewritten at the next pairing | R.030408-1 |

## 8. Protection and security
Reach per class: K5 → the module's CPU (no defence possible; **hardware** (no software can fix it)), then UART1 bytes (the parser boundary), then the player's Bluetooth state
(pause, resume, connect to a spoofed speaker). K3 native code on our side can command the module (connect to an attacker's speaker; rename
it, if such a command exists: unknown) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). K7 can reflash the module through its pads. Defences: R.030408-1..4; cost: bounds checks and a
host-side test harness; residual: an attacker in range can control the playback state and, with a spoofed address, receive the stream.
Detection: parser error and owed-answer counters. Persistence: a compromised module keeps its firmware for the device's life; on our
side only the stored names and addresses persist (C.030408-2).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Does a fuzz target for the Bluetooth parser exist, and does it pass? | T.03.166-H | a host fuzz target runs N hours without a crash | no target (munix@8e4d7b4 has none: **MUNIX, not fixed**), or a crash | R.030408-1 |
| Is there a UART update or rename command on `CV13`? | T.03.161-W (uncharted commands) | none found | one answers | F.030408-1, § 8 |

## 10. Cross-links
- [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](01-identity.md) — the chip and its firmware lineage.
- [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md) — the parser boundary and the commands a hostile side could send.
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](07-power-and-back-powering.md) — the power pin as the last control; the module's own connection.
- C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix — the attacker classes K0-K8.
- C11.03.09 Bytes from the Bluetooth module (UART1) — the hostile-input rules for this link.
- C11.02.03 Other chips' firmware and state: JieLi Bluetooth, ALC5686, SD NAND controller, and the register-only chips — the supply-chain view of firmware we cannot check.
- C9.05.06 The Bluetooth parser is the trust boundary: what a compromised module can reach, and the parser's invariants — the parser as the trust boundary.
- C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle — the interrupt load of a flood.
- R1.05.01 Fact-level corrections — FC-49, the BrakTooth wording.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `COMM:gnarlyr` | community hardware notes on the Snowsky Echo Mini (public web) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T37` | device record T37 "T37: Bluetooth two-gate model check", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
