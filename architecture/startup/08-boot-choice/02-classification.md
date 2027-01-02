# B6.00.02 Reading the evidence and classifying the last reset

> B6.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: given the evidence at entry, in which class did the last run end, how is a torn or stale record read, and which classes count as
unclean?
Answer: the start stage reads the breadcrumb (two copies with a sequence number, written by the kernel; layout in C10.08.01), its own
attempt pair, force_jtag at entry, REG3, VBUS and PLAYON, and derives one **end class** by a fixed precedence: a fault frame or a watchdog
entry beats everything; then a kernel hand-over failure (END_NO_RECORD … END_NO_DOOR); then a planned intent, but only with its
teardown-complete flag; then the run state (start stage still running → START_FAIL; kernel running → UNRECORDED, a stuck program, or POWER_ON for a
short cut);
a breadcrumb with no valid copy is POWER_ON when the GRF was reset, else UNKNOWN. Counted as unclean: FAULT, WATCHDOG, HANDOVER, START_FAIL,
UNRECORDED, UNKNOWN. Not counted: POWER_ON, PLANNED, POWER_OFF_TO_BOOT. The class goes to the kernel as `prev_end` with a `clean` bit;
what a firmware does after an unclean start is its own policy. Status: WORKING; the 256-byte PMU-SRAM block holds the two breadcrumb copies
and the attempt pair (208 B); the hand-over record lives in the start stage's RAM for one jump.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120302-1 | PMU-SRAM (64 KiB) survives the watchdog reset and SYSRESETREQ and is lost at power-off | [M REC:M2, REC:M5b] | AP30-RECOVERY-RECORDS |
| F.120302-2 | On the normal boot path the loader's RAM does not include PMU-SRAM; an oversized request in loader USB mode overruns its buffer into its stack and then PMU-SRAM (**original Hidizs firmware**) ⚠ **Can make the player unusable until reset:** a loader USB-mode request longer than the loader's buffer (about 62 sectors or more) overwrites its live stack and wedges it. Holding Power for about 8 s restarts the player; send at most 16 sectors per command. | [V AP30-LOADER-STUDY § RAM footprint, § USB service mode] | AP30-LOADER-STUDY |
| F.120302-3 | Stock uses a word at the top of PMU-SRAM (0x0309FFF0) and REG3 only; whether stock reads PMU_SYS_REG0-2 or the breadcrumb's block is not checked | [V AP30-STOCK-FW; U → T.12.007-H] | AP30-STOCK-FW |
| F.120302-6 | Breadcrumb damage: a wild store; noc_remap = 1 (never set); a partial power dip [U]; detection magic + CRC-32 per copy; recovery: the other copy, else "no valid copy" | [D] | — |
| F.120303-1 | In RMOD = 1 the first watchdog timeout raises the interrupt and the second resets (after 2P) | [V TRM-RKNANOD-V1.0 ch20] | TRM-RKNANOD-V1.0 |
| F.120303-2 | A core stalled in an AHB data phase cannot take an exception: stacking needs the bus, and AHB-Lite cannot abandon a transfer (HREADY low extends it indefinitely) | [V AMBA3-AHB-LITE] | AMBA3-AHB-LITE |
| F.120303-3 | A locked-up core executes nothing (PC 0xFFFFFFFE for vector or stack causes); the watchdog keeps counting (an APB block on pclk) | [V ARMV7M-ARM-DDI0403E B1.5.15; V TRM-RKNANOD-V1.0 ch20.1] | ARMV7M-ARM-DDI0403E |
| F.120303-4 | The watchdog interrupt is wired to core A's NVIC | [M REC:M2] | AP30-RECOVERY-RECORDS |
| F.120303-5 | An earlier run recorded that a store with core B's bus clock gated (`hclk_cal_core`, PD_HIGH **on**) never completed and ended in a watchdog reset. *Not contradicted by the later records: those tested PD_HIGH **off** (F.B60002-5); the powered-and-gated case is untested since, so both readings stand until T.B3.020-D* | [M REC:M3 run 2; REC:T35 covers PD_HIGH off only → C-71] | AP30-RECOVERY-RECORDS |
| F.120303-6 | Music gap after a hang = 2P + t_boot + t_resume; after a controlled reboot music returned in 0.72 s; with P = 0.7 s ≈ 2.2 s; after a fault (no watchdog wait) ≈ 0.7-1 s; where the pre-warning interrupt runs it can reboot at P instead of 2P | [D; E REC:M11a] | AP30-EMU-TIMELINE-2026-12 |
| F.B60002-1 | force_jtag = 1 at entry means the GRF was reset since the last MUNIX boot (B6.00.01 F.B60001-1) | [D from TRM-RKNANOD-V1.0 ch4 + MUNIX's clear] | TRM-RKNANOD-V1.0 |
| F.B60002-2 | REG3's low half is always 0x18DF (FW1 marker), 0x18CF (FW2 marker) or 0x18EF (repeat marker) at image entry, because the loader writes it before every slot try | [V AP30-LOADER-STUDY § slot choice] | AP30-LOADER-STUDY |
| F.B60002-3 | Today the kernel reads the one-copy record's code and phase, then clears them; a stall (no handler ran) leaves code 0, which reads as a clean end | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:89-97] | MUNIX@8e4d7b4 |
| F.B60002-5 | Core-B memory and the mailbox with PD_HIGH off do not hang, also with the clock off: reads return 0, stores are lost (7 of 7); a store to an APB block with its pclk gated is lost silently; the watchdog was tested with interrupts off and an endless loop. Untested: core-B memory or the mailbox with PD_HIGH **on** and `hclk_cal_core` gated, where an earlier run hung (F.120303-5) | [M REC:T35 (PD_HIGH off only), REC:T22, REC:RESET-1] | AP30-RECOVERY-RECORDS |
| F.B60002-4 | The PMU-SRAM system-record block is 256 B; the hand-over record is not in it (it lives for one jump in the start stage's RAM, B4.00.01); a breadcrumb copy with intent, step, fault frame (SP, CFSR, HFSR, BFAR, MMFAR = 20 B plus PC, LR) and counters needs ≥ 88 B; the audio counters (≈ 44 B) are not part of it (a normal status of the audio service, not crash evidence) | [D B4.00.01 Claims 1, 4; D from C10.08.01's field list] | — |

## 3. Derivation
**Claim 1: a watchdog reset with no pre-warning entry means a stuck program: interrupts masked for ≥ P, or a lockup.** Assumptions: the watchdog's
interrupt has the highest configurable priority [design, R.120303-1]; PMU-SRAM survives the watchdog reset (F.120302-1). In RMOD = 1 the first
timeout raises the interrupt (F.120303-1); a running core with it unmasked takes it within its latency and writes the entry; a core stalled in a
data phase cannot take an exception (F.120303-2); a locked-up core executes nothing (F.120303-3); PRIMASK or BASEPRI block it. ∎ A bus stall would also block it (F.120303-2). Unpowered targets
and gated APB blocks read 0 and drop stores (F.B60002-5), but one case stays open: core-B memory or the mailbox with PD_HIGH on and its bus
clock gated, where an earlier run hung (F.120303-5, C-71). So the class is worded "stuck program", which covers a masked loop, a lockup and
that possible stall alike; the step mark written before each risky access names where it stuck [D]. Breaks if: the interrupt is not wired to
core A (measured that it is, F.120303-4).

**Claim 1a: a missing power or clock looks like zeros, so every check reads back something non-zero.** Because an unpowered block or a gated
APB block answers 0 and drops stores (F.B60002-5), and a powered core-B target with its clock gated may instead stall (F.120303-5), a read of 0 cannot prove that a field was cleared or that a block is off. Every evidence read the
classifier relies on is one whose valid value is non-zero (magic, sequence, CRC; force_jtag is read from the always-clocked GRF) [D].

**Claim 2: one precedence, so a stalled planned reset is never read as planned.** The intent is written before the teardown starts; a stall or
fault during the teardown leaves intent set with no completion. So: (1) a fault frame or a watchdog entry of this generation wins; (2) then a
kernel hand-over end reason; (3) an intent counts only if the teardown-complete flag, written last just before the reset request, is also set;
(4) otherwise the run state decides [D]. Without (3) a stall in the teardown reads "planned": not counted, auto-behaviour allowed.

**Claim 3: two copies with a sequence number, and "torn" never means "unclean".** The writer updates the older copy, CRC last, and only then
bumps its sequence. A reset mid-write leaves the other copy valid: the reader takes the valid copy with the highest sequence, i.e. the state
before the interrupted write ("older or newer, never a mix"). A record whose every copy is invalid is "no valid copy", which is POWER_ON only
if the GRF was also reset (F.B60002-1), else UNKNOWN (counted) [D]. This keeps the loop breaker's premise (every unclean boot is counted once,
B6.00.03) true under torn writes; a single copy with "torn = cold boot, not counted" would let a loop that tears the record at every boot run
for ever.

