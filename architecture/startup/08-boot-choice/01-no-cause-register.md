# B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted

> B6.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: how does the start stage learn why the last run ended?
Answer: it cannot read it: the RKNanoD has no reset-status register, no brown-out detector and no clock-fail detector. The cause is
**inferred** from evidence that survives: the breadcrumb in PMU-SRAM (written by the kernel's planned-reset, watchdog and fault paths, two
copies with a sequence number), the start-up's attempt pair, the state of force_jtag at entry (it is 1 only after a reset that reset the GRF: power-on class, since the watchdog, the global soft reset
and the reset request keep the GRF, measured),
the loader's boot marker, and VBUS and PLAYON at entry. A power loss shows as a breadcrumb with no valid copy. Several physical causes share
one class, so the classifier must accept "unknown" and give it the most conservative reaction. The reset used for planned and fault reboots is
chosen from the survival table, not by habit. Status: SETTLED (the absence is primary; survival partly measured).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120301-1 | No reset-cause register, no brown-out detector, no clock-fail detector, no SRAM parity or ECC, no temperature sensor in the CRU, PMU, GRF or SRAM chapters | [V TRM-RKNANOD-V1.0 ch3-5 (absence; text search finds parity only for the UART)] | TRM-RKNANOD-V1.0 |
| F.120301-2 | Reset sources: NPOR (glitch-filtered), the watchdog's reset (enters the reset tree at the CRU/IP stage, after the chip-reset stage), per-block soft resets, the global soft reset (CRU_GLB_SRST_FST_VALUE = 0xFDB9: all logic except GRF and GPIOs), SYSRESETREQ (core A's request) | [V TRM-RKNANOD-V1.0 ch3.4 fig 3-5] | TRM-RKNANOD-V1.0 |
| F.120301-3 | Survival: PMU-SRAM kept over the watchdog reset and SYSRESETREQ, lost at power loss and the 8 s hold; REG3 kept over SYSRESETREQ, cleared by power loss, watchdog unknown; REG0-2, the GRF (force_jtag included), pin functions and GPIO2's levels kept over the watchdog reset, the global soft reset and SYSRESETREQ (measured); the peripheral blocks kept over SYSRESETREQ, with core B and a DMAC1 channel running on (measured); the CRU kept over SYSRESETREQ (derived from a failed reboot, see A2.00.12); the watchdog reset and the global soft reset clear the peripheral blocks and hold core B, keeping the GRF's spare field and GPIO0's interrupt polarity (measured); GPIO0/1 levels and the CRU over the watchdog reset not measured | [M REC:M2, REC:M5b, REC:T40, REC:T39; D REC:M13a; U → T.02.010-W] | AP30-RECOVERY-RECORDS |
| F.120301-4 | The external ≈ 8 s Power reset is power-on-class (clears REG3) | [M AP30-RECOVERY-RECORDS 2026-11-18] | AP30-RECOVERY-RECORDS |
| F.120301-5 | A watchdog reset keeps GPIO2's levels (measured), so POWERHOLD stays high and a watchdog reset on battery is expected to reboot, not power off; had GPIO2 been reset, the rails would hold only ≈ 73 µs-0.33 ms, much less than ROM + loader time before the loader sets POWERHOLD again. The board-level result is still T.12.008-W | [M REC:T40; D rail hold-up; U → T.12.008-W (board)] | AP30-RECOVERY-RECORDS |
| F.120301-6 | The watchdog's pre-warning interrupt cannot run in a lockup, with interrupts masked, or in a bus stall; unpowered targets and gated APB blocks read 0 and drop stores (REC:T22, REC:T35, REC:RESET-1), but a powered core-B target with its bus clock gated may stall (REC:M3 run 2, untested since: C-71) | [D from AMBA3-AHB-LITE transfer extension; ARMV7M-ARM-DDI0403E B1.5.15] | AMBA3-AHB-LITE, ARMV7M-ARM-DDI0403E |
| F.B60001-1 | force_jtag (GRF_INTER_CON0 bit 0) resets to 1 and MUNIX clears it at every boot, so force_jtag = 1 at entry means the GRF was reset since the last MUNIX boot | [V TRM-RKNANOD-V1.0 ch4; V MUNIX@8e4d7b4 boards/ap30/base/board.c:39] | TRM-RKNANOD-V1.0 |
| F.B60001-2 | The loader writes REG3 (0x18DF FW1 marker, 0x18CF FW2 marker or 0x18EF repeat marker) before every slot try, so REG3's low half is never 0 at image entry, whatever the reset | [V AP30-LOADER-STUDY § slot choice] | AP30-LOADER-STUDY |
| F.B60001-3 | Today MUNIX's breadcrumb is one 16-byte copy {magic, boots, code, phase} with no CRC; the kernel reads and clears the code at entry and increments `boots` every boot | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:17-21, :89-97] | MUNIX@8e4d7b4 |
| F.B60001-4 | Today planned and fault reboots use SYSRESETREQ (AIRCR key + bit 2, priority grouping kept) | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:31; soc/rknanod/include/rknanod/pmu.h:86] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the evidence and what each piece proves [D from F.120301-2/3, F.B60001-1/2].**
| Evidence | Survives | Proves |
|---|---|---|
| breadcrumb: at least one copy valid (magic + CRC) | watchdog, SYSRESETREQ (measured); the global soft reset not measured (T.13.002-W) | "not a power loss since it was written", unless the cut was short enough for SRAM to keep its content (A1.02.05) |
| breadcrumb: no valid copy | — | power-on, 8 s hold, battery removal, or a path that never wrote it after a power-on |
| breadcrumb's intent + teardown-complete flag | same | a planned reset that finished its teardown |
| breadcrumb's watchdog pre-warning entry | same | watchdog, with a running core that took the interrupt |
| valid breadcrumb, RUNNING mark, no entry for this reset | same | a stuck program (interrupts masked ≥ P, a lockup, a stuck teardown, or the one untested stall case: a powered core-B target with its clock gated, C-71), or a short cut that kept SRAM (B6.00.02) |
| force_jtag = 1 at entry | — | the GRF was reset: power-on or the 8 s hold (the watchdog keeps the GRF, measured) |
| force_jtag = 0 at entry | — | the GRF was kept: SYSRESETREQ, the global soft reset or the watchdog (all measured) |
| REG3 = 0x18DF / 0x18CF / 0x18EF (FW1 / FW2 / repeat marker) | soft resets (written by the loader each boot) | which slot the loader booted and whether a FW2 try failed; **not** the reset kind (F.B60001-2) |
| VBUS, PLAYON at entry | — | "plugged in", "Power still held" |
So causes split into classes, not events; several physical causes map to one class (power-on, the 8 s hold and a long brown-out cut are
indistinguishable). "Unknown" is a valid result and maps to the most conservative reaction [D].

