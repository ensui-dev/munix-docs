# A2.03.06 No ECC, no parity: silent corruption and what detects it

> A2.03.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what happens when an SRAM bit is wrong on this chip, and what can detect it? **Answer:** the RKNanoD's SRAMs are SMIC 55 nm
single-port macros of **8192 × 32 bits: 32 data bits per word, no parity bit, no ECC bits**, and the TRM describes no error response; it mentions
parity only for the UARTs. So a wrong bit — from a read-timing violation (clock above ~150 MHz without the response cycle, a PLL glitch, a supply
droop, a slow part when hot) or from a particle strike — is **never signalled**: the core simply uses the wrong instruction or data. Timing violations
are prevented by the response-cycle rules ([A2.03.02 SRAM response-cycle control](02-response-cycle-control.md)). Soft errors are rare per player: ~10²-10³ FIT/Mbit × 8.4 Mbit ⇒ **one upset per ~14-136 years
of continuous power**, but 8-84 a year across 10,000 players; most bits hold PCM, frame buffer or free space. Only cheap software detection is
justified: the existing CRC-32 scan of code (≈ 1.1-1.2 s for 200-224 KiB) with a controlled reboot, and checksums on long-lived state that drives decisions.
Status: absence of ECC/parity **SETTLED** [V TRM ch12 + whole-text search]; soft-error rate **[S]** (bound, not a measurement).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020306-1 | The macros are "SMIC55 single port SRAM instance with 8192 depth and 32 bits width": 32 data bits per word, no extra check bits | [V] | TRM-RKNanoD-1.0 ch12.2 |
| F.020306-2 | No parity, no ECC and no error response for a data upset is described for any RAM; the TRM mentions parity only for the UARTs | [V] | TRM-RKNanoD-1.0 ch12 absence · text search of the whole TRM |
| F.020306-3 | The process node of the SRAM macros is 55 nm (SMIC55) | [V] | TRM-RKNanoD-1.0 ch12.2 |
| F.020306-4 | A read violating the macro's timing returns whatever the sense amplifier resolves to: often right, sometimes wrong, temperature- and voltage-dependent, never signalled; writes are not affected (a write ends inside the macro's own cycle) | [D] | from S Rabaey ch. 12 · Weste & Harris ch. 12 |
| F.020306-5 | Neutron soft-error rate of bulk-CMOS SRAM: ~10²-10³ FIT/Mbit at sea level, reference flux 13 n·cm⁻²·h⁻¹ (> 10 MeV, New York); earlier research quotes "a few hundred to ~1000 FIT/Mbit" for 55 nm | [S] | Baumann, IEEE TDMR 5(3), 2005 · JEDEC JESD89A · industry surveys |
| F.020306-6 | Altitude multiplies the rate ×3-4 at 1.5-2 km and ×~300 in an airliner | [S] | JESD89A annex |
| F.020306-7 | Code + rodata ≈ 224 KiB of 1,024 KiB (22 %) in an earlier layout; the code ledger at munix@8e4d7b4 counts 204,722 B of code (20 %) | [V] | NOTES:specs (architecture overview § 4.1) |
| F.020306-8 | The kernel's CRC-32 scan of code makes a whole pass over 88 KiB every 477 ms for about 1.5 % of the CPU (the pass period is the monitor task's pace, not CPU time: 1.5 % × 477 ms ≈ 7 ms per 88 KiB ≈ 80 ns per byte; the scan uses a 4-bit table, two lookups per byte) | [M] [E] | REC:M11a · munix@8e4d7b4:kernel/guard/src/guard.c |
| F.020306-9 | CRC-32 has Hamming distance 4 up to 91,607 bits: every 1-3 bit error in a 4 KiB (32,768-bit) chunk is caught | [S] | Koopman, DSN 2002 |
| F.020306-10 | The MBIST block beside each RAM has no software-visible registers: a factory test path, not a run-time check | [V] | TRM-RKNanoD-1.0 ch12.2 fig. |
| F.020306-11 | SRAM has no refresh and no charge sharing between rows in normal operation: repeated accesses to neighbours do not flip static latches at nominal voltage (no rowhammer-type disturb) | [S] [D] | Rabaey ch. 12 |



