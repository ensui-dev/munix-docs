# A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off

> A1.01.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does switching a power domain off do physically, what does it cost, when does it pay, and what happens to SRAM
contents under clock gating vs power gating?
**Answer.** A power switch cuts a domain from its rail: leakage falls to the switch's own, **state is lost**, and turning it back
on costs an in-rush C_dom·VDD², IR drop while on, and the energy and time to rebuild state. It pays only beyond the **break-even
time T_be = E_transition / P_saved** (3), the law behind every sleep decision. **Clock gating keeps SRAM contents, power gating
loses them** (both measured on HIGHRAM). On the RKNanoD only **PD_HIGH** (core B, HIFIACC, HIGHRAM0/1, DMAC2) can be switched
while the system runs; it saves ≤ ~0.1 mW, has **no bus-idle handshake**, and its break-even against clock gating is 13-130 ms
(reload from a SYSRAM copy) or ≈ 6-80 s (reload from storage). The chip's VD_LOGIC-off mode is probably unreachable on this board.
**Status:** physics SETTLED (forced by F.010105-1, -9, -10); break-even constants WORKING ([D], in-rush [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010105-1 | Power gating puts a switch (header PMOS or footer NMOS) between the domain and its rail. Off: leakage ≈ switch leakage only; state lost. Power switches are made of many staggered segments to limit the in-rush current. | [S] | Rabaey 2nd ed. ch. 10 |
| F.010105-2 | Costs: (a) in-rush: turning on charges C_dom from 0 to VDD, E_on ≈ C_dom·VDD² (half lost in the switch), current spike limited by the switch resistance; (b) IR drop across the switch while on, slowing the domain slightly; (c) restore: all state rebuilt (code reloaded, peripherals re-initialised). | [S] + [D] | Rabaey 2nd ed. ch. 10; § 3.3 |
| F.010105-3 | Outputs of a powered-off domain float; isolation cells clamp them (usually low). A master or slave in the dead domain therefore looks like "ready low" to the bus: the likeliest symptom of accessing it is a **stall**, not a fault. | [S] + [U on this chip] | Rabaey 2nd ed. ch. 10; test T.01.111-W |
| F.010105-4 | Domain map: VD_PMU/PD_PMU (PMU, GRF, GPIO2, PMU-SRAM 64 KiB at 0x03090000, PMU_SYS_REG0-3; never switched); VD_LOGIC/PD_LOGIC (core A, SYSRAM0/1, boot ROM, all peripheral IP incl. SYNTH and IMDCT36; only by the PMU low-power mode with VD_LOGIC "turned off externally"); VD_LOGIC/PD_HIGH (core B, HIFIACC, HIGHRAM0/1, DMAC2, high bus matrix; software, PMU_PWRDN_CON bit 1, status PMU_PWRDN_ST bit 1) (home: A2.00.04 power domains). | [V] | RKNanoD TRM V1.0 t5-1, t12-1, §§ 5.3.1, 5.4, 5.6.1, 5.6.2; fig. 1-1 |
| F.010105-5 | PD_HIGH sequence: request through PMU_PWRDN_CON, poll PMU_PWRDN_ST until it reports the state. On: resets held, PWRDN bit 0, poll status 0, clocks on including `hclk_cal_core`, ~1 µs, release resets, core B last (home: A2.05.02 pd high switching). Measured: power-down 1.4 µs, power-up 5.0 µs. Core B start: release → first instruction 1.3 µs, → READY 45.3 µs at core B 48 MHz; 0.4-0.8 µs / 21.5-22 µs at 100 MHz (READY time = the dispatcher's own start). | [V] + [M REC:M3 2026-11-25, core A 48 MHz, one unit, room temperature] + [M REC:T10 R2 2026-12-22, core B 48 / 100 MHz, one unit] | RKNanoD TRM V1.0 § 5.6.3; REC:M3; REC:T10 R2 |
| F.010105-6 | The TRM documents **no bus-idle handshake** for PD_HIGH (bigger Rockchip chips have one). | [V absence] | RKNanoD TRM V1.0 ch. 5 |
| F.010105-7 | PD_HIGH found **on** at image entry: the loader or ROM leaves it powered. | [M REC:M3 2026-11-25, core A 48 MHz, one unit] | REC:M3 value "PD_HIGH on at entry" = 1 |
| F.010105-8 | The PD_HIGH bus clock `hclk_high_pre` is derived from core B's clock `fclk_cal_core`. | [V] | RKNanoD TRM V1.0 fig. 3-4 (gate tree, p. 23) |
| F.010105-9 | Retention table: bank clock gated (32 KiB banks) → kept (all 12 HIGHRAM banks, 1 ms), access undefined while gated (a store with `hclk_cal_core` gated never completed); PD_HIGH powered off and on → lost (all 12 banks); PMU-SRAM with VD_LOGIC off → kept (PD_PMU stays powered), reachable only after VD_LOGIC returns since every master is in PD_LOGIC or PD_HIGH [V + D]; any RAM after battery removal or the 8 s hardware cut → lost (PMU-SRAM measured lost after a power-off) [M]; power-on contents undefined (random from cell mismatch), never relied on [S]. | [M] + [V] + [D] + [S] | REC:M3 2026-11-25 (core A 48 MHz); REC:M5b 2026-11-29 (cold boot after each power-off); RKNanoD TRM V1.0 t5-1, t12-1 |
| F.010105-10 | A 6T cell holds its bit as long as VDD exceeds its data-retention voltage (well below the operating minimum) and nothing writes it; no refresh; the clock is irrelevant. | [S] | Rabaey 2nd ed. ch. 12 |
| F.010105-11 | SYSRAM0 has 10 macros but 8 `iram` gate bits; the TRM figure (fig. 3-4: G7_x "hclk_sysram1_0..9", 10 gates) and the register table (CLKGATE7 iram0-7, 8 gates) disagree; the feature list says "64KB/bank clock gating", a third version (home: A2.03.03 sub block gating). | [V] (TRM contradiction) | RKNanoD TRM V1.0 § 3.7 vs fig. 3-4, § 1.1 |
| F.010105-12 | Chip low-power flow: CLOCK_LF (PMU clock to the 24 MHz divider or PVTM) → LOGIC_PWRDN (VD_LOGIC off) → WAIT WAKEUP (GPIO2 level or GPIO2 interrupt only) → WAIT 24M (oscillator counter, reset 0x5DC0 = 24,000 PMU-clock cycles) → CLOCK HF → LOGIC_PWRUP (counters reset 0x5DC0 each). The count unit is the PMU clock: 24,000 cycles = 1 ms only while PD_PMU runs on 24 MHz; with the low-frequency clock selected (PWRMODE_CON bit 3, SOFT_CON bit 1: 24M divider or PVTM) up to 0.51 s per counter, and WAIT 24M is precisely the stage where the 24 MHz oscillator is not yet stable. The PLL must be powered down by software first; the oscillator may be (home: A2.05.03 sleep flow). | [V] + [D counter times] | RKNanoD TRM V1.0 t5-2, § 5.6.1, ch. 5 register tables (OSC_CNT, PWRMODE_CON, SOFT_CON) |
| F.010105-13 | PMU status pins are muxed with GPIOs: PMU_ST2 on GPIO2_4 (on the AP30: backlight PWM), PMU_ST3 on GPIO2_2 (on the AP30: CS43198 supply/reset) (home: A3.00.04 pin table). | [V] + [AP30 board] | RKNanoD DS V1.8 pin table; AP30 pin table (A3.00.04) |
| F.010105-14 | Wake from the low-power mode is possible only by GPIO2: on the AP30 the Power key PLAYON = GPIO2_5, the wheel GPIO2_0 / GPIO2_9; pulse ≥ 200 µs through PMU_WAKEUP_CFG1/2 or the GPIO2 interrupt (WAKEUP_CFG0 bit 1). | [V] + [AP30 board] | RKNanoD TRM V1.0 §§ 5.3.3, 5.4, 5.5.2 fig. 5-4; A3.00.04 |
| F.010105-15 | A wake from the power mode is reported (`pwrmode_wakeup_status`). | [V] | RKNanoD TRM V1.0 ch. 5 (PMU status register) |
| F.010105-16 | Core-B image size for reload: ~25,600 words (~100 KiB); DMA energy 50-100 pJ per word; storage read 6-15 nJ/B plus per-command overhead (homes: A4.01.01 energy per operation, C4.02.08 pd high policy). | [D] | § 3.3; A4.01.01 |

## 3. Derivation

### 3.1 Why clock gating keeps SRAM contents and power gating does not
*Statement.* A clock-gated macro keeps its data indefinitely; a power-gated macro loses it.
*Assumptions.* F.010105-10 [S]; the cell supply is untouched by a clock gate and removed by a power switch (F.010105-1) [S].
*Proof.* Clock gating stops the edges that drive the decoder, precharge and sense amplifier; the cells' supply is untouched, so
by the retention property they keep their state. Power gating removes the supply; the cross-coupled inverters lose the voltage
that holds the bit; leakage discharges both nodes toward ground within milliseconds. ∎ Measured: F.010105-9 (kept after 1 ms
gated, lost after a power-down and power-up). Gating saves the dynamic power of the macro's internal clock network; only the supply
off cuts leakage, and only PD_HIGH can do that while the system runs (F.010105-4).
*Breaks if* the supply sags below the data-retention voltage while "on" (brown-out: A1.08.04 regulators); remanence after a very
short power cut can leave old content readable (A1.02.05 sram power up state and remanence).

### 3.2 The break-even law
*Statement.* Gating (clock or power) for an interval T_off saves P_saved·T_off and costs E_transition (+ any energy spent
re-creating state); it pays only when

    T_off > T_be = E_transition / P_saved                                                  (3)

*Assumptions.* P_saved constant over the interval; E_transition paid once per off interval [D].
*Proof.* Net saving = P_saved·T_off − E_transition > 0 ⇔ T_off > E_transition/P_saved. ∎ It is the general law behind every sleep
decision: PLL-off (A1.03.02 plls), PD_HIGH-off (§ 3.3), SD sleep, panel sleep, DAC power-down; A1.01.03 fixed vdd no dvfs Theorem 2
is the same law applied to a racing schedule.
*Breaks if* the transition has a latency that violates a deadline (then infeasible regardless of energy).

### 3.3 PD_HIGH: power-off against clock gating
*Statement.* During playback PD_HIGH is never powered off for energy; with clocks gated the remaining saving is ≤ 0.1 mW and the
break-even is **13-130 ms** (reload from a SYSRAM copy) or **≈ 6-80 s** (reload from storage), more with per-command overhead.
*Assumptions* [D]: P_saved with clocks already gated = PD_HIGH leakage ≈ 15-80 µA ≈ **20-100 µW** at 25 °C (A1.01.02 leakage and
temperature § 3.5; ×2.8-8 at 55 °C shortens every T_be by that factor); clock gating itself (`hclk_cal_core`, `hclk_high*`,
`hclk_hifi`, HIGHRAM bank gates) with core B in WFI removes the clock-tree and idle-FCLK share of core B, 3-20 pJ per core-B cycle =
0.2-1.4 mW at 72 MHz, 0.4-2.9 mW at 144 MHz; core-B image ≈ 100 KiB (F.010105-16).
*Derivation.* E_transition = in-rush C_dom·VDD² (C_dom of order 1-10 nF → **1.4-14 nJ** [U], ≤ 1 % of any reload) + reload of
core-B code and tables:
- from a SYSRAM copy by DMA: 25,600 words × 50-100 pJ ≈ **1.3-2.6 µJ** → T_be = 1.3 µJ / 100 µW … 2.6 µJ / 20 µW = **13-130 ms**;
- from storage: 102,400 B × 6-15 nJ/B ≈ **0.61-1.54 mJ** + per-command overhead → T_be = 0.61 mJ / 100 µW … 1.54 mJ / 20 µW ≈
  **6-77 s**. ∎
*Consequence.* Gate PD_HIGH's clocks when core B is idle for more than a few ms; powering it off pays on stop/pause beyond the
break-even, before any soft standby, and whenever correctness wants a clean core B. The decision is about RAM (is a copy kept?)
and correctness, not about the battery; it is C4.02.08 pd high policy's.
*Breaks if* leakage is 10-100× higher than assumed (then T_be shortens by that factor) or the reload needs more than one image
(tables loaded per format: add their size).

### 3.4 No handshake: quiescence is software's job
*Statement.* Because PD_HIGH has no documented bus-idle handshake (F.010105-6) and a dead domain looks like "ready low"
(F.010105-3), a power-off request while a master or slave of PD_HIGH is mid-transfer leaves that transfer undefined (likely a
stall of the master).
*Assumptions.* F.010105-3 [S/U], F.010105-6 [V absence].
*Consequence.* Before setting the bit, the hardware requires: no core-A access to HIGHRAM in flight or pending (no core-A pointer
into HIGHRAM in use: ownership, C3.07.02 theorem consensus number 1), mailbox traffic finished, DMAC2 channels disabled and
confirmed idle, HIFIACC idle, core B parked (mailbox ack); then the bit, then the status polled with a timeout, the watchdog armed
throughout. The procedure that does it: C4.01.06 quiesce path (decision) and B5.01.04 core-B start, stop and hold (door operation
4: the register writes). The same precondition holds for every SRAM-bank gate.
*Breaks if* a handshake exists undocumented (T.01.111-W would then show a clean BusFault or no stall).

### 3.5 The chip's VD_LOGIC-off mode on this board
*Statement.* On the AP30 the PMU most likely has **no path to cut VD_LOGIC**, so "sleep mode" degenerates to PLL off + oscillator
off + clocks gated with VD_LOGIC powered (PD_LOGIC leakage ≈ 0.02-0.25 mW at 25 °C remains, A1.01.02 § 3.3).
*Assumptions.* VD_LOGIC is "turned off externally" (F.010105-12: the PMU signals an external regulator) [V]; the signalling pins
PMU_ST2/ST3 are used as backlight PWM and DAC supply/reset (F.010105-13) [V + AP30]; power tree not traced [U] (A3.00.05 power
tree).
*Consequence* [D]: even with a cut, nothing plays (core A, SYSRAM, DMAC1, I2S1 all lose power); resume = reboot from flash unless
only PMU-SRAM state is needed (SYSRAM lost, F.010105-9). Deepest reachable idle: "PLL off, oscillator on or off, PD_HIGH off, all
gates off, core A in WFI, panel asleep, DAC and amp unpowered, SD clocks stopped" (C3.04.03 deep states). True VD_LOGIC-off
suspend stays an option behind the power-tree answer and T.01.103-B. Wake and exit times in this mode are counted in PMU-clock
cycles (F.010105-12): 3 × 24,000 / 24 MHz = 3 ms only if PD_PMU stays on 24 MHz; with the slow clock they are [U] or derived from
the chosen divider (up to 0.51 s per counter).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010105-1 | A domain or bank power-off saves energy only when the off interval exceeds T_be including the rebuild of its state, and the rebuild latency must fit the deadline. The choice of thresholds: C4.02.08 pd high policy. | § 3.2, § 3.3 | RAM 0 · code ≈ 10-20 B (one comparison per decision) [D] · cycles ≈ 5-10 per decision [D] · battery 0 | net energy loss (transition + reload > saving) or a missed deadline on wake | SETTLED (forced by F.010105-2) for the law; constants WORKING |
| R.010105-2 | The contents of a powered-off domain after it returns are undefined; state that must survive lives in a domain that stays on (PMU-SRAM for crash records and resume data) and is checked before use. The record format: C10.08.01 breadcrumb record. | § 3.1; F.010105-9 | RAM ≈ 8 B per record (CRC + sequence) [D] · code ≈ 100-200 B (a table-less CRC) [D] · cycles ≈ 1,300 per check of a 128 B record (≈ 10 per byte) [D] · battery 0 | silently using random RAM as data | SETTLED (forced by F.010105-9) |
| R.010105-3 | Every power-off of PD_HIGH (and every SRAM-bank gate) must be preceded by quiescence of all its masters and slaves, because the silicon has no idle handshake. The procedure: C4.01.06 quiesce path; the register writes: B5.01.04 core-B start, stop and hold. | § 3.4; F.010105-3, -6 | RAM 0 · code [U] (C4.01.06) · cycles: the drain of in-flight DMAC2/mailbox work (≤ one transfer) + the status poll (power-down 1.4 µs measured, REC:M3) · battery 0 | a stalled master (watchdog reset) or a corrupted in-flight transfer | WORKING |
| R.010105-4 | After any reset, nothing about gates, domains or PLLs may be assumed (PD_HIGH may be on at entry). The first set-up that defines them: B3.02.02 power domains (first set-up). | F.010105-7 | RAM 0 · code: an explicit set-up at start [U] (B3 budget) · cycles: one PD_HIGH power cycle ≈ 6.4 µs (1.4 + 5.0 µs measured) · battery 0 | wrong assumptions about reset defaults | SETTLED (forced by F.010105-7) |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| PD_HIGH off only for long idle, standby or correctness | C4.02.08 pd high policy | WORKING |
| one kernel function performs every domain/bank switch-off | C4.01.06 quiesce path | WORKING |
| deepest reachable idle without a VD_LOGIC cut | C3.04.03 deep states, C4.05.01 state machine | WORKING |
| PD_HIGH sequence: resets held → PWRDN → poll → clocks → release → core B last | A2.05.02 pd high switching | WORKING |
| crash records in PMU-SRAM survive VD_LOGIC off and warm resets, not power loss | A2.03.05 pmu sram, C10.08.01 breadcrumb record | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010105-1 | PD_HIGH found on at image entry (PWRDN status 0) | treat as unknown state: quiesce, reset core B, re-initialise | None: observed in REC:M3 |
| E.010105-2 | PD_HIGH power-off requested while DMAC2 or core B is mid-transfer | undefined (no handshake) → R.010105-3 | T.01.111-W |
| E.010105-3 | Core A touches HIGHRAM after PD_HIGH was powered off (a stale pointer) | likely stall until the watchdog (outputs clamped), unproven | T.01.111-W |
| E.010105-4 | SYSRAM0 gate map: 8 gate bits for 10 macros (F.010105-11) | gate SYSRAM0 banks only after the map is measured; until then keep all SYSRAM0 gates on | T.01.110-W |
| E.010105-5 | Entering the chip's low-power mode with live state in SYSRAM | only from a state whose resume needs PMU-SRAM alone, or treated as a reboot; the boot path reads `pwrmode_wakeup_status` | T.01.103-B |
| E.010105-6 | Power lost (battery removal, 8 s hardware cut) | all RAM including PMU-SRAM lost; no breadcrumb is evidence of no crash | None: observed in REC:M5b |
| E.010105-7 | Very short power interruption | remanence may keep old SRAM content: never treat "content looks valid" as "no power loss"; records carry CRC + sequence (A1.02.05 sram power up state and remanence) | None: covered by A1.02.05's tests |
| E.010105-8 | PD_PMU on the slow clock while the PMU counts WAIT 24M / LOGIC_PWRUP | exit time is counter × slow-clock period (up to 0.51 s per counter), not 1 ms | None: derived from F.010105-12; measured only if the mode is ever used |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010105-1 | Keep a SYSRAM copy of core-B code/tables so PD_HIGH can be powered off cheaply | T_be ≈ 6-77 s → 13-130 ms; enables PD_HIGH-off in short pauses | RAM ≈ 100 KiB of SYSRAM held (or lent as reclaimable cache) · code 0 · cycles: one DMA copy per resume · battery 1.3-2.6 µJ per resume | C4.02.08 pd high policy; C2.01.01 placement table | WORKING |
| O.010105-2 | Clock-gate PD_HIGH (not power) whenever core B idles > a few ms | 0.2-1.4 mW at 72 MHz, 0.4-2.9 mW at 144 MHz | RAM 0 · code ≈ 16-32 B [D] · cycles: two gate writes per idle period (APB ≈ 2 pclk each) [D] · battery 0 | C4.02.08 pd high policy | WORKING |
| O.010105-3 | VD_LOGIC-off suspend if the board has a cut path | PD_LOGIC leakage 0.02-0.25 mW (more warm) | RAM: SYSRAM lost · code [U] · cycles: a reboot per resume · battery 0 | C3.04.03 deep states | PENDING power-tree trace (A3.00.05) and T.01.103-B |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010105-1 | HIGHRAM contents (intended), the in-flight transfer, the bus | PD_HIGH powered off while core B, DMAC2, HIFIACC or a core-A access to HIGHRAM is in flight | watchdog after a stall; PMU_PWRDN_ST mismatch | reboot | R.010105-3 |
| C.010105-2 | everything outside PMU-SRAM and PMU_SYS_REG0-3 | VD_LOGIC loses power in the low-power mode | `pwrmode_wakeup_status` at boot | resume as a reboot | E.010105-5 |
| C.010105-3 | data read after a power cycle | random power-up contents or remanence taken as valid data | record CRC + sequence + typed magic | discard | R.010105-2; C6.05.01 persistence model |

## 8. Protection and security

- PMU_PWRDN_CON is reachable by any native code or DMA (no MPU): powering PD_HIGH off under core B is a denial of service and may
  hang core A. Defence: the PMU is kernel-only and one quiescing function is its only writer (A2.05.02 pd high switching, C4.06.02
  security). Weakest path: any native code that runs can write the register; the effect ends at the next reset (not persistent) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

> ⚠ **Can make the player unusable until reset:** native code that powers PD_HIGH off under core B can hang core A. Holding Power for about 8 s cuts the power and restarts the player.

- Power-up SRAM state of never-touched HIGHRAM1 is an entropy source and a fingerprint (A1.02.05 sram power up state and
  remanence, C11.04.02 entropy sources); remanence after short cuts is a covert-channel / data-leak path for an attacker with
  physical access (C11.01.08 covert channels and remanence). Detection only.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Soft-standby floor; can the PMU cut VD_LOGIC? | **T.01.103-B** | 0.3-2.2 mA; a drop with a TRM sleep entry only if a cut path exists | > 4 mA | § 3.5; O.010105-3 |
| SYSRAM0 gate map | **T.01.110-W**: gate iram0..7 one at a time from SYSRAM1 code, probe each 32 KiB block of SYSRAM0 for a stall (WDT armed) | two gates each cover two blocks, or blocks 8-9 ungateable | each gate covers a 40 KiB range (blocks not 32 KiB) | E.010105-4; bank-gating rule (C4.02.12 RAM bank gating) |
| Access to powered-off PD_HIGH: stall or fault? | **T.01.111-W**: with PD_HIGH off, core A loads from 0x01000000 with the WDT armed and a BusFault handler that writes a PMU-SRAM mark | watchdog reset with no BusFault mark (stall) | BusFault mark present (the clamp answers with an error) | F.010105-3; fault classification (C10.03.01 stuck bus) |
| Value of bank gates | **T.01.107-B** | banks 0-1.5 mA | < 0.05 mA | dynamic part of bank gating |
| In-rush energy C_dom·VDD² | None: 1.4-14 nJ is ≤ 1 % of the smallest reload (1.3 µJ), so its value decides nothing | — | — | — |

## 10. Cross-links

- **Up:** [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../../chip/00-overview/04-power-domains.md) — the three domains and what each holds;
  [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../../chip/05-pmu/02-pd-high-switching.md) — the PWRDN request, status poll and clock order;
  [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../../chip/05-pmu/03-sleep-flow.md) — the PMU low-power stages and their counters;
  [A1.02.01 SRAM cell and array](../02-memory-physics/01-sram-cell-and-array.md) — the 6T cell and its retention voltage.
- **Down:** C4.02.08 PD_HIGH policy — when
  PD_HIGH goes off, with the break-even of § 3.3; C4.01.06 Quiesce path: what the kernel stops before a domain, a bank or the PLL changes under live masters
  — the one function that drains masters before a switch-off; [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md)
  — door operation 4 performs the PD_HIGH register writes; C3.04.03 Deep states: sleep-on-exit, SLEEPDEEP, and why the chip's sleep mode is unavailable
  — the deepest idle without a VD_LOGIC cut; C4.05.01 State machine
  — the power states; [A2.03.03 Sub-block (32 KiB) clock gating](../../chip/03-sram-and-boot-rom/03-sub-block-gating.md) — the SYSRAM0 gate-map
  contradiction; [A2.03.05 PMU-SRAM: the RAM that survives resets](../../chip/03-sram-and-boot-rom/05-pmu-sram.md) — the RAM that survives VD_LOGIC off;
  C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — the checked
  crash record in PMU-SRAM.
- **Sideways:** [A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](02-leakage-and-temperature.md) — what PD_HIGH off saves (20-100 µW);
  [A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](04-clock-gating.md) — what gating saves instead; [A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy](03-fixed-vdd-no-dvfs.md)
  — Theorem 2, the same break-even for a racing schedule; [A1.02.05 SRAM power-up state and data remanence](../02-memory-physics/05-sram-power-up-state-and-remanence.md)
  — random power-up contents and remanence after short cuts.

## 11. Sources

- RKNanoD TRM V1.0 t5-1, t5-2, t12-1, §§ 5.3-5.6, § 1.1, § 3.7, fig. 1-1, fig. 3-4; RKNanoD datasheet V1.8 pin table.
- [S] Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 10, 12.
- Device records REC:M3 (2026-11-25), REC:M5b (2026-11-29), REC:T10 R2 (2026-12-22) (munix tests/results and docs).
- munix@8e4d7b4: soc/rknanod/coreb/coreb.c:123-162 (PD_HIGH power on/off).
