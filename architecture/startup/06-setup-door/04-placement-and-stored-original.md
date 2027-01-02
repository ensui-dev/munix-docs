# B5.00.04 Where the door lives, its stored original, and repair by reload

> B5.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: in which RAM does the door's resident block live, how is damage to it detected, and how is it repaired?
Answer: in a **fixed SYSRAM block** placed by the builder (≈ 5-6 KB, at the end of the code region, below the loader-owned range), loaded
every boot by the start-up from the slot's store (the **stored original**) and checked against a build id and a CRC. The block is constant
and stateless, so its CRC-32 is meaningful at any time: the kernel checks it at entry (via the hand-over record), in its idle audit
(every 10 s: ≈ 0.39 ms at 144 MHz, ≈ 0.004 % of core A), and per operation before the rare heavy ones. A mismatch refuses the call
(CORRUPT), the kernel reports and plans a reboot, and the next start-up reloads the stored original. PMU-SRAM is rejected (1,264 B free and
surviving buys nothing), HIGHRAM is rejected (core B runs hostile-file decoders next to it), reload-on-demand fits only DOOR-4's start, DOOR-6 and DOOR-8, and
never the storage, clock or reset operations. Status: WORKING; not built.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50004-1 | PMU-SRAM free: 0x0309FB00-0x0309FFEF = 1,264 B; 0x0309FFF0-0x030A0000 must not be used (the stock reboot flag area) (build map of munix@8e4d7b4) | [V MUNIX@8e4d7b4 component.toml buffer lists, soc/rknanod/soc.toml] | MUNIX@8e4d7b4 |
| F.B50004-2 | HIGHRAM holds its contents only while PD_HIGH is powered and is where jobs read untrusted data today (the decoder modules, placed on core B) | [M REC:M3; D] | AP30-RECOVERY-RECORDS |
| F.B50004-3 | The loader's RAM (stage C at 0x0304A000-0x0304E493, variables from 0x03088000, stack to 0x03090000) must hold no loaded image byte; the builder refuses such a layout | [V AP30-LOADER-STUDY § RAM footprint; V MUNIX@8e4d7b4 soc/rknanod/soc.toml loader_owned] | AP30-LOADER-STUDY |
| F.B50004-4 | CRC-32 by table ≈ 11 cycles per byte: 5 KB ≈ 56 k cycles ≈ 0.39 ms at 144 MHz; one operation's code (≈ 300 B) ≈ 3.3 k cycles ≈ 23 µs | [D] | AP30-INTEGRITY-NOTES |
| F.B50004-5 | The first stage today verifies each loaded blob with a CRC-32 and the slot's build id | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c] | MUNIX@8e4d7b4 |
| F.B50004-6 | The loader's USB-mode request buffer can overflow through its stack into PMU-SRAM (**original Hidizs firmware**) | [V AP30-LOADER-STUDY § USB mode] | AP30-LOADER-STUDY |
| F.B50004-7 | Loading a service from storage into RAM takes 641-706 µs (19 of 19 and 11 of 11 runs); a door operation of similar size reloads in about that time plus its CRC | [M REC:M10a, REC:T26; D for the door] | AP30-RECOVERY-RECORDS |

## 3. Derivation
### 3.1 The places
| Place | Survives | Room | Reachable by | If damaged | Verdict |
|---|---|---|---|---|---|
| ROM | fixed | 0 (nothing can be added) | — | — | impossible |
| PMU-SRAM | watchdog, SYSRESETREQ; not power-off | 1,264 B free (F.B50004-1) | same as the kernel; also the loader's USB-mode overflow (F.B50004-6; **original Hidizs firmware**) | reload at boot anyway | **no**: surviving buys nothing because the start-up reloads every boot, the room is too small, and it sits in the loader's overflow path |
| **Fixed SYSRAM block** (builder-placed) | loaded every boot | as needed (≈ 5-6 KB) | same as the kernel | refuse + planned reboot → reload | **recommended** |
| Reload on demand into a shared window | — | the window at the time of use | same | reload again | only DOOR-4's start, DOOR-6 and DOOR-8 (≈ 2.2 KB with all of DOOR-4; ≈ 0.65-0.7 ms per load, F.B50004-7); never DOOR-1, 2, 5, 9, 15, nor DOOR-4's stop and hold |
| HIGHRAM | while PD_HIGH on | — | same + core B (hostile-file decoders) | — | **no** |