## 3. Derivation
**D1. Soft-error rate per player and per fleet.** Bits: 1 MiB = 8.39 Mbit. λ = 8.39 × (100..1000) FIT = 839..8,390 failures per 10⁹ h ⇒
MTBF 1.2·10⁶..1.2·10⁵ h, i.e. **one upset per 14-136 years of continuous power** per player [D]. At 1,000 h of use a year, a fleet of 10,000 players sees
**8-84 upsets a year** [D]. The earlier research figures (one per 10-50 years, from "a few hundred to ~1000 FIT/Mbit"; 10⁵-10⁶ device-hours) are the same
bound with different rounding. Assumptions: sea level; bulk CMOS at 55 nm (F.020306-3); the JEDEC reference flux. Breaks if: altitude (×3-4) or flights (×~300,
i.e. roughly one upset per 2-20 weeks of in-flight use for one player [D]).

**D2. Where an upset lands.** Most bits hold PCM, the frame buffer or free space: an upset there is a click or a pixel, harmless and transient. Code and
rodata (22 %, F.020306-7) turn an upset into a wrong instruction or constant that persists until reload. Long-lived decision state (configuration in
RAM, crash records, tables that steer writes) turns it into a wrong decision.

**D3. Detection cost versus value.** Soft errors are rarer than any software fault, so only cheap detection is justified. The existing
CRC-32 scan of code (F.020306-8) covers 224 KiB in ≈ 1.2 s [D: 224/88 × 477 ms] (204,722 B at munix@8e4d7b4: ≈ 1.1 s; the rate scales with the core clock of the run, [U]) and catches every 1-3 bit error per 4 KiB chunk (F.020306-9); reaction:
controlled reboot (code reloads from flash). A CRC scan of data is not needed at this rate; ECC in software for data is not worth its cost.
Checksums on the few long-lived decision records cost little and also catch the far more likely wild store.

**D4. Timing violations look the same ([A2.03.02 SRAM response-cycle control](02-response-cycle-control.md)).** A clock above the limit without the response cycle produces wrong reads at a rate set by the
margin, not by particles: from never to constantly, depending on part, temperature and supply. The same silence applies; detection is the same code scan
(plus crashes), but prevention is entirely in the clock rules (zero cost).

