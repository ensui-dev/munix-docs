# B5.01.02 Core divider switch within the table (door operation 2)

> B5.01.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: how does a core's clock change between two points of the same PLL setting, fast enough to happen at every screen wake and every
format change, without breaking the interrupt-latency budget? Answer: door operation 2, `clk_core_div(point, current)`, is the
divider-only entry into the operating-point table held by door operation 1. It writes one or two masked CRU stores (core A's divider and
the pclk divider in the order that keeps pclk at or below the larger of its old and new values, or core B's divider alone), re-arms the
pclk consumers only when pclk changes, reads the dividers back once, and returns the measured time and the achieved clocks. With the PV-36 menu (core A 144/72/36, pclk fixed at 36 MHz) a core-A switch costs **0.55-0.74 µs** and needs no re-arm at all; T-144's
other menu (144/48/24) costs 1.0-1.4 µs with the WDT and PWM re-arm inside; a core-B switch costs about 0.25 µs on core A plus core B's
own notify handler. Today's `core_slow` path costs **10.4-11.9 µs, 7.3-10.5 µs of it with interrupts masked**, because it re-derives the
current clock (seven CRU reads, two 64-bit divisions) and waits two 2 µs guards inside the critical section. A request that needs a relock
is refused and goes to op 1. Resident, no per-operation CRC (frequent; the idle audit covers it). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50102-1 | Core A = PLL_MUX_CLK/(CLKSEL0[2:0]+1); core B = PLL_MUX_CLK/(CLKSEL0[14:12]+1), source select bit 15; pclk = core A / 2^CLKSEL1[9:8]; CLKSEL0 and CLKSEL1 are separate masked registers, so core A and pclk cannot change in one store | [V] | TRM-RKNANOD-V1.0 fig. 3-2, ch3.7 CLKSEL0/1 |
| F.B50102-2 | A divider-only change leaves the PLL output, and with it the storage hosts' cclk_in (CLKSEL7 divides the PLL output, not core A), unchanged | [V] | TRM-RKNANOD-V1.0 ch3.7 CLKSEL7 |
| F.B50102-3 | On T-144 every level is ≤ 144 MHz, so no response bit changes in a divider switch | [D] | § 3 Claim 2 |
| F.B50102-4 | PV-36: core A ÷1/÷2/÷4 = 144/72/36 with the APB divider ÷4/÷2/÷1, pclk 36 MHz at all three; T-144 menu: ÷1/÷3/÷6 = 144/48/24 with ÷4/÷2/÷1, pclk 36/24/24 | [D] | § 3 Claim 2 |
| F.B50102-5 | APB access (read, or masked store + DSB) 2 pclk + 38 ns: 94 ns at pclk 36, 121 ns at 24; 64-bit division 50-150 cycles (library routine) | [M] [U] | REC:T10 |
| F.B50102-6 | Today `core_slow` (`soc/rknanod/coreclk/coreclk.c`): enters a critical section, pauses the named DMA channels, calls `rk_clk_core_div(slow ? 4 : 1, slow ? 1 : 3)`, resumes them, leaves the section, then calls `rk_clk_sys_hz` again; on T-200 that is core A 200 ↔ 50 with pclk 25 both times | [V] | MUNIX@8e4d7b4 |
| F.B50102-7 | Today `rk_clk_core_div` (`soc/rknanod/clk/clk.c`) reads the PLL setting and the current clock from the CRU (seven register reads, two 64-bit divisions), then, inside its own critical section, writes CLKSEL1 then CLKSEL0 on a rise or CLKSEL0 then CLKSEL1 on a fall with a 2 µs guard after each, and sets or clears the system response bits at 150 MHz with `>=` | [V] | MUNIX@8e4d7b4 |
| F.B50102-8 | Today the DMA pause (`rk_dma_pause`) sets the channel's suspend bit and returns without waiting for the FIFO to empty (**MUNIX, not fixed**) | [V] | MUNIX@8e4d7b4 |
| F.B50102-9 | Today `rk_coreb_set_clock(max_hz)` (`soc/rknanod/coreb/coreb.c`) reads four CRU registers, divides, writes CLKSEL0[15:12] and returns the largest ladder value ≤ its argument (a cap, not a floor); it notifies nobody | [V] | MUNIX@8e4d7b4 |
| F.B50102-10 | Core-B clock dependants live on core B (dispatcher SysTick heartbeat with the PCM scrub every 16th tick, `time_us` for modules, HIFIACC poll limits in cycles); core A cannot re-arm them inside its own critical section | [V] [D] | MUNIX@8e4d7b4 |
| F.B50102-11 | USB HS needs hclk ≥ 48 MHz while the controller runs; hclk = core A | [S] [D] | USB-2.0 (HS bus timing); TRM-RKNANOD-V1.0 fig. 3-2 (hclk = core A) |

## 3. Derivation
**Claim 1: the order of the two core-A stores bounds pclk.** pclk = core A / 2^k. Raising: write CLKSEL1 (APB divider) first, then CLKSEL0;
lowering: CLKSEL0 first, then CLKSEL1. Between the two stores pclk is at most max(old, new) and may dip below both (PV-36 144 → 72: after
the first store core A is 72 with ÷4, pclk 18 for ≈ 0.1 µs). A dip is the safe direction for every pclk consumer (WDT period longer, I2C
SCL slower, one PWM period longer); an overshoot is not (I2C above 400 kHz, WDT early). So the order is forced; the dip needs nothing
[D from F.B50102-1]. Breaks if a pclk consumer had a minimum frequency (none on this chip's APB users, TRM ch20-22).

**Claim 2: PV-36 removes the re-arm from the divider switch.** With pclk equal before and after (F.B50102-4), the WDT period, PWM period and
duty and I2C CLKDIV stay right; only core A's SysTick (the wheel sampler, a kernel timer at the core clock) needs a new reload. So a PV-36
switch is two CRU stores with DSB (2 × 94 ns), the final read-back of CLKSEL0/1 (2 × 94 ns), the argument check and the call (≈ 20-40
cycles): **0.55-0.74 µs** at the T-144 points [D; SC-2 will check]. T-144's 144/48/24 menu changes pclk (36 ↔ 24), adding the WDT (kick
before a rise, then TORR), PWM (period and duty in the safe order) and the deferred I2C re-time: **1.0-1.4 µs**, plus the constraint that
the switch waits for an open I2C transaction to end (up to ≈ 75 µs for a 3-byte DAC write at 400 kHz). PV-36 is the chosen menu.

**Claim 3: today's 10-12 µs come from re-derivation and guards, not from the hardware.** From F.B50102-6/7 the masked window contains:
two 2.08 µs guards; seven APB reads plus two 64-bit divisions to re-derive the current clock (≈ 1.8 µs at 200 MHz, ≈ 4.8 µs at 50 MHz);
the DMA hold and release of two channels (≈ 0.3 µs). Derived totals: 200 → 50 MHz 10.35 µs (8.50-12.75), 7.26 µs masked; 50 → 200 MHz
11.89 µs (9.29-15.04), 10.49 µs masked — half of the kernel's 20 µs critical-section budget [D from the code; not yet measured: SC-2]. The
handler already knows the current point, so the performer takes the register words from the table and reads back once at the end
(invariant I11). Verified against the code at munix@8e4d7b4: the structure matches; the times remain derived.

**Claim 4: a core-B switch cannot be made complete on core A.** One masked store of CLKSEL0[14:12] (mask 0x7000, never bit 15) changes core
B's clock while it runs. Its dependants are on core B (F.B50102-10): after 144 → 36 without a reload, the PCM scrub runs every 64 ms, longer
than the 42.7 ms ring at 192 kHz. So the operation returns the new core-B clock and the kernel tells core B (control-block word + doorbell;
the mailbox is a kernel operation). If core B's timeouts are TIMER-based, the fire-and-forget notify is enough in both directions; the
mis-scaled interval is the doorbell latency (µs). Core-A side ≈ 0.1 µs for the CRU store (0.25 µs with the kernel's two stores); core-B
notify handler 0.36 µs at 144, 0.64 at 72, 1.18 at 36 MHz (≈ 42-52 core-B cycles) [D].

**Claim 5: the DMA hold is the kernel's, and may vanish.** A divider switch leaves the PLL output and the card clock unchanged
(F.B50102-2); display and card DMA see only a different hclk for their bus accesses. Whether they need suspending is SC-5's question; if
they do, pausing channels is a DMA-service operation (kernel), +0.35 µs, and it must wait for FIFO_EMPTY (today it does not, F.B50102-8; **MUNIX, not fixed**).
The I2S channel never pauses: its bit clock is the ACODEC PLL and its service margin at 192 kHz is ≥ 2× for core A ≥ 43 MHz.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50102-1 | Op 2 accepts only a target point with the same PLL words as the current point (compared between the two table rows, no register read); anything else → INVALID with r1 = "needs op 1" (the offer, B5.00.06) | Claim 1; B5.01.01 R.B50101-8 | 0 · ≈ 20 B · ≈ 10 cycles · 0 | a relock through the fast path without lock poll or slow mode | WORKING |
| R.B50102-2 | Core-A order: raising → CLKSEL1 then CLKSEL0; lowering → CLKSEL0 then CLKSEL1; each a single masked store with DSB | Claim 1 | 0 · 0 · 2 APB ≈ 0.19 µs · 0 | pclk overshoot: I2C above 400 kHz, early WDT bite | SETTLED (forced by F.B50102-1) |
| R.B50102-3 | No guards, no re-derivation, no 64-bit arithmetic inside the switch: words from the table; read back CLKSEL0/1 once at the end and return CORRUPT on a mismatch | Claim 3; I11 | 0 · −0.1 KB vs today [D] · −9 µs masked per switch · 0 | half the critical-section budget per switch | WORKING |
| R.B50102-4 | The caller holds the clock lock and, for a core-A change, BASEPRI at the kernel's level across the call and its own SysTick reload, so no handler runs with a stale derived value; the door re-arms only the pclk consumers it owns (WDT TORR plus the kick that applies it, PWM PERIOD/DUTY scaled from their current values) and calls op 9's re-time for each live I2C bus when pclk changes | I5, I7; B5.01.09 | 0 · ≈ 60 B (re-arm path, unused under PV-36) · 0.5-0.7 µs when pclk changes · 0 | WDT period wrong by the pclk ratio (up to ×1.5 early), backlight flicker, I2C out of spec | WORKING |
| R.B50102-5 | Core B: one masked store of CLKSEL0[14:12] (mask 0x7000, never bit 15); return the new core-B clock; the kernel writes it to core B's control block and rings core B | Claim 4 | 0 · ≈ 20 B · ≈ 0.1 µs (core A) · 0 | core B's heartbeat, `time_us` and scrub on the old clock | WORKING |
| R.B50102-6 | A request for a core's clock is a table point, never a cap: the handler rounds a job's minimum speed up the ladder; the door never rounds | B5.01.01 Claim 1 | 0 · 0 · 0 · 0 | a 100 MHz floor becomes 72 MHz on a 144 MHz PLL (U > 1 for MP3 + EQ) | WORKING |
| R.B50102-7 | Refuse core A below 48 MHz while the USB controller is out of reset (one SOFTRST0 read) | F.B50102-11; a hardware floor, not policy | 0 · ≈ 12 B · 1 APB ≈ 0.1 µs · 0 | USB HS AHB underrun | WORKING |
| R.B50102-8 | Op 2 is resident and unchecked per call (no per-op CRC): it is frequent and short; the idle audit's CRC covers it | the door's residency and CRC rules | ≈ 0.1-0.15 KB resident [D; today 184 + 58 B in the pre-release build of 2027-01-01] · 0 · 0 · 0 | a CRC check (≈ 1.5 k cycles) would make the switch about 15 times longer | WORKING |
| R.B50102-9 | The switch is proven by reading CLKSEL0/1 back (the new dividers) and, when pclk changed, the WDT TORR and PWM PERIOD (non-zero); a lost store is never taken for success | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2-4 APB ≈ 0.2-0.4 µs (counted in the 0.55-0.74 µs) · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50102-1 | Handler passes a wrong "current" index (its view is stale) | the final read-back differs → CORRUPT; no retry; the kernel re-reads the achieved clocks | T.B5.111-E |
| E.B50102-2 | Switch requested while an I2C transaction is open, T-144 menu (pclk changes) | the handler delays the switch to the transaction's end (I4); the door does not see I2C transactions | SC-12 |
| E.B50102-3 | Core-A fall while 192 kHz plays | allowed down to 48 (T-144 menu) or 72 (PV-36); never 36 at ≥ 176.4 kHz (floor 42.9 MHz, the handler's) | SC-5 |
| E.B50102-4 | Core-B change while core B is held or PD_HIGH is off | divider written anyway (it takes effect at the next start); the returned clock is what core B will see | T.B5.111-E |
| E.B50102-5 | Thrash (UI wake/sleep at 10 Hz) | the handler's dwell bounds switches (≤ 8 × 1.4 µs masked per second per core) | SC-12 |
| E.B50102-6 | Op 2 called with the response bits set by a previous table (way-back table T-200 active) | the same rules apply: bits before a rise past the bound, cleared after a fall (the T-200 rows carry them) | T.B5.111-E |
| E.B50102-7 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.111-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50102-1 | PV-36 (pclk fixed at 36) | no WDT/PWM/I2C re-arm; no wait for I2C transactions | 0 · 0 · 0 · screen-off at 192 kHz or USB: 72 instead of 48 = +0.07-0.29 mW; ≤ 96 kHz: 36 instead of 48 = −0.04-0.14 mW | C4.01.01 | SETTLED (design choice) |
| O.B50102-2 | Drop the DMA hold if SC-5 passes | −0.35 µs per switch | 0 · −30 B · 0 · 0 | C4.01.06 | PENDING SC-5 |
| O.B50102-3 | TIMER-based timeouts in the dispatcher, so the clock-changed notify to the second core needs no pre-rise handshake | one doorbell instead of ask-rescale-ack | 0 · dispatcher side · 0 · 0 | C3.06.02 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50102-1 | pclk-derived timing (I2C, WDT, PWM) | pclk overshoot from a wrong store order | I2C NAK/timeout, early WDT bite | driver retry; reboot after a bite | R.B50102-2 |
| C.B50102-2 | the kernel's view of the clock | handler and hardware disagree (stray CRU write, stale index) | read-back at the end of every switch; the kernel's idle audit | CORRUPT → re-read, report | R.B50102-3 |
| C.B50102-3 | the core's time source | divider changed without notify | core-B heartbeat rate (SC-8) | notify | R.B50102-5 |

## 8. Protection and security
As op 1: structure and detection only. A store to CLKSEL0 by any code changes a core clock; the read-back at each switch and the idle audit
attribute it. The weakest path is a write between switches, seen only at the next audit. No persistence (CRU state is rebuilt at boot).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Timing model of the divider switch (PV-36 0.55-0.74 µs; today's T-200 10-12 µs) | SC-2 | within ±30 % | > 2× | the constants; the masked-time claim |
| Guards needed? | SC-1 | no | any fault | R.B50102-3 |
| DMA hold needed? | SC-5 | zero errors without hold | any error | O.B50102-2 |
| Does core B follow a divider change today? | SC-8 | heartbeat 250/s after 144 → 36 today (defect: **MUNIX, not fixed**), 1000/s after the fix | 1000/s today | R.B50102-5 |
| Op 2 refuses relock requests, detects a stale current index and keeps its masked time ≤ 1.4 µs in the emulator's cycle count | T.B5.111-E | as § 4 | another code, or > 1.4 µs | R.B50102-1, -3 |
| Decision model thrash | SC-12 | ≤ 10 switches/s in UI sessions | thrash | dwell values (C4.01.07) |

## 10. Cross-links
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](01-clk-regime-and-operating-points.md) — door op 1 holds the table and performs relocks; op 2 is its divider-only entry.
- C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores — decides the point, holds the clock lock, re-arms SysTick, notifies core B.
- C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay — switch-cost table, dwell, I1-I11.
- C4.01.06 Quiesce path: what the kernel stops before a domain, a bank or the PLL changes under live masters — the DMA hold, if SC-5 keeps it.
- [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](09-i2c-init-recover.md) — re-time after a pclk change (T-144 menu only).
- [A2.04.06 Frequency-change procedure](../../chip/04-cru/06-frequency-change-procedure.md) — hardware order of divider writes.
- C3.06.02 The CPU handler's dispatcher: structure, size, place in the kernel image — core B reloads its SysTick on the clock-changed notify.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · MUNIX@8e4d7b4 · REC:T10 · REC:T22 · REC:T35
