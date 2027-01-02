# A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)

> A3.04.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does the module understand on its UART, how does it answer, how fast, and what decides whether its speaker plays?
**Answer:** frames are ASCII `C` + letter + two characters (+ arguments), with no terminator or checksum; frame ends are found by line idle.
**Every command is acknowledged by `CKKK` after 108-110 ms.** `CL06`+address connects (`CLOK` after 0.6 s), `CS00` searches (`CSEN` after
25.7 s), `CQ00` polls (`CQO…` linked, `CQSOK` searching, `CQLOK` connecting, `CQIOK` idle), `CT00` disconnects. **Sound needs two gates open:**
the stream, which each press of the speaker's own key and each `CC00` we send turn over and a new connection opens; and `CY0`, the module's
output gate (0x14 open, 0x00 closed), which cannot restart a stopped stream. The speaker's `CCOK` / `CPOK` only alternate from press to press
and report no state, so a driver must count them itself; one that counts every word and every `CC00` got 26 of 26 presses right.
**Status:** the measured commands SETTLED (forced by F.030402-1, F.030402-2); the two-gate model WORKING (fits every run, not a proof);
unmeasured answers open (T.03.161-W).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030402-1 | Any command → `CKKK` after 108-110 ms (the Echo's `CV15`: about 110 ms) | [M REC:T27 2026-12-31; M REC:T36 2027-01-01 (every command ≈ 0.108 s); S Echo notes] | `REC:T27` · `REC:T36` · `COMM:gilb` |
| F.030402-2 | `CL06` + address → `CLOK` after 0.6 s (Echo: 1-2 s; `CLER` after 5-8 s if nobody is there) | [M REC:T27 2026-12-31 second build; S Echo notes] | `REC:T27` · `COMM:gilb` |
| F.030402-3 | `CH06` + address → `CH` + length + address + name, `CHOK` 1.5 s later (Echo: after 4 s a bare `CH06` if linked, or address + name then `CHER` and `CLER` if not) | [M REC:T27 2026-12-31 first build; S Echo notes] | `REC:T27` · `COMM:gilb` |
| F.030402-4 | `CT00`: our module's answer is not on record; stock knows `CTOK`; the Echo answers `CLOK`, never `CTOK` | [U ours; V stock V1.7.8; S Echo notes] | `STOCK:V1.7.8` · `COMM:gilb` |
| F.030402-5 | The device goes away: ours says `LOST` at once (and reconnects when it is back); the Echo says `CTOK` by itself | [M REC:T27 2026-12-31; S Echo notes] | `REC:T27` · `COMM:gilb` |
| F.030402-6 | `CQ00` while linked → `CQO` + length + address + name; while searching → `CQSOK` to every poll within 0.11 s, after the search `CQIOK`; while connecting → `CQLOK`. On the Echo a poll went unanswered twice on a good link, and unlinked it gives only `CKKK` | [M REC:T27 2026-12-31; M REC:T37B 2027-01-01 run 1; M REC:T37C 2027-01-01 item 2; S Echo notes] | `REC:T27` · `REC:T37B` · `REC:T37C` · `COMM:gilb` |
| F.030402-7 | `CY0` + byte → `CYOK`; 0x14 opens and 0x00 closes **the module's output gate**; a `CY0 14` cannot start a stream that is stopped (7.7 s between `CY0 00` and `CY0 14` did not help). The Echo starts with 0x1E; a community sweep's "Y toggles streaming" sent `CY00` in ASCII (byte 0x30), so any non-zero byte may mean "open" | [M REC:T36 2027-01-01 items 2, 3, 6; M REC:T37 2027-01-01 item 2; M REC:T37B 2027-01-01 item 2; S Echo notes] | `REC:T36` · `REC:T37` · `REC:T37B` · `COMM:gnarlyr` |
| F.030402-8 | The `CY` byte's meaning is unknown; 0x14 and 0x1E are 20 and 30; JieLi's emitter once changed its SBC bitpool to 30 (its FAQ, 2025-06-06), which may be chance; the gate behaviour (0 silent, any tested non-zero audible) would fit a level as well (0 = silent, 20 / 30 = gains) [D]; 0x14 is kept | [U; S JieLi FAQ as quoted; D] | `NOTES:research` |
| F.030402-9 | `C 86` / `C 87` + `00` ("plays" / "is paused" notices towards the headphones) exist only for `CV15`: not for `CV13` | [S Echo notes] | `COMM:gilb` |
| F.030402-10 | Unprompted words: `CC` / `CP` (the speaker's key, A3.04.03), `CA` / `CB` (its double and triple presses), `LOST`, `CV13` ≈ 1.3 s after power-up, single `FF` bytes during start and connect; both times the module connected by itself, a burst `FFFF` then four single `FF` within ~0.6 s came just before the sound, with no word (a hint) | [M REC:T20 2026-12-31; M REC:T27 2026-12-31; M REC:T37 2027-01-01 items 1, 3; M REC:T37C 2027-01-01 item 3] | `REC:T20` · `REC:T27` · `REC:T37` · `REC:T37C` |
| F.030402-11 | Stock sends `CC00` on a long press of A while connected. **`CC00` turns the stream over from our side** (4 of 4 in two runs: on, off, then off, on) and is answered with `CKKK` only, never `CCOK` / `CPOK` | [V stock V1.7.8; M REC:T37 2027-01-01 items 2-3] | `STOCK:V1.7.8` · `REC:T37` |
| F.030402-12 | Frames carry no terminator or checksum; stock ends a frame on ≈ 1 ms of silence; MUNIX's UART driver hands over a burst after a given idle (4 ms in the Bluetooth test images), checking "RX FIFO not empty" first because the FIFO interrupt can come up to 0.95 ms late at 115200 | [V stock V1.7.8; V munix@8e4d7b4:soc/rknanod/uart/uart.c (rk_uart1_burst), tests/images/t36/main.c] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030402-13 | Longest module frame: a search result `C S nn addr[6] name[≤ 31]` ≈ 41 bytes; stock's parser limit is ≤ 37; MUNIX's parser checks `len ≤ n − 2`, cuts names at 31 bytes on a UTF-8 character boundary and turns control characters into `?` | [V stock V1.7.8; V munix@8e4d7b4:services/bt/bt.c (device)] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030402-14 | Stock polls the module every 5 s; the Echo's stock firmware stops its polls for 50 s after a `CP` / `CC` | [V stock V1.7.8; S Echo notes] | `STOCK:V1.7.8` · `COMM:gnarlyr` |
| F.030402-15 | Power cycle: pins low 100 ms, ≈ 1.3 s to `CV13`, reconnect ≈ 0.6 s; stop the search (`CP00`) → `CKKKCPOK` after 108 ms | [M REC:T27 2026-12-31; M REC:T37 2027-01-01 item 3] | `REC:T27` · `REC:T37` |
| F.030402-16 | The module offers no known rate-change command (only 115200 is known) | [U] | `NOTES:research` |
| F.030402-17 | Today's driver constants: RESET_MS 100 (pins low), READY_MS 6000, SCAN_MS 30000, CONNECT_MS 30000, STOP_MS 300 (measured 113 ms to stop the search), AGAIN_MS 9000 before a second connect, ECHO_MS 3000 hold-off, CALM_MS 10000 no routine poll after a key, GAP_MS 300 between commands, QUIET_MS 500 after the module spoke, STREAM_MS 1000 per stream change, PUSHES 5 polls to push a command through, LEAVE_MS 4000, POLL_MS 3000, DEAF 3 unanswered polls, ALONE_MS 45000 | [V munix@8e4d7b4:services/bt/bt.c:6-25] | `CODE:munix@8e4d7b4` |
| F.A30402-1 | **Two gates:** sound comes out only while both are open. (a) The stream: each press of the speaker's own key turns it over, and so does each `CC00`; a new connection opens it. (b) `CY0`: 14 open, 00 closed; `CY0` cannot start a stopped stream. After a pause by the player (`CY0 00`) a `CY0 14` restores the sound; after a pause by the speaker's key only a `CC00` (or a new connection) does | [M REC:T36 2027-01-01 items 2-6; M REC:T37 2027-01-01 items 2-3; M REC:T37B 2027-01-01 item 2; D model: fits every run, not a proof] | `REC:T36` · `REC:T37` · `REC:T37B` |
| F.A30402-2 | `CCOK` / `CPOK` do not report the stream's state: they alternate from one speaker-key press to the next, whatever `CC00` did in between, so a word means only "the key was pressed". The reading "`CCOK` = stopped, `CPOK` = running" held only while an even number of `CC00` lay between presses, and is withdrawn | [M REC:T37B 2027-01-01 item 2 (keys 1-8); M REC:T37 2027-01-01 item 3] | `REC:T37B` · `REC:T37` |
| F.A30402-3 | A driver that counts every `CCOK` / `CPOK` and every `CC00` as "the stream was turned over" gave the right sound for 26 of 26 presses (5 starts by the player, 8 by the speaker's key, each ended by the next press), including the case that failed before (2 of 2); with presses under ~1 s apart the sound and the page still agreed at every moment that could be judged | [M REC:T37C 2027-01-01 items 1-2] | `REC:T37C` |
| F.A30402-4 | The sound follows the speaker's word by about 0.3-0.5 s (REC:T36), 0.5-1 s (REC:T37C); it starts about 0.3 s later after its word than it stops; key to word ≈ 0.6 s; with the speaker's key the tone ended at 319.5 s, before the driver's `CY0 00` at 319.77 s: the speaker's key stops the stream by itself | [M REC:T36 2027-01-01 item 6; M REC:T37 2027-01-01 item 2; M REC:T37C 2027-01-01 items 1-2] | `REC:T36` · `REC:T37` · `REC:T37C` |

## 3. Derivation
**D1. Throughput and latency bound of the command channel.** One command per ≥ 300 ms (GAP_MS, against 108 ms measured answers) → ≤ 3.3
frames/s; any user action waits ≤ 300 ms queueing + 108 ms answer [D]. A frame is ≤ 10 bytes = 0.87 ms of line time, so the line itself is
never the bottleneck (115 384 Bd actual, 86.7 µs per byte) [D]. Condition: the 24 MHz UART clock of the test images; the figures do not
depend on the core's clock point.

**D2. Why answers must be matched by content.** With no sequence numbers or checksums, the only way to tie an answer to its command is its
content (`CYOK` answers only `CY`; `CQ…` is status) [D]. `CC00`'s only answer is the generic `CKKK` (F.030402-11), so its effect cannot be
confirmed from the module at all: the sender has to count it [D]. This is the basis of the protocol rules in
C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check.

**D3. Hex text is command text.** Hex dumps use 0-9 and A-F, so substrings such as `CA..`, `CB..`, `CC00`, `CD..`, `CE..` occur (a
register value `…CC00…`), and `CC00` really turns the stream over (F.030402-11) [D]. Nothing but protocol frames may go out on UART1 while
the module is powered.

**D4. The stream gate as a counter.** Write S for the stream gate and G for the `CY0` gate; sound = S ∧ G. S flips on every speaker-key
word and on every `CC00`, and S := open on a new connection; G = (last `CY0` byte ≠ 0) [D from F.A30402-1, F.A30402-2]. So S is known
exactly from the parity of (words + `CC00`s) since the last connection, as long as no press produces a flip without a word, no word is
lost on the line and every `CC00` is carried out. F.A30402-3 confirms it 26 of 26. Cases it cannot cover: a connection the module makes by
itself (S open, no word: A3.04.07), an unprompted report word without a flip (a sink that reports by itself, A3.04.03 / A3.04.04), words
dropped by a full receive ring. Presses the speaker swallows (about 0.26 s apart) give no word and no flip, so they do not break it
(A3.04.03).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030402-1 | Software must put only protocol frames on UART1 while GPIO2_7 = 1: no console, no fault dump on that line (where fault data goes instead: C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module) | D3 | 0 · 0 · 0 · 0 | random commands to the module (e.g. `CC00`) from a fault dump | WORKING |
| R.030402-2 | Send only commands measured on `CV13`: never `C 86` / `C 87`; `CY0` byte 0x14 to open and 0x00 to close the output gate; `CC00` only as a counted stream toggle | F.030402-7, F.030402-9, F.030402-11 | 0 · 0 · 0 · 0 | unknown module behaviour | WORKING |
| R.030402-3 | The module answers each command after 108-110 ms, so a command sent closer than that to the previous one, or into the module's own words, overlaps its answer; the spacing (today 300 ms after a command, 500 ms after a word, one stream change per second) is a protocol choice (C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check); a fixed wait after a word must not match a finger's rhythm (A3.04.06) | D1, F.030402-1 | 0 · 0 · ≤ 300 ms latency per queued action · 0 | answers owed pile up and the driver restarts the module | WORKING |
| R.030402-4 | The parser is the trust boundary: bounded lengths, no length taken as an index unchecked, names sanitised and cut to ≤ 31 bytes on a character boundary | F.030402-13 | ≈ 200 B code [E] · 0 · ≈ 1 k cycles per frame [E] · 0 | a memory-safety bug reachable from the radio | WORKING |
| R.A30402-1 | Software that wants the speaker's sound must track the stream gate itself: no word reports it; each `CCOK` / `CPOK` (except the `CPOK` that answers our own `CP00`, F.030402-15) and each `CC00` turns it over, a new connection opens it, and `CY0` alone cannot restart a stream the speaker stopped (D4) | D4, F.A30402-1, F.A30402-2 | 1 B RAM · ≈ 30 B code [E] · 0 · 0 | silence while the page says "runs", and the reverse | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030402-1 | Two module frames closer than the frame gap | one burst, several frames: the parser scans for every `C` | none |
| E.030402-2 | Single `FF` bytes during start or connect | ignore | none |
| E.030402-3 | Bytes while the module is off (floating RX) | ignore everything outside the starting-to-connected states | none |
| E.030402-4 | `CT00` answered with `CLOK` (Echo style) | accept as "left" after one confirming poll that is not `CQO` | T.03.154-W |
| E.030402-5 | The module never says `CV1x` within 6 s | power off (pins low), report "Bluetooth didn't start"; at most one automatic retry | T.03.165-W |
| E.A30402-1 | The speaker's key pressed about 0.26 s apart | the speaker swallows them: no word and no flip; nothing to do | none |
| E.A30402-2 | `CC00` sent while a speaker word is on its way | both flips count; the order does not matter for the parity (D4) | T.03.150-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030402-1 | No routine poll for 10 s after a key (not 3 s) unless something is owed | fewer collisions with the module's own words; 3 polls fewer per key (the module's energy) | 0 · 0 · 0 · a lost link is noticed up to 10 s later (it usually reports `LOST` itself) | medium | none | C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check (munix@8e4d7b4: CALM_MS 10000) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030402-1 | the module's state (connection, stream) | a stray byte sequence parsed as a command (a fault dump, the loader's banner while powered) | state reconciliation by polls; the stream gate cannot be read back at all | power-cycle the module (a new connection reopens the stream) | R.030402-1; module off at boot |
| C.A30402-1 | the driver's count of the stream gate | a lost word, an unprompted report word, a `CC00` not carried out | the sound and the count disagree (only a listener notices) | a new connection resets S to open | R.A30402-1; keep the receive ring from overflowing |

## 8. Protection and security
The byte channel is narrow: ≤ 11.5 kB/s on GPIO2_17; a flood costs ≤ 0.07 % of core A at 200 MHz (≈ 0.1 % at 144 MHz)
(C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle). A compromised module can send arbitrary bytes, lie
about state or stay silent; the parser is the boundary (R.030402-4), tested host-side (`tests/host/test_bt.c` exists at munix@8e4d7b4; no
fuzz target exists there). Names are attacker-chosen text (any nearby device); the font renderer must take any code point. Because the
stream gate cannot be read back, a module or speaker that sends extra words can make the player's count wrong: it can pause or resume the
music, nothing more. Persistence: none on our side.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| `CV13`'s answer to `CT00`; the full list of poll answers | T.03.161-W | `CTOK` (stock knows it) or `CLOK`; `CQO` / `CQS` / `CQL` / `CQI` + `OK` | other words | E.030402-4, poll logic |
| What the `CY` byte means on `CV13` | T.03.164-W | `CY0` + 0x01, 0x1E, 0x30 with the stream open: each opens the gate (any non-zero = open), none toggles | a toggle; a bitpool change audible in the stream; or 0x01 very quiet but present (the byte is a level) | R.030402-2 |
| Disconnect answer | T.03.154-W | `CKKK`, then `CLOK` or `CTOK` within 1 s | neither → the poll alone decides | E.030402-4 |
| Start failure handling | T.03.165-W | `CV13` ≈ 1.3 s after power-up with the 100 ms low first | later, or no start without the 100 ms low | E.030402-5 |
| Does `CC00` still count right when it meets a speaker word? | T.03.150-W | the counting driver keeps sound and page in step | they differ after a collision | E.A30402-2, D4 |

## 10. Cross-links
- [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](01-identity.md) — the chip, its firmware lineage and its pins.
- [A3.04.03 Bluetooth module: what it does with the speaker's keys](03-key-forwarding.md) — the speaker's words and what a driver may read from them.
- [A3.04.04 Bluetooth profile rules (A2DP, AVDTP, AVRCP) that bind the player](04-profile-rules.md) — why either side may stop the stream.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](05-timeouts-and-audio-input.md) — the analog input, and GPIO1_4 low being no mute on this path.
- [A3.04.06 Bluetooth module: the measured lag and why play/pause inverts](06-lag-and-inverted-play-pause.md) — how the two gates explain the inverted play / pause.
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](07-power-and-back-powering.md) — power order and the connection the module makes by itself.
- [A1.04.05 UART electrical: oversampling tolerance, idle level, and framing by silence](../../physics/04-buses-and-signals/05-uart-electrical.md) — framing by silence and the idle-high line.
- [A2.14.02 UART1 route A: the link to the Bluetooth module](../../chip/14-uart/02-uart1-for-bluetooth.md) — the SoC's UART block for this link.
- C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check — the protocol rules built on these facts.
- C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows — who holds the play / pause truth.
- C9.05.05 UART1 carries only protocol frames while the module is powered; no UART1 console in production — UART1 belongs to the Bluetooth link alone.
- C9.05.06 The Bluetooth parser is the trust boundary: what a compromised module can reach, and the parser's invariants — the parser as the trust boundary.
- C9.05.08 What to change in today's Bluetooth service and driver, and what is already right — the steps from today's driver to the design.
- F1.00.14 Bluetooth playback — the whole journey from pairing to the speaker's sound.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T20` | device record T20 "T20: the Bluetooth module, listen only", run 2026-12-31; munix docs/t20.md @8e4d7b4 (public) |
| `REC:T27` | device record T27 "T27: the talk with the Bluetooth module", run 2026-12-31; munix docs/t27.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public); the 2027-01-01 run of the same image is in the private device record |
| `REC:T37` | device record T37 "T37: Bluetooth two-gate model check", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37C` | device record T37C "T37C: corrected Bluetooth driver (26/26 presses)", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `COMM:gilb` | community Bluetooth device notes for the Echo Mini (public web) |
| `COMM:gnarlyr` | community hardware notes on the Snowsky Echo Mini (public web) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
