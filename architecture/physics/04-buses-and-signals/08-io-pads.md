# A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights

> A1.04.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What is a CMOS IO pad electrically, what does the RKNanoD let software set on it, and what costs or damage follow from pad
settings?
**Answer.** A pad has an input buffer with thresholds (Schmitt on this chip), an output driver, a fixed-direction pull resistor that software
can only enable or disable, and ESD diodes to its own IO supply. The RKNanoD has **no drive-strength and no slew-rate control**; pulls are
33-62 kΩ at 3.3 V (67-152 kΩ at 1.8 V); leakage ≤ ±10 µA per pin (a limit). Three laws follow: (1) an input near mid-rail conducts through
both transistors (tens of µA to > 1 mA) and a floating input can oscillate, so **no pull is removed from an input without an external
driver**; (2) a pull opposing a driven output costs V/R ≈ 80 µA (3.3 V / 41 kΩ) for as long as the state lasts; (3) a mux value other than
GPIO turns most pads into drivers, so a wrong iomux write can put **two drivers on one net**. The GPIO interrupt debounce spans two pclk
periods (56 ns at pclk 36 MHz): it filters glitches, not bounce.
**Status:** pad facts [V prelim] (DS V1.8 electrical tables); IO domain voltages [U] (T.01.413-B); constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010408-1 | IO power domains (LFBGA121): PMU (VCC_PMU, ball C4): all of GPIO2 (A0-C1) + XIN/XOUT + RESET; IO0 (VCC_0): GPIO0_A0-B2 (eMMC / SD-NAND bank); IO1 (VCC_1): GPIO0_B3-D1 (card/headphone detect, GPIO0_12, GPIO0_14, LCD bus); IO2 (VCC_2): GPIO1_A0-B3 (I2S1A, GPIO1_4, microSD). (home: [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../../chip/06-grf/06-io-domains.md)) | [V prelim] | RKNanoD DS V1.8 t2-2 |
| F.010408-2 | Each IO domain is 3.3 V (2.97-3.6 V) or 1.8 V (1.62-1.98 V); which class each domain uses on the AP30 is unknown (VCC_2 = 3.3 V is derived from microSD signalling, [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md) § 3.1). | [V prelim] / [U] board | RKNanoD DS V1.8 t3-2 |
| F.010408-3 | Thresholds at 3.3 V: VIL ≤ 0.8 V, VIH ≥ 2.0 V; Schmitt Vt+ 1.36 / 1.6 / 1.86 V, Vt− 0.93 / 1.09 / 1.3 V (min/typ/max). At 1.8 V: VIL ≤ 0.63, VIH ≥ 1.17 V; Vt+ 0.74-1.03, Vt− 0.52-0.73 V. | [V prelim] | RKNanoD DS V1.8 t3-3 |
| F.010408-4 | Outputs at 3.3 V: VOL ≤ 0.4 V, VOH ≥ 2.4 V; the drive current behind these is not stated. | [V prelim] / [V absence] | RKNanoD DS V1.8 t3-3 |
| F.010408-5 | Pulls at 3.3 V: up 33 / 41 / 62 kΩ, down 33 / 42 / 68 kΩ; at 1.8 V: up 67 / 93 / 152 kΩ, down 64 / 92 / 170 kΩ. | [V prelim] | RKNanoD DS V1.8 t3-3 |
| F.010408-6 | The pull direction is fixed per pad (types C/D/E/F); software only enables or disables it: GRF bit 0 = pull on, 1 = off, reset 0 (on). (home: [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../../chip/06-grf/02-pin-mux-and-pulls.md)) | [V prelim] / [V] | RKNanoD DS V1.8 t2-8; RKNanoD TRM V1.0 ch. 4 GRF_GPIOxx_PULL |
| F.010408-7 | No register for drive strength or slew rate. | [V absence] | RKNanoD TRM V1.0 ch. 4 (GRF register list) |
| F.010408-8 | Input and tri-state leakage ≤ ±10 µA per pin (a specification limit, not typical). | [V prelim] | RKNanoD DS V1.8 t3-4 |
| F.010408-9 | After power-on reset: input, pull on ("All of GPIOs are always in input direction in default after power-on-reset"). | [V prelim] / [V] | RKNanoD DS V1.8 § 1.2; RKNanoD TRM V1.0 ch. 19 |
| F.010408-10 | Bonded GPIOs on LFBGA121: GPIO0_A0-D1 (26), GPIO1_A0-B3 (12), GPIO2_A0-C1 (18) = 56; other pads exist on the die without a ball (GPIO0_D2-D7, GPIO1_B4-D7, GPIO2_C2-D7). (home: [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../../chip/06-grf/03-pin-ownership-56-pins.md)) | [V prelim] | RKNanoD DS V1.8 t2-2; munix@8e4d7b4:boards/ap30/board.toml |
| F.010408-11 | GPIO interrupt: per pin level or edge, one polarity at a time (no both-edge mode). Debounce (port A only): "the signals must be active for a minimum of two cycles of the debounce clock (pclk)"; pulses shorter than one pclk period are rejected, between one and two may pass; it acts only on the interrupt path. Two pclk = 56 ns at pclk 36 MHz (PV-36), 80 ns at 25 MHz. Flipping the polarity per edge works. (home: [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md)) | [V] / [M REC:M5 2026-11-29, one unit] | RKNanoD TRM V1.0 § 19.4.1 "Debounce operation"; REC:M5 |
| F.010408-12 | Wake from the low-power mode: GPIO2 only, pulses ≥ 200 µs. | [V] | RKNanoD TRM V1.0 § 5.5.2 |
| F.010408-13 | GRF writes carry a write mask: a store changes only the bits whose mask bits are set. GPIO DR/DDR are read-modify-write registers without a mask. (home: [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../../chip/07-gpio/02-rmw-and-ownership.md)) | [V] | RKNanoD TRM V1.0 ch. 4, ch. 19 |
| F.010408-14 | A CMOS input held near mid-supply turns on both transistors of its input stage: through current tens of µA to over a mA, and oscillation if noise crosses the threshold. Schmitt hysteresis (typ 0.5 V here) stops the oscillation, not the through current. | [S] + [D] from F.010408-3 | TI SCBA004 *Implications of Slow or Floating CMOS Inputs* |
| F.010408-15 | Wheel A/B (GPIO2_0 / GPIO2_9): stock and munix disable the pulls and count cleanly → external pull-ups exist. PLAYON (GPIO2_5): pull disabled by stock, reads clean → an external pull-down exists. | [M REC:M5] + [D] | REC:M5 |
| F.010408-16 | The eMMC D4-D7 pads (GPIO0_A7, B0, B1, B2) route to the unpopulated eMMC BGA footprint (open stubs). (home: [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md)) | [M photo] | board photographs |

