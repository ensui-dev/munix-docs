# B5.01.01 Clock regime and operating points: the performer (door operation 1)

> B5.01.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which code changes the system PLL, the core dividers and the SRAM response bits, in which order, and what does it promise the
kernel that asks for a change? Answer: door operation 1, `clk_regime(point)`, is the **performer**. The kernel's clock handler decides
*which* operating point both cores need; this operation runs the builder-generated register sequence for that point (PLL factors, slow
mode, dividers for every PLL-fed consumer, response bits, watchdog and PWM re-arm, read-back), keeps the register-level invariants I2, I3,
I5, I6, I7 (register side), I8, I10 and I11, and returns the measured duration, the lock time and the achieved clocks. It holds the
operating-point table as data: **T-144** (VCO 432 MHz, PLL out 144 MHz; core A from {144, 72, 36} with pclk fixed at 36 MHz, the chosen variant PV-36; core B from {144, 72, 36}; no response bit anywhere), **200 MHz with the response cycle** as the documented way
back, T-148/T-150 only after the SRAM margin test, and the turbo point (relock to VCO 576, core B 288 MHz with the HIGHRAM bits) disabled
until its switch tests pass. A request outside the enabled table is refused with the best enabled point as an offer. Divider-only changes
take the fast entry of door operation 2. Resident. Status: WORKING; the frame is settled (design around T-144 until the device tests;
decision in the kernel, register writes behind the door).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50101-1 | Integer-mode PLL: VCO = 24 MHz / REFDIV × FBDIV, out = VCO / POSTDIV1 / POSTDIV2; legal Fref 1-40 MHz, VCO 400-1600 MHz, FBDIV 16-1600 (intersection of the two TRM lists), POSTDIV1/2 1-7; factor changes only in slow mode; a POSTDIV change may emit a two-VCO-period pulse | [V] | TRM-RKNANOD-V1.0 ch3.6, ch3.10 A-C pp. 24, 54-56; DS-RKNANOD-V1.8 table 3-5 p. 37 [V prelim] |
| F.B50101-2 | One PLL feeds both cores and every PLL-select peripheral: core A = F/(CLKSEL0[2:0]+1), core B = F/(CLKSEL0[14:12]+1), each divider 1-8; pclk = core A / 2^CLKSEL1[9:8]; the two cores pick independently but only from one eight-step ladder | [V] | TRM-RKNANOD-V1.0 fig. 3-2, ch3.7 CLKSEL0/1 |
| F.B50101-3 | Any clock up to 150 MHz is reachable in integer mode (150 = 600/4 or 450/3; 144 = 432/3 = 576/4); 144 MHz is chosen for margin below the TRM's "about 150 MHz" single-cycle bound, not because it is the highest reachable value | [V] [D] | TRM-RKNANOD-V1.0 ch3.10, ch12.3.1 p. 261; § 3 Claim 1 |
| F.B50101-4 | From VCO 400 the reachable clocks are 400, 200, 133.3, 100, 80, 66.7, 57.1, 50 MHz: 144 and 150 are not among them; core A 144 with core B 100 has no solution from one PLL | [D] | § 3 Claim 1 |
| F.B50101-5 | SRAM response cycle: each bank's bit (GRF_INTER_CON0 bit 6 PMU-SRAM, 12 SYSRAM0, 13 SYSRAM1, 14 HIGHRAM0, 15 HIGHRAM1, 5 boot ROM) adds one wait state; needed above about 150 MHz, good to about 300 MHz; a missing bit gives wrong data without a fault (no ECC, no parity); a bank follows the clock of its own bus (SYSRAM, PMU-SRAM: core A; HIGHRAM: core B) | [V] | TRM-RKNANOD-V1.0 ch12.3.1 p. 261, ch4 GRF_INTER_CON0 |
| F.B50101-6 | With the bit on, every non-sequential read costs one more cycle: throughput factor 0.616 for core-A control code and 0.65 for core-B decode; break-even against 150 MHz single-cycle at 244 MHz (core A) and 231 MHz (core B) | [M] [D] | REC:T10 |
| F.B50101-7 | Lock bound 1500 Fref cycles (62.5 µs at Fref 24, 375 µs at Fref 4); measured 82 µs at Fref 4 = 328 Fref cycles, so est. 13.7 µs at Fref 24 | [V prelim] [M] [D] | DS-RKNANOD-V1.8 table 3-5 note 2; REC:M4D |
| F.B50101-8 | PLL power (3.3 V analog, scaling (Fvco/1 GHz)^1.5, plus 3 µW/MHz digital): 2.03 mW at VCO 400, 2.23 at 432, 2.35 at 450, 3.17 at 576 (typ) | [V prelim] [D] | DS-RKNANOD-V1.8 table 3-5 |
| F.B50101-9 | pclk consumers that need re-arming after a pclk change: WDT period (2^(16+TORR) pclk, new TORR applies at the next kick), PWM period and duty, I2C CLKDIV (between transactions); none for UART1, timers, SAR-ADC (24 MHz select) or the ACODEC PLL | [V] | TRM-RKNANOD-V1.0 ch20.3-20.4, ch21, ch22.3.2, ch3.7 CLKSEL2/6/9 |
| F.B50101-10 | The storage hosts' cclk_in divides the PLL output (or the crystal) by CLKSEL7: a relock changes the card clock unless the ratio is rewritten in slow mode | [V] | TRM-RKNANOD-V1.0 ch3.7 CLKSEL7 |
| F.B50101-11 | The CRU is not reset by SYSRESETREQ; CRU and GRF stores take a per-bit write mask in bits 31:16 (single masked stores, no read-modify-write); APLL_CON2 has no mask | [V] [M] | TRM-RKNANOD-V1.0 ch3.7; REC:M13a |
| F.B50101-12 | Today `rk_clk_set` (`soc/rknanod/clk/clk.c`): slow mode → core ÷1, APB ÷2 → RSTMODE, PD, CON2 → factors → response bits 6/12/13 set iff the new clock ≥ 150 MHz → PD off → lock poll, 5 ms timeout → core divider → APB divider → normal mode; about 30 µs of fixed 2 µs and 10 µs guards | [V] | MUNIX@8e4d7b4 |
| F.B50101-13 | Today, on lock timeout, `rk_clk_set` clears the response bits and returns ENOLOCK with the system still in slow mode (24 MHz); both callers (`soc/rknanod/first/first.c`, `soc/rknanod/system/system.c`) discard the result (**MUNIX, partly fixed**) | [V] | MUNIX@8e4d7b4 |
| F.B50101-14 | Today the PLL is set only at start (the first stage, then the kernel entry again, both 200 MHz from REFDIV 6 / FBDIV 100 / POSTDIV 1·2, Fref 4): no run-time relock exists | [V] | MUNIX@8e4d7b4 |
| F.B50101-15 | Today's response-cycle threshold is 150 MHz compared with `>=` on the system side and on core B's side (`soc/rknanod/clk/clk.c`, `soc/rknanod/coreb/coreb.c`); the stock firmware switches the system bits from 180 MHz and core B's from 300 MHz | [V] | MUNIX@8e4d7b4; AP30-STOCK-FW |
| F.B50101-16 | Today's `rk_clk_set` leaves core B's divider, the HIGHRAM bits 14/15 and the storage hosts' CLKSEL7 ratio for the old PLL output, and runs with interrupts open and no clock lock (the dividers and bits: **not a fault with today's steps of 50 and 200 MHz; a condition for any step that changes the PLL** (36/72/144 would): `rk_clk_set` has only start-up callers (first.c, system.c); at run time `rk_clk_core_div` (soc/rknanod/coreclk) leaves the PLL alone and changes only core A's and the APB divider, and `coreb_start` sets core B's divider and the HIGHRAM cycles after each power-up [MUNIX@0c459d1]; telling the parts of a change: **MUNIX, partly fixed**) | [V] | MUNIX@8e4d7b4 |
| F.B50101-17 | The stock firmware's clock change masks its audio service, tells core B (mailbox), suspends DMAC1 channels 0-4 while the I2S channel 5 keeps running, programs, resumes, notifies core B again and re-times SysTick, the card clocks and the LCD bus timing | [V] | AP30-STOCK-FW |
| F.B50101-19 | After a switch from 200 MHz to the crystal the next three GRF stores were lost; a DSB and a short wait before them fixed it; the upward direction and the wait's minimum are not measured | [M] [U] | REC:T40; T.A2.910-W |
| F.B50101-18 | No maximum core frequency is printed in the TRM or the datasheet; the stock firmware runs core A at 150 MHz (÷3 of 450) without the system bits and core B up to 450 MHz with the HIGHRAM bits from 300 MHz: evidence the paths tolerate these clocks, not a specification | [V absence] [V] | TRM-RKNANOD-V1.0 ch3; DS-RKNANOD-V1.8; AP30-STOCK-FW |

