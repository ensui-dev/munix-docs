# A1.02.02 The SRAM response-cycle model

> A1.02.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does the TRM's "one more response cycle" above ~150 MHz cost, and why?

**Answer.** A read path of fixed delay t_path ≈ 6.7 ns fits one clock period up to ~150 MHz and two up to ~300 MHz. With the extra
cycle on, **every non-sequential read (NONSEQ) costs one more cycle; sequential burst beats and all writes cost none**: one rule fits
all 20 measured rows. Every instruction fetch is NONSEQ, so a 32-bit instruction costs 2 cycles and a taken branch 4-6. 200 MHz with
the cycle runs at 0.69-1.32× the speed of 144 MHz without it (T-144); on a typical integer mix 144 MHz zero-wait is ≈ 13-14 %
faster and uses ≈ 1.6× fewer cycles; break-even ≈ 241 MHz (239-243 for any taken fraction, with the measured not-taken costs). A missing response cycle above the limit gives silent wrong reads.
**Status:** law WORKING (primary + measured; zero-wait at 144 MHz PENDING T.01.104-W); the clock choice is SETTLED in C4.01.01.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010202-1 | "The maximum frequency of the five SRAMs is about 150 MHz by default. User should enable the 'one more response cycle' feature by configuring the corresponding bit in GRF_INTER_CON0 to 1 when SRAM works at the frequency of about 300 MHz." Bits: 12 SYSRAM0, 13 SYSRAM1, 14 HIGHRAM0, 15 HIGHRAM1 (field names sysiram / sysdram / caliram / caldram, mapped by size from the memory organisation "320KB IRAM and 256KB DRAM for Core 0 / 128KB IRAM and 256KB DRAM for Core 1"), 6 PMU-SRAM, 5 boot ROM (home: A2.03.02 response-cycle control) | [V] | RKNanoD TRM V1.0 § 12.3.1 p. 261; ch4 GRF_INTER_CON0 (offset 0xC4); ch1 p. 12 |
| F.010202-2 | stock V1.7.8 sets the system bits (12, 13, 6) when the system clock ≥ 180,000,000 Hz and clears them below; the core-B bits (14, 15) only when core B's clock ≥ 300 MHz; slow mode clears 0x3040 and 0xC000; always before raising the clock | [S] | analysis of the stock V1.7.8 clock routine |
| F.010202-3 | munix@8e4d7b4: the system bits (12, 13, 6) are set before a rise to ≥ 150 MHz (`RESP_SYS_HZ 150000000u`, compared with `>=`) and cleared after a fall below it; core B's HIGHRAM bits 14/15 are set before core B's clock reaches ≥ 150 MHz and cleared after it falls below, only if this code set them; the planned reboot moves the clocks to the crystal, then writes GRF_INTER_CON0 mask 0xF140 → 0 (response bits and the remap bit 8) | [V] | munix@8e4d7b4:soc/rknanod/clk/clk.c:28, :107, :152, :168; soc/rknanod/coreb/coreb.c:222, :230; soc/rknanod/include/rknanod/pmu.h:62-67 |
| F.010202-4 | At image entry GRF_INTER_CON0 = 0 (response bits off, remap 0) | [S] | register dump at image entry, left by the stock loader |
| F.010202-5 | "All ICode transactions are performed as non-sequentials" | [V] | Arm DDI 0337G § 12.3 |
| F.010202-6 | "Before r2p0 HPROT for sequential data accesses would change from SEQ to NSEQ if wait-states were inserted for the previous access. r2p0 maintains the SEQ information" [V]. That the beats after the first of an LDM/POP are SEQ is the reading of AHB INCR bursts [D] | [V fact] + [D reading] | Arm 100165 (Cortex-M3 r2p1 TRM) § 1.6.3 |
| F.010202-7 | One-entry write buffer in the core's bus matrix, used only when the bus waits the data phase; stacking is never buffered | [V] | DDI 0337G § 12.11, § 1.6 |
| F.010202-8 | Fetch reads one 32-bit word per transfer into a 3-word queue; a word holds one 32-bit or two 16-bit instructions; Table 3-1 counts assume zero-wait memory | [V] | DDI 0337G § 1.4; DDI 0337H § 2.2.1, § 3.3.1-3.3.2 |
| F.010202-9 | Measured cycles, core A, code SYSRAM1, data SYSRAM0, best of 3, loop overhead subtracted; columns 48 MHz (no response cycle) / 200 MHz (response cycles on): B1 8 independent LDR 1.24 / 2.26-2.27; B2 STR 1.11 / 1.24-1.26; B3 LDR from the code RAM SYSRAM1 1.87 / 3.48; H1 ADD.W 1.00 / 1.99; H2 dependent LDR chain 2.99 / 3.98; H3 register-offset STR 2.99 / 3.02; H4 STR+LDR pair 3.25 / 4.22; H5/H5I/H5M DSB/ISB/DMB 1.00/2.99/1.00 / 1.99/3.98/2.01; H6/H6R MSR/MRS BASEPRI 1.00/1.00 / 2.00/1.98; H6C CPSID+CPSIE 3.00 / 3.13; H7 STR to code RAM 2.25 / 2.75; H9 PUSH+POP r4-r11 19.99 / 20.99; H10 load-add-store loop 5.87 / 6.86; E1-E4 **taken** branches (B.N / B.W, word-aligned / unaligned targets) 1.99/1.99/1.99/2.87 / 3.97/4.24/4.01/5.97; C1 SVC entry+exit 26.0 / 29.0; C2 IRQ entry+exit 21.0 / 26.0; D two IRQs tail-chained 30.0 / 37.0; PMU-SRAM rows equal the SYSRAM0 rows; three boots agree within 0.05 cycles. No not-taken branch was measured | [M REC:T10] | REC:T10 R1 2026-12-21, R2 2026-12-22, R3 2026-12-26; core A 48 MHz (APB = hclk/2) and 200 MHz + response (APB = hclk/8); one unit, room temperature |
| F.010202-10 | Core B load from its own HIGHRAM1: 1.25 cycles at 48 and 100 MHz; 2.25 at 200 MHz with the response cycle; core B at 200 MHz + response: SYSRAM0 load 10.4, store 8.66 cycles | [M REC:T10] | REC:T10 2026-12-21/22 rows G0-G2; one unit, room temperature |
| F.010202-11 | VDD_LOGIC 1.2 V typ, 1.08 V recommended minimum; no clock-vs-voltage table; no software-controlled core regulator known (home: A2.00.04 power domains) | [V prelim] + [S] | RKNanoD DS V1.8 t3-1, t3-2 (preliminary); board notes |
| F.010202-12 | The TRM warns of glitches on PLL post-divider changes | [V] | RKNanoD TRM V1.0 § 3.5 |
| F.010202-13 | The Cortex-M3's AHB inputs have "a setup requirement of approximately 50% of the clock period" (a synthesis budget the integrator meets, not a physical constant) | [V] | DDI 0337G § 12.13 |
| F.010202-14 | The SRAM arrays have 32 data bits per word, no parity or ECC bits; a late read cannot be reported | [V] + [V absence] | RKNanoD TRM V1.0 § 12.1-12.2 (8192 × 32 instances); A1.02.01 F.010201-8 |
| F.010202-15 | A study of the Snowsky Echo Mini (same SoC) reports imprecise bus faults on core A's HIGHRAM stores with core B at 200 MHz without the HIGHRAM response cycle | [S] | echo-mini-newfw ETUDE.md § 18.2 |
| F.010202-16 | stock V1.7.8 therefore runs HIGHRAM without the extra cycle for any core-B clock in 150-300 MHz, outside the TRM's stated range | [D] from F.010202-1, -2 | § 3.1 |
| F.A10202-1 | The PLL reaches any clock ≤ 150 MHz needed here: FOUTVCO = FREF/REFDIV × FBDIV, FOUT = VCO/POSTDIV1/POSTDIV2 [V]; 150 MHz = VCO 600 ÷ 4 (or 450 ÷ 3), 144 MHz = VCO 432 ÷ 3 (T-144) [D]. 144 is **chosen** for margin below "about 150 MHz", not forced (home: A2.04.09 reachable operating points) | [V formula] + [D values] | RKNanoD TRM V1.0 § 3.10; RKNanoD DS V1.8 t3-5 (Fref 1-40 MHz, VCO 400-1600 MHz, preliminary) |

