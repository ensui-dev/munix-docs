# A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes

> A2.05.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the hardware does when core B's domain (PD_HIGH: core B, HIGHRAM0/1, HIFIACC, DMAC2) is switched, and what that forces on any
switching code. Answer: the PMU's own sequencer does clock-stop, clamp and switch (PWRDN_CON bit 1; status PWRDN_ST bit 1; measured 1.4 µs
down, 5.0 µs up) but documents **no bus-idle handshake**, so the domain must be quiet first: core B parked, then its DMA stopped (DMAC2
and every DMAC1 channel touching HIGHRAM), then core B reset, mailbox use masked and a "PD_HIGH off" flag that **every accessor checks** set,
the domain's resets asserted and clocks gated, then off requested and polled with a timeout. Power-up is the reverse, with core B released
last. Contents are lost after ~10 ms off (kept with clocks gated). With the domain off, core A's HIGHRAM and mailbox accesses return 0 and
lose their stores without any fault (REC:T35, one run); with the domain on and its clock gated a store never completed
(REC:M3 run 2, watchdog reset; T35 did not test this case: a possible stall, open [U]). When to switch is a kernel decision (C4.02.08); the order is C3.06.09; the switching code is door op 4.
Facts SETTLED ([V] TRM, [M] REC:M3, REC:T35); order WORKING (C-34).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020502-1 | PD_HIGH contains core B, HIFIACC, HIGHRAM0/1, DMAC2 (and the high bus matrix) | [V] | TRM-RKNanoD-1.0 table 5-1, ch8.1, table 12-1 |
| F.020502-2 | Software switches it: PMU_PWRDN_CON bit 1 = 1 requests off; PMU_PWRDN_ST bit 1 = 1 reports down. "The PD_HIGH power domain is controlled only by software"; constraint: "send power request through PMU_PWRDN_CON, check PMU_PWRDN_ST to make sure the power domain is power down" | [V] | TRM-RKNanoD-1.0 ch5.3.1, ch5.6.3 |
| F.020502-3 | Switch times: down 1.4 µs, up 5.0 µs (as shown by PWRDN_ST) | [M] | REC:M3 |
| F.020502-4 | The PMU's sequencer does the clamp/reset/clock steps. Down: stop the domain clock, clamp outputs, open the switch, set the status. Up: close the switch, assert reset, start the clock, release the clamp, release reset, clear the status last | [V] | TRM-RKNanoD-1.0 fig. 5-3 p. 112 |
| F.020502-5 | Fig. 5-3's time axis spans ~500 ns for the handshake, so most of the measured 5 µs is the switch's rail charging (C_domain · V / I_switch, qualitative) | [V] [D] | TRM-RKNanoD-1.0 fig. 5-3 · REC:M3 |
| F.020502-6 | **No bus-idle handshake** is documented (no idle register, none in fig. 5-3); bigger Rockchip chips have one, and Linux requests idle first, then cuts power with all the domain's clocks on | [V] | TRM-RKNanoD-1.0 (absence: searched, not found) · relative: Linux v6.12 `pm-domains.c` `rockchip_pd_power` |
| F.020502-7 | Contents with power off: **lost**, all 12 banks after 10 ms; no retention mode documented. Contents with clocks gated: **kept**, all 12 banks after 1 ms | [M] [V] | REC:M3 · TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.020502-8 | Access with the power off (also with the clock off): undocumented in the TRM; measured once: core A's stores to HIGHRAM0/1 and mailbox reads all returned (7/7), reads gave 0, stores were lost, no bus fault, no reset — the earlier expectation of a stall ("ready" clamped low) is refuted for these accesses (one run). HIFIACC / DMAC2 registers and DMA masters not tested | [M] [U] | REC:T35 2027-01-01 |
| F.020502-9 | Access with the domain on but `hclk_cal_core` gated: REC:M3's hanging images were in this state (run 2: the store never completed and the watchdog reset the player). REC:T35 did not test this case and REC:T22 covers an APB block with pclk gated only, so neither refutes or supersedes it: a possible stall, open [U] (T.02.284-W, T.A2.111-W, T.B3.020-D) | [M] [U] | REC:M3 run 2 · REC:T22 2027-01-01 |
| F.020502-10 | The claim "the mailbox with PD_HIGH off hangs past the watchdog" is refuted (one run) **for PD_HIGH off only**: mailbox reads with PD_HIGH off returned 0 (REC:T35). It came from one early image (not rebuildable) read from a steady backlight; later runs found PD_HIGH on at entry, so that image ran with the domain on and `hclk_cal_core` gated, the untested case of F.020502-9: its possible stall stays open, not refuted | [M] [D] · [U] open | REC:T35 2027-01-01 · raw observation |
| F.020502-11 | PD_HIGH is found **on** at image entry (value 7 = 1): the loader or ROM leaves it powered | [M] | REC:M3 |
| F.020502-12 | Stock's PD_HIGH routine does a read-modify-write of PWRDN_CON bit 1; the start-up calls it to power PD_HIGH down (core B off at boot), the core-B power-up to power it up **without polling PWRDN_ST, without a delay, without read-back**, then turns the clock gates on; it works because ~5 µs pass before the first HIGHRAM store (a store before the power-up completes would be lost silently, REC:T35; one after power-up but before `hclk_cal_core` is ungated falls in the open case of F.020502-9, a possible stall) | [V] [D] | stock-V1.7.8 |
| F.020502-13 | MUNIX `coreb.c` (`rk_coreb_power_on/off`): up = resets held, PWRDN_CON RMW, PWRDN_ST polled with a timeout (`wait_reg`), clocks, resets released; down = resets asserted (core B held), clocks gated, PWRDN bit set, poll. Missing as rules for callers: parking core B, stopping its DMA and the guard flag (§ 3.1 (a)-(c)) **MUNIX, not fixed** | [V] | munix@8e4d7b4:soc/rknanod/coreb/coreb.c |
| F.020502-14 | PMU_INT_ST bit 6 `cal_core_sleep_status` exists ("core B in sleep"); its behaviour is untested | [V] [U] | TRM-RKNanoD-1.0 ch5.4 |
| F.020502-15 | Core B reaches PD_LOGIC and core A reaches PD_HIGH through an async AHB-to-AHB bridge | [V] | TRM-RKNanoD-1.0 fig. 1-1, ch3.7 |
| F.020502-16 | Core B from reset release to READY: 36 µs after its image is loaded (REC:M3; core-B clock of that run not stated [U]); 84 µs at core-B 48 MHz (REC:M3b, 2026-12-22). These are components of a restart, not its cost; the one reconciled table (power-up, dispatcher copy, release → READY, module load, each with its clock and record) is C3.06.12 | [M] | REC:M3 · REC:M3b |
| F.020502-17 | TRM "system mode": "pd_high should be either power off for saving power" | [V] | TRM-RKNanoD-1.0 ch5.6.1 |
| F.020502-18 | Leakage saved by PD_HIGH off with clocks already gated: 384 KiB SRAM (3.1 Mbit) + core B + HIFIACC ≈ 15-80 µA at 25 °C ≈ 20-100 µW; saving by gating PD_HIGH clocks with core B in WFI: 0.3-2 mW at 100 MHz | [D] [U] SMIC55 figures | — |



