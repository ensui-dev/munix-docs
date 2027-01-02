# A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive

> A1.05.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What is an electrostatic discharge physically, what does it do to a running system (not just to a chip on a bench), and what can
software do about it?
**Answer.** IEC 61000-4-2 models a human discharge as 150 pF through 330 Ω, rising in < 1 ns to ≈ 3.75 A per kV (30 A at 8 kV contact). TVS diodes
clamp the line, but the fast current through ground and the coupled field disturb everything nearby for ns to µs. Outcomes, from frequent to rare:
spurious input edges; corrupted bus transactions (SD detects them by CRC; I2C, the panel bus and the UART do not); stuck slave state machines;
**silently flipped registers in external chips** (DAC volume and power, panel orientation and sleep, RTC); glitches on reset or power-control nets;
SoC-internal upsets; latch-up; damage. Software cannot prevent a discharge; it can only re-establish external chip state at natural points, bound
every wait, decide inputs from samples so a single glitch never acts, and detect gross abnormal drain.
**Status:** law [S]; board protection partly identified ([M photo], part numbers [U]); constraints WORKING.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010501-1 | IEC 61000-4-2 human-body model: 150 pF through 330 Ω; test levels contact 2/4/6/8 kV, air 2/4/8/15 kV; first current peak rises in < 1 ns to ≈ 3.75 A per kV (30 A at 8 kV contact). Consumer devices are typically tested to ± 8 kV contact / ± 15 kV air at accessible points (level 4). | [S] (standard not held; levels as commonly quoted) | IEC 61000-4-2 |
| F.010501-2 | Chip-level ratings (HBM, CDM) protect only handling, not the system; the CS43198 states only "qualified to current JEDEC ESD standards". | [S] / [V] | JEDEC JS-001 / JS-002 (handling models); CS43198 DS1156F2 § 1.4 |
| F.010501-3 | Touchable contacts and protection seen: USB-C J2 (VBUS, D±, CC, shell): `88` TVS-class diodes D13-D15, U10 `mBJ3H` SOT-23-6, U22 (ESD array or CC part); 3.5 mm J3: D11, D12; 4.4 mm J4: D19-D21 + 0402 networks on two legs; microSD J5: none identified; wheel (metal knob): frame lugs to pads, gold edge strips with via stitching; tact switches SW2-9: D18 on one ladder node; battery J6: protection strip on the cell; antenna: coax pigtail to an FPC on the back cover; housing: aluminium (some colours) or plastic. (home: [A3.00.11 ESD, connectors and EMC](../../board/00-board/11-esd-connectors-emc.md)) | [M photo] / [U] (part numbers, clamping voltages) | board photographs |
| F.010501-4 | ≈ 22 SOD-523 two-pin `88` devices at nearly every external contact plus a column of ≈ 8 by the DAC's outputs: TVS diodes by context, part unknown. | [M photo] / [U] | board photographs |
| F.010501-5 | The panel has no RD line, so its registers cannot be read back. (home: [A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md)) | [M board wiring] / [V] | RKNanoD TRM V1.0 ch. 15; [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](../07-electromechanics-and-perception/04-lcd-physics.md) § 3.5 |
| F.010501-6 | Effects of ESD: hard (oxide rupture, latch-up) or soft (flip-flop or register upsets, GPIO latch flips, spurious edges, stuck I2C state machines, SD CRC errors, panel reset, PLL unlock). | [S] | EMC and reliability literature |

## 3. Derivation

### 3.1 From clamp to system disturbance
A TVS limits the voltage at its pin to its clamping voltage; the discharge current (tens of A for ns) still flows through the ground plane and returns,
and its fields couple into adjacent traces. Every net within reach sees a transient of ns to µs [S + D]. Software therefore faces *logic-level*
consequences on nets that never touched the discharge.

### 3.2 The outcome table

| Outcome | Where on this board | Detectability | Recovery |
|---|---|---|---|
| Spurious edge or glitch on an input | keys, wheel, detects, PLAYON | none (looks like a press) | sampling rules reject single glitches ([A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md)) |
| Corrupted bus transaction | I2C (no CRC), panel (no check), SD (CRC), UART to the Bluetooth module (no check) | SD yes; others no | SD retry; I2C read-back; panel refresh |
| Slave state machine stuck | an I2C slave holding SDA low; an SD card in an odd state | yes (bus stuck / no answer) | 9-clock recovery; card re-init |
| Register flipped in an external chip | DAC (volume, power), panel (orientation, sleep, gamma), RTC (time, CLKOUT) | DAC and RTC by read-back; panel not readable | rewrite / re-assert |
| Glitch on a reset or power-control net | NPOR, POWERHOLD, GPIO2_2 (DAC supply), GPIO1_4 (amplifier) | reset: visible as a reboot; others as a sudden state change | boot path; the DAC configuration check at the next level change, unmute or silence |
| SoC internal upset (register or SRAM bit) | anywhere | sometimes (fault, watchdog) | C10.03.02 Soft errors in SRAM |
| Latch-up | a chip whose pin was driven beyond its rails | current draw, heat, dead function | power cycle of that chip only ([A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](02-latch-up.md)) |
| Damage | a contact whose TVS fails | permanent | none |

