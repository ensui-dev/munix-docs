# A3.04.06 Bluetooth module: the measured lag and why play/pause inverts

> A3.04.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** why did the speaker play while the player said "rests" and stay silent while it said "runs", and is the module late?
**Answer:** the inverted play / pause is explained by the **two gates** (A3.04.02): the speaker's key turns the stream over by itself, its
words `CCOK` / `CPOK` only alternate, and `CY0 14` cannot restart a stream the speaker stopped. A driver that reads the words as "play" /
"pause" and restarts with `CY0` therefore ends silent while "running" and gives a moment of sound while "resting" — with every command
answered in 0.11 s. "The module runs one command late" is withdrawn as the cause: a later run found nothing late. What was measured as
late in an earlier build (polls answered with `CYOK`, a disconnect answered with an older poll's answer) stays on record as such. Under
presses 0.3-0.6 s apart a driver that waits a fixed 0.5 s after each word collides with the next word every time, piles up owed answers
and restarts the module (about 6 s without a connection).
**Status:** WORKING: the two-gate explanation fits every run and was confirmed 26 / 26; the earlier late pattern is measured but its cause
is open (T.03.150-W).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030406-1 | Seen: silent while told "runs", playing while told "rests", after quick presses (second build); silent with the page at RUNS, DONE while every command was answered in about 0.11 s (fourth build) | [M REC:T36 2026-12-31 second build; M REC:T36 2027-01-01 item 2] | `REC:T36` |
| F.030406-2 | **Measured as late (second build and the first talk):** polls answered with `CYOK`, up to three times in 12 s with no `CY` sent in between; "disconnect" answered with an older poll's answer (the tone went on, the link ended more than 10 s later); a `CY` sent in the same moment as `CLOK` came was confirmed only 2.4 s later, after the next poll | [M REC:T36 2026-12-31 second build; M REC:T27 2026-12-31] | `REC:T36` · `REC:T27` |
| F.030406-3 | A host run of an earlier driver with a scripted module: music runs and is confirmed; `CPOK`, 0.4 s later `CCOK` → no `CY` at all (the driver believed it had said and confirmed "runs"), and its host test asked for this; `CT00` answered with `CLOK` → ignored, five polls, then after 4 s the module is powered off and on; `CYOK` as the answer to a poll → ignored | [S research host run of an earlier build] | `NOTES:research` |
| F.030406-4 | In JieLi's example "start" returns early if its flag says "started" (FAQ for "connected but no sound": stop, 10 ms, start); on the board's module `CY0 14` cannot restart a stream the speaker's key stopped (A3.04.02 F.A30402-1) | [V SDK:jieli-ac695n (the example only); S JieLi FAQ as quoted; M REC:T36 2027-01-01 items 2, 6] | `SDK:jieli-ac695n` · `REC:T36` |
| F.030406-5 | The Echo's module sends the same `CP` / `CC` reports on its own; that firmware ignores them for 3 s | [S Echo notes] | `COMM:gnarlyr` |
| F.030406-6 | JieLi's SDK UART driver buffers received bytes in a ring and wakes its reader once when the line falls idle; bytes that arrive during a read do not wake it again, though they stay in the ring: a reader that handles one frame per wake can fall behind. Whether the vendor build uses it this way is not known | [V SDK:jieli-ac695n (the SDK's UART driver); U vendor build] | `SDK:jieli-ac695n` |
| F.030406-7 | JieLi's demo reads up to 512 bytes at once and would not fall behind | [V SDK:jieli-ac695n (the demo)] | `SDK:jieli-ac695n` |
| F.030406-8 | JieLi's delay call counts in 10 ms ticks ("100*10ms"); 10 ticks plus some ms fits the 108 ms answer time; an Echo measures "about 110 ms" for every frame | [S JieLi FAQ as quoted; D; S Echo notes] | `NOTES:research` · `COMM:gilb` |
| F.030406-9 | The Echo's stock firmware stops status polls for 50 s after a `CP` / `CC`; AP30 stock polls every 5 s | [S Echo notes; V stock V1.7.8] | `COMM:gnarlyr` · `STOCK:V1.7.8` |
| F.030406-10 | "The module runs one command late" is an inference from F.030406-2's pattern, not a measurement of the module; a later run found nothing late, so it is withdrawn as the cause of the inverted play / pause | [D; M REC:T37 2027-01-01] | `REC:T37` · `NOTES:hardware` |
| F.030406-11 | Today's driver: after any key it clears `sure` and re-tells the stream; CALM_MS 10 s with no routine poll after a key; AGAIN_MS 9 s before a second connect; up to PUSHES = 5 polls, 300 ms apart, push an owed command through and their number is kept as the lag; if that is not enough and the module has confirmed before, it is restarted | [V munix@8e4d7b4:services/bt/bt.c:11, 15, 20, 231-232, 279-285, 391-397] | `CODE:munix@8e4d7b4` |
| F.A30406-1 | The inverted cases of the fourth build, word by word: after a stop by the speaker's key, `CY0 00` then `CY0 14` 7.7 s later gave no tone; a press read as "pause" (`CPOK`) gave a tone for a moment until the driver's `CY0 00` 0.54 s later; a press read as "play" (`CCOK`) followed by `CY0 00`, `CY0 14` stayed silent; a new connection brought the tone back | [M REC:T36 2027-01-01 items 2, 4-6] | `REC:T36` |
| F.A30406-2 | Nothing was late in the two-gate check: LATE 0 in all three items, every command answered in ≈ 0.11 s, nine speaker presses gave nine changes | [M REC:T37 2027-01-01 items 1-3] | `REC:T37` |
| F.A30406-3 | Presses 0.3-0.6 s apart for ~4 s: the driver waited QUIET_MS = 500 ms after each word, so its command left 4-45 ms before the next word five times out of five; its count of owed answers (LATE) grew 0 → 5, and past its poll limit it restarted the module: about 6 s without a connection (476.4-482.6 s = 6.2 s from the restart to the new `CLOK`; ≈ 6.9 s from the last key word at 475.7 s; the record rounds to "about 7 s"); words in the 3 s after the new `CLOK` were dropped by that driver (three presses without effect) | [M REC:T37C 2027-01-01 item 2] | `REC:T37C` |
| F.A30406-4 | Presses 0.7-1.6 s apart were all right; a start overtaken by the next press 0.84 s later never sounded (the sound follows its word by 0.5-1 s) | [M REC:T37C 2027-01-01 item 2] | `REC:T37C` |

