# A2.00.10 Dangerous registers: the whole-chip catalogue

> A2.00.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which registers or fields do lasting harm with **one stray store** (a kernel bug, a wild pointer, a hostile app that
escapes confinement, a hostile module, a mis-programmed DMA), what exactly happens, and what defends against it? **Answer:**
eleven consequence classes, worst first: **C** clock death (no watchdog recovery), **P** power-off / supply harm, **F** permanent
damage (card, boot path), **H** human harm (hearing, photosensitivity), **R** boot-path change (MaskROM, loader, FW2), **M**
arbitrary memory writers (DMA, hidden masters), **B** bus death, **S** silent protection loss, **G** silent corruption, **I**
interrupt storms, **X** external-chip harm. Nothing on the chip blocks any of them in hardware; every defence is software:
confinement (no non-kernel principal may form these addresses), single kernel owners for safety registers, a never-touch set,
validated DMA, and an idle-task audit (~1 µs per pass) against shadows. Status: catalogue **SETTLED** as facts ([V]/[M]/[D] per
row); defences **WORKING**; CR1 decides whether class C exists at all.

**Where MUNIX stands (munix@e578cf4).** This page was written against munix@8e4d7b4; the labels give the state at
2027-01-02 and win over older status words on the page. Apps from storage: only VM apps start there.
- No hardware blocks any row: no MPU and no privilege check in the chip's blocks, so native code reaches every class (F.020010-12, § 8): **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**
- Clock death is expected to escape the watchdog, which counts the clock that stopped (class C, D1; not measured yet, CR1): **hardware** (no software can fix it)
- One store stops the watchdog or the kernel's time (classes C and S): **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**
- One store puts the chip into its low-power mode, and the player looks dead (class C): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- Clock or memory-timing changes hang the chip or corrupt data without a fault (classes C and G): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- POWERHOLD, supply or charging pins switched (class P): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- PLAYON driven to defeat the switch-off (class P): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- Pin functions that fight external drivers (class P): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- The storage hosts send CMD27, CMD42, CMD15 or CMD38 (class F): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- The storage host's address register keeps the last address, so a stray write command hits a real sector, right after boot an IDB copy (class F, R.020010-5): **MUNIX, not fixed**
- The DAC set to full level over I2C1 (class H): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- Noise into the sound path through I2S or clock settings (class H): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- The DAC volume's writer limits the loudest level but not the size of a step, and reads nothing back (R.020010-3): **MUNIX, not fixed**
- Nothing limits how often the backlight may change, so it can flash in the photosensitive band (class H, R.020010-3): **MUNIX, not fixed**
- Any caller of the reboot path can give any boot marker (class R, R.020010-6): **MUNIX, not fixed**
- An app leaves a marker or chip state that decides how the next start goes (class R): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- One vendor command from a computer restarts the player into loader mode, with no agreement on the device (class R): **MUNIX, not fixed**
- The DMA driver takes any address, channel and request, with lists in the caller's memory: the validated DMA of D2 is not built (class M): **MUNIX, not fixed**
- A hostile core B makes core A read or write on its behalf through the mailbox (class M): **app from storage: not reachable · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**
- An interrupt line made to fire without end (class I): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- The clock chip's STOP bit set over I2C0, lasting over a switch-off (class X): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- The never-touch set has run-time writers: any component can gate any clock, reset a block or touch any pin through an inline function (R.020010-2): **MUNIX, not fixed**
- No idle audit compares registers with their shadows, so a stray store stays until the next start (R.020010-4, D3): **MUNIX, not fixed**


## 2. Facts
Class table:

