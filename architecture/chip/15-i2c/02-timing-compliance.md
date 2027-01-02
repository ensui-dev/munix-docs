# A2.15.02 I2C timing: SCL generation and specification compliance

> A2.15.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How SCL is generated and whether the settings meet the I2C specification. SCL = pclk / (8·(L+1+H+1)) with t_LOW = 8·(L+1)/pclk and
t_HIGH = 8·(H+1)/pclk; every APB clock change changes SCL unless CLKDIV is recomputed. Today's even split at pclk 25 MHz / 400 kHz gives
t_LOW = **1.28 µs < 1.3 µs** (the Fast-mode minimum, −1.5 %); the stock split does the same at 75 MHz. It is harmless for the CS43198 (a
Fast-mode Plus part, t_LOW ≥ 0.5 µs) but wrong for any Fast-mode-only slave; a split driven by the specification (L+1 = 5, H+1 = 3 at
25 MHz) gives the same 390.6 kHz compliantly. At the planned pclk 36 MHz (PV-36) and 24 MHz both splits give 375 kHz with t_LOW 1.33 µs:
compliant. Rise time: the internal pull-ups alone (41-50 kΩ) cannot meet 300 ns, yet 390 kHz works on every unit, so external pull-ups
of ≲ 10 kΩ exist. The controller caps the bus at 400 kHz. Status: formula SETTLED; non-compliance derived; SCL monitoring [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021502-1 | t_LOW = 8·(L+1)/pclk, t_HIGH = 8·(H+1)/pclk, f_SCL = pclk/(8·(L+1+H+1)) (L = CLKDIVL, H = CLKDIVH); plus rise and fall times on the wire | [V] | RK-TRM-1.0 ch22.3.2 item 1, CLKDIV |
| F.021502-2 | Whether the controller monitors SCL (counts t_HIGH from the real rising edge, as masters that support stretching must) is not documented | [U] | test T.A2.526-W |
| F.021502-3 | Fast mode: t_r ≤ 300 ns, t_LOW ≥ 1.3 µs, t_HIGH ≥ 0.6 µs; Standard mode t_r ≤ 1000 ns, t_LOW ≥ 4.7 µs, t_HIGH ≥ 4.0 µs; C_b ≤ 400 pF; t_r(30-70 %) = 0.8473·R_p·C_b; minimum R_p = (3.3 − 0.4)/3 mA = 967 Ω | [S UM10204 § 7.1, table 10] | NXP UM10204 |
| F.021502-4 | The CS43198's control port is a Fast-mode Plus interface (≤ 1 MHz, t_LOW ≥ 500 ns, t_HIGH ≥ 260 ns, 50 ns spike suppression, t_PUD ≥ 1.5 ms after RESET release, input levels relative to its VL); its one home is the chip page | [S → A3.01.02] | A3.01.02 (CS43198 interfaces); CS43198-DS tables 3-11, 3-20 |
| F.021502-5 | The RKNanoD caps the bus at 400 kHz | [V] | RK-TRM-1.0 ch22.1.1 |
| F.021502-6 | The pads have default internal pull-ups ("up" for GPIO2_B2..B5); the value is not in the datasheet (~41 kΩ in one reading, "tens of kΩ" in another) | [V pin table] + [U value] | RK-DS-1.8 pin table |
| F.021502-7 | The DAC answers at 400 kHz requested (390.6 kHz) throughout the audio test runs; stock runs the DAC bus at 400 kHz on every unit in the field | [M REC:M7a-M7d, REC:T22, REC:T24]; [V stock V1.7.8] | REC:M7a..M7d; STOCK-V1.7.8 |
| F.021502-8 | SCL and SDA idle high on both buses at image entry with the DAC unpowered: the pull-ups sit on a rail not switched by GPIO2_2 | [M REC:M7a R2] + [D] | REC:M7a |
| F.021502-9 | The pull-up voltage (3.3 V vs the CS43198's VL, 1.8 V in its test conditions) is not traced | [U] | A3.00.08 (voltage domains); test T.A2.528-C |
| F.021502-10 | Stock's speed routine: div = ⌈pclk_kHz/(8·kHz)⌉; L = ⌊(div − 2)/2⌋, H = ⌈(div − 2)/2⌉ → H ≥ L (the opposite of what Fast mode needs); it recomputes at every open | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021502-11 | Today's split: div = ⌈pclk/(8·scl)⌉ (never faster), H+1 = div/2, L+1 = the rest (the low phase gets the odd count); the player opens the DAC bus at 400 kHz, once, from the pclk of that moment; both core-A states keep pclk = 25 MHz | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2c/i2c.c, services/player/player.c, soc/rknanod/coreclk/coreclk.c |
| F.021502-12 | Stock: RTC read at 200 kHz, RTC write at 100 kHz, DAC at 400 kHz; the stock APB is 75 MHz in the computed cases | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021502-13 | Measured per part on the DAC bus (the middle one of 32 tries each): at 375 kHz START and STOP 4.13 µs each, one byte 29.79 µs, six bytes 156.29 µs, so 25.3 µs for each further byte (9 bit times are 24.0 µs); mode 01 without a register byte 55.0 µs (two bytes), with one register byte 110.92 µs (four bytes and a second START). At 100 kHz: START 6.88 µs, STOP 9.17 to 9.63 µs, one byte 99.0 µs, six bytes 548.17 µs | [M REC:T43, one unit] | REC:T43 |
| F.A21502-1 | The CS43198 read with a preamble is an aborted write — address (W), three MAP bytes, the control byte, **STOP**, then **START**, address (R), data — not a repeated START; today's driver reads exactly so (a 5-byte write, then a separate read transaction) and keeps whichever controller read form answers | [V CS43198-DS § 4.x Fig. 4-31] + [V munix@8e4d7b4] | CS43198-DS Fig. 4-31; MUNIX@8e4d7b4 drivers/cs43198/cs43198.c |

## 3. Derivation
**D1. Settings table** [D from F.021502-1, F.021502-10/-11]:

| pclk | Policy | L+1 / H+1 | f_SCL | t_LOW / t_HIGH | Fast-mode t_LOW ≥ 1.3 µs? |
|---|---|---|---|---|---|
| 25 MHz | today (even split, 400 kHz) | 4 / 4 | 390.6 kHz | 1.28 / 1.28 µs | **no (−1.5 %)** |
| 25 MHz | spec-driven | 5 / 3 | 390.6 kHz | 1.60 / 0.96 µs | yes |
| 36 MHz | PV-36, either split (div 12) | 6 / 6 | 375 kHz | 1.33 / 1.33 µs | yes |
| 24 MHz | T-144 at 48/24, or the loader-era pclk (div 8) | 4 / 4 | 375 kHz | 1.33 / 1.33 µs | yes |
| 75 MHz | stock, 400 kHz (DAC) | 12 / 12 | 390.6 kHz | 1.28 / 1.28 µs | no |
| 75 MHz | stock, 200 kHz (RTC read) | 23 / 24 (H ≥ L) | 199.5 kHz | 2.45 / 2.56 µs | yes |
| 75 MHz | stock, 100 kHz (RTC write) | 47 / 47 | 99.7 kHz | 5.01 / 5.01 µs | yes (Standard needs 4.7 / 4.0) |

Spec-driven split: L+1 = ⌈1.3 µs·pclk/8⌉, H+1 = max(⌈0.6 µs·pclk/8⌉, ⌈pclk/(8·f_max)⌉ − (L+1)) [D]; at 25 MHz: 5 / 3, CLKDIV =
0x00020004; at 36 MHz: 6 / 6 (CLKDIV 0x00050005). What breaks it: a controller that does not monitor SCL stretches nothing and the
real period = the counted period + t_r + t_f (T.A2.526-W).

**D2. Rise time forces external pull-ups.** Internal pull-ups only: 41 kΩ × 30 pF × 0.8473 = **1.04 µs**, or 50 kΩ × 20 pF × 0.85 =
850 ns: outside Fast mode and at the Standard limit [D]. Stock's 400 kHz works on every unit [F.021502-7], so external pull-ups
≲ 10 kΩ exist on the DAC bus (300 ns at 30 pF needs R_p ≤ 11.8 kΩ) [D]. Their rail is open [F.021502-9].

**D3. Effect of an APB change.** f_SCL ∝ pclk for a fixed CLKDIV [D]. From 25 to 36 MHz without recompute (today's CLKDIV at PV-36):
DAC bus 562 kHz (inside the CS43198's 1 MHz, above the 400 kHz class of an RTC) [D]. From 25 to 50 MHz: 781 kHz [D]. From 36 to 25
(the way back) with PV-36's CLKDIV: 260 kHz, slower and compliant [D]. A transaction straddling a pclk change changes the timing of a
half-finished byte [D]. CLKDIV (0, 0) gives pclk/16 = **1.56 MHz** at 25 MHz — above both slaves' limits: misread bits, a slave may
misinterpret an address or write a wrong register [D].

**D4. Transaction times at 390.6 kHz (2.56 µs per bit)** [D]:

| Transaction | Bytes | Bit times (incl. START, STOP) | Time |
|---|---|---|---|
| DAC register write: address + MAP(3) + control + value | 6 | 6·9 + 2 = 56 | **143 µs** |
| DAC register read with preamble: address W + MAP(3) + control, STOP, START, address R + 1 data | 7 | 7·9 + 4 = 67 | **171 µs** |
| RTC read of 9 registers at 200 kHz (stock) | 12 | 110 | 550 µs |
| RTC read of 9 registers at 390.6 kHz | 12 | 110 | 282 µs |

Measured end to end at pclk 25 MHz with CLKDIV 0x00030003 (390.6 kHz): a register write 163-165 µs, a read 201-216 µs [M REC:T22
2027-01-01 item 9] — the derived bus times plus the driver's START/STOP polling and the gap between the preamble and the read. Timed per part (F.021502-13, REC:T43):
at 375 kHz START and STOP take 4.13 µs each and each byte after the first 25.3 µs, ≈ 1.3 µs more than its nine bit times. At
375 kHz (PV-36) each bus time grows by 4 %: 149 / 179 µs [D]. Plus software: today's driver polls START/STOP (a few APB accesses per
µs) and parks through the data phase; stock adds 1 ms per access (its open routine's reset delay): a volume change of two registers
costs ≥ 2 ms of blocking main-loop time in stock [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021502-1 | An even split at 400 kHz from pclk 25 or 75 MHz violates Fast mode's t_LOW by 1.5 %; a Fast-mode-only slave needs L+1 = ⌈1.3 µs·pclk/8⌉ (25 MHz: CLKDIV = 0x00020004) | D1 | 0 (a different constant) | a non-compliant bus for Fast-mode-only slaves | WORKING (T.A2.527-W confirms on the DAC) | C1.01.14 i2c contract; B5.01.09 door op 9 (re-time) |
| R.021502-2 | SCL scales with pclk for a fixed CLKDIV: a pclk change needs a CLKDIV recompute with the bus idle, or pclk held; no transaction may straddle it | D3 | ~40 B · a recompute + 1 store per pclk change; 0 while pclk is held (PV-36) | SCL up to 2× fast; broken byte timing | SETTLED (forced by F.021502-1) | C4.01.01 clock handler (re-time consumers of pclk); B5.01.09 door op 9 |
| R.021502-3 | CLKDIV values reach 1.56 MHz at pclk 25 MHz; the bus's slowest slave limit must be checked against the computed SCL and the pclk it was computed for kept with it | D3 | 4 B · ~16 B · 0 | wrong-register writes at 1.56 MHz | SETTLED (forced by F.021502-1, F.021502-5) | C1.01.14 |
| R.021502-4 | The controller caps the bus at 400 kHz; the DAC's 1 MHz is out of reach | F.021502-5, D2 | 0 | — | SETTLED (forced by F.021502-5) | C1.01.14 |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021502-1 | pclk changes while a phase runs | forbidden (R.021502-2) | — |
| E.021502-2 | a slave stretches SCL | works only if the controller monitors SCL [U] | T.A2.526-W |
| E.021502-3 | a Fast-mode-only slave added on I2C1 at 400 kHz with today's split | t_LOW violation by 1.5 % | T.A2.527-W |
| E.021502-4 | CLKDIV corrupted to small values | SCL far above limits | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021502-1 | Spec-driven split | compliance at no speed cost | 0 · ~12 B · 0 · 0 | high | T.A2.527-W | deferred: C1.01.14 (moot at PV-36's pclk 36) |
| O.021502-2 | RTC read at 390.6 kHz instead of stock's 200 kHz | 268 µs per read | 0 · 0 · −268 µs · 0 | medium (the RTC class allows 400 kHz [S]) | the RTC's limit (A3.15.01) | open: C1.01.35 rtc chip contract |
| O.021502-3 | CS43198 auto-increment to write both volume registers in one 7-byte frame | ≈ 120 µs of bus time per volume change (one 7-byte frame, 65 bit times = 166 µs, instead of 2 × 143 µs), ≈ 140 µs with the measured per-transaction overhead | 0 · ~8 B · −1 transaction · 0 | high | A3.01.03 (INCR bit) | open: C7.09.01 volume path |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021502-1 | slave registers | SCL above the slave's limit (CLKDIV too small or pclk raised without recompute) → a misread address/data | NAKs, read-back mismatch | re-init the slave | R.021502-2/-3 |
| C.021502-2 | bus timing margin | t_LOW below the specification | intermittent errors on a Fast-mode slave | the spec-driven split | R.021502-1 |

## 8. Protection and security
CLKDIV is safety-relevant only indirectly: an overclocked bus can turn a benign write into a write of a different register (D3).
Containment: the block is kernel-only (A2.15.01 R.021501-6); the init checks the SCL (R.021502-3). Weakest path and persistence: as
A2.15.01 § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021502-1 | T.A2.526-W (scope / logic analyser on the DAC pads): CLKDIV (4, 4), capture SCL during a read | high time 1.28 µs + t_r, period ≈ 2.56 µs + t_r + t_f (SCL monitored) | exactly 2.56 µs regardless of t_r: no SCL monitoring; stretching does not work | F.021502-2, E.021502-2 |
| Q.021502-2 | T.03.007-W: t_r of SDA 30-70 % on both buses (scope, or GPIO edge timing) | ≤ 300 ns | > 300 ns: lower the rate or note the margin | D2 |
| Q.021502-3 | T.A2.527-W (device): run the player with CLKDIV = 0x00020004 for 30 min of volume changes | no NAK, no error | errors: keep (4, 4) for the DAC, (5, 3) only for Fast-mode slaves | R.021502-1 |
| Q.021502-4 | T.A2.528-C (board continuity): the pull-up rail | 3.3 V or VL 1.8 V identified | — | F.021502-9, level domains |

## 10. Cross-links
- Up: [A2.15.01 I2C controllers (I2C0-2)](01-block.md) — phases and registers; [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../04-cru/09-reachable-operating-points.md) — the pclk each point gives; [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) — the DAC's control-port limits; [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) — the pull-up rail question.
- Up (physics): [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](../../physics/04-buses-and-signals/04-open-drain-and-i2c.md) — rise times and pull-ups.
- Down: C1.01.14 I2C: transactions for named devices — the driver contract; [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](../../startup/07-door-operations/09-i2c-init-recover.md) — I2C init and re-time; C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores — pclk consumers re-timed at a regime switch; C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back — volume writes.
- Sideways: [A2.15.04 I2C devices per bus and route](04-devices-per-bus.md) — which slave limits apply; [A3.15.01 AT85163S RTC: identity and registers](../../board/15-at85163s-rtc/01-identity-and-registers.md) — the RTC's bus limit.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch22.1.1, ch22.3.2; RK-DS-1.8 pin table.
- CS43198-DS (DS1156F2) tables 3-11, 3-20, Fig. 4-29..4-31 (via A3.01.02 for the chip facts).
- NXP UM10204 I2C-bus specification [S].
- MUNIX@8e4d7b4: soc/rknanod/i2c/i2c.c, services/player/player.c, drivers/cs43198/cs43198.c, soc/rknanod/coreclk/coreclk.c.
- STOCK-V1.7.8 (speed routine, RTC and DAC access routines). REC:M7a-M7d, REC:T22, REC:T24, REC:T43 (munix docs/t43.md @e578cf4).
