# A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3

> A2.05.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

What the four always-on PMU words are, how SYS_REG3 serves as the device's **boot-marker register**, and what that means for a
kernel. Answer: SYS_REG0-3 are plain 32-bit words without a mask or lock, kept over the soft resets observed, lost at power loss (the 8 s
cut); SYS_REG0-2 are measured kept over the watchdog, the global soft reset and MUNIX's reset request, SYS_REG3 over the watchdog and the global soft reset is not read.
SYS_REG3 is read at boot as a boot marker, so the word in it at a soft reset decides the next boot path. Rules: SYS_REG3 is written only
by the reboot path, last, from a closed set; the start stage reads and reports the marker; SYS_REG0-2 can carry a secondary survival
record (measured to survive). Facts SETTLED ([V], [M]); rules WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020504-1 | PMU_SYS_REG0-3 at 0x5002_0040-0x5002_004C, reset 0, no mask, 32 bits each; "always on no matter what power mode. So software can use these registers to retain information which is useful after wakeup from any mode" | [V] | TRM-RKNanoD-1.0 ch5.4, ch5.6.2 |
| F.020504-2 | SYS_REG are **lost on power loss** (the 8 s key); consistent with "always on" (no power = no mode) | [M] | NOTES:recovery (device observations 2026-11-17/18) |
| F.020504-3 | SYS_REG3 is **kept over the soft resets observed**; survival over SYSRESETREQ proper (AIRCR = 0x05FA0004) is [D] (canary test, no id yet) | [M] [D] | NOTES:recovery (device observations 2026-11-17/18) |
| F.020504-4 | SYS_REG0-2 are **kept** across a watchdog reset, the 0xFDB9 global reset and MUNIX's reset request (marks written before, read back after), although the watchdog drives rstn_pre ("power on reset of all IP") and the global reset's exception list ("all logic except GRF and GPIOs") does not name the PMU; SYS_REG3 across the watchdog and 0xFDB9 was not read | [M REC:T40 2027-01-01, one unit] / [U] (SYS_REG3) | REC:T40 · TRM-RKNanoD-1.0 §3.4, fig. 3-5 |
| F.020504-9 | At image entry SYS_REG3 holds the marker of the slot that booted | [V] | NOTES:loader |
| F.020504-11 | Stock's reboot routine writes SYS_REG3 as a whole word; stock never reads or clears SYS_REG3. The TRM gives SYS_REG3 no mask, so the upper half is just data | [V] [D] | stock-V1.7.8 |
| F.020504-12 | MUNIX's reboot path writes the marker to SYS_REG3 after restoring CRU/GRF; its first stage reads the marker to choose its resource set | [V] | munix@8e4d7b4:soc/rknanod/include/rknanod/pmu.h · munix@8e4d7b4:soc/rknanod/first/first.c:79 |
| F.020504-14 | The ~8 s Power long-press reset is power-on class: a marker left in SYS_REG3 was gone after it | [M] | NOTES:recovery (test 0.1) |
| F.020504-18 | At every boot, PMU_SYS_REG0-3 (with the debug units, PMU-SRAM records and SRAM contents) are input written by an unknown party: validate by magic + checksum + bounds before use, never execute from them | [D] | — |



## 3. Derivation
**3.1 SYS_REG3 is the boot-marker register of the whole device** [D]: the marker is read at boot before any of our code; it is kept
across the soft resets observed (F.020504-3) and has no mask (F.020504-1). So the value in SYS_REG3 at any soft reset decides the next
boot path, and a stray write would change it: one path writes it. Our start stage cannot prevent the boot code acting on it; it can only
see the result afterwards.

**3.2 Where a survival record can live** [D]: PMU-SRAM survives the watchdog [M REC:M2] and soft resets, so it is the primary
place for crash and reset records (magic + CRC + boot counter, [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md), C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM). SYS_REG0-2 (12 bytes, no SRAM assumptions) are a
secondary record: measured to survive the watchdog and the global soft reset (F.020504-4); SYS_REG3 is never used for our data (it is the boot marker).

