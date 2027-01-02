# A2.15.01 I2C controllers (I2C0-2)

> A2.15.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Three Rockchip I2C masters (the layout Linux drives as `i2c-rk3x` "v0") at 0x4004/5/6_0000: master only, 7/10-bit addresses, ≤ 400
kbit/s, clock stretching, one *phase* per command (START, a TX phase of ≤ 32 bytes, an RX phase of ≤ 32 bytes, STOP), native 24-bit
register addresses (MRXRADDR with three byte-valid bits — the CS43198's 3-byte address pointer fits exactly), one level interrupt per
controller, no DMA, no arbitration-lost source, **no hardware timeout**, and SCL derived from pclk (no function clock). A NAK leaves
the controller unusable until its block reset. Used: I2C1 route C (DAC) and I2C0 route A (RTC) (A2.15.04); I2C2 is unused and
dangerous (its route C lands on POWERHOLD). Timing compliance is in A2.15.02, bus recovery in A2.15.03. Status: register facts
SETTLED; the NAK behaviour rests on one record.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021501-1 | Bases I2C0 0x40040000, I2C1 0x40050000, I2C2 0x40060000; 64 KiB windows, registers 0x000-0x21C | [V] | RK-TRM-1.0 fig. 2-1 p. 17, ch22.4.1 p. 353 |
| F.021501-2 | TRM chapter 22 "I2C Interface", printed pp. 350-363 | [V] | RK-TRM-1.0 ch22 |
| F.021501-3 | The IP is Rockchip's I2C controller in the layout Linux calls `i2c-rk3x` "v0" (CON, CLKDIV with separate high/low counts, MRXADDR/MRXRADDR with three byte-valid bits, MTXCNT/MRXCNT, IEN/IPD, FCNT, 8-word TX and RX data windows) | [V] + [S Linux i2c-rk3x for the name] | RK-TRM-1.0 ch22.4 |
| F.021501-4 | APB, `pclk_i2c0/1/2` = CLKGATE8 bits 3/4/5; the controller runs entirely on pclk ("uses the APB clock as the system clock") | [V] | RK-TRM-1.0 ch22.3.1; ch3 CLKGATE8 |
| F.021501-5 | Soft resets SOFTRST1 bits 10/11/12; route select `GRF_IOMUX_CON` bits 1:0 / 3:2 / 5:4 (0 A, 1 B, 2 C) | [V] | RK-TRM-1.0 ch3 SOFTRST1; GRF p. 96 |
| F.021501-6 | The controller is in PD_LOGIC; the AP30's I2C pads are all in GPIO2 = PD_PMU (always on) | [V] | RK-TRM-1.0 table 5-1; RK-DS-1.8 pin table (GPIO2_B2..B5) |
| F.021501-7 | Capability: master only, 7- and 10-bit addresses, general call, ≤ 400 kbit/s, clock stretching, ≤ 32 bytes per TX or RX phase | [V] | RK-TRM-1.0 ch22.1.1, 22.3.2 |
| F.021501-8 | Phases: START / STOP on request (CON bits 3 / 4, self-clearing); TX of ≤ 32 bytes from TXDATA0-7 (low byte first), started by writing MTXCNT; RX of ≤ 32 bytes into RXDATA0-7, started by writing MRXCNT | [V] | RK-TRM-1.0 ch22.3.2 items 2-5 |
| F.021501-9 | Modes (CON 2:1): 00 transmit only (the first TX byte = the address byte, bit 0 = R/W̄); 01 "TRX" (MRXADDR with W, up to three register-address bytes from MRXRADDR, repeated START, MRXADDR with R, receive); 10 receive only (R/W̄ from MRXADDR bit 0); 11 as 01 but the first address sent with R (read-twice variant); measured: mode 10 sends no address at all, so a missing slave reads 0xFF with success (F.021501-29) | [V] [M REC:T43] | RK-TRM-1.0 ch22.4.2 · REC:T43 |
| F.021501-10 | Register map: 0x000 `CON` (reset 0; 6 `act2nak` stop on NAK; 5 `ack` for the last received byte 0 ACK/1 NAK; 4 `stop`; 3 `start` (both "W1C" in the TRM, behave write-1-to-start, self-clearing); 2:1 mode; 0 `i2c_en`); 0x004 `CLKDIV` (reset 0x00060006; 31:16 CLKDIVH, 15:0 CLKDIVL); 0x008 `MRXADDR` (26/25/24 byte valid, 23:0 slave address); 0x00C `MRXRADDR` (26/25/24 valid, 23:0 register address); 0x010 `MTXCNT` (5:0, writing starts the phase); 0x014 `MRXCNT` (5:0, writing starts); 0x018 `IEN` (6:0); 0x01C `IPD` (6:0, RW, W1C); 0x020 `FCNT` (5:0 bytes done, "for debug purpose"); 0x100-0x11C `TXDATA0-7`; 0x200-0x21C `RXDATA0-7` (RO) | [V] | RK-TRM-1.0 ch22.4.2 |
| F.021501-11 | Interrupt lines I2C0 → 31, I2C1 → 30, I2C2 → 29; level, active high; core A; reach to core B untested | [V] + [U] | RK-TRM-1.0 table 2-1; test T.A2.525-W |
| F.021501-12 | IPD sources (bit = IEN bit): 0 byte transmitted, 1 byte received, 2 MTXCNT bytes transmitted (MBTF), 3 MRXCNT bytes received (MBRF), 4 START done, 5 STOP done, 6 NAK received; the line is high while any IPD & IEN bit is set | [V] + [D] | RK-TRM-1.0 ch22.4.2 |
| F.021501-13 | IPD bits are cleared by writing 1 (the TRM marks them RW without saying so; the stock ISR and Linux write 1) | [V stock V1.7.8] + [S Linux i2c-rk3x] | STOCK-V1.7.8 |
| F.021501-14 | There is no arbitration-lost source: the controller is not built for multi-master buses | [V (absence)] | RK-TRM-1.0 ch22.4.2 |
| F.021501-15 | No DMA request | [V] | RK-TRM-1.0 table 2-2 |
| F.021501-16 | No timeout register | [V (register map)] | RK-TRM-1.0 ch22.4.2 |
| F.021501-17 | A NAK leaves the controller unusable until the block is reset | [M REC:M7a R1/R2] | REC:M7a; test T.A2.524-W |
| F.021501-18 | TRM slips: "7 interrupt bits in **I2C_ISR**" (the register is IPD, ch22.3.2 item 8); the application notes give the mode field as CON[1:0] (ch22.6; it is bits 2:1) | [V] | RK-TRM-1.0 ch22.3.2, ch22.6 |
| F.021501-19 | More than 32 bytes: split into phases without a STOP between (TX: MTXCNT again; RX: MRXCNT again with mode 10) | [V] | RK-TRM-1.0 ch22.6 flow charts "more data?" |
| F.021501-20 | An APB access costs ≈ 2 pclk per load/store | [M REC:T10 rows A, H8] | REC:T10; A2.02.05 |
| F.021501-21 | MUNIX's CRU ids `CLK_PCLK_I2C(n)` = 0x83 + n, `RST_I2C(n)` = 0x1A + n; stock's boot table (SOFTRST1 = 0xFFFFFE32, CLKGATE8 = 0xFFFFFCFE) holds I2C0-2 in reset and gated; at image entry after a power-on they are clocked and out of reset (reset values), after SYSRESETREQ as the previous image left them (B0.00.02); I2C0's CLKDIV measured kept across SYSRESETREQ and changed after a watchdog or CRU global reset (REC:T39) | [V munix@8e4d7b4] + [V stock V1.7.8] + [V RK-TRM-1.0 reset values] | MUNIX@8e4d7b4 soc/rknanod/include/rknanod/cru.h; STOCK-V1.7.8 (boot-time gate table); B0.00.02 |
| F.021501-22 | SYSRESETREQ leaves the GRF pad mux and the controller's registers as they were (I2C0's CLKDIV measured) | [D, A2.06.01 F.020601-12; M REC:T34 GRF kept] + [M REC:T39 controller] | A2.06.01 F.020601-12; REC:T34; test T.02.010-W |
| F.021501-23 | Stock's I2C open routine takes a route code 0-8 = bus·3 + route (0 I2C0A GPIO2_10/11, 1 I2C0B GPIO2_16/17, 2 I2C0C GPIO0_6/5, 3 I2C1A GPIO2_9/8, 4 I2C1B GPIO1_9/10, 5 I2C1C GPIO2_13/12 (DAC), 6 I2C2A GPIO2_1/0, 7 I2C2B GPIO0_24/25, 8 I2C2C GPIO2_5/6); it sets the route bit and pad mux, ungates pclk, pulses the soft reset with a 1 ms delay, sets CLKDIV from the current APB clock, enables the controller and its interrupt. Its close routine returns the pads to GPIO inputs, holds reset, gates pclk, disables the interrupt | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021501-24 | Stock's transfer routines build the TX words (address, register bytes by mode, data); a read uses mode 01 with the address valid bits and a NAK on the last byte, then polls for "all bytes received" with a 1 µs delay and gives up after about 1 s | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021501-25 | A register-access trace of the stock image shows only the peripheral base table (indices 0-2); all register accesses go through a base pointer | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021501-26 | Defects in the vendor SDK code the stock image carries: the deinit for channel 2 touched I2C1 (fixed by the vendor); the deinit sets GPIO2 directions for other ports' pins; I2C2A muxes only SCL; the NAK message reads past its buffer (**original Hidizs firmware**); a dead ALC5633 codec driver at I2C1A 0x38 (evaluation-board leftover, no callers) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021501-27 | Today's I2C driver: init refuses bus > 2, route > 2, SCL 0 or > 400 kHz **and I2C2 route C** (POWERHOLD); block reset = ungate, 20 µs reset pulse, CON = 0, IEN = 0, IPD cleared, CLKDIV restored; CLKDIV from the current pclk, rounded never faster (A2.15.02); route pads + `GRF_IOMUX_CON`; NVIC line enabled (quiet while IEN = 0); transactions: START (polled), one TX or RX phase (parked on the interrupt from a task, polled otherwise), STOP; `act2nak` always, last-byte NAK on reads; phase timeout max(2 ms, 330 bit times); after any error a STOP, then bus recovery if SDA is low, else a block reset; the handler writes only IEN = 0; parking because polled DAC status reads cost a few % of core A's busy time | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2c/i2c.c |
| F.021501-28 | I2C0-2 lie in the bit-band region: aliases 0x42800000 / 0x42A00000 / 0x42C00000 + … | [D: 0x42000000 + 0x40000·32] | ARM-M3-TRM-r2p0 ch4.2 |
| F.021501-29 | Measured on the DAC bus: mode 10 (receive only) puts **no address** on the bus, only the one byte it reads; nobody answers, 0xFF is read, and the controller reports a success (without an address there is no NAK to see). Mode 01 without a register byte is two bytes on the bus (the address, then the byte read; 55.0 µs at 375 kHz); with one register byte it is four bytes and a second START (110.92 µs) | [M REC:T43, one unit] | REC:T43 |

