# A2.05.06 PVTM: the on-chip ring-oscillator monitor

> A2.05.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the RKNanoD's "process, voltage, temperature monitor" (PVTM) measures and what a kernel can use it for. Answer: a free-running CMOS
ring oscillator ("pd_core PVT monitor oscillator") whose edges are counted over a window of `pvtm_func_cal_cnt` reference cycles; the count
moves with process corner, supply voltage and die temperature. Its registers sit in the GRF address range (0x5001_0060-0x70); its clock
gate is CRU id 0x5A and its reset PMU_SOFTRST_CON bit 3; its divided output can also clock the PMU in the low-power flow. Uses: a
**relative** chip-speed / temperature indicator (a count now versus a count at a cool boot; no absolute calibration is possible) and a
**physical entropy source** (the jitter of consecutive counts), credited conservatively until measured. It never controls anything: no
voltage can be adjusted. Facts SETTLED ([V] TRM ch4); uses WORKING and pending two device tests.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020506-1 | GRF_PVTM_CON0 0x060, reset 0, masked (bits 31:16 enables): 10:4 `pvtm_div_con` (clk = clk_src/(div_con+1)); 1 `pvtm_func_osc_en` ("pd_core PVT monitor oscillator enable"); 0 `pvtm_func_start` ("posed edge active: write 0, delay 1 µs, then write 1, delay 1 µs") | [V] | TRM-RKNanoD-1.0 ch4 p. 81 |
| F.020506-2 | GRF_PVTM_CON1 0x064, reset 0, **no mask**: 31:0 `pvtm_func_cal_cnt` ("funcpvtm calculator counter", the measurement window) | [V] | TRM-RKNanoD-1.0 ch4 p. 81-82 |
| F.020506-3 | GRF_PVTM_CON2 0x068, reset 0, masked: 8:0 `clk_24m_div_con`: "24MHz clock divider, work in PD PMU", generates `clk_low`, one of the PMU's source clocks (24 MHz/(n+1)) | [V] | TRM-RKNanoD-1.0 ch4 p. 82 |
| F.020506-4 | GRF_PVTM_STATUS0 0x06C (RO): bit 0 `pvtm_func_freq_done`; GRF_PVTM_STATUS1 0x070 (RO): 31:0 `pvtm_func_freq_cnt` ("pvtm frequency count") | [V] | TRM-RKNanoD-1.0 ch4 p. 82 |
| F.020506-5 | Clock gate `clk_pvtm` = CRU CLKGATE5 bit 10 (id 0x5A); soft reset `pvtm_srst_sel` = PMU_SOFTRST_CON bit 3 | [V] | TRM-RKNanoD-1.0 ch3.7, ch5.4 |
| F.020506-6 | The PVTM clock is also a PMU low-frequency source (PMU_SOFT_CON bit 1 `low_clk_sel` = 1) and test-clock source 1 of CRU CLKSEL11 | [V] | TRM-RKNanoD-1.0 ch5.4, ch3.7 |
| F.020506-7 | Fig. 3-3 names `grf_dll_con0[4]` and `grf_dll_con2[0]`, matching no GRF register; they line up with PVTM_CON0 (divider) and PVTM_CON2 (24 MHz divider) | [V] [D] | TRM-RKNanoD-1.0 fig. 3-3, ch4 |
| F.020506-8 | Stock has PVTM routines: PVTM_CON0 bits 1, 0 (read-OR writes), CON1 read, STATUS0 read | [V] | stock-V1.7.8 |
| F.020506-9 | A CMOS ring oscillator slows as temperature rises and speeds up with supply voltage; with a regulated core supply its count tracks die temperature | [S] [D] | standard device physics (A1.03.05) |
| F.020506-10 | There is no temperature sensor on the SoC or the board that software can read; the battery NTC goes only to the charger | [V] | TRM-RKNanoD-1.0 absence · photo · fw: only ADC0/ADC1 |
| F.020506-11 | The core supply cannot be changed from the SoC (no regulator control; no DVFS); so the PVTM is for diagnosis only | [V] | TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.020506-12 | A free-running ring's period has random jitter from thermal (white) and flicker (1/f) noise; for white jitter with relative deviation κ = σ_T/T the timing error after N periods is κ·T·√N (random walk), so the count C ≈ f_ro·T_w varies with σ_C ≈ κ·√C | [D] | standard RO-TRNG analysis, Baudet, Lubicz, Micolod, Tassiaux, J. Cryptology 24(2), 2011 |
| F.020506-13 | κ is typically of order 10⁻³ for small CMOS rings; the ring frequency of this part is unknown (tens to hundreds of MHz expected) | [U] | — |
| F.020506-14 | Its power draw is not given; earlier energy research advises leaving it off except when used | [U] | — |
| F.020506-15 | The TRM calls it a "pd_core" oscillator while its gate sits in CLKGATE5 (the PD_PMU group) and its reset in the PMU; which power domain the ring itself is in is not stated further | [V] [U] | TRM-RKNanoD-1.0 ch3.7, ch4, ch5.4 |
| F.020506-16 | The PVTM is the only physical noise source on the chip (no TRNG in the TRM) | [V] | TRM-RKNanoD-1.0 ch4 (absence of a TRNG: searched) |



