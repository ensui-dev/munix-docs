# A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3

> A2.05.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

What the four always-on PMU words are, how the stock loader uses SYS_REG3 as the device's **boot-mode register**, and what that means for
a kernel. Answer: SYS_REG0-3 are plain 32-bit words without a mask or lock, kept over the loader's resets (which may be core-local: the loader
writes AIRCR = 0x05FA0007), lost at power loss (the 8 s cut); SYS_REG0-2 are measured kept over the watchdog, the global soft reset and
MUNIX's reset request, SYS_REG3 over the watchdog and the global soft reset is not read. At every boot the loader reads SYS_REG3's low 16 bits:
**0x18BF** → MaskROM USB (before touching storage), **0x18AF** → loader USB mode (converted to 0x18EF), **0x18EF** → one more loader-mode
boot, **0x18CF** → try FW2 first (sticky; the loader writes it before trying FW2, and 0x18DF before FW1). So one store plus any soft reset
can send the next boot into MaskROM USB (whoever holds the cable loads code) or roll back to FW2 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Rules: SYS_REG3 is written only by the
reboot path, last, from a closed enum; the start stage reads and reports the marker; SYS_REG0-2 can carry a secondary survival record
(measured to survive). Facts SETTLED ([V] loader behaviour, [M]); rules WORKING.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020504-1 | PMU_SYS_REG0-3 at 0x5002_0040-0x5002_004C, reset 0, no mask, 32 bits each; "always on no matter what power mode. So software can use these registers to retain information which is useful after wakeup from any mode" | [V] | TRM-RKNanoD-1.0 ch5.4, ch5.6.2 |
| F.020504-2 | SYS_REG are **lost on power loss** (the 8 s key); consistent with "always on" (no power = no mode) | [M] | NOTES:recovery (device observations 2026-11-17/18) |
| F.020504-3 | SYS_REG3 is **kept over the soft resets observed** (the loader's Rockusb `DEVICE_RESET` and the firmware's reboot); the loader and stock write AIRCR = 0x05FA0007, in which VECTRESET may clear SYSRESETREQ (DDI 0337G p. 8-24/25), so these observations may be core-local resets; survival over SYSRESETREQ proper (AIRCR = 0x05FA0004) is [D] (canary test, no id yet) | [M] [D] | NOTES:recovery (device observations 2026-11-17/18) · ARM-DDI0337G |
| F.020504-4 | SYS_REG0-2 are **kept** across a watchdog reset, the 0xFDB9 global reset and MUNIX's reset request (marks written before, read back after), although the watchdog drives rstn_pre ("power on reset of all IP") and the global reset's exception list ("all logic except GRF and GPIOs") does not name the PMU; SYS_REG3 across the watchdog and 0xFDB9 was not read | [M REC:T40 2027-01-01, one unit] / [U] (SYS_REG3) | REC:T40 · TRM-RKNanoD-1.0 §3.4, fig. 3-5 |
| F.020504-5 | The loader reads `PMU_SYS_REG3 & 0xFFFF` at every boot. 0x18BF sends it into MaskROM USB (ROM[0x8C], run on the loader's own stack, SP = 0x03090000) before any storage or ADC init; on that path the register is cleared and the NVIC lines are disabled | [V] | NOTES:loader |
| F.020504-6 | 0x18AF (firmware asked for loader mode): USB mode, the marker becomes 0x18EF. 0x18EF: USB mode, the marker is cleared (one more loader-mode boot). Button entry (D-pad Right + VBUS) also sets 0x18EF. A loader reached through 0x18AF stays only with the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14) | [V] · [M REC:M13a] (watchdog) | NOTES:loader · REC:M13a |
| F.020504-7 | If the marker is 0x18CF (last boot was FW2) the loader tries FW2 first again; otherwise it writes 0x18DF and tries FW1, and if the FW1 attempt fails (bad magic or header copy, or a read error) it writes 0x18CF and tries FW2. A FW2 failure takes the 0x18EF path | [V] | NOTES:loader |
| F.020504-8 | Once FW2 has booted, 0x18CF stays (the firmware never clears it), so every soft reset keeps preferring FW2 until the register is lost at power-off; a runtime crash or hang of FW1 does not trigger the fallback (no watchdog, no boot counter). FW2 fallback confirmed on the device 2026-11-24 (FW1 magic broken → normal boot from FW2) | [V] [M] | NOTES:loader · NOTES:recovery (test 14, 2026-11-24) |
| F.020504-9 | The image is handed SYS_REG3 = 0x18DF or 0x18CF; the loader writes no PMU power-domain, WDT or LDO register | [V] | NOTES:loader |
| F.020504-10 | Nothing in V1.7.8 writes 0x18BF (its MaskROM path calls ROM[0x8C] directly from the reboot routine); the loader's `DEVICE_RESET` writes no PMU register; so only our own code can take the 0x18BF path | [V] | stock-V1.7.8 · NOTES:loader |
| F.020504-11 | Stock's reboot routine, on the SCSI vendor command, writes the whole word 0xFFFF18AF; stock never reads or clears SYS_REG3. The TRM gives SYS_REG3 no mask, so the upper half is just data | [V] [D] | stock-V1.7.8 |
| F.020504-12 | MUNIX `rk_reboot(marker)` writes SYS_REG3 = 0xFFFF0000 \| marker after restoring CRU/GRF; its first stage reads the marker to choose its FW1 or FW2 resource set | [V] | munix@8e4d7b4:soc/rknanod/include/rknanod/pmu.h · munix@8e4d7b4:soc/rknanod/first/first.c:79 |
| F.020504-13 | `rk reset` alternation (device, 2026-11-18): button entry leaves 0x18EF; the first `DEVICE_RESET` returns to loader mode and clears it; the next finds 0 and boots FW1 | [M] | NOTES:recovery (device observations 2026-11-17/18) |
| F.020504-14 | The ~8 s Power long-press reset is power-on class: after it the loader booted the firmware although 0x18EF had been left, so the register was cleared | [M] | NOTES:recovery (test 0.1) |
| F.020504-15 | Rockchip's U-Boot uses a different scheme (32-bit word 0x5242C300 + mode in a per-SoC OS register; 0xEF08A53C for ROM download; Rockusb RESET sub-codes 0 normal, 3 MaskROM, 6 loader): none matches the 0x18xx markers | [V] | relative |
| F.020504-16 | MaskROM USB downloads code to 0x03000000 and runs it (RC4 with the public key + CRC-16, no authentication), according to our research summaries of the ROM study (no primary record; boot-ROM analysis stays paused) [S]; loader USB mode gives read/write of the internal flash by sector, including all IDB copies, unauthenticated [V] (used for the recovery path) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | [S] [V] | NOTES:research (boot-ROM study summary) · NOTES:loader |
| F.020504-17 | A word "NanoCRebootFlag" at 0x0309FFF0 (PMU-SRAM) is read by neither loader stage | [V] | NOTES:loader |
| F.020504-18 | At every boot, PMU_SYS_REG0-3 (with the debug units, PMU-SRAM records and SRAM contents) are input written by an unknown party: validate by magic + checksum + bounds before use, never execute from them | [D] | — |



