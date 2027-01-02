# B4.00.02 How the kernel checks the hand-over record: order, read-back, cost

> B4.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: in which order does the kernel check the record, what does it read back from the hardware, what is a hard and what a soft
mismatch, and what does it cost?
Answer: first the address the producer passed in r0 is checked against the build's producer windows (word-aligned, the whole 128 B
inside; anything else is "no record", never an error of its own) and the 128 B are copied into the kernel's RAM; then thirteen steps on the copy, cheapest and most decisive first: identity and CRC, generation, build id, closed value sets, then the readable
facts against the hardware (clocks, time base, watchdog, masters and power, pins and tables), then the set-up door, and last the two
soft facts (the live card and the panel's t₀) and the zeroed RAM. Steps 0-10 are **hard**: a mismatch means damaged start-up, damaged RAM,
or a foreign or stale producer, and ends in a named end reason and a counted reset (B4.00.03). Steps 11-13 are **soft**: a mismatch
selects the slow path (identify the card, wait the full panel reset, zero the rest) and never resets. Cost at T-144 (core A 144 MHz,
pclk 36 MHz): ≈ 60 register reads (≈ 4 µs), record CRC (≈ 10 µs), door CRC (≈ 0.39 ms), one CMD13 (≤ 0.1 ms): **≈ 0.5 ms** once per boot,
off the boot's critical path. Status: WORKING; not built.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B40002-1 | CRU, GRF, PMU, GPIO, timer, watchdog, DMAC and MSHC registers are readable by core A in privileged mode at any time | [V TRM-RKNANOD-V1.0 ch3-ch20 register tables] | TRM-RKNANOD-V1.0 |
| F.B40002-2 | An APB register access costs about 2 pclk cycles plus the bridge's fixed latency, not a fixed time at any clock: at pclk 36 MHz ≈ 56 ns + core cycles | [V TRM-RKNANOD-V1.0 ch1 bus; D] | TRM-RKNANOD-V1.0 |
| F.B40002-3 | CRC-32 by table ≈ 11 cycles per byte: 124 B ≈ 1.4 k cycles; a 5 KB block ≈ 56 k cycles (0.39 ms at 144 MHz, 0.28 ms at 200 MHz) | [D] | AP30-INTEGRITY-NOTES |
| F.B40002-4 | TIMER1 is a free-running 64-bit down-counter on the 24 MHz crystal select once started; two reads that differ prove it counts | [V TRM-RKNANOD-V1.0 ch timers; V MUNIX@8e4d7b4 soc/rknanod/kport/ktime.c] | TRM-RKNANOD-V1.0 |
| F.B40002-5 | SRAM above about 150 MHz needs the response cycle (GRF_INTER_CON0 bits 6, 12, 13 for SYSRAM0/1 and PMU-SRAM, 14, 15 for HIGHRAM); without it reads return wrong data with no fault | [V TRM-RKNANOD-V1.0 ch12.3.1] | TRM-RKNANOD-V1.0 |
| F.B40002-7 | An access to core-B memory or the mailbox with PD_HIGH **off** (clock on or off) does not hang: reads return 0, stores are lost (7 of 7 runs); a store to an APB block with its pclk gated is lost silently. Not covered: an access with the domain **powered** and its bus clock gated, where an earlier run saw a store never complete (core B's `hclk_cal_core` gated, PD_HIGH on) — a possible stall until tested (C-71) | [M REC:T35 7/7 (PD_HIGH off only), REC:T22, REC:RESET-1; M REC:M3 run 2] | AP30-RECOVERY-RECORDS |
| F.B40002-6 | A CMD13 (SEND_STATUS) to a selected card returns its R1 status including CURRENT_STATE (4 = TRAN) and the error bits | [S SD-PLS-3.01 § 4.10.1] | SD-PLS-3.01 |

## 3. Derivation
### 3.1 The check order
| # | Check | Reads | Mismatch → | Cost at T-144 |
|---|---|---|---|---|
| 0 | **Place and copy:** r0 word-aligned and all 128 B (r0 … r0 + 127, not only r0) inside a producer window of this build, tested as (r0 − start) ≤ (size − sizeof(record)) unsigned; the windows exclude the door block and, by build check (B4.00.01 R.B40001-7), the kernel's loaded sections, data, bss and initial stack; never PMU-SRAM or HIGHRAM. Then copy the 128 B into the kernel's RAM; steps 1-13 read only the copy | r0 only, then 128 B | counts as "no record": END_NO_RECORD (hard, the same outcome as step 1), never an error of its own; no load from r0 | ≈ 10 cycles + ≈ 40 cycles copy |
| 1 | **Identity:** magic "MXHO", `length` = 128, `ver_major` = 1, CRC-32 over 0x00-0x7B | record only | END_NO_RECORD (hard) | 1.4 k cycles ≈ 10 µs |
| 2 | **Generation** equals the generation of the newest valid attempt-pair copy (B6.00.04) | attempt pair (PMU-SRAM) | END_STALE_RECORD (hard) | < 0.1 µs |
| 3 | **Build:** `build_id` equals the compiled-in id | record | END_MIXED_BUILD (hard) | < 0.1 µs |
| 4 | **Closed sets:** `producer`, `slot`, `boot_dev`, `entry_marker`, `prev_end`, `op_table`, `op_point`, `card_state`, `panel_state` inside their enums; reserved bits 0 | record | END_BAD_RECORD (hard) | < 0.2 µs |
| 5 | **Clocks:** APLL_CON0/1, CLKSEL0/1, MODE_CON, GRF_INTER_CON0 equal the fields; `sys_hz`/`pclk_hz` recomputed equal; the point is a row of the door's table `op_table`; response bits set **iff** the point needs them (none on T-144; bits 6, 12, 13 on the 200 MHz way back); 24 MHz only together with CLK_ENOLOCK | 6 APB | END_HANDOVER_CLOCK (hard) | ≈ 0.4 µs |
| 6 | **Time:** TIMER1 counting (two reads differ); `t_entry` ≤ `t_handover` ≤ now (as elapsed times) | 4 APB | END_HANDOVER_TIME (hard) | ≈ 0.3 µs |
| 7 | **Watchdog:** if `wdt_torr` ≠ 0xFF: WDT_CR enabled and TORR equal; the counter decreasing over two reads | 4 APB | END_HANDOVER_WDT (hard) | ≈ 0.3 µs |
| 8 | **Masters and power:** DMAC1 ChEnReg = 0; SFC, EBC, DMAC2 resets asserted; `cal_core` asserted; PMU_PWRDN_ST agrees with `ram_zeroed` b30; USB core in reset and PHY suspended if `masters` b4 | ≈ 8 APB | END_HANDOVER_MASTERS (hard) | ≈ 0.6 µs |
| 9 | **Pins and tables:** POWERHOLD DR/DDR = 1; amp enable 0; DAC supply 0; mute 1; Bluetooth power 0; backlight 0; force_jtag 0 unless DEV_IMAGE; remap 0; `pin_table_crc` and `cru_table_crc` equal the compiled tables; CLKGATE0-9 and SOFTRST0-3 equal the CRU table | ≈ 30 APB | END_HANDOVER_PINS (hard) | ≈ 2.5 µs |
| 10 | **Door:** the block at `door_addr`: magic, major = required, minor ≥ required minimum, size, CRC equals `door_crc` and the block's own header CRC (B5.00.06) | 5 KB of RAM | END_NO_DOOR (hard) | ≈ 0.39 ms |
| 11 | **Card (soft):** if CARD_LIVE: CMD13 with `card_rca` → TRAN, no error bits, host clock and width equal the fields; else or on failure the storage driver identifies the card | 1 command | slow path: identify (≈ 7.5 ms) | ≤ 0.1 ms |
| 12 | **Panel (soft):** `panel_state` = 1 and `panel_t0` elapsed ≥ 0 → the panel task waits max(0, `panel_min_low_ms` − elapsed); else the full sequence | record | slow path: full reset pulse | 0 |
| 13 | **RAM (soft):** `ram_zeroed` covers the builder's "handed out" set; else the memory manager zeroes the rest itself and logs it | record | slow path: zero the rest (≈ 0.19 ms per 100 KiB at 144 MHz, as Claim 5's ≈ 45 µs per 24 KiB, [E]) | 0 |

**Claim 1: the order is cheapest-decisive first, and no step reads what an earlier step has not made safe to read.** Steps 1-4 touch
only the record's copy and cost ≈ 11 µs; a wild address (or a record running past its window's end) fails step 0 before any load and is treated exactly as a missing record, and a random or stale record fails steps 1-2 and never leads to reading hardware through a wrong
assumption. Step 5 comes before any step that measures time or talks to a block, because a wrong clock makes every timing derived from
it wrong (F.B40002-5: a missing response bit corrupts reads silently, so it must be confirmed before the kernel runs long on that clock).
Step 10 comes after the hardware checks because it is the most expensive, and a hardware mismatch already decides the outcome [D].
Breaks if: the response bits were wrong *and* the record CRC loop itself read corrupted data. On T-144 no bit is needed, and on the
way-back table the producer set the bits before the rise (B5.01.01), so the kernel's first instructions already run on a correct
setting; the check confirms it.

