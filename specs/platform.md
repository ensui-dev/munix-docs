# Platform core (boot handoff, image format, clocks and resets, interrupts, timers, watchdog, pins, ADC, PWM, DMA, protection)

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft     Sources: RKNanoD TRM V1.0 ch1.1, ch2 (2.1 address map, 2.2 boot, 2.3 interrupts, 2.4 DMA requests),
ch3 (CRU), ch4 (GRF), ch5 (PMU), ch6 (debug), ch7 (CPU), ch8 (DMAC), ch12 (SRAM), ch17 (SAR-ADC), ch18 (Timer),
ch19 (GPIO), ch20 (WDT), ch21 (PWM); RKNanoD datasheet V1.8 (incl. its pin-mux tables); the AP30 documentation
(https://ap30.ensui.dev/: boot loader, image format, recovery, hardware, firmware); stage3 of `HIFIYF18.IMG` (vector
tables, priority and clock tables, MSR/MRS scan); the IDB loader's main stage (facts only);
echo-mini-newfw ETUDE.md §2, §3.0, §9, §11 (https://github.com/iamcheyan/echo-mini-newfw, MIT, prior art).

Memory map, RAM banks and the stock RAM division: [memory_map.md](memory_map.md). Core B start/stop, mailbox,
isolation: [dualcore.md](dualcore.md). Storage controllers and the eMMC layout: [storage.md](storage.md). LCD, backlight,
keys and wheel: [display_input.md](display_input.md). I2S, ACODEC PLL, DAC: [audio.md](audio.md). UART, I2C, SPI,
USB: [peripherals.md](peripherals.md).

Tags: [TRM] RKNanoD TRM V1.0 · [DS] RKNanoD datasheet V1.8 / V0.1 · [ARM] Arm's public Cortex-M3 / ARMv7-M
documentation (the TRM delegates CPU and debug registers to DDI0337G, ch6.4 / ch7.3) · [AP30] V1.7.8 image, IDB loader
dump, or device observation · [EVK] Rockchip SDK / reference board documents · [EM] Echo Mini study · [?] guess.
"Core A" = TRM sys-core / core 0; "core B" = TRM cal-core / core 1 (the TRM's "MPU core" means core B, not a memory
protection unit).

## Summary
* Two Cortex-M3 cores (ARMv7-M, Thumb-2, hardware divide, no FPU, no cache), each with its own NVIC, SysTick and SCB;
  41 shared, level-triggered interrupt lines; 5 priority bits [TRM ch1.1, ch2.3, ch7; AP30].
* Boot chain: MaskROM → IDB loader on the eMMC (never written by updates) → our image in slot FW1 (FW2 only if FW1
  fails the header check) [AP30]. The loader checks two things only (magic, header copy), copies stage3
  sections 0-2 and jumps through the vector table at the start of section 0's data (0x03004000) [AP30].
* At entry the loader has left: POWERHOLD driven high, the PLL at 48 MHz, UART1A TX muxed onto GPIO2_16 at 115200 8N1,
  the SAR-ADC powered, NVIC lines disabled, the boot-slot marker in `PMU_SYS_REG3`. Nothing else is promised [AP30].
* One PLL (VCO up to ~1.6 GHz in the stock code) feeds both cores through 1-8 dividers; the system core is capped at
  200 MHz and core B at 450 MHz by the stock clock manager; above ~150 MHz the SRAMs need an extra response cycle
  [TRM ch3, ch12.3; AP30].
* Every CRU/GRF register write carries a per-bit write mask in bits 31:16; clock gates and soft resets are addressed as
  `id = register × 16 + bit` [TRM ch3.7, ch4; AP30 numbering].
* **Measured access costs** [measured, munix T10 2026-12-21; two boots agree within 0.04 cycles], cycles per operation of
  the measuring core, best of 3, response cycles on at 200 MHz. Core A at 48 / 200 MHz; rows G run on core B at 48 /
  100 MHz:

  | Operation | 48 MHz | 200 MHz | | Operation | 48 MHz | 200 MHz |
  |---|---|---|---|---|---|---|
  | APB load (TIMER) | 4.12 | 15.5 | | Branch, not taken / taken, aligned | 1.99 / 1.99 | 3.97 / 4.01 |
  | SYSRAM0 load / store | 1.24 / 1.11 | 2.27 / 1.25 | | Branch taken, unaligned target | 2.87 | 5.98 |
  | SYSRAM1 load (code bank) | 1.87 | 3.48 | | HIGHRAM0 load / store (core A) | 8.37 / 7.76 | 12.5 / 11.75 |
  | SVC entry + exit | 26.0 | 29.0 | | HIGHRAM1 load / store (core A) | 9.37 / 8.75 | 14.5 / 13.76 |
  | IRQ entry + exit | 21.0 | 26.0 | | G0 core B: own HIGHRAM1 load | 1.25 | 1.25 |
  | 2 IRQs tail-chained | 30.0 | 37.0 | | G1 / G2 core B: SYSRAM0 load / store | 9.41 / 8.65 | 7.26 / 5.76 |
  | | | | | G3 / G4 core B: APB load / store | 12.41 / 8.70 | 12.1 / 7.63 |

  Readings: the APB costs about the same time at both clocks (~85 / ~78 ns), so it does not speed up with the core;
  the SRAM response cycle adds about one cycle per load at 200 MHz; crossing to the other core's RAM costs 8-15 cycles
  per access (dualcore.md § Memory); exceptions cost 3-7 cycles more at 200 MHz. Raw tick counts are in
  `munix/tests/results/2026-12-21-t10-ap30.toml`.
* Timers: SysTick per core (stock: 10 ms tick), one TIMER block with two 64-bit down-counters on 24 MHz, a DesignWare
  WDT clocked by the APB clock [TRM ch18, ch20; AP30].
* **MPU: none on either core** (device tests T0 and M3, 2026-11-25: `MPU_TYPE.DREGION` = 0). Not documented and never
  used by the firmware; everything stock runs privileged on MSP (§ Privilege and protection).

## [SoC] hardware

### CPU cores [TRM ch1.1, ch7; ARM]
| Item | Value | Source |
|---|---|---|
| Cores | 2 × Cortex-M3 (ARMv7-M): sys-core (A) and cal-core (B) | [TRM ch7.1] |
| Revision | "DDI0337G cortex_m3 r2p0 trm" is the referenced document; actual CPUID not read | [TRM ch6.4, ch7.3]; Open question 9 |
| Instruction set | Thumb / Thumb-2, SDIV/UDIV, single-cycle 32-bit multiply, unaligned access, no FPU, no cache | [TRM ch7.1.1, 7.2.2; ARM] |
| Bus | I-Code, D-Code and System AHB-Lite; bit-band logic present ([memory_map.md](memory_map.md) for what it covers) | [TRM ch7.1.1] |
| NVIC | 41 external lines in TRM table 2-1 (ch7.1.1 says "20 External interrupts": contradiction, table and firmware agree on 41); 32 levels = **5 priority bits** (bits 7:3 of each priority byte) | [TRM ch1.1, ch2.3, ch7.1.1]; [AP30]: every stock priority value is a multiple of 8, vector tables have 16 + 41 = 57 entries |
| SysTick, SCB | present on both cores (both cores' code programs SysTick and AIRCR) | [AP30] |
| Debug | SWJ-DP + AHB-AP per core: JTAG0/SWD for the system core on GPIO2_15 (TCK) / GPIO2_14 (TMS), JTAG1 for core B on GPIO2_13 / GPIO2_12, mux value 2 | [TRM ch6.5 tables 6-1, 6-2]; [EVK]: two SWD headers |
| Halt / lockup / sleep status | `GRF_SOC_STATUS0` (core A), `GRF_SOC_STATUS1` (core B): bit 0 sleeping, 1 sleepdeep, 2 lockup, 3 halted | [TRM ch4] |
| Which core am I | `GRF_CPU_ID` (0x500100FC) bit 0: 0 = core A, 1 = core B | [TRM ch4] |

### Privilege and protection (MPU verdict)
* **Documents:** neither the TRM nor the datasheets mention a Memory Protection Unit. The only "MPU" in the TRM is the
  mailbox description's name for the second core ("MCU core and MPU core", ch1.1). The CPU feature list (ch1.1,
  ch7.1.1) lists Thumb, SP banking, divide, NVIC, bit-band and debug, and no MPU [TRM; text search of
  RKNanoD_TRM_V1.0.txt, datasheet V0.1 and V1.8]. Arm makes the Cortex-M3 MPU an implementation option [ARM], so its
  absence from a feature list proves nothing.
* **Firmware evidence (all of stage3, core A and core B, plus the loader):** no access to 0xE000ED90-0xE000EDB8 among
  the firmware's register accesses, and no 32-bit literal in that range anywhere in the stage3 image or the loader stages
  [AP30: register-access survey; raw literal scan of stage3 and the loader stages]. `CONTROL` is read and written only by an
  unreferenced CMSIS-style helper group in section 0 and its copies in the core-B modules; no
  caller, no pointer [AP30: MSR/MRS scan]. The crash handler reads PSP only to print it. So **stock
  code always runs privileged, in thread mode on MSP**, and never configures an MPU.
* The stock boot code enables the MemManage fault handler (SHCSR) [AP30]. That is not evidence of an
  MPU: MemManage also reports execute-never violations on a core without one [ARM].
* No SVC use: the one `svc #1` sits in the same unreferenced helper group, and vector 11 is never registered [AP30].
* **Bus-level protection:** none. No firewall, no TrustZone (ARMv7-M has none), no per-master filtering; core B can
  write the CRU, GRF and PMU [TRM ch2.1, ch4, ch5; AP30]. Details and consequences: [dualcore.md](dualcore.md) § Isolation.
* **Verdict (core A): no MPU** [AP30 device, T0 2026-11-25: `MPU_TYPE.DREGION` = 0, CPUID 0x412FC230 = Cortex-M3
  r2p0]. **Core B: no MPU either** [AP30 device, munix M3 2026-11-25,
  https://github.com/ensui-dev/munix/blob/main/tests/results/2026-11-25-m3-ap30.toml: DREGION = 0, CPUID 0x412FC230]. The kernel design must not depend on an MPU (it stays an optional component). **Device test:** a minimal RKnanoFW image (one code section, vector table at 0x03004000) that
  reads, on core A, `MPU_TYPE` (0xE000ED90: bits 15:8 `DREGION`, 0 = no MPU, 8 = MPU with 8 regions), `CPUID`
  (0xE000ED00) and `ICTR` (0xE000E004), and writes 0xFF to one `NVIC_IPR` byte and reads it back (expect 0xF8 for
  5 bits). Then it powers PD_HIGH, copies a 3-word core-B stub into HIGHRAM0 (vector table at offset 0: SP inside
  HIGHRAM1, reset handler), releases core B (sequence in [dualcore.md](dualcore.md)); the stub stores the same four
  values for its own core into a HIGHRAM1 word block and spins. Core A reports all eight values by blinking the
  backlight (GPIO2_4 as plain output, one burst per nibble) or on the LCD once the display driver exists. No storage
  writes, recoverable by the D-pad Right + Power path [AP30].

### Boot chain [TRM ch2.2; AP30]
1. **MaskROM** (16 KiB at 0x00000000) tries SPI NOR, SPI NAND, eMMC, SD card, then USB, always in this order
   [AP30 ROM code, 2026-12-27]. On the AP30 it
   reads the IDB from the eMMC hidden area (5 identical, RC4-scrambled copies 1024 sectors apart) [AP30]. Its USB-boot
   entry pointer is the word at ROM 0x8C [AP30, used by the stock reboot path].
2. **Stages A/B** (2 KiB each, identical, stack 0x03002000) then **stage C**, the main loader (18 KiB, linked at
   0x03000000, runs with VTOR 0x0304A000, stack top 0x03090000) [AP30].
3. **Loader decisions** in words: it drives POWERHOLD high first; reads the boot marker in the low half of
   `PMU_SYS_REG3` (0x5002004C; survives soft resets, cleared by a power-on reset); `0x18BF` → MaskROM USB; `0x18AF` /
   `0x18EF` → Rockusb loader mode (`2207:262d`); otherwise it samples SAR-ADC channel 1 ~500 times and enters loader
   mode if it stays ≤ 0x40 (the 0 V ladder slot) while VBUS (`GRF_SOC_USB_STATUS` 0x500100E8 bit 1) is present. Else it
   boots FW1, falling back to FW2 only if FW1 fails the image check; `0x18CF` makes FW2 sticky across soft resets
   [AP30].
4. **No valid image at all:** the loader spins; only the button path gets out [AP30].

### RKnanoFW image: what the loader accepts [AP30]
* **Header** (512 bytes at slot offset 0): ASCII `RKnanoFW` at +0x1F8; `u32 size` at +0x1F4 = offset of the header
  copy; stage group at +0x50 (`u32 count`, then four `{u32 offset, u32 size}`), so **stage[3].offset is at +0x6C**.
  Date/version fields are ignored by the loader (the stock *updater* compares dates) [AP30].
* **Header copy:** the 512 bytes at slot offset `size` must equal the header byte for byte [AP30].
* **No CRC, no signature, no version check** in the loader [AP30]. The trailing RKCRC32 is optional but cheap to keep.
* **Stage3** (at stage[3].offset): `u32 base` (stock 0x03050000), `u32 count`, then `count` records of eight `u32`:
  `code_va, code_pa, code_sz, data_va, data_pa, data_sz, bss_pa, bss_sz`. A `*_va` is a file position:
  `file offset in stage3 = va − base`; a `*_pa` is the load (run) address [AP30]
  ([AP30 formats](https://ap30.ensui.dev/formats/)).
* **What the loader does with it:** for records 0, 1 and 2 only: copy `code_sz` bytes to `code_pa`, copy `data_sz` bytes
  to `data_pa`, zero `bss_sz` bytes at `bss_pa`; then disable all NVIC lines (ICER0-7), set `VTOR` to the start of
  section 0's data (0x03004000 in every image seen), write AIRCR with VECTCLRACTIVE, load SP from word 0 and jump to
  word 1 of that table [AP30]. Supply three records even for a one-section image,
  with zero sizes in 1 and 2; whether the loader honours `count` < 3 is not verified [?].
* **Slots:** FW1 at eMMC physical sector 0x2000 (= loader LBA 0); FW2 at the loader LBA stored in the IDB (0xF000 on the
  measured unit); each slot 28 MiB [AP30]. Section 0 is the only part the loader takes from FW2 on a fallback.
* **Stock vector-table trick:** section 0 data begins with a boot table whose reset entry is a trampoline; the
  trampoline clears SHCSR, stops SysTick, disables all NVIC lines, zeroes section 0 bss, sets VTOR = 0x03050000 (the
  table at the start of section 0 *code*: SP 0x03004000, reset = the stock main initialisation), writes VECTCLRACTIVE
  and loads SP/PC from that table [AP30]. Later the RAM table at 0x03004000 is rebuilt (57 entries) and VTOR moved back
  to it when the first handler is registered [AP30].

### Reset sources [TRM ch3.4, fig 3-5]
| Source | Scope | Notes |
|---|---|---|
| NPOR (power-on) | whole chip; waits for PLL lock, then 256 cycles | [TRM ch3.4]. On the AP30 the ~8 s Power long-press also produces a power-on-class reset (clears `PMU_SYS_REG3`) [AP30 device] |
| WDT (`soc_wdt_rstn`) | system reset | what it preserves: [memory_map.md](memory_map.md) Open question 3 |
| Per-module soft resets | `CRU_SOFTRSTn_CON` bits, write-masked, 1 = held in reset | [TRM ch3.7] |
| Global soft reset | write 0xFDB9 to `CRU_GLB_SRST_FST_VALUE` (CRU +0xF4); self-clearing; resets everything except GRF and GPIOs; `CRU_GLB_CNT_TH` (+0xF8) sets the wait | [TRM ch3.4, ch3.7]; unused by stock [AP30] |
| `SYSRESETREQ` (AIRCR = 0x05FA0007) | re-runs boot ROM + loader; `PMU_SYS_REG3` survives | [AP30 device: loader marker behaviour]; which blocks it resets: [memory_map.md](memory_map.md) Open question 5 |

### CRU: PLL, clock tree, gates, resets (base 0x40180000) [TRM ch3]
**Sources:** one 24 MHz crystal (`xin24m`), one SoC PLL ("APLL"), the USB PHY's 480 MHz output, and the ACODEC's audio
PLL [TRM ch3.3, fig 3-2; ch3.7 MODE_CON].

**PLL** (integer mode when `dsmpd` = 1): `VCO = 24 MHz / refdiv × fbdiv`, `out = VCO / postdiv1 / postdiv2`; fractional
mode adds `frac / 2^24` to fbdiv [TRM ch3.6].

| Register | Offset | Fields that matter | Reset |
|---|---|---|---|
| `CRU_APLL_CON0` | 0x00 | 15 bypass, 14:12 postdiv1, 11:0 fbdiv (write mask 31:16) | 0x00004064 |
| `CRU_APLL_CON1` | 0x04 | 15 reset mode (1 = software reset), 14 power-down, 12 `dsmpd` (1 = integer), **10 lock (RO)**, 8:6 postdiv2, 5:0 refdiv | 0x00001042 |
| `CRU_APLL_CON2` | 0x08 | 27 four-phase PD, 26 VCO-out PD, 25 post-divider PD, 24 DAC PD, 23:0 frac (no write mask) | 0x00000001 |
| `CRU_MODE_CON` | 0x10 | 0: 0 = slow (crystal), 1 = PLL; 4: USB 480 M from PHY; 5: ACODEC PLL in use; 13:8 crystal divider in slow mode (`24 MHz / (n+1)`) | 0 |
| `CRU_CLKSEL0_CON` | 0x14 | 15 core-B source (0 PLL, 1 USB 480 M), 14:12 core-B divider, 10:8 core-B SysTick-clock divider, 6:4 core-A SysTick-clock divider, 3 core-A source, 2:0 core-A divider; all `clk = src / (n+1)` | 0x00000331 |
| `CRU_CLKSEL1_CON` | 0x18 | 9:8 APB (`pclk_logic`) divider: 1, 2, 4, 8 | 0x00000100 |
| `CRU_CLKSEL2..12_CON` | 0x1C-0x44 | per-peripheral source (24 MHz or PLL, some USB 480 M) + divider: timers (2), I2S1/I2S0 (3/4), EBC (5), SAR-ADC (6, from 24 MHz), SDMMC/eMMC (7), SPI (8), UART0/1 (9), UART2/SFC (10), UART3/test-out (11), UART4/5 (12) | |
| `CRU_CLK_FRACDIV_CON0/1` | 0x50/0x54 | I2S0 / I2S1 fractional dividers (ratio must exceed 20) | 0x0BB8EA60 |
| `CRU_CLKGATEn_CON` | 0x80 + 4n, n = 0..9 | 1 = clock **off** | 0 (all on) |
| `CRU_SOFTRSTn_CON` | 0xC0 + 4n, n = 0..3 | 1 = held in reset | 0, except SOFTRST3 = 0x4 (**core B held in reset**) |
| `CRU_STCLK_CON0/1` | 0xE0/0xE4 | "stick clk counter" (24 bit) for each core; meaning not described | 1 |

Rules from the TRM: switch to slow mode before changing the PLL and wait for lock; post-divider or bypass changes can
glitch the output [TRM ch3.5, ch3.6]. Bus clocks: the core's hclk follows its core clock; `pclk_logic` = hclk / 1-8
[TRM fig 3-2, ch3.7]. Limits quoted elsewhere disagree (system / core-B max 200 / 400 MHz in the SDK guide, 250 / 500 MHz
in the EVK guide) [EVK]; the stock manager caps at 200 / 450 MHz [AP30].

**Gate / reset ids** (stock numbering, the register bit names are the TRM's) [TRM ch3.7; AP30 usage]:

| id | Gate (CLKGATE) | Reset (SOFTRST) | id | Gate | Reset |
|---|---|---|---|---|---|
| 0x00 | clk_sys_core | usbotg | 0x14 | clk_i2s0_src | timer0 |
| 0x01 | hclk_sys_core | usbphy | 0x15 | clk_i2s_frac_src | timer1 |
| 0x02 | **hclk_cal_core** (core B) | usbglb | 0x16 | clk_i2s | saradc |
| 0x03 | hclk_logic | i2s0 | 0x17 | dclk_ebc_src | pwm0 |
| 0x04 | pclk_logic | i2s1 | 0x18-0x1B | clk_sdmmc, clk_emmc, clk_spi0, clk_spi1 | pwm1, sfc, i2c0, i2c1 |
| 0x05-0x07 | —, hclk_pmu, clk_usbphy | spi0, spi1, uart0 | 0x1C-0x1F | clk_uart0, clk_uart1, clk_uart2, clk_test | i2c2, ebc, mailbox, wdt |
| 0x08 | clk_sfc | uart1 | 0x20-0x23 | clk_uart3/4/5 (0x20-0x22) | high_matrix, highram1, highram0, hifi |
| 0x0A | clk_saradc | bootrom | 0x25-0x29 | | uart3, uart4, uart5, gpio0 (0x28), gpio1 (0x29) |
| 0x0B / 0x0C | clk_timer0 / clk_timer1 | sysram1 / sysram0 | 0x30-0x39 | hdram0-7, hdram interface, hclk_hifi | 0x30 acodec, 0x31 sys_core, **0x32 cal_core**, 0x33 brg_to_pmu, 0x35 pmu, 0x36 async_brg, 0x37 dma2 |
| 0x0D / 0x0E | pclk_pmu / clk_acodec | lcdc / imdct | 0x40-0x4C | hiram0-3, hiram interface (0x48), hclk_high, hclk_high_matrix, hclk_high_dma, hclk_async_brg | |
| 0x0F | | synth | 0x50-0x5A | pclk_pmu (0x50), pclk_grf (0x53), pclk_gpio2 (0x54), clk24m (0x55), pmu_ram interface/0/1 (0x56-0x58), clk_pvtm (0x5A) | |
| 0x10-0x13 | clk_i2s1_src, clk_i2s1_frac_src, clk_i2s1_out, clk_i2s1 | sysdma, sdmmc, sdio, sysmatrix | 0x60-0x6F | dram0-7, dram interface, hclk_apb_brg, hclk_usbc, hclk_sdmmc, hclk_emmc, hclk_ebc, hclk_synth, hclk_sfc | |
| | | | 0x70-0x7F | iram0-7, iram interface, hclk_bootrom, hclk_bus_matrix, hclk_ahb_brg, hclk_1tom_brg, hclk_dma (DMAC1), hclk_imdct, hclk_lcdc | |
| | | | 0x80-0x8F | hclk_pmu_apb_brg, pclk_i2s0/1, pclk_i2c0/1/2, pclk_spi0/1, pclk_uart0-5, pclk_timer (0x8E), pclk_wdt (0x8F) | |
| | | | 0x90-0x98 | pclk_pwm0/1, pclk_mailbox, pclk_saradc, pclk_gpio0/1, pclk_acodec, pclk_async_brg, pclk_lgc_matrix | |

(Gate and reset with the same id are different registers: e.g. 0x32 is gate `hdram2` and reset `cal_core`.)

### PMU (base 0x50020000) [TRM ch5]
* Domains: **PD_PMU** (PMU, GRF, GPIO2, PMU-SRAM; voltage domain VD_PMU, always on), **PD_LOGIC** (system core,
  SYSRAM, ROM, all other peripherals), **PD_HIGH** (core B, HIFIACC, HIGHRAM, DMAC2) [TRM ch5.2 table 5-1].
* `PMU_PWRDN_CON` (+0x0C) bit 1: power PD_HIGH down; `PMU_PWRDN_ST` (+0x10) bit 1: PD_HIGH state, bit 0: VD_LOGIC state
  [TRM ch5.4].
* `PMU_SYS_REG0..3` (+0x40..+0x4C): general-purpose words in the always-on domain; REG3 survives `SYSRESETREQ` and is
  cleared by a power-on reset [AP30 device], REG0-2 presumably behave the same [?]. REG3 is the loader's boot-mode
  marker (the loader writes `0xFFFF0000 | value` and compares the low half) [TRM ch5.4; AP30].
* Low-power mode (`PMU_PWRMODE_CON` bit 0) with optional crystal/PLL power-down and wake-up only from GPIO2 / its
  interrupt [TRM ch5.3]. The stock firmware never enters it [AP30: only PWRDN_CON and SYS_REG3 are accessed]. Belongs
  to a future power spec.

### GRF (base 0x50010000) [TRM ch4]
| Register | Offset | Use |
|---|---|---|
| `GRF_GPIOxy_IOMUX` | `0x20·bank + 4·port` (port A-D = 0-3) | 2 bits per pin, 8 pins per register, write-enable bits 31:16; 0 = GPIO, 1-3 = the alternate functions in the datasheet pin-mux table |
| `GRF_GPIOxy_PULL` | `0x20·bank + 0x10 + 4·port` | 1 bit per pin: **0 = pull enabled** (direction fixed by the pad type, the default pull in the datasheet pin table), 1 = no pull; write-enable bits 23:16 |
| `GRF_USBPHY_CON0-11`, `GRF_UOC_CON0-2` | 0x80-0xB8 | USB PHY / OTG ([peripherals.md](peripherals.md)) |
| `GRF_IOMUX_CON` | 0xBC | selects which pin group carries I2C0/1/2 (A/B/C), SPI0/1 (A/B), UART1 (A/B), UART2 (A/B/C); bit 12 routes I2S0 to the internal ACODEC instead of pads |
| `GRF_INTER_CON0` | 0xC4 | bit 0 **`force_jtag`** (reset 1: JTAG0 owns its pads), bit 1 DMA request select UART0/UART2, bits 5/6/12-15 SRAM response cycles, bit 8 `noc_remap` |
| `GRF_GRF_VREF_CON` | 0xCC | SAR-ADC reference control |
| `GRF_SOC_STATUS0/1` | 0xE0/0xE4 | core A / core B sleeping, sleepdeep, lockup, halted |
| `GRF_SOC_USB_STATUS` | 0xE8 | bit 0 VBUS valid, bit 1 B-session valid (the bit the stock code and the loader use as "VBUS"), bit 2 A-valid, bit 3 session end |
| `GRF_PRJ_ID` / `GRF_CPU_ID` | 0xF8 / 0xFC | project id (reset 0xDDDDDDDD) / which core is reading |

### Interrupts [TRM ch2.3 table 2-1; AP30 vector tables, priority table, handler registrations]
All lines are active-high level, not configurable [TRM ch2.3]. Each core has its own NVIC; the mailbox drives four lines
into each core (A→B into core B, B→A into core A) [TRM ch1.1]. Stock use, priorities (byte value, PRIGROUP 5) and
handler roles:

| IRQ | Source | Stock core A use [AP30] | Default prio | IRQ | Source | Stock core A use [AP30] | Default prio |
|---|---|---|---|---|---|---|---|
| 0 | SFC | — | 0x90 | 21 | UART5 | stub → common UART ISR | 0xF8 |
| 1 | SYNTH (MP3) | — (core B uses it) | 0x80 | 22 | UART4 | stub | 0xF8 |
| 2 | EBC | — | 0xB8 | 23 | UART3 | stub | 0xB8 |
| 3 | eMMC | storage driver | 0x40 | 24 | UART2 | stub | 0xF8 |
| 4 | SDMMC | storage driver | 0x40 | 25 | UART1 | stub (BT link) | 0x78 |
| 5 | USB OTG | USB stack | 0x80 | 26 | UART0 | stub | 0xB8 |
| 6 | DMAC1 | DMA completion | **0x00** | 27 / 28 | SPI1 / SPI0 | — | 0xB8 |
| 7 | IMDCT (MP3) | — (core B uses it) | 0x48 | 29 / 30 / 31 | I2C2 / I2C1 / I2C0 | common I2C ISR | 0xB8 |
| 8 | WDT | pre-reset warning | **0x00** | 32 / 33 | I2S1 / I2S0 | — | 0xB8 |
| 9 | mailbox 0 | core B ready / sync | 0xC0 | 34 | HIFIACC | — (core B side) | 0xF8 |
| 10 | mailbox 1 | decoder control (playback engine) | 0xC0 | 35 | PMU | — | 0xF8 |
| 11 | mailbox 2 | file service (playback engine) | 0x80 | 36 | GPIO2 | per-pin dispatcher | 0xF8 |
| 12 | mailbox 3 | core-B debug text | 0xC0 | 37 / 38 | GPIO1 / GPIO0 | — | 0xF8 |
| 13-15 | reserved | — | 0xA0-0xB0 | 39 | LCDC | — | 0xF8 |
| 16 / 17 | PWM1 / PWM0 | — | 0xB8 / 0x50 | 40 | DMAC2 | — (core B side) | 0xF8 |
| 18 / 19 | TIMER ch1 / ch0 | — / key-scan tick | 0xF8 | 20 | SAR-ADC | conversion done | 0xC0 |

System exceptions in stock: MemManage, BusFault, UsageFault enabled at priority 0; SVCall and DebugMonitor 0xF8
(unused); **SysTick 0x88**; **PendSV 0xC0, set to 0xE0** (lowest group) by the playback engine [AP30 stock priority
table and priority changes]. The table stores 0x3FF8 for "lowest": only 0xF8 lands in the byte; the excess
spills into the next byte and is overwritten by the next entry [AP30; harmless]. With PRIGROUP 5 the top two
implemented bits are the pre-emption level (4 levels: 0x00-0x38, 0x40-0x78, 0x80-0xB8, 0xC0-0xF8), the other three a
sub-priority [ARM; AP30 AIRCR = 0x05FA0500].

Core B: its runtime uses the same numbering: mailbox lines 9-12 (A→B direction), SYNTH 1, IMDCT 7, DMAC2 40, SysTick
[AP30 core-B handler registrations; EM: DMAC2 = 0x38]. Whether every line reaches both NVICs: Open question 4.

### SysTick, TIMER, WDT [ARM; TRM ch18, ch20]
* **SysTick** (per core): 24-bit reload; clock = core clock (`CSR.CLKSOURCE` = 1) or the "external reference", which
  here is the per-core `stclk` from `CRU_CLKSEL0` (core clock / (n+1)) [ARM; TRM fig 3-2; AP30: both cores select the
  core clock]. At 200 MHz the longest period is ~84 ms.
* **TIMER** (0x400E0000, IRQ 19 = channel 0, IRQ 18 = channel 1): two 64-bit down-counters, channel stride 0x20:
  load low/high +0x00/+0x04, current value low/high +0x08/+0x0C, control +0x10 (bit 0 enable, bit 1 mode, bit 2
  interrupt **unmask**), status +0x18 (write 1 to clear). Reload happens on enable and, in free-running mode, at zero.
  Change registers only while disabled. Clock: 24 MHz or `pclk_logic`, 5-bit divider (`CRU_CLKSEL2`) [TRM ch18,
  ch3.7]. The TRM contradicts itself on the mode bit (§18.3.2: 1 = free-running; register table: 0 = free-running);
  the stock code leaves it 0 and gets a periodic tick [AP30 stock timer start code], so the table is right. Gates 0x0B/0x0C +
  0x8E, resets 0x14/0x15.
* **WDT** (0x40120000, IRQ 8; DesignWare): `CR` +0x00 (bits 4:2 reset pulse 2^(n+1) pclk, bit 1 response mode: 1 =
  interrupt first and reset on the second timeout, bit 0 enable), `TORR` +0x04 (period = 2^(16+n) pclk cycles, takes
  effect at the next restart), `CCVR` +0x08, `CRR` +0x0C (write 0x76 to restart), `STAT` +0x10, `EOI` +0x14 (read to
  clear the interrupt). **Counts `pclk`**, so the timeout scales with the APB clock [TRM ch20]. Gate 0x8F, reset 0x1F.

### GPIO [TRM ch19; DS]
* Banks: GPIO0 0x40160000 (IRQ 38), GPIO1 0x40170000 (IRQ 37), **GPIO2 0x50030000 (IRQ 36, always-on PD_PMU, the only
  wake-up source)** [TRM fig 2-1, ch2.3, ch5.3.3]. LFBGA121 bonds 26 + 12 + 18 = 56 GPIOs [DS pin tables].
* DesignWare APB GPIO: `DR` +0x00, `DDR` +0x04 (1 = output), `INTEN` +0x30, `INTMASK` +0x34, `INTTYPE_LEVEL` +0x38
  (1 = edge), `INT_POLARITY` +0x3C, `INT_STATUS` +0x40, `RAW` +0x44, `DEBOUNCE` +0x48, `EOI` +0x4C (edge clear),
  `EXT_PORT` +0x50 (pin input), `LS_SYNC` +0x60 [TRM ch19.3]. **No write mask**: DR/DDR updates are read-modify-write
  and need one owner or an interrupt-safe lock.
* Pin numbering in the stock code: `bank_n` with n = 8·port + bit (GPIO2_B6 = GPIO2_14) [AP30].

### SAR-ADC (0x400D0000, IRQ 20) [TRM ch17]
8 channels, 10-bit, single conversion; up to 100 kS/s at a 1 MHz ADC clock (the datasheet's "200 kHz" disagrees) [TRM
ch17.1; DS]. `DATA` +0x00 (bits 9:0), `STAS` +0x04 (bit 0 busy), `CTRL` +0x08: bits 2:0 channel, **bit 3 power up**,
**bit 4 start** (self-clearing), bit 5 interrupt enable, bit 6 interrupt flag (write 0 to clear). ADC clock =
24 MHz / (`CRU_CLKSEL6` + 1) [TRM ch17.4, ch3.7]. Gates 0x0A + 0x93, reset 0x16.

### PWM (PWM0 0x400F0000 IRQ 17, PWM1 0x40100000 IRQ 16) [TRM ch21]
Each block has four channels at stride 0x10 (`CNT`, `PERIOD_HPR`, `DUTY_LPR`, `CTRL`) plus `INTSTS` +0x40 / `INT_EN`
+0x44; only one channel of PWM1 is bonded, so 5 outputs in total. Modes: continuous, one-shot (N+1 periods + IRQ),
capture. Period/duty are shadowed and apply at the end of the current period [TRM ch21.1-21.3]. Clocked from its pclk
(gates 0x90 / 0x91; resets 0x17 / 0x18). Board use (backlight): [display_input.md](display_input.md).

### DMA controllers [TRM ch2.4, ch8]
| | DMAC1 | DMAC2 |
|---|---|---|
| Base / IRQ | 0x60000000 / 6 | 0x01070000 / 40 |
| Domain | PD_LOGIC | PD_HIGH (only while core B's domain is on) |
| Channels | 6 | 2 |
| Requests | 0 I2S0 TX, 1 I2S0 RX, 2 **I2S1 TX**, 3 I2S1 RX, 4/5 SPI0 TX/RX, 6/7 SPI1 TX/RX, 8/9 UART0-or-UART2 TX/RX (`GRF_INTER_CON0` bit 1), 10/11 UART1 TX/RX, 12 SDMMC, 13 eMMC, 14 VOP | 0 HIFI RX, 1 HIFI TX |
| Gate / reset | `hclk_dma` 0x7D / `sysdma` 0x10 | `hclk_high_dma` 0x4B / `dma2` 0x37 |

Both are the DesignWare AHB DMAC layout: per-channel block at stride 0x58 (`SAR` +0, `DAR` +8, `LLP` +0x10, `CTL`
+0x18/+0x1C, `CFG` +0x40/+0x44 ...), interrupt raw/status/mask/clear groups from +0x2C0, `DmaCfgReg` +0x398, `ChEnReg`
+0x3A0; linked lists and auto-reload on every channel; requests are level, high [TRM ch8.1, ch8.3]. The ch2.4 prose says
the UART0/UART2 choice applies to requests "5 and 6"; the table puts it on 8 and 9 (trust the table [?]).

## [board: AP30]

### Boot handoff: the state our image starts in [AP30 loader stage C unless tagged]
| Item | State at entry | Kernel action |
|---|---|---|
| Core / mode | core A, privileged thread mode, MSP = word 0 of the table at 0x03004000, VTOR = 0x03004000 | set VTOR to the final table |
| NVIC | all lines disabled (ICER0-7); pending bits not cleared by the loader | clear pending, set priorities |
| SysTick, SHCSR | both cleared by the loader [AP30, 2026-12-27] | stop SysTick and clear SHCSR all the same |
| PRIMASK / FAULTMASK | PRIMASK 0 (interrupts enabled) [AP30]; NVIC lines disabled, their **pending bits kept**; FAULTMASK not known [?] | set explicitly; clear the pending bits before any line is enabled |
| `PMU_SYS_REG3` low half | **0x18DF = booted from FW1, 0x18CF = booted from FW2** | read it to know the slot; clear only if the FW2 stickiness is unwanted |
| POWERHOLD (GPIO2_6) | output, high | keep high; drive low only to power off |
| PLL | 48 MHz normal mode if it was not already (refdiv 1, fbdiv 32, postdiv 4 × 4: VCO 768 MHz); APB divider /2; fixed ~1 ms wait, no lock poll | reprogram clocks |
| System-core divider | left as the ROM set it (reset value is /2) [?] | Open question 1 |
| UART | UART1 clock from 24 MHz, UART1A TX muxed on GPIO2_16, 115200 8N1 (the loader banner goes out here; on the AP30 that pin drives the Bluetooth module's RX) | re-init or release the pin |
| SAR-ADC | powered, ADC clock 24 MHz / 24 = 1 MHz, reference control written | reuse or reset |
| eMMC | controller clocked (24 MHz from the crystal, 1-bit, CTRL 0x10, PWREN 1), pins muxed [measured, munix M6a]; card state not read (M6a re-identifies with CMD0) | [storage.md](storage.md) |
| `force_jtag` | not written by the loader → still 1 (JTAG0 on its pads) [inference] | the stock pin setup clears it; keep it set during development if GPIO2_14/15 are free for SWD (GPIO2_15 is the LCD reset) [AP30] |
| WDT | not started (no WDT access in stage C) | start our own |
| Core B / PD_HIGH | core B in reset (hardware default), PD_HIGH powered (reset default) | power PD_HIGH down until needed (stock does) |
| RAM | sections 0-2 loaded, their bss zeroed; loader footprint holds stale data | [memory_map.md](memory_map.md) |

### Stock clock policy [AP30 stock clock manager and its requirement table; EM §3.0]
* **Requirement table:** 36 "module" ids, each with six targets: PLL, system core, system bus, APB, core B, core-B bus.
  Every active module's targets are **added**; results are clamped: floors 96 MHz on the first four (except in the
  idle state), caps PLL 450 MHz, system core 200 MHz, system bus 200 MHz, APB 75 MHz, core B 450 MHz.
* Examples (id: PLL/sys/bus/APB/coreB/coreB-bus in MHz): 2 base system 96/96/96/96/0/0 and 3 UI/display
  200/200/200/75/0/0 (both on from boot); 0x1A pictures, e-book, cover art 450/200/200/75/0/0; 0x1E library rebuild and
  favourites 400/200/200/75/0/0; 0x23 file-system work (remount, delete, background scan) 450/200/200/75/450/450;
  0x1F USB VBUS service 400/200/200/75/400/400; 4 USB audio 48 MHz flat; 5-22 decoding profiles with core B at
  300-480 MHz, chosen per format and sample rate by the playback engine ([audio.md](audio.md)).
* **Derivation of a configuration:** pick the smallest PLL frequency that both core targets divide (dividers 1-8, VCO
  search up to 1.6 GHz), core clocks = PLL / divider, bus = core, APB = bus / 2^n (n ≤ 3) not above its target. With
  only the boot modules active: PLL 200 MHz, system core 200 MHz, APB 50 MHz [AP30 derivation; the same values RECHO
  reads back on the Echo Mini, EM §3.0]. At or below 24 MHz the code runs from the crystal through the `MODE_CON`
  divider instead, down to 375 kHz.
* **Change protocol** (order matters): (1) mask the PendSV audio service, tell core B a change is coming (A→B mailbox
  channel 0 command 2, wait up to ~50 ms for its acknowledge) and suspend DMAC1 channels 0-4 (channel 5, the I2S feed,
  keeps running: audio clocks come from the ACODEC PLL, not the SoC PLL [AP30; audio.md]); (2) program the PLL and
  dividers (sequence in Behaviour 2); (3) resume DMA, notify core B (command 4), unmask the service; (4) re-time SysTick
  to 10 ms, re-derive the SD/eMMC card clocks and the LCD MCU-bus timing for the new frequency.
* The 0x90-byte clock-info block given to core B is copied only when core B starts, so core B's view goes stale after
  a later change [EM §1.4; dualcore.md].
* **MUNIX (2026-12-21):** core A's divider and the APB divider can change at run time with the PLL, and so core B,
  untouched (`rk_clk_core_div`); ap30emu: playback unbroken at 50 MHz and through every switch, core A ~10-20 %
  busy at 50 MHz while playing. The power saving is measured on the device (munix T14) before a clock policy is
  chosen [EMU].

### Stock interrupt and OS-layer timing [AP30]
* SysTick at 10 ms on core A (and on core B); its ISR increments a tick counter and runs a software-timer list
  (period in ticks, one-shot or repeating, callback in interrupt context).
* PendSV = deferred "user ISR": the I2S DMA-done interrupt requests it to refill audio buffers; it can be masked
  together with mailbox IRQs 10/11 by a nesting counter.
* Critical sections = global `cpsid i` with a nesting counter; one USB-only variant masks IRQ 5.
* Idle: the main loop and blocking waits execute `WFI` [AP30].
* Watchdog: started by the stock boot code with CR = 0x16 (64-cycle pulse, interrupt then reset, enable) and TORR = 13
  (2^29 pclk cycles: ~10.7 s at the boot APB clock of 50 MHz, so ~21 s to the reset). Kicked from 60 places including
  long file-system loops. Its ISR just spins until the second timeout resets. Stopped before reboot and power-off.
* Crash handler (the stock default handler, on every unregistered vector): selects ROM-at-0 (`noc_remap` = 0) and prints PC, LR,
  MSP, PSP on UART1 (the Bluetooth link), then hangs until the watchdog or the 8 s Power reset.

### Boot-time gate and reset state set by the stock boot code [AP30]
Values are written once with full masks; the kernel can use them as a known-good "everything idle" baseline.
| Register | Value written | Meaning (bits set = gated / held in reset) |
|---|---|---|
| CLKGATE0 | 0x7FFF1FA4 | core-B bus clock, USB PHY, SFC, SAR-ADC, timer0/1 off; bits 5 and 9 are set too but reserved in the TRM |
| CLKGATE1 | 0xFFFFCF9F | all I2S, EBC, SDMMC, eMMC, SPI, UART2, test-out off (UART0/1 on) |
| CLKGATE2 | 0x00070007 | UART3-5 off |
| CLKGATE3 / 4 | 0x03FF03FF / 0x1FFF1FFF | all of PD_HIGH off (HIGHRAM banks, HIFIACC, DMAC2, bridge) |
| CLKGATE5 | 0x07EF0606 | PVTM off; PMU-SRAM, GRF, GPIO2, PMU on |
| CLKGATE6 | 0xFFFFEC00 | SFC, SYNTH, EBC, SDMMC, USB AHB off; SYSRAM1 banks on |
| CLKGATE7 | 0xFFFF4000 | IMDCT off; SYSRAM0 banks, DMAC1, LCDC, ROM on |
| CLKGATE8 | 0xFFFFFCFE | every APB peripheral clock off except UART0/1 and the PMU bridge |
| CLKGATE9 | 0x01FF0004 | mailbox off |
| SOFTRST0 | 0xFFFFE67F | USB, I2S0/1, SPI0/1, UART2, boot ROM, LCDC, IMDCT, SYNTH held |
| SOFTRST1 | 0xFFFFFE32 | SDMMC, timers, SFC, I2C0-2, EBC, mailbox, WDT held |
| SOFTRST2 | 0x03FF00FF | PD_HIGH matrix/RAM/HIFI and UART3-5 held; GPIO0/1 released |
| SOFTRST3 | 0x00FF00D4 | core B, async bridge, DMAC2 held (bit 4 is set too but reserved in the TRM) |
Drivers then ungate and release their own block on open (stock gate / soft-reset helper callers).

### Platform pins [AP30; DS]
| Pin | Role | Notes |
|---|---|---|
| GPIO2_6 (ball A1) | POWERHOLD output | high = stay on; the board's supply is held by PLAYON, POWERHOLD or VBUS [EVK Sch22 p.8, AP30] |
| GPIO2_5 (A2) | PLAYON / Power key input | also triggers the external ~8 s hard reset [AP30 device] |
| GPIO2_16 / GPIO2_17 (D2 / D3) | UART1A TX / RX | loader banner and stock crash dump go here; wired to the Bluetooth module [AP30] |
| GPIO2_14 / GPIO2_15 | JTAG0 TMS / TCK (SWD, core A) | GPIO2_15 = LCD reset on the AP30 [AP30] |
| GPIO2_12 / GPIO2_13 | JTAG1 (core B) | used as I2C1C for the DAC [AP30] |
| ADC ch1 / ch0 | key ladder (loader key = 0 V slot = D-pad Right) / battery | [AP30] |
Full mux table: the RKNanoD datasheet pin tables; board wiring: [AP30 hardware](https://ap30.ensui.dev/hardware/).

## Behaviour (required sequences, in our words)

### 1. Early boot of our image
1. Entry code (from the table at 0x03004000): disable interrupts, stop SysTick, clear SHCSR, disable and un-pend all NVIC
   lines; do not trust any loader state beyond the table above.
2. Copy/zero anything not covered by sections 0-2 (only those are loaded) and set VTOR to the kernel's table (RAM or
   code). 57 entries = 228 bytes, so the table must be **256-byte aligned** [ARM: VTOR alignment = table size rounded
   up to a power of two]; 0x03004000 and 0x03050000 both qualify.
3. Read and record `PMU_SYS_REG3` (boot slot) and, if wanted, the ROM words the loader saved at 0x03088000 before
   overwriting that area ([memory_map.md](memory_map.md)).
4. Keep POWERHOLD high (it already is). Decide `force_jtag` (keep 1 for SWD during development; clear before using
   GPIO2_14/15 as GPIOs).
5. Put the clock tree in a known state (sequence 2), set the SRAM response-cycle bits for the target, then start
   SysTick and the watchdog.
6. Power PD_HIGH down unless core B or HIGHRAM is needed soon ([dualcore.md](dualcore.md)).

### 1a. A small first stage (2026-12-27; runs on the device)
The loader reads the image's sections one sector per command and prints a line after each at 115200 baud: about 3.56 ms
a sector [AP30, code], so about 1.2 s for the 340 sectors of the AP30 player. The same bytes take some
20 ms with 4 bits, 50 MHz and DMA.
* **First stage:** 9.4 KiB of code at 0x03012000, which the main image does not load into (the player's frame buffer);
  only its boot vector table lies at 0x03004000. With it the loader reads some 20 sectors instead of 340. It sets
  200 MHz, brings the internal flash up (read-only driver), finds the booted slot by the marker, and reads the main
  image's code and data from the slot's resource store ("main.code", "main.data") to their places, each checked by its
  CRC-32. Then it starts the main image as the loader would: MSP and VTOR from the table at 0x03004000, interrupts
  enabled, nothing pending, the card in idle.
* **A read error or damaged data:** three tries in all. With USB power, then the reboot into the loader's USB mode
  (marker 0x18AF), where a damaged slot can be written again; never a loop. Without it that mode would leave the
  player on and stuck until the long press, so POWERHOLD goes low and it switches off.
* **Not covered:** damage to the first stage itself; the loader checks no data (only the header and its copy).
* **In ap30emu:** the player starts 27 ms later than without it (the loader's own time is not modelled), shows the same
  picture, and a changed byte in the code, the data or the store's head ends in the loader's USB mode after 0.02 to
  0.08 s (switched off, without a cable).
* **Unchanged:** the container the loader checks, the slot, the loader. Only FW1 is written, as today.
* **Before it** [measured, AP30, the computer's USB log, resets out of the loader's USB mode, 2026-12]: back in the
  loader's USB mode after 0.62 s (51 restarts, median), MUNIX's player on USB after 2.71 to 2.73 s (6 restarts). The
  player's own part up to there is 1.05 s in ap30emu, which starts the image without the loader's time; that leaves
  about 1.7 s before our first instruction, and about 1.2 s of it for reading the image. Two small test images were
  there after 1.2 s.
* **With it** [measured the same way, 2026-12-27, one restart]: MUNIX's player on USB after 1.53 s, about 1.2 s
  sooner. Part of that is the player's own start, made shorter in the same image. More restarts, and starts on the
  battery: to do. The way out of a read error has run in ap30emu only.

### 2. Changing the PLL / core clocks [TRM ch3.5-3.6, ch3.10; AP30 stock PLL code; EM §3.0]
1. Quiesce clock users (protocol above): core B, DMA channels whose peripheral clock derives from the PLL.
2. Switch the system to the crystal (`MODE_CON` bit 0 = 0), set the core dividers to 1 and the APB divider to /2.
3. Hold the PLL in software reset and power-down (`APLL_CON1` bits 15 and 14), keep the DSM in integer mode, write
   fbdiv/postdiv1 (`CON0`) and refdiv/postdiv2 (`CON1`).
4. Set the SRAM response-cycle bits needed by the **new** frequencies.
5. Release power-down and wait for the lock bit (`APLL_CON1` bit 10), with a timeout.
6. Program the core dividers (`CLKSEL0`), then the APB divider (`CLKSEL1`), each followed by a short delay; then switch
   `MODE_CON` bit 0 to the PLL. **Without the short delays the mode write can be lost and the core stays at
   24 MHz / 2** [EM §3.0, device-verified on the Echo Mini].
7. Re-time SysTick, the watchdog expectation, UART baud divisors on PLL-derived clocks, SD/eMMC card clocks and the LCD
   bus timing; tell core B its new clock.

**Stock register sequence for 200 MHz [AP30, V1.7.8]:** the boot reaches 200 MHz via 96 MHz; both
give the same setting: refdiv 6, fbdiv 100, postdiv1 1, postdiv2 2 (VCO 400 MHz), integer mode, frac 0, core
dividers 1, APB = hclk / 4 (50 MHz). Order: (1) if on the PLL: slow mode, all CLKSEL0 dividers to 1, APB divider to
1; (2) `APLL_CON1` software-reset select, then power-down, each as its own masked write; (3) `APLL_CON2` = only the
four-phase output powered down; (4) `CON0` (postdiv1, fbdiv), `CON1` (integer mode, postdiv2, refdiv); (5) `CON2`
keeps only its power-down bits (frac 0); (6) power-down released (the reset-select bit stays set); (7) response-cycle
bits 12 / 13 / 6 set, core-B bits 14 / 15 cleared; (8) `VOP_MCU_TIMING` = 0x1041 (still on the crystal); (9) lock
wait with interrupts off, bounded loop, no error path; (10) CLKSEL0, short delay, CLKSEL1, short delay; (11) normal
mode. No barriers.
For ≤ 24 MHz targets: stay on the crystal, use the `MODE_CON` crystal divider, power the PLL down, clear the
response-cycle bits.

### 3. Interrupt setup
Set PRIGROUP, give every vector a defined priority (5 bits), register handlers, then enable lines. Keep DMA-completion
and watchdog-warning ISRs in the highest pre-emption group, SysTick above PendSV, and PendSV lowest so it can serve as
the context-switch / deferred-work exception. Clear a level-triggered source in the peripheral before returning, or it
re-enters at once [TRM ch2.3].

### 4. Reset and reboot paths [AP30]
* **Normal reboot:** stop the watchdog, quiesce peripherals and storage, PLL to slow mode, stop SysTick, disable and
  un-pend all NVIC lines, then AIRCR = 0x05FA0007 (`SYSRESETREQ`). The stock path also ungates every clock, releases
  every soft reset, returns every pin mux and pull to its default and selects ROM-at-0 first.
* **Reboot into loader USB mode:** as above, plus `PMU_SYS_REG3` = 0xFFFF18AF before the reset request. The loader
  serves USB while VBUS is present and ends in its "power down" spin once the
  cable is pulled, so the cable stays in: **no re-plug** [AP30, loader code]. The clock gates, soft resets and the
  USB PHY's GRF controls (`GRF_UOC_CON1/2`, `GRF_USBPHY_CON6`) must be back at their reset values first: a reset
  request does not reset the CRU or the GRF, and a reboot with the USB block gated, held in reset or its PHY suspended
  from the GRF leaves the loader invisible on USB [munix M13a R1 and R2, 2026-12-21/22: the player detached and
  nothing enumerated, with or without a re-plug]. **The official firmware leaves the PHY suspended on its way to the loader:** it suspends the PHY
  when it shuts its USB service down, and wakes it only on the branch to MaskROM USB [AP30 code, V1.7.8]. That fits what its loader command
  does on the device: a black screen and no loader on USB, 3 of 3 [AP30, device, V1.8.3, 2027-01-02]. That the loader runs there but stays
  invisible is the likely explanation, inferred, not proven. Turn the backlight off
  first: the panel keeps its last picture through the reset, and a black screen is the cue.
* **Reboot into MaskROM USB:** ROM-at-0, VTOR = 0, jump to the address stored at ROM 0x8C (stock; not
  yet tried by MUNIX on the device). Never through marker 0x18BF and the loader: the ROM then stops the PLL the CPU runs on [AP30
  code; the hang is ?].
* **Power off:** stop the watchdog, POWERHOLD low. With USB power present the board stays powered (VBUS holds the
  supply) [EVK Sch22 p.8; AP30 charge-screen boot].
* **Watchdog:** program TORR and CR (response mode as wanted), restart with 0x76, then enable. The timeout is in pclk
  cycles: recompute or keep margin across clock changes. In interrupt-first mode the ISR must clear (read `EOI`) or
  restart, else the second timeout resets.

## Interfaces (proposed for our kernel, not the stock API)
* `soc_boot_info()`: boot slot (FW1/FW2 from `PMU_SYS_REG3`), reset cause (to be defined once Open question 3 is
  answered), ROM handoff words.
* `clk_request(consumer, targets)` / `clk_release(consumer)`: requirement aggregation like the stock table but with
  max() instead of sums for the cores [design choice], plus change notifiers (`pre_change`, `post_change`) that SysTick,
  WDT, UART, SD/eMMC, LCD and core B subscribe to.
* `clk_gate(id, on)`, `rst_assert(id, on)`: thin wrappers over the masked CRU registers using the `reg × 16 + bit` ids.
* `irq_attach(irq, handler, prio)`, `irq_enable/disable`, `irq_lock()/unlock()` (nesting), `pendsv_request()`.
* `tick_now()`, `timer_oneshot(us, cb)` on TIMER ch1, periodic tick on SysTick; `wdt_start(ms)`, `wdt_kick()`.
* `gpio_set/get/dir(pin)` with per-bank locking, `pinmux_set(pin, func)`, `pull_set(pin, on)`.
* `adc_read(ch)` (blocking, 1 MHz clock), `pwm_set(ch, period_ns, duty_ns)`.
* `dma_alloc(controller, request)`, `dma_start(ch, desc)`, `dma_suspend/resume(ch)`.
* `soc_reboot(mode)` with modes normal / loader-USB / MaskROM-USB, and `soc_power_off()`.
* Optional component `mpu` (only linked if the device test finds one).

## Constraints
* Every loaded byte must lie outside the loader footprint, and the vector table must be the first thing in section 0's
  data ([memory_map.md](memory_map.md)).
* System core ≤ 200 MHz, core B ≤ 450 MHz until measured otherwise; the documents disagree [AP30 caps; EVK].
* The watchdog and every PLL-derived peripheral clock change with DVFS; the TIMER on 24 MHz does not (choose it for
  time-keeping) [TRM ch18.3.1, ch20].
* CRU and GRF writes are atomic per bit thanks to the masks, so both cores may touch them; `PMU_PWRDN_CON`, GPIO
  `DR/DDR` and the NVIC-shared assumptions are not (one owner each) [TRM ch3.7, ch4, ch5, ch19].
* Interrupt lines are level-only; edge semantics exist only inside GPIO [TRM ch2.3, ch19].
* UART1A (the only UART the loader configures) is the Bluetooth link on the AP30; a debug console needs another route
  (USB, a test pad, or JTAG/SWD) [AP30].

## Open questions (ranked by how much they block kernel design)
1. **MPU on core A / core B** (decides whether the kernel can isolate tasks or codecs): the device test in § Privilege
   and protection. Same image answers CPUID (revision), ICTR (line count) and the 5-bit priority claim.
2. **Exact clock state at handoff** (system-core divider, whether the ROM changed CLKSEL0; the meaning of the ROM's
   words at 0x03050000): dump `CRU_APLL_CON0-2`, `MODE_CON`, `CLKSEL0/1` and 0x03088000-0x0308000B first thing in a
   minimal image (cold boot and after `SYSRESETREQ`). Only blocks "trust the loader's clocks", which the kernel should
   not do anyway.
3. **Reset semantics** (WDT vs `SYSRESETREQ` vs global soft reset: what each resets, whether the loader runs again,
   what PMU registers and PMU-SRAM keep; needed for crash recovery and reset-cause reporting): device test in
   [memory_map.md](memory_map.md) Open questions 3/5.
4. **Interrupt routing to core B** (are all 41 lines visible to both NVICs, so a peripheral can be serviced by either
   core?): from core B, read ICTR and pend/enable a TIMER or GPIO line and see which core takes it.
5. **Safe maximum frequencies and SRAM timing** (200 vs 250 MHz system, 400/450/500 MHz core B): stress test with the
   response-cycle bits set, measuring with TIMER (24 MHz) against SysTick.
6. **`force_jtag` / SWD at entry**: attach an SWD probe to GPIO2_14/15 (test pads unknown) during the loader and after
   entry; confirms a debugging route that does not use UART1.
7. **UART0/UART2 DMA-request numbers** (TRM text 5/6 vs table 8/9): program a UART2 DMA transfer on 8/9.
8. **What `CRU_STCLK_CON0/1` do** and whether SysTick's external reference is usable: run SysTick with CLKSOURCE = 0
   and time it against TIMER.
9. **PMU low-power mode** (GPIO2 wake, crystal/PLL power-down): not used by stock; needs its own spec and test before
   any suspend support.
10. **SOFTRST2/3 bit 4 and CLKGATE0 bits 5 / 9** (set by stock, reserved in the TRM): probably harmless leftovers of
    the SDK defaults; check that nothing changes when they are left at reset.

## Provenance
| Fact | Tag | Where |
|---|---|---|
| CPU features, 5 priority bits, NVIC "20" vs table 41, bit-band, debug ports | [TRM] | ch1.1, ch2.3, ch6.5, ch7.1 |
| No MPU in any document | [TRM] / [DS] | text search of RKNanoD_TRM_V1.0.txt, RKNanoD_datasheet_V0.1/V1.8.txt |
| No MPU register access, CONTROL only in dead helpers, svc unused | [AP30] | register-access survey; raw literal scan; MSR/MRS scan of all sections; caller survey |
| Stock priority values multiples of 8, PRIGROUP 5, priority table | [AP30] | stock priority table, its initialisation and the playback engine's priority changes |
| Interrupt and DMA request numbers | [TRM] | table 2-1, table 2-2 |
| Stock IRQ users | [AP30] | stock interrupt registrations on core A and core B; [AP30 firmware](https://ap30.ensui.dev/firmware/) |
| Boot chain, markers, button check, image check | [AP30] | IDB loader main stage |
| Loader handoff: POWERHOLD, PLL 48 MHz, UART1A on GPIO2_16 at 115200 from 24 MHz, SAR-ADC 1 MHz | [AP30] | IDB loader main stage (PLL, pins and UART, ADC set-up) |
| Image header / stage3 format | [AP30] | [AP30 formats](https://ap30.ensui.dev/formats/) |
| Reset trampoline behaviour | [AP30] | stock reset trampoline; runtime table at 0x03050000 |
| CRU, PMU, GRF register fields and resets | [TRM] | ch3.7, ch4, ch5.4 |
| Global soft reset 0xFDB9 | [TRM] | ch3.4 |
| PLL formulas, change rules | [TRM] | ch3.5, ch3.6 |
| Stock PLL sequence, response-cycle thresholds | [AP30] | stock PLL code |
| Short delay after CRU writes is required | [EM] | ETUDE.md §3.0 (device-verified) |
| Clock requirement table, sums and caps, change protocol | [AP30] | stock clock manager (recompute, apply, pre-change notification) and its requirement table |
| Boot gate/reset values | [AP30] | stock boot clock and IRQ initialisation |
| SysTick 10 ms, PendSV service, WFI idle | [AP30] | stock OS layer; [AP30 firmware](https://ap30.ensui.dev/firmware/) |
| WDT programming and stock values | [TRM] / [AP30] | ch20.4; stock watchdog start code |
| TIMER registers, mode-bit contradiction, stock periodic use | [TRM] / [AP30] | ch18; stock timer start code |
| SAR-ADC fields | [TRM] | ch17.4 |
| GPIO registers, banks, wake source | [TRM] | ch19.3, ch5.3.3 |
| Pin roles | [AP30] / [EVK] | [AP30 hardware](https://ap30.ensui.dev/hardware/); Sch22 |
| `force_jtag` reset 1, cleared by the stock pin setup | [TRM] / [AP30] | ch4 GRF_INTER_CON0; stock pin setup |
| Crash handler selects ROM-at-0, prints on UART1 | [AP30] | stock default handler |
| Reboot paths | [AP30] | stock reboot code; IDB loader |
