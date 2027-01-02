# A2.00.01 SoC overview: the RKNanoD-G in the AP30

> A2.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which chip is the AP30's SoC, what blocks does it contain, which of them does the AP30 use, and what does the
silicon give and refuse a kernel? **Answer:** a Rockchip **RKNanoD-G** in the **LFBGA121** package (chip marking read on the
opened unit), two Cortex-M3 r2p0 cores (core A "system", core B "calculation"), 1 MiB of on-chip SRAM in five single-ported
RAMs, a 16 KiB boot ROM, one system PLL plus the ACODEC's audio PLL, two DesignWare DMA controllers, and 30-odd peripheral
blocks of which the AP30 uses about half. Nothing in the silicon enforces ownership of a block (no MPU, no bus firewall, no
peripheral privilege), so every ownership rule for this chip is a software rule. Status: **SETTLED** (identification and inventory by
[V]/[M] facts); the per-block "AP30 use" column is **WORKING** (working positions for unused blocks, C1.01.21).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020001-1 | The SoC is a Rockchip RKNanoD (not RKNanoC): two Cortex-M3 cores, 1 MB SRAM in the TRM layout, 6 UART / 3 I2C / 2 I2S bases and IRQs driven by the firmware; every base and IRQ derived from the stock code matches the TRM V1.0 | [V] | stock-V1.7.8 |
| F.020001-2 | Package **RKNanoD-G (LFBGA121)**: top marking "RKNANOD-G", second line "SBBEHP297 2606" (second line presumably lot / date code, 2606 = 2026 week 06 [U]) | [M] | photo |
| F.020001-3 | Firmware evidence alone rules out only QFN68 (-N): six driven GPIOs (GPIO2_0, 2_8, 2_9, 2_10, 2_11, 0_13, incl. the wheel encoder pins) are missing from the QFN68 table; LQFP128 (-L) has them too; the SDK compiles RKNANOD_L and RKNANOD_G identically | [V] | DS-RKNanoD-0.1 /V1.8 §2.1, §2.4.3 · stock-V1.7.8 |
| F.020001-4 | The `RKNANOC` string returned by the Rockchip SCSI vendor command is a leftover product ID of the older SDK generation | [D] | — |
| F.020001-5 | Inventory: 2× Cortex-M3 (system core + calculation core), 16 KiB boot ROM, 64 KiB PMU-SRAM, core 0: 320 KiB IRAM (SYSRAM0) + 256 KiB DRAM (SYSRAM1), core 1: 128 KiB IRAM (HIGHRAM0) + 256 KiB DRAM (HIGHRAM1); one 24 MHz oscillator + one PLL (APLL); 4-element mailbox; 2 DMACs (6 + 2 channels); VOP (RGB565/YUV420, i8080 MCU interface, up to 400×400, E-ink T-CON via EBC); USB 2.0 OTG (HS/FS, 6 endpoints); SD/MMC; eMMC host (MMC 4.41, 8-bit); SFC; 6 UART, 2 SPI, 3 I2C, 2 I2S, 5 PWM, 2 64-bit timers; 3 GPIO banks × 32; 8-channel 10-bit SARADC; internal audio codec (ACODEC); MP3 accelerators (IMDCT36, SYNTH); HIFIACC lossless accelerator | [V] | DS-RKNanoD-0.1 /V1.8, TRM V1.0 ch1 |
| F.020001-6 | Both cores are Cortex-M3 r2p0 (CPUID 0x412FC230), no MPU on either core (DREGION 0), no FPU, no DWT cycle counter | [M] | REC:T0 · REC:M3 |
| F.020001-7 | No global exclusive monitor between the cores: LDREX/STREX are not atomic across cores | [S] [V] | NOTES:hardware (device test 2026-11-25, not recorded) · ARM-DDI0337H ch12, A.7-A.8 |
| F.020001-8 | Five RAMs, each with **one** AHB port (single-port SMIC55 8192×32 macros, 32 KiB each): contention is per RAM, not per 32 KiB block; the 32 KiB blocks exist for clock gating only | [V] | TRM-RKNanoD-1.0 fig. 12-1 p. 261 |
| F.020001-9 | Three power domains: PD_PMU (always on), PD_LOGIC (core A, SYSRAM0/1, boot ROM, DMAC1, nearly every peripheral), PD_HIGH (core B, HIGHRAM0/1, HIFIACC, DMAC2; switchable by PMU_PWRDN_CON bit 1) | [V] | TRM-RKNanoD-1.0 table 5-1, 12-1 |
| F.020001-10 | 41 interrupt lines, all level, active high, fixed; DMAC1 has 16 request numbers of which 15 are wired ("15 hardware request ports are used in DMAC1", TRM §2.4); DMAC2 has 2 request lines | [V] | TRM-RKNanoD-1.0 §2.4, table 2-1, 2-2 |
| F.020001-11 | Every core sees every peripheral at the same address; no address decoder gives a block to one core only; the mailbox and the interrupt wiring are the only per-core differences (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [V] [M] | TRM-RKNanoD-1.0 ch2 (absence) · REC:T34 |
| F.020001-12 | No SoC block refuses an unprivileged read (measured; only the core's own SCS does), and none has a documented privilege or access check; only the core's own PPB (which holds the SCS) faults unprivileged access (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [M] [V] | REC:T34 · TRM-RKNanoD-1.0 (absence: no privilege or access check in any block chapter) · v7M-ARM B3.1.1 · ARM-DDI0337H §3.2.3 |
| F.020001-13 | Logic supply 1.08 / 1.2 / 1.32 V (min / typ / max), absolute maximum 1.32 V; no table of clock against voltage and no guaranteed maximum clock in the datasheet or TRM | [V] | DS-RKNanoD-1.8 tables 3-1, 3-2 · TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.020001-14 | Published clocks disagree: 150 / 300 MHz (system / calculation core) at launch; 250 / 500 MHz (forum extract); "up to 400 MHz" (vendor site extract); stock runs at most 200 / 450 MHz | [S] [M] | CNX Software 2015-04-20 · search extracts · stock-V1.7.8 |
| F.020001-15 | The documented limit is the SRAM: single-cycle up to ~150 MHz, ~300 MHz with the extra response cycle | [V] | TRM-RKNanoD-1.0 ch12.3.1 |
| F.020001-16 | The logic voltage cannot be changed from the SoC (no regulator control in TRM ch3-5); no adjustable core supply known on the AP30 → no DVFS, only frequency scaling | [V] [U] | TRM-RKNanoD-1.0 (absence: searched, not found) · board |
| F.020001-17 | Rockchip's launch claim: 12 mA at 3.3 V for audio playback (conditions unknown); no figure for WFI, PD_HIGH or per-MHz current found | [S] | CNX 2015 |
| F.020001-18 | A PVTM (ring oscillator with counter, GRF 0x60-0x70) exists: speed monitor for this die and supply | [V] | TRM-RKNanoD-1.0 ch4 |
| F.020001-19 | The TRM's CPU chapter says "20 external interrupts" — wrong against table 2-1 (41 lines) and against core A's ICTR = 7 | [V] [M] | TRM-RKNanoD-1.0 ch7.1.1 vs table 2-1 · REC:T0 |
| F.020001-20 | Core A = "system core" / "SYS core"; core B = "calculation core", TRM "cal_core", Linux-style "MPU core" in the mailbox text | [V] | TRM-RKNanoD-1.0 |
| F.020001-21 | Hidden bus masters: SFC (armed by the boot ROM / loader at every boot, IMR unmasked at reset; TRM ch25 "SFC_AHB_MST", SFC_DMATR / SFC_DMAADDR) and EBC (TRM ch24 "AHB master for frame data transfer (DMA)") are bus masters of their own that can write memory outside any DMA-service check, so they are held in reset when unused | [V] [D] | TRM-RKNanoD-1.0 ch24, ch25 |
| F.020001-22 | The USB OTG core is slave-only with fixed FIFOs (GHWCFG2[4:3] = 0, read on one unit, not recorded): a USB host reaches RAM only through firmware | [S] | NOTES:specs (GHWCFG2 read, not recorded) |

**Block inventory with AP30 use** (one row per block; the register-level home is the linked document) [V TRM fig. 2-1; the "AP30 use" column D from the stock code and the board]:

| Block | Base | Domain | AP30 use | Home |
|---|---|---|---|---|
| Cortex-M3 core A + SCS/DWT/FPB | 0xE000_0000 (private) | PD_LOGIC | used: all system code | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) |
| Cortex-M3 core B + SCS | 0xE000_0000 (private) | PD_HIGH | used: decode | [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) |
| Bus matrices, bridges | - | PD_LOGIC / PD_HIGH / PD_PMU | used | [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../02-bus-matrix-and-bridges/01-topology.md) |
| SYSRAM0 / SYSRAM1 / PMU-SRAM / HIGHRAM0 / HIGHRAM1, boot ROM | 0x0300_0000 / 0x0305_0000 / 0x0309_0000 / 0x0100_0000 / 0x0102_0000, 0x0 | PD_LOGIC / PD_LOGIC / PD_PMU / PD_HIGH / PD_HIGH | used | [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) |
| CRU | 0x4018_0000 | PD_LOGIC | used | [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md) |
| PMU | 0x5002_0000 | PD_PMU | used | [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) |
| GRF | 0x5001_0000 | PD_PMU | used | [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) |
| GPIO0 / GPIO1 / GPIO2 | 0x4016 / 0x4017 / 0x5003_0000 | PD_LOGIC / PD_LOGIC / PD_PMU | used | [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) |
| DMAC1 (6 ch) / DMAC2 (2 ch) | 0x6000_0000 / 0x0107_0000 | PD_LOGIC / PD_HIGH | used / stock used | [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](../08-dmac/02-dmac2.md) |
| Mailbox | 0x4011_0000 | PD_LOGIC (needs PD_HIGH up) | used | [A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md) |
| WDT | 0x4012_0000 | PD_LOGIC | used | [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md) |
| TIMER (2 ch) | 0x400E_0000 | PD_LOGIC | used | [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) |
| PWM0 / PWM1 | 0x400F / 0x4010_0000 | PD_LOGIC | partly (PWM0 ch0 backlight) | [A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) |
| SARADC | 0x400D_0000 | PD_LOGIC | used (battery, keys) | [A2.13.01 SARADC block, clock and conversion timing](../13-saradc/01-block-and-timing.md) |
| UART0-5 | 0x400A/B/C, 0x4013-0x4015_0000 | PD_LOGIC | partly (UART1 Bluetooth) | [A2.14.01 UART blocks (DW_apb_uart, six instances)](../14-uart/01-block.md) |
| I2C0-2 | 0x4004-0x4006_0000 | PD_LOGIC | partly (I2C0 RTC, I2C1 DAC) | [A2.15.01 I2C controllers (I2C0-2)](../15-i2c/01-block.md) |
| SPI0/1 | 0x4007 / 0x4008_0000 | PD_LOGIC | unused | [A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30](../16-spi/01-block-and-why-unused.md) |
| RTC | none on chip | - | external chip | [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) |
| MSHC EMMC / SDMMC | 0x6003 / 0x6002_0000 | PD_LOGIC | used (SD NAND, microSD) | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](../18-mshc/01-architecture.md) |
| SFC | 0x6006_0000 | PD_LOGIC | unused (hidden master) | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| USB OTG | 0x6008-0x600B_FFFF | PD_LOGIC | used | [A2.20.01 DWC2 configuration (the USB OTG controller as built)](../20-usb-otg/01-dwc2-configuration.md) |
| VOP (LCDC) | 0x6007_0000 | PD_LOGIC | used (panel, MCU mode) | [A2.21.01 VOP in MCU mode: the i8080 display controller](../21-vop/01-mcu-mode.md) |
| EBC | 0x6004_0000 | PD_LOGIC | unused (hidden master) | [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| I2S0 / I2S1 | 0x4002 / 0x4003_0000 | PD_LOGIC | partly (I2S1 to the CS43198) | [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) |
| ACODEC | 0x4009_0000 | PD_LOGIC | partly (its PLL clocks I2S1) | [A2.24.01 ACODEC block: the internal codec, of which only the PLL is used](../24-acodec/01-block.md) |
| HIFIACC | 0x0106_0000 | PD_HIGH | stock used; MUNIX opt-in | [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) |
| IMDCT36 / SYNTH | 0x6001 / 0x6005_0000 | PD_LOGIC | stock used; MUNIX unused | [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md), [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) |



## 3. Derivation
**D1. Why "RKNanoD-G" and not -L.** Assumptions: the firmware drives the six GPIOs of F.020001-3 [V stock]; QFN68 lacks them
[V DS]; -G and -L both have them [V DS]. Firmware evidence therefore leaves {G, L}; the top marking reads RKNANOD-G [M photo]:
settled. What would break it: nothing short of a relabelled part; the SDK compiles both identically, so the distinction has no
software consequence except pin count (the -G ball map in A3.00.04 / A2.06.03).

**D2. Why every ownership rule is software.** Assumptions: no MPU on either core [M]; no bus firewall or TZPC-like block [V
absence, TRM ch1-5]; no SoC slave refuses unprivileged access [M REC:T34] and none has a documented privilege check [V absence: RKNanoD TRM V1.0, no privilege or access check in any block chapter] (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); DMA "privilege" bits (HPROT) are ignored by slaves [V
DMAC PROTCTL]. Then the set of agents that can write a peripheral register = every instruction stream on either core +
every armed bus master. Only the code that can *form the address* limits this, i.e. the kernel's confinement (the confinement theorem, in
[A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) and C5.00.01 What the silicon enforces). ∎ Breaks if a silent-refusal slave exists (12 of 30 rows of the REC:T34 run read 0 both ways: not excluded).

**D3. Why no DVFS.** VDD is fixed by the board (F.020001-16). Dynamic energy per cycle ∝ C·V² is then constant, so lowering
the clock saves only clock-tree / idle power and cannot lower energy per instruction; the clock policy is a speed and
response-cycle question (C-3), not an energy lever beyond 2-7 % (law in [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](../../physics/01-cmos-and-logic/03-fixed-vdd-no-dvfs.md), applied in C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back).

**D4. Why the inventory column "AP30 use" matters for the kernel.** Every unused block still has a reset state, clocks and (for
masters) a write path into RAM; an unused block is held off by start-up (a known state) rather than "nobody's". Which master and
core can reach each block is [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md); who owns each
block (door operation, driver or nobody) is a kernel-interface choice held in C1.00.06 Block ownership table;
the reason per unused block is in C1.01.21 Unused blocks: the keep-off policy and the reasons.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020001-1 | No SoC block enforces an owner: any instruction stream on either core and any armed bus master that can form a block's address controls that block. Ownership therefore exists only where software keeps the address away from other code (e.g. drivers get handles, not bases) | F.020001-11, -12; D2 | RAM 0 · code 0 in this constraint (the confinement that enforces it is priced in C5/C12) · cycles 0 · battery 0 [D] | a stray write can reach any block; any confinement escape = whole-chip control (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by F.020001-11, -12) | C1.00.06 Block ownership table; C5.00.01 What the silicon enforces |
| R.020001-2 | An unused block is still live hardware (reset state, clock gate, pins, and for a master a write path into RAM), so every SoC block needs a named holder of its state: a driver, or a written reason why none plus its held-off state | D4 (decided: every chip gets an interface) | RAM 0 · code ≈ 8-16 B per held-off block (one or two masked register writes at start) · cycles ≈ 4-10 per block once at start · battery: gating unused blocks saves ≈ 0.2-2 mW in total [D, C1.01.21] | unowned block = silent hazard (masters, clocks, pins) | SETTLED (forced by D4) | C1.01.21 Unused blocks: the keep-off policy and the reasons; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) |
| R.020001-3 | The TRM V1.0 contradicts itself in several places (remap bit, "20 interrupts", SYSRAM0 gate figure, timer mode bit), so a TRM number is usable only where the register chapter, the stock code or a device test agrees with it; each contradiction is recorded | F.020001-19; [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md); R1.05.01 Fact-level corrections | RAM 0 · code 0 · cycles 0 · battery 0 (documentation only) [D] | wrong register bit | SETTLED (forced by F.020001-19) | — (fact); contradictions recorded in R1.05.01 fact level corrections |
| R.020001-4 | The SRAM is documented single-cycle only up to about 150 MHz (about 300 MHz with the response cycle): a clock above that limit is safe only with the response cycle set before the clock rises and cleared only after it falls (details [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md), procedure [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md)) | F.020001-15 | at T-144: RAM 0 · code 0 · cycles 0 (no response cycle) · battery 0; above 150 MHz: every SRAM access +1 cycle (priced in A2.03.02 § 3) [D] | silent corruption (no ECC) | SETTLED (forced by F.020001-15); regime SD-51 (T-144, C-3 closed) | [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md); C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020001-1 | A different package (-L) in a later AP30 batch | no software change (same compile); pin table check against the ball map | none needed (marking check on the opened board) |
| E.020001-2 | Firmware written for the Echo Mini (same SoC family) run on the AP30 | board description differs (pins, chips): kernel refuses a board id mismatch | — |
| E.020001-3 | A silent-refusal slave (reads 0 unprivileged) | treat as reachable anyway (D2) | T34 rows reading 0 both ways (see [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) § 9) |



