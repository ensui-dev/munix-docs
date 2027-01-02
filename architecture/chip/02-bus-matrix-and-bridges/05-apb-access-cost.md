# A2.02.05 APB access cost and byte lanes

> A2.02.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does one access to an APB register cost, and what can an APB bridge do with a byte or halfword store? **Answer:**
an APB transfer takes at least two pclk cycles (SETUP + ACCESS), and pclk = hclk / n, so a register access costs **c_APB ≈ 2·n hclk
cycles (+ ≤ 1), t_APB ≈ 2 / f_pclk**: 4.12 cycles at 48 MHz / APB 2 (pclk 24, 86 ns = 2.06 pclk), 15.5 at 200 MHz / APB 8 (pclk 25,
78 ns = 1.94 pclk). The two measured points are equal in ns **only because pclk ≈ 24-25 MHz at both**; at T-144 with pclk fixed at
36 MHz (PV-36) an access is ≈ 56 ns = 8 core cycles at 144 MHz (+ ≤ 1), 4 at 72, 2 at 36. Raising the core clock never makes register
access faster; only pclk does. Stores pace at the same rate (the write buffer hides one). The
two measured registers add no PREADY wait states; others may. Core B pays its bridge crossing on top: ≈ 12 cycles per APB load at
100 MHz (121 ns) back to back, 11-21 inside a loop, up to 8 more while core A uses the same block (REC:T45). Whether the APB has byte strobes (APB4) is unknown: without them an `STRB`/`STRH` writes all 32 bits, so registers
are accessed as aligned words only. Status: cost model **SETTLED** [M REC:T10 rows A, H8, G3, G4 (table in A2.02.04) + V APB protocol]; APB version **[U]**
(T.02.105-W); PD_PMU APB cost **[U]** (T.02.115-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020205-1 | Every APB transfer takes at least two PCLK cycles (SETUP, then ACCESS); APB3 adds PREADY waits and PSLVERR; **only APB4 adds PSTRB (byte strobes) and PPROT** | [V] | Arm IHI 0024C, AMBA APB v2.0 |
| F.020205-2 | Which APB version the RKNanoD uses is not documented | [U] | — |
| F.020205-3 | The AHB2APB bridge stalls the AHB side for the whole APB transfer (a read cannot complete before the data exists; a write could be posted, measured otherwise in F.020205-5) | [D] | — |
| F.020205-4 | Core A APB register load (TIMER): 4.12 cycles at 48 MHz / APB 2 (pclk 24 MHz) = 86 ns; 15.5 at 200 MHz / APB 8 (pclk 25 MHz) = 78 ns | [M] | REC:T10 |
| F.020205-5 | Core A APB store (UART1 SCR), back to back: 3.62 cycles (75 ns) at 48 MHz; 15.5 (78 ns) at 200 MHz | [M] | REC:T10 |
| F.020205-6 | T10's 200 MHz setting is APB / 8 ("the M4D / M4N setting: SRAM response cycles on, APB / 8"); munix@8e4d7b4's default clock set-up uses the same (`apb_log2 = 3`) | [V] | munix@8e4d7b4:docs/t10.md · munix@8e4d7b4:soc/rknanod/system/system.c:104-105 |
| F.020205-7 | `pclk_logic` = hclk / 1, 2, 4, 8 (CRU_CLKSEL1 bits 9:8); the stock boot level at 200 MHz is /4 (50 MHz); the stock code caps pclk at 75 MHz; the TRM gives no maximum for pclk_logic | [V] | TRM-RKNanoD-1.0 ch3.7 · stock-V1.7.8 |
| F.020205-8 | Core B APB load (TIMER) 12.41 cycles at 48/48 (259 ns), 12.11 at B 100 / A 200 (121 ns); store (UART1 SCR) 8.70 (181 ns), 7.63 (76 ns) ; inside a short loop a timer load costs core B 11 to 21 cycles depending on the clock setting, up to 8 more while core A reads the timer too (A2.02.04 F.020204-10) | [M] [M REC:T45] | REC:T10 · REC:T45 |
| F.020205-9 | PD_PMU APB (GRF, PMU, GPIO2, behind `pmuapb_brg`) has not been timed separately | [U] | — |
| F.020205-10 | AHB peripherals (0x6xxx_xxxx) see HSIZE; the DesignWare blocks there document 32-bit register access | [S] | DesignWare IP documentation |
| F.020205-11 | CRU and GRF (and some PMU) registers take bits 31:16 as per-bit write enables for bits 15:0: a store changes only enabled bits (register home [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md)) | [V] | TRM-RKNanoD-1.0 ch3.7, ch4 |



## 3. Derivation
**D1. The cost model.** PCLK = hclk / n and an APB transfer needs 2 pclk (F.020205-1), so seen from the core

  **c_APB ≈ 2·n hclk cycles (+ ≤ 1 for the bridge's synchronous edge alignment)** (4.1)

Check: 48 MHz, n = 2 → 4 predicted, 4.12 measured; 200 MHz, n = 8 → 16 predicted, 15.5 measured. In time: 2 pclk = 83 ns at 24 MHz,
80 ns at 25 MHz; measured 86 / 78 ns [M]. No extra "bridge" term is needed: one constant fits both points. Stores pace at the same 2 pclk (H8 3.62 / 15.5): the write buffer hides one store and the next
waits for the bridge ([A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md)). So **no PREADY wait states in these two registers** (TIMER, UART1); other blocks may ([U] per block).
What would break it: a block with PREADY waits (cost rises per block), or a bridge that posts writes (stores cheaper than loads).

| hclk, APB divider | pclk | cycles per register access (4.1) | time (2 pclk) | allowed? |
|---|---|---|---|---|
| 200 MHz, /8 | 25 MHz | 16 | 80 ns | yes (T10 setting, munix@8e4d7b4) |
| 200 MHz, /4 | 50 MHz | 8 | 40 ns | yes (stock boot level) [V stock V1.7.8] |
| 200 MHz, /2 | 100 MHz | 4 | 20 ns | above the stock cap of 75 MHz: no |
| 144 MHz, /4 (T-144, PV-36) | 36 MHz | 8 | 56 ns | yes: the design point [D] |
| 72 MHz, /2 (T-144, PV-36) | 36 MHz | 4 | 56 ns | yes [D] |
| 36 MHz, /1 (T-144, PV-36) | 36 MHz | 2 | 56 ns | yes [D] |
| 144 MHz, /2 | 72 MHz | 4 | 28 ns | under the stock cap, no documented maximum [D] |
| 48 MHz, /2 (reset divider) | 24 MHz | 4 | 83 ns | yes (T10 setting) |
| 24 MHz, /1 / /8 (PLL off) | 24 / 3 MHz | 2 / 16 | 83 / 667 ns | yes |

Consequences carried into every driver: keep shadow copies of write-only or slow registers in RAM; a poll loop on an APB
status costs 2 pclk per iteration whatever the core clock (80 ns at pclk 25, 56 ns at pclk 36); an ISR that touches 6 APB registers
spends 12 pclk on the bus alone (0.48 µs at pclk 25, 0.33 µs at pclk 36) [D].

**D2. Core B to the APB.** 259 ns at 48/48, 121 ns at 100/200 ≈ the SYSRAM0 crossing (196 / 73 ns, minus the RAM's own access)
+ 2 pclk, with ~20 ns unexplained at the second point (pclk edge alignment overlapping the synchroniser) [D, U]. Every mailbox access by core
B costs ≈ 12 core-B cycles (11-21 inside a loop, + up to 8 under core-A contention, F.020205-8); by core A ≈ 2n.

**D3. A resolved inconsistency.** One earlier reading said T10's 200 MHz runs used APB = hclk / 4 and explained 78 ns as 2 × 20 ns of
APB phases (pclk 50 MHz) + ~38 ns of "bridge/synchroniser". The T10 procedure (munix@8e4d7b4:docs/t10.md) and the munix clock set-up
record **APB / 8** (pclk 25 MHz), and (4.1) then predicts 16 cycles = 80 ns with one constant at both clock points. The 38 ns term has no
source and is deleted; the law is c_APB ≈ 2 pclk (+ ≤ 1 hclk). Consequence: halving n halves the whole access, not only its APB phases
(8 cycles at APB / 4 at 200 MHz). T.02.105-W's image also times one APB load at APB / 4 (expected 8 cycles), an optional confirmation.

**D4. Byte lanes on the APB.** AHB carries byte and halfword writes with HSIZE and the active lanes. APB before APB4 has no byte
strobes, so a bridge to such an APB can only present a full 32-bit PWDATA: if the RKNanoD's APB is APB2/3, an `STRB` or `STRH` to a 32-bit APB
register writes all 32 bits, the inactive lanes carrying whatever the bridge drives (often the byte replicated) [D, U]. Rockchip's own drivers
access registers as words; the CRU/GRF write masks exist precisely because sub-word writes are not available [D from the TRM ch3.7, ch4
design]. Hence the word-only rule (R.020205-1); T.02.105-W tells which behaviour this chip has.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020205-1 | APB registers (0x4000_0000-0x5FFF_FFFF) and AHB peripheral registers are accessed as aligned 32-bit words only; shared bits in CRU/GRF use the write masks | D4; F.020205-11 | RAM 0 · code 0 (word accesses are the compiler's default for `volatile uint32_t`) · 0 cycles; a read-modify-write where bytes would do costs one extra APB access (2 pclk) · battery 0 | other bytes of the register overwritten (C.020205-1) | WORKING (hard requirement if T.02.105-W shows no strobes) | C1.01.01 driver contract template (register access helpers); B5.00.03 register-ownership table (write masks) |
| R.020205-2 | As few APB accesses as possible in hot paths: shadows for write-only/rarely changing registers, no read-modify-write of APB registers in hot paths, the smallest allowed APB divider | D1 | RAM 4 B per shadowed register · code ≈ 0 · saves 2 pclk per avoided access (4-16 cycles by divider) · battery 0 | 2 pclk per avoidable access (16 cycles at 200/÷8, 8 at T-144); ≈ 12 pclk per 6-register ISR | WORKING | C1.01.01 driver contract template; B5.00.03 register-ownership table (one owner per register) |
| R.020205-3 | An APB access costs ≈ 2 pclk (+ ≤ 1 hclk): kernel budgets state APB accesses in pclk periods and convert them with the current APB divider (c = 2k hclk cycles for APB = hclk/k), never as one fixed cycle count or one fixed time ("≈ 80 ns" holds only at pclk ≈ 25 MHz) | D1 | 0 · 0 · 0 · 0 (a budgeting rule) | budgets wrong after every clock or divider change | SETTLED (forced by D1) | C12.03.02 WCET cost model; C4.01.07 switch costs and dwell |
| R.020205-4 | Every change of the APB divider re-programs pclk-timed blocks (WDT period, TIMER if on pclk, I2C/UART dividers) through the clock-change notification | F.020205-7 | RAM 0 · code: the notification hooks (owned by C3.03.05) · a few APB writes per divider change · battery 0; 0 with PV-36 (pclk fixed at 36 MHz at every T-144 point) | watchdog fires early; bus timing wrong (C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen) | WORKING | C3.03.05 clock-change notification; C4.01.01 clock handler (PV-36 keeps pclk fixed) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020205-1 | Byte write to a 32-bit APB register | may write the whole register (C.020205-1) → word-only | T.02.105-W |
| E.020205-2 | APB divider raised above the stock cap (pclk > 75 MHz) | not allowed: the blocks' maximum pclk is undocumented | — |
| E.020205-3 | Poll loop on an APB status bit | 2 pclk per iteration at any core clock (80 ns at pclk 25, 56 ns at pclk 36); bound the loop by TIMER time, not iterations | — |
| E.020205-4 | A block with PREADY wait states (undocumented per block) | its cost exceeds (4.1); per-block figures in its A2 document | — |
| E.A20205-1 | An access to an APB block whose pclk is gated | the store is lost silently and the read returns the old value; no stall, no fault [M REC:T22 2027-01-01, one run, I2C0 CLKDIV]; a set-up is proven by reading back a changed value, never by the absence of a fault (home [A2.02.07 Gated or unpowered target: silent loss or a possible stall](07-hang-on-gated-target.md)) | T.02.321-W (repeat) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020205-1 | APB divider as small as allowed: /4 at 200 MHz (50 MHz) or /2 at 144 MHz (72 MHz, under the 75 MHz cap); the design fixes pclk at 36 MHz at every T-144 point (PV-36) | each access 16 → 8 → 4 cycles; a driver with 20 accesses per interrupt saves 160 cycles at 200 MHz (÷8 → ÷4; ÷2 there would exceed the 75 MHz cap) | maximum pclk per block undocumented beyond the stock cap; WDT/TIMER timeouts scale and must be re-programmed (R.020205-4) | [D] from [M] A, H8 | — | adopted by C4.01.01 clock handler as PV-36 (pclk 36 MHz fixed across T-144: 8 cycles per access at 144 MHz instead of 16 at 200/÷8, no pclk re-programming on switches); price: 0 RAM · 0 code · −50 % APB cycles vs 200/÷8 (−30 % time: 56 against 80 ns) · battery: pclk domain at 36 instead of 25 MHz [U] |
| O.020205-2 | Shadow registers for write-only/rarely changing registers (I2S control, PWM, GPIO direction); never read back in hot paths; no RMW on APB | one APB read saved = 4-16 cycles; RMW → plain write saves one access | the shadow must be the single source of truth (one owner per register) | [D] | one owner per register | adopted by B5.00.03 register-ownership table (one owner per register makes the shadow the truth); price: 4 B per register · 2 pclk per avoided read · battery 0 |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020205-1 | the other bytes of a 32-bit APB register | byte or halfword store if the APB lacks strobes: undefined/replicated data | wrong peripheral behaviour | rewrite the register from the shadow | word-only accesses (R.020205-1); T.02.105-W |

## 8. Protection and security
Nothing on the APB checks the issuing core or its privilege (no HPROT decoding known, T.02.108-W in [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md)). APB cost is a weak timing
signal: a core's own APB latency does not depend on the other core's activity except through the bridge and the APB's one-at-a-time transfers
(a core-B APB burst delays core A's APB access by ≤ one transfer ≈ 2 pclk). No security-relevant residue beyond [A2.02.02 Masters and slaves: who can reach what](02-masters-and-slaves.md).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Write 0x12345678 to a writable 32-bit APB register without side effect (a stopped PWM0 channel's period), then `STRB 0xAB` to its byte 1, read back; same image times one APB load at APB / 4 (D3) | T.02.105-W (also T.01.401-D) | 0x1234AB78 if strobes exist; 0xABABABAB (or other bytes changed) if not; 8 cycles at APB / 4 | either answer is a fact for R.020205-1 ("not" = hard requirement); ≈ 10 cycles at APB / 4 → an extra fixed bridge term after all | R.020205-1, D3 |
| Time 10,000 loads of GPIO2_EXT_PORT (PD_PMU APB) against GPIO0_EXT_PORT (PD_LOGIC APB) at 48 MHz | T.02.115-W | within 20 % of each other | GPIO2 much slower → the PD_PMU bus runs on a slower or divided clock (check `PMU_SOFT_CON` low-frequency select) | F.020205-9 |



## 10. Cross-links
- Up: [A1.04.02 APB: two pclk per access, PREADY, and the missing byte strobes of APB2/3](../../physics/04-buses-and-signals/02-apb.md) (APB protocol), [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](01-topology.md) (topology), [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) (pclk divider).
- Down: C1.01.02 Clock manager: the CRU and the system PLL (clock manager: divider choice), C1.01.09 Watchdog (watchdog re-arm), C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen (clock-change notification), C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device (WCET cost model).
- Sideways: [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](04-crossing-cost.md) (core B's crossing), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](06-write-buffer.md) (stores and the write buffer), [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](09-bit-band.md) (bit-band RMW of APB registers), [A2.01.13 The ARMv7-M memory model as it applies to these cores](../01-cortex-m3-cores/13-armv7m-memory-model.md) (F.020113-22 points here), [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md) (watchdog clocking).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T10, munix@8e4d7b4, TRM-RKNanoD-1.0, stock-V1.7.8, REC:T22 2027-01-01, REC:T45.
