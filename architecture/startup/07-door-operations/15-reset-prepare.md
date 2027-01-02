# B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)

> B5.01.15 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary

Question: what must happen between the kernel's decision to reboot (an update trial, a slot switch, a user restart, a request for the
loader's USB mode) and the reset itself, given that a reset request restarts only core A and leaves the clock unit, the GRF, every
peripheral and every DMA engine running?
Answer: door operation 15, `reset_prepare(marker)`, does not return on success. With interrupts off it applies the board's safe levels
(amplifier off, mute high, DAC supply off, Bluetooth off with pads low, backlight off; POWERHOLD stays driven high), stops every bus master
(I2S transfer off, every DMAC1 channel cleared by a controller reset pulse, core B stopped and PD_HIGH off through op 4, SFC and EBC held;
for a loader request the watchdog reset by a pulse on its own soft reset, so no armed count crosses into the ROM and the loader), returns
the clock tree to its reset values and the GRF fields MUNIX changed to their power-on values (slow mode and the ACODEC PLL select, MODE_CON
bits 0 and 5, core ÷1, APB ÷2; then, after a DSB and a short wait, because GRF stores right after the switch to the crystal were lost:
response and remap bits clear, the USB PHY under its own control with the values read after a power-on, the ID pull-up on; every gate on,
every soft reset released except core B's), reads back the registers it must be sure of, sets VTOR to 0, writes the loader marker, and
requests the reset with SYSRESETREQ **alone** (key, PRIGROUP kept). It is for planned reboots and loader requests only: the fault path
stays inline in the kernel, because a fault is exactly when the door may be damaged. Finishing storage writes and stopping USB come before
the call and are the kernel's. Resident, per-operation CRC. Status: WORKING.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50115-1 | SYSRESETREQ restarts core A; the GRF, GPIO, the peripheral blocks and the DMA controllers are not reset by it, and core B and a DMAC1 channel run on, 417 ms until the next start (measured: one register in each of twelve blocks kept, REC:T39; the GRF, pin functions, GPIO2's levels and PMU_SYS_REG0-2, REC:T40); the CRU's own registers are taken as not reset [D from REC:M13a] | [V] [M] [D] | CM3-TRM-r2p0-DDI0337 ch8 AIRCR pp. 8-24/8-25; REC:M13a; REC:T40; REC:T39 |
| F.B50115-2 | AIRCR: write VECTKEY 0x05FA with SYSRESETREQ (bit 2); asserting VECTRESET at the same time may clear SYSRESETREQ; PRIGROUP is in the same register | [V] | CM3-TRM-r2p0-DDI0337 pp. 8-24/8-25; ARMV7M-ARM-DDI0403E B3.2.6 |
| F.B50115-3 | Loader markers in PMU_SYS_REG3 (the low 16 bits, which the loader reads masked; the register is plain 32-bit data with no write mask, bits 31:0 RW, so the 0xFFFF that the loader and the stock firmware write in the upper half is data, not a write-enable, A2.05.04 F.020504-11): 0x18AF = loader USB mode requested, 0x18DF = FW1, 0x18CF = FW2; 0x18EF = one extra loader-mode boot (written by the loader) | [V; V TRM-RKNANOD-V1.0 ch5 PMU_SYS_REG3] | AP30-LOADER-STUDY; TRM-RKNANOD-V1.0 |
| F.B50115-4 | After a USB session stopped with the PHY suspended under GRF control, a 0x18AF reboot left the loader invisible on USB (REC:M13a R1). Restoring the TRM's reset values (UOC_CON1/2 = 0, USBPHY_CON6 bit 2) did not fix it (R2): UOC_CON2 = 0 clears `utmi_idpullup`, which is 1 after a power-on, and the controller then takes itself for the host, the loader's too, until a power cut. Restoring the **power-on values** (USBPHY_CON0 0x8518, CON1 0xE007, CON2 0x02A7, CON3 0x0200, CON6 0x0005, UOC_CON1 0, UOC_CON2 0x0008; four differ from the TRM) did: USB answered after each of five restarts and the loader came up without buttons 3/3; a software loader entry also needs the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [M] | REC:M13a; REC:T40 |
| F.B50115-5 | Both boot-ROM MaskROM paths release core B's reset with every clock on; the stock reboot sets all GPIO ports to input before its exits, which on its MaskROM path leaves POWERHOLD to its pull (power lost on battery) | [V] | AP30-LOADER-STUDY, AP30-STOCK-FW |
| F.B50115-6 | After a reset nobody prepared, the loader runs ≈ 0.4 s with the pins as the old image left them (the amplifier may stay on) | [V] [D] | AP30-LOADER-STUDY; § 3 Claim 1 |
| F.B50115-7 | Today `rk_reboot` (`soc/rknanod/include/rknanod/pmu.h`): interrupts off, SysTick off, NVIC disabled and un-pended; slow mode, core ÷1, APB ÷2; GRF_INTER_CON0 bits 6, 8, 12-15 cleared; USB PHY GRF to the TRM's reset values (UOC_CON1/2 = 0, USBPHY_CON6 = bit 2: clears the ID pull-up, F.B50115-4; **MUNIX, fixed in main (f475d31; M-205, M-209)**) (⚠ **Can make the player unusable until reset:** with this set, USB, loader USB mode included, stays dead until the 8 s Power hold cuts power); the GRF stores follow the slow-mode switch, a DSB, a short spin and two CRU stores, with no barrier of their own (F.B50115-14); all gates on; all soft resets released except core B's; ≈ 0.2 ms spin; VTOR 0; marker; `cpu_system_reset` (SYSRESETREQ alone, PRIGROUP kept) | [V] | MUNIX@8e4d7b4 |
| F.B50115-8 | Today `rk_reboot` asserts only core B's reset (SOFTRST3 bit 2) and releases every other soft reset (DMAC2 included); it stops no DMAC1 channel, does not pulse the DMAC1 reset, does not stop I2S, does not power PD_HIGH off, does not reset the watchdog and reads nothing back; the caller is expected to stop what it started; the fault path does not touch core B. Since e578cf4 `rk_reboot` and the fault path stop core B and both DMA controllers (**MUNIX, fixed in main (e578cf4; M-215)**), and since f475d31 a loader request stops the watchdog (**MUNIX, fixed in main (f475d31; M-205, M-209)**); the amplifier, storage and Bluetooth are still the caller's (**MUNIX, not fixed**) | [V] | MUNIX@8e4d7b4 |
| F.B50115-13 | Today's slow-mode store in `rk_reboot` is RK_MASKED(0x3F01, 0): it clears MODE_CON bit 0 and leaves bit 5 (the ACODEC PLL select) alone, although the code comment at munix@8e4d7b4 says the audio clock returns to the crystal too; the comment is corrected in a later version (by f475d31) (machine code unchanged) | [V] | MUNIX@8e4d7b4 |
| F.B50115-14 | After the switch from 200 MHz to the crystal, the next three GRF stores were lost; a DSB and a short wait before them fixed it; stores are lost only at 0 µs after a change of the APB divider, in the GRF, CRU, GPIO, TIMER and I2C, with a DSB too; none from 1 µs on and none upward; MUNIX waits 2 µs after each step ([A2.04.06 Frequency-change procedure](../../chip/04-cru/06-frequency-change-procedure.md) F.020406-13, -14); PMU and GPIO2 stores still open (T.A2.910-W) | [M] | REC:T40; REC:T39; REC:T45 |
| F.B50115-9 | The DMAC1 reset pulse clears channels, descriptors and enables; a held DMAC2 reset clears its channels | [V] [D] | TRM-RKNANOD-V1.0 ch8 |
| F.B50115-10 | A DMAC1 channel keeps running across SYSRESETREQ (its copy ran on until the next start); MUNIX's own restart stops it and core B first (core B held, the channel off, 396 ms; the copy that was cut off most likely left one wrong word at its destination) (REC:T39). The watchdog stays armed across it: a loader entered by software was cut off after ≈ 1.9 s (2 of 2 runs); with a pulse on the watchdog's own soft reset just before the request (Claim 2 step 3) the loader stayed 62 s (one run); home [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14 | [M REC:T39] (DMAC1) / [M REC:M13a 2027-01-01, one unit] (watchdog) | REC:T39; REC:M13a |
| F.B50115-11 | The watchdog is a pclk peripheral with its own soft reset (SOFTRST1 bit 15); neither the ROM nor the loader touches it; once enabled only a reset stops it | [V] | TRM-RKNANOD-V1.0 ch20, ch3.7; AP30-LOADER-STUDY |
| F.B50115-12 | A store to PD_HIGH while it is off is lost silently and a read returns 0; a store to an APB block with its pclk gated is lost; with PD_HIGH on and the core-B bus clock gated an older run saw a stall, a case the later runs did not test (C-71): op 15 therefore never touches core-B memory or the mailbox after gating `hclk_cal_core` | [M] | REC:T35; REC:T22; REC:M3 |

## 3. Derivation
**Claim 1: the reset request does not stop anything but core A, so the teardown must.** From F.B50115-1, whatever runs at the request
keeps running through the ROM and the loader (417 ms from the reset request to the next start, core B and a DMAC1 channel measured running, REC:T39): an I2S ring keeps clocking RAM into the DAC, a card DMA keeps writing RAM the
loader is about to load into, core B keeps decoding. The only code that can stop them is the code that causes the reset [D].

**Claim 2: order.** (1) Safe levels first (silence, then the Bluetooth module off with its pads low, backlight off), because they matter
even if a later step fails. (2) Masters: I2S transfer and DMA requests off; DMAC1 reset pulse (clears every channel without knowing their
configuration); op 4 `stop(OFF)` (core B first, then its masters, PD_HIGH off, so nothing, the ROM's MaskROM release of core B included, can start core B on stale HIGHRAM); SFC
and EBC held. (3) For a loader request, a watchdog reset pulse, so an armed count (it survives the request: F.B50115-10, measured) cannot bite inside the loader's USB mode, where nothing kicks it.
(4) Clock tree to reset values and GRF to power-on values where MUNIX changed them: slow mode before the dividers; then a
DSB and a short wait, since GRF stores right after the switch were lost (F.B50115-14); response and remap bits cleared after the clock is at 24 MHz; MODE_CON bit 5 (the ACODEC PLL select, DOOR-3's field) back to 0 in the same masked store as
slow mode, because op 15 writes last and restores every field the ownership table marks +15; PHY
under its own control at its power-on values, `UOC_CON2` = 0x0008 with the ID pull-up on (F.B50115-4; B0.00.02 F.B00002-10; the TRM's 0 kills USB); gates on, resets released except core B's. (5) Read back.
(6) VTOR 0, marker, DSB. (7) SYSRESETREQ alone (F.B50115-2) [D].

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

**Claim 3: proof by a non-zero read-back.** From F.B50115-12 a store to a gated or unpowered block is lost with no error and reads as 0,
so "written" is not "done". Before the marker, op 15 reads back values that must be non-zero when the step took effect: MODE_CON in slow
mode with the CRU's other set bits, GRF_INTER_CON0 with bit 0 still 0 and the expected PHY fields (USBPHY_CON6 bit 2 = 1, UOC_CON2 bit 3 = 1), PMU_PWRDN_ST bit
1 = 1 (PD_HIGH off, from op 4), SOFTRST3 bit 2 = 1 (core B held), and the marker word read back from REG3. A mismatch is reported in the
breadcrumb's spare field (a field inside each 88-byte breadcrumb copy, not the 48 spare bytes of PMU-SRAM's 256-byte system-record block (B4.00.01 R.B40001-6), which stay unassigned; PMU-SRAM survives the reset) and the reset still happens: the start stage then treats the boot as unprepared [D].

**Claim 4: POWERHOLD stays high.** Setting the GPIO ports to input (stock) drops POWERHOLD to its pull-down on the MaskROM path
(F.B50115-5): on battery the player loses power. So op 15 writes no GPIO direction except the safety lines it drives low, and keeps
POWERHOLD driven high [D].

**Claim 5: the panic path cannot use this operation.** A fault, an unexpected interrupt or damaged kernel state may be caused by a damaged
door. So the kernel's fault path does its own straight-line silence and master stop (amplifier low, I2S transfer off, DMAC1 reset, core B
reset) and requests the reset itself; the start stage treats that reset as unprepared and applies its own safe state first [D].

**Claim 6: storage and USB come first and belong to the kernel.** Finishing a write, CMD12 after a multi-block write and the busy wait
(≤ T_wb, B3.02.06) are card protocol (the storage driver); stopping USB is the USB driver's with op 6. The kernel does both, writes its end reason and
attempt data to its breadcrumb, then calls op 15 [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50115-1 | `reset_prepare(marker)` accepts only the closed set 0 (FW1 first: REG3's low half written 0), 0x18CF (FW2 first), 0x18AF (loader USB mode) → else INVALID; 0x18BF (MaskROM) is never written and 0x18DF (the loader's own FW1 mark) adds nothing to 0 (B3.02.11 F.B30211-5, B1.00.01 R.120101-3) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | F.B50115-3 | 0 · ≈ 20 B · 0 · 0 | a marker the loader does not know | WORKING |
| R.B50115-2 | Order: interrupts off, SysTick off, NVIC disabled + un-pended → safe levels (amplifier low, mute high, DAC supply low, Bluetooth supply low + pads GPIO low, backlight low; POWERHOLD kept high) → I2S XFER 0, DMACR 0 → DMAC1 reset pulse → op 4 `stop(OFF)` → SFC + EBC held → for a loader request, watchdog reset pulse → slow mode with MODE_CON bit 5 = 0 (one masked store, mask covers bits 0 and 5) → core ÷1, APB ÷2 → DSB + short wait (F.B50115-14) → GRF_INTER_CON0 bits 6, 8, 12-15 cleared → PHY GRF power-on values (F.B50115-4; B0.00.02 F.B00002-10) → gates on → resets released except core B's (≈ 0.2 ms settle) → read-back → VTOR 0 → marker → DSB → SYSRESETREQ alone ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | Claims 1-3 | 0 · ≈ 0.3 KB [today ≈ 200 B inline per call site in the pre-release build of 2027-01-01] · < 1 ms · 0 | noise through the loader; DMA into the loader's RAM; core B running stale HIGHRAM; loader invisible on USB | WORKING |
| R.B50115-3 | Every step that matters is proven by a non-zero read-back (MODE_CON, GRF_INTER_CON0 + USBPHY_CON6 bit 2 + UOC_CON2 bit 3, PMU_PWRDN_ST bit 1, SOFTRST3 bit 2, REG3's marker); a mismatch is written to the breadcrumb's spare field and the reset proceeds | Claim 3; F.B50115-12, -14 | 0 · ≈ 40 B · 7 APB ≈ 0.8 µs · 0 | a teardown that silently did nothing | WORKING |
| R.B50115-4 | AIRCR is written once: VECTKEY, the current PRIGROUP, SYSRESETREQ; never VECTRESET | F.B50115-2 | 0 · 0 · 0 · 0 | a reset request cleared by the core | SETTLED (forced by F.B50115-2) |
| R.B50115-5 | No GPIO port is set to input; POWERHOLD stays driven high through the reset | Claim 4 | 0 · 0 · 0 · 0 | power lost on battery on the MaskROM path | SETTLED (forced by F.B50115-5) |
| R.B50115-6 | Planned reboots and loader requests only; the fault path stays inline in the kernel with its own silence and master stop | Claim 5; B5.01.17 | 0 · 0 · 0 · 0 | a fault handler depending on a damaged door | WORKING |
| R.B50115-7 | Preconditions the kernel meets before the call: storage writes finished (CMD12, busy ≤ T_wb), USB stopped (op 6), breadcrumb end reason written; the door cannot check them and does not try | Claim 6 | 0 · 0 · up to 3 s of busy wait (kernel) · 0 | a block lost to the loader's CMD0 | WORKING |
| R.B50115-8 | One safe-level routine serves the start stage's first stores and this teardown (same board table) | one copy | 0 · −30 B vs two copies · 0 · 0 | drift between the two | WORKING |
| R.B50115-9 | Resident, per-operation CRC; on a CRC failure the call returns CORRUPT and the kernel uses its inline fault reset instead (an unprepared reset the start stage handles) | the door's CRC rule | ≈ 0.3 KB · CRC ≈ 3.3 k cycles ≈ 23 µs at 144 MHz · 0 | a damaged teardown runs | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50115-1 | Planned reboot with the I2S ring running | stopped before SYSRESETREQ | T.12.010-W |
| E.B50115-2 | Loader request after a USB session | PHY GRF restored to its power-on values (UOC_CON2 = 0x0008) and read back; the loader enumerates. With other values the loader stays invisible on USB ⚠ **Can make the player unusable until reset:** holding Power for about 8 s cuts the power and restarts the player. | T.B5.137-D; REC:T40 |
| E.B50115-3 | Watchdog armed (TORR 9 ≈ 2.7 s to reset) at a loader request | watchdog reset pulse before the request, so the loader's USB mode is not ended by a bite (without it the loader was cut off after ≈ 1.9 s, with it it stayed 62 s: F.B50115-10) | T.12.011-W: answered (REC:M13a) |
| E.B50115-4 | Core B running when the boot ROM enters MaskROM by itself after a reset (op 15 never writes the MaskROM marker, R.B50115-1) | PD_HIGH off first in every teardown (PWRDN_ST read back), so the ROM's release starts nothing | T.B5.174-E |
| E.B50115-5 | A DMAC1 channel does not stop | the reset pulse clears it without waiting on it | T.B5.174-E |
| E.B50115-6 | A read-back is 0 where a non-zero value was written (block gated: the store was lost) | record in the breadcrumb's spare field, reset anyway | T.B5.174-E |
| E.B50115-8 | GRF stores issued right after the switch to the crystal | lost without an error (F.B50115-14): DSB + short wait first, then the stores, then the read-back of R.B50115-3 | REC:T40; T.A2.910-W |
| E.B50115-7 | Give-up path of the start stage (K failed attempts in each slot) with USB present | no op 15 and no loader marker: the named end state STOPPED_SILENT (B4.00.03, B6.00.04 give_up), POWERHOLD dropped, dark or the fixed recovery screen until the cable goes; on battery: off | T.B5.175-E |

## 6. Optimisations
None: the operation runs once per reboot; its cost (< 1 ms) is dominated by the loader's ≈ 0.4 s.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50115-1 | the next boot's stages in RAM | a DMA left running through the loader | first-stage self-CRC, per-blob CRC of the main image | reboot / other slot | R.B50115-2 |
| C.B50115-2 | the listener's ears and the speaker | amplifier left on with the DAC fed garbage during the loader | — | — | R.B50115-2 safe levels first |
| C.B50115-3 | the loader's behaviour | CRU/GRF left in MUNIX's state (response bits, remap, PHY suspend), the ID pull-up written 0 by a TRM-value restore, or restores lost right after the clock switch | loader invisible or hangs | the 8 s power cut | R.B50115-2, -3 |

## 8. Protection and security
A loader request gives any computer on the cable the whole flash through the loader's USB mode; whether a computer may request it (the
vendor reboot command) is an open decision, not this operation's. Op 15 performs the request only for the kernel. No persistence
beyond the marker and the breadcrumb note.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| DMAC1 channel across SYSRESETREQ. **Answered (REC:T39):** still running (F.B50115-10) | T.12.010-W: answered | still enabled (observed) | — | the reset pulse: needed |
| Watchdog across SYSRESETREQ. **Answered (REC:M13a):** still enabled; it cut the loader off after ≈ 1.9 s, the pulse stopped it (F.B50115-10) | T.12.011-W: answered | still enabled (observed) | — | the watchdog reset pulse (E.B50115-3): confirmed |
| Full teardown trace in the emulator: order, read-backs, final CRU values equal the reset table and GRF values the power-on table (F.B50115-4; B0.00.02 F.B00002-10); core B stopped; DMAC1 idle | T.B5.174-E | as R.B50115-2/-3 | any difference | R.B50115-2, -3 |
| Give-up path with and without VBUS | T.B5.175-E | loader mode with VBUS; power off without | a loop or a powered hang | E.B50115-7 |
| Core B across SYSRESETREQ. **Answered (REC:T39):** running until the next start | T.S1-07: answered | frozen | running (observed) | op 4's stop: needed |

## 10. Cross-links
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../04-first-set-up/11-planned-reboot-teardown.md) — the teardown as a start-up duty; this page is its operation.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — the end reason the kernel writes before calling.
- C10.00.02 Silence first — the fault path's inline silence, which does not use the door.
- [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../../chip/05-pmu/04-sys-reg-boot-markers.md) — the marker values the loader reads.
- [A2.00.12 Reset survival matrix](../../chip/00-overview/12-reset-survival-matrix.md) — what each reset kind keeps.
- [B5.01.04 Core-B start, stop and hold (door operation 4)](04-coreb-start-stop-hold.md) — `stop(OFF)` inside the teardown.
- [B5.01.06 USB controller and PHY start and stop (door operation 6)](06-usb-core-and-phy.md) — the session stop the kernel does before calling.
- C6.01.11 The power-off rule: last write finished, then 100 ms with the clock running — storage writes finished before any reset.

## 11. Sources
### Public sources
CM3-TRM-r2p0-DDI0337 · ARMV7M-ARM-DDI0403E · TRM-RKNANOD-V1.0 · MUNIX@8e4d7b4 · AP30-LOADER-STUDY · REC:M13a · REC:T22 · REC:T35 · REC:M3 · REC:T40 · REC:T39 · REC:T45
