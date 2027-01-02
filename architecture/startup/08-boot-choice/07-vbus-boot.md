# B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path

> B6.00.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: a cable boots a switched-off player; how does start-up tell that start from a Power press or a reset, and what does it hand on?
Answer: VBUS is in the supply's enable OR, so any cable boots the board. The start stage derives a **start cause** from the end class, VBUS
and PLAYON at entry: a reset class (anything but POWER_ON) is a restart whatever the cable does; POWER_ON without VBUS at entry is always a
**key start** (Power is the only cause on battery, also when the key is already released at entry); POWER_ON with VBUS at entry and PLAYON low is a
**VBUS start**; POWER_ON with VBUS and PLAYON high is provisionally a key start, confirmed only if PLAYON is still high 400 ms after entry, because the
ghost PLAYON pulse a cable produces (≈ 197 ms, over by 375 ms after VBUS) has always ended by then; only then does the first lit picture wait for
the decision (≤ ≈ 70 ms). The cause goes to the kernel in the
record; a VBUS start takes the **minimal charge path**: core B stays held, no storage mount beyond loading the image, the lowest operating point,
no audio, the firmware's charge screen; a qualifying Power press starts the full player. The charge path's state table (§ 3 Claim 4) names an
owner per row. Status: WORKING; the ghost-pulse window (C-9) and the battery thresholds (C-12) stay open.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.100105-1 | Supply enable = diode-OR of PLAYON, POWERHOLD and VBUS (reference board); on the AP30 VBUS alone powers the board; a cable plugged into a switched-off player boots it | [S RKNANOD-EVK-SCH22 p. 8; M REC:M5, REC:M5b] | RKNANOD-EVK-SCH22, AP30-RECOVERY-RECORDS |
| F.100105-2 | The loader raises POWERHOLD first; loader mode is entered with D-pad Right held and VBUS present at boot | [V AP30-LOADER-STUDY; M] | AP30-LOADER-STUDY |
| F.100105-3 | Stock, with VBUS present at boot, goes to its charge screen instead of the main menu | [V AP30-STOCK-FW start sequence; M] | AP30-STOCK-FW |
| F.100105-4 | Stock's boot battery check: 18 ADC samples on channel 0, the first 10 discarded, averaged; the low-battery refusal applies when VBUS is absent | [V AP30-STOCK-FW start sequence] | AP30-STOCK-FW |
| F.100105-5 | PLAYON (GPIO2_5) read high for ≈ 197 ms after VBUS insertion, from +4 to +201 ms and from +178 to +375 ms after VBUS (starts 4 and 178 ms, latest end 375 ms), in 2 of 3 insertions, nobody touching the wheel; not seen in two other insertions sampled at 1 ms | [M REC:T24, REC:M5] | AP30-RECOVERY-RECORDS |
| F.100105-6 | Stock ignores Power for 5 s after VBUS | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.100105-7 | Candidate mechanisms of the ghost pulse: (a) OR-diode reverse leakage into a weakly pulled key node (2 µA × 1 MΩ = 2 V > V_T+ 1.36-1.86 V); (b) capacitive coupling during the VBUS ramp; (c) the 8 s timer circuit starting when its supply appears | [D; V prelim DS-RKNANOD-V1.8 input thresholds; S diode leakage] | A3.11.03 (home) |
| F.100105-8 | Stock switches off 2 s after the cable goes on its charge screen, by dropping POWERHOLD (the board is off once VBUS is gone). | [V AP30-STOCK-FW; M REC:M5b] | AP30-STOCK-FW |
| F.100105-9 | "Power off" is a request: with VBUS present the board cannot switch off; the power-off path goes to the charge path | [S RKNANOD-EVK-SCH22; M REC:M5b] | — |
| F.100105-10 | Where USB power keeps the chip on after a power-off request, MUNIX keeps the screen dark until Power is pressed anew | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:117-131 (power-off loop waits for a new press)] | MUNIX@8e4d7b4 |
| F.100105-11 | An over-discharged cell (protection open) powers nothing until USB arrives; the charger trickles at I/10 below 2.9 V; the first boot on USB then finds the RTC invalid (VL = 1) and PMU-SRAM empty | [V SC70562x charger sheet (candidate); D] | — |
| F.100105-12 | MUNIX's specification refuses to boot below 3,300 mV (as stock) | [S MUNIX design specification] | — |
| F.100105-13 | The player draws ≈ 0.5 W while running (≈ 115 mA × 3.7 V plus backlight), against the charger's ≈ 1 W of loss in the same case | [D from measured currents and the charger's efficiency] | AP30-RECOVERY-RECORDS |
| F.100105-14 | Today's firmware drops a Power press that begins within 1,000 ms before or after USB power came | [V MUNIX@8e4d7b4 services/power/include/munix/plug.h:18; services/power/plug.c:49-60; products/ap30-player/main.c:1229] | MUNIX@8e4d7b4 |
| F.B60007-1 | Reset → start-stage entry takes ≈ 0.28-0.42 s (0.42 s in one device run, 0.28-0.38 s the 51-run median of restarts); on a VBUS-powered start the reset follows the VBUS edge by the rail ramp only, so the start stage enters ≈ 0.28-0.45 s after VBUS | [M one device run, 51-run median; D] | AP30-EMU-TIMELINE-2026-12 |

