# A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3

> A1.04.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does one access to an APB register cost, what can APB not express, and what does that force on drivers?
**Answer.** Every APB transfer takes at least two pclk cycles (SETUP, ACCESS); APB3 adds PREADY waits and PSLVERR; only APB4 adds byte
strobes (PSTRB) and PPROT. The AHB2APB bridge stalls the AHB side for the whole transfer, so an access costs **c_APB ≈ 2 pclk (+ ≤ 1 hclk)
= 2·k core cycles for pclk = hclk/k, t ≈ 2/f_pclk**: 56 ns ≈ 8 core-A cycles at 144 MHz with pclk 36 MHz (PV-36). Measured: 4.12 cycles at
48 MHz (÷ 2) and 15.5 at 200 MHz (÷ 8), both ≈ 2 pclk; they are equal in ns (≈ 80 ns) only because pclk was ≈ 25 MHz at both points. Raising
the core clock does not speed register access; only pclk does. The RKNanoD's APB version is undocumented, so sub-word stores to APB
registers are forbidden until measured.
**Status:** two-cycle law [S] + [M]; version [U] (T.02.105-W); constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010402-1 | Every APB transfer takes at least two pclk cycles (SETUP, then ACCESS). | [S] (spec not read first-hand) + [M] F.010402-5 | Arm IHI 0024C *AMBA APB Protocol Specification* v2.0 |
| F.010402-2 | APB3 adds PREADY (slave wait states) and PSLVERR; **only APB4 adds PSTRB (byte strobes) and PPROT**. | [S] | IHI 0024C |
| F.010402-3 | Which APB version the RKNanoD uses is not documented (the CRU states only "compliance to the AMBA APB interface"). | [V absence] / [U] | RKNanoD TRM V1.0 § 3.1 |
| F.010402-4 | The AHB2APB bridge stalls the AHB side for the whole APB transfer; a read cannot complete before its data exists; stores are paced at ≈ 2 pclk each too. | [D] (§ 3.1) + [M] F.010402-5 | REC:T10 row H8 |
| F.010402-5 | Core-A APB register load (TIMER ch1): 4.12 cycles at 48 MHz with APB ÷ 2 (pclk 24 MHz: 2.06 pclk, 86 ns); 15.51 cycles at 200 MHz with APB ÷ 8 (pclk 25 MHz: 1.94 pclk, 78 ns). Core-A APB store (UART1 scratch register) back to back: 3.62 / 15.50 cycles (75 / 78 ns). | [M REC:T10 2026-12-21 row A, 2026-12-22 row H8; 48 / 200 MHz, one unit, room temperature] | REC:T10 |
| F.010402-6 | Core-B APB load (TIMER ch1): 12.41 cycles at core B 48 / core A 48 MHz (259 ns), 12.11 at B 100 / A 200 MHz (121 ns); core-B APB store (UART1 scratch) 8.70 / 7.63 cycles (181 / 76 ns). | [M REC:T10 2026-12-21 rows G3, G4] | REC:T10 |
| F.010402-7 | pclk_logic = hclk ÷ 1, 2, 4, 8 (CRU_CLKSEL1_CON bits 9:8, reset value 1 = ÷ 2). The TRM states no maximum pclk. Stock caps pclk at 75 MHz and runs APB ÷ 4 at 200 MHz (pclk 50 MHz); munix@8e4d7b4 keeps pclk at 25 MHz (÷ 8 at 200 MHz, ÷ 2 at 50 MHz). | [V] / [V absence] / [V stock V1.7.8 code] / [V code] | RKNanoD TRM V1.0 § 3.7.2 CRU_CLKSEL1_CON; stock firmware (analysed); munix@8e4d7b4:soc/rknanod/system/system.c:105, soc/rknanod/coreclk/coreclk.c:19 |
| F.010402-8 | Two APB segments: PD_LOGIC APB 0x4002_0000-0x4018_FFFF (I2S0/1, I2C0-2, SPI0/1, ACODEC, UART0-5, SARADC, TIMER, PWM0/1, MAILBOX, WDT, GPIO0/1, CRU) behind `hclk_apb_brg`; PD_PMU APB 0x5001-0x5003 (GRF, PMU, GPIO2) behind `hclk_pmuapb_brg`. `pclk_lgc_matrix` suggests the PD_LOGIC APB is reachable from two sides (core A's bridge and the PD_HIGH bridge's APB side used by core B). (home: [A2.02.05 APB access cost and byte lanes](../../chip/02-bus-matrix-and-bridges/05-apb-access-cost.md)) | [V] map / [D] second path from gate names | RKNanoD TRM V1.0 fig. 2-1, § 3.7.2 |
| F.010402-9 | PD_PMU APB access cost not measured separately. | [U] | T.02.115-W |
| F.010402-10 | The peripheral bit-band region 0x40000000-0x400FFFFF covers only I2S0 … PWM0; PWM1, mailbox, WDT, UART3-5, GPIO0/1, CRU lie above it. A bit-band write is a read-modify-write of the whole word that stalls later accesses. | [V] | RKNanoD TRM V1.0 fig. 2-1; DDI 0337G § 12.5.2, § 12.10 |
| F.010402-11 | No wait states (PREADY) appeared at the two measured registers (TIMER, UART1 scratch); other blocks may insert them. | [D] from [M] F.010402-5 | REC:T10 rows A, H8 |
| F.010402-12 | GPIO: "Reading from an unused location or unused bits in a particular register always returns zeros. There is no error mechanism in the APB." | [V] fact + [D] reading: that slave drives no PSLVERR; nothing about PSTRB | RKNanoD TRM V1.0 § 19.4.2 |
| F.010402-13 | I2C SCL = PCLK / (8·((CLKDIVL + 1) + (CLKDIVH + 1))): the bus rate is proportional to pclk for fixed dividers. (home: [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md)) | [V] | RKNanoD TRM V1.0 § 22.3 |

