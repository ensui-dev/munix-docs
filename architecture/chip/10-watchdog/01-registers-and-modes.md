# A2.10.01 Watchdog: registers and modes

> A2.10.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the RKNanoD's watchdog, how is it programmed, how does it fail, and how must the kernel use it? **Answer:** one
chip-global Synopsys DW_apb_wdt at 0x4012_0000: a 32-bit down-counter on **pclk**, period 2^(16+TOP) pclk (TORR), a restart key (write
0x76 to CRR), and two modes — reset on the first timeout (RMOD = 0) or interrupt first (line 8) then reset on the second (RMOD = 1). TORR
takes effect only at the next kick. There is no lock key on CR/TORR, no window mode and no reset-cause latch; whether CR.EN can be cleared
once set is open (WD2). Either core can kick, configure or stop it (gating pclk_wdt or holding its reset stops it). What the hardware forces on its user:
the interrupt-first mode is the only way to get a last word before the reset; a kick certifies only that the kicking code ran; CCVR must be
seen to move (a gated or held watchdog reads frozen); the period scales with pclk, so it must be raised **before** a pclk rise and lowered
after a fall; there is no off switch to rely on. The design that uses it (kicked by the health path from idle **and** from the timer path,
both behind one health check, C-33; the start stage arms it early with a long period, the kernel tightens it) lives in C10.04 and C1.01.09. Status: registers **SETTLED** [V TRM ch20];
WD2, WD4 **[U]**; usage rules **WORKING**.

