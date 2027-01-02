# B4.00.01 The hand-over record: layout, and why each field crosses

> B4.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: which facts must the start-up hand to the kernel so that the kernel never starts hardware itself, and in what exact format?
Answer: one **128-byte record in the producer's own RAM** (the start stage's zeroed data area), written once per boot by the start-up as its
last act, its address passed to the kernel **in r0** at the jump; the kernel copies it into its own RAM before it reuses any start-up RAM
and checks the copy; an address outside the build-declared producer window counts as "no record", never as an error. It needs to survive the jump, not a reset, so it stays out of PMU-SRAM, which keeps its 256-byte block for what must
survive a reset (two breadcrumb copies and the attempt pair; the 48 B left over stay free). It carries identity (magic,
version, length, CRC-32, generation, build id, producer, slot, boot device), reset evidence captured before the start-up changed it,
the achieved clocks, the time origin, the watchdog as armed, the internal card as handed over, the panel's reset time t₀, the tables
applied, the masters stopped, core B's state, the RAM zeroed, and where the set-up door is. Almost every field is a **hint the kernel
verifies by reading the hardware back**; the record exists for the facts that cannot be read back and to refuse a stale or foreign
record; because the kernel looks only where this boot's producer points, no record of an earlier boot can lie where it looks. It
replaces the earlier, unsized "hardware record". Status: WORKING; not built (today the kernel re-does the start-up).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120203-1 | Earlier proposal (kept as history): contents version, size, checksum; clocks as set; memory map; slot; internal storage state; screen state; end reason of the last run. (superseded in detail by the layout of § 3.2) | [D] | — |
| F.120203-2 | Earlier proposal: the kernel checks every field against the board description; a bad record stops and restarts, no guess. (the check order is B4.00.02, the failure path B4.00.03) | [D] | — |
| F.120203-3 | The live card hand-over saves 0 ms to the lit menu (the second identification is off the boot's critical path, which is the panel) and 0 B of kernel code (identification stays in the storage driver for the card slot and recovery) | [E] | AP30-EMU-TIMELINE-2026-12 |
| F.120203-4 | The clocks matter more than the storage state: today the first stage and the kernel both run the full PLL sequence | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:132, soc/rknanod/system/system.c:106] | MUNIX@8e4d7b4 |
| F.120203-5 | The internal SD NAND is SDSC: CCS = 0 (byte addressing), 4-bit high speed via CMD6 | [M REC:M6a] | AP30-RECOVERY-RECORDS |
| F.120203-6 | Start stage and kernel are in one image today; a producer outside the image (own loader) needs the record's version fields | [D] | — |
| F.B40001-1 | No reset happens between the start stage and the kernel: every reset kind passes ROM → stock loader → start stage | [V AP30-LOADER-STUDY § main flow; D] | AP30-LOADER-STUDY |
| F.B40001-2 | PMU-SRAM (0x03090000, 64 KiB, domain PD_PMU) survives the watchdog reset and SYSRESETREQ and is lost at power-off | [M REC:M2, REC:M5b] | AP30-RECOVERY-RECORDS |
| F.B40001-3 | Today the system-record block is 0x03090000-0x030900FF (256 B) and uses 16 B (magic "MSYS", boots, code, phase); the kernel reads it at entry and increments `boots` | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c, soc/rknanod/system/component.toml] | MUNIX@8e4d7b4 |
| F.B40001-4 | The ROM's words at 0x03050000/04/08 (CPU MHz, boot device code, IDB sector) are overwritten when the kernel's code is loaded at 0x03050000 | [V AP30-LOADER-STUDY § boot ROM; D] | AP30-LOADER-STUDY |
| F.B40001-5 | With noc_remap = 0 (always, B1.00.01) address 0 is the ROM, so a null store never reaches PMU-SRAM | [V TRM-RKNANOD-V1.0 ch2 memory map, GRF_INTER_CON0] | TRM-RKNANOD-V1.0 |
| F.B40001-6 | On the normal boot path the stock loader's stack ends at 0x03090000, so the loader never writes PMU-SRAM on that path; its USB-mode request buffer can overflow into PMU-SRAM (**original Hidizs firmware**) ⚠ **Can make the player unusable until reset:** a loader USB-mode request longer than the loader's buffer (about 62 sectors or more) overwrites its live stack and wedges it. Holding Power for about 8 s restarts the player; send at most 16 sectors per command. | [V AP30-LOADER-STUDY § RAM footprint] | AP30-LOADER-STUDY |
| F.B40001-7 | CRC-32 by table costs about 11 cycles per byte on this core: 124 B ≈ 1.4 k cycles ≈ 9.5 µs at 144 MHz | [D from the measured table CRC loop] | AP30-INTEGRITY-NOTES |
| F.B40001-8 | The watchdog reset enters the chip's reset tree at the CRU/IP stage, after the chip-reset stage; the GRF, GPIO2's levels and PMU_SYS_REG0-2 are measured kept across it (and across the global soft reset and SYSRESETREQ); GPIO0/1 and the CRU are not measured | [V TRM-RKNANOD-V1.0 fig 3-5; M REC:T40; U] | TRM-RKNANOD-V1.0; REC:T40 |
| F.B40001-9 | SYSRAM cells keep their contents over the watchdog reset, the global soft reset and SYSRESETREQ and lose them at power-off, so a record at any fixed SYSRAM place could also outlive its boot | [M REC:M2, REC:M5b; D for SYSRAM cells (B3.02.03)] | AP30-RECOVERY-RECORDS |
| F.B40001-10 | Each image's start code zeroes its own [bss_start, bss_end) at entry, before any C code runs | [V MUNIX@8e4d7b4 soc/rknanod/src/startup.S] | MUNIX@8e4d7b4 |
| F.B40001-11 | A branch to the kernel's entry (the producer sets VTOR and branches; no exception, no reset) leaves the general registers as the producer set them | [V ARMV7M-ARM-DDI0403E (branch instructions do not change r0-r12); D] | ARMV7M-ARM-DDI0403E |

