# A2.01.02 Pipeline, buses and the timing model

> A2.01.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** how many core cycles does an instruction cost on this chip, as a function of clock and the SRAM response-cycle
setting? **Answer:** a three-stage in-order pipeline with no cache, no speculation of loads and no branch predictor beyond
"fetch the target in decode", fed by separate I-Code and D-Code buses into five single-port SRAMs. Four laws fit all measured
rows: (L1) zero-wait (≤ ~150 MHz) = Arm's table + small measured adders; (L2) with the response cycle every non-sequential SRAM
access costs one more cycle, sequential bursts pay once; (L3) an APB access costs ≈ 2 pclk (+ ≤ 1 hclk), so its time follows
the APB divider (≈ 80 ns only at pclk ≈ 25 MHz; ≈ 56 ns at T-144's pclk 36); (L4) the other core's RAM costs 7.8-9.4 cycles
at 48 MHz but 11.8-14.5 at 200 MHz (measured rows, one table in A2.02.04). On a typical integer mix, **200 MHz with the response cycle
delivers ~18 % less throughput than 150 MHz zero-wait (≈ 15 % less than 144 MHz) and needs 1.6× the cycles per unit of work**
(break-even 244 MHz if a 16-bit ALU instruction costs 1 cycle with the response cycle, 283 MHz if it costs 2). Timing is deterministic (static WCET is tractable).
**Status:** model and laws SETTLED by the T10 runs R1-R3 [M]; the clock result SETTLED (T-144) until the device tests.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020102-1 | Three-stage pipeline (fetch, decode, execute); at most one instruction issued per cycle; in order | [V] | ARM-DDI0337G §1.3 |
| F.020102-2 | Fetch reads one 32-bit word per bus transfer (one 32-bit or two 16-bit instructions) into a **3-word queue**; the queue hides a waiting bus as long as the code has 16-bit instructions in it | [V] | ARM-DDI0337G §1.4 · ARM-DDI0337H §2.2.1 |
| F.020102-3 | Decode also computes load/store addresses and starts simple branches early (`B label`, `BX LR`). For a conditional branch the core fetches the target **before** the condition is known; a wrong guess costs one lost fetch. Execute does arithmetic in one cycle and holds multi-cycle instructions | [V] | ARM-DDI0337G §1.5 |
| F.020102-4 | **Loads are never executed speculatively** (in-order 3-stage pipeline, decode prefetches branch targets only) | [D] from [V] G §1.3-1.5; consequence checked in C3.07.03 Litmus tests on this chip: MP, SB, LB, IRIW | ARM-DDI0337G §1.3-1.5 |
| F.020102-5 | All RAM and the boot ROM lie below 0x2000_0000, so every instruction fetch uses the **I-Code** bus and every data access the **D-Code** bus; both can be active in the same cycle if they target different RAMs. Peripherals (≥ 0x4000_0000) use the **System** bus; the core's own registers the **PPB** | [V] | ARM-DDI0337H §2.2.1 · TRM-RKNanoD-1.0 fig 2-1 |
| F.020102-6 | Bus roles: I-Code = instruction and vector fetches below 0x2000_0000, one 32-bit word at a time; D-Code = loads, stores and debugger accesses below 0x2000_0000 (the core goes before the debugger); System = everything from 0x2000_0000 except the PPB (data first, then fetches, then the debugger); PPB = 0xE000_0000-0xE00F_FFFF, the upper part leaving the core as an APB port | [V] | ARM-DDI0337H §2.2.1, §3.4.1 |
| F.020102-7 | The System bus registers fetches, costing a cycle each, so code above 0x2000_0000 is slower by design; on this chip no memory for code exists there, so it never happens | [V] | ARM-DDI0337G §12.5.6 · TRM-RKNanoD-1.0 ch2 |
| F.020102-8 | Each of the five SRAMs is single-port with one AHB port: two masters on the same RAM are served one after the other | [V] [S]; home [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) | TRM-RKNanoD-1.0 fig 12-1 "single port" |
| F.020102-9 | The SRAMs run single-cycle up to "about 150 MHz"; above that a per-RAM "one more response cycle" bit must be set (GRF_INTER_CON0 bits 5, 6, 12-15); with it, "about 300 MHz". Register-level home: [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) | [V] | TRM-RKNanoD-1.0 §12.3.1 |
| F.020102-10 | Stock sets the system-side response bits at ≥ 180 MHz and the core-B bits at ≥ 300 MHz (the stock clock routine; label "stock"). munix@8e4d7b4 sets both groups at ≥ 150 MHz (`soc/rknanod/clk/clk.c:28,107,152`, `soc/rknanod/coreb/coreb.c:222,230`) | [S] stock · [V] munix | stock-V1.7.8 · NOTES:specs · munix@8e4d7b4 |
| F.020102-11 | Core logic supply 1.08 / 1.2 / 1.32 V min/typ/max; no clock-vs-voltage table; no software-controlled core regulator known | [S] | — |
| F.020102-12 | Arm's cycle table assumes zero-wait memory; a load costs 2 cycles but neighbouring single loads/stores pipeline to 1; `STR Rx,[Ry,#imm]` takes 1 cycle through the core's store buffer | [V] | ARM-DDI0337H §3.3.1, §3.3.2 |
| F.020102-13 | Two store buffers: one in the load/store unit (`STR Rx,[Ry,#imm]` takes one cycle, the next instruction runs during its data phase) and a **one-entry write buffer in the bus matrix** for default-map stores the memory makes wait (and the parts of an unaligned store); exception stacking bypasses both; a second store waits until the first is out; Strongly-ordered accesses are never buffered. Register-level home: [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) | [V] [M] | ARM-DDI0337H §3.5 · ARM-DDI0337G §1.6 · REC:T31 · REC:T32 |
| F.020102-14 | APB peripherals sit behind an AHB-to-APB bridge; pclk = hclk / 2^CLKSEL1[9:8] (÷1, 2, 4, 8; reset ÷2); home [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) | [V] | TRM-RKNanoD-1.0 ch3 CRU_CLKSEL1_CON |
| F.020102-15 | The SRAM arrays are "SMIC55 single port SRAM" instances of 8192 × 32 bits: 32 data bits per word, **no parity or ECC bits**; the TRM mentions parity only for the UARTs | [V]; home [A2.03.06 No ECC, no parity: silent corruption and what detects it](../03-sram-and-boot-rom/06-no-ecc-no-parity.md) | TRM-RKNanoD-1.0 §12.1 · full-text search |
| F.020102-16 | **Determinism:** no cache, no branch predictor beyond the fixed "fetch the target in decode" rule, no out-of-order issue, no TLB, no MPU. An instruction's time depends only on (a) its encoding and alignment, (b) operand values for `UMULL/SMULL/UMLAL/SMLAL` (3-7) and `SDIV/UDIV` (2-12), (c) the memory it touches and the response-cycle setting, (d) other bus masters on the same RAM. (a)-(c) are static; (d) is bounded by arbitration | [V] [M] | ARM-DDI0337H §1, §2.2, Table 3-1 notes a, b · REC:T0 |
| F.020102-17 | Measured anchor rows (full table in [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md)): `ADD.W` 1.00 / 1.99 cycles at 48 / 200 MHz + resp; SYSRAM0 load 1.24 / 2.27; store 1.11 / 1.25; SYSRAM1 (code RAM) load 1.87 / 3.48; `PUSH`+`POP` r4-r11 19.99 / 20.99; taken aligned branch 1.99 / 4.01; APB load (row A) 4.12 / 15.51 cycles and store (row H8) 3.62 / 15.50 with APB = hclk/2 at 48 and hclk/8 at 200 (pclk 24 / 25 MHz); core B APB load (G3) 12.4 cycles at 48 MHz, 12.1 at 100; core B own-RAM load 1.25 (48, 100 MHz), 2.25 at 200 + resp; compare + not-taken 16-bit branch 2 / 4, compare + not-taken 32-bit branch 2.5 / 3; `TBB`/`TBH` 8-8.5 / 10-11; a call with `PUSH`/`POP` of two 13 / 17 (REC:T49) | [M] | REC:T10 · REC:T49 |



## 3. Derivation
**3.1 Why a response cycle exists (the law is [A1.02.02 The SRAM response-cycle model](../../physics/02-memory-physics/02-response-cycle-model.md); applied here).**
An SRAM read decodes the address, raises one word line, lets the selected cells discharge one bit line of each pair by a few tens
of millivolts, fires the sense amplifiers and drives the data onto the bus; each step is an RC delay, together t_acc. A
synchronous SRAM must deliver within one period minus setup: "about 150 MHz" means t_acc + t_setup ≈ 6.7 ns at the corner
Rockchip characterised [D from F.020102-9]. Above it the controller gives the array a second period (a multi-cycle path):
T_eff = 2/f, so "about 300 MHz" is the same 6.7 ns [D]. The bit changes **latency**, not the array: below 150 MHz with the bit
set only time is lost. Without the bit above the limit the sense amplifier is sampled before the bit line developed enough
differential: the output is often right, sometimes wrong, temperature- and voltage-dependent and **never signalled**
(F.020102-15): silent data corruption, not a fault [D]. That is why a wrong response-cycle setting is never noticed by the
hardware (corruption home: C10.02.03 SRAM timing violation (missing response cycle)).

**3.2 Four laws read from the T10 table** (named L1-L4; method and rows: [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md)).
- **Law L1 (zero-wait, f ≤ ~150 MHz): Arm's table holds.** ADD.W 1.00, DSB 1.00, PUSH+POP of 8 = 2 × (1+8) + ~2 loop overhead,
  taken branch 1 + P with P = 1 for an aligned target speculated early [V H Table 3-1; M]. The SYSRAM0 load's 0.24 above 1 is
  the loop's literal/branch fetches and the occasional non-overlapped access [D]. Cycle counts are independent of f for any
  access that stays inside the core and its SRAMs (synchronous SRAM, one cycle per access at any f below the limit) [D].
- **Law L2 (response cycle): every non-sequential SRAM access costs one more cycle; sequential bursts pay it once.** Evidence:
  single loads +1.03 (B1); code-bank loads +1.61 (B3: two collisions, fetch and data on one port); a 32-bit ALU instruction
  costs 1.99 (H1): fetch-limited at one word per 2 cycles because each I-Code fetch is a separate non-sequential transfer that
  pays the response cycle [D]; `POP {r4-r11}` ≈ 11 cycles at 200 against ≈ 9 at 48 (H9 minus the ≈ 9-cycle PUSH): an 8-word
  burst pays about once, i.e. the SRAM interface pipelines sequential beats [D from M H9]; stores barely change (B2 1.11 → 1.25):
  the store buffer hides the extra cycle unless another access follows at once. An independent reading of the same rows gives
  the same rule: with the response cycle on, every NONSEQ read costs +1, bursts and writes don't; one rule explains all 20 T10
  rows [S; recorded with C-3].
- **Law L3: an APB access costs ≈ 2 pclk (+ ≤ 1 hclk).** An APB transfer is a SETUP and an ACCESS phase, one pclk each
  [V AMBA APB]. T10 ran 48 MHz with APB = hclk/2 (CLKSEL1[9:8] reset value, pclk 24 MHz) and 200 MHz with APB = hclk/8
  (pclk 25 MHz): row A (core-A APB load) 4.12 cycles = **2.06 pclk**, 15.51 cycles = **1.94 pclk**; row H8 (core-A APB store)
  3.62 / 15.50 cycles [M]. So c_APB ≈ 2·k hclk cycles for APB = hclk/k, and t_APB ≈ 2/f_pclk [D]. The two measured points are
  equal in ns (86 / 78 ns) **only because pclk ≈ 24-25 MHz at both** (48/÷2, 200/÷8): "≈ 80 ns" holds with that condition and
  no other. At T-144 with pclk fixed at 36 MHz (PV-36): ≈ 2/36 MHz = **56 ns = 8 core cycles at 144 MHz (+ ≤ 1)**, 4 at 72,
  2 at 36 [D]. Core B's APB load (G3) is 12.4 cycles at 48 MHz (259 ns) and 12.1 at 100 MHz (121 ns) [M]: it crosses the
  core-B bridge first, so its cost is not the core-A law. (A fixed "~38 ns bridge/synchroniser" term has no source
  and is not used.) Model and divider table:
  [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md).
- **Law L4: the other core's RAM costs 6-15 cycles per access, depending on the clock pair** (T10 rows F1-F4, G1, G2): a
  crossing of the core-A/core-B bridge plus the far side's arbitration. Core A → HIGHRAM 7.8-9.4 cycles at 48 MHz (162-195 ns)
  but 11.8-14.5 at 200 MHz + resp (59-73 ns); core B → SYSRAM0 8.7-9.4 at 48, 5.8-7.3 at 100; core B at 200 + resp: SYSRAM0
  load 10.4, store 8.7 [M]. Neither a fixed time nor a fixed cycle count: budget it by the measured row for the clock pair in
  use. The one table of these rows (row id, access, core, clock, record date) is in
  [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md);
  at T-144 no row is measured yet (T.02.065 adds one).

Sustained rates at 200 MHz + resp [D from L2]:

| Stream | Zero-wait (≤ 150 MHz) | One response cycle |
|---|---|---|
| instruction fetch | 1 word / cycle | 1 word / 2 cycles |
| 16-bit instructions | 1 / cycle (execute-bound) | 1 / cycle (two per fetched word) [U, T.02.067; a NOP loop run from PMU-SRAM points to 1: [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md) D6, REC:T49] |
| 32-bit instructions | 1 / cycle | 1 / 2 cycles (fetch-bound) |
| independent single loads | ~1 / cycle when paired | ~1 / 2.3 cycles |
| LDM/POP burst of N words | 1 + N | ~2 + N |
| stores (buffered) | 1 / cycle | ~1 / 1.25 cycles |
| taken branch | 2 (aligned) - 3 (unaligned) | 4 - 6 |
| not-taken conditional branch | 1 (16-bit) - 2 (32-bit after another branch) | ≤ 3 (16-bit), 2 (32-bit) |
| table jump `TBB`/`TBH` | 8 - 8.5 | 10 - 11 |

The last two rows are REC:T49 (2027-01-02); how they are read from the measured pieces: [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md) § 3.3, § 3.7.

**3.3 The cost function** (straight-line code on core A, code in SYSRAM1, data in SYSRAM0, no other master on those RAMs):
```
  cycles = Σ_i max(exec_i, fetch_i) + Σ_loads stall_i + Σ_branches P_i + Σ_slow (t_slow × f)
  zero-wait (f ≤ ~150 MHz):  fetch_i = size_i/4 (0.5 for 16-bit, 1 for 32-bit)
                             stall = 0 if paired with a neighbouring load/store, else 1
                             P = 1 aligned / 2 unaligned (measured E3, E4: 1.99, 2.87)
                             not-taken conditional: 1 (16-bit), 1.5 (32-bit), 2 (32-bit after another branch)
                             TBB/TBH: 8-8.5 in all (T49)
  one response cycle:        fetch_i = 2 × size_i/4 (1 for 16-bit, 2 for 32-bit)
                             stall ≈ 1.3 per non-sequential load (B1: 2.27 − 1)
                             P = 3 aligned / 5 unaligned (E3, E4: 4.01, 5.98)
                             not-taken conditional: ≤ 3 (16-bit), 2 (32-bit); TBB/TBH: 10-11 in all (T49)
  t_slow: APB ≈ 2 pclk (+ ≤ 1 hclk) = 2k cycles for APB = hclk/k; other core's RAM by the T10 row for the clock pair
          (A2.02.04; 7.8-9.4 cycles at 48, 11.8-14.5 at 200 + resp, core A → HIGHRAM);
          code-bank data load +0.6 (zero-wait) / +1.2 (resp) cycles
```
[D from the T10 rows of A2.01.03 and V H Table 3-1]. Contention from DMA or the other core adds at most one access slot per competing beat
(1 cycle zero-wait, 2 with the response cycle); per-bank bounds: [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md).
This is the cost model the WCET analyser uses (C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device); its
per-class worst-case constants are in [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md) § 2.

**3.4 The fetch wall (a second model of the same law).** Let w = extra response cycles (0 at ≤ 150 MHz, 1 above) and p the
fraction of 32-bit instructions in a stream of single-cycle instructions. Fetch delivers 4 bytes per (1 + w) cycles; the stream
needs 2(1 + p) bytes per instruction on average, so
```
  t_instr = max(c_exec, (1 + w)(1 + p)/2)   [cycles]
```
With w = 0 the fetch term is ≤ 1 and never limits; with w = 1 it is 1 + p ≥ 1 and limits for every p > 0; a pure 32-bit stream
costs 2 cycles = the measured 1.99 [M H1]. Instructions with c_exec ≥ 2 + 2p (multi-cycle multiplies, `LDM`) give the prefetch
queue time to refill, so their fetch is hidden (see [A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md)).
Wall-clock gain of 200 MHz + resp over 100 MHz zero-wait for core B: S = 2·c₁₀₀/c₂₀₀. ALU code: S = 2/(1 + p) = 1.33 at
p = 0.5 [U p; E: ap30emu reports 1.3× for MP3]. Load-heavy code: S ≈ 2 × 1.24/2.25 = 1.10 [M G0].

**3.5 Time per operation at the candidate clocks** (assumption A1: cycle counts measured at 48 MHz hold unchanged at 144-150 MHz
without the response cycle [D from L1; check T.02.065]; APB ≈ 2 pclk with pclk 24 MHz at 48 (÷2), 36 MHz at T-144 (PV-36),
37.5 MHz at 150 (÷4), 25 MHz at 200 (÷8)):

| Operation | 48 MHz | 144 MHz, no resp (T-144) | 150 MHz, no resp | 200 MHz, resp | 200 vs 150 |
|---|---|---|---|---|---|
| 32-bit ALU instruction | 20.8 ns | 6.9 ns | 6.7 ns | 10.0 ns | 1.49× slower |
| 16-bit ALU instruction | 20.8 ns | 6.9 ns | 6.7 ns | 5.0 ns [U] | 1.33× faster |
| SYSRAM0 load | 25.8 ns | 8.6 ns | 8.3 ns | 11.4 ns | 1.37× slower |
| SYSRAM0 store | 23.1 ns | 7.7 ns | 7.4 ns | 6.3 ns | 1.18× faster |
| code-bank load (literal pool) | 39.0 ns | 13.0 ns | 12.5 ns | 17.4 ns | 1.40× slower |
| dependent load (pointer chase) | 62.3 ns | 20.8 ns | 19.9 ns | 19.9 ns | equal |
| taken branch, aligned | 41.5 ns | 13.8 ns | 13.3 ns | 20.1 ns | 1.51× slower |
| taken branch, unaligned | 59.8 ns | 19.9 ns | 19.1 ns | 29.9 ns | 1.56× slower |
| `PUSH`+`POP` 8 regs | 416 ns | 139 ns | 133 ns | 105 ns | 1.27× faster |
| `ISB` | 62 ns | 20.7 ns | 19.9 ns | 19.9 ns | equal |
| `MSR BASEPRI` | 20.8 ns | 6.9 ns | 6.7 ns | 10.0 ns | 1.5× slower |
| IRQ entry + exit | 438 ns | 146 ns | 140 ns | 130 ns | 1.08× faster |
| SVC entry + exit | 542 ns | 181 ns | 173 ns | 145 ns | 1.20× faster |
| APB load or store (≈ 2 pclk) | 86 ns (pclk 24) [M] | ≈ 56 ns (pclk 36) [D] | ≈ 53 ns (pclk 37.5) [D] | 78 ns (pclk 25) [M] | depends on the divider, not the core clock |

The 144 MHz column is the 48 MHz cycle count divided by 144 MHz [D, same assumption A1].

**3.6 Claim: 150 MHz zero-wait beats 200 MHz + response cycle on ordinary code.** Assumptions: A1; mix M ([S] Hennessy &
Patterson, integer benchmarks: loads ~20-25 %, stores ~10 %, branches ~15-20 %): ALU 50 % (65 % of them 16-bit [U: typical
Thumb-2 -O2; T.02.077]), loads 22 %, stores 10 %, branches 18 %, all charged at the taken cost. A not-taken branch is measured cheaper
(1-2 cycles zero-wait, ≤ 3 with the response cycle, REC:T49; [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md) § 3.3),
so charging the taken cost is the safe side; the sensitivity to the not-taken share is the last block below.
```
  CPI_0 (zero-wait) = 0.50×1 + 0.22×1.24 + 0.10×1.11 + 0.18×1.99                      = 1.243
  CPI_1 (response)  = 0.50×(0.65×1 + 0.35×1.99) + 0.22×2.27 + 0.10×1.25 + 0.18×4.01  = 2.019
  time/instruction:  150 MHz: 1.243/150e6 = 8.29 ns      200 MHz: 2.019/200e6 = 10.10 ns
  break-even clock of the response regime: 150 MHz × 2.019/1.243 = 244 MHz
  cycles per unit of work, 200 vs 150: 2.019/1.243 = 1.62
  at T-144:          144 MHz: 1.243/144e6 = 8.63 ns      (200 + resp 10.10 ns: 8.63/10.10 = 0.854, 14.6 % less throughput; 144 MHz has 17 % more)
  16-bit ALU at 2 cycles with resp (R.020102-2, the WCET assumption, until T.02.067):
    CPI_1' = 0.50×(0.65×2 + 0.35×1.99) + 0.22×2.27 + 0.10×1.25 + 0.18×4.01 = 2.344
    break-even 150 × 2.344/1.243 = 283 MHz; 200 + resp = 11.72 ns/instruction, ≈ 29 % less throughput than 150
  half of the branches not taken, at the measured costs (1.5 zero-wait as a 16/32-bit mean, 3 with resp; REC:T49):
    CPI_0'' = 1.243 − 0.09×(1.99 − 1.5) = 1.199      CPI_1'' = 2.019 − 0.09×(4.01 − 3) = 1.928
    break-even 150 × 1.928/1.199 = 241 MHz; 150 MHz 7.99 ns against 200 + resp 9.64 ns/instruction, ≈ 17 % less throughput
    with the 2-cycle 16-bit row: CPI_1''' = 2.344 − 0.091 = 2.253, break-even 282 MHz
```
[D]. So 200 MHz + resp delivers ~18 % **less throughput** than 150 MHz zero-wait on mix M (≈ 29 % if a 16-bit ALU instruction costs 2
cycles with the response cycle; the 244 MHz break-even rests on the [U] 1-cycle assumption of the 3.2 table, T.02.067) and
spends ~1.6× the cycles. An independent range: 200 w/ resp = 0.67-1.27× of 150 w/o, mix-dependent [S; recorded with C-3]. Only code dominated by 16-bit ALU instructions, stores,
`LDM/STM` bursts and exception entry gains from 200 MHz (the "faster" rows of 3.5); kernel code (pointer chasing, branches,
literal loads) is the opposite. **What would break it:** (1) the SRAM not truly zero-wait at 144-150 MHz on this sample (A1
false) → T.02.065; (2) no margin of "about 150 MHz" at 1.08 V and high temperature → silent errors (3.1) → T.02.066; (3) a mix
far richer in 16-bit ALU work than M (inner DSP loops) → measure per workload ([A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md)).

**3.7 Core B.** Own-RAM load throughput = f/c: 100 MHz: 100/1.25 = 80 M loads/s; 150 MHz zero-wait: 120 M/s; 200 MHz + resp:
200/2.25 = 89 M/s; 300 MHz + resp (the TRM's "about 300"): 133 M/s [D from M G0]. Core B at 150 MHz zero-wait gives 1.35× the
load rate of 200 MHz + resp at three quarters of the clock; 300 + resp runs at 2× the clock of 150 for 1.1× the load rate. A
core-B clock between 100 and ~150 MHz keeps w = 0: 133 or 150 MHz gives 1.33-1.5× the capacity of 100 MHz with the same cycles
per operation, beating 200 MHz + resp on ALU-bound code (1.33×) and on energy [D; reliability [U] T.02.066]. Policy:
C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler.

**3.8 Margin.** "About 150 MHz" is a characterisation figure without a stated corner. **Any clock ≤ 150 MHz is reachable** by
the PLL in integer mode: FOUTVCO = FREF/REFDIV × FBDIV, FOUT = VCO/POSTDIV1/POSTDIV2, with Fref 1-40 MHz and VCO 400-1600 MHz
[V TRM §3.10; V prelim DS V1.8]; e.g. REFDIV 1, FBDIV 25 → VCO 600 MHz, ÷4 → **150 MHz exactly**; REFDIV 24, FBDIV 596, ÷4 →
149 MHz; VCO 432 ÷3 → 144 MHz (T-144) [D]. 144 MHz is only the nearest multiple of 24 MHz; it is **chosen** for margin (4 %)
below the TRM's "about 150 MHz", a choice with its reason, not a reachability limit. The reachable set is
[A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../04-cru/09-reachable-operating-points.md); the choice lives in
C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back. Stock's own 180 MHz threshold (F.020102-10) shows Rockchip's code trusted zero-wait operation up to there:
evidence of margin at 144-150, not proof [D].

**3.9 Cycles are the energy proxy.** VDD cannot be changed from the SoC (F.020102-11), so energy per cycle is roughly constant
and dynamic energy follows the cycle count. Work needing c₁₀₀ cycles at 100 MHz needs c₂₀₀ ≥ c₁₀₀ at 200 MHz (1.0-1.8×), so
200 MHz never saves energy per unit of work; it only buys latency [D]. Energy model: C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020102-1 | All kernel cycle budgets are stated in nanoseconds with the regime named (zero-wait or response cycle, core and APB clocks); cycle counts are converted with the cost function (3.3); APB accesses are budgeted in pclk periods (≈ 2 pclk + ≤ 1 hclk) converted with the current APB divider, and cross-core accesses by the measured T10 row for the clock pair (A2.02.04), never as a fixed cycle count or a fixed time | Laws L3, L4; 3.3 | RAM 0 · code 0 (budget arithmetic at build/analysis time) · cycles 0 at run time · battery 0 [D] | a budget that is right at one clock and wrong at another (an APB poll loop costs 4 cycles at 24 MHz with pclk 12, 8 at T-144 with pclk 36, 16 at 200 with pclk 25) | SETTLED | C12.03.02 WCET cost model (per bank, per clock); C4.01.07 switch costs and dwell (budgets re-derived per operating point) |
| R.020102-2 | WCET analysis charges a 16-bit ALU instruction 2 cycles in the response-cycle regime until T.02.067 shows 1 | F.020102-2; 3.2 table [U] row | RAM 0 · code 0 · cycles 0 at run time; the bound is pessimistic by ≤ 1 cycle per 16-bit ALU instruction in the response regime only (none at T-144) [D] | an optimistic bound if the fetch unit does not use both halfwords | WORKING | C12.03.02 WCET cost model |
| R.020102-3 | A clock decision for a workload dominated by 16-bit ALU work, `LDM/STM` bursts or multi-cycle multiplies is taken on that workload's measured cycle counts, not on mix M | 3.4, 3.6 | RAM 0 · code 0 · one measurement run per workload on the device (host/analysis time) · battery 0 [D] | a wrong clock for DSP inner loops | WORKING | C4.01.01 clock handler (needs stated as WORK from measured counts); C4.01.03 core-B operating point |

Rules elsewhere that rest on this model (not restated): default clock = T-144, the highest zero-wait clock only after the stress test
 → C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back; response-cycle bit
set before a rise and cleared after a fall, read back → [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)
and [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md); hot code and hot data in different RAMs, literal pools are code-RAM
data loads (C-4) → C2.00.03 Code and data separation on core A (C-4);
core-B clock → C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler.



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020102-1 | SRAM not zero-wait at 144-150 MHz on this sample | cycle counts rise; the 150 MHz advantage shrinks; re-derive 3.6 with the measured rows | T.02.065-W |
| E.020102-2 | "About 150 MHz" has no margin at 1.08 V, hot | silent corruption; the default clock drops (120 MHz retest) | T.02.066-W |
| E.020102-3 | Another master (DMA, other core) on the RAM a hot loop uses | +1 slot (zero-wait) / +2 (resp) per competing beat; bound per bank in [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) | bus tests of A2.02 (R2.02.02) |
| E.020102-4 | Code and data of one hot path in the same RAM (today's UI app code in SYSRAM0) | +0.63 cycles per data access at 48 MHz, +1.22 at 200 (slot model); fix in C2.00.03 Code and data separation on core A (C-4) (C-4) | T10 B3 [M] |
| E.020102-5 | A 32-bit instruction straddling a word boundary at a branch target | two fetches before decode: +0.9 cycles zero-wait, +2 with resp (E4 − E3) | T10 E4 [M] |
| E.020102-6 | The core clock changes while a cycle-counted budget is in flight | cycle budgets are invalid across the change; all budgets are in ns (R.020102-1) | — |
| E.020102-8 | Branches in mix M are not taken more often than assumed; a not-taken branch costs 1-2 cycles zero-wait and ≤ 3 with the response cycle (measured) | CPI_0 and CPI_1 of 3.6 fall; with half the branches not taken the break-even moves from 244 to 241 MHz (283 → 282 with the 2-cycle 16-bit row): the relative result (150 vs 200) stands | REC:T49 [M] (answered 2027-01-02) |
| E.020102-7 | PLL relock window (core on the 24 MHz crystal) | everything runs 3-6× slower in time (24 MHz against 72-144 MHz); an APB access costs 2·k cycles (4 at the reset ÷2); interrupt latency up to ~1 µs (see [A2.01.05 Exception entry, return, tail-chaining and late arrival](05-exception-entry-exit.md)) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020102-1 | Run both cores at the highest zero-wait clock (144-150 MHz) instead of 200 MHz + resp | core A 17 % (144 MHz) to 22 % (150 MHz) faster on mix M (10.10/8.63 and 10.10/8.29 ns per instruction) and 1.6× fewer cycles per unit of work; core B 1.35× the load rate of 200 + resp | stress test for margin (T.02.066); some 16-bit-ALU-heavy loops lose ~25 % | medium (A1 unmeasured) | T.02.065, T.02.066; policy C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back (C-3, the core-clock decision) | adopted by C4.01.02 core clock regime (T-144 until the device tests); price: RAM 0 · code 0 · −15 % time per instruction on mix M at T-144 (8.63 against 10.10 ns; −18 % at 150 MHz) · battery gain 2-7 % [D] |
| O.020102-2 | Prefer 16-bit encodings in hot paths **only** when running with the response cycle | up to 2× fetch rate in fetch-bound code | register pressure (r0-r7), compiler flags (`-Os` mixes) | medium | only if O.020102-1 is not taken; T.02.067 | pending in C13.01.02 compiler levels and flags (only if the 200 MHz way back is taken); price: RAM 0 · code −(0-10) % [U] · up to 2× fetch rate · battery 0 |
| O.020102-3 | Core B at 133 or 150 MHz zero-wait instead of 200 + resp | 1.33-1.5× the capacity of 100 MHz with the same cycles per operation; beats 200 + resp on ALU-bound code and on energy | a PLL setting that gives it while core A keeps a useful clock ([A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md)) | medium | T.02.066 on HIGHRAM | adopted by C4.01.03 core-B operating point (core B 36/72/144 on T-144, all zero-wait; 133 MHz not on the T-144 table); price: RAM 0 · code 0 · 1.44× the capacity of 100 MHz · battery: cycles unchanged per operation [D] |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020102-1 | everything in SRAM | clock above the zero-wait limit with the response bit clear (or cleared by a stray GRF_INTER_CON0 write) | none in hardware (no parity, F.020102-15); software: read back the bit after every clock change; a known-pattern SRAM test after clock changes in debug builds | reset; fix the sequence | one function owns the bit ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)); 1 APB read per clock change |

## 8. Protection and security
The timing model has two security faces. (1) **Timing channels:** no cache, no branch-predictor state, no TLB, so the classic
cache-timing channels do not exist [D from F.020102-16]; what remains is operand-dependent multiply/divide time
([A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md)) and contention on shared RAMs and the APB; the device holds no secret for them to leak
(C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM). (2) **The response-cycle register is reachable by any native code**
(no MPU, no peripheral privilege): one store at 200 MHz corrupts all memory silently (C.020102-1); only software confinement keeps
non-kernel code from forming the address ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md), C5.00.01 What the silicon enforces).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Are cycle counts at 144 and 150 MHz without the response cycle the same as at 48 MHz? T10 pages 1 + 5 with response bits 12/13/6 clear | T.02.065-W | every SRAM row within 0.05 cycles of the 48 MHz column; APB rows ≈ 2 pclk (8-9 cycles at 144 MHz with pclk 36) | SRAM rows rise (hidden wait states) or any error | assumption A1; C-3 / the core-clock decision |
| Is zero-wait at 144/150 MHz error-free at the worst corner? 30-min SRAM pattern test (walking ones/zeros, address-in-address, checkerboard over all free SYSRAM0/1 and HIGHRAM), battery near cut-off, device warmed, CRC of the running image every second | T.02.066-W | zero mismatches | any mismatch: limit lower; repeat at 120 MHz | default clock; core-B 133/150 option |
| Does a 16-bit ALU instruction cost 1 cycle at 200 MHz + resp (8 × `ADDS r0,#1` per pass)? | T.02.067-W | ~1.0 | ~2.0: the fetch unit does not use both halfwords at this rate | R.020102-2; 3.5's 16-bit row |
| The real kernel's mix: 16-bit share, loads, branches (static count over the linked image; dynamic SysTick-timed samples) | T.02.077-H | 16-bit share 55-70 % | far outside: recompute 3.6 | mix M in 3.6 |



## 10. Cross-links
- **Up:** [A1.02.02 The SRAM response-cycle model](../../physics/02-memory-physics/02-response-cycle-model.md) (response-cycle law),
  [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](../../physics/04-buses-and-signals/02-apb.md) (APB 2-pclk transfer), [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md).
- **Down:** C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device (WCET cost model), C12.03.01 Why static WCET is tractable on the RKNanoD's Cortex-M3, and the few things that make it hard,
  C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back, C2.00.03 Code and data separation on core A (C-4),
  C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler, R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it, R1.01.04 C-4 Code and data in the same RAM.
- **Sideways:** [A2.01.03 Measured cycle table (T10) and the per-instruction constants](03-measured-cycle-table.md) (all rows), [A2.01.04 Multiply, divide and the arithmetic the core has](04-multiply-divide.md), [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md),
  [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md), C10.02.03 SRAM timing violation (missing response cycle).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): ARM-DDI0337G, ARM-DDI0337H, TRM-RKNanoD-1.0, REC:T31, REC:T32, REC:T0, REC:T10, munix@8e4d7b4, stock-V1.7.8, REC:T49.
