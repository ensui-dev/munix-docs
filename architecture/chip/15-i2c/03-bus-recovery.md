# A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer

> A2.15.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
When and how an I2C bus held by a slave is freed. The AP30's slaves (the RTC, probably battery-backed; the DAC, whose supply follows
GPIO2_2) keep their state across SoC resets, so a reset in the middle of a transfer can leave SDA held low at the next boot. The cure:
release the pads as GPIO, clock up to 9 SCL pulses at ≤ 50 kHz until SDA rises, generate a STOP, reconnect, reset the block; after any
failed transaction also reset the block (a NAK wedges it). A check of SDA/SCL **before the first START** avoids one failed transaction
after every mid-transfer reset. The GPIO writes of the recovery touch GPIO2, which also holds POWERHOLD and has no write mask, so they
must be masked read-modify-writes in one place. A stuck SCL cannot be fixed by the master. Status: method from the I2C specification;
the slaves' behaviour across resets [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021503-1 | A slave that loses power or sees a reset/ESD event mid-byte can hold SDA low indefinitely; the standard recovery ("bus clear") is up to nine SCL pulses until SDA is released, then a STOP | [S UM10204 § 3.1.16] | NXP UM10204 |
| F.021503-2 | The slaves keep their state across any SoC reset whenever their supply does not follow the reset: the RTC presumably runs from its backup supply [U]; the DAC's supply/reset is GPIO2_2, left alone by SYSRESETREQ, and after a watchdog reset the pad reverts to input with pull-down (ball B4 "down") if the GPIO resets with the IP logic [U] | [D] + [V RK-DS-1.8 pin table] + [U] | RK-DS-1.8; test T.02.010-W |
| F.021503-3 | A NAK leaves the controller unusable until its block reset | [M REC:M7a R1/R2] | REC:M7a |
| F.021503-4 | Today's driver after any error: a STOP attempt, then bus recovery if SDA is low (pads to GPIO, ≤ 9 SCL pulses with 10 µs half-periods, a STOP, pads back, block reset) else a block reset; detailed error statistics | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2c/i2c.c |
| F.021503-5 | Today's recovery drives the pads through the GPIO layer, whose one write routine changes a bank's data/direction registers with interrupts masked (PRIMASK) around the read-modify-write | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/src/gpio.c, soc/rknanod/i2c/i2c.c |
| F.021503-6 | Today's driver runs no line check before the first transaction after init (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2c/i2c.c |
| F.021503-7 | Today's line read goes through the GPIO input path while the pads are muxed to I2C, marked "assumed to work"; a read-only run found EXT_PORT shows the pad level for a UART-muxed pin | [V munix@8e4d7b4] + [S read-only run notes] | MUNIX@8e4d7b4 i2c.c; test T.A2.529-W |
| F.021503-8 | The CS43198 can be left unresponsive by the wrong power-down order, and needs t_PUD ≥ 1.5 ms after RESET release; both facts' one home is the chip page (register order [V CS43198-DS § 4.1.7], stopped external clocks [M REC:T22, REC:M7b], "only a reset recovers" [D]) | [S → A3.01.04] | A3.01.04 |
| F.021503-9 | GPIO2_6 is POWERHOLD; dropping it switches the player off unless PLAYON or VBUS hold the supply | [V RK-DS-1.8 ball A1] + [V munix@8e4d7b4 board.toml] | MUNIX@8e4d7b4 boards/ap30/board.toml; A3.00.04 |

## 3. Derivation
**D1. Why ≤ 9 pulses suffice.** A slave holding SDA low is either driving a data bit (≤ 8 bits left in the byte; it releases SDA on a
1 bit or after bit 8 for the master's ACK slot) or driving an ACK (released after that 9th clock) [D, S UM10204 § 3.1.16]. A STOP (SDA
low → high while SCL is high) then returns its state machine to idle. 10 µs half-periods (50 kHz) respect every slave's SCL limits [D].
Breaks if the slave is broken or unpowered-and-clamping (SDA stays low after 9 pulses): DAC → power-cycle through GPIO2_2; RTC →
nothing but waiting / power loss [D]. A stuck-low **SCL** is driven by someone else: the master cannot fix it; report and stop using the
bus [D]. Cost: ≤ 9 × 20 µs + 20 µs (STOP) + 20 µs (block reset) ≈ 0.22 ms, busy-waited [D].

