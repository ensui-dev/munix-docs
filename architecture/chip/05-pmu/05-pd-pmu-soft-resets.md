# A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets

> A2.05.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

> ⚠ **Can make the player unusable until reset:** bits 0-2 switch the player off on battery or cut every pin, also during a write to the card or the internal flash. Holding Power for about 8 s cuts the power and restarts the player.

## 1. Summary
What the PMU's soft-reset register can do in one store (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Answer: PMU_SOFTRST_CON (0x5002_0080, masked) resets PMU-SRAM's controller
(bit 0), **GPIO2** (bit 1), the **GRF** (bit 2) and PVTM (bit 3). Resetting GPIO2 turns its pins into inputs, which releases **POWERHOLD**
(GPIO2_6): on battery **the player switches off** (it stays on only while VBUS or the Power key holds the supply), and the LCD reset, DAC
supply, mute, wheel and Bluetooth power lines drop with it. Resetting the GRF reverts every pin mux and pull (storage, audio, display and
Bluetooth links cut mid-transfer), clears the SRAM response-cycle bits (over-clocked SRAM if the core is above 150 MHz) and the remap bit.
None of this has a lock. Rule: bits 0-2 have no writer at all; bit 3 only the PVTM driver; the register is never mapped and excluded from
DMA. Facts SETTLED ([V] TRM + board design); the effects on this board [D] pending T.02.190-W; rules WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020505-1 | PMU_SOFTRST_CON at 0x80, reset 0, bits 31:16 write enables: 3 `pvtm_srst_sel`, 2 `grf_srst_sel`, 1 `gpio2_srst_sel`, 0 `pmu_sram_srst_sel` (0 = not reset, 1 = reset) | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020505-2 | These four blocks are PD_PMU's; they have no CRU soft reset | [V] | TRM-RKNanoD-1.0 ch3.7, ch5.4 |
| F.020505-3 | POWERHOLD is GPIO2_6 driven high; on battery the player stays on only while it is driven; the supply is held by a diode-OR of POWERHOLD, VBUS and the Power key [D from the vendor evaluation-kit design; the board's power tree is A3.00.05] | [V] [D] | NOTES:hardware |
| F.020505-4 | The loader sets GPIO2_6 (POWERHOLD) = 1 at the start of its main routine; stock's board pin set-up sets it again | [V] | NOTES:loader · stock-V1.7.8 |
| F.020505-5 | Other GPIO2 lines on the AP30: LCD reset (GPIO2_15), CS43198 supply/reset (GPIO2_2), GPIO2_1 (called "mute" in earlier notes; its role as the DAC mute is OPEN C-2, R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path; GPIO1_4 low is the measured silencer on the DAC path, not on the Bluetooth path, REC:T37B), wheel (GPIO2_0 / GPIO2_9), Bluetooth power (GPIO2_7), PLAYON (GPIO2_5), charger status (GPIO2_3), backlight PWM (GPIO2_4) | [V] | NOTES:hardware |
| F.020505-6 | GRF state is plain flip-flops in the always-on domain: it survives VD_LOGIC power-down [V], the CRU global soft reset [V], MUNIX's reset request and the watchdog reset [M REC:T40]; a bad GRF value can outlive the software that wrote it | [V] [M] | TRM-RKNanoD-1.0 ch3.4, 3.10.3 · REC:M13a |
| F.020505-7 | The GRF holds the pin muxes and pulls, the SRAM response-cycle bits and the remap bit (INTER_CON0); their reset values are "GPIO input", response cycles off, remap 0 | [V] | TRM-RKNanoD-1.0 ch4 |
| F.020505-8 | Whether PMU-SRAM cell contents survive a pulse of bit 0 is unknown (probably kept: SRAM macros have no reset input); what an access does while it is held is unknown — a stall or a silent wrong value: the measured power-off and gated-APB cases were silent (REC:T35, REC:T22), the powered, clock-gated case of REC:M3 is a possible stall, open, and a held reset is none of these [U] | [U] [D] | REC:T35 2027-01-01 · REC:T22 2027-01-01 |
| F.020505-9 | Hold-up time after POWERHOLD release: t_off ≈ C_out · ΔV / I_load of the board regulator (parts unknown) | [U] | — |
| F.020505-10 | Stock's reboot routine sets GPIO2 DDR = 0 (POWERHOLD to input) before the reset, although the loader notes say POWERHOLD stays driven (a stock defect, A2.00.14 D2 item 5) | [V] | stock-V1.7.8 · NOTES:loader |
| F.020505-11 | Neither stock nor MUNIX writes PMU_SOFTRST_CON | [V] | stock-V1.7.8 · munix@8e4d7b4 (no write found) |
| F.020505-12 | A watchdog reset does not do what bit 1 does: GPIO2's output levels, and the GRF, are kept across it (measured), so POWERHOLD stays high; whether the board then reboots on battery is T.02.007-W (expected: yes) | [M REC:T40 2027-01-01, one unit] / [U] (board) | REC:T40 · T.02.007-W |



## 3. Derivation
**3.1 Why bit 1 is a power-off** [D from F.020505-1, -3]: a GPIO2 reset returns DR and DDR to their reset values (inputs); GPIO2_6 stops driving
the regulator enable; with no VBUS and no Power key held, the diode-OR has no input and the supply collapses after the hold-up time t_off
(F.020505-9). The core cannot re-assert POWERHOLD in time unless t_off exceeds the time to the next store (unknown), and after the reset the
GPIO2 block must be re-configured anyway. One masked store suffices (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). With VBUS present the player stays on, but LCD
reset, DAC supply, mute, wheel and Bluetooth power lines all drop (F.020505-5).

**3.2 Why bit 2 is a silent multi-failure** [D from F.020505-6, -7]: every pin falls back to GPIO input: I2S1, I2C, EMMC, UART1 and the backlight
PWM lose their functions mid-transfer (card left programming, a click in the audio, panel and Bluetooth links cut); the response-cycle bits
clear, so if the core runs above 150 MHz every SRAM read is out of timing (silent corruption, [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) class G); the remap bit resets to 0.
The watchdog recovers a resulting hang; data corruption may already have happened.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020505-1 | One masked store to PMU_SOFTRST_CON bit 1 resets GPIO2, which releases POWERHOLD: the player switches off on battery (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); bit 2 resets the GRF (every pin function, the response-cycle and remap bits), bit 0 the crash-record RAM's controller: bits 0-2 are safe only with no writer at all; bit 3 has one writer, the PVTM driver ([A2.05.06 PVTM: the on-chip ring-oscillator monitor](06-pvtm.md)) | § 3.1, § 3.2 | RAM 0 · code 0 · cycles 0 · battery 0 [D] | power-off on battery; every link cut; SRAM over-clock | SETTLED (forced by § 3.1, § 3.2) | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md); C1.00.06 Block ownership table |
| R.020505-2 | Same constraint as R.020501-3 (its home, [A2.05.01 PMU registers, owners and status](01-registers.md)): 0x5002_0080 has no lock or privilege check and a DMA descriptor can reach it (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**), so it is safe only if no code outside the kernel can form the address (here: written by nobody but the PVTM driver) and DMA validation refuses the PMU bus 0x5000_0000-0x5003_FFFF | F.020505-1 | as R.020501-3 [D] | power-off or lost pin functions by one store | SETTLED (forced by F.020505-1) | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; C5.00.01 What the silicon enforces |
| R.020505-3 | On battery the player lives only while GPIO2_6 drives POWERHOLD high, and GPIO2's registers are read-modify-write: DDR = 0, DR = 0 or a mux ≠ 00 on GPIO2_6 from any path switches it off, so POWERHOLD stays safe only with one writer and no path other than the power-off changing it (pin rule in [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md)) | F.020505-3, -10 | RAM 0 · code 0 · cycles: GPIO2 RMWs inside one owner (≈ 0.2 µs critical section per RMW) · battery 0 [D] | unplanned power-off | SETTLED (forced by F.020505-3) | C1.01.32 Power key and power hold (PLAYON, POWERHOLD); [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020505-1 | Bit 1 written while on battery | the player turns off; data in flight lost; next boot is a power-on (no PMU-SRAM record) | T.02.190-W (with VBUS only) |
| E.020505-2 | Bit 1 written with VBUS present | stays powered; LCD reset, DAC supply, mute, wheel, BT power released: the start-stage hygiene must re-assert them | T.02.190-W |
| E.020505-3 | Bit 2 written while the core is above 150 MHz | SRAM reads out of timing until the response bits are rewritten: reboot | - |
| E.020505-4 | VD_PMU brown-out near an empty battery | PMU, GRF, GPIO2 lose state → POWERHOLD released → off (same effect as bit 1) | C10.01.01 Brown-out |
| E.020505-5 | Watchdog bite on battery | GPIO2 keeps its levels across the watchdog reset (F.020505-12): POWERHOLD stays high and the player is expected to reboot, not to turn off | T.02.007-W (RS1 / G-2a) in [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) |



## 6. Optimisations
None: the register has no legitimate run-time use except the PVTM reset (bit 3), which costs one masked store (≈ 2 pclk, 4-8 B of code); no design document needs to decide an opportunity here.



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020505-1 | a storage command (card left programming), the audio stream (click), the panel (reset line released) | GRF or GPIO2 soft reset: pins revert mid-transfer | GRF canary mismatch in the idle audit; card busy at next command | storage quiesce at next boot (E6 entry hygiene) | R.020505-1, -2 |
| C.020505-2 | SRAM reads | GRF reset clears the response-cycle bits while > 150 MHz | none (silent) | reboot | R.020505-1 |

## 8. Protection and security
Bit 1 is a one-store availability attack on battery for any K3 principal or a DMA descriptor reaching the PMU bus (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); bit 2 adds silent
corruption. Neither has a lock or privilege check [V TRM]. Defence: no writer, never-mapped, DMA exclusion;
detection by the idle audit's GRF canary and GPIO2 DR/DDR bit 6 shadow ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md) F.020408-9). Cost: zero at run time. Related physical
harm and power traps: C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does a PMU_SOFTRST_CON bit 1 pulse reset GPIO2 on this chip? (**VBUS connected** so the player stays powered) | T.02.190-W | after a 10 µs pulse of bit 1, GPIO2 DDR and DR read their reset values (bit 6 = 0) and the LCD/DAC lines drop; the player stays on only because of VBUS | GPIO2 unchanged (the bit does not reach GPIO2, or needs its clock) | the strength of R.020505-1's "power-off" claim |
| Does a bit 0 pulse keep PMU-SRAM contents? | T.02.191-W | a pattern written to PMU-SRAM before a 10 µs pulse of bit 0 reads back unchanged | pattern lost (then crash records do not survive a PMU-SRAM controller reset) | F.020505-8 |



## 10. Cross-links
- Up: [A2.05.01 PMU registers, owners and status](01-registers.md) (registers), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains).
- Down: C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software (battery and power traps), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (dangerous registers), C10.01.01 Brown-out (brown-out).
- Sideways: [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) (GRF INTER_CON0), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) (pin ownership), [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md) (GPIO ownership), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (response cycles), [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md)
  (PMU-SRAM), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival, RS1), [A3.00.06 Resets and safe states](../../board/00-board/06-resets-and-safe-states.md) (board resets and safe states).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M13a, stock-V1.7.8, munix@8e4d7b4, REC:T37B, REC:T35, REC:T22, NOTES:hardware, REC:M3, REC:T40.