## 3. Derivation
### 3.1 Why each field crosses (what the kernel cannot re-derive)
| Field group | Can the kernel read it back? | Why it is in the record |
|---|---|---|
| identity, generation, build id | no | refuse a stale record (a producer pointing at an old copy), a foreign one (another producer or version) or a mixed build |
| entry evidence (REG3 marker, GRF_INTER_CON0, PMU_PWRDN_ST, PMU_INT_ST at entry) | no: the start-up changes them (clears the marker, clears force_jtag, switches PD_HIGH off) | reset classification (B6.00.02): force_jtag = 1 at entry means the GRF was reset since the last MUNIX run (a power-on: the watchdog reset keeps the GRF, measured, F.B40001-8); CRU at reset values with force_jtag = 0 means a prepared reboot; the MUNIX gate table with force_jtag = 0 means an unprepared SYSRESETREQ [D] |
| previous end reason, attempts, flags | no | safe-mode and loop decisions (B6.00.03, B6.00.04) |
| boot device, IDB copy, slot | no (the ROM's words are gone, F.B40001-4) | a boot from the microSD means the internal flash is suspect; which slot's store to read |
| clocks (raw registers, derived Hz, lock result) | **yes** | cross-check; a lock failure is a recorded fact, not a silent 24 MHz (B3.02.01) |
| time origin (TIMER1 at entry and at hand-over) | partly: TIMER1 runs, its origin does not show | boot timeline, the panel's t₀ arithmetic |
| watchdog as armed | yes | cross-check (B3.02.08) |
| card facts | RCA, CCS, width, clock: not without commands | skip identification; one CMD13 confirms (B3.02.06) |
| panel t₀ and state | no | the kernel waits only the rest of the reset pulse (B3.02.10) |
| pin table and CRU table applied | yes (read-back) | the CRCs name *which* table was applied; the read-back confirms the registers |
| masters stopped, PD_HIGH, core B | yes | cross-check (B3.02.05, B3.02.09) |
| RAM zeroed | no | the memory manager starts from the truth (B3.02.03) |
| door address and CRC | the header yes, the provenance no | discovery of the set-up door (B5.00.06) |

### 3.2 Layout (little-endian, 128 B, in the producer's RAM; address in r0)
| Off | Size | Field | Values and rule |
|---|---|---|---|
| 0x00 | 4 | `magic` | "MXHO" |
| 0x04 | 2 | `ver_major` | 1; the kernel requires equality |
| 0x06 | 2 | `ver_minor` | additive fields only; unknown trailing fields ignored, missing ones defaulted |
| 0x08 | 2 | `length` | 128 |
| 0x0A | 2 | `flags` | b0 TRIAL, b1 FW2_FAILED, b2 SAFE_MODE_REQ, b3 CLK_ENOLOCK, b4 CARD_LIVE, b5 DEV_IMAGE (debug port kept), b6 DOOR_FROM_LOADER, b7 I2C_STUCK, b8-10 IDB copy index, b11 PD_HIGH_FAULT, b12 PLAYON_AT_ENTRY (the Power line was high at start-stage entry), b13-14 START_CAUSE (0 unknown, 1 KEY, 2 VBUS, 3 RESTART), b15 reserved 0 |
| 0x0C | 4 | `generation` | the attempt pair's boot generation after this boot's increment (B6.00.04) |
| 0x10 | 8 | `build_id` | the slot manifest's build id |
| 0x18 | 1 | `producer` | 1 image stage, 2 own loader, 3 test-image start code |
| 0x19 | 1 | `slot` | 1 FW1, 2 FW2 |
| 0x1A | 1 | `boot_dev` | the ROM's boot-source code: 2 internal flash, 5 microSD (0 = not captured) |
| 0x1B | 1 | `prev_end` | classified end reason of the last run (closed enum, B6.00.02) |
| 0x1C | 2 | `entry_marker` | REG3 low 16 bits seen at entry (0x18DF FW1 marker, 0x18CF FW2 marker, 0x18EF repeat marker, 0, other → 0xFFFF) |
| 0x1E | 2 | `attempts` | the start-up's attempt counter (B6.00.04) |
| 0x20 | 4 | `grf_ic0_entry` | GRF_INTER_CON0 at entry |
| 0x24 | 2 | `pwrdn_st_entry` | PMU_PWRDN_ST at entry |
| 0x26 | 2 | `int_st_entry` | PMU_INT_ST at entry |
| 0x28 | 4 | `apll_con0` | as left |
| 0x2C | 4 | `apll_con1` | as left (lock bit included) |
| 0x30 | 2 | `clksel0` | as left (core A and core B dividers) |
| 0x32 | 2 | `clksel1` | as left (APB divider) |
| 0x34 | 2 | `mode_con` | as left (bit 0 APLL normal/slow, bit 5 ACODEC PLL select) |
| 0x36 | 2 | `resp_bits` | GRF_INTER_CON0 bits 5, 6, 12-15 as left (all 0 on every T-144 point) |
| 0x38 | 4 | `sys_hz` | derived from the registers |
| 0x3C | 4 | `pclk_hz` | derived |
| 0x40 | 2 | `lock_us` | APLL lock time measured on TIMER1 (0xFFFF = no lock) |
| 0x42 | 1 | `op_table` | operating-point table id held by the door (1 T-144, 2 T-200 way back, 3 T-148, 4 T-150) |
| 0x43 | 1 | `op_point` | the point the start-up left (e.g. OP-2) |
| 0x44 | 4 | `t_entry` | TIMER1 low word (down-counter, stored inverted) at start-up entry |
| 0x48 | 4 | `t_handover` | TIMER1 low word (inverted) just before the jump |
| 0x4C | 1 | `wdt_torr` | as armed (0xFF = not armed) |
| 0x4D | 1 | `wdt_pclk_div` | pclk divider in force when it was armed |
| 0x4E | 2 | `acodec_pll` | 0 = untouched (it is never set up before run time) |
| 0x50 | 1 | `card_host` | 1 = the internal-flash (EMMC) host |
| 0x51 | 1 | `card_state` | 0 none, 1 idle (CMD0 sent), 2 TRAN live |
| 0x52 | 1 | `card_width` | 1 or 4 |
| 0x53 | 1 | `card_flags` | b0 CCS, b1 HS, b2 busy seen at entry |
| 0x54 | 2 | `card_rca` | |
| 0x56 | 2 | `card_clk_khz` | |
| 0x58 | 4 | `card_sectors` | |
| 0x5C | 4 | `card_cid_crc` | CRC-32 of the CID |
| 0x60 | 4 | `panel_t0` | TIMER1 low word (inverted) when the panel reset went low (0 = not begun) |
| 0x64 | 2 | `panel_min_low_ms` | the reset-low time the panel sequence requires (B3.02.10) |
| 0x66 | 1 | `panel_state` | 0 untouched, 1 reset held low, 2 released |
| 0x67 | 1 | `masters` | stopped or held: b0 DMAC1, b1 DMAC2, b2 SFC, b3 EBC, b4 USB core reset + PHY suspended, b5 core B held |
| 0x68 | 4 | `pin_table_crc` | CRC-32 of the pin table applied (builder-generated) |
| 0x6C | 4 | `cru_table_crc` | CRC-32 of the gate/reset table applied (builder-generated) |
| 0x70 | 4 | `ram_zeroed` | bitmap of the 18 SYSRAM macros zeroed (b0-9 SYSRAM0, b10-17 SYSRAM1), b30 PD_HIGH off, b31 reserved |
| 0x74 | 4 | `door_addr` | the set-up door block (B5.00.04) |
| 0x78 | 4 | `door_crc` | CRC-32 of the door block with its CRC field zero |
| 0x7C | 4 | `crc32` | CRC-32 (IEEE 802.3 polynomial) over 0x00-0x7B |

Changes against the research layout: `acodec_pll` moved to 0x4E (it is always 0 at hand-over), and `op_table` / `op_point` take
0x42-0x43, because the kernel's clock handler needs to know which point table the door holds before its first decision (B5.01.01);
`I2C_STUCK` and `PD_HIGH_FAULT` became flags (B3.02.10, B3.02.02); PLAYON_AT_ENTRY and START_CAUSE carry what the boot choice read at entry
(B6.00.06, B6.00.07). The total stays 128 B; magic, version, length, CRC-32 and generation are unchanged by the move out of PMU-SRAM
(§ 3.3); only the place and the way it is found changed.

### 3.3 Where the record lives, and why there
**Claim 1: the record has to survive the jump, not a reset, so it lives in the producer's own RAM and its address travels in r0.** It is
written last, read once, and no reset lies between the start stage and the kernel (F.B40001-1). Nothing about it needs PMU-SRAM's survival
(F.B40001-2): a record that survived a reset would be one the kernel must refuse anyway. So the producer keeps the 128 B in its own zeroed
data area (the start stage's bss, zeroed by its start code at every entry, F.B40001-10), fills it there, computes the CRC last, puts the
address in r0, sets VTOR and branches to the kernel's entry (F.B40001-11). The kernel's entry code keeps r0 in a callee-saved register
across its own bss zeroing and stack set-up and hands it to the first C function, whose first act is to copy the 128 B into the kernel's
own RAM; every check of B4.00.02 runs on that copy. Only then may the memory manager reuse the start stage's RAM, and only once the copy's CRC has passed and nothing of the start
stage is still in use there (B4.00.02 Claim 5) [D]. The order at the kernel's entry is
fixed: keep r0 first, then zero the kernel's bss and set up its stack, then copy; r0 survives the zeroing because it sits in a register,
and the record survives it because it lies outside everything the entry code writes. Breaks if: the record lay inside the kernel's
loaded sections, data, bss or initial stack, because the entry code's zeroing (or the first pushes) would destroy it before the copy; the
builder refuses such a link (R.B40001-7, Claim 1a). Or the entry code clobbered r0 before saving it (a build check on the entry code,
R.B40001-5).

**Claim 1a: the producer window is disjoint from the kernel's own RAM by a build check, not by luck.** The start stage already runs while
it loads the kernel, so its code and stack cannot lie under the kernel's loaded bytes; its bss, where the record is, could still overlap
the kernel's bss, data or initial stack, which are written only after the jump. The builder therefore intersects, from the two link
maps, every producer window with the kernel's data, bss and initial-stack ranges and fails the build on any overlap (R.B40001-7). Cost:
builder time only (a handful of interval compares per window), 0 on the device [D]. Breaks if: a range is written at run time that the
link map does not show: the check covers the initial stack's declared size, and a stack that grows past it is an overflow, a fault
of its own outside this check.

**Claim 2: the kernel accepts r0 only inside a window the build declares, and only for the whole record.** Before the copy the kernel
checks that r0 is word-aligned and that all 128 B, r0 up to r0 + 127 and not only the start, lie inside a producer window compiled into it
from the build map (the start stage's zeroed data area for producers 1 and 3; an own loader's RAM for producer 2). The windows exclude the
door block and, by R.B40001-7, the kernel's loaded sections, data, bss and initial stack; PMU-SRAM and HIGHRAM are never a window (HIGHRAM
is unpowered at hand-over and reads 0). The containment is computed without overflow: (r0 − start) ≤ (size − sizeof(record)) (record size taken from its type, not a literal 128; valid only because a build check makes every window ≥ sizeof(record), R.B40001-8) as unsigned numbers, so
an r0 just below 4 GiB cannot wrap round into the window. Anything else counts as **"no record"**: END_NO_RECORD, the same outcome as a
record that fails its identity (B4.00.02 step 1) and handled by the same counted path (B4.00.03), never as an error of its own (no fault,
no panic, no separate end reason) and without a single load from the address [D]. Cost: per window 1 subtract and 1 compare, plus the
alignment test; ≈ 10 instructions for two windows.

**Claim 3: no record of an earlier boot can lie where the kernel looks.** SYSRAM keeps its cells over every reset but power loss
(F.B40001-9), so a record at a *fixed* place, in SYSRAM or in PMU-SRAM, could be found by a kernel whose producer failed to write one. Here
the kernel looks only where this boot's producer points, and the producer points only after it has written, into a buffer its own start
code zeroed at this entry. A producer bug that passes r0 without writing leaves zeros (magic fails); one that points at an old copy elsewhere
is refused by the generation (B4.00.02 step 2) [D]. This removes the stale-record case at its root instead of relying on the generation
alone.

**Claim 4: PMU-SRAM's 256-byte block then holds exactly what must survive a reset.** Two breadcrumb copies of 88 B each (intent, step,
fault frame, counters; layout C10.08.01) and the start-up's attempt pair of 2 × 16 B (B6.00.04) = 208 B; the 48 B left over stay free;
the record's earlier 128 B there would have made 336 B [D from C10.08.01's field list]. The block's map (offsets) is fixed by the
PMU-SRAM allocation (C2.01.04). The crash record holds **no audio counters**: they are not crash evidence and become a normal status of
the audio service, read while the system runs. So neither breadcrumb copy nor the spare
carries them, and the earlier 132-byte variant (2 × 132 B + 32 B = 296 B, which did not fit) is gone. The 48 free bytes are not assigned
to anything; a later field claims them only through the allocation's own change (C2.01.04).