The per-pin table (domain, pull, use, electrical note for all 56 bonded pins) lives in [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md).

## 3. Derivation

### 3.1 Floating inputs
*Statement.* An input without a driver and without a pull floats; its through current is bounded only by the input stage (F.010408-14).
*Instances* [D]: unbonded pads (no ball) sit at a rail only through their reset pull: disabling it creates a floating input; the eMMC D4-D7
stubs (a few cm of trace, no load) stay high only through the default pull-up; without it they float and pick up crosstalk from the busy
SD-NAND lines beside them; configuring them as 8-bit eMMC data lines would drive an open bus. An output driven to a rail draws no static
current [S]; an input with an external driver (keys, detects, STAT, encoder, PLAYON) is defined by that driver plus pulls.

### 3.2 Pull-fight current
*Statement.* A pull opposing a driven output draws I = V_CCIO / R_pull: 3.3 V / 41 kΩ = **80 µA typ**; 3.6 V / 33 kΩ = **109 µA worst**; at
1.8 V: 1.8 / 93 kΩ = 19 µA typ [D from F.010408-5]. *Instance while playing with the screen off* [D]: POWERHOLD (down, high), mute GPIO2_1
(up, low), DAC power GPIO2_2 (down, high), amp enable GPIO1_4 (down, high), source select GPIO0_12 (up, low), GPIO2_14 (up, low after a track
start), Bluetooth enable GPIO2_7 (down, high only while the module is on: 0 here), UART1A TX/RX with the module off (up, driven low: 2 × 80 µA), LCD D0-D7/CS/WR/RS (up,
static low bits: up to 11 × 80 µA, ≈ 0.4 mA typical data), backlight GPIO2_4 (down, high during duty d: 80 µA × d), I2S1A (down, toggling
≈ 50 %: 3 × 40 µA, 4 with MCLK). **Sum ≈ 0.8-1.7 mA at the IO rails, ≈ 1.2 mA with typical LCD data** (six fixed pins 0.48 mA + UART 0.16 + I2S 0.12-0.16 +
LCD 0-0.88, typically 0.4), i.e. 0.7-1.5 % (≈ 1 % typical) of a 115 mA playback current through LDOs; a larger
share in a low-power playback mode. At 1.8 V domains each figure × 0.24 (T.01.413-B decides).

