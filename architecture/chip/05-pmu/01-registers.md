# A2.05.01 PMU registers, owners and status

> A2.05.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

What the power management unit (PMU) of the RKNanoD is at register level, who owns each register and what a stray store does. Answer:
a small always-on block at 0x5002_0000 (PD_PMU) that (1) switches **PD_HIGH** (core B, HIGHRAM0/1, HIFIACC, DMAC2) with its own sequencer,
(2) runs a low-power flow that can cut VD_LOGIC (unusable on the AP30 as far as known), (3) keeps four always-on words PMU_SYS_REG0-3,
of which the boot loader reads REG3 as the **boot-mode marker**, and (4) holds the soft resets of PMU-SRAM, GPIO2, GRF and PVTM.
**PWRDN_CON has no write mask** (one owner); SOFT_CON and SOFTRST_CON are masked. Owners: the core-B manager (PWRDN_CON/ST, INT bits
2/6), the reboot path (SYS_REG3), a future sleep manager (flow registers), nobody (SOFTRST_CON except PVTM); core B none. Facts
SETTLED ([V] TRM ch5, [M] M3); how status bits clear and whether the PMU bus is slower are open.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020501-1 | Base 0x5002_0000, 64 KiB slot, registers 0x00-0x80; TRM ch5 (table 5-1 domains, fig. 5-3 switch timing p. 112, ch5.3 low-power flow, ch5.6 application notes) | [V] | TRM-RKNanoD-1.0 fig. 2-1, ch5.4.1 |
| F.020501-2 | IP: Rockchip PMU, small variant (one switchable domain, one sleep flow) | [V] [D] | TRM-RKNanoD-1.0 ch5 |
| F.020501-3 | Bus: PD_PMU APB behind `hclk_pmu_apb_brg` (CRU G8_0) and `pclk_pmu` (G5_0), fed by hclk_pmu_pre / pclk_pmu_pre (G0_6, G0_13); always on while the battery or VBUS powers the chip | [V] | TRM-RKNanoD-1.0 fig. 3-2, table 5-1 |
| F.020501-4 | Clock `clk_pmu`: xin24m, or 24M/div (GRF PVTM_CON2) or the PVTM ring oscillator when PMU_SOFT_CON / the flow selects low frequency | [V] | TRM-RKNanoD-1.0 fig. 3-3, ch5.4 |
| F.020501-5 | Reset of the PMU's registers: power-on certainly; SYS_REG0-2 were measured **kept** across the CRU global soft reset and the watchdog reset (REC:T40, [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](04-sys-reg-boot-markers.md)), against the TRM's wording below; for the other PMU registers (PWRDN_CON, SOFT_CON, the flow registers) and SYS_REG3 it is [U]: TRM §3.4 says glb_srstn (0xFDB9) "will reset the all logic except GRF and all GPIOs" (the PMU is not excepted), and the watchdog drives rstn_pre, "power on reset of all IP" (fig. 3-5); the SYS_REG "always on" wording (§5.6.2) concerns power modes, not resets. There is no CRU soft reset for the PMU itself; CRU SOFTRST3 bit 5 is *named* `pmu_srst_sel` but described as ACODEC | [V] [M REC:T40] (SYS_REG0-2) [U] | TRM-RKNanoD-1.0 §3.4, fig. 3-5, §3.8, §5.6.2, ch3.7 · REC:T40 |
| F.020501-6 | Access cost: an APB access is ≈ 2 pclk (+ ≤ 1 hclk) — ≈ 80 ns at pclk ≈ 25 MHz (48/÷2, 200/÷8, measured on PD_LOGIC), ≈ 56 ns = 8 core cycles at T-144 with pclk 36 MHz (PV-36) [D]; possibly more if the PD_PMU bus runs on a slower clock (not measured separately, T.02.185-W) | [M] [D] [U] for PD_PMU | REC:T10 |
| F.020501-7 | Interrupt line 35 `pmu_int`, level, active high; enabled by INT_CON (bit 3 VD_LOGIC event, bit 2 PD_HIGH event, bit 1 power-mode wake-up); status in INT_ST; how INT_ST and the GPIO2 edge-status registers clear is not described | [V] [U] clearing | TRM-RKNanoD-1.0 table 2-1, ch5.4 |
| F.020501-8 | No DMA request | [V] | TRM-RKNanoD-1.0 table 2-2 |
| F.020501-9 | 0x00 WAKEUP_CFG0, reset 0, no mask: bit 1 `gpio_int_en` (GPIO2 interrupt as wake source) — sleep flow only | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-10 | 0x04 WAKEUP_CFG1 / 0x08 WAKEUP_CFG2, reset 0, no mask: per-pin posedge / negedge wake enables for GPIO2 A/B/C/D (bits 7:0, 15:8, 23:16, 31:24) — sleep flow only | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-11 | 0x0C **PWRDN_CON**, reset 0, **no mask**: bit 1 `pd_high_pwrdwn_en` (1 = request PD_HIGH off) | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-12 | 0x10 PWRDN_ST, reset 0: bit 1 `pd_high_pwr_stat` (1 = down), bit 0 `vd_logic_pwr_stat`; listed RW though they are status | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-13 | 0x14 **PWRMODE_CON**, reset 0, no mask: 7 `pll_pd_en` ("pll power down when in power mode"), 6 `osc_pd_en`, 5 `pmu_int_en`, 3 `pmu_use_low_freq_en`, 2 `vd_lgc_pd_en`, 1 `global_int_disable_en`, **0 `power_mode_en`**. Bit 7 powers the PLL down inside the flow, with PLLLOCK_CNT for the relock on wake; whether software must also power the PLL down before entering (as other texts state) is not stated by the TRM [U, no test id yet; candidate beside T.02.181-W] | [V] [U] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-14 | 0x1C OSC_CNT, 0x20 VD_LOGIC_PWRDWN_CNT, 0x24 VD_LOGIC_PWRUP_CNT, 0x2C PLLLOCK_CNT: reset 0x5DC0 each = 24,000 counts of the **PMU clock**, no mask — sleep flow only. 1 ms only while PD_PMU stays on the 24 MHz clock; on the low-frequency clock (24M/div up to ÷512, or the PVTM) the same count lasts up to ≈ 0.51 s per counter (A2.05.03 F.020503-10), and OSC_CNT runs exactly while the 24 MHz oscillator is not yet stable [D]. The summary names 0x20/0x24 CORE_PWRDWN_CNT / CORE_PWRUP_CNT | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-15 | 0x28 **SOFT_CON**, reset 0, masked: 2 **`osc_pd_en`**, 1 `low_clk_sel` (1 PVTM, 0 24M-div), 0 `pmu_lf_clk_sel` (PD_PMU on the low-frequency clock) | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-16 | 0x30 INT_CON, reset 0, no mask: 3 vd_logic_int_en, 2 pd_high_int_en, 1 pwrmode_wakeup_int_en | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-17 | 0x34 INT_ST, reset 0: **6 `cal_core_sleep_status`** (core B in sleep), 5 woken by VD_LOGIC interrupt, 3 woken by GPIO interrupt, 2 woken by PD_HIGH change, 1 woken from power mode | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-18 | 0x38 GPIO_POS_INT_ST (RO) and 0x3C GPIO_NEG_INT_ST (RW): GPIO2 per-pin edge wake status; 0x60 / 0x64 GPIO_POS/NEG_INT_CON: per-pin edge interrupt enables (pmu_int) | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-19 | 0x40-0x48 SYS_REG0-2 and 0x4C **SYS_REG3**: 32-bit scratch, reset 0, no mask, "always on no matter what power mode"; the loader reads REG3's low 16 bits as the boot marker | [V] | TRM-RKNanoD-1.0 ch5.4, ch5.6.2 |
| F.020501-20 | 0x80 **SOFTRST_CON**, reset 0, masked (31:16 write enables): 3 `pvtm_srst_sel`, 2 **`grf_srst_sel`**, 1 **`gpio2_srst_sel`**, 0 **`pmu_sram_srst_sel`** (1 = reset) | [V] | TRM-RKNanoD-1.0 ch5.4 |
| F.020501-21 | TRM quirks: PWRDN_ST bits listed RW (status); GPIO_POS_INT_ST RO vs GPIO_NEG_INT_ST RW with no clear rule; GPIO_NEG_INT_CON bits 7:0 described as "gpio2b" (copy error for gpio2a); ch5.1.1 / ch5.3.2 promise an "idle req to specified power domain" but no idle register exists; PWRMODE_CON bit 1 text "0 enable, 1 disable" against its name "enable the disable" | [V] | — |
| F.020501-22 | Stock touches only PWRDN_CON (read-modify-write of bit 1 in its PD_HIGH routine) and SYS_REG3 (its reboot routine writes 0xFFFF18AF); nothing else: no PWRMODE_CON, wake-up, SOFT_CON, SYS_REG0-2; it never reads or clears SYS_REG3 | [V] | stock-V1.7.8 |
| F.020501-23 | MUNIX at munix@8e4d7b4: `coreb.c` owns PD_HIGH (PWRDN_CON RMW, PWRDN_ST polled with a timeout, single writer documented at comment line 8); `pmu.h` has offsets, marker values and `rk_reboot(marker)`; `first.c` reads the marker. Gaps: no use of PWRDN_ST's VD_LOGIC bit or INT_ST at boot (wake reason); SYS_REG0-2 unused; nothing reads INT_ST bit 6 before cutting core B's power; no rule that only the reboot path writes SYS_REG3 (**MUNIX, not fixed**) | [V] | munix@8e4d7b4:soc/rknanod/coreb/coreb.c · soc/rknanod/include/rknanod/pmu.h · soc/rknanod/first/first.c |
| F.020501-24 | A DMA channel can reach the PMU registers (DMA targets any address; whether DMAC1 reaches the PMU bus is T.02.205-W) | [V] [U] | TRM-RKNanoD-1.0 ch8 |



