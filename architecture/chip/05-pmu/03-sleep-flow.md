# A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it

> A2.05.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the PMU's "power mode" does and whether a kernel for the AP30 can use it. Answer: setting PWRMODE_CON bit 0 starts a hardware flow:
optionally move PD_PMU to a slow clock, cut **VD_LOGIC** (core A, SYSRAM0/1, DMAC1, every peripheral) through an **external** supply switch,
wait for a GPIO2 wake event (≥ 200 µs), then restart the crystal, wait for PLL lock and power VD_LOGIC back up (24,000 PMU-clock counts per
counter by default: 1 ms each only while PD_PMU runs on 24 MHz, up to ≈ 0.51 s each on the low clock).
Because VD_LOGIC is cut, core A restarts from the boot ROM: it is "off with a fast wake and PD_PMU kept", not a sleep that resumes. It cannot
play (everything that plays is in VD_LOGIC), the wake path runs the whole ROM + loader (~1.7 s with the stock loader), and the PMU output that would command the external switch is most
plausibly the POWERHOLD pad function itself (the board regulator enable), so a VD_LOGIC cut would switch the whole player off unless VBUS or
PLAYON holds it; PMU_ST2/ST3 sit on the AP30's backlight PWM and DAC supply pins. Writing the
flow's bits outside a sleep manager can **freeze the chip until the 8 s cut** **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**, so they have no writer until a sleep manager exists. Status: facts SETTLED ([V] TRM); "not usable on the AP30"
WORKING [D/U] until the power tree is traced; never-touch rule WORKING.