**Claim 1: the storage, clock and reset operations must be resident.** An operation that resets the storage host cannot be fetched from
that storage: the fetch would need the controller it is about to reset, with the card perhaps in an uncertain state. A clock operation may
be what broke storage timing. The reset path must work when other things have failed. So DOOR-1, 2, 5, 9 and 15 (and DOOR-16, needed
at entry) are always resident, and so are DOOR-4's stop and hold, which DOOR-15 calls (stop(OFF), B5.01.15). The ROM's own storage reader is not a fallback (B1.00.03); the fallback is a reboot, which runs the ROM's
reader in its designed context [D].

**Claim 2: the block must be constant to be checkable.** If the door kept RAM state inside its block, its CRC would change with every call
and the audit could not tell a write from damage. So the door is stateless: state it needs is read back from the registers it owns (as
today's clock code reads the CRU to compute the system frequency) or passed in by the caller (e.g. the ACODEC PLL family, the I2C route).
The block is code and constant data only [D].

**Claim 3: three checks at three costs.** (a) At kernel entry: header CRC over code + table, compared with the block's header and the
record's `door_crc` (B4.00.02 step 10), ≈ 0.39 ms at 144 MHz. (b) In the idle audit every 10 s: the same CRC, ≈ 0.39 ms per 10 s ≈ 0.004 %
of core A, split into ≤ 20 µs slices if the idle path needs short slices. (c) Before each rare heavy operation (DOOR-1, 3, 4, 6, 8, 15),
whose own work takes ≈ 21 µs (DOOR-1's guard-free relock; 53.5 µs with today's guards, B5.01.01 Claim 6) to many ms: a per-operation CRC, ≈ 23 µs, acceptable because
these calls are rare. No check before the frequent light calls (DOOR-2, 5, 7, 9-14), which the
audit covers [D from F.B50004-4].

**Claim 4: repair is by reboot, because the stored original is read only by the start-up.** On a CRC mismatch the kernel refuses the call
(CORRUPT), reports it and makes a planned reboot (or finishes the current track first if no set-up is needed meanwhile). The start-up loads
the door from the slot's store with the same CRC + build-id check it uses for the kernel (F.B50004-5). The kernel never reloads the door
itself, because reading the slot and writing the block would be start-up work in the kernel [D].

**Claim 5: an own loader changes where the original is stored, not where it runs.** With an own loader (not authorised) the door's original could live in the IDB and be installed into the same SYSRAM block; the running copy is equally reachable
(B5.00.01 Claim 1). What changes is that replacing it needs a loader-area write instead of a slot write [D].

### 3.2 The block
```
0x00 magic "MXSU" · u16 major · u16 minor · u16 header_size · u16 count · u32 code_size · u32 crc32 (this field 0 while computed)
0x14 u64 build_id (the slot manifest's) or a provider id · u32 supported[2] (bitmap by operation id)
0x24 u32 entry[count]
     constant code and data (point tables, pin-owner table, sequence tables)
     per-operation CRC table (op id → offset, length, crc)
```
Placement: builder-chosen, fixed per build, recorded in the record (`door_addr`) and in the kernel's link map; never inside a
loader-owned range (F.B50004-3); never in the bank the memory manager may gate (the builder excludes it from DOOR-11's gateable set).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50004-1 | The door's resident block is a fixed, builder-placed SYSRAM block, loaded every boot by the start-up | § 3.1 | ≈ 5-6 KB SYSRAM1 (code moved out of the kernel, plus ≈ 0.4-0.6 KB overhead). | a door in a place that loses it or that the loader overwrites | WORKING |
| R.B50004-2 | DOOR-1, 2, 5, 9, 15, 16 and DOOR-4's stop and hold are always resident; only DOOR-4's start, DOOR-6 and DOOR-8 may be reloaded on demand | Claim 1 | — | no recovery when storage or clocks fail | WORKING |
| R.B50004-3 | The block is constant and stateless; state is read back from owned registers or passed in | Claim 2 | a few register reads per call | an uncheckable block | WORKING |
| R.B50004-4 | CRC at kernel entry, in the idle audit every 10 s, and per operation before DOOR-1, 3, 4, 6, 8, 15 | Claim 3 | ≈ 56 k cycles per 10 s + ≈ 3.3 k per heavy call · per-op CRC table ≈ 8 B × 17 | running damaged set-up code | WORKING |
| R.B50004-5 | On a mismatch: refuse (CORRUPT), report, planned reboot; the start-up reloads the stored original; the kernel never reloads the door | Claim 4 | 0 | set-up loading in the kernel; running on damage | WORKING |
| R.B50004-6 | The door's bank is excluded from RAM gating | § 3.2 | 0 | the door gated away under the kernel | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50004-1 | Audit finds a mismatch during playback | refuse set-up; the track finishes if no set-up is needed; planned reboot at the next stop (or at once by policy) | T.S1-09 |
| E.B50004-2 | The stored original in the slot is itself damaged | the start-up's load check fails → the slot counts as failed (B6.00.04) → the other slot | T.B5.004-E |
| E.B50004-3 | A reload-on-demand of DOOR-6 while storage is busy with a long write | the USB start waits for the storage slot; USB enumeration tolerates ≈ 1 ms | T.B5.005-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50004-1 | Reload DOOR-4's start, DOOR-6 and DOOR-8 on demand into a window shared with something idle at that moment | ≈ 2 KB resident RAM | ≈ 0.65-0.7 ms (measured for a service load) + ≈ 23 µs CRC per use; a storage dependency | — | WORKING (only if such a window exists; the kernel's memory planner decides) |
| O.B50004-2 | Audit in ≤ 20 µs slices on the idle path | bounded idle-path latency | a slice cursor (4 B) | C3.04.02 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50004-1 | the running door block | wild store, DMA, a trusted-image bug | header CRC, per-op CRC, audit | refuse + reboot → reload | checker for apps; builder caller scan (B5.00.05) |
| C.B50004-2 | the stored original | a bad slot write | the start-up's CRC + build id | the other slot | slot write order (B7.00.03) |

## 8. Protection and security
Detection and repair, not prevention (B5.00.01). The CRC and build id detect accidents; a party that can write the slot can rewrite both
(no boot-time authenticity, C11.04.04).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Audit cost on the device | T.S1-09 | ≈ 0.39 ms per 5 KB at 144 MHz | > 1 ms | audit period |
| Damaged stored original in one slot (emulator) | T.B5.004-E | other slot boots | loop | E.B50004-2 |
| Reload-on-demand of DOOR-6 under a storage write (emulator) | T.B5.005-E | USB start ≤ 2 ms late | enumeration failure | O.B50004-1 |

## 10. Cross-links
- [B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again](01-door-overview.md) — why structure, not isolation.
- [B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal](06-versioning-and-discovery.md) — the header fields and their rules.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — `door_addr` and `door_crc`.
- C10.05.03 Configuration scrubbing — the kernel's idle audit that runs the door CRC and the register read-back.
- C3.04.02 Watchdog feed: health checks, from the idle path and the timer path — the idle path the audit slices share.
- C2.01.01 The placement table: every region's bank, role and owner — where the builder places the block among the banks.
- [B2.00.07 An own loader: the plan](../02-loader/07-own-loader-plan.md) — another possible place for the stored original.

## 11. Sources
### Public sources
MUNIX@8e4d7b4; AP30-LOADER-STUDY (RAM footprint); AP30-RECOVERY-RECORDS (REC:M3); AP30-INTEGRITY-NOTES.
