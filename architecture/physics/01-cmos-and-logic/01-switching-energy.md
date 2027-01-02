# A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle

> A1.01.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** Where does the energy of a CMOS chip go when it switches, how large is one core cycle on the RKNanoD, and what
does that force on software?
**Answer.** Every full 0→1→0 cycle of a node costs C·VDD², whatever the speed; averaged, P_dyn = α·C·VDD²·f, so **energy per
operation does not depend on the clock** (as long as the cycle count does not change with it). Short-circuit (5-15 %) and glitch
(10-40 % of datapath switching) terms ride on top; a floating or mid-rail input turns the short-circuit term into a DC current.
With the SRAM macros on SMIC 55 nm (logic node assumed the same) and the core supply fixed near 1.2 V by a board regulator, one busy
core cycle costs an estimated **35-60 pJ** including memory, one idle (WFI) cycle **3-12 pJ**. Fixed overhead per cycle dominates,
so **fewer cycles = less energy** to within ~15 % per instruction mix, and memory placement is the second knob. A toggling pin
pays the same law at V_IO² (7.6× the core's at 3.3 V): one free-running 3.3 V clock pin costs as much as a busy core.
**Status:** the law SETTLED (forced by F.010101-1..-4, textbook); the chip's per-cycle figures WORKING ([D], no current measured
on the AP30; tests T.01.101-B, T.01.102-B).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010101-1 | A CMOS node is a capacitance C (gate inputs it drives + its own drain junctions + wire) between a PMOS pull-up to VDD and an NMOS pull-down to ground. | [S] | Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 5; Weste & Harris, *CMOS VLSI Design* 4th ed. ch. 5 |
| F.010101-2 | Activity factor α = average number of 0→1 transitions per node per clock cycle; clock nets α = 1, datapath nodes typically 0.05-0.3. | [S] | Weste & Harris 4th ed. ch. 5 |
| F.010101-3 | Short-circuit energy (Veendrick): E_sc ∝ (VDD − 2V_T)³ · τ_in, linear in the input transition time; with well-sized logic (input and output edges similar) 5-15 % of dynamic energy. | [S] | H. Veendrick, IEEE JSSC 19(4), 1984; Rabaey 2nd ed. ch. 5 |
| F.010101-4 | Glitch energy: combinational logic with unequal path delays makes spurious transitions before settling; in multipliers and adders this adds 10-40 % to the datapath's switching. | [S] | Rabaey 2nd ed. ch. 5, ch. 11 |
| F.010101-5 | Process: the SRAM macros are named "SPRA8192X32_n: SMIC55 single port SRAM instance" (8192 deep, 32 bit wide). The TRM names no process for the logic; this document assumes the logic is on the same 55 nm node (§ 3.4). | [V fact] + [D reading] | RKNanoD TRM V1.0 § 12.2 |
| F.010101-6 | Core supply (internal digital logic) 1.2 V typ, 1.08-1.32 V recommended range, abs max 1.32 V: the recommended maximum equals the absolute maximum (no headroom). The voltage is set by a board regulator; 1.08 / 1.2 / 1.32 V are the range's min/typ/max, not settings. The electrical tables are preliminary ("update with real test after chip arrived"; home of the document status: A0.00.01 readme hardware facts). | [V prelim] | RKNanoD DS V1.8 t3-1, t3-2 note ① |
| F.010101-7 | IO supplies 3.3 V (2.97-3.6 V) or 1.8 V (1.62-1.98 V) per IO domain (VCC_0, VCC_1, VCC_2, VCC_PMU). | [V prelim] | RKNanoD DS V1.8 t3-2, pin table |
| F.010101-8 | No regulator interface exists in the CRU, GRF or PMU chapters: the SoC cannot command its core voltage (law applied in A1.01.03). | [V absence] | RKNanoD TRM V1.0 ch. 3-5 |
| F.010101-9 | No current figure per MHz exists for the RKNanoD. | [V absence] | RKNanoD DS V0.1, DS V1.8, TRM V1.0 |
| F.010101-10 | Arm Cortex-M3 dynamic power, core only, no memories: 31-41 µW/MHz on a 90 nm LP library at 1.2 V; 11-15 µW/MHz on a 40 nm LP library at 1.1 V (minimum to feature-rich configuration; two table versions disagree by ~10 %). | [S] | Arm Cortex-M3 processor data sheet, as quoted in search extracts of Arm's documentation service |
| F.010101-11 | Switched capacitance scales roughly with feature size (gate and wire capacitance per gate ∝ L); energy with VDD² (first-order Dennard scaling). | [S] | R. Dennard et al., IEEE JSSC 9(5), 1974; Rabaey 2nd ed. ch. 3 |
| F.010101-12 | A 32-bit multiply costs ~3 pJ, a 32-bit add ~0.1 pJ at 45 nm, 0.9 V. | [S] | M. Horowitz, "Computing's energy problem", ISSCC 2014 |
| F.010101-13 | The Cortex-M3 exports SLEEPING and GATEHCLK so the integrator can stop HCLK in sleep while FCLK keeps sampling interrupts. Whether Rockchip used them is drawn nowhere. | [V fact] + [U wiring] | DDI 0337G § 7.2.1, fig. 7-1; test T.01.101-B |
| F.010101-14 | A status bit for "core is sleeping" exists per core (GRF_SOC_STATUS syscore_sleeping / calcore_sleeping). | [V] | RKNanoD TRM V1.0 § 4.2 (GRF_SOC_STATUS) |
| F.010101-15 | Instruction mix on a Cortex-M3: ~0.6-0.8 instruction fetches (32-bit words) and 0.25-0.4 data accesses per instruction; CPI ≈ 1.1-1.5 from single-cycle SRAM [D, § 3.5]. Measured: own-RAM load 1.24 cycles at 48 MHz, 2.26 at 200 MHz with the response cycle; the other core's RAM 6-15 cycles depending on the clock pair (core A → HIGHRAM 7.76-9.37 at 48 MHz, 11.76-14.51 at 200 MHz; core B → SYSRAM0 8.65-9.41 at 48 MHz, 5.76-7.26 at 100 MHz) (home of the row table: A2.02.04 crossing cost). | [D] + [M REC:T10 2026-12-21/22, core clocks as stated, one unit, room temperature] | REC:T10 rows F1-F4, G1/G2, own-RAM rows |
| F.010101-16 | Energy per 32-bit SRAM access 10-30 pJ (own bank), bus or bridge logic 2-5 pJ per access (home: A1.02.01 SRAM cell and array; A4.01.01 energy per operation); used in § 3.5. | [D] | § 3.5; A1.02.01 |
| F.010101-17 | SD bus line load: specified up to 40 pF total with one card; card input ≤ 10 pF. Typical board line 5-20 pF (pad + package + trace + the other chip's input). | [S SD301] | SD Physical Layer Simplified Specification 3.01, as quoted in vendor microSD data sheets |
| F.010101-18 | CS43198 VL supply operating range 1.66-1.94 V; the VL-domain pin range −0.3 V … VL + 0.3 V is a *recommended operating* limit ("functional operation is guaranteed within these limits"); the absolute-maximum table gives only ±10 mA input current per pin and supplies ≤ 2.33 V. The level at which the SoC side drives I2S/MCLK is [U] (translator question; home: A3.00.08 voltage domains, chip facts A3.01.02 interfaces). | [V] + [U SoC-side level] | CS43198 DS1156F2 t3-2 p. 12, t3-3 p. 13 |
| F.010101-19 | A command-mode panel refreshes from its own GRAM: a static picture costs the SoC bus nothing (home: A3.07.06). | [V prelim] | JD9853 Preliminary V1.01 (GRAM) |
| F.010101-20 | Pin-power instances, carried here so they are not lost (home of the pin table: A1.04.10 dynamic io power, which reconciles them with a second estimate): SD clock idle but running (CLKENA low-power bit 16 = 0), 3.3 V, ~48 MHz, 10-40 pF → 5.2-21 mW per host; SD clock stopped → ~0; I2S1 MCLK 44.1 kHz family 11.29 MHz, 10-20 pF → 0.37-0.73 mW at 1.8 V or 1.23-2.46 mW at 3.3 V; MCLK at 176.4 kHz 22.58 MHz → 0.73-1.46 mW (1.8 V) / 2.46-4.92 mW (3.3 V); SCLK 64 fs at 44.1 / 192 kHz (2.82 / 12.3 MHz) → 0.09-0.18 / 0.40-0.80 mW at 1.8 V (×3.36 at 3.3 V); panel 8080 bus full frame at 60 fps (data α ≈ 0.25 rises per line per byte, WR 1 rise per byte, 142,080 B × 60, 1.8-3.3 V [U which], 10-20 pF) → 0.85-5.6 mW; panel bus with a static picture → 0. Which level the audio lines swing is [U] (F.010101-18). | [D] | § 3.7; V_IO per F.010101-7, C per F.010101-17 |

## 3. Derivation

### 3.1 Energy of one node cycle is C·VDD², independent of speed
*Statement.* Each full 0→1→0 cycle of a node costs C·VDD² from the supply, whatever the edge rate.
*Assumptions.* Rail-to-rail swing [S]; the node charges only from VDD and discharges only to ground [S]; no charge recycling
(true of static CMOS) [S].
*Proof.* Charging C from 0 to VDD draws Q = C·VDD from the supply, so the supply delivers E = Q·VDD = C·VDD². Half (½C·VDD²)
ends up stored on C, half is dissipated in the PMOS channel. On the falling edge the stored half is dissipated in the NMOS;
nothing returns to the supply. The resistances of the channels cancel out of the result (they set the time, not the energy). ∎
*Breaks if* the swing is partial (low-swing buses, sense-amplifier bit lines: then E = C·V_swing·VDD), or if adiabatic or charge-
recycling logic were used (not in a 55 nm standard-cell SoC).

### 3.2 Dynamic power, and why energy per operation does not depend on f
*Statement.* P_dyn = α·C_total·VDD²·f (1); the energy per operation is α·C·VDD² times its cycle count, and f only sets how many
operations happen per second.
*Assumptions.* F.010101-2 (α per cycle is a property of the work, not of f); VDD constant (F.010101-8; law in A1.01.03).
*Proof.* Sum 3.1 over nodes: per clock cycle α·C_total nodes-worth of capacitance make a full cycle; multiply by f cycles/s. An
operation that takes N cycles costs N·α·C·VDD² at any f. ∎
*Breaks if* VDD can scale with f (DVFS; absent here, A1.01.03), or if extra cycles appear with f: the SRAM response cycle, needed
above the TRM's "about 150 MHz" (A1.01.06 timing limits of synchronous logic), adds one cycle per non-sequential read, so N itself
grows with f. Figures in this document are therefore per cycle, with the clock named; they are never converted between clocks by
ratio across the response-cycle boundary.

### 3.3 Short-circuit current: an edge event that becomes a DC current on a board
*Statement.* While an input slews through V_Tn < V_in < VDD − |V_Tp| both transistors conduct; E_sc grows linearly with τ_in
(F.010101-3). Two board situations make it large: (a) an input pin left floating or held near mid-rail: the input buffer conducts
**continuously** (a DC short-circuit current, not an edge event); (b) slow edges into digital inputs (RC-filtered lines, analog-
ish signals).
*Assumptions.* CMOS input buffer without hysteresis dominating the case; the pads have Schmitt options (RKNanoD DS V1.8 t3-3
threshold 1.21-1.64 V), which widen but do not remove the conducting window [D].
*Sketch.* With V_in held in the window the buffer is a resistive divider VDD → ground through two partly-on channels; the current
flows for as long as the level stays. ∎ Both are pin-configuration problems the kernel controls (law of pads: A1.04.08 io pads; the
generated pin table: C4.02.06 pin table).
*Breaks if* the input buffer of an unused pin is disabled by the pad (no such enable is documented for the RKNanoD pads [V absence,
DS V1.8 t3-3]).

### 3.4 Energy per core cycle, from two independent scalings
*Statement.* e_core ≈ **18-25 pJ per active core cycle** at 1.2 V (core logic only).
*Assumptions.* F.010101-10 (Arm figures) [S]; F.010101-11 (C ∝ L, E ∝ VDD²) [S]; logic on the 55 nm node of the SRAM macros [D,
F.010101-5]; VDD 1.2 V typ [V prelim, F.010101-6].
*Derivation.*
  from 90 nm @ 1.2 V: 31-41 µW/MHz × 55/90 = **19-25 pJ/cycle**;
  from 40 nm @ 1.1 V: 11-15 µW/MHz × 55/40 × (1.2/1.1)² = **18-25 pJ/cycle**.
The two agree [D]. (1 µW/MHz = 1 pJ per cycle.)
*Breaks if* Rockchip's configuration or library differs strongly from Arm's reference points (e.g. a high-leakage or high-speed
library, or a logic node other than 55 nm), or the 10 % discrepancy between Arm's two table versions hides a larger spread [U: no
RKNanoD figure exists, F.010101-9]; or the board regulator sits away from 1.2 V (anywhere in 1.08-1.32 V moves the figure by
(V/1.2)² = 0.81-1.21). Confirmed by T.01.102-B (slope of current against clock).