| F-id | Class | Meaning | Recovery |
|---|---|---|---|
| F.020010-1 | **C** clock death | core A and the PD_LOGIC buses stop; the watchdog counts pclk, which stops too | only the external ~8 s Power-key cut [M, one unit] or battery exhaustion |
| F.020010-2 | **P** power-off / supply harm | the player switches off, or a supply to an external chip is cut or driven wrongly | the owner presses Power (data in flight lost) |
| F.020010-3 | **F** permanent | damage that survives power cycles (card, boot path) | none, or the recovery tool |
| F.020010-4 | **H** human harm | sound level into the ear, light flashing in the photosensitive band | physical |
| F.020010-5 | **R** boot-path change | the next reset goes to MaskROM, loader mode or FW2 | another reset; MaskROM hands the device to whoever is on USB |
| F.020010-6 | **M** arbitrary memory write | a bus master writes anywhere it reaches (RAM, peripherals, the other core's code, crash records) | depends on what it hit |
| F.020010-7 | **B** bus death / silent dead target | an access to a gated or unpowered target: measured silent in two cases (PD_HIGH off: reads 0, stores lost, REC:T35; APB block with pclk gated: store lost, old value read, REC:T22), a possible stall, open, in the third case (PD_HIGH on with hclk_cal_core gated: the state of REC:M3's hanging images, not tested by T35) [U] | none for the silent case (only a read-back of a known value shows it); WDT reset (~seconds) if it stalls |
| F.020010-8 | **S** silent protection loss | a safety mechanism stops (watchdog, time base, null-store watch) with no symptom | none until the next failure |
| F.020010-9 | **G** silent corruption | wrong data without a fault (over-clocked SRAM, glitched clock, bad CRC-valid data to storage) | none in hardware |
| F.020010-10 | **I** interrupt storm | a level line that cannot be cleared; the core starves | WDT (the storm masks both kick paths, idle and timer) |
| F.020010-11 | **X** external-chip harm | a wrong command to an external chip leaves it wedged or mis-configured | chip reset/power line, if wired |
| F.020010-12 | — | No hardware blocks any row below: no MPU, no privilege check on SoC blocks **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | [M REC:T0, REC:M3, REC:T34] · [V absence: RKNanoD TRM V1.0, no privilege or access check in any block chapter] |

**Catalogue** [detail in each block's § 8 / home document]:

**C: clock death (no watchdog recovery)**
| Register.field | Effect | Home |
|---|---|---|
| CRU_CLKGATE0 bit 0 clk_sys_core (id 0x00); bit 4 pclk_logic (0x04) | core A + bus clocks (or APB) stop; WDT loses pclk | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) (CR1 confirms) |
| CRU_APLL_CON1 bit 14 / CON2 bits 25-26 while MODE_CON[0] = 1 | PLL output forced low; CON2 has **no write mask** (any whole-word store) | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) |
| CRU_MODE_CON[4] + CLKSEL0[3] (core A from the USB PHY 480 MHz) then PHY suspend/reset | clock source vanishes | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md), [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md) |
| PMU_SOFT_CON bit 2 osc_pd_en (if active outside the flow) | 24 MHz crystal stops | [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) (PM3) |
| PMU_PWRMODE_CON bit 0 with no wake source | chip enters sleep and never wakes | [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md) (PM2) |
| TIMER1 CONTROLREG.en = 0 / its CRU gate or reset | kernel time stops: every `port_now` timeout loop hangs; the timer kick path stops with it, but the health path may still kick from idle → no WDT rescue unless the health check sees time standing still | [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) |

> ⚠ **Can make the player unusable until reset:** each row of this table stops core A's clock, the crystal or the kernel's time, or puts the chip into a sleep it never wakes from, and the watchdog does not rescue it. Holding Power for about 8 s cuts the power and restarts the player.

