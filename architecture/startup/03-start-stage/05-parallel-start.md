# B3.01.05 Parallel start: panel and storage together

> B3.01.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: how does the start avoid putting the panel's fixed waits in series with storage and the kernel's start?
Answer: the start stage clears force_jtag, drives the panel reset low and records when (t₀, TIMER1), the required low time L and the
state in the hand-over record (B4.00.01); it then identifies storage and loads the kernel while the panel is held in reset. The kernel's
display service, through the door's panel sequence, releases the reset once L has passed (it waits max(0, L − elapsed)) and then waits only
for what is left of each interval counted from the release: commands ≥ 5 ms after it, SLPOUT ≥ 120 ms after it, the first picture inside
SLPOUT's 120 ms, the backlight last. Today's panel task spends 251 ms of fixed
waits on the boot's critical path, starting 33.6 ms after the start stage's entry; overlapping the reset saved ≈ 34 ms in the emulator, and
a 10 µs pulse released by the start stage with the controller's documented minimum timings (now known from its preliminary datasheet)
cuts up to ≈ 0.09 s more (O.120206-2) [D, device check open].
The start stage draws nothing (no product UI in start-up). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120206-1 | Today's panel fixed waits: reset low 100 ms, SWRESET 10 ms, SLPOUT 120 ms … = 251 ms; the panel task starts 33.6 ms after start-stage entry and ends at 285 ms | [E; V MUNIX@8e4d7b4 boards/ap30/panel/panel.c] | AP30-EMU-TIMELINE-2026-12, MUNIX@8e4d7b4 |
| F.120206-2 | The firmware's base task is ready at 48 ms and waits 237 ms for the panel | [E] | AP30-EMU-TIMELINE-2026-12 |
| F.120206-3 | Reset low at the start stage's first instructions, with the panel code subtracting the elapsed time: ≈ 34 ms saved, 4 B RAM (the experiment's t₀ only; the record's panel fields take 8 B, B4.00.01), ≈ 30 B code | [E] | AP30-EMU-TIMELINE-2026-12 |
| F.120206-4 | The panel controller's reset input: pulse width ≥ 10 µs (pulses < 5 µs rejected); reset complete within 5 ms if reset in Sleep In, within 120 ms if reset in Sleep Out (the display blanks meanwhile); wait 5 ms after release before any command; SLPOUT not before 120 ms after release; after a hardware reset the controller is in Sleep In. | [V prelim JD9853-V1.01-prelim § 10.3.6 fig. 10.7, § 9.2.12 p. 113] | JD9853-V1.01-prelim |
| F.120206-5 | The panel reset is GPIO2_15, which is also core A's debug TCK while force_jtag = 1 | [V TRM-RKNANOD-V1.0 ch4 table 6-1] | TRM-RKNANOD-V1.0 |
| F.120206-6 | The backlight goes on only after the first frame (no garbage flash) | [D] | — |
| F.B30105-1 | SLPOUT takes 120 ms to reach Sleep Out mode; the next command may follow after 5 ms | [V prelim JD9853-V1.01-prelim § 9.2.12 p. 113] | JD9853-V1.01-prelim |
| F.B30105-2 | Today the kernel re-initialises TIMER1 at its entry, restarting the time origin the start stage began, so a start-stage t₀ would be lost | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:103; V TRM-RKNANOD-V1.0 timers] | MUNIX@8e4d7b4, TRM-RKNANOD-V1.0 |
| F.B30105-3 | The vendor initialisation commands the panel sequence uses (unlock, page select, gamma) are not documented in the public controller datasheet (its user-command section reads "TBD"); their waits are taken from the stock sequence | [V prelim JD9853-V1.01-prelim § 9.1.2; V AP30-STOCK-FW panel sequence] | JD9853-V1.01-prelim, AP30-STOCK-FW |