## 3. Derivation
**3.1 What the hardware forces on the order** (the order itself is a kernel decision with one home, C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag;
the kill path, which never waits on core B, is C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help; the register writes are door op 4,
[B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md)):

*Off, in the working order (C-34):* (a) core B to a parked loop or WFI, confirmed with PMU_INT_ST bit 6 = 1 where possible (T.02.183-W) or a
mailbox acknowledge — first, because a running core B can re-arm DMAC2 or a DMAC1 channel after they were stopped, and its in-flight writes
into SYSRAM through the bridge may be torn (the model-checked order holds, the reverse races); (b) stop DMAC2, then every DMAC1 channel whose
source, target or linked list lies in HIGHRAM (or that core B could have armed); wait for each ChEnReg bit to clear, bounded (else the
channel moves zeros or, in the clock-gated case, may stall on the bridge [U]); (c) assert `cal_core` reset; (d) mask the mailbox lines on
core A, set the "PD_HIGH off" flag, `DSB` (else an ISR touching the mailbox reads 0 / loses its command, REC:T35); (e) assert HIFI, DMA2,
HIGHRAM0/1, high-matrix, async-bridge resets; (f) gate the PD_HIGH clocks; (g) PWRDN_CON bit 1 = 1; (h) poll PWRDN_ST bit 1 = 1 with a
timeout from the 24 MHz timer (measured 1.4 µs).