## 3. Derivation
**Claim 1: the clock question is a choice of table, not of one number per core.** From F.B50101-2 both cores take F/a and F/b with
a, b ≤ 8. So a per-core need (for example core B ≥ 100 MHz) lands on the next ladder step of the chosen PLL output: with F = 144 the
steps are 144/72/48/36/28.8/24/20.6/18. From F.B50101-1 with Fref 24: VCO 432 gives 144 with POSTDIV 3·1; VCO 400 (today) cannot give
144 or 150 (F.B50101-4: 400/n for n = 1..8 and the POSTDIV products). Core A 144 with core B 100 needs 100·b = 144·a, no integer solution
with a, b ≤ 8. Core A 150 with core B 100 needs PLL out 300 (VCO 600), +1.1 mW of PLL power all the time (F.B50101-8). Landing core B one
step high (100 wanted, 144 given) costs 0.13-0.53 mW of idle cycles *if core B sleeps with WFI*, less than any extra VCO. Assumptions: core
B's idle loop is WFI (if it spins, landing high costs about 2 mW and the conclusion flips; rule for the CPU handler's dispatcher, not this page).
Breaks if: a device test shows the 3 µW/MHz digital term is per MHz of output, not of VCO (changes the PLL delta by ≤ 30 %, not the order).

