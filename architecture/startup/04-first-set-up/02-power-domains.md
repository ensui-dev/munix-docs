# B3.02.02 First set-up of the power domains: PD_HIGH defined off, PD_LOGIC and PD_PMU untouched

> B3.02.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: who puts each power domain into a defined state before the kernel, and which domain switching is left for run time?
Answer: **PD_PMU** (PMU, GRF, GPIO2, PMU-SRAM) is never switched while the board is powered. **PD_LOGIC** is switched only by the chip's
sleep flow, which MUNIX does not use, so the start-up does not touch it. **PD_HIGH** (core B, the audio accelerator, HIGHRAM0/1, DMAC2,
the high matrix) resets to powered, and the ROM and the loader leave it powered; after a SYSRESETREQ core B and DMAC2 may even still be
running. The start-up therefore brings PD_HIGH to a **defined off state**: core B held, the PD_HIGH blocks held in reset, their clocks
gated, the domain off and its status polled (≈ 1.4 µs), and reports it in the record. Every later on/off is part of DOOR-4 (core-B start,
stop, hold) or DOOR-11, decided by the kernel's PD_HIGH policy. Today nobody defines PD_HIGH before the player starts core B (**MUNIX, partly fixed**). Status:
WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30202-1 | Domains: PD_PMU = PMU, GRF, GPIO2, PMU-SRAM, SYS_REG0-3; PD_LOGIC = core A, SYSRAM0/1, ROM, all other peripherals, CRU, GPIO0/1; PD_HIGH = core B, HIFIACC, HIGHRAM0/1, DMAC2, high matrix | [V TRM-RKNANOD-V1.0 table 5-1] | TRM-RKNANOD-V1.0 |
| F.B30202-2 | PMU_PWRDN_CON resets to 0 (PD_HIGH powered); found powered at image entry | [V TRM-RKNANOD-V1.0 ch5.4; M REC:M3] | TRM-RKNANOD-V1.0 |
| F.B30202-3 | PD_HIGH switches down in ≈ 1.4 µs and up in ≈ 5.0 µs (PMU_PWRDN_ST); HIGHRAM is lost after 10 ms off and kept over 1 ms gated | [M REC:M3] | AP30-RECOVERY-RECORDS |
| F.B30202-4 | There is no bus-idle handshake: the PMU clamps and stops clocks without waiting, so quiescence before a switch is a software invariant | [V TRM-RKNANOD-V1.0 fig 5-3, ch5.4 absence] | TRM-RKNANOD-V1.0 |
| F.B30202-5 | An earlier record: a core-A access into PD_HIGH with the domain on but hclk_cal_core gated never completed and the watchdog reset the player. *In conflict with F.B30202-14 (newer, repeated): see OPEN C-71* | [M REC:M3 run 2] | AP30-RECOVERY-RECORDS |
| F.B30202-14 | Accesses to core-B memory or the mailbox with PD_HIGH off do not hang, also with the clock off: reads return 0, stores are lost (7 of 7 runs); a store to an APB block whose pclk is gated is lost silently. These runs tested PD_HIGH **off** only: with PD_HIGH on and `hclk_cal_core` gated an access may still stall (REC:M3 run 2) | [M REC:T35 7/7 (PD_HIGH off only), REC:T22, REC:RESET-1] | AP30-RECOVERY-RECORDS |
| F.B30202-6 | PMU_PWRDN_CON has no write mask: it needs one writer | [V TRM-RKNANOD-V1.0 ch5.4] | TRM-RKNANOD-V1.0 |
| F.B30202-7 | Stock firmware powers PD_HIGH down at boot and up when core B starts, without polling the status | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.B30202-8 | Today's power-on and power-off code polls PMU_PWRDN_ST with a timeout; it is called only from the player's core-B start (off if powered, then on) | [V MUNIX@8e4d7b4 soc/rknanod/coreb/coreb.c:123-164, services/player/player.c:221-225] | MUNIX@8e4d7b4 |
| F.B30202-9 | SYSRESETREQ does not stop core B (it runs on, with a DMA copy, until the next start); PD_HIGH blocks keep running unless reset | [M REC:T39 (core B); D (other blocks)] | REC:T39; T.S1-07 |
| F.B30202-10 | Both MaskROM-entry paths release core B's reset with every clock on; with PD_HIGH powered, core B then runs whatever HIGHRAM holds | [V AP30-LOADER-STUDY § MaskROM hand-over] | AP30-LOADER-STUDY |
| F.B30202-11 | The chip's sleep flow cannot play audio and wakes through a PD_LOGIC reset (core A restarts from the ROM); its wait counters count the PMU clock, so "1 ms" holds only while PD_PMU runs from the 24 MHz crystal | [V TRM-RKNANOD-V1.0 ch5 PWRMODE_CON, SOFT_CON; D] | TRM-RKNANOD-V1.0 |
| F.B30202-12 | In the sleep flow the PLL can be powered down by hardware (PWRMODE_CON bit 7 pll_pd_en) or by software before entry; which is required is not settled | [V TRM-RKNANOD-V1.0 ch5 PMU_PWRMODE_CON, PMU_PLLLOCK_CNT; U] | TRM-RKNANOD-V1.0 |
| F.B30202-13 | Energy: PD_HIGH off versus clocks gated saves only ≈ 15-80 µA of leakage; gating PD_HIGH's clocks with core B idle saves ≈ 0.3-2 mW at 100 MHz | [D; U figures] | AP30-ENERGY-NOTES |

