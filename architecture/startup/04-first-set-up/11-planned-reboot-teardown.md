# B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset

> B3.02.11 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what must happen before MUNIX causes a reset (a planned reboot, a loader-mode request, a fault or a refused hand-over), given
that the stock loader then runs ≈ 0.3-0.4 s with whatever state was left?
Answer: a fixed teardown, the reverse of the start-up, performed by DOOR-15 for planned reboots and loader requests and by the kernel's
minimal inline path for faults: (1) silence (amp off first, mute, DAC supply off, Bluetooth off); (2) park core B first (held, accelerator reset), so no
running core re-arms a master; (3) stop every bus master (I2S transfer, every DMAC1 channel, DMAC2, SFC, EBC held); (4) storage quiet (the write finished, CMD12 if
multi-block, busy wait ≤ T_wb; never CMD0); (5) USB soft-disconnect and the USB PHY's controls back to their power-on values (not the
TRM's: the ID pull-up stays on); (6) CRU to reset values (slow mode, dividers, all gates on, resets released except core B's), then after
a DSB and a short wait GRF response and remap bits off, read back; (7) SysTick off, NVIC disabled and un-pended, VTOR 0; for a loader
request the watchdog stopped by a pulse on its own soft reset (it keeps running over the reset request and cut the loader off after
≈ 1.9 s); (8) the end reason and a "teardown complete" flag, then the REG3 marker (closed set), DSB, and SYSRESETREQ alone with PRIGROUP
kept. POWERHOLD stays driven through the reset. Today's reboot path does steps 6-8 and holds core B's reset; at munix@8e4d7b4 it stopped
no DMA channel, no I2S, no DMAC2 or accelerator (since e578cf4 it stops core B and both DMA controllers: **MUNIX, fixed in main (e578cf4; M-215)**) and did not
stop the watchdog (**MUNIX, fixed in main (f475d31; M-205, M-209)**), and it waits for no storage (**MUNIX, not fixed**). Status: WORKING.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30211-1 | SYSRESETREQ resets neither the CRU nor the peripherals; the loader then runs ≈ 0.3-0.4 s with the old state, touching no pin but POWERHOLD and its UART pin | [D from REC:M13a; V AP30-LOADER-STUDY § main flow] | AP30-LOADER-STUDY |
| F.B30211-2 | Today's reboot: NVIC off, CRU to slow mode and reset values (all gates on, every soft reset released except core B's, which is asserted), GRF response and remap bits off (mask 0xF140), USB PHY controls to the TRM's reset values (UOC_CON2 = 0 clears the ID pull-up, which is 1 after a power-on, and the loader then stays invisible, REC:T40; **MUNIX, fixed in main (f475d31; M-205, M-209)**) (⚠ **Can make the player unusable until reset:** with this set, USB, loader USB mode included, stays dead until the 8 s Power hold cuts power), these GRF stores right after the clock switch with no barrier of their own, VTOR 0, marker, SYSRESETREQ; no DMAC1 channel disabled, no I2S stopped, DMAC2 and the accelerator not reset (their resets are released, so a running transfer continues), storage not waited for. Only `cal_core` (SOFTRST3 bit 2) is asserted, every other reset released, and no DMA channel or I2S is stopped before it (since e578cf4 the restart stops core B and both DMA controllers: **MUNIX, fixed in main (e578cf4; M-215)**; the storage wait: **MUNIX, not fixed**) | [V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/pmu.h:52-87] | MUNIX@8e4d7b4 |
| F.B30211-3 | Today's fault path switches the amp off, notes the cause and requests the reset directly; it does not touch core B (since e578cf4 it stops core B and both DMA controllers before the reset: **MUNIX, fixed in main (e578cf4; M-215)**) | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:24-32] | MUNIX@8e4d7b4 |
| F.B30211-4 | ARMv7-M: a single AIRCR write that sets both SYSRESETREQ and VECTRESET can be UNPREDICTABLE; the clean form is SYSRESETREQ alone (key 0x05FA, PRIGROUP kept); MUNIX writes that; stock writes VECTRESET + VECTCLRACTIVE + SYSRESETREQ | [V ARMV7M-ARM-DDI0403E B1.5.16, B3.2.6; V MUNIX@8e4d7b4 arch/armv7m/include/armv7m.h:121; V AP30-STOCK-FW] | ARMV7M-ARM-DDI0403E |
| F.B30211-5 | The loader's markers in PMU_SYS_REG3 low 16 bits: 0x18AF → loader USB mode; 0x18CF → FW2 first; 0 → normal; 0x18BF (MaskROM) must never be written; MUNIX writes only a closed set of values before a reset (R.B30211-4) | [V AP30-LOADER-STUDY § boot markers] | AP30-LOADER-STUDY |
| F.B30211-6 | A CMD0 to a card still programming may destroy its data; the loader sends CMD0 to the internal card at every boot | [S SD-PLS-3.01 § 4.3; V AP30-LOADER-STUDY § storage] | SD-PLS-3.01 |
| F.B30211-7 | noc_remap = 1 would carry across a reset and make the core fetch SP and PC from PMU-SRAM; it must be 0 before every reset | [V TRM-RKNANOD-V1.0 GRF_INTER_CON0; V ARMV7M-ARM-DDI0403E B1.5.5] | TRM-RKNANOD-V1.0 |
| F.B30211-10 | The loader's USB needs the USB PHY's GRF controls at their power-on values (USBPHY_CON0 0x8518, CON1 0xE007, CON2 0x02A7, CON3 0x0200, CON6 0x0005, UOC_CON1 0, UOC_CON2 0x0008; four differ from the TRM): so restored, USB answered after each of five restarts and the loader came up without buttons 3/3; a software loader entry also needs the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14). After the switch from 200 MHz to the crystal, the next three GRF stores were lost; a DSB and a short wait before them fixed it ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [M] | REC:T40 · REC:M13a |
| F.B30211-8 | Stock's reboot sets every GPIO2 line to input before the reset, leaving POWERHOLD to its pull (a pull-down) | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.B30211-9 | A DMAC1 channel and core B keep running across SYSRESETREQ (measured until the next start, 417 ms later) | [M REC:T39] | REC:T39; T.S1-02, T.S1-07 |