**3.3 Timing of the marker write** [D]: the marker must be the last thing written before SYSRESETREQ, with interrupts off:
written earlier, a watchdog reset (or any soft reset) taken in between would act on it. A planned restart stops the watchdog first (it
keeps counting over the reset request, [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)), so it can no longer take a reset between
the marker and the request either [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020504-1 | The word in SYS_REG3 at any soft reset decides the next boot path, and nothing locks it: the register is safe only if written by one path, from a closed set of markers, never from a caller-supplied value | § 3.1 | RAM 0 · code ≈ 8-12 B (one compare against the set) · cycles ≈ 3 per planned reboot · battery 0 [D] | a stray write changes the next boot path | SETTLED (forced by § 3.1) | B5.01.15 Reset prepare: teardown before a planned reboot (door operation 15) |
| R.020504-2 | A reset taken between the marker write and the intended reset acts on the marker: the marker is safe only as the last write, after CRU/GRF/USB are restored and the watchdog stopped first ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)), with interrupts off, immediately followed by `DSB` and SYSRESETREQ | § 3.3 | RAM 0 · code 0 extra (ordering) · cycles 0 · battery 0 [D] | a reset taken in between acts on the marker | SETTLED (forced by § 3.3) | B5.01.15 Reset prepare: teardown before a planned reboot (door operation 15) |
| R.020504-3 | SYS_REG3 is acted on before any image code and holds the booted slot's marker at entry: which slot booted, and whether an unexpected marker was present, can only be learned by reading SYS_REG0-3 at entry; the values must be validated before use | F.020504-9, -18 | RAM ≈ 16 B · code ≈ 20-30 B · cycles ≈ 4 × 2 pclk once per boot · battery 0 [D] | a silent boot from the other slot; trusting an unchecked value | SETTLED (forced by F.020504-9) | B4.00.01 The hand-over record: layout, and why each field crosses; B6.00.04 The start stage's attempt counter and slot switch (with a termination proof) |
| R.020504-4 | Same constraint as R.020012-3 (its home, [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)): records live in PMU-SRAM with self-identification; SYS_REG0-2 can carry a secondary 12-byte record (measured to survive the watchdog and the global soft reset) | § 3.2; F.020504-4 | as R.020012-3 [D] | records lost or misread | SETTLED (forced by F.020504-4, A2.00.12 F.020012-21) | B4.00.01 The hand-over record: layout, and why each field crosses; C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM |
| R.020504-5 | Both firmware slots hold the same version, and the slot that booted is recorded at entry (slot rules in B7.00.02 Allowed slot pairs) | F.020504-9 | RAM ≈ 1 B (record field) · code ≈ 8 B · cycles once per boot · flash: both slots written by the install tool · battery 0 [D] | the two slots behave differently | WORKING (slot rules) | B7.00.02 Allowed slot pairs; B7.00.08 The install tool |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020504-2 | Watchdog reset while SYS_REG3 holds a marker written before a reboot that never came | the boot acts on the marker, if SYS_REG3 survives the watchdog as SYS_REG0-2 do (F.020504-4); prevented by R.020504-2 | T.02.010-W (SYS_REG3 part) |
| E.020504-5 | SYS_REG0-2 read at boot after a power-on | 0 (reset value) [M for loss]; a record with a bad magic/CRC is ignored | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020504-1 | SYS_REG0-2 as a 12-byte reset-survival record (cause, step, counter) | diagnosis without SRAM assumptions | RAM 0 (PMU registers) · code ≈ 20-30 B · cycles ≈ 3 × 2 pclk per record write · battery 0; measured to survive the watchdog and the global soft reset (F.020504-4); PMU-SRAM stays primary | medium | REC:T40 (met) | open in B4.00.01 The hand-over record: layout, and why each field crosses (prerequisite met 2027-01-01) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020504-1 | the next boot path | SYS_REG3 corrupted by a stray store | the start stage sees an unexpected marker (after the fact) | another reset / the 8 s cut | R.020504-1, never-mapped |
| C.020504-2 | the survival record | stray store to SYS_REG0-2 | record checksum | ignore the record | magic + CRC |

## 8. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Answered 2027-01-01: SYS_REG0-2 survive a watchdog reset and the 0xFDB9 global reset (F.020504-4) | REC:T40 | marks kept | — | R.020504-4, O.020504-1 |
| Does SYS_REG3 survive a watchdog reset and the 0xFDB9 global reset? | T.02.010-W, T.02.153-W (SYS_REG3 part; [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md)) | kept, like SYS_REG0-2 | 0 | E.020504-2; whether a global-reset or watchdog reboot keeps the marker |



## 9. Cross-links
- Up: [A2.05.01 PMU registers, owners and status](01-registers.md) (registers), [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md) (PMU-SRAM).
- Down: B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted (no cause register), C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM (breadcrumb record),
  B4.00.01 The hand-over record: layout, and why each field crosses (hardware record), B7.00.02 Allowed slot pairs (allowed slot pairs), B6.00.04 The start stage's attempt counter and slot switch (with a termination proof) (attempt counter and slot switch).
- Sideways: [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) (watchdog reset scope).

## 10. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, munix@8e4d7b4, ARM-DDI0337G, REC:M2, REC:M13a, REC:T40.
