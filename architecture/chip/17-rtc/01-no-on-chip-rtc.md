# A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1

> A2.17.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
The RKNanoD has **no RTC**: no calendar, no alarm, no 32.768 kHz input, no wake timer (the PMU wakes only on GPIO2 edges). Wall time
therefore comes from the external AT85163S on I2C0 route A (a PCF8563/PCF85163-class chip with its own 32.768 kHz crystal; its own page is
A3.15.01) plus the SoC's monotonic TIMER1 (24 MHz crystal, 64-bit, survives SYSRESETREQ). What the hardware forces: an RTC read costs
≈ 0.3 ms of I2C against 0.2-0.3 µs for TIMER1, so wall time is an RTC anchor plus a TIMER1 interval at a learned rate; an RTC that lost
power or was stopped gives no valid time, and inventing a default (as stock does) makes timestamps silently wrong; only PMU-SRAM and
TIMER1 carry time across a software reset. The I2S frame count runs from the same crystal as TIMER1 through an integer PLL, so it
agrees with TIMER1 to 0 ppm. Today's MUNIX has no wall clock. Status: absence SETTLED; wiring and backup supply of the RTC [U].

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021701-1 | No RTC block, calendar, alarm or 32.768 kHz input: TRM V1.0, DS V1.8 and DS V0.1 searched for "RTC", "alarm", "calendar", "32.768", "32K", "XIN32K" find only the ACODEC's `RTCFG` registers and audio sample rates; the address map has no RTC window | [V search 2027-01-01] | RK-TRM-1.0 fig. 2-1; RK-DS-1.8; RK-DS-0.1 |
| F.021701-2 | The PMU's only wake-up sources are GPIO2 edges and the GPIO2 interrupt (posedge/negedge per port A-D, PMU_WAKEUP_CFG0-2); no wake timer | [V] | RK-TRM-1.0 ch5.3.3 |
| F.021701-3 | The PMU has counters (OSC, power-down, power-up, PLL lock; reset 0x5DC0 = 24,000 counts each) but no programmable wake timer: a timed wake from sleep is impossible without an external chip on GPIO2. The counts are PMU-clock cycles: 0x5DC0 is 1 ms only while PD_PMU runs on 24 MHz; in the low-power flow PD_PMU may run on the slow clock (24 MHz divided or the PVTM), which makes the same count last up to ~0.5 s | [V RK-TRM-1.0 ch5 register summary, PWRMODE_CON bit 3, SOFT_CON bit 1] + [D] | RK-TRM-1.0 ch5 |
| F.021701-4 | External RTC: AnalogTek AT85163S (8-pin MSOP, marking `+2551M`), PCF8563/PCF85163 class, own 32.768 kHz crystal (`AQQT/T53F`), on I2C0 route A (SCL GPIO2_10, SDA GPIO2_11), 8-bit 0xA2 (7-bit 0x51); pads in GPIO2 = PD_PMU. Chip facts: A3.15.01 | [S board photo] + [V stock V1.7.8 address and route] + [S → A3.15.01] | A3.15.01; STOCK-V1.7.8 |
| F.021701-5 | The vendor's early evaluation board had a HYM8563 RTC on I2C0A at 0x51, removed from a later board revision's I2C index; the AP30 follows the early board | [S EVK] | EVK documents |
| F.021701-6 | Time sources: TIMER1 (24 MHz crystal, 41.67 ns, 24,356 years, PD_LOGIC, survives SYSRESETREQ [M REC:T34]); SysTick (core clock or STCLK = core ÷ (n+1); 24-bit = 84 ms at 200 MHz, 117 ms at 144 MHz; its rate follows every core-clock change [V CLKSEL0]); the I2S frame count (ACODEC PLL, an integer multiple of the same 24 MHz crystal — e.g. 56.448 MHz = 24 MHz × 294/125 exactly — so 0 ppm against TIMER1 is expected; one record gave 47,999.7 Hz at 48 kHz = −6.25 ppm, its soak runs −3..+4 ppm, all inside the method's ±15 ppm limit; 22.7 µs per frame at 44.1 kHz); the RTC (1 s registers, 2000-2099 with the century bit); the PVTM (a ring oscillator, a speed monitor, not a clock) | [V] + [M REC:M3b] + [D] | RK-TRM-1.0 ch3.7, ch4, ch18; REC:M3b; REC:T34; A2.24.02 |
| F.021701-7 | Tuning-fork 32.768 kHz crystals: Δf/f = β·(T − T₀)², β ≈ −0.034 ppm/°C², T₀ ≈ 25 °C; AT-cut MHz crystals: cubic, roughly ±10 ppm over 0-50 °C; both age a few ppm per year; tolerance ±10-30 ppm (24 MHz) / ±20 ppm class (RTC) | [S common crystal data] + [U parts] | A1 physics (crystals) |
| F.021701-8 | PMU-SRAM (64 KiB, PD_PMU) and `PMU_SYS_REG0-3` ("always on no matter what power mode") persist on the SoC side; the top 16 bytes of PMU-SRAM are reserved for the stock reboot flag; today's build keeps that reservation | [V RK-TRM-1.0 table 12-1, ch5.6.2] + [V munix@8e4d7b4] | RK-TRM-1.0; MUNIX@8e4d7b4 soc/rknanod/soc.toml |
| F.021701-9 | Survival (time-relevant): TIMER1 count — lost at power loss / the 8 s hold; after a watchdog reset the IP logic resets, so TIMER1 restarts [D RK-TRM-1.0 fig. 3-5], the CRU's timer clock select [U]; reset by the CRU global soft reset [U]; **kept and counting over SYSRESETREQ** [M REC:T34]; lost in chip sleep [V table 5-1]. SysTick — reset by every reset incl. SYSRESETREQ [V ARM-v7M-ARM B1.5.16]. PMU-SRAM — lost at power loss [M REC:M5b], kept over the watchdog [M REC:M2], SYSRESETREQ [M], chip sleep [V]. `PMU_SYS_REG0-3` — lost at power loss [M], REG0-2 kept over the watchdog [M, A2.10.03], REG3 over it not read [U], REG3 kept over SYSRESETREQ [M], kept in sleep [V]. GRF — kept over SYSRESETREQ [M REC:T34] [D, A2.06.01 F.020601-12] and the CRU global soft reset [V ch3.4]. RTC chip — kept if battery-backed [U] | mixed | A2.00.12 (reset survival matrix) |
| F.021701-10 | SoC lines: TIMER ch0 19 (also seen by core B), ch1 18; SysTick exception 15 per core; I2C0 line 31 | [V RK-TRM-1.0 table 2-1] + [M REC:M3b] | RK-TRM-1.0 |
| F.021701-11 | No SoC interrupt can come from the RTC unless its INT (open-drain, active low, pin 3) or CLKOUT (pin 7) is wired to a GPIO; the wiring is unknown | [S rel: PCF8563 Rev 11.1 pinning] + [U] | PCF8563-11.1 § 7; test T.05.032-W |
| F.021701-12 | The RTC's register map (PCF8563 class, as stock uses it): 0x00 Control_status_1 (bit 7 TEST1, bit 5 STOP); 0x01 Control_status_2 (TF, AF, TIE, AIE, TI_TP); 0x02 VL_seconds (bit 7 VL = clock integrity not guaranteed; 6:0 BCD); 0x03-0x08 minutes, hours, days, weekdays, century_months (bit 7 century), years (BCD); 0x09-0x0C alarms (each with enable); 0x0D CLKOUT_control (bit 7 FE, enabled at power-on in the PCF8563; 1:0 32.768 kHz / 1024 / 32 / 1 Hz); 0x0E-0x0F timer. The AT85163S's own sheet is not found; its exact compatibility is open | [S rel: PCF8563 Rev 11.1 § 8, § 8.4.1.1 (VL), § 8.7 (CLKOUT)] + [V stock access pattern] + [U] | PCF8563-11.1; A3.15.01; test T.05.034-W |
| F.021701-13 | Stock boot: reads 9 bytes from 0x02 at 200 kHz, then writes 0 to Control_status_1 (clears STOP, TEST1); VL and century are masked away; validation (month 1-12, day 1-31, hour ≤ 23, min/sec ≤ 59), one re-read, then a fixed default **2026-08-19 09:00:00** written to 0x02-0x08 (up to 3 tries); the weekday written is garbage | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021701-14 | Stock run time: a RAM clock advanced every 100 SysTick ticks (1 s); the RTC is never re-read; February has 31 days (32 in leap years) in the RAM clock; SysTick at 10 ms is re-programmed after every clock change | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021701-15 | Stock's date/time screen writes 0x02-0x08 at 100 kHz (the day limit wrong, the weekday not recomputed); a factory reset writes too (weekday garbage); the V1.7.8 default date is fixed; the RTC driver sits in the key driver's object; its read routine returns the I2C status | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021701-16 | Today: TIMER1 = the monotonic clock (free-running 64-bit down-counter on the 24 MHz crystal, time = ~counter), TIMER0 = the single deadline; no wall clock, no RTC access, no time record across resets | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/kport/ktime.c |
| F.021701-17 | Reading TIMER1 (checked, two words) costs 62 cycles = 0.31 µs at 200 MHz / pclk 25; ≈ 2 APB loads ≈ 4 pclk per word pair, so ≈ 30 cycles = 0.2 µs at 144 MHz / pclk 36 | [D from M REC:T10] | REC:T10; A2.11.02 |
| F.021701-18 | FAT stores local time with 2 s resolution, years 1980-2107; exFAT adds 10 ms increments and a UTC offset | [S Microsoft FAT/exFAT specifications] | FAT32/exFAT specifications |
| F.021701-19 | PCF8563-class: releasing STOP restarts the prescaler (the second edge lands at the release); no offset (trim) register; supply well under 1 µA at 3 V with CLKOUT off | [S rel: PCF8563 Rev 11.1 § 8, § 1-2] | PCF8563-11.1 |

## 3. Derivation
**D1. Why wall time must be derived from TIMER1.** An RTC read = 12 bytes ≈ 110 bit times = **282 µs at 390.6 kHz** (293 µs at 375 kHz,
PV-36; 550 µs at stock's 200 kHz, plus stock's 1 ms open delay) vs 0.2-0.3 µs for TIMER1 [F.021701-17; A2.15.02 D4]: three orders of
magnitude [D].

**D2. Stock's RAM clock loses time.** Writing SYST_RVR/CVR restarts the current tick, so each clock change loses up to one 10 ms tick [D];
with many changes per hour the RAM clock runs slow by seconds per day (magnitude depends on the change rate, U) [D from F.021701-14].

**D3. Drift.** Δt = (ε₀ + β·(T − 25 °C)² + ageing)·elapsed. ε₀ = ±20 ppm → 20·10⁻⁶ × 2,592,000 s = **±52 s per 30 days**; temperature
adds −21 ppm at 0 °C, −14 ppm at 45 °C (−0.034 × 25², × 20²), ≈ −0.85 ppm at ~30 °C in a pocket [D]. Load-capacitance mismatch shifts ε₀
by several ppm [S]; with no trim register the correction is software's [F.021701-19]. The 24 MHz base over an 8 h session at ±20 ppm:
±0.58 s; hourly re-anchoring (one 282 µs read) caps it at ±72 ms [D].

**D4. Wall-time formula and monotonicity.** wall(t) = W0 + (M(t) − M0)·(1 + c)/24·10⁶ s, c = the learned rate correction of the 24 MHz
crystal against the RTC (c = Δwall_RTC/Δmono − 1 over a long interval) [D]. Re-anchoring finds an offset δ: **slewing** by changing c
temporarily absorbs δ over ~100 δ (a 1 s step over 100 s = a 1 % rate change): wall time never goes backwards, file timestamps and
"newest" ordering stay consistent; a step only for user sets and |δ| > 60 s (a fault) [D].

**D5. Alignment.** Polling the seconds register gives the edge within one poll period (≥ 282 µs, ±0.3 ms at best); up to 1 s of polling
(≤ ~3500 reads, or one read per 10 ms for ≤ 100 reads with ±10 ms) [D]. A 1 Hz INT or CLKOUT on a GPIO edge interrupt would give ≈ 1 µs
[D, wiring U]. Setting: STOP = 1, write 0x02-0x08 (weekday computed), STOP = 0 at the intended boundary → sub-ms alignment
[F.021701-19].

**D6. Continuity across software resets.** TIMER1 keeps counting through SYSRESETREQ [M REC:T34] and PMU-SRAM survives it. Before a software reset the kernel writes the wall time W_rec and TIMER1's count M_rec
to PMU-SRAM (R.021701-4); afterwards wall = W_rec + (now − M_rec)/24 MHz restores time with sub-ms continuity and no I2C, valid only if TIMER1 ≥ M_rec (otherwise the record's monotonic stamp
is not comparable: a watchdog reset or power loss) [D].

**D7. RTC backup cost.** < 1 µA × 8760 h = 8.8 mAh/year = 0.7 % of 1200 mAh [D]; negligible, except for a cell stored for years near its
protection cut-off (then the RTC loses power and sets VL) [D].

**D8. Partial RTC writes.** Registers 0x02-0x08 are written in one auto-increment transaction; a cut leaves the first k registers new, the
rest old [D]: verify by re-read after a write; plausibility at boot.

**D9. exFAT sub-second.** The 10 ms field can come from TIMER1 between second edges [D]; the RTC holds whatever was set (local time in
stock): a UTC design needs a stored offset [D].

**D10. TIMER1 and the audio clock agree.** Both derive from the one 24 MHz crystal, the audio PLL by an integer ratio [F.021701-6]: time
measured in played frames and in TIMER1 ticks cannot drift apart; a measured difference is method noise (±15 ppm class), not a clock
error [D]. This lets a player position be kept in frames and converted to wall time without a second rate correction.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021701-1 | The chip has no calendar and SysTick's rate follows the core clock; wall time can only be an RTC anchor plus a TIMER1 interval at a learned rate | D1, D2, D4 | 16 B state · ~120 B · one TIMER1 read per query | drift per clock change (stock's method) | SETTLED (forced by F.021701-1/-6) | C3 time service (wall clock) |
| R.021701-2 | An RTC with VL, STOP, bad BCD or an implausible date holds no valid time; an invented default becomes silently wrong timestamps that cannot be corrected later — the state is "unknown", STOP must be cleared so the oscillator runs | F.021701-13 | ~8 B · ~60 B · at boot only | silently wrong timestamps | SETTLED (forced by F.021701-12/-13) | C3 time service; D-firmware UI asks for the time |
| R.021701-3 | A re-anchor finds an offset; stepping wall time backwards breaks file-time ordering, so offsets must be slewed except for user sets and faults (\|δ\| > 60 s) | D4 | 8 B · ~40 B · 0 | non-monotonic file times | WORKING | C3 time service |
| R.021701-4 | Only TIMER1 (over SYSRESETREQ) and PMU-SRAM carry time across a software reset; a record (magic, wall, monotonic, correction, CRC-32) before every software reset/power-off is valid only while TIMER1 ≥ M_rec | D6 | 24 B PMU-SRAM · ~80 B · one record write per reset | lost continuity; I2C at every restart | SETTLED (forced by F.021701-9) | C10.08.01 breadcrumb record (shares the PMU-SRAM record area); B4.00.01 hand-over record layout |
| R.021701-5 | RTC writes can be misaligned (up to 1 s) or partial (power cut); STOP alignment and a verify read are the only cure | D5, D8 | ~60 B · one 282 µs re-read per set | misaligned or partial writes | SETTLED (forced by F.021701-19, D8) | C1.01.35 rtc chip contract |
| R.021701-6 | The RTC is writable by anyone with I2C0 access or a probe and keeps no history: wall time cannot carry a security decision | § 8 | 0 | rollback of expiry checks | SETTLED (forced by F.021701-4) | C11.04.06 Manifest and rollback: the security floor and the downgrade prompt (monotonic counter in storage) |
| R.021701-7 | An RTC read occupies the I2C0 bus and a task for ≈ 0.3 ms; once per boot/wake (plus an optional hourly re-anchor) is enough | D1, D3 | 0.3 ms per read | bus time | SETTLED (forced by D1) | C3 time service |
| R.021701-8 | A PCF8563-class RTC powers up with CLKOUT enabled (32 kHz on its pin) and can pull INT low from alarm/timer flags; both cost backup current and, if wired, wake or disturb the SoC | F.021701-12 | ~12 B · one I2C write at boot | battery drain; a 32 kHz line toggling on the board | WORKING (F.021701-12 [S rel]) | C1.01.35 rtc chip contract |
| R.021701-9 | TIMER1 gives 41.67 ns resolution to any reader; a fine clock lets code time other activity (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**) | § 8 | 0 | apps timing other activity | SETTLED (forced by F.021701-6) | C1.02 syscalls (wall time for apps rounded to ≥ 1 ms) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021701-1 | first boot ever / the RTC lost power | VL = 1 (or garbage BCD): unknown; ask for the time | T.A2.536-W |
| E.021701-2 | RTC NAK / bus stuck | recovery (A2.15.03); retry later; unknown | T.13.205-W |
| E.021701-3 | a BCD field invalid (e.g. 0x5A seconds) | reject, re-read once; on repeat, unknown | — |
| E.021701-4 | year 2099 → 2100 | the century bit toggles; 2100 is not a leap year | — |
| E.021701-5 | leap day 29 Feb | the RTC handles 2000-2099; the kernel's date arithmetic must too | — |
| E.021701-6 | a set to an earlier time | allowed; log the step | — |
| E.021701-7 | SYSRESETREQ restart | restore from the PMU-SRAM record | — |
| E.021701-8 | watchdog reset | TIMER1 restarts with the IP logic [D]; the record is kept [M REC:M2] but not comparable: use the RTC; keep the record for crash-time diagnostics | T.01.806-W |
| E.021701-9 | power loss mid RTC write | partial time (D8): verify after write; plausibility at boot | — |
| E.021701-10 | reset mid RTC read | SDA held at the next boot: recovery first | T.13.205-W |
| E.021701-11 | chip sleep (VD_LOGIC off) | TIMER1 lost: on wake read the RTC, continue monotonic with an offset so it never goes backwards | — |
| E.021701-12 | device stored for months | ±1-2 min/month: apply the learned correction | T.05.035-W |
| E.021701-13 | temperature extremes | up to ~40 ppm; nothing to do (no temperature sensor known) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021701-1 | One RTC read per boot/wake; one 11-byte read from 0x00 (status + time in one transaction) | no I2C during playback | 16 B · ~60 B · 0.3 ms per boot · 0 | high | — | open: C3 time service |
| O.021701-2 | Learned RTC drift: at each set store (RTC before, true time, elapsed) → ε_RTC; apply to readings and W0 | ±50 s/month → a few s/month (stable temperature profile) | 8 B stored · ~80 B · per set · 0 | medium | — | open: C3 time service |
| O.021701-3 | PMU-SRAM time record | sub-ms continuity, no I2C after a restart | 24 B · ~80 B · per reset · 0 | high | — | open: C10.08.01 / B4 record |
| O.021701-4 | CLKOUT off (one I2C write) | lower RTC current; no 32 kHz line | 0 · ~12 B · one write · −µA class | high | T.05.034-W (CLKOUT default) | open: C1.01.35 |
| O.021701-5 | The companion application sets the clock over USB with the STOP trick | the only accurate time source; sub-ms | a protocol message | high | companion application | open: C13 companion role |
| O.021701-6 | Timed wake from chip sleep via the RTC's alarm/countdown on INT — only if INT reaches GPIO2 | scheduled actions / alarm clock without PD_LOGIC on | wake configuration | unknown | T.05.032-W | deferred: C4.05 power states |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021701-1 | RTC time | a stray I2C0 write; a partial write on power loss; a fake default (stock) | plausibility (build-date window, BCD, VL) | set the time (owner / companion) | R.021701-2/-5 |
| C.021701-2 | RTC running state | `Control_status_1.STOP` = 1: time lost while off; VL may stay 0, silent (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | STOP = 1 at boot; time not advancing against an external reference | the lost interval is gone | I2C0 kernel-only; boot check |
| C.021701-3 | file timestamps on the data volume | wrong wall time (FAT 2 s, exFAT 10 ms) | silently wrong | none retroactively — hence "unknown" rather than invented | R.021701-2 |
| C.021701-4 | PMU-SRAM time record | stray write, power glitch | magic + CRC + compare with the RTC | discard | R.021701-4 |
| C.021701-5 | learned correction | a bad set (mistyped) | bound ±200 ppm, median of several | reset | O.021701-2 |
| C.021701-6 | monotonic base | a stray write to `TIMER1_*`, `CLKSEL2`, the timer gates/resets (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | wall vs RTC at the next read (> 2 s → fault) | re-anchor | A2.11.01 |
| C.021701-7 | battery (wake-ups) | RTC alarm/timer + INT on GPIO2 enabled as a wake source | a wake-cause log | clear AF/TF, AIE/TIE | R.021701-8 |

## 8. Protection and security
- Time is a security input: a rollback defeats expiry-based checks (signed update metadata with dates, trial periods, certificate
  validity) [S]. The RTC is writable by anyone with I2C0 access or a probe on the board and keeps no history. Containment: nothing decides
  on wall time alone (R.021701-6); I2C0 kernel-only (A2.15.01 R.021501-6). Cost: none.
- A fine-grained clock is a side-channel tool: it lets code time other activity; wall time for apps is rounded (R.021701-9; timer home A2.11.02) (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, partly fixed**).
- Privacy: timestamps written into files reveal when the player was used; a setting could store a coarse or zero time [D, a product
  decision for D].
- Weakest path: kernel bugs and core-B code reach I2C0 and TIMER1. Persistence: a planted RTC time persists across power cycles while the
  backup supply lasts.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021701-1 | T.05.032-W (device): RTC countdown timer 1 Hz pulse on INT (TIE = 1, pulse mode), CLKOUT 32 Hz; sample GPIO0/1/2 EXT_PORT every 1 ms for 5 s, report toggling bits | no bit toggles (unwired) — or one bit at 1 Hz / 32 Hz | a toggling bit: record the pin; on GPIO2 an RTC wake from sleep is possible | O.021701-6, D5 alignment |
| Q.021701-2 | T.A2.536-W (device): set the time, power off normally, wait 1 h, boot, read VL and time | VL = 0, +1 h ± 1 s | VL = 1 or time stopped: the RTC is on a switched rail; wall time lost at every power-off | F.021701-9 RTC row |
| Q.021701-3 | T.05.034-W (device): read all 16 RTC registers once after a cold boot | PCF8563-class values (CLKOUT FE = 1 at power-on, VL meaning) | differences: adjust F.021701-12 and the boot sequence | F.021701-12 |
| Q.021701-4 | T.05.035-W (device): the RTC's second edge against TIMER1 over 1 h at room temperature, twice, a day apart | a few to ~40 ppm, stable between runs | unstable by > 5 ppm at constant temperature | D3, O.021701-2 |
| Q.021701-5 | T.05.036-W (device): read Control_status_1 before anything writes it, 10 cold boots | STOP = 0 every time | STOP = 1 ever: something stops the RTC | C.021701-2 |

## 10. Cross-links
- Up: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) and [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) — the monotonic clock; [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) — wake sources and counters; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) — what survives which reset; [A3.15.01 AT85163S RTC: identity and registers](../../board/15-at85163s-rtc/01-identity-and-registers.md) — the chip; [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) — the integer PLL behind the frame count.
- Up (physics): [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../../physics/03-clocks-and-oscillators/01-crystal-oscillators.md) — crystal behaviour.
- Down: C1.01.35 Clock chip (AT85163S on I²C bus 0) — the RTC contract; C1.01.10 Timer: the clock and the alarm — TIMER1 as the kernel clock; C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — the PMU-SRAM record area; C11.04.06 Manifest and rollback: the security floor and the downgrade prompt — why no security decision uses wall time; C4.05.01 State machine — timed wake would need the RTC on GPIO2.
- Sideways: [A2.15.04 I2C devices per bus and route](../15-i2c/04-devices-per-bus.md) — I2C0 route A; [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md) — a reset mid RTC read.

## 11. Sources

### Public sources
- RK-TRM-1.0 fig. 2-1, fig. 3-5, ch3.4, ch3.7, ch4 (PVTM), ch5 (PMU, counters, PWRMODE_CON, SOFT_CON), ch5.6.2, ch18, table 2-1, tables 5-1, 12-1; RK-DS-1.8; RK-DS-0.1.
- PCF8563-11.1 (NXP PCF8563 Rev 11.1: § 1-2, § 7, § 8, § 8.4.1.1, § 8.7) — relative of the AT85163S, [S rel].
- ARM-v7M-ARM B1.5.16 (SysTick). Microsoft FAT32 / exFAT specifications [S].
- MUNIX@8e4d7b4: soc/rknanod/kport/ktime.c, soc/rknanod/soc.toml.
- STOCK-V1.7.8 (RTC read/write routines, boot validation, RAM clock). REC:T10, REC:T34, REC:M2, REC:M3b, REC:M5b.
