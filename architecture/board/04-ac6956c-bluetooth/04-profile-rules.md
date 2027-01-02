# A3.04.04 Bluetooth profile rules (A2DP, AVDTP, AVRCP) that bind the player

> A3.04.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which rules of the Bluetooth profiles constrain how the player drives a closed A2DP source module?
**Answer:** in AVDTP **either side may suspend** a stream, and in A2DP's OPEN state source *or* sink may start it; on the board's module the
speaker's own key does exactly that (it turns the stream over before the player sends anything), and a new connection opens the stream by
itself. AVRCP wants the player to answer a registration with its present status and report each change once; a sink that never hears
"paused" keeps sending PAUSE (AirPods sent PAUSE twice, 1.9 s apart). With `CV13` we have no notice to send, and its key words alternate
without state, so the player can follow the stream only by counting. Mature stacks keep play and pause absolute (BlueZ) and keep "the other
side suspended" as its own flag (Android). The module's `CY0 00` closes its output gate; whether it also suspends the radio stream is not
known, and a stream left open keeps both radios busy and the speaker awake.
**Status:** WORKING (the standards' rules as read by the research; their application to `CV13` measured on one speaker).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030404-1 | AVDTP (Bluetooth SIG document 260860) § 6.14: either side may suspend a stream; who asks is the initiator | [S research reading of AVDTP § 6.14] | `NOTES:research` |
| F.030404-2 | A2DP 1.3.2 (document 457083) § 3.2: in the OPEN state, source or sink starts the stream when it wants to send or receive | [S research reading of A2DP 1.3.2 § 3.2] | `NOTES:research` |
| F.030404-3 | AVRCP 1.6.2 (document 457082) § 6.7.2: the player answers a notification registration with its present status and reports each change once; § 2.3.2: AVRCP must not depend on A2DP | [S research reading of AVRCP 1.6.2 §§ 6.7.2, 2.3.2] | `NOTES:research` |
| F.030404-4 | A public phone-OS issue (GrapheneOS 9529): AirPods sent PAUSE twice, 1.9 s apart, and PLAY only after the stream was suspended (3.25 s after the first) | [S issue report] | `NOTES:research` |
| F.030404-5 | BlueZ `profiles/audio/avrcp.c`: play and pause are separate absolute handlers; `avdtp.c` gives a suspend 10 s and other requests 6 s | [S research reading of BlueZ] | `NOTES:research` |
| F.030404-6 | Android `btif_av.cc` (states Opened / Started, commit 9c5d072): keeps "the other side suspended" as its own flag, clears it on PLAY, and at once suspends a stream that the sink started by itself | [S research reading of Android] | `NOTES:research` |
| F.030404-7 | `CV13` has no "plays" / "paused" notice to send (the Echo's `CV15` has `C 86` / `C 87`) | [M REC:T27 2026-12-31 (command set as measured); S Echo notes] | `REC:T27` · `COMM:gilb` |
| F.030404-8 | No AVDTP / AVRCP text on "play while already playing" was found beyond the above | [U] | `NOTES:research` |
| F.030404-9 | Pausing by silencing the audio alone (the DAC, or the module's output gate) leaves the radio stream open: hiss at some sinks, both radios busy, and the speaker never goes to sleep | [D from F.030404-1, F.030404-2] | `NOTES:research` |
| F.A30404-1 | On the board's module the sink's key turns the stream over by itself (the tone stops before the player sends anything), and a new connection opens the stream: on connecting while the player rested, the speaker played for a very brief moment until the first `CY0 00` about 0.5 s after the link | [M REC:T36 2027-01-01 items 1, 6; M REC:T37 2027-01-01 item 2] | `REC:T36` · `REC:T37` |
| F.A30404-2 | `CY0 00` closes the module's output gate; whether it also suspends the radio stream (AVDTP SUSPEND) is not known: a `CY0 14` after it restores the sound at once when no speaker key came between, which fits either | [M REC:T36 2027-01-01 item 3; D; U suspend] | `REC:T36` |

## 3. Derivation
**D1. Why the player cannot know the stream state from its own commands.** F.030404-1 and F.030404-2 make the stream a shared variable
with two writers (the player through the module, and the sink); F.A30404-1 shows the sink writing it on the board's module [D]. No poll
answer reports it (A3.04.02 F.030402-6), so it can be known only by counting every turn since the last connection (A3.04.02 D4) and
re-asserting the wish with absolute gate commands [D]. This is the structural reason for "state is reconciled, not remembered" in
C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check.

**D2. The "second PAUSE" case.** A sink never told "paused" resends PAUSE when the user wants to play (F.030404-3, F.030404-4); without a
notice channel (F.030404-7) it cannot be told [D]. On `CV13` the key words alternate per press (A3.04.03 F.030403-3), so the second PAUSE
is simply another turn of the stream: a player that counts needs no special case, a player that reads the word as "pause" stays silent [D].
Condition: the module forwards each sink PAUSE as one turn (seen for the speaker's key; a sink-generated PAUSE without a press is untested,
T.03.155-W).

**D3. What a pause should close.** A pause that leaves the radio stream open costs both radios' streaming current and keeps the speaker
awake (F.030404-9); closing the stream from the player's side needs a counted `CC00` (A3.04.02 F.030402-11), because `CY0 00` is known to
close only the output gate (F.A30404-2) [D]. Which the product does is a choice (C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows);
the price of each is A3.04.09's measurement (T.03.162-B).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030404-1 | A pause by silencing alone (DAC level or `CY0 00`) may leave the radio stream open; software that wants the radio and the speaker idle in a pause must close the stream (counted `CC00`) until T.03.162-B shows `CY0 00` suffices (the choice: C9.05.03) | D3, F.030404-9, F.A30404-2 | 0 · ≈ 20 B code [E] · 1 command per pause · saves the streaming current difference [U] (T.03.162-B) | hiss; the speaker never sleeps; radio energy | WORKING |
| R.030404-2 | Every sink key press is one turn of the stream, including a sink's repeated PAUSE when it means "play" (D2); software must count it like any press, not read it | D2 | 0 · 0 · 0 · 0 | a speaker key that seems to do nothing, or plays when it should pause | WORKING |
| R.030404-3 | No module answer reports the stream: software must never assume it from its own last command, only from its count since the last connection plus the gate it set | D1 | 1 B RAM · 0 · 0 · 0 | a silent "playing" state | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030404-1 | The sink suspends the stream by itself (an in-ear sensor) | if a word comes: counted like a press; if none comes: the count is off until the next connection (a limit of D1) | T.03.155-W |
| E.030404-2 | A sleepy speaker on start | JieLi FAQ: stop, 10 ms, start, wait ~1 s; on `CV13` the "stop / start" of the stream is `CC00` (counted twice), not `CY0` | T.03.153-W |
| E.A30404-1 | A new connection while the player rests | the stream opens by itself: close the output gate (`CY0 00`) as the first command after the link; a burst of up to the command spacing (~0.5 s) reaches the speaker if the analog feed is on | T.03.150-W |

## 6. Optimisations
None: the rules follow from the profiles; the energy choice between `CY0 00` and `CC00` for a pause is A3.04.09's (T.03.162-B).

## 7. Corruption modes
None of its own: the damaged item is the stream-state agreement, C.030403-1 in [A3.04.03 Bluetooth module: what it does with the speaker's keys](03-key-forwarding.md).

## 8. Protection and security
Profile behaviour is inside the module; the player's exposure is only the words it receives (the parser boundary,
[A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md)). A sink (or a device spoofing the
paired speaker) can start and stop the stream at will: it can start or stop the user's music on the speaker, nothing more. No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Unprompted suspends / reports on the board's module | T.03.155-W | none in 10 s idle | one arrives | R.030404-2, D2's condition |
| Does `CY0 00` suspend the radio stream, or only mute it? | T.03.162-B (module current: stream open with the gate closed, against after a counted `CC00`) | the current drops only after `CC00` | equal currents → `CY0 00` suspends too | R.030404-1, F.A30404-2 |
| The connection burst | T.03.150-W | with the gate closed at once after `CLOK`, no audible burst | a burst anyway → the module streams before `CLOK` | E.A30404-1 |

## 10. Cross-links
- [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md) — the two gates and the counting rule.
- [A3.04.03 Bluetooth module: what it does with the speaker's keys](03-key-forwarding.md) — the alternating words and what they mean.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](05-timeouts-and-audio-input.md) — the example's timeouts and the analog input.
- C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check — the protocol built on "reconciled, not remembered".
- C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows — whose state counts, and what a pause closes.
- F1.00.14 Bluetooth playback — the journey from pairing to the speaker's sound.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `COMM:gilb` | community Bluetooth device notes for the Echo Mini (public web) |
| `REC:T27` | device record T27 "T27: the talk with the Bluetooth module", run 2026-12-31; munix docs/t27.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public); the 2027-01-01 run of the same image is in the private device record |
| `REC:T37` | device record T37 "T37: Bluetooth two-gate model check", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
