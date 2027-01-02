# A2.03.02 SRAM response-cycle control

> A2.03.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** how are the SRAMs' "one more response cycle" bits controlled, at what clock must each be set, in which order, and what does the
setting cost? **Answer:** `GRF_INTER_CON0` (0x5001_00C4, write-enable bits 31:16, reset 0x0000_0001) holds one bit per SRAM port: 12 SYSRAM0,
13 SYSRAM1, 14 HIGHRAM0, 15 HIGHRAM1, 6 PMU-SRAM, 5 boot ROM. The TRM: the SRAMs run single-cycle up to **about 150 MHz**; with the bit set they
follow **about 300 MHz**. Without the bit above the limit a read is sampled before the bit line has settled: **silent wrong data, never a fault**.
So each bit is set **before** its RAM's clock rises past 150 MHz and cleared only **after** it has fallen (best done while on the crystal). The
system bits follow core A's clock, the HIGHRAM bits core B's. With the bit on, every NONSEQ read (each instruction fetch, each single load) costs
+1 cycle, SEQ beats and writes nothing (model home [A1.02.02 The SRAM response-cycle model](../../physics/02-memory-physics/02-response-cycle-model.md)). Stock sets the system bits only at **≥ 180 MHz** and the HIGHRAM bits only at
**≥ 300 MHz** — both above the TRM's 150 MHz (stock's thresholds); munix@8e4d7b4 uses **150 MHz with `>=`** on both the system and the
core-B side. At T-144 no bit is needed. Status: bits and order **SETTLED** [V TRM ch12.3.1, ch4]; threshold margin at the worst corner
**[U]** (T.02.066-W); the clock choice C-3 closed (T-144).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020302-1 | "The maximum frequency of the five SRAMs is about 150 MHz by default. User should enable the 'one more response cycle' feature by configuring the corresponding bit in GRF_INTER_CON0 to 1 when SRAM works at the frequency of about 300 MHz." | [V] | TRM-RKNanoD-1.0 ch12.3.1 p. 261 |
| F.020302-2 | GRF_INTER_CON0, offset 0x0C4 (0x5001_00C4), reset **0x0000_0001**: bits 31:16 per-bit write enable; 15 `caldram_resp_cycle` (HIGHRAM1), 14 `caliram_resp_cycle` (HIGHRAM0), 13 `sysdram_resp_cycle` (SYSRAM1), 12 `sysiram_resp_cycle` (SYSRAM0), 11:9 reserved, 8 `noc_remap` ([A2.03.04 Boot ROM and the remap bit](04-boot-rom-and-remap.md)), 7 reserved, 6 `pmu_resp_cycle` (PMU-SRAM), 5 `btrom_resp_cycle` (boot ROM), 4:2 reserved, 1 `dma_uart02_sel`, 0 `force_jtag` (reset 1); each resp bit "1'b1: enable / 1'b0: disable" (register home [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md)) | [V] | TRM-RKNanoD-1.0 ch4 pp. 97-98 |
| F.020302-3 | The resp bit enters the AHB2SRAM converter (`resp_cycle` input in the block diagram); it changes the converter's latency, not the array | [V] [D] | TRM-RKNanoD-1.0 ch12.2 figure |
| F.020302-4 | The PD_HIGH bus clock (`hclk_high_pre`) derives from core B's clock; SYSRAM0/1 and the PMU-SRAM port run on core A's hclk: HIGHRAM bits follow core B's clock, SYSRAM/PMU-SRAM bits core A's | [V] [M] | TRM-RKNanoD-1.0 fig. 3-4 · REC:T10 |
| F.020302-5 | Stock's APLL switch calls a masked GRF_INTER_CON0 write: bits 12, 13, 6 (mask 0x3040) **set when the new system clock ≥ 180,000,000 Hz**, cleared below; bits 14, 15 (mask 0xC000) **set when core B's clock ≥ 300,000,000 Hz**, cleared below; set before raising the clock; the slow-mode path clears 0x3040 and 0xC000. The observed write pair "0x30403040 then 0xC0000000" is one instance (system at 200 MHz, core B below 300 MHz) | [V] | stock-V1.7.8 |
| F.020302-6 | Stock runs at most 200 MHz (system) / 450 MHz (core B) | [V] | stock-V1.7.8 |
| F.020302-7 | Core logic supply 1.08 / 1.2 / 1.32 V min/typ/max (absolute maximum 1.32 V); no clock-vs-voltage table, no guaranteed maximum clock in the datasheet or TRM; no software-controlled core regulator known (no DVFS) | [V] | DS-RKNanoD-1.8 tables 3-1, 3-2 · TRM-RKNanoD-1.0 ch3-5 absence |
| F.020302-8 | Published clocks disagree: 150 / 300 MHz (system / calculation core) at launch; 250 / 500 MHz; "up to 400 MHz" | [S] | CNX Software 2015-04-20 · forum/site search extracts |
| F.020302-9 | T10 at 48 MHz (no response cycle) vs 200 MHz (response cycles on, APB / 8): `LDR` 1.24 → 2.26, `STR` 1.11 → 1.25, `ADD.W` 1.00 → 1.99, taken branch 1.99 → 3.97-4.24 (unaligned 2.87 → 5.98), dependent load 2.99 → 3.98, PUSH+POP 8 19.99 → 20.99, CPSID+CPSIE 3.00 → 3.13, SVC 26 → 29, IRQ 21 → 26 (full table [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../01-cortex-m3-cores/03-measured-cycle-table.md)) | [M] | REC:T10 |
| F.020302-10 | MUNIX `soc/rknanod/clk/clk.c`: `RESP_SYS_BITS` = bits 12, 13, 6; `RESP_SYS_HZ` = 150,000,000 (comment "the SRAMs answer in one cycle up to about here (TRM 12.3.1)"); set before a rise to **≥** RESP_SYS_HZ, cleared after a fall below (clk.c:107, 152-153, 168-169). An older MUNIX snapshot (before 2026-12-31) had 180,000,000 (stock's bound) | [V] | munix@8e4d7b4:soc/rknanod/clk/clk.c:28,107,152 |
| F.020302-11 | MUNIX `rk_coreb_set_clock`: core B clock = PLL output / n (n = 1..8, CLKSEL0 bits 14:12); if the new clock is **≥ 150 MHz**, bits 14/15 set (masked store) before the divider change, `DSB`; after the change, cleared if the clock is < 150 MHz and it had set them; no slow-mode step | [V] | munix@8e4d7b4:soc/rknanod/coreb/coreb.c:222,230 |
| F.020302-12 | MUNIX `rk_reboot`: GRF_INTER_CON0 mask 0xF140 → 0 (response bits and `noc_remap` off; force_jtag untouched) before SYSRESETREQ; bit 5 (boot ROM) never set (no ROM calls at speed) | [V] | munix@8e4d7b4 (code) |
| F.020302-13 | At image entry the response bits are 0 (and remap 0) | [M] | REC:R0 · NOTES:loader |
| F.020302-14 | Echo Mini prior art ([EM §18.2]): random **imprecise bus faults** when core A wrote HIGHRAM1 with core B at 200 MHz and single-cycle HIGHRAM; with core B at 100 MHz and multi-cycle enabled the faults stopped | [S] | EXT-echo-mini-newfw-ETUDE |
| F.020302-15 | ap30emu (models the response cycle): core B at 200 MHz ≈ 1.3× the capacity of 100 MHz (MP3 320 kbit/s 37 % → 28 %); memory-bound code 2.25 vs 1.25 cycles a load | [E] [M] | stock-V1.7.8 · REC:T10 |
| F.020302-16 | The TRM warns about clock glitches on PLL post-divider changes; stock and MUNIX switch PLL settings through slow mode (24 MHz) | [V] | TRM-RKNanoD-1.0 ch3.5, ch3.6 |



## 3. Derivation
**D1. Why "about 150" and "about 300" (physics home [A1.02.01 SRAM cell and array](../../physics/02-memory-physics/01-sram-cell-and-array.md), [A1.02.02 The SRAM response-cycle model](../../physics/02-memory-physics/02-response-cycle-model.md)).** A read is a round trip (requester →
matrix → AHB2SRAM → macro t_CQ → read mux over 8-10 macros → matrix → requester's input setup, the M3's AHB inputs "a setup requirement of
approximately 50 % of the clock period" [V M3-TRM §12.13]); a write ends at a register inside the macro's own cycle. If the read path has a fixed
delay t_path and the limit is t_path ≤ k·T, then f_max(default) = 1/t_path and f_max(+1 cycle) = 2/t_path: exactly the TRM's 150 : 300 ratio,
i.e. t_path ≈ 6.7 ns at whatever corner Rockchip signed off. "About" means: no margin above 150 MHz may be counted on, nor its absence assumed.
What breaks it: a slow-corner part hot and at low supply (VDD_LOGIC min 1.08 V), a supply droop during a current step, a clock above nominal
from PLL jitter or a mux glitch (F.020302-16). Any of these turns a read into a **silent wrong value** (C.020302-1): there is no parity and no
ECC ([A2.03.06 No ECC, no parity: silent corruption and what detects it](06-no-ecc-no-parity.md)).

**D2. What the bit costs: model F1-SRAM-R (home [A1.02.02 The SRAM response-cycle model](../../physics/02-memory-physics/02-response-cycle-model.md)).** With the bit on, every NONSEQ read costs one extra cycle; SEQ beats
inside a burst and all writes cost none. It explains all 20 T10 rows (F.020302-9): single loads +1; every ICode fetch is NONSEQ (M3-TRM §12.3), so
a 32-bit instruction costs 2 and two 16-bit instructions share a word (1 each); taken branch +2 (+3 unaligned); `POP` of 8 +1 only (r2p0 keeps SEQ
on sequential data, Arm 100165 §1.6.3); SVC +3, IRQ +5. LDM-8 vs 8 LDR at 200 MHz not yet checked directly (T.02.068-W).

**D3. Which clock is faster (home of the core-side result [A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md), of the policy C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back).** Work per µs at 150 MHz
zero-wait vs 200 MHz with the cycle: independent loads 121 vs 88 (0.73×), 32-bit ALU 150 vs 100 (0.67×), taken branches 75 vs 50 (0.67×),
dependent loads 50 vs 50 (1.00×), load-add-store loop 25.6 vs 29.2 (1.14×), stores 135 vs 160 (1.18×), PUSH/POP 8 7.5 vs 9.5 (1.27×): **0.67-1.27×**
by mix [D from M]; at 144 MHz (T-144) each 150 MHz figure scales by 0.96 (independent loads 116, 32-bit ALU 144, taken branches 72 per µs).
On the reference mix M (ALU 50 % with 65 % 16-bit, loads 22 %, stores 10 %, branches 18 %): CPI_0 = 1.243, CPI_1 = 2.019; 8.29 ns vs
10.10 ns per instruction → 200 MHz + resp ≈ 18 % less throughput (150 MHz is 22 % faster), break-even 150 × 2.019 / 1.243 = **244 MHz**, 1.62× the cycles. CPI_1 = 2.019
assumes a 16-bit ALU instruction costs 1 cycle with the response cycle, which the measured cycle table marks **[U, use 2]**
(T.02.067-W): with 2, CPI_1 ≈ 2.34, break-even ≈ **283 MHz** and 200 MHz + resp ≈ 29 % less throughput [D]. At T-144 (8.63 ns per instruction):
200 MHz + resp delivers ≈ 15 % less throughput with CPI_1 2.019 and ≈ 26 % less with 2.34 [D]. Core B own-RAM loads/s:
80 M at 100 MHz, 120 M at 150 MHz zero-wait, 89 M at 200 MHz + resp, 133 M at 300 MHz + resp [D from M G0]. Assumption A1: cycle counts at
144-150 MHz equal those at 48 MHz (T.02.065-W). Energy: same or more work per second at 25-28 % fewer clock edges (C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back).

**D4. Setting order.** Setting the bit early costs one cycle per NONSEQ read and never harms (E.020302-2); a missing bit
above the limit corrupts silently. So: (1) set the bit while still below the threshold, `DSB` so the GRF store has completed ([A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md)), then
raise the clock; (2) lower the clock first, then clear the bit. A PLL change moves both cores' clocks through their dividers, so during a switch
the bits must cover the **union** of what the old and new settings of **both** cores need (E.020302-3). Doing the bit changes while on the 24 MHz
crystal (slow mode) puts every RAM far below any threshold and keeps PLL glitches away (E.020302-4/5).

**D5. Stock's thresholds are above the TRM (F.020302-5/6).** System bits at ≥ 180 MHz: Rockchip's code ran parts between 150 and 180 MHz without
the cycle — weak evidence of margin, not a specification. HIGHRAM bits at ≥ 300 MHz: stock runs HIGHRAM without the extra cycle for core B anywhere
in 150-300 MHz (e.g. 200 MHz steps), outside the TRM's stated range; and core B at 450 MHz is above even the ~300 MHz the TRM gives with the
cycle [D]. The EM observation (F.020302-14) is independent evidence that single-cycle HIGHRAM fails at core B 200 MHz. That it showed up as
**imprecise bus faults** rather than only wrong data suggests the violated path included the bridge/converter's control response (HREADY/HRESP
sampled early) and not only read data [D, U]; either way it refutes "stock's 300 MHz bound is safe". Stock's thresholds are recorded as a stock defect
([A2.00.14 What stock V1.7.8 does with each block](../00-overview/14-stock-behaviour-per-block.md) D2 item 1).

**D6. The kernel's threshold at munix@8e4d7b4 (F.020302-10/11).** The TRM and C-3 agree the bound is 150 MHz. An
older snapshot had 180; munix@8e4d7b4 has 150 on both sides, compared with `>=` (clk.c:28/107/152, coreb.c:222/230). So running at exactly
150 MHz turns the cycle **on** on both cores; at T-144 neither side sets it. A choice of exactly 150 MHz zero-wait (T-150, only after the
margin test) would need `>` in both comparisons for the choice to take effect. And the core-B divider change runs on the live
PLL output without a slow-mode step: harmless for the bit order (set before the rise), but whether a CLKSEL0 divider change is glitch-free is not
stated by the TRM [U] (the TRM's glitch warning concerns PLL post-dividers, F.020302-16); T.02.135-W's soak covers it in practice.

**D7. Margin.** Any clock ≤ 150 MHz is reachable by the PLL in integer mode: 150 MHz = 600/4 (REFDIV 1, FBDIV 25, POSTDIV 4); 144 MHz =
576/4, or VCO 432/3 as in T-144 [D from TRM §3.10 and DS1.8 t3-5 ranges]. 144 MHz is therefore a **choice for margin** (4 % under the TRM's
"about 150"), not the nearest reachable clock, and 144 is only the nearest multiple of 24 MHz. One proposal asks for "≥ 10 % margin under
the SRAM response bound (150 MHz without, 300 MHz with)" against PLL loss of lock and supply glitches, which 144 MHz does not meet (≤ 135 MHz
would); this inconsistency is open. The working position: the worst-corner stress test (T.02.066-W: 30 min, warm, low
battery) decides the margin; if it must be 10 %, pick the PLL setting ≤ 135 MHz from [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md)'s table.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020302-1 | Above about 150 MHz a RAM without its response-cycle bit returns silent wrong reads, while an early bit only costs a cycle: the bit must be set **before** its clock rises above 150 MHz and cleared only **after** it has fallen, each change completed (`DSB`) before the clock moves, best from the crystal (slow mode); the threshold is **150 MHz**, not stock's 180 / 300 | D1, D4, D5 | RAM 0 · code ≈ 12-20 B per switch path · cycles ≈ 2 pclk + `DSB` per switch; at T-144: 0 (never set) · above 150 MHz: +1 cycle per NONSEQ read (D2) · battery 0 [D] | silent wrong reads anywhere in that RAM (code and data) | SETTLED (forced by F.020302-1) | [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md); [B5.01.02 Core divider switch within the table (door operation 2)](../../startup/07-door-operations/02-clk-core-div.md) |
| R.020302-2 | One PLL feeds both cores through dividers, so a PLL change moves both at once: the bits are safe during a switch only if they cover the union of both cores' old and new needs | D4; F.020302-4 | RAM 0 · code ≈ 8 B (OR of two masks) · cycles ≈ 2 per switch · battery 0 [D] | one core's RAM runs single-cycle above 150 MHz for the switch | SETTLED (forced by F.020302-4) | [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md) |
| R.020302-3 | One stray clear of a resp bit above 150 MHz corrupts every later read of that RAM without a trace, and any code can store to 0x5001_00C4 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): the bits are safe only with one writer per bit group (system bits 12, 13, 6, 5; HIGHRAM bits 14, 15), masked stores and a read-back | F.020302-2 | RAM 0 · code ≈ 6 B per read-back · cycles ≈ 2 pclk per read-back · battery 0 [D] | a stray clear above 150 MHz = silent corruption | SETTLED (forced by F.020302-2); owners WORKING | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md) |
| R.020302-4 | A clock step above 150 MHz without its bit corrupts only at speed, under load, hot — rarely in a quick test: the operating-point table is safe only if every level above 150 MHz is checked at build time to set its RAM's bit first (both cores) | D4 | RAM 0 · code 0 on the device · cycles 0 · battery 0 (a builder check) [D] | a new clock step ships without its bit | SETTLED (forced by D1, D4); the check WORKING | [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md) (builder-generated sequences); C13.09.05 The check registry: every build check, the rule it enforces, its home, and whether it exists at munix@8e4d7b4 |
| R.020302-5 | The response cycle costs 1 cycle per NONSEQ read: 200 MHz + resp runs typical integer code ~15-29 % slower than a single-cycle clock at 144-150 MHz (D3) and gains only on stores and block moves. Which operating point to use is C4's decision; the hardware fact it must respect: above 150 MHz only with the bit, and the zero-wait ceiling needs the stress test (T.02.066-W) | D3, D7 | RAM 0 · code 0 · cycles: as D3 · battery: ≈ 38-47 % fewer clock edges at 144-150 than at 200 for the same work (1.6-1.9× the cycles at 200; 25-28 % fewer per second) [D] | ~18-29 % slower on typical code, 1.6-1.9× the cycles | SETTLED (T-144 until the device tests; C-3 closed) | C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back; C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores |
| R.020302-6 | The read path slows when hot and at low supply: a single-cycle run above 150 MHz that passed a cold test proves nothing for the worst corner, so no cold result may lift the 150 MHz bound | D1 | RAM 0 · code 0 · cycles 0 · battery 0 [D] | failure when hot / low battery | SETTLED (forced by D1) | — (fact) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020302-1 | Raising a clock past ~150 MHz | set the RAM's bit at the low clock, then raise | T.02.066-W |
| E.020302-2 | Lowering below the threshold with the bit still on | one cycle per NONSEQ read, no harm → clear after lowering (or never: slow, harmless) | — |
| E.020302-3 | Core A and core B on different thresholds; PLL change moves both | union of bits during the switch (R.020302-2) | — |
| E.020302-4 | Slow mode (24 MHz) during a PLL change | all RAMs far below threshold; bits may be anything → change bits here | — |
| E.020302-5 | PLL glitch on a post-divider change | a short clock pulse can violate SRAM timing → switch to slow mode first | — |
| E.020302-6 | Temperature / low supply | read paths slow down; margin above 150 MHz shrinks → R.020302-6 | T.02.066-W |
| E.020302-7 | PLL loses lock while running (supply glitch) | no indication; clock may wander; SRAM timing may break at the top of the range → margin under 150 / 300 MHz; integrity monitor polls the lock bit | — |
| E.020302-8 | Core A or core B at exactly 150 MHz | both turn the cycle on (`>=` on both sides, D6); a zero-wait 150 MHz point would need `>` | — |
| E.020302-9 | Core-B divider change on the live PLL (no slow mode) | bits set before the rise (correct); divider-switch glitch behaviour [U] | T.02.135-W |
| E.020302-10 | Core A writes HIGHRAM1 while core B runs above 150 MHz single-cycle (stock 200 MHz step) | imprecise bus faults seen on the Echo Mini (F.020302-14) → HIGHRAM bits above 150 MHz | T.02.137-W |
| E.020302-11 | Reboot with bits set | the reboot path clears 0xF140 (response bits and remap); the loader runs at its own clock (48 MHz) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020302-1 | Run each core at the highest clock below the threshold (e.g. 144 MHz = 24 × 6) instead of 200 MHz with the cycle | 0.67-1.27× per mix: up to 1.5× faster on single loads, 32-bit instructions and branches; up to 1.27× slower on stores and block moves; less energy per second | RAM 0 · code 0 · cycles 0; prerequisites: device benchmark of real work (T.02.136-W) and a margin check at temperature (T.02.066-W); one PLL serves both cores through dividers (144/144 or 288/2) and every PLL-derived clock (card clock 288/6 = 48 MHz, VOP timing, APB = 36 MHz at PV-36) must be re-derived | [D] from [M]; real-code ratio [U] | C-3 | adopted by C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back (T-144) |
| O.020302-2 | Above the threshold, block moves with LDM/STM (SEQ beats skip the cycle) | cycles: ≈ 2.4 vs ≈ 4 per word | RAM 0 · code: a library change [U] · battery 0 | [D]; T.02.068-W | — | pending in C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back (matters only on the 200 MHz way back) |
| O.020302-3 | Align hot loop heads and 32-bit branch targets to words | unaligned taken branch 5.98 vs 4.0 cycles at 200 MHz (2.87 vs 1.99 at 48) | RAM 0 · code: a few padding bytes per target (C13.02.05 Branches, cross-core calls and the Thumb bit) · battery 0 | [M REC:T10 rows E1-E4] | — | pending in C13.02.05 Branches, cross-core calls and the Thumb bit |
| O.020302-4 | Set PMU-SRAM's bit 6 only when PMU-SRAM is accessed at speed; it follows core A's clock like SYSRAM | none measurable alone (kept in RESP_SYS_BITS for safety) | RAM 0 · code 0 · cycles 0 · battery 0 | [D] | — | rejected by C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back: no gain, and PMU-SRAM follows core A's clock like SYSRAM |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020302-1 | random wrong values on **reads** (instructions and data) from that RAM; writes unaffected; data computed from wrong reads is wrong for good | clock above ~150 MHz without the bit; bit set *after* the clock rose; a stray clear while > 150 MHz; PLL glitch during a switch; supply droop; slow-corner part when hot | none in hardware; crashes, HardFault storms, lockup, core-B heartbeat loss, or a mismatch in the kernel's code check | reset; reload code from flash | R.020302-1..4 (zero cost); switch clocks from the crystal; builder check of the clock table |

