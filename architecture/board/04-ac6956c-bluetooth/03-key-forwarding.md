# A3.04.03 Bluetooth module: what it does with the speaker's keys

> A3.04.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** when the user presses a key on the speaker or headphones, what does the module tell the player, and can the player take it
at face value?
**Answer:** no. A single press **turns the stream over by itself** (the sound stops before the player reacts), and the module sends `CCOK`
or `CPOK` — **alternately, one word per press, with no state in it**: not "play" and "pause". Double and triple presses give `CBOK` and
`CAOK` with no play / pause word; by one speaker's manual double = forward, so `CBOK` = next and `CAOK` = previous, the opposite of the
earlier reading. Presses about 0.26 s apart are swallowed by the speaker (no word, no change); its volume key sends nothing. JieLi's
example base turns the speaker's PAUSE, STOP and PLAY into one toggle, and JieLi reworked that handling in 2025-11 and 2026-07; no way to
update our module is known. So a key word is "a press happened": the player must count it and decide play / pause itself.
**Status:** WORKING (single presses measured on one speaker, 26 / 26 with counting; next / previous rests on one speaker's manual).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030403-1 | In JieLi's emitter example, the speaker's PAUSE, STOP and PLAY all end in the same "play / pause" key message; an absolute play / pause is not used there | [V SDK:jieli-ac695n (the example only)] | `SDK:jieli-ac695n` |
| F.030403-2 | After an A2DP connect the example sends another toggle; JieLi also documents an absolute play / pause call for the emitter | [V SDK:jieli-ac695n (the example only); S JieLi emitter interface document as quoted] | `SDK:jieli-ac695n` · `NOTES:research` |
| F.030403-3 | Our module sends `CCOK` and `CPOK` **alternately, one per press** of the speaker's key, whatever the stream did in between: the word does not say play or pause. (The earlier reading "play `CCOK`, pause `CPOK`" is withdrawn) | [M REC:T37B 2027-01-01 item 2; M REC:T37C 2027-01-01 items 1-3; M REC:T27 2026-12-31 (the earlier reading)] | `REC:T37B` · `REC:T37C` · `REC:T27` |
| F.030403-4 | A press of the speaker's key turns the stream over by itself: the tone ended at 319.5 s, before the driver's `CY0 00` at 319.77 s; in another run 9 presses gave 9 changes, none missed | [M REC:T36 2027-01-01 item 6; M REC:T37 2027-01-01 item 2] | `REC:T36` · `REC:T37` |
| F.030403-5 | `CP` / `CC` can also be the module's report of what the speaker did on its own (after a connect, a stream start, an in-ear sensor): an Echo firmware ignores them for 3 s. On ours such a report has not been seen: three words within 3 s after a `CLOK` were real presses, heard on the recording | [S Echo notes; M REC:T37C 2027-01-01 item 2] | `COMM:gnarlyr` · `REC:T37C` |
| F.030403-6 | In JieLi's example, "start" returns early if its own flag says "started", while the speaker may have suspended the stream meanwhile; JieLi's emitter FAQ for "connected but no sound": stop, 10 ms, start | [V SDK:jieli-ac695n (the example only); S JieLi FAQ as quoted] | `SDK:jieli-ac695n` · `NOTES:research` |
| F.030403-7 | JieLi's emitter changelog: 2025-11-12 "AVRCP corrected, supports play / pause from car units"; 2026-07-09 "received PLAY / PAUSE handling improved" and "message pool overflow fixed" | [S JieLi emitter documentation changelog] | `NOTES:research` |
| F.030403-8 | No way is known to update our module | [U] | `NOTES:research` |
| F.030403-9 | Key storms: the speaker's key pressed again and again made the module stop answering, twice in two tries (first build); the tone went on until the module was switched off about 13 s later; without key presses it answered for minutes | [M REC:T36 2026-12-31 first build] | `REC:T36` |
| F.030403-10 | Today's driver reads `CCOK` as play and `CPOK` as pause; a word that repeats the present state is ignored within ECHO_MS = 3 s after a connect or our own start / stop, and otherwise taken as the other key (for one-word headphones); after any key it clears `sure` and re-tells the stream (stop, then start) | [V munix@8e4d7b4:services/bt/bt.c:13, 209-238, 283] | `CODE:munix@8e4d7b4` |
| F.A30403-1 | Double press → `CBOK`, triple press → `CAOK`, every time (4 of 4), 0.6-0.7 s after the last press, with no play / pause word and no change of the stream. The speaker's maker documents double = forward, triple = back | [M REC:T37C 2027-01-01 item 3; S speaker maker's support page] | `REC:T37C` |
| F.A30403-2 | About 8 presses 0.26 s apart gave no word at all and no change of the sound: the speaker itself swallows presses that fast (one speaker) | [M REC:T37C 2027-01-01 item 2] | `REC:T37C` |
| F.A30403-3 | The speaker's volume key sends nothing: the speaker changes its own volume | [M REC:T27 2026-12-31] | `REC:T27` |

