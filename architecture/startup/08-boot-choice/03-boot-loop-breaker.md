# B6.00.03 The boot-loop breaker

> B6.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: a running image that crashes at every boot (a hostile or damaged input, a bad store, a defect found after acceptance) is never left
by the loader; how does the player get out of the loop, without a clock that survives the reset and without being outrun by a slow loop?
Answer: the start stage keeps a **breaker count** in its attempt pair: it counts consecutive unclean boots (B6.00.02) with **no healthy run in
between**. A run is healthy when the kernel has written HEALTHY into the breadcrumb: uptime ≥ T_min **and** the firmware has declared its boot
milestone, which it may declare only after every input it reads automatically at boot has been consumed once. So no time has to survive the
reset, and a loop of any period is counted. **3 consecutive unhealthy unclean boots ⇒ safe mode** (B6.00.05); **5 ⇒ the minimal path that
shows how to reach the loader**. In an update trial the trial's roll-back takes precedence over safe mode. Status: WORKING; whether a flash
mark is needed for watchdog resets that power the player off waits on T.12.008-W; the watchdog is measured to keep GPIO2's levels (POWERHOLD
stays high) and PMU_SYS_REG0-2, so the expected answer is "reboots" and the mark is probably not needed.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120304-1 | A run-time crash never triggers the loader's FW2 fallback (no watchdog, no boot counter in the loader) | [V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120304-3 | Today the firmware reads `system_last` at start and starts paused after an abnormal end (or on the first boot after a power loss); no breaker acts on the evidence, and every fault in a service is a reset, so a file that crashes a service at boot can loop | [V MUNIX@8e4d7b4 products/ap30-player/main.c:345; soc/rknanod/system/system.c:27-32, :49-52] | MUNIX@8e4d7b4 |
| F.120304-4 | An earlier merged defence: skip card work once after a fault, corruption or watchdog end, resume paused, plus a constant start limit at every start; ≈ 30-50 B [D estimate] | [D] | — |
| F.120304-6 | If an image cannot even reach safe mode, the only way out is D-pad Right + a computer (B2.00.05) | [D] | — |
| F.120304-7 | PMU-SRAM is writable by native code, so a forged breadcrumb can claim a clean reset | [D] | — |
| F.B60003-1 | TIMER1 is reset by the watchdog reset; the RTC needs I2C (not up at the count) and may be invalid after a cell fault (VL = 1): no wall clock is available to the start stage across a reset | [V TRM-RKNANOD-V1.0 ch3.7, timer chapter; S rel PCF8563-NXP-Rev11.1 VL bit] | TRM-RKNANOD-V1.0 |
| F.B60003-2 | A deterministic boot loop comes from an input that is the same at every boot: settings, a kept theme or font on the internal volume, an index, a card file reached by an automatic scan, a resume point | [D] | — |
| F.B60003-3 | Each breaker count costs one PMU-SRAM write of the attempt pair per boot (≈ 16 B + CRC, two copies) | [D] | — |

## 3. Derivation
**Claim 1: count by milestone, not by time.** With no wall clock across a reset (F.B60003-1), a window like "3 in 60 s" cannot be evaluated,
and a loop whose period exceeds the window (a crash reached after a minute) is never counted. Instead each run records whether it became
healthy. The start stage, at entry: class unclean and the last run not HEALTHY → count += 1; last run HEALTHY → count := 1 if unclean else 0;
class clean → count := 0 [D]. No clock survives the reset; every loop of any period adds 1 per boot.

**Claim 2: HEALTHY must mean "every automatic boot input was consumed once".** A loop needs a trigger that recurs without a user: by
F.B60003-2 that is an input read automatically at boot. If HEALTHY is written only after the firmware declares that it has consumed all of them
once (its milestone) and after uptime ≥ T_min, a crash caused by a boot input always happens before HEALTHY and is counted; a crash after
HEALTHY needs a new trigger (a user action, a new file) and is not a boot loop [D]. The milestone is a generic call with no firmware meaning in
the kernel (the firmware names the point; the kernel enforces T_min). A firmware that resumes playback by itself must declare the milestone
only after the resumed stream's first decode. T_min ≥ the slowest hang detection, 2P + t_boot (≈ 2.2 s at today's period, ≈ 6 s with the
start-up's long period), so that a hang just before the milestone is still counted: T_min = 10 s [D, with margin].

