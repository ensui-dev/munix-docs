# The main chip

The Rockchip RKNanoD inside the AP30, block by block: what the maker's manual says, what was measured on a player, where the two
differ, and what software has to do because of it. The pages are working drafts. What nobody has measured is marked as derived or
unknown. What runs on the chip before the firmware is in [Start-up](../startup/README.md).

## The whole chip

| Page | What it answers |
|---|---|
| [SoC overview: the RKNanoD-G in the AP30](00-overview/01-soc-overview.md) | Which chip is the AP30's SoC, what blocks does it contain, which of them does the AP30 use, and what does the silicon give and refuse a kernel? |
| [Address map, core A](00-overview/02-address-map-core-a.md) | What does core A ("system core") find at every address, what does an access there do, and which ranges carry hardware meaning a kernel must respect? |
| [Address map, core B](00-overview/03-address-map-core-b.md) | What does core B ("calculation core") see, how does it differ from core A's view, and what can it reach? |
| [Power domains: VD_PMU, PD_LOGIC, PD_HIGH](00-overview/04-power-domains.md) | Which parts of the chip share a power switch, what is lost when each is off, and in which order may a domain be switched? |
| [Clock domains, by consumer](00-overview/05-clock-domains.md) | For every clock consumer on the chip, which source drives it, and does it change when the core clock changes? |
| [Interrupt lines: all 41, source, type, reach, owner](00-overview/06-interrupt-lines.md) | Which interrupt lines exist, how do they behave electrically, which core's NVIC sees each, and who owns each? |
| [DMA request lines](00-overview/07-dma-request-lines.md) | Which peripherals can pace a DMA transfer, on which controller, and how does the handshake work? |
| [Holes, aliases and false "accesses" in the map](00-overview/08-holes-and-aliases.md) | What lies between the documented blocks, what does an access there do, and which addresses that stock "touches" are not peripherals? |
| [Reach table: which master and core can reach each block](00-overview/09-reach-table.md) | Which core and which bus master can reach each SoC block and memory, and what does that reach force? |
| [Dangerous registers: the whole-chip catalogue](00-overview/10-dangerous-registers.md) | Which registers or fields do lasting harm with one stray store (a kernel bug, a wild pointer, a hostile app that escapes confinement, a hostile module, a mis-programmed DMA), what exactly happens, and what defends against it? |
| [Init and teardown orders the hardware forces](00-overview/11-init-and-teardown-orders.md) | Which orders between blocks does the hardware force when they are started, stopped and reset, and why? |
| [Reset survival matrix](00-overview/12-reset-survival-matrix.md) | After each kind of reset (power-on or the 8 s cut, watchdog, CRU global soft reset, SYSRESETREQ, block soft resets, core-B reset, PD_HIGH off, the sleep-flow VD_LOGIC cut), which state survives — RAM cells, PMU registers, GRF, CRU, GPIO, peripheral registers, DMA, the cores' debug units, core B, external chips? |
| [What stock V1.7.8 does with each block](00-overview/14-stock-behaviour-per-block.md) | How does the stock Hidizs firmware V1.7.8 drive each SoC block, and which of its habits are bugs or hazards a kernel must not copy? |
| [Open questions of the SoC: pointer list with test ids](00-overview/15-open-questions-soc.md) | Which questions about the RKNanoD are still open, which test settles each, and which ones change a design rule rather than a detail? |

## The Cortex-M3 cores

