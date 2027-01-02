# A2.04.03 Clock tree, selects and dividers: which clock follows which source

> A2.04.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How every clock of the RKNanoD is derived and, therefore, **which clocks change when the core clock changes**. Answer: the 24 MHz
crystal feeds the PLL and a crystal divider; a glitch-free mode mux picks one of them as **PLL_MUX_CLK**, and every clock that "selects
PLL" takes PLL_MUX_CLK, not the PLL itself. Both cores' clocks are PLL_MUX_CLK (or the USB PHY's 480 MHz) divided by 1-8; the PD_LOGIC
AHB runs at core A's clock and the APB at core A's clock ÷ 1/2/4/8; the PD_HIGH bus follows core B's clock. So slow mode, the crystal
divider or a core-A divider change moves **every** PLL-selected peripheral and every pclk-counting block (watchdog, I2C, PWM, timers on
pclk) at the same instant. Only clocks on the **24 MHz select**, the **ACODEC PLL** or the **USB PHY** survive unchanged. Facts SETTLED
([V] TRM fig. 3-2..3-4, ch3.7; [M] T10); rule WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020403-1 | The tree (table-verified form below, § 3.1): xin24m → {24M consumers; ÷(MODE_CON[13:8]+1); APLL}; MODE_CON[0] (glitch-free) selects crystal/div (0, slow) or APLL (1, normal) = **PLL_MUX_CLK**; USB PHY 480M → MODE_CON[4] (0 = 24M, 1 = PHY) = usb480m; ACODEC PLL → MODE_CON[5] (0 = 24M, 1 = ACODEC PLL) = clk_acodec_pll | [V] | TRM-RKNanoD-1.0 fig. 3-2..3-4 (pp. 21-23), ch3.7 |
| F.020403-2 | Core A: PLL_MUX_CLK or usb480m (CLKSEL0[3]) → gate G0_0 → ÷(CLKSEL0[2:0]+1) → G0_1 hclk_sys_core / fclk_sys_core; ÷(CLKSEL0[6:4]+1) → stclk_sys_core (SysTick reference); G0_3 hclk_logic_pre (PD_LOGIC AHB); ÷2^CLKSEL1[9:8] → G0_4 pclk_logic_pre (APB); G0_6 / G0_13 hclk_pmu_pre / pclk_pmu_pre (PD_PMU bus) | [V] | TRM-RKNanoD-1.0 fig. 3-2, ch3.7 |
| F.020403-3 | Core B: PLL_MUX_CLK or usb480m (CLKSEL0[15]) → ÷(CLKSEL0[14:12]+1) → G0_2 hclk_cal_core / fclk_cal_core (core B, PD_HIGH bus); ÷(CLKSEL0[10:8]+1) → stclk_cal_core | [V] | TRM-RKNanoD-1.0 fig. 3-2, ch3.7 |
| F.020403-4 | **Everything that "selects PLL" takes PLL_MUX_CLK, the output of the mode mux**, not the PLL | [V] [D] | TRM-RKNanoD-1.0 fig. 3-2 labels |
| F.020403-5 | Bus clocks derive from core A's clock: hclk_logic = core A clock; pclk_logic = core A clock ÷ 1, 2, 4 or 8 | [V] [M] | CLKSEL1 · APB = 24 MHz at 48 MHz |
| F.020403-6 | In normal mode `pclk_pmu_pre` branches off the pclk_logic_pre divider output and `hclk_pmu_pre` off the system-core divider output: the GRF/PMU/GPIO2 APB runs at the PD_LOGIC APB frequency (50 MHz with stock's 200 MHz ÷ 4) | [V] [D] | TRM-RKNanoD-1.0 figure · reading of the nets |
| F.020403-7 | The PD_HIGH bus clock (`hclk_high_pre`) is derived from core B's `fclk_cal_core` | [V] | TRM-RKNanoD-1.0 fig. 3-4 p. 23 |
| F.020403-8 | SRAM clocks in PD_LOGIC follow the system core's hclk | [V] [M] | TRM-RKNanoD-1.0 fig. 3-2/3-3 · REC:T10 |
| F.020403-9 | I2S1: PLL_MUX_CLK or clk_acodec_pll (CLKSEL3[15]) → G1_0 → ÷(CLKSEL3[6:0]+1) → CLKSEL3[9:8]: 0 div, 1 frac (G1_1, FRACDIV_CON1), 2 clk_12m → G1_3 clk_i2s1 → I2S1; CLKSEL3[12] picks clk_i2s1 or 12M → G1_2 → I2S1 clock-out pin. I2S0: same with CLKSEL4, G1_4/5/6, FRACDIV_CON0, no clock-out select | [V] | TRM-RKNanoD-1.0 fig. 3-3, ch3.7 |
| F.020403-10 | SDMMC: PLL_MUX_CLK or 24M (CLKSEL7[7]) → G1_8 → ÷(CLKSEL7[4:0]+1); EMMC: CLKSEL7[15], [12:8], G1_9 | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020403-11 | SPI0/1: CLKSEL8, G1_10/11. SFC: CLKSEL10[15], [12:8], G0_8. EBC dclk: PLL or usb480m (CLKSEL5[8]), ÷(CLKSEL5[7:0]+1), G1_7 | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020403-12 | UART0: CLKSEL9[15], [13:8], G1_12. UART1: CLKSEL9[7:6] = PLL / 24M / usb480m, [5:0], G1_13. UART2: CLKSEL10[7], [5:0], G1_14. UART3: CLKSEL11[15], [13:8], G2_0. UART4/5: CLKSEL12, G2_1/G2_2 | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020403-13 | SARADC: 24M ÷(CLKSEL6[7:0]+1), G0_10 (reset 750 kHz). TIMER0/1: 24M or pclk_logic (CLKSEL2[7] / [15]), ÷(CLKSEL2[4:0]+1) / ([12:8]+1), G0_11 / G0_12 | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020403-14 | ACODEC: 24M → G0_14 → clk_acodec. USB PHY: 24M → G0_7 → clk_usbphy (PHY reference). clk_12m = 24M/2. Test out: CLKSEL11[7:5] source, [4:0] divider, G1_15 | [V] | TRM-RKNanoD-1.0 fig. 3-3, ch3.7 |
| F.020403-15 | PVTM: ring oscillator → ÷ (GRF PVTM_CON0) → G5_10 clk_pvtm; PMU clock: 24M, 24M/div (GRF PVTM_CON2) or PVTM (PMU_SOFT_CON) | [V] | TRM-RKNanoD-1.0 fig. 3-3 |
| F.020403-16 | Fig. 3-3 names `grf_dll_con0[4]` and `grf_dll_con2[0]` for PVTM-related dividers; no GRF register has these names; they line up with PVTM_CON0 (divider) and PVTM_CON2 (24 MHz divider) | [V] [D] | — |
| F.020403-17 | Fractional divider: f_out = f_in · num / den; the denominator must be ≥ 20 × the numerator; usable only for low frequencies such as I2S | [V] | TRM-RKNanoD-1.0 ch3.5, ch3.10.2 |
| F.020403-18 | Stock takes the audio master clock from the integer ACODEC PLL path, not the fractional divider | [V] | stock-V1.7.8 |
| F.020403-19 | Arm requires FCLK ≥ 2.5 · STCLK for the SysTick reference (one reading of DDI 0337H ch8.2.2); a second reading of ch6 gives "STCLK must stay below half of FCLK, so the divider must give at least 3"; both give CLKSEL0[6:4] ≥ 2 (÷3) | [V] | ARM-DDI0337H ch8.2.2, ch6 |
| F.020403-20 | usb480m exists only while the USB PHY runs | [V] | TRM-RKNanoD-1.0 CRU selects |
| F.020403-21 | The crystal-divided mode covers 24 MHz down to 375 kHz (÷64); stock uses it at or below 24 MHz | [V] | TRM-RKNanoD-1.0 MODE_CON [13:8] · stock-V1.7.8 |
| F.020403-22 | The test-clock output (CLK_OBS) can be muxed onto GPIO2_3, which on the AP30 is the charger "full" status input (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [V] | TRM-RKNanoD-1.0 GRF mux · NOTES:hardware |



## 3. Derivation
**3.1 The tree as a picture** [V TRM fig. 3-2..3-4 as far as figures and registers agree]:
```
 xin24m ──┬──────────────────────────────── 24M consumers (timers, SARADC, UART/SD/SPI "24m" selects, PMU, USB PHY ref, clk_12m)
          ├─> /(MODE_CON[13:8]+1) ─┐
          │                         ├─ MODE_CON[0] (glitch-free) ──> PLL_MUX_CLK      0 = slow (crystal/div), 1 = normal (PLL)
          └─> APLL ─────────────────┘
 USB PHY 480M ── MODE_CON[4] ──> usb480m          ACODEC PLL ── MODE_CON[5] ──> clk_acodec_pll
 PLL_MUX_CLK | usb480m ─ CLKSEL0[3] ─ G0_0 ─ /(CLKSEL0[2:0]+1) ─┬─ G0_1 hclk/fclk_sys_core (core A)
                                                                ├─ /(CLKSEL0[6:4]+1) stclk_sys_core
                                                                ├─ G0_3 hclk_logic_pre (PD_LOGIC AHB, SRAM clocks)
                                                                ├─ /2^CLKSEL1[9:8] ─ G0_4 pclk_logic_pre (APB)
                                                                └─ G0_6 / G0_13 hclk_pmu_pre / pclk_pmu_pre (PD_PMU bus)
 PLL_MUX_CLK | usb480m ─ CLKSEL0[15] ─ /(CLKSEL0[14:12]+1) ─┬─ G0_2 hclk/fclk_cal_core (core B, PD_HIGH bus)
                                                            └─ /(CLKSEL0[10:8]+1) stclk_cal_core
```

**3.2 Who follows a core-A clock change** [D from F.020403-2..-14]:

| Consumer | Source options | Follows slow mode / MODE_CON[13:8] | Follows a core-A divider change |
|---|---|---|---|
| core A, PD_LOGIC AHB, SYSRAM0/1 clocks | PLL_MUX_CLK | yes | yes |
| APB (WDT, I2C SCL, PWM, GPIO debounce, TIMER on pclk select) | core A ÷ 2^k | yes | yes |
| GRF / PMU / GPIO2 bus (F.020403-6) | core A / APB path | yes | yes |
| core B, PD_HIGH bus, HIGHRAM | PLL_MUX_CLK ÷ (m+1) | yes | no (own divider) |
| SD hosts, SPI, UARTs, SFC, EBC on the PLL select; I2S on the SoC-PLL path | PLL_MUX_CLK | yes | no |
| the same blocks on the 24M select; SARADC; TIMER on 24M; PMU counters; USB PHY reference; ACODEC | 24 MHz | no | no |
| I2S1 on the ACODEC PLL | clk_acodec_pll | no | no |
| UART1 / EBC on usb480m | USB PHY | no (dies if the PHY stops) | no |

**3.3 Derived clocks** [D]:
- APB: f_p = f_core / 2^k (k = CLKSEL1[9:8]); the watchdog timeout 2^(16+TORR)/f_p changes by 2^Δk on every APB change ([A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md)).
  In slow mode at 375 kHz with APB ÷8, pclk = 46.9 kHz (64× below the 3 MHz that ÷8 gives from 24 MHz). A watchdog programmed for a
  50 MHz APB then runs 50 MHz / 46.9 kHz ≈ **1,067×** longer (TORR 13: 10.7 s → 3.2 h); the factor is 133× only with APB ÷1 at
  375 kHz (pclk 375 kHz). Either way the watchdog is useless in the 375 kHz setting unless it is re-armed for the slow pclk.
- SysTick reference: stclk = f_core/(CLKSEL0[6:4]+1), reset ÷4; F.020403-19 requires ÷ ≥ 3; the reset value satisfies it ([A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md)).
- SD clock: f_ciu = PLL_MUX_CLK/(CLKSEL7 div+1) or 24 MHz/(div+1); the host's own CLKDIV divides further ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../18-mshc/04-clocking-and-low-power.md)). On the PLL select a
  core-clock change moves the card clock, so **storage takes the 24M select or holds a lock against frequency changes**.
- Fractional divider jitter: the output is a pulse-swallowed clock whose edges jitter by up to one input period 1/f_in: 2 ns at
  f_in = 491.52 MHz, 42 ns at 24 MHz: unusable for a hi-fi audio master clock; hence the integer ACODEC PLL path (F.020403-18; C7.01.02 PLL chain and exact rates).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020403-1 | A peripheral on the PLL select sees every PLL or mode-mux change (its clock follows `PLL_MUX_CLK`, F.020403-4); only the 24M select and the ACODEC PLL keep a clock through core-clock changes | F.020403-4; § 3.2 | 0 on the 24M select; on the PLL select: the quiesce or lock around each change (≈ one transfer time of latency) [D] | UART framing errors, SD CRC errors or lost commands, audio pitch jumps | SETTLED (forced by F.020403-4) | C4.01.01 clock handler (re-time and quiesce list); B5.01.01/02 |
| R.020403-2 | UART1 (Bluetooth) and the SD hosts lose framing or data if their source clock moves mid-transfer: on the 24M select they are immune to core-clock changes; on the PLL select a change must wait for the end of the transfer | § 3.3 | UART1: 0 (24M select; 1.5 MBd exact, 115,200 Bd +0.16 %); SD: card clock limited to 24 MHz on the 24M select (vs 36-50 MHz from the PLL) or a lock held for the transfer [D] | Bluetooth garbage; card errors mid-transfer | SETTLED (forced by F.020403-4, -10, -12) | B5.01.14 door op 14 BT power and UART1; B5.01.05 door op 5 MSHC host; C6.01 block layer (transfer lock) |
| R.020403-3 | The SysTick reference dividers CLKSEL0[6:4] (core A) and [10:8] (core B) must give ÷3 or more (STCLK < FCLK/2.5); the reset value ÷4 satisfies it | F.020403-19 | 0 (reset value kept) [D] | SysTick reference out of the core's specification | SETTLED (forced by F.020403-19) | B3.02.01 first set-up: clocks; B5.01.01 |
| R.020403-4 | usb480m exists only while the USB PHY runs (F.020403-20): a core, the bus or any block clocked from it stops when the PHY suspends | F.020403-20 | 0 [D]; using usb480m would cost the PHY's mA-class power | clock death when the PHY suspends ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) | SETTLED (forced by F.020403-20) | B5.01.01 (never a core source); C9.02 USB session for UART1/EBC uses |
| R.020403-5 | The test-clock output CLK_OBS can be muxed onto GPIO2_3, which on the AP30 is driven by the charger status output: muxing it drives a clock against that output, so GPIO2_3 stays an input (its CLK_OBS mux function is never selected) | F.020403-22 | 0 [D] | a clock driven against the charger status output: the charger status can't be read, and the pad fights the charger's output (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** a clock driven against the charger's status output can damage that output or the pad for good. | SETTLED (forced by F.020403-22) | B3.02.04 first set-up: pins and board lines; B5.01.10 pin function (never muxed) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020403-1 | MODE_CON[0] set to slow while peripherals run on "PLL" | every PLL_MUX_CLK consumer drops to 24/(n+1) MHz; only inside the change procedure with those consumers quiesced | - |
| E.020403-2 | crystal divider raised to ÷64 (375 kHz) | everything on PLL_MUX_CLK crawls; APB ÷8 → 47 kHz; WDT period ×64; time base from a 24M-select timer only | - |
| E.020403-3 | APB divider changed | WDT, I2C SCL and TIMER on pclk change speed (the UARTs take the PLL, 24M or usb480m select, not pclk); dependants re-timed by the clock manager (munix@8e4d7b4:soc/rknanod/clk/include/munix/rk_clk.h lists VOP timing, PWM, WDT) | - |
| E.020403-4 | UART1 pointed at usb480m with the PHY suspended | UART stays busy (no clock) expected | T.02.157-W |
| E.020403-5 | Core B divider changed while core A reads HIGHRAM | the PD_HIGH bus follows core B's clock (F.020403-7); the access slows, no error | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020403-1 | Core A from the crystal in slow mode (24/(n+1) MHz) when only I2S DMA runs, PLL off | lowest core power without the PLL (≈ 2 mW PLL + clock-tree share, [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) § 3.4) | valid only when every running peripheral is on the 24M select or the ACODEC PLL; every derived clock re-derived; policy in C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches | medium | R.020403-1, -2 | pending in C4.01.05 PLL-off playback (only with every running peripheral on the 24M select; I2S hold margin at 24 MHz ≈ 1.1×, so not at 192 kHz) |
| O.020403-2 | Smallest allowed APB divider ratio for register-heavy drivers | APB access ≈ 2·(f_h/f_p) core cycles; a lower ratio shortens each access in core cycles (wall time ≈ 80 ns only at the measured ratios) | pclk consumers re-timed | medium | [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) | adopted by C4.01.02 core clock regime (PV-36: pclk 36 MHz; APB access = 2·k core cycles, A2.04.09 D8) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020403-1 | SD data, panel transfer, UART bytes | a PLL_MUX_CLK step mid-transfer on a PLL-selected peripheral | CRC / timeout / framing errors | retry | R.020403-1, -2; [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md) |
| C.020403-2 | watchdog period, SysTick, I2C speed | APB/system divider changed without re-deriving the pclk counters | resets with no fault record; I2C NACKs | re-derive | notification in C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen |

## 8. Protection and security
The selects are as dangerous as the gates: K3 code moving a consumer to usb480m or to slow mode, or driving CLK_OBS onto GPIO2_3,
reaches clock death, silent mis-timing or electrical contention with the charger ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md), C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defence: only the clock manager
writes CLKSEL/MODE_CON ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)). Cost: none beyond confinement.

> ⚠ **Can make the player unusable until reset:** a consumer moved to a dead clock source (clock death) leaves a player that looks dead, and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does MODE_CON[4] usb480m with the PHY off stop a consumer? | T.02.157-W | UART1 on usb480m (CLKSEL9[7:6] = 2) with the PHY suspended: a byte never leaves, USR.BUSY stays set | the byte goes out (usb480m falls back to 24M with the PHY off) | R.020403-4's strength; class C list in [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md) |



## 10. Cross-links
- Up: [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../../physics/03-clocks-and-oscillators/03-clock-trees-and-dividers.md) (clock trees and dividers), [A2.04.01 CRU registers and write-mask semantics](01-registers.md), [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md).
- Down: [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) (clock domains by consumer), [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md), C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen (clock-change notification), C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches.
- Sideways: [A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md) (SysTick), [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md) (watchdog clocking), [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) (timers), [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../18-mshc/04-clocking-and-low-power.md) (MSHC clocking), [A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md) (UART1),
  [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) (ACODEC PLL), C7.01.02 PLL chain and exact rates (audio PLL chain), [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) (PVTM), [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) (mux hazards).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T10, stock-V1.7.8.
