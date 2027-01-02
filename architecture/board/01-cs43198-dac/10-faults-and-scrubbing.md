# A3.01.10 CS43198: faults, and scrubbing by read-back

> A3.01.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what can go wrong inside the DAC (brown-out, ESD, wrong order, stuck bus), how does software notice, and how does it recover?
**Answer:** four fault classes: (1) POR on a VD dip: silent, defaults to −60 dB and powered down; (2) the "unresponsive state" after a wrong
power-down order: a reset recovers it; (3) a register flip from ESD or an I2C error: possibly louder, found only by read-back; (4) NAK or
stuck SDA mid-byte: bus clear. The DAC has no fault output the SoC sees (INT not known to be wired), so software **scrubs**: it reads key
registers back after every write, at level changes, before an unmute and in silence, never periodically while music plays, and re-asserts.
Every re-init starts muted and ramps. The DAC fails towards silence, except for register flips.
**Status:** fault facts SETTLED (data sheet, measured); the read-back events SETTLED C-16; the silencing line OPEN C-2.





## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030110-1 | VD POR threshold 1.15 V up / 0.95 V down; after POR all registers default: PCM volume 0x78 (−60 dB), all blocks powered down (0x020000 = 0xFE), OUT_FS 0x30 | [V DS1156F2 Table 3-16 p. 21, § 4.1.6 p. 26, § 7.5.3-7.5.4 p. 112; M REC:M7a 2026-11-30 (reset values)] | `DS:CS43198` · `REC:M7a` |
| F.030110-2 | The unresponsive state has its one home in [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md): its cause is a broken register order (F.030104-11, data sheet), stopped serial clocks stop the ramp so PDN_DONE never comes (F.A30104-3, measured), and only a reset (RESET or POR) is known to recover it (D2 there, derived) | [D from F.030104-11, F.A30104-3] | `DS:CS43198` · `REC:T22` |
| F.030110-3 | RESET low pulse ≥ 1000 µs | [V DS1156F2 Table 3-11 p. 19] | `DS:CS43198` |
| F.030110-4 | Analog output current limiter threshold 120 mA typ / 160 mA max | [V DS1156F2 Table 3-16 p. 21] | `DS:CS43198` |
| F.030110-5 | ASP error interrupts (LRCK early/late, NOLRCK) and DAC_OVFL exist; INT pin wiring unknown; MUNIX polls | [V DS1156F2 § 4.11 p. 50-51; U wiring; V munix@8e4d7b4:drivers/cs43198/cs43198.c] | `DS:CS43198` · `CODE:munix@8e4d7b4` |
| F.030110-6 | Stuck bus recovery: up to 9 SCL pulses until SDA is released, then STOP ("bus clear") | [S (I2C-bus specification UM10204 § 3.1.16, no copy on file); V munix@8e4d7b4:soc/rknanod/i2c/include/munix/rk_i2c.h (the recovery as built)] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.030110-7 | ESD (IEC 61000-4-2 level 4: 8 kV contact / 15 kV air, ~1 ns rise, 30 A peak) enters at USB-C, both jacks, microSD, the wheel knob; soft effects include register upsets and I2C state machines stuck | [S] | `NOTES:research` |
| F.030110-8 | External chips survive SoC resets: every boot must assume their state is unknown | [D from F.030110-1 (only POR or RESET clears the DAC)] | `DS:CS43198` |
| F.030110-9 | The data sheet's "off" configuration assumes clock/data lines held low and RESET low; an unpowered chip fed through its inputs can sit half-reset (latch-up at worst) and look dead until a real power cycle | [V DS1156F2 Table 3-17 note 1 p. 21; S for the half-reset behaviour] | `DS:CS43198` · `NOTES:research` |
| F.030110-10 | One DAC register read costs 201-216 µs with the controller at pclk 25 MHz (core 200 MHz), a write 163-165 µs; about 0.1 ms of a read is wire time at 400 kHz | [M REC:T22 2027-01-01 page 9; D wire time] | `REC:T22` |
| F.030110-11 | A NAK leaves the SoC I2C controller unusable until the block is reset | [M REC:M7a 2026-11-30] | `REC:M7a` |