> ⚠ **Can make the player unusable until reset:** with the flow's bits set wrongly nothing wakes the chip and the watchdog does not end it. Holding Power for about 8 s cuts the power and restarts the player.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020503-1 | "PMU can work in the Low Power Mode by setting bit[0] of PMU_PWRMODE_CON. After setting the register, PMU would enter the Low Power mode"; it auto powers domains, sends idle requests, disables/enables config bus clocks, "all configurable" | [V] | TRM-RKNanoD-1.0 ch5.3.2 |
| F.020503-2 | Flow (table 5-2): 0 Normal → 1 CLOCK_LF (switch to 24M_div or PVTM; PWRMODE_CON bit 3) → 2 LOGIC_PWRDN (VD_LOGIC power down; bit 2) → 3 WAIT WAKEUP → 4 WAIT 24M (wait 24 MHz stable; bit 6) → 5 CLOCK HF (bit 3) → 6 LOGIC_PWRUP. Exit sub-steps run only if their entry sub-steps ran | [V] | TRM-RKNanoD-1.0 table 5-2 |
| F.020503-3 | Wake sources: GPIO2 level and GPIO2 interrupt only (WAKEUP_CFG0-2); each wake event must be asserted ≥ 200 µs | [V] | TRM-RKNanoD-1.0 ch5.3.3, ch5.5.2 fig. 5-4 |
| F.020503-4 | Recommended modes: **normal** (PD_HIGH switchable), **system** (PD_HIGH off), **sleep**: "VD_LOGIC is turned off externally, and pd_high power off by software"; PD_PMU clock optionally switched to PVTM or 24M_div by hardware; "the PLL power down mandatorily ... by software"; OSC optionally disabled by software. This sentence sits beside PWRMODE_CON bit 7 `pll_pd_en` ("pll power down when in power mode"): whether the hardware bit in the flow or a software power-down before entry is required is not reconciled by the TRM [U, no test id yet] | [V] [U] | TRM-RKNanoD-1.0 ch5.6.1, ch5.4 |
| F.020503-5 | Counters OSC_CNT, VD_LOGIC_PWRDWN_CNT, VD_LOGIC_PWRUP_CNT, PLLLOCK_CNT reset to 0x5DC0 = 24,000 counts of the PMU clock each: 1 ms at 24 MHz; the PMU may run on the low-frequency clock in the flow (PWRMODE_CON bit 3, SOFT_CON bit 1), and WAIT 24M is precisely the stage where the 24 MHz oscillator is not yet stable, so 1 ms holds only if PD_PMU stays on 24 MHz [D] | [V] [D] | TRM-RKNanoD-1.0 ch5.4, table 5-2 |
| F.020503-6 | PWRMODE_CON fields: 7 pll_pd_en, 6 osc_pd_en, 5 pmu_int_en, 3 pmu_use_low_freq_en, 2 vd_lgc_pd_en, 1 global_int_disable_en (text: "0 enable, 1 disable"), 0 power_mode_en; SOFT_CON: 2 osc_pd_en, 1 low_clk_sel, 0 pmu_lf_clk_sel | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020503-7 | The PMU pad functions are muxed with GPIO2 pins: PMU_ST2 on GPIO2_4, PMU_ST3 on GPIO2_2; GPIO2_A5 function 3 = "PLAYON" (DS) / `pmu_st1` (TRM); GPIO2_A6 function 3 = "POWERHOLD" / `pmu_st0`; GPIO2_A7 function = "PMU_IDLE". On the AP30 GPIO2_4 is the backlight PWM, GPIO2_2 the CS43198 supply/reset, GPIO2_6 the POWERHOLD line held by software, GPIO2_7 the Bluetooth module's power line [D from the board] | [V] [D] | DS-RKNanoD-1.8 pin table (prelim) · TRM-RKNanoD-1.0 ch4 · NOTES:hardware |
| F.020503-8 | VD_LOGIC off loses core A, SYSRAM0/1, DMAC1, I2S1, the MSHCs: the chip has no state that keeps audio running with PD_LOGIC off; PMU-SRAM, GRF, GPIO2 and SYS_REG0-3 are kept | [V] [D] | TRM-RKNanoD-1.0 table 5-1, 12-1, ch5.6.2 |
| F.020503-9 | With the stock loader the boot ROM + loader path takes ~1.7 s before the image's first instruction (UART prints and sector-by-sector reads) | [V] [M] | NOTES:loader · host logs 2026-12-27 |
| F.020503-10 | GRF PVTM_CON2 `clk_24m_div_con` sets the PMU's low clock to 24 MHz/(n+1), down to 46.9 kHz; the 0x5DC0 counters then stretch from 1 ms to up to 0.51 s each | [V] [D] | TRM-RKNanoD-1.0 ch4 (PVTM_CON2) · 24,000 / 46,875 Hz |
| F.020503-11 | Neither stock nor MUNIX uses the flow: no PWRMODE_CON, wake-up or SOFT_CON writes | [V] | stock-V1.7.8 · munix@8e4d7b4 (no such writes found) |
| F.020503-12 | WFI stops execution until an interrupt (HCLK may stop with SLEEPING; FCLK runs to sample interrupts unless a WIC exists; none is documented); SLEEPDEEP is only a GRF status bit with no documented effect: do not set it (details in [A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](../01-cortex-m3-cores/08-sleep-hardware.md)) | [V] | ARM-DDI0337H §7.2.1 · TRM-RKNanoD-1.0 GRF status |
| F.020503-13 | Whether the GPIO2 interrupt logic is clocked in the chip's low-power mode is open | [U] | — |



## 3. Derivation
**3.1 What "sleep" means here** [D]. With VD_LOGIC cut, core A loses power and, on wake, restarts from the boot ROM
(VD_LOGIC was off): sleep = "off with a fast wake and PD_PMU state kept" (GRF, GPIO2 outputs such as POWERHOLD, PMU-SRAM, SYS_REG). Resume
is a reboot from flash unless only PMU-SRAM state is needed.

**3.2 Exit time** [D]: OSC_CNT + PLLLOCK_CNT + VD_LOGIC_PWRUP_CNT at reset = 3 × 24,000 counts of the PMU clock: **3 ms** only if PD_PMU
stays on 24 MHz; with the low clock selected (CLOCK_LF) the counts run on 24 MHz/(n+1) or the PVTM, up to ≈ 0.51 s per counter (≈ 1.5 s for
the three) at the slowest divider, or unknown on the PVTM [U, derived from the chosen divider once a sleep manager picks it]; + the ≥ 200 µs
wake pulse, + the whole ROM + loader path (~1.7 s, F.020503-9). With the stock loader in the path the flow cannot give a quick wake.

