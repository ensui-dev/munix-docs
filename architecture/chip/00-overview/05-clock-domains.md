# A2.00.05 Clock domains, by consumer

> A2.00.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** for every clock consumer on the chip, which source drives it, and does it change when the core clock changes?
**Answer:** one 24 MHz crystal feeds three kinds of consumers. (1) Everything on **PLL_MUX_CLK** (the output of the CRU's mode mux,
not the PLL itself): both cores, the PD_LOGIC AHB, the APB (core A clock / 1, 2, 4, 8), the PD_PMU bus, and every peripheral whose
select says "PLL" (SD hosts, SPI, UARTs on PLL select, SFC, EBC, I2S on the SoC-PLL path) — all change at the same instant as the
core clock. (2) Consumers on the **24M select** (TIMER, SARADC, UART/SD/SPI "24m" selects, PMU, USB PHY reference, clk_12m) —
unchanged by core-clock changes. (3) The **ACODEC PLL** (I2S1 master clock) and the **USB PHY 480 MHz** — independent sources.
Outside the SoC, the CS43198 converts on its own 24.576 MHz crystal (a third audio clock domain). So every peripheral that must
keep its rate across a frequency change takes the 24M select or the ACODEC PLL. Status: **SETTLED** (tree [V]);
the core-clock regime is C-3 (T-144).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020005-1 | One crystal input xin24m (24 MHz), one PLL (APLL, "ARM PLL" in register names), a glitch-free mode mux, dividers, two fractional dividers (I2S0, I2S1), gates for every clock | [V] | TRM-RKNanoD-1.0 ch3.1-3.5 |
| F.020005-2 | Mode mux MODE_CON[0]: 0 = slow (crystal / (MODE_CON[13:8]+1)), 1 = normal (APLL) → PLL_MUX_CLK | [V] | TRM-RKNanoD-1.0 fig. 3-2, ch3.7 |
| F.020005-3 | Everything that "selects PLL" takes PLL_MUX_CLK (the mode-mux output), so slow mode or a crystal-divider change moves every such peripheral's clock at the same instant as the cores | [V] [D] | TRM-RKNanoD-1.0 fig. 3-2 labels |
| F.020005-4 | Core A: PLL_MUX_CLK or usb480m (CLKSEL0[3]) → G0_0 → /(CLKSEL0[2:0]+1) → G0_1 hclk/fclk_sys_core; /(CLKSEL0[6:4]+1) stclk_sys_core (SysTick reference); G0_3 hclk_logic_pre (PD_LOGIC AHB); /2^CLKSEL1[9:8] G0_4 pclk_logic_pre (APB); G0_6 / G0_13 hclk/pclk_pmu_pre (PD_PMU bus) | [V] | TRM-RKNanoD-1.0 fig. 3-2..3-4, ch3.7 |
| F.020005-5 | Core B: PLL_MUX_CLK or usb480m (CLKSEL0[15]) → /(CLKSEL0[14:12]+1) → G0_2 hclk/fclk_cal_core (core B and the PD_HIGH bus); /(CLKSEL0[10:8]+1) stclk_cal_core | [V] | — |
| F.020005-6 | The bus clocks derive from core A's clock: hclk_logic = core A clock; pclk_logic = core A clock / 1, 2, 4 or 8 (CLKSEL1[9:8], reset /2); measured APB = 24 MHz at 48 MHz (hclk/2) and 25 MHz at 200 MHz (hclk/8); at T-144 the design keeps pclk at 36 MHz on every core-A point (144/4, 72/2, 36/1: PV-36) | [V] [M] | TRM-RKNanoD-1.0 ch3.7 CLKSEL1 · REC:T10 |
| F.020005-7 | 24M consumers: timers (24M select), SARADC (24M / (CLKSEL6[7:0]+1)), UART/SD/SPI "24m" selects, PMU, USB PHY reference (G0_7 clk_usbphy), ACODEC (G0_14 clk_acodec), clk_12m = 24M/2 | [V] | — |
| F.020005-8 | Per-peripheral selects: SDMMC PLL_MUX_CLK \| 24M (CLKSEL7[7]) G1_8 /(CLKSEL7[4:0]+1); EMMC CLKSEL7[15], [12:8], G1_9; SPI0/1 CLKSEL8, G1_10/11; SFC CLKSEL10[15], [12:8], G0_8; EBC dclk PLL \| usb480m (CLKSEL5[8]) /(CLKSEL5[7:0]+1) G1_7; UART0 CLKSEL9[15], [13:8], G1_12; UART1 CLKSEL9[7:6] = PLL / 24M / usb480m, [5:0], G1_13; UART2 CLKSEL10[7], [5:0], G1_14; UART3 CLKSEL11[15], [13:8], G2_0; UART4/5 CLKSEL12, G2_1/G2_2; TIMER0/1 24M \| pclk_logic (CLKSEL2[7]/[15]), /(CLKSEL2[4:0]+1 / [12:8]+1), G0_11/G0_12; test out CLKSEL11[7:5] source, [4:0] div, G1_15 | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020005-9 | I2S1: PLL_MUX_CLK \| clk_acodec_pll (CLKSEL3[15]) → G1_0 → /(CLKSEL3[6:0]+1) → CLKSEL3[9:8]: 0 div, 1 frac (G1_1, FRACDIV_CON1), 2 clk_12m → G1_3 clk_i2s1; CLKSEL3[12] picks clk_i2s1 or 12M → G1_2 → I2S1 clock-out pin. I2S0 the same with CLKSEL4, G1_4/5/6, FRACDIV_CON0 (no clock-out select) | [V] | — |
| F.020005-10 | ACODEC PLL: MODE_CON[5] (0 = 24M, 1 = ACODEC PLL) → clk_acodec_pll; independent of the system PLL; stock keeps I2S running through system PLL changes | [V] [M] | TRM-RKNanoD-1.0 CRU_MODE_CON bit 5, fig. 3-2 |
| F.020005-11 | USB PHY 480 MHz: MODE_CON[4] (0 = 24M, 1 = PHY) → usb480m; a possible source for both cores, EBC and UART1 | [V] | — |
| F.020005-12 | PVTM ring oscillator → /div (GRF) → G5_10 clk_pvtm; PMU clock: 24M \| 24M/div \| PVTM (PMU_SOFT_CON, GRF) | [V] | — |
| F.020005-13 | There is no clock-failure interrupt, no clock monitor and no "PLL lost lock" event; lock is polled (APLL_CON1 bit 10) | [V] | TRM-RKNanoD-1.0 ch3 absence |
| F.020005-14 | Three audio clock domains: S (system PLL: when samples move), I (ACODEC PLL → I2S1 MCLK → SCLK, LRCK: the rate samples are consumed), D (CS43198 MCLK_INT from its own 24.576 MHz crystal: when each sample becomes a voltage) | [V] [D] | TRM-RKNanoD-1.0 · DS-CS43198-DS1156F2 DS1156F2 7.1.7 |
| F.020005-15 | Domain I's long-term accuracy is the SoC crystal's: M7b measured 44.1-192 kHz exact within ±15 ppm (TIMER from the same crystal), except where the PLL setting is off (176.4 kHz at +0.68 % with the stock entry) | [M] | REC:M7b |
| F.020005-16 | Fractional divider: f_out = f_in · num / den with den ≥ 20 · num; pulse-swallowed output jitters by up to one input period (2 ns at 491.52 MHz, 42 ns at 24 MHz): unusable for a hi-fi master clock; stock uses the integer ACODEC PLL path | [V] [D] | TRM-RKNanoD-1.0 ch3.10.2 · NOTES:hardware |
| F.020005-17 | SysTick reference stclk = f_core / (CLKSEL0[6:4]+1) (reset /4); Arm requires FCLK ≥ 2.5 · STCLK, so the divider must be ≥ 3 (n ≥ 2); the reset n = 3 satisfies it | [V] [D] | ARM-DDI0337H ch8.2.2 |