## 3. Derivation
**3.1 SYS_REG3 is the boot-mode register of the whole device** [D]: the marker is read by the loader, which runs before
any of our code (F.020504-5); it is kept across the soft resets observed (F.020504-3); it has no lock, no mask and no privilege check (F.020504-1;
[A2.05.01 PMU registers, owners and status](01-registers.md)). So any principal that can store one word to 0x5002_004C and cause a soft reset
(SYSRESETREQ via AIRCR, the CRU global reset, or simply hanging until the watchdog bites, if SYS_REG survives it) decides the next boot path.
Our start stage cannot prevent the loader acting on it; it can only see the result afterwards.

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

**3.2 Where a survival record can live** [D]: PMU-SRAM survives the watchdog [M REC:M2] and soft resets, so it is the primary
place for crash and reset records (magic + CRC + boot counter, [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md), C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM). SYS_REG0-2 (12 bytes, no SRAM assumptions) are a
secondary record: measured to survive the watchdog and the global soft reset (F.020504-4); SYS_REG3 is never used for our data (the loader owns its meaning).

**3.3 Timing of the marker write** [D]: the marker must be the last thing written before SYSRESETREQ, with interrupts off:
written earlier, a watchdog reset (or any soft reset) taken in between would act on it (e.g. loader mode on battery, where the player looks
dead with the screen off). For a loader request the watchdog is stopped by its own soft reset just before the marker: it keeps running over
the reset request and would cut the loader off ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14), and once stopped it can no longer take a reset between the
marker and the request either [D].

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020504-1 | One word stored to SYS_REG3 plus any soft reset decides the next boot path (MaskROM USB, loader mode, FW2-first), and nothing locks it: the register is safe only if written by one path, from a closed set of markers (normal, loader, and MaskROM only if a later decision allows it), never from a caller-supplied value ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | § 3.1 | RAM 0 · code ≈ 8-12 B (one compare against the set) · cycles ≈ 3 per planned reboot · battery 0 [D] | a bug or escaped code sends the next boot into MaskROM USB or loader mode, or forces FW2 | SETTLED (forced by § 3.1) | [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md) |
| R.020504-2 | A reset taken between the marker write and the intended reset acts on the marker (e.g. loader mode on battery, where the player looks dead): the marker is safe only as the last write, after CRU/GRF/USB are restored and, for a loader request, the watchdog stopped by its own soft reset ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14), with interrupts off, immediately followed by `DSB` and SYSRESETREQ ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | § 3.3 | RAM 0 · code 0 extra (ordering) · cycles 0 · battery 0 [D] | a reset taken in between acts on the marker | SETTLED (forced by § 3.3) | [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md) |
| R.020504-3 | The loader acts on SYS_REG3 before any image code and hands the image 0x18DF or 0x18CF: which slot booted, and whether an unexpected marker was present, can only be learned by reading SYS_REG0-3 at entry; the values come from an unknown party and must be validated before use | F.020504-9, -18 | RAM ≈ 16 B · code ≈ 20-30 B · cycles ≈ 4 × 2 pclk once per boot · battery 0 [D] | a silent FW2 rollback; trusting a value an unknown party wrote | SETTLED (forced by F.020504-5..-9) | [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md); [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../../startup/08-boot-choice/04-attempt-counter-and-slot-switch.md) |
| R.020504-4 | Same constraint as R.020012-3 (its home, [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)): records live in PMU-SRAM with self-identification; SYS_REG0-2 can carry a secondary 12-byte record (measured to survive the watchdog and the global soft reset) | § 3.2; F.020504-4 | as R.020012-3 [D] | records lost or misread | SETTLED (forced by F.020504-4, A2.00.12 F.020012-21) | [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md); C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM |
| R.020504-5 | Once FW2 has booted, 0x18CF stays until power loss, so every soft reset prefers FW2: a sticky FW2 boot is harmless only if FW1 and FW2 hold the same version, and visible only if the boot from FW2 is recorded (slot rules in [B7.00.02 Allowed slot pairs](../../startup/09-images-slots-recovery/02-allowed-pairs.md)) | F.020504-8 | RAM ≈ 1 B (record field) · code ≈ 8 B · cycles once per boot · flash: both slots written by the install tool · battery 0 [D] | every soft reset silently runs an older image | SETTLED (forced by F.020504-8); slot rules WORKING | [B7.00.02 Allowed slot pairs](../../startup/09-images-slots-recovery/02-allowed-pairs.md); [B7.00.08 The install tool](../../startup/09-images-slots-recovery/08-install-tool.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020504-1 | Marker left 0x18CF by a FW2 boot | every soft reset goes to FW2 first; the start stage records it; the install tool normalises | - |
| E.020504-2 | Watchdog reset while SYS_REG3 = 0x18AF (written before a reboot that never came) | loader mode on the next boot, if SYS_REG3 survives the watchdog as SYS_REG0-2 do (F.020504-4); prevented by R.020504-2 | T.02.010-W (SYS_REG3 part) |
| E.020504-3 | Loader mode entered on battery with no USB host | the player looks dead (screen off); the 8 s hold clears the marker and boots normally | - |
| E.020504-4 | 0x18BF with no USB host | the device sits in MaskROM until power is cut (8 s key) | - |
| E.020504-5 | SYS_REG0-2 read at boot after a power-on | 0 (reset value) [M for loss]; a record with a bad magic/CRC is ignored | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020504-1 | SYS_REG0-2 as a 12-byte reset-survival record (cause, step, counter) | diagnosis without SRAM assumptions | RAM 0 (PMU registers) · code ≈ 20-30 B · cycles ≈ 3 × 2 pclk per record write · battery 0; measured to survive the watchdog and the global soft reset (F.020504-4); PMU-SRAM stays primary | medium | REC:T40 (met) | open in [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md) (prerequisite met 2027-01-01) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020504-1 | the next boot path | SYS_REG3 corrupted by a stray store | the start stage sees an unexpected marker (after the fact) | another reset / the 8 s cut | R.020504-1, never-mapped |
| C.020504-2 | the survival record | stray store to SYS_REG0-2 | record checksum | ignore the record | magic + CRC |

## 8. Protection and security
- **MaskROM by one store**: native code (or an app after an escape) plants the MaskROM marker and causes a soft reset →
  the next boot is MaskROM USB → whoever holds the cable loads and runs arbitrary code (F.020504-16) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. No hardware prevents it [V TRM]. ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.
- **Loader mode by one store**: 0x18AF/0x18EF → the next boot exposes the whole internal flash, IDB included, to a USB host without a key
  press; the stock vendor CDB sets the same marker from any computer, but stock leaves the USB PHY asleep, so that loader never shows on USB (an open decision for MUNIX, § 1).
- **Rollback**: 0x18CF makes a stale FW2 run after every soft reset.
- Defence: SYS_REG3 in the never-mapped set; the reboot API takes a closed enum (one compare); the start stage reports an unexpected marker
  (detection: it cannot prevent the loader acting first); DMA targets exclude 0x5000_0000-0x5003_FFFF; PMU_SYS_REG3 in the idle audit
  ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)). Residual: trusted base (kernel) code, and the physical paths (button entry, K6), are untouched by any of this. Cost: zero at run time
  beyond the kernel-only rule.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Answered 2027-01-01: SYS_REG0-2 survive a watchdog reset and the 0xFDB9 global reset (F.020504-4) | REC:T40 | marks kept | — | R.020504-4, O.020504-1 |
| Does SYS_REG3 survive a watchdog reset and the 0xFDB9 global reset? | T.02.010-W, T.02.153-W (SYS_REG3 part; [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md)) | kept, like SYS_REG0-2 | 0 | E.020504-2; whether a global-reset or watchdog reboot keeps the marker |



## 10. Cross-links
- Up: [A2.05.01 PMU registers, owners and status](01-registers.md) (registers), [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md) (PMU-SRAM).
- Down: [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) (ROM paths), C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence (loader and MaskROM), [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) (no cause register), C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM (breadcrumb record),
  [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md) (hardware record), [B7.00.02 Allowed slot pairs](../../startup/09-images-slots-recovery/02-allowed-pairs.md) (allowed slot pairs), [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../../startup/08-boot-choice/04-attempt-counter-and-slot-switch.md) (attempt counter and slot switch).
- Sideways: C11.01.04 The vendor reboot CDB: K4 → K6 escalation without a button (vendor CDB),  (U3), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) (watchdog reset scope).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, stock-V1.7.8, munix@8e4d7b4, ARM-DDI0337G, REC:M2, REC:M13a, REC:T40.