**D5. What cannot be corrupted by the bus alone.** Bytes of a word written by two masters (byte enables), an aligned word (single-copy atomic, single
beat), the boot ROM (stores ignored), and the IDB loader area on the SD NAND (not on any bus the CPU can write without the storage driver). Upsets and
timing violations are the exceptions: they need no writer.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020306-1 | The RAM reports no upset and no wild store: long-lived state that drives decisions (crash records, configuration mirrors, write-steering tables) is trustworthy only if it carries a checksum that is checked before use | D2, D3 | RAM 4 B per record (CRC-32) · code ≈ 20-40 B shared · cycles: one CRC per check (≈ 10-20 cycles per byte with the 4-bit table) · battery ≈ 0 [D] | a silent wrong decision from one flipped bit or a wild store | SETTLED (forced by F.020306-2) | C6.04.04 Records that say what, where, when and for whom they are; C10.03.02 Soft errors in SRAM |
| R.020306-2 | A flipped code or rodata bit persists until the code is reloaded and is reported by nothing: it is caught only by a software scan (CRC-32 over 4 KiB chunks, HD 4: all 1-3 bit errors per chunk) with a controlled reboot on mismatch | D3 | RAM 4 B per 4 KiB chunk (≈ 200-220 B for ≈ 200 KiB) · code ≈ 200-300 B · one pass every ≈ 1.1-1.2 s at ≈ 1.5 % of the CPU · battery: idle-time CPU only [D] | a wrong instruction runs until it crashes or corrupts | SETTLED (forced by F.020306-2); the scan WORKING | C10.03.02 Soft errors in SRAM; C12.07.03 Assumption watches: one run-time watch or device test per proof assumption, and the DWT tripwires |
| R.020306-3 | At ~10²-10³ FIT/Mbit one upset comes per 14-136 years of power per player, mostly in PCM, frame buffer or free space: software ECC or a CRC scan of data buys almost nothing for its RAM and cycles | D1, D3 | RAM 0 · code 0 · cycles 0 · battery 0 (by not doing it) [D] | cost without value at this rate | SETTLED (forced by D1) | C10.03.02 Soft errors in SRAM |
| R.020306-4 | A timing violation corrupts reads at a rate set by margin, with no signal: it can only be prevented (the response-cycle rules of A2.03.02 with no exception), not detected in time | D4 | as R.020302-1 (at T-144: 0) [D] | silent corruption at a rate set by margin | SETTLED (forced by F.020306-2, F.020302-1) | C10.02.03 SRAM timing violation (missing response cycle) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020306-1 | Upset in PCM or frame buffer | none: transient click/pixel | — |
| E.020306-2 | Upset in kernel code | detected by the scan within ≈ 1.1-1.2 s → controlled reboot; may crash first (then fault path) | — |
| E.020306-3 | Upset in core-B code (HIGHRAM0) | not covered by core A's scan: core B's code needs a check of its own (core B hashes itself and reports; cost [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md) § 8) **MUNIX, not fixed**; a core-B crash → restart | — |
| E.020306-4 | Player used in flight | rate ×~300 (F.020306-6): one upset per weeks of flight; same detection | — |
| E.020306-5 | Response-cycle margin gone (hot, low battery, 150 MHz single-cycle) | many wrong reads; scan/crash detect some; prevention only | T.02.066-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020306-1 | No data scan | RAM, code and idle cycles not spent | RAM 0 · code 0 · cycles 0 · battery 0; none needed: D1 rate too low | [D] | — | adopted by C10.03.02 Soft errors in SRAM |
| O.020306-2 | Core B hashes its own code at idle and reports to core A (instead of core A hashing across the bridge) | cycles: ≈ 8-12× fewer than a cross-bridge hash (2-8 ms per full check from core A) | RAM 4 B per chunk on core B · code ≈ 100-200 B in the dispatcher · cycles on core B's idle time · battery ≈ 0; a trusted hash on core B (core B is trusted anyway) | [D] from [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) | — | pending in C10.04.04 The CPU handler watches each core: liveness at ring speed, kill, bounded restarts |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020306-1 | one bit anywhere | soft error (neutron, alpha); no ECC/parity | none in hardware; CRC scan for code, checksums for records | reboot (code reloads); records: older slot | R.020306-1/2 |
| C.020306-2 | reads (code and data) of a whole RAM | timing violation (see [A2.03.02 SRAM response-cycle control](02-response-cycle-control.md) C.020302-1) | crashes, code-scan mismatch | reset | response-cycle rules |

## 8. Protection and security
The absence of ECC matters for security in two ways. (1) Fault injection: a physical attacker who glitches the clock or undervolts can flip reads without
any hardware noticing (C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter) (**hardware**: no software can fix it); the CRC scan is detection only and runs seconds later. (2) There is no rowhammer-style software attack on SRAM
(F.020306-11), so a program cannot flip other programs' bits by access patterns; its only write path is a store, which software isolation governs.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Margin of the single-cycle SRAM (timing-violation rate at 144/150 MHz, worst corner) | T.02.066-W ([A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md)) | no error in 30 min | any error | R.020306-4, C-3 |
| Soft-error rate on this part | none: a device test cannot resolve one upset per decades; the [S] bound stands | — | — | D1 |



## 10. Cross-links
- Up: [A1.02.01 SRAM cell and array](../../physics/02-memory-physics/01-sram-cell-and-array.md) (SRAM cell), [A1.02.04 SRAM soft errors](../../physics/02-memory-physics/04-sram-soft-errors.md) (soft errors), [A1.09.04 Error-detection codes: CRC algebra, Hamming distance, and why a CRC is no integrity check](../../physics/09-mathematics/04-error-detection-codes.md) (error-detection codes), [A2.03.01 The five RAMs and their ports](01-five-rams-and-ports.md) (the five RAMs).
- Down: C10.03.02 Soft errors in SRAM (soft errors: kernel reaction), C10.02.03 SRAM timing violation (missing response cycle) (SRAM timing violation), C2.07.03 Guard, monitor and seals: detecting damage to kernel memory (guard, monitor, seals), C2.07.01 Memory corruption modes (memory corruption modes).
- Sideways: [A2.03.02 SRAM response-cycle control](02-response-cycle-control.md) (response cycle), [A2.03.05 PMU-SRAM: the RAM that survives resets](05-pmu-sram.md) (records in PMU-SRAM), C11.01.06 Fault injection: the alpha-power law, why it changes no security level here, and the accidental versions that matter (fault injection).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M11a, munix@8e4d7b4.
