# B3.02.01 First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point

> B3.02.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: who sets the clocks before the kernel, to what, in which order, and what happens when the PLL does not lock?
Answer: the ROM leaves the 24 MHz crystal (APLL in slow mode, core divider /1); the stock loader sets the APLL to 48 MHz without checking
lock; the **start-up** then sets the first operating point of the table held by the door, **once**, by calling DOOR-1: on T-144 that is
PLL 144 MHz (VCO 432 = 24 × 18, REFDIV 1, lock ≤ 62.5 µs, estimated 14 µs), core A 144 MHz with pclk fixed at 36 MHz (PV-36), core B's
divider parked for the new PLL output although core B stays held, no response cycle anywhere. Until the SRAM margin test passes, the same
call runs today's 200 MHz point with the response cycle as the documented way back. A lock failure is **recorded** (CLK_ENOLOCK, 24 MHz),
never hidden. The kernel reads the result back from the hand-over record and the CRU and never repeats the set-up. Today the first stage
and the kernel both run the full 200 MHz sequence and both discard the lock result (**MUNIX, partly fixed**). Status: table settled; sequence WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30201-1 | The ROM's reset path stores 24 (MHz) at 0x03050000, puts the APLL in slow mode (MODE_CON bit 0 = 0, 24 MHz crystal) and writes CLKSEL0[3:0] = 0 (core divider /1) | [V AP30-LOADER-STUDY § boot ROM reset] | AP30-LOADER-STUDY |
| F.B30201-2 | The ROM's 48 MHz routine (MaskROM path only) powers the APLL down and reprograms it without selecting slow mode first, and calls its delay in the wrong unit | [V AP30-LOADER-STUDY § MaskROM hand-over] | AP30-LOADER-STUDY |
| F.B30201-3 | The loader's stage A sets the APLL to 48 MHz (REFDIV 1, FBDIV 32, POSTDIV 4 × 4, VCO 768 MHz) and pclk /2, waits a fixed 1 ms and never checks the lock bit; it never writes CLKSEL0, so CLKSEL0 is as the reset or the previous run left it | [V AP30-LOADER-STUDY § stage A] | AP30-LOADER-STUDY |
| F.B30201-4 | PLL: F_VCO = F_REF/REFDIV × FBDIV, F_OUT = F_VCO/POSTDIV1/POSTDIV2; F_REF/REFDIV 1-40 MHz; VCO 400-1600 MHz | [V TRM-RKNANOD-V1.0 § 3.10; V prelim DS-RKNANOD-V1.8 table 3-5] | TRM-RKNANOD-V1.0 |
| F.B30201-5 | Any core clock ≤ 150 MHz is reachable with integer settings (150 = 600/4, 144 = 432/3 = 576/4); 144 MHz is chosen for margin below the TRM's "about 150 MHz" single-cycle bound, not because 150 is unreachable | [V TRM-RKNANOD-V1.0 § 3.10; D] | TRM-RKNANOD-V1.0 |
| F.B30201-6 | Lock worst case 1500 reference cycles after REFDIV (the reading the measurement supports): bound = 1500 × REFDIV / 24 MHz = 62.5 µs at REFDIV 1, 375 µs at REFDIV 6; measured 328 cycles = 82 µs at REFDIV 6 (estimate 13.7 µs at REFDIV 1). The TRM's 138 µs is the chip-reset wait, not the lock time | [V prelim DS-RKNANOD-V1.8 table 3-5 note 2; V TRM-RKNANOD-V1.0 § 3.8; M REC:M4D] | DS-RKNANOD-V1.8 |
| F.B30201-7 | SYSRAM and PMU-SRAM need the response cycle (GRF_INTER_CON0 bits 6, 12, 13) above about 150 MHz and HIGHRAM (bits 14, 15) likewise; violating it returns wrong data without a fault | [V TRM-RKNANOD-V1.0 ch12.3.1] | TRM-RKNANOD-V1.0 |
| F.B30201-8 | One PLL feeds core A (CLKSEL0[2:0]), core B (CLKSEL0[14:12]) and every PLL-select peripheral; the two cores choose independently from the same ladder F, F/2 … F/8 | [V TRM-RKNANOD-V1.0 fig 3-2, CLKSEL0] | TRM-RKNANOD-V1.0 |
| F.B30201-9 | Today the first stage sets 200 MHz (REFDIV 6, FBDIV 100, POSTDIV 1 × 2, pclk /8 = 25 MHz) and the kernel sets the same again at entry; both discard the ENOLOCK result (**MUNIX, partly fixed**) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:130-132, soc/rknanod/system/system.c:104-106, soc/rknanod/clk/clk.c:118] | MUNIX@8e4d7b4 |
| F.B30201-10 | Today's PLL setter: slow mode → dividers 1, APB /2 → power down, factors → response bits before the rise → power up → lock poll (5 ms timeout) → dividers → normal mode; on timeout it clears the response bits and returns ENOLOCK with the core in slow mode (24 MHz) | [V MUNIX@8e4d7b4 soc/rknanod/clk/clk.c:77-136] | MUNIX@8e4d7b4 |
| F.B30201-13 | After a switch from 200 MHz to the crystal the next three GRF stores were lost; a DSB and a short wait before them fixed it; the upward switch and the wait's minimum are not measured (home: A2.04.06 F.020406-12) | [M] [U] | REC:T40; T.A2.910-W |
| F.B30201-11 | The CRU is not reset by SYSRESETREQ; today's planned reboot restores slow mode, dividers, all gates on and resets released (except core B's) before the reset | [D from REC:M13a; V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/pmu.h:52-87] | MUNIX@8e4d7b4 |
| F.B30201-12 | pclk_logic has no documented maximum; 50 MHz runs at boot today | [V TRM-RKNANOD-V1.0 absence; V prelim DS-RKNANOD-V1.8 absence; M] | TRM-RKNANOD-V1.0 |