### 3.3 Leakage budget
Worst case ±10 µA × 56 bonded pins = 0.56 mA (the limit, F.010408-8); typical pad leakage is nA-scale at room temperature, ≈ ×2 per 10 °C [S].
It matters only for off and standby budgets; software cannot measure it per pin.

### 3.4 Mux values create drivers
Every mux value other than GPIO enables the pad's output for that function on most pads; a wrong iomux write (bug, stray write, bit flip) can
create two drivers on one net [V RKNanoD TRM V1.0 ch. 4 GRF_GPIOxx_IOMUX + D]. The GRF mask limits a correct driver's write to its own bits,
but any code with GRF access can reconfigure power and audio pins. The hazard list (GPIO2_3 STAT vs CLK_OBS/PWM1/EBC_GDPWR1; GPIO2_5 PLAYON;
GPIO2_6 POWERHOLD → power drops on battery; GPIO2_2 DAC power; GPIO2_1 mute; GPIO2_12/13 as push-pull UART0A/JTAG1 onto a 1.8 V bus;
GPIO0_14 USB switch; GPIO0_12 source select; GPIO1_4 amp enable; the storage bus) lives in [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md), the board reading in [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md).

### 3.5 Reading levels
A level read through the APB is sampled when the load executes; a level changing within a few bus cycles may read either way: harmless for
slow signals [D]. A 1.8 V source into a 3.3 V-domain input (VIH 2.0 V) is below the guaranteed high; with typical Vt+ = 1.6 V it often works,
not across parts and temperature (applied to the DAC bus in [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md) § 3.2). An input with only the internal 41 kΩ and a few pF recovers
with τ = 41 kΩ × 10 pF = 0.4 µs: irrelevant for keys and detects, relevant for I2C [D].

### 3.6 No slew control: consequences
Edges are as fast as the pad makes them; the only levers on emission and ground bounce are the repetition rate (bus timing, clock gating) and
which lines toggle at all ([A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](10-dynamic-io-power.md), [A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../05-esd-latchup-emc/03-emc-and-coexistence.md)) [D from F.010408-7].

### 3.7 Glitch-free output enable
The GPIO block has separate DR (data) and DDR (direction) registers. Writing DDR = output before DR drives the old DR value for the time
between the two stores (≥ 2 pclk = 56 ns at PV-36, longer if preempted): a glitch to the wrong level. Writing DR first, then DDR, never shows a
wrong level [D from RKNanoD TRM V1.0 ch. 19].