*On:* resets held → PWRDN_CON bit 1 = 0 → poll PWRDN_ST bit 1 = 0 with a timeout (≈ 5 µs) → clocks on **including `hclk_cal_core`** → ≥ 1 µs →
release the bus resets → clear the flag → load core B's image → release `cal_core` last.

Why the switching code must do steps (a)-(d) itself: the domain has no idle handshake (F.020502-6), so the PMU cuts power whatever is in
flight; after the cut an access reads 0 and loses its store silently (F.020502-8), or stalls in the clock-gated case [U] (F.020502-9).
A power-up is proven complete only by reading back a known non-zero value from the domain (a silent dead domain reads 0). Breaks if: an
accessor forgets the flag check (R.020502-2).

**3.2 Energy break-even** [D]. E_transition = in-rush C_dom·VDD² (C_dom 1-10 nF → 1.4-14 nJ [U]) + reload of core-B
code and tables. Reload from a SYSRAM copy by DMA ≈ 25,600 words × 50-100 pJ ≈ 1.3-2.6 µJ → T_be ≈ 2.6 µJ / 50 µW ≈ **0.05 s**; reload from
storage ≈ 100 KiB × 6-15 nJ/B + per-command overhead ≈ 0.7-2 mJ → T_be ≈ **15-40 s**. The time side: a copy of ≤ 128 KiB code (32,768 words)
by DMA into HIGHRAM crosses the bridge at 9.3-12 cycles per word at 48 MHz (measured, REC:M3b R2) → **≈ 6.4-8.2 ms at 48 MHz** [M][D] (not
≈ 4 ms: a rate of 1 word per 2-3 cycles holds only within one side of the bridge); at T-144 the same cycle counts would give ≈ 2.1-2.7 ms,
a lower bound since crossings cost more cycles at higher clocks (11.8-14.5 at 200 MHz for core A) [D, U]; + 36-84 µs start (F.020502-16);
P_leak,HIGH is unmeasured. So during playback PD_HIGH off saves ≤ 0.1 mW (~0.02 % of playback power): **the decision is about RAM (is a copy
kept?) and correctness, not the battery** (home
C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag / C4.05.01 State machine).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020502-1 | With no idle handshake, a PD_HIGH switch is safe only if one core-A sequence does every step of § 3.1 (a)-(h) (park, stop DMA, reset, mask + flag, resets, gates, request, bounded poll), in that order, every poll bounded in µs from the timer; a partial sequence from another path breaks the quiescence | § 3.1; F.020502-6 | RAM ≈ 1 B (flag) · code ≈ 60-120 B · cycles: bounded DMA-stop wait + 1.4 µs (down) / 5.0 µs + ≈ 1 µs (up) per switch · battery 0 [D] | torn shared data, a DMAC1 channel moving zeros (or stalled), silent lost stores → watchdog only in the clock-gated case | WORKING (C-34; order in C3.06.09) | C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag; [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md) |
| R.020502-2 | Same constraint as R.020004-1 (its home, [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md)): outside "PD_HIGH on, `hclk_cal_core` on" a mailbox / HIGHRAM / HIFIACC / DMAC2 access reads 0 and loses stores silently (REC:T35) or may stall (clock-gated case: possible, open [U]); so every such access path on core A checks that state first and mailbox ISRs are masked before the cut | F.020502-8, -9, -10 | RAM ≈ 1 B · code ≈ 8 B per access path · cycles 2-3 per access · battery 0 [D] | silent zeros / lost commands; a stall in the clock-gated case [U] | SETTLED (forced by F.020502-8, -9) | C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag; C1.01.08 Mailbox: the doorbell between the cores |
| R.020502-3 | PWRDN_ST is the only completion signal: if it never reaches the requested value the domain's state is unknown (half-on), so the domain is safe to leave alone only with the "off" flag kept set and no PD_HIGH address touched again this boot (and the failure reported) | F.020502-2 | RAM 0 · code ≈ 12-20 B · cycles 0 unless it fails · battery 0 [D] | domain half-on; accesses read garbage or stall | SETTLED (forced by F.020502-2) | C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag; C10.05.01 The SoC fault catalogue |
| R.020502-4 | Same constraint as R.020004-4 (its home, [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md)): HIGHRAM loses everything within 10 ms off, so nothing that must survive or be diagnosed (locks, records, control-block mirrors, linked lists of a running stream) may live there | F.020502-7 | as R.020004-4 [D] | state lost on a power cycle of the domain or a core-B reset | SETTLED (forced by F.020502-7) | C2.01.01 The placement table: every region's bank, role and owner; C2.01.04 PMU-SRAM: one allocation |
| R.020502-5 | A core-B write crossing the bridge when core B is stopped or the domain cut can be torn, and nothing in the hardware marks it: a region written by core B is trustworthy after an unplanned stop only if a generation counter (or equivalent) proves it complete | § 3.1 (a) reason | RAM 4 B per region · code ≈ 16 B · cycles ≈ 2 per publish · battery 0 [D] | a half-written word read as valid | SETTLED (forced by F.020502-15 + § 3.1 (a)); the mechanism WORKING | C3.07.17 The kernel trusts no value written from the other core; C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help |
| R.020502-6 | PWRDN_CON has no mask and core B can reach it: core B could power its own domain (or, through other PMU bits, the player) off mid-transfer, so PD_HIGH's power, clocks and resets stay consistent only if core A is their sole writer | [A2.05.01 PMU registers, owners and status](01-registers.md) R.020501-1 | RAM 0 · code 0 · cycles 0 · battery 0 [D] | core B takes its own domain down mid-transfer | SETTLED (forced by F.020501-11, A2.00.03 F.020003-16) | [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020502-1 | PWRDN_ST never reaches the requested value (switch fault, brown-out) | R.020502-3 | - |
| E.020502-2 | Core B still running when PD_HIGH is cut | its in-flight writes to SYSRAM through the bridge may be torn; park first, then stop its DMA, then reset (§ 3.1 (a)-(c)) | T.02.183-W |
| E.020502-3 | DMAC1 channel with a HIGHRAM source while PD_HIGH goes off | the channel moves zeros or stalls on the bridge [U: core A's accesses were silent, REC:T35; DMA not tested] → step (b) | - |
| E.020502-4 | Mailbox access by a core-A interrupt handler during the off window | reads 0 / loses its command silently (REC:T35); step (d) flag + ISR masked | T.02.186-W; mailbox case in [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) |
| E.020502-5 | PD_HIGH found on at image entry | assume nothing about gates, domain or PLL; bring the domain to the wanted state through R.020502-1 | - |
| E.020502-6 | Power-off request while DMAC2 or core B is mid-transfer | undefined (no idle handshake); prevented by § 3.1 | - |
| E.020502-7 | Power-up without polling (stock) | works only because ≥ 5 µs pass before the first HIGHRAM access (F.020502-12; a too-early store would be lost silently) | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020502-1 | PD_HIGH off when nothing decodes (pause beyond ~1 min, stop, UI-only, before soft standby) | battery: removes core B + 384 KiB SRAM leakage + DMAC2/HIFIACC: 20-100 µW (F.020502-18) | RAM: a SYSRAM copy of core B's image if the fast reload is wanted · cycles: ≈ 6.4-8.2 ms reload by DMA at 48 MHz on resume (≈ 2.1-2.7 ms lower bound at T-144) + 36-84 µs start · break-even 0.05 s from a SYSRAM copy, 15-40 s from storage (§ 3.2) | medium (P_leak unmeasured) | R.020502-1, -4 | pending in C4.02.08 PD_HIGH policy |
| O.020502-2 | Between tracks: gate PD_HIGH clocks, keep the power | battery: 0.3-2 mW while core B idles at 100 MHz (less at T-144's lower points), contents kept | RAM 0 · code ≈ 8-16 B · cycles ≈ 2 pclk per gate write; ungate before the next access (R.020502-2) | medium | - | pending in C4.02.08 PD_HIGH policy |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020502-1 | HIGHRAM (lost anyway) and any SYSRAM word core B was writing (shared rings) | torn PD_HIGH cut | generation counter mismatch | discard core-B-written regions | R.020502-5; § 3.1 (a)-(c) |
| C.020502-2 | the in-flight transfer, the bus | PD_HIGH powered off while core B, DMAC2, HIFIACC or a core-A HIGHRAM access is in flight | silent in the measured case (zeros, lost stores: REC:T35); watchdog after a stall [U]; PWRDN_ST mismatch | reset | § 3.1 quiescence; poll with timeout |

## 8. Protection and security
Any principal that can store to PMU_PWRDN_CON (K3, a DMA descriptor reaching the PMU bus) can kill core B and make every later
unguarded access read 0 and lose its stores (or stall, clock-gated case [U]) (availability and integrity) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Defence: PMU never mapped for non-kernel code, DMA exclusion ([A2.05.01 PMU registers, owners and status](01-registers.md) R.020501-3), single
owner (R.020502-6), PWRDN_CON in the idle audit (detection, [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)). Core B, which runs hostile-file decoders, has no path to its own
power switch. Cost: zero beyond the kernel-only rule.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does INT_ST bit 6 follow core B's WFI? | T.02.183-W | core B alternates WFI (woken by mailbox) and a busy loop; core A samples bit 6 1,000 times per phase: 1 in WFI, 0 when busy | constant (it reflects only SLEEPDEEP or the flow) | whether step (a) can confirm "core B parked" in hardware |
| What does a HIGHRAM access do with PD_HIGH off? | T.02.186-W | partly answered by REC:T35 (one run): HIGHRAM0/1 stores and mailbox reads return, reads 0, stores lost, no fault, no reset; still open: HIFIACC, DMAC2 and DMA-master accesses, and repeats | a stall or a bus fault on a repeat | R.020502-2's failure mode; the mailbox variant is [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) |
| PD_HIGH leakage (the break-even input P_leak,HIGH) | energy register (C4.03.03 Paused and standby) | a measurable fall with PD_HIGH off | < 0.5 mA: not worth its code | O.020502-1 |



## 10. Cross-links
- Up: [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../../physics/01-cmos-and-logic/05-power-gating-and-retention.md) (power gating and retention), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains), [A2.05.01 PMU registers, owners and status](01-registers.md) (registers), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) (hang on a gated target).
- Down: C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag (core B power and PD_HIGH), C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) (core-B start sequence), C4.01.06 Quiesce path: what the kernel stops before a domain, a bank or the PLL changes under live masters (quiesce path), C4.05.01 State machine (power states).
- Sideways: [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) (mailbox routing and power), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](../08-dmac/02-dmac2.md) (DMAC2), [A2.25.03 HIFIACC failure, reset and residue](../25-hifiacc/03-failure-and-reset.md) (HIFIACC reset), C2.01.04 PMU-SRAM: one allocation (PMU-SRAM allocation), C10.03.01 Stuck bus: the access that never completes
  (stuck bus).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3, stock-V1.7.8, munix@8e4d7b4, REC:T35, REC:T22, REC:M3b.