## 6. Optimisations
None specific to the overview: each block's optimisations live in its own document. The one chip-wide opportunity, gating every
unused block (gain of order 0.2-2 mW for the unused set; cost ≈ 8-16 B of start-up code per block, 0 RAM, 0 run-time cycles [D]),
is pending in C1.01.21 Unused blocks: the keep-off policy and the reasons (the written reason and held-off state per block).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020001-1 | any RAM word | SRAM clocked above its limit without the response cycle (no ECC, no parity) | none in hardware | none | R.020001-4; [A2.03.06 No ECC, no parity: silent corruption and what detects it](../03-sram-and-boot-rom/06-no-ecc-no-parity.md) |
| C.020001-2 | any RAM or register | an armed hidden master (SFC/EBC) or mis-programmed DMAC | idle audit (partial) | reset | [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) entry steps, C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |

## 8. Protection and security
Every native instruction stream on either core and every armed bus master can reach every SoC register and every RAM byte it can
address (D2). Privilege guards only the core's own PPB. Defences are software (confinement, validated DMA, idle audit) and are
listed per class in [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md); what the silicon lacks for security is [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md). Residual: a stray store by any code, a kernel bug or a confinement
escape has the whole chip (attacker class K3 in C11.00.03 attackers; **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is the logic rail adjustable on the AP30 board? | board trace (A3.00 board documents) | fixed LDO/buck | an adjustable regulator with a control pin | whether DVFS exists at all |
| All SoC open questions | see [A2.00.15 Open questions of the SoC: pointer list with test ids](15-open-questions-soc.md) | | | |



## 10. Cross-links
- Up: [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](../../physics/01-cmos-and-logic/03-fixed-vdd-no-dvfs.md) (fixed VDD), [A1.02.01 SRAM cell and array](../../physics/02-memory-physics/01-sram-cell-and-array.md) (SRAM cell), [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../../physics/04-buses-and-signals/01-ahb-lite.md) (AHB-Lite).
- Down: A0.00.02 SoC and board at a glance: one line per chip and per block (SoC at a glance), every block document 02.01-02.28, [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md), C1.01.21 Unused blocks: the keep-off policy and the reasons.
- Sideways: [A2.00.02 Address map, core A](02-address-map-core-a.md), [A2.00.03 Address map, core B](03-address-map-core-b.md) (maps), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](04-power-domains.md) (domains), [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) (what is absent), [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) (pin table).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): stock-V1.7.8, DS-RKNanoD-0.1, REC:T0, REC:M3, ARM-DDI0337H, TRM-RKNanoD-1.0, REC:T34, v7M-ARM, DS-RKNanoD-1.8, munix@8e4d7b4, NOTES:hardware, NOTES:specs.