### 3.3 The class that matters for software
*Claim.* The class that decides the design is "a register in an external chip changed silently". *Reason* [D]: two such chips sit on the audio path
(the DAC directly; the amplifier and switch through their control pins), one owns the screen, one the time. Writing each chip once at boot and trusting
it for ever lets such changes accumulate without bound; checking or re-asserting state at natural points bounds their lifetime to the interval between
those points. For the DAC the natural points are level changes, the moment before every unmute and silence (reading it during music would put I2C
traffic next to the analogue path for no bound on the upset's effect that the next level change does not already give, C-16); for the panel every
wake and, with the screen on, a slow periodic refresh (writing the panel does not touch audio). *Breaks if:* a chip offers a fault signal or a CRC (none
of these do).

### 3.4 Single-sample decisions are ESD-fragile
A discharge produces one glitch per event on an input; any decision taken from one sample or one edge acts on it. Two agreeing samples separated in time
reject it, because the disturbance lasts ns to µs and samples are ms apart [D] ([A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md) § 3.7).

### 3.5 Abnormal drain as a latch-up detector
A latched chip draws current the model does not predict; a cell-voltage slope beyond the model at a known load is the only sign [D]. The battery reading
resolves consumption only to ≈ 60 mA over an hour (absolute) or 20-30 mA (relative, [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](../08-energy-storage-and-heat/02-capacity-math.md) § 3.7), so this catches gross latch-up only.

### 3.6 USB connector specifics
Seen through the USB stack: a bit error (CRC, PID: the host retries), a false SE0 > 2.5 µs (a spurious bus reset: accept it at any moment), or a VBUS
glitch (debounce VBUS-lost) ([A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../04-buses-and-signals/06-usb-hs-fs-signalling.md) § 3.8).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010501-1 | External chips offer no fault signal and the panel cannot be read, so a silently flipped register lives until software rewrites or checks it: every external chip's safety- or user-visible state must be re-established at natural points — the DAC's at level changes, before unmute and in silence (never periodically during music, C-16), the RTC's on every read, the panel's on every wake and periodically with the screen on. The scrubbing: C10.05.03 Configuration scrubbing. | § 3.3 | RAM ≈ 16 B of shadows per chip · code ≈ 200 B [D] · cycles: ≈ 0.15 ms of I2C per DAC register checked, a few panel bytes per refresh · battery ≈ 0 | a flipped volume or power register lives for ever (hearing, silence) | WORKING (C-16) |
| R.010501-2 | One glitch per discharge on an input: only ≥ 2 agreeing samples separated in time reject it; no single-edge action. The input rules: C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key, C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist, C8.05.01 Wheel decoding: a Gray-table ×4 decoder on sampled levels, never a wrong-direction count. | § 3.4 | RAM 0 · code 0 beyond [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md)'s filter · cycles 0 · battery 0 | phantom key presses, screen toggles, false insert or remove | WORKING |
| R.010501-3 | A chip confused or latched by a discharge may stop answering; only a power cycle with all its inputs low (where its supply is switchable) can restore it ([A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](02-latch-up.md)). Which chips and in which order: C10.05.02 Faults of the other chips, each on its own. | [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](02-latch-up.md) | RAM 0 · code ≈ 60 B · cycles: the chip's POR time · battery 0 | a latched or confused chip stays dead | WORKING |
| R.010501-4 | A slave can hang a bus indefinitely (no hardware timeout on the I2C, [A2.15.01 I2C controllers (I2C0-2)](../../chip/15-i2c/01-block.md)): every wait must be bounded (and sleeping if long). The bounds: C6.01.04 Every storage wait is bounded, and waits sleep, C10.05.04 A stuck I2C bus; I2C recovery behind the door: [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](../../startup/07-door-operations/09-i2c-init-recover.md). | § 3.2 row 3 | RAM 0 · code ≈ 20 B per wait · cycles one timer check per poll · battery 0 | a hang on a stuck slave | WORKING |
| R.010501-5 | ESD-class events are invisible unless counted: every self-detected correction (DAC read-back mismatch, I2C recovery, panel refresh that found a reset, GRF mismatch, SD retry) should increment a counter, or their field rate stays unknown. The record: C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM. | § 3.2 | RAM ≈ 20 B (counters) · code ≈ 40 B · cycles < 10 per event · battery 0 | the field rate of these events stays unknown | WORKING |
| R.010501-6 | A latched chip heats until the supply goes; with no current sensor, only an abnormal cell slope at a known load reveals it (gross cases only). The reaction: C10.01.01 Brown-out. | § 3.5 | RAM 8 B · code ≈ 60 B [D] · cycles one comparison per battery reading · battery 0 | a latched chip heats until the cell is empty | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010501-1 | ESD during a flash write | the write may fail (CRC / timeout) or the card reset: handled as any write failure (C6.01.02 The torn-write model and the damage radius) | — |
| E.010501-2 | ESD on USB while USB DAC mode runs | the ALC5686 may reset and re-enumerate; the RKNanoD does not own the bus then | — |
| E.010501-3 | ESD on the aluminium shell with the wheel touched | a PLAYON glitch → at most a spurious screen toggle (short-press rules) | — |
| E.010501-4 | Charger plugged during a discharge | the TVS on VBUS clamps; the charger's input limit protects the rest [U] | — |
| E.010501-5 | Discharge into the microSD slot (no protection identified) | card CRC errors or reset; card re-init | — |
| E.A10501-6 | A DAC register flips during long playback with no level change | lives until the next level change, pause or silence; the amplifier's and the DAC's own limits bound the harm meanwhile | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010501-1 | DAC read-back of volume, power-down, OUT_FS and HV_EN at every level change, before every unmute and in silence (C-16) | a flipped DAC register lives at most until the next such event | RAM ≈ 8 B · code ≈ 100 B · cycles ≈ 0.15 ms of I2C per register per event · battery ≈ 0 | C10.05.03 Configuration scrubbing, [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) | WORKING |
| O.010501-2 | Panel: re-send MADCTL, COLMOD, sleep/display-on on every wake and every ≈ 60 s with the screen on | a wrong orientation or sleep state lives ≤ 60 s | RAM 4 B · code ≈ 40 B · cycles a few bytes per minute · battery ≈ 0 | C8.01.01 Panel shadows: the shadow is the only truth | WORKING |
| O.010501-3 | Panel full re-init on a user "redraw" or after a detected glitch | full recovery | RAM 0 · code 0 (the init table exists) · cycles ≈ 120 ms + the table · battery ≈ 0 | C8.01.01 Panel shadows: the shadow is the only truth | WORKING |
| O.010501-4 | RTC: check VL, STOP and BCD validity on every read | a wrong time is never shown | RAM 0 · code ≈ 40 B · cycles ≈ 20 per read · battery 0 | C1.01.35 Clock chip (AT85163S on I²C bus 0) | WORKING |
| O.010501-5 | Board pins: periodic compare of mux, pull, DR and DDR for power and audio pins | a flipped GRF or GPIO bit lives ≤ the period | RAM ≈ 40 B (shadows) · code ≈ 60 B · cycles ≈ 20 APB reads (≈ 40 pclk) per check · battery ≈ 0 | C10.05.03 Configuration scrubbing; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md) C.010408-1 | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010501-1 | DAC safety registers | a soft upset inside the DAC, or a corrupted I2C write | read-back at the next level change, unmute or silence | rewrite; re-init | R.010501-1 |
| C.010501-2 | panel configuration | an upset or a corrupted command byte | none (no RD) | periodic re-assert | R.010501-1 |
| C.010501-3 | SoC pin configuration | a GPIO latch flip | periodic compare | repair, count | O.010501-5 |
| C.010501-4 | SoC state (register or SRAM) | an internal upset | fault / watchdog / checksums | C10.03.02 Soft errors in SRAM | — |
| C.010501-5 | stored data | a torn write after an ESD-induced reset | the torn-write model | C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move | C6.01.02 The torn-write model and the damage radius |