**P: power-off or supply harm**
| Register.field | Effect | Home |
|---|---|---|
| PMU_SOFTRST_CON bit 1 (GPIO2 reset) | POWERHOLD (GPIO2_6) released → off on battery | [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md) |
| GPIO2 DDR/DR bit 6, GRF GPIO2A_IOMUX[13:12], any whole-register store to GPIO2 DDR/DR | POWERHOLD released | [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md), [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md) |
| GPIO2 DDR bit 5 = 1 (PLAYON driven) | soft power-off defeated ⚠ **Can make the player unusable until reset:** with PLAYON driven the Power key no longer switches the player off. Holding Power for about 8 s normally cuts the power and restarts the player; whether the 8 s reset still works then is not known. | [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) |
| I2C2 route C mux | muxes POWERHOLD away | [A2.15.01 I2C controllers (I2C0-2)](../15-i2c/01-block.md) |
| GPIO2_2 (CS43198 supply/reset), GPIO1_4 (amp enable), GPIO2_7 (BT power) | external chip powered off mid-use or back-powered through its pins | [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md), [A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md) |
| GRF_UOC_CON2 bits 4-6 (drive / charge / discharge VBUS), GUSBCFG bit 29 / UOC_CON1 bits 9-10 (host mode) | SoC asks to drive VBUS against the host's supply ⚠ **Can make the player unusable for good:** two supplies driven against each other can damage the player or the computer's port. | [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md), [A2.20.06 VBUS sensing](../20-usb-otg/06-vbus-sensing.md) |
| EBC/SPI/PWM1-4/CLK_OBS pin functions | SoC outputs fight external drivers on already-used pins (charger status GPIO2_3, DAC supply, wheel, I2S, LCD bus) ⚠ **Can make the player unusable for good:** a SoC output driven against an external driver can damage that pin or the chip that drives it. | [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) |
| EMMC PWREN = 0 (if wired) | SD NAND supply cut mid-programming | [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md) |

**F: permanent**
| Register.field | Effect | Home |
|---|---|---|
| MSHC CMD with CMD27 (PERM_WRITE_PROTECT), CMD42 (lock, microSD), CMD15 (card inactive until power-off) | card permanently protected / locked / dead until power cycle (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again. | [A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md) |
| MSHC CMD24/25 while CMDARG still holds an **IDB address** (MUNIX reads IDB copy 0 at boot) | boot loader area overwritten: the ROM falls back to another loader copy; with all copies damaged nothing boots, and MaskROM, the only way left, is untested (**MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | [A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md) |
| MSHC FIFO (+0x200) store during a write | garbage written to the card **with a valid CRC16**: silent persistent corruption | [A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md) |
| MSHC CMD38 erase | data gone; on the internal flash an erase that reaches the loader area removes the loader ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | [A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md) |

**H: human harm**
| Register.field | Effect | Home |
|---|---|---|
| I2C1 transaction to CS43198 PCM_VOLUME_A/B = 0 | 0 dB attenuation at full scale (hearing hazard) | [A2.15.04 I2C devices per bus and route](../15-i2c/04-devices-per-bus.md), C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit |
| I2S1 TXCR.VDW 31→15, CKR shift, XFER/CRU clock changes mid-stream | full-scale noise (−4.77 dBFS RMS for the VDW case) or +6 dB shifts into the amp | [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](../23-i2s/02-framing-and-formats.md) |
| GPIO2_1 mute released / GPIO1_4 amp enabled during a glitch | the noise above reaches the jack | [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) (C-2) |
| PWM0 ch0 period/duty/prescale at 3-30 Hz | backlight flashes in the photosensitive-epilepsy band | [A2.12.02 PWM0 channel 0: the backlight channel](../12-pwm/02-backlight-channel.md) |

**R: boot-path change**
| Register.field | Effect | Home |
|---|---|---|
| PMU_SYS_REG3 = 0x18BF + any reset | next boot in **MaskROM USB** (arbitrary code load by the USB host) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) |
| PMU_SYS_REG3 = 0x18CF | sticky FW2-first boot (rollback) | [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) |
| PMU_SYS_REG3 = 0x18AF / 0x18EF | loader USB mode (looks dead on battery); a watchdog left running cuts it off after ≈ 1.9 s ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14). ⚠ **Can make the player unusable until reset:** the screen stays black; holding Power for about 8 s cuts the power and restarts the player. | [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) |
| GRF_INTER_CON0 bit 8 noc_remap = 1 surviving SYSRESETREQ | core A boots from PMU-SRAM before the loader ⚠ **Can make the player unusable until reset:** core A then starts from PMU-SRAM instead of the boot ROM and the loader. Holding Power for about 8 s cuts the power and restarts the player. | [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md), [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md) |
| USB GRF forces (USBPHY_CON6 3-6, CON7 bit 15, UOC_CON0 bypass) surviving a soft reset; UOC_CON2 bit 3 (ID pull-up) written 0, e.g. by restoring the TRM's reset value instead of the power-on 1 (measured, REC:T40) | loader's VBUS/Rockusb recovery fails until the 8 s cut ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) |
| Vendor SCSI reboot command (no key press) | original Hidizs firmware: meant to start loader mode, but it leaves the USB PHY asleep, so the screen goes black and no loader shows on USB until the 8 s cut (code V1.7.8; tried with V1.8.3, 3 of 3; [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) F.020011-9). MUNIX: reaches the loader, where any computer can rewrite FW1/FW2 (class R above: **MUNIX, not fixed**) ⚠ **Can make the player unusable until reset:** holding Power for about 8 s cuts the power and restarts the player. | C11.01.04 The vendor reboot CDB: K4 → K6 escalation without a button (the open vendor-reboot decision) |
| SD NAND IDB destroyed + a microSD carrying an IDB | boot ROM boots the microSD (order NOR, NAND, internal, microSD, MaskROM). ⚠ **Can make the player unusable for good:** without a loader on the internal flash the player starts only from such a card or through MaskROM (untested on the AP30). | [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md), [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) |

