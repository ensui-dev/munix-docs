# A2.10.02 Watchdog: clocking

> A2.10.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what clock does the watchdog count, and what follows for clock changes and clock failures? **Answer:** it counts
**pclk_logic** = core A clock / 2^k (CLKSEL1[9:8]), not the crystal. Three consequences: (1) every core-clock or APB-divider change scales
the live timeout by the ratio of the clocks, so TORR must be re-armed *before* a pclk rise and *after* a pclk fall, each followed by a kick
(TORR loads only on restart); (2) in slow mode with APB /8 (24 MHz → 3 MHz pclk) the period grows ×8; (3) **clock death** (core A clock
or pclk stopped) stops the watchdog too: it cannot recover that class — only the external ~8 s Power cut does. Status: **SETTLED** ([V]
ch20.1 + CRU tree; proof of the ordering rule in § 3); clock death escaping the WDT confirmed by test CR1 when run.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021002-1 | The WDT counts pclk by itself (an APB block); kicks only through the bus | [V] | TRM-RKNanoD-1.0 ch20.1 |
| F.021002-2 | Counter clock = pclk_logic = core A clock / 2^k, k = CLKSEL1[9:8] | [V] | CRU ch3.7 |
| F.021002-3 | WDT timeout = 2^(16+TORR) / f_p: changes by 2^Δk on every APB divider change, and in proportion to every core-clock change | [V] [D] | TRM-RKNanoD-1.0 ch20.4 |
| F.021002-4 | TORR takes effect only at the next counter restart | [V] | TRM-RKNanoD-1.0 ch20.3-20.4 |
| F.021002-5 | Stock default gates turn pclk_wdt **off** at boot and hold its reset until the stock watchdog start | [V] | CRU defaults decode |
| F.021002-6 | Gating clk_sys_core (id 0x00) or pclk_logic (0x04), forcing the PLL output low while selected, or clocking core A from the USB PHY and suspending it stops pclk — and with it the WDT (it counts pclk) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** ⚠ **Can make the player unusable until reset:** with core A's clock or pclk stopped the watchdog stops too, so no watchdog restart comes. Holding Power for about 8 s cuts the power and restarts the player. | [V] [D] | TRM-RKNanoD-1.0 ch3.7 |
| F.021002-7 | The stock main-menu service rewrites TORR at run time | [V] | stock-V1.7.8 |



## 3. Derivation
**D1. Proof of the ordering rule.** Definitions: P = 2^(16+n)/f is the period for TORR n and pclk f; P_min is the shortest period that
never fires on a healthy system (the longest gap between health-checked kicks plus margin, C10.04.01); P_max is the longest period that
still recovers a hang in time. Assumption: the clock switch follows the kick within δ, with δ ≪ P. Let C be the counter value at the
switch; the remaining time is C/f. If f rises (f₂ > f₁), C/f₂ < C/f₁: the timeout shortens, so a spurious reset is possible unless n is
first raised so that 2^(16+n₂)/f₂ ≥ P_min, then kicked (TORR loads only on restart, F.021002-4), then f raised within δ. If f falls, the
timeout lengthens (safe against spurious resets, worse for detection), so n is lowered *after* the switch (then kicked) to bring P back
under P_max. Doing either the other way round breaks a bound **when that bound is tight** (P near P_min on a rise, near P_max on a fall);
with slack on both sides the order only matters for the window δ. ∎

**D2. Why the watchdog cannot catch clock death.** The counter decrements on pclk edges (F.021002-1); with pclk stopped (F.021002-6) CCVR
is frozen and no timeout ever occurs. ∎ [D]. Detection: none from the stopped core; the external 8 s Power cut is the only recovery (class
C in [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md)).

**D3. Slow-mode example.** Core at 24 MHz (slow mode), APB /8 → f_p = 3 MHz: the design's TORR 8 (0.67 s at 25 MHz, C-60) gives 2^24 / 3 MHz ≈ 5.6 s
— re-arm to TORR 5 (2^21 / 3 MHz ≈ 0.70 s) after the fall, back to 8 **before** the rise. T-144 example: pclk 36 MHz (PV-36) gives 0.47 s for
TORR 8 and 0.93 s for TORR 9; from pclk 24 MHz (core A 48 / ÷2) to 36 MHz the period shrinks by 1.5×, so TORR is raised before that rise.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021002-1 | The period 2^(16+TORR)/f_pclk shortens when pclk rises and lengthens when it falls, and TORR loads only at a kick: a pclk rise with the old TORR can fire a healthy system; a fall leaves a period too long to recover in time | D1 | 2 APB writes + 1 kick per clock change (≈ 6 pclk) [D] | spurious reset / weakened detection | SETTLED C-61 (raise before a rise, lower after a fall) | C10.04.01 watchdog period; B5.01.01 (re-arm inside door op 1) |
| R.021002-2 | The watchdog has no notion of the clock: after a pclk change its period is wrong until software re-derives TORR | D1; C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen | one callback per clock change [D] | period silently wrong after a change | SETTLED (forced by F.021002-1) | C3.03.05 clock-change notification |
| R.021002-3 | With pclk stopped the counter freezes: clock death (class C) is invisible to the watchdog; only the external 8 s power cut ends it | D2; [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) | 0 [D] | unrecoverable freeze | SETTLED (forced by D2) | C1.01.02 refusal list; C10.03.05 |
| R.021002-4 | A stopped or gated watchdog shows only as a CCVR that does not move relative to an independent time base (TIMER on the 24 MHz crystal) | F.021002-1; D2 | 2 timer reads + 1 CCVR read per idle check [D] | a stopped WDT goes unnoticed | SETTLED (forced by F.021002-1) | C10.04.03 blind spots |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.021002-1 | Frequency drop to 24 MHz slow mode with APB /8 (3 MHz) | period ×8 → re-arm after the fall (D3) | — |
| E.021002-2 | PLL factor change in slow mode (lock 62.5-375 µs) | the window is short against any period: no re-arm needed for the window itself; re-arm for the new steady clock | — |
| E.021002-3 | pclk_wdt gated by a stray CRU store | WDT stops silently | — |



## 6. Optimisations
None known beyond choosing TORR per clock level from a table at build time (no run-time computation).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021002-1 | hang protection | period scaled by a clock change without re-arm | TORR/clock shadow check | re-arm | R.021002-1 |

## 8. Protection and security
The WDT's clock and reset are CRU bits reachable by any native code (class S): a stray or hostile store stops it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: CRU owner table
+ cross-check; residual: detection only.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| CR1: gate clk_sys_core with the WDT armed — does the WDT stop when its clock stops? | T.02.150-W (home [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) | player frozen until the 8 s cut ⚠ **Can make the player unusable until reset:** holding Power for about 8 s cuts the power and restarts the player. | WDT reset after its period | class C vs B |



## 10. Cross-links
- Up: [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) (clock domains), [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) (clock tree), [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) (clock-death ids).
- Down: C10.02.02 Clock death (clock death), C10.04.03 Watchdog blind spots (watchdog blind spots), C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen (clock-change notification).
- Sideways: [A2.10.01 Watchdog: registers and modes](01-registers-and-modes.md), [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) (frequency-change procedure).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8.
