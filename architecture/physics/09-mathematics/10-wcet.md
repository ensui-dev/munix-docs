# A1.09.10 Worst-case execution time on a cacheless in-order core

> A1.09.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** Can the builder compute a sound upper bound on the execution time of a piece of code on this chip, and what must the code look like so that it can?
**Answer.** Yes, and cheaply. What makes WCET hard elsewhere (caches, predictors with history, out-of-order windows, speculative prefetch, DRAM refresh) and what
creates **timing anomalies** (a locally faster event making the run slower) is absent: the Cortex-M3 is in-order, single-issue, cacheless, with a 3-word fetch
queue. The only state carried between instructions is the pipeline, the fetch queue and one store-buffer entry, all draining within a few cycles, so the
max-everything run dominates every real run (**no anomalies inside the core**). A basic block's cost is a function of the block, its bank placement, the clock regime
and concurrent traffic; program WCET follows by **IPET** (or a structural bound) once every loop has a readable bound. What is left: a few data-dependent
instructions (DIV 2-12, long multiplies 3-7), per-bank and per-clock wait states (measured; the other core's RAM costs 6-15 cycles by clock pair), and **bus
interference**, boundable only under a fair arbiter. The Arm table underestimates a measured loop by 11-18 %, so the model is the table **calibrated on the device**.
**Status:** WORKING (method [V]/[D]; parameters [M] at 48 and 200 MHz, at 144 MHz [U]; arbitration [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010910-1 | No instruction or data cache; no branch predictor with history (fixed fetch-ahead; the refill P = 1-3 cycles "depending on the alignment and width of the target instruction, and whether the processor manages to speculate the address early"); no out-of-order execution (3-stage, in order, one issue per cycle); prefetch limited to a 3-word queue. (home: [A2.01.02 Pipeline, buses and the timing model](../../chip/01-cortex-m3-cores/02-pipeline-and-timing-model.md)) | [V] | DDI 0337H §§ 1.3, 3.3.1; RKNanoD TRM V1.0 ch2 |
| F.010910-2 | Data-dependent latency: `SDIV`/`UDIV` 2-12 (early termination), `UMULL`/`SMULL` 3-5, `UMLAL`/`SMLAL` 4-7. (home: [A2.01.04 Multiply, divide and the arithmetic the core has](../../chip/01-cortex-m3-cores/04-multiply-divide.md)) | [V] | DDI 0337H t3-1 |
| F.010910-3 | Load/store pipelining is static: a load next to other loads costs 1, otherwise 2; LDRD/STRD 3 and do not overlap; stores retire in 1 cycle into a buffer, a following access may wait for it; post-increment loads "not normally pipelined"; an unaligned access +1 or +2 | [V] | DDI 0337H § 3.3.2 |
| F.010910-4 | Memory costs per bank and clock on core A: at 48 MHz own data bank load 1.24, code-bank data load 1.87, taken branch 2.0-2.9; at 200 MHz with the response cycle own data bank load 2.27, code-bank load 3.48, taken branch 4.01 (aligned) / 5.98 (unaligned); the other core's RAM 7.76-9.37 at 48 MHz and 11.76-14.51 at 200 MHz; core B → SYSRAM0 8.65-9.41 at core B 48 MHz, 5.76-7.26 at 100 MHz, load 10.4 / store 8.7 at 200 MHz: **6-15 cycles by clock pair**; APB ≈ 2 pclk (4.12 cycles at 48 MHz with APB = hclk/2, 15.5 at 200 MHz with APB = hclk/8). No row exists at 144 MHz. (home: [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../../chip/01-cortex-m3-cores/03-measured-cycle-table.md), [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md)) | [M REC:T10 R1 2026-12-21, R2 2026-12-22, one unit, room temperature] · [U] 144 MHz | REC:T10 rows A-H |
| F.010910-5 | DIV is abandoned and restarted on an interrupt; LDM/STM are continued via ICI (+1-2 on resumption) | [V] | DDI 0337H §§ 3.3.2, 3.9.1 |
| F.010910-6 | Other bus masters (DMAC1/2, USB, VOP, the other core) share single-port banks; the arbitration policy is undocumented. (home: [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../02-memory-physics/03-single-port-arbitration.md)) | [V] · [U] policy | RKNanoD TRM V1.0 fig 12-1 |
| F.010910-7 | Core A has **no cycle counter** (DWT_CTRL = 0x4F000000, NOCYCCNT set); a 24 MHz timer resolves 41.7 ns = 6 cycles at 144 MHz (8.3 at 200 MHz); averaging over loops gives cycle-level means (how T10 was obtained), not per-run maxima | [M REC:T32 2026-12-29, one unit] · [D] | REC:T32; REC:T10 |
| F.010910-8 | The CRC-32 word loop (GCC -Os with `-freorder-blocks-algorithm=stc`): 16 instructions per 4 bytes; the Arm table sums to 23-25 cycles; measured at 48 MHz 28.0 with the table in the data bank, 32.0 in the code bank (+4 × 1.0), 34.0 with the default -Os layout (one more taken branch, +1.99) | [E] + [V] disassembly | our emulator bench; munix@8e4d7b4 soc/rknanod/src/crc32.c:46 |
| F.010910-9 | Hardware parts of the kernel paths: exception entry to the first handler instruction 12 cycles zero-wait, tail-chain 6; measured IRQ entry + exit on core A 21.0 cycles at 48 MHz, 26.0 at 200 MHz. The estimates for today's kernel paths (the worst timer interrupt, a context switch, the time read) moved in v2 to C12.03.04 Kernel paths: interrupt entry, the longest critical section, context switch, time reads. | [V] · [M REC:T10 R1] | DDI 0337H § 3.9.1; DDI 0337G §§ 5.5-5.6; REC:T10 |
| F.010910-10 | A 64-bit divide in a handler is a software routine and data-dependent: the wheel sampling in the SysTick handler computes port_now / MS through munix_udivmod64 at munix@8e4d7b4 | [V] | munix@8e4d7b4 services/input/input.c:130; soc/rknanod/src/udivmod.c:10-17 |
| F.010910-11 | A FLAC block may legally hold up to 65,535 samples per channel (typical encoders 4,096 or 4,608); MP3 granules are fixed at 576 samples | [S] | RFC 9639; ISO/IEC 11172-3 |
| F.010910-12 | The emulator reproduces the device's T10 loops after its load/store model was refitted from the T10 rows; hostile-file fuzzing already produces extreme streams | [E] · [V] | REC:T10 R2 note; munix@8e4d7b4 tools/fuzz_modules.sh |
| F.010910-13 | Erratum 838469: an interrupt lost or taken twice after a handler ending with a slow store; handlers end with DSB or no slow store | [V] | Cortex-M3 SDEN v4 (838469) |

## 3. Derivation

### 3.1 Which sources of timing variation exist here

| Source | present? | mark |
|---|---|---|
| instruction / data cache | **no** | [V] |
| branch predictor with history | **no** (fixed fetch-ahead, P = 1-3) | [V] |
| out-of-order execution | **no** | [V] |
| data-dependent latency | **yes, few**: DIV, long multiplies | [V] |
| load/store pipelining | **yes, static** | [V] |
| store buffer | **yes**, one entry | [V] |
| memory wait states | **yes, per bank and clock** | [M] |
| interruptible instructions | **yes**: DIV restarted, LDM/STM continued | [V] |
| interference from other bus masters | **yes**, single-port banks, policy [U] | [V]/[U] |

So the core is about as WCET-friendly as a 32-bit processor gets: the only hardware state that matters between instructions is which bank was fetched from / loaded
from last and the store buffer's occupancy; the hard part left is outside the core: bus interference [D].

### 3.2 Claim: no timing anomalies inside the core
**Claim.** For straight-line code in one bank configuration without interference, the time of a sequence is ≤ the sum of each instruction's worst-case cycles (the
table with P = 3, DIV = 12, long multiplies at their maximum) plus per-access wait states at their measured maxima.
**Assumptions.** In-order single issue [V]; no resource held across more than one instruction except the store buffer (one pending store) and the fetch queue; wait
states per access bounded [M].
**Proof sketch [D].** In an in-order pipeline each instruction's completion time is max(previous completion, operand-ready time, resource-free time) + its own latency.
Every term is monotone non-decreasing in the latencies of earlier instructions. Replacing any latency by its maximum can therefore only delay every later completion:
the max-everything run dominates every real run. ∎ The fetch-ahead is the only place where a *faster* earlier event could change later behaviour (a fetch issued earlier
could collide with a load on the same bank); its effect is bounded by one bank cycle per collision, already included if every fetch-load pair on one bank is charged
a conflict.
**Cached processors, for contrast [D].** There an access's cost depends on access history (hit/miss), which is why WCET analysis needs abstract interpretation of cache
states and yields large over-estimates (Wilhelm et al. 2008; Lundqvist & Stenström 1999 on anomalies). Here the only cross-instruction state (3-stage pipeline, 3-word
queue) drains within a few cycles and is refilled identically after every taken branch, so a basic block entered by a taken branch costs a function of the block and
concurrent traffic only: computed once per block; path analysis then gives a bound whose pessimism comes only from infeasible paths and operand-dependent intervals. ∎
**What breaks it.** An undocumented speculative behaviour of the bus interface; burst behaviour of the AHB slave ports making one access's wait depend on the previous
access's address; a chip revision with a cache. T.05.064-W tests for anomalies.

### 3.3 The cost model and IPET
For a basic block b running from code bank X with data in bank Y at clock point f [D]:

  t(b) = Σᵢ cᵢ(max) + n_load(b)·w_load(Y, f) + n_store(b)·w_store(Y, f) + n_fetchconflict(b)·w_conf(X, Y, f) + [b ends in a taken branch]·P_max(f)   (3.1)

with the measured parameters (F.010910-4). Program WCET by **IPET** (Li & Malik 1995 [S]): maximise Σ t(b)·x_b over block counts x_b subject to flow conservation at every
node, x_entry = 1, and loop bounds x_body ≤ k·x_header: an ILP with a few hundred variables per function; for loop-structured code a structural (tree) bound gives the
same answer without a solver. Variable-cost terms and their bounds: `SDIV`/`UDIV` 2-12 (operand bits); `UMULL`/`SMULL` 3-5, `UMLAL`/`SMLAL` 4-7 (operand magnitude); the
taken-branch refill P 1-3 (target width and alignment; device 1.99 vs 2.87); unaligned +1/+2; a literal or code-bank data read +0.6 (48 MHz) / +1.2 (200 MHz) over an own
data load; the other core's RAM **6-15 cycles by clock pair**; APB ≈ 2 pclk = 2·k core cycles for APB = hclk/k (≈ 8 cycles at 144 MHz with pclk 36 MHz, PV-36 [D]); the
SRAM response cycle +1 per access when it is on (munix@8e4d7b4 switches it on at ≥ 150 MHz; the TRM asks for it "when SRAM works at the frequency of about 300 MHz");
LDM/STM interrupted +1-2; store buffer full: the next load/store waits; DMA or the other core on the same RAM: +1 slot (1 or 2 cycles) per conflicting access.
**Clock points.** The parameters are measured per clock point and never interpolated (the response cycle switches them in a step); at T-144 (core A 144 MHz, pclk 36 MHz)
no row is measured yet: until T.02.101-W, a bound at 144 MHz uses the 48 MHz cycle counts for own-RAM work (no response cycle at either) [D] and [U] for crossings.
**Calibration [D from F.010910-8].** The measured deltas match the model exactly (4 bank conflicts = 4.0 cycles; one taken branch = 2.0), but the absolute value is 3-5
cycles above the table's sum (load-use stalls of table loads feeding `eor`; the post-increment load not pipelined; fetch refill of 32-bit instructions after the branch).
The table underestimates this loop by 11-18 %: the WCET model is **the Arm table calibrated against device measurements** (T10-style loops plus the bench), not the
table alone.

### 3.4 Loop bounds: the one input a tool cannot infer
Kernel loops: bounded by static counts. Decoder loops: bounded by the **format's legal maxima**, not by typical files (FLAC up to 65,535 samples per block, F.010910-11;
MP3 576 fixed). A sound WCET for "decode one block" is a function of the block size, and a hostile file chooses the worst. So deadlines are expressed per **sample**, the
decoder's cost per sample is bounded, and the ring lead must cover the largest legal block's decode time or the decoder must be able to stop mid-block ([A1.09.08 Real-time scheduling theory](08-real-time-scheduling.md)
§ 3.2; C-66 there).

### 3.5 Interference from other masters
The inflation bound T ≤ (T0 + Σ 2β_m)/(1 − Σ r_m β_m) (valid while Σ r_m β_m < 1) under a fair arbiter, a few percent for the I2S, card and display peak rates on one
bank, and no bound under a starving fixed-priority arbiter: derived in [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../02-memory-physics/03-single-port-arbitration.md) § 3.5 and applied in C12.03.03 Bus interference: the bound per bank and per victim clock, and when there is none. Placement usually makes r_m = 0 for the code
bank. Consequence: **no master may saturate a bank that hard-deadline code runs from**; DMA burst sizes are part of the timing model.

### 3.6 What can and cannot be measured
No cycle counter on core A; a 41.7 ns timer (F.010910-7). Hence: **the static bound is the guarantee, measurement checks the model's parameters** (wait states, P,
interference), and **high-water marks at run time** (the largest observed decode time per frame, the largest interrupt time) watch that the model still matches the
device (C12.07.01 Why run-time checks stay where proofs exist: the five reasons). **Measurement-based WCET:** the emulator gives exact cycle counts for given inputs; a measured maximum is a WCET only if the input exercised the
worst path: per codec a generated worst-case stream (MP3 320 kbit/s, all long or all short blocks, maximum big_values; FLAC block 4,096 or 65,535, LPC order 32, Rice
partition order 15, 32-bit samples; Opus maximum bands and pulses) sits next to the ordinary one, and the real-time budget uses the worst case plus the contention term;
keeping the slowest fuzzed stream as a regression input turns fuzzing into a WCET test at no cost (F.010910-12).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010910-1 | With no anomalies inside the core (§ 3.2) a static bound from (3.1) is sound, and nothing else is: every hard-deadline path (the audio DMA refill, core B's per-sample decode budget, doorbell handling, the watchdog kick) needs a static WCET from the calibrated per-bank, per-clock model, and a deadline exceeded fails the build. The tooling: C12.03.01 Why static WCET is tractable on the RKNanoD's Cortex-M3, and the few things that make it hard, C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device. | § 3.2, § 3.3 | RAM 0 · code 0 on the device (builder) · cycles 0 · battery 0 | deadlines proven on nothing | WORKING |
| R.010910-2 | Parameters differ 2-5× between banks (F.010910-4): bank placement is part of the timing proof; moving a function to another bank invalidates its bound (recomputed, never stored). The layout rule: C13.02.01 Only the bank matters, not the order. | § 3.3 | RAM 0 · code 0 · cycles 0 · battery 0 | stale bounds | SETTLED (forced by F.010910-4) |
| R.010910-3 | A tool cannot infer a loop bound and a hostile file picks the legal worst (§ 3.4): every loop in a real-time path needs a bound the builder can read (a constant, or a value checked against a constant at loop entry: block size, partition order, channels …), clamped to the format's legal maximum. The rules: C12.03.05 Code rules for bounded paths (W1-W11): loops, division, tables, peripherals, worst-case streams, C7.04.03 Module WCET, declared costs and the per-call budget. | § 3.4 | RAM 0 · code ≈ 4 B per checked bound · cycles ≈ 2 per loop entry · battery 0 | unbounded time on hostile files | SETTLED (forced by F.010910-11) |
| R.010910-4 | `SDIV` widens a bound × 6 and a software 64-bit divide is data-dependent (F.010910-2, -10): hard paths divide by a constant or a reciprocal per block, never per sample, and a 64-bit time divide in a handler becomes a shift or a tick compare. The rules: C12.03.05 Code rules for bounded paths (W1-W11): loops, division, tables, peripherals, worst-case streams. | F.010910-2, -10 | RAM 4 B per reciprocal · code ≈ 0 · cycles saves up to 10 per divide (≈ 100+ per 64-bit software divide) · battery ∝ | × 6 pessimism; data-dependent jitter | WORKING |
| R.010910-5 | Recursion, code-bank tables, peripheral reads in loops and cross-core loads inflate or unbound the model (§ 3.3): real-time code has no recursion, keeps hot tables in the data bank, reads no peripheral registers inside loops (RAM shadows), does no cross-core RAM access in loops, builds switches as TBB/TBH or function tables, bounds critical sections with no loops over input, and ends timed regions with a barrier that consumes the result. The rules: C12.03.05 Code rules for bounded paths (W1-W11): loops, division, tables, peripherals, worst-case streams. | § 3.3 | RAM: shadows and tables in the data bank (≈ 1 KiB per byte table) · code ≈ 0 · cycles saves 0.6-1.2 per table load, 6-15 per avoided crossing · battery ∝ | unbounded or inflated bounds | WORKING |
| R.010910-6 | The table underestimates a measured loop by 11-18 % (§ 3.3) and a typical stream does not exercise the worst path (§ 3.6): the model is the table calibrated on the device, and each codec keeps a worst-case stream that its budget uses. The model and budgets: C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device, C7.04.03 Module WCET, declared costs and the per-call budget. | § 3.3, § 3.6 | RAM 0 · code 0 · cycles 0 · battery 0 (host and emulator work) | 11-18 % underestimates; budgets from typical streams | WORKING |
| R.A10910-1 | Interference has no bound under a starving arbiter (§ 3.5): no master may saturate a bank that hard-deadline code runs from; DMA burst sizes enter the model. The bound: C12.03.03 Bus interference: the bound per bank and per victim clock, and when there is none. | § 3.5 | RAM 0 · code 0 · cycles: the interference term (a few percent) · battery 0 | no interference bound | WORKING (arbitration [U], T.02.100-W) |
| R.A10910-2 | Every interrupt's work enters every lower task's bound (RTA's interference): per-interrupt work must be bounded by a constant independent of the image. Today's paths: C12.03.04 Kernel paths: interrupt entry, the longest critical section, context switch, time reads. | F.010910-9; [A1.09.08 Real-time scheduling theory](08-real-time-scheduling.md) § 3.4 | RAM 0 · code 0 · cycles: the bound itself · battery 0 | a large B for every interrupt | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010910-1 | A clock change while a bounded path runs (cycles fixed, time changes) | bounds in cycles per clock point; a clock change is a mode change ([A1.09.08 Real-time scheduling theory](08-real-time-scheduling.md) § 3.9) | — |
| E.010910-2 | The response cycle switches on at a clock threshold (parameters jump in a step) | measured per clock point, never interpolated ([A1.02.02 The SRAM response-cycle model](../02-memory-physics/02-response-cycle-model.md)) | T.02.101-W |
| E.010910-3 | Unaligned access (+1-2 per access) | charged when alignment is unknown | — |
| E.010910-4 | A DIV interrupted and restarted (its cycles count twice) | the restart is charged to the preempting interrupt's interference (RTA) | — |
| E.010910-5 | LDM/STM continued after an interrupt (a small re-fetch cost) | same | — |
| E.010910-6 | Erratum 838469 (an interrupt handler may run twice) | handlers end with DSB or no slow store; the builder checks the last instruction before each handler return | — |
| E.010910-7 | Core B executing or loading from SYSRAM (5.8-10.4 cycles per load by clock, 5-8× slower than own RAM) | a placement rule checked by the builder | — |
| E.010910-8 | A decode job's time on a hostile file (unbounded only if loops depend on unchecked header fields) | every decoder loop bound clamped to the legal maximum | T.01.924-E |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010910-1 | Hot tables in the data bank | removes +0.6 / +1.2 cycles per table load (48 / 200 MHz); a bound independent of code placement (CRC: 32 → 28 cycles per 4 bytes) | RAM ≈ 1 KiB per byte table · code 0 · cycles −4 per CRC word · battery saves ∝ | C12.03.05 Code rules for bounded paths (W1-W11): loops, division, tables, peripherals, worst-case streams | WORKING (the CRC table is in code memory at munix@8e4d7b4, crc32.c:4) |
| O.010910-2 | `-freorder-blocks-algorithm=stc` layout | one taken branch fewer per CRC iteration (34 → 32) | RAM 0 · code: no measured change · cycles −2 per iteration · battery saves ∝ | C13.02.01 Only the bank matters, not the order | WORKING |
| O.010910-3 | Structural (tree) bound instead of an ILP for loop-structured code | no solver in the builder | RAM 0 · code 0 on the device · cycles 0 · battery 0 | C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010910-1 | the timing proof | a model parameter wrong (uncalibrated table, moved bank, unknown arbitration, a clock point never measured) | run-time high-water marks exceed the bound | fix the model; degrade | R.010910-2, -6 |
| C.010910-2 | a deadline | a loop bounded by an unchecked header field | high-water marks; fuzzing | clamp | R.010910-3 |

## 8. Protection and security

A hostile file can only choose inputs; with every decoder loop clamped to the format's legal maximum (R.010910-3) its worst effect is the legal worst case, which admission
refuses if it cannot fit ([A1.09.08 Real-time scheduling theory](08-real-time-scheduling.md) R.010908-2). Timing side channels from data-dependent instructions matter only for key material ([A1.09.05 Cryptographic primitives: hashes, MACs, signatures and constant time on a cacheless core](05-cryptographic-primitives.md)). No effect persists.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Are there timing anomalies on this core and bus? | T.05.064-W: micro-sequences mixing fetch/load bank conflicts, stores followed by loads, taken branches to unaligned targets; time 10⁵ iterations each | every sequence ≤ the model's sum of per-instruction maxima | any sequence slower than the model's maximum | § 3.2 |
| Are the emulator's cycle counts right on the device, and where does the 3-5-cycle gap of the CRC loop come from? | T.15.017-W (the CRC-gap half: T.15.018-W): run the bench image on the device; variants of the CRC loop with table loads replaced by independent loads, then by ALU ops | every kernel within ± 3 % of [E]; code-bank penalty as measured per clock; stc saves 2.0 cycles; ≈ 1 cycle per dependent table load | a kernel off by > 5 % or penalties outside the bands → recalibrate; the gap stays with independent loads → fetch refill after the taken branch | R.010910-6 |
| Worst-case decode time per codec | T.01.924-E: generate a worst-case stream per codec and run the bench | ≤ 1.3× the ordinary stream's cycles per frame | > 1.5× → the real-time budget must use it | C7.04.03 Module WCET, declared costs and the per-call budget |
| Real cost of the context switch and of the worst timer interrupt | T.01.925-D: emulator cycle counts + device timer averages over many switches | as estimated in C12.03.04 Kernel paths: interrupt entry, the longest critical section, context switch, time reads | far above → model parameters wrong | F.010910-9 |
| Cycle costs at T-144 (core A 144 MHz, pclk 36 MHz; core B 144 MHz) | T.02.101-W | own-RAM rows as at 48 MHz (no response cycle); crossings between the 48 and 200 MHz rows | a response-cycle-like step below 150 MHz | § 3.3 at T-144 |

## 10. Cross-links

- **Up:** [A1.02.02 The SRAM response-cycle model](../02-memory-physics/02-response-cycle-model.md) — the response-cycle model and where it switches; [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../02-memory-physics/03-single-port-arbitration.md) — the interference bound under a fair arbiter; [A1.09.01 Fixed-point arithmetic](01-fixed-point.md) — data-dependent
  multiplies.
- **Down:** C12.03.01 Why static WCET is tractable on the RKNanoD's Cortex-M3, and the few things that make it hard — why WCET is tractable here; C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device — the calibrated cost model; C12.03.03 Bus interference: the bound per bank and per victim clock, and when there is none — bus interference applied; C12.03.04 Kernel paths: interrupt entry, the longest critical section, context switch, time reads — today's kernel
  paths and their bounds; C12.03.05 Code rules for bounded paths (W1-W11): loops, division, tables, peripherals, worst-case streams — the code rules for bounded paths; C7.04.03 Module WCET, declared costs and the per-call budget — module WCET and budgets; C13.02.01 Only the bank matters, not the order — placement by bank, not by order.
- **Sideways:** [A1.09.08 Real-time scheduling theory](08-real-time-scheduling.md) — RTA consumes these C_i; [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../../chip/01-cortex-m3-cores/03-measured-cycle-table.md) — the measured cycle table.

## 11. Sources

- Arm DDI 0337H §§ 1.3, 3.3.1-3.3.2, 3.9.1, t3-1; DDI 0337G §§ 5.5-5.6; Cortex-M3 SDEN v4; RKNanoD TRM V1.0 ch2, fig 12-1, § 12.3.1; REC:T10, REC:T32; munix@8e4d7b4
  soc/rknanod/src/crc32.c, soc/rknanod/src/udivmod.c, services/input/input.c, soc/rknanod/clk/clk.c, tools/fuzz_modules.sh.
- Secondary: Lundqvist & Stenström 1999; Wilhelm et al., ACM TECS 2008; Li & Malik 1995; RFC 9639.
