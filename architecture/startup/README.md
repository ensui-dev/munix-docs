# Start-up

Everything that runs between power-on and the kernel's first instruction: the boot ROM, the stock boot loader, MUNIX's own start stage,
what the start stage hands to the kernel, and how a player gets back when something goes wrong. The pages are working drafts.

Much of this is **a plan, and plans can change**: the hand-over record, the set-up door, the attempt counter, safe mode and an own loader
are designs, not finished code. Each page's head says what is built; a statement about today's code names the commit.

> ⚠ **Some facts here can make a player unusable if they are used carelessly.** Never write the loader area (the first 0x2000 sectors of the
> internal flash): with a damaged loader the D-pad Right recovery is gone, and nothing tested brings it back. A bad firmware image is a
> smaller problem: with the USB cable in, hold D-pad Right and Power for about 8 seconds to reach loader USB mode, then write a good image.

## Overview

| Page | What it answers |
|---|---|
| [Start-up: what it is, where it lives, what it hands over](00-front/01-readme-startup.md) | What is "start-up" in MUNIX's design, where does it live, and what does it give the kernel? |
| [The state the reset, the ROM and the stock loader leave: the start stage's input](00-front/02-state-left-by-rom-and-loader.md) | What state does the chip reach, per resource, by the time the start stage's first instruction runs, after each kind of reset? |
| [The start-up budget: code, RAM, time and energy that start-up owns](00-front/03-startup-budget.md) | What does start-up own, per bank and per core, how is it measured, and where do its lines stop and the kernel's begin? |
| [Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation](00-front/04-who-sets-up-what.md) | For every hardware resource, who sets it up first today, who should, which door operation sets it up again while running, what does the kernel decide about it, and what stays an ordinary kernel operation? |
| [Boot timeline: from reset to a lit menu, and from Play to the first sample](00-front/05-boot-timeline.md) | Where do the ≈ 0.65-0.79 s from reset to a lit menu go, which of it can a boot-chain choice remove, and how long from Play to sound? |

## The boot ROM

| Page | What it answers |
|---|---|
| [Boot ROM paths, markers, and why the remap bit is never a boot path](01-mask-rom/01-rom-paths.md) | What does the factory boot ROM do at reset, what can steer it, and what must our code never do with it? |
| [The mask ROM as a start-up place: what it can do, what depending on it costs](01-mask-rom/02-rom-as-a-place.md) | The project's rule puts start-up in the mask ROM wherever possible; which set-up operations could this ROM do, what would depending on it cost, and what is still unknown? |
| [Rule: MUNIX calls no ROM routine at run time until six questions are answered](01-mask-rom/03-no-rom-calls-at-run-time.md) | May MUNIX (kernel, services, start-up after boot, recovery paths) call a routine of the mask ROM while the player runs, and what would have to be known first? |

## The stock boot loader

| Page | What it answers |
|---|---|
| [The stock loader as a function, and the state it leaves](02-loader/01-loader-as-a-function.md) | Exactly what does the stock IDB loader (version 4.16) check and do between the boot ROM and our start stage, and in what state does it leave the chip for the start stage? |
| [The FW2 search, derived, and the stale factory header at loader LBA 0xE000](02-loader/02-fw2-search-and-stale-header.md) | How does the stock loader find FW2, and why does a leftover factory header at 28 MiB matter? |
| [The header.size rule: 0x1CFC000, so the first FW2 probe is FW2](02-loader/03-header-size-rule.md) | Which header.size must every MUNIX image carry so that the stock loader finds FW2 reliably on every player, including those with a stale factory header at 28 MiB? |
| [Loader USB mode and MaskROM USB: what they expose](02-loader/04-loader-usb-and-maskrom.md) | What do the stock loader's Rockusb mode and the boot ROM's MaskROM USB mode give a computer, how are they entered, and what must our tools and images respect? |
| [The recovery path: D-pad Right + Power with USB, and the 8 s cut](02-loader/05-recovery-path.md) | How does a person get a player that runs a crashing or hanging image back, without opening it, and where does that path end? |
| [Read the IDB like the loader](02-loader/06-read-the-idb-like-the-loader.md) | How must MUNIX read the IDB (for the firmware-area size and the slot positions) so that it boots whenever the loader boots? |
| [An own loader: the plan](02-loader/07-own-loader-plan.md) | If MUNIX gets its own loader (the project's goal, to be taken only after a safe install and restore tool exists), what is the only shape that cannot brick the player, and in which order is it proven? |
| [Loader harms: what only an own loader can undo](02-loader/08-loader-harms.md) | Which things does the stock IDB loader do on every boot that no code in the image can prevent, what does each cost, and what can the image do to bound them until an own loader exists? |

## The start stage

| Page | What it answers |
|---|---|
| [The start stage: role and border](03-start-stage/01-role-and-border.md) | What is the start stage (the first stage inside the image), what may it do, and where does the kernel begin? |
| [Entry hygiene: the first ≈ 100 instructions after every reset](03-start-stage/02-entry-hygiene.md) | What must the start stage do before anything else, given that it cannot know which reset happened or what the previous image left running? |
| [What leaves the kernel, where it goes, and whose budget it counts in](03-start-stage/03-what-leaves-the-kernel.md) | Which code in today's kernel does start-up or set-up work, where does each piece go, and how do the ≈ 1.5 KB of start-up code reconcile with the ≈ 30 KB of code that runs only at start? |
| [Start-stage self-check and the manifest build id](03-start-stage/04-self-check.md) | The loader copies the start stage with no check beyond the header pair (B2.00.01); how does MUNIX avoid running a damaged start stage, or a main image that does not belong to it? |
| [Parallel start: panel and storage together](03-start-stage/05-parallel-start.md) | How does the start avoid putting the panel's fixed waits in series with storage and the kernel's start? |
| [Debug units at boot: force_jtag, DEMCR, DWT, FPB](03-start-stage/06-debug-units-at-boot.md) | Which debug state survives a reset, and what must the start stage clear at boot, in which order, so that the clear cannot silently fail? |
| [Bring-up, teardown, power-off, reboot and panic orders with an owner per step](03-start-stage/07-bring-up-order.md) | The hardware orders between blocks (entry, bring-up, teardown, power-off, reboot, panic) are facts of the chip; who performs each step under the layer boundary? |

## First set-up, step by step

| Page | What it answers |
|---|---|
| [First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point](04-first-set-up/01-clocks.md) | Who sets the clocks before the kernel, to what, in which order, and what happens when the PLL does not lock? |
| [First set-up of the power domains: PD_HIGH defined off, PD_LOGIC and PD_PMU untouched](04-first-set-up/02-power-domains.md) | Who puts each power domain into a defined state before the kernel, and which domain switching is left for run time? |
| [First set-up of the RAM: what is zeroed, what survives, what is gated](04-first-set-up/03-ram.md) | Who makes each RAM bank usable before the kernel, what survives which reset, and who clears what? |
| [First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](04-first-set-up/04-pins-and-board-lines.md) | Who puts every pin into its function and safe level before the kernel, in which order, and which pin changes recur while running? |
| [First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](04-first-set-up/05-bus-masters-and-dma.md) | Who stops and defines every bus master before RAM is used, and what master set-up recurs while running? |
| [First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](04-first-set-up/06-storage.md) | Who brings the two SD/MMC hosts and the internal card to a usable state before the kernel, and what recurs? |
| [First set-up of interrupts, vectors and debug units: NVIC, VTOR, SysTick, SHCSR, DWT and FPB at hand-over](04-first-set-up/07-interrupts-vectors-debug.md) | Who puts core A's exception machinery into a known state before the kernel, and what must the debug units look like at hand-over? |
| [First set-up of the watchdog and the timers: armed early with a start-up period, TIMER1 started once](04-first-set-up/08-watchdog-and-timers.md) | Who starts the watchdog and the time base before the kernel, with which period, and what does the kernel take over? |
| [Core B at hand-over: held, PD_HIGH off, nothing loaded until the kernel asks DOOR-4](04-first-set-up/09-core-b-held.md) | In what state does the start-up leave core B, and who starts it later? |
| [First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](04-first-set-up/10-board-chips.md) | Which external chips need a defined state before the kernel, who gives it, and which chip set-up is left for run time? |
| [Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](04-first-set-up/11-planned-reboot-teardown.md) | What must happen before MUNIX causes a reset (a planned reboot, a loader-mode request, a fault or a refused hand-over), given that the stock loader then runs ≈ 0.3-0.4 s with whatever state was left? |

## The hand-over record

| Page | What it answers |
|---|---|
| [The hand-over record: layout, and why each field crosses](05-handover-record/01-record-layout.md) | Which facts must the start-up hand to the kernel so that the kernel never starts hardware itself, and in what exact format? |
| [How the kernel checks the hand-over record: order, read-back, cost](05-handover-record/02-checks-and-read-back.md) | In which order does the kernel check the record, what does it read back from the hardware, what is a hard and what a soft mismatch, and what does it cost? |
| [A missing or wrong hand-over: counted reset, and the named end state that cannot loop](05-handover-record/03-failure-policy-and-end-state.md) | When the kernel refuses the hand-over (no record, which includes an r0 outside the build-declared producer window, stale, foreign, wrong clock, running master, wrong pin, no usable set-up door), what happens, and why can that never become an endless reset loop? |
| [Who writes the hand-over record, when, and how two producers choose a version](05-handover-record/04-producers-and-versions.md) | Who produces the record (today, with an own loader later, in test images), in which order are its fields filled, and when two producers and two door versions exist, which is chosen? |

## The set-up door: principles

| Page | What it answers |
|---|---|
| [The set-up door: one checked interface for every hardware set-up, first and again](06-setup-door/01-door-overview.md) | How can every hardware set-up (the first one and every repeat while running: clock change, core-B start and stop, controller reset, panel wake, DAC power-up, planned-reboot teardown) sit outside the kernel behind an interface the kernel only calls, on a chip with no MPU and no execute-in-place? |
| [Decision in C, mechanics in B: the pattern for every hardware resource managed at run time](06-setup-door/02-decision-in-c-mechanics-in-b.md) | When a hardware resource is managed while the player runs (clock speed, power domains, RAM banks, the backlight block, USB, core B, the panel), who decides, who writes the registers, and what stays an ordinary kernel operation? |
| [The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](06-setup-door/03-register-ownership-table.md) | Which code may write which set-up register or field, how is that checked without an MPU, and how is a stray writer found? |
| [Where the door lives, its stored original, and repair by reload](06-setup-door/04-placement-and-stored-original.md) | In which RAM does the door's resident block live, how is damage to it detected, and how is it repaired? |
| [Limiting the door's callers to the kernel without an MPU: what works and what cannot](06-setup-door/05-caller-limits-without-mpu.md) | With no MPU and no privilege check on any SoC block, what can keep the door's callers to the kernel, and what can nothing do? |
| [Versioning and discovery of the door: header, major/minor, probe, refusal](06-setup-door/06-versioning-and-discovery.md) | How does the kernel find the door, know what it can do, and what happens when the door is missing, older or of another major version, with one provider today and possibly two later? |
| [Precedents for a set-up interface, taken apart: PSCI, SCMI, SBI, UEFI runtime services, ROM API tables](06-setup-door/07-precedents-taken-apart.md) | Other systems already put hardware set-up behind an interface beneath the OS; what does each rely on, what is its structure, invariant and cost, and what of it transfers to a chip with no MPU, no TrustZone and no execute-in-place? |
| [What the door costs: per call, in bytes, in audit time, and whose budget pays](06-setup-door/08-costs.md) | What does the door cost in cycles per call, in RAM and code, in audit time and energy, and which budget pays? |

## The set-up door: operations

| Page | What it answers |
|---|---|
| [Clock regime and operating points: the performer](07-door-operations/01-clk-regime-and-operating-points.md) | Which code changes the system PLL, the core dividers and the SRAM response bits, in which order, and what does it promise the kernel that asks for a change? |
| [Core divider switch within the table](07-door-operations/02-clk-core-div.md) | How does a core's clock change between two points of the same PLL setting, fast enough to happen at every screen wake and every format change, without breaking the interrupt-latency budget? |
| [Audio clock: the ACODEC PLL per rate family](07-door-operations/03-audio-clock.md) | Who programs the audio PLL when the sample-rate family changes, and how is its open-loop lock wait done without blocking inside the door? |
| [Core-B start, stop and hold](07-door-operations/04-coreb-start-stop-hold.md) | Which code powers PD_HIGH, loads the CPU handler's dispatcher, starts core B, and stops it again so that nothing core B set going can still write memory the kernel takes back? |
| [Storage host set-up: init, reset, clock, width, pins, abort](07-door-operations/05-mshc-host.md) | Which code sets up the two SD/MMC host controllers (the internal SD NAND's host and the microSD host) at first use, after an error and at a speed step, and where does the line to the storage driver run? |
| [USB controller and PHY start and stop](07-door-operations/06-usb-core-and-phy.md) | Which code brings the USB OTG controller and its PHY up when a cable session begins and down when it ends, and where does the USB driver take over? |
| [VOP init and bus timing](07-door-operations/07-vop-init-and-timing.md) | Which code sets up the display controller (VOP, in its 8080-style MCU mode) and its strobe timing, and what must happen to that timing when core A's clock (= hclk) changes? |
| [Chip sequences as data: the sequence runner](07-door-operations/08-chip-sequences-runner.md) | How do the board chips' own command sequences (panel wake and ESD re-init, the Bluetooth module's power cycle, the DAC's rate-independent power-up) get out of the kernel without putting a sleeping loop inside the door? |
| [I2C controller init, re-time and bus recovery](07-door-operations/09-i2c-init-recover.md) | Which code sets up an I2C controller, fixes its clock divider after a pclk change, and frees a bus a chip is holding, and which part stays with the I2C driver? |
| [Pin function changes with an owner check](07-door-operations/10-pin-function.md) | Which code changes what a pad *is* (GPIO or a peripheral function) while the player runs, and how is a change by the wrong owner caught on a chip with no protection unit? |
| [RAM macro clock gate](07-door-operations/11-ram-gate.md) | When the kernel's memory manager gives a whole SYSRAM macro back (nothing lives in it any more), which code stops its clock, and what stops that code from gating memory still in use? |
| [PWM block start and stop for the backlight](07-door-operations/12-pwm-block.md) | Which code starts and stops the PWM block that dims the backlight, and which part is the kernel's brightness control? |
| [DAC supply and I2S1 set-up per stream](07-door-operations/13-dac-power-and-i2s-init.md) | Which code switches the DAC's supply and sets up the I2S1 transmitter, and which audio-path actions must stay with the kernel's audio driver? |
| [Bluetooth module power and UART1 set-up](07-door-operations/14-bt-power-and-uart1.md) | Which code powers the Bluetooth module and sets up the UART that talks to it, in an order that never feeds the unpowered module through its pins, and what stays with the kernel's Bluetooth link? |
| [Reset prepare: teardown before a planned reboot or a loader request](07-door-operations/15-reset-prepare.md) | What must happen between the kernel's decision to reboot (an update trial, a slot switch, a user restart, a request for the loader's USB mode) and the reset itself, given that a reset request restarts only core A and leaves the clock unit, the GRF, every peripheral and every DMA engine running? |
| [Info, version and probe: discovery at kernel entry](07-door-operations/16-info-version-probe.md) | How does the kernel, at entry, find out which set-up door it got (from the image stage today, possibly from an own loader later), whether it can use it, and which optional operations it offers? |
| [What stays out of the door: hot paths and the panic path](07-door-operations/17-what-stays-out-of-the-door.md) | If every hardware set-up, first and again, sits behind the set-up door, which register writes are *not* set-up and stay kernel or driver operations, and why? |
| [SAR-ADC block start, restart and stop](07-door-operations/18-saradc-block.md) | Which code powers, clocks and resets the SAR-ADC, first at start and again while running when the converter stops answering, and which part stays with the kernel's ADC driver? |

## Choosing what to start

| Page | What it answers |
|---|---|
| [No reset-cause register: the cause is inferred, and "unknown" is accepted](08-boot-choice/01-no-cause-register.md) | How does the start stage learn why the last run ended? |
| [Reading the evidence and classifying the last reset](08-boot-choice/02-classification.md) | Given the evidence at entry, in which class did the last run end, how is a torn or stale record read, and which classes count as unclean? |
| [The boot-loop breaker](08-boot-choice/03-boot-loop-breaker.md) | A running image that crashes at every boot (a damaged or malformed input, a bad store, a defect found after acceptance) is never left by the loader; how does the player get out of the loop, without a clock that survives the reset and without being outrun by a slow loop? |
| [The start stage's attempt counter and slot switch (with a termination proof)](08-boot-choice/04-attempt-counter-and-slot-switch.md) | When the start stage cannot load or verify its main image, or the kernel refuses the hand-over, how does the start stage use the other slot without ever looping, and where does it stop? |
| [Safe-mode entry: when start-up chooses it, and what is skipped](08-boot-choice/05-safe-mode-entry.md) | When does start-up choose safe mode, which inputs does a safe-mode boot skip (persistent ones included), how is it kept from being outrun, and what keeps safe mode's roll-back offer from restoring an image below the version floor unasked? |
| [Keys held at boot: what they choose, and why everything else means nothing](08-boot-choice/06-keys-held-at-boot.md) | Which keys held at boot choose what starts, and what does MUNIX do with keys that are already down when it starts? |
| [A start caused by VBUS: telling a cable from a key, and the charge path](08-boot-choice/07-vbus-boot.md) | A cable boots a switched-off player; how does start-up tell that start from a Power press or a reset, and what does it hand on? |

## Images, slots and recovery

| Page | What it answers |
|---|---|
| [The RKnanoFW container](09-images-slots-recovery/01-container.md) | What is the byte layout of a firmware image (file and slot), which parts does each reader check, and what must MUNIX images keep? |
| [Allowed slot pairs](09-images-slots-recovery/02-allowed-pairs.md) | Which (FW1, FW2) combinations may exist on the player, given that stock reads all its resources from FW1 even when booted from FW2, while MUNIX reads from the slot the marker names? |
| [Slot write order](09-images-slots-recovery/03-slot-write-order.md) | In which order must a firmware slot be written so that a cut, a crash or a reverted write at any instant never leaves a slot that the loader takes for complete while it is not? |
| [Blob repair from the other slot](09-images-slots-recovery/04-blob-repair.md) | When a blob (a font, an app, a module, a resource) fails its CRC at run time, what may MUNIX do? |
| [Slot size: 28 vs 30 MiB](09-images-slots-recovery/05-slot-size.md) | How large is a firmware slot, and how much of it may one image use? |
| [The stock updater installing MUNIX](09-images-slots-recovery/06-stock-updater-installing-munix.md) | An owner copies a MUNIX image named `HIFIYFnn.IMG` or `ECHOMINI.IMG` onto a player running stock; what happens, and what must MUNIX's first boot do? |
| [ap30-recovery: seven guarantees, seven gaps](09-images-slots-recovery/07-ap30-recovery.md) | What does the public install and restore tool (ap30-recovery) guarantee, what does it not, and what must change for the slot rules of this part? |
| [The install tool](09-images-slots-recovery/08-install-tool.md) | What must a computer-side install tool check and write, beyond ap30-recovery's guarantees? |
| [Boot edge cases](09-images-slots-recovery/09-boot-edge-cases.md) | Which situations during boot need a defined behaviour (cuts during boot, bad records, stale markers, both slots bad, a stale header, a reboot that leaves the power hold to a pull) and where is each handled? |