A SoC fact with consequences here, homed in [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../../chip/04-cru/04-gates-and-soft-resets.md): a store to a block whose clock is gated is lost
silently and a read returns the old value [M REC:T22 2027-01-01 page 10]. A set-up that "succeeded" with the I2C controller's clock gated
would look done; only a read-back that differs from the reset value proves it (R.A30110-1).

## 3. Derivation
**D1. Failure direction.** A POR lowers the volume to −60 dB and powers the output down [V F.030110-1], so brown-out and supply faults fail
silent [D]. The unresponsive state also fails silent (no output change accepted). Only a register flip that survives without POR can raise
the level (bit 6 of volume: +32 dB; [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) D1). Hence scrubbing targets flips; resets are caught by the next access
(NAK / mismatch / ASP error).

**D2. Detection paths without an interrupt line.** (a) every write's read-back; (b) NAK on any access; (c) ASP status at events; (d) a
read-back of volume, 0x090003, OUT_FS, 0x0B0000 and 0x020000 against the shadow at level changes, before an unmute and in silence (C-16).
Each read costs ≈ 0.2 ms [M F.030110-10]; five reads ≈ 1 ms per event [D]. What is given up by C-16: an upset that raises the level during
steady music stays until the next quiet moment (at most one track, one album when gapless) [D].