### 3.5 Energy per busy and idle cycle, with memory
*Statement.*
  e_active ≈ 18-25 (core) + ~0.8 × (10-30 + 2-5) (memory and bus) + clock-tree share ≈ **35-60 pJ per busy cycle**   (4)
*Assumptions.* F.010101-15 (≈ 0.8 memory accesses per cycle, CPI 1.1-1.5, single-cycle own RAM) [D/M]; F.010101-16 (10-30 pJ per
SRAM access, 2-5 pJ bus) [D]; a clock-tree share of a few pJ [D]; no response cycle (at 200 MHz with the response cycle the *cycle*
energy stays in range but the cycles per operation rise, § 3.2).
*Table of states* [D], at the T-144 operating points (core ∈ {144, 72, 36} MHz) and, for comparison, at 200 MHz with the response
cycle (the documented way back):

| Core state | Energy per core-clock cycle | Power at 36 / 72 / 144 MHz | Power at 200 MHz (+ response cycle) | Mark |
|---|---|---|---|---|
| Busy, own-bank code and data | 35-60 pJ | 1.3-2.2 / 2.5-4.3 / 5.0-8.6 mW | 7-12 mW (more cycles per operation) | [D] (4) |
| WFI, HCLK gated by SLEEPING | 3-10 pJ (free-running FCLK part: NVIC, SysTick, wake logic, upstream clock tree) | 0.11-0.36 / 0.22-0.72 / 0.43-1.4 mW | 0.6-2 mW | [D]; gating wired? [U] T.01.101-B |
| WFI, HCLK **not** gated | 6-12 pJ (flops still clocked, datapath quiet: the clock-tree share) | 0.22-0.43 / 0.43-0.86 / 0.86-1.7 mW | 1.2-2.4 mW | [D] |
| Stalled on a cross-bank access (6-15 cycles by clock pair, F.010101-15) | ~15-30 pJ per stall cycle (clock tree + held pipeline + bridge) | — | — | [D]; cycle counts: A2.02.04 crossing cost |