## 3. Derivation
**D1. Level completion.** The line is high while IPD & IEN ≠ 0 [F.021501-12]; after the clearing store (or an IEN = 0 store), read IPD
once before returning (write buffer, as for TIMER in A2.11.01). Today's handler writes only IEN = 0: a spurious re-entry wakes the task
again, harmless [D].

**D2. Why `act2nak` and a last-byte NAK are forced.** With `act2nak` = 0 the controller ignores NAKs and keeps sending: writes reach a
slave that refused [D from F.021501-10]. Reading with `ack` = 0 on the last byte lets the slave drive the next bit after our STOP
attempt: STOP may fail, SDA stuck [D].

**D3. No hardware timeout.** A slave holding SCL low forever (or a missing pull-up) stops the phase forever [D from F.021501-16 and
stretching F.021501-7]: a software phase timeout is forced. A 32-byte phase = 33 × 9 = 297 bit times = 760 µs at 390.6 kHz, inside a
2 ms floor [D].

**D4. One writer per bus.** MTXCNT/MRXCNT writes start a phase with whatever TXDATA holds; a second context writing them starts an
unwanted phase with stale TXDATA (possibly a DAC register write) [D]; interleaved phases corrupt both transactions [D].

**D5. Bit-band on IPD.** A locked read-modify-write of a W1C register clears every pending bit [D].