## 3. Derivation
**Claim 1: why a minimal path.** After a VBUS start everything runs from VBUS or the cell. Every joule spent by a full start (core B, storage
mounts, library checks, the interface) comes from the cell the owner is charging or heats the case, and heat lowers the charger's thermally
limited current (D3.00.03 derives it) [D]. The intent of a plug-in with the player off is "charge" unless Power is pressed. So the default is
the least work that shows charging.

**Claim 2: telling the ghost pulse from a press, with the start stage's own clock.** A ghost pulse starts ≤ 178 ms after VBUS and lasts
≈ 197 ms, so it ends by 375 ms after VBUS (F.100105-5). The start stage enters ≈ 0.28-0.45 s after VBUS (F.B60007-1), i.e. a ghost pulse can
still be high at an early entry but ends ≤ ≈ 95 ms after it. So "PLAYON high at entry and still high 400 ms after entry" is never a ghost; "PLAYON
low at entry, or low within 400 ms" is a VBUS start [D]. This is C-9's working position (a PLAYON high beginning within 500 ms of the VBUS edge
counts only if it lasts > 400 ms) restated on the clock start-up actually has; the earlier "PLAYON high > 300 ms at boot" covers the measured
pulses too, but with less margin. Breaks if: a ghost pulse still high at entry + 400 ms (≈ 0.68-0.85 s
after VBUS; a pulse starting at +178 ms would have to last > ≈ 0.5 s, against ≈ 197 ms measured) is ever seen (T.10.122-D, T.09.012-B). The kernel starts meanwhile,
but the decision falls at entry + 400 ms, ≈ 33 ms after today's lit menu (entry + 367 ms, B0.00.05; ≈ 67 ms after it with the early
panel reset), so it is not hidden behind the menu. Decided (2027-01-02): the 400 ms wait applies **only with VBUS present
at entry**, and then the first lit picture waits for the decision (≤ ≈ 70 ms, small next to ≈ 0.7 s of boot). A ghost pulse needs a VBUS edge,
so without VBUS a power-on has one cause, Power, and is a key start at once, also when PLAYON is already low at entry (a short press released
before the start stage ran). VBUS is read once at entry: a cable that arrives within the 400 ms does not turn a key start into a VBUS start.

**Claim 3: the start cause.** From the end class (B6.00.02), VBUS and PLAYON at entry [D]:
| End class | VBUS | PLAYON at entry (+400 ms) | Start cause |
|---|---|---|---|
| POWER_ON | absent at entry | any (high, or already low) | KEY: full start, no wait (Power is the only cause on battery) |
| POWER_ON | present at entry | high, still high at +400 ms | KEY: full start; the first lit picture waits for the decision (≤ ≈ 70 ms) |
| POWER_ON | present at entry | low, or low by +400 ms | VBUS: charge path |
| POWER_ON, battery below the boot threshold (C-12) | present | any | VBUS: charge path only, no interface with the amp on until the threshold is passed |
| POWER_OFF_TO_BOOT | present | any | VBUS: charge path, screen dark until Power is pressed anew (F.100105-10) |
| any other class | any | any | RESTART: the previous run's recovery rules apply (B6.00.02-B6.00.04); VBUS is only present |