## 8. Protection and security
Any code that can store to 0x5001_00C4 can clear a response bit while the clock is above 150 MHz and corrupt every later read of that RAM without a
trace — the most dangerous single register write on the chip for silent corruption, reachable by any native code on either core (no GRF
privilege, [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defence: only the clock manager and the core-B clock code form that address; an idle-time audit compares GRF_INTER_CON0
against its shadow (~1 µs). Fault injection by undervolting or clock glitching (physical attacker) exploits the same missing margin
(C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter) (**hardware**: no software can fix it); no on-chip detector exists.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| T10 at 144 and 150 MHz without the response cycle | T.02.065-W ([A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md)) | cycle counts equal to 48 MHz | higher counts → assumption A1 false, advantage shrinks | D3 |
| 30-min SRAM pattern stress at 144/150 MHz, warm, low battery | T.02.066-W ([A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md)) | no error | any error → no margin; pick a lower clock (D7) | D7, R.020302-5 |
| F1-T10: decode the same 10 s of FLAC on core B at 100, 144, 200 MHz; render the same UI frame sequence on core A at 144 and 200 MHz; timed with TIMER | T.02.136-W (also T.01.105-W, T.01.203-D, T.11.022-W) | core B: 144 within ±10 % of 200, both ≫ 100; core A: 144 ≥ 0.9 × 200 | 200 clearly faster (> 1.2×) → keep 200 for heavy work, 144 only as the efficient level | C-3, the core-clock decision |
| H1 (also T.11.023-W; device test M12a, Up held): core B at 200 MHz with the HIGHRAM response cycle on, 30 minutes | T.02.135-W | no fault, output bit-identical | any fault or mismatch → stay at 100 MHz | core-B 200 MHz step, E.020302-9 |
| Core-A write faults into HIGHRAM at high core-B clock ([EM §18.2]); find the exact threshold for bits 15:14 (TRM ~150 MHz, stock 300 MHz): core B at 150/175/200 MHz single-cycle, core A writes and reads back HIGHRAM1 patterns for 10 min each, BusFault handler counting | T.02.137-W | faults or mismatches appear above ~150 MHz, none at ≤ 150 | none up to 200 → margin exists on this sample (still keep 150) | D5, R.020302-1 |
| SR4 (answered): does stock set HIGHRAM bits for a fast core B? | — | yes, only at ≥ 300 MHz [V stock] | — | D5 |



## 10. Cross-links
- Up: [A1.02.01 SRAM cell and array](../../physics/02-memory-physics/01-sram-cell-and-array.md) (SRAM read path), [A1.02.02 The SRAM response-cycle model](../../physics/02-memory-physics/02-response-cycle-model.md) (response-cycle model), [A2.03.01 The five RAMs and their ports](01-five-rams-and-ports.md) (the five RAMs), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) (GRF_INTER_CON0 register), [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md) (PLLs), [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) (frequency-change procedure).
- Down: C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back (core clock regime), C10.02.03 SRAM timing violation (missing response cycle) (SRAM timing violation), C10.02.01 PLL loss of lock (PLL loss of lock), C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler (core-B clock) (RESP_SYS_HZ finding), C1.01.02 Clock manager: the CRU and the system PLL (clock manager).
- Sideways: [A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md) (timing model, C-3 there), [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../01-cortex-m3-cores/03-measured-cycle-table.md) (cycle table), [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md) (LDM/STM moves), [A2.03.06 No ECC, no parity: silent corruption and what detects it](06-no-ecc-no-parity.md) (no ECC), R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it (C-3), R1.05.01 Fact-level corrections (stock vs TRM thresholds).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T10, stock-V1.7.8, munix@8e4d7b4, DS-RKNanoD-1.8, EXT-echo-mini-newfw-ETUDE, REC:R0.