## 3. Derivation
**Claim 1: only the resetting code can protect the loader's window.** After SYSRESETREQ nothing of ours runs for ≈ 0.3-0.4 s (F.B30211-1);
a running I2S ring keeps clocking RAM the loader overwrites into the DAC, a card DMA writes into RAM the loader copies the first stage into,
the amp stays on, core B runs on (F.B30211-9). The start-up's entry hygiene comes too late for that window. So every reset MUNIX causes
is preceded by the teardown [D].

**Claim 2: the order is the start-up's in reverse, and each step has a reason.**
| # | Step | Reason |
|---|---|---|
| 1 | amp enable low, mute high, DAC supply low, Bluetooth power low + pads low | silence first (amp first, B3.02.04 Claim 5); no back-powering |
| 2 | core B held first (`cal_core`: today's reboot does this), accelerator and mailbox reset held | a running core B writes HIGHRAM and re-arms DMAC2 or a DMAC1 channel stopped before it (the model-checked order, B3.01.02 Claim 2) |
| 3 | I2S transfer off; every DMAC1 channel suspended, drained (bounded), disabled; DMAC2, SFC, EBC resets held | no master writes RAM or feeds the DAC during the loader |
| 4 | storage: finish the write in flight, CMD12 if multi-block, busy wait ≤ T_wb (B3.02.06); never CMD0 | the loader's CMD0 must find the card idle |
| 5 | USB soft-disconnect; PHY controls to their power-on values (F.B30211-10) | a host must not see a half-configured device; the loader's USB needs the ID pull-up on |
| 6 | CRU: slow mode, dividers, all gates on, all resets released except core B's; DSB + short wait; GRF: response bits off, remap 0; read back | the loader expects reset values; remap 1 would fetch from PMU-SRAM (F.B30211-7); GRF stores right after the switch were lost (F.B30211-10) |
| 7 | SysTick off; NVIC all disabled and un-pended; VTOR 0; for a loader request, a pulse on the watchdog's own soft reset (SOFTRST1 bit 15) | no stale exception at the loader's first instructions; a running watchdog keeps counting over the reset request and cuts the loader off (≈ 1.9 s measured, [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14) |
| 8 | end reason and `teardown_complete` in the breadcrumb; then the REG3 marker (0, 0x18CF or 0x18AF only); DSB; AIRCR = SYSRESETREQ alone, PRIGROUP kept ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | the classification reads "planned and complete"; a clean reset request (F.B30211-4) |
POWERHOLD stays driven high through the reset (unlike stock, F.B30211-8), so a reboot on battery does not depend on the pull-down being slow
[D from F.B30211-1..8].

**Claim 3: "teardown complete" is written last, so a stall during the teardown is not read as planned.** If the teardown stalls (a DMA
channel that never drains, a card that never leaves busy) and the watchdog resets, the breadcrumb shows an intent without the complete
flag; the classification then treats it as a watchdog class (paused after boot, counted), not as a completed planned reset (B6.00.02) [D].

**Claim 4: the fault path needs a storage wait too, bounded.** A fault reset that skips step 4 hands a programming card to the loader's
identification (F.B30211-6). The kernel's panic path therefore adds, after its crash record and silence, a bounded DAT0 poll (≤ T_wb, counted) before
the reset; it takes no door call and allocates nothing (C10.00.02) [D].

**Claim 5: DOOR-15 for planned reboots, the inline path for faults and refused hand-overs.** A planned reboot happens when the system is
healthy, so the door's CRC-checked sequence is the right performer. A fault or a refused hand-over (END_NO_DOOR) may be caused by the door
or by damage near it, so the kernel keeps a minimal inline path: steps 1, 3 (I2S and DMAC1 only), 2 (`cal_core` store), 4 (bounded poll), 8, in the panic path's own order (the sound masters right after silence, C10.00.02).
The start-up repeats the full safe state at the next entry [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30211-1 | Every planned reboot and loader request runs the teardown of Claim 2 through DOOR-15 | Claims 1-2 | ≈ 200 B inline today + ≈ 100 B for the added steps · ≈ 10 µs + ≤ T_wb | noise, DMA into the loader's RAM, a lost block | WORKING |
| R.B30211-2 | `teardown_complete` is written last, just before the marker and the reset request | Claim 3 | 1 store | a stalled teardown read as planned (auto-resume, not counted) | WORKING |
| R.B30211-3 | The fault path and END_NO_DOOR use the kernel's inline minimal path including a bounded storage poll and the `cal_core` store | Claims 4-5 | ≈ 60 B in the panic path · ≤ T_wb | a programming card reset by the loader; a live core B | WORKING |
| R.B30211-4 | Markers written before a reset form a closed set {0, 0x18CF, 0x18AF}; 0x18AF only with the owner present (B4.00.03); 0x18BF never ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | F.B30211-5 | 0 | an unattended loader mode; a MaskROM hang | SETTLED (markers forced by F.B30211-5; presence rule WORKING) |
| R.B30211-5 | AIRCR is written with SYSRESETREQ alone, key 0x05FA and PRIGROUP kept | F.B30211-4 | 0 | an UNPREDICTABLE reset | SETTLED (forced by F.B30211-4) |
| R.B30211-6 | POWERHOLD stays driven high through the reset; remap is cleared in step 6 after the DSB and wait, and read back | F.B30211-7/8, -10 | 0 | power loss on battery; a fetch from PMU-SRAM | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30211-1 | Planned reboot with the I2S ring running | stopped in step 2 | T.S1-02 |
| E.B30211-2 | HardFault while the SD NAND programs | the panic path's bounded poll, then the reset | T.B3.015-E |
| E.B30211-3 | The teardown stalls in step 2 or 4 | the watchdog resets; no complete flag → classified as a watchdog reset | T.B3.016-E |
| E.B30211-4 | Reboot to loader mode from the USB service (the vendor-reboot decision) | the same teardown; marker 0x18AF only after an on-screen confirmation (to be decided) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | T.B3.017-E |
| E.B30211-6 | Loader request after a USB session | the PHY's GRF controls at their power-on values (UOC_CON2 0x0008) before the reset, and the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14); the loader appears without buttons and stays ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | REC:T40; REC:M13a |
| E.B30211-5 | Reboot leaves the Bluetooth module powered | step 1 powers it off | T.B3.017-E |

## 6. Optimisations
None: the teardown runs only before a reset; its cost is ≈ 10 µs plus the storage wait.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30211-1 | the new image in RAM | DMA or core B left running through the loader | the start-up's blob CRCs | reboot / other slot | R.B30211-1/3 |
| C.B30211-2 | a card block | the loader's CMD0 during programming | store CRCs | store recovery | step 4 |

## 8. Protection and security
The reset path writes REG3 only from a closed set; 0x18AF needs the owner's presence (the vendor reboot command over USB is open decision's
question). A native bug that writes 0x18AF makes the next soft reset enter loader mode with no screen; the 8 s hold clears it.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Noise and DMA across SYSRESETREQ without teardown | T.S1-02 | noise for ≈ the loader time; DMA still running | silence, DMA stopped | urgency of R.B30211-1 |
| Core B across SYSRESETREQ | T.S1-07 | frozen | running | urgency of step 3 |
| Fault during programming (emulator) | T.B3.015-E | poll then reset; the block intact | CMD0 to a busy card | R.B30211-3 |
| Stalled teardown classified right (emulator) | T.B3.016-E | watchdog class, counted | "planned" | R.B30211-2 |
| Loader request with the full teardown (emulator) | T.B3.017-E | masters stopped, module off, marker last | any step missing | R.B30211-1 |

## 10. Cross-links
- [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../07-door-operations/15-reset-prepare.md) — the door operation that performs this teardown.
- [A2.00.11 Init and teardown orders the hardware forces](../../chip/00-overview/11-init-and-teardown-orders.md) — the hardware orders between blocks.
- C10.00.02 Silence first — the kernel's inline panic path.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — end reason and the complete flag.
- [B6.00.02 Reading the evidence and classifying the last reset](../08-boot-choice/02-classification.md) — how the next boot reads them.
- [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](06-storage.md) — T_wb.

## 11. Sources
### Public sources
ARMV7M-ARM-DDI0403E (B1.5.5, B1.5.16, B3.2.6); TRM-RKNANOD-V1.0 (GRF_INTER_CON0); SD-PLS-3.01 § 4.3 ([S]); AP30-LOADER-STUDY; AP30-STOCK-FW; AP30-RECOVERY-RECORDS (REC:T40; REC:T39; REC:M13a); MUNIX@8e4d7b4.
