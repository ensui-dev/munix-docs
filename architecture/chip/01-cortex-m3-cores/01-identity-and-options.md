# A2.01.01 Identity and build options of the two cores

> A2.01.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what exactly are the two processors of the RKNanoD, and which of Arm's build options did Rockchip choose?
**Answer:** two complete Cortex-M3 **r2p0** processors (CPUID `0x412FC230` on both, measured), each with its own private
NVIC, SCB, SysTick and fault registers at the same addresses. Rockchip built a slim kit: **no MPU on either core**
(DREGION 0, measured on both), 5 priority bits (32 levels, measured on core A), an NVIC built for up to 240 lines
(ICTR 7) of which 41 are wired, and on core A a DWT with 4 comparators but **no cycle counter, no profiling counters and no
trace**; the ROM table shows DWT and FPB present and ITM, TPIU, ETM absent. No FPU, no DSP instructions, no cache. "Optional"
means chosen once at chip design: no register can turn a missing unit on. Core B's DWT, FPB and priority bits, the FPB size,
WIC and the NMI source are still open. **Status: SETTLED** for everything marked [M]/[V]; open items carry tests.
Kernel consequences live elsewhere: isolation (C5.00.01 What the silicon enforces),
DWT budget (C2.07.04 The DWT budget: four comparators, five wishes).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020101-1 | The RKNanoD contains two complete Cortex-M3 processors: core A ("system core", TRM "sys_core", core 0) and core B ("calculation core", TRM "cal_core", core 1). Each has its own NVIC, SCB, SysTick and fault registers at the same PPB addresses (0xE000_0000-0xE00F_FFFF); neither can see the other's | [V] | TRM-RKNanoD-1.0 ch1.1, ch7.1 |
| F.020101-2 | CPUID reads `0x412FC230` on both cores: implementer 0x41 (Arm), variant 2, architecture 0xF (ARMv7-M), part 0xC23 (Cortex-M3), revision 0 → **r2p0** | [M] [V] | REC:T0 · REC:M3 · ARM-DDI0337H §4.3.2 |
| F.020101-3 | The M3 executes Thumb-2 only (no ARM state); it has no cache, no floating point, no coprocessors, no SIMD and none of the ARMv7E-M DSP instructions (`QADD`, `SMLAD`, `SMMUL`, `UMAAL`, 16×16 multiplies); two privilege levels, two stack pointers, hardware register stacking on exceptions | [V] | — |
| F.020101-4 | **No MPU on either core:** MPU_TYPE.DREGION (0xE000ED90 bits 15:8) reads 0 on core A and on core B. An M3 with an MPU reads 0x00000800 (8 regions) whether it is enabled or not; DREGION = 0 is the architecture's "no MPU", and then MPU_CTRL ignores writes and reads as zero | [M] [V] | REC:T0 · REC:M3 · ARM-DDI0337H §4.2, §5.3 · v7M B3.5.4-B3.5.5 |
| F.020101-5 | "There but held off by a pin" is ruled out: the input pin that hides an existing MPU came with r2p1; ours is r2p0. Neither Rockchip's TRM nor the stock firmware mentions or uses an MPU | [V] [M] | r2p1 §1.6.4 · REC:T0 · REC:M3 · TRM-RKNanoD-1.0 ch1.1, ch7.1.1 · stock-V1.7.8 |
| F.020101-6 | ICTR.INTLINESNUM = 7 on both cores. The encoding means "up to 32 × (7+1) = 256 lines"; the Cortex-M3 supports at most 240 external interrupts, so the NVIC is built for 225-240 lines. The TRM's table 2-1 wires 41 lines (0-40); its CPU chapter's "20 external interrupts" is wrong. A statement elsewhere that both cores have "32 NVIC levels" with an ICTR of "33-64 lines" is wrong on both counts: ICTR = 7 on both cores, and the 32 priority levels are measured on core A only (F.020101-7) | [M] [V] | REC:T0 · REC:M3 · ARM-DDI0403E B3.4 ICTR · ARM-DDI0337H §6.3 note a "maximum of 240" · TRM-RKNanoD-1.0 table 2-1 vs ch7.1.1 |
| F.020101-7 | 5 implemented priority bits (bits 7:3; `0xFF` written to an IPR byte reads back `0xF8`): 32 levels, on core A. Core B: 5 bits per the TRM, not measured | [M] [V] [U] core B  → T.02.055-W | REC:T0 · TRM-RKNanoD-1.0 ch7.1.1 |
| F.020101-8 | Core A's DWT_CTRL (0xE0001000, read with DEMCR.TRCENA set) = `0x4F000000`: NUMCOMP = 4, NOTRCPKT = 1, NOEXTTRIG = 1, NOCYCCNT = 1, NOPRFCNT = 1 → **4 comparators, no trace packets, no ETM triggers, no cycle counter, no profiling counters**; the largest MASK that reads back is 15 (32 KiB windows) | [M] | REC:T32 |
| F.020101-9 | Core A's ROM table: DWT entry `0xFFF02003` (present), FPB `0xFFF03003` (present); ITM, TPIU and ETM entries have bit 0 clear (absent) | [M] | REC:T34 |
| F.020101-10 | Before the REC:T34 read, the absence of trace was inferred: Arm sells trace as a package (ITM with DWT trace, ETM only on top of that); core A's DWT reports exactly the value the r2p0 TRM gives for four comparators without trace; Rockchip's feature list names debug access but no trace | [V] [D] | ARM-DDI0337H §1.4, §8.3 |
| F.020101-11 | FPB size (2 or 6 code comparators + 2 literal) is unknown on both cores; on r2p0 FP_CTRL reports six even when only two exist (erratum 789571). FP_CTRL reset value is `0x130` in [H §7.3.2], while 6 + 2 comparators would give `0x260` in the field layout of [v7M C1.11] | [U] [V] → T.02.054-W; the Arm manuals disagree | ARM-EPM039114 SDEN 789571 |
| F.020101-12 | Debug port: one SWJ-DP with an AHB-AP per core; core A's on GPIO2_15/14, core B's on GPIO2_13/12 (details in [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md)) | [V] | TRM-RKNanoD-1.0 ch6.1-6.5 |
| F.020101-13 | Bit-band logic is always present on r2p0 (the option to leave it out came with r2p1); on this chip only the peripheral alias is usable (no RAM at 0x2000_0000) → [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) | [V] | r2p1 §1.6.4 · TRM-RKNanoD-1.0 fig 2-1 |
| F.020101-14 | WIC (wake-up interrupt controller): optional on r2p0, has no registers, invisible to software; whether the RKNanoD has one is unknown and not answerable by software | [V] [U] | ARM-DDI0337H §6 · DUI0552 §2.5.3 · no software test |
| F.020101-15 | Endianness is a pin read at reset (AIRCR.ENDIANNESS bit 15): little-endian on both cores (our code runs) | [V] [M] | v7M B3.2.6 · implicit: every image runs |
| F.020101-16 | AFSR (0xE000ED3C, one bit per vendor fault input) and whether every core register has a reset value: not checked / not knowable | [U] → T.02.050-W (AFSR); reset of all registers not visible to software | — |
| F.020101-17 | CCR at hand-over = `0x200` on core A (STKALIGN = 1, USERSETMPEND = 0, NONBASETHRDENA = 0, DIV_0_TRP = 0, UNALIGN_TRP = 0, BFHFNMIGN = 0). Arm: CCR resets to `0x00000200`; STKALIGN's reset value (1 from r2p0 on, inverted from r1p1) is set by the STKALIGNINIT input. One table in [G §8.2.1] gives `0x0` (Arm vs Arm) | [M] [V] | REC:T34 · ARM-DDI0337G p. 8-26, §1.7.3 · ARM-DDI0337H §4.2 |
| F.020101-18 | Revision steps a kernel can notice: r0p0→r1p0 DWT data-value compare, STKALIGN (off after reset), AFSR; r1p0→r1p1 value matching optional, sleep waits for a running fetch; **r1p1→r2p0 (ours)** ACTLR (write buffer off, IT folding off, interruptible multi-cycle instructions), STKALIGN on after reset, WIC, separate debug and trace options, sleep-extension handshake; **r2p0→r2p1 (not ours)** optional bit-band, MPU-disable pin, invasive-debug-disable pin, VTOR up to bit 31, global timestamps, some errata fixed | [V] | ARM-DDI0337G §1.7.1-1.7.3 · ARM-DDI0337H §1.6.3 · r2p1 §1.6.4 |
| F.020101-19 | For readers of r1p1 texts (STM32F1 era): CPUID `0x411FC231`, STKALIGN off after reset, no ACTLR, no WIC, other DWT_CTRL and AHB-AP ID values. Most web advice targets r2p1 (STM32F2/L1) or r1p1 | [V] | ARM-DDI0337E §8.2 · ARM-DDI0337G §1.7.3 |
| F.020101-20 | ID register values on r2p0 with fields known to be wrong (erratum 616516): ID_PFR0 `0x30`, ID_PFR1 `0x200`, ID_DFR0 `0x00100000` (23:20 says 1 even without debug), ID_AFR0 0, ID_MMFR0 `0x30` (23:20 should be 1: ACTLR exists), ID_MMFR1-3 0 (MMFR2 27:24 should be 1: WFI exists), ID_ISAR0 `0x01141110` (19:16 should be 0: no coprocessor instructions), ID_ISAR1 `0x02112000`, ID_ISAR2 `0x21232231`, ID_ISAR3 `0x01111131`, ID_ISAR4 `0x01310102` (7:4 should be 3). [G §8.2.1] gives other ISAR1-3 values (`02111000`, `21112231`, `01111110`); [H §4.2] wins until read | [V] [U] Arm-vs-Arm ; device values  → T.02.050-W | ARM-DDI0337H §4.2, SDEN 616516 · ARM-DDI0337G §8.2.1 |
| F.020101-21 | SCS peripheral IDs PID0 / PID2 are `00` / `2B` in [G §8.2.1] and `0C` / `0B` in [H §7.1.2] | [V] [U] Arm-vs-Arm; device  → T.02.052-W | — |
| F.020101-22 | NMI: Arm's `intnmi` input is drawn in TRM fig. 7-1, but table 2-1 names no NMI source; as documented, NMI is reachable only by software (ICSR.NMIPENDSET). Facts on NMI as an exception: [A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md) | [V] [U] wiring  → T.02.078-W | TRM-RKNanoD-1.0 fig 7-1, table 2-1 |
| F.020101-23 | SysTick reference clock `stclk` = core clock / (n+1), n = 3 after reset, from the CRU (core B has its own divider); SYST_CALIB not yet read. Details: [A2.01.09 SysTick: the core's 24-bit timer](09-systick.md) | [V] [U] → T.02.057-W | TRM-RKNanoD-1.0 ch3 |
| F.020101-24 | "Optional" means set by Rockchip in Arm's design files before the chip was made: an option that is off means the transistors were never made; it is not a fuse, a licence or a register. All RKNanoD chips from the same masks are the same; whether another NanoD variant differs is unknown | [V] [D] [U] variants | ARM-DDI0337H §1.4 (kit options) |
| F.020101-25 | Clock ranges as used by stock: core A up to 200 MHz, core B up to 450 MHz (core B can also take the USB PHY's 480 MHz as source); both from the CRU (→ [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md)) | [S] | NOTES:specs (core clocks; core-B control table) |

Measured-options summary (what software can read, per core):

| Option | Arm's choices | How software tells | Core A | Core B |
|---|---|---|---|---|
| Revision | | CPUID 0xE000ED00 | r2p0 [M REC:T0] | r2p0 [M REC:M3] |
| Interrupt lines | 1-240 | ICTR (steps of 32); exact by ISER write-ones/read-back with interrupts masked | ICTR 7; 41 wired [V], unprobed | ICTR 7 [M REC:M3]; wiring: [A2.01.14 Core B: how the second core differs](14-core-b-differences.md) |
| Priority bits | 3-8 | 0xFF to an IPR byte, read back | **5** [M REC:T0] | 5 [V TRM], unprobed |
| MPU | 0 or 8 regions | MPU_TYPE.DREGION | **none** [M REC:T0] | **none** [M REC:M3] |
| DWT comparators | 0 / 1 / 4 | DWT_CTRL.NUMCOMP (TRCENA first) | **4** [M REC:T32] | unprobed |
| Data-value match | yes / no | DATAVMATCH of FUNCTION1 stays set? | unprobed | unprobed |
| Cycle counter, profiling | with trace | DWT_CTRL bits 25, 24 | **absent** [M REC:T32] | unprobed |
| Trace packets, ETM triggers | with trace | DWT_CTRL bits 27, 26 | **absent** [M REC:T32] | unprobed |
| FPB | none / 2 / 6 + 2 literal | FP_CTRL (lies on small unit) + FP_COMP2 probe | present [M REC:T34]; size unprobed | unprobed |
| ITM / TPIU / ETM | yes / no | ROM table entries | **absent** [M REC:T34; D: D2] | unprobed |
| Debug port | none / SW-DP / SWJ-DP | not visible | SWJ-DP, GPIO2_15/14 [V] | SWJ-DP, GPIO2_13/12 [V] |
| Bit-band | always on r2p0 | alias write | peripheral alias reads work [M REC:T34]; writes untested | same map |
| WIC | yes / no | invisible | unknown | unknown |
| Endianness | pin | AIRCR bit 15 | little | little |
| SysTick reference | pin + calibration | SYST_CALIB (NOREF, SKEW, TENMS) | stclk = core/(n+1) [V]; unread | own divider [V]; unread |
| Vendor fault bits | up to 32 | AFSR | unread | unread |



## 3. Derivation
**D1. "No MPU" is a fact, not an absence of evidence.** Statement: neither core can ever have memory protection in
hardware. Assumptions: DREGION reads 0 on both [M REC:T0, REC:M3]; an implemented MPU reports 8 regions regardless of enable state
[V H §5.3]; r2p0 has no MPU-hide pin [V r2p1 §1.6.4]. Proof: if an MPU existed, DREGION would read 8; it reads 0; no input
of an r2p0 can make an existing MPU read 0; hence no MPU exists. What would break it: a register read that returned 0 because
the access itself failed (ruled out: the same code reads CPUID and ICTR correctly in the same run), or a different silicon
variant. The remaining write/read-back of MPU_CTRL (T.02.051) is a formality; a different answer is not expected.

**D2. The kit was built without trace.** Before the REC:T34 read: DWT_CTRL = 0x4F000000 is the r2p0 value for "4 comparators, no trace";
since ITM/ETM come only in the trace package, they are absent [D from V H §1.4, §8.3]. The REC:T34 ROM table read (bit 0 clear for
ITM, TPIU, ETM) confirmed it on core A. Consequence: code written for other Cortex-M3 chips that uses `DWT->CYCCNT`, the
profiling counters, `ITM_SendChar` or SWO output cannot work here (CYCCNT reads zero, ITM writes vanish without a fault
[V v7M C1.7]).

**D3. Why ID registers are not used for decisions.** Several r2p0 ID fields are known to be wrong (F.020101-20,
SDEN 616516) and FP_CTRL overstates the FPB (SDEN 789571). So the only reliable way to learn an option is to probe the unit
itself (DREGION, NUMCOMP, a write/read-back of FP_COMP2, the ROM table). Rule R.020101-1 follows.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020101-1 | No behaviour is decided from ID_PFR/ID_ISAR/ID_MMFR fields or from FP_CTRL's comparator count; options are probed on the unit itself (DREGION, NUMCOMP, FP_COMP2 write/read-back, ROM table), on each core separately | F.020101-11, F.020101-20; D3 | RAM 0 · code ≈ 20-40 B per probe (store + load + compare) [E] · ≈ 10 cycles per probe, once per boot [E] · battery 0 [D] | wrong feature assumptions (e.g. 6 breakpoints where 2 exist) | SETTLED | B3.01.06 debug units at boot (DEMCR, DWT, FPB probed at hand-over); C13.00.01 hardware facts for code generation |
| R.020101-2 | No image or module may depend on an MPU, CYCCNT, profiling counters, ITM/SWO, ETM, an FPU or v7E-M DSP instructions: build with `-mfloat-abi=soft` for ARMv7-M, and the builder's scan rejects coprocessor/FPU encodings (they raise NOCP UsageFault here) | F.020101-3, -4, -8, -10; D2 | RAM 0 · code 0 · cycles 0 at run time (the scan runs on the host at build time) · battery 0 [D] | silent wrong timing (CYCCNT = 0), lost diagnostics (ITM), UsageFault at run time (FPU code) | SETTLED | C13.01.02 compiler levels and flags; C13.08.02 post-link scans (FPU/coprocessor opcodes) |
| R.020101-3 | Advice, code and errata lists written for other M3 revisions are accepted only after checking them against r2p0 (F.020101-18/19): e.g. STKALIGN, ACTLR and VTOR width differ between r1p1, r2p0 and r2p1 | F.020101-2, -18, -19 | RAM 0 · code 0 · cycles 0 · battery 0 (a review step, no run-time cost) [D] | a workaround for the wrong revision, or a feature that does not exist here | SETTLED | A2.01.11 Cortex-M3 r2p0 errata (the revision filter); C13.00.01 hardware facts for code generation |

Rules elsewhere that rest on these facts (not restated): isolation without an MPU → C5.00.01 What the silicon enforces;
DWT comparator budget (C-7) → C2.07.04 The DWT budget: four comparators, five wishes; errata rules →
[A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md); time not from a cycle counter → C3.03.01 The time base: one crystal-locked TIMER channel for both cores.



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020101-1 | Code ported from another M3 times itself with DWT->CYCCNT | reads 0 (counter absent): the measurement is silently wrong; use SysTick on the core clock or the 24 MHz TIMER | T.02.060-W |
| E.020101-2 | Debug prints written to an ITM stimulus port | never fault, vanish silently [V v7M C1.7] | none (absence measured, REC:T34) |
| E.020101-3 | An FPB probe trusts FP_CTRL = 6 comparators | on a 2-comparator unit, comparators 2-5 do not exist: breakpoints silently missing | T.02.054-W |
| E.020101-4 | An MPU driver from another port runs here | MPU_CTRL writes ignored, reads 0; no protection, no fault: the driver believes it protected memory | T.02.051-W (formality) |
| E.020101-5 | A binary compiled for a hard-float ABI or using `SMLAD`/`QADD` | NOCP or UNDEFINSTR UsageFault (HardFault while UsageFault is disabled) | host scan (builder, C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width) |
| E.020101-6 | A future NanoD variant or a different silicon revision | options may differ; identity and options are re-probed at every boot (CPUID, DREGION, NUMCOMP, ICTR) before assumptions are used | T.02.050-W |
| E.020101-7 | The loader changed a core register before hand-over (e.g. CCR, VTOR, DEMCR) | the kernel writes every core register it depends on at boot instead of trusting reset values (F.020101-16, -17) | T.02.050-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020101-1 | Capture T0's existing UART output once (or show it on screen): T0 already reads CCR, ACTLR, SYST_CALIB, MPU_CTRL, the ISER read-back, measures stclk and has a bit-band probe on a key | answers several of § 9's questions for core A **without new probe code** | one UART capture (TX pad or the loader banner pin; UART1A TX is also the Bluetooth module's RX, so capture with the module unpowered) | high | a UART adapter on the TX pad | pending in R2.02.02 tests of the SoC directory (T0 capture); price: RAM 0 · code 0 (no new probe) · cycles 0 · battery 0 [D] |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020101-1 | kernel feature decisions | a decision taken from a wrong ID field or from FP_CTRL's count | a probe disagreeing with the ID field | re-probe; fix the code | R.020101-1 |

No physical corruption path originates in the identity registers: they are read-only [V v7M B3.2].

## 8. Protection and security
The build options fix what hardware can ever enforce on this chip. No MPU on either core → no hardware memory isolation for
any code (K1-K8; **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): every boundary is software or physical (C5.00.01 What the silicon enforces,
[A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md)). The absence of ITM, TPIU and ETM closes the trace leak path
by hardware. The FPB exists, so privileged code can place breakpoints (DoS by stray FPB writes:
[A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md)), but FPB patching (remap) is impossible because its table must lie at 0x2000_0000-0x3FFF_FFFF where
the chip has no memory. The identity registers are read-only and in the PPB (unprivileged reads fault), so an app cannot
even fingerprint the core without a syscall [D from v7M B3.1.1].

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Identity and reset state at entry (ID regs, CCR, AIRCR, AFSR, ACTLR, DHCSR) on both cores | T.02.050-W | the values of F.020101-20 (H), CCR 0x200 unless the loader changed it, AFSR 0, ACTLR 0 | other ID values (G's table right), CCR/ACTLR changed by the loader | which Arm edition is right; what the loader leaves |
| MPU last proof: write 5 to MPU_CTRL, RNR, RASR, read back, write 0, both cores | T.02.051-W | 0 everywhere | any non-zero read-back | nothing expected to change; closes the formality |
| ROM table, SCS PIDs and ITM/TPIU/ETM registers on core B (core A answered by REC:T34) | T.02.052-W | DWT and FPB entries end in 3, ITM/TPIU/ETM in 2; PID0/PID2 one of the two Arm editions | a present ITM/ETM on core B, or a bus fault/hang on the external PPB | core B's debug kit; which PID table is right |
| FPB size, both cores | T.02.054-W | FP_COMP2 reads back non-zero → 6 comparators | reads 0 → 2 comparators | breakpoint budget for a software debugger |
| Connected lines on core A (ISER write-ones/read-back), priority bits on core B | T.02.055-W | ISER0 `FFFFFFFF`, ISER1 `000001FF`; core B IPR `F8` | fewer lines, other priority width | NVIC tables and priority encoding for core B |
| NMI source | T.02.078-W | NMI never fires during a long workload | fires: a hardware source exists | whether an NMI handler must be a real driver |
| T34 result record | T.02.085-W | a result file matching the cited answers | different answers | the [M REC:T34] marks of F.020101-9, F.020101-17; answered: the run of 2026-12-31 is public (munix docs/t34.md) and matches (DWT and FPB present, ITM, TPIU, ETM absent; CCR 0x200) |
| WIC present? | none (not answerable by software) | — | — | nothing relies on a WIC (R.020108-2) |



## 10. Cross-links
- **Up (facts this rests on):** Arm ARMv7-M (DDI 0403E) and Cortex-M3 r2p0 (DDI 0337G/H) manuals; [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) (the chip).
- **Down (uses):** C5.00.01 What the silicon enforces (no MPU → software isolation),
  [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md), C2.07.04 The DWT budget: four comparators, five wishes,
  C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width (NOCP/FPU scan), [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md).
- **Sideways:** [A2.01.06 NVIC, priorities, masks and the system control registers](06-nvic-and-priority.md) (priority bits, lines), [A2.01.09 SysTick: the core's 24-bit timer](09-systick.md), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](10-debug-units.md),
  [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](11-errata-r2p0.md), [A2.01.14 Core B: how the second core differs](14-core-b-differences.md), R2.02.02 Tests of A2: the SoC.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T0, REC:M3, ARM-DDI0337H, stock-V1.7.8, REC:T32, REC:T34, ARM-EPM039114, ARM-DDI0337G, ARM-DDI0337E, ARM-DDI0403E, munix@8e4d7b4.
