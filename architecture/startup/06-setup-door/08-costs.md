# B5.00.08 What the door costs: per call, in bytes, in audit time, and whose budget pays

> B5.00.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: what does the door cost in cycles per call, in RAM and code, in audit time and energy, and which budget pays?
Answer: a direct call through the table costs **≈ 20-40 cycles** (≈ 0.14-0.28 µs at 144 MHz): 8-10 for the table load and branch, 5-30 for
argument checks. Moving the set-up code out of the kernel is **byte-neutral** (the same code, elsewhere); the door adds **≈ 0.4-0.6 KB**
(header, entry table, argument checks, a busy flag, a per-operation CRC table) plus ≈ 0.1 KB for the chip-sequence runner. Integrity
costs **≈ 0.39 ms per 10 s** of idle audit (≈ 0.004 % of core A) and ≈ 23 µs before each rare heavy operation. All of it is charged to the
**start-up budget** (the door's resident block), reported by the builder on every build; every byte figure is an estimate until the kernel's code ledger exists. The room question is decided against the kernel's and start-up's own budgets, never against the
firmware's free bytes. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50008-1 | A literal load, a table load, BLX and return cost ≈ 8-10 cycles on Cortex-M3 with zero wait states; SYSRAM at ≤ 144 MHz runs without the response cycle (single-cycle) | [V CM3-TRM-r2p0-DDI0337 ch18 instruction timing; D] | CM3-TRM-r2p0-DDI0337 |
| F.B50008-2 | CRC-32 by table ≈ 11 cycles per byte | [D] | AP30-INTEGRITY-NOTES |
| F.B50008-3 | Candidate operation code in today's build ≈ 5.5 KB (≈ 1.5 KB once-only first set-up + ≈ 4.0 KB re-set-up) (symbol sizes of the build measured for the start-up study, 2027-01-01) | [M nm] | MUNIX-BUILD-SIZES-2027-01 |
| F.B50008-4 | The earlier single figure "288 B free in the base" measured the player image's code region against a firmware buffer's position; it is not a kernel or start-up budget | [D] | F2.00.01 |

## 3. Derivation
**Claim 1 (per call).** Table dispatch ≈ 8-10 cycles (F.B50008-1); argument checks against constant tables ≈ 5-30 cycles depending on the
operation (a range check for DOOR-2, a pin-owner lookup for DOOR-10, a point-table match for DOOR-1); total ≈ 20-40 cycles ≈ 0.14-0.28 µs at
144 MHz (0.1-0.2 µs at 200 MHz). Against the work each operation does, the share is ≈ 0.3-1.3 % for DOOR-1 (0.14-0.28 µs against a 21-53.5 µs relock, B5.01.01 Claim 6), ≈ 1-3 % of today's
10.4-11.9 µs divider path and ≈ 10-50 % of the proposed 0.55-1.4 µs divider switch for DOOR-2 (those figures include the check and the call, B5.01.02 Claim 2), ≈ 50 % of one masked store for DOOR-10/11 (rare calls).
A DOOR-2 switch therefore costs ≈ 0.55-1.4 µs in all (0.55-0.74 µs under PV-36), still ≈ 10× less than today's 10.4-11.9 µs [D].

**Claim 2 (bytes).** Header ≈ 36 B; entry table 4 B × 17 = 68 B; argument checks ≈ 10-20 B × 17 = 170-340 B; busy flag and dispatcher
≈ 60 B; per-operation CRC table ≈ 8 B × 17 = 136 B: **≈ 0.47-0.64 KB** (17 operations, B5.00.01 § 3.1); the chip-sequence runner ≈ 0.1 KB (DOOR-8). The operations'
code itself (≈ 5.5 KB, F.B50008-3) leaves the kernel, so the kernel shrinks by the same amount; the net across start-up + kernel is
+0.4-0.6 KB [D].

**Claim 3 (integrity time).** The idle audit computes the block's CRC every 10 s: 5 KB × 11 cycles ≈ 56 k cycles ≈ 0.39 ms at 144 MHz,
≈ 0.004 % of core A; per heavy operation ≈ 300 B × 11 ≈ 3.3 k cycles ≈ 23 µs, against work of ≈ 21 µs (a guard-free relock) to many ms. At the kernel's entry once:
≈ 0.39 ms, hidden behind the panel's reset pulse (B4.00.02) [D].

**Claim 4 (energy).** The audit adds ≈ 5.6 k core-A cycles per second; at core A's active energy per cycle this is far below the
resolution of any current measurement on the device (the battery gauge cannot resolve < 20-30 mA); it is listed as ≈ 0 with the cycle
count as the figure that can be checked [D].

**Claim 5 (who pays).** The resident block belongs to the start-up layer (the door is start-up's code, resident because the kernel calls
it at run time). The builder reports it as its own line under the start-up budget, per bank (SYSRAM1 code), next to the image stage's
run-once code (released after boot). The kernel's call sites (C1.01.38) are in the kernel's budget. Neither is measured against the
firmware's free bytes (F.B50008-4); where the two layers share a bank, the builder declares the border (B0.00.03) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50008-1 | The door's resident block is a start-up budget line, reported per build; its call sites are kernel lines | Claim 5 | builder report line | layers priced in each other's bytes | SETTLED (separate budgets); WORKING (this split) |
| R.B50008-2 | No door cost is justified or refused by a firmware feature or by firmware free bytes | Claim 5; layer boundary | 0 | the kernel's room set by namix's layout | SETTLED |
| R.B50008-3 | Every byte figure on this page stays an estimate until the kernel's code ledger gives the measured split | separate budgets | 0 | stale figures quoted as fact | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50008-1 | The door's overhead does not fit the start-up's budget line | the builder fails the build naming the line; a transfer between budgets is a decision, never a side effect | T.B5.009-H |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50008-1 | Reload-on-demand for DOOR-4, 6, 8 | ≈ 2 KB resident | ≈ 0.65-0.7 ms per use (measured service load) | B5.00.04 | WORKING (conditional) |
| O.B50008-2 | Chip sequences as data instead of per-chip code | fewer bytes per chip (the panel table already is data) | runner ≈ 100 B | B5.01.08 | WORKING (an open decision) |

## 7. Corruption modes
None: costs have no corruption mode; see B5.00.04.

## 8. Protection and security
None beyond B5.00.04-05.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Door CRC cost on the device | T.S1-09 | ≈ 0.39 ms per 5 KB at 144 MHz | > 1 ms | audit period |
| Builder reports and enforces the start-up line | T.B5.009-H | a line per bank; failure names it | silent overrun | R.B50008-1 |
| The measured split of the ≈ 5.5 KB between start-up and kernel | kernel's code ledger (F2.00.01) | ≈ 1.5 KB run-once + ≈ 4.0 KB door | different | every older figure |

## 10. Cross-links
- [B0.00.03 The start-up budget: code, RAM, time and energy that start-up owns](../00-front/03-startup-budget.md) — the start-up's own budget page where the door's line sits.
- F2.00.01 Budget model and the code ledger: four owners, per bank and per core — the ledger that replaces every superseded figure.
- [B5.00.04 Where the door lives, its stored original, and repair by reload](04-placement-and-stored-original.md) — what the audit checks and how often.
- C0.00.03 The kernel budget — the kernel's own line, including its door call sites.

## 11. Sources
### Public sources
CM3-TRM-r2p0-DDI0337 (instruction timing); AP30-INTEGRITY-NOTES; MUNIX-BUILD-SIZES-2027-01.