## 3. Derivation
**D1. The explanation that fits every run: two gates.** Sound = S ∧ G (A3.04.02 D4). A driver that sets G from the word it reads ("`CCOK` =
play") and never turns S itself is right only while the word's alternation is in phase with S. A speaker press flips S at once; the
driver then drives G from the word: after a stop (S closed) a `CY0 14` opens G over a closed S — silence at RUNS; after a start (S open) a
`CY0 00` closes G 0.5 s later — a moment of sound at RESTS [D from F.A30406-1]. The answers come in 0.11 s the whole time, so no lateness
is needed to explain it (F.A30406-2). A new connection reopens S and so "cures" it until the next phase slip.

**D2. Model M for the earlier late pattern (kept as a model).** If the module executes exactly one frame per wake-up and a wake-up is caused
by ≥ 1 arrival within its ~110 ms window, then with k frames arriving in one window the queue length L becomes L + k − 1: L never falls while
wake-ups are arrival-caused, grows when two frames meet in one window, and with L ≥ 1 every answer belongs to the frame sent L earlier [D].
F.030406-6 makes M plausible for a vendor loop that reads one frame per wake [D]. M explains F.030406-2; it is not needed for the inverted
play / pause (D1), and F.A30406-2 found L = 0 in normal use. It breaks if the module also wakes on a timer and works off a queued frame
(then L can fall). The protocol rules hold for any L, so M is used only to explain F.030406-2 and to choose prevention.

**D3. Prevention and its trap.** Under M, L stays 0 if our frames arrive ≥ one window apart and never inside the module's own activity
(≥ 300 ms between commands, a quiet time after unsolicited words, ≤ 1 stream change per second) [D]. A race remains (the module can start
speaking the instant we send); only content matching repairs it. The quiet time must not equal the rhythm of a finger: with presses
every ~0.5 s a fixed 0.5 s wait sends each command exactly into the next word (F.A30406-3) [D]. Sending at once after the word's frame
ends, or a wait that does not match 0.3-0.6 s, avoids the systematic collision [D; untested, T.A3.404-W].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.A30406-1 | The inverted play / pause is cured only by tracking the stream gate (A3.04.02 R.A30402-1), not by spacing or answer matching: software must count the stream's turns and close / open the output gate to match | D1 | 1 B RAM · ≈ 30 B code [E] · 0 · 0 | silence at RUNS, sound at RESTS | WORKING |
| R.030406-1 | Every answer must be matched to its command by content; a `CYOK` after a poll means an owed answer: note it and drain with polls until a poll is answered with status (the protocol: C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check) | D2, D3 | ≈ 4 B RAM · ≈ 60 B code [E] · ≤ 5 polls per owed answer · 0 | a state that never recovers if the late pattern returns | WORKING |
| R.030406-2 | While leaving, `CLOK` counts as "left" after one confirming poll that is not `CQO`; if `CQO` comes again, `CT00` is sent once more | F.030406-3 | 0 · ≈ 30 B code [E] · ≤ 2 polls · 0 | a 4 s power cycle instead of a disconnect | WORKING |
| R.030406-3 | A module restart (pins low, power up, reconnect) is the only proven way to empty an owed queue, and it costs about 6 s without a connection (F.A30406-3); when to restart (after three starts without effect, or past the poll limit) is a choice (C9.05.02) | D2, F.A30406-3 | 0 · 0 · 0 · ~1.3 s start + reconnect | a stuck stream, or a restart loop | WORKING |
| R.030406-4 | One task owns the line: a command never goes out by two ways at once | D3 | 0 · 0 · 0 · 0 | doubled frames, owed answers | WORKING |
| R.A30406-2 | A wait after each module word must not equal a press rhythm (~0.3-0.6 s): a fixed 500 ms made every command collide with the next word (the wait chosen: C9.05.02) | D3, F.A30406-3 | 0 · 0 · 0 · 0 | owed answers pile up; a ≈ 6 s restart under fast presses | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030406-1 | The late pattern returns (a `CYOK` after a poll) | note it; drain with polls; restart past the limit | T.03.150-W |
| E.030406-2 | A poll right after a speaker key | the earlier model expected 1 late, then none after a poll 0.6 s later; with the two-gate driver nothing late was seen | T.03.151-W |
| E.A30406-1 | Presses 0.3-0.6 s apart for several seconds | no restart loop; the count stays right | T.A3.404-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.A30406-1 | Send the owed command as soon as the module's word has ended (or with a wait that never matches a press rhythm) instead of a fixed 500 ms | no systematic collisions under fast presses; no 7 s restart | 0 · ≈ 20 B code [E] · 0 · 0 | medium | T.A3.404-W | C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030406-1 | the module's command queue (owed answers, L ≥ 1) | two frames in one window; a command sent into a word | a `CYOK` to a poll; answers of the wrong kind | polls; a power cycle | R.030406-1..4, R.A30406-2 |

## 8. Protection and security
A hostile module can imitate any lag or any word pattern; the content-matching rules make the player converge or restart the module within
a bound (C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check); no privileged action
depends on the module's answers. A hostile pattern can force restarts (≈ 7 s without a connection each): annoyance, no persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| The check: how late is the module, and what makes it so | T.03.150-W | as it is: 0 late (as REC:T37); two polls at once and 20 / 60 ms apart: 1 late; 150 ms: 0 | 0 everywhere → spacing is not the cause of F.030406-2; late already as it is → it starts elsewhere | D2, D3 |
| A poll after a speaker key | T.03.151-W | 0 late with the two-gate driver | 1 late | CALM_MS |
| Fast presses with a wait that does not match the rhythm | T.A3.404-W (new: presses every 0.5 s for 10 s; driver with send-after-word) | LATE stays ≤ 1, no restart, sound and page agree | LATE grows or a restart | R.A30406-2, O.A30406-1 |

## 10. Cross-links
- [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md) — the two gates and the counting rule that explain the inversion.
- [A3.04.03 Bluetooth module: what it does with the speaker's keys](03-key-forwarding.md) — the alternating words and the presses the speaker swallows.
- [A3.04.04 Bluetooth profile rules (A2DP, AVDTP, AVRCP) that bind the player](04-profile-rules.md) — why either side may stop the stream.
- C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check — the protocol rules, spacing and restart choices.
- C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows — whose state counts.
- C9.05.08 What to change in today's Bluetooth service and driver, and what is already right — the steps from today's driver to counting and the new wait.
- F1.00.14 Bluetooth playback — the journey the user sees.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T27` | device record T27 "T27: the talk with the Bluetooth module", run 2026-12-31; munix docs/t27.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public); the 2027-01-01 run of the same image is in the private device record |
| `REC:T37` | device record T37 "T37: Bluetooth two-gate model check", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37C` | device record T37C "T37C: corrected Bluetooth driver (26/26 presses)", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `SDK:jieli-ac695n` | JieLi AC695N soundbox SDK 3.1.0 (public; facts only, no code) |
| `COMM:gnarlyr` | community hardware notes on the Snowsky Echo Mini (public web) |
| `COMM:gilb` | community Bluetooth device notes for the Echo Mini (public web) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
