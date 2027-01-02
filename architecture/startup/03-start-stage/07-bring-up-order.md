# B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step

> B3.01.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: the hardware orders between blocks (entry, bring-up, teardown, power-off, reboot, panic) are facts of the chip; who performs each
step under the layer boundary?
Answer: every **entry** step (E0-E7) and every **once-only bring-up** step (clocks, watchdog, time base, pins, exceptions, boot storage,
I2C recovery, the panel's reset edge) belongs to the **start-up**, performed through the door's operations where a run-time twin exists.
Every **on-first-use** bring-up (audio, core B, USB, Bluetooth, the panel's full init) is **decided by the kernel** and **performed by a
door operation**. **Teardown** of a subsystem is the kernel's decision with the door's register steps; **power-off** and **planned reboot**
end in DOOR-15 (or the POWERHOLD drop, a kernel operation); the **panic path** is the kernel's, inline, with no door call. The hardware
orders themselves live in A2.00.11; this page adds the owner column, the once-only marks, and the steps that had no owner. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30107-1 | The entry state can be anything: power-on resets everything; SYSRESETREQ keeps the peripheral blocks (GPIO0's interrupt polarity included) as they were and core B and a DMAC1 channel running (measured, REC:T39), and is believed to keep the CRU; the global soft reset keeps GRF and GPIO; the GRF, GPIO2's levels and PMU_SYS_REG0-2 are measured kept across the reset request, the global soft reset and the watchdog; whether the watchdog reset resets the CRU and GPIO0/1 is open | [M REC:T39; D from the failed-reboot record REC:M13a and stock's pre-reboot restore of clocks and soft resets (not of the USB PHY: a stock defect, V AP30-STOCK-FW + M device V1.8.3, 3 of 3); V TRM-RKNANOD-V1.0 § 3.4; M REC:T40; open (C-21, GPIO0/1 part)] | A2.00.12 |
| F.B30107-2 | Observations labelled "across SYSRESETREQ" may be core-local resets: an AIRCR write that also sets VECTRESET might clear SYSRESETREQ in the same cycle, and stock and the loader write VECTRESET + SYSRESETREQ | [V CM3-TRM-r2p0-DDI0337 ch6 resets note on VECTRESET; V AP30-STOCK-FW] | CM3-TRM-r2p0-DDI0337 |
| F.B30107-3 | PLL lock bound = 1500 × REFDIV / 24 MHz (62.5 µs at REFDIV 1, 375 µs at REFDIV 6); the TRM's 138 µs is the chip-reset wait, not the lock | [V prelim DS-RKNANOD-V1.8 table 3-5 note 2; V TRM-RKNANOD-V1.0 § 3.8; M REC:M4D] | DS-RKNANOD-V1.8 |
| F.B30107-4 | GPIO1_4 low is the measured silencer of the wired output; GPIO2_1 high with GPIO1_4 high silences the headphones only; on the Bluetooth path GPIO1_4 low is no mute | [M REC:M7b, REC:T36, REC:T37B 2027-01-01] | AP30-RECOVERY-RECORDS |
| F.B30107-5 | Today the kernel's entry does the pin start-up, the time base and the PLL again; the player's base task re-initialises DMAC1 and identifies the internal card again; the player starts core B, the ACODEC PLL and the DAC; nothing writes a power-off intent (**MUNIX, not fixed**) | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:73-114, products/ap30-player/main.c:1133-1148, services/player/player.c] | MUNIX@8e4d7b4 |

## 3. Derivation
### 3.1 Entry, after any reset (the start-up's first ≈ 100 instructions)
| Step | Action (hardware order: A2.00.11) | Owner | Once only? |
| --- | --- | --- | --- |
| E0 | interrupts masked; every NVIC line disabled and un-pended | start-up (B3.02.07) | yes |
| E1 | keep POWERHOLD (DR then DDR) | start-up (B3.02.04) | yes |
| E2 | silence: amp enable low first, then mute high, DAC supply low, Bluetooth power low + pads low | start-up (B3.02.04, B3.02.10) | yes (twin: reset teardown) |
| E3 | capture entry evidence (REG3, GRF_INTER_CON0, PMU_PWRDN_ST, PMU_INT_ST, TIMER1, the breadcrumb) before anything overwrites it: E1 and E2 touch none of these registers, and GRF_INTER_CON0 is read before E5 clears force_jtag | start-up (B3.01.02, B4.00.01) | yes |
| E4 | stop bus masters, core first: **core B held, accelerator reset**; then I2S off; DMAC1 channels drained and disabled, DMAC1 pulsed; DMAC2, SFC, EBC held; USB core held, PHY suspended (the model-checked order: a core still running re-arms a master, B3.01.02 Claim 2) | start-up (B3.02.05, B3.02.09) | yes |
| E5 | force_jtag = 0; remap checked 0; debug units cleared (DWT, FPB with its key) | start-up (B3.02.04, B3.02.07) | yes |
| E6 | storage quiet: busy at entry → wait ≤ T_wb, CMD12 + CMD13; never CMD0 to a programming card | start-up (B3.02.06) | yes |
| E7 | watchdog armed with the start-up period | start-up (B3.02.08) | yes |

### 3.2 Bring-up
| Step | Action | Owner (who decides / who performs) | Once only? |
| --- | --- | --- | --- |
| I1 | CRU gate/reset table: needed clocks on → needed resets released → unused resets asserted → unused clocks off | start-up / builder table | yes (later per driver via the kernel) |
| I2 | response cycles for the target, then PLL and dividers (lock bound 1500 × REFDIV / 24 MHz) | start-up / DOOR-1 | first time once; later: clock handler / DOOR-1, 2 |
| I3 | watchdog: TORR, CR, kick, counter decreasing check | start-up (armed) / kernel (run-time period, kicks) / DOOR-1 (re-arm) | arm once |
| I4 | time base: TIMER1 free-running on the 24 MHz select | start-up | yes, never restarted |
| I5 | pin table | start-up | yes (function changes later: DOOR-10) |
| I6 | exceptions: VTOR (start-up), then PRIGROUP, CCR, SHCSR, the kernel's watches, priorities, enables | start-up (VTOR) / kernel (the rest) | VTOR once |
| I7 | storage: internal host and card live in TRAN; microSD on card detect | start-up (internal) / kernel card slot (microSD) / DOOR-5 | internal once |
| I8 | I2C bus recovery on I2C0 and I2C1 | start-up once / DOOR-9 later | first time once |
| I9 | display: VOP timing, panel reset edge (t₀), panel init, first frame, then backlight | start-up: reset edge + t₀ / display service: DOOR-7, DOOR-8, frames / firmware: the boot picture (D4.00.02) / light service: backlight | reset edge once |
| I10 | input: SAR-ADC (≈ 10 ms reference settle), wheel GPIOs, key scan | kernel input service decides; the converter's gates, reset, clock and power bit through DOOR-17 (B5.01.18), by the start-up when it needs a sample and by the kernel again to restart a silent converter; conversions stay with the kernel's ADC driver | first time once, restart on demand |
| I11 | audio on first use: DAC supply → I2C with volume at minimum → ACODEC PLL → I2S1 → DMA with a zeroed ring → un-mute → amp last | kernel audio (decides, the volume limit) / DOOR-13, DOOR-3, DOOR-8 (perform) | no (per stream) |
| I12 | core B on first use: PD_HIGH on → clocks incl. hclk_cal_core → infra resets → mailbox → image → release → READY | kernel (decides; waits READY) / DOOR-4 (performs) | no |
| I13 | USB on VBUS: PHY resume, core init, soft-connect | kernel USB session / DOOR-6 | no (per session) |
| I14 | Bluetooth on request: pads low until power, UART after power, UART output still being sent at entry (the loader's UART tail) drained | kernel link state / DOOR-14, DOOR-10 | no |

### 3.3 Teardown, power-off, planned reboot, panic
| Sequence | Steps (hardware order: A2.00.11) | Owner |
|---|---|---|
| Teardown of a subsystem | stop the source of work → stop its DMA → enable bits off → reset → gate → pins safe → external power off (audio: mute → amp off → TDE 0 → DMA abort → XFER 0 → CLR → DAC power-down → PLL down) | kernel decides and stops its own operations (DMA, amp/mute levels); the door performs reset, gates, supply and PLL steps |
| Soft power-off | **step 0: intent POWER_OFF written**; UI final frame, backlight off; audio teardown (amp before the DAC); storage flushed, last write finished, hosts stopped; Bluetooth off, USB soft-disconnect; core B parked, PD_HIGH off; time record; panel sleep and reset low; POWERHOLD low | kernel (decides; POWERHOLD drop is a kernel operation) with door steps; irreversible after "panel sleep" and after "storage quiesced" |
| Planned reboot, loader request | the power-off steps without the POWERHOLD drop; then the CRU and the USB PHY's power-on values restored, NVIC, VTOR, for a loader request the watchdog stopped by its own soft reset ([A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14), complete flag, marker, SYSRESETREQ alone ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | DOOR-15 (B3.02.11) |
| Panic (fault, watchdog pre-warning) | silence by direct stores; I2S and DMAC1 stopped; `cal_core` asserted; crash record; a bounded storage poll (≤ T_wb); PD_HIGH addresses only with the "on" flag; reset | kernel, inline, no door call (C10.00.02) |

**Claim 1: once-only work is start-up work; anything that recurs has a door twin, and the start-up uses that twin.** E0-E7 and I1-I9's first
halves run once per boot before the kernel, so under the layer boundary they are the start-up's. Where the same register sequence recurs
at run time (clock, pins, storage host, I2C recovery, panel sequence) the start-up calls the door operation, so one copy of the code serves
both (B5.00.01 R.B50001-2) [D].

**Claim 2: on-first-use bring-up is a kernel decision, not start-up work.** Audio, core B, USB and Bluetooth start seconds to hours after
boot, when a program states a need or an event arrives (VBUS, a Play press). Starting them in the start-up would spend power and put live
masters beside the kernel's start; so they are kernel decisions performed by door operations [D].

**Claim 3: the power-off path needs an intent first and named irreversible steps.** Without an intent written at step 0, a fault or watchdog
reset during power-off has no class; a Power press during power-off must continue unless no irreversible step ran yet. The irreversible
steps are "panel sleep" (the picture is gone) and "storage quiesced" (hosts stopped); before them a Power press or VBUS cancels the
power-off, after them it completes and the next boot starts afresh [D].

**Claim 4: the panic path waits for storage, bounded.** A write in flight cannot be left to the next boot, because the next boot's
ROM and loader send CMD0 to the internal card before any of our code runs (B3.02.06 Claim 1). So the panic path adds a bounded DAT0 poll after its
crash record (B3.02.11 Claim 4) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30107-1 | Every entry step E0-E7 and every once-only bring-up step runs in the start-up, before the kernel | Claim 1 | ≈ 1.5 KB of run-once code leaves the kernel | start-up work in the kernel; 31 ms of late silence | WORKING |
| R.B30107-2 | Where a step recurs at run time, the start-up performs it by calling the door operation the kernel later calls | Claim 1 | 0 | two copies, two behaviours | WORKING |
| R.B30107-3 | On-first-use bring-up (I11-I14, the panel's full init) is a kernel decision performed by door operations, never done by the start-up | Claim 2 | 0 | power spent, live masters at the kernel's start | WORKING |
| R.B30107-4 | The soft power-off writes intent POWER_OFF first; a Power press or VBUS cancels it only before "panel sleep" and "storage quiesced" | Claim 3 | 1 store · ≈ 20 B | an unclassified reset during power-off; a half power-off | WORKING |
| R.B30107-5 | The panic path includes a bounded storage poll and the `cal_core` store; it never calls the door | Claim 4 | ≈ 60 B · ≤ T_wb | a programming card reset by the loader at the next boot; a live core B | WORKING |
| R.B30107-6 | Every wait in these sequences has a bound (PLL lock, PD_HIGH switch, MSHC start bit and busy, I2S CLR, DMAC suspend) | A2.00.11 | 0 | a hang in start-up or teardown | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30107-1 | Entry after SYSRESETREQ with DMAC1 still writing | E4 before any RAM work | T.S1-02 |
| E.B30107-2 | Entry with a card mid-programming | E6: wait, CMD12 + CMD13, no CMD0 | T.B3.010-E |
| E.B30107-3 | Power pressed during power-off before "panel sleep" | power-off cancelled; back to the running state | T.B3.018-E |
| E.B30107-4 | A watchdog reset during power-off after step 0 | classified as a power-off interrupted (intent without completion) | T.B3.018-E |
| E.B30107-5 | Reset canary: did a "SYSRESETREQ" really reset the system, or only the core? | write a CRU/GRF canary bit, reset with AIRCR = SYSRESETREQ alone, read it at entry | T.B3.019-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30107-1 | Independent bring-up steps (boot storage, the panel's reset pulse, the record's door CRC) overlapped | shorter reset → lit menu | an ordering proof per step | B3.01.05 | WORKING |
| O.B30107-2 | Audio and core B brought up on first use, not at boot | boot time and power when not playing | first-play latency (core B ≈ 5 µs power + load + 36 µs READY) | C3.06.12 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30107-1 | fresh RAM of the new image | a DMA channel or core B left running | the start-up's blob CRCs (partial) | reboot | E4 |
| C.B30107-2 | card contents | CMD0 to a programming card | the next mount finds damage | file-system recovery | E6; the panic path's poll |
| C.B30107-3 | SRAM reads | a clock raised before its response bit | none | none | I2 |

## 8. Protection and security
E5 closes the debug window left open by force_jtag at every reset; E1 treats every surviving record as input written by an unknown party
(validate magic, CRC, bounds; never execute from it). The reboot path writes REG3 only from a closed set.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Answered 2027-01-02 (REC:T39): does a DMAC1 channel keep running across SYSRESETREQ? Yes | T.S1-02 | yes (the result) | no | E4's urgency (kept either way) |
| Is SYSRESETREQ a system reset here? (canary) | T.B3.019-W | the canary bit survives (CRU/GRF not reset) and the core restarted | the canary cleared | the survival marks of F.B30107-1 |
| Power-off interrupted and cancelled (emulator) | T.B3.018-E | R.B30107-4 holds | half power-off | R.B30107-4 |
| The watchdog's effect on GPIO0/1 and the CRU (GRF and GPIO2: kept, REC:T40) | T.S1-03 | reset | kept | C-21 (GPIO0/1 part) |

## 10. Cross-links
- [A2.00.11 Init and teardown orders the hardware forces](../../chip/00-overview/11-init-and-teardown-orders.md) — the hardware orders this page assigns owners to.
- [A2.00.12 Reset survival matrix](../../chip/00-overview/12-reset-survival-matrix.md) — what survives which reset.
- [B0.00.04 Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation](../00-front/04-who-sets-up-what.md) — the same split per resource.
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../04-first-set-up/11-planned-reboot-teardown.md) — the reboot sequence in full.
- C10.00.02 Silence first — the panic path.
- C4.05.01 State machine — the power-off sequence as a kernel state machine.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (§ 3.4, § 3.8); DS-RKNANOD-V1.8 table 3-5 [V prelim]; CM3-TRM-r2p0-DDI0337 ch6; AP30-STOCK-FW; AP30-RECOVERY-RECORDS
(REC:M4D, REC:M7b, REC:M13a, REC:T36, REC:T37B, REC:T40, REC:T39); MUNIX@8e4d7b4.