Either WFI row is small next to the busy row, so the kernel decision (always WFI, never spin) is the same whichever is true. These
are rail-side (core supply) figures; battery-side they carry the converter factor of the core rail (×1.1-1.25 on a buck, ×3.2 on an
LDO from the cell; topology [U], home A4.00.01 energy model facts).
*Breaks if* SRAM access energy is far outside 10-30 pJ (measured in T.01.107-B) or the clock-tree share dominates more than
modelled (then e_idle rises and the clock-policy argument of A1.01.03 fixed vdd no dvfs gains weight: T.01.101-B's refuting
branch).

### 3.6 Energy ≈ cycles (why cycle count is the energy metric)
*Statement.* On this chip, fewer cycles = less energy, to within ~10-20 % per instruction mix; memory accesses add a second,
explicit term (~15 pJ each, much more across banks); there is no separate "low-power instruction selection" to do.
*Assumptions.* § 3.5 (fixed per-cycle overhead ~45 pJ); F.010101-12 scaled to this node and supply: multiply 3 pJ × 55/45 ×
(1.2/0.9)² ≈ **6.5 pJ**, add 0.1 pJ → ≈ 0.22 pJ [D]; F.010101-4 (glitch adds 10-40 % only to the datapath, a small share of per-
cycle energy) [S].
*Proof sketch.* Per-cycle energy = overhead (clock tree, pipeline registers, fetch: tens of pJ) + operation-specific datapath
energy (≤ a few pJ). The spread between the cheapest and the dearest ALU operation is ≤ ~6.5 pJ of ~45 pJ, i.e. **≤ ~15 %**, plus
glitch on the multiplier; so MUL/MLA cost only modestly more per cycle than ADD. Total energy = Σ cycles × (overhead + small term) +
Σ memory accesses × access energy. Minimising cycles (with memory placement right) minimises energy. ∎
*Breaks if* the datapath share were large (wide SIMD/FPU datapaths: absent on the M3), or if DVFS existed (A1.01.03). The scaling
of Horowitz's 45 nm figures is first-order (F.010101-11) [D].
Consequence: the energy model (A4.01.01 energy per operation) and the WCET cost model (C12.03.02 cost model) may use cycles as the
energy metric.