**D3. Why a read-back must differ from the reset value.** If the I2C controller's clock were gated, writes would vanish and controller
reads return stale values (the A2 fact above); a read of a DAC register whose set-up value equals its reset value cannot tell "written"
from "never written". A register the set-up changes (PDN 0xFE → 0xF6, or the crystal's XTAL_READY, set only when the PDN write landed) can [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030110-1 | Scrub the DAC: read back volume and PDN after every resume and at the C-16 events (level changes, before an unmute, in silence: pause, mute, re-clock, track end); never periodically while music plays; re-assert on mismatch | D1, D2; [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) R.030103-4 | ≈ 16 B shadow · ≈ 150 B code [E] · ≈ 5 reads ≈ 1 ms per event · 0 | a silent upset plays on, or bus edges during music | SETTLED C-16 |
| R.030110-2 | Unresponsive DAC ⇒ stop the clocks and pull its inputs low, then GPIO2_2 low ≥ 1 ms, then a full set-up; stuck bus ⇒ bus clear (up to 9 SCL + STOP), then controller reset | F.030110-2, F.030110-3, F.030110-6, F.030110-9 | 0 · ≈ 80 B code · ≈ 1 ms + ≈ 27 ms set-up; a bus clear ≈ 25 µs at 400 kHz · 0 | audio lost until reboot; back-powering during the cut | SETTLED (forced by F.030110-3, F.030110-9) |
| R.030110-3 | Every re-init starts muted at the volume floor and ramps to the limited target; the mute is released only after the volume read-back matches. The limit value is a product policy (choice: D1.00.01 Start cap and wait for Play: the values, and what counts as a start); the mechanism is C7.09.02 Start limit mechanism: the start clamp and the crash flag | F.030110-1 | 0 · ≈ 30 B code · one read per re-init · 0 | a loud recovery | WORKING |
| R.030110-4 | Never drive an unpowered DAC's pins high: DAC off ⇒ I2S/I2C/RESET lines low | F.030110-9; [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](02-interfaces.md) R.030102-1 | 0 · ≈ 20 B (a pin-mux change per stop) · 0 · 0 | half-powered chip, latch-up | SETTLED (forced by F.030110-9) |
| R.030110-5 | Count every self-detected DAC correction (read-back mismatch, NAK recovery, re-init) in the health record | F.030110-7 | ≈ 8 B counters · ≈ 30 B code · 0 · 0 | no field evidence whether ESD-class events happen | WORKING |
| R.030110-6 | On every fault path: silence first (amplifier off, GPIO1_4 low; GPIO2_1 high as well until C-2 closes), then the DAC (its own mute, or GPIO2_2 low: the only silencer of the Bluetooth path) | D1; [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) | 0 · ≈ 10 B · 2 GPIO writes per fault · 0 | a fault path that pops or plays loud | OPEN C-2 |
| R.A30110-1 | A DAC set-up counts as done only when a read-back of a register whose set-up value differs from its reset value matches (e.g. PDN after the crystal start, or XTAL_READY) | D3; the A2 fact above | 0 · ≈ 20 B code · one read ≈ 0.2 ms per set-up · 0 | a set-up lost to a gated clock goes unnoticed | SETTLED (forced by REC:T22 page 10, D3) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030110-1 | VD dip while playing (cable pull at low cell, ESD) | silence at −60 dB; noticed at the next access; re-init from the supply step of [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) | T.03.117-W |
| E.030110-2 | SoC watchdog reset while the DAC plays | the DAC keeps running until the start code powers it down; entry hygiene silences the amplifier first | T.03.123-W |
| E.030110-3 | Output shorted (cable fault) | the DAC's limiter protects the DAC; the amplifier sees the short ([A3.02.05 RT6863: behaviour under brown-out, overload and heat](../02-rt6863-amplifier/05-faults.md)) | T.03.121-B |
| E.030110-4 | Read-back mismatch storm (> N/s) | mark the DAC faulty, keep muted, tell the listener | T.03.117-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030110-1 | Fold the read-backs into the event handlers that already touch the DAC (pause, re-clock, volume) | recovers ESD soft faults without a reboot and without bus activity during music | 0 · ≈ 50 B code · ≈ 0.2 ms per read · 0 | high | R.030110-1 | C10.05.03 Configuration scrubbing |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030110-1 | DAC registers | POR | NAK / ASP error / mismatch | full set-up muted | supply margins |
| C.030110-2 | DAC registers | ESD flip | read-back mismatch at the next event | re-write | R.030110-1 |
| C.030110-3 | DAC control logic | wrong order → unresponsive | NAK / no PDN_DONE | GPIO2_2 cycle | [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) R.030104-2 |
| C.030110-4 | I2C bus | stuck SDA after a glitch | timeout | bus clear + block reset | R.030110-2 |
| C.A30110-1 | the DAC's whole set-up | written while the I2C controller's clock was gated: every store lost | read-back differs from the set-up value (R.A30110-1) | ungate, full set-up | R.A30110-1 |

## 8. Protection and security
K3 can imitate any fault (write registers, stop clocks). The scrub is **detection**, bounded by its events; it cannot stop K3, which can
rewrite after each read (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Against K0 (bad luck: ESD, brown-out) the scrub plus R.030110-3 is sufficient: faults fail silent or are corrected
at the next quiet moment. Nothing persists in the DAC across a power cycle.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Recovery path after a forced DAC reset while playing | T.03.117-W | a 5 ms GPIO2_2 drop is detected at the next event or access; muted; set-up re-run at the limited level | not detected or re-init at the old level | R.030110-1, R.030110-3 |
| Pin states during a SoC reset: silence before the start code runs? | T.03.123-W | silence until entry hygiene | sound or a pop before it | R.030110-6 |
| Do ESD-class upsets happen in the field? | T.03.031-D | counters stay near zero | counts > 0 per week | whether C-16's accepted exposure holds |

## 10. Cross-links
- [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) — the one home of the unresponsive state and of the power-down order.
- [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../../physics/05-esd-latchup-emc/01-esd.md) — where the upsets come from.
- [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](../../physics/05-esd-latchup-emc/02-latch-up.md) — the worst case of back-powering.
- [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../../physics/04-buses-and-signals/09-back-powering.md) — why the lines go low first.
- [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../../chip/04-cru/04-gates-and-soft-resets.md) — the lost store to a gated block.
- [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md) — the SoC side of a stuck bus.
- C10.05.03 Configuration scrubbing — the kernel mechanism.
- C10.05.02 Faults of the other chips, each on its own — all board-chip faults.
- C10.05.04 A stuck I2C bus — the stuck-bus handler.
- C10.06.01 ESD while running — ESD at run time.
- [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) — which registers are scrubbed.
- [A3.02.05 RT6863: behaviour under brown-out, overload and heat](../02-rt6863-amplifier/05-faults.md) — the amplifier's faults.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
