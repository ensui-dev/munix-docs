# A2.10.03 Watchdog: what its reset resets and keeps

> A2.10.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how strong is a watchdog reset — which state does it reset, which does it keep? **Answer:** by the TRM's reset figure the
watchdog's reset (`soc_wdt_rstn`) joins the chain **after** the chip-reset counter: it is ANDed (through sync logic) with chiprstn — the
stage that generates the CRU's output clocks after PLL lock — and drives the IP reset counter and rstn_pre ("power on reset of all IP"). So
IP logic is reset (measured: the peripheral blocks cleared, core B held, REC:T39), but the chiprstn / PLL-lock stage is not re-run: whether CRU registers and the PLL configuration return to reset values is
**[U]**. Measured on one unit: PMU-SRAM, PMU_SYS_REG0-2, the GRF (pin functions included) and GPIO2's output levels are **kept**, as stock's
handler, which clears `noc_remap` just before the bite, assumed; so POWERHOLD (GPIO2) stays driven through it. Of GPIO0 one register was read, its interrupt polarity: kept, like the GRF's spare field,
while every other peripheral block's register tried came back changed; GPIO0/1 levels, SYS_REG3 and the other PMU registers were not read. The reset pulse is stretched by the CRU (256 or 512 cycles: a TRM conflict); there is no
reset-cause latch. Consequences: everything is still rewritten at start (kept is not known), remap is cleared before every reset, records
may use PMU-SRAM and SYS_REG0-2, the built-in pull stays on driven safety pins of GPIO0/1. The other way round, a reset request
(SYSRESETREQ) does **not** reset the watchdog: a running watchdog keeps counting over it, and since the loader never kicks it, a loader
entered by software was cut off after ≈ 1.9 s; a pulse on the watchdog's own soft reset just before the reset request stops it (the loader
then stayed 62 s), so every software entry into loader mode stops the watchdog that way first (F.021003-14, R.021003-6).
**Status:** PMU-SRAM, SYS_REG0-2, GRF, GPIO2 kept SETTLED [M]; peripheral blocks cleared, core B held SETTLED [M REC:T39]; CRU/PLL, GPIO0/1 levels **[U]**, test T.02.010-W; the watchdog keeps running over a
reset request SETTLED [M REC:M13a].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021003-1 | The watchdog reset joins the chip's reset tree **after** the chip-reset counter: `soc_wdt_rstn` is ANDed (via sync logic) with chiprstn ("used to generate output clocks in CRU") and drives the IP reset counter → rstn_pre ("power on reset of all IP"); so IP logic is reset, the PLL-lock / chiprstn stage is not re-run | [V] [D] | TRM-RKNanoD-1.0 fig. 3-5 p. 24, § 3.8 |
| F.021003-2 | Sister chips do it differently (RK3288: two global resets and a CRU bit choosing which one the watchdog uses); don't carry their rules over; the RKNanoD has neither the second reset nor the bit | [V] | RK3288 TRM ch3 p. 49 · TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.021003-3 | PMU-SRAM is kept over a watchdog reset | [M] | REC:M2 |
| F.021003-4 | PMU_SYS_REG0-2 are kept over a watchdog reset (marks written before the bite read back after it); SYS_REG3 over a watchdog reset was not read | [M REC:T40 2027-01-01, one unit] / [U] (SYS_REG3) | REC:T40 · T.02.010-W |
| F.021003-5 | CRU registers and PLL configuration over a watchdog reset: **[U]**, possibly kept (the chiprstn stage that generates the CRU clocks is not re-asserted, F.021003-1); earlier reading "reset, as strong as power-on" withdrawn; not read by the run that measured the GRF and SYS_REG0-2 (F.021003-13); T.02.010-W reads APLL_CON0/1, MODE_CON, CLKSEL0 after a watchdog reset | [U] [D] | TRM-RKNanoD-1.0 fig. 3-5 |
| F.021003-6 | The stock watchdog handler (IRQ 8) clears **noc_remap** (GRF_INTER_CON0 bit 8, through its write-enable bit) before it prints and spins. Implication: the vendor expected the GRF to survive a watchdog reset | [V] | stock-V1.7.8 |
| F.021003-7 | On PX30, RK3328, RK3568 the default watchdog reset left stale GRF/GPIO state and boards stayed dead until U-Boot switched it | [S] | U-Boot list 2022-11, 2026-06 · libretech-u-boot issue 23 |
| F.021003-8 | Reset pulse length: WDT 2-256 pclk (CR bits 4:2), but the chip stretches the reset with its own counter. **TRM conflict:** fig. 3-5 says the IP reset counter waits 256 cycles, § 3.8 says 512 cycles (21.3 µs). This document builds on neither (nothing depends on the length); a scope measurement of rstn_pre is not possible without board access [U] | [V] both | TRM-RKNanoD-1.0 fig. 3-5, § 3.8, ch20.4 |
| F.021003-9 | No reset-cause register on this chip (RK3288 has CRU_GLB_RST_ST) | [V] | TRM-RKNanoD-1.0 ch3.7 absence |
| F.021003-10 | After the reset the WDT returns to its reset values (disabled: CR 0x0A, EN 0; pclk_wdt gated by the CRU defaults) | [V] [D] | TRM-RKNanoD-1.0 ch20.4 |
| F.021003-14 | A reset request (SYSRESETREQ, core A's local reset) does **not** reset the watchdog: a running watchdog keeps counting across it into the next program. The loader never kicks it, so a loader entered by software (a reset request with the loader marker) was cut off by a watchdog reset after **≈ 1.9 s** (2 of 2 runs). A pulse on the watchdog's own soft reset (SOFTRST1 bit 15, [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) § 2.1, class S) just before the reset request stops it (back at its reset values, disabled, F.021003-10): the loader then stayed **62 s** (one run) | [M REC:M13a runs R5 (2/2) and R6 (one run), 2027-01-01, one unit] / [V] (soft-reset bit) | REC:M13a · TRM-RKNanoD-1.0 ch3.7, ch20.4 |
| F.021003-11 | The dangerous combination GRF kept + GPIO reset: outputs become inputs with whatever pulls software left; if a safety pin's pull was switched off (to save the ≈ 80 µA pull-fight current), it floats. The GRF is kept and GPIO2 keeps its levels (F.021003-13), so POWERHOLD and the other GPIO2 pins stay driven; GPIO0/1 were not read, so the combination remains possible there: mute + amp enable (amp state undefined: pop or unmuted noise during the reboot if it has no internal pull-down [U]), GPIO0_14 (USB switch selects a random side) | [D] / [M REC:T40] (GRF, GPIO2) / [U] (GPIO0/1) | REC:T40 · T.02.010-W |
| F.021003-13 | Measured across a watchdog reset: the GRF (pin functions included), GPIO2's output levels and PMU_SYS_REG0-2 are **kept**; the same held across every other restart tried in that run (the CRU global soft reset and MUNIX's reset request). Everything measured as kept in that run (these and PMU-SRAM, F.021003-3) lies in PD_PMU, the always-on domain; the TRM figure's "power on reset of all IP" (F.021003-1) does not reach it (a later run found one PD_LOGIC register kept as well, GPIO0's interrupt polarity: F.021003-15) | [M REC:T40 2027-01-01, one unit] / [V] (domains) / [D] | REC:T40 · TRM-RKNanoD-1.0 ch5.2 table 5-1 |
| F.021003-12 | GPIO2 keeps its output levels over a watchdog reset (F.021003-13), so POWERHOLD stays driven high through the bite, and the loader sets GPIO2_A6 high again in any case; the board is expected to reboot, not to switch off, on battery too (the board-level confirmation is T.02.007-W) | [M REC:T40] / [V] (loader) / [D] | REC:T40 · NOTES:loader · T.02.007-W |
| F.021003-15 | Measured across a watchdog reset, with the same result across the CRU global soft reset (one register in each of twelve blocks, a harmless test value written before): **kept**: the GRF's spare field and GPIO0's interrupt polarity (GPIO0 lies in PD_LOGIC); **changed**: I2C0, UART0, SPI0, PWM1, TIMER0, the mailbox, VOP timing, a DMAC1 channel, USB (I2S1 never took its test value, so it says nothing); core B **held**, the DMA off. The DMA and timer rows show what the boot ROM and the loader left, not the reset alone | [M REC:T39, one unit] | REC:T39 |
| F.021003-16 | The watchdog counts on evenly over MUNIX's planned restart, at 24 MHz, and its second period, without a restart, is as long as the first | [M REC:T39, one unit] | REC:T39 |



