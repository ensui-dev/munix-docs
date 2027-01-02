# A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear

> A1.04.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does an open-drain bus physically allow and forbid, how fast can this board's two I2C buses go, and how does a kernel
get a stuck bus back?
**Answer.** On an open-drain line a 0 is driven and a 1 is a resistor charging the bus capacitance: t_r(30→70 %) = 0.8473·R_p·C_b. Fast mode
needs t_r ≤ 300 ns, so with only the SoC's ≈ 41 kΩ pull-ups (t_r ≈ 1.04 µs at 30 pF) the bus would sit at the Standard-mode limit; stock's
400 kHz works in the field, so **external pull-ups of ≲ 10-12 kΩ exist** on the DAC bus [D]. I2C has no error detection beyond ACK; a slave
cut mid-byte can hold SDA low for ever; the cure is up to **nine SCL pulses, then STOP**. A slave holding SCL low cannot be freed by the
master, and the RKNanoD controller has no timeout, so every phase needs a software timeout. A CS43198 register read is an aborted write +
STOP + START: ≈ 67 bit times = **171 µs** at 390.6 kHz.
**Status:** law [S] (UM10204, not read first-hand); board pull-up values [U] (T.03.007-W); constraints WORKING.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010404-1 | Open-drain line: a 0 is driven, a 1 is the pull-up charging C_b; t_r(30 %→70 %) = 0.8473·R_p·C_b. | [S] (spec not read first-hand) | NXP UM10204 § 7.1 |
| F.010404-2 | Limits: Standard mode t_r ≤ 1000 ns, t_LOW ≥ 4.7 µs, t_HIGH ≥ 4.0 µs; Fast mode t_r ≤ 300 ns, t_LOW ≥ 1.3 µs, t_HIGH ≥ 0.6 µs; C_b ≤ 400 pF; minimum R_p = (V_DD − V_OL)/I_OL = (3.3 − 0.4)/3 mA = 967 Ω. | [S] | UM10204 t10, § 7.1 |
| F.010404-3 | CS43198 control port: Fast-mode Plus (≤ 1 MHz, t_LOW ≥ 500 ns, t_HIGH ≥ 260 ns); R_p ≥ 350 Ω at VL = 1.8 V; spike filter 50 ns; VIH ≥ 0.7·VL = 1.26 V, VIL ≤ 0.3·VL = 0.54 V; SDA VOL ≤ 0.2·VL; t_PUD ≥ 1.5 ms after RESET release; timing stated at TA = +25 °C. (home: [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)) | [V] | CS43198 DS1156F2 t3-11, t3-20 p. 23 |
| F.010404-4 | The RKNanoD I2C controller caps the bus at 400 kHz, supports clock stretching and has **no timeout register**. SCL = pclk / (8·((L+1)+(H+1))): t_LOW = 8(L+1)/pclk, t_HIGH = 8(H+1)/pclk. TRX mode (I2C_CON[2:1] = 01) sends the address (W), the register address from MRXRADDR, then a **repeated START** and the address (R). Whether the controller monitors SCL (counts t_HIGH from the real rising edge) is not documented. (home: [A2.15.01 I2C controllers (I2C0-2)](../../chip/15-i2c/01-block.md)) | [V] / [U] monitoring | RKNanoD TRM V1.0 § 22.1, § 22.3.2 |
| F.010404-5 | SoC internal pull-ups 33/41/62 kΩ at 3.3 V (min/typ/max), 67/93/152 kΩ at 1.8 V. The I2C pads GPIO2_10-13 have pull-ups enabled by default. (home: [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md)) | [V prelim] | RKNanoD DS V1.8 t3-3, t2-2 |
| F.010404-6 | Stock runs the DAC bus at 400 kHz requested (390.6 kHz actual at pclk 75 MHz, split (12, 12)). munix@8e4d7b4 requests 400 kHz and rounds the divider up: 390.6 kHz at pclk 25 MHz with an even split (4, 4): t_LOW 1.28 µs, 1.5 % under Fast mode's 1.3 µs. An early device image used 100 kHz. | [V stock V1.7.8 code] / [V code] / [M REC:M7a 2026-11-30] | stock firmware (analysed); munix@8e4d7b4:soc/rknanod/i2c/i2c.c:136-150; REC:M7a |
| F.010404-7 | A NAK leaves the RKNanoD I2C controller unusable until the block is reset. | [M REC:M7a R1/R2, one unit] | REC:M7a |
| F.010404-8 | SCL and SDA idle high on both buses at image entry with the DAC unpowered: the pull-ups are on a rail not switched by GPIO2_2. | [M REC:M7a R2] + [D] | REC:M7a |
| F.010404-9 | Bus clear: a slave holding SDA low releases it within at most 9 SCL pulses; then the master sends STOP. | [S] + [D] § 3.3 | UM10204 § 3.1.16 |
| F.010404-10 | I2C has no error detection other than ACK. | [S] | UM10204 § 3.1.6 |
| F.010404-11 | The DAC's digital interface (SCL/SDA included) is a VL domain (VL 1.66-1.94 V); VL ± 0.3 V is the **recommended** pin range; the absolute maximum table gives only ±10 mA per pin and supplies ≤ 2.33 V. The SoC's I2C pins for it (GPIO2_12/13) are in the PMU IO domain, whose voltage on this board is [U]; the level of the SoC-side lines is the translator question of [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md). (home: [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md)) | [V] / [V prelim] / [U] | CS43198 DS1156F2 t1-1, t3-2 p. 12, t3-3 p. 13; RKNanoD DS V1.8 t2-2 |
| F.010404-12 | Schmitt input thresholds at a 3.3 V supply: Vt+ 1.36 / 1.6 / 1.86 V (min/typ/max). | [V prelim] | RKNanoD DS V1.8 t3-3 |
| F.010404-13 | CS43198 read with a new address: "an aborted write operation can be used as a preamble": chip address (W), MAP high, mid, low, control byte, **STOP**; then START, chip address (R), data (NACK on the last byte), STOP. A write is chip address, 3 MAP bytes, control byte, data. | [V] | CS43198 DS1156F2 § 4.12, fig. 4-29, fig. 4-31 p. 53 |