## 2. Facts
**Device results that bound every "stall" statement below: three cases, kept apart.** (1) **Power off:** core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH **off**, also with its clock off, came back 7/7: reads gave 0, stores were lost, no bus fault, no reset, so no hang (REC:T35 2027-01-01, one run). (2) **An APB block with its pclk gated:** a store (I2C0 CLKDIV) was lost silently and the read gave the old value, no stall (REC:T22 2027-01-01, one run); this shows no stall for that APB case only. (3) **The core-B side powered with its clock gated** (PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state (run 2: HIGHRAM stores never completed and the watchdog reset the player); T35 did not test it, so neither T35 nor T22 refutes or supersedes them; open until T.02.284-W / T.A2.111-W / T.B3.020-D. Stalls below are [U] on that footing. The constraint that holds in all three cases: **a missing power-on or clock never shows up as a fault (it looks like zeros, the old value or, in case 3, possibly a stall), so every set-up is proven by reading back a known non-zero or changed value.**

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021001-1 | Base 0x4012_0000, 64 KiB slot, registers 0x00-0x14; TRM ch20, fig. 20-2 operation flow; IP Synopsys DesignWare DW_apb_wdt (register names, 0x76 restart key, TOP table) | [V] [S] | TRM-RKNanoD-1.0 ch20.4.1 · EXT Linux dw_wdt driver (names only) |
| F.021001-2 | A 32-bit down-counter on pclk. At zero: RMOD = 0 asserts the system reset; RMOD = 1 raises wdt_int, wraps, counts again, and resets on the second zero if the interrupt was not cleared | [V] | TRM-RKNanoD-1.0 ch20.3 |
| F.021001-3 | Kick = write 0x76 to CRR; it also clears the interrupt | [V] | TRM-RKNanoD-1.0 ch20.4 |
| F.021001-4 | CR (0x00), reset 0x0000_000A: bits 4:2 reset pulse length 2^(n+1) pclk (reset 2 = 8 pclk), bit 1 resp_mode (1 = interrupt first; reset 1), bit 0 wdt_en | [V] | TRM-RKNanoD-1.0 ch20.4 |
| F.021001-5 | TORR (0x04), reset 0: bits 3:0 TOP: period 2^(16+n) − 1 pclk; **takes effect at the next kick** ("only after the next counter restart") | [V] | TRM-RKNanoD-1.0 ch20.3-20.4 |
| F.021001-6 | CCVR (0x08): current count, coherent read; CRR (0x0C): write 0x76 to restart, reads 0; STAT (0x10) bit 0 interrupt active; EOI (0x14) bit 0: **read** clears the interrupt without restarting | [V] | TRM-RKNanoD-1.0 ch20.4 |
| F.021001-7 | Absent: a lock/unlock key for CR/TORR (unlike many vendor watchdogs), a window mode, a reset-cause latch | [V] | TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.021001-8 | Whether wdt_en can be cleared once set is not stated; DW_apb_wdt normally cannot (a build option: enable cannot be cleared after set); Linux's dw_wdt stops it by resetting the block | [U] [S] | Linux dw_wdt |
| F.021001-9 | Line 8, level; cleared by reading EOI or by a kick; which cores can take line 8 is unknown (SM1); no DMA | [V] [U] | — |
| F.021001-10 | One instance, chip-global: either core can kick, configure or stop it; stoppable by gating pclk_wdt (CLKGATE8 bit 15, id 0x8F) or holding its soft reset (SOFTRST1 bit 15, id 0x1F) | [V] | TRM-RKNanoD-1.0 ch3.7 |
| F.021001-11 | Name typos in the TRM: "rst_pluse_lenth"; CRR listed as "W1C" though it is a key register | [V] | TRM-RKNanoD-1.0 |
| F.021001-12 | A kick that lands exactly at zero generates no interrupt | [V] | TRM-RKNanoD-1.0 ch20.3 |
| F.021001-13 | The stock watchdog start (called from the stock start routine) first writes TORR 13 and a CR with a 64-pclk reset pulse, interrupt-first mode and EN clear, kicks, then sets EN by a read-modify-write of CR; TORR 13 → 2^29 pclk ≈ 10.7 s at the 50 MHz boot APB, ≈ 21 s to reset; the stock watchdog handler (IRQ 8) prints a short message (after clearing remap, [A2.10.03 Watchdog: what its reset resets and keeps](03-reset-scope.md)); the stock watchdog kick has ~60 callers, including inside long loops (the stock core-B start's 200,000-poll wait, library scan, thumbnail decode); the stock main-menu service rewrites TORR at run time; the stock watchdog stop (the stock reboot routine and the stock power-down routine) clears CR.EN by RMW **and** gates pclk_wdt (so stock never tested whether EN is clearable) | [V] | stock-V1.7.8 |
| F.021001-14 | WD1 answered: stock does enable the watchdog although its first CR write has EN clear — the stock watchdog start sets EN by the RMW after it | [V] | stock-V1.7.8 |
| F.021001-15 | MUNIX: gate on, reset released, TORR set (TORR 9, from the kernel's system start), kick, interrupt-first mode; kicked by the idle task (checked at most every 50 ms) **and** at the expiry of the `wd_wake` timer, each time only while every critical task is on time (`k_wd_all_ok`): a user task that hogs the CPU starves idle but does not reset a healthy system. An interrupt storm or a kernel spin masks both paths. Gaps: no CCVR progress check after start; no re-arm hook on APB changes in code (**MUNIX, not fixed**) | [V] | munix@8e4d7b4:soc/rknanod/kport/ktime.c:88-97 · munix@8e4d7b4:kernel/src/sched.c:325-340, 570-580 · munix@8e4d7b4:soc/rknanod/system/system.c:113 |
| F.021001-16 | Kick cost: one APB store ≈ 80 ns | [M] [D] | REC:T10 |



## 3. Derivation
**D1. Period and choice.** T = 2^(16+n) / f_p; reset in interrupt-first mode after 2T [V ch20.3; D]. From below:
T > max over critical tasks i of (T_i + R_i) + R_idle (T_i check-in period, R_i worst response, R_idle idle task's worst delay); with a
critical period of 500 ms [M M2] and R ≤ 100 ms, T ≥ ~0.7 s. From above: a hung player should recover before the listener gives up (~3 s).
The design uses **TORR 8 at pclk 24-25 MHz: warning 0.67-0.70 s, reset 1.34-1.40 s** (C-60); munix@8e4d7b4 uses TORR 9 (1.34 s warning at 25 MHz). Reset mode (RMOD = 0) in risky windows halves the wait. At T-144 with pclk 36 MHz (PV-36) TORR 8 gives 0.47 s and TORR 9 0.93 s: the period must be re-derived for the new pclk. Music gap after a
hang = 2T + t_boot + t_resume; measured resume 0.72 s after a controlled reboot [E M11a]; with T = 0.7 s ≈ 2.2 s; after a fault without a
watchdog wait ≈ 0.7-1 s [E]. Table (periods; reset after twice that in RMOD 1):

| TORR | 2^(16+n) | f_p 25 MHz (200/8) | f_p 24 MHz (48/2) | f_p 50 MHz |
|---|---|---|---|---|
| 8 | 16.8 M | 0.67 s | 0.70 s | 0.34 s |
| 10 | 67.1 M | 2.68 s | 2.80 s | 1.34 s |
| 11 | 134 M | 5.37 s | 5.59 s | 2.68 s |
| 13 | 537 M | 21.5 s | 22.4 s | 10.7 s |

**D2. What a kick certifies.** A kick asserts only that the kicking code ran and chose to kick. Kicking behind a health check that
every critical task checked in on time (`k_wd_all_ok`) certifies the system tasks, whichever context issues it: from the idle task, and
from the timer path (C-33: a CPU-hungry app starves idle, but a healthy system must not be reset; the app is ended by its time budget
instead). What masks both paths: an interrupt storm at or above the timer's priority, a kernel spin with interrupts masked, a fault
loop. A kick from core B, or an unconditional kick inside a loop (as stock does), certifies only that that loop runs: a hang elsewhere, or a
loop that never ends, is never caught. ∎

**D3. Classifying a hang without a cause register.** Claim: if the WDT resets and the PMU-SRAM record holds no pre-warning entry,
then for the whole of T the pre-warning handler could not run or could not finish its record. Assumptions, all needed: the WDT IRQ has
the highest **configurable** priority (HardFault, NMI and the reset are above any configurable level); the handler's WCET (entry + record
written) is below T; PMU-SRAM survives the WDT reset [M M2]. The cases that give "no entry": (a) a core stalled in an AHB data phase
(under AHB-Lite the current transfer cannot be abandoned: HREADY low extends it indefinitely [V AMBA 3 AHB-Lite]) — its one possible
trigger on this chip is open: PD_HIGH on with `hclk_cal_core` gated, the state of REC:M3's hanging images (REC:T35 2027-01-01: PD_HIGH-off accesses complete with zeros; REC:T22: a gated APB store is lost
silently; neither tested that case); (b) a locked-up core (executes nothing); (c) PRIMASK,
FAULTMASK or BASEPRI masking it for ≥ T; (d) execution at a priority ≥ the WDT IRQ for ≥ T: HardFault or NMI spinning, a same-priority ISR
loop; (e) a handler that started but had not finished its PMU-SRAM write before the second timeout. So "no entry" means (b)-(e) or the
unconfirmed (a), not "stalled" alone. ∎ (Classification home [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md).)

**D4. Why CCVR must be seen to move.** A watchdog that is gated, held in reset or (if WD2 refutes) disabled reads a frozen CCVR; nothing
else in hardware reports it (class S). Two CCVR reads ≥ 10 µs apart after start, and a comparison at every idle kick, prove pclk and
enable.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021001-1 | Only the interrupt-first mode (RMOD = 1) gives software a last chance before the reset (one ISR, at the first timeout); in reset mode (RMOD = 0) the reset comes at the first timeout with no record | D3; F.021001-2 | one ISR (≈ 50-200 cycles to write the record) per pre-warning [D] | no crash record | SETTLED (forced by F.021001-2) | C10.04.02 pre-warning duties |
| R.021001-2 | A kick certifies only that the kicking code ran; a kick issued behind a health check of every critical task certifies the system tasks from any context (idle or timer path, C-33); a kick from core B or an unconditional kick in a loop certifies nothing beyond that loop | D2 | one health check every ≤ 50 ms (≈ 1-2 % of core A at 200 MHz before the pacing; ≈ 0.1 % after) [D] | hangs hidden | SETTLED C-33 (idle + timer path) | C10.04.01 watchdog period design; C1.01.09 watchdog contract |
| R.021001-3 | A watchdog that is gated, held in reset or (if WD2 refutes) disabled reads a frozen CCVR, and TORR/CR can be changed by any store, a stray one included (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): only a moving CCVR and a shadow compare show it is alive | D4 | 2 CCVR reads after start + 3 loads per kick [D] | silent protection loss | SETTLED (forced by D4) | C10.04.01; C1.01.09 |
| R.021001-4 | One store to CLKGATE8 bit 15 or SOFTRST1 bit 15 stops the watchdog (no lock key, no privilege check) **MUNIX, not fixed**, so its gate and reset belong to the CRU owner only | F.021001-10 | 0 [D] | watchdog stopped by one store | SETTLED (forced by F.021001-10) | B5.00.03 (no operation gates it); C1.01.02 refusal list |
| R.021001-5 | TORR takes effect only at the next kick, and gate/reset order matters: gate on → reset released → TORR → CR → kick → CCVR check | F.021001-5; D4 | ≈ 6 APB writes at start [D] | period not applied; unnoticed dead WDT | SETTLED (forced by F.021001-5) | B3.02.08 first set-up: watchdog and timers (the start stage arms it early with a long period) |
| R.021001-6 | The period is 2^(16+TORR)/f_pclk: it must exceed the longest legitimate gap between health-checked kicks (T ≥ ≈ 0.7 s with a 500 ms critical period) and should recover a hang before the listener gives up (reset ≤ ≈ 3 s) | D1 | 0 [D] | false resets / slow recovery | SETTLED C-60 (v1 TORR 8 at 24-25 MHz) | C10.04.01 |
| R.021001-7 | The watchdog has no usable off switch (C-68): long operations must be bounded and let the health path kick, never be protected by disabling it | F.021001-8 | 0 [D] | unprotected windows | SETTLED C-68 | C10.04.01; B5.01.15 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.021001-1 | Bus stall on a gated/powered-off slave (possible trigger, open: PD_HIGH on with `hclk_cal_core` gated, REC:M3 run 2; PD_HIGH off, REC:T35, and a gated APB block, REC:T22, completed silently) | core frozen; WDT still counts (pclk alive) → reset [M M3 run 2] | — |
| E.021001-2 | Interrupt storm | idle never runs → no kick → reset | — |
| E.021001-3 | Pre-warning ISR itself hangs (on the stalled bus) | second timeout resets anyway | — |
| E.021001-4 | Kick exactly at zero | no interrupt generated; harmless | — |
| E.021001-5 | Long legitimate operation (flash erase wait, big copy) | bounded and yielding; never disable the WDT | — |
| E.021001-6 | Core B hangs | WDT unaffected; core A's heartbeat check restarts core B | C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help |
| E.021001-7 | Clock death (class C) | WDT cannot recover (no pclk); only the 8 s cut | CR1 ([A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.021001-1 | Interrupt-first mode gives a crash record for one ISR; reset mode halves recovery; switch per phase | diagnosis / faster recovery | one CR write per phase switch (CR written once is the rule, so a phase switch means a documented exception) | medium | R.021001-1 | pending in C10.04.01 (mode per phase) |
| O.021001-2 | Kick only from idle | no extra kicks, no extra cost | none | high | — | rejected by C10.04.01 (C-33: idle and the timer path both kick behind one health check) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021001-1 | a storage write in flight | watchdog reset tears it | next boot's consistency checks | crash-consistent formats | write paths crash-consistent; "reset at any instruction" is a normal event |
| C.021001-2 | boot path | watchdog reset inside a SYS_REG3 marker window | — | another reset | marker written last, immediately before the planned reset ([A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md)) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). |

## 8. Protection and security
Dangerous rows: CRR = 0x76 from a wrong context hides a hang forever (no hardware detection; defence R.021001-2); CR.EN = 0
(if clearable), gate 0x8F, reset 0x1F → silent protection loss (CCVR check, CRU owner table); TORR = 15 → 2^31 pclk ≈ 43 s at 50 MHz,
172 s at 12.5 MHz (read-back at each kick); TORR = 0 + kick → 65,535 pclk = 2.6 ms at 25 MHz, resets during any long critical section
(boot counter detects loops); CR bit 1 = 0 → reset on the first timeout, the pre-warning crash record never runs (read-back); CR bits 4:2
harmless (the CRU stretches resets anyway); a CLKSEL1 change scales the period by 2^Δk ([A2.10.02 Watchdog: clocking](02-clocking.md)). Any code reaching 0x4012_0000
can disable protection, kick forever or force a reset by TORR = 0 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); a forced reset is also a path to act on a planted SYS_REG3 marker
([A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md)). Core B must not be able to kick: a hung core A kicked by a healthy (or hostile) core B defeats the watchdog — core B's
health is supervised by core A's heartbeat, not by the WDT. The WDT is not an independent watchdog against native attackers (any code can reach it); the external
8 s cut is ([A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md)).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| WD2: can CR.EN be cleared once set? Start the WDT (TORR 13), write CR with EN = 0, read CR and CCVR twice 1 ms apart | T.02.300-D | EN stays 1, CCVR keeps falling | EN reads 0 and CCVR stops (EN is clearable: software can disable the watchdog with one store; add to the dangerous set) | class S membership; R.021001-7 |
| WD4: can core B kick or configure the WDT? Core B writes CRR = 0x76 while core A watches CCVR | T.02.301-D | CCVR jumps back up (no per-core restriction) | no effect | core-B kick exclusion is software-only or free |
| Which cores take line 8? | T.02.056-W ([A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md)) | | | |



## 10. Cross-links
- Up: [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (line 8), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival), [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) (clock death).
- Down: C10.04.01 Watchdog period design (period design), C10.04.02 Watchdog pre-warning duties and re-arming (pre-warning duties), C10.04.03 Watchdog blind spots (blind spots), C3.04.02 Watchdog feed: health checks, from the idle path and the timer path (watchdog feed), [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md) (classification).
- Sideways: [A2.10.02 Watchdog: clocking](02-clocking.md) (clocking), [A2.10.03 Watchdog: what its reset resets and keeps](03-reset-scope.md) (reset scope), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, munix@8e4d7b4, REC:T10, REC:T22 2027-01-01, REC:T35 2027-01-01, REC:M3.