**Claim 4: the charge path's state table, one owner per row [D].**
| State / event | Behaviour | Owner |
|---|---|---|
| VBUS start | core B held, PD_HIGH off; storage used only to load the image; the start-up's lowest operating point; no audio (the amp never enabled); charge screen on for a few seconds, then dark | start-up (cause, first set-up); kernel power state (C4.05.01); firmware screen (D3.00.03) |
| a computer on the cable | USB classification runs (the USB clock floor overrides "lowest point"); no volume is lent to the host until the owner starts the player and chooses USB (C9.03.03) | kernel (C9.01.02, C9.03.03) |
| Power pressed (a new press, > 400 ms, or any press after the screen is up) | full start of the player | kernel power state; firmware |
| another key | lights the charge screen again; starts nothing | firmware (D3.00.03) |
| cable pulled on the charge path | POWERHOLD dropped after a delay ≥ the VBUS debounce (C9.01.02); the board is off once VBUS is gone; the delay's value is the firmware's (stock uses 2 s, F.100105-8) | kernel (floor), firmware (value) |
| cable pulled while the full player runs | keep running on the cell | kernel |
| plug, unplug, plug within seconds | each edge restarts its windows; a re-plug before the off delay cancels it | kernel (C9.01.02) |
| VBUS start after a crash record | the crash rules apply only to a later full start; the charge path never starts audio | start-up class; firmware policy |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.100105-1 | A VBUS start takes the minimal charge path of Claim 4 (core B held, no mount beyond loading, lowest point, no audio, screen a few seconds then dark); Power starts the full player | Claims 1, 4 | 0 · one branch on the cause · saves the full start's energy per plug-in · saves battery | energy and heat on every plug-in; slower charge in a warm case | WORKING |
| R.100105-2 | With VBUS present at start-stage entry, PLAYON high at entry is a key start only if it is still high 400 ms after entry, and the first lit picture waits for that decision; otherwise a press after the screen is up is needed. Without VBUS at entry a power-on is a key start at once, whatever PLAYON reads; VBUS is read once, at entry | Claim 2 | 1 bit (PLAYON at entry) · ≈ 20 B · one timer compare · 0 | a ghost pulse starts the full player (amp on, storage mounted) | OPEN C-9 (working position (b)) |
| R.100105-3 | Never start playback with the amp on from a VBUS start (charge state only) | Claim 4 | 0 | a pop or sound at plug-in with the player "off" | WORKING |
| R.100105-4 | Cable removed on the charge path: drop POWERHOLD after a delay ≥ the VBUS debounce; the delay's value is firmware policy (stock: 2 s) — unless the owner started the full player meanwhile | Claim 4; F.100105-8 | 0 · ≈ 20 B · 0 · 0 | a charge screen that drains the cell after unplug, or an off on a connector wiggle | WORKING (floor); value → D3.00.03 |
| R.100105-5 | Cable removed while the full player runs: keep running on the cell | Claim 4 | 0 | a surprise shutdown | WORKING |
| R.100105-6 | A power-off request with VBUS present goes to the charge path; screen dark until Power is pressed anew | F.100105-9/10 | 0 | a player that "won't switch off" without feedback | WORKING |
| R.100105-7 | On a first boot from an over-discharged cell (RTC VL = 1, PMU-SRAM empty, the cell below the boot threshold): charge path only, no interface with the amp on until the cell passes the threshold | F.100105-11/12 | 0 · ≈ 16 B · one ADC read · 0 | a brown-out on load steps with no cell support | OPEN C-12 (values) |
| R.B60007-1 | The start stage derives the start cause of Claim 3 and hands it to the kernel in the record (with PLAYON at entry); the kernel and the firmware act on it | Claim 3 | 2 bits · ≈ 20 B · 0 · 0 | each layer guesses the cause differently | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.100105-1 | plug-in with a dead cell below the protection cut-off | the charger trickles at I/10 below 2.9 V; the board may boot on VBUS with no cell support: a brown-out on load steps is likely; the charge path keeps the load minimal | T.10.122-D |
| E.100105-2 | ghost PLAYON pulse late (+178…+375 ms) | not a press (Claim 2: low by entry + ≈ 95 ms) | T.09.012-B |
| E.100105-3 | owner holds Power while plugging in | still high 400 ms after entry: full start | T.10.122-D |
| E.B60007-1 | power-on on battery with a short Power press already released at start-stage entry | key start, no 400 ms wait (no VBUS, so no ghost pulse: Power is the only cause) | T.10.122-D |
| E.B60007-2 | key start on battery; the cable is plugged in within 400 ms of entry | stays a key start (VBUS is read at entry only); the full player starts | T.10.122-D |
| E.100105-4 | D-pad Right held at plug-in | the loader enters loader mode before our image runs | none (loader behaviour) |
| E.100105-5 | a computer on the cable during the charge path | USB classification runs; no volume lent until the owner starts the player and chooses USB; the USB clock floor overrides the lowest point | T.10.111-D |
| E.100105-6 | plug, unplug, plug within seconds on the charge path | each edge restarts its windows; unplug → off delay; a re-plug before it fires cancels it | T.10.122-D |
| E.100105-7 | VBUS start after a crash (crash evidence present) | the crash rules apply to the later full start; the charge path never starts audio | T.B6.012-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.100105-1 | The minimal charge path itself | saves the full start's energy and heat at every plug-in; faster charging in a warm case | 0 · one branch on the cause (code size [U → T.B6.012-E]) · 0 · saves battery; risk: a missed Power press if the ghost rule is wrong | C4.05.01, D3.00.03 | WORKING (needs C-9 closed by T.10.122-D) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.100105-1 | a store commit | a full start's writes during the plug transient on a dead cell | record checks | the older copy | R.100105-1 (no mount), the VBUS rail rule (C9.01.02) |