## 3. Derivation
**3.1 Owners follow from the masks and the consequences** [D]. PWRDN_CON has no mask and a single meaningful bit, but a
whole-word store also writes every reserved bit: one owner (the core-B manager) with RMW inside its own serialised code. SYS_REG3 decides
the next boot's path ([A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](04-sys-reg-boot-markers.md)): one writer (the reboot path). The flow registers (PWRMODE_CON, WAKEUP_CFG*, *_CNT, SOFT_CON,
GPIO_*_INT_*) can freeze the chip ([A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](03-sleep-flow.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**: no writer until a sleep manager exists. SOFTRST_CON bits 0-2 reset PMU-SRAM's controller, GPIO2 and the GRF, which cuts power or every pin
([A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](05-pd-pmu-soft-resets.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**: no writer, except bit 3 for PVTM. Core B must not power itself or core A off: none.

> ⚠ **Can make the player unusable until reset:** the flow's bits can freeze the chip with nothing left that wakes it, the watchdog included. Holding Power for about 8 s cuts the power and restarts the player.

**3.2 Boot reads before writes** [D]: PWRDN_ST (PD_HIGH state; the loader leaves it **on** [M M3]), INT_ST (wake reasons; all 0
after a power-on), SYS_REG0-3 (marker and survival words) are read and saved before anything overwrites them; these are evidence for the
reset-cause inference ([B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md)).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020501-1 | PWRDN_CON has no write mask (a whole-word store rewrites every bit), SYS_REG3 steers the next boot (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), the flow registers can freeze the chip and SOFTRST_CON bits 0-2 cut power or pins: each group is safe only with one named writer (PD_HIGH switch: PWRDN_CON/ST, INT_CON/INT_ST bits 2 and 6; reboot path: SYS_REG3; a future sleep manager: PWRMODE_CON, WAKEUP_CFG*, *_CNT, SOFT_CON, GPIO_*_INT_*; nobody: SOFTRST_CON bits 0-2, bit 3 the PVTM driver; core B: none) | § 3.1 | RAM 0 · code 0 · cycles 0 · battery 0 (an ownership table checked at build time) [D] | a second PWRDN_CON writer undoes a power request; any other second writer risks power-off, freeze or a changed boot path | SETTLED (forced by F.020501-11, -13, -19, -20); the owners WORKING | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md); C1.00.06 Block ownership table |
| R.020501-2 | PWRDN_ST, INT_ST and SYS_REG0-3 are the only reset-cause evidence the PMU keeps and the first PMU write can destroy it: they are evidence only if read and saved at entry before any PMU write | § 3.2 | RAM ≈ 24 B (six words) · code ≈ 20 B · cycles ≈ 6 × 2 pclk once per boot · battery 0 [D] | reset-cause evidence lost | SETTLED (forced by § 3.2) | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md); [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) |
| R.020501-3 | One store on the PD_PMU bus (0x5000_0000-0x5003_FFFF) can power the player off, freeze it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) or send the next boot to MaskROM (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), with no lock or privilege check, and a DMA descriptor can reach it too: the bus is safe only if no code outside the kernel can form its addresses and DMA validation refuses it as a target | F.020501-24 | RAM 0 · code ≈ 8 B (one extra range in the validator) · cycles ≈ 2-3 per validated descriptor · battery 0 [D] | one store reaches power-off, freeze or MaskROM boot ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | SETTLED (forced by F.020501-11, -13, -19, -20, -24) | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; C5.00.01 What the silicon enforces |
| R.020501-4 | The flow registers freeze the chip and SOFTRST_CON bits 0-2 (which reset whole PD_PMU blocks) cut power or pins on one store (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), and the AP30 probably cannot use the low-power flow: PWRMODE_CON, SOFT_CON, the wake registers and SOFTRST_CON (except PVTM) are safe only with no run-time writer | [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](03-sleep-flow.md), [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](05-pd-pmu-soft-resets.md) | RAM 0 · code 0 · cycles 0 · battery: forgoes the sleep flow (unusable anyway) [D] | freeze until the 8 s cut, power-off: a frozen or switched-off player ⚠ **Can make the player unusable until reset:** a frozen chip has nothing left that wakes it, the watchdog included. Holding Power for about 8 s cuts the power and restarts the player. | SETTLED (forced by F.020501-13, -15, -20) | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md); C4.05.01 State machine |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020501-1 | INT_ST read with unknown clear semantics | treat bits as events only after T.02.184-W; until then record them once at boot | T.02.184-W |
| E.020501-2 | PD_PMU APB slower than assumed (PMU on a low clock) | poll loops on PWRDN_ST bounded in µs from the timer, not in iterations | T.02.185-W |
| E.020501-3 | Brown-out of VD_PMU near an empty battery | PMU, GRF, GPIO2 lose state → POWERHOLD released → off; handled by the power-fault rules | C10.01.01 Brown-out |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020501-1 | INT_CON bit 2 (PD_HIGH change interrupt) instead of polling | none in time (1.4-5 µs switch) | RAM 0 · code ≈ 40-60 B (an interrupt path) · cycles: an interrupt entry/exit per switch · battery 0 | not worth it | - | rejected by C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag: the switch is shorter than the interrupt path |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020501-1 | the kernel's reset-survival words in SYS_REG0-2 | stray store | checksum in the record | ignore the record | magic + CRC; [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](04-sys-reg-boot-markers.md) |
| C.020501-2 | sleep-flow timing | *_CNT set to 0 or huge: flow too short (unstable crystal/PLL → crash on wake) or very long wake | - | - | only a sleep manager writes them, with validated values |
| C.020501-3 | wake behaviour | WAKEUP_CFG* / GPIO_*_INT_CON changed: spurious wake or no wake | - | - | sleep manager only |