**Claim 2: T-144 with PV-36 is the table the performer holds first.** VCO 432 is a multiple of 24, so Fref = 24 MHz and the lock bound is
62.5 µs (est. 14 µs) against today's 375 µs (F.B50101-7); PLL power +0.20 mW over today. Every T-144 point is at or below 144 MHz, so no
response bit is ever set (F.B50101-5) and every point change is a divider write (no relock). PV-36 keeps pclk at 36 MHz on all three
core-A levels (÷4 at 144, ÷2 at 72, ÷1 at 36), so no pclk consumer needs re-arming on a core-A change (F.B50101-9) and the divider switch
never waits for an open I2C transfer. T-144's other menu {144, 48, 24} changes pclk (36 ↔ 24) and needs the WDT/PWM/I2C re-arm; it is
held as an alternative row set, not enabled. Figures at T-144 points: APB access 94 ns = 13.5 core-A cycles at 144 / pclk 36; 121 ns at
pclk 24. Breaks if: the SRAM margin test finds errors below about 158 MHz (then 144 has less than 10 % margin; drop to 136-140).

**Claim 3: the way back is held as data, not as code.** Today's 200 MHz with the response cycle stays the documented way back.
That regime is a second row set in the same table (VCO 400, core A 200 with bits 6/12/13, pclk 25, core B 100; screen-off core A 50), run
by the same sequence. So returning to it is a table choice the builder makes, with no code difference and no second copy of the switch
logic. 200 MHz with the bits is dominated on speed and energy (core B at 200 with the bits is 130 MHz effective, F.B50101-6), which is why
it is the way back and not the default.

