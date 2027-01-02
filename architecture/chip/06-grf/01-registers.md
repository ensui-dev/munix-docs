# A2.06.01 GRF: register map and write masks

> A2.06.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the General Register File (GRF) of the RKNanoD, how does a store to it behave, and who may write it? **Answer:** one
bank of static configuration flip-flops and a few read-only status taps at 0x5001_0000 (registers 0x000-0x0FC) on the PMU bus, in the
always-on PD_PMU domain, with **no soft reset, no interrupt and no DMA request**. It holds every pad's function select and pull enable,
the peripheral route selects, the USB PHY trims and UTMI overrides, the SRAM response-cycle bits, the boot remap bit, `force_jtag`, a
2.5 V reference trim, the PVTM speed monitor, both cores' HALTED/LOCKUP/SLEEP taps, the VBUS comparator outputs and a "which core am I"
register. Almost every writable register takes **bits 31:16 as a per-bit write enable for bits 15:0** (the pull registers: 23:16 for
7:0), so two writers of different bits never race and read-modify-write is never needed. Because the GRF is always powered and survives
SYSRESETREQ, the CRU global reset and the watchdog reset (all measured), **a bad GRF value outlives the software that wrote it** and is
inherited by the boot code and the next image. Its power-on values are what a read after a power cut shows, not always the
TRM's (four USB registers differ), and stores right after a clock switch can be lost. Rule: kernel-only, field ownership fixed at build
time, every owned field written explicitly at every boot, critical fields read back. Facts **SETTLED** ([V] TRM ch4, [M] M13a, [M] REC:T34, [M] REC:T40;
[A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)); rules **WORKING**.