| Page | What it answers |
|---|---|
| [Identity and build options of the two cores](01-cortex-m3-cores/01-identity-and-options.md) | What exactly are the two processors of the RKNanoD, and which of Arm's build options did Rockchip choose? |
| [Pipeline, buses and the timing model](01-cortex-m3-cores/02-pipeline-and-timing-model.md) | How many core cycles does an instruction cost on this chip, as a function of clock and the SRAM response-cycle setting? |
| [Measured cycle table (T10) and the per-instruction constants](01-cortex-m3-cores/03-measured-cycle-table.md) | What does each operation cost, in cycles of the measuring core, on this chip? |
| [Multiply, divide and the arithmetic the core has](01-cortex-m3-cores/04-multiply-divide.md) | What arithmetic does the core offer for decoding and DSP, at what cost, and with which data-dependent timing? |
| [Exception entry, return, tail-chaining and late arrival](01-cortex-m3-cores/05-exception-entry-exit.md) | What does the core do, cycle by cycle, when an exception is taken and when it returns, and how long can it take from a line asserting to the first handler instruction? |
| [NVIC, priorities, masks and the system control registers](01-cortex-m3-cores/06-nvic-and-priority.md) | What does the interrupt controller offer, and how do priorities, grouping and the three mask registers behave? |
| [Faults, escalation, imprecise bus faults and lockup](01-cortex-m3-cores/07-faults-and-lockup.md) | What does the core do when something goes wrong, what can a fault handler trust, and how does a core end up locked? |
| [Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](01-cortex-m3-cores/08-sleep-hardware.md) | What do the core's sleep instructions and sleep bits actually do on this chip? |
| [SysTick: the core's 24-bit timer](01-cortex-m3-cores/09-systick.md) | What is SysTick on this chip, and what can it be trusted for? |
| [Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](01-cortex-m3-cores/10-debug-units.md) | What debug hardware does each core have, what can firmware alone do with it, and what survives a reset? |
| [Cortex-M3 r2p0 errata and their triggers on this chip](01-cortex-m3-cores/11-errata-r2p0.md) | Which published defects of the Cortex-M3 r2p0 can bite on the RKNanoD, under which conditions, and what prevents each? |
| [Privilege, CONTROL and the configuration register CCR](01-cortex-m3-cores/12-privilege-and-control.md) | What does the privilege level of an ARMv7-M core enforce on this chip, how are modes and stacks selected, and what do the CCR bits change? |
| [The ARMv7-M memory model as it applies to these cores](01-cortex-m3-cores/13-armv7m-memory-model.md) | What ordering, atomicity and exclusivity does the architecture promise for these cores' memory accesses, and what does the M3 implementation add? |
| [Core B: how the second core differs](01-cortex-m3-cores/14-core-b-differences.md) | In what ways is core B not simply a copy of core A? |

## Buses and bridges

| Page | What it answers |
|---|---|
| [Bus topology: matrices, bridges and the cores' I/D/S buses](02-bus-matrix-and-bridges/01-topology.md) | How are the RKNanoD's masters, slaves, matrices and bridges wired, and which bus of each Cortex-M3 carries which traffic? |
| [Masters and slaves: who can reach what](02-bus-matrix-and-bridges/02-masters-and-slaves.md) | Which bus masters exist on the RKNanoD, which slaves can each reach, and what can the hardware refuse? |
| [Arbitration and contention: slots, wait bounds, DMA hold time](02-bus-matrix-and-bridges/03-arbitration-and-contention.md) | When several masters want the same RAM port, peripheral or DMAC master, how long can one wait, and what does the chip tell us about its arbiters? |
| [Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](02-bus-matrix-and-bridges/04-crossing-cost.md) | What does one access from a core into the other domain cost, why, and what throughput does the bridge allow? |
| [APB access cost and byte lanes](02-bus-matrix-and-bridges/05-apb-access-cost.md) | What does one access to an APB register cost, and what can an APB bridge do with a byte or halfword store? |
| [The write buffer: when a store is done, drains, barriers, imprecise faults](02-bus-matrix-and-bridges/06-write-buffer.md) | When is a store on this chip complete and visible to another master, what does the write buffer change, and what must barriers do? |
| [Gated or unpowered target: silent loss or a possible stall](02-bus-matrix-and-bridges/07-hang-on-gated-target.md) | What happens when a master accesses a block whose clock is gated, whose reset is held or whose power domain is off, and how must the kernel guard against it? |
| [Bandwidth per port: what each stream takes, and copies by core vs DMA](02-bus-matrix-and-bridges/08-bandwidth-per-port.md) | How much of each RAM port do the device streams (display, card, audio) and the cores take, and when should a copy use the DMA? |
| [Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](02-bus-matrix-and-bridges/09-bit-band.md) | Can bit-banding give MUNIX atomic bit operations or a cross-core lock on this chip? |

## Memory and boot ROM

| Page | What it answers |
|---|---|
| [The five RAMs and their ports](03-sram-and-boot-rom/01-five-rams-and-ports.md) | What RAM does the chip have, how is it built and reached, and what does one access cost? |
| [SRAM response-cycle control](03-sram-and-boot-rom/02-response-cycle-control.md) | How are the SRAMs' "one more response cycle" bits controlled, at what clock must each be set, in which order, and what does the setting cost? |
| [Sub-block (32 KiB) clock gating](03-sram-and-boot-rom/03-sub-block-gating.md) | Which parts of each RAM can have their clock switched off, what happens to the contents and to an access while gated, and when may the kernel gate? |
| [Boot ROM and the remap bit](03-sram-and-boot-rom/04-boot-rom-and-remap.md) | What is the boot ROM from the kernel's point of view, what does the remap bit do, and how must the kernel treat both? |
| [PMU-SRAM: the RAM that survives resets](03-sram-and-boot-rom/05-pmu-sram.md) | What is PMU-SRAM, what survives in it, how fast is it, and what must live there? |
| [No ECC, no parity: silent corruption and what detects it](03-sram-and-boot-rom/06-no-ecc-no-parity.md) | What happens when an SRAM bit is wrong on this chip, and what can detect it? |

## Clocks and resets (CRU)

| Page | What it answers |
|---|---|
| [CRU registers and write-mask semantics](04-cru/01-registers.md) | What the clock and reset unit (CRU) of the RKNanoD is at register level and how a store to it behaves. |
| [The system PLL (APLL): factors, slow mode, lock, VCO window, power](04-cru/02-plls.md) | What is the chip's one PLL made of, which settings are allowed, and how long does it need to lock? |
| [Clock tree, selects and dividers: which clock follows which source](04-cru/03-clock-tree-and-selects.md) | How every clock of the RKNanoD is derived and, therefore, **which clocks change when the core clock changes**. |
| [Clock gates and soft resets: every id with its block, and the order to use them](04-cru/04-gates-and-soft-resets.md) | Every clock gate and soft-reset bit of the CRU, the block each one serves, and the order in which a kernel must use them. |
| [Clock death and the other dangerous CRU fields](04-cru/05-clock-death-ids.md) | Which kinds of CRU field stop the chip in a way the watchdog cannot end, and which others hang the bus, silently remove a protection, corrupt data or reset. |
| [Frequency-change procedure](04-cru/06-frequency-change-procedure.md) | How the kernel changes a clock without corrupting anything. |
| [Stock V1.7.8's CRU settings, decoded](04-cru/07-stock-defaults.md) | What the Hidizs V1.7.8 firmware does to the CRU, decoded, so that MUNIX knows what the field-proven state is and what not to copy. |
| [CRU guard facts: who can write the CRU, and what can catch a stray write](04-cru/08-guard-facts.md) | Who can write the clock and reset unit (CRU), and what on this chip can refuse or catch a stray write? |
| [Reachable operating points: what the one PLL and the core dividers can reach](04-cru/09-reachable-operating-points.md) | Which pairs of core clocks (core A, core B), bus clocks and PLL settings can the RKNanoD actually produce, at what PLL power and lock time, and which wished-for points are impossible? |

## Power domains (PMU)

| Page | What it answers |
|---|---|
| [PMU registers, owners and status](05-pmu/01-registers.md) | What the power management unit (PMU) of the RKNanoD is at register level, who owns each register and what a stray store does. |
| [Switching PD_HIGH: order, polling, contents lost, the store that never completes](05-pmu/02-pd-high-switching.md) | What the hardware does when core B's domain (PD_HIGH: core B, HIGHRAM0/1, HIFIACC, DMAC2) is switched, and what that forces on any switching code. |
| [The chip's low-power flow, and why the AP30 probably cannot use it](05-pmu/03-sleep-flow.md) | What the PMU's "power mode" does and whether a kernel for the AP30 can use it. |
| [PMU_SYS_REG0-3 and the boot markers in SYS_REG3](05-pmu/04-sys-reg-boot-markers.md) | What the four always-on PMU words are, how SYS_REG3 serves as the device's **boot-marker register**, and what that means for a kernel. |
| [PMU_SOFTRST_CON: the PD_PMU soft resets](05-pmu/05-pd-pmu-soft-resets.md) | What the PMU's soft-reset register resets. |
| [PVTM: the on-chip ring-oscillator monitor](05-pmu/06-pvtm.md) | What the RKNanoD's "process, voltage, temperature monitor" (PVTM) measures and what a kernel can use it for. |

## Pins and system settings (GRF)

| Page | What it answers |
|---|---|
| [GRF: register map and write masks](06-grf/01-registers.md) | What is the General Register File (GRF) of the RKNanoD, how does a store to it behave, and who may write it? |
| [GRF: pin multiplexer, route selects and pull resistors](06-grf/02-pin-mux-and-pulls.md) | How does the GRF give a pad its function and its pull, what are the fields and reset values, and in which order must a pin change hands? |
| [GRF: ownership and safe state of every bonded pin (56 pins)](06-grf/03-pin-ownership-56-pins.md) | For each of the 56 bonded LFBGA121 pins, what does it do on the AP30, who owns it, and what must it hold when its owner is absent, crashed or not yet started? |
| [GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](06-grf/04-inter-con0.md) | What does the one GRF register that reaches the boot path, the debug port and the SRAM timing do, and how may it be written? |
| [GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](06-grf/05-usb-phy-controls.md) | Which GRF fields control the Innosilicon USB 2.0 PHY, which of them must keep their power-on values, and how must they be written? |
| [IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-grf/06-io-domains.md) | In which supply domain does each bonded pad sit, at what voltage, and does the GRF select it? |
| [GRF: mux values that fight external drivers or take a safety pin away](06-grf/07-mux-hazards.md) | Which IOMUX values on the AP30's used pins create two drivers on one net, take a power or audio pin away from its GPIO, or hand the storage bus to another controller, and how is each prevented? |

## GPIO

| Page | What it answers |
|---|---|
| [GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](07-gpio/01-banks.md) | What are the RKNanoD's three GPIO controllers, where do they live, what do their data/direction registers do, and what state does each keep across each reset? |
| [GPIO: the read-modify-write hazard and one owner per pin](07-gpio/02-rmw-and-ownership.md) | The GPIO registers have no write mask, no set/clear register and no bit-band alias; how can several drivers, interrupt handlers and two cores change different pins of one bank without losing updates? |
| [GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](07-gpio/03-interrupts-debounce-wake.md) | How do GPIO pin interrupts behave, what does the hardware debounce filter, and which pins can wake the chip? |

## DMA controllers

| Page | What it answers |
|---|---|
| [DMAC1: six channels, two masters, transfer types](08-dmac/01-dmac1.md) | What is DMAC1, how is it programmed at register level, and what does the kernel do with each register? |
| [DMAC2: two channels on the core-B side, HIFIACC use](08-dmac/02-dmac2.md) | What is DMAC2, who may drive it, and how? |
| [Linked lists, auto-reload and block size](08-dmac/03-lli-and-reload.md) | How does a DW DMAC channel run more than one block, how big can a block be, what does the channel read from and write to memory between blocks, and what must the kernel reserve? |
| [Channel priority, bus hold and the worst wait of the I2S channel](08-dmac/04-priority-and-hold.md) | How does DMAC1 decide between channels, how long can one channel hold a master, and what is the worst wait of the audio channel? |
| [What each DMA controller reaches](08-dmac/05-reachability.md) | Which memories and registers can each DMA controller read and write, and what does that force on placement and protection? |
| [DMA after a CPU reset: stop the masters first](08-dmac/07-dma-after-cpu-reset.md) | What happens to running DMA channels when a core is reset, and what must the next code do about it? |
| [DMAC quirks, TRM errors, stock bugs and MUNIX findings](08-dmac/08-quirks-and-stock-bugs.md) | Where do the TRM, the stock firmware and today's MUNIX code get the DMACs wrong or odd, and what follows? |

## Mailbox between the cores

| Page | What it answers |
|---|---|
| [Mailbox: registers and semantics](09-mailbox/01-registers-and-semantics.md) | What is the inter-core mailbox at 0x4011_0000, how do its registers behave, and what can (and cannot) it carry? |
| [Mailbox: the ATOMIC_LOCK question](09-mailbox/02-atomic-lock-question.md) | Does the RKNanoD have any hardware lock usable between the two cores, in particular the 32 `ATOMIC_LOCK` registers that Rockchip mailboxes of sister chips (rk3368/rk3399) carry at offset 0x100? |
| [Mailbox: interrupt routing, clocks and power dependence](09-mailbox/03-routing-and-power.md) | Which core sees which mailbox line, what clock, reset and power does the mailbox need, and what happens when they are missing? |

## Watchdog

| Page | What it answers |
|---|---|
| [Watchdog: registers and modes](10-watchdog/01-registers-and-modes.md) | What is the RKNanoD's watchdog, how is it programmed, how does it fail, and how must the kernel use it? |
| [Watchdog: clocking](10-watchdog/02-clocking.md) | What clock does the watchdog count, and what follows for clock changes and clock failures? |
| [Watchdog: what its reset resets and keeps](10-watchdog/03-reset-scope.md) | How strong is a watchdog reset — which state does it reset, which does it keep? |

## Timers

| Page | What it answers |
|---|---|
| [TIMER block: two 64-bit channels, registers, interrupts](11-timers/01-block.md) | What is the TIMER block at 0x400E_0000, how is it clocked and programmed, and who may touch it? |
| [TIMER ch1 as the time base: facts and the 64-bit read](11-timers/02-time-base-facts.md) | What does TIMER ch1 offer as the kernel's clock, how is a consistent 64-bit value read from a counter running on an asynchronous clock, and why not SysTick? |
| [TIMER ch0 as the alarm: countdown, spacing, lateness](11-timers/03-alarms.md) | How does the kernel get a hardware interrupt at a chosen future time, how late can it be, and what limits the spacing of two alarms? |
| [TIMER: stock quirks](11-timers/04-stock-quirks.md) | How does the stock firmware V1.7.8 use the TIMER block, and which of its habits must not be copied? |

## PWM

| Page | What it answers |
|---|---|
| [PWM block (PWM0 / PWM1)](12-pwm/01-block.md) | What the two PWM blocks of the RKNanoD are at register level, how they are clocked, what they raise and what any software on the chip can rely on. |
| [PWM0 channel 0: the backlight channel](12-pwm/02-backlight-channel.md) | Which PWM channel and pad drive the AP30's backlight, how the stock firmware and today's MUNIX program it, and what the SoC side of the backlight forces on any software. |
| [Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off](12-pwm/03-spare-channels.md) | What the four unused bonded PWM outputs could do, why they are dangerous, and what the hardware forces on whoever owns them. |

## Analogue inputs (SAR-ADC)

| Page | What it answers |
|---|---|
| [SARADC block, clock and conversion timing](13-saradc/01-block-and-timing.md) | How does the analogue-to-digital converter work, how fast is it, and how does a driver read one sample? |
| [SARADC reference: what the converter measures against](13-saradc/02-reference.md) | What the SARADC converts against, and what not knowing it forces. |
| [SARADC channels: battery, key ladder, spare inputs](13-saradc/03-channels.md) | What each SARADC input carries on the AP30 and what the converter's sampling physics means for each. |

## UART

| Page | What it answers |
|---|---|
| [UART blocks (DW_apb_uart, six instances)](14-uart/01-block.md) | What are the six UARTs at register level, what do they raise, and which of them can use DMA? |
| [UART1 route A: the link to the Bluetooth module](14-uart/02-uart1-for-bluetooth.md) | How UART1 carries the link to the JieLi AC6956C Bluetooth module (a separate computer with a radio, A3.04.01), and what the SoC side forces. |
| [Unused UARTs and the serial consoles](14-uart/03-unused-uarts-and-consoles.md) | What the five unused UARTs (0, 2-5) can do, where their pads land, and which serial consoles exist on the AP30. |

## I2C

| Page | What it answers |
|---|---|
| [I2C controllers (I2C0-2)](15-i2c/01-block.md) | What are the three I2C controllers at register level, and how does one transfer run? |
| [I2C timing: SCL generation and specification compliance](15-i2c/02-timing-compliance.md) | How SCL is generated and whether the settings meet the I2C specification. |
| [I2C bus recovery: stuck lines, resets mid-transfer](15-i2c/03-bus-recovery.md) | When and how an I2C bus held by a slave is freed. |
| [I2C devices per bus and route](15-i2c/04-devices-per-bus.md) | Which I2C controller, route and pads reach which board chip, and what each other route would do if selected by mistake. |

## SPI

| Page | What it answers |
|---|---|
| [SPI0/SPI1: the block and why it stays off on the AP30](16-spi/01-block-and-why-unused.md) | What are the two SPI controllers, and why does the AP30 use neither? |

## Clock and calendar

| Page | What it answers |
|---|---|
| [No on-chip RTC: wall time from the external RTC and TIMER1](17-rtc/01-no-on-chip-rtc.md) | Does the chip keep the time, and where does the player's time come from? |

## Storage controllers (MSHC)

| Page | What it answers |
|---|---|
| [MSHC architecture (the DesignWare host, instantiated twice)](18-mshc/01-architecture.md) | What are the two storage hosts of the RKNanoD, how are they built inside, how are they reset, and who may touch them? |
| [MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](18-mshc/02-command-path.md) | How does a command leave the host, and how does the driver know it went? |
| [MSHC data path (FIFO, DMA interface, block sizes, bus width)](18-mshc/03-data-path.md) | How do data move between the card and RAM? |
| [MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](18-mshc/04-clocking-and-low-power.md) | Where does the card clock come from, how may it be changed, and how does one stop paying for it when idle? |
| [MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](18-mshc/05-interrupts-and-errors.md) | What does each host raise, how are the events cleared, and what must follow each error so that neither the host nor the card is left waiting? |
| [EMMC host (0x6003_0000): the internal SD NAND's controller](18-mshc/06-emmc-host.md) | What is specific to the host that drives the internal storage? |
| [SDMMC host (0x6002_0000): the microSD slot's controller](18-mshc/07-sdmmc-host.md) | What is specific to the host that drives the microSD card? |
| [MSHC stray stores and dangerous commands](18-mshc/08-stray-stores-and-dangerous-commands.md) | What can one wrong store to a storage host do, and what stops it? |
| [Known DesignWare MSHC faults and their covers](18-mshc/09-known-dw-faults.md) | Which faults of the DesignWare host family (as Rockchip uses it) must a driver assume, and which constraint covers each? |

## Flash controller (SFC)

| Page | What it answers |
|---|---|
| [SFC: the serial flash controller as a hidden bus master](19-sfc/01-hidden-master.md) | What is the SPI-flash controller, why does an unused block matter, and how is it kept harmless? |

## USB controller

| Page | What it answers |
|---|---|
| [DWC2 configuration (the USB OTG controller as built)](20-usb-otg/01-dwc2-configuration.md) | Which USB controller does the RKNanoD carry, how is this instance configured, and what does that configuration forbid or force? |
| [USB PHY, clocks, resets and suspend](20-usb-otg/02-phy-and-suspend.md) | How is the USB block clocked, reset and powered, how is its PHY put to sleep, and which clock choices can stop the whole chip? |
| [USB endpoints, FIFO windows and throughput](20-usb-otg/03-endpoints-and-throughput.md) | How does data move through the controller's endpoints, and what rate does the silicon allow? |
| [USB interrupts, controller states and the start / stop / reboot sequences](20-usb-otg/04-interrupts-and-states.md) | What does the controller raise, how is each source cleared, and in which order is the block started, stopped, reset by the host, handed to the USB-audio chip and left before a reboot? |
| [The 0x6009_0000 "DISPLAY2" window](20-usb-otg/05-display2-window.md) | What lies at 0x6009_0000, the target of two uncalled stock routines labelled "DISPLAY2", and may the kernel ever touch it? |
| [VBUS sensing](20-usb-otg/06-vbus-sensing.md) | How does the RKNanoD learn that USB power is present or gone, what do the bits mean electrically, and which nearby bits can fake or disturb VBUS? |

## Display controller (VOP)

| Page | What it answers |
|---|---|
| [VOP in MCU mode: the i8080 display controller](21-vop/01-mcu-mode.md) | What is the RKNanoD's display controller, how does it turn AHB stores into i8080 write cycles to the panel, and how do commands and pixels differ? |
| [VOP timing register](21-vop/02-timing-registers.md) | How fast does the VOP drive the panel bus, what does one byte cost, and how must the setting follow the AHB clock? |
| [VOP write queue, drain and DMA target](21-vop/03-queue-and-dma.md) | How do stores reach the panel through the VOP's queue, how does the kernel know the queue is empty, and what does the display DMA (request 14) do to the rest of the chip? |
| [VOP paths and features the AP30 does not use](21-vop/04-unused-paths.md) | Which parts of the VOP stay unused, what would each do, what could a stray write to them start, and which are worth a test? |

## E-paper controller (EBC)

| Page | What it answers |
|---|---|
| [EBC: the e-paper controller as a hidden bus master](22-ebc/01-hidden-master.md) | What is the electronic-paper display controller, why does an unused block matter, and how is it kept off? |

## I2S

| Page | What it answers |
|---|---|
| [I2S block (I2S0 / I2S1)](23-i2s/01-block.md) | What are the two I2S blocks at register level, what do they raise, which DMA requests do they drive, and what does a stray store do? |
| [I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](23-i2s/02-framing-and-formats.md) | Which serial formats and word lengths can the I2S block send, how are SCLK and LRCK made from MCLK, which values does the AP30 use, and what does a wrong value in any framing or clock field do to the sound? |
| [I2S FIFO thresholds, DMA request and the FIFO deadline](23-i2s/03-fifo-thresholds.md) | When does the I2S transmitter ask DMAC1 for data, how much does it get, how long does the FIFO last once it asks, and what must the threshold and burst settings obey? |
| [I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](23-i2s/04-start-stop-order.md) | In which order must the SoC side of the audio output be brought up, taken down and re-entered after each kind of reset, and may the I2S driver take GPIO1_0 for MCLK? |

## Audio codec and its PLL (ACODEC)

| Page | What it answers |
|---|---|
| [ACODEC block: the internal codec, of which only the PLL is used](24-acodec/01-block.md) | What the RKNanoD's internal audio codec is, how it is clocked and reset, what it raises and which of its registers are dangerous. |
| [The ACODEC audio PLL: I2S1's master clock](24-acodec/02-audio-pll.md) | How the audio PLL inside the ACODEC makes I2S1's master clock, which settings are good, how it must be programmed, and what breaks it. |
| [ACODEC analog parts: reset states, power-down, what powering them would do](24-acodec/03-analog-parts-off.md) | Which analog sections of the internal codec exist, in which power state reset leaves them, how they are kept off, and what happens if something powers them. |

## Audio accelerator (HIFIACC)

| Page | What it answers |
|---|---|
| [HIFIACC: the block and its modes](25-hifiacc/01-block-and-modes.md) | What can the audio accelerator compute for FLAC, ALAC and APE, and how is it set up? |
| [HIFIACC DMA feed and the wait for a block](25-hifiacc/02-dma-and-wait.md) | How a HIFIACC block is fed and how long core B may wait for it. |
| [HIFIACC failure, reset and residue](25-hifiacc/03-failure-and-reset.md) | What a failed or abandoned HIFIACC block leaves behind and how the block returns to a known state. |

## MP3 accelerator: IMDCT36

| Page | What it answers |
|---|---|
| [IMDCT36: the MP3 inverse-MDCT accelerator](26-imdct36/01-imdct36-block.md) | What does the MP3 inverse-MDCT block compute, how is it fed, and what would using it save? |

## MP3 accelerator: SYNTH

| Page | What it answers |
|---|---|
| [SYNTH: the MP3 polyphase-synthesis accelerator](27-synth/01-synth-block.md) | What does the MP3 synthesis block compute, how is it fed, and what would using it save? |

## Absent security hardware

| Page | What it answers |
|---|---|
| [What the chip lacks for security](28-absent-security-hardware/01-what-the-chip-lacks.md) | Which security hardware does the RKNanoD not have, how sure are we, and what follows? |