**Claim 4: the cold-boot predicate, in one place.** POWER_ON ⟺ (no valid breadcrumb copy ∧ force_jtag = 1 at entry) ∨ (valid copy ∧ state
RUNNING ∧ no entry ∧ no active step mark ∧ force_jtag = 1 ∧ the last stamp is a low-battery or VBUS-edge stamp). The second half covers a short
cut, a brown-out or a flaky cable that kept SRAM: the GRF reset, nothing was recorded, and the run had just reported a weak supply [D]. A
watchdog reset cannot satisfy either half: it keeps the GRF, so force_jtag stays 0 (measured, REC:T40; B6.00.01 F.120301-3). An
earlier predicate ("record absent and REG3 low half = 0") can never be true, because the loader writes REG3 before every boot (F.B60002-2); it
is withdrawn.

**Claim 5: the class table [D from Claims 1-4].**
| Evidence (in precedence order) | Class (`prev_end`) | Counted | `clean` |
|---|---|---|---|
| valid copy, fault frame of this generation | FAULT | yes | no |
| valid copy, watchdog pre-warning entry | WATCHDOG | yes | no |
| valid copy, end reason END_NO_RECORD, END_STALE_RECORD, END_MIXED_BUILD, END_BAD_RECORD, END_HANDOVER_CLOCK/TIME/WDT/MASTERS/PINS or END_NO_DOOR | HANDOVER (the end reason kept) | yes (also an attempt, B6.00.04) | no |
| valid copy, intent RESTART / UPDATE_TRIAL / LOADER_REQUEST + teardown complete | PLANNED (intent kept) | no | yes |
| valid copy, intent POWER_OFF + teardown complete, yet a boot follows (VBUS or PLAYON held the supply) | POWER_OFF_TO_BOOT | no | yes |
| valid copy, state START (the start stage never handed over) | START_FAIL | yes (an attempt) | no |
| valid copy, state RUNNING, the Claim 4 short-cut conditions | POWER_ON (reason: short cut) | no | yes |
| valid copy, state RUNNING or an intent without teardown complete, nothing else | UNRECORDED (stuck program: masked ≥ P, lockup, a stuck teardown, or the one untested stall case: a powered core-B target with its clock gated, C-71) | yes | no |
| no valid copy, force_jtag = 1 | POWER_ON | no | yes |
| no valid copy, force_jtag = 0; or anything inconsistent | UNKNOWN | yes | no |
REG3 = 0x18EF (the repeat marker) is not a class: it is the slot fact "a FW2 try failed", recorded as FW2_FAILED and cleared at once (B6.00.04).