**Consumers by domain** (what a core-clock change does to each) [D from F.020005-3..-12]:

| Consumer | Source today / possible | Follows a core-clock change? | Consequence |
|---|---|---|---|
| Core A, AHB (PD_LOGIC), DMAC1, MSHC hclk, VOP hclk, USB hclk | PLL_MUX_CLK (or usb480m) | yes, by design | VOP timing and DMA suspend orders ([A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) §7) |
| APB (all PD_LOGIC peripherals' pclk) | core A clock / 2^k | yes | WDT period, I2C SCL, PWM on pclk, TIMER on pclk select move with it |
| PD_PMU bus (GRF, PMU, GPIO2) | hclk/pclk_pmu_pre from core A's divider | yes | — |
| Core B, PD_HIGH bus | PLL_MUX_CLK / n (or usb480m) | yes | mailbox/HIGHRAM accesses slower at lower clocks |
| SysTick (both cores) | stclk from the core clock | yes | never a time base ([A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md)) |
| TIMER0/1 | 24M select (or pclk) | no on 24M | kernel time base on 24M ([A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md)) |
| SARADC | 24M / div | no | — |
| SD hosts (ciu clock) | PLL_MUX_CLK \| 24M | on PLL: yes (card clock moves) | storage takes 24M or holds a lock against changes |
| UART1 (Bluetooth) | PLL / 24M / usb480m | on PLL: yes (baud changes) | UART1 on 24M ([A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md)) |
| SPI, SFC, EBC, UART0/2-5 | PLL_MUX_CLK \| 24M (\| usb480m) | on PLL: yes | unused blocks: gated (C1.01.21 Unused blocks: the keep-off policy and the reasons) |
| I2S1 MCLK | clk_acodec_pll via CLKSEL3[15] | no | audio PLL out of any frequency policy |
| USB PHY reference | 24M | no | — |
| CS43198 conversion | its own 24.576 MHz crystal | no (outside the SoC) | [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md) |



## 3. Derivation
**D1. Why peripherals that must keep their rate take the 24M select or the ACODEC PLL.** From F.020005-3 every "PLL"
select sees PLL_MUX_CLK; a frequency change moves PLL_MUX_CLK (factor change in slow mode: to 24 MHz/(div+1) for the lock time;
divider change: instantly) → the peripheral's bit clock changes with it. For a UART that is a baud error (framing errors on the
Bluetooth link), for an SD host a card clock change mid-transfer (legal for SD only between commands), for I2S a pitch change or an
LRCK glitch. Sources not derived from PLL_MUX_CLK (24M, ACODEC PLL, USB PHY) are unaffected. ∎ What would break it: a peripheral
whose only source is PLL_MUX_CLK (then it needs a lock against frequency changes while active, or a notification).