## 3. Derivation
**Claim 1: PD_HIGH's state at kernel entry is undefined today.** After a power-on it is powered with every clock on and core B held
(F.B30202-2); after a SYSRESETREQ it is whatever the previous run left, possibly core B running and DMAC2 active (F.B30202-9); after a
MaskROM path core B may even run stale code (F.B30202-10). Nothing between the reset and the player's core-B start changes it today (**MUNIX, partly fixed**). So the
kernel and every service before the player run beside an unknown second CPU and a live bus master [D].

**Claim 2: a defined off state is the cheapest defined state.** Off = `cal_core` asserted, DMAC2 / HIFIACC / mailbox / HIGHRAM resets
asserted while their clocks still run (a synchronous reset needs its clock), then the clocks gated, then PMU_PWRDN_CON bit for PD_HIGH set,
then PMU_PWRDN_ST polled (≈ 1.4 µs, F.B30202-3) with a bound. It stops a possibly live core B and DMAC2 (both bus masters, B3.02.05), and
the later power-on (DOOR-4) starts from a known point. It uses the same code as DOOR-4's stop, so no byte is added [D].

**Claim 3: the order must not be split across owners.** No handshake (F.B30202-4), one writer for PMU_PWRDN_CON (F.B30202-6), and a
wrong order either hangs the bus (the older record, F.B30202-5) or, per the newer records, silently reads zeros and drops stores
(F.B30202-14), which is worse to debug: so PD_HIGH on/off is one operation (inside DOOR-4), never a sequence assembled by several callers [D].

**Claim 3a: every step is proven by a non-zero read-back.** Because an unpowered or unclocked PD_HIGH reads 0 and drops stores without any
fault (F.B30202-14), "no fault" proves nothing. The off state is confirmed by PMU_PWRDN_ST showing the domain's *off* bit set (a 1, not
a 0) and by `cal_core` reading 1 in SOFTRST3; the later on state (DOOR-4) by the status bit clear *and* a known non-zero word read back
from HIGHRAM after it is written [D].