## 2. Facts
**Device results that bound every "stall" statement below: three cases, kept apart.** (1) **Power off:** core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH **off**, also with its clock off, came back 7/7: reads gave 0, stores were lost, no bus fault, no reset, so no hang (REC:T35 2027-01-01, one run). (2) **An APB block with its pclk gated:** a store (I2C0 CLKDIV) was lost silently and the read gave the old value, no stall (REC:T22 2027-01-01, one run); this shows no stall for that APB case only. (3) **The core-B side powered with its clock gated** (PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state (run 2: HIGHRAM stores never completed and the watchdog reset the player); T35 did not test it, so neither T35 nor T22 refutes or supersedes them; open until T.02.284-W / T.A2.111-W / T.B3.020-D. Stalls below are [U] on that footing. The constraint that holds in all three cases: **a missing power-on or clock never shows up as a fault (it looks like zeros, the old value or, in case 3, possibly a stall), so every set-up is proven by reading back a known non-zero or changed value.**

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020601-1 | Base 0x5001_0000, 64 KiB window, registers 0x000-0x0FC; TRM ch4 "General register file (GRF)",p. 57-101; route tables also in the block chapters (I2S ch13.5 p. 276-277, SPI ch16, I2C ch22, UART ch23); USB bypass ch14.3 p. 282 | [V] | TRM-RKNanoD-1.0 fig. 2-1 p. 17 · TRM-RKNanoD-1.0 ch4.2 p. 57-58 |
| F.020601-2 | IP origin: Rockchip in-house GRF of the RK2928/RK3036 family (write mask in bits 31:16, RK2928-class 1-bit pulls) | [V] [S] | TRM-RKNanoD-1.0 ch4 · NOTES:hardware |
| F.020601-3 | Bus: PMU bus (APB behind the AHB-to-APB bridge `hclk_pmu_apb_brg`, CLKGATE8 bit 0); register clock `pclk_grf` (CLKGATE5 bit 3) behind `pclk_pmu` (CLKGATE5 bit 0); CLKGATE0 bit 13 gates `pclk_pmu_pre` | [V] | TRM-RKNanoD-1.0 ch3.7 p. 40-47 · TRM-RKNanoD-1.0 fig. 3-2 p. 21, fig. 3-3 |
| F.020601-4 | In fig. 3-2 `pclk_pmu_pre` branches off the `pclk_logic_pre` divider output and `hclk_pmu_pre` off the system-core divider output: in normal mode the GRF's APB clock has the PD_LOGIC APB frequency (50 MHz with stock's 200 MHz ÷ 4) | [V] [D] | TRM-RKNanoD-1.0 figure · reading of the figure's nets |
| F.020601-5 | In the chip's low-power mode the PMU runs from `clk_pmu` (24 MHz / (PVTM_CON2 + 1) or the PVTM clock, PMU_SOFT_CON[1]) | [V] | TRM-RKNanoD-1.0 fig. 3-3 |
| F.020601-6 | Power domain **PD_PMU** (VD_PMU): keeps its contents while VD_LOGIC is off ("control the state of GPIO in power-down mode") | [V] | TRM-RKNanoD-1.0 table 5-1 · TRM-RKNanoD-1.0 ch4.1 |
| F.020601-7 | **No soft reset**: no GRF bit in SOFTRST0-3; the bridge to PD_PMU has one (SOFTRST3 bit 3 `brg_to_pmu_srst`). Reset only by power-on (not by the watchdog: kept, measured, F.020601-13; [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)) | [V] / [M REC:T40] | TRM-RKNanoD-1.0 ch3.7 p. 49-52 · REC:T40 |
| F.020601-8 | AP30 use: **USED, heavily**: every pin's function, the USB PHY's mode, SRAM response cycles on every clock change, the VBUS bit, core-B status; stock has 70 references in 30 functions to 0x5001xxxx | [V] | stock-V1.7.8 · munix@8e4d7b4 (code) |
| F.020601-9 | One instance | [V] | — |
| F.020601-10 | **There is no `GRF_SOC_CON0` register.** The boot remap bit that TRM ch2.1 calls "GRF_SOC_CON0[8]" is `GRF_INTER_CON0[8]` `noc_remap` in the register chapter (p. 97); the register summary (p. 57-58) lists no SOC_CON at all (a TRM defect; fact correction FC-1 in R1.05.01) | [V] | TRM-RKNanoD-1.0 ch2.1, p. 57-58, p. 97 |
| F.020601-11 | What it does, physically: (1) pad multiplexer select per pad; (2) route selects for peripherals that exist on two or three pin groups; (3) one pull-enable bit per pad; (4) USB PHY strap/tuning and UTMI override; (5) SRAM response-cycle bits; (6) boot remap; (7) core status taps and CPU_ID; (8) PVTM speed monitor; (9) 2.5 V reference trim; (10) VBUS/session status. Each configuration bit drives a multiplexer select line or an analog trim input elsewhere on the die | [V] | TRM-RKNanoD-1.0 ch4.2, p. 58-101 |
| F.020601-12 | GRF state survives VD_LOGIC power-down and the CRU global soft reset 0xFDB9 ("resets all logic except GRF and all GPIOs") [V; measured: REC:T40]; it survives MUNIX's reset request (measured: the GRF and its pin functions were kept across every restart tried, REC:T40; earlier inferred from the M13a reboot failure and stock's pre-reboot restore, which leaves out the USB PHY: a stock defect, [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) F.020605-25); the AIRCR value matters for other blocks: stock and the loader write 0x05FA0007 (VECTRESET + SYSRESETREQ), MUNIX 0x05FA0004 (A2.04.01 F.020401-29) | [V] [M] | TRM-RKNanoD-1.0 ch3.4 p. 24, ch3.10.3 p. 56 · REC:M13a · REC:T40 |
| F.020601-13 | The GRF, pin functions included, survives a watchdog reset (measured), as stock's watchdog handler, which clears the remap bit just before the reset fires, assumed; the TRM figure's reading (the watchdog drives rstn_pre, "power on reset of all IP") does not reach the GRF in PD_PMU (C-21: answered for the GRF) | [M REC:T40 2027-01-01, one unit] | REC:T40 |
| F.020601-14 | **Write mask** (IOMUX, USBPHY_CON, UOC_CON, IOMUX_CON, INTER_CON0, VREF_CON, PVTM_CON0/2): bits 31:16 are a per-bit write enable for bits 15:0; a store changes exactly the bits whose enable is 1 | [V] | TRM-RKNanoD-1.0 p. 58 and every register |
| F.020601-15 | PULL registers: **bits 23:16** enable bits 7:0; bits 31:24 and 15:8 reserved; the TRM marks those enables "RW", not "WO" as elsewhere (read-back behaviour unknown, harmless) | [V] [U] | TRM-RKNanoD-1.0 p. 64 · read-back |
| F.020601-16 | Reading an IOMUX-type register returns the low 16 bits; the enable half is write-only and reads 0 | [V] | attr WO |
| F.020601-17 | PVTM_CON1 has no mask (plain 32-bit RW count); UOC_CON0-2 mark bits 31:16 "RW", USBPHY_CON* mark them "WO"; both behave as write enables | [V] | TRM-RKNanoD-1.0 p. 81, p. 83-96 |
| F.020601-18 | No interrupt line and no DMA request belong to the GRF. Two fields steer other blocks' signals: INTER_CON0[1] `dma_uart02_sel` (DMAC1 requests 8/9 to UART0 or UART2) and INTER_CON0[0] `force_jtag` (JTAG0 onto its pads) | [V] | TRM-RKNanoD-1.0 tables 2-1, 2-2, p. 97 |
| F.020601-19 | Bit-banding is impossible: 0x5001_0000 lies outside the peripheral bit-band region 0x4000_0000-0x400F_FFFF; not needed, the write mask gives single-bit atomic updates | [V] | ARM-DDI0337H · v7M-ARM B3.5.4 |
| F.020601-20 | Access cost: an APB transfer takes at least two PCLK cycles (setup + access). Measured for the PD_LOGIC APB: ≈ 2 pclk per access (4.12 core cycles at 48 MHz / ÷2, 15.5 at 200 MHz / ÷8; ≈ 80 ns only because pclk ≈ 25 MHz in both runs; A2.04.09 D8); the PD_PMU APB (GRF, PMU, GPIO2) has not been measured separately (a working estimate: 10-20 core cycles at 200 MHz / pclk 50 MHz; by the 2-pclk law, 2·k core cycles plus whatever the second bridge adds [U]) | [V] [M] [U] → T.02.185-W | AMBA APB IHI 0024 · REC:T10 · PD_PMU |
| F.020601-21 | A GRF access with `pclk_grf`, `pclk_pmu` or the bridge clock gated, or the bridge held in reset (SOFTRST3 bit 3), completes with the store lost and the read stale (as the gated I2C0 store of REC:T22 2027-01-01, the nearest measured case for a gated pclk) or stalls (as the HIGHRAM store of REC:M3 run 2, a different case: PD_HIGH on with `hclk_cal_core` gated, a possible stall, open): [U], no GRF-specific run. The registers keep their values while gated | [D] | REC:T22 2027-01-01 · REC:M3 run 2 (by analogy) |
| F.020601-22 | The GRF has no privilege check: no SoC block has a documented privilege or access check (documented: no per-block check), on the device none refused an unprivileged read, and writing the pin mux's own value back gave no fault (whether such writes count was not shown) [M REC:T34] **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | [V] [M] | TRM-RKNanoD-1.0 (absence: no privilege or access check in any block chapter) · REC:T34 |
| F.020601-23 | PRJ_ID (0x0F8) reads the constant 0xDDDDDDDD; an unprivileged read gave that value in the emulator **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | [V] [E] | TRM-RKNanoD-1.0 · MUNIX's app-security study |
| F.020601-24 | CPU_ID (0x0FC) reads 0 on core A (core 0) and 1 on core B (core 1); MUNIX's dispatcher probe uses it | [V] | TRM-RKNanoD-1.0 p. 99-101 · munix@8e4d7b4 (code) |
| F.020601-25 | SOC_STATUS0 (0x0E0): bit 3 syscore_halted, 2 syscore_lockup, 1 syscore_sleepdeep, 0 syscore_sleeping; SOC_STATUS1 (0x0E4): the same four bits for **core B** (TRM text says "sys core" for both: typo); both TRM-marked "RW" in bits 3:1 although they are core outputs | [V] [U] | TRM-RKNanoD-1.0 p. 99-101 · write effect |
| F.020601-26 | MUNIX reads SOC_STATUS1 & 0xF as the core-B health check (`soc/rknanod/coreb/coreb.c`); whether bit 2 really shows core B's lockup is untested | [V] [U] → T.02.063-W | munix@8e4d7b4 (code) |
| F.020601-28 | The values read after a power cut are not always the TRM's reset values: of eight GRF/USB registers compared, four differ (USBPHY_CON1, CON2, CON6, UOC_CON2; one home: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) F.020605-24). The other GRF registers' power-on values are not yet read | [M REC:T40] / [U] (the rest) | REC:T40 |
| F.020601-29 | After a switch from 200 MHz to the crystal the next three GRF stores were lost; a DSB and a short wait before them fixed it (one home: [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) F.020406-12) | [M REC:T40] | REC:T40 |
| F.020601-27 | GRF_VREF_CON (0x0CC), reset 0x0018, masked: 6:4 VBG select ("best temperature characteristics"); 3:1 2.5 V trim, 000 = 2.4 V … 111 = 2.6 V; 0 `grf_vref_pd` (1 = "ADC REF" powered down). Stock and loader write 0x57 (vbg 5, trim 3, bit 0 = 1) and keep bit 0 = 1 while converting. Whether this reference feeds the SARADC at all is open (TRM: SARADC uses the supply). **TRM conflict on the reset value of bit 0:** the ch4 field table gives bit 0 = 1 (→ 0x19), while the ch4 and ch17 register summaries give 0x18 and the ch17 field table gives ref_pwd = 0 (three statements for 0, reference on; one for 1); the one home of the conflict is A2.13.02 (SARADC reference); a read of GRF_VREF_CON at image entry decides it | [V] [U] | TRM-RKNanoD-1.0 p. 98 · stock-V1.7.8 · NOTES:loader |
| F.020601-31 | TRM typos: GPIO0C6 described as "GPIO0C[5]", GPIO0D7 as "GPIO0D[6]" (p. 62-63); GPIO2_15 "uart1a_ctx"; GPIO2_7 "pmu_idel"; UOC_CON0 "bypassdmem0", "0'b0"; USBPHY_CON3 bit 14 "only active when bit[65] is set"; SOC_STATUS1 bits described as "sys core" | [V] | — |
| F.020601-32 | Clock-figure names `grf_dll_con0[4]`, `grf_dll_con2[0]` (fig. 3-3) match no GRF register; they line up with PVTM_CON0 (divider) and PVTM_CON2 (24 MHz divider) | [D] | — |
| F.020601-30 | Offsets 0x074-0x07C, 0x0C0, 0x0C8, 0x0D0-0x0DC, 0x0EC-0x0F4 are not listed in the TRM | [V] | TRM-RKNanoD-1.0 (absence: searched, not found) |

