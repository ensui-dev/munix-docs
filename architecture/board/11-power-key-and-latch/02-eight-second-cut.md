# A3.11.02 The eight-second power cut

> A3.11.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the hardware long-press cut, when does it fire, what does it reset, and what must software do before it?
**Answer:** an external circuit (part unknown, outside the SoC) cuts power ~8 s after Power is pressed and repeats every ~10.5 s while Power stays held,
the same under the loader and the stock firmware; software cannot stop it. It is a power-on-class reset: PMU_SYS_REG3 and PMU-SRAM are cleared, so it is
most likely a real power removal. PLAYON reads high during the whole countdown, which makes the cut a warning software can see: no microSD write starts
after 2 s of hold, no write of any kind after 4 s, and the audio is silenced before the cut (C-8). A PLAYON high for 12 s with no cut means a broken input
(C-52). With D-pad Right held and USB in, the reboot lands in loader mode (recovery).
**Status:** WORKING (the cut's timing spread is open: T.03.013-W).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031102-1 | The long-press reset is external hardware; it fires ~8 s after Power is pressed (countdown-timed), repeats ~10.5 s apart (host kernel log) while Power stays held, the same with the loader or the stock firmware running | [M project recovery tests 2026-11-18 (tests 0.1, 0.4)] | `NOTES:loader-recovery` · `NOTES:hardware` |
| F.031102-2 | It clears PMU_SYS_REG3 (a power-on-class reset, like the related Echo Mini player's pinhole reset); Power alone triggers it from any screen | [M project recovery tests 2026-11-18; V loader behaviour, described in prose] | `NOTES:loader-recovery` |
| F.031102-3 | PMU-SRAM is lost on the 8 s cut and on a key power-off (kept across a watchdog reset and SYSRESETREQ) | [M REC:M2; M REC:M5b 2026-11-29 R1 (PREV 00, BOOT 1 after a power-off)] | `REC:M2` · `REC:M5b` |
| F.031102-4 | SRAM cells have no reset; they lose data only without supply, so PMU-SRAM loss points to a power removal | [D] | `NOTES:research` |
| F.031102-5 | Vendor specification: "Long Press the Power Button to Reset" | [V vendor specification page image] | `VENDOR:hidizs-ap30` |
| F.031102-6 | A relative chip's sheet: "When a long press happened on PLAYON, the power down sequence will be triggered at the 8 seconds of the pressing" (the RKNanoC's integrated PMU); the RKNanoD documents nothing of the kind, and the reference board has no external timer | [S rel: RKNanoC datasheet V1.7 § 7.3 p. 22; V EVK:rknanod Sch22 p. 8 (no timer)] | `NOTES:hardware` · `EVK:rknanod` |
| F.031102-7 | Stock: held at a repeat step after > 200 steps (~2.08 s) → software power-off | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.031102-8 | What drives NPOR (ball B2, "RESET", pad pull-down) on the AP30 is unknown | [V DS:RKNANOD-1.8 Table 2-2 p. 20; U] (T.03.017-C) | `DS:RKNANOD-1.8` |
| F.031102-9 | Longest internal-flash commit seen 95 ms; worst card busy allowed 3 s (the card driver's timeout); the DAC's power-down takes 87-95 ms at every rate from −40 dB, 107 ms from −20 dB (a first run's 272.5 ms at 176.4 kHz was the I2S clock at twice the rate, the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31; corrected 86.9 ms; its own page: A3.01.04) | [M REC:M12b 2026-12-27; S card timeout; M REC:T22 2027-01-01 page 8, second run 2027-01-01] | `REC:M12b` · `REC:T22` |
| F.031102-10 | An RC timer varies ± 10-30 % with part tolerances and temperature | [S component tolerances] | `NOTES:research` |
| F.031102-11 | With D-pad Right held through the cut and USB in → loader mode | [M project recovery tests 2026-11-17/18; V loader behaviour, described in prose] | `NOTES:loader-recovery` |
| F.031102-12 | MUNIX today: a Power hold of 2 s alone (no other key) starts the power-off once per press; it then writes the play position and settings, waits up to 3.2 s for a running write and drops POWERHOLD after 0.7 s of screen; there is no 4 s fence, no card-write block after 2 s and no 12 s rule (**MUNIX, not fixed**) | [V munix@8e4d7b4:services/power/pm.c:148-163, pm.h:74; products/ap30-player/main.c:918-939, 975-986] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 Write fence.** Cut at t_cut ≈ 8 s. If power-off begins at t_s and the slowest close-down is a card's 3 s worst busy + a settings commit (95 ms) + the
audio stop (≈ 95 ms: the DAC's power-down from −40 dB at every rate, 95.4 ms at 44.1 kHz), all writes end by t_s + 3 + 0.095 + 0.095 = t_s + 3.19 s;
safe iff t_s + 3.19 < 8 → **t_s < 4.81 s**; 2 s leaves 2.8 s spare [D from F.031102-9]. From −20 dB the stop is ≈ 107 ms: t_s + 3.20 s, t_s < 4.80 s.
The earlier bound used 273 ms for the stop (3 + 0.095 + 0.273 = 3.37 s, t_s < 4.63 s); that figure was a first run at 176.4 kHz with the I2S clock
at twice the rate (the divider error of munix@8e4d7b4, fixed in munix@f475d31), so the bound improves by 0.273 − 0.095 ≈ 0.18 s. A player that waits up to 400 ms for the DAC as margin
still has t_s < 8 − (3 + 0.095 + 0.4) ≈ 4.5 s, above the 4 s fence [D]. A write *started* at hold time t_h ends by t_h + 3 s; requiring t_h + 3 ≤ t_cut − 1 gives **no new write once Power is held ≥ 4 s**
for a nominal cut [D].
**3.2 The tolerance and the card.** If the cut can come at T_cut,min = 6 s (−25 %, F.031102-10), a 3 s card write must start before 6 − 1 − 3 = 2 s: **no
microSD write starts after the 2 s power-off decision**; internal-flash commits (95 ms) stay safe up to the 4 s fence even then (4.1 s < 6 s) [D]. A 5 s
fence derived from the internal chip's 95 ms alone (6 s − 95 ms − margin) is wrong for card writes. T.03.013-W measures the spread and may push both lower.
**3.3 The cut as a warning.** PLAYON is high for the whole countdown [M]; so software knows from t = 0 that a cut may come at ~8 s. Mute + amplifier off by the
4 s fence makes the cut silent [D]. If PLAYON is already high when the kernel starts, the hold's age is unknown (the external countdown may have restarted
at the previous cut), so the hold must count as ≥ 4 s: fence and mute active until the first release [D; rule: C8.04.03].
**3.4 Boot loop while held.** A held or jammed press produces: screen toggle, software power-off at 2 s, hardware cut at 8 s, reboot, cut again every 10.5 s:
a loop software cannot break; only "do not start a power-off for a press already held at boot" is in its power [D].
**3.5 A broken PLAYON.** A real press is cut by ~8 s (≤ 10 s with −/+25 % spread); 12 s of PLAYON high with no cut cannot be a real press on a working timer
[D]. If the fault is in the reading (net low), dropping POWERHOLD powers the board off; if the net is stuck high, EN stays up (EN = PLAYON ∨ POWERHOLD ∨ VBUS)
and the system must fall into the safe idle of A3.11.01 § 3.1 [D]. A reaction at 10 s could hit a real hold on a slow-cut unit [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031102-1 | Software power-off begins at ≤ 2 s of hold and no microSD write starts after that decision; no flash or card write starts once Power has been held ≥ 4 s (fence mechanism: C6.01.08 Write admission and fences) | § 3.1-3.2 | 4 B [E] · ~60 B [E] · one check per write admission · 0 | a write cut by the hardware | WORKING (C-8) |
| R.031102-2 | By the 4 s fence the audio is muted and the amplifier off, so the cut lands on a quiet, idle system (the DAC's power-down, ≈ 95 ms from −40 dB and ≈ 107 ms from −20 dB, fits with room for a 400 ms margin wait) | § 3.3 | 0 · ~20 B [E] · one silence sequence · 0 | a pop at the cut | WORKING |
| R.031102-3 | The system is safe against a cut at **any** moment (a hold past 8 s; a jammed press in a pocket) | F.031102-1 | 0 · 0 · 0 · 0 (the storage design carries it) | torn state | SETTLED (forced by F.031102-1) |
| R.031102-4 | No feature asks for a Power hold longer than ~5 s | F.031102-1, F.031102-10 | 0 · 0 · 0 · 0 | the feature triggers the cut | SETTLED (forced by F.031102-1) |
| R.031102-5 | A press already high at kernel entry does not start a power-off until released once, and counts as a hold of ≥ 4 s for the fence and the silence | § 3.3-3.4 | 1 B · ~16 B [E] · 0 · 0 | boot loops by software on top of the hardware loop; writes during an old hold | WORKING (C-51) |
| R.031102-6 | PLAYON high for **12 s** with no cut is treated as a broken input: power off by dropping POWERHOLD; if the board stays powered (the net is high), the safe idle of A3.11.01 § 3.1, re-evaluated on every edge (one rule, home: C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input) | § 3.5, F.031102-1 | 4 B · ~40 B [E] · one compare per input tick · 0 | a stuck PLAYON prevents power-off for ever, or a real slow-cut hold is called broken | WORKING (C-52) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031102-1 | Power held during a library index write, the index on the internal volume or on the microSD card | a card write that has not started by the 2 s decision does not start; an internal piece may start until 4 s; a running piece ends; an index on the card must be resumable from its last committed piece | T.03.013-W |
| E.031102-2 | Power held on USB vs battery | same timing expected (external part) | T.03.013-W |
| E.031102-3 | Cut during the loader's USB mode | the same cut; recovery continues after it | none |
| E.031102-4 | Very cold or hot player | the RC timing may move ± 10-30 % | T.03.013-W |
| E.031102-5 | Power held together with another key (no power-off) | the fence and silence still apply at 4 s | none |

## 6. Optimisations
None: the cut is hardware; the only lever is to finish early, which R.031102-1 already requires.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031102-1 | A write in flight | a hold past the fence while a long card busy runs | record CRCs at the next boot | the older copy | R.031102-1 |
| C.031102-2 | PMU-SRAM breadcrumbs | lost at every cut | a cold-boot signature at the next boot | none (by design) | crash records must not depend on them (A3.11.01 R.031101-3) |

## 8. Protection and security
The cut is the owner's last-resort control: it always works whatever the software does, and no app can capture it. A physical attacker can use it to cut power
at will (the design must be safe against that anyway) and, with Right + USB, to enter loader mode
(C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence). Nothing of the cut persists except what the cut
interrupts (C.031102-1). Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Spread of the 8 s cut, battery and USB, warm and cold | T.03.013-W | 8 s ± < 1 s, repeatable, both power sources | a spread > 2 s or a cut < 6 s: lower the fences | R.031102-1, R.031102-6, C-8, C-52 |
| What drives NPOR; where the 8 s part sits | T.03.017-C and T.03.035-C | an RC or supervisor; the 8 s part on the EN node | a direct link from the long-press part to NPOR (then a reset pulse, not a power cut) | F.031102-4, F.031102-8 |

## 10. Cross-links
- [A3.11.01 Power key and the power latch](01-latch-circuit.md) — the latch and the safe idle.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — the reset classes of the board.
- [A3.14.02 Hold-up time and the missing brown-out detector](../14-regulators-and-rails/02-hold-up-and-no-bod.md) — what happens as the rails fall.
- [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) — the DAC's power-down time used in § 3.1.
- [A3.05.03 TM3F04GUAI: power loss and resets during a write](../05-tm3f04guai-sd-nand/03-power-loss-during-write.md) — what a cut does to an internal write.
- [A3.10.03 Key ladder: D-pad Right as the loader key](../10-key-ladder/03-right-key-loader-role.md) — Right read after the cut.
- C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input — the one home of the held / stuck key rule.
- C10.01.04 The eight-second cut, as a fault — the cut as a fault.
- C4.05.02 The power-off sequence — the order of the close-down.
- C6.01.08 Write admission and fences — the fence mechanism.
- R1.01.08 C-8 The Power-hold write fence: 4 s, 4.8 s bound or 5 s — the fence times.
- R1.01.52 C-52 When a continuously high PLAYON proves the input broken (10 s or 12 s) — why 12 s.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `REC:M2` | device record M2 "the kernel core on the device" (public) |
| `REC:M5b` | device record M5b "input service, power-off and charge screen", run 2026-11-29 (public) |
| `REC:M12b` | device record M12b "settings store, the first flash writes", run 2026-12-27 (public) |
| `REC:T22` | device record T22 "emulator calibration probes", run 2027-01-01 (public page) |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private); their conclusions are re-derived in § 3 where used |