## 3. Derivation

### 3.1 Why "about 150 MHz" and "about 300 MHz"

**Statement.** The two thresholds are one fixed read-path delay measured against one and two clock periods.
**Assumptions and conditions.** The read path (macro t_CQ + read muxes + wires + the core's input setup, F.010202-13) has a fixed delay
t_path at the corner Rockchip characterised [D, from A1.02.01 § 3.1]; the response cycle gives the data one more full period (a
multi-cycle path) [D reading of F.010202-1's wording].
**Proof.** The limit is t_path ≤ k·T. Without the extra cycle k = 1, with it k = 2:

  f_max(default) = 1 / t_path ,   f_max(+1 cycle) = 2 / t_path                            (3.1)

so the second limit is exactly twice the first. The TRM's pair (150, 300 MHz) has that ratio [V numbers], which implies
t_path ≈ 1 / 150 MHz ≈ 6.7 ns at whatever corner Rockchip signed off [D]. The bit changes **latency**, not the array: below 150 MHz
with the bit set only time is lost. The wording "set the bit when SRAM works at about 300 MHz" is the TRM's; "≤ 300 MHz with the
bit" is the reading [D]. ∎
**What would break it.** A slow-corner part, hot, at VDD_LOGIC 1.08 V (F.010202-11); a supply droop during a current step (A1.08.04); a
clock above nominal from PLL jitter or a glitch on a post-divider change (F.010202-12). Each turns a read into a **silent wrong value**
(F.010202-14): the sense amplifier is sampled before the bit-line differential developed, so it resolves to whatever it resolves:
often right, sometimes wrong, temperature- and voltage-dependent. The corner behind "about" is unknown [U]: there is no licence to
count on margin above 150 MHz, nor proof that there is none. stock V1.7.8 switching only at 180 MHz (system) and 300 MHz (core B)
(F.010202-2) shows Rockchip's code ran parts between 150 and 180 MHz without the bit: weak evidence of margin, not a specification
[D]. This is why T-148/150 are used only after the margin test T.01.106-W, and why 144 keeps ≈ 4 % below 150 (a choice, F.A10202-1).

### 3.2 The model: +1 cycle per NONSEQ read, 0 for SEQ beats and writes

**Statement.** With the response cycle on, every non-sequential read costs one extra cycle; sequential reads inside a burst and all
writes cost none.
**Assumptions.** Instruction fetches are all NONSEQ (F.010202-5) [V]; LDM/POP beats after the first are SEQ (F.010202-6) [V fact +
D reading]; stores go through a one-entry write buffer that hides a waited data phase (F.010202-7) [V].
**Proof (row by row against F.010202-9) [D]:**
* *Writes* (B2 1.11 → 1.25, H3 2.99 → 3.02): no penalty. If writes were waited, eight back-to-back stores would hold the port two
  cycles each and the one-entry buffer would stall the core at 2.0 cycles per store; the record shows 1.25.
* *Single loads* (B1 +1.02, H2 +0.99, H4 +0.97): each `LDR` is its own NONSEQ transfer → +1 each.
* *Instruction fetch:* every fetched word costs 2 cycles. A 32-bit instruction needs one word → 2 cycles (H1 1.99; H5, H5M, H6
  1.99-2.01). Two 16-bit instructions share a word → 1 cycle each (H6C 3.13 for a pair with its loop share). A taken branch refetches
  two words → +2 (E1-E3 3.97-4.24 against 1.99); three when the target is a halfword-aligned 32-bit instruction → +3 (E4 5.97 against
  2.87). A not-taken branch (measured since, REC:T49) costs less: compare + 16-bit branch 4 cycles (2 at 48 MHz), compare + 32-bit
  branch 3 (2.5), each further 32-bit one 2 (2), so ≤ 3 for a 16-bit and 2 for a 32-bit not-taken branch with the response cycle [M, D].
* *POP of 8 words* (H9 +1.0): only the first beat is NONSEQ → +1 for 8 loads.
* *Exceptions:* vector fetch (+1), unstacking burst (+1), return refetch (+1 to +3) → C1 +3, C2 +5. ✓
One rule explains all 20 rows. **Physical reading:** the AHB2SRAM can start the next sequential read before the current one is
accepted (it knows the next address of an INCR burst), so only the first beat pays the latency: a pipelined read path with one cycle
of latency and one word per cycle for sequential beats [D]. ∎
**Not yet checked directly:** LDM of 8 versus 8 LDR at 200 MHz (T.02.068-W); a 16-bit ALU row at 200 MHz (T.02.067-W; the not-taken
branch rows are measured, REC:T49).
**What would break it.** LDM paying every beat (then H9 needs another explanation and O.010202-2 shrinks).

### 3.3 Work per microsecond: 200 MHz with the cycle vs 144 / 150 MHz without

**Statement.** 200 MHz with the response cycle runs at 0.69-1.32× the speed of 144 MHz zero-wait (0.67-1.27× of 150 MHz), depending
on the mix.
**Assumption A1.** Cycle counts at 144/150 MHz zero-wait equal those at 48 MHz (synchronous SRAM, one cycle per access below the
limit) [D; PENDING T.01.104-W]. **Condition:** holds for SRAM rows only; APB rows scale with the divider (§ 3.6).
**Derivation [D].** work/µs = f / cycles (F.010202-9):

| Kind of work (REC:T10 row) | 144 MHz zero-wait | 150 MHz zero-wait | 200 MHz + response | 200 / 144 | 200 / 150 |
|---|---|---|---|---|---|
| independent loads (B1) | 116 | 121 | 88 | **0.76** | 0.73 |
| 32-bit ALU instructions (H1) | 144 | 150 | 101 | **0.69** | 0.67 |
| taken branches, B.N aligned (E1) | 72 | 75 | 50 | **0.70** | 0.67 |
| dependent loads (H2) | 48 | 50 | 50 | 1.04 | 1.00 |
| load-add-store loop (H10) | 24.5 | 25.6 | 29.2 | 1.19 | 1.14 |
| stores (B2) | 130 | 135 | 160 | 1.23 | 1.18 |
| PUSH/POP 8 (H9) | 7.2 | 7.5 | 9.5 | 1.32 | 1.27 |

It is slower exactly on the work a decoder or a kernel fast path is made of (single loads, 32-bit instructions, branches) and faster on
stores and block moves. Per-operation time, 144 MHz zero-wait vs 200 MHz + response: 32-bit ALU 6.9 vs 10.0 ns; 16-bit ALU 6.9 vs
5.0 ns [U, T.02.067-W]; SYSRAM0 load 8.6 vs 11.4 ns; store 7.7 vs 6.3 ns; code-RAM load 13.0 vs 17.4 ns; dependent load 20.8 vs 19.9 ns;
taken branch aligned 13.8 vs 19.9 ns, unaligned 19.9 vs 29.9 ns; PUSH+POP 8 139 vs 105 ns; ISB 20.8 vs 19.9 ns; MSR BASEPRI 6.9 vs
10.0 ns; IRQ entry+exit 146 vs 130 ns; SVC 181 vs 145 ns; an APB access ≈ 2 pclk: 56 ns at pclk 36 MHz (PV-36) vs 78 ns at 200 MHz
with APB = hclk/8 (pclk 25 MHz).

### 3.4 Typical integer mix: 144 MHz zero-wait is ≈ 13-14 % faster; break-even ≈ 241 MHz

**Statement.** On a typical integer mix, core A at 144 MHz zero-wait runs faster than at 200 MHz with the response cycle and uses ≈ 1.6×
fewer cycles (hence less dynamic energy at fixed VDD, A1.01.03) per unit of work.
**Assumptions.** A1 of § 3.3; mix M [S Hennessy & Patterson, integer benchmarks]: ALU 50 % (65 % of them 16-bit encodings [U, typical
Thumb-2 -O2; T.02.067-W]), loads 22 %, stores 10 %, branches 18 % with a taken fraction t; a taken branch costs E1 (1.99 / 3.97); a
not-taken branch costs 1.5 single-cycle (the mean of a 16-bit one, 1, and a 32-bit one, 1.5-2) and 3 with the response cycle (the
16-bit bound; a 32-bit one costs 2) [M REC:T49; means D].
**Derivation [D].**
```
CPI_0(t) = 0.50 × 1 + 0.22 × 1.24 + 0.10 × 1.11 + 0.18 × (t × 1.99 + (1 − t) × 1.5)
         = 0.8838 + 0.18 × (1.5 + 0.49 t)
CPI_1(t) = 0.50 × (0.65 × 1 + 0.35 × 1.99) + 0.22 × 2.27 + 0.10 × 1.25 + 0.18 × (t × 3.97 + (1 − t) × 3)
         = 1.2977 + 0.18 × (3 + 0.97 t)
break-even clock of the response regime = f_0 × CPI_1 / CPI_0

  t      CPI_0   CPI_1   ratio   break-even vs 150 MHz   vs 144 MHz   time/instr 144 / 200 MHz
  1.00   1.242   2.012   1.62    243 MHz                 233 MHz      8.62 / 10.06 ns
  0.85   1.229   1.986   1.62    242 MHz                 233 MHz      8.53 /  9.93 ns
  0.50   1.198   1.925   1.61    241 MHz                 231 MHz      8.32 /  9.62 ns
  0.00   1.154   1.838   1.59    239 MHz                 229 MHz      8.01 /  9.19 ns
```
At t = 0.5 the 144 MHz zero-wait point takes ≈ 14 % less time per instruction than 200 MHz + response (13-14 % for every t) and ≈ 1.6×
fewer cycles; the break-even is ≈ 241 MHz against 150 MHz (≈ 231 against 144) and stays within 239-243 MHz for every t ∈ [0, 1],
because with the measured costs a not-taken branch is about as much dearer with the response cycle (3 against 1.5) as a taken one
(3.97 against 1.99). The earlier table assumed a one-cycle not-taken branch in both regimes and gave 208-243 MHz (≈ 239 at t = 0.85);
the conclusion (200 MHz + response is no faster on this mix) holds either way. ∎
**What would break it.** (1) Hidden wait states at 144-150 MHz (A1 false): T.01.104-W. (2) No margin at 1.08 V and high temperature:
silent errors: T.01.106-W. (3) A mix far richer in 16-bit ALU work (inner DSP loops): measure per workload (T.01.105-W; multiply-bound
code may hide the fetch: speed-up up to ≈ 1.7 derived, 1.14 measured in ap30emu).

### 3.5 Core B

Own-RAM load throughput = f / c (F.010202-10) [D]: 100 MHz: 100 / 1.25 = 80 M loads/s; 144 MHz zero-wait: 115 M/s; 150 MHz zero-wait:
120 M/s; 200 MHz + response: 200 / 2.25 = 89 M/s; 300 MHz + response: 133 M/s. Core B at 144 MHz zero-wait gives 1.29× the load rate of
200 MHz + response at 72 % of the clock. Speed-up of 200 MHz + response over 100 MHz [D]: ≈ 1.1 on loads, 1.33 on ALU (with a 16-bit
share p = 0.5: 2 / (1 + p)), ≈ 1.7 for multiply-bound code (ap30emu measured 1.14); ap30emu MP3 decode 37 % → 28 % of core B (≈ 1.3×)
[E]. Crossing into PD_LOGIC at 200 MHz + response costs core B 10.4 cycles per SYSRAM0 load (F.010202-10).

### 3.6 The cost function (what WCET and budgets use)

For a straight-line sequence on core A, code in SYSRAM1, data in SYSRAM0, no other master [D, from F.010202-9 and DDI 0337H Table 3-1]:
```
cycles = Σ_i max(exec_i, fetch_i) + Σ_loads stall_i + Σ_branches P_i + Σ_slow c_slow
zero-wait (f ≤ ~150 MHz): fetch_i = size_i/4 (0.5 for 16-bit, 1 for 32-bit); stall = 0 if paired with a neighbouring
                          load/store, else 1; P = 1 aligned / 2 unaligned (taken; E3, E4: 1.99, 2.87); not taken 1 (16-bit),
                          1.5 (32-bit), 2 (32-bit after another branch) [M REC:T49]
one response cycle:       fetch_i = 2 × size_i/4 (1 for 16-bit, 2 for 32-bit); stall ≈ 1.3 per NONSEQ load (B1: 2.27 − 1);
                          P = 3 aligned / 5 unaligned (taken; E3, E4: 4.01, 5.97); not taken ≤ 3 (16-bit), 2 (32-bit) [M REC:T49]
c_slow: APB access ≈ 2 pclk (+ ≤ 1 hclk) = 2·k hclk cycles for APB = hclk/k
          (measured 4.12 cycles at 48 MHz, k = 2; 15.5 at 200 MHz, k = 8; ≈ 8 at 144 MHz with pclk 36 MHz, k = 4 [D])
        other core's RAM: 6-15 cycles by clock pair (home: A2.02.04 crossing cost)
          core A → HIGHRAM 7.76-9.37 at 48 MHz, 11.76-14.51 at 200 MHz; core B → SYSRAM0 8.65-9.41 at 48, 5.76-7.26 at 100,
          10.4 load / 8.66 store at 200 + response
        code-RAM data load +0.63 (zero-wait) / +1.22 (response) cycles
```
Sustained rates [D]: fetch 1 word/cycle vs 1 per 2; 16-bit instructions 1/cycle in both [U]; 32-bit 1/cycle vs 1 per 2; independent
loads ~1/cycle paired vs ~1 per 2.3; LDM/POP of N words 1 + N vs ~2 + N; buffered stores 1/cycle vs 1 per 1.25; taken branch 2-3 vs
4-6. Port bandwidth for NONSEQ reads = f_hclk / (1 + r) words/s (r = response cycle): 48 M words/s at 48 MHz, 144 M at 144 MHz, 100 M
at 200 MHz with r = 1 [D]. Dropping the response cycle saves ≈ 45 % of the cycles of a load (1.24 vs 2.27) [D].
**The APB term is fixed in pclk periods, not in nanoseconds or core cycles:** the two measured points are both ≈ 2 pclk and equal in ns
only because pclk ≈ 24-25 MHz at both (48/÷2, 200/÷8). Convert with the current divider; the law's home is A2.02.05 APB access cost
(and A1.04.02 for the bus protocol).

### 3.7 The ordering law for the bit

**Statement.** The bit must be set before the clock rises to ~150 MHz and cleared only after it has fallen below.
**Proof.** Between the two stores there is an interval in which either (clock high, bit clear) or (clock low, bit set) holds, depending
on the order. The first violates (3.1) for k = 1 and gives silent wrong reads (§ 3.1); the second only costs a cycle per NONSEQ read.
So the only safe orders are set-then-raise and lower-then-clear. Because a glitch on a post-divider change can produce a short period
(F.010202-12), a PLL post-divider change is made while running from the crystal (24 MHz), with the bit already matching the
destination. ∎
**Conditions.** The threshold is the TRM's 150 MHz (comparing with `>=` keeps the boundary itself on the safe side), not stock V1.7.8's
180 / 300 MHz (F.010202-2). At T-144 every point of both cores is below the threshold and switching is divider-only within one PLL
setting, so no bit changes at run time; the law binds on the way back (T-200) and on any T-148/150 point.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010202-1 | A RAM's response-cycle bit is set **before** its clock rises to ≥ 150 MHz and cleared only **after** it has fallen below; any PLL post-divider change is made from the crystal; this holds for core A's RAMs (system clock) and for HIGHRAM on core B's clock alike | § 3.1, § 3.7; F.010202-1, -12, -14, -15 | RAM 0 · code ≈ 2 masked GRF stores + 2 DSB per clock change, tens of bytes [D] · cycles ≈ 2 APB stores (≈ 4-16 cycles each by divider) per change [D] · battery 0 | silent wrong instructions and data; possibly never noticed | SETTLED (forced by F.010202-1, -12, -14) · the choice of mechanism and owner: C4.01.02 core-clock regime (register facts A2.03.02) |
| R.010202-2 | Cycle costs differ by regime (zero-wait vs response) by up to 2× on fetch-bound code, so cycle parameters are stated per regime and never extrapolated across; APB accesses are counted in pclk periods and converted with the current divider; cross-core accesses by clock pair | § 3.2, § 3.6 | RAM 0 · code 0 (analysis tables) · cycles 0 · battery 0 | bounds off by up to 2× (fetch-bound code) or by the divider ratio (APB) | SETTLED (forced by F.010202-9 [M]) · the choice: C12.03.02 cost model; C4.01.02 core-clock regime |
| R.010202-3 | A higher clock is not automatically faster: above the threshold the same work costs 0.69-1.32× the time of 144 MHz zero-wait (slower on loads, 32-bit instructions and branches; faster on stores and block moves), break-even ≈ 239 MHz on mix M | § 3.3, § 3.4, § 3.5 | RAM 0 · code 0 · cycles: store- and block-move-heavy code up to 1.32× slower at 144 MHz than at 200 MHz + response (H9, B2) · battery: gain (≈ 1.6× fewer cycles on mix M) | up to ~1/3 slower on load/branch-heavy code and 1.6× the cycles (energy) | WORKING (A1 PENDING T.01.104-W) · the choice: C4.01.01 operating points (T-144 chosen, SETTLED; 200 MHz + response is the documented way back), C4.01.03 core-B operating point |
| R.A10202-1 | Above the threshold only the first beat of a burst pays the extra cycle, so block moves cost ≈ 2.4 cycles per word with LDM/STM or DMA bursts against ≈ 4 with word loops | § 3.2 (SEQ beats skip the cycle) | RAM 0 · code: a block-move routine (munix@8e4d7b4 memcpy/memmove/memset move words) · cycles: the gain · battery 0 | ≈ 4 instead of ≈ 2.4 cycles per word | WORKING (PENDING T.02.068-W) · the choice: C2.08.01 memory optimisations |
| R.A10202-2 | Data in the RAM the code runs from collides with fetches, and the penalty doubles above the threshold: +0.63 → +1.22 cycles per data access | § 3.6; REC:T10 B3 | RAM 0 · code 0 · cycles 0 when placed apart · battery 0 | the penalty per data access | SETTLED (forced by F.010202-9 [M]; law in A1.02.03) · the choice: C2.00.02 bank roles |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010202-1 | Raising a clock to ≥ ~150 MHz | set the RAM's bit first (R.010202-1) | — |
| E.010202-2 | A PLL change changes **both** cores' clocks through their dividers; HIGHRAM bits follow core B's clock, SYSRAM/PMU-SRAM bits follow core A's | every PLL change re-evaluates all five bits against both resulting clocks | — |
| E.010202-3 | PLL glitch on a post-divider change | switch to the crystal first, change, switch back (TRM § 3.5) | — |
| E.010202-4 | Temperature: the read path slows when hot; margin above 150 MHz shrinks | never run at ≥ 150 MHz without the bit, whatever a cold test showed | T.01.106-W |
| E.010202-5 | Core B between 150 and 300 MHz with the HIGHRAM bits clear | set bits 14/15 before core B reaches 150 MHz | T.16.001-W |
| E.010202-6 | Bit set while the clock is < 150 MHz (e.g. left on after a fall) | harmless to data, costs one cycle per NONSEQ read; clear after the fall | — |
| E.010202-7 | Low battery (VDD_LOGIC towards 1.08 V) or a current step | same as E.010202-4: margin shrinks, silent errors | T.01.106-W |
| E.010202-8 | A stray write clears a response bit while the clock is ≥ 150 MHz | corruption with no fault; only one owner writes GRF_INTER_CON0, and a monitor re-reads it | — |
| E.A10202-1 | Planned reboot with response bits set | lower the clocks to the crystal first, then clear the bits (ordering law) | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010202-1 | Each core at the highest clock below the threshold (T-144: VCO 432, core A and core B ∈ {144, 72, 36}) instead of 200 MHz + response | cycles: 0.69-1.32× per mix; ≈ 13-14 % less time on mix M; battery: ≈ 1.6× fewer cycles per unit of work (A1.01.03) | RAM 0 · code 0 · cycles: up to 1.32× slower on store/block-move-heavy code · battery 0; every PLL-derived clock (card, panel timing, APB) re-derived from VCO 432 | C4.01.01 operating points; B5.01.01 held table | SETTLED (device tests confirm: T.01.104-W, T.01.105-W, T.01.106-W) |
| O.010202-2 | Block moves with LDM/STM of 8 words (memcpy/memmove/memset, ring copies) | cycles: at 200 MHz + response ≈ 2.4 per word instead of ≈ 4; at T-144 smaller (no extra cycle to amortise; still fewer fetches and loop branches), [U] + T.02.068-W | RAM 0 · code: a library routine, [U] bytes · cycles: the gain · battery 0 | C2.08.01 memory optimisations | WORKING ([D] from H9; T.02.068-W) |
| O.010202-3 | Prefer 16-bit encodings in code that must run above the threshold | cycles: two instructions per fetched word, 1 cycle each instead of 2 for 32-bit | RAM 0 · code: size may grow or shrink, [U] · cycles: the gain · battery 0 | C13 toolchain flags (C-64 hot-code instruction choices) | WORKING [U] (T.02.067-W) |
| O.010202-4 | In hot loops above the threshold, replace ≥ 2 literal loads by MOVW/MOVT, else keep the literal | cycles: literal = code-RAM load 3.48 cycles; MOVW+MOVT 4 cycles with the response cycle, 2 zero-wait | RAM 0 · code +4 B per replaced literal pair [D] · cycles: the gain · battery 0 | C13 toolchain flags (C-64) | WORKING [D] |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010202-1 | random wrong values on **reads** (instructions and data) from the affected RAM; writes unaffected | clock at ≥ ~150 MHz without the bit; bit set after the clock rose; PLL glitch during a switch; supply droop; slow-corner part when hot | none in hardware (F.010202-14); crashes, or a mismatch in the integrity monitor's code CRC | reset; data computed from wrong reads and written is wrong for good | R.010202-1; a build check of the clock table; switch only from the crystal |
| C.010202-2 | same, on HIGHRAM with core B fast | stock-style thresholds (HIGHRAM bits only at ≥ 300 MHz) | imprecise bus faults seen on core A's HIGHRAM stores [S F.010202-15] | restart | bits 14/15 at 150 MHz (E.010202-5) |

## 8. Protection and security

The clock, divider and response-cycle fields are the most dangerous single register writes on the chip: a stray or hostile write
produces silent corruption that no later check can attribute. Any native code can write the CRU and GRF (no MPU, no firewall), so the
weakest path is any native code on either core: attacker class K3 can induce CLKSCREW-style timing faults in software (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: one
owner writes these fields through one checked path and a monitor re-reads them (C11.01.06 fault injection); this defends against bugs,
not against hostile native code, which needs confinement (C5.00.01). Glitch countermeasures are not justified: there is no root of
trust to bypass. Persistence: none; the bits reset with the chip.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does LDM of 8 pay the response cycle once? | T.02.068-W — at 200 MHz, time `LDMIA` of 8 words vs 8 `LDR` from SYSRAM0, and `LDRD` | LDM ≈ 10 cycles, 8 LDR ≈ 18, LDRD ≈ 4 | LDM ≈ 17-18: every read pays; O.010202-2 shrinks; H9 needs another explanation | § 3.2, O.010202-2 |
| Are cycle counts at 144 and 150 MHz (bits clear) equal to the 48 MHz column? | T.01.104-W — REC:T10 pages 1 and 5 at 144 and 150 MHz | every SRAM row within 0.05 cycles of 48 MHz; APB rows ≈ 2 pclk (≈ 8 cycles at 144 MHz with pclk 36 MHz) | SRAM rows rise (hidden wait states) or any error | assumption A1; confirmation of the choice |
| Is real work faster at 144 MHz than at 200 MHz + response? | T.01.105-W — decode the same 10 s of FLAC on core B at 100, 144, 200 MHz; render the same UI frame sequence on core A at 144 and 200 MHz; cycle counts from TIMER | core B: 144 within ±10 % of 200, both ≫ 100; core A: 144 ≥ 0.9 × 200 | 200 clearly faster (> 1.2×) → the way back for heavy work | confirmation of the choice (C4.01.01) |
| Is zero-wait operation at 144/150 MHz error-free at the worst corner (SYSRAM and HIGHRAM)? | T.01.106-W — 30-minute pattern test (walking ones/zeros, address-in-address, checkerboard over all free SYSRAM0/1 and HIGHRAM; core B rows G0 at 133/150 MHz) at 144 MHz, battery near cut-off, device warmed, plus a CRC of the running image every second | zero mismatches; G0 = 1.24 cycles | any mismatch, fault or reset → the zero-wait limit is lower; repeat at 120 MHz / keep core B at 100 MHz | R.010202-3; T-148/150 |
| Does core B at 200 MHz run correctly with HIGHRAM bits 14/15 clear (stock V1.7.8's setting)? | T.16.001-W — FLAC decode loop on core B at 200 MHz with bits off, then on; compare output CRC and cycles | off: wrong output or faults (TRM limit holds), or correct with 48 MHz-regime cycles; on: ~1.3× the cycles | — (both outcomes decide) | E.010202-5; stock defect candidate |
| Do SEQ beats skip the cycle for DMA too? | T.02.107-W — DMAC1 4 KiB copies SYSRAM0 → SYSRAM0 and PMU-SRAM → SYSRAM0 at MSIZE 1/4/8/16, masters 1/2, at 48 and 200 MHz | MSIZE 16 ≈ 2.3 cycles/word; 200 MHz ≈ same cycles per word | ≥ 3 cycles at MSIZE 16 → per-burst overhead is not the cost; keep MSIZE 4 | § 3.2 for DMA; A1.02.03 O.010203-2 |
| Does a 16-bit ALU instruction cost 1 cycle at 200 MHz + response? (The not-taken part is answered 2027-01-02 by REC:T49: 1-2 single-cycle, ≤ 3 / 2 with the response cycle; § 3.4 recomputed.) | T.02.067-W — REC:T10 rows: 8 × `ADDS r0, #1` per pass; 8 not-taken conditional branches per pass, at 48 and 200 MHz | ADDS ≈ 1.0; not-taken ≈ 1 in both regimes | ADDS ≈ 2.0: the fetch unit does not use both halfwords per fetch; not-taken ≥ 2 → § 3.4 table moves | § 3.3 16-bit row; § 3.4 break-even; O.010202-3 |

## 10. Cross-links

- **Up:**
  - [A1.02.01 SRAM cell and array](01-sram-cell-and-array.md) — why a read waits for a weak cell and a write does not.
  - [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](../01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md) — a path must fit one period minus setup; a multi-cycle path gets k periods.
  - [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) — the corner behind "about 150 MHz" and how heat and low VDD eat margin.
  - [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../04-buses-and-signals/01-ahb-lite.md) — NONSEQ and SEQ transfers and wait states.
  - [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../03-clocks-and-oscillators/03-clock-trees-and-dividers.md) — why a post-divider change can glitch and how to switch cleanly.
- **Down:**
  - [A2.03.02 SRAM response-cycle control](../../chip/03-sram-and-boot-rom/02-response-cycle-control.md) — the GRF bits, their names and reset state.
  - C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back — owns the bits and the switch order at run time.
  - C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler — picks core B's point from {144, 72, 36} MHz by workload.
  - [A2.01.02 Pipeline, buses and the timing model](../../chip/01-cortex-m3-cores/02-pipeline-and-timing-model.md) — the core's fetch queue and timing rules this model plugs into.
  - [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../../chip/01-cortex-m3-cores/03-measured-cycle-table.md) — the full REC:T10 table per row and clock.
  - C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device — WCET parameters per regime built from § 3.6.
  - C10.02.03 SRAM timing violation (missing response cycle) — what the kernel does when a late read is suspected.
  - R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it — the clock conflict (design around T-144, device tests confirm).
- **Sideways:**
  - [A1.02.03 Single-port arbitration: what two masters on one RAM cost](03-single-port-arbitration.md) — the code-RAM penalty uses the same port slot as the extra response cycle.
  - [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](../01-cmos-and-logic/03-fixed-vdd-no-dvfs.md) — at fixed VDD cycles are energy, so fewer cycles save battery.
  - [A1.09.10 Worst-case execution time on a cacheless in-order core](../09-mathematics/10-wcet.md) — why a cacheless, per-regime model makes WCET tractable.

## 11. Sources

- RKNanoD TRM V1.0 ch1 p. 12, § 3.5, § 3.10, ch4 (GRF_INTER_CON0), § 12.1-12.3.1 p. 261.
- RKNanoD datasheet V1.8 t3-1, t3-2, t3-5 (preliminary).
- Arm DDI 0337G §§ 1.4, 1.6, 12.3, 12.11, 12.13; DDI 0337H §§ 2.2.1, 3.3.1-3.3.2, Table 3-1; Arm 100165 § 1.6.3.
- munix@8e4d7b4: soc/rknanod/clk/clk.c, soc/rknanod/coreb/coreb.c, soc/rknanod/include/rknanod/pmu.h.
- echo-mini-newfw ETUDE.md § 18.2. Hennessy & Patterson, *Computer Architecture* 6th ed. (mix M).
- Device records: REC:T10 R1-R3 (2026-12-21/22/26); REC:T49 (2027-01-02, not-taken branches).