## 3. Derivation
**D1. Why reading the words as states inverts the player.** The words alternate per press and carry no state (F.030403-3), so a driver
that reads `CCOK` as play and `CPOK` as pause is right only while the alternation happens to be in phase with the stream. Any turn of the
stream without a word (a `CC00`, a new connection that opens it) shifts the phase, and from then on every press is read backwards
[D]. Seen: `CCOK` led the page to RUNS at 548 s and to RESTS at 928 s in the same run (REC:T36 2027-01-01 items 2, 4). Counting every word
(A3.04.02 D4) removes it [D]. The single toggle in JieLi's example base (F.030403-1, F.030403-2) is the likely reason the words carry no
state [D; assumes the module's firmware descends from the example, A3.04.01 F.030401-7].

**D2. What the player can still know.** The player's own wish is the only truth about what the user wants; the speaker's stream state is
known only through the count since the last connection (A3.04.02 D4) [D]. To play after a pause by the speaker's key the stream must be
turned over again (`CC00`); a `CY0 14` alone stays silent (A3.04.02 F.A30402-1) [D]. A second press inside the speaker's swallow window
changes nothing (F.A30403-2), so no press is lost to the count.

**D3. What next / previous rests on.** Two readings disagree: an earlier one took `CAOK` as next and `CBOK` as previous, REC:T37C measured a double press → `CBOK`, a triple → `CAOK`. The module itself only forwards the sink's AVRCP forward /
backward operations as words; the letters are the module vendor's. One maker's manual plus 4 of 4 presses favour `CBOK` = next [D]; a
second speaker model and stock's handling would settle it.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030403-1 | A speaker word means "a press happened" and says nothing about state: software must derive play / pause from its own count since the last connection, never from which word came (hold-off windows and the player's answer to each word are choices: C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows) | D1, D2 | 1 B RAM · ≈ 30 B code [E] · 0 · 0 | inverted play / pause; silence while "playing" | WORKING |
| R.030403-2 | The speaker's key input is a toggle (one press = one turn of the stream): software turns it into an absolute wish by its count, and drives the module only with absolute gate commands (`CY0 14` / `CY0 00`) plus counted `CC00` | F.030403-3, F.030403-4, D2 | 0 · 0 · 0 · 0 | inversion after the first missed phase | WORKING |
| R.030403-3 | Software must survive a key storm without a restart loop: the speaker swallows presses ~0.26 s apart, the module stopped answering under repeated presses in both tries (first build), and presses 0.3-0.6 s apart pile up owed answers (A3.04.06); the rate limit is a choice (C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check) | F.030403-9, F.A30403-2 | 0 · 0 · ≤ 1 s delay of the stream command · 0 | the module stops answering; ≈ 6 s without a connection after a driver restart | WORKING |
| R.A30403-1 | Next / previous must not be taken from the word letters as fact until T.A3.402-W: on the speaker tested double = forward gave `CBOK` | F.A30403-1, D3 | 0 · 0 · 0 · 0 | next and previous swapped for the user | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030403-1 | Quick presses on the speaker while music runs | ~0.26 s apart: swallowed, nothing to count; 0.3-1.6 s apart: each word counted, each a turn of the stream | T.03.152-W |
| E.030403-2 | One press: does the tone end before our `CY0 00`? | yes: the speaker stops it itself (F.030403-4); the player's command is not needed to stop | T.03.153-W |
| E.030403-3 | Connect, idle 10 s, start, idle 10 s | no `CP` / `CC` expected (no unprompted reports) | T.03.155-W |
| E.030403-4 | The speaker is switched off | `LOST` at once; the stream state ends; the player rests (what the wired output does then: C9.05.03) | T.03.154-W |
| E.A30403-1 | Double or triple press | `CBOK` / `CAOK` arrive with no stream change; next / previous per R.A30403-1 | T.A3.402-W |
| E.A30403-2 | Words within 3 s after a connection | real presses on ours (heard): each is a turn of the stream and must be counted | T.03.155-W |