**M: arbitrary memory writers**
| Register.field | Effect | Home |
|---|---|---|
| DMAC1/DMAC2 SAR/DAR/LLP/LLI words, CTL modes with unknowable range (peripheral flow control, decrement, scatter/gather), CFG RELOAD on a running channel, CH_EN on stale registers, LOCK bits | write anywhere the DMAC reaches (all RAM incl. core B's code and the crash record, CRU/GRF/PMU); LOCK holds the bus | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| SFC reset release + DMATR/DMAADDR | hidden master writes up to 16,383 bytes anywhere, outside the DMA service's checks | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| EBC reset/clock release + DSP_ST / WIN_MST | hidden master reads (maybe writes) memory | [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| MSHC BYTCNT = 0 with DMA write | DMA over-fetches RAM onto the card | [A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md) |
| Mailbox B2A_CMD/DAT from a hostile core B | confused deputy: core A reads/writes on its behalf (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md) |
| HIFIACC SDK instance stride 0x3C | control words written into the data FIFO | [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) |

**B: bus death or silent dead target** (silent with PD_HIGH off, REC:T35, and for an APB block with pclk gated, REC:T22; a possible stall, open, with PD_HIGH on and `hclk_cal_core` gated, REC:M3 [U]) — gating or resetting any slave in use (RAM blocks, bridges, matrices, PMU bus, HCLK of
MSHC/USB/VOP/DMA) ([A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md)); PD_HIGH off then any HIGHRAM/HIFIACC/DMAC2/mailbox access ([A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md),
[A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md)); VOP gated or reset during DMA (stalls DMAC1's master port, audio with it, [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md)); SYSRAM controller resets
([A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md)).

**S: silent protection loss** — WDT gate 0x8F / reset 0x1F / CR.EN (if clearable, WD2) ([A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md)); TIMER0 unmask/enable
(deadlines never fire, [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](../11-timers/03-alarms.md)); DEMCR/DWT cleared (null-store watch off, [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md)); CCR.USERSETMPEND = 1 (unprivileged
STIR, [A2.01.12 Privilege, CONTROL and the configuration register CCR](../01-cortex-m3-cores/12-privilege-and-control.md)); NVIC IPR/ICER changes ([A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md)).

**G: silent corruption** — GRF response-cycle bits cleared while > 150 MHz ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)); CLKSEL0 divider raised past 150 MHz
without them ([A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md)); PLL post-divider change in normal mode ([A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md)); GRF_VREF_CON.vref_trim ±4 % (A key decoded as B
at −0.6 %, [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md)); SARADC channel changed by a second writer (phantom D-pad Right, fake empty battery → shutdown,
[A2.13.03 SARADC channels: battery, key ladder, spare inputs](../13-saradc/03-channels.md)); I2C CLKDIV 0/0 (SCL 1.56 MHz → wrong register writes, [A2.15.02 I2C timing: SCL generation and specification compliance](../15-i2c/02-timing-compliance.md)); HIFIACC coefficient/config writes mid-block
(FLAC CRC covers coded bytes, not decoded samples, [A2.25.03 HIFIACC failure, reset and residue](../25-hifiacc/03-failure-and-reset.md)); SYNTH repeated trigger (11.6 ms distortion, [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md)); a stray
TXDR store (L/R swap until the next underrun [M REC:T10 row A16], [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](../23-i2s/03-fifo-thresholds.md)); UART1 FAR+RFW (forged Bluetooth module answers) and
MCR.loopback (driver reads its own commands) ([A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md)).

**I: interrupt storms** — any level line enabled without its clear: SPI_IPR = 1 ([A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30](../16-spi/01-block-and-why-unused.md)), UART IER.THRE idle ([A2.14.01 UART blocks (DW_apb_uart, six instances)](../14-uart/01-block.md)),
TIMER0 tiny LOAD (up to 24 M/s, [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](../11-timers/03-alarms.md)), IMDCT36/SYNTH missing acknowledge (core-B livelock, [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md), [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md)), VOP
INT_EN without handler ([A2.21.01 VOP in MCU mode: the i8080 display controller](../21-vop/01-mcu-mode.md)), GPIO level interrupt on a held input ([A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md)), SFC IMR reset value 0 = **unmasked** (line
0 must stay disabled, [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md)), mailbox handler not clearing ([A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md)).

**X: external-chip harm** — CS43198 clock registers over I2C1 (wedged until a GPIO2_2 power cycle, [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md)); RTC STOP bit over
I2C0 (clock stops, [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md)); panel controller registers via VOP commands in a split mode (power settings, [A2.21.01 VOP in MCU mode: the i8080 display controller](../21-vop/01-mcu-mode.md)); MSHC CMD0
to a card still programming and a write command whose response was lost without CMD12 ([A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md)); UART
break / wrong baud to the JieLi ([A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md)); ACODEC HPLOCFG powering a headphone driver into balls of unknown wiring
([A2.24.03 ACODEC analog parts: reset states, power-down, what powering them would do](../24-acodec/03-analog-parts-off.md)).

> ⚠ **Can make the player unusable for good:** a headphone driver powered into balls of unknown wiring may drive against another chip and damage it.



## 3. Derivation
**D1. Why clock death escapes the watchdog.** The WDT counts pclk [V TRM ch20.1]; pclk = core A clock / 2^k
([A2.00.05 Clock domains, by consumer](05-clock-domains.md) F.020005-6). Gating clk_sys_core (id 0x00) or pclk_logic (0x04), forcing the PLL output low while the mode mux selects
it, or removing the core's source (usb480m with the PHY suspended) stops pclk, so the WDT stops counting and never bites. Only the
external ~8 s Power cut (outside the SoC) recovers. ∎ [D; test CR1 confirms or shrinks class C to class B].

**D2. The address rule.** Every class above is one store away. So the confinement boundary and the DMA validator must
reject, for every non-kernel principal, **all of 0x4000_0000-0x600B_FFFF and 0x0106_0000-0x0107_FFFF**, except the single FIFO /
data register a validated driver transfer targets, plus the RAM windows the principal does not own. Cost: one range compare per
pointer the kernel accepts and ~20 cycles per DMA block (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked).

**D3. Why an idle audit is worth its ~1 µs.** A stray store to a write-masked or shadowed register leaves a difference between the
register and the kernel's shadow. Comparing the shadows at idle (CRU CLKGATE0-9 / SOFTRST0-3, GRF canaries INTER_CON0 and GPIO2A
iomux, GPIO2 DR/DDR bit 6, PMU_PWRDN_CON, PMU_SYS_REG3, WDT CR/TORR (+ CCVR decreasing), NVIC ISER/IPR, DMAC1/2 ChEnReg, MSHC CMDARG
parked at 0xFFFF_FFFF, USRID canaries) detects the writer after the fact: detection, not prevention (it cannot undo class F or H
events that already happened).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020010-1 | Every catalogue class is one store away, and the whole peripheral space 0x4000_0000-0x600B_FFFF plus 0x0106_0000-0x0107_FFFF (HIFIACC, DMAC2) holds dangerous fields: code that is not trusted is harmless only if it can form none of those addresses, except the one FIFO / data register a validated transfer targets | D2 | RAM 0 · code ≈ 20-40 B (range checks) · cycles ≈ 4-6 per accepted pointer, ≈ 20 per DMA block · battery 0 [D] | one store = any class | SETTLED (forced by D2); confinement WORKING | C5.00.01 What the silicon enforces; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| R.020010-2 | One store to any of these fields is a class C, P or R event with no safe run-time use, so the **never-touch set** has no run-time writer at all: PMU_SOFTRST_CON (except PVTM), PMU_SOFT_CON, PMU_PWRMODE_CON and wake registers (until a sleep manager exists), CRU GLB_SRST_FST_VALUE (reboot path only), CRU SOFTRST3 bits 1/3/5/6 outside defined sequences, CRU gate ids 0x00, 0x01, 0x03, 0x04, 0x06, 0x0D, 0x50, 0x53, 0x54, 0x55, 0x69, 0x7A-0x7C, 0x80, 0x97, 0x98, GRF_INTER_CON0 bits 0/8 after boot, GPIO2_6 iomux, ACODEC TMCFG0 test modes, APLL bypass bit, PMU_SYS_REG3 outside `rk_reboot` | catalogue rows C, P, R | RAM 0 · code 0 (the fields are simply never written; a build scan checks it) · cycles 0 · battery 0 [D] | class C/P/R events | SETTLED (forced by rows C, P, R); the list WORKING | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md); C1.00.06 Block ownership table; C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width |
| R.020010-3 | The DAC volume, the backlight PWM, the amp and mute lines and POWERHOLD each do human harm or power harm with one wrong value: each is safe only with a single writer that bounds the value it writes (the start clamp value, level 81, is namix policy; the kernel holds the one-writer limit mechanism) | rows H, P; UD-01 (the start cap at level 81, decided) | RAM ≈ 4 B per limit · code ≈ 20-40 B per bounded writer · cycles ≈ 3-5 per write (compare + clamp) · battery 0 [D] | hearing / photosensitive harm | SETTLED (forced by rows H, P); values WORKING in D1 | C7.09.02 Start limit mechanism: the start clamp and the crash flag; C8.02.04 Kernel-owned backlight policy: programs cannot override it; C1.01.32 Power key and power hold (PLAYON, POWERHOLD) |
| R.020010-4 | The hardware reports no stray write; the only evidence a stray store leaves is a difference between a register and a shadow of its intended value. A stray writer is detectable only by comparing the D3 list against shadows (detection after the fact, never prevention) | D3 | RAM ≈ 4 B per shadowed register (≈ 30 registers ≈ 120 B) · code ≈ 100-200 B · cycles ≈ 1 µs per pass (≈ 144 cycles at T-144; ≈ 2 pclk per APB read) · battery ≈ 0 when run at idle [D] | stray writers go unseen | SETTLED (forced by D3); the audit WORKING | C10.05.03 Configuration scrubbing |
| R.020010-5 | CMD27 (its permanent bit), CMD42 and CMD38 can do permanent harm with one issue, CMD15 takes the card away until power-off, and a write command issued while CMDARG still holds an IDB address overwrites the boot loader: the card is safe only if those commands are never issued and CMDARG holds a harmless value (0xFFFF_FFFF) between commands | row F | RAM 0 · code ≈ 16-24 B (allow-list compare + park store) · cycles ≈ 3 + 2 pclk per command · battery 0 [D] | permanent card damage / no boot | SETTLED (forced by row F); the allow-list WORKING ([A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md)) | C6.01.03 The hard command allow-list |
| R.020010-6 | The loader reads PMU_SYS_REG3 on the next boot and four values change the boot path (MaskROM, FW2-first, loader mode): the register is safe only if written by one path, from a closed set of values, last before the reset request | row R | RAM 0 · code ≈ 8-12 B · cycles ≈ 2 pclk once per planned reset · battery 0 [D] | next boot into MaskROM / FW2 | SETTLED (forced by row R) ([A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md)) | [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020010-1 | Clock death happens | nothing in software helps; an 8 s hold of Power recovers; next boot finds no breadcrumb update → classify as "power-on class" | CR1 (T.02.150-W (home [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md))) |
| E.020010-2 | A class H event during a fault | panic path silences first (mute, amp off) by direct masked/shadowed stores | — |
| E.020010-3 | Stock's disabled PWM channel = the inactive level (inactive_pol 0: the pin low = dark on this board, FC-104; earlier read as full brightness) | backlight "off" is the PWM off level driven explicitly, never left to a disabled channel | [A2.12.02 PWM0 channel 0: the backlight channel](../12-pwm/02-backlight-channel.md) |
| E.020010-4 | A hostile module (only trusted code allowed) | mailbox requests validated; kill on violated invariants | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020010-1 | Audit in the idle task only (no timer interrupt) | cycles: no audit load when busy (≈ 1 µs per pass moved to idle time) | RAM 0 · code 0 · cycles 0 · battery ≈ 0; price: detection latency = time to the next idle | high | R.020010-4 | pending in C10.05.03 Configuration scrubbing |



## 7. Corruption modes
The catalogue in § 2 *is* the corruption-mode list of the chip's registers; each row's detection and recovery is in its class
(F.020010-1..-11) and its home document. Cross-class summary:
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020010-1 | anything in the catalogue | one stray store | idle audit (classes B-side registers), symptoms, or none (G) | class-dependent | R.020010-1..-6 |

## 8. Protection and security
Attacker classes: a kernel bug (K-bug), an app escaping C2/VM (K3), a hostile module (excluded by policy: only image code
runs on core B), a hostile DMA program (to be prevented by validated DMA, not built at munix@8e4d7b4: **MUNIX, not fixed**), a USB host (reaches only firmware paths; vendor CDB: an open decision). All
rows are reachable by K3 with native code; prevention is confinement (R.020010-1); detection is the audit. Lasting harm (F, H, X)
needs prevention, since detection comes too late (C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| CR1: does gating clk_sys_core also stop the WDT? | T.02.150-W (home [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) | player frozen until the 8 s cut | WDT reset after ~its period | whether class C exists or shrinks to B |
| WD2: can WDT CR.EN be cleared once set? | T.02.300-D (home [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md)) | no (DesignWare) | yes | class S row membership |
| PM2, PM3: PMU mode bit / osc_pd_en act at once? | T ids in [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md), [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md) | | | class C rows |
| All others | [A2.00.15 Open questions of the SoC: pointer list with test ids](15-open-questions-soc.md) | | | |



## 10. Cross-links
- Up: [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md) (owners), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md) (lines).
- Down: C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good (pins and lasting hardware harm), C10.02.02 Clock death (clock death), C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention (DMA gadgets), C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends (SD protocol harm), C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit (hearing).
- Sideways: [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) (orders), C1.01.21 Unused blocks: the keep-off policy and the reasons (unused blocks), R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path (C-2).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T37B, REC:M7b, REC:T35, REC:T22, REC:M3, REC:T0, REC:T34, TRM-RKNanoD-1.0, REC:T10, munix@8e4d7b4, REC:T40.
