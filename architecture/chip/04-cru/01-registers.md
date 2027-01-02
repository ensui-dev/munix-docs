# A2.04.01 CRU registers and write-mask semantics

> A2.04.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the clock and reset unit (CRU) of the RKNanoD is at register level and how a store to it behaves. Answer: one APB block at
0x4018_0000 with 0x000-0x0F8 in use: one PLL (APLL_CON0-2), the mode mux (MODE_CON), thirteen select/divider registers (CLKSEL0-12),
two fractional dividers, ten gate registers, four soft-reset registers, two unexplained "stick clock" counters and the global soft
reset. Almost every register takes **bits 31:16 as a per-bit write enable for bits 15:0**, so a single store changes only the enabled
bits and two writers of different bits never race; six registers have **no mask** (APLL_CON2, the two FRACDIV_CON, STCLK_CON0/1,
GLB_SRST_FST_VALUE) and need one writer. There is no interrupt, no DMA request, no reset-cause register, no clock monitor and no
PLL-lock event. The CRU is, by inference, not reset by SYSRESETREQ (F.020401-29, [D]). Facts SETTLED ([V] TRM ch3, [M] T10, M13a); rules WORKING. Field meaning of
the PLL lives in [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md), the tree in [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md), the gate/reset ids in [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md), the dangerous fields in [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020401-1 | Base 0x4018_0000, 64 KiB slot; registers at 0x000-0x0F8 | [V] | TRM-RKNanoD-1.0 fig. 2-1 p. 17, ch3.7.1 |
| F.020401-2 | TRM chapter 3: fig. 3-1..3-4 clock tree (pp. 21-23), fig. 3-5 reset tree (p. 24), ch3.6 / 3.10 PLL, ch3.7 registers, fig. 3-7 power-on timing | [V] | TRM-RKNanoD-1.0 ch3 |
| F.020401-3 | IP origin: Rockchip CRU with a PLL of the `pll_rk3036` family, with RKNanoD differences (power-down is APLL_CON1 bit 14 here, bit 13 on the Linux family; VCO floor 400 MHz here, Linux tables ≥ 800 MHz) | [S] | — |
| F.020401-4 | Bus: PD_LOGIC APB; register access through `pclk_logic`; the CRU's own logic runs on the 24 MHz crystal / PLL | [V] | TRM-RKNanoD-1.0 fig. 3-2, table 5-1 |
| F.020401-5 | No interrupt line and no DMA request belong to the CRU; the PLL lock is polled (APLL_CON1 bit 10) | [V] | TRM-RKNanoD-1.0 table 2-1, 2-2, ch3.10.1 |
| F.020401-6 | One register access costs ≈ 2 pclk (+ ≤ 1 hclk) = 2·k core-A cycles for pclk = hclk/k: 4.12 core cycles at 48 MHz / APB ÷2 (2.06 pclk), 15.5 at 200 MHz / APB ÷8 (1.94 pclk); both are ≈ 80-85 ns only because pclk ≈ 24-25 MHz in both runs; at T-144 with pclk 36 MHz ≈ 56 ns = 8 core cycles [D] | [M] [D] | REC:T10 2026-12-21/22 (rows A, H8) |
| F.020401-7 | **Write mask**: on masked registers bits 31:16 are write-only enables; a store changes bit n (n ≤ 15) only if bit n+16 is 1; bits with enable 0 keep their value | [V] | TRM-RKNanoD-1.0 ch3.7 (each masked register's "write_mask" row) |
| F.020401-8 | APLL_CON0 0x00, reset 0x0000_4064, masked: 15 `bp` (bypass), 14:12 `postdiv1`, 11:0 `fbdiv` | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-9 | APLL_CON1 0x04, reset 0x0000_1042, masked: 15 `rstmode` (0 internal, 1 software reset), 14 `power_down`, 13 reserved, 12 `dsmpd` (1 = integer mode), 10 `lock` (RO), 8:6 `postdiv2`, 5:0 `refdiv` | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-10 | APLL_CON2 0x08, reset 0x0000_0001, **no mask**: 27 `fout4phasepd`, 26 `foutvcopd`, 25 `foutpostdivpd`, 24 `dacpd`, 23:0 `frac`; any store writes the whole word | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-11 | MODE_CON 0x10, reset 0, masked: 13:8 `div_con_24m` (slow clock = 24 MHz/(n+1)), 5 `acodec_pll_sel`, 4 `usb480m_sel`, 0 `apll_work_mode` (0 slow, 1 normal) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-12 | CLKSEL0 0x14, reset 0x0000_0331, masked: 15 `cal_core_src` (0 PLL, 1 usb480m), 14:12 `cal_core_div`, 10:8 `cal_stclk_div`, 6:4 `sys_stclk_div`, 3 `sys_core_src`, 2:0 `sys_core_div` | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-13 | CLKSEL1 0x18, reset 0x0000_0100, masked: 9:8 `pclk_logic_div` (0 ÷1, 1 ÷2, 2 ÷4, 3 ÷8) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-14 | CLKSEL2 0x1C, reset 0, masked: 15 timer1 src (0 24M, 1 pclk), 12:8 timer1 div, 7 timer0 src, 4:0 timer0 div | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-15 | CLKSEL3 0x20, reset 0x0000_0007, masked: 15 i2s1 PLL (0 SoC PLL, 1 ACODEC PLL), 12 i2s1_out (0 clk_i2s1, 1 12M), 9:8 i2s1 src (0 div, 1 frac, 2 12M), 6:0 div. CLKSEL4 0x24 (reset 7): same for I2S0 without the out select | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-16 | CLKSEL5 0x28 (reset 0xF): 8 EBC dclk src (PLL / usb480m), 7:0 div. CLKSEL6 0x2C (reset 0x1F): 7:0 SARADC div (24M/(n+1); reset 24/32 = 750 kHz) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-17 | CLKSEL7 0x30 (reset 0x0707): 15 emmc src (0 PLL, 1 24M), 12:8 emmc div, 7 sdmmc src, 4:0 sdmmc div. CLKSEL8 0x34 (0x0707): 15 spi1 src, 13:8 div, 7 spi0 src, 5:0 div | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-18 | CLKSEL9 0x38 (0x0707): 15 uart0 src, 13:8 div; 7:6 uart1 src (0 PLL, 1 24M, 2 usb480m), 5:0 div. CLKSEL10 0x3C (0x0307): 15 sfc src, 12:8 div; 7 uart2 src, 5:0 div | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-19 | CLKSEL11 0x40 (0x0700): 15 uart3 src, 13:8 div; 7:5 test-clock source (0 acodec, 1 pvtm, 2 sys_core, 3 cal_core, 4 sdmmc, 5 pclk_logic, 6 i2s0, 7 i2s1), 4:0 test div. CLKSEL12 0x44 (0x0707): 15 uart5 src, 13:8 div; 7 uart4 src, 5:0 div | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-20 | CLK_FRACDIV_CON0 0x50 (I2S0) and CON1 0x54 (I2S1), reset 0x0BB8_EA60, **no mask**: 31:16 numerator, 15:0 denominator (reset 3000/60000 = 1/20) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-21 | CLKGATE0..9 at 0x80-0xA4, reset 0 (all clocks **on**), masked, 1 = clock off; ids in [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-22 | SOFTRST0..3 at 0xC0-0xCC, reset 0, 0, 0, **0x4**, masked, 1 = held in reset; the reset value holds core B (SOFTRST3 bit 2) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-23 | STCLK_CON0 0xE0, reset 0x0000_0001, no mask: 23:0 "system core stick clk counter"; STCLK_CON1 0xE4 the core-B counterpart by name; purpose undocumented | [V] [U] purpose | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-24 | GLB_SRST_FST_VALUE 0xF4, reset 0, no mask: writing **0xFDB9** to 15:0 asserts the global soft reset `glb_srstn`, self-cleared by hardware | [V] | TRM-RKNanoD-1.0 ch3.4, ch3.10.3, register text |
| F.020401-25 | GLB_CNT_TH 0xF8, reset 0x0000_0064: 31:16 WO write mask, 9:0 `glb_rst_cnt_th` "global soft reset counter threshold" (100 cycles) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-26 | Registers **absent** (checked in ch3.7): a reset-cause / reset-status register (RK3288 has CRU_GLB_RST_ST), a second global reset variant, a watchdog-reset-type select, a PLL lock interrupt, a clock monitor, DPLL/CPLL/GPLL | [V] absence | TRM-RKNanoD-1.0 ch3.7 |
| F.020401-27 | The application note (ch3.10 A) names CRU_DPLL_CON*/CPLL/GPLL registers that the chip does not have (copied from a larger chip) | [V] | TRM-RKNanoD-1.0 ch3.10 A |
| F.020401-28 | The CRU cannot gate or reset itself; it is reset only by NPOR, the watchdog reset and the global soft reset (it is not in the "except GRF and GPIOs" list) | [V] | TRM-RKNanoD-1.0 ch3.4, fig. 3-5 |
| F.020401-35 | Measured across the global soft reset (0xFDB9), the watchdog reset and MUNIX's reset request: the GRF, pin functions, GPIO2 levels and PMU_SYS_REG0-2 are kept (home: [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) F.020012-21); the CRU itself was not read in that run, so F.020401-28's "reset by the watchdog and the global soft reset" and F.020401-29 stay unmeasured. A later run read no CRU register either; it found core B held after the global soft reset and after the watchdog reset, which fits F.020401-28 (core B's reset asserted at its reset value), and core B running on over the reset request, which fits F.020401-29 (REC:T39) | [M REC:T40 2027-01-01, one unit]; [M REC:T39] (core B) | REC:T40 · REC:T39 |
| F.020401-29 | SYSRESETREQ does not reset the CRU: a restarted image finds whatever the previous image left. This is inferred from a failed reboot in the M13a run (its record names it the likely cause, not a measurement) and from the stock firmware restoring CRU reset values before it reboots (stock's own pre-reboot restore covers clocks, soft resets and pins but not the USB PHY: its reboot into loader USB mode leaves the PHY suspended (it wakes the PHY only on its MaskROM branch), the GRF outlives the reset and the loader does not wake it, so the stock command gives a black screen and no loader on USB, a stock defect [V stock V1.7.8] + [M, device V1.8.3, 3 of 3]); stock and the loader write AIRCR = 0x05FA0007 (VECTRESET + SYSRESETREQ, and DDI 0337G warns VECTRESET in the same write may clear SYSRESETREQ before the system sees it), MUNIX writes SYSRESETREQ alone (0x05FA0004). Measured since: SYSRESETREQ leaves the peripheral blocks as they were and core B runs on over it, so core B's CRU reset, asserted at the CRU's reset value, stayed released (REC:T39); no CRU register itself was read, so a canary test (a CRU bit set, AIRCR 0x05FA0004, read at entry) still decides the rest | [D]; [D from M REC:T39] (core B's reset bit); [V stock V1.7.8] + [M] (stock PHY defect) | REC:M13a · REC:T39 · stock-V1.7.8 · ARM-DDI0337G p. 8-24/8-25 |
| F.020401-30 | In the chip's sleep mode VD_LOGIC is cut, and the CRU (a PD_LOGIC block) loses its configuration | [V] [D] | TRM-RKNanoD-1.0 table 5-1 |
| F.020401-31 | The PLL lock counter's initial value is said to be `CRU_GLB_CNT_TH[31:16]`, but those bits are the write-only mask of GLB_CNT_TH in the register table, whose only field (9:0) is the global-reset wait counter: the TRM contradicts itself | [V] both | TRM-RKNanoD-1.0 ch3.10.1 vs ch3.7 |
| F.020401-32 | The global soft reset is called "first global software reset", implying a second one that does not exist on this chip | [V] | — |
| F.020401-33 | No SoC block has a documented privilege or access check (documented: no per-block check), and none refused an unprivileged read on the device, the CRU included (writes to the CRU were not tried) [M REC:T34]: any code on either core that can form 0x4018_00xx can write every CRU register **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | [V] [M] | TRM-RKNanoD-1.0 (absence: no privilege or access check in any block chapter) · REC:T34 |
| F.020401-34 | A DMA channel can target the CRU (DMA reaches any address) | [V] [D] | A2.08.05 reachability (every master reaches every slave) |



## 3. Derivation
**3.1 A masked store is atomic per bit; read-modify-write is not.** Claim: two writers that own disjoint bits of one masked register
never lose each other's updates if both use single masked stores, and can lose them if either uses read-modify-write (RMW).
Assumptions: F.020401-7 [V]; an APB store is one bus transaction, single-copy atomic for a word [V v7M A3.5.3]; no exclusive monitor
spans the cores [M M3]. Proof: a masked store carries its own enables, so the register's other bits are not part of the transaction;
order between the two writers does not matter because their enables are disjoint. With RMW, writer 1 reads the word, writer 2's store
lands, writer 1 stores the stale value back **with enables covering writer 2's bit** (RMW code typically writes mask 0xFFFF): writer 2's
change is undone. Stock's RMW of CLKGATE7 is exactly that race (see [A2.04.07 Stock V1.7.8's CRU settings, decoded](07-stock-defaults.md)). Breaks if: a register is in fact unmasked (the six
of F.020401-10/20/23/24) or a driver builds the enable half wrongly (3.2).

**3.2 The wrong-width hazard.** A call meant as "set bit 16" written as the raw word 0x0001_0000 enables bit 0 with value 0: it clears bit
0. On CLKGATE0 bit 0 that is harmless (0 = on), but the same bit with value 1 is clock death, and on another field it can stop a needed clock ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. So the driver API takes
**ids** (register × 16 + bit) and builds `(1 << (b+16)) | (v << b)` itself [D].

> ⚠ **Can make the player unusable until reset:** a gate write that stops core A's clock (clock death) leaves a player that looks dead, and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player.

**3.3 Unmasked registers need one writer.** APLL_CON2, FRACDIV_CON0/1, STCLK_CON0/1 and GLB_SRST_FST_VALUE have no enables
(F.020401-10, -20, -23, -24): any store writes all bits, so the "one owner per bit" argument of 3.1 fails and the register needs one owner
[D from the TRM register table].

**3.4 Shadows are exact.** With one writer per bit (the clock manager, [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)) the CRU contents equal what the manager last wrote,
except RO bits (APLL_CON1 bit 10 lock) and self-clearing bits (GLB_SRST_FST_VALUE). So a RAM shadow can replace the 80 ns reads, and
a read-back that differs from the shadow proves a stray writer [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020401-1 | A masked CRU register changes only the bits whose enable (bits 31:16) is set in the same store; a read-modify-write of such a register gains nothing and races every other writer of the same register (a stale read rewrites its bits) | F.020401-7; § 3.1 | RAM 0 · code 0 (one store replaces load + modify + store) · cycles: saves ≈ 2 pclk + 2 per change · battery 0 [D] | lost gate/reset updates between owners (races with a second writer) | SETTLED (forced by F.020401-7) | C1.01.02 clock manager (contract); B5.00.03 register-ownership table |
| R.020401-2 | The enable half of a masked store must cover exactly the intended bits: a store whose enable word is wider than meant clears unrelated gate, reset or divider bits (clock death possible, A2.04.05); gate and reset ids map to one bit each (A2.04.04) | § 3.2 | RAM 0 · code ≈ 16-24 B (id → enable/value helper) · ≈ 3 cycles per call · battery 0 [D] | a wrong-width word clears an unrelated bit, possibly clock death | SETTLED (forced by F.020401-7) | C1.01.02 clock manager (id-based calls); B5.00.03 |
| R.020401-3 | APLL_CON2, FRACDIV_CON0/1, STCLK_CON0/1 and GLB_SRST_FST_VALUE have no write mask: every store replaces every field, so they tolerate only one writer and every store must set every field deliberately (a stray store changes every field; a stray APLL_CON2 store can kill the clock, A2.04.05) | F.020401-10, -20, -23, -24; § 3.3 | RAM 0 · code 0 (one owner writes whole words) · 0 cycles extra · battery 0 [D] | a stray store changes every field of the register; class C clock death from a stray APLL_CON2 store ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** ⚠ **Can make the player unusable until reset:** a stray APLL_CON2 store stops the system clock (clock death), and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player. | SETTLED (forced by F.020401-10, -20, -23, -24) | B5.00.03 register-ownership table (one owner: door op 1 for APLL_CON2, op 3 for FRACDIV, op 15 for GLB_SRST) |
| R.020401-4 | No privilege check guards the CRU window 0x4018_0000-0x4018_FFFF: any code that can form its address and any DMA descriptor pointing into it reaches every register (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so pointers and DMA targets are checked against it | F.020401-33, -34 | as a fact 0; the guards that apply it: ≈ 3 cycles per accepted pointer (one range compare), ≈ 20 cycles per validated DMA block · code ≈ 50-100 B [D] | any confinement escape or DMA descriptor can stop the player until the 8 s cut; a wrong pointer or descriptor can change clocks, so both must be checked | SETTLED (forced by F.020401-33, -34) | C1.01.06 DMAC1 service (descriptor validation); C5.02.02 C2 windows; C11.00.05 securable matrix |
| R.020401-5 | STCLK_CON0/1 and GLB_CNT_TH have no documented effect; a write to them is untested (possibly SysTick calibration), so their reset values are the only known-safe values until T.02.057-W explains STCLK_CON | F.020401-23, -25, -31 | 0 [D] | unknown effect (possibly SysTick calibration) | WORKING (until T.02.057-W) | B5.00.03 (no operation writes them) |
| R.020401-6 | After a SYSRESETREQ reset (and, per A2.10.03, possibly after a watchdog reset) the CRU may hold whatever the previous image left: code that starts after any reset kind can assume no CRU content and must write every register it relies on | F.020401-29 | RAM 0 · code ≈ 40-80 B of register writes in the start stage · ≈ 30 APB writes ≈ 60 pclk (≈ 2.5 µs at pclk 24 MHz) per start · battery 0 [D] | the previous image's clocks, gates and resets leak into the new image | SETTLED (conservative: holds whether or not the CRU is reset; the reset behaviour itself is [D]) | B3.02.01 first set-up: clocks; B3.02.11 planned-reboot teardown; B4.00.02 record checks and read-back |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020401-1 | A masked write with the wrong value width (0x0001_0000 meant as "bit 16") | impossible through the id API (R.020401-2) | - |
| E.020401-2 | A second writer (core B in stock, its gate routine) stores between another writer's read and write of an RMW | cannot happen: core B's code makes no CRU access by rule, nobody uses RMW | - |
| E.020401-3 | Image entered through SYSRESETREQ from an image that left odd clocks (usb480m, slow mode, gates off) | full rewrite at entry (R.020401-6) | - |
| E.020401-4 | Read of APLL_CON1 while the lock bit changes | bit 10 is RO and may change between reads; never compare it against a shadow | - |
| E.020401-5 | GLB_SRST_FST_VALUE read back after a store | the reset fires at once; there is no "after" in the same image | T.02.153-W (what survives) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020401-1 | Keep a RAM shadow of all CRU registers and read the shadow instead of the APB | ≈ 80 ns per avoided read (F.020401-6) | 0x100 B RAM at most; must stay exact (one writer, § 3.4) | high | R.020401-1, -3; owner model [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md) | rejected by C1.01.02 unless a read-heavy caller appears: reads are rare (set-up and audit only), and a shadow is a second truth to keep exact; pending there |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020401-1 | the clock tree (class C/B/G, [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) | a stray whole-word store to APLL_CON2 (no mask) powers down the VCO or post-divider outputs while in normal mode (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable until reset:** with the system clock stopped the player looks dead and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player. | none from software (clock death) | 8 s Power cut | R.020401-3, -4 |
| C.020401-2 | a gate or reset bit another owner set | RMW race (§ 3.1) | idle audit against shadows ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)) | rewrite from shadow | R.020401-1 |
| C.020401-3 | the running image | stray store of 0xFDB9 to 0x4018_00F4 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | next boot finds no planned-reboot record ("unexplained reset") | it is a reset | R.020401-3; a random store must hit both this address and this 16-bit value [D] |

## 8. Protection and security
Without an MPU every principal that can form a CRU address (K3 native code, an escaped K1/K2 parser or app, a hostile core-B module,
a DMA descriptor) reaches every register (F.020401-33, -34). What it can do is catalogued by consequence class in
[A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md): permanent clock death until the 8 s cut (availability), silent SRAM over-clocking (integrity) and an unplanned reset (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).
Defence: the CRU is in the kernel-only, never-mapped set; pointer checks on everything the kernel accepts; DMA validation excludes
the CRU window (R.020401-4); the idle audit of [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md) **detects** a stray masked store after the fact. Cost (applied in C1.01.06 and C5.02): one range compare
per accepted pointer, ~20 cycles per DMA block. Residual: code that is trusted (the base) can still do all of it.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What are STCLK_CON0/1? | T.02.057-W | after storing 0x0123456 to STCLK_CON0, core A's SYST_CALIB.TENMS reads 0x123456 (the CRU supplies the SysTick calibration value) | no change (an unrelated counter; leave it) | whether SYST_CALIB is a kernel-owned value ([A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md)) |
| What survives the 0xFDB9 global reset? Answered for the GRF, GPIO2 levels and PMU_SYS_REG0-2: kept (F.020401-35); left: the CRU mark | T.02.153-W (narrowed to the CRU mark and PMU-SRAM) | CRU mark (spare divider CLKSEL12) gone, PMU-SRAM kept | CRU mark kept | whether the global reset is a clean-CRU reboot path ([A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md) § 5, [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)) |



## 10. Cross-links
- Up: [A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](../../physics/01-cmos-and-logic/04-clock-gating.md) (clock gating physics), [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) (address map), [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) (APB access cost).
- Down: [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md), [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md), [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md), [A2.04.06 Frequency-change procedure](06-frequency-change-procedure.md), [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md); C3.07.12 Single-core primitives: task ↔ ISR, ISR ↔ ISR (bit operations on shared registers);
  [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) (ownership), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (dangerous registers), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (validated DMA invariant), C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention (DMA and core-B gadgets).
- Sideways: [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) (GRF, same write-mask scheme), [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) (PMU, partly masked), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival), [A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md) (SysTick).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T10, REC:M13a, REC:T34, REC:T40, REC:T39.