## 8. Protection and security
A hostile host or kiosk (K4) can boot a switched-off player by supplying VBUS (it only powers it, F.100105-1); the charge path exposes no
storage until the owner starts the player and chooses USB, which shrinks what such a host reaches on a player that was off. Dead-cell brown-outs
(K0, E.100105-1): a minimal load is the only lever.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| VBUS-start behaviour over 10 insertions with the player off (a charger, then a computer) | T.10.122-D | charge path every time; no full start from a ghost PLAYON; a Power press > 400 ms starts the full player | any full start without a press | R.100105-1/-2; C-9 |
| Cause of the ghost PLAYON pulse | T.09.012-B and the pull-down test of C8.04.02 | a pull-down removes it → mechanism (a) | pulses remain → (b)/(c) | C-9 |
| Crash evidence with a VBUS start; the charge path's code size | T.B6.012-E | charge path, no audio; the crash rules only at the later full start; size reported | audio, or the crash rules applied on the charge path | E.100105-7, O.100105-1 |

## 10. Cross-links
- [B6.00.02 Reading the evidence and classifying the last reset](02-classification.md) — the end class the start cause builds on.
- [B6.00.06 Keys held at boot: what they choose, and why everything else means nothing](06-keys-held-at-boot.md) — Power held at entry and PLAYON at entry.
- C8.04.02 The PLAYON window after a VBUS edge: a short high that begins just after plugging is nobody's press — the running system's PLAYON mask after a VBUS change.
- C9.01.02 VBUS: power, not a host; thresholds, decay, bounce and the asymmetric debounce — VBUS sensing and debounce.
- C4.05.01 State machine — the charge state in the kernel.
- C4.05.03 Power-off is a request — why "off" with a cable means the charge path.
- D3.00.03 The charge screen: what namix shows and does while the player only charges — the firmware's screen and its timing values.
- C9.03.03 LUN ownership: KERNEL / SHARED-RO / HOST-RW, taking a volume back, one writer of capacity — no volume to a host until the owner chooses.
- [A3.11.03 PLAYON rising by itself after VBUS](../../board/11-power-key-and-latch/03-playon-after-vbus.md) — the ghost pulse (its home).
- [A3.11.01 Power key and the power latch](../../board/11-power-key-and-latch/01-latch-circuit.md) — the supply's enable OR.

## 11. Sources
### Public sources
RKNANOD-EVK-SCH22 ([S]); DS-RKNANOD-V1.8 ([V prelim] input thresholds); AP30-LOADER-STUDY; AP30-STOCK-FW (start sequence, charge screen);
AP30-RECOVERY-RECORDS (REC:T24, REC:M5, REC:M5b, currents); AP30-EMU-TIMELINE-2026-12; MUNIX@8e4d7b4 (services/power/plug.c,
services/power/include/munix/plug.h, products/ap30-player/main.c, soc/rknanod/system/system.c).
