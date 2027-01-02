# A2.03.05 PMU-SRAM: the RAM that survives resets

> A2.03.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is PMU-SRAM, what survives in it, how fast is it, and what must live there? **Answer:** 64 KiB at 0x0309_0000 (two 32 KiB macros)
whose cells sit in the always-on **PD_PMU** domain while its port sits on the PD_LOGIC matrix: it costs exactly what SYSRAM0 costs (1.24 / 2.26 cycles
per load at 48 / 200 MHz) and is core A's third RAM port. Its contents **survive the watchdog reset, SYSRESETREQ, the CRU global soft reset and PD_HIGH
off**, and are lost only when the chip loses power (battery removal, the external ~8 s Power cut). With VD_LOGIC off (sleep flow) the cells are kept
but unreachable until VD_LOGIC returns, since every master is in PD_LOGIC or PD_HIGH. So PMU-SRAM is where everything that must outlive a reset lives —
crash record, boot counter, step marks — each with magic, version, CRC and two slots, because a reset can tear a write and nothing else protects it.
It is also the best home for DMA buffers (a port neither core-A code nor data uses) but was 98 % full in an older memory overview. **Code runs from it**
(measured 2027-01-02): a loop of NOPs there takes 1.38 cycles per NOP at 48 MHz and 1.75 at 200 MHz, the loop's count and branch included, the rates of a
zero-wait RAM and of one with the response cycle. Status: survival **SETTLED** [M REC:M2, REC:M5b, REC:M13a; V TRM table 5-1, 12-1]; code fetch **SETTLED**
[M REC:T49]; 0xFDB9 survival **[D]** (T.02.153-W); sleep-flow survival **[D]** (T.02.138-W).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020305-1 | PMU-SRAM 0x0309_0000-0x0309_FFFF, 64 KiB, PD_PMU; 2 macros; gates: interface CLKGATE5 bit 6 (0x56), `pmu_ram0/1` bits 7/8 (0x57/0x58); soft reset PMU_SOFTRST_CON bit 0; response-cycle bit GRF_INTER_CON0[6] `pmu_resp_cycle` | [V] | TRM-RKNanoD-1.0 table 12-1, ch3.7, ch4, ch5 |
| F.020305-2 | TRM ch1.1 describes it as memory "for low power sleep mode" | [V] | TRM-RKNanoD-1.0 ch1.1, ch12.1 |
| F.020305-3 | Cost: same figures as SYSRAM0 (load 1.24 / 2.26, store 1.11 / 1.25, byte accesses likewise) — so its port sits directly on the PD_LOGIC matrix | [M] | REC:T10 |
| F.020305-4 | Survival: power-on / 8 s cut ✘ [M REC:M5b]; watchdog **✔** [M REC:M2]; CRU global soft reset 0xFDB9 ✔ [D]; SYSRESETREQ ✔ [M, AIRCR value of that run not stated: possibly a core-local reset]; PD_HIGH off ✔; core-B reset ✔ | [M] [D] | REC:M5b · REC:M2 |
| F.020305-5 | With VD_LOGIC off (sleep flow) PD_PMU stays powered: PMU-SRAM cells are kept; reachable only after VD_LOGIC returns, since every master is in PD_LOGIC or PD_HIGH | [V] [D] | TRM-RKNanoD-1.0 table 5-1, 12-1, ch5.6 |
| F.020305-6 | Stock: overlay code windows run past the end of SYSRAM1 into PMU-SRAM; the reboot routine writes a text marker into PMU-SRAM's last 16 bytes just before it resets; who reads it is unknown; neither loader stage does | [V] | stock-V1.7.8 · NOTES:loader |
| F.020305-7 | MUNIX soc.toml: SYSRAM/PMU-SRAM loadable; forbidden 0x0309_FFF0-0x030A_0000 (stock reboot flag). An older memory overview (not re-checked at munix@8e4d7b4) had PMU-SRAM 98 % full (folder tables; byte reads measured as fast as SYSRAM0, fine) | [V] | munix@8e4d7b4:soc/rknanod/soc.toml |
| F.020305-8 | Stock gates: PMU-SRAM banks always on | [V] | stock-V1.7.8 |
| F.020305-9 | The loader's RAM-test strings name 0x0309_0000-0x030A_0000 among the three ranges outside its footprint; PMU-SRAM nevertheless kept a record across a watchdog reset through the loader | [V] [M] [D] | NOTES:loader · REC:M2 · the loader does not clear it, at least not the record's area |
| F.020305-10 | Under `noc_remap` = 1 the PMU-SRAM appears at 0x0000_0000 and 0x0309_0000-0x0309_FFFF becomes reserved for core A (home [A2.03.04 Boot ROM and the remap bit](04-boot-rom-and-remap.md)) | [V] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020305-11 | PMU_SYS_REG0-3 are "always on no matter what power mode"; SYS_REG0-2 are measured to survive the watchdog reset, the global soft reset and the reset request (REC:T40); SYS_REG3 across the watchdog is not read; SYS_REG3 is the loader's marker word | [V] [M REC:T40] [U] | TRM-RKNanoD-1.0 ch5.6.2 · REC:T40 |
| F.020305-12 | Echo Mini prior art keeps a log ring in PMU-SRAM across a soft reset | [S] | EXT-echo-mini-newfw-ETUDE |
| F.020305-13 | No reset-cause register exists on the chip | [V] | TRM-RKNanoD-1.0 ch3.7 absence |
| F.020305-14 | **Core A executes code from PMU-SRAM.** A loop of eight `NOP.N`, a `SUBS` and a `BNE.W` back, copied into PMU-SRAM and run with interrupts masked, took 1.38 cycles per NOP at 48 MHz and 1.75 at 200 MHz with the response cycle (the loop's count and branch included, nothing taken off); no fault; ap30emu gives the same. The address lies in the Code region of the default map (0x0000_0000-0x1FFF_FFFF, executable), and stock already runs overlay code there (F.020305-6) | [M] [V] | REC:T49 · ARM-DDI0403E B3.1 table B3-1 (default map) · stock-V1.7.8 |



## 3. Derivation
**D1. Why it survives (F.020305-1/4/5).** SRAM cells have no reset input; they keep their content while powered [D]. The watchdog, SYSRESETREQ,
0xFDB9 and block resets act on logic, not on cell supplies; PD_PMU is powered whenever the chip has power. Only loss of VD_PMU (battery removal, the
external 8 s cut that removes power) loses it [M M5b]. The other RAMs' cells also survive the soft resets, but the loader re-copies and zeroes its areas
in SYSRAM and the image's own start code claims SYSRAM, and HIGHRAM dies with PD_HIGH off ([A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)); PMU-SRAM is the only RAM nothing
overwrites on the way back in (F.020305-9) and that survives PD_HIGH off.

**D2. Why records need magic, CRC and two slots.** A reset can arrive at any instruction: a store still in the write buffer is lost
(C.020305-1, [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md)), a multi-word record can be half-written, and after a power-on the cells hold random values (F.020305-4, [A1.02.05 SRAM power-up state and data remanence](../../physics/02-memory-physics/05-sram-power-up-state-and-remanence.md)). So a
record is valid only if its magic and CRC check out; two slots written alternately guarantee one complete older record while the newer is torn. The
same property distinguishes power-on (no valid record, or a RAM signature absent) from the soft resets (signature present) [D].

**D3. Reset cause by inference (home [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md)-[B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md)).** No cause register (F.020305-13). Intentional resets write an
`intent` first; the WDT pre-warning ISR and fault handlers write their own entries; a valid record with **no** entry = "unrecorded reset" = lockup,
masked interrupts for ≥ the WDT period, or a bus stall (power off, REC:T35, and a gated APB block, REC:T22, do not stall; the PD_HIGH-on,
clock-gated case of REC:M3's hanging images is a possible stall, open [U]); no valid record = power-on (or a path that never wrote one).

**D4. PMU-SRAM as a DMA port.** It is a fifth independent port at SYSRAM speed (F.020305-3): DMA buffers there collide with neither core
A's code port (SYSRAM1) nor its data port (SYSRAM0). The constraint is size: 64 KiB, 98 % used in an older overview (F.020305-7), so buffers compete with folder tables
and records.

**D5. Why "never PMU_SYS_REG alone".** SYS_REG0-3 are four words in the PMU (only 12 bytes usable: SYS_REG0-2, measured to survive the watchdog, F.020305-11), and SYS_REG3
steers the boot ROM/loader (markers 0x18af / 0x18cf / 0x18ef / 0x18BF, [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md)): a crash record there could change the next boot path. PMU-SRAM
holds the records; SYS_REG0-2 may carry a short secondary copy (their survival is measured), never SYS_REG3.

**D6. Code in PMU-SRAM: what the NOP loop says (F.020305-14)** [D]. One pass = 8 `NOP.N` + `SUBS` (16-bit) + `BNE.W` taken = 10 instructions,
22 bytes. Zero-wait: 8 + 1 + a taken aligned branch (2, A2.01.03 row E3) = 11 cycles = 8 × **1.38** measured (1.375): the fetch keeps up with one
16-bit instruction per cycle, as from SYSRAM1. With the response cycle: 14 cycles per pass = 8 × 1.75. If every 16-bit instruction took 2 cycles
there, the pass would take 9 × 2 + 4 = 22 cycles (2.75 per NOP); 14 means the 16-bit instructions ran at about one per cycle, two per fetched word,
and the taken branch paid its 4 [D; assumes PMU-SRAM's response bit was on as in T10, which the T49 log does not list]. So PMU-SRAM serves the fetch
like a zero-wait RAM at 48 MHz and like SYSRAM with its response cycle at 200 MHz, and it is a usable third code bank for core A: code there
collides with neither SYSRAM1 (code) nor SYSRAM0 (data). Its limits are room (F.020305-7) and persistence: code placed there by the running image
is as trusted as the image, while anything found there after a reset is untrusted input and never run (R.020305-6).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020305-1 | A reset can tear a write (a store still in the write buffer, a half-written multi-word record) and power-on leaves random cells: a record kept in PMU-SRAM across resets is reliable only if it identifies itself (magic, version, length, CRC-32), exists in two slots written alternately, and each write is completed with `DSB`. Where it lives is R.020012-3 (one home); its field layout (boot counter, intent, step, fault frame) is B4.00.01 / C10.08.01 | D1, D2 | RAM 2 slots × the record (≈ 64-128 B) · code ≈ 60-100 B · cycles: one CRC-32 per write · battery 0 [D] | lost or forged-by-accident records; wrong reset classification | SETTLED (forced by D2); layout WORKING | [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md); C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM; C6.04.04 Records that say what, where, when and for whom they are |
| R.020305-2 | Same constraint as R.020012-3 (its home, [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)): SYS_REG0-2 survive the watchdog (measured) but hold only 12 bytes and SYS_REG3 steers the boot ROM / loader, so nothing that must survive may rely on PMU_SYS_REG alone; SYS_REG3 belongs to the loader protocol | D5 | 0 (placement) [D] | a 12-byte record without room for its checks; a record that steers the boot ROM | SETTLED (forced by F.020305-11) | [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md) |
| R.020305-3 | Same constraint as R.020004-4 (its home, [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md)): HIGHRAM loses its contents with PD_HIGH off and reads 0 meanwhile, so lock words and inter-core control mirrors that must outlive core B cannot live there (SYSRAM0 or PMU-SRAM) | D1; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) | as R.020004-4 [D] | silent zeros (REC:T35) or a hang after core B stops | SETTLED (forced by F.020004-5) | C3.07.19 The shared control block |
| R.020305-4 | Stock writes its reboot flag into 0x0309_FFF0-0x0309_FFFF, and 0x030A_0000 starts a reserved gap: an object there collides with stock's flag after a stock reboot, and one spanning the end of PMU-SRAM gets a DMA error or a half-written word | F.020305-6; E.020305-2 | RAM 16 B unused · code 0 · cycles 0 · battery 0 (a builder check) [D] | a DMA error or a half-written word into the gap | SETTLED (forced by F.020305-6, E.020305-2) | C13.02.03 Placement contracts; C2.01.04 PMU-SRAM: one allocation |
| R.020305-5 | A gated PMU-SRAM bank stops answering correctly (stall or silent garbage) and PMU_SOFTRST_CON bit 0 resets the RAM's logic: the crash-record RAM stays usable only if its banks are never gated and bit 0 is never asserted | F.020305-1; [A2.03.03 Sub-block (32 KiB) clock gating](03-sub-block-gating.md) | RAM 0 · code 0 · cycles 0 · battery: forgoes ≤ 2 macros' clock saving [D] | the crash-record RAM hangs, returns garbage or resets under the kernel | SETTLED (forced by F.020305-1) | C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated; [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../../startup/06-setup-door/03-register-ownership-table.md) |
| R.020305-6 | PMU-SRAM keeps whatever the previous boot (or a bug, a wild store, a runaway DMA) left: everything read back after a reset is untrusted input, usable only after validation (magic, length bounds, CRC) and never as code | D2 | RAM 0 · code ≈ 40-60 B · cycles: one CRC-32 per record once per boot · battery 0 [D] | a corrupted or planted record steering the kernel | SETTLED (forced by D2) | [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../../startup/05-handover-record/02-checks-and-read-back.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020305-1 | Power-on (battery inserted, 8 s cut) | cells random: no valid record → classify as power-on | — |
| E.020305-2 | DMA or an unaligned store crossing the end of PMU-SRAM (e.g. a word at 0x0309_FFFE) | hits the reserved gap: DMA error / half-written value and an imprecise bus fault → builder check | — |
| E.020305-3 | `noc_remap` = 1 | PMU-SRAM moves to 0x0000_0000; 0x0309_xxxx faults → never set ([A2.03.04 Boot ROM and the remap bit](04-boot-rom-and-remap.md)) | T.02.132-W |
| E.020305-4 | Sleep flow cuts VD_LOGIC | cells kept, unreachable until VD_LOGIC returns; the resume path reads the record first | T.02.138-W |
| E.020305-5 | Reset in the middle of a record write | torn newer slot; the older slot stays valid (two slots) | — |
| E.020305-6 | Watchdog reset | record kept [M REC:M2]; GPIO2's levels are kept too [M REC:T40], so POWERHOLD stays high; whether the player then reboots on battery is RS1 | T.02.007-W ([A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020305-1 | DMA buffers (the 16 KiB sector buffer first) in PMU-SRAM | cycles: removes all DMA collisions with core A's code and data ports (2.5-10 % of SYSRAM1's slots during card bursts at munix@8e4d7b4's layout) | RAM 16 KiB of PMU-SRAM (98 % full in an older overview: competes with folder tables and records) · code 0 · battery 0 | [M REC:T10 R3]; [D] | room (planner, C2.01.04 PMU-SRAM: one allocation) | pending in C2.01.04 PMU-SRAM: one allocation |
| O.020305-2 | Constant tables read in inner loops copied at boot into PMU-SRAM | cycles: avoids +0.6-1.2 per read from SYSRAM1 | RAM: the table size · code ≈ 16 B · cycles once at boot · battery 0 | [D] | — | pending in C2.01.06 Literal pools and read-only data (same as O.020301-2) |
| O.020305-3 | A hot routine whose data or tables must stay in SYSRAM1, or that runs while a DMA stream loads SYSRAM1, placed in PMU-SRAM as a third code bank (F.020305-14, D6) | cycles: removes the +0.63 / +1.22 per data access of code and data in one RAM (A2.03.01 R.020301-1) for that routine | RAM: the routine's bytes out of PMU-SRAM (98 % full in an older overview) · code 0 · cycles 0 · battery 0 | [M REC:T49] fetch works; gain [D] | room (the one allocation, C2.01.04 PMU-SRAM: one allocation) | not yet taken up; the placement belongs to C2.01.04 PMU-SRAM: one allocation |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020305-1 | the last record before a reset or power drop | store still in the write buffer when the reset hits | CRC fails at next boot | the other slot | `DSB` after every record write and before SYSRESETREQ; two slots |
| C.020305-2 | the crash record | NULL stores with `noc_remap` = 1 land in PMU-SRAM | CRC | the other slot (if spared) | never set remap; DWT null watch |
| C.020305-3 | any PMU-SRAM word | wild store or runaway DMA (no MPU); soft error ([A2.03.06 No ECC, no parity: silent corruption and what detects it](06-no-ecc-no-parity.md)) | CRC on records; none on tables | rebuild volatile tables; drop bad records | validation on read (R.020305-6); kernel-only DMA |

## 8. Protection and security
PMU-SRAM is reachable by every master like any RAM ([A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md)). Its special exposure is persistence: whatever a compromised program, a bug or a wild store writes
there is read by the **next** boot's kernel — a path from one boot's compromise or fault into the next boot's decisions **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** (reset classification, boot-loop breaker,
safe mode). Defence: records are validated data, never code, never pointers trusted without bounds (R.020305-6); the boot-loop breaker counts only what
passes validation. PMU-SRAM also keeps data across warm resets, so secrets (if any) left there survive a reboot into other code (C11.01.08 Covert channels between apps; data after power-off (remanence)).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| CR4 / F1 second row: what survives the 0xFDB9 global reset (PMU-SRAM row) | T.02.153-W ([A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md)) | PMU-SRAM kept | lost → 0xFDB9 class "record lost" | F.020305-4 |
| PMU-SRAM across the sleep flow (VD_LOGIC off, GPIO2 wake; may need the 8 s hold if wake fails): write a pattern with CRC, enter the flow, wake by GPIO2, check | T.02.138-W | pattern intact | changed → PMU-SRAM not retained in sleep: no sleep-resume design on it | E.020305-4; MM-4 |
| Answered 2027-01-01 (REC:T40): PM1 / WD3, SYS_REG0-2 across the watchdog: kept | home [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) | kept (the result) | — | R.020305-2 scope |
| PMU-SRAM over a power-on reset with battery present | answered: lost at power-off [M REC:M5b] (the 8 s cut removes power) | — | — | F.020305-4 |
| Can PMU-SRAM hold code? | answered 2027-01-02: yes [M REC:T49], 1.38 / 1.75 cycles per NOP in a loop at 48 / 200 MHz, no fault | — | a fault (it would have meant no fetch from PMU-SRAM) | F.020305-14, O.020305-3 |



## 10. Cross-links
- Up: [A2.03.01 The five RAMs and their ports](01-five-rams-and-ports.md) (the five RAMs), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (power domains), [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset-survival matrix), [A1.02.05 SRAM power-up state and data remanence](../../physics/02-memory-physics/05-sram-power-up-state-and-remanence.md) (power-up state).
- Down: C2.01.04 PMU-SRAM: one allocation (PMU-SRAM allocation), [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) (no cause register), C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM (breadcrumb record), [B6.00.03 The boot-loop breaker](../../startup/08-boot-choice/03-boot-loop-breaker.md) (boot-loop breaker), C2.00.05 Lifetimes against survival (BM-16) (lifetimes vs survival).
- Sideways: [A2.03.04 Boot ROM and the remap bit](04-boot-rom-and-remap.md) (remap), [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) (SYS_REG markers), [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) (DSB before reset), C11.01.08 Covert channels between apps; data after power-off (remanence) (remanence).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T10, stock-V1.7.8, munix@8e4d7b4, REC:M2, REC:T40, EXT-echo-mini-newfw-ETUDE, REC:M5b, REC:M13a, REC:T35, REC:T22, REC:M3, REC:T49, ARM-DDI0403E, AP30EMU.