## 3. Derivation
**Claim 1: overlapping saves the overlapped part of each fixed wait.** A required interval of length L measured from t₀ ends at t₀ + L. The
kernel's panel code reaches the step at t_k. Without overlap the interval ends at t_k + L; with it at max(t₀ + L, t_k). Saving =
min(L, t_k − t₀) [D]. Breaks if: t₀ is not on the same clock as the kernel's time (F.B30105-2 is why the kernel must not reload TIMER1).

**Claim 2: the controller's documented minimums give the critical path [D from F.120206-4, F.B30105-1].** With the start stage pulsing the
reset at its entry (the optimisation O.120206-2: ≥ 10 µs low, released ≈ a few µs after t₀ ≈ entry): the earliest command is t₀ + 5 ms; the earliest SLPOUT is t₀ + 120 ms;
Sleep Out is reached 120 ms later; the first frame can be written 5 ms after SLPOUT, inside that 120 ms; backlight on after the frame and
after Sleep Out. So "backlight on" ≥ t₀ + 240 ms. Today's sequence needs 251 ms of waits starting at 33.6 ms, ending ≈ 285 ms, plus the frame.
The saving is ≈ 45 ms from the reset and SWRESET that a hardware reset makes redundant, plus the frame written inside SLPOUT's window and the
40 ms settle: the lit menu at ≥ 240 ms against (+367 ms) today (B0.00.05), up to ≈ 0.13 s in total, ≈ 0.09 s beyond the ≈ 34 ms the
early reset alone saves [D]. The undocumented vendor commands (F.B30105-3) keep their stock waits, which may cut this.

| Step | Today (from start-stage entry) | With the pulse and the minimum timings (O.120206-2; t₀ ≈ entry) |
|---|---|---|
| reset low | 33.6-133.6 ms (100 ms) | 0-0.01 ms (start stage) |
| first command | 133.6 ms | ≥ 5 ms, in practice when the kernel's display service starts (≈ 34 ms) |
| SWRESET + wait | 10 ms | dropped (the hardware reset already did it; the controller is in Sleep In) |
| SLPOUT | ≈ 165 ms | ≥ 120 ms |
| first frame | after ≈ 285 ms | ≥ 125 ms, inside SLPOUT's window |
| backlight | ≈ 285 ms + frame | ≥ 240 ms |
Figures labelled with their clock: emulator time from start-stage entry, independent of the core clock for the waits themselves.

**Claim 3: order constraints.** force_jtag must be 0 before GPIO2_15 is driven (F.120206-5), so the entry step that clears it (B3.01.02
R.120202-5) precedes the reset edge; the time stamp uses TIMER1 (free-running on the 24 MHz crystal select, it survives clock changes) and the
kernel never reloads it; the backlight stays off until the first frame (F.120206-6) [D].