## 3. Derivation
**Claim 1: the entry state is one of three, and the sequence must be correct from each.** After a power-on the CRU is at reset values (after a
watchdog reset probably too, but that is not measured: C-21, T.S1-03), then the ROM and stage A leave 48 MHz with pclk 24 MHz (F.B30201-1, -3); after a prepared MUNIX reboot the same
(the reboot restored reset values, F.B30201-11, and stage A ran again); after an unprepared SYSRESETREQ (a fault path that skipped the
teardown) the CRU still holds the previous run's point, then stage A reprogrammed the PLL on top of it (F.B30201-3 writes APLL but not
CLKSEL0). So the start-up must write every clock register it relies on, not assume reset values; and it must pass through slow mode
first, because the previous divider could put a core above its limit during the change [D].

**Claim 2: the sequence (DOOR-1's first call).** (1) Capture MODE_CON, CLKSEL0/1, APLL_CON0-2 into the record's entry copy (test T.S1-06).
(2) Slow mode (24 MHz crystal). (3) In slow mode, set every PLL-select divider for the *new* PLL output: core A ÷1, core B to its park value
(÷4 → 36 MHz on T-144), pclk ÷4 (36 MHz, PV-36). (4) Response bits for the target: none on T-144; on the 200 MHz way back set bits 6, 12, 13
*before* the rise (core B's bits 14, 15 only if core B's divider would give > 150 MHz, which the park value avoids). (5) PLL power-down,
factors (REFDIV 1, FBDIV 18, POSTDIV1 3, POSTDIV2 1, DSMPD 1), power-up. (6) Poll the lock bit with a timeout ≥ 1500 × REFDIV / 24 MHz plus
margin (62.5 µs bound; today's 5 ms timeout is safe and kept as the ceiling). (7) Normal mode. (8) Re-arm anything that counts pclk and
was armed earlier in this boot (the watchdog, B3.02.08), read back the registers written, record the result [D from F.B30201-4..8;
the order is the performer's contract, B5.01.01].

**Claim 3: core B's divider must be set even though core B is held.** The PLL output feeds core B's divider whether or not core B runs
(F.B30201-8). If the previous run left core B at ÷1 on a 400 MHz PLL, or a later table raises the PLL, core B would be over its
single-cycle bound at the instant core B is started, before DOOR-4 sets its clock. Setting every PLL-select divider for the new output in
slow mode (invariant I3 of C4.01.07) removes that instant [D].

**Claim 4: a lock failure is a fact to record, not a silent fallback.** On timeout the performer leaves the core in slow mode (24 MHz)
with the response bits cleared (F.B30201-10), and the start-up records CLK_ENOLOCK, `lock_us` = 0xFFFF and `sys_hz` = 24 MHz. The start-up
continues at 24 MHz: storage identification and loading work there (the loader itself runs at 24-48 MHz), only slower. The kernel
accepts 24 MHz only with the flag (B4.00.02 step 5) and its clock handler runs its degraded policy (no playback that needs more, a
retry when the cell recovers) [D]. One bounded retry (power the PLL down, wait, program again) before recording is allowed: cost ≤ 2 ×
the timeout.

**Claim 5: once, in the start-up; the kernel reads back.** No reset lies between the start-up and the kernel (B4.00.01 F.B40001-1), so a
second run of the sequence in the kernel re-derives what the registers already say: ≈ 0.11 ms at today's settings (82 µs lock + ≈ 30 µs of
fixed delays), 364 B of kernel code and a second discarded lock result (F.B30201-9; **MUNIX, partly fixed**). With the record, the kernel compares 6 registers
(≈ 0.4 µs) [D].

**Claim 6 (cost of the first set-up at T-144).** Slow-mode entry and dividers ≈ 1 µs; PLL power cycle and factors ≈ 1-2 µs of stores plus
the settle delays the performer's table prescribes; lock ≈ 14 µs estimated (≤ 62.5 µs bound); normal mode and read-back ≈ 1 µs: ≈ 20-70 µs
in all, against ≈ 0.11 ms × 2 today [D from F.B30201-6].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30201-1 | The first clock set-up happens once, in the start-up, through DOOR-1; the kernel reads back and compares, never re-runs it | Claim 5 | 0 new code (DOOR-1 exists for run time) · ≈ 20-70 µs once | ≈ 0.11 ms and 364 B of kernel code for nothing; two behaviours | WORKING |
| R.B30201-2 | The start-up writes every clock register it relies on, passing through slow mode, from any of the three entry states | Claim 1 | ≈ 10 stores | a core above its limit during the change | WORKING |
| R.B30201-3 | Every PLL-select divider, core B's included, is set for the new PLL output in slow mode before normal mode | Claim 3; I3 | 1 store | core B over its bound when started | WORKING |
| R.B30201-4 | The first point is a row of the door's table: on T-144 OP-2 (core A 144, pclk 36, core B parked at 36); on the way-back table 200 MHz with response bits before the rise | F.B30201-5; Claim 2 | table data | an off-table point the kernel must refuse | SETTLED (table); WORKING (the choice of OP-2) |
| R.B30201-5 | A lock failure is recorded (CLK_ENOLOCK, 24 MHz); at most one bounded retry; never normal mode without lock | Claim 4; I6 | 2 B of record · ~20 B | silent 24 MHz; wrong timing plans | WORKING |
| R.B30201-6 | The ROM's PLL routine is never called | B1.00.02 | 0 | hang | SETTLED (forced by B1.00.02) |
| R.B30201-8 | After each mode switch of the first set-up (slow mode in, normal mode out), a DSB and a short wait come before the next GRF store (response bits, pin set-up), and response bits are read back before the rise | F.B30201-13 | ≈ 8 B · one DSB + a few µs once per boot [U: T.A2.910-W] · 0 | a lost response-bit store (SRAM over-clocked on the way-back table) or a lost pin store | WORKING |
| R.B30201-7 | The lock timeout is ≥ 1500 × REFDIV / 24 MHz plus margin, and ≤ 5 ms | F.B30201-6 | 0 | a false ENOLOCK, or an unbounded wait | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30201-1 | The PLL fails to lock at start (low cell, cold) | 24 MHz + CLK_ENOLOCK recorded; the kernel's degraded policy | T.S1-04 |
| E.B30201-2 | Unprepared SYSRESETREQ left core A at ÷1 on a 400 MHz PLL and stage A reprogrammed 48 MHz on top | slow mode first, all dividers written | T.B3.001-E |
| E.B30201-3 | Record says OP-2 but the CRU reads 48 MHz (stale or foreign record) | the kernel refuses (END_HANDOVER_CLOCK) | T.S1-05 |
| E.B30201-4 | The SRAM margin test shows < 10 % margin at 144 MHz | the builder swaps the table (T-136/T-140 or the way back); the start-up code is unchanged | Q1 of the clock study (R2) |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30201-1 | Drop the kernel's second PLL sequence | ≈ 0.11 ms per boot; the call site; the setter leaves the kernel image | the record (B4.00.01) | C4.01.01 | WORKING |
| O.B30201-2 | REFDIV 1 with VCO 432 (T-144) instead of REFDIV 6 with VCO 400 | lock bound 62.5 µs instead of 375 µs; +0.20 mW PLL power | table entry | B5.01.01 | SETTLED |
| O.B30201-3 | On the way-back table, REFDIV 3 / FBDIV 50 (Fref 8 MHz) instead of REFDIV 6 | lock bound 187.5 µs instead of 375 µs at the same power | table entry | B5.01.01 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30201-1 | any SRAM read | a response bit off above 150 MHz (way-back table only) | none (no ECC); the kernel's read-back of the bits | reboot | bits before the rise (R.B30201-4) |
| C.B30201-2 | core B's first instructions | core B's divider left for an older PLL output | none | restart core B | R.B30201-3 |

## 8. Protection and security
The CRU and GRF answer any code; a stray masked write changes one clock. One writer (DOOR-1) and the read-back audit (B5.00.03).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Clock registers at start-up entry | T.S1-06 | CLKSEL0[3:0] = 0, APLL 48 MHz normal, pclk /2 | other | the record's entry copy; Claim 1 |
| Lock-failure behaviour | T.S1-04 | CLK_ENOLOCK recorded; degraded policy | silent | R.B30201-5 |
| Entry after an unprepared SYSRESETREQ (emulator, core A ÷1 on 400 MHz left) | T.B3.001-E | slow mode first; no over-limit instant | over-limit instant | R.B30201-2/3 |
| SRAM margin above 144/148/150 MHz | Q1 of the clock study | error-free ≥ 160 MHz | first error < 158 MHz | table choice (C-3) |
| Lock time vs Fref | Q3 of the clock study | ∝ REFDIV (≈ 13.7 µs at REFDIV 1) | not | Claim 6 |

## 10. Cross-links
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../07-door-operations/01-clk-regime-and-operating-points.md) — the performer this page calls, with T-144 as data.
- [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../../chip/04-cru/09-reachable-operating-points.md) — what the PLL and dividers can reach.
- [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../../chip/04-cru/02-plls.md) — PLL formulas, lock and limits.
- [A2.03.02 SRAM response-cycle control](../../chip/03-sram-and-boot-rom/02-response-cycle-control.md) — the response bits per bank.
- [B3.02.08 First set-up of the watchdog and the timers: armed early with a start-up period, TIMER1 started once](08-watchdog-and-timers.md) — the watchdog armed before the clock rise and re-armed after.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — the clock fields and CLK_ENOLOCK.
- C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores — takes over from the first point and decides every later one.
- C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back — T-144 versus the way back.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (§ 3.8, § 3.10, fig 3-2, CLKSEL0, ch12.3.1); DS-RKNANOD-V1.8 table 3-5 [V prelim]; AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS (REC:M4D, REC:M13a, REC:T40); MUNIX@8e4d7b4; AP30-CLOCK-STUDY-2027-01.
