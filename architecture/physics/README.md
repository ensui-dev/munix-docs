# Physics and mathematics

The laws and limits behind the AP30's hardware, each with its conditions and worked out with this board's numbers. The pages are
working drafts: a figure marked as derived or unknown has not been measured.

## Chips and logic

| Page | What it answers |
|---|---|
| [Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](01-cmos-and-logic/01-switching-energy.md) | Where does the energy of a CMOS chip go when it switches, how large is one core cycle on the RKNanoD, and what does that force on software? |
| [Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](01-cmos-and-logic/02-leakage-and-temperature.md) | How much does the RKNanoD leak, how does that change with temperature, and when does leakage (rather than switching) decide a power decision? |
| [Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](01-cmos-and-logic/03-fixed-vdd-no-dvfs.md) | With the core voltage fixed by the board, what clock minimises energy, and when does "race to idle" pay? |
| [Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](01-cmos-and-logic/04-clock-gating.md) | What does gating a clock do to a block, what does it save, and what are its hazards on the RKNanoD? |
| [Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](01-cmos-and-logic/05-power-gating-and-retention.md) | What does switching a power domain off do physically, what does it cost, when does it pay, and what happens to SRAM contents under clock gating vs power gating? |
| [Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md) | What limits the clock of synchronous logic, why does an SRAM read need an extra cycle above a frequency while a write does not, and how much margin does "about 150 MHz" leave? |
| [Metastability and synchronisers: asynchronous inputs, MTBF, why a 2-pclk GPIO debounce is useless](01-cmos-and-logic/07-metastability-and-synchronisers.md) | How do signals that are not synchronous to a clock (keys, the Power key, detect pins, the wheel, the other core) enter synchronous logic safely, what can go wrong, and what does the GPIO block's "debounce" do? |
| [PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](01-cmos-and-logic/08-pvt-corners.md) | How do process, voltage and temperature move the limits of this chip and board, what does a passing test on one unit prove, and which rules therefore need margins? |

## Memory