## 8. Protection and security
The PMU holds three of the chip's most dangerous single stores: SOFTRST_CON bit 1 (power-off on battery, [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](05-pd-pmu-soft-resets.md)), PWRMODE_CON bit 0
(freeze, [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](03-sleep-flow.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** and SYS_REG3 (next boot into MaskROM USB or FW2, [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](04-sys-reg-boot-markers.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; none has a lock or a privilege check [V TRM]. They
are reachable by K3 code and by a DMA descriptor that targets the PMU bus. Defence: never-mapped set, DMA exclusion of
0x5000_0000-0x5003_FFFF, single owners, idle audit of PMU_PWRDN_CON and PMU_SYS_REG3 against shadows ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md) F.020408-9, detection).
Cost: zero at run time beyond confinement.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| How are INT_ST / GPIO_*_INT_ST cleared? | T.02.184-W | with INT_CON bit 2 set, a PD_HIGH change sets INT_ST bit 2; writing 1 to bit 2 (or a second read) clears it: write-1-to-clear or clear-on-read, whichever the second read shows | the bit never clears (a live state, not an event) | whether INT_ST can carry wake reasons across a boot |
| Is the PD_PMU APB slower than the PD_LOGIC APB? | T.02.185-W | 10,000 loads of GPIO2_EXT_PORT vs GPIO0_EXT_PORT at 48 MHz within 20 % | GPIO2 much slower (the PD_PMU bus runs on a slower or divided clock; check SOFT_CON) | poll costs on GRF/PMU/GPIO2 |



## 10. Cross-links
- Up: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains), [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) (address map), [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../../physics/01-cmos-and-logic/05-power-gating-and-retention.md) (power gating).
- Down: [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](02-pd-high-switching.md), [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](03-sleep-flow.md), [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](04-sys-reg-boot-markers.md), [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](05-pd-pmu-soft-resets.md), [A2.05.06 PVTM: the on-chip ring-oscillator monitor](06-pvtm.md); [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) (ownership), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (dangerous registers),
  [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) (no cause register).
- Sideways: [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md) (CRU, the other masked block), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) (GRF, PD_PMU neighbour), [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md) (GPIO2 interrupts and wake),
  [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) (DMA reachability).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T10, stock-V1.7.8, munix@8e4d7b4, REC:T40.