**Claim 6: what the class is for, and what it is not.** It feeds the start stage's attempt counter and loop breaker (B6.00.03, B6.00.04), the
safe-mode entry (B6.00.05) and the report to the kernel (`prev_end`, `clean`). It does not set any safety limit (a forged breadcrumb can change
the class, B6.00.01 § 8), and it does not decide product behaviour: whether a firmware resumes, waits for Play or caps its volume after an
unclean start is the firmware's policy (D1.00.01), fed by the `clean` bit [D].

**Claim 7: the PMU-SRAM block holds the reset evidence, not the hand-over record [D from F.B60002-4].** The record needs to survive only the
jump, so it lives in the start stage's RAM (B4.00.01); the block then holds 2 × 88 B (breadcrumb copies) + 2 × 16 B (attempt pair) = 208 B of
256 B; the remaining 48 B stay free. The crash record holds no audio counters: they are not crash evidence and become a normal status
of the audio service, read while the system runs, so they take neither a breadcrumb copy nor the spare (the earlier 132-byte copies,
296 B in all, did not fit). The reader here needs only the fields of Claim 5 (≈ 24 B per copy).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120302-3 | Never PMU_SYS_REG alone; REG3 is the loader's marker | F.B60002-2 | 0 | evidence lost | SETTLED (forced by F.B60002-2) |
| R.120302-6 | Before using the breadcrumb's block, confirm stock never reads it (so a stock install after MUNIX is unaffected and vice versa) | F.120302-3 | 0 · 0 · 0 · 0 (host check) | cross-firmware confusion | WORKING |
| R.120303-1 | The watchdog interrupt runs at the highest configurable priority and writes its entry first | Claim 1 | 0 · ≈ 20 B · ≈ 30 cycles · 0 | stall and lockup indistinguishable from a watchdog reset | WORKING |
| R.120303-2 | A step mark precedes every access that can stall (gated blocks, PD_HIGH, external chips) | Claim 1; F.120303-5 | 0 · ≈ 4 B per site · ≈ 2-9 cycles per site · 0 | hang target unknown | WORKING |
| R.120303-3 | Every class maps to one fixed row of Claim 5; "unknown" is counted and not clean | Claim 5 | 0 · ≈ 100 B classifier · ≈ 2 k cycles (two CRCs) · 0 | unsafe automatic behaviour; a loop not counted | WORKING |
| R.120303-4 | A guard before every PD_HIGH access path (PD_HIGH on and clocks on), and a non-zero read-back after it | F.B60002-5; Claim 1a | 0 · ≈ 12 B per path · ≈ 4 cycles · 0 | silent zeros and lost stores taken for success | WORKING (home C10.03.01) |
| R.B60002-1 | Read both breadcrumb copies, use the valid one with the highest sequence; no valid copy → POWER_ON if force_jtag = 1 at entry, else UNKNOWN | Claim 3, 4 | ≈ 24 B read per copy · ≈ 40 B · ≈ 1 k cycles · 0 | torn record loses the count; short cuts counted as crashes | WORKING |
| R.B60002-2 | The classified end is handed to the kernel as `prev_end` with a `clean` bit; firmware behaviour after an unclean start is firmware policy, fed by that bit | Claim 6 | 1 B in the record | a kernel rule justified by a firmware feature | SETTLED |
| R.B60002-3 | The resume point is not reset evidence: it lives in the firmware's own record, so its frequent writes cannot tear the breadcrumb | Claim 3 | 0 in start-up | a 2 Hz write tears the evidence and the counter together | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120302-1 | reset while a breadcrumb copy is written | the other copy is used (the state before the write); not counted as "cold boot" | T.B6.003-E |
| E.120302-2 | a loader USB request of ≥ 62 sectors overwrote PMU-SRAM before a boot (**original Hidizs firmware**) | no valid copy; force_jtag = 1 after the 8 s hold → POWER_ON | T.B4.002-E |
| E.120302-3 | stock booted in between and soft-reset into MUNIX | a stale MUNIX breadcrumb may still be valid: its generation does not match the attempt pair's → UNKNOWN, counted once; stock does not touch the block if T.12.007-H confirms | T.12.007-H |
| E.120303-1 | read from a gated APB slave (UART2 with pclk gated) | no stall is expected (F.B60002-5): the read returns 0 and the caller's non-zero check fails; if a stall is ever seen, class UNRECORDED with the step mark naming UART2 | T.12.023-W |
| E.120303-2 | core B locked up, core A fine | not a reset of core A; core A's core-B watch handles it (C10.04.04) | T.B6.004-E |
| E.120303-3 | watchdog reset on battery becomes a power-off (not expected: the watchdog keeps GPIO2, so POWERHOLD stays high, REC:T40) | next boot: POWER_ON; the hang is invisible (B6.00.03's flash mark covers it if T.12.008-W says "off") | T.12.008-W |
| E.B60002-1 | a stall during the planned-reset teardown (intent set, no completion) | UNRECORDED, counted, not clean | T.08.230-H |
| E.B60002-2 | a brown-out or short cut leaves a valid breadcrumb | POWER_ON by Claim 4 if the last stamp shows a weak supply or a VBUS edge; else UNRECORDED (counted once: one count never trips the breaker) | T.01.804-W (= T.11.203-D) |
| E.B60002-3 | Power pressed while the player powers off, so a boot follows | POWER_OFF_TO_BOOT if the teardown completed; UNRECORDED if a step stalled | T.08.230-H |
| E.B60002-4 | first MUNIX boot after a stock firmware reboot (no MUNIX breadcrumb, force_jtag cleared by stock) | UNKNOWN, counted once | T.B6.002-E |
| E.B60002-5 | the kernel found no compatible door and reset with END_NO_DOOR | HANDOVER, counted as an attempt; ends in a slot switch or the give-up path (B4.00.03, B6.00.04) | T.S1-10 |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120303-1 | RMOD = 0 in short risky windows (no pre-warning there; the class is WATCHDOG by the window's step mark) | halves hang detection (P instead of 2P) | 0 · ≈ 8 B · 2 register writes · 0 | C10.04.02 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120302-1 | a breadcrumb copy | wild store; remap = 1; a partial dip [U] | magic + CRC-32 per copy | the other copy; else POWER_ON / UNKNOWN by Claim 4 | builder placement; remap never set; two copies |
| C.120302-2 | the breadcrumb forged by native code | a trusted-image bug writes a "clean" breadcrumb | none (PMU-SRAM is writable) | — | no safety limit depends on the class (C7.09.02) |

## 8. Protection and security
Classification is advisory; a forged breadcrumb can change only the class, and every reaction that matters for safety applies at every start.
A hostile host can overrun the loader's USB buffer into PMU-SRAM only in loader mode (**original Hidizs firmware**), which already gives it the whole flash (B2.00.04).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Gated APB read stalls? | T.12.023-W | reads 0, no stall (as REC:T22) | a stall ⇒ watchdog with no interrupt entry | Claim 1's wording |
| Core-B memory with PD_HIGH on and `hclk_cal_core` gated: hang or silent zeros? | T.B3.020-D | one of the two, reproducibly | — | F.120303-5 vs F.B60002-5; C-71 |
| Does stock read PMU_SYS_REG0-2 or the breadcrumb's block? | T.12.007-H: static search of the V1.7.8 / V1.8.3 firmware for the registers and the block | no reference | a reference: move the block | R.120302-6 |
| Classifier over every input combination, incl. UNRECORDED, stale intent, short cut, END_* | T.08.230-H (inputs extended) and T.B6.002-E (emulator, injected breadcrumb states) | each row of Claim 5 | any other class | R.120303-3 |
| Tear each breadcrumb write at every store | T.B6.003-E ("older or newer, never a mix") | the older or the newer state, never a mix | a mixed or lost state | R.B60002-1 |
| Core-B lockup does not reset core A | T.B6.004-E | core A notices through its core-B watch | core A resets | E.120303-2 |
| Answered 2027-01-01 for the GRF: kept across a watchdog reset, so force_jtag = 0 after it (REC:T40); left: GPIO0/1 | T.02.010-W | — | — | C-21 (GPIO0/1 part); Claim 4's watchdog case settled |

## 10. Cross-links
- [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](01-no-cause-register.md) — what each piece of evidence proves.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — the writer half: layout, intent, teardown-complete flag, panic path.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — `prev_end`, `attempts`, the entry evidence fields.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](../05-handover-record/03-failure-policy-and-end-state.md) — the END_* reasons the kernel writes.
- [B6.00.03 The boot-loop breaker](03-boot-loop-breaker.md) — uses "counted".
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](04-attempt-counter-and-slot-switch.md) — uses START_FAIL and HANDOVER.
- C10.04.01 Watchdog period design — the period per class (reboot at P or 2P).
- C4.05.02 The power-off sequence — writes intent POWER_OFF and its completion.
- C2.01.04 PMU-SRAM: one allocation — the 256-byte block's map: two 88-byte breadcrumb copies and the 2 × 16-byte attempt pair; the other 48 B stay free.
- D1.00.01 Start cap and wait for Play: the values, and what counts as a start — a firmware policy that reads the `clean` bit.
- D2.00.03 Resume state: what namix keeps, where, when it is written, and what a cut or a reset loses — the resume point's own record.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch4, ch20); ARMV7M-ARM-DDI0403E (B1.5.15); AMBA3-AHB-LITE; AP30-LOADER-STUDY; AP30-STOCK-FW; AP30-RECOVERY-RECORDS
(REC:M2, REC:M3, REC:M5b, REC:T40); AP30-EMU-TIMELINE-2026-12 (REC:M11a); MUNIX@8e4d7b4 (soc/rknanod/system/system.c).