**Claim 4: PD_LOGIC and PD_PMU need nothing.** PD_PMU must stay on (it holds the record and POWERHOLD's GPIO2). PD_LOGIC's only switch is
the sleep flow, which cannot play and whose wake is a reset (F.B30202-11); its timing conditions (PMU clock source, PLL power-down by
hardware or software, F.B30202-12) are run-time design questions for the kernel's power states, not start-up work. The start-up writes no
PWRMODE_CON, SOFT_CON or PMU soft-reset register [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30202-1 | The start-up leaves PD_HIGH off, with core B held and every PD_HIGH master reset, and records it (`ram_zeroed` b30, `masters` b1/b5) | Claims 1-2 | 0 new code (DOOR-4's stop) · ≈ 3 µs · saves ≈ 15-80 µA until the player starts | an unknown core B / DMAC2 during kernel start | WORKING |
| R.B30202-2 | PD_HIGH on/off happens only inside DOOR-4 (and DOOR-11 for its RAM macros), in the order resets → clocks → domain; reverse for on | Claim 3 | 0 | bus hang, torn writes | WORKING |
| R.B30202-3 | The start-up never writes PWRMODE_CON, SOFT_CON or the PMU soft-reset register | Claim 4 | 0 | a chip frozen until the 8 s press | SETTLED (forced by F.B30202-11 and the PMU hazards, A2.05.05) |
| R.B30202-5 | The off state is confirmed by reading back non-zero evidence (PWRDN_ST off bit = 1, `cal_core` = 1); a power-on by the status bit and a non-zero word written and read back | Claim 3a | 3-4 APB reads | an unpowered domain taken as powered (silent zeros) | WORKING |
| R.B30202-4 | If PMU_PWRDN_ST never reports off within its bound, the start-up sets PD_HIGH_FAULT in the record and the kernel never touches PD_HIGH addresses | bounded waits | 1 flag · ~10 B | a bus hang on the first HIGHRAM access | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30202-1 | PWRDN_ST never reaches off | PD_HIGH_FAULT recorded; PD_HIGH addresses never touched; core B disabled for this boot | T.B3.002-E |
| E.B30202-2 | SYSRESETREQ with core B running and DMAC2 writing | `cal_core` and the DMAC2 reset asserted before any RAM is zeroed or loaded (B3.02.05) | T.S1-07 |
| E.B30202-3 | MaskROM path released core B on stale HIGHRAM, then a reset | held and powered off at the next start-up | T.S1-07 |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30202-1 | Keep PD_HIGH on with clocks gated between tracks; off only after ≈ 1 min idle | the dispatcher reload avoided | leakage ≈ 20-100 µW while kept | C4.02.08 | WORKING (kernel policy, not start-up) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30202-1 | SYSRAM written by core B or DMAC2 | left running across SYSRESETREQ | none | reboot | R.B30202-1 before any RAM use |

## 8. Protection and security
Decoder modules fed by hostile files run on core B (today); holding it at start ends any leftover core-B activity from a previous run, including activity a
hostile file may have caused.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does SYSRESETREQ stop core B? | T.S1-07 (core B counts in HIGHRAM1; the image reads twice at entry) | frozen | counting | urgency of R.B30202-1 |
| Which record holds with `hclk_cal_core` gated and PD_HIGH **on** (the case REC:T35, which had PD_HIGH off, did not test): hang (REC:M3 run 2) or silent zeros? | T.B3.020-D | either; no prior expectation (REC:T35 does not cover this case); both readings stay in the documents until this test | — (both outcomes decide) | C-71; whether a gated-clock access is a watchdog case |
| Stuck PWRDN_ST in the emulator | T.B3.002-E | PD_HIGH_FAULT recorded, no PD_HIGH access | hang | R.B30202-4 |

## 10. Cross-links
- [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../../chip/05-pmu/02-pd-high-switching.md) — the hardware order and timings.
- [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../../chip/05-pmu/05-pd-pmu-soft-resets.md) — why some PMU registers are never written.
- [B5.01.04 Core-B start, stop and hold (door operation 4)](../07-door-operations/04-coreb-start-stop-hold.md) — the operation that owns every later PD_HIGH switch.
- [B3.02.09 Core B at hand-over: held, PD_HIGH off, nothing loaded until the kernel asks DOOR-4](09-core-b-held.md) — core B's side of the same defined state.
- C4.02.08 PD_HIGH policy — when the kernel asks for PD_HIGH on or off.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (table 5-1, fig 5-3, ch5.4, PWRMODE_CON, SOFT_CON, PLLLOCK_CNT); AP30-RECOVERY-RECORDS (REC:M3; REC:T39); AP30-STOCK-FW;
MUNIX@8e4d7b4; AP30-ENERGY-NOTES.
