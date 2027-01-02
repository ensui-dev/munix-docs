# A3.00.11 ESD, connectors and EMC

> A3.00.11 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which contacts can a user touch, what protects them, what does a discharge do to a running system, and what can
software do about it?
**Answer:** the touchable contacts are USB-C, both jacks, the microSD slot, the metal wheel knob, the tact keys, the battery pads
(inside) and, on some colours, an aluminium shell. About 22 SOD-523 parts marked `88` (TVS diodes by context) sit at nearly every
contact plus a column of ~8 by the DAC's outputs; the microSD slot has no identified protection. A discharge rarely damages a
protected contact; its usual effects are spurious input edges, corrupted bus transactions, stuck slave state machines and
**silently flipped registers in external chips** (DAC, panel, RTC). Software cannot prevent these: it **re-establishes** state
(read-back at event points, re-assert), **times out**, and **samples inputs twice**. Running clocks are also emitters into the
Bluetooth receiver a few cm away.
**Status:** WORKING; DAC reads only at event points, SETTLED C-16.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030011-1 | USB-C J2 (side B): VBUS, D±, CC, shell; protection seen: `88` D13-D15 at the pad row, U10 `mBJ3H` SOT-23-6 and U22 (ESD array or CC part, unidentified) | [M photo] | `BOARD:recon` |
| F.030011-2 | 3.5 mm jack J3: L, R, GND, detect; `88` D11, D12 at its tabs. 4.4 mm jack J4: L±, R±, GND; `88` D19-D21 at the legs, 0402 networks on two legs (area 2) | [M photo] | `BOARD:recon` |
| F.030011-3 | microSD J5: 4 data, CMD, CLK, VDD, GND, detect; no protection identified at the slot | [M photo; U] | `BOARD:recon` |
| F.030011-4 | Wheel: metal knob, frame `6M1`; phases A/B, push (PLAYON); frame lugs to pads; gold edge strips STRIP1/2 along the wheel / microSD edge with via stitching (shell / ground contact) | [M photo] | `BOARD:recon` |
| F.030011-5 | Tact switches SW2-SW9 under plastic / aluminium caps on the key-ladder ADC; `88` D18 on one ladder node | [M photo] | `BOARD:recon` |
| F.030011-6 | Battery pads J6 (BAT+, BAT−, NTC), protection strip on the cell; antenna: coax pigtail to an FPC antenna on the back cover, pi-match footprints unfitted; housing aluminium (some colours) or plastic | [M photo; V vendor spec image] | `BOARD:recon` · `VENDOR:hidizs-ap30` |
| F.030011-7 | `88` parts: ~22 SOD-523 2-pin devices at nearly every external contact plus a column of ~8 by U4's outputs (area 4, each with a small cap; 3-4 of them read `88`); part number and clamping voltage unknown; polarity not seen | [M photo; U part] | `BOARD:recon` |
| F.030011-8 | IEC 61000-4-2 human discharge: 150 pF through 330 Ω; levels contact 2/4/6/8 kV, air 2/4/8/15 kV; the first peak rises in < 1 ns to ≈ 3.75 A per kV (30 A at 8 kV contact); consumer devices are typically tested to ±8 kV contact / ±15 kV air | [S the standard (no copy on file)] | `NOTES:research` |
| F.030011-9 | Chip-level HBM/CDM ratings protect only handling, not the system; the DAC states only "qualified to current JEDEC ESD standards", and ±100 mA transients on its analog inputs do not latch it (the DAC's own facts, DS1156F2 § 1.4 and table 3-3 note 1; home A3.01.02) | [S general; D from the DAC's sheet (§ 1.4, table 3-3 note 1)] | `DS:CS43198` · `NOTES:research` |
| F.030011-10 | Latch-up (the JESD78 ±100 mA trigger class) is cleared only by removing power; with USB present POWERHOLD cannot remove it (the latch, A3.00.05 D2) | [S JESD78 (no copy on file); D from the power latch] | `NOTES:research` |
| F.030011-11 | The panel has no RD line: its registers cannot be read back (A3.07.07) | [S display notes] | `NOTES:spec-display` |
| F.030011-12 | The JieLi chip sits on side B a few cm from the SoC and SD lines, antenna on the back cover; Bluetooth slots are 625 µs | [M photo; S Bluetooth core specification (no copy on file)] | `BOARD:recon` · `NOTES:research` |

## 3. Derivation
**D1 — what a discharge does, from frequent to rare.** A TVS clamps the line, but the fast current through ground and the coupled
field disturb everything nearby for ns to µs [S]:

| outcome | where on this board | detectability | recovery |
|---|---|---|---|
| spurious edge / glitch on an input | keys, wheel, detects, PLAYON | none (looks like a press) | debouncing / sampling reject single glitches |
| corrupted bus transaction | I2C (no CRC), panel bus (no check), SD (CRC), UART to Bluetooth (no electrical check) | SD yes; I2C / panel / UART no | SD retry; I2C / panel read-back or refresh |
| slave state machine stuck | an I2C slave holding SDA low, an SD card in an odd state | yes (bus stuck / no answer) | 9-clock recovery; card re-init |
| register flipped in an external chip | DAC (volume, power), panel (orientation, sleep, gamma), RTC (time, CLKOUT) | DAC / RTC by read-back; panel not readable | rewrite |
| glitch on a reset or power-control net | NPOR (B2), POWERHOLD, GPIO2_2, GPIO1_4 | a reset shows as a reboot; the others as a sudden state change | the boot path; checks at event points |
| SoC internal upset (register or SRAM bit) | anywhere | sometimes (fault, watchdog) | C10.03.02 Soft errors in SRAM (handling of upsets in the SoC) |
| latch-up | any chip whose pin was driven beyond its rails | current draw, heat, a dead function | only a power cycle of that chip's supply |
| hardware damage | a contact whose TVS fails | permanent | none |

**D2 — the important class is "an external chip's register changed silently".** Two such chips sit on the audio path (the DAC
directly; the amplifier / switch through their control pins), one owns the screen, one the time. A design that writes each chip once
at boot and trusts it forever accumulates such changes; one that re-asserts or verifies at natural points bounds their lifetime to
the interval between those points [D].

**D3 — mitigation costs.**

| mitigation | bound | cost |
|---|---|---|
| DAC: read back volume, power-down, OUT_FS, HV_EN, clock source at every level change, before every unmute and in silence (pause, re-clock, track end); never periodically during music (C-16) | a flipped DAC register lives ≤ until the next quiet moment (at most a track; an album when gapless) | ≈ 0.15 ms of I2C per register at 400 kHz; 5 registers per event; no I2C activity during music |
| Panel: re-send MADCTL, COLMOD and the sleep / display-on state on every wake and on a slow timer (e.g. every 60 s with the screen on) | a wrong orientation / sleep lives ≤ 60 s or until the next wake | a few bytes (≈ 20 bytes ≈ 1 µs) |
| Panel full re-init on a "redraw" request or after a detected glitch | full recovery | ≈ 120 ms + the init table |
| RTC: on every read check VL, STOP, BCD validity | a wrong time is never shown | none |
| I2C: recovery on any failure | a stuck bus cleared | µs |
| Board pins: compare of mux / pull / DR / DDR for the power and audio pins | a flipped GRF / GPIO bit lives ≤ the compare period | ≈ 20 APB reads |
| SD: CRC + retry + re-identify | data errors never silent | protocol-native |

**D4 — emission and coexistence.** Every running clock and bus is an emitter and a crosstalk source (their powers: A3.00.10; their
harmonics in the Bluetooth band: A3.00.07 D6): SD clocks 25 / 48 MHz (the strongest controllable continuous source), MCLK on GPIO1_0
(unnecessary, near the audio parts), the LCD bus (bursty, 11 lines, the FPC is an antenna), I2S SCLK (needed while playing), backlight
PWM (audio-band coupling, not RF), core / bus clocks (internal, harmonics at 200 / 400 MHz multiples). A harmonic on a Bluetooth
channel raises its noise floor; adaptive hopping avoids bad channels at the cost of fewer channels [S]. Radio into audio: Bluetooth
bursts (625 µs slots) reach the audio path through shared impedances; no software lever except Bluetooth power and the DAC level (a
higher DAC level = a better SNR against fixed coupled noise) [D].

