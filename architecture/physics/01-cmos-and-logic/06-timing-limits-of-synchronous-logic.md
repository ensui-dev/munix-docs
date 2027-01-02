# A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency

> A1.01.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What limits the clock of synchronous logic, why does an SRAM read need an extra cycle above a frequency while a write
does not, and how much margin does "about 150 MHz" leave?
**Answer.** A register-to-register path works only if data arrives before the capturing edge minus setup (and stays past it for
hold); the slowest path sets f_max = 1/t_path. An SRAM **read** is a round trip (requester → matrix → AHB2SRAM → macro → bit-line
discharge → sense → mux → back → input setup), a **write** ends at a register inside the macro: reads run out of time first. The
TRM's pair "about 150 MHz by default / set one more response cycle when SRAM works at about 300 MHz" is the ratio 1/t_path :
2/t_path, implying t_path ≈ 6.7 ns at an unstated sign-off corner. A late read is **never signalled** (no parity or ECC): crossing
the limit without the response cycle gives silent wrong values. Because every non-sequential read pays the extra cycle, 200 MHz
with it runs **0.67-1.27×** as fast as 150 MHz without it, ~18 % slower on a typical integer mix (break-even ≈ 241-244 MHz).
**Status:** physics SETTLED (forced by F.010106-2, -4, -6, -7); corner margin [U] (T.01.106-W); the clock table that follows is
SETTLED (T-144; home C4.01.02).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010106-1 | Five embedded SRAMs, each several single-port macros named "SPRA8192X32_n: SMIC55 single port SRAM instance" (8192 × 32 bit) behind **one** `AHB2SRAM` converter; 32 macros, five AHB ports; byte, halfword and word transactions (homes: A2.03.01 five rams and ports, A1.02.01 sram cell and array). The SMIC 55 nm node is named for the SRAM macros only; the logic node is assumed the same [D]. | [V] + [D logic node] | RKNanoD TRM V1.0 § 12.1 t12-1, § 12.2 (fig. p. 261) |
| F.010106-2 | "The maximum frequency of the five SRAMs is about 150 MHz by default. User should enable … GRF_INTER_CON0 to 1 when SRAM works at the frequency of about 300 MHz." Bits 12 sysiram, 13 sysdram, 14 caliram, 15 caldram, 6 PMU-SRAM, 5 boot ROM. The bank mapping (12/13/14/15 → SYSRAM0/SYSRAM1/HIGHRAM0/HIGHRAM1) follows from the TRM's sizes: "320KB IRAM and 256KB DRAM for Core 0 / 128KB IRAM and 256KB DRAM for Core 1" (home: A2.03.02 response cycle control, A2.06.04 inter con0). | [V] | RKNanoD TRM V1.0 § 12.3.1 p. 261; ch. 1 memory organisation; ch. 4 GRF_INTER_CON0 |
| F.010106-3 | Stock V1.7.8 sets the system-side response bits at ≥ 180 MHz and the core-B bits at ≥ 300 MHz, before raising the clock (home: A2.00.14 stock behaviour per block). | [AP30 stock analysis] | stock V1.7.8 clock-change routine |
| F.010106-4 | No parity and no ECC for any RAM: the arrays are 32 data bits per word; the TRM mentions parity only for the UARTs (home: A2.03.06 no ecc no parity). | [V absence] | RKNanoD TRM V1.0 ch. 12; text search of the whole TRM |
| F.010106-5 | The Cortex-M3's AHB inputs have "a setup requirement of approximately 50 % of the clock period" (a synthesis budget the integrator meets, not a physical constant). | [V] | DDI 0337G § 12.13 |
| F.010106-6 | 6T cell read: bit lines precharged to VDD; WL rises; the side storing 0 discharges its bit line slowly through access + pull-down transistors (the cell is deliberately weak: read static-noise-margin constraint); the sense amplifier fires at ΔV ≈ 50-150 mV. t_bl = C_BL·ΔV/I_cell (2.1); textbook 55-65 nm: C_BL ≈ 100-200 fF, I_cell ≈ 20-50 µA → t_bl ≈ 0.2-1.5 ns; with decode, WL RC, sense, column mux, output drive a 32 KiB macro's t_CQ is typically 1.5-3 ns at nominal voltage, longer at the slow corner. The SMIC macro datasheet is not available. | [S] + [U] | Rabaey 2nd ed. ch. 12; Weste & Harris 4th ed. ch. 12 |
| F.010106-7 | 6T cell write: strong drivers force BL/BL̄ to full swing; the cell flips as soon as WL rises (write margin is the opposite design constraint); the macro latches address and data at the edge and finishes inside its own cycle. | [S] | Rabaey 2nd ed. ch. 12; Weste & Harris 4th ed. ch. 12 |
| F.010106-8 | Core supply 1.2 V typ, 1.08-1.32 V recommended (abs max 1.32 V), set by a board regulator; no clock-vs-voltage table; no software-controlled core regulator. Preliminary tables. | [V prelim] + [V absence] | RKNanoD DS V1.8 t3-1, t3-2 note ①; RKNanoD TRM V1.0 ch. 3-5 |
| F.010106-9 | Changing POSTDIV may cause a short pulse as narrow as one (§ 3.6) or two (§ 3.10 C) VCO periods; switching into or out of BYPASS or asserting PD may glitch the output (homes: A1.03.03 clock trees and dividers, A2.04.06 frequency change procedure). | [V] | RKNanoD TRM V1.0 § 3.6, § 3.10 C |
| F.010106-10 | Measured (core A, code SYSRAM1, data SYSRAM0, 4,096-op loops, TIMER ch1, best of 3, minus a NOP loop; three boots agree within 0.05 cycles), cycles at 48 MHz (no response cycle) / 200 MHz (response cycles on): ADD.W 1.00 / 1.99; LDR SYSRAM0 1.24 / 2.27; STR SYSRAM0 1.11 / 1.25; LDR SYSRAM1 (code RAM) 1.87 / 3.48; dependent LDR chain 2.99 / 3.98; taken branch (rows E1-E4 are taken B.N/B.W) aligned 1.99 / 4.01, unaligned 2.87 / 5.98; not-taken branch not measured [U]; PUSH+POP 8 regs 19.99 / 20.99; IRQ entry+exit 21.0 / 26.0; SVC 26.0 / 29.0; core B LDR own HIGHRAM1 1.25 at 48 and 100 MHz / 2.25 at 200 MHz + resp (full table and the NONSEQ model: A1.02.02 response cycle model). | [M REC:T10 R1 2026-12-21, R2 2026-12-22, R3 2026-12-26, clocks as stated, one unit, room temperature] | REC:T10 pages 1 and 5 |
| F.010106-11 | With the response cycle on, every non-sequential read (HTRANS = NONSEQ) costs one extra cycle; sequential reads in a burst and all writes cost none [D from M]. All ICode transactions are non-sequential [V] (home: A1.02.02 response cycle model). | [D] from [M] + [V] | F.010106-10; DDI 0337G § 12.3 |
| F.010106-12 | Dynamic integer mix: loads ~20-25 %, stores ~10 %, branches ~15-20 % [S]; Thumb-2 -O2 16-bit share ~65 % of ALU instructions [U]. | [S] + [U] | Hennessy & Patterson, *Computer Architecture: A Quantitative Approach*; test T.02.077-H |
| F.010106-13 | PLL integer mode from 24 MHz: VCO = 24/REFDIV × FBDIV (400-1600 MHz), out = VCO/POSTDIV1/POSTDIV2. **150 MHz is an integer setting** (VCO 600 ÷ 4, or 450 ÷ 3); 144 MHz = VCO 432 ÷ 3 (T-144). 144 is *chosen* for margin below the TRM's "about 150 MHz", not forced (reachable points: A2.04.09 reachable operating points). | [V] + [D] | RKNanoD TRM V1.0 § 3.6, § 3.10; RKNanoD DS V1.8 t3-5 |
| F.010106-14 | APB access cost measured: core-A APB load (row A) 4.12 cycles at 48 MHz with APB = hclk/2 (= 2.06 pclk) and 15.51 cycles at 200 MHz with APB = hclk/8 (= 1.94 pclk); core-A APB store (row H8) 3.62 / 15.50 cycles; core-B APB load (row G3) 12.4 cycles at core B 48 MHz (259 ns), 12.1 at 100 MHz (121 ns). Other core's RAM: core A → HIGHRAM 7.76-9.37 cycles at 48 MHz, 11.76-14.51 at 200 MHz; core B → SYSRAM0 8.65-9.41 at core B 48 MHz, 5.76-7.26 at 100 MHz; core B at 200 MHz + response: own HIGHRAM 2.25, SYSRAM0 load 10.4 / store 8.7 (home of the table: A2.02.04 crossing cost; APB: A2.02.05 apb access cost). | [M REC:T10 2026-12-21/22, clocks as stated, one unit] | REC:T10 rows A, H8, G3, F1-F4, G1/G2 |
| F.010106-15 | Measured per piece (core A, code SYSRAM1, data SYSRAM0; 8 copies in a loop minus the same loop of NOPs, a NOP counted as one cycle), cycles at 48 / 100 / 200 MHz (response cycles on at 200): a load and an addition 4 / 4 / 4.9; two loads and two additions 6 / 6 / 10; a store and an addition 2 / 2 / 4; a call and its return 4 / 4 / 8; a branch to the next instruction 2 / 2 / 4; one round of an idle loop 9-15 / 9-15 / 12-22; one JPEG block's transform 5,671 / 5,671 / 8,027. 100 MHz costs exactly what 48 MHz costs | [M REC:T44, one unit] | REC:T44 |