**Claim 2: hard vs soft follows from "can the kernel continue without re-doing start-up work?"** A wrong clock, a running master, a wrong
pin or a missing door cannot be repaired by the kernel without set-up code of its own (which would put start-up back into the kernel,
against the layer boundary), so it is hard. A card not in TRAN, a missing t₀ or an un-zeroed range each has a slow path that uses only
kernel operations and door calls (identification is a storage-driver protocol, the panel sequence is door operation 8, zeroing is the
memory manager's), so it is soft [D].

**Claim 3: the record is a hint, never trusted alone.** Every field that steps 5-9 can read back is read back. What remains unverified
(end reason, attempts, t₀, boot device, which RAM was zeroed) can at worst select a slower path or a safer boot choice; none can lift a
safety limit [D].

**Claim 3a: a check passes only on a non-zero match.** An unpowered block reads 0 and a store to a gated APB block is lost (F.B40002-7),
and many "good" states are zero (a disabled channel, a cleared interrupt). So each read-back step pairs every zero it expects with at least one non-zero value from
the same block that proves the block answered: a reset bit that must read 1 (SFC, EBC, DMAC2, `cal_core`), the lock bit, a non-zero
TORR, TIMER1's changing value, the expected non-zero CLKSEL/APLL words, a status bit set. A block that reads all zeros where a non-zero
value is expected fails its step [D]. The one access that might instead stall, a powered domain with its bus clock gated (C-71), is
never made by the checks: step 8 reads core B's state only through CRU and PMU registers, never core-B memory or the mailbox; if some read
ever stalled, the watchdog armed by the start-up ends it as a counted reset.

**Claim 4 (cost).** ≈ 60 APB reads at ≈ 2 pclk + core overhead ≈ 60-70 ns each ≈ 4 µs; CRC of 124 B ≈ 10 µs; the door CRC 0.39 ms;
CMD13 ≤ 0.1 ms with the host's command overhead. Total ≈ 0.5 ms at 144 MHz (≈ 0.4 ms at 200 MHz), once per boot. It runs while the
panel's reset pulse runs (B3.01.05), so it costs 0 ms to the lit menu [D].

### 3.2 After the checks
The kernel writes the record's generation into the breadcrumb as "consumed" (C10.08.01), so no later code path can take the same record
twice. The start-up's RAM (stack, first-stage code and the producer's copy of the record, which the kernel already copied in step 0) can
then be given to the memory manager, which zeroes it before it hands it out (it is not in `ram_zeroed`: the start stage was running in it) [D].