### 3.7 The pin term: the same law at the IO voltage
*Statement.* P_pin = α·C_pin·V_IO²·f_toggle (5). At 3.3 V, V_IO² = 10.9 V², about **7.6× the core's 1.44 V²**.
*Worked example* [D]: one 3.3 V pin with a 15 pF load toggling at 48 MHz (a clock: α = 1) dissipates
15e-12 × 10.9 × 48e6 = **7.8 mW**, as much as a fully busy core at 144 MHz (5.0-8.6 mW, § 3.5).
*Assumptions.* C_pin per F.010101-17 [S SD301]; V_IO per F.010101-7 [V prelim]; rail-side figure (battery-side ×1.0-1.15 for a
3.3 V rail).
*Consequence.* Free-running clocks on pins are the largest avoidable SoC-side cost in this system; the instances are in
F.010101-20 and their home A1.04.10 dynamic io power; the levers are C4.02.02 sd clock gating (SD clock) and C4.02.03 mclk and io
pins (MCLK and IO pins).
*Breaks if* the line swings less than the IO rail (it does not: CMOS output pads swing rail to rail [D]), or the load is far
outside 5-40 pF.

### 3.8 What a lower VDD would have given (and why it is not pursued)
*Statement.* If the board's core regulator output were lowered to the 1.08 V recommended minimum (a board change: the SoC cannot
command it, F.010101-8), dynamic energy would fall by (1.08/1.2)² = 0.81, i.e. −19 % of the logic's switching energy; the logic is
~5-12 % of playback power (budget home C4.03.01 playback screen off), so at most −1-2.5 % of the battery figure [D].
*Assumptions.* VDD min 1.08 V [V prelim, F.010101-6: a preliminary table]; a board modification reaching the regulator's feedback
divider or a VSEL pin [U] (home A3.00.05 power tree). Not worth a board modification; listed for completeness. Timing margin at
1.08 V is the other cost (A1.01.08 pvt corners).