## 3. Derivation

### 3.1 Rise time bounds the rate
*Statement.* For a target rise time t_r,max: R_p ≤ t_r,max / (0.8473·C_b). *Instance* [D]: internal pull-up only (41 kΩ) with C_b ≈ 30 pF
[U]: t_r = 0.8473 × 41 kΩ × 30 pF = **1.04 µs**: outside Fast mode (300 ns), at the Standard-mode limit (50 kΩ × 20 pF × 0.85 = 850 ns: same
verdict). For 300 ns at 30 pF: R_p ≤ 11.8 kΩ. Since 400 kHz works in the field, external pull-ups ≲ 10 kΩ exist (or the bus is very short).
*Breaks if:* C_b ≪ 10 pF (improbable with two pads, a trace, a translator or the DAC pin). Lower bound on R_p: 967 Ω (3.3 V) and 350 Ω (DAC at
1.8 V).

### 3.2 Which rail the pull-ups go to (level compatibility)
If the pull-ups go to 1.8 V: the DAC side is in spec; the SoC reads a high of 1.8 V against Vt+ max 1.86 V (F.010404-12): **works with
typical parts, not guaranteed at the maximum threshold** [D]. If they go to 3.3 V: the DAC's pins see 3.3 V, outside the recommended
VL + 0.3 V range; the clamp current (3.3 − 2.4)/R_p ≈ 0.2 mA at 4.7 kΩ is inside the ±10 mA absolute maximum but back-powers VL
([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md)). The SoC's own internal pull-up to 3.3 V, if left on with a 1.8 V bus, feeds ≈ 37 µA into the DAC's VL clamp (1.5 V over
41 kΩ) [D]. Which case holds is the board's translator question ([A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md)).

### 3.3 Bus clear in ≤ 9 clocks
*Claim.* A slave holding SDA low because a transfer was cut releases it after at most 9 SCL pulses. *Proof* [D]: the slave is either driving a
data bit (≤ 8 bits left in the byte: it releases SDA on a 1 bit, or after bit 8 for the master's ACK slot) or driving an ACK (released after
that 9th clock). Then the master generates STOP (SDA low → high while SCL high) and the slave's state machine returns to idle. ∎
*Conditions:* the pulses respect the slave's SCL limits: 10 µs half periods (50 kHz) are safe for every part. *Breaks if:* SDA stays low
after 9 pulses: the slave is broken or unpowered-and-clamping (DAC: power-cycle via GPIO2_2; RTC: nothing but waiting for power loss). A stuck
**SCL** low cannot be fixed by the master (another driver holds it): report and stop using the bus.