**Claim 3: thresholds from rates, not from taste.** Let p be the probability that one boot ends unclean for a reason that will not repeat (an
ESD event, a spurious fault) [U, assumed ≤ 10⁻² → T.B6.005-D]. False safe-mode entry needs N consecutive unhealthy unclean boots: p^N. N = 3
gives ≤ 10⁻⁶ per boot sequence; N = 2 only 10⁻⁴. So **N_safe = 3** [D]. Safe mode itself gets two chances (one spurious failure tolerated)
before the breaker decides that the cause is not in any skipped input: **N_stuck = N_safe + 2 = 5**, at which the start stage takes the minimal
path (no firmware; a fixed screen through the door's panel sequence with the recovery instructions, or the give-up path if the door fails)
[D]. Time to safe mode = 3 × (boot + time to crash): ≈ 3 s for a crash at start, ≈ 20 s for a hang caught by the start-up's watchdog, ≈ 3.5 min
for a crash after a 70 s scan [D].

**Claim 4: in an update trial the roll-back wins.** A trial image counts attempts until it accepts itself (B6.00.04). If the breaker chose safe
mode inside a trial, safe mode could accept the trial (its criteria can be met there) or block the roll-back. So while TRIAL is set the breaker
does not select safe mode; the attempt counter's roll-back is the safe path, and safe mode never accepts a trial (B6.00.05) [D].

**Claim 5: the battery case.** A watchdog reset on battery was feared to power the player off (B6.00.01): PMU-SRAM would be lost and the next
boot would be POWER_ON, count 0, so a loop whose hang ends in "off" would be invisible. The watchdog keeps GPIO2's levels, so POWERHOLD stays
high, and it keeps PMU_SYS_REG0-2 (both measured, REC:T40): the expected result of T.12.008-W is a reboot with the evidence intact. If T.12.008-W shows "off", a **boot-in-progress mark** on flash closes it: the kernel
writes one sector in MUNIX's own area when the boot starts (after PLAYON has been read released, never while a key held since boot is down)
and clears it at HEALTHY; the start stage reads it (it reads the flash anyway): a set mark with a POWER_ON class counts as unclean. Cost: one
sector write per boot (≈ 3,650 per year at 10 boots a day, against 100 K cycles with the SD NAND's own wear levelling) and ≈ 2-5 ms [D]. Until
then the mark is not built (PENDING T.12.008-W).

**Claim 6: a forged breadcrumb can only stop the breaker, not harm.** Forging HEALTHY resets the count (availability only); no safety limit
depends on it (F.120304-7; C7.09.02) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120304-1 | Breaker count ≥ N_safe = 3 consecutive unclean boots with no HEALTHY run between ⇒ the start stage sets SAFE_MODE_REQ (B6.00.05) | Claims 1-3 | 2 B in the attempt pair · ≈ 40 B · one pair write per boot · 0 | endless crash loop | WORKING |
| R.120304-2 | Count ≥ N_stuck = 5 ⇒ the minimal path: no firmware; a fixed recovery screen through the door (cable in, D-pad Right, Power about 8 s) or the give-up path of B4.00.03 | Claim 3 | one fixed picture or text table in the image · ≈ 60 B · 0 · 0 | no way out shown | WORKING |
| R.120304-4 | Safe mode offers "restore the previous version" when a valid roll-back copy exists, subject to the security floor (B6.00.05 R.B60005-3) | B6.00.05 | see B6.00.05 | a false-accepted update cannot be undone on the device | WORKING |
| R.120304-5 | The count is written before any storage, card, resume or app work | Claim 1 | 0 · 0 · the pair write early in the start stage · 0 | a loop not counted | WORKING |
| R.B60003-1 | HEALTHY is written by the kernel once uptime ≥ T_min = 10 s and the firmware has declared its boot milestone; the firmware declares it only after every input it reads automatically at boot was consumed once | Claim 2 | ≈ 4 B breadcrumb · ≈ 30 B kernel + one call · 0 · 0 | a slow loop outruns the breaker | WORKING |
| R.B60003-2 | While TRIAL is set the breaker never selects safe mode; the attempt counter's roll-back is taken instead | Claim 4 | 0 · one test · 0 · 0 | a failed trial accepted in safe mode, or the roll-back blocked | WORKING |
| R.B60003-3 | If T.12.008-W shows that a watchdog reset on battery powers the player off: a boot-in-progress mark on flash (set at boot after PLAYON release, cleared at HEALTHY) counts a POWER_ON boot as unclean | Claim 5 | 0 · ≈ 80 B kernel + ≈ 20 B start stage · one sector write per boot ≈ 2-5 ms · ≈ 0.01 mAh per boot [D] | a loop that ends in "off" every time is invisible | PENDING T.12.008-W |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120304-1 | a file on the card crashes the library scan at every boot | the 3rd unhealthy unclean boot selects safe mode, which skips card work (B6.00.05); the owner can remove the card | T.12.022-E |
| E.120304-2 | an update passed acceptance but crashes later at every boot (home: E.120501-3 in C6.10.01) | safe mode offers the roll-back, subject to the floor | T.12.022-E |
| E.120304-3 | repeated power cuts from a failing battery contact (no crash) | POWER_ON boots are not counted; a cut that keeps SRAM is POWER_ON by the short-cut rule (B6.00.02 Claim 4); residual: a watchdog reset that becomes a power-off (R.B60003-3) | T.01.804-W |
| E.120304-4 | a hostile native app forges a clean breadcrumb (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | the breaker may be bypassed (availability); native apps from storage do not start today (only VM apps do) | T.B6.006-E |
| E.B60003-1 | a crash reached 70 s into a library build, at every boot | counted at every boot (no HEALTHY before the scan finished); safe mode at the 3rd | T.12.022-E (extended with a file reached at 70 s) |
| E.B60003-2 | an internal font, theme or index that crashes its reader at every boot | counted; safe mode uses only image resources (B6.00.05) | T.12.022-E (extended with a crashing internal font) |
| E.B60003-3 | the kernel itself crashes before the milestone at every boot (a defect, not data) | safe mode crashes too; at count 5 the minimal path; if that fails, the computer path | T.B6.006-E |
| E.B60003-4 | seven planned restarts in a row, each shorter than T_min | planned resets are clean: not counted | T.B6.002-E |

## 6. Optimisations
None beyond the thresholds: the breaker costs one PMU-SRAM pair write per boot (≈ 30 stores) and a few compares.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120304-1 | a store whose content crashes its reader at boot | hostile or damaged data (**MUNIX, not fixed**) | the loop itself (count) | safe mode skips it; degraded mode of that store (C6.06.07) | total readers (C6.02.04) |
| C.B60003-1 | the attempt pair holding the count | torn write, wild store | magic + CRC per copy | the other copy; both bad → count from 0 (at worst one more round of 3) | two copies in the PMU-SRAM block (2 × 16 B beside the breadcrumbs, B4.00.01 Claim 4) |

## 8. Protection and security
The breaker limits a hostile file that crashes a parser (attacker class K1, the card) to a bounded number of boots (**MUNIX, not fixed**): availability, by detection
and degradation, not prevention. Safe mode's input list (B6.00.05) closes the persistent variants (a kept theme or internal font that crashes at
every boot). It cannot stop a native-code attacker who forges the breadcrumb (Claim 6; **app from storage: not reachable · native app built into the image: MUNIX, not fixed**).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Breaker in the emulator: a file that faults a service at boot; a file reached at 70 s; a crashing (not hanging) internal font | T.12.022-E (extended) | safe mode at the 3rd unhealthy boot in each case | the loop continues | R.120304-1, R.B60003-1 |
| Spurious unclean-boot rate on the device | T.B6.005-D: count unclean classes over the device test campaigns without injected faults | p ≤ 10⁻² | higher (raise N_safe) | Claim 3 |
| Forged breadcrumb and kernel defect loops | T.B6.006-E | forged: loop continues (accepted); defect: minimal path at count 5 | a path that loops without bound | E.120304-4, E.B60003-3 |
| Watchdog reset on battery | T.12.008-W | reboots (GPIO2 kept, REC:T40): R.B60003-3 dropped | off: R.B60003-3 built | R.B60003-3 |
| A manual safe-mode gesture after the start screen | none until a gesture is decided | — | — | open decision (a safe-mode gesture) |

## 10. Cross-links
- [B6.00.02 Reading the evidence and classifying the last reset](02-classification.md) — which classes count.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](04-attempt-counter-and-slot-switch.md) — the counter for failures before main is good, and the trial's roll-back.
- [B6.00.05 Safe-mode entry: when start-up chooses it, and what is skipped](05-safe-mode-entry.md) — what the start stage skips once SAFE_MODE_REQ is set.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](../05-handover-record/03-failure-policy-and-end-state.md) — the give-up path used at the end.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — where HEALTHY is written.
- C10.08.02 Safe mode as a kernel state: what runs, what is refused, how each event is handled, how it ends — safe mode as a state, its exits.
- C6.02.08 Scan bounds: folder caps, time budgets, boot-loop files — boot-time scans that the milestone must cover.
- C7.09.02 Start limit mechanism: the start clamp and the crash flag — the limit that applies at every start, independent of the breaker.
- D1.00.01 Start cap and wait for Play: the values, and what counts as a start — the firmware policy formerly stated here.
- [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../02-loader/05-recovery-path.md) — the way out the minimal path names.

## 11. Sources
### Public sources
AP30-LOADER-STUDY; TRM-RKNANOD-V1.0 (ch3.7, timers); PCF8563-NXP-Rev11.1 ([S rel], VL bit); TM3F-V1.5 (100 K P/E with ECC);
MUNIX@8e4d7b4 (products/ap30-player/main.c, soc/rknanod/system/system.c); AP30-RECOVERY-RECORDS (REC:T40).