## 4. Hardware constraints (forced by facts; no choices)

Constraints this law forces generally (home here):

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010101-1 | Code energy is counted in cycles (plus memory accesses with their placement); instruction choice for "low power" gains at most the datapath spread. | § 3.5, § 3.6; F.010101-8 | RAM 0 · code 0 · cycles 0 · battery 0 (a counting rule) | effort spent on instruction choice that gains ≤ ~15 % while cycle or placement gains are ignored | WORKING (figures [D]) |
| R.010101-2 | An idle core stops its clock tree (WFI); a busy-wait longer than the interrupt latency costs the busy rate. The choice of which waits sleep: C3.04.01 idle sequence proof. | § 3.5 (busy 35-60 pJ vs idle 3-12 pJ per cycle) | RAM 0 · code 2 B per idle site (one WFI, plus DSB 4 B where stores must drain) [D] · cycles: wake latency from WFI [U] + T.01.101-B · battery 0 (it saves 4.6-8.2 mW per core at 144 MHz) [D] | 5.0-8.6 mW per spinning core at 144 MHz (7-12 mW at 200 MHz) instead of 0.43-1.7 mW | SETTLED (forced by F.010101-1, -2) for the law; figures WORKING |
| R.010101-3 | No digital input floats or sits at mid-rail; no slow analog-like edge feeds a digital input buffer. The pin assignment that meets it: C4.02.06 pin table. | § 3.3 | RAM 0 · code: one row per pin in the generated pin table (set once at set-up) [D] · cycles 0 at run time · battery 0 when the pull agrees with the line; a pull held against a driver costs 3.3 V / 33-68 kΩ = 49-100 µA (RKNanoD DS V1.8 t3-3 pull values) [V prelim + D] | a DC short-circuit current per pin for as long as the state lasts (size: A1.04.08 io pads) | SETTLED (forced by F.010101-3) |
| R.010101-4 | A clock on a pin toggles only while a transfer needs it. The levers: C4.02.02 sd clock gating, C4.02.03 mclk and io pins. | § 3.7; F.010101-20 | RAM 0 · code ≈ 16-32 B per host (clock enable around a transfer) [D] · cycles: clock restart per command [U] + T.01.417-B · battery 0 | up to 5.2-21 mW per SD host, 0.37-4.9 mW for MCLK depending on the line level (F.010101-20) | WORKING (instances [U] until T.01.417-B) |

