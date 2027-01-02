# B0.00.03 The start-up budget: code, RAM, time and energy that start-up owns

> B0.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: what does start-up own, per bank and per core, how is it measured, and where do its lines stop and the kernel's begin?
Answer: start-up owns (1) the **image stage's run-once code and data**, present only during boot and returned to the memory manager after
the hand-over; (2) the **door's resident block** in SYSRAM1, present for the whole run because the kernel calls it; (3) the **128-byte
hand-over record**, in the image stage's own RAM for one jump (its address passed in r0), and the **attempt pair** (2 × 16 B) in PMU-SRAM; (4) the **boot time** from the start stage's first instruction to the jump, and the boot energy; (5) while the
loader copies, the loader's RAM footprint (a constraint on layout, not a byte the start-up spends). The kernel's call sites into the door and
its record check are kernel lines. Every figure below is shown with the snapshot it came from, until the kernel's
code ledger reports measured lines per owner on every build. The four budgets are start-up, kernel, namix and "shared" (SDK services and the UI toolkit); codec and DSP modules are MUNIX modules each
firmware chooses and pays for (decided 2027-01-01), so none of them is a start-up line. Status: the split is settled; the figures wait for the ledger.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B00003-1 | Today's first stage: 9,896 B text + 2,784 B bss, at 0x03012000-0x03018000 (later the player's frame buffer) (the build measured for the start-up study, 2027-01-01) | [M size] | MUNIX-BUILD-SIZES-2027-01 |
| F.B00003-2 | Set-up code in today's kernel that would leave it: ≈ 1.5 KB once-only first set-up + ≈ 4.0 KB re-set-up (same build) | [M nm; D] | MUNIX-BUILD-SIZES-2027-01 |
| F.B00003-3 | The door adds ≈ 0.4-0.6 KB of header, table and checks (+ ≈ 0.1 KB sequence runner) to the moved code | [D] | B5.00.08 |
| F.B00003-4 | First stage time ≈ 31 ms typical (identification 7.5 ms, read + CRC, jump) in the emulator; worst case ≈ 5 s (three load tries with the card's ACMD41 budget) | [E; D] | AP30-EMU-TIMELINE-2026-12 |
| F.B00003-5 | The hand-over record is 128 B in the image stage's run-once RAM, passed by address in r0 and copied by the kernel (128 B of kernel RAM); PMU-SRAM's 256-byte block holds two 88-byte breadcrumb copies (kernel) and the start-up's 2 × 16-byte attempt pair; the other 48 B stay free (no audio counters in the crash record: they are a normal service status) | [D] | B4.00.01 |
| F.B00003-6 | The earlier "288 B free in the base" was the player image's code region measured against a firmware buffer's position: not a budget of any layer | [D] | F2.00.01 |

## 3. Derivation
**Claim 1: two kinds of start-up bytes with two lifetimes.** The image stage's run-once code, data and stack exist from the loader's copy
to the jump; after the kernel has checked the record, that RAM is handed to the memory manager (B4.00.02 § 3.2). The door's resident block
exists for the whole run. They are reported as two lines so the run-once part never counts against run-time room and the resident part is
never hidden inside "boot" [D].

**Claim 2: where the border with the kernel lies.** The door's code is start-up's (it is set-up, first and again); the calls into it, the
record check, the result checks and the refused-call behaviour are kernel code (C1.01.38). A byte moved from the kernel into the door moves
between budgets, which the builder reports as a transfer; a transfer of room between owners is a decision, never a side effect [D].

**Claim 3: time and energy.** Start-up's time line is from the start stage's first instruction to the jump (≈ 31 ms typical), plus the
kernel-side 0.5 ms of record checks charged to the kernel. ROM + loader time (≈ 0.28-0.42 s) is outside MUNIX's control and reported
separately; only an own loader could change it (B2.00.08). Boot energy is ≈ (boot time × boot power); it is not measured yet and matters
only for frequent reboots [D].

### 3.1 The budget page (rows per bank and core)
| Resource | Start-up line | Figure | Measured by |
|---|---|---|---|
| SYSRAM1 code | door resident block | ≈ 5.5-6 KB (moved code + 0.4-0.6 KB overhead) | builder, every build |
| SYSRAM0 (today's first-stage area) | image stage code + bss, run-once | 9,896 + 2,784 B (today's first stage); smaller once set-up code moves to the door | builder |
| SYSRAM0 | start-up stack, run-once | ≈ 1-2 KB [D] | builder stack bound |
| SYSRAM1 NOLOAD / loader ranges | the loader's footprint during the copy (constraint only) | 0x0304A000-0x0304E493, 0x03088000-0x03090000 | builder refuses overlaps |
| SYSRAM0 (image stage bss), run-once | hand-over record, until the kernel's copy | 128 B | inside the image stage's bss above |
| PMU-SRAM | attempt pair (two copies) | 32 B | fixed by the PMU-SRAM map (C2.01.04) |
| HIGHRAM0/1 | — | 0 (nothing loaded by the start-up) | — |
| Core-A CPU | boot time from the start stage's entry to the jump | ≈ 31 ms typical, ≤ ≈ 5 s worst | emulator timeline, device T.12.013-B |
| Core-A CPU, run time | door calls are charged to the caller (kernel), the audit to the kernel | — | — |
| Core-B CPU | — | 0 | — |
| Energy | boot energy | not measured | T.B0.001-M |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B00003-1 | The builder reports start-up's lines (run-once, resident, record) per bank on every build, separate from the kernel's and the firmware's | Claims 1-2 | builder report | layers priced in each other's bytes | SETTLED |
| R.B00003-2 | Run-once start-up RAM is returned to the memory manager after the record check | Claim 1 | 0 | ≈ 12 KB held for nothing | WORKING |
| R.B00003-3 | No start-up figure is compared with firmware free bytes; every figure counts as an older one until the ledger measures it | Claim 2; F.B00003-6 | 0 | the 288 B error repeated | WORKING |
| R.B00003-4 | A transfer between the start-up and kernel budgets is recorded as a decision, never done by a side effect of moving code | Claim 2 | 0 | silent budget drift | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B00003-1 | A build in which the door block does not fit its line | the builder fails, naming the line | T.B5.009-H |
| E.B00003-2 | The image stage grows into a loader-owned range | the builder refuses the layout | T.B0.002-H |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B00003-1 | The image stage shrinks to "door + loader of the kernel + record", since set-up code lives in the door | the run-once part drops by the moved set-up code | none | — | WORKING |

## 7. Corruption modes
None: a budget has no corruption mode.

## 8. Protection and security
None.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Boot energy per boot | T.B0.001-M | a few mJ [D] | much more | whether reboot frequency matters for the battery |
| Builder refuses loader-range overlaps | T.B0.002-H | refused | accepted | E.B00003-2 |
| The measured lines per owner | kernel's code ledger | — | — | every older figure |

## 10. Cross-links
- F2.00.01 Budget model and the code ledger: four owners, per bank and per core — the model and the ledger that replaces every figure here.
- F2.00.03 Budget summary per bank and core — the generated sum of the four budgets.
- [B5.00.08 What the door costs: per call, in bytes, in audit time, and whose budget pays](../06-setup-door/08-costs.md) — the door's bytes and cycles.
- C0.00.03 The kernel budget — the kernel's page, including its door call sites.

## 11. Sources
### Public sources
MUNIX-BUILD-SIZES-2027-01; AP30-EMU-TIMELINE-2026-12.