### 3.8 The hardware debounce filters glitches, not bounce
The debounce window is two pclk periods (F.010408-11): 56 ns at pclk 36 MHz, 80 ns at 25 MHz, 20 ns at 100 MHz. Contact bounce lasts 0.1-10 ms
([A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md)): 10³-10⁵ times longer at every pclk the chip can run. So the hardware debounce removes ns glitches (and some ESD residue) on the
interrupt path only; debouncing contacts is software [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010408-1 | The pull of an unbonded pad, of an eMMC D4-D7 stub, or of any input without an external driver is never disabled; the board description lists per pin "pull required / allowed off / must stay on". The table: [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md), C4.02.06 Pin table. | § 3.1 | RAM 0 · code 0 · cycles 0 · battery 0 (a pull on an undriven input draws nothing) | through current up to > 1 mA per pin, oscillation, crosstalk into storage lines | SETTLED (forced by F.010408-14, F.010408-16) |
| R.010408-2 | A pull opposing a driven output costs 80 µA typ (109 µA worst) for as long as the state lasts. Which pins get their pull turned off (UART1A while the module is off, the LCD bus once the VOP owns it, I2S1A while active, GPIO2_14) is the lever's choice: C4.02.03 MCLK and I2S pins. | § 3.2 | RAM 0 · code ≈ 20 B (GRF writes at mode changes) · cycles: a few masked GRF stores per mode change · battery: saves up to ≈ 0.7 mA | up to ≈ 0.7 mA wasted | SETTLED (forced by F.010408-5) |
| R.010408-3 | A safety pin's level across a reset is held only by its reset pull (inputs, pull on, F.010408-9): safety pins (POWERHOLD, mute, DAC power, amp enable, source select, USB switch, Bluetooth enable) keep their reset pull until the reset-state behaviour of each is known. The safe states: [A3.00.06 Resets and safe states](../../board/00-board/06-resets-and-safe-states.md). | § 3.2; F.010408-9 | RAM 0 · code 0 · cycles 0 · battery ≈ 0.4-0.5 mA (the pull fights while driven) | an unknown pin level across a reset | WORKING |
| R.010408-4 | Any code with GRF access can create two drivers on a net: iomux and pull writes for power and audio pins belong to one board module, at boot and in explicit mode switches; no other component names those GRF fields. The owner: C1.01.04 Pins: functions, pulls and routes (GRF); the hazards: [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md). | § 3.4 | RAM 0 · code 0 (a placement rule; a builder check [U]) · cycles 0 · battery 0 | two drivers on a net; power cut; unmuted bursts | SETTLED (forced by F.010408-13 + § 3.4) |
| R.010408-5 | CLK_OBS, PWM1 or EBC_GDPWR1 on GPIO2_3 drive against the charger's STAT output; a non-GPIO function on GPIO2_5/2_6 breaks PLAYON/POWERHOLD: never selected in a product image. The list: [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md). | § 3.4 | RAM 0 · code 0 · cycles 0 · battery 0 | driver fight with the charger; cannot power off; power drop | SETTLED (forced by F.010408-1 + § 3.4) |
| R.010408-6 | Drive an output by writing DR first, then DDR = output; compute DR for safety pins from the safe state. The driver: [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../../chip/07-gpio/02-rmw-and-ownership.md). | § 3.7 | RAM 0 · code 0 · cycles 0 (same two stores, ordered) · battery 0 | a glitch on a safety pin (pop, power blip) | SETTLED (forced by F.010408-13) |
| R.010408-7 | The GPIO debounce (2 pclk) does not debounce contacts and edge interrupts have one polarity: edge interrupts with per-edge polarity flipping serve only wake-up and burst start; bouncing signals are decoded by sampling ([A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md)). The decoders: C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist, C8.05.02 Wheel sampling: rate from the sampling theorem, only while moving, and which timer does it. | F.010408-11; § 3.8 | RAM 0 · code 0 · cycles 0 (beyond the sampler of [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md)) · battery 0 | missed or doubled edges | SETTLED (forced by F.010408-11) |
| R.010408-8 | A pin set to a direction or level the board does not allow can cause contention or back-powering: the pin driver refuses any direction or level not allowed by the board description for that pin. The driver: C1.01.05 GPIO: levels, directions and pin interrupts. | § 3.4 | RAM ≈ 56 × 1 B (allowed-state table) [D] · code ≈ 60 B [D] · cycles ≈ 5 per pin call · battery 0 | software self-harm (contention, back-powering) | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010408-1 | A pin changed from input to output while an external driver drives it the other way (e.g. GPIO2_3 while charging) | contention until corrected; forbidden for STAT; for others read the input first | T.03.005-W |
| E.010408-2 | An output whose net is also driven by another chip after a mode change (GPIO0_12/0_14 vs the ALC5686 side) | none known: the ALC5686 has no control link to these lines | — |
| E.010408-3 | A pin left as an output into an unpowered chip | back-powering ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md)) | T.03.158-W |
| E.010408-4 | A GRF write while the other core writes the same register | safe for different bits (mask); GPIO DR/DDR need one owner | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010408-1 | UART1A driven low with the pull off while the module is off | battery 160 µA [D] | RAM 0 · code 0 · cycles 0 · battery: the gain | C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off | WORKING |
| O.010408-2 | LCD bus pulls off once the VOP owns the pins | battery up to 0.4 mA [D] | RAM 0 · code ≈ 10 B · cycles: 1-2 GRF stores per display start · battery: the gain | C4.02.03 MCLK and I2S pins | WORKING |
| O.010408-3 | I2S1A pulls off while active; GPIO outputs low when stopped | battery ≈ 120-160 µA [D] | RAM 0 · code ≈ 10 B · cycles: GRF stores per stream start/stop · battery: the gain | C4.02.03 MCLK and I2S pins | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010408-1 | pin configuration (mux, pull, DR, DDR) of power and audio pins | software bug, stray write, ESD flip, glitch | periodic compare against the expected table (≈ 20 APB reads: ≈ 1.1 µs at pclk 36 MHz, 1.6 µs at 25 MHz; e.g. every second) | repair on mismatch, count it | R.010408-4; scrubbing (C10.05.03 Configuration scrubbing) |
| C.010408-2 | two chips' output stages | contention from a wrong mux value (mA-scale, heat in two dies) | none direct (symptoms: wrong charge display, power behaviour) | rewrite the mux | R.010408-5 |