Rules that apply this law (home elsewhere; each page states its own rule):

| Rule (short) | Home document | Status there |
|---|---|---|
| energy per unit of work is fixed by the board; fewer cycles = less energy; the slowest clock that meets the work | C4.00.04 slowest feasible clock (law A1.01.03 fixed vdd no dvfs) | WORKING |
| every wait longer than the interrupt latency sleeps | C3.04.01 idle sequence proof; figures A4.01.01 energy per operation | WORKING |
| MSHC card clock stopped between commands | C4.02.02 sd clock gating | WORKING |
| no MCLK on GPIO1_0 unless a consumer needs it | C4.02.03 mclk and io pins | WORKING |
| one generated pin table, no floating inputs, no pull fights | C4.02.06 pin table | WORKING |
| wake-up counts are not energy goals (10-50 nJ per wake-up) | C4.02.11 anti levers | WORKING |
| update only changed pixels (panel bus energy ∝ changed bytes) | C4.02.10 screen; context C8.01.09 tear free theorem | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010101-1 | A pin of an unpowered or removed peer left as a floating input | drive low or pull to its external level (R.010101-3); never leave it floating | T.11.008-B |
| E.010101-2 | HCLK not gated by SLEEPING (the integrator did not wire GATEHCLK) | WFI still pays 6-12 pJ per cycle (vs 35-60); R.010101-2 unchanged; e_idle higher, so the slowest-clock theorem (A1.01.03 fixed vdd no dvfs § 3.2) gains weight | T.01.101-B |
| E.010101-3 | Hot loop dominated by cross-bank accesses (6-15 cycles each by clock pair) | count stall cycles at ~15-30 pJ each in the energy model; fix by placement, not by clock | REC:T10 rows F1-F4, G1/G2 |
| E.010101-4 | Multiply-heavy DSP inner loop | same per-cycle budget within ~15 % + glitch; no special energy treatment | None: follows from § 3.6 |
| E.010101-5 | Static picture on the panel for minutes | zero bus energy (F.010101-19); do not re-send unchanged frames | None: follows from F.010101-19 |
| E.010101-6 | 176.4 kHz playback doubles MCLK (22.58 MHz) | pin power doubles (0.73-4.9 mW by line level): a tie-breaker only (C7.01.02 pll chain and exact rates), never a reason to alter audio | None: arithmetic of F.010101-20 |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010101-1 | Stop the SD card clock between commands on both hosts (low-power bit) | 5.2-21 mW per host at the 3.3 V rail (a second estimate: 8-14 mW, A1.04.10), i.e. 1.3-6.2 mA at the battery per host (×1.0-1.15, 3.87 V) | RAM 0 · code ≈ 16-32 B [D] · cycles: clock restart per command [U] + T.01.417-B · battery 0 | C4.02.02 sd clock gating | WORKING (C_pin [U]) |
| O.010101-2 | Keep MCLK off any pin that nothing uses | 0.37-0.73 mW at 1.8 V, 1.2-2.5 mW at 3.3 V (44.1 kHz family; ×2 at 176.4 kHz); a second estimate 2-4 mW | RAM 0 · code 0 (one pin-table row) · cycles 0 · battery 0 | C4.02.03 mclk and io pins | WORKING (line level [U]) |
| O.010101-3 | Transfer only changed pixels | panel bus energy ∝ changed bytes: 0.85-5.6 mW at a 60 fps full frame → 0 for a static picture | RAM 8 B per tracked rectangle [D] · code ≈ 100-200 B [D] · cycles ≈ 10-20 per drawing call (rectangle union) [D] · battery 0 | C4.02.10 screen; C8.01.09 tear free theorem | WORKING |
| O.010101-4 | Place hot code and hot data in different RAMs; keep hot data in the core's own RAM | removes ~15-30 pJ stall cycles and cross-bank accesses (100-300 pJ each) and 5-14 cycles per avoided crossing | RAM 0 · code 0 (builder placement) · cycles 0 · battery 0 | C2.00.02 bank roles | WORKING |
| O.010101-5 | Lower VDD to 1.08 V (hypothetical board change) | −19 % logic switching energy ≈ −1-2.5 % battery | RAM 0 · code 0 · cycles 0 · battery 0; a board modification and the timing margin (A1.01.08 pvt corners) | None: a board change, no software document takes it | not pursued |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010101-1 | data or instructions in flight | a large simultaneous switching step (both cores busy + DMA + pins) draws a current step; supply droop slows logic toward setup violations (timing law A1.01.06 timing limits of synchronous logic, corners A1.01.08 pvt corners) | none direct (silent) | reset | stay inside the SRAM/clock limits with margin; stagger peaks on a low cell (C4.04.04 peaks) |