### 3.4 Stretching with no timeout ⇒ a software timeout is mandatory
*Statement.* A slave holding SCL low for ever, or a missing pull-up, stops a phase for ever (F.010404-4). So each phase needs a software
timeout. A 32-byte phase needs 33 × 9 = 297 bit times = 760 µs at 390.6 kHz; a timeout of max(2 ms, 330 bit times) covers it [D]. Neither
slave documents stretching [U].

### 3.5 Timing compliance of the clock split
Spec-driven split for Fast mode [D]: L+1 = ⌈1.3 µs·pclk/8⌉; H+1 = max(⌈0.6 µs·pclk/8⌉, ⌈pclk/(8·f_max)⌉ − (L+1)).

| pclk | split (L+1, H+1) | SCL | t_LOW / t_HIGH | Fast mode |
|---|---|---|---|---|
| 36 MHz (PV-36) | (6, 6) | 375 kHz | 1.33 / 1.33 µs | compliant |
| 25 MHz | (5, 3) | 390.6 kHz | 1.60 / 0.96 µs | compliant |
| 25 MHz (munix@8e4d7b4) | (4, 4) | 390.6 kHz | 1.28 / 1.28 µs | t_LOW 1.5 % short |
| 75 MHz (stock, 400 kHz) | (12, 12) | 390.6 kHz | 1.28 / 1.28 µs | t_LOW 1.5 % short |
| 75 MHz (stock, 200 / 100 kHz) | (23, 24) / (47, 47) | 199 / 99.7 kHz | ≥ 2.45 µs | compliant |

At PV-36 the formula gives (6, 6) = 375 kHz ((6, 5) would be 409 kHz, above the 400 kHz cap): the fastest compliant setting, 4 % slower
than 390.6 kHz [D]. The CS43198 is a Fm+ part (t_LOW ≥ 500 ns), so the 1.5 % shortfall is harmless for it and matters only for a
Fast-mode slave (the RTC) [D]. If the controller monitors SCL, the real period also includes t_r + t_f ([U], T.A1.001-D).

### 3.6 Energy of an open-drain transfer
Each low phase dumps C·V² and draws V²/R_p from the pull-up while low: 3.3²/4.7 kΩ = 2.3 mW while low, ≈ 50 % duty during a transfer of
0.12 ms → ≈ 0.14 µJ per register (≈ 1.2 mW average during a transfer, 0 at idle) [D, resistor value U]; polling the DAC status every 50 ms
would cost < 3 µW [D] (the DAC-read rule of C-16 allows reads only at level changes, before unmute and in silence:
[A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)).

### 3.7 Transaction times
At 390.6 kHz (2.56 µs per bit) [D from F.010404-13]:
- **DAC register write**: chip address + 3 MAP bytes + control byte + data = 6 bytes × 9 + START + STOP ≈ 56 bit times = **143 µs**.
- **DAC register read with a new address**: the aborted-write preamble (chip address + 3 MAP + control = 5 bytes, 45 bit times) + STOP, then
  START + chip address (R) + data (2 bytes, 18 bit times) + STOP: 7 bytes ≈ **67 bit times = 171 µs**. It uses STOP + START, not a repeated
  START.