## 3. Derivation

### 3.1 The APB cost law
*Statement.* c_APB ≈ 2·k hclk cycles (+ ≤ 1 for aligning the AHB request to the next pclk edge), k = f_hclk / f_pclk; in time
t_APB ≈ 2 / f_pclk.   (3.1)
*Assumptions:* F.010402-1; the bridge stalls AHB for the whole transfer (F.010402-4); no PREADY waits at the block (F.010402-11); core A's
clock = hclk. *Proof.* Two pclk cycles = 2k hclk cycles; the AHB data phase cannot end before the APB ACCESS cycle ends. ∎
*Check* [M]: 48 MHz, k = 2 → 4 predicted, 4.12 measured; 200 MHz, k = 8 → 16 predicted, 15.51 (load) / 15.50 (store) measured. In time
2 pclk = 83 ns at 24 MHz and 80 ns at 25 MHz; measured 86 / 78 ns. The two points agree in ns only because both had pclk ≈ 24-25 MHz: the
law is "2 pclk", not "80 ns".
*Breaks if:* a block inserts PREADY waits (add them per block, in its A2 home), or PD_PMU's pclk is derived differently (T.02.115-W).

| Point | hclk | ÷ k | pclk | cycles per access (3.1) | time | status |
|---|---|---|---|---|---|---|
| T-144 / PV-36 | 144 MHz | 4 | 36 MHz | 8 (+1) | 56 ns | [D] |
| T-144 / PV-36 | 72 MHz | 2 | 36 MHz | 4 (+1) | 56 ns | [D] |
| T-144 / PV-36 | 36 MHz | 1 | 36 MHz | 2 (+1) | 56 ns | [D] |
| T-144 menu {144, 48, 24} | 48 / 24 MHz | 2 / 1 | 24 MHz | 4 / 2 (+1) | 83 ns | [D] |
| measured | 48 MHz | 2 | 24 MHz | 4.12 | 86 ns | [M] |
| measured | 200 MHz (+ response cycle) | 8 | 25 MHz | 15.5 | 78 ns | [M] |
| stock | 200 MHz | 4 | 50 MHz | 8 (+1) | 40 ns | [D] (stock setting) |
| not used | 144 MHz | 2 | 72 MHz | 4 (+1) | 28 ns | [D]; pclk 72 MHz never run [U] |

