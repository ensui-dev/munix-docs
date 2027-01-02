# A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)

> A3.01.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** through which pins does software reach the DAC, at what levels and timings, and what must never be done to them?
**Answer:** control is I2C1 route C (GPIO2_13 SCL, GPIO2_12 SDA) at 7-bit 0x33; audio is I2S1A (GPIO1_1 LRCK, GPIO1_2 SCLK,
GPIO1_3 SDO → SDIN1) with the DAC as slave; MCLK comes from its own crystal, not from GPIO1_0. The DAC's whole digital interface
(SCL, SDA, SCLK1, LRCK1, SDIN1, XTI) sits in its **VL domain, 1.66-1.94 V; the pins' recommended range is −0.3 V to VL + 0.3 V and
the absolute limit is ±10 mA of input current per pin**, while the SoC side very likely swings 0-3.3 V. So a level translator (U9
`4576`, candidate) is expected; which of three cases holds is a board fact in [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md), settled by
T.03.001-C. RESET, INT and HP_DETECT sit in the VP domain.
**Status:** pin map and limits SETTLED (data sheet, stock, measured); the level-translation case WORKING (translator) until T.03.001-C.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030102-1 | I2C1C: SCL = GPIO2_13 (ball C1), SDA = GPIO2_12 (ball C2); these pins are also UART0A TX/RX and JTAG1 TCK/TMS, so neither is usable while the DAC is in use | [V DS1.8 Table 2-2 p. 20 (balls C1, C2 and their functions); V stock V1.7.8 (the DAC set-up opens I2C route C)] | `DS:RKNANOD-1.8` · `STOCK:V1.7.8` · `NOTES:spec-audio` · `BOARD:recon` |
| F.030102-2 | Stock runs the DAC bus at 400 kHz; the device answered reliably at 100 kHz in REC:M7a | [V stock V1.7.8; M REC:M7a 2026-11-30] | `STOCK:V1.7.8` · `REC:M7a` · `NOTES:spec-audio` |
| F.030102-3 | DAC I2C slave limits (VL = 1.8 V, TA = +25 °C): f_SCL ≤ 1000 kHz (Fast Mode Plus); rise ≤ 300 ns in Fast Mode, ≤ 120 ns in FM+; pull-up R_P ≥ 350 Ω; C_B ≤ 400 pF at ≤ 400 kHz, ≤ 340 pF at 1 MHz; spike filter 50 ns; t_PUD (RESET released → first I2C) ≥ 1500 µs; switching RCO ↔ MCLK_INT needs ≥ 150 µs before the next I2C access | [V DS1156F2 Table 3-20 p. 23] | `DS:CS43198` |
| F.030102-4 | Control frame: chip address, 3 MAP bytes (register address high/mid/low), a control byte (bit 0 auto-increment, bits 2:1 access size, 0 = 8 bit), then data. Stock sends control byte 0x01 and one data byte per transaction; a read = 4 header bytes + STOP, then a 1-byte read | [V DS1156F2 § 4.12, Table 4-13 p. 52; V stock V1.7.8] | `DS:CS43198` · `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030102-5 | Each stock register access opens and closes the I2C controller: ~0.15 ms on the wire at 400 kHz plus driver overhead; stock stops talking to the DAC after 2 failed writes | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030102-6 | A NAK leaves the SoC's I2C controller unusable until the block is reset | [M REC:M7a 2026-11-30] | `REC:M7a` · `NOTES:spec-audio` |
| F.030102-7 | I2S1A: CLK/MCLK GPIO1_0 (ball at row G, column 1), LRCK GPIO1_1 (J3), SCLK GPIO1_2 (H1), SDO GPIO1_3 (J2), mux 1; DAC pins: SCLK1 = 34, LRCK1 = 38, SDIN1 = 2, XTI/MCLK = 37, XTO = 36, CLKOUT = 33 | [V DS1.8 Table 2-2 p. 21-22 (balls); V DS1156F2 Table 1-1 p. 6-7 (DAC pins); V stock V1.7.8 (I2S1 on route A, master)] | `DS:RKNANOD-1.8` · `DS:CS43198` · `STOCK:V1.7.8` · `BOARD:recon` |
| F.030102-8 | DAC serial port in slave mode: SCLK ≤ 24.58 MHz, SCLK high/low ≥ 16 ns, SDIN set-up 10 ns, hold 5 ns | [V DS1156F2 Table 3-18 p. 21-22] | `DS:CS43198` |
| F.030102-9 | The frame used: 64 SCLK per frame (2 × 32-bit slots, 24 significant bits left-justified); SCLK 2.8224 MHz at 44.1 kHz … 12.288 MHz at 192 kHz | [V DS1156F2 § 4.8 p. 39-46; V stock V1.7.8; D SCLK = 64 · fs] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030102-10 | VL (logic, I/O supply) recommended 1.66-1.94 V, absolute maximum 2.33 V; VD, VA, VCP also 1.66-1.94 V. The VL domain holds ADR, SCL, SDA, SCLK1, LRCK1, SDIN1, SCLK2/LRCK2/SDIN2, CLKOUT, XTI/MCLK, XTO | [V DS1156F2 Table 3-2 p. 12, Table 3-3 p. 13, Table 1-1 p. 6-7] | `DS:CS43198` |
| F.030102-11 | VL-domain pins: −0.3 V to VL + 0.3 V is a **recommended operating condition** ("functional operation is guaranteed within these limits"; the over/under-voltage is "limited by the input current"). The **absolute maximum** table gives only the input current, ±10 mA per pin (any pin except supplies), and the supplies' −0.3 to 2.33 V | [V DS1156F2 Table 3-2 p. 12 with notes 1 and 3; Table 3-3 p. 13 with note 1] | `DS:CS43198` |
| F.030102-12 | RESET (pin 28), INT (27) and HP_DETECT (22) are in the VP domain (VP 3.0-5.25 V; 3.3-5.25 V with HV_EN = 1). The data sheet gives no VIH for RESET (Table 3-11 lists only VL logic and HP_DETECT levels); a RESET low pulse must last ≥ 1000 µs | [V DS1156F2 Table 1-1 p. 6-7, Table 3-2 p. 12, Table 3-11 p. 19; the missing VIH read in Table 3-11] | `DS:CS43198` · `BOARD:recon` |
| F.030102-13 | The SoC's I2S1A pins are in IO domain IO2 with the microSD bus; the DAC's I2C pins on the SoC side are in the PMU domain (with POWERHOLD, PLAYON, the Bluetooth UART and the RTC bus); microSD without CMD11 needs IO2 = 3.3 V, so the I2S1A outputs swing 0-3.3 V | [V DS1.8 Table 2-2 p. 20-22 (domain column); D for the 3.3 V swing] | `DS:RKNANOD-1.8` |
| F.030102-14 | SoC digital GPIO input at 3.3 V supply: VIH min 2.0 V for a non-Schmitt input; Schmitt Vt+ 1.36 / 1.6 / 1.86 V and Vt− 0.93 / 1.09 / 1.3 V (min/typ/max); the data sheet does not say which input type the I2C1C pads use | [V prelim DS1.8 Table 3-3 p. 35-36] | `DS:RKNANOD-1.8` |
| F.030102-15 | U9 `4576 / 2610U`, QFN-16, sits between Y2 and U4: candidate SoC ↔ DAC level translator (4 channels fit SCLK, LRCK, SDIN + one) | [M board photo (marking, position); role U] | `BOARD:recon` |
| F.030102-16 | The DAC's INT pin wiring to the SoC is unknown; MUNIX polls status registers instead | [U wiring; V munix@8e4d7b4:drivers/cs43198/cs43198.c ("nothing is wired, status is polled")] | `CODE:munix@8e4d7b4` |
| F.030102-17 | The data sheet's "off" power figure assumes the clock and data lines held low and RESET low | [V DS1156F2 Table 3-17 note 1 p. 21] | `DS:CS43198` |
| F.030102-18 | The first ID read after the stock power-up order timed out once; later reads after a controller reset worked | [M REC:M7a 2026-11-30 run R1] | `REC:M7a` |

The power-up rules that bind these pins live in [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md): F.A30104-1 (RESET asserted at least once after VP
first comes up) and F.A30104-2 (VD switched on together with VL and VA). With VD off, a high line feeding VL through its pin breaks the second.

## 3. Derivation
**D1. Direct connection would overstress the DAC (why a translator is expected).** Assumptions: I2S1A high = 3.3 V [D F.030102-13];
VL = 1.8 V [V F.030102-10]; clamp diode ≈ 0.6 V [S]; SoC driver resistance a few tens of Ω [U]. A 3.3 V high is 1.2 V above the
recommended VL + 0.3 V, so functional operation is no longer guaranteed [V F.030102-11]; the damage limit is the current: clamp current ≈
(3.3 − 1.8 − 0.6) V / R_out ≈ 10-30 mA per pin, at or beyond the ±10 mA absolute maximum [D]. So one of: (A) a translator (U9), (B) VL
fed from 3.3 V (beyond its 2.33 V absolute maximum: unlikely), (C) series resistors (e.g. 1 kΩ: ≈ 0.9 mA into VL; works, but back-powers
VL when the DAC is off, which also breaks "VD with VL and VA" of F.A30104-2). The board fact and its test live in
[A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md) (T.03.001-C). Breaks if IO2 is 1.8 V (T.03.004-B).

**D2. I2C high level: out of spec if the pull-ups go to 1.8 V.** With 1.8 V pull-ups the SoC reads a 1.8 V high. Its data sheet gives
VIH ≥ 2.0 V for a non-Schmitt input and Vt+ up to 1.86 V for a Schmitt input [V prelim F.030102-14]; which type the I2C1C pads are is not
stated. A 1.8 V high is below both guaranteed thresholds, so it is **out of spec** in either case; it works with typical parts (Vt+ typ
1.6 V), without a guarantee [D]. If the pull-ups go to 3.3 V, the DAC's SDA/SCL see 3.3 V: clamp current ≈ (3.3 − 2.4) V / 4.7 kΩ ≈
0.2 mA, within ±10 mA but outside the recommended VL + 0.3 V, and it back-powers VL [D]. Measured: reliable at 100 kHz [M] and stock runs
400 kHz [V stock V1.7.8]; a marginal level would show sporadic errors, not the single timeout of F.030102-18. Ends with the measured pull-up rail
(T.03.007-W).

**D3. I2S timing margin is large.** At 192 kHz the SCLK half period is 40.7 ns; after 10 ns set-up + 5 ns hold, 25.7 ns of eye remains;
board traces of a few cm add < 1 ns [D]. A translator adds its propagation skew (typically a few ns [S]) to SCLK and SDIN alike, so the eye
stays > 15 ns [D]. Signal integrity is not a software concern at any rate the SoC can make (≤ 192 kHz [V TRM V1.0 ch. 1 feature list
p. 14-15]).

**D4. Cost of one register access.** One write = 1 address + 3 MAP + 1 control + 1 data byte = 6 bytes × 9 bits = 54 bits ≈ 135 µs at
400 kHz; a read = 5 header bytes + STOP + address + 1 data ≈ 7 bytes ≈ 160 µs on the wire [D]. Measured with controller overhead: a write
163-165 µs, a read 201-216 µs [M REC:T22 2027-01-01 page 9]. At 1 MHz (FM+, allowed by the DAC) the wire time would drop to ~54 µs, but
FM+ needs rise ≤ 120 ns, which unknown pull-ups may not meet [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030102-1 | The DAC interface is its own voltage domain. Until T.03.001-C, software must never mux GPIO1_0-1_3 or GPIO2_12/13 to a push-pull function that drives high while the DAC is powered down; the I2C pins stay open-drain I2C or inputs | D1, F.030102-11, F.030102-17, F.A30104-2 | 0 · 0 (pin-table entries) · 0 · 0 | clamp current into an unpowered VL: half-powered DAC, latch-up risk, leakage; a supply-order violation | WORKING |
| R.030102-2 | Leave the SoC's internal pull-ups on GPIO2_12/13 as they are until T.03.001-C; if the bus pull-ups turn out to go to 1.8 V, the internal pulls must be off while I2C owns the pins (each would feed ≈ 37 µA through 41 kΩ into VL) | D2, F.030102-14 | 0 · one GRF write · 0 · saves ≈ 37 µA per pin in that case | a small standing current into VL | WORKING |
| R.030102-3 | If T.03.001-C finds no translator (case B or C): I2C1 at most 100 kHz, I2S stopped and its pins low whenever the DAC is off, and the board recorded as out of spec | D1, D2 | 0 · 0 · a set-up ≈ 4× longer (≈ 28 ms of I2C instead of ≈ 7 ms) · 0 | continuous overstress | WORKING (conditional on T.03.001-C) |
| R.030102-4 | DAC I2C at ≤ 400 kHz; no I2C transaction across a pclk change | F.030102-2, F.030102-3, D4; [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md) | 0 · 0 · 0 · 0 | corrupted frames; a lost write to a safety register | WORKING |
| R.030102-5 | After GPIO2_2 high, no I2C access for ≥ 1.5 ms (t_PUD); after an MCLK-source switch, none for ≥ 150 µs | F.030102-3 | 0 · 0 · 1.5 ms per power-up, 150 µs per source switch · 0 | NAK → SoC I2C controller stuck until reset (F.030102-6) | SETTLED (forced by F.030102-3) |
| R.030102-6 | On any NAK or timeout the SoC I2C block must be reset before the next access (F.030102-6); a failure that persists must end with the output silenced and the DAC left alone, not with endless retries. How many retries, and how the failure is reported, is a choice (choice: C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences); stock gives up after 2. Silencing: GPIO1_4 low on the wired path; on the Bluetooth path the module's gate must close as well (GPIO1_4 low is no mute there, [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md)) | F.030102-5, F.030102-6, F.030102-18 | ≈ 4 B counter · ≈ 100 B code [E] · one block reset (µs) per failure · 0 | a wedged bus blocks every later safety write | WORKING |
| R.030102-7 | GPIO1_0 stays a GPIO (not I2S1A MCLK): the DAC does not need it (F.030101-9) and the board uses the pin for the charger | F.030101-9; [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) | 0 · 0 · 0 · 0 | unknown side effect on charging; 0.6-1.2 mA of switching current and a 22.6/24.6 MHz emitter [S] | SETTLED (forced by F.030101-9) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030102-1 | DAC powered down while a controller transaction runs | controller reports NAK; driver resets the block (R.030102-6); with a translator, SDA may float to the SoC-side pull-up | T.03.117-W |
| E.030102-2 | A debug build wants UART0A or JTAG1 | not while the DAC is in use (shared pins) | none (rule) |
| E.030102-3 | SoC reset while the DAC is on | GPIO2_2 and the I2S pins fall to their pull-downs: a power-down without the pop-free order; a click is possible if the amplifier enable did not fall first (the order at ns scale is undefined) | T.03.123-W |
| E.030102-4 | The USB DAC hand-over while the DAC is powered | I2S1 stopped and I2C1 idle whenever GPIO0_14 = 0 (the ALC5686 could master its own I2C/I2S) | T.03.136-E |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030102-1 | Keep the I2C controller open for a batch of register writes instead of open/close per access (the stock habit) | a set-up of ~40 accesses shrinks by the per-access driver overhead (not measured) | 0 · 0 · saves the overhead · 0 | medium | R.030102-4 | C1.01.14 I2C: transactions for named devices |
| O.030102-2 | Auto-increment (control byte bit 0) for contiguous registers (e.g. the 8 ASP N/M bytes 0x040010-17) | 7 × 5 header bytes saved ≈ 0.8 ms per set-up at 400 kHz [D] | 0 · ≈ 20 B code [E] · saves ≈ 0.8 ms · 0 | high (DS § 4.12) | none | C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences |
| O.030102-3 | 1 MHz FM+ | 2.5× shorter wire time | 0 · 0 · saves ≈ 60 % of wire time · 0; risk: rise ≤ 120 ns unproven | low | T.03.007-W | C1.01.14 I2C: transactions for named devices |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030102-1 | a register value | I2C has no CRC: a bit flip in a write (ESD, marginal level) stores a wrong value | read-back compare ([A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md)) | mute, re-write | R.030102-4, read-back |
| C.030102-2 | the DAC's VL rail state | back-powering through I2S/I2C pins while the DAC is off | DAC answers wrongly or not after power-up | GPIO2_2 low with all inputs low, then full set-up | R.030102-1 |
| C.030102-3 | the SoC I2C controller state | NAK or stuck SDA | timeout | block reset; 9 SCL pulses + STOP (bus clear, [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md)) | R.030102-5, R.030102-6 |

## 8. Protection and security
Any K3 native code can drive I2C1 and the I2S pins (C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix). Electrical
self-harm within its reach: muxing the I2S pins push-pull high into an unpowered DAC (back-powering, R.030102-1) or driving GPIO1_0 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).
Defence: the pin driver refuses directions and functions not listed for a pin in the board file; cost: a table lookup per mux change.
Residual: K3 can bypass the pin driver by storing to GRF directly (no MPU). The damage is electrical stress, not a persistent change: the
DAC keeps nothing across a power cycle. Bytes read from the DAC (status, ID) are untrusted input and parsed with bounds, though the DAC is
not an attacker in any class.

> ⚠ **Can make the player unusable for good:** I2S pins driven high into an unpowered DAC push current through its input clamps into its rail (back-powering), and GPIO1_0 driven against the charger fights its driver; both can damage the chips. Only native code built into the image reaches the pins this way.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Translator between SoC and DAC? | T.03.001-C | open from ball H1 to pin 34, both reach U9 | direct continuity | R.030102-1..3 |
| GPIO2_2 to RESET (pin 28) or to a regulator EN? | T.03.002-C | regulator EN | RESET directly: the VIH-in-VP question (F.030102-12) | [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) |
| IO domain voltages | T.03.004-B | 3.3 V on VCC_2 and VCC_PMU | any 1.8 V domain | D1, D2 |
| I2C pull-up rail, strength and rise time on I2C1C | T.03.007-W | < 300 ns | ≈ 1 µs | R.030102-2, R.030102-4, O.030102-3, D2 |
| Is INT wired to a SoC pin (F.030102-16)? | T.03.032-C (the route continuity extended with pin 27) | not wired | wired: an event line replaces polling | C7.09.04 Electrical quiet: no periodic I2C while music plays |
| Which input type (Schmitt or not) do the I2C1C pads use (F.030102-14)? | T.03.007-W (the same scope run, with a slow ramp on SDA) | Schmitt: switching near 1.6 V | switching near 1.4 V without hysteresis | D2's margin |

## 10. Cross-links
- [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md) — the board's three level cases and the translator test.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — every SoC pin's board role.
- [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](../../physics/04-buses-and-signals/04-open-drain-and-i2c.md) — the physics of the bus levels.
- [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../../physics/04-buses-and-signals/09-back-powering.md) — why a high line feeds an unpowered chip.
- [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../../chip/06-grf/06-io-domains.md) — the SoC's IO domains and their voltages.
- C1.01.14 I2C: transactions for named devices, C1.01.19 Sound port (I2S1), C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences — the driver interfaces that obey these limits.
- [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](../../chip/23-i2s/02-framing-and-formats.md) — the SoC side of the I2S frame.
- [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) — supply and reset order.
- [A3.01.05 CS43198: clocking and sample rates](05-clocking-and-rates.md) — clocks and rates.
- [A3.00.09 Signal integrity](../00-board/09-signal-integrity.md) — edges and traces on the board.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public) |