## 3. Derivation
**D1. What can be relied on.** Kept (measured): PMU-SRAM, SYS_REG0-2, the GRF and GPIO2's levels (F.021003-3, -4, -13); back at reset
values: the WDT itself (F.021003-10); changed: the registers of the other peripheral blocks tried, core B held (F.021003-15). Kept is not known: they hold whatever the image left at the bite, which may be the state that caused it;
the CRU and GPIO0/1 are still either reset or kept. So boot code must (a) rewrite every register it relies on (true for every reset kind,
[A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) R.020012-1) and (b) make the *interval* between the reset and the rewrite safe in both cases.

**D2. Making the interval safe.** In case GRF kept + GPIO reset, a safety pin is an input with the pull software left; in case
both reset, it is an input with the reset pull (on); in case both kept, it stays driven. Keeping the built-in pull enabled on every safety
pin *while driving it* makes the first case equal to the second. Cost: the pull-fight current ≈ 80 µA per pin driven against its pull,
≈ 0.3-0.5 mA for the whole set while playing [D]. ∎ Measured since (F.021003-13): GRF kept and GPIO2 kept, the third case, so GPIO2's
safety pins stay driven through the bite; the first case remains possible only for pins on GPIO0/1. Lifted for them when T.02.010-W reads
their levels.