## 8. Protection and security

Without an MPU, any native code on core A (and core B, which reaches the APB through the bridge) can mute or unmute, cut power, swap the USB
switch or create contention (§ 3.4). Containment: apps cannot run unchecked native code (C11.03.11 Apps: native, VM, confined — the root list by class); GRF/GPIO2 writes only by the kernel's
board module (R.010408-4); scrubbing is detection and repair, not prevention. Residual: a kernel bug or a hostile kernel image (a physical
attacker, C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix). Persistence: a pin state lasts until reset; contention damage (C.010408-2) can be lasting (C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| IO domain voltages | T.01.413-B: DC voltage on the decoupling capacitors next to balls C4, D7, G4/H4, E9/F9 (bench, device test) | 3.3 V on all four (or VCC_PMU 1.8 V) | any 1.8 V domain: × 0.30 on its power figures, × 0.24 on pull figures; the I2C level analysis changes | [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md), [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md), [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](10-dynamic-io-power.md) |
| External pull-up on GPIO2_3 (STAT) | T.03.005-W: cable out, internal pull off, read 10 s | reads 1 steadily | reads 0 or toggles: keep the internal pull on | R.010408-1 table |
| EMMC_PWREN / EMMC_RSTN wiring | T.01.418-C: continuity from balls H10, H11 (unpowered board) | not connected | connected to the SD NAND's supply switch: a power-cycle path exists | storage power cycling (C6.01.05 Recovery from an uncertain card state) |

## 10. Cross-links

- **Up:** [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../01-cmos-and-logic/01-switching-energy.md) — short-circuit current in a CMOS stage, the physics of law (1); [A1.01.07 Metastability and synchronisers: asynchronous inputs, MTBF, why a 2-pclk GPIO debounce is useless](../01-cmos-and-logic/07-metastability-and-synchronisers.md) — asynchronous inputs and why a level
  read may go either way.
- **Down:** [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) — the per-pin instance (domain, pull, use); [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../../chip/06-grf/02-pin-mux-and-pulls.md) — GRF pin mux and pull registers; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md) — mux values
  that are hazards on this board; [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../../chip/07-gpio/02-rmw-and-ownership.md) — DR/DDR read-modify-write and ownership; [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md) — GPIO interrupts, pclk debounce and
  wake; C10.05.03 Configuration scrubbing — periodic compare and repair of configuration.
- **Sideways:** [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md) — what a driven pin does to an unpowered chip; [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](10-dynamic-io-power.md) — the dynamic energy of toggling pads;
  [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md) — contact bounce, which the 2-pclk debounce cannot remove.

## 11. Sources

- RKNanoD DS V1.8 § 1.2, t2-2, t2-8, t3-2, t3-3, t3-4 (preliminary); RKNanoD TRM V1.0 ch. 4 (GRF), ch. 19 (§ 19.4.1 debounce), § 5.5.2.
- TI SCBA004, *Implications of Slow or Floating CMOS Inputs* ([S]).
- Device record REC:M5 (munix@8e4d7b4: tests/results/); munix@8e4d7b4: boards/ap30/board.toml.