**Claim 4: the order inside a relock is forced by four hazards.** (a) A bank above ~150 MHz without its bit corrupts silently
(F.B50101-5): in a relock, write each bank's bit for the *new* clock **inside slow mode**, where every bank runs from the crystal and any bit value is safe: one store serves a rise and a fall (today's code does the same, F.B50101-12); the store follows a DSB and a short wait after the switch to the crystal and is read back, and slow mode is left only if the bits read back as written (F.B50101-19); on a mismatch the system stays on the crystal and reports it. A divider-only change with the PLL running has no slow mode: there the bit is set **before** the clock can rise past the bound and cleared only **after** the fall (C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay R.C40107-2, R.C40107-15). (b) In slow mode
every PLL-fed divider can be set for the *new* PLL output before normal mode returns (F.B50101-10); if it is not, the first cycle after
normal mode runs the consumer at new-PLL / old-ratio: core B at 200 MHz without bits after 200 → 400 (today's defect: **MUNIX, not fixed**), the card at 72 MHz
after 144 → 288. The storage hosts' CLKSEL7 fields are a declared pair with op 5 (B5.00.03 Claim 2, decided 2027-01-02): op 1 derives each
host's new ratio from the card-clock limit op 5 stored (Hz, per host) and the new PLL output, never from the old ratio, and writes only that
host's half through the write mask (0x9F00 / 0x009F); op 5 writes its ratio only under the clock lock, so no relock runs between its
computation and its store. (c) Normal mode without lock is forbidden; the lock poll is bounded by ≥ 1500/Fref + margin. (d) The pclk consumers read
their derived values at their next event: the WDT must be kicked *before* a pclk rise (else the running count may expire early) and given
its new TORR; PWM period and duty written in the safe order; I2C CLKDIV between transactions. Hence the sequence in § 4 (R.B50101-4).
Assumption: the CRU's dividers and mode mux are glitch-free as drawn (TRM fig. 3-2); breaks if the odd POSTDIV 3 costs SRAM margin (then
T-576/4, VCO 576 with POSTDIV 2·2, gives the identical ladder from an even divider).