**Claim 5: written last, copied first.** The producer fills the record in its RAM as facts become known, computes the CRC last, executes
DSB, then sets VTOR and branches (B4.00.04). The kernel copies and checks it before it reuses any start-up RAM or writes the breadcrumb
(R.120203-4) [D].

**Claim 6: the record is small on purpose.** Fields the kernel re-derives anyway (memory map, allowed clock table, pin table) are not
copied; only their identity (CRCs) crosses. Every field costs 1-8 B and one comparison; the whole check is ≈ 0.5 ms at T-144, dominated
by the door CRC (B4.00.02) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120203-1 | The record carries magic, version, bounded length, CRC-32 and the boot generation; the kernel refuses any other | § 3.1; self-identifying records | 128 B (producer RAM, then the kernel's copy) · ~0 extra code · 1.4 k cycles · 0 | a stale or foreign record trusted | WORKING |
| R.120203-2 | Every field is checked against the board description and the hardware; a hard failure ends with a counted reset, never a guess (B4.00.03) | F.120203-2 | see B4.00.02 | wrong clocks or slot | WORKING |
| R.120203-3 | Keep it small and about order: no copies of state the kernel re-derives anyway; tables cross as CRCs | Claim 6 | 0 | RAM and code for nothing | WORKING |
| R.120203-4 | The record lives in the producer's own RAM and its address is passed in r0 at the jump; the kernel copies it into its own RAM before it reuses any start-up RAM | Claims 1, 5 | 128 B kernel RAM for the copy · ≈ 20 B entry code (keep r0, copy) · ≈ 40 cycles · 0 | the kernel overwrites its own input, or reads a record left by an earlier boot | WORKING |
| R.B40001-1 | 128 B in the producer's zeroed data area with the layout of § 3.2; CRC-32 last; one writer per boot (the producer), one reader (the kernel, on its copy) | § 3.2, Claims 1, 5 | 128 B producer RAM (free after the copy) · ~150 B producer code [D] · ≈ 2 k cycles · 0 | torn or unreadable record | WORKING |
| R.B40001-2 | Producers of either place (image stage, own loader, test-image start code) write the same layout; `ver_major` equality, `ver_minor` additive | B4.00.04 | 0 | the kernel tied to one producer | WORKING |
| R.B40001-3 | Entry evidence is captured in the first instructions, before any register it describes is changed | § 3.1; B3.01.02 | 4 APB reads · ~20 B | the reset cause is lost | WORKING |
| R.B40001-4 | The kernel accepts r0 only word-aligned and with all 128 B (r0 … r0 + 127, not only r0) inside a producer window declared by the build (which excludes the door block and, by R.B40001-7, the kernel's own ranges; never PMU-SRAM or HIGHRAM), tested as (r0 − start) ≤ (size − sizeof(record)) (record size taken from its type, not a literal 128; valid only because a build check makes every window ≥ sizeof(record), R.B40001-8) unsigned; anything else counts as "no record" (END_NO_RECORD, the path of B4.00.03), never as an error of its own, without a load from the address | Claim 2 | ≈ 16 B of window constants · ≈ 30 B · ≈ 10 cycles · 0 | a wild r0 read as a record, a record running past its window's end accepted, a fault or a load from an unpowered bank | WORKING |
| R.B40001-5 | The kernel's entry code keeps r0 in a callee-saved register across its bss zeroing and stack set-up and passes it to the first C function, whose first act is the copy; the builder checks the entry code does not write that register first | Claim 1 | 0 · ≈ 4 B · 2 cycles · 0 | the address lost, every boot END_NO_RECORD | WORKING |
| R.B40001-6 | PMU-SRAM's 256-byte block holds only what must survive a reset: two breadcrumb copies (88 B each) and the attempt pair (2 × 16 B); the remaining 48 B stay free; the crash record holds no audio counters (they are a normal service status) | Claim 4 | 208 B PMU-SRAM · 0 · 0 · 0 | the block overflows; a reset-survival block holding a jump-only record or service status | WORKING |
| R.B40001-7 | Build check: no producer window overlaps the kernel's data, bss or initial stack (nor its loaded sections or the door block); the builder intersects the ranges from both link maps and fails the build on any overlap | Claims 1, 1a | 0 · 0 on the device (builder only) · 0 · 0 | the kernel's entry code zeroes or pushes over the record before the copy: every boot reads zeros (END_NO_RECORD) or, worse, a half-overwritten record | WORKING |
| R.B40001-8 | Build check: every producer window is at least sizeof(record) bytes, and the window test uses sizeof(record) from the record's type, never a literal 128. Without it, (r0 − start) ≤ (size − sizeof(record)) in unsigned arithmetic wraps for a smaller window and lets any address through. | C12.01.01 | code: one static assert per window; RAM 0; cycles 0 at run time; battery 0 | the wrapped window test (the rule's last sentence) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120203-1 | bad record | counted reset, then the end state of B4.00.03 | T.S1-05 |
| E.120203-2 | record version newer than the kernel knows (own loader later) | major differs → refused; minor newer → accepted, unknown fields ignored | T.S1-10 |
| E.120203-3 | a soft reset leaves the previous record in RAM (SYSRAM keeps its cells, F.B40001-9) | never found: the producer's buffer is zeroed at entry and the kernel looks only at this boot's r0; a producer bug pointing at an old copy → generation ≠ attempt-pair generation → refused | T.S1-05 |
| E.B40001-1 | power-on: SYSRAM and PMU-SRAM random, a valid-looking magic by chance | the producer's buffer is zeroed before it is filled; a random breadcrumb or attempt pair is handled by the cold-boot rule (B4.00.03 Claim 4); CRC + generation + build id refuse anything else (false accept ≈ 2⁻³² × P(generation and build id match)) | T.S1-05 |
| E.B40001-2 | test image without a start stage | links the same start code; `producer` = 3 | T.B4.001-E |
| E.B40001-3 | the loader's USB-mode overflow wrote PMU-SRAM before a reboot (**original Hidizs firmware**) | the record is not there (it is written later, in the producer's RAM); the breadcrumb and attempt pair fail their CRCs → treated as damaged, not fresh (B4.00.03 Claim 4) | T.B4.002-E |
| E.B40001-4 | r0 outside every producer window, misaligned, starting inside a window but running past its end, near 4 GiB (wrap), or in the kernel's own ranges (a producer bug, or a producer of another build) | counts as "no record" (END_NO_RECORD, counted by B4.00.03), not as an error; no load from r0 | T.B4.009-E |
| E.B40001-5 | an own loader (producer 2) places the record in its own RAM | accepted only if that RAM is a declared producer window of this build | T.S1-10 |
| E.B40001-6 | the kernel's bss (or data, or initial stack) grows into the start stage's data area after a change | the builder refuses the link (R.B40001-7); no image with the overlap exists | T.B4.010-H |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120203-1 | The kernel skips the second card identification using the record | order only (0 ms to the menu, ≈ 7.5 ms off the kernel's base task) | 16 B of record fields · ~40 B CMD13 check in the kernel | C6.01.05 | WORKING |
| O.B40001-1 | Tables cross as CRCs, not copies | ≈ 200-400 B of record avoided | 8 B | B4.00.02 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120203-1 | the record | wild store or a master between the write and the copy, soft error, a producer pointing at an old copy, foreign producer | window check, CRC, generation, build id, closed sets, read-back (B4.00.02) | counted reset (B4.00.03) | R.120203-1/2, R.B40001-1, R.B40001-4; masters stopped before the write (B3.02.05) |

## 8. Protection and security
Produced and consumed inside trusted code. The CRC detects accidents, not a party: any native code can rewrite the producer's RAM before
the jump and recompute a CRC (no MPU). A checked app cannot form the address (the app checker refuses it); an unchecked native app never runs. So a
forged record is in scope only for a trusted-image bug, and the read-back of every readable field bounds what a forgery can claim to
the non-readable fields (end reason, attempts, t₀), none of which can lift a safety limit: the start limit on volume is applied at every
start regardless of the record (C7.09.02).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Moving the start code and adding the record keep the picture, the song and the start time | T.12.021-E | same or shorter | longer | the migration step |
| Record refused in every bad case in the emulator (stale, foreign, bad clock, random PMU-SRAM) | T.S1-05 | counted reset, bounded | loop or acceptance | R.120203-2 |
| Test image start code writes a valid record | T.B4.001-E | producer 3 accepted | refused | R.B40001-2 |
| Loader USB-mode overflow into PMU-SRAM (**original Hidizs firmware**) then a normal boot | T.B4.002-E | record accepted; breadcrumb and attempt pair treated as damaged (counted as K) | a damaged pair read as fresh | E.B40001-3 |
| r0 outside the windows, misaligned, past a window's end, near 4 GiB, or inside the kernel's bss (emulator) | T.B4.009-E | "no record" (END_NO_RECORD) with no load from r0 and no fault | a load, a fault or an acceptance | R.B40001-4 |
| A link whose kernel bss, data or initial stack overlaps a producer window (builder test with a forced overlap) | T.B4.010-H | build refused, naming both ranges | the image links | R.B40001-7 |

## 10. Cross-links
- [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](02-checks-and-read-back.md) — the order in which the kernel checks each field, and the cost.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](03-failure-policy-and-end-state.md) — a hard mismatch is a counted reset ending in a named stop state.
- [B4.00.04 Who writes the hand-over record, when, and how two producers choose a version](04-producers-and-versions.md) — who writes it, when, and how versions are chosen.
- [B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal](../06-setup-door/06-versioning-and-discovery.md) — the door is found only through `door_addr`.
- [B3.02.01 First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point](../04-first-set-up/01-clocks.md) — produces the clock fields and CLK_ENOLOCK.
- [B3.02.06 First set-up of storage: the internal SD NAND identified once and handed over live; microSD left to the kernel](../04-first-set-up/06-storage.md) — produces the card fields.
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../04-first-set-up/10-board-chips.md) — produces `panel_t0`.
- [B6.00.02 Reading the evidence and classifying the last reset](../08-boot-choice/02-classification.md) — reads the entry evidence and `prev_end`.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — the two-copy attempt pair in PMU-SRAM that holds `generation` and `attempts`.
- C2.01.04 PMU-SRAM: one allocation — the map of the 256-byte block: two breadcrumb copies and the attempt pair, no hand-over record.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — the 88-byte breadcrumb copies beside the attempt pair; no audio counters in the crash record.
- C0.00.01 What MUNIX is — the kernel takes what start-up made available through this record.
- C1.01.38 Door client: the kernel's only way to the set-up door — the kernel's only call site into the door, found through the record; on the kernel side it keeps r0 over the bss zeroing, tests the window and copies first.
- C12.01.01 Build-time invariants: the catalogue (B1-B17), what the builder checks today, and its gaps — where the window-overlap check R.B40001-7 is registered among the builder's checks.
- R1.04.15 ADR: a checked hand-over record instead of re-doing start-up — the decision to check a record instead of re-doing start-up.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch2 memory map, ch3.7 CRU, GRF_INTER_CON0, ch5 PMU); ARMV7M-ARM-DDI0403E; MUNIX@8e4d7b4; AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS
(REC:M2, REC:M5b, REC:M6a, REC:T40); AP30-EMU-TIMELINE-2026-12; AP30-INTEGRITY-NOTES (CRC cost).
