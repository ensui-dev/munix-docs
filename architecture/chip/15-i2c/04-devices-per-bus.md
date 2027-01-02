# A2.15.04 I2C devices per bus and route

> A2.15.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which I2C controller, route and pads reach which board chip, and what each other route would do if selected by mistake. I2C1 route C
(SCL GPIO2_13 ball C1, SDA GPIO2_12 ball C2) → the Cirrus **CS43198** DAC at 7-bit 0x33 (8-bit 0x66), 24-bit register numbers; I2C0
route A (SCL GPIO2_10 ball D5, SDA GPIO2_11 ball E5) → the **AT85163S** RTC at 7-bit 0x51 (8-bit 0xA2); I2C2 unused. The I2C1C pads
double as JTAG1 (core B's debug port) and UART0A; I2C2's route C would take **GPIO2_5 (PLAYON) and GPIO2_6 (POWERHOLD)**; I2C0's route
B the Bluetooth UART pins. The chips themselves are in A3.01 and A3.15. DAC registers are read only at level changes, before unmute and
in silence (C-16), never periodically during music. Status: routes SETTLED; the RTC's interrupt wiring [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021504-1 | I2C1 route C: SCL GPIO2_13 = GPIO2_B5 (ball C1), SDA GPIO2_12 = GPIO2_B4 (ball C2) → the CS43198 at 8-bit 0x66 (7-bit 0x33), 24-bit register numbers | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 services/player/player.c (bus 1, route 2) |
| F.021504-2 | I2C0 route A: SCL GPIO2_10 = GPIO2_B2 (ball D5), SDA GPIO2_11 = GPIO2_B3 (ball E5) → the AT85163S RTC at 8-bit 0xA2 (7-bit 0x51) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021504-3 | I2C2 is unused | [V stock V1.7.8 (callers)] + [V munix@8e4d7b4] | STOCK-V1.7.8 |
| F.021504-4 | The I2C1C pads are also JTAG1 (core B's debug port, function 1) and UART0A | [V RK-DS-1.8 pin table C1/C2] | RK-DS-1.8 |
| F.021504-5 | I2C2 route C muxes GPIO2_5 (PLAYON / Power key) and GPIO2_6 (POWERHOLD) | [V] | RK-TRM-1.0 ch22.5; RK-DS-1.8 balls A1/A2 |
| F.021504-6 | I2C0 route B = GPIO2_16/17 (the Bluetooth UART pins); route C = GPIO0_6/5; I2C1 route A = GPIO2_9/8, route B = GPIO1_9/10; I2C2 route A = GPIO2_1/0, route B = GPIO0_24/25 | [V stock V1.7.8 route table] + [V RK-TRM-1.0 ch22.5] | STOCK-V1.7.8; RK-TRM-1.0 |
| F.021504-7 | Stock's DAC register write sends reg>>16, reg>>8, reg, 0x01 (the CS43198 control byte with INCR = 1, size 0), value, with an I2C open and close around every access; today's driver sends the same frame with control byte 0x00 (no auto-increment) and keeps the bus open | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 drivers/cs43198/cs43198.c |
| F.021504-8 | Stock's RTC read opens I2C0 at 200 kHz, reads 9 bytes from register 2, closes, decodes BCD (VL and century ignored); its RTC write opens at 100 kHz and either writes registers 2-8 or writes 0 to register 0 (clears STOP/TEST1) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021504-9 | The CS43198 takes the 3 bytes after its address as the memory address pointer (MAP), then a control byte (INCR, SIZE); the MAP fits MRXRADDR's 24-bit field; the chip facts' home is A3.01 | [S → A3.01.03] | A3.01.03; CS43198-DS |
| F.021504-10 | The CS43198's volume registers `PCM_VOLUME_A/B` at 0x090002 / 0x090001, 0.5 dB steps, 0xFF mute (chip home A3.01.03); today's driver refuses to write a volume louder than its configured limit | [S → A3.01.03] + [V munix@8e4d7b4] | A3.01.03; MUNIX@8e4d7b4 drivers/cs43198/cs43198.c |
| F.021504-11 | The RTC's register map is of the PCF8563 class (control_status_1 0x00 with STOP at bit 5; time 0x02-0x08; alarm 0x09-0x0C; CLKOUT 0x0D; timer 0x0E-0x0F); the AT85163S's own sheet is not found; the RTC's INT/CLKOUT wiring to the SoC is unknown | [S rel: PCF8563 Rev 11.1 § 8] + [U] | PCF8563-11.1; A3.15.01; A2.17.01 |
| F.021504-12 | The stock image carries a dead ALC5633 codec driver at I2C1A 0x38 (an evaluation-board leftover, no callers) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021504-13 | The DAC bus runs at 390.6 kHz (400 requested; CLKDIV 0x00030003 at pclk 25 MHz) on the device; a DAC register write takes 163-165 µs and a read 201-216 µs end to end; the player opens I2C1 once at 400 kHz | [M REC:M7a-M7d, REC:T22 2027-01-01 item 9, REC:T24] + [V munix@8e4d7b4] | REC:T22; MUNIX@8e4d7b4 services/player/player.c |
| F.021504-14 | UART0A shares the I2C1C pads (GPIO2_12/13), so a console on UART0A excludes the DAC | [V RK-DS-1.8 pin table] | RK-DS-1.8 |
| F.A21504-1 | munix@8e4d7b4's player read the DAC's INT_STATUS2 register every 500 ms while the DAC was up (in a loop that also ran during playback) **MUNIX, fixed in main (4133902)** | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/player/player.c |
| F.A21504-2 | The public tree at 8e4d7b4 has no RTC driver: nothing opens I2C0 | [V munix@8e4d7b4] | MUNIX@8e4d7b4 (absence) |
| F.A21504-3 | With I2C0's pclk gated a store to its CLKDIV was lost silently and a read returned the old value; no stall | [M REC:T22 2027-01-01 item 10] | REC:T22 |

## 3. Derivation
**D1. Stray route selections** [D from F.021504-5/-6]: the I2C2 route-C select with GPIO2_A5/A6 muxed to I2C2 turns POWERHOLD into
I2C2 SDA (idle high via the pull-up, or released): if it drops, the supply opens unless PLAYON or VBUS hold it → **the player switches
off** (power lost) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**; the I2C0 route-B select with GPIO2_C0/C1 muxed to I2C0 puts RTC traffic on the Bluetooth UART pins: garbage
reaches the module, the RTC is cut off (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The I2C registers cannot do this; the GRF can.

**D2. JTAG1 vs DAC.** Core-B debugging over JTAG1 and the DAC exclude each other on the I2C1C pads [F.021504-4]; if the GRF selects JTAG1
there, core B's debug port is exposed on those pads and the DAC is cut off [D]. The pads stay muxed to I2C in production (stock and today).

**D3. Cost per DAC access in stock.** Open / reset (1 ms delay) / close around each register [F.021504-7] → a two-register volume change
≥ 2 ms [D]; auto-increment (F.021504-9) would write both volume registers in one 7-byte frame (≈ 120 µs of bus time saved, ≈ 140 µs with the measured overhead, A2.15.02 O.021502-3).
Today a volume change of two registers costs 2 × 163-165 µs [M F.021504-13].

**D4. Reads during music.** Each DAC read is ≈ 0.2 ms of I2C traffic [M F.021504-13] on the bus whose every write changes the analog
path; C-16 settles that reads happen only at level changes, before unmute and in silence. A 500 ms status poll during playback,
as munix@8e4d7b4's player did (F.A21504-1), costs ≈ 0.4 ms/s of bus time and ≈ 0.04 % of core A [D] — cheap, but a periodic read during music, which C-16 excludes (**MUNIX, fixed in main (4133902)**).

**D5. A gated controller reads as "configured".** A gated I2C controller keeps and returns its last register values while writes
vanish [F.A21504-3]: reading CLKDIV back after writing the *same* value proves nothing; only a read-back that differs from the reset
value and from the previous value proves the clock is on [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021504-1 | I2C1 reaches the DAC's level, clocking and power-down order; I2C0 reaches the wall clock; each bus needs one owner, and I2C2 has none | D1 | 0 | hearing harm (wrong level); wrong time | SETTLED (forced by F.021504-1/-2) | C7.09 level and safety (I2C1); C3 time service (I2C0); C1.01.14 |
| R.021504-2 | Selecting I2C2 route C takes POWERHOLD and PLAYON; I2C0 route B takes the Bluetooth UART pins: those route values are forbidden on this board | D1 | 0 at run time; a build-time pin-table check | the player switches off; RTC traffic into the module | SETTLED (forced by F.021504-5/-6) | C13 builder pin table; C1.01.14 |
| R.021504-3 | One write to the DAC's volume registers can move the output to full level at once (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the single writer of those registers must cap the value and the rate | F.021504-10 | ~8 B · ~20 B · one compare per write | a sudden 0 dB output (a sudden level jump) | SETTLED (forced by F.021504-10) | C7.09.01 volume path; C7.09.02 start limit mechanism (values are D1's) |
| R.021504-4 | Muxing the I2C1C pads to JTAG1 exposes core B's debug port and cuts the DAC off (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | D2 | 0 | core-B debug port exposed; the DAC is cut off | SETTLED (forced by F.021504-4) | C11.01.01 SWD/JTAG |
| R.021504-5 | The RTC's STOP bit freezes time while off and its VL bit reports a supply loss; neither is visible without reading them at boot | F.021504-11 | ~8 B · ~40 B · one 2-byte read at boot | frozen or implausible time | WORKING (RTC map [S rel]) | C3 time service; A2.17.01 |
| R.A21504-1 | A gated controller keeps old values and drops writes without a fault; its set-up is proven only by reading back a written value that differs from the reset and previous values | D5, F.A21504-3 | 0 B · ~8 B · 1 APB load per set-up | a silently unconfigured bus (e.g. SCL at the reset divider) | SETTLED (forced by REC:T22) | B5.01.09 door op 9 (I2C init and re-time) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021504-1 | the DAC within t_PUD after GPIO2_2 release | NAK on the address: wait ≥ 1.5 ms before the first transaction | — |
| E.021504-2 | the RTC's STOP bit found set at boot | time froze while off: clear STOP, mark the time untrusted | — |
| E.021504-3 | a console wanted on UART0A | excludes the DAC (shared pads) | — |
| E.021504-4 | the RTC's alarm/timer drives its INT low | the effect on the SoC is unknown (wiring unknown) [U] | T.A2.531-C |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021504-1 | Keep I2C1 open for the session (no open/close per access) | ≥ 1 ms per DAC access against stock | ~4 B · 0 · −1 ms per access · 0 | high | — | adopted, built @ munix@8e4d7b4 (C1.01.14) |
| O.021504-2 | CS43198 auto-increment for consecutive registers (≤ 32 bytes per phase) | ≈ 120-140 µs per volume change (A2.15.02 O.021502-3) | 0 · ~8 B · −1 transaction · 0 | high | — | open: C7.09.01 volume path |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021504-1 | the listener's hearing | a write on the DAC's bus that sets its volume registers to full level (a jump from e.g. −30 dB to 0 dB) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | a read-back of the volume registers at each level change (C-16: event-triggered, not periodic) | electrically yes; physiologically not necessarily | I2C1 single owner and kernel-only; the driver's level limit; rate and start caps (C7.09) |
| C.021504-2 | DAC operation | CS43198 clocking/power registers (PDN, MCLK source, ASP) wrong: loss of clock with the output on can wedge it; a wrong rate → wrong pitch/noise | NAKs, status registers read at the next level change or in silence | silence (GPIO1_4 low), GPIO2_2 cycle, t_PUD ≥ 1.5 ms, re-init | as above |
| C.021504-3 | wall time | the RTC's control_status_1 bit 5 STOP set → time freezes while off (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | time does not advance across a power cycle; VL not set | clear STOP; the lost time is gone | I2C0 kernel-only; STOP check at boot |
| C.021504-4 | wall time | RTC time registers 0x02-0x08 written (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | a date before the build date | the owner sets the time | plausibility window |
| C.021504-5 | RTC current / INT line | CLKOUT, alarm, timer registers | — | rewrite | kernel-only |
| C.021504-6 | power (player off) | the I2C2C route selected with GPIO2_6 | — | none (power lost) | R.021504-2 |

## 8. Protection and security
- I2C1 controls the analog output level and the DAC's power state: code reaching it could produce a sudden 0 dB output (hearing harm,
  C11.05.01), mute the player, or wedge the DAC (denial of service) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. I2C0 controls the wall clock (a rollback defeats time-based logic
  such as certificate or update expiry, or app trial periods) and the RTC oscillator (STOP) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Containment: I2C0-2 and their aliases
  kernel-only in the checker/VM; no I2C pass-through interface; the RTC only through the time service with plausibility rules.
- Physical access: an attacker (or a probe) on the board's I2C pads or test points drives the DAC or the RTC directly; the SoC cannot prevent it (**hardware**: no software can fix it).
  The DAC's critical registers are verified at each level change and before unmute (C-16), and the RTC is never trusted beyond a
  plausibility window.
- JTAG1 on the I2C1C pads: R.021504-4 (C11.01.01). Weakest path: kernel bugs and core-B code. Persistence: the RTC keeps a planted time
  while its backup supply lasts.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021504-1 | T.A2.531-C (board continuity): the RTC's INT/CLKOUT wiring | unconnected or to a GPIO | — | E.021504-4 |
| Q.021504-2 | T.A2.532-H (document search): the AT85163S maximum SCL | 400 kHz | lower: keep 200 kHz | A2.15.02 O.021502-2 |

## 10. Cross-links
- Up: [A2.15.01 I2C controllers (I2C0-2)](01-block.md) — routes and the route select; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — the route fields; [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md) and [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) — the DAC; [A3.15.01 AT85163S RTC: identity and registers](../../board/15-at85163s-rtc/01-identity-and-registers.md) — the RTC and its relatives' register map; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — what a gated access does.
- Down: C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — the level limit and the event-triggered reads (C-16); C7.09.02 Start limit mechanism: the start clamp and the crash flag — the start cap's mechanism; C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences — the DAC contract; C1.01.35 Clock chip (AT85163S on I²C bus 0) — the RTC contract; C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit — hearing harm; [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](../../startup/07-door-operations/09-i2c-init-recover.md) — I2C init with read-back.
- Sideways: [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](03-bus-recovery.md) — the DAC power-cycle path; [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) — time plausibility; [A2.14.03 Unused UARTs and the serial consoles](../14-uart/03-unused-uarts-and-consoles.md) — UART0A on the same pads.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch22.5; RK-DS-1.8 pin table (balls A1, A2, C1, C2, D5, E5).
- CS43198-DS (via A3.01.03); PCF8563-11.1 § 8 ([S rel] for the RTC map).
- MUNIX@8e4d7b4: services/player/player.c, drivers/cs43198/cs43198.c, soc/rknanod/i2c/i2c.c.
- STOCK-V1.7.8 (route table, DAC write, RTC read/write). REC:M7a-M7d, REC:T22 (2027-01-01), REC:T24.