**Claim 4: who does what.** The start stage only begins (reset low, t₀, L); the panel sequence is data run by the door's sequence operation,
used by the kernel's display service for the cold start and for every re-init (wake from sleep, repair after ESD), so no copy of the table
lives in the kernel and no picture is drawn by start-up (the boot picture is the firmware's hook) [D]. So: begin in start-up, sequence behind the door, picture in the firmware.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120206-1 | Start stage: clear force_jtag, then drive the panel reset low and record t₀ (TIMER1, the start of the low), the required low time L and the state in the hand-over record (B4.00.01 `panel_t0`, `panel_min_low_ms`, `panel_state`); the display service releases it | Claim 1, 3; F.120206-4/5 | 8 B record · ≈ 30 B · a few cycles · 0 | debug/panel pin fight; lost overlap | WORKING |
| R.120206-2 | The panel sequence releases the reset no earlier than t₀ + L (low time) and waits max(0, t_r + I − now) for each interval I of the controller counted from the release t_r (5 ms to the first command, 120 ms to SLPOUT, 120 ms in SLPOUT) and never shortens below the controller's minimum | Claim 1, 2 | 0 · ≈ 20 B · 0 · 0 | panel not reset or not awake | WORKING |
| R.120206-3 | Backlight on only after the first complete frame and after Sleep Out | F.120206-6 | 0 | garbage flash | WORKING |
| R.B30105-1 | The kernel never reloads TIMER1; it reads the start stage's time origin from the record | F.B30105-2; B3.02.08 | 0 · −112 B in the kernel · 0 · 0 | t₀ meaningless | WORKING |
| R.B30105-2 | No SWRESET after a hardware reset in the cold-start sequence | F.120206-4 (Sleep In after reset) | 0 · −4 B · saves 10 ms · 0 | 10 ms lost per boot | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120206-1 | t₀ missing or in the future (bad record) | full waits from now | T.S1-05 |
| E.120206-2 | TIMER1 reset between the start stage and the kernel (a reset kind that resets it) | the record's generation fails → full waits | T.S1-05 |
| E.B30105-1 | a warm reset while the panel was in Sleep Out (SYSRESETREQ) | reset complete can take 120 ms (the display blanks); SLPOUT still ≥ t₀ + 120 ms, so the same rule holds | T.09.103-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120206-1 | Reset low at the start stage's entry, the panel code subtracting the elapsed time | ≈ 34 ms [E] | 8 B · ≈ 30 B · 0 · 0 | B3.02.10 | WORKING |
| O.120206-2 | The controller's documented minimums: a 10 µs reset pulse released by the start stage (t₀ then ≈ the release), no SWRESET, the frame inside SLPOUT's 120 ms | up to ≈ 0.09 s more [D]; device check for flashes | 0 · ≈ 100 B · 0 · 0 | B5.01.08 | WORKING (needs T.12.013-B) |

## 7. Corruption modes
None: the panel holds no persistent state; a wrong wait shows as a blank or garbled first frame, repaired by the next re-init.

## 8. Protection and security
None: timing only. The force_jtag order matters functionally (B3.01.06), not as a defence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Device timeline confirms the panel as the critical path | T.12.013-B | lit ≈ 0.79 s from reset today; overlap visible | panel not critical | O.120206-1/2 value |
| Cold and warm starts with the minimum timings show no flash or garbage | T.09.103-W | clean first frame in both | flash or garbage | O.120206-2; C-49 closes |
| Boot timeline with the minimum sequence | T.09.111-D | backlight ≈ t₀ + 240 ms | later | R.120206-2 |

## 10. Cross-links
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../04-first-set-up/10-board-chips.md) — the panel's first set-up (reset begin, t₀) in the start stage.
- [B5.01.08 Chip sequences as data: the sequence runner (door operation 8)](../07-door-operations/08-chip-sequences-runner.md) — runs the panel sequence as data for cold start and re-init.
- [B5.01.07 VOP init and bus timing (door operation 7)](../07-door-operations/07-vop-init-and-timing.md) — the display controller's set-up.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — `panel_t0`, `panel_min_low_ms`, `panel_state`.
- [B3.02.08 First set-up of the watchdog and the timers: armed early with a start-up period, TIMER1 started once](../04-first-set-up/08-watchdog-and-timers.md) — TIMER1 started once.
- [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../../board/07-jd9853-panel/04-reset.md) — the controller's reset timing (its home).
- [A3.07.03 JD9853 panel: the sleep state machine](../../board/07-jd9853-panel/03-sleep-state-machine.md) — SLPOUT and SLPIN timing.
- D4.00.02 The boot screen: the first picture as a firmware hook, charged to namix — the firmware's picture, drawn inside SLPOUT's window.

## 11. Sources
### Public sources
JD9853-V1.01-prelim ([V prelim] § 9.1.2, § 9.2.12 p. 113, § 10.3.6 fig. 10.7); TRM-RKNANOD-V1.0 (ch4 table 6-1); AP30-EMU-TIMELINE-2026-12;
AP30-STOCK-FW (panel sequence); MUNIX@8e4d7b4 (boards/ap30/panel/panel.c, soc/rknanod/system/system.c).