## 3. Derivation
**3.1 Frequency from the count** [D]: f_ring = freq_cnt × f_ref / cal_cnt, **assuming** the counter counts ring edges during
`cal_cnt` cycles of a 24 MHz reference (the reference is not named in the TRM [U]). With cal_cnt = 24,000 (1 ms) the resolution is one count
per kHz of ring frequency. If the PVTM divider (PVTM_CON0[10:4]) sits before the counter, the count is divided by (div_con+1).

**3.2 Relative thermometer** [D]: with VDD fixed by the board, count drift = process (constant per chip) + temperature +
supply sag. A count recorded at a cool boot is the reference; a drop beyond a calibrated threshold while charging and playing loud means
"hot". Absolute temperature is impossible without a reference point. Supply sag (low battery) also lowers the count, so the reading
confounds heat with a sagging rail unless the battery voltage is read alongside.

**3.3 Entropy** [D]: for a Gaussian of deviation σ ≥ 1 rounded to integers, H_min ≈ log₂(σ·√(2π)). With C = 10⁶ (5 ms at
200 MHz ring): σ_C ≈ 1 → H_min ≈ 1.3 bits; C = 10⁷: σ_C ≈ 3.2 → ≈ 3.0 bits. Slow drift with temperature and supply is not entropy: use the
**difference of consecutive counts**. Supply noise from periodic digital activity can pull the ring (injection locking), making counts more
regular (an attacker needs K7 supply access) (**hardware**: no software can fix it), so the credit stays conservative until measured: **0.5 bit per 5 ms sample** → 256 credited bits = 512 samples ≈ 2.6 s,
once per device. Pool, conditioning and SP 800-90B health tests are in C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020506-1 | The count mixes process, temperature and supply sag with no absolute calibration, and no voltage can be adjusted: a raw count can serve as a diagnostic or entropy input, never as a control input (no clock or power decision without a calibrated threshold and T.02.188-W) | F.020506-11; § 3.2 | RAM 0 · code 0 · cycles 0 · battery 0 [D] | decisions on an uncalibrated, supply-confounded reading | SETTLED (forced by F.020506-9, -11) | C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits; C10.06.02 Heat: no sensor, indirect signs, margins |
| R.020506-2 | The ring's standing current is unknown (F.020506-14): it costs nothing only if the oscillator (PVTM_CON0 bit 1) and `clk_pvtm` run just for a measurement and are switched off / gated after | F.020506-14 | RAM 0 · code ≈ 8-12 B (two masked writes) · cycles ≈ 2 × 2 pclk per measurement · battery: the ring's current only while measuring [U] [D] | unknown standing current | SETTLED (forced by F.020506-14) | C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits; C4.02.07 Gate masks |
| R.020506-3 | PVTM_CON2 sets the PMU's low clock, which stretches every sleep-flow counter (up to 0.51 s each): it is safe only in low-power code (none exists), and a PVTM driver must write only CON0/CON1 and PMU_SOFTRST_CON bit 3 | F.020506-3; [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](03-sleep-flow.md) F.020503-10 | RAM 0 · code 0 · cycles 0 · battery 0 [D] | sleep-flow counters stretched to 0.51 s each | SETTLED (forced by F.020506-3, F.020503-10) | [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md) |
| R.020506-4 | The measurement starts only on the documented edge (write 0, wait 1 µs, write 1, wait 1 µs), signals completion only through `freq_done`, and a ring that is not running gives a constant or zero count without any error: a count is usable only after that edge, a bounded wait for `freq_done` (24 MHz timer) and a check that it varies (constant = credit 0) | F.020506-1, -4 | RAM 0 · code ≈ 30-50 B · cycles ≈ 2 µs + the window (≈ 1-5 ms) per sample · battery: the ring's current during the window [D] | stale or zero counts credited as entropy | SETTLED (forced by F.020506-1, -4) | C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs |

The optional thermal response (dim the screen first) has its home in [A3.00.13 Thermal](../../board/00-board/13-thermal.md); the entropy sources and their credits in C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits.



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020506-1 | Count constant across samples (ring not running or locked to supply noise) | credit 0; health test (Repetition Count) fails the batch | T.02.189-W |
| E.020506-2 | Low battery lowers the count | a thermometer reading is compared only at similar battery voltage (§ 3.2) | T.02.188-W |
| E.020506-3 | `freq_done` never set (gated clock, reset held) | timeout, report, no credit | - |
| E.020506-4 | Stock-style read-OR writes to PVTM_CON0 (cannot clear a bit) | use masked stores (enable + value) instead | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020506-1 | Record a PVTM count at boot in the hardware record | diagnoses slow chips / sagging supply in rare-fault reports | RAM 4 B in the record · code ≈ 30-50 B · cycles ~1 ms once per boot · battery ≈ 0 | medium | R.020506-4 | pending in [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md) |
| O.020506-2 | PVTM as the on-device entropy source when the installer wrote no key | a physical noise source without a TRNG | RAM 104 B (SHA-256 state) · code: pool + credits + health tests + PVTM driver 100-160 B resident (code-room figure; see the kernel ledger) · cycles ≈ 2.6 s once per device (512 samples × 5 ms) · battery: negligible (once) | medium (credit pending T.02.189-W) | C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs | pending in C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020506-1 | key quality | over-crediting a ring whose counts supply noise makes more regular | SP 800-90B health tests (RCT, APT) | discard the batch | credit 0.5 bit / sample until measured; differences of counts |
| C.020506-2 | PMU clock timing | a stray write to PVTM_CON2 or PMU_SOFT_CON bit 1 | idle audit (GRF canary) | rewrite | R.020506-3 |

## 8. Protection and security
The PVTM's value to an attacker is low; its importance is as the only physical noise source (F.020506-16). An attacker who controls the
supply (K7) can bias it by injection locking (**hardware**: no software can fix it); health tests **detect** a degenerate source, they do not prevent a subtle bias. A stray
store to PVTM_CON2 alters the PMU's low clock only in the (unused) flow. Defence: registers owned by the kernel (GRF never mapped), the
credit policy, health tests. Cost as O.020506-2.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is the PVTM a usable thermometer? | T.02.188-W | read every 10 s from a cold start through 30 min of charging + loud playback + full backlight: a monotonic drift of a few % in the count | no change above noise (useless as a thermometer here) | the thermal response ([A3.00.13 Thermal](../../board/00-board/13-thermal.md)); R.020506-1 thresholds |
| PVTM frequency, stability and entropy per sample | T.02.189-W | `freq_cnt` at cal_cnt = 24,000 (1 ms): tens to hundreds of MHz-equivalent, varying by a few LSBs; 10⁶ consecutive count differences at three window lengths give ≥ 0.5 bit / sample at 5 ms (NIST SP 800-90B `ea_non_iid` on the host) | constant count (ring not running or locked: credit 0), or below credit (lower it) | entropy credits (C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits) |



## 10. Cross-links
- Up: [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../../physics/03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) (RC and ring oscillators), [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../../physics/01-cmos-and-logic/08-pvt-corners.md) (PVT corners), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) (GRF register map, where the PVTM offsets are listed).
- Down: C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits (entropy sources), C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs (pool and health tests), [A3.00.13 Thermal](../../board/00-board/13-thermal.md) (board thermal).
- Sideways: [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](05-pd-pmu-soft-resets.md) (PVTM reset bit), [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](03-sleep-flow.md) (PVTM as PMU low clock), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (gate 0x5A), [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) (what the chip lacks).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, munix@8e4d7b4.
