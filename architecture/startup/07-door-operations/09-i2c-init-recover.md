# B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)

> B5.01.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which code sets up an I2C controller, fixes its clock divider after a pclk change, and frees a bus a chip is holding, and which
part stays with the I2C driver? Answer: door operation 9 has three entries. `i2c_init(bus, route, scl_hz)`: gate on, block reset pulse,
controller registers cleared, clock divider from the live pclk (rounded so SCL never exceeds the request, ≤ 400 kHz), pads and route select
in the GRF. `i2c_retime(bus, scl_hz)`: a new divider from the live pclk, written with the bus idle (the clock handler guarantees no open
transaction). `i2c_recover(bus)`: pads to GPIO, up to nine SCL pulses while SDA is low, a STOP, pads back, block reset; it returns the
line levels. Transfers, the driver's parked data phase, its interrupt line and its bus lock stay kernel operations. The start stage
recovers both used buses once, before any transfer (a battery-backed RTC may hold SDA across any reset). Recovery is timed at standard-mode
pulses so it fits the door's 100 µs busy-wait limit. Resident, no per-operation CRC. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50109-1 | SCL = pclk / (8 · ((L + 1) + (H + 1))) from CLKDIV; ≤ 400 kHz for the devices used (DAC up to 1 MHz, RTC 400 kHz); at pclk 36 MHz the nearest value ≤ 400 kHz is 375 kHz, at pclk 25 MHz 391 kHz | [V] [D] | TRM-RKNANOD-V1.0 ch22.3.2; CS43198-DS1156F2; AT85163S via PCF8563 Rev 11.1 [S rel] |
| F.B50109-2 | Block soft resets: I2C0-2 = SOFTRST1 bits 10-12; pclk gates CLKGATE8 bits 3-5; route select GRF_IOMUX_CON 2 bits per bus; pad functions in GRF_IOMUX per route | [V] | TRM-RKNANOD-V1.0 ch3.7, ch4 |
| F.B50109-3 | A chip mid-transaction at a SoC reset (the battery-backed RTC always, the DAC after a soft reset) can hold SDA low; recovery = SDA check, up to nine SCL pulses, STOP | [D] [S] | SPEC:I2C-UM10204 § 3.1.16 |
| F.B50109-4 | Standard mode minimum SCL low 4.7 µs, high 4.0 µs: nine pulses at 5 µs half-periods take 90 µs plus ≈ 10 µs for the STOP | [S] | SPEC:I2C-UM10204 table 10 |
| F.B50109-5 | Today `rk_i2c_init` (`soc/rknanod/i2c/i2c.c`): block reset (gate on, reset 20 µs, CON 0, IEN 0, IPD cleared, cached divider restored), divider from `rk_clk_pclk_hz` rounded up, phase timeout, pad mux, route bits, NVIC line enabled; routes I2C0 A/B/C, I2C1 A/B/C, I2C2 A/B (I2C2 route C not supported: its SCL is PLAYON, GPIO2_5); the DAC uses I2C1 route C (GPIO2_12/13) | [V] | MUNIX@8e4d7b4 |
| F.B50109-6 | Today `rk_i2c_recover`: pads to GPIO, pulses at 10 µs half-periods, STOP, pads back, block reset; runs only after an error; ≈ 0.2 ms | [V] | MUNIX@8e4d7b4 |
| F.B50109-7 | Today the driver remembers the route and the divider per bus in RAM | [V] | MUNIX@8e4d7b4 |
| F.B50109-8 | Sizes in the pre-release build of 2027-01-01: init 312 B (≈ 100 B of it the divider), recovery 240 B, block reset 112 B | [M] | MUNIX@8e4d7b4 (nm) |

## 3. Derivation
**Claim 1: init, re-time and recovery are set-up; transfers are operations.** Init and recovery choose the pads' function and the
controller's state; re-time follows a pclk change (at most a few times a minute, and never under PV-36, where pclk stays 36 MHz).
Transfers run per DAC register write or RTC read, are interrupt-driven and hold a bus lock, so they stay with the driver [D].

**Claim 2: recovery fits the 100 µs limit at standard-mode timing.** From F.B50109-4, nine pulses at 5 µs half-periods plus the STOP take
≈ 100 µs; today's 10 µs half-periods take ≈ 0.2 ms (F.B50109-6). Standard-mode timing is legal for every slave on the bus (a slave must
accept 100 kHz), so the door keeps its busy-wait limit without a STEP split [D]. If a slave needs more than nine pulses (it should not: at
most eight data bits plus ACK), the door returns the levels and the kernel decides.

**Claim 3: route and divider can be read back.** The route is in GRF_IOMUX_CON, the divider in CLKDIV, pclk in the CRU; the door reads them
instead of keeping RAM copies (F.B50109-7), so it stays constant. The driver may keep its own copies for its fast path [D].