| Page | What it answers |
|---|---|
| [SRAM cell and array](02-memory-physics/01-sram-cell-and-array.md) | What physically stores a bit in the RKNanoD's 1 MiB of RAM, and what does that force on software? |
| [The SRAM response-cycle model](02-memory-physics/02-response-cycle-model.md) | What does the TRM's "one more response cycle" above ~150 MHz cost, and why? |
| [Single-port arbitration: what two masters on one RAM cost](02-memory-physics/03-single-port-arbitration.md) | Each RAM has one port (one transfer per cycle). What does it cost when two masters (a core's ICode and DCode, the other core over the bridge, DMAC1, DMAC2) want the same RAM? |
| [SRAM soft errors](02-memory-physics/04-sram-soft-errors.md) | How often does a particle flip a bit in the RKNanoD's 1 MiB of SRAM, what happens when it does, and what does that force? |
| [SRAM power-up state and data remanence](02-memory-physics/05-sram-power-up-state-and-remanence.md) | What does an SRAM cell contain when power arrives, how long does it keep data when power goes, and what may the kernel do with either? |
| [NAND cells: charge storage, program and erase](02-memory-physics/06-nand-cells.md) | Why is flash slow to write, written out of place, and tearable, while reads are cheap? |
| [NAND wear, retention and read disturb](02-memory-physics/07-nand-wear-retention-disturb.md) | How do program/erase wear, charge leakage and reads themselves degrade NAND, and how long do the AP30's flash and cards last under normal use, under a bug, and under a hostile writer? |
| [NAND pages, erase blocks, erase groups and allocation units](02-memory-physics/08-nand-pages-blocks.md) | What are the units of NAND (page, block) and of the SD card abstraction above it (512-byte sector, erase group, allocation unit), what are they on the AP30's internal chip and on cards, and why do they decide where copies may live? |
| [Flash translation layers: mapping, merges, write amplification](02-memory-physics/09-ftl-theory.md) | What does the controller inside an SD card or SD NAND do between our 512-byte sectors and its pages and blocks, what does that cost, and what does it hide from the kernel? |
| [Torn-write physics: what a power cut or reset does to a write in flight](02-memory-physics/10-torn-write-physics.md) | When power goes (or the card is reset) while a write is in flight, what can the flash contain afterwards, and how big is the damage? |

## Clocks

| Page | What it answers |
|---|---|
| [Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](03-clocks-and-oscillators/01-crystal-oscillators.md) | How does a crystal oscillator start and stay stable, what sets its start-up time and drive level, and what do the five crystals on the AP30 force on the kernel? |
| [PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](03-clocks-and-oscillators/02-plls.md) | How does a PLL synthesise a clock, what sets its lock time and its power, and what do the RKNanoD's two PLLs (the system APLL and the ACODEC audio PLL) force on the kernel? |
| [Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](03-clocks-and-oscillators/03-clock-trees-and-dividers.md) | How is a chip's clock distributed from one PLL to every block, what happens to each block when a divider or mux changes, and how must switching be done so no block sees a broken clock? |
| [Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](03-clocks-and-oscillators/04-jitter-and-phase-noise.md) | What is clock jitter, how much does it cost in audio SNR, which clock on the AP30 actually decides the conversion instants, and can a kernel make it better or worse? |
| [RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) | What do oscillators without a crystal (RC oscillators, CMOS ring oscillators) guarantee, and what can the kernel use them for on the AP30? |

## Buses and signals

| Page | What it answers |
|---|---|
| [AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](04-buses-and-signals/01-ahb-lite.md) | What does the AMBA 3 AHB-Lite protocol guarantee and refuse, and what follows for a kernel on a chip whose every RAM, DMA engine and AHB peripheral hangs off AHB-Lite matrices joined by one bridge between two clock domains? |
| [APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](04-buses-and-signals/02-apb.md) | What does one access to an APB register cost, what can APB not express, and what does that force on drivers? |
| [Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](04-buses-and-signals/03-signal-integrity.md) | When does a board wire stop being a simple node, and which of this board's buses are limited by timing margins, pull-ups or switching noise rather than by software? |
| [Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-buses-and-signals/04-open-drain-and-i2c.md) | What does an open-drain bus physically allow and forbid, how fast can this board's two I2C buses go, and how does a kernel get a stuck bus back? |
| [UART electrical: oversampling tolerance, idle level, and framing by silence](04-buses-and-signals/05-uart-electrical.md) | What does an asynchronous serial line tolerate in clock error, what does its idle level do to the chip at the other end, and which rates can this SoC generate? |
| [USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](04-buses-and-signals/06-usb-hs-fs-signalling.md) | What does the USB 2.0 electrical layer tell a device kernel about presence, speed and timing, and what does an analog switch in the D+/D− path change? |
| [The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](04-buses-and-signals/07-i8080-parallel-bus.md) | What is one i8080 write cycle physically, how long does it take on this SoC, and what does that force on clock changes, interrupt latency and energy? |
| [IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](04-buses-and-signals/08-io-pads.md) | What is a CMOS IO pad electrically, what does the RKNanoD let software set on it, and what costs or damage follow from pad settings? |
| [Back-powering: current through ESD diodes into an unpowered chip](04-buses-and-signals/09-back-powering.md) | What happens when a pin drives a level above the supply of the chip it connects to, in particular when that chip is unpowered, and which boundaries on this board are exposed? |
| [Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](04-buses-and-signals/10-dynamic-io-power.md) | What does a toggling board wire cost, which toggling wires can the kernel stop, and how much battery does that buy? |

## Static discharge and interference

| Page | What it answers |
|---|---|
| [ESD in a running system: what a discharge does, and which outcomes software must survive](05-esd-latchup-emc/01-esd.md) | What is an electrostatic discharge physically, what does it do to a running system (not just to a chip on a bench), and what can software do about it? |
| [Latch-up: mechanism, triggers, and recovery only by power-off](05-esd-latchup-emc/02-latch-up.md) | What is latch-up, what triggers it on a board like the AP30, and what can software do once a chip has latched? |
| [EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](05-esd-latchup-emc/03-emc-and-coexistence.md) | Which periodic signals on the board emit into the 2.4 GHz band the Bluetooth radio uses a few centimetres away, which couple into the audio band, and which of them can software switch off? |

## Analogue and audio

| Page | What it answers |
|---|---|
| [Sampling and quantisation: SNR = 6.02 N + 1.76, noise shaping, dither](06-analog-and-audio-physics/01-sampling-and-quantisation.md) | How much precision does a digital audio word carry, when does cutting it add audible error, and when is dither needed? |
| [Delta-sigma DACs: architecture, the real noise floor, idle noise, and the automatic behaviours](06-analog-and-audio-physics/02-delta-sigma-dacs.md) | How does a delta-sigma audio DAC turn a 24/32-bit word into an analog voltage, what limits its resolution, and which of its automatic behaviours must a kernel set deliberately? |
| [Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](06-analog-and-audio-physics/03-steps-clicks-pops.md) | What makes a click, how loud is a given step at the ear, and what does a transition need so it is inaudible? |
| [Headphone amplifiers and Class H: the DAC's rails, the VP condition, and the op-amp stage after it](06-analog-and-audio-physics/04-headphone-amplifiers-class-h.md) | How does a Class H output stage save power, what supply conditions does it need, and what does the amplifier after the DAC cost and protect (or not)? |
| [SPL and hearing: volts to dB SPL, the daily dose, and why volume is a safety quantity](06-analog-and-audio-physics/05-spl-and-hearing.md) | How loud can the AP30 make a headphone, how fast does that exhaust a safe daily dose, and what does that force on the volume path? |
| [Analog switches and mute: switch transients, mute FETs, charge injection, break-before-make](06-analog-and-audio-physics/06-analog-switches-and-mute.md) | What does an analog switch do to the signal when it changes state, and what must a kernel do around the two switches on the AP30's signal paths (U7, the audio source selector with a mute input; U8, the USB data switch)? |
| [SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](06-analog-and-audio-physics/07-sar-adcs.md) | What does a successive-approximation ADC measure, how fast must its source settle, and what happens when the reference is not what the formula assumes? |

## Keys, screen and perception

| Page | What it answers |
|---|---|
| [Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](07-electromechanics-and-perception/01-contact-bounce.md) | What does a mechanical contact do electrically when it closes or opens, and which filters turn it into exactly one event per press, with what delay? |
| [Quadrature encoders: Gray code, bounce, the lemmas of a sampled decoder, and the sampling theorem](07-electromechanics-and-perception/02-quadrature-encoders.md) | How does a mechanical incremental encoder encode motion, when does a sampled decoder count exactly, and what does that force on sampling rate, interrupts and the volume path? |
| [Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](07-electromechanics-and-perception/03-resistor-ladder-keypads.md) | How does a resistor-ladder keypad behave as a circuit in time, what decides its decoding thresholds, and how fast and how reliably can a key be named? |
| [LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](07-electromechanics-and-perception/04-lcd-physics.md) | What does a command-mode IPS panel do physically between our writes, and when does an update tear if the scan position is invisible? |
| [LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](07-electromechanics-and-perception/05-led-backlight-and-flicker.md) | How does a PWM-dimmed LED backlight produce perceived brightness, what limits its frequency and duty, and what does it cost in energy, flicker and audio noise? |
| [Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](07-electromechanics-and-perception/06-perception.md) | What does the human side of the interface require — how bright is "twice as bright", how fast must a key press show and a wheel turn be heard — and how much of that time is physics software cannot remove? |

## Battery and heat

| Page | What it answers |
|---|---|
| [Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](08-energy-storage-and-heat/01-li-ion-cells.md) | What does a lithium-ion cell's voltage say about its charge, how much does it sag under load, and how do temperature and age change both? |
| [Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](08-energy-storage-and-heat/02-capacity-math.md) | How much charge and energy can the player use, what is one milliamp worth in minutes, how long does a switched-off player keep its charge, and what can the player measure of its own consumption? |
| [Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](08-energy-storage-and-heat/03-charging.md) | How does a linear Li-ion charger charge the cell, what limits its current, what does the charge state look like from the SoC, and what can software control? |
| [Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](08-energy-storage-and-heat/04-regulators.md) | How do the board's regulators turn the cell into rails, what limits the lowest usable battery voltage, how long does a rail live after its supply goes, and what happens to the SoC as the supply sags? |
| [Heat: sources, thermal resistance, case temperature, no sensor](08-energy-storage-and-heat/05-heat.md) | Where does heat come from in the AP30, how far does it raise temperatures, what limits apply, and what can software know or do about it? |

## Mathematics

| Page | What it answers |
|---|---|
| [Fixed-point arithmetic](09-mathematics/01-fixed-point.md) | How must numbers be represented and rounded on a Cortex-M3 with no FPU so that decoding and DSP are exact where the format is exact, below the DAC's noise where it is lossy, and defined on hostile input? |
| [Digital filters: IIR and FIR in fixed point](09-mathematics/02-filters.md) | Which filter structures, coefficient precisions and error controls keep recursive (IIR) and non-recursive (FIR) filters stable, overflow-free and below the DAC's noise on this integer core, and what do they cost? |
| [Transforms: MDCT, FFT and polyphase synthesis in fixed point](09-mathematics/03-transforms.md) | What do the audio codecs' transforms cost on a Cortex-M3 without FPU or SIMD, and how precise must a fixed-point implementation be? |
| [Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](09-mathematics/04-error-detection-codes.md) | What exactly does a CRC detect, how strong are the CRCs in this system, what check value do on-flash records need, and what can a CRC never do? |
| [Cryptographic primitives: hashes, MACs, signatures and constant time on a cacheless core](09-mathematics/05-cryptographic-primitives.md) | What do hashes, MACs and signatures cost on this core, what security do they give, and which code may handle secrets? |
| [Entropy: min-entropy, physical sources on the RKNanoD, conditioning and health tests](09-mathematics/06-entropy.md) | With no TRNG on the chip, where can randomness for a key come from, how much of it is there, and how is it turned into a key that is safe to use? |
| [Concurrency theory: what two cores without a global monitor can and cannot build](09-mathematics/07-concurrency-theory.md) | What can two Cortex-M3 cores with no global exclusive monitor, no cache and five single-ported RAMs build together, and what can they provably not build? |
| [Real-time scheduling theory](09-mathematics/08-real-time-scheduling.md) | What must hold for every deadline on this player to be met (the DMA's microseconds, core B's decode, core A's feed and interface), and which laws prove it? |
| [Crash consistency: persistence models and atomicity by copies and logs](09-mathematics/09-crash-consistency.md) | When power can vanish at any instant and the flash controller may keep, lose or reorder recent writes, how must a persistent structure be built so that reading it after a cut never yields an invented state, and never one older than what was surely durable? |
| [Worst-case execution time on a cacheless in-order core](09-mathematics/10-wcet.md) | Can the builder compute a sound upper bound on the execution time of a piece of code on this chip, and what must the code look like so that it can? |