Switching energy itself damages nothing; the corruption modes of clock and voltage changes are in A1.01.06 timing limits of
synchronous logic, A1.01.08 pvt corners and C4.06.01 corruption.

## 8. Protection and security

- **Drain as denial of service (attacker class K2, apps).** Switching energy is proportional to work, so any code allowed to spin
  consumes battery at the busy rate (5.0-8.6 mW per core at 144 MHz, plus any peripheral it keeps clocking). Defence: per-task
  accounting and throttling of drains with the screen off (C4.03.07 per task energy); apps cannot reach clock gates or pin muxes
  (C4.06.02 security). Weakest path: an app within its CPU share still costs its share; nothing persists after the app stops.
- **Power side channel (attacker class K7, physical access).** α is data-dependent, so supply current carries information about the
  data being processed [D from § 3.2]. With no secret worth the effort on a music player this is noted, not defended (C11.01.07 side channels; **hardware** (no software can fix it)). Detection is not possible from software.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does WFI gate HCLK, and what does the clock policy save? | **T.01.101-B**: USB meter; core A in a WFI loop vs a `B .` loop; then a playback image (FLAC 16/44.1, screen off) at core A 144 → 72 → 36 MHz, a crystal/PLL-off image, core B 72 vs 144 MHz | WFI lower than spin; 144 → 36 MHz on core A ≤ 2 mA; PLL off ≈ 0.5-0.8 mA (A1.03.02 plls); core B 144 vs 72 +0.2-1 mA | WFI = spin (HCLK not gated); or 144 → 36 MHz saves > 5 mA (e_idle far larger than estimated) | e_idle; E.010101-2; ranking of clock policy (C4.01.02 core clock regime) |