**Claim 4: the first recovery belongs to the start stage.** An RTC holding SDA after any reset blocks the first transaction; recovery today
runs only after a failure. Running it once per used bus at start-up (≈ 0.1 ms each) makes the first transaction clean, with the same code
the kernel calls later [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50109-1 | `i2c_init(bus, route, scl_hz)`: refuse bus > 2, route > 2, I2C2 route C, scl_hz = 0 or > 400 kHz, or a route whose pads the board description does not give this bus → gate on → reset pulse (20 µs) → CON/IEN 0, IPD cleared → CLKDIV (rounded so SCL ≤ request) → pads → route bits; returns the real SCL; the driver enables its interrupt line | Claim 1; F.B50109-1, -2 | 0 · ≈ 0.25 KB · ≈ 25 µs · 0 | SCL above spec; pads fighting another owner | WORKING |
| R.B50109-2 | `i2c_retime(bus, scl_hz)`: recompute CLKDIV from the live pclk and write it; called by op 2 when pclk changes, only between transactions (invariant I4, held by the clock handler) | F.B50109-1; I4, I5 | 0 · ≈ 40 B · 1 APB · 0 | SCL out of spec after a pclk change | WORKING |
| R.B50109-3 | `i2c_recover(bus)`: pads to GPIO (inputs, output latch low) → while SDA low, at most 9 times: drive SCL low 5 µs, release 5 µs → STOP (SDA low 5 µs with SCL high, release) → pads back → block reset; return (SCL, SDA) levels | Claim 2; F.B50109-3 | 0 · ≈ 0.2 KB · ≤ 100 µs · 0 | a bus held until the next power loss | WORKING |
| R.B50109-4 | Route and divider read back from the GRF and CLKDIV; no door RAM state | Claim 3 | 0 · 0 · 2 APB · 0 | stale route after a reset | WORKING |
| R.B50109-5 | The start stage recovers every used bus once before any transfer | Claim 4 | 0 · 0 · ≈ 0.1 ms per bus at boot · 0 | the first RTC read or DAC write fails after a reset | WORKING |
| R.B50109-6 | Resident, no per-operation CRC (short, needed when a chip misbehaves) | the door's CRC rule | ≈ 0.45 KB resident · 0 · 0 · 0 | — | WORKING |
| R.B50109-7 | `i2c_init` and `i2c_retime` prove the divider by reading CLKDIV back equal to the non-zero value written; recovery returns the line levels | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 1 APB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50109-1 | SDA still low after nine pulses | levels returned; the kernel records "bus stuck"; the time service runs without the RTC; the audio service refuses to start the DAC | T.B5.149-E |
| E.B50109-2 | Recovery requested during a transfer | the driver aborts its transfer first (it holds the bus lock) | T.B5.149-E |
| E.B50109-3 | pclk changes (T-144 menu) with a transaction open | the handler delays the switch to the transaction's end; re-time afterwards | SC-12 |
| E.B50109-4 | Route pads also used by another role (I2C0 route B shares GPIO2_16/17 with the Bluetooth UART) | refused unless the board description gives those pads to this bus | T.B5.150-E |
| E.B50109-5 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.150-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50109-1 | Standard-mode recovery pulses | 0.2 → 0.1 ms; no STEP split | 0 · 0 · 0 · 0 | C10.05.04 | WORKING |
| O.B50109-2 | PV-36 keeps pclk constant | no re-time ever on T-144 | — | C4.01.01 | SETTLED (PV-36 is the chosen menu) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50109-1 | a DAC or RTC register | a transaction cut by a reset, the slave then misreads the next one | NAK, read-back of the register | recovery + the driver's rewrite | R.B50109-5 |
| C.B50109-2 | SCL timing | stale divider after a pclk change | out-of-spec SCL (a slave may not answer) | re-time | R.B50109-2 |

## 8. Protection and security
The I2C buses reach the DAC (volume is set there) and the RTC. Op 9 sends no data; the volume-limit mechanism is the audio driver's
(register writes on level change pass its limit). A stray write to CLKDIV or the route bits stops the bus (denial of service). No persistence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Recovery frees an emulated slave holding SDA mid-byte, in ≤ 100 µs; nine-pulse limit honoured | T.B5.149-E | SDA high, STOP seen, ≤ 100 µs | stuck or over time | R.B50109-3 |
| Init refusals (routes, pads owned elsewhere) and re-time SCL ≤ 400 kHz at every table pclk | T.B5.150-E | as § 4 | a wrong SCL or a missed refusal | R.B50109-1, -2 |

## 10. Cross-links
- [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../../chip/15-i2c/03-bus-recovery.md) and [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md) — controller facts.
- C10.05.04 A stuck I2C bus — when the kernel calls recovery and what it does when it fails.
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../04-first-set-up/10-board-chips.md) — the first recovery.
- [B5.01.02 Core divider switch within the table (door operation 2)](02-clk-core-div.md) — calls re-time when pclk changes.
- [B5.01.10 Pin function changes with an owner check (door operation 10)](10-pin-function.md) — pad ownership the route check uses.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · CS43198-DS1156F2 · MUNIX@8e4d7b4 · SPEC:I2C-UM10204 · REC:T22 · REC:T35