### 2.1 Register table (TRM p. 57-101)
Field detail lives in the document named in the last column; this table is the one complete map.

| Off | Name | Reset | Access | Content | Home / kernel use |
|---|---|---|---|---|---|
| 0x000-0x00C | GPIO0A..0D_IOMUX | 0 | RW + mask | 2 bits per pin; 0D: only D0, D1 documented (D2-D7 unbonded) | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md); storage pins at boot (0A), EMMC D5-D7 / detects / LCD_CSN (0B), LCD D0-D7 (0C), LCD WRN/RS (0D); never write 0D bits of D2-D7 |
| 0x010-0x01C | GPIO0A..0D_PULL | 0 | RW + mask 23:16 | bit n: 0 = pad pull on, 1 = off | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md); keep D2-D7 at 0 |
| 0x020-0x02C | GPIO1A..1D_IOMUX | 0 | RW + mask | 1A, 1B B0-B3 documented; 1B B4-B7, 1C, 1D "reserve" | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md); **never write 1C/1D** (unbonded) |
| 0x030-0x03C | GPIO1A..1D_PULL | 0 | RW + mask 23:16 | as GPIO0 | unbonded B4-B7, C, D stay 0 |
| 0x040 | GPIO2A_IOMUX | 0 | RW + mask | A0..A7 | **holds POWERHOLD (A6), PLAYON (A5), backlight (A4)**: [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) |
| 0x044-0x04C | GPIO2B..2D_IOMUX | 0 | RW + mask | 2B B0-B7; 2C C0, C1 (C2-C7 reserve); 2D reserve | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md); **never write 2D** |
| 0x050-0x05C | GPIO2A..2D_PULL | 0 | RW + mask 23:16 | as GPIO0 | per pin |
| 0x060 | PVTM_CON0 | 0 | RW + mask | 10:4 `pvtm_div_con`; 1 `pvtm_func_osc_en`; 0 `pvtm_func_start` | [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) (PVTM home) |
| 0x064 | PVTM_CON1 | 0 | RW (no mask) | 31:0 `pvtm_func_cal_cnt` | [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) |
| 0x068 | PVTM_CON2 | 0 | RW + mask | 8:0 `clk_24m_div_con`: 24 MHz/(n+1) = `clk_low`, a PMU clock source | [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md); low-power code only |
| 0x06C, 0x070 | PVTM_STATUS0/1 | 0 | RO | freq_done; freq_cnt | [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) |
| 0x074-0x07C | — | — | — | not listed | never access ([A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md)) |
| 0x080-0x0AC | USBPHY_CON0-11 | 0x8518, 0xE001, 0x82A7, 0x0200, 0x0002, 0, 0x0004, 0x68C0, 0x0020, 0, 0, 0 | RW + mask | PHY analog trims, VBUS comparator references, **force bits (CON6 6:3)**, VBUS detector power-down (CON7 15) | [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) |
| 0x0B0-0x0B8 | UOC_CON0-2 | 0 | RW + mask | UART bypass; UTMI override; VBUS drive/charge/discharge, pull-downs, commonon | [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) |
| 0x0BC | IOMUX_CON | 0 | RW + mask | route selects (i2c0/1/2, spi0/1, uart1/2, i2s0 to ACODEC, i2s1 A/B in bit 13 per ch13.5) | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) |
| 0x0C0 | — | — | — | not listed | never access |
| 0x0C4 | INTER_CON0 | **0x0001** | RW + mask | 15, 14, 13, 12, 6, 5 SRAM response cycles; **8 noc_remap**; 1 dma_uart02_sel; **0 force_jtag (reset 1)** | [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) |
| 0x0C8 | — | — | — | not listed | never access |
| 0x0CC | GRF_VREF_CON | 0x0018 | RW + mask | F.020601-27 | SAR-ADC driver only ([A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md)) |
| 0x0D0-0x0DC | — | — | — | not listed | never access |
| 0x0E0 | SOC_STATUS0 | 0 | RO (TRM 3:1 "RW") | core A HALTED/LOCKUP/SLEEPDEEP/SLEEPING | rarely useful |
| 0x0E4 | SOC_STATUS1 | 0 | RO (TRM 3:1 "RW") | the same for core B | **core-B health check from core A** |
| 0x0E8 | SOC_USB_STATUS | 0 | RO (TRM 3:1 "RW") | 3 sessend, 2 avalid, **1 bvalid = VBUS present**, 0 vbusvalid | [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) |
| 0x0EC-0x0F4 | — | — | — | not listed | never access |
| 0x0F8 | PRJ_ID | 0xDDDDDDDD | RO | constant | reachability probe |
| 0x0FC | CPU_ID | 0 | RO | 0 = core A, 1 = core B | "which core am I" |