| What is e_active on this chip? | **T.01.102-B**: USB meter, screen off, analog path off; one core in a register-only busy loop at 24 / 36 / 72 / 144 MHz, then a load/store loop in own RAM | current slope 35-60 pJ/cycle × f (≈ 0.1-0.2 mA per 10 MHz at the battery on a buck, ≈ 0.3-0.5 mA on an LDO) | slope outside 20-100 pJ/cycle | validates § 3.4-3.5; feeds A4.01.01 energy per operation |
| At which level do the SoC's I2S/MCLK lines swing? | T.01.410-C (is there a level translator between SoC and DAC: continuity) and T.01.413-B (IO domain voltages); home A3.00.08 | 1.8 V domain or a translator | 3.3 V lines straight into VL pins | pin-power figures of F.010101-20, O.010101-2 |

## 10. Cross-links

- **Up (facts this rests on):** [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](03-fixed-vdd-no-dvfs.md) — the SoC cannot set its core voltage, so
  energy per cycle is fixed by the board; [A1.02.01 SRAM cell and array](../02-memory-physics/01-sram-cell-and-array.md) — derives
  the 10-30 pJ per SRAM access; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](../04-buses-and-signals/08-io-pads.md) — pad input buffers, Schmitt options and
  the DC current of a floating input; [A2.01.02 Pipeline, buses and the timing model](../../chip/01-cortex-m3-cores/02-pipeline-and-timing-model.md)
  — the cycle model behind CPI 1.1-1.5; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md) — the
  measured 6-15-cycle crossing table by clock pair.
- **Down (documents that use it):** A4.01.01 Energy per operation: from a register access to a second of backlight
  — applies the per-cycle figures to operations; A4.00.01 Energy model facts: where the AP30's battery energy goes
  — the rail→battery factors per topology; C4.00.04 Slowest feasible clock
  — picks the lowest clock that meets the work; C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB
  — proves the idle path sleeps without losing a wake-up; C4.02.02 SD clock gating
  — stops the card clock between commands; C4.02.03 MCLK and I2S pins
  — keeps unused clocks off pins; C4.02.06 Pin table
  — the generated pin assignment with no floating input; C4.02.11 Anti-levers
  — why wake-up counts are not an energy goal; C12.03.02 The WCET cost model: per bank, per clock regime, calibrated on the device —
  uses cycles as the common cost unit.
- **Sideways:** [A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](02-leakage-and-temperature.md) — the static term that remains when nothing
  switches; [A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](04-clock-gating.md) — gating removes α of whole clock trees; [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../04-buses-and-signals/10-dynamic-io-power.md)
  — home of the pin-power table and its reconciliation; A1.00.01 Physics-to-rules map: each law in A1 and the start-up, kernel and firmware documents that apply it —
  where each law of A1 lands in the kernel.

## 11. Sources

- RKNanoD TRM V1.0 § 12.2 (SRAM instance name), ch. 3-5 (no regulator interface), § 4.2 (GRF_SOC_STATUS).
- RKNanoD datasheet V1.8 t3-1, t3-2 (notes ① ②, preliminary), t3-3 (thresholds, pulls); RKNanoD datasheet V0.1 (absence of
  current figures).
- Arm DDI 0337G Cortex-M3 r2p0 TRM § 7.2.1, fig. 7-1; Arm Cortex-M3 processor data sheet (secondary, search extracts).
- CS43198 DS1156F2 t3-2 p. 12, t3-3 p. 13; JD9853 Preliminary V1.01.
- SD Physical Layer Simplified Specification 3.01 (not held; as quoted by vendor data sheets).
- Textbooks and papers [S]: Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 3, 5, 11; Weste & Harris,
  *CMOS VLSI Design* 4th ed. ch. 5; Veendrick, IEEE JSSC 19(4) 1984; Dennard et al., IEEE JSSC 9(5) 1974; Horowitz, ISSCC 2014.
- Device record REC:T10 (2026-12-21/22; munix tests/results, rows F1-F4, G1/G2, own-RAM rows).