**D5 — abnormal drain as a latch-up hint.** Software can flag a cell-voltage slope beyond the model at a known load ⇒ warn, power off
[D]; useful only without VBUS (with USB, POWERHOLD cannot remove power).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030011-1 | An external chip's critical state can change silently (D1), so it must be verified by read-back (DAC at level changes, before unmute and in silence — never periodically during music, C-16; RTC on every read) or re-asserted on wake and on a slow timer (panel, write-only); "write once at boot" is never enough for safety- or user-visible state. Check points and periods are chosen in C10 (home: C10.05.03 Configuration scrubbing) | D2, D3 | ~16 B of shadows per chip · ~200 B · ≈ 0.75 ms of I2C per DAC event, ≈ 1 µs per panel re-assert · 0 | a flipped volume or orientation persists | SETTLED C-16 (for the DAC's timing); forced by D1 otherwise |
| R.030011-2 | A single edge can be an ESD glitch (D1 row 1): every input decision needs at least two agreeing samples separated in time (the key ladder, the wheel, the detects); the sample counts are chosen in C8 (home: C8.04.01 Power key (PLAYON): software debounce, edge-started sampling, and which chords exist) | D1 row 1 | ~4 B per input · ~40 B · one extra sample per decision · 0 | an ESD glitch acts as a key press | SETTLED (forced by D1) |
| R.030011-3 | A chip that stops answering is power-cycled with all its inputs low before being declared dead; latch-up clears only by power removal | F.030011-10; A3.00.08 | 0 · ~40 B · one power cycle (≥ 1 ms) per failure · 0 | a recoverable chip declared dead; a back-powered restart | SETTLED (forced by F.030011-10) |
| R.030011-4 | Every running clock and bus is an emitter into the Bluetooth band (D4); which to stop when idle is a choice priced in C4 (same constraint as A3.00.07 R.030007-3) | D4 | 0 · a few register writes per idle period · saves mA | Bluetooth channel loss | WORKING |
| R.030011-5 | Every self-detected correction (DAC read-back mismatch, I2C recovery, a panel re-assert that changed something, a GRF / GPIO mismatch, an SD CRC retry, an SD speed fallback) is counted in the health record: without an ESD gun the field rate is otherwise unknowable | no ESD gun test within reach | ~16 B of counters · ~40 B · one increment per event · 0 | the field rate of these events stays unknown | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030011-1 | ESD during a flash write | the write fails (CRC / timeout) or the card resets: handle as any write failure | — |
| E.030011-2 | ESD on the USB connector in USB DAC mode | the ALC5686 may reset and re-enumerate; the SoC side sees nothing (it does not own the bus) | — |
| E.030011-3 | ESD on the aluminium shell with the wheel touched | a PLAYON glitch ⇒ at most a spurious screen toggle (short-press rules) | — |
| E.030011-4 | Charger plugged during a discharge | the TVS on VBUS clamps; the charger's input limit protects the rest [U] | — |
| E.030011-5 | Latch-up with USB present | cannot power-cycle via POWERHOLD; report, ask for an unplug + the 8 s press | — |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030011-1 | Tie DAC read-back to natural points only (before unmute, on a volume change, in silence), as C-16 settles, instead of any poll | no I2C traffic during music (electrical quiet) at no bus cost between events | 0 · 0 · ≈ 0.75 ms per event · 0 | high | — | C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030011-1 | DAC volume / power / format registers | an ESD flip or a corrupted I2C byte | read-back at level changes, before unmute and in silence (never periodically during music) | rewrite; mute on mismatch | R.030011-1 |
| C.030011-2 | panel orientation / sleep / gamma | an ESD reset or a corrupted command byte | none (no RD) | blind re-assert; full re-init on request | R.030011-1 |
| C.030011-3 | RTC time / CLKOUT | an ESD flip | VL, STOP, BCD checks | treat as unset | [A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](../15-at85163s-rtc/02-vl-flag-and-trust.md) |
| C.030011-4 | GRF / GPIO state of board pins | an ESD flip | compare against the pin table | rewrite | A3.00.04 C.030004-1 |

## 8. Protection and security
ESD is not an attacker tool worth modelling beyond fault injection
(C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter — glitching as an attack); the
relevant overlap is that the same re-assert / read-back machinery that bounds ESD damage also bounds a buggy or hostile write to a
chip (detection, not prevention); a flipped chip register does not persist across a power cycle, a corrupted flash write does.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Do ESD-class events happen in the field, how often? | T.03.031-D | rare non-zero counts | zero everywhere (or very frequent) | the check points of R.030011-1 |
| `88` part and clamp voltage; microSD slot protection | none (photo / marking lookup) | TVS | — | F.030011-3 / -7 |
| SD clocks vs Bluetooth | T.03.019-W | a better link with clocks gated | — | R.030011-4 priority |

## 10. Cross-links
- [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../../physics/05-esd-latchup-emc/01-esd.md) — the physics behind D1.
- [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](../../physics/05-esd-latchup-emc/02-latch-up.md) — why only a power cycle clears it.
- [A1.05.03 EMC and coexistence: clock harmonics in the Bluetooth band, and switching noise in the audio band](../../physics/05-esd-latchup-emc/03-emc-and-coexistence.md) — the law behind D4.
- C10.06.01 ESD while running — the fault handling of a discharge.
- C10.05.03 Configuration scrubbing — the check points and periods.
- C8.01.01 Panel shadows: the shadow is the only truth — the panel state kept for re-asserts.
- C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — the DAC read-back at level changes.
- [A3.00.07 Clocks and crystals](07-clocks-and-crystals.md) — the harmonics table.
- [A3.00.09 Signal integrity](09-signal-integrity.md) — bus error detection.
- [A3.00.10 IO power (what toggling and fighting pins cost)](10-io-power.md) — the emitters' power.
- [A3.00.12 Hot-plug events](12-hot-plug.md) — connector events.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `NOTES:spec-display` | AP30 project notes: display and input specification (private, summarised on the AP30 site) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