### 2.2 What stock and MUNIX touch, and what is set at image entry (summary; sequences in the field documents)
| Writer | GRF registers | Detail in |
|---|---|---|
| stock board pin set-up (from its start routine) | IOMUX/PULL of every used pin via its iomux and pull helpers; INTER_CON0 = 0x0001_0000 (force_jtag off) | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) |
| stock PLL routine → its INTER_CON0 helper | INTER_CON0 response bits (system ≥ 180 MHz, core B ≥ 300 MHz) | [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) |
| stock reboot routine | every pin of banks 0-2 to GPIO with its pull on; the remap bit cleared | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md), [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) |
| stock default exception handler and watchdog handler | the remap bit cleared first | [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) |
| stock USB PHY init, PHY mode, UART0 route and VBUS-present routines | USBPHY_CON0-3/6, UOC_CON0-2, SOC_USB_STATUS | [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) |
| stock's pin-route routines | IOMUX_CON fields (read-OR: can set, never clear) | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) |
| stock PVTM routines | PVTM_CON0 bits 1, 0 (read-OR), CON1 read, STATUS0 read | [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) |
| stock VREF_CON field and bit-0 helpers | VREF_CON fields; bit 0 around conversions | F.020601-27 |
| stock, literals only | SOC_STATUS0/1, PRJ_ID, CPU_ID | — |
| loader stage C | GPIO2A_IOMUX = 0x3000_0000 (GPIO2_6 → GPIO) then POWERHOLD out 1; UART1A TX on GPIO2_16; ADC reference 0x57; **no write to INTER_CON0** (force_jtag stays 1); its MaskROM branch writes 0xFFFF0000 to all IOMUX and PULL; at image entry `noc_remap` = 0 [M R0] | [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) |
| munix@8e4d7b4:soc/rknanod/include/rknanod/grf.h | offsets; comment "INTER_CON0 bit 0 force_jtag, bit 8 noc_remap: never written by T0" | gap: no build-time list of the bit masks each component may write (**MUNIX, not fixed**) |
| munix@8e4d7b4:boards/ap30/base/board.c, `clk.c`, `coreb.c`, `pmu.h rk_reboot`, `i2c.c`, `i2s.c`, `mshc.c`, `player.c`, `main.c`, `first.c` | pins, response bits, core-B bits, reboot cleanup, routes, VBUS | per field document |