## 8. Protection and security

ESD is an environment, not an attacker; a deliberate discharge is a crude fault-injection tool with no targeting on this board (C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter). The
defences are re-establishment and detection, all in software, and they are called detection where they detect (scrubbing, read-back, counters).
Residual: effects between natural check points; hardware damage.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Do ESD-class corrections happen in the field? (a controlled ESD-gun test is outside our means) | **T.01.501-D**: health-record counters of every self-detected correction, read from field units | rare, non-zero events | zero everywhere (checks may be relaxed) or frequent (a hardware issue) | the check points of § 6 |
| `88` part number and clamping voltage; microSD protection | none (board inspection: marking and continuity) | — | — | exposure of each contact |

## 10. Cross-links

- **Up:** IEC 61000-4-2 (the discharge model); [A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](../04-buses-and-signals/03-signal-integrity.md) — signal integrity and coupling between nets; [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../04-buses-and-signals/09-back-powering.md) — back-powering through
  protection diodes.
- **Down:** C10.05.03 Configuration scrubbing — configuration scrubbing at natural points; C10.05.02 Faults of the other chips, each on its own — chip faults and power cycles; C10.05.04 A stuck I2C bus — a stuck I2C bus;
  C10.06.01 ESD while running — ESD while running, the fault view; [A3.00.11 ESD, connectors and EMC](../../board/00-board/11-esd-connectors-emc.md) — the board's connectors and protection; [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) — the DAC registers worth
  checking.
- **Sideways:** [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](02-latch-up.md) — latch-up and why only power-off clears it; [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../07-electromechanics-and-perception/01-contact-bounce.md) — samplers that reject single glitches; [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](../04-buses-and-signals/06-usb-hs-fs-signalling.md) — USB
  signalling under disturbance.

## 11. Sources

- IEC 61000-4-2 (levels as commonly quoted, [S]); JEDEC JS-001 / JS-002 ([S]); CS43198 DS1156F2 § 1.4; RKNanoD TRM V1.0 ch. 15; EMC and reliability
  literature ([S]).