**D6. No error detection.** I2C carries only ACK; a corrupted data byte in a write is silent [S UM10204] → safety registers need a
read-back (A3.01.10).

**D7. Energy.** The controller is clocked by pclk only while ungated; between transactions nothing but its pclk branch [D]. Pull-up
dissipation V²/R while a line is low: 3.3 V / 4.7 kΩ = 2.3 mW while low, ≈ 1.2 mW average during a transfer, 0 idle [D; the resistor
value and the rail U]. A DAC register read (7 bytes ≈ 67 bit times ≈ 171 µs at 390.6 kHz, A2.15.02 D4) costs ≈ 0.2 µJ in the pull-ups
[D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021501-1 | Writing MTXCNT/MRXCNT starts a phase with whatever TXDATA holds: each bus needs exactly one writer; an unused controller (I2C2) left clocked and out of reset is an unowned starter | D4 | 0 at run time (ownership); I2C2 kept off costs 2 masked stores | corrupted transactions, stray DAC writes | SETTLED (forced by F.021501-8) | C1.01.14 i2c contract; B3.02.05 unused blocks |
| R.021501-2 | With `act2nak` = 0 a refused write continues; without a last-byte NAK STOP can fail; with no hardware timeout a stuck line stops a phase forever — so `act2nak` = 1, NAK the last byte, and a software timeout on every phase | D2, D3 | ~8 B · ~40 B · a clock read per poll step | writes to a refusing slave; stuck SDA; a hung task | SETTLED (forced by F.021501-10, F.021501-16) | C1.01.14 |
| R.021501-3 | After any NAK or error the controller needs a block reset before the next transaction | F.021501-17 | ~4 B · ~30 B · 20 µs reset pulse per error | controller unusable | SETTLED (forced by REC:M7a) | C1.01.14; B5.01.09 door op 9 (I2C init, re-time, recovery) |
| R.021501-4 | IPD is W1C and the line is level: clear by a word store, read back, never via bit-band | D1, D5 | 1 APB load per interrupt | spurious re-entry; lost events | SETTLED (forced by F.021501-12/-13) | C1.01.14 |
| R.021501-5 | Gating pclk or disabling the controller (CON.en, a mode change) during a phase freezes it with a line possibly held low | E.021501-5 | 0 | a line left low → recovery needed | SETTLED (forced by F.021501-4) | C4.01.01 clock handler (no pclk change during a phase); C1.01.14 |
| R.021501-6 | I2C0-2 and their aliases can be reached by any code (no hardware access protection); through them the DAC level (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) and the RTC (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) are reachable, so each bus needs one owner | § 8; F.021501-1 | 0 at run time (checker range) | hearing harm, wall-clock rollback; wrong level or time | SETTLED (forced by the absent MPU) | C5.03.01 the checker; C1.02 syscalls (no I2C pass-through) |
| R.021501-7 | A phase carries ≤ 32 bytes; longer transfers must be split without a STOP per the TRM flow | F.021501-19 | ~20 B | a broken multi-byte write | SETTLED (forced by F.021501-7/-19) | C1.01.14 |
| R.A21501-1 | I2C2 route C lands on GPIO2_5/6, one of which is POWERHOLD: selecting it can drop the power-hold line | A2.15.04 | 0 (one compare at init) | the player switches itself off | SETTLED (forced by F.021501-23 and the board) | C1.01.14; C13 builder pin table |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021501-1 | NAK on the address | slave absent / unpowered / in reset (the DAC within t_PUD): `act2nak` stops; STOP; block reset; retry after t_PUD; count | — |
| E.021501-2 | NAK on data | the slave refuses: STOP; report; no hammering retry loops | — |
| E.021501-3 | phase timeout | a stretching slave or a stuck line: STOP attempt, recovery if SDA is low, block reset (A2.15.03) | — |
| E.021501-4 | two tasks use the same bus | interleaved phases: one owner or a bus lock | — |
| E.021501-5 | pclk gated while a phase runs | the controller freezes with a line possibly low | — |
| E.021501-6 | SYSRESETREQ / watchdog | controller state kept (I2C0's CLKDIV measured, REC:T39) / changed with the IP logic (measured, REC:T39); slaves keep their state whenever their supply does not follow (A2.15.03) | T.02.010-W · REC:T39 |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021501-1 | Keep the bus open instead of stock's open/reset/close per access | ≥ 1 ms per register access (stock) | ~4 B state · 0 · −1 ms per access · 0 | high | — | adopted, built @ munix@8e4d7b4 (C1.01.14) |
| O.021501-2 | Native 24-bit register reads in mode 01 (MRXRADDR with three valid bits) | one phase instead of TX + RX | 0 · 0 · −1 phase per read · 0 | high | — | adopted, built @ munix@8e4d7b4 (mode 01 read) |
| O.021501-3 | Sleep on the phase interrupt instead of polling | a few % of core A's busy time | ~8 B · ~80 B · 1 interrupt per phase · 0 | high | — | adopted, built @ munix@8e4d7b4 |
| O.021501-4 | Fast-mode Plus for the DAC | — | — | — | — | rejected: the controller caps at 400 kHz (F.021501-7) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021501-1 | slave registers | a stray MTXCNT/MRXCNT write starts a phase with stale TXDATA | slave read-back (DAC) | re-init the slave | R.021501-1/-6 |
| C.021501-2 | bus state (SDA low) | CON.en = 0 or a mode change mid-phase | SDA low at the next START | recovery (A2.15.03) | R.021501-5 |
| C.021501-3 | pending events | bit-band read-modify-write on IPD | lost wake-ups (timeouts) | the timeout path | R.021501-4 |
| C.021501-4 | slave data (silent) | a corrupted data byte (no CRC on I2C) | read-back of safety registers | rewrite | A3.01.10 |

## 8. Protection and security
No I2C register is privileged. Reach through I2C1: the DAC's output level (a sudden 0 dB = hearing harm), mute, power state, clocking (a
wedge = denial of service) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; through I2C0: the wall clock and the RTC oscillator (a time rollback defeats time-based logic; STOP freezes
time) (A2.15.04 § 8) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Containment: checker/VM address rules (C5.03.01); the audio driver's limit on DAC level writes (C7.09.01); the time
service's plausibility rules (A2.17.01). Cost: none at run time for the address rule. Physical access to the pads bypasses the SoC
entirely (the defence is periodic verification at level changes). Weakest path: kernel bugs and core-B code. Persistence: the RTC keeps
a planted time across power cycles while its backup supply lasts (A2.17.01).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021501-1 | T.A2.526-W (see A2.15.02 Q.021502-1, SCL monitoring) | — | — | stretching support |
| Q.021501-2 | T.A2.529-W (see A2.15.03 Q.021503-2, EXT_PORT while muxed) | — | — | the recovery line check |
| Q.021501-3 | T.A2.524-W (device): after a NAK, issue STOP only and try a read | fails (as in the M7a record) | succeeds: R.021501-3 can be relaxed | R.021501-3 |
| Q.021501-4 | T.A2.525-W (device): I2C1 STOP-done interrupt with core B's line 30 enabled | not pending on core B | pending | F.021501-11 |
| Q.021501-5 | Answered 2027-01-02 for I2C0's CLKDIV (REC:T39): kept across SYSRESETREQ, changed after a watchdog reset and after the CRU global reset; I2C1 and CON not read. T.02.010-W (reset-survival run): I2C1 CLKDIV/CON after SYSRESETREQ and a watchdog reset | kept / reset (the result, for I2C0) | otherwise | E.021501-6 |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — the three controllers; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE8, SOFTRST1; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — route select; [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) — ≈ 2 pclk per access; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — lines 29-31.
- Down: [A2.15.02 I2C timing: SCL generation and specification compliance](02-timing-compliance.md) — SCL from pclk; [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](03-bus-recovery.md) — stuck lines; [A2.15.04 I2C devices per bus and route](04-devices-per-bus.md) — DAC, RTC, the dangerous route; C1.01.14 I2C: transactions for named devices — the driver contract; [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](../../startup/07-door-operations/09-i2c-init-recover.md) — init, re-time and recovery behind the door.
- Sideways: [A3.01.10 CS43198: faults, and scrubbing by read-back](../../board/01-cs43198-dac/10-faults-and-scrubbing.md) — read-back of safety registers; C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — the level limit; [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) — time plausibility.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch22 (pp. 350-363), ch3 (CLKGATE8, SOFTRST1), GRF p. 96, tables 2-1, 2-2, 5-1, fig. 2-1.
- RK-DS-1.8 pin table. ARM-M3-TRM-r2p0 ch4.2. NXP UM10204 I2C specification [S]. Linux i2c-rk3x [S].
- MUNIX@8e4d7b4: soc/rknanod/i2c/i2c.c, soc/rknanod/include/rknanod/cru.h.
- STOCK-V1.7.8 (I2C open/close, transfer routines, interrupt handler). REC:M7a, REC:T10, REC:T34 (munix docs/t34.md), REC:T39 (munix docs/t39.md @e578cf4), REC:T43 (munix docs/t43.md @e578cf4).