## 3. Derivation
**D1. The write mask makes multi-owner GRF registers race-free.** Claim: two owners of *different* bits of
one masked register never lose an update, on one core or across both, without a lock or a read. Proof: each update is one bus write that
carries both the value and the set of bits it changes (enables); the register applies only enabled bits, so the result after any
interleaving of the two writes is the same: each owner's bits have that owner's last value. Nothing is read, so there is no window
between read and write. ∎ What breaks it: two owners of the *same* field (the result is the last writer's value: still needs one owner);
a writer that sets enables outside its field (a store with enables 0xFFFF reaches every field: hence the build-time mask list, R.020601-3);
the unmasked PVTM_CON1 (one writer). Read-modify-write is not only unnecessary but can be wrong: stock's I2C0 route helper does
a read-OR store of the route field, which can set but never clear a route bit (switching route 2 → 1 gives the reserved 3)
([A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md)).

**D2. Persistence is the root of GRF danger.** The GRF is in PD_PMU (F.020601-6), has no soft reset (F.020601-7), survives
SYSRESETREQ, 0xFDB9 and the watchdog (F.020601-12, -13, measured). "Put back" means the power-on value, which for four USB registers is
not the TRM's (F.020601-28), and a put-back store issued right after a clock switch needs a DSB, a wait and a read-back (F.020601-29). So a value written by one image is seen by the boot code and the next image unless a
power-on reset intervenes (the external ~8 s Power cut is power-on class [M]). Consequence: (a) the boot code cannot assume reset
values after any reset but power-on (R.020601-4); (b) before any reset we cause, the fields the next boot relies on must be put back
(remap, USB recovery group: [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md), [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md)); (c) a stray write is not healed by a reboot.

**D3. Boot cost.** 56 pins packed by register: 12 IOMUX + 12 PULL masked stores cover all pins (up to 8 pins per store),
plus ~10 others ≈ 35 APB writes + 5 reads ≈ 800 core cycles at ~20 each ≈ 17 µs at 48 MHz, once per boot [D; per-access cost U, F.020601-20].
Without batching the same pin setup takes ~110 stores.

**D4. Periodic audit cost.** ≈ 6 loads + compares of the critical registers ≈ 150 cycles < 1 µs at 200 MHz; every 100 ms
that is 0.0008 % CPU [D].

**D5. Why CPU_ID exists and what it buys.** Shared code that runs on both cores (the same routine linked once) can ask the hardware which
core it is on with one load instead of being built twice or taking a parameter; the answer cannot be forged by software (RO) [D from
F.020601-24].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020601-1 | No privilege check guards the GRF (0x5000_0000-0x5003_FFFF): one store from any code or DMA descriptor reaches power, storage, boot-path and USB-recovery fields (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so its addresses are checked before use and only the kernel writes it | F.020601-22; D2; [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) address rule | as a fact 0; applying it: one range compare per accepted pointer (≈ 3 cycles), ≈ 20 cycles per validated DMA block [D] | one store reaches power, storage, the boot path and USB recovery | SETTLED (forced by F.020601-14, -15, -22) | C5.02.02 C2 windows; C1.01.06 DMA validation; C11.00.05 securable matrix |
| R.020601-2 | GRF registers are write-masked (bits 31:16 enable 15:0): a masked store changes only the enabled bits, and a read-modify-write (as stock's read-OR route helpers do) can set but never clear bits and races other writers | D1; F.020601-14/15 | RAM 0 · code 0 (one store) · saves one APB read (≈ 2 pclk) per update [D] | lost or wrong bits (stock's read-OR routes) | SETTLED (forced by F.020601-14, -15, -22) | C1.01.04 pins contract; B5.01.10 door op 10 pin function |
| R.020601-3 | Each IOMUX/PULL field has one meaning at a time: two writers of one field give two meanings; the pin table (A2.06.03) is the only list of which block each field serves | D1 | 0 at run time · builder table [D] | two meanings for one bit; a store that reaches a field it does not own | SETTLED (forced by F.020601-14, -15, -22) | C1.00.06 block ownership table; B5.00.03; C1.01.04 pins |
| R.020601-4 | GRF contents after a reset other than power-on are whatever the previous image left (F.020601-12, -13, measured): nothing may assume reset values, and where a value is restored it is the power-on value (F.020601-28) | D2; F.020601-12, -13, -28 | ≈ 24 masked stores at start (batched, O.020601-2) ≈ 48 pclk · code ≈ 100 B table [D] | a foreign image's value survives into ours | SETTLED (forced by F.020601-12, -13) | B3.02.04 first set-up: pins and board lines |
| R.020601-5 | Nothing in hardware keeps core B out of the GRF (it has the same reach as core A); only its code does (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**), so core B requests pin changes from core A | F.020601-24 | core A serves core B's pin needs by request (none today) [D] | core B (hostile decoder input) reaching power and boot fields; two writers of power and boot fields | SETTLED (forced by F.020601-14, -15, -22) | B5.01.04 / C3.06 (core B requests only) |
| R.020601-6 | A stray masked GRF store is visible only by reading the register back against a shadow (INTER_CON0, GPIO2A_IOMUX, USBPHY_CON6/7, UOC_CON0, the NAND pin mux) | D4 | ≈ 10 APB reads per audit pass (≈ 20 pclk) · RAM ≈ 40 B shadows [D] | stray writes undetected until they bite | SETTLED (forced by F.020601-14, -15, -22) | C10.05.03 configuration scrubbing |
| R.020601-7 | With `pclk_grf`, `pclk_pmu`, `pclk_pmu_pre` or `hclk_pmu_apb_brg` gated, or SOFTRST3 bit 3 asserted, every later GRF/PMU/GPIO2 access stalls or silently loses its stores (F.020601-21, [U]); a lost POWERHOLD or mux store is as harmful as a stall, and only a read-back shows it | F.020601-21 | 0 as a fact [D] | every later GRF/PMU/GPIO2 access stalls | SETTLED (forced by F.020601-21, [D]) | B5.00.03 (no operation gates them); C1.01.02 refusal list |
| R.020601-8 | A GRF that is unreachable or stuck shows first as a wrong read-back; PRJ_ID reads 0xDDDDDDDD on a working GRF | F.020601-23; D2 | 6 APB reads at start (≈ 12 pclk) · code ≈ 30 B [D] | an unreachable or stuck GRF found late | SETTLED (forced by F.020601-14, -15, -22) | B4.00.02 record checks and read-back |
| R.020601-9 | VREF_CON's effect on the SARADC is unknown and its bit-0 reset value is a TRM conflict (F.020601-27): the value the loader and stock use (0x57, bit 0 = 1) is the only one known to give correct readings | F.020601-27 | one masked store at ADC start [D] | ±4 % battery / key-threshold shift | WORKING (until the VREF question closes, A2.13.02) | C1.01.12 SARADC contract |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020601-1 | Warm reset after a foreign image (stock, Aerogel, a test image): any GRF field may hold anything (routes, force bits, remap, bypass) | write every owned field (R.020601-4); read back the critical five | — |
| E.020601-2 | GRF unreachable (clock gated by a CRU bug) | first access stalls; CRU "never gate" list enforced before any GRF access; watchdog armed before board init | — |
| E.020601-3 | PRJ_ID reads something other than 0xDDDDDDDD | wrong bus / dead bridge: boot self-test fails safe (stop before any further set-up, so the player stays on the loader-recoverable path) | — |
| E.020601-4 | SOC_STATUS1 lockup = 1 | core B stopped in lockup (fault while handling a fault) [V v7M-ARM B1.5.15]: supervisor resets core B (cal_core reset) and logs; 1 load per health tick | T.02.063-W |
| E.020601-5 | SOC_STATUS1 halted = 1 | a debugger halted core B (JTAG1 shares the DAC I2C pins): development only | — |
| E.020601-6 | Re-init per reset type: power-on (incl. 8 s hold) → power-on values (the TRM's, except the four USB registers of F.020601-28) [V; M REC:T40], full boot write set; watchdog → **kept** [M REC:T40]: full set; CRU 0xFDB9 → **kept** [V TRM ch3.4, ch3.10.3; M REC:T40]: full set; SYSRESETREQ → **kept** [M REC:T40]: full set; VD_LOGIC power-up from sleep → kept (PD_PMU) [V table 5-1]: only the PD_LOGIC side (GPIO0/1 lose state) | one boot path for all | REC:T40 |
| E.020601-7 | A write to a status register (SOC_STATUS0/1, SOC_USB_STATUS bits 3:1 marked "RW") | effect unknown; treat as read-only, never write | — |
| E.020601-8 | An access to an unlisted offset (0x074-0x07C, 0x0C0 …) | unknown (zero or fault); never accessed; validators treat the whole 64 KiB slot as the GRF ([A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md)) | T.02.003-D (HU1, slot aliasing) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020601-1 | Masked stores instead of read-modify-write everywhere | one APB read saved per update; no locking at all | none | high | R.020601-2 | adopted by C1.01.04 / B5.01.10 (masked stores only) |
| O.020601-2 | Batch IOMUX / PULL writes per register (up to 8 pins per store) | boot pin setup in ~24 stores instead of ~110 (D3) | a build-time generated table | high | pin table [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) | adopted by B3.02.04 (boot pin table, builder-generated) |
| O.020601-3 | Core-B health from SOC_STATUS1 (lockup, sleeping) instead of a mailbox ping | one load, no core-B cooperation, finds a lockup within one tick | ~20 cycles per tick | medium (bit meaning untested) | T.02.063-W | pending in C3.06.08 core-B liveness (lockup bit untested, T.02.063-W) |
| O.020601-4 | CPU_ID for shared code that must know its core | no per-core builds of small shared routines | 1 load, cached per core | high | — | pending in C3.06 (shared routines that need the core id) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020601-1 | pin configuration | stray kernel store; DMA write into 0x5001xxxx (DMA reach of the PMU bus open: T.02.205-W); debugger | periodic read-back of the critical registers (R.020601-6) | rewrite from the build-time table; for POWERHOLD the damage is immediate (power loss, [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md)) | R.020601-1, -3; DMA validator |
| C.020601-2 | USB recovery path, boot vector, SD NAND contents, battery reading | field-specific (force/bypass bits, remap across a soft reset, NAND pin mux mid-command, VREF trim) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | per field document | per field document; 8 s hold for the persistent ones | per field document ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md), [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md), [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md)) |
| C.020601-3 | battery reading | VREF_CON trim moved (±4 %) | mV jump without load change | rewrite 0x57 | R.020601-9 |

## 8. Protection and security
* **Reach:** any code on either core that can form the address 0x5001_0000 can write every field (F.020601-22). A confined app (model C:
  stores masked into its window [E MUNIX's app-security study]) or a VM module cannot; a native app or core-B code can.
* **What a hostile write achieves, worst first:** power-off (GPIO2_6 mux, [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md); [E] an emulator run did it through GPIO2 DR); NAND
  corruption (NAND pin mux); blocking USB recovery until the 8 s hold ([A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md)); SWD for a physical attacker (`force_jtag`,
  [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md)); boot hijack across a soft reset (`noc_remap`: code in PMU-SRAM runs before the loader, until the next power-on reset);
  audio at an unexpected level (audio enables muxed away); a frozen screen (LCD pins, [E]) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. ⚠ **Can make the player unusable until reset:** with this set, USB (loader USB mode included) stays dead until the 8 s Power hold cuts power.
* **Defence:** (1) GRF writes only from kernel code (R.020601-1); (2) a build-time list of owned bit masks per component, checked by the
  builder against every GRF store in the image (R.020601-3); (3) DMA validation rejects any target in 0x5000_0000-0x5003_FFFF
  (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked); (4) periodic re-assert + read-back of the critical registers, ≈ 6 loads, < 1 µs per 100 ms (D4, R.020601-6);
  (5) products boot with `force_jtag` = 0. None needs hardware the chip lacks. Cost: zero at run time beyond (4).
* **Detection, not prevention:** (4) detects a stray write after the fact; for POWERHOLD it is too late by construction (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).
* **Not defensible in software:** a physical attacker with a probe on SWD during the loader window (`force_jtag` = 1 until the image clears it) (**hardware**: no software can fix it)
  (C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Answered 2027-01-01: does the watchdog reset clear the GRF? No: marks kept (F.020601-13) | REC:T40 (was T.02.010-W, which keeps its CRU part: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)) | marks back to reset values (fig. 3-5) | marks kept (the result) | E.020601-6 row "watchdog" |
| What are the power-on values of the GRF registers not yet read (IOMUX, PULL, IOMUX_CON, INTER_CON0, VREF_CON)? Read every GRF register after an 8 s power cut, before the image writes any | T.A2.911-D | the TRM's values | any differs: the restore table takes the read value (F.020601-28) | R.020601-4's restore values |
| DMA reach of the PMU bus: DMAC1 memory-to-memory, 1 word from GRF 0x500100F8 (PRJ_ID) to SYSRAM0 | T.02.205-W | reads 0xDDDDDDDD, no error | error bit or timeout: DMAC1 cannot reach the PMU bus (GRF/PMU/GPIO2 safe from DMA) | DMA validator exclusion necessity; C.020601-1 |
| Is the PD_PMU APB slower than the PD_LOGIC APB? | T.02.185-W ([A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md)) | GPIO2 and GPIO0 EXT_PORT loads within 20 % | GPIO2 much slower | F.020601-20; D3, D4 costs |
| Does SOC_STATUS1 bit 2 show core B's lockup? | T.02.063-W ([A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md)) | bit 2 set | not set: heartbeat word instead | O.020601-3, E.020601-4 |
| Is GRF_VREF_CON the SARADC reference? | T-AD1, home [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md) | code changes ~8 % between trim 000 and 111 | unchanged: VREF unrelated | R.020601-9 |



## 10. Cross-links
- Up: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (PD_PMU), [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) (ownership table: K-pin, K-clk, K-pwr, boot-fixed), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (pclk_grf / bridge gates),
  [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) (APB access cost), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival).
- Down: [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) (pin mux and pulls), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) (pin ownership), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) (INTER_CON0), [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) (USB PHY controls),
  [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md) (IO domains), [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) (mux hazards), [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) (PVTM), [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md) (VREF as ADC reference), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry
  hygiene), C10.05.03 Configuration scrubbing (configuration scrubbing), C1.00.04 The rule: every chip and block has an interface or a reason (every chip rule).
- Sideways: [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md) (CRU: the same write-mask scheme), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (dangerous registers catalogue), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) (watchdog reset
  scope: GRF dispute), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (DMA validator), C11.03.15 Containment analysis (containment analysis).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, munix@8e4d7b4, REC:M13a, ARM-DDI0337H, REC:T10, REC:T34, NOTES:hardware, REC:T22 2027-01-01, REC:T35 2027-01-01, REC:M3, REC:T40 2027-01-01, MUNIX's app-security study.