**D2. Why the APB consumers need re-arming.** WDT timeout = 2^(16+TORR) / f_p with f_p = f_core / 2^k: any change of f_core or k
scales the timeout by the same factor; I2C SCL = f_p / divisor likewise (register homes [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md), [A2.15.02 I2C timing: SCL generation and specification compliance](../15-i2c/02-timing-compliance.md)). So the clock
manager must notify these owners on every change (C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen).

**D3. Why the audio PLL stays out of DVFS.** Routing I2S1 MCLK from the system PLL (CLKSEL3[15] = 0) would make every
core-clock change a pitch step or LRCK glitch at the DAC (D1). The ACODEC PLL is independent (F.020005-10), so keeping I2S1 on it
costs nothing and is today's wiring.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020005-1 | Everything "on PLL" follows PLL_MUX_CLK at the instant the core clock changes: a peripheral keeps its rate across core-clock changes only on the 24M select, the ACODEC PLL or the USB PHY clock (else it needs a lock against changes while active) | D1 | RAM 0 · code 0 (one select bit at set-up) · cycles 0 · battery: a 24M-clocked peripheral cannot be slowed with the core; ≈ 0 [D] | baud / card-clock / pitch errors on every frequency change | SETTLED (forced by F.020005-3) | [B3.02.01 First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point](../../startup/04-first-set-up/01-clocks.md); C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores |
| R.020005-2 | An I2S1 master clock taken from the system PLL (CLKSEL3[15] = 0) would step the pitch or glitch LRCK at every core-clock change; only the ACODEC PLL path keeps the audio clock independent | D3; F.020005-10 | RAM 0 · code 0 · cycles 0 · battery 0 (the ACODEC PLL runs for audio anyway) [D] | audible glitch per clock change | SETTLED (forced by F.020005-9, -10) | [B5.01.03 Audio clock: the ACODEC PLL per rate family (door operation 3)](../../startup/07-door-operations/03-audio-clock.md); C7.01.02 PLL chain and exact rates |
| R.020005-3 | Every pclk-derived timing (WDT period, I2C SCL, PWM on pclk, TIMER on pclk select, VOP timing) scales by the same factor as any change of the core clock or the APB divider: each owner must learn of the change and re-arm (the watchdog period raised before a rise, lowered after a fall) | D2 | RAM ≈ 4 B per registered consumer · code ≈ 20-40 B per consumer hook · cycles: a few register writes (≈ 2 pclk each) per consumer per change · battery 0 [D] | watchdog fires early/late; I2C out of spec; panel timing violated | SETTLED (forced by D2); mechanism WORKING in C3.03.05 | C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen; [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md) (re-arms the watchdog inside the switch) |
| R.020005-4 | SysTick's reference follows every core-clock change, so it cannot keep time across a change; TIMER on the 24M select can | F.020005-4, -7, -17 | RAM 0 · code 0 · cycles: a TIMER read costs ≈ 2 pclk (+ the 64-bit read rule, A2.11.02) against a core-private SysTick read · battery 0 [D] | time jumps with frequency | SETTLED (forced by F.020005-4, -7; C-32: TIMER ch1 is the clock) | C3.03.01 The time base: one crystal-locked TIMER channel for both cores; C3.03.03 SysTick's role: wheel sampler while the wheel moves, profiling counter otherwise |
| R.020005-5 | The fractional divider swallows pulses: its output jitters by up to one input period (2 ns at 491.52 MHz, 42 ns at 24 MHz), too much for a hi-fi master clock; an audio master clock must come from an integer path | F.020005-16 | RAM 0 · code 0 · cycles 0 · battery 0 (the integer ACODEC PLL path exists) [D] | jitter up to one input period | SETTLED (forced by F.020005-16) | C7.01.02 PLL chain and exact rates |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020005-1 | PLL factor change (slow mode for the lock time) | all PLL consumers run at 24 MHz/(div+1) meanwhile: SD transfer paused, UART on 24M, DMA of PLL consumers suspended; I2S on the ACODEC PLL keeps running | — |
| E.020005-2 | Core A clocked from usb480m, then PHY suspended | clock death (class C): never select usb480m for a core | T.02.157-W (home [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) |
| E.020005-3 | PLL loses lock silently | no event exists; symptoms only (the fault reaction is C10.02.01) | C10.02.01 PLL loss of lock |
| E.020005-4 | 176.4 kHz with the stock PLL entry | +0.68 % rate error with the stock entry; two PLL settings cover all six rates, 176.4 kHz exact ([A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md)) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020005-1 | Frequency policy on dividers with a fixed PLL (no relock) | cycles: no lock wait (≤ 1500·REFDIV / 24 MHz: 62.5 µs at REFDIV 1 … 375 µs at REFDIV 6) and no slow-mode window; a divider switch costs 0.55-1.4 µs | RAM 0 · code 0 · cycles 0 · battery: fewer frequency steps (core A 144/72/36 only at T-144) | high [V] | R.020005-3 | adopted by C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores (T-144, divider-only switching) |
| O.020005-2 | PLL off, run from 24 MHz when idle (audio keeps its own PLL) | battery: PLL VDDHV ≈ 1 mA typ at VCO 1 GHz (power-down 10 µA) [V prelim]; less at T-144's VCO 432 MHz [D] | RAM 0 · code ≈ 20-40 B · cycles: relock ≤ 1500·REFDIV / 24 MHz on wake (62.5 µs at REFDIV 1, 375 µs at REFDIV 6; whether the 1,500 cycles count before or after REFDIV is not stated, a measured 82 µs at Fref 4 MHz favours counting Fref cycles [D]) · battery: the PLL-on time during relock | medium [V prelim DS table 3-5; D] | all time bases on 24M | pending in C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020005-1 | SRAM contents | core clock raised past 150 MHz before the response cycle is set | none (no ECC) | none | [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) |
| C.020005-2 | a byte on the Bluetooth link / an SD block | UART or SD host on the PLL select during a frequency change | framing error / CRC error | retry | R.020005-1 |

## 8. Protection and security
The CRU is one store away for any native code (class C "clock death" and G "silent corruption", [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md)): clock registers are
as security-relevant as memory. Defence: one clock manager owns the CRU and refuses the dangerous ids ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)); idle audit
against shadows. Residual: detection only.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is the PD_PMU APB slower than the PD_LOGIC APB? | T.02.185-W (home [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md)) | GPIO2_EXT_PORT and GPIO0_EXT_PORT loads within 20 % at 48 MHz | GPIO2 much slower | whether PD_PMU accesses need their own cost figure |
| PLL lock time and the "REF_CLK" of the 1,500-cycle bound | T.02.156-W (home [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md)) | | | lock wait bound |
| Does MODE_CON[4] usb480m with the PHY off stop a consumer? | T.02.157-W (home [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) | | | class C membership |



## 10. Cross-links
- Up: [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../../physics/03-clocks-and-oscillators/01-crystal-oscillators.md) (crystals), [A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](../../physics/03-clocks-and-oscillators/02-plls.md) (PLLs), [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../../physics/03-clocks-and-oscillators/03-clock-trees-and-dividers.md) (clock trees and dividers).
- Down: C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen (clock-change notification), C7.00.02 Clock domains in the sound path (audio clock domains), C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back (clock regime), [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) (register detail), [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) (procedure).
- Sideways: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](04-power-domains.md) (power domains), [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) (audio PLL), [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) (time base).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, DS-CS43198-DS1156F2, REC:M7b, ARM-DDI0337H, REC:T10, munix@8e4d7b4.