- **RTC read of 9 registers**: 282 µs (550 µs at stock's 200 kHz).
At PV-36's 375 kHz each figure grows by 4 %. The controller's TRX mode (F.010404-4) would send a repeated START after the register address
and no control byte; the DAC documents only the STOP + START form, so whether it accepts that shorter read is [U] (T.A1.002-D).
Instance: [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010404-1 | After any failed transaction the controller is unusable (NAK) and the bus may be stuck: reset the I2C block, check SDA, run the 9-pulse clear (10 µs half periods) if SDA is low, STOP. Whether and how to retry (never a blind retry of a write to a safety register: volume, power-down, gain, without a read-back) is the chip's: [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md), [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md). | § 3.3; F.010404-7 | RAM ≈ 8 B per bus (counters) · code ≈ 150 B [D] · cycles: ≤ 9 × 20 µs + 20 µs ≈ 0.2 ms per recovery (error path only) · battery 0 | a wedged controller or bus; a silently wrong safety register | SETTLED (forced by F.010404-7, F.010404-9) |
| R.010404-2 | Every I2C phase needs a software timeout (no hardware timeout exists) of at least one full phase: ≥ 330 bit times (≈ 0.85 ms at 390.6 kHz), in practice max(2 ms, 330 bit times). The driver: [A2.15.01 I2C controllers (I2C0-2)](../../chip/15-i2c/01-block.md). | § 3.4 | RAM 4 B per bus · code ≈ 30 B · cycles: one timer read per wait loop · battery 0 | a task (or the kernel) stuck for ever on a stretching or dead slave | SETTLED (forced by F.010404-4) |
| R.010404-3 | The DAC bus stays ≤ 400 kHz (the controller's cap, and field-proven); Fast-mode Plus is not reachable on this controller. | § 3.1; F.010404-4 | RAM 0 · code 0 · cycles 0 · battery 0 | marginal highs, NAKs | SETTLED (forced by F.010404-4) |
| R.010404-4 | No I2C transaction straddles a pclk change; CLKDIV is recomputed from pclk at every change (SCL ∝ pclk, [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](02-apb.md) § 3.5). The switch sequence: C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay. | [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](02-apb.md) § 3.5 | RAM 0 · code ≈ 40 B · cycles 1 APB store per bus per pclk change (0 when pclk stays fixed) · battery 0 | SCL off by the divider ratio mid-byte | SETTLED (forced by F.010404-4) |
| R.010404-5 | The DAC I2C pins stay open-drain I2C or inputs, never a push-pull function driving high; the SoC's internal pull-ups on GPIO2_12/13 stay as they are until the pull-up rail is known (off if the bus pulls to 1.8 V). The rail: [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md). | § 3.2 | RAM 0 · code 0 · cycles 0 · battery: ≈ 37 µA saved if the pull-ups are off on a 1.8 V bus [D] | 3.3 V into a 1.8 V part; VL back-feed | PENDING T.01.410-C |
| R.010404-6 | A Fast-mode slave (RTC) needs a split with t_LOW ≥ 1.3 µs at the current pclk (25 MHz: (5, 3); 36 MHz: (6, 6)); the Fm+ DAC tolerates (4, 4). The driver: [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md). | § 3.5 | RAM 4 B per bus (a second divider word) · code ≈ 20 B · cycles 0 · battery 0 | t_LOW 1.5 % short on a Fast-mode slave | SETTLED (forced by F.010404-2, F.010404-4) |
| R.010404-7 | A slave that keeps power across an SoC reset (the RTC) may hold SDA low at the next boot: SDA must be checked before the first START after any boot. The check: [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md). | § 3.3 | RAM 0 · code ≈ 20 B · cycles ≈ 2 APB reads per bus per boot · battery 0 | first transaction fails; the bus stays stuck | SETTLED (forced by F.010404-9) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010404-1 | SoC reset in the middle of an RTC read (the RTC keeps power) | SDA may be low at the next boot: check and clear (R.010404-7) | T.13.205-W |
| E.010404-2 | SoC reset mid-DAC write | the DAC may hold a partial write; full DAC re-init after any reset | — |
| E.010404-3 | DAC supply toggled (GPIO2_2) during a transaction | the slave stops acknowledging; SDA may float to the pull-up level; NAK → R.010404-1 | — |
| E.010404-4 | NAK on address (slave absent, unpowered, or inside t_PUD 1.5 ms) | STOP, retry after t_PUD, count | — |
| E.010404-5 | Last byte of a read not NAKed | the slave drives the next bit, STOP may fail, SDA stuck: always NAK the last byte | — |
| E.010404-6 | A slave powered down while the bus is driven | back-powering through its clamp diodes: release the pads before cutting a slave's supply ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md)) | — |
| E.010404-7 | ESD on a contact: an I2C slave's state machine stuck | bus clear; DAC power-cycle | T.01.501-D (counters) |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010404-1 | Keep the bus open instead of stock's open / reset / close per access | ≥ 1 ms per register access [D] | RAM 0 · code 0 · cycles: the gain · battery 0; needs one owner per bus | [A2.15.01 I2C controllers (I2C0-2)](../../chip/15-i2c/01-block.md) | WORKING |
| O.010404-2 | Auto-increment (CS43198 INCR) to write both volume registers in one 7-byte frame | ≈ 145 µs per pair (one START, address and MAP instead of two) [D] | RAM 0 · code ≈ 0 · cycles: the gain · battery 0 | [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) | WORKING |
| O.010404-3 | The controller's TRX mode (register address + repeated START) for DAC reads | one phase instead of two (≈ 0.02 ms of START/STOP and set-up) [D] | RAM 0 · code ≈ 0 · cycles: the gain · battery 0; the DAC documents only STOP + START with a control byte: [U] + T.A1.002-D | [A2.15.01 I2C controllers (I2C0-2)](../../chip/15-i2c/01-block.md) | PENDING T.A1.002-D |
| O.010404-4 | Sleep on the phase interrupt instead of polling | the 143-171 µs of a DAC access free for other work [D] | RAM 0 · code ≈ 60 B (interrupt path) · cycles ≈ 100 per phase (entry + wake) · battery: less busy-wait | [A2.15.01 I2C controllers (I2C0-2)](../../chip/15-i2c/01-block.md) | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010404-1 | DAC configuration (volume, power, OUT_FS, HV_EN) | a corrupted byte (no CRC), a partial write (reset mid-write), too-fast SCL, an ESD flip inside the chip | read-back of key registers | rewrite; full re-init via a GPIO2_2 cycle | read-back rule ([A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md)); scrubbing (C10.05.03 Configuration scrubbing) |
| C.010404-2 | RTC time, STOP bit, alarms | a stray write; a misread address | boot sanity checks (STOP, VL, date window) | the owner sets the time; clear STOP | one owner (time service) |
| C.010404-3 | bus state | stuck SDA | line check before START | 9-pulse clear | R.010404-1, R.010404-7 |
| C.010404-4 | GPIO2 pin state | the clear's DDR read-modify-write racing another owner | none | scrub | a single GPIO2 owner |

## 8. Protection and security

I2C1 controls the analog output level and the DAC's power: code reaching it can produce a sudden 0 dB output (hearing harm,
C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit), mute, or wedge the DAC. I2C0 controls the wall clock (a time rollback defeats time-based logic) and the RTC oscillator.
Containment: the I2C blocks are kernel-only; no passthrough interface; the RTC is written only by the time service with plausibility rules. A
physical attacker can drive the DAC or RTC through the pads; the kernel's defence is periodic read-back and a plausibility window
(detection). The I2C1C pads are also JTAG1: they stay muxed to I2C, or core B's debug port is exposed there (C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins). Persistence:
the RTC's registers survive every reset while its cell lasts; the DAC's registers last until its power is cut.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Pull-up strength on both buses | T.03.007-W: drive SCL low as GPIO 5 µs, release (internal pull off), time the return to 1 with DWT CYCCNT, 100 repetitions; same for SDA | crossing in < 300 ns (external ≲ 10 kΩ) | ≈ 1 µs (internal only): limit to 100 kHz | R.010404-3 margin |
| Is there a level translator, and where do the pull-ups go? | T.01.410-C | a translator on the DAC lines | direct continuity (an out-of-spec board) | R.010404-5 |
| Does the controller monitor SCL? | T.A1.001-D (proposed; scope or logic analyser on the DAC pads, CLKDIV (4, 4), capture SCL during a read) | period ≈ 2.56 µs + t_r + t_f | exactly 2.56 µs | stretching support; real SCL rate |
| Does the CS43198 accept a TRX-mode read (repeated START, no control byte)? | T.A1.002-D (proposed; read a known register both ways, compare) | same value | wrong value or NAK | O.010404-3 |

## 10. Cross-links

- **Up:** [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md) — pull values and input thresholds of the pads; [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md) — what a line driven above an unpowered chip's rail
  does through its clamp diode.
- **Down:** [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md) — the split per pclk and the measured rates; [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md) — the bus-clear procedure on this controller;
  [A3.01.02 CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](../../board/01-cs43198-dac/02-interfaces.md) — the DAC's control-port facts; [A3.01.03 CS43198: registers used, and the safety registers](../../board/01-cs43198-dac/03-registers-used-and-safety-registers.md) — which DAC registers are safety registers and the read-back rule;
  [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) — the board's voltage domains and the translator question; C10.05.03 Configuration scrubbing — periodic rewrite of configuration.
- **Sideways:** [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](02-apb.md) — SCL follows pclk; [A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](03-signal-integrity.md) — the other buses' margins;
  [A1.05.01 ESD in a running system: what a discharge does, and which outcomes software must survive](../05-esd-latchup-emc/01-esd.md) — ESD glitches that can wedge a slave.

## 11. Sources

- NXP UM10204, *I2C-bus specification and user manual* § 3.1.6, § 3.1.16, § 7.1, t10 (not held: [S]).
- CS43198 DS1156F2 t1-1, t3-2 p. 12, t3-3 p. 13, t3-11, t3-20 p. 23, § 4.12, fig. 4-29, fig. 4-31 p. 53.
- RKNanoD TRM V1.0 § 22.1, § 22.3.2; RKNanoD DS V1.8 t2-2, t3-3 (preliminary).
- Device record REC:M7a (munix@8e4d7b4: tests/results/); munix@8e4d7b4: soc/rknanod/i2c/i2c.c:108-155, :332.