**Claim 5: the start stage's RAM is zeroed only after the copy is proven and only when nothing of the start stage is still in use.**
Two conditions, both checked by the kernel before the first store: (a) step 1 has verified the copy's CRC-32, so the producer's buffer is
no longer the only good copy of the record (a zeroing before that point would destroy the input of a check that has not yet run, and a
failed CRC ends in a reset anyway); (b) nothing in the range is still live: the kernel's stack pointer is not in it (the kernel's initial
stack lies outside every producer window, B4.00.01 R.B40001-7), VTOR does not point into it (the kernel's table at 0x03004000 is live
since the jump, B3.02.07), and the door's resident block is not in it (the door is found at `door_addr` with its size from its header;
if the build places the door in the start stage's RAM, that block is cut out of the range and never zeroed or handed out). If a
condition fails, the range stays out of the free pool (logged; ≈ 24 KiB less free RAM, no reset) [D]. Cost of the checks: 3 range
compares (SP, VTOR, the door's block) ≈ 10 instructions. Cost of the zeroing: ≈ 24 KiB ≈ 6 k word stores ≈ 45 µs at 144 MHz, an
**estimate** (one store per cycle through the write buffer) until measured on the device (T.B4.012-M) [E].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B40002-1 | The kernel checks the record in the order of § 3.1 (step 0 first: window check and copy) before it touches any block or reuses start-up RAM | Claim 1 | 128 B RAM for the copy · ≈ 300-400 B kernel code [D] · ≈ 72 k cycles (0.5 ms) once · ≈ 0 | decisions on a wrong clock or a foreign record | WORKING |
| R.B40002-2 | Every readable field is read back; the record is never trusted alone | Claim 3 | included above | running on stale facts | WORKING |
| R.B40002-3 | Steps 0-10 are hard (end reason + counted reset); steps 11-13 are soft (slow path, logged, never a reset) | Claim 2 | 0 | guessing, or resets for repairable facts | WORKING |
| R.B40002-4 | The check never repairs hardware state itself: no clock write, no master stop, no pin write before step 10 passes | Claim 2; layer boundary | 0 | set-up code back in the kernel | WORKING |
| R.B40002-6 | Every hard step includes at least one non-zero expected value per block it reads; all-zero where non-zero is expected is a mismatch | Claim 3a | ≈ 10 extra reads | an unclocked block read as "stopped and clean" | WORKING |
| R.B40002-5 | After the checks the kernel marks the generation consumed in the breadcrumb | § 3.2 | 4 B · ~12 B · 1 store | a record taken twice | WORKING |
| R.B40002-7 | The memory manager zeroes and hands out the start stage's RAM only after step 1 has verified the copy's CRC and only if nothing of the start stage is still in use there: not the live stack, not the vector table VTOR points to, not the door's resident block (cut out if the door stays there); otherwise the range is not handed out | Claim 5 | 0 · ≈ 30 B · ≈ 10 instructions + ≈ 6 k stores (≈ 45 µs at 144 MHz, [E] until T.B4.012-M) once · 0 | the record's only copy, the running stack, the live vector table or the door zeroed under the kernel | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B40002-1 | The PLL did not lock at start (low cell): record says 24 MHz + CLK_ENOLOCK | step 5 accepts 24 MHz only with the flag; the kernel runs its degraded policy (clock handler) | T.S1-04 |
| E.B40002-2 | Record says OP-2 of T-144 but the CRU reads 48 MHz (stale or foreign record) | END_HANDOVER_CLOCK | T.S1-05 |
| E.B40002-3 | Record's RCA differs from the card's CMD13 answer | full identification (soft) | T.S1-08 |
| E.B40002-4 | `panel_t0` later than now (TIMER1 restarted) | full panel wait (soft) | T.B4.003-E |
| E.B40002-5 | Development image keeps the debug port (force_jtag = 1) | accepted only with DEV_IMAGE and a build marked development | T.B4.004-H |
| E.B40002-6 | A block was gated by a stray write before step 8: it reads all zeros (no fault, F.B40002-7) | the missing non-zero value (its reset bit) fails step 8 → END_HANDOVER_MASTERS | T.B4.005-E |
| E.B40002-7 | r0 points into the kernel's own bss (a producer of another build) | step 0 refuses it before the entry code's zeroing could matter: the entry code saved r0, and the kernel's bss is never inside a window (R.B40001-7) → "no record" (END_NO_RECORD), not an error | T.B4.009-E |
| E.B40002-8 | The build leaves the door's resident block (or the table VTOR points to) inside the start stage's RAM | that part is cut out of the zeroed range and never handed out; if the live stack is found there, the whole range stays out of the pool (logged) | T.B4.011-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B40002-1 | Skip the door CRC at entry when the producer checked it less than 50 ms earlier (`t_handover`) | 0.39 ms per boot | a trust step (the check is the point) | — | rejected: the door CRC is the only detection of damage between producer and kernel |
| O.B40002-2 | Run the door CRC during the panel's reset-low time | 0 ms to the menu | none | B3.01.05 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B40002-1 | a set-up register between producer and kernel | stray write by the producer's bug | steps 5, 8, 9 read-back | counted reset | one owner per register (B5.00.03) |
| C.B40002-2 | the door block | wild store, DMA left running | step 10 CRC | counted reset; the next start-up reloads the door | masters stopped before load (B3.02.05) |

## 8. Protection and security
Detection of accidents and of stale or foreign producers, not of a party (B4.00.01 § 8). The checks close one real hole of today's code:
the kernel checks only the system record's magic, so a random PMU-SRAM at power-on can be taken for a valid system record.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Each hard case refused in the emulator (stale, foreign, bad clock, random RAM, running DMA channel, wild r0) | T.S1-05, T.B4.009-E | counted reset, bounded | accepted or loop | R.B40002-3 |
| Live card hand-over works on the device | T.S1-08 | TRAN, RCA match | error | step 11 |
| t₀ in the future handled | T.B4.003-E | full panel wait | wrong short wait | step 12 |
| Development image accepted only when marked | T.B4.004-H | build check refuses DEV_IMAGE in a release build | accepted | E.B40002-5 |
| A gated block during the read-back | T.B4.005-E | END_HANDOVER_MASTERS (non-zero value missing) | accepted as stopped | E.B40002-6 |
| Check cost on the device | T.S1-09 (door CRC part) | ≈ 0.39 ms at 144 MHz | > 1 ms | O.B40002-2 |
| Start-stage RAM zeroing skipped or trimmed when the stack, VTOR's table or the door lies in it; never before step 1 passed (emulator) | T.B4.011-E | no store into a live range; no zeroing before the CRC check | a store into a live range | R.B40002-7 |
| Time to zero the start stage's ≈ 24 KiB at 144 MHz (device, TIMER1) | T.B4.012-M | ≈ 45 µs | > 100 µs | the [E] figure of Claim 5 |

## 10. Cross-links
- [B4.00.01 The hand-over record: layout, and why each field crosses](01-record-layout.md) — every field and why it crosses.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](03-failure-policy-and-end-state.md) — what a hard mismatch leads to, and why it cannot loop.
- [B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal](../06-setup-door/06-versioning-and-discovery.md) — step 10's door checks.
- [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../06-setup-door/03-register-ownership-table.md) — the registers steps 5-9 read back, and who alone writes them.
- C1.01.38 Door client: the kernel's only way to the set-up door — the kernel code that runs these checks and later calls the door.
- C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — holds the boot counter the generation is compared with, and the end reasons.
- C6.01.05 Recovery from an uncertain card state — the storage driver's identification used on the soft path.
- [A2.03.02 SRAM response-cycle control](../../chip/03-sram-and-boot-rom/02-response-cycle-control.md) — why the response bits are checked with the clock.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch1 bus, ch3.7 CRU, ch12.3.1 response cycle, watchdog and timer chapters); SD-PLS-3.01 § 4.10.1 ([S], not read first-hand);
MUNIX@8e4d7b4; AP30-INTEGRITY-NOTES.