**3.3 Probably no separate VD_LOGIC switch on the AP30** [D, U until the power tree is traced]: the TRM says VD_LOGIC is turned
off externally, i.e. the PMU signals a regulator through one of its pad functions. All four must be weighed (F.020503-7): PMU_ST2 / PMU_ST3
are used for the backlight PWM (GPIO2_4) and the DAC supply (GPIO2_2); PMU_IDLE on GPIO2_A7 is the Bluetooth module's power line on the AP30 (a stray
iomux there would make the module's power follow the PMU idle signal); and the most plausible "VD_LOGIC off" output is the POWERHOLD function
itself (GPIO2_A6, `pmu_st0`), i.e. the board regulator enable: a LOGIC_PWRDN through it would cut the whole board unless VBUS or PLAYON
holds the supply [D]. The level of PMU_IDLE in each state is untested (no test id yet). Without a switch the flow degenerates to "PLL off + oscillator off + clocks gated with VD_LOGIC still
powered" (PD_LOGIC leakage remains, ~0.1-0.3 mW [D]). That state is reachable without the flow (PLL and gates from the CRU, WFI).

**3.4 Why the bits are a freeze hazard** [D]: power_mode_en with PLL/OSC power-down or VD_LOGIC power-down enabled, with bit 1
disabling interrupts globally and no GPIO2 wake source configured, leaves nothing that can wake the chip; only the external 8 s cut (which cuts
power) ends it. Whether the flow starts on the write alone or waits for the cores' sleep is not documented (T.02.181-W). SOFT_CON bit 2
`osc_pd_en`, if it acts in normal mode, stops the crystal: the PLL loses its reference and every clock dies (class C, T.02.182-W) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**.