### 3.2 Consequence: at a fixed pclk, register access is a fixed time
*Statement.* An access costs 2/f_pclk of wall time whatever the core clock; in core cycles it grows with the core clock. *Instances* at
PV-36 (pclk 36 MHz) [D]: a poll loop on an APB status bit costs ≥ 56 ns per iteration at any core point; an ISR touching six APB registers
spends ≈ 0.33 µs on the bus alone (0.5 µs at pclk 25 MHz); a register read-modify-write costs two accesses (≈ 111 ns) and opens a race
window of that length against any other writer. *Breaks if* pclk changes (§ 3.5): then every figure scales with it.

### 3.3 Core B to the APB
Core B's access adds its bridge crossing: 259 ns at 48/48 and 121 ns at B 100 / A 200 [M] ≈ the SYSRAM0 crossing (196 / 73 ns for a whole
load, REC:T10 G1, minus the RAM's own access) + 2 pclk, with ≈ 20 ns unexplained at the second point (pclk edge alignment overlapping the
synchroniser) [D, U]. So every mailbox access by core B costs ≈ 12 core-B cycles, by core A ≈ 2k [D]. At T-144 pairs: not measured [U]
(T.02.101-W covers the crossing part).

### 3.4 Missing byte strobes
*Statement.* If the bus is APB2 or APB3, a byte or half-word store reaches the slave as a full-word write with undefined other bytes, or with
the byte replicated on all lanes (the bridge's choice) [D from F.010402-2]. *Consequence:* a `STRB` to a 32-bit register may write the other
three bytes with copies or garbage. *Breaks if:* the bus is APB4 with PSTRB honoured by each slave (T.02.105-W). GPIO's "no error
mechanism" (F.010402-12) fits APB2 but does not decide strobes. Until measured, word-only access is a hard constraint (R.010402-1).

### 3.5 A pclk change retimes every APB-clocked block
Blocks that divide pclk (I2C SCL, UART baud if on pclk, WDT, TIMER when on pclk) change their timing with the divider: SCL ∝ pclk for fixed
dividers (F.010402-13), so a change 25 → 50 MHz without recomputing runs the DAC bus at 781 kHz instead of 390.6 kHz and a 200 kHz RTC
setting at 400 kHz [D]. A pclk held constant across core points (PV-36, or munix@8e4d7b4's 25 MHz across 200/50 MHz) removes this class
of re-arming entirely; only a divider change that moves pclk triggers it. The switch sequence and its consumers:
C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010402-1 | APB registers: word-sized accesses only; no bit-band alias for a register (it is a read-modify-write of the whole word); each access costs 2 pclk (2·k core cycles, 56 ns at PV-36), so every avoidable access (a read that a RAM shadow can answer, a read-modify-write in a hot path) is a cost counted in pclk periods with the current divider, not in ns or in a fixed cycle count. The accessors: [A2.02.05 APB access cost and byte lanes](../../chip/02-bus-matrix-and-bridges/05-apb-access-cost.md). | § 3.1, § 3.2, § 3.4; F.010402-10 | RAM 4 B per shadowed register · code 0 (word accessors are the same size) · cycles: saves 2·k per avoided access · battery 0 | corrupted neighbour bytes (APB2/3); 2 pclk per extra access; a read-modify-write race window of 4 pclk | SETTLED for word-only (forced by F.010402-2, F.010402-3); WORKING for the rest |
| R.010402-2 | pclk may not exceed a value proven on the device: 50 MHz is run by stock (200 MHz ÷ 4), 72 MHz never ([U]); the TRM gives no limit. Within that, the register cost in core cycles is 2·k: the choice of k (and whether pclk stays fixed across core points) is the clock handler's: C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay, C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores. | § 3.1 table; F.010402-7 | RAM 0 · code 0 · cycles: 2·k per access (8 at 144 MHz ÷ 4, 4 at ÷ 2) · battery [U] (pclk 36 vs 72 MHz; T.02.115-W measures only PD_PMU) | a pclk above the proven range: untested timing on every APB block | WORKING |
| R.010402-3 | Every pclk change re-arms its timing consumers (I2C dividers, UART baud, WDT period, TIMER reloads, MSHC) before they run again; no I2C transaction straddles it. | § 3.5; F.010402-13 | RAM 0 · code ≈ 100-200 B [D] · cycles ≈ 0.5-0.7 µs per pclk change (WDT 2-3, PWM 2, I2C 1 APB access each) [D]; 0 when pclk stays fixed · battery 0 | SCL or baud off by the divider ratio | SETTLED (forced by F.010402-7, F.010402-13) |
| R.010402-4 | Polls on APB status are bounded in µs from the 24 MHz timer, not in iterations (an iteration is 2 pclk plus a loop overhead that scales with the core clock). | § 3.2 | RAM 0 · code ≈ 10 B per poll [D] · cycles: one timer read (2 pclk) per iteration · battery 0 | timeouts that shrink or grow with the clock | SETTLED (forced by F.010402-5) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010402-1 | A compiler emits `STRB`/`STRH` to a `volatile uint32_t` register field | forbid by accessor design (32-bit volatile accessors only) | T.02.105-W |
| E.010402-2 | APB access while `hclk_apb_brg` / `hclk_pmuapb_brg` is gated | hang ([A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](01-ahb-lite.md) § 3.1); never gated at run time | — |
| E.010402-3 | Two writers read-modify-write the same GPIO DR/DDR register (two cores, or ISR vs thread) | one owner per register; GRF/CRU use their write-mask scheme (only masked bits change) | — |
| E.010402-4 | Core B touches the mailbox with PD_HIGH clocks stopped | stall ([A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](01-ahb-lite.md) E.010401-6) | — |
| E.010402-5 | PD_PMU APB slower than PD_LOGIC APB | size ISR bounds on the measured value | T.02.115-W |
| E.010402-6 | A read of an unused GPIO register location | returns zero, no fault (F.010402-12): a wrong offset is silent | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010402-1 | A smaller APB divider at a high core clock (e.g. 200 MHz ÷ 4 as stock, 144 MHz ÷ 2) | half the cycles per access: 8 instead of 16 at 200 MHz (−40 ns), 4 instead of 8 at 144 MHz (−28 ns) [D] | RAM 0 · code 0 · cycles: the gain · battery [U]; pclk then changes at every core switch unless the divider follows (re-arming per R.010402-3, ≈ 0.5-0.7 µs per switch) | C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay | WORKING |
| O.010402-2 | pclk held fixed across the core points (PV-36: 144/÷4, 72/÷2, 36/÷1) | no re-arming of WDT, PWM, I2C at a core switch; the switch no longer waits for an open I2C transfer (up to ≈ 75 µs) [D] | RAM 0 · code: removes the re-arm path · cycles: 8 per access at 144 MHz instead of 4 · battery ≈ 0 | C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay | WORKING |
| O.010402-3 | Shadow write-only or slow registers in RAM | 2 pclk per avoided read (56 ns at PV-36); removes read-modify-write races | RAM 4 B per register · code ≈ 0 · cycles: the gain · battery 0 | [A2.02.05 APB access cost and byte lanes](../../chip/02-bus-matrix-and-bridges/05-apb-access-cost.md), C8.01.01 Panel shadows: the shadow is the only truth (panel) | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010402-1 | neighbour bytes of a register | sub-word store on APB2/3 | none | rewrite the register from its shadow | R.010402-1 |
| C.010402-2 | another owner's bits | read-modify-write race between two writers | none | scrub (C10.05.03 Configuration scrubbing) | one owner; write masks (GRF, CRU) |
| C.010402-3 | a peripheral's timing (I2C rate, baud, WDT period) | pclk changed without re-arming its consumers | wrong bus rate, early or late watchdog | re-arm | R.010402-3 |

## 8. Protection and security

No PPROT is known to be checked (F.010402-2/3): APB slaves accept user-mode accesses ([M REC:T34]: no SoC block refuses unprivileged reads; documented: no per-block check [V absence: RKNanoD TRM V1.0, no privilege or access check in any block chapter]; unprivileged
access faults only in the PPB [V ARMv7-M ARM DDI 0403E.e B3.1.1; Cortex-M3 TRM r2p0 DDI 0337H § 3.2.3]; **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Any code that can form an APB address reaches CRU, GRF, PMU, GPIO2 (power hold, mute, DAC power): the containment is address
confinement (C11.00.04 The weakest-path rule and its consequences), not the bus. Residual: kernel bugs. Cost at run time: none. Persistence: none
on the bus; what such a write changes (a gated clock, a power pin) lasts until reset.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does the APB honour byte strobes? | T.02.105-W: write 0x12345678 to a stopped PWM0 period register, `STRB 0xAB` to byte 1, read back | 0x1234AB78 (strobes) | 0xABABABAB or other bytes changed | whether word-only stays a hard constraint |
| Is the PD_PMU APB as fast as PD_LOGIC? | T.02.115-W: 10,000 loads GPIO2_EXT_PORT vs GPIO0_EXT_PORT at 48 MHz | within 20 % | GPIO2 much slower (check PMU_SOFT_CON low-frequency select) | ISR bounds for GPIO2 keys and power pins |
| Core-A APB cost at PV-36 (144/÷4, 72/÷2, 36/÷1) | T.02.101-W (same image, row A) | 8 / 4 / 2 (+1) cycles | off by more than 1 hclk: a bridge term | § 3.1 at T-144 |

## 10. Cross-links

- **Up:** [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](01-ahb-lite.md) — the AHB side of the bridge: one outstanding transfer, no timeout, so the bridge stalls the core
  for the whole APB transfer.
- **Down:** [A2.02.05 APB access cost and byte lanes](../../chip/02-bus-matrix-and-bridges/05-apb-access-cost.md) — the measured instance and the register-access rules of this chip; [A2.15.02 I2C timing: SCL generation and specification compliance](../../chip/15-i2c/02-timing-compliance.md) — SCL derived from pclk and the
  I2C dividers; [A2.06.01 GRF: register map and write masks](../../chip/06-grf/01-registers.md) — the GRF write-mask scheme that makes masked writes race-free; [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../../chip/07-gpio/02-rmw-and-ownership.md) — one owner per GPIO register;
  C3.01.05 The interrupt epilogue: barrier, read-back, idempotent handlers, erratum 838469 — interrupt bounds that count APB accesses in pclk periods; C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay — the switch sequence, pclk kept fixed or re-armed.
- **Sideways:** [A1.04.04 Open drain and I2C: rise time, pull-up sizing, stretching, bus clear](04-open-drain-and-i2c.md) — the I2C bus whose rate follows pclk.

## 11. Sources

- Arm IHI 0024C, *AMBA APB Protocol Specification* v2.0 (not held: [S]).
- Arm DDI 0337G § 12.5.2, § 12.10.
- RKNanoD TRM V1.0 § 3.1, fig. 2-1, § 3.7.2 (CRU_CLKSEL1_CON, gate names), § 19.4.2, § 22.3.
- Device records REC:T10 2026-12-21 (rows A, G1, G3, G4) and 2026-12-22 (row H8); REC:T34 2026-12-31 (munix docs/t34.md); ARMv7-M ARM (DDI 0403E.e) B3.1.1; Cortex-M3 TRM r2p0 (DDI 0337H) § 3.2.3.
- munix@8e4d7b4: soc/rknanod/system/system.c:105, soc/rknanod/coreclk/coreclk.c:19 (pclk 25 MHz at both points).