**Claim 5: the performer decides nothing and refuses what breaks a hardware rule.** The handler knows needs, owners, ARM states and
dwell; the performer knows register words, ordering rules and the re-arm list (the split of the switch-cost study). A request names a
point index. The performer checks: index in the table, point enabled in this build, the table CRC, and the hardware-readable ARM
conditions of invariant I4 (USB core held for a relock; storage host not in a data phase when the card ratio must change; DMAC1 enabled
channels within the allowed set). It cannot see an open I2C transaction or the PCM lead; the handler owns those sides of I4. A refused
request returns the best enabled point (the table names each point's fallback), so the handler can re-plan without guessing.

**Claim 6: costs.** S1 divider-only is op 2's (0.55-0.74 µs under PV-36). A relock T-144 ↔ T-288 costs ≈ 53.5 µs each way with today's
guards (bound 102 µs, up to 124 µs with worst-case DMA drains) and ≈ 21 µs (bound 70 µs) without them, if the guard test allows; the
system runs at 24 MHz for nearly all of it, with interrupts open under the clock lock. During that window the I2S feed keeps running:
its service margin at 192 kHz drops to 1.12× (rule ≥ 2×) with every other DMAC1 channel suspended, which is why invariant I1 admits the
relock at ≥ 176.4 kHz only after the relock-under-playback test. OP-0 entry ≈ 7 µs, exit = a relock plus moving the card back. Energy of
any switch < 1 µJ: switching costs latency and correctness, not energy. All figures [D] at T-144 points (core A 144, pclk 36) unless
labelled; the timing model is to be confirmed by SC-2.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50101-1 | The clock handler in the kernel decides the point; door op 1 performs it from one request "go to point p"; no program, service or namix part names a frequency or calls op 1 | Claim 5 | 0 · 0 · one call ≈ 20-40 cycles · 0 | policy in set-up code, or set-up code in the kernel | SETTLED |
| R.B50101-2 | The table held by op 1 is builder-generated data: per point the register words (APLL_CON0/1, MODE_CON, CLKSEL0/1, GRF_INTER_CON0 bits; CLKSEL7's ratios are derived at the relock from op 5's stored card-clock limits, pclk-derived re-arm words), its class (S1, S3, OP-0), an enabled flag and a fallback index, all under the door CRC; a new board or table changes data, not code | Claim 3, 5 (sequences as data, an open decision) | ≈ 16-24 B per point, ≈ 12 points → ≈ 0.2-0.3 KB [D] · 0 · 0 · 0 | switch logic duplicated per regime; untestable tables | WORKING |
| R.B50101-3 | First table: T-144 with PV-36 (REFDIV 1, FBDIV 18, POSTDIV 3·1, DSMPD 1; core A {144, 72, 36}, pclk 36; core B {144, 72, 36}; no response bit). Held but disabled: T-144's {144, 48, 24} menu, T-148 (REFDIV 2, FBDIV 37, 3·1) and T-150 (REFDIV 4, FBDIV 75, 3·1) until the SRAM margin test, OP-4 (REFDIV 1, FBDIV 24, POSTDIV 2·1; core A ÷2, core B ÷1 + bits 14/15) until SC-3, SC-4 and SC-6, OP-0 (PLL off) until SC-10 | Claim 2; the choice of PV-36 | table rows only · 0 · 0 · +0.20 mW PLL vs today (T-144) | 200 MHz + bits is slower and 1.2 mW dearer on core B | SETTLED (target) / WORKING (rows until their device tests) |
| R.B50101-4 | Relock order (S3): check the request and the readable ARM conditions → slow mode (crystal ÷1) → RSTMODE, PD, CON2 4-phase off → factors → in slow mode: core A, core B and CLKSEL7 ratios for the new output (CLKSEL7 per host from the limit op 5 stored, masked to that host's half) → PD off → lock poll (timeout ≥ 1500/Fref + margin) → still in slow mode: DSB + short wait, then each bank's response bits for the new clock in one store, read back (F.B50101-19); on a mismatch stay in slow mode, return the achieved 24 MHz and report it → normal mode → re-arm pclk consumers if pclk changed (WDT kick first on a rise, then TORR; PWM in safe order; I2C CLKDIV words handed back) → read back → return | Claim 4; I2, I3, I6, I10, I11; F.B50101-19 | 0 · ≈ 0.4-0.5 KB [D] · 53.5 µs est. (21 µs without guards) · < 1 µJ per switch | silent SRAM corruption, card at 72 MHz, core B at 200 without bits, unlocked PLL | WORKING |
| R.B50101-5 | Response bits belong to op 1/op 2 only (GRF_INTER_CON0 bits 5, 6, 12-15): in a relock written for the new clock inside slow mode in one store (after a DSB and a short wait, read back, since a GRF store near a clock switch can be lost, F.B50101-19; slow mode is left only when the read-back matches, else the system stays on the crystal and reports it); on a divider-only change with the PLL running, set before a rise past the bound and cleared after a fall; the threshold is a table property computed by the builder from the bound, with "above" meaning strictly greater once the SRAM margin test makes 150 MHz a point | F.B50101-5; I2, I8; `>=` stays on the safe side until the test passes | 0 · 0 · +0.1 µs per direction when used · 0 | silent corruption (set too late) or a 35 % slower 150 MHz point (set at 150) | SETTLED (forced by F.B50101-5) for the order; WORKING for `>` |
| R.B50101-6 | Lock failure: stay in slow mode (24 MHz), keep every bit that is safe for 24 MHz (bits only add wait states), return TIMEOUT with detail ENOLOCK and the achieved clocks; never normal mode without lock; the caller records it (the start stage in the hand-over record, the kernel in its report) and the handler plans from the achieved point | I6; F.B50101-13 | 0 · ≈ 20 B · bounded by the timeout · 0 | a silent 24 MHz system with plans made for 144 | WORKING |
| R.B50101-7 | Return measured duration (TIMER1 ticks), lock time and achieved per-core clocks and pclk; the kernel compares them with the table and the switch-cost budget; the performer never re-derives the current point from registers before acting (the handler knows it) but reads back once at the end | I11; today's 7 CRU reads + two 64-bit divisions per switch | 0 · ≈ 30 B · 2-4 APB reads ≈ 0.2-0.4 µs · 0 | masked time wasted on re-derivation; a wrong table undetected | WORKING |
| R.B50101-8 | Refuse, never approximate: index out of range → INVALID; a disabled point → INVALID with r1 = the point's fallback index (the best offer, B5.00.06); a relock while the USB core is started → DENIED; a card-ratio change while the host is in a data phase → BUSY (retry at the handler's burst boundary) | Claim 5; I4 | 0 · ≈ 40 B · ≈ 10-30 cycles · 0 | underrun instead of degradation; a lost card command | WORKING |
| R.B50101-9 | A relock is never one critical section: it runs with interrupts open under the kernel's clock lock (no ISR or task starts a DMA, I2C or card transfer while it is held); the door's own critical sections cover only multi-store steps that must not be split | I7 | 0 · 0 · 0 · 0 | 50-124 µs of masked interrupts, or a transfer started on a moving clock | WORKING |
| R.B50101-10 | After a core-B divider change op 1 returns the new core-B clock; the kernel writes it into core B's control block and rings core B (the mailbox is a kernel operation); op 1 writes nothing in HIGHRAM | B5.01.17 | 0 · 0 · 0 · 0 | core B's SysTick, `time_us` and PCM scrub on the old clock (after 144 → 36 the scrub period is 64 ms > the 42.7 ms ring at 192 kHz) | WORKING |
| R.B50101-11 | Op 1 is resident and carries a per-operation CRC checked before every call (it is rare and ≥ 20 µs long); the first clock set-up of the start stage is an op-1 call, so first set-up and re-set-up share one copy | the door's residency rule (storage, clock and reset never reloaded) | ≈ 0.9 KB resident [snapshot: pre-release build sizes 2027-01-01] · CRC ≈ 11 cycles/B ≈ 10 k cycles ≈ 69 µs at 144 MHz per call · 0 | a damaged clock sequence runs; two copies drift | WORKING |
| R.B50101-12 | Never: a POSTDIV or FBDIV change in normal mode; usb480m as core A's source; gating `clk_sys_core`, `hclk_logic` or `pclk_logic`; a clock above the single-cycle bound before its bank's bit; the boot ROM's own PLL routine | I10; the ROM routine's unit bug and missing slow-mode step | 0 · 0 · 0 · 0 | clock death until the 8 s cut; corruption; a hang | SETTLED (forced by F.B50101-1, F.B50101-5) |
| R.B50101-13 | Every switch is proven by a non-zero read-back: APLL_CON0/1 hold the non-zero factors, CLKSEL0/1 the new dividers, MODE_CON bit 0 = 1 and, after a relock, the lock bit = 1; re-armed WDT TORR and PWM PERIOD read back non-zero; a lost store reads 0 or the old value and is never taken for success | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2-6 APB ≈ 0.2-0.6 µs · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50101-1 | PLL does not lock (cold cell, low battery) | slow mode kept, TIMEOUT/ENOLOCK, achieved 24 MHz returned; handler degrades or stops by policy | T.S1-04 |
| E.B50101-2 | Request for OP-4 while USB is started | DENIED; handler leaves the need pending or refuses it with the best offer | T.B5.102-E |
| E.B50101-3 | Request for a point disabled in this build (T-150 before the margin test) | INVALID, r1 = fallback (T-144 equivalent), the best offer | T.B5.102-E |
| E.B50101-4 | Relock during 192 kHz playback | allowed only with every other DMAC1 channel suspended and the PCM lead ≥ 10 × the relock bound; the window's I2S margin is 1.12× | SC-3 |
| E.B50101-5 | Relock with the card on the PLL select mid-transfer | BUSY; the handler retries at the burst boundary; the CLKSEL7 ratio is rewritten in slow mode with the card idle | SC-6, SC-13 |
| E.B50101-6 | Core B running when its divider or the PLL changes | core-B divider set in slow mode for the new output; HIGHRAM bits for the new clock, written inside slow mode and read back; new clock returned for the kernel's notify | SC-8, SC-13 |
| E.B50101-7 | Read-back differs from the table after the switch | return CORRUPT with the differing register; no retry loop; the kernel reports and plans a reboot | T.B5.103-E |
| E.B50101-8 | Op 1 called while op 2 or another op 1 runs (re-entry from an ISR-driven service) | BUSY (the door is not re-entrant; ISRs never call it) | T.B5.103-E |
| E.B50101-9 | Watchdog during the 24 MHz relock window | pclk 12 MHz lengthens the period ×3: the safe direction; no re-arm inside the window | SC-2 |
| E.B50101-10 | A handover record says 200 MHz but the CRU reads 48 MHz | not op 1's case: the kernel refuses the record; op 1 is called only with a point the handler chose after reading the achieved clocks | T.S1-05 |
| E.B50101-11 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.103-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50101-1 | Fref 24 MHz for every held PLL setting where the VCO allows (432, 576): 62.5 µs lock bound instead of 375 µs | 6× shorter relock bound; est. 14 µs | 0 · 0 · 0 · +0.20 mW for VCO 432 vs 400 (the table's, not the optimisation's) | C4.01.04 | WORKING |
| O.B50101-2 | Drop clk.c's 2 µs and 10 µs guards if SC-1 shows them unnecessary | relock 53.5 → 21 µs | 0 · −20 B · −32 µs per relock · 0 | C4.01.07 | PENDING SC-1 |
| O.B50101-3 | Table-driven words instead of re-deriving the current clock | no 64-bit divisions in the sequence | ≈ 0.2-0.3 KB table · −0.1 KB code [D] · −1.8 µs at 200 MHz per switch · 0 | C4.01.01 | WORKING |
| O.B50101-4 | Choose OP-4's dividers so core A stays 144 and pclk 36 on both sides (T-144 ÷1/÷4, T-288 ÷2/÷4) | no WDT/PWM/I2C re-arm after a relock | 0 · 0 · 0 · 0 | C4.01.07 | WORKING |
| O.B50101-5 | T-576/4 (VCO 576, POSTDIV 2·2) as a spare row with the identical ladder from an even divider | a fallback if odd dividers cost margin | one row · 0 · 0 · +0.94 mW while used | A2.04.09 | PENDING T.B5.105-W |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50101-1 | any SRAM read on a bank above ~150 MHz | bit set late or cleared early | none at the time (no ECC); code CRC at idle; read-back of GRF bits | reboot | R.B50101-4, R.B50101-5 |
| C.B50101-2 | the point table | wild store, DMA, bad build | door CRC and per-op CRC before the call; builder host test | refuse + planned reboot → reload from the stored original | R.B50101-2, R.B50101-11 |
| C.B50101-3 | a clock register | stray writer (any code can write the CRU: no MPU) | read-back after each switch; the kernel's idle owner audit | door rewrites the current point's words; report the writer if named | one owner per field (the ownership table) |
| C.B50101-4 | a card command or data block | card clock above 50 MHz after a relock (old ratio) | CRC errors on the bus | the storage driver's recovery | R.B50101-4 step "ratios in slow mode" |
| C.B50101-5 | core B's timing (heartbeat, timeouts, PCM scrub) | clock changed, core B not told | core B's heartbeat rate check (SC-8) | the kernel's notify | R.B50101-10 |

## 8. Protection and security
Detection and repair, not prevention: any native code can write the CRU and the GRF (no MPU, no block refuses an unprivileged access), so
a stray or hostile store can change a clock or clear a response bit (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). What this operation gives: one owner of every clock field (the
build-checked ownership table), read-back after each switch, a CRC'd table, and refusal instead of guesses. The weakest path is a store
that clears a response bit while the clock is high: silent corruption until the next idle audit. A checked app cannot form the door's
address; a trusted-image bug can, and only the audit finds it. Persistence: none (CRU state is rebuilt at every boot by the start stage's
op-1 call).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Are the 2 µs guards needed around divider and mode writes? | SC-1 | no fault, CRC clean, no underrun over 10⁶ toggles | any fault | O.B50101-2 |
| Single-cycle SRAM margin above 144/148/150 MHz per side (bits off, march test + known-answer loop, warm) | T.B5.104-W | error-free to ≥ 160 MHz on both sides | first error < 158 MHz | T-144 vs T-148/T-150 rows; the 10 % rule |
| Does an odd divider (POSTDIV 3, CLKSEL0 ÷3) cost SRAM margin? | T.B5.105-W | same failure frequency ±1 step | odd paths fail ≥ 1 step lower | T-144 vs T-576/4 |
| Lock time vs Fref | SC-4 | 13.7 µs at Fref 24 ±20 % | ∝ 1500/Fref | relock estimate vs bound |
| Does a POSTDIV change in slow mode keep the lock? | T.B5.106-W | lock bit stays 1 | lock drops | whether T-144 ↔ T-432 is cheap |
| Response-cycle factor on core B at 288 MHz | T.B5.107-W | 288 with bits ≈ 1.25-1.35 × the 144 throughput | < 1.15 × | OP-4 kept or dropped |
| Relock during 192 kHz playback | SC-3 | zero underruns over 10⁴ relocks | any underrun | I1's exception |
| Card ratio rewritten in slow mode without an MSHC clock update | SC-6 | zero CRC errors over 10⁴ relocks | errors or re-initialisation | the slow-mode step vs a full host clock update (+4 µs) |
| Do the switch paths keep I1-I3, I5, I6 (emulator warnings) | SC-13 | no warning after the fixes | warnings | performer correctness before any device run |
| Every table row legal and self-consistent | T.B5.101-H | builder check passes for all rows (PLL ranges, bits iff clock > bound, fallback chain ends in an enabled point) | any row fails | R.B50101-2 |
| Refusals, BUSY and read-back mismatch behave as specified | T.B5.102-E, T.B5.103-E | codes and r1 as § 4 | another code or a hang | R.B50101-8 |

## 10. Cross-links
- [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../../chip/04-cru/09-reachable-operating-points.md) — every point the PLL and dividers can reach; this page holds a chosen subset as data.
- [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../../chip/04-cru/02-plls.md) — PLL fields, slow mode, lock, VCO window.
- [A2.04.06 Frequency-change procedure](../../chip/04-cru/06-frequency-change-procedure.md) — the hardware procedure this operation implements.
- [A2.03.02 SRAM response-cycle control](../../chip/03-sram-and-boot-rom/02-response-cycle-control.md) — the bank bits and their bound.
- C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores — the kernel decides the point from stated needs and calls this operation.
- C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay — home of invariants I1-I11, the switch-cost table and dwell; this page is the performer's contract.
- C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler — a job's minimum speed on the core it runs on, rounded up the ladder.
- C4.01.04 System PLL VCO — the lowest VCO for the chosen table.
- C4.01.06 Quiesce path: what the kernel stops before a domain, a bank or the PLL changes under live masters — what the kernel stops before a relock.
- [B5.01.02 Core divider switch within the table (door operation 2)](02-clk-core-div.md) — door op 2, the divider-only fast entry into the same table.
- [B3.02.01 First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point](../04-first-set-up/01-clocks.md) — the start stage's first op-1 call and the ENOLOCK record.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — achieved clocks and lock result handed to the kernel.
- [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../06-setup-door/03-register-ownership-table.md) — op 1 is the only writer of the clock fields.
- [B5.01.17 What stays out of the door: hot paths and the panic path](17-what-stays-out-of-the-door.md) — the mailbox notify and the WDT kick stay kernel operations.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · DS-RKNANOD-V1.8 · CM3-TRM-r2p0-DDI0337 · MUNIX@8e4d7b4 · REC:T10 · REC:M4D · REC:M13a · AP30-STOCK-FW · REC:T22 · REC:T35 · REC:T40