## 3. Derivation

### 3.1 The synchronous timing constraint
*Statement.* A path from a launching register to a capturing register works iff
  t_clk→Q + t_logic,max + t_setup ≤ T − t_skew − t_jitter   (setup)   and   t_clk→Q + t_logic,min ≥ t_hold + t_skew   (hold).
The slowest (critical) path sets f_max = 1/T_min.
*Assumptions.* Edge-triggered flops, one clock domain [S].
*Consequences.* (1) Setup failures depend on T, so they appear when f rises, VDD falls, temperature rises or the silicon is slow
(all lengthen t_logic); hold failures do not depend on T and cannot be fixed by lowering f. (2) A shortened clock period (a glitch,
F.010106-9, or jitter) causes a setup failure even at a nominally safe f. (3) Nothing in a synchronous design detects a setup
failure: the flop captures whatever is on its input, or goes metastable (A1.01.07 metastability and synchronisers).
*Breaks if* the design uses latches or multicycle paths (time borrowing), not documented for these blocks.

### 3.2 Why an SRAM read runs out of time first
*Statement.* In a design that budgets one bus cycle for both, reads hit the limit first; hence a response cycle applied to reads
only.
*Assumptions.* F.010106-6/-7 [S]; F.010106-5 (the requester's input setup ≈ 50 % of the period) [V].
*Proof sketch.* A read is a round trip: requester → matrix → AHB2SRAM → macro → t_CQ → read mux over 8-10 macros → matrix →
requester's input setup. A write is one-way and ends at a register inside the macro, which completes internally. With equal
budgets the read path is strictly longer. ∎ The measurements confirm reads only: writes show no penalty (row B2 1.11 → 1.25, H3
2.99 → 3.02); if writes were waited, eight back-to-back stores would occupy the port two cycles each and the one-entry write buffer
would stall the core at 2.0 cycles per store (F.010106-10; A1.02.02 response cycle model).
*Breaks if* the AHB2SRAM converter adds write wait states only above 300 MHz (not measured there).

### 3.3 Why "about 150 MHz" and "about 300 MHz"
*Statement.* One response cycle exactly doubles the usable frequency; the TRM's pair implies t_path ≈ 6.7 ns.
*Assumptions.* A fixed read-path delay t_path (macro t_CQ + muxes + wires + the core's input setup); the limit "t_path ≤ k·T" [D].
*Derivation.*
  f_max(default) = 1/t_path,   f_max(+1 cycle) = 2/t_path   (2.2)
so the second limit is exactly twice the first; (150, 300 MHz) has that ratio [V numbers], giving t_path ≈ 1/150 MHz ≈ **6.7 ns**
at whatever corner Rockchip signed off [D]. The TRM says to set the bit "when SRAM works at … about 300 MHz"; reading that as "good
up to ≤ 300 MHz with the bit" is [D]. The bit changes **latency**, not the array: below 150 MHz with the bit set one only loses
time. Corner unknown [U]: "about" means no margin above 150 MHz may be counted on, nor its absence assumed. Stock switches the bit
only at 180 MHz (system) and 300 MHz (core B) (F.010106-3): the vendor's own firmware ran parts between 150 and 180 MHz without it —
weak evidence of margin, not a specification.
*What would break it.* A slow-corner part at high temperature and low supply (core 1.08 V recommended minimum, F.010106-8); a supply
droop during a current step; a clock above nominal from PLL jitter or a glitch during a mux/divider switch (F.010106-9). Any of
these turns a read into a **silent wrong value** (F.010106-4): the sense amplifier is sampled before enough differential has
developed; the result is often right, sometimes wrong, temperature- and voltage-dependent, and never signalled. This makes a wrong
response-cycle setting the most dangerous single register write on the chip.

### 3.4 The throughput consequence: 150 MHz single-cycle beats 200 MHz with the response cycle on ordinary code
*Claim.* For integer control code with a typical mix, core A at 150 MHz single-cycle runs faster than at 200 MHz with the response
cycle, and uses fewer cycles (hence less dynamic energy at fixed VDD, A1.01.03 fixed vdd no dvfs Corollary 1a) per unit of work.
*Assumptions.* A1: cycle counts measured at 48 MHz hold unchanged at 144-150 MHz without the response cycle (synchronous SRAM, one
cycle per access at any f below the limit) [D; T.01.104-W]. Mix M: ALU 50 % (65 % 16-bit [U]), loads 22 %, stores 10 %, branches
18 % costed as taken (rows E1-E4 measure taken branches only; the not-taken cost, measured since, is lower: 1-2 cycles single-cycle,
≤ 3 with the response cycle [M REC:T49]) (F.010106-12).
*Derivation* [D]:
```
CPI_0 (single-cycle) = 0.50 × 1 + 0.22 × 1.24 + 0.10 × 1.11 + 0.18 × 1.99                         = 1.243
CPI_1 (response)     = 0.50 × (0.65 × 1 + 0.35 × 1.99) + 0.22 × 2.27 + 0.10 × 1.25 + 0.18 × 4.01   = 2.019
time per instruction: 150 MHz: 1.243 / 150e6 = 8.29 ns      200 MHz: 2.019 / 200e6 = 10.10 ns
break-even clock for the response-cycle regime: 150 MHz × 2.019 / 1.243 = 244 MHz (all branches taken)
cycles per unit of work, 200 vs 150: 2.019 / 1.243 = 1.62
half of the branches not taken, at the measured not-taken costs (1.5 single-cycle as a 16/32-bit mean, 3 with resp; REC:T49):
  CPI_0'' = 1.243 − 0.09 × (1.99 − 1.5) = 1.199      CPI_1'' = 2.019 − 0.09 × (4.01 − 3) = 1.928
  break-even 150 MHz × 1.928 / 1.199 = 241 MHz; 150 MHz 7.99 ns against 200 MHz + resp 9.64 ns per instruction (≈ 17 % less throughput)
```
So 200 MHz + resp is ~18 % **slower** on mix M (150 MHz is 1.22× as fast) and spends ~1.6× the clock cycles. With half of the branch
share not taken at the measured costs, the break-even is **≈ 241 MHz** (last block; REC:T49: a 16-bit not-taken branch costs 1 cycle
single-cycle, a 32-bit one 1.5 alone and 2 after another, ≤ 3 / 2 with the response cycle); it stays between 239 and 243 MHz for any
taken fraction (A1.02.02 response-cycle model § 3.4), so the conclusion holds [D]. Per kind of work (work/µs = f / cycles, 200 + resp relative to 150 single-cycle): independent loads
0.73×, 32-bit ALU 0.67×, taken branches 0.67×, dependent loads 1.00×, load-add-store loop 1.14×, stores 1.18×, PUSH/POP 8 1.27×:
slower on exactly what a decoder or a kernel fast path is made of. Measured on a real decoder kernel (F.010106-15): one JPEG block's transform
takes 5,671 cycles at 48 and 100 MHz and 8,027 at 200 MHz + resp, 1.42× the cycles; at 150 MHz with the 48 MHz count that is 37.8 µs against
40.1 µs [D], and a load with an addition costs 4.9 cycles at 200 MHz against 4 at 48 and 100 MHz [M REC:T44]. **Core B** [D from the core-B own-RAM row]: own-RAM load
throughput = f/c: 100 MHz 80 M loads/s; 144 MHz single-cycle 115 M/s; 150 MHz single-cycle 120 M/s; 200 MHz + resp 89 M/s; 300 MHz
+ resp 133 M/s. 150 single-cycle gives 1.35× the load rate of 200 + resp at three quarters of the clock; 300 + resp is faster still
but at 2× the clock of 150 for 1.1× the load rate.
*What would break it.* (1) A1 false (hidden wait states at 144-150 MHz): T.01.104-W. (2) No margin at 1.08 V and high temperature:
silent errors; T.01.106-W. (3) A mix far richer in 16-bit ALU work (inner DSP loops): measure per workload (T.01.105-W).

### 3.5 Margin and the candidate clock
*Statement.* Any clock ≤ 150 MHz is reachable in integer mode (150 = 600/4 or 450/3; 144 = 432/3 or 576/4; F.010106-13); 150 MHz
sits exactly on the TRM's "about 150 MHz" with no margin. A clock 4 % below it (144 MHz, T-144) is a **choice** for margin, made in
C4.01.02 core clock regime (SETTLED); T-148/T-150 follow only if the stress test shows ≥ 10 % margin above them. Stock's own
180 MHz threshold (F.010106-3) is evidence of margin at 144-150, not proof [D].
*Assumptions.* F.010106-2, -3, -13; the margin target (≥ 10 % below the bound) is a design figure [D].
*Breaks if* T.01.106-W finds errors at 144 MHz (then the limit is lower; repeat at 120 MHz).

### 3.6 Accesses across asynchronous boundaries: APB is pclk periods, cross-core is a clock pair
*Statement.* (a) An APB access costs ≈ 2 pclk periods (SETUP + ACCESS) plus ≤ 1 hclk: c_APB ≈ 2·k hclk cycles for APB = hclk/k, t_APB
≈ 2 / f_pclk. (b) An access to the other core's RAM costs 6-15 cycles depending on the pair of clocks (the requester's and the
target bank's), neither a fixed time nor a fixed cycle count.
*Assumptions.* F.010106-14 [M]; AMBA APB two-phase protocol [V AMBA APB]; synchronisers at the boundary (A1.01.07 § 3.4) [S].
*Derivation* [D]: row A: 4.12 cycles = 2.06 pclk at APB ÷2; 15.51 = 1.94 pclk at APB ÷8: both ≈ 2 pclk. They are equal in ns
(86 / 78 ns) only because pclk was ≈ 24-25 MHz at both points (48/÷2, 200/÷8). At the T-144 points with pclk fixed at 36 MHz
(PV-36): t_APB ≈ 56 ns ≈ **8 core-A cycles at 144 MHz**, 4 at 72, 2 at 36. Cross-core: at 48 MHz a crossing is 174-196 ns; at 200
MHz core A → HIGHRAM is 59-73 ns. The store/load gap at 100/200 MHz (5.76 vs 7.26; 8.7 vs 10.4) makes "cross-core writes are not
posted" a weak reading [D, weak].
*Consequence.* Budgets count APB accesses in pclk periods converted with the current divider, and cross-core accesses by the
measured row for the clock pair (A2.02.04, C12.03.02 cost model); raising the core clock does not speed peripheral-bound code, and
cycle figures are never converted between clock pairs by ratio.
*Breaks if* a peripheral inserts wait states (PREADY low) beyond the two phases (not seen in the measured rows).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010106-1 | A RAM's response-cycle bit must be set **before** any clock rise above its single-cycle limit and cleared only **after** the clock has fallen below it; the bit of a bank follows the clock of *its* bus (SYSRAM/PMU-SRAM: core A; HIGHRAM: core B), and a PLL change moves both cores. The procedure: B5.01.01 clock regime and operating points, B5.01.02 core dividers (door operations 1-2). | § 3.3; F.010106-2, -4 | RAM 1 B (bit state) [D] · code ≈ 30-60 B [D] · cycles per switch: one GRF write (≈ 2 pclk) + DSB + read-back ≈ 20-40 core cycles [D] · battery 0 | silent corruption of code, data and DMA buffers | SETTLED (forced by F.010106-2, -4) |
| R.010106-2 | The single-cycle limit is the TRM's "about 150 MHz", never a higher empirical value; "about" leaves no margin either way, so the comparison at exactly 150 MHz (`>=` vs `>`) decides whether 150 runs single-cycle. The check against a clock table: A2.04.08 guard facts (build time) and C4.01.02 core clock regime. | § 3.3, § 3.5 | RAM 0 · code 0 on the device (a build-time check in the builder) · cycles 0 · battery 0 | running on undocumented margin | SETTLED (forced by F.010106-2) |
| R.010106-3 | No clock edge shorter than nominal may reach the SRAMs or cores: PLL factors change only in slow mode, no BYPASS switching, glitch-free muxes only (A1.03.03 clock trees and dividers). | § 3.1 (2); F.010106-9 | RAM 0 · code 0 · cycles: the system runs at 24 MHz for the relock (≤ 62.5 µs at REFDIV 1) per PLL change; divider-only changes cost nothing extra · battery 0 | setup failure at a nominally safe clock | SETTLED (forced by F.010106-9) |
| R.010106-4 | Above ~150 MHz the response cycle costs ≈ 1.6× the cycles on ordinary code, so no clock up to ≈ 241-244 MHz with it beats 150 MHz without it (per-workload exceptions: stores and block moves). The default chosen from this: C4.01.02 core clock regime (T-144, SETTLED; 200 MHz + response cycle is the documented way back). | § 3.4, § 3.5 | RAM 0 · code 0 · cycles 0 · battery 0 | ~18 % slower and 1.6× cycles on ordinary code | SETTLED (forced by F.010106-10) for the law; break-even WORKING |
| R.010106-5 | APB accesses cost ≈ 2 pclk (+ ≤ 1 hclk) and cross-core accesses cost the measured value for the clock pair; neither is a fixed time nor a fixed cycle count. The cost model: C12.03.02 cost model. | § 3.6 | RAM 0 · code 0 · cycles 0 · battery 0 (a budgeting rule) | budgets that break when a clock or divider changes | SETTLED (forced by F.010106-14) |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| response cycle first when raising, clock first when lowering | A2.03.02 response cycle control, A2.04.06 frequency change procedure | SETTLED |
| the clock table (T-144) below the limit | C4.01.02 core clock regime | SETTLED |
| hot code and hot data in different RAMs (+0.6 / +1.2 cycles per code-RAM data load) | C2.00.02 bank roles | WORKING |
| checksums on anything kept long and acted on (no ECC) | C10.03.02 soft errors, A2.03.06 no ecc no parity | WORKING |
| refuse a divider giving > 150 MHz without response cycles | A2.04.08 guard facts, C10.02.03 sram timing violation | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010106-1 | Clock raised above 150 MHz before the response bit is set (or the bit cleared first when lowering) | forbidden (R.010106-1); one owner function | None: code order, checked by reading |
| E.010106-2 | Warm device, battery near cut-off, core at 144-150 MHz single-cycle | must pass the stress test before 144/150 is confirmed | T.01.106-W |
| E.010106-3 | A post-divider change in normal mode (pulse of 1-2 VCO periods: 2.3-4.6 ns at VCO 432, 2.5-5 ns at 400) | never; change PLL factors in slow mode only | None: code order |
| E.010106-4 | PLL loses lock silently (supply glitch) and the clock wanders up | keep ≥ 10 % margin below the response bound | T.01.106-W (margin) |
| E.010106-5 | Core B at 300 MHz + resp (the TRM's upper figure) | allowed only with its bits set first; no margin beyond "about 300" may be assumed | None: no run planned above 288 MHz |
| E.010106-6 | Code whose mix is mostly stores and block moves | the one case where 200 + resp can win (1.18-1.27×); decide per workload | T.01.105-W |
| E.010106-7 | A PLL change that raises the PLL output while core B keeps its divider | core B's clock rises too: its HIGHRAM bits must follow the new core-B clock | None: code reading; the door operation: B5.01.01 |
| E.010106-8 | A clock of exactly 150 MHz (T-150) | with `>=` the response cycle turns on at 150 and the point runs slower than 144; T-150 needs `>` plus the margin test | T.01.106-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010106-1 | Both cores at 144 MHz single-cycle instead of 200 MHz + resp | 17 % faster on mix M at 144 (22 % at 150: 10.10 / 8.63 and 10.10 / 8.29 ns per instruction); 1.29× core-B load rate at 144 (1.35× at 150); 0.6× the cycles | RAM 0 · code 0 · cycles 0 · battery +0.20 mW PLL (VCO 432 vs 400) [D] | C4.01.02 core clock regime; C4.01.03 core-B operating point | SETTLED (confirm with T.01.104-W, T.01.106-W) |
| O.010106-2 | In hot loops prefer `MOVW/MOVT` (2 × 32-bit = 2 cycles single-cycle, 4 with resp) only when they replace ≥ 2 literal loads (1.87 / 3.48 each) | fewer code-RAM data loads: ≈ 1.7 cycles saved per pair replaced (single-cycle) | RAM 0 · code +4 B per constant · cycles −1.7 per replaced pair · battery 0 | C2.00.02 bank roles (placement of literals and hot code) | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010106-1 | any SRAM read: code, data, DMA buffers | SRAM access time exceeds the cycle (clock above ~150 MHz without the response cycle; or at the limit with low VDD / high temperature / slow part / droop): sense amplifiers sample too early → wrong bits | none reliable (no ECC/parity); a CRC of code regions after a clock change or periodically from idle catches code damage | reset | R.010106-1/-2; corner stress test before adopting a clock |
| C.010106-2 | flop state anywhere on the clock | runt clock pulse from a non-glitch-free switch | none (may crash later) | reset | R.010106-3 |

## 8. Protection and security

- **Silent over-clock as an integrity attack.** Any code that can write CLKSEL0 or GRF_INTER_CON0 can push a RAM past its limit:
  wrong decode output, corrupted writes to storage, with no fault (class G in A2.04.05 clock death ids) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: CRU and GRF
  kernel-only; the clock manager refuses a divider that would exceed 150 MHz without the response cycles (A2.04.08 guard facts).
  Weakest path: any native code can write these registers (no MPU); the damage it causes to storage persists, the over-clock itself
  ends at reset. Physical clock/voltage glitching remains (C11.01.06 fault injection).
- **Fault injection (attacker class K7).** The timing law is what voltage and clock glitching exploit: a short dip or a shortened
  cycle causes setup failures without a reset, since the chip has no brown-out detector or clock monitor (A1.01.08 pvt corners,
  C11.01.06 fault injection).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Are cycle counts at 144/150 MHz single-cycle the same as at 48 MHz? (At 100 MHz they are: every piece of REC:T44 cost the same at 48 and 100 MHz, F.010106-15) | **T.01.104-W**: REC:T10 pages 1 + 5 at 144 and 150 MHz, response bits 12/13/6 clear | every SRAM row within 0.05 cycles of 48 MHz; APB rows ≈ 2 pclk (≈ 56 ns at pclk 36 MHz) | SRAM rows rise (hidden wait states) or any ERR | assumption A1; confirmation of the choice |
| Is single-cycle at 144/150 MHz error-free at the worst corner? | **T.01.106-W** (related T.08.022-W for HIGHRAM at 133/150 MHz): 30-min SRAM pattern test (walking ones/zeros, address-in-address, checkerboard over all free SYSRAM0/1 and HIGHRAM) at 144 MHz, battery near cut-off, device warmed in a pocket, plus a CRC of the running image every second | zero mismatches | any mismatch: single-cycle limit lower; repeat at 120 MHz | margin; R.010106-4; T-148/T-150 |
| Real workload 144 vs 200 + resp | **T.01.105-W** | 144 equal or faster | 200 + resp clearly faster | the way back from the choice |
| Kernel's real instruction mix | **T.02.077-H** (static count + sampled hot paths, C13.04.01 pipeline) | 16-bit share 55-70 % | far outside: recompute § 3.4 | mix M |
| Cost of a not-taken branch: answered 2027-01-02 [M REC:T49]: 1 cycle (16-bit) to 2 (32-bit after another branch) single-cycle, ≤ 3 (16-bit) / 2 (32-bit) with the response cycle; break-even ≈ 241 MHz with half the branches not taken | REC:T49 (T.02.084-W, A2.01.03 measured cycle table) | 1 cycle single-cycle | ≥ 2 cycles | the 241-244 MHz break-even |

## 10. Cross-links

- **Up:** [A1.02.01 SRAM cell and array](../02-memory-physics/01-sram-cell-and-array.md) — the 6T cell, bit-line discharge and
  sense timing; [A2.03.01 The five RAMs and their ports](../../chip/03-sram-and-boot-rom/01-five-rams-and-ports.md) — the banks, macros and
  their AHB ports; [A2.03.02 SRAM response-cycle control](../../chip/03-sram-and-boot-rom/02-response-cycle-control.md) — the
  GRF_INTER_CON0 bits per bank and their order; [A2.01.02 Pipeline, buses and the timing model](../../chip/01-cortex-m3-cores/02-pipeline-and-timing-model.md)
  — the Cortex-M3 cycle model the CPI figures use; [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../04-buses-and-signals/01-ahb-lite.md) — NONSEQ/SEQ
  transfers and HREADY wait states; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md) — the
  cross-core row table by clock pair; [A2.02.05 APB access cost and byte lanes](../../chip/02-bus-matrix-and-bridges/05-apb-access-cost.md) —
  the 2-pclk APB law and its rows.
- **Down:** C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back — the
  chosen table T-144 and the way back; [A2.04.06 Frequency-change procedure](../../chip/04-cru/06-frequency-change-procedure.md)
  — slow mode, dividers and response bits in order; [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../../chip/04-cru/08-guard-facts.md) — the refusal of
  an over-limit divider; C10.02.03 SRAM timing violation (missing response cycle)
  — what the kernel does when a timing violation is suspected; C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device
  — WCET costs per row and clock pair; [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md)
  — the door operation that performs PLL and response-bit writes.
- **Sideways:** [A1.02.02 The SRAM response-cycle model](../02-memory-physics/02-response-cycle-model.md) — the NONSEQ model and the full
  REC:T10 table; [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](03-fixed-vdd-no-dvfs.md) — the energy side of the same threshold;
  [A1.01.07 Metastability and synchronisers: asynchronous inputs, MTBF, why a 2-pclk GPIO debounce is useless](07-metastability-and-synchronisers.md) — why boundary crossings cost synchroniser
  cycles; [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](08-pvt-corners.md) — the corners that eat the margin; [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../03-clocks-and-oscillators/03-clock-trees-and-dividers.md)
  — glitch-free switching; R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it
  — the closed clock conflict.

## 11. Sources

- RKNanoD TRM V1.0 ch. 1 (memory organisation), §§ 12.1-12.3.1, ch. 4 GRF_INTER_CON0, § 3.6, § 3.10; RKNanoD datasheet V1.8 t3-1,
  t3-2 (preliminary), t3-5.
- Arm DDI 0337G Cortex-M3 r2p0 TRM §§ 12.3, 12.13; AMBA 3 AHB-Lite and AMBA APB specifications.
- [S] Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 12; Weste & Harris, *CMOS VLSI Design* 4th ed.
  ch. 12; Hennessy & Patterson, *Computer Architecture: A Quantitative Approach*.
- Device record REC:T10 (R1 2026-12-21, R2 2026-12-22, R3 2026-12-26).
- Device record REC:T44 (munix docs/t44.md @e578cf4).
- Device record REC:T49 (2027-01-02; not-taken branch costs).
- munix@8e4d7b4: soc/rknanod/clk/clk.c:28, :77-169; soc/rknanod/coreb/coreb.c:209-233.