**Claim 2: force_jtag is the one signal that survives independently of PMU-SRAM.** A short cut or a cold cell can keep SRAM, so a valid
breadcrumb alone does not prove "no power loss" (A1.02.05). force_jtag = 1 at entry with a valid breadcrumb therefore means "the GRF reset
although SRAM kept its content": a short cut or brown-out (a watchdog reset keeps the GRF, F.120301-3). Classification uses both (B6.00.02) [D].
Breaks if: a firmware other than MUNIX ran in between and left force_jtag at 1 (stock clears it too, so only a non-clearing image breaks it).

**Claim 3: the reset used for planned and fault reboots should be chosen from the survival table.** SYSRESETREQ (today, F.B60001-4) keeps
the CRU, the DMAs (a DMAC1 channel measured, REC:T39), core B (measured) and I2S running, which forces two work-arounds: stop I2S and DMAC1 first, and park or hold core B. The global soft reset resets
every peripheral, the DMACs and core B (measured: the blocks cleared, core B held, the DMA off, REC:T39) while keeping GRF and GPIO (the GRF's spare field and GPIO0's interrupt polarity measured kept) (so POWERHOLD and the silencing pins hold) and, because PMU-SRAM cells have no
reset input, the breadcrumb [D from F.120301-2]. It costs about one store instead of the teardown. SYS_REG0-2, the GRF and GPIO2's levels are measured
to survive it (F.120301-3); whether SYS_REG3 and PMU-SRAM survive it is not measured, and the update trial depends on REG3 [U → T.13.002-W]. Until that test passes, SYSRESETREQ with the full teardown stays
(B3.02.11); after it, the global soft reset becomes the preferred planned and fault reboot, and the watchdog's own reset remains the
backstop for stalls and lockups (C10.04.01) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120301-1 | Classify reset causes from evidence (breadcrumb, attempt pair, force_jtag at entry, REG3, VBUS, PLAYON) and accept "unknown" | F.120301-1; Claim 1 | see B6.00.02 | false certainty drives the wrong recovery | SETTLED (forced by F.120301-1) |
| R.120301-2 | Every intentional reset and every fault or watchdog path writes its own breadcrumb entry first (the writer side is C10.08.01) | Claim 1 | see C10.08.01 | cause lost | WORKING |
| R.120301-3 | Never rely on PMU_SYS_REG alone for anything that must survive; REG3 is the loader's marker and says nothing about the reset kind | F.120301-3, F.B60001-2 | 0 | evidence lost; a predicate that is always false | SETTLED (forced by F.B60001-2) |
| R.120301-4 | "Unknown" maps to the conservative reaction: counted as unclean for the loop breaker and reported to the kernel as "not a clean start" (what a firmware does with that, e.g. wait for Play, is its own policy) | Claim 1 | 0 | unsafe automatic behaviour after an unexplained reset | WORKING |
| R.B60001-1 | Capture force_jtag (GRF_INTER_CON0) at entry before clearing it, and use it in the class | Claim 2 | 4 B in the record · ≈ 6 B · 1 read · 0 | short cuts counted as crashes | WORKING |
| R.B60001-2 | Planned and fault reboots move to the global soft reset only after T.13.002-W shows that SYS_REG3 and PMU-SRAM survive it; until then SYSRESETREQ with the full teardown | Claim 3 | 0 · −(teardown) · ≈ 1 store instead of ≈ 1 ms of teardown · 0 | REG3 or the breadcrumb lost by the reboot itself | PENDING T.13.002-W |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120301-1 | power-on with random PMU-SRAM that happens to look valid | magic + CRC-32 per copy: ≈ 2⁻⁶⁴ per copy for uniformly random content; stale content from a short cut is not random and is caught by the force_jtag signal and the generation (B6.00.02) | T.S1-05 |
| E.120301-2 | a partial power dip corrupts PMU-SRAM without a full reset | CRC fails on both copies → treated as power-on; if one copy survives, it is used | T.B6.001-W |
| E.120301-3 | watchdog reset on battery turns the player off | the next boot sees the power-on class: the hang is invisible to the breadcrumb (see B6.00.03's flash mark) | T.12.008-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120301-1 | A breadcrumb step mark = one store to PMU-SRAM before each risky access | names the hang class | 0 · ≈ 4 B per site · ≈ 2 cycles (+7-9 cycles crossing domains, measured at 48 MHz) · 0 | C10.08.01 | WORKING |
| O.B60001-1 | Global soft reset for planned and fault reboots (Claim 3) | the teardown and the core-B hold become one store; core B and every master reset by hardware | 0 · −(teardown code) · ≈ 1 ms saved per reboot · 0 | B3.02.11, C10.04.02 | PENDING T.13.002-W |

## 7. Corruption modes
See B6.00.02 (the breadcrumb as read) and C10.08.01 (as written).

## 8. Protection and security
PMU-SRAM is writable by any native code: a trusted-image bug can forge a breadcrumb (e.g. fake a clean reset). So no safety limit depends on
the class: the start limit on volume is applied at every start regardless (C7.09.02), and the class only chooses availability reactions (safe
mode, slot switch).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| What a watchdog reset keeps: answered for REG0-2 and the GRF incl. force_jtag (kept, REC:T40); left: REG3, the CRU, GPIO0/1 | T.02.010-W (= T.12.005-W; ) | CRU mark gone, REG3 kept | REG3 lost | C-21 (GPIO0/1 part); the REG3 row of Claim 1 |
| Watchdog reset on battery | T.12.008-W | reboots (GPIO2 kept, F.120301-5) | off | E.120301-3; B6.00.03's flash mark |
| Global soft reset keeps SYS_REG3 and PMU-SRAM | T.13.002-W | both kept | either lost | R.B60001-2 |
| A partial dip: one breadcrumb copy damaged | T.B6.001-W: bench supply dips of rising depth and length during a breadcrumb write (needs the bench supply, an open decision) | the older copy valid | both damaged or a garbage copy accepted | E.120301-2 |

## 10. Cross-links
- [B6.00.02 Reading the evidence and classifying the last reset](02-classification.md) — the class table built from this evidence.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — the writer side of the evidence.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — where the entry evidence is handed to the kernel.
- [A2.00.12 Reset survival matrix](../../chip/00-overview/12-reset-survival-matrix.md) — what each reset kind keeps.
- [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../../chip/05-pmu/04-sys-reg-boot-markers.md) — REG3's meaning.
- [A1.02.05 SRAM power-up state and data remanence](../../physics/02-memory-physics/05-sram-power-up-state-and-remanence.md) — why a short cut keeps SRAM.
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../04-first-set-up/11-planned-reboot-teardown.md) — what SYSRESETREQ needs before it.
- C10.04.01 Watchdog period design — the watchdog as the backstop.
- C7.09.02 Start limit mechanism: the start clamp and the crash flag — the limit that never depends on the class.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch3.4 fig 3-5, ch3-5, ch4); ARMV7M-ARM-DDI0403E (B1.5.15); AMBA3-AHB-LITE (AMBA 3 AHB-Lite specification, transfer
extension); AP30-RECOVERY-RECORDS (REC:M2, REC:M5b, REC:M13a, REC:T40, REC:T39); AP30-LOADER-STUDY; MUNIX@8e4d7b4 (soc/rknanod/system/system.c,
soc/rknanod/include/rknanod/pmu.h, boards/ap30/base/board.c).