**D3. Why stock's remap-clear does not settle the question.** It shows the vendor *expected* GRF to survive (or guarded against it); it is
not a measurement. If the GRF were reset the store would be redundant; if it is kept, the store is needed to boot from the ROM. MUNIX's reboot and panic paths do the same
store for the same reason ([A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) § 5-6), which is correct in both cases. The
measurement (F.021003-13) has since settled it: the GRF survives, so the store is needed, not redundant.

**D4. A pattern for the unmeasured rest.** Every item the first run measured as kept lies in PD_PMU (F.021003-13); the watchdog's IP reset reaches the
PD_LOGIC blocks (their registers measured changed, F.021003-15), with one exception found since: GPIO0's interrupt polarity (PD_LOGIC) was kept,
as the global soft reset's "all logic except GRF and all GPIOs" would have it, so the domain alone does not decide for the GPIO blocks. Prediction [D]: SYS_REG3 and PMU_PWRDN_CON (PD_PMU) kept; GPIO0/1 and the CRU (PD_LOGIC) not decided by the pattern, since
the global soft reset, which also resets "all logic except GRF and all GPIOs", keeps GPIO0/1 by its definition while the watchdog path has no
such exception. T.02.010-W tests the prediction; a PD_PMU mark lost refutes it.

**D5. The watchdog across a reset request.** SYSRESETREQ resets core A only (the Cortex-M3's SYSRESETn: [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)
F.020012-4); the watchdog is a peripheral outside the core, so its counter, enable and period run on (F.021003-14). Any program that starts
after a reset request and does not kick the watchdog in time is therefore reset by it once the period runs out. The loader is such a program, so a
software entry into loader mode lasts only that long (≈ 1.9 s measured) unless the watchdog is stopped first. Its own soft reset returns it to
its reset values, which are "disabled" (F.021003-10); a pulse (assert, DSB, release) just before the loader marker, which stays the last write before the AIRCR store
([A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) § 3.3), costs two masked CRU stores and a
barrier, well under 1 µs [D]; stopped, the watchdog can no longer take a reset between the marker and the request either. Between the pulse and the reset request nothing guards a hang; only the 8 s cut does, as for every
instruction before a reset [D]. The same holds for any reset request into an image that starts the watchdog late: the period left at the
request is all it gets before its first kick [D].

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021003-1 | After a watchdog reset the CRU/PLL state is [U] (F.021003-5), and the GRF, GPIO2 and SYS_REG0-2 hold whatever the previous image left (F.021003-13, measured): nothing may be assumed at start; every register relied on must be written | D1 | ≈ 100-200 register writes at start (the full first set-up) [D] | stale state | SETTLED (conservative for every reset outcome) | B3.02 first set-up per resource; B4.00.02 |
| R.021003-2 | PMU-SRAM and PMU_SYS_REG0-2 survive a watchdog reset (measured); SYS_REG3 and the other PMU registers were not read | F.021003-3, -4 | PMU-SRAM record (≈ 64-128 B) + CRC per write [D] | records lost | SETTLED (forced by F.021003-3, -4) | C10.08.01 breadcrumb record; B6.00.02 |
| R.021003-3 | The GRF survives a watchdog reset and GPIO2 keeps its levels (measured); if GPIO0/1 are reset, their driven safety pins become inputs with only their pulls holding them: for the safety pins among POWERHOLD, mute, DAC power, amp enable, source select, USB switch and BT power that sit on GPIO0/1, the built-in pull is all that keeps them safe during the reboot | D2; F.021003-13 | ≈ 0.3-0.5 mA while playing for the pulls fought by driven outputs (O.021003-1) [D] | floating safety pins during a watchdog reboot (power loss on battery, pop, random USB side) | SETTLED (conservative until T.02.010-W reads GPIO0/1; C-21) | B3.02.04 pins and board lines; C4.02.06 pin table |
| R.021003-4 | The GRF survives a watchdog reset (measured): a remap = 1 left set makes the next boot fetch from PMU-SRAM (A2.06.04) | D3; F.021003-6, -13 | 1 masked store in each path [D] | boot from PMU-SRAM | SETTLED (forced by F.021003-13) | C10.04.02 pre-warning duties; B5.01.15 |
| R.021003-6 | A running watchdog survives a reset request, keeps counting into the next program, and the loader never kicks it: before any reset request that enters the loader (the 0x18AF marker path, a vendor reboot, the install or recovery tool's restart into loader mode), the watchdog is stopped by a pulse on its own soft reset (SOFTRST1 bit 15) just before the reset request; the other condition of a software loader entry, the USB PHY's GRF controls at their power-on values, is [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) F.020605-25; a planned restart also restores the CRU ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | D5; F.021003-14, -10 | 0 · ≈ 12 B (two masked CRU stores + DSB) [D] · < 1 µs · 0 | the loader is cut off after ≈ 1.9 s (the next program is reset once the period left runs out): no software loader entry (recovery needs the buttons) | SETTLED (forced by F.021003-14) | [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md); [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md) |
| R.021003-5 | The chip has no reset-cause register: a watchdog reset is known only from what software wrote to PMU-SRAM before it | F.021003-9 | 0 [D] | — | SETTLED (forced by F.021003-9) | B6.00.01 no cause register; B6.00.02 classification |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.021003-1 | Watchdog reset on battery, no USB | GPIO2 keeps its levels (F.021003-13), so POWERHOLD stays high: the player is expected to reboot, not to turn off; the board-level result is still T.02.007-W | T.02.007-W (RS1) |
| E.021003-2 | Repeated watchdog resets on battery | each bite is expected to reboot (E.021003-1), so the battery does not end a boot loop: the boot-loop breaker stops after N with the amp off | T.02.007-W |
| E.021003-3 | Watchdog reset during an I2C read of the battery-backed RTC | slave may hold SDA low | [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md) |
| E.021003-4 | Watchdog reset while core B runs | core B held in reset (measured, F.021003-15), as the CRU reset value has it; HIGHRAM kept if PD_HIGH stays on | REC:T39 |
| E.021003-5 | Loader requested by software (reset request with the loader marker) while the watchdog runs | stop the watchdog by its own soft reset just before the reset request (R.021003-6); otherwise a watchdog reset ends the loader after ≈ 1.9 s (measured) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | REC:M13a · REC:T39 · REC:T43 · REC:T44 · REC:T45 |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.021003-1 | Drop the pull-fight (R.021003-3) on safety pins whose driven level survives a watchdog reset: the GPIO2 pins now (GRF and GPIO2 kept, F.021003-13); the GPIO0/1 pins once T.02.010-W shows their levels kept | ≈ 80 µA per GPIO2 pin driven against its pull now; the rest of ≈ 0.3-0.5 mA after the test | one masked GRF pull write per pin | medium (one unit, one run) | REC:T40 (GPIO2); T.02.010-W (GPIO0/1) | open in C4.02.06 pin table (GPIO2 part unblocked) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021003-1 | boot path | remap left at 1 across a watchdog reset (the GRF survives, F.021003-13) | boot from PMU-SRAM instead of the ROM | 8 s cut | R.021003-4 |
| C.021003-2 | external-chip state | floating enables during the reset | audible pop; wedged DAC | chip reset at init | R.021003-3 |

## 8. Protection and security
A forced watchdog reset (TORR = 0 + kick from any native code) is a way to make the chip act on a planted PMU_SYS_REG3 marker (if SYS_REG3
survives it — unknown) or on a surviving remap bit (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: SYS_REG3 and INTER_CON0 audited and cleared at entry; records validated.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What is left after the GRF, GPIO2 and SYS_REG0-2 were measured kept (F.021003-13) and GPIO0's interrupt polarity too (F.021003-15): marks in one spare CRU divider and a non-reset APLL setting, one GPIO0 and one GPIO1 output, SYS_REG3 and PMU_PWRDN_CON; fire the watchdog; read at entry | T.02.010-W (narrowed) | SYS_REG3 and PWRDN_CON kept (PD_PMU, D4); CRU and GPIO0/1 levels: no prediction | a PD_PMU mark lost (D4 fails) | R.021003-1's CRU part; R.021003-3 and O.021003-1 for GPIO0/1 |
| RS1: on battery, does a watchdog bite power the player off? | T.02.007-W | player reboots | player turns off | the power design's reaction to a watchdog bite |



## 10. Cross-links
- Up: [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival matrix), [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md) (PMU-SRAM), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) (INTER_CON0).
- Down: [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md) (classification), C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM (breadcrumb record), C10.04.02 Watchdog pre-warning duties and re-arming (pre-warning duties).
- Sideways: [A2.10.01 Watchdog: registers and modes](01-registers-and-modes.md), [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) (SYS_REG3), R1.05.01 Fact-level corrections (fact-level corrections).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M2, REC:M13a, REC:T40, REC:T39, REC:T43, REC:T44, REC:T45, stock-V1.7.8.