**D2. Boot-time check.** Because slaves keep state across resets [F.021503-2], the first transaction after a reset can start on a bus a
slave still holds; today it fails and then recovers [F.021503-6] (**MUNIX, not fixed**). One GPIO read at init (pads as GPIO, before muxing them to I2C, so the
read does not rely on F.021503-7) avoids the failed transaction [D].

**D3. The read-modify-write hazard.** GPIO2 DR/DDR have no write mask; another writer of a GPIO2 pin between the read and the write has
its change undone — possibly POWERHOLD (no recovery: power lost), BT power, backlight, DAC supply [D]. Masking interrupts around the
read-modify-write in a single routine (today's GPIO layer, F.021503-5) closes the race on core A; core B must never write GPIO2 (A2.07.02).

**D4. Back-powering on slave power-down.** A slave powered down while the bus is driven is fed through its pins' clamp diodes [S
general CMOS]: the pads must be released (GPIO input) before a slave's supply is cut [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021503-1 | A slave can still hold SDA low at the first START after any reset; reading SCL and SDA with the pads as GPIO inputs before muxing them, and recovering first if either is low, avoids a failed transaction | D2 | 0 B · ~24 B · 2 GPIO reads per init | a failed first transaction after every mid-transfer reset | WORKING (T.13.205-W tells how often) | B5.01.09 door op 9 (I2C init and recovery); B3.02.10 board chips |
| R.021503-2 | After a failed transaction the controller is wedged (NAK) and SDA may be held: block reset, SDA check, 9-pulse recovery if low (≤ 50 kHz), STOP, at most one retry; a safety register (volume, power-down, gain) is never re-written blind — read it back first | D1, F.021503-3 | ~8 B · ~200 B · ≈ 0.22 ms per recovery | a wedged controller; unverified safety writes | SETTLED (forced by F.021503-3 and D1) | B5.01.09 door op 9; C7.09.01 volume path (read-back of safety writes) |
| R.021503-3 | Recovery writes GPIO2 DR/DDR, which have no write mask and hold POWERHOLD: the writes must be read-modify-writes with interrupts masked in one routine, and core B must not write GPIO2 | D3 | 0 · ~12 B · PRIMASK around each RMW (a few cycles) | another GPIO2 pin flipped (POWERHOLD: power lost) | SETTLED (forced by A2.07's no-mask fact and F.021503-9) | C1.01.05 gpio contract |
| R.021503-4 | SDA still low after 9 pulses means a broken or clamping slave: for the DAC only a power cycle (GPIO2_2, t_PUD ≥ 1.5 ms) with the output silenced first (GPIO1_4 low) helps; for the RTC nothing — its time becomes untrusted | D1, F.021503-8 | ~60 B · ≥ 1.5 ms + re-init per event | a dead bus retried forever | WORKING (C-2 for the silencer) | C1.01.22 cs43198 contract; C3 time service (untrusted time) |
| R.021503-5 | A stuck-low SCL cannot be cleared by the master | D1 | ~8 B · 0 | endless recovery loops | SETTLED (forced by D1) | C1.01.14 i2c contract |
| R.021503-6 | A slave powered down while its pads are driven is back-powered; pads must be released before its supply is cut, and no traffic may address it while it is off | D4 | 0 · ~8 B · 0 | back-powering; NAK storms | SETTLED (forced by D4) | C7 audio power sequencing (USB-DAC hand-over); C1.01.22 |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021503-1 | SoC reset (watchdog, SYSRESETREQ) in the middle of an RTC read | the RTC may hold SDA low at the next boot: check and recover first | T.13.205-W |
| E.021503-2 | SoC reset mid-DAC write | the DAC may have taken a partial write (address pointer set, value not): a full DAC re-init after any reset | — |
| E.021503-3 | DAC supply toggled by GPIO2_2 during a transaction | SDA held low or released; the transaction fails → R.021503-2 | — |
| E.021503-4 | ESD on a bus line | the same as a reset mid-byte | — |
| E.021503-5 | recovery while another task writes GPIO2 | a masked read-modify-write in one place | — |
| E.021503-6 | the DAC accessed during the USB-DAC hand-over (that mode powers it down) | NAKs: no I2C1 traffic while the DAC is off | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021503-1 | Line check at init (R.021503-1) | one failed transaction + recovery avoided after mid-transfer resets | 0 · ~24 B · 2 GPIO reads · 0 | high | read before muxing (no reliance on T.A2.529-W) | open: B5.01.09 door op 9 |
| O.021503-2 | Recovery without a block reset when only a STOP is needed | ~20 µs | 0 · 0 · −20 µs · 0 | low (the M7a record says a reset is needed) | T.A2.524-W | deferred: C1.01.14 |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021503-1 | bus state | a stuck SDA after a reset/ESD mid-byte | line check | 9 pulses + STOP | R.021503-1/-2 |
| C.021503-2 | GPIO2 pins (POWERHOLD, BT power, backlight, DAC supply) | an unmasked DDR read-modify-write in recovery racing another writer | — | depends on the pin (POWERHOLD: none) | R.021503-3 |
| C.021503-3 | DAC configuration | a partial write at reset | read-back of key registers | GPIO2_2 cycle + re-init | E.021503-2 |

## 8. Protection and security
Recovery drives GPIO2 pins directly, so it runs with kernel privilege through the one GPIO routine (C1.01.05). An attacker with physical
access can hold a line low, and so can a fault on the board (denial of service of the DAC or the RTC) (**hardware**: no software can fix it); the answer is R.021503-4/-5 (silence, untrusted time, stop). An
attacker who can run code and write GPIO2 can drop POWERHOLD directly, with or without I2C (A2.07.02) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Weakest path and persistence: as
A2.15.01 § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021503-1 | T.13.205-W (device): loop RTC reads and trigger the watchdog inside the read 50 times; at each boot read SDA before any I2C action | some boots with SDA = 0, recovered by ≤ 9 pulses | never: the RTC's state resets (its supply follows the SoC) | F.021503-2, R.021503-1 value |
| Q.021503-2 | T.A2.529-W (device): during a long RX phase sample GPIO2 EXT_PORT bits 10/11 many times | both 0 and 1 seen on SDA/SCL | constant: the line read is blind while muxed; check lines only with the pads as GPIO | F.021503-7 |
| Q.021503-3 | T.02.010-W (reset-survival run): GPIO2_2 state across a watchdog reset | input with pull-down (DAC off) | the driven level kept | F.021503-2 |

## 10. Cross-links
- Up: [A2.15.01 I2C controllers (I2C0-2)](01-block.md) — NAK wedges the controller; [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md) — why GPIO2 writes need one masked routine; [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) — the unresponsive state and t_PUD; [A3.15.01 AT85163S RTC: identity and registers](../../board/15-at85163s-rtc/01-identity-and-registers.md) — the RTC's backup supply.
- Down: [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](../../startup/07-door-operations/09-i2c-init-recover.md) — I2C init and recovery behind the door; C1.01.14 I2C: transactions for named devices — the contract; C1.01.05 GPIO: levels, directions and pin interrupts — the one GPIO writer; C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences — the DAC's power cycle.
- Sideways: [A2.15.04 I2C devices per bus and route](04-devices-per-bus.md) — which slave sits where; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) — what the GPIO keeps across resets.

## 11. Sources

### Public sources
- NXP UM10204 I2C-bus specification § 3.1.16 [S].
- RK-DS-1.8 pin table (balls A1, B4).
- CS43198-DS § 4.1.7, table 3-20 (via A3.01.04).
- MUNIX@8e4d7b4: soc/rknanod/i2c/i2c.c, soc/rknanod/src/gpio.c, boards/ap30/board.toml.
- REC:M7a, REC:T22, REC:M7b.
