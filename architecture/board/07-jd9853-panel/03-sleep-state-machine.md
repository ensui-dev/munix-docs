# A3.07.03 JD9853 panel: the sleep state machine

> A3.07.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What timing does the controller demand around sleep, and what does sleep keep?
**Answer.** After **SLPIN**: 5 ms before any command, **120 ms before SLPOUT** (entering sleep itself takes 120 ms). After **SLPOUT**: 5 ms
before any command, **120 ms before SLPIN**; the picture appears within up to 120 ms and starts with 2 blank frames. The frame memory and the
bus **keep working in sleep**: the old picture survives (measured: DISPOFF + SLPIN for 2 s, SLPOUT + DISPON → the old picture returns without a
redraw), and a new frame can be written while asleep. Sleep costs ~30 µA against ~15 mA awake (reference-module figures). So the 120 ms rule is
a **minimum dwell in each state**, not a delay to be spent at wake: stamp each transition and wait only for the remainder; write the next frame
inside the 120 ms picture window; backlight on last. The supply may go at once once the module is in sleep-in, 120 ms after RESX release if
it is awake.
**Status:** SETTLED for the data-sheet timing; the shortened wake sequence is WORKING until T.03.225-W.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030703-1 | After SLPIN: 5 ms before the next command; 120 ms before SLPOUT; "it takes 120 msec to get into Sleep In mode"; SLPIN stops the DC/DC converter, the oscillator and the scan, blanks 2 frames and discharges the panel | [V prelim DS:JD9853-V1.01 § 9.2.11 pp. 111-112] | `DS:JD9853-V1.01` |
| F.030703-2 | After SLPOUT: 5 ms before the next command (the controller reloads its factory defaults and runs a self-diagnostic in those 5 ms); 120 ms before SLPIN; the picture takes up to 120 ms and starts with 2 blank frames; the power-on example sends SLPOUT, waits 120 ms, then DISPON | [V prelim DS:JD9853-V1.01 § 9.2.12 p. 113, § 8.7.2 p. 86] | `DS:JD9853-V1.01` |
| F.030703-3 | Memory and bus work during sleep and keep the picture ("MCU interface and memory are still working and the memory keeps its contents") | [V prelim DS:JD9853-V1.01 § 9.2.11 p. 111, § 8.6.1 p. 83; M REC:M4 2026-11-25 R10] | `DS:JD9853-V1.01` · `REC:M4` |
| F.030703-4 | Sleep keeps the frame memory: DISPOFF + SLPIN for 2 s, SLPOUT + DISPON: the old picture returns without a redraw | [M REC:M4 2026-11-25 R10] | `REC:M4` |
| F.030703-5 | Supply current 15 mA displaying, 30 µA asleep (the reference module's figures; the JD9853 sheet's current rows are "TBD") | [S rel reference module's sheet § 4.3; V prelim DS:JD9853-V1.01 § 10.2 p. 156 (TBD)] | `NOTES:research` · `DS:JD9853-V1.01` |
| F.030703-6 | Stock never sleeps the panel at screen-off (screen off = backlight off only) | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030703-7 | LC cells need polarity inversion while displaying; power removed without DISPOFF + SLPIN (no discharge sequence), or a static picture driven for hours behind a dark backlight, risks image retention (small but non-zero for IPS) | [S LCD physics] | `NOTES:research` |
| F.030703-8 | At boot from the loader the frame memory holds random content until the first full write; the loader does not touch the panel | [V stock V1.7.8; S loader notes] | `STOCK:V1.7.8` · `NOTES:loader-recovery` |
| F.A30703-1 | Power-off: in sleep-out, VCI and IOVCC may go only ≥ 120 ms after RESX was released; in sleep-in, at once (0 ms); IOVCC must go after the analog supply; "there will be no damage to the display module if the power sequences are not met" | [V prelim DS:JD9853-V1.01 § 8.7.1 p. 85] | `DS:JD9853-V1.01` |
| F.A30703-2 | Today's sleep path: screen-off = backlight off, DISPOFF, SLPIN, 5 ms, a timestamp; wake = wait until 120 ms after SLPIN, SLPOUT, 120 ms, DISPON, then the held frame goes out and the backlight comes on last; power-off = backlight off, DISPOFF, SLPIN, 5 ms, then the hold is released | [V munix@8e4d7b4:boards/ap30/panel/panel.c (panel_sleep), services/power/pm.c, products/ap30-player/main.c (drop_power)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 The state machine.** States: AWAKE(t_out), ASLEEP(t_in). Transitions: SLPIN legal when now ≥ t_out + 120 ms; SLPOUT legal when now ≥
t_in + 120 ms; any command legal ≥ 5 ms after the last SLPIN / SLPOUT [V prelim DS:JD9853-V1.01 § 9.2.11-9.2.12]. Both dwell rules are lower
bounds measured from the transition, so a request that arrives later than 120 ms after the last transition is served at once [D]. Sequence for
screen-off: DISPOFF, SLPIN, stamp t_in, return after 5 ms. For screen-on: wait max(0, t_in + 120 − now), SLPOUT, stamp t_out, 5 ms, then
write the new frame during the remaining ≤ 115 ms of the picture window, DISPON, backlight on [D]. Result: screen-off returns 115 ms sooner
than "SLPIN + 120 ms wait"; wake is no slower, and the frame is ready when the light comes on. Condition: frame-memory writes in the 115 ms
after SLPOUT land (F.030703-3; T.03.225-W).

**3.2 Sleep break-even.** Re-init + blank frames cost a few mJ; the saving is 15 mA × 3.7 V ≈ 55 mW → break-even ≪ 1 s [D]: sleep every time
the screen goes off.

**3.3 Energy share.** At a playback draw of ~115 mA, 15 mA is 13 % of the current: sleeping while the screen is off gives ~15 % more playback
time (1 / (1 − 0.13)) [D, with the reference module's 15 mA].

**3.4 Retention.** Sleep stops the drive waveform with the controller's own discharge sequence; a static image behind a dark backlight keeps
being driven (inversion runs, so DC balance is kept, but hours of one picture are the retention case) [S]. Sleep removes both the current and
the risk [D].

**3.5 Power-off.** A supply cut in sleep-out is legal only 120 ms after RESX release (F.A30703-1), which is always true long after boot; the
sheet's concern is the discharge: in sleep-in the supply may go at once. Since entering sleep takes 120 ms (F.030703-1), "in sleep-in" is
certain 120 ms after SLPIN; a cut 5 ms after SLPIN lands inside the discharge [D]. The sheet promises no damage either way, so the only stake is
a visible artefact or retention (F.030703-7) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030703-1 | Sleep timing is a state machine with timestamps, not delays: SLPOUT ≥ t_in + 120 ms; SLPIN ≥ t_out + 120 ms; commands ≥ 5 ms after either | F.030703-1, F.030703-2 | 8 B (two stamps) · ~40 B [E] · 0 · 0 | a white flash, lines, or an ignored SLPOUT | SETTLED (forced by F.030703-1, F.030703-2) |
| R.030703-2 | A screen that is off but awake costs ~15 mA and drives a static picture: screen off = DISPOFF + SLPIN, never backlight-only (choice of policy: C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last) | § 3.2-3.4 | 0 · 0 · 2 commands per off · saves ~15 mA while off | 15 mA wasted; retention risk | SETTLED (forced by F.030703-5, F.030703-7) |
| R.030703-3 | The picture appears after SLPOUT within 120 ms: a frame written inside that window and the backlight turned on last show no old or blank picture | F.030703-2, F.030703-3 | 0 · ~20 B [E] · 0 · 0 | an old or blank picture visible | SETTLED (forced by F.030703-2) |
| R.030703-4 | Before the supply goes (power-off, planned reset with supply loss): DISPOFF, SLPIN, then ≥ 120 ms to be in sleep-in; a shorter wait is no damage by the sheet but leaves the discharge unfinished (choice of wait: C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last) | F.A30703-1, § 3.5 | 0 · 0 · up to 120 ms per power-off · 0 | retention; undefined discharge | WORKING |
| R.030703-5 | At boot the backlight must stay off until the first full frame is in the frame memory | F.030703-8 | 0 · 0 · 0 · 0 | random frame memory shown | SETTLED (forced by F.030703-8) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030703-1 | Screen-off requested < 120 ms after a wake (double press) | SLPIN waits until 120 ms after SLPOUT | T.03.225-W |
| E.030703-2 | Wake requested < 120 ms after SLPIN | SLPOUT waits; the frame can still be written during sleep | T.03.225-W |
| E.030703-3 | Power pressed while the screen-off transition runs | the wake is queued until SLPOUT is legal | none |
| E.030703-4 | Supply cut while awake (8 s hold, battery trip) | nothing to do; no damage by the sheet; retention risk small | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030703-1 | Split the wake wait too: write the frame during the 120 ms after SLPOUT, then DISPON | wake up to ~120 ms sooner to a finished picture | 0 · ~20 B [E] · 0 · 0 | high | T.03.225-W | C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last |
| O.030703-2 | Grace period: keep the panel awake N s after the backlight goes off | an instant re-check | 15 mA × N s per off-event (10 s = 0.042 mAh) | policy | C4.02.10 | C4.02.10 Screen |
| O.030703-3 | Lend the RAM frame buffer away while asleep (the frame memory keeps the picture) | frame-store RAM back to the pool | a redraw on wake | high | C8.01.12 | C8.01.12 The lendable frame store: a revocable region (full / strips / direct) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030703-1 | The visible picture at wake | SLPOUT before 120 ms; backlight before the frame | none (write only) | next frame | R.030703-1/3 |
| C.030703-2 | Glass (retention ghost) | hours of a static picture driven behind a dark backlight; supply cut without discharge | none | time (usually fades) | R.030703-2/4 |

## 8. Protection and security
A program that toggles sleep rapidly cannot break the timing if only the display service talks to the panel (it owns the state machine). A
program holding the panel awake with the backlight off wastes 15 mA: the screen-off policy is kernel-owned
(C8.02.04 Kernel-owned backlight policy: programs cannot override it). Cost: none. Persistence: a
retention ghost fades; nothing else persists.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Shortened sleep and wake sequence safe | T.03.225-W | 30 off / on pairs 50 ms-1 s apart, 240 fps video: always a whole picture | any white or striped frame: back to the full wait | R.030703-1, O.030703-1 |
| Panel currents awake / asleep (F.030703-5) | T.03.224-B | ~15 mA awake, ~0 asleep | no difference (module powered differently) | § 3.3 |

## 10. Cross-links
- [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](../../physics/07-electromechanics-and-perception/04-lcd-physics.md) — inversion, discharge and retention.
- [A3.07.01 JD9853 panel: identity and glass](01-identity-and-glass.md) — the controller.
- C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last — the kernel's sleep / wake design.
- C4.02.10 Screen — the screen as an energy lever.
- C4.03.02 Screen on — the screen-on budget.
- C8.02.03 Backlight ordering and flash safety: on last, off first; ≤ 3 luminance flashes per second — backlight last.
- [B5.01.08 Chip sequences as data: the sequence runner (door operation 8)](../../startup/07-door-operations/08-chip-sequences-runner.md) — the panel wake as a data sequence with "wait N ms".
- [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](04-reset.md) — reset timing.
- [A3.07.08 JD9853 panel: energy](08-energy.md) — the panel's energy.
- [A3.08.01 Backlight driver: identity and limits](../08-backlight-driver/01-identity-and-limits.md) — the backlight.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 8.6.1, § 8.7, § 9.2.11, § 9.2.12, § 10.2 |
| `REC:M4` | device record M4 "M4 self-test: the display", runs 2026-11-25 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only) |
| `NOTES:research` | AP30 project research notes (private; the reference module's sheet, LCD physics) |