## 6. Optimisations
None: the rules cost one counter; no lever on the speaker or the module exists.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030403-1 | the player / module stream-state agreement | words read as states, a turn without a word, an unprompted report word, a dropped word | the sound disagrees with the wish (only a listener hears it; polls cannot read the stream gate) | a new connection (the stream opens) and absolute gate commands | R.030403-1, R.030403-2 |

## 8. Protection and security
A nearby device (attacker class K5) can send play / pause and next / previous through the module; the player honours them only as
playback requests, never as a privileged action (no volume above the start cap, no storage write, no reboot on a UART frame without a
matching action on the device: C11.03.09 Bytes from the Bluetooth module (UART1)). Residual: an
attacker in range can pause or resume the listener's music. No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Quick presses on the speaker | T.03.152-W | answered by REC:T37C item 2: 0.26 s apart swallowed; 0.3-1.6 s apart each counted, sound and page agree | — | R.030403-3 |
| Does the speaker stop the stream itself? | T.03.153-W | answered by REC:T36 2027-01-01 item 6: yes, before our command | — | D2 |
| Unprompted reports | T.03.155-W | none | one arrives → a word may come without a press, and counting breaks | R.030403-1, E.A30403-2 |
| Next / previous words | T.A3.402-W (new: double / triple press on a second speaker model; stock's handling of `CAOK` / `CBOK` in an emulator trace) | double → `CBOK` = next | double → `CAOK` | R.A30403-1 |

## 10. Cross-links
- [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md) — the two gates and the counting rule these words feed.
- [A3.04.04 Bluetooth profile rules (A2DP, AVDTP, AVRCP) that bind the player](04-profile-rules.md) — why either side may stop or start the stream.
- [A3.04.06 Bluetooth module: the measured lag and why play/pause inverts](06-lag-and-inverted-play-pause.md) — the inverted play / pause and the owed answers under fast presses.
- C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows — the kernel's rule for whose state counts.
- C9.05.08 What to change in today's Bluetooth service and driver, and what is already right — the steps from today's driver to counting.
- C1.02.09 Bluetooth for programs: a wish and a page, never commands — the service interface apps see.
- C11.03.09 Bytes from the Bluetooth module (UART1) — what a hostile module or device may and may not trigger.
- F1.00.14 Bluetooth playback — the whole journey from pairing to the speaker's keys.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `SDK:jieli-ac695n` | JieLi AC695N soundbox SDK 3.1.0 (public; facts only, no code) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `COMM:gnarlyr` | community hardware notes on the Snowsky Echo Mini (public web) |
| `REC:T27` | device record T27 "T27: the talk with the Bluetooth module", run 2026-12-31; munix docs/t27.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public); the 2027-01-01 run of the same image is in the private device record |
| `REC:T37` | device record T37 "T37: Bluetooth two-gate model check", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37C` | device record T37C "T37C: corrected Bluetooth driver (26/26 presses)", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