> ⚠ **Can make the player unusable until reset:** with the flow's bits set wrongly nothing wakes the chip and the watchdog does not end it. Holding Power for about 8 s cuts the power and restarts the player.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020503-1 | One store to the flow's registers can freeze the chip until the 8 s cut, stop the crystal (class C) or stretch a wake to seconds, and the AP30 probably cannot use the flow: PWRMODE_CON, SOFT_CON, the OSC/PLLLOCK/VD_LOGIC counters, WAKEUP_CFG0-2, GPIO_*_INT_CON and GRF PVTM_CON2 are safe only with no writer until a sleep manager exists | § 3.4; F.020503-10 | RAM 0 · code 0 · cycles 0 · battery: forgoes the flow (unusable anyway, § 3.3) [D] | freeze until the 8 s cut; crystal stop (class C); wake taking seconds (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable until reset:** with the flow's bits set wrongly nothing wakes the chip and the watchdog does not end it. Holding Power for about 8 s cuts the power and restarts the player. | SETTLED (forced by § 3.3, § 3.4) | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md); C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable |
| R.020503-2 | The flow wakes only on a configured GPIO2 edge held ≥ 200 µs and restarts the crystal and PLL only as long as its counters allow (counted in PMU-clock units): a flow entry can wake only if the wake pin edge is configured in WAKEUP_CFG1/2 (Power key = GPIO2_5 PLAYON), the counters hold validated values for the chosen PMU clock and PD_HIGH is off, before power_mode_en and then WFI on both cores (TRM 5.6.3) | F.020503-2..-5 | RAM 0 · code ≈ 60-100 B · cycles once per entry · battery: the flow's saving if a switch exists [D] | no wake; unstable crystal/PLL on wake | PENDING the power-tree trace (§ 3.3) | C4.05.01 State machine; C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable |

E-SUSPEND (the deepest reachable idle without the flow: PLL off, oscillator on or off, PD_HIGH off, all gates off, core A in WFI, panel asleep,
DAC and amp unpowered, SD clocks stopped) is a power-state rule with its home in C4.05.01 State machine / C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable.



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020503-1 | Power mode entered by mistake | frozen until the 8 s key; prevented by R.020503-1 | T.02.181-W |
| E.020503-2 | Wake by a bouncing wheel edge (µs pulses) | may not meet the ≥ 200 µs rule; a key press (tens of ms) qualifies | - |
| E.020503-3 | "Suspend" wanted with instant resume | not available through the flow (resume = reboot); use the no-flow deep idle (E-SUSPEND) | - |
| E.020503-4 | Wake while VBUS arrives | a GPIO2-only wake set cannot see VBUS unless its detect pin is on GPIO2 | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020503-1 | Sleep flow as "soft off" with PD_PMU kept | battery: ~0 W except PD_PMU; GPIO2 wake by Power | RAM 0 · code ≈ 60-100 B · cycles: a full boot on wake (~1.7 s with the stock loader); needs an external VD_LOGIC switch the AP30 may not have (and POWERHOLD as that switch cuts the whole board) | low | the power tree (A3.00.05) | pending in C4.05.01 State machine |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020503-1 | everything in VD_LOGIC (RAM, CRU, peripherals) | a real VD_LOGIC cut by the flow | boot sees PMU wake bits in INT_ST ([A2.05.01 PMU registers, owners and status](01-registers.md) F.020501-17) | reboot | R.020503-1 |
| C.020503-2 | wake stability | counters 0 or huge: crash on wake or very long wake | - | - | validated values (R.020503-2) |

## 8. Protection and security
PWRMODE_CON bit 0 and SOFT_CON bit 2 are one-store freezes (class C) for any K3 principal or DMA descriptor that reaches the PMU; the
only recovery is an 8 s hold of Power (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: never-mapped, DMA exclusion ([A2.05.01 PMU registers, owners and status](01-registers.md) R.020501-3), no writer (R.020503-1). Cost: zero.

> ⚠ **Can make the player unusable until reset:** with the flow's bits set wrongly nothing wakes the chip and the watchdog does not end it. Holding Power for about 8 s cuts the power and restarts the player.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does writing power_mode_en act at once or wait for the cores' sleep? | T.02.181-W | with wake on Power (GPIO2_5 negedge) and counters at reset, PWRMODE_CON = 0x01 only (no PD, no clock switch), core A toggling a GPIO: toggling continues (the flow waits for WFI/SLEEPDEEP, or passes through its states without effect) | toggling stops at the write (then the bit alone starts the flow and is a freeze trigger: never-touch mandatory) | R.020503-1's strictness; a future sleep manager's entry sequence |
| Does SOFT_CON bit 2 stop the crystal outside the flow? | T.02.182-W | with core A in slow mode toggling a GPIO, setting the bit stops the toggling (crystal off) | toggling continues (the bit matters only in the flow) | class C membership of SOFT_CON bit 2 ([A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) sideways list) |
| Can the PMU cut VD_LOGIC on this board? | board trace ([A3.00.05 Power tree](../../board/00-board/05-power-tree.md)) and the T-E9 current measurement (energy figures) | no separate path (PMU_ST pins reused; POWERHOLD cuts the whole board) | a separate VD_LOGIC switch exists | O.020503-1 |



## 10. Cross-links
- Up: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains), [A2.05.01 PMU registers, owners and status](01-registers.md) (registers), [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../../physics/01-cmos-and-logic/05-power-gating-and-retention.md) (power gating).
- Down: C4.05.01 State machine (power-state machine), C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable (deep states), C4.03.03 Paused and standby (paused and standby budgets).
- Sideways: [A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](../01-cortex-m3-cores/08-sleep-hardware.md) (WFI / SLEEPDEEP), [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md) (GPIO2 wake), [A2.05.06 PVTM: the on-chip ring-oscillator monitor](06-pvtm.md) (PVTM as low clock), [A3.00.05 Power tree](../../board/00-board/05-power-tree.md) (power tree), [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md)
  (ROM paths on wake).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, DS-RKNanoD-1.8, stock-V1.7.8, munix@8e4d7b4, ARM-DDI0337H.
