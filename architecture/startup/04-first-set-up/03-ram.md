# B3.02.03 First set-up of the RAM: what is zeroed, what survives, what is gated

> B3.02.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: who makes each RAM bank usable before the kernel, what survives which reset, and who clears what?
Answer: every bank is clocked and out of reset at power-on; the response cycle is part of the clock set-up (B3.02.01). Contents: the ROM
loads stages to 0x03000000 and keeps its variables at 0x03050000-0x0305005F; the loader copies the first stage and zeroes its bss; the first stage and the kernel zero their own bss. **Nothing clears the rest**: SYSRAM keeps the previous run's bytes over every reset but
power loss, HIGHRAM while PD_HIGH is powered, PMU-SRAM deliberately. The start-up therefore **zeroes every SYSRAM range the builder marks
"handed out"** (arenas, stacks, buffers), *after* all masters are stopped, **leaves PMU-SRAM alone** (each owner validates its own region),
gates unused macros from the build map through DOOR-11, and reports in the record which of the 18 SYSRAM macros are zeroed. Cost ≈ 1 ms at
144 MHz for ≈ 450 KiB. Status: WORKING; today only loaded sections and bss are defined.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30203-1 | Banks: SYSRAM0 0x03000000 320 KiB (10 macros), SYSRAM1 0x03050000 256 KiB (8 macros), HIGHRAM0 0x01000000 128 KiB and HIGHRAM1 0x01020000 256 KiB (PD_HIGH), PMU-SRAM 0x03090000 64 KiB (PD_PMU); ROM 16 KiB at 0 (remap 0); no ECC, no parity | [V TRM-RKNANOD-V1.0 table 12-1, ch12] | TRM-RKNANOD-V1.0 |
| F.B30203-2 | Survival: SYSRAM cells kept over the watchdog reset, the global soft reset and SYSRESETREQ, lost at power-off; PMU-SRAM kept over the watchdog reset and SYSRESETREQ, lost at power-off; HIGHRAM kept while PD_HIGH is powered, lost after 10 ms off | [M REC:M2, REC:M5b, REC:M3; D for SYSRAM cells] | AP30-RECOVERY-RECORDS |
| F.B30203-3 | The ROM keeps its variables at 0x03050000-0x0305005F and its stack below 0x03051000, and loads stages to 0x03000000 | [V AP30-LOADER-STUDY § boot ROM] | AP30-LOADER-STUDY |
| F.B30203-4 | The loader's RAM: code and data 0x0304A000-0x0304E493, variables from 0x03088000, stack to 0x03090000; it copies sections 0-2 and zeroes their bss one byte at a time; image sections must stay clear of it, which the builder enforces | [V AP30-LOADER-STUDY § RAM footprint, § image load; V MUNIX@8e4d7b4 soc/rknanod/soc.toml loader_owned] | AP30-LOADER-STUDY |
| F.B30203-5 | The first stage lives at 0x03012000-0x03018000 (later the player's frame buffer); it loads the kernel's data at 0x03004000 and code at 0x03050000 with a CRC-32 per blob | [V MUNIX@8e4d7b4 products/first-stage/image.toml, soc/rknanod/first/first.c, soc/rknanod/ld/first.ld] | MUNIX@8e4d7b4 |
| F.B30203-6 | The start code zeroes [bss_start, bss_end) of whichever image it starts | [V MUNIX@8e4d7b4 soc/rknanod/src/startup.S] | MUNIX@8e4d7b4 |
| F.B30203-7 | PMU-SRAM today: system record 0x03090000 (256 B, 16 B used), then the player's surviving buffers up to 0x0309FB00; free 1,264 B; 0x0309FFF0-0x030A0000 forbidden (build map of munix@8e4d7b4) | [V MUNIX@8e4d7b4 component.toml buffer lists, soc/rknanod/soc.toml] | MUNIX@8e4d7b4 |
| F.B30203-8 | A reset clears core state but not SRAM cells, PMU-SRAM, SYS_REG3 or the debug comparators: boot code treats them as input written by an unknown party | [V CM3-TRM-r2p0-DDI0337 ch6 resets; M] | CM3-TRM-r2p0-DDI0337 |
| F.B30203-9 | Load cost 1.24 cycles at 48 MHz and 2.27 cycles at 200 MHz with the response cycle (data RAM); at ≤ 144 MHz SYSRAM is single-cycle | [M REC:T10] | AP30-RECOVERY-RECORDS |
| F.B30203-10 | Stock holds the ROM in reset after boot with its clock on; MUNIX leaves it readable; whether a ROM held in reset faults on read is not measured | [V AP30-STOCK-FW; U] | AP30-STOCK-FW |
| F.B30203-11 | With noc_remap = 1 PMU-SRAM would sit at address 0, so null stores would land in the reset-evidence block (breadcrumbs, attempt pair) | [V TRM-RKNANOD-V1.0 GRF_INTER_CON0] | TRM-RKNANOD-V1.0 |

## 3. Derivation
**Claim 1: no place clears the free RAM today, and the cheapest place is the start-up.** Only loaded sections and bss are defined
(F.B30203-4..6); arenas, stacks and DMA buffers declared without load keep the previous run's bytes (F.B30203-2). Zeroing the handed-out
ranges (≈ 450 KiB of SYSRAM after the loaded parts) at one word per store, single-cycle at 144 MHz with the write buffer, is ≈ 115 k
stores ≈ 0.8-1.6 ms [D from F.B30203-9]. Done once, before the kernel, it gives every allocator zeroed memory and closes the residue
channel: no data of a previous run or app reaches a new one (F.B30203-8). The alternative, zeroing on allocation, costs the same in total
plus code per allocator [D].

**Claim 2: masters first, then zeroing.** A DMA channel or core B left running by the previous run would overwrite zeroed memory; so the
start-up zeroes only after the masters are stopped (B3.02.05) and PD_HIGH is off (B3.02.02). Memory the start-up is running in (its own
code, stack, the hand-over record it is filling) is never in the zeroed set. The memory manager zeroes that range itself before handing
it out, but only after the kernel's copy of the record has passed its CRC check (B4.00.02 step 1) and only if nothing of the start stage
is still in use there (its stack, its vector table, the door's code if the door stays in that RAM; a live part is cut out or the range is
not handed out, B4.00.02 Claim 5). The cost, ≈ 24 KiB ≈ 45 µs at 144 MHz, is an estimate until measured (T.B4.012-M) [D; E].

**Claim 3: PMU-SRAM must not be cleared by the start-up.** It holds the breadcrumb's two copies, the start-up's attempt pair, the kernel's
settings store and other data that is meant to survive soft resets (F.B30203-7); the hand-over record is not there (it needs to survive
only the jump and lives in the start stage's RAM, B4.00.01). Each region's content is valid only with its own magic, CRC and generation;
the start-up validates only the attempt pair it owns (and reads the breadcrumb) and lists the rest as "survived, unvalidated" (each
owner's job) [D].

**Claim 4: the ROM's variable area is the kernel's code base.** 0x03050000-0x0305005F (F.B30203-3) is where the kernel's code starts
(F.B30203-5). Any ROM routine run after the kernel is loaded would overwrite it, which is one reason MUNIX calls no ROM routine at run
time (B1.00.03) [D].

**Claim 5: gating follows the build map.** The builder knows which 32 KiB macros hold code, data, stacks, the door, DMA buffers or the
record; the start-up gates only macros the map declares unused, never the vector bank, the door's bank or PMU-SRAM, through DOOR-11 (the
operation the kernel's memory give-back later uses) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30203-1 | The start-up zeroes every SYSRAM range the builder marks "handed out", after masters are stopped and PD_HIGH is off | Claims 1-2 | ~40 B loop · ≈ 115 k stores (≈ 1 ms) once · ≈ 0 | residue leaks; stale DMA overwrites fresh memory | WORKING |
| R.B30203-2 | PMU-SRAM is never bulk-cleared; each region owner validates its region with magic + CRC + generation | Claim 3 | 0 | settings lost at every crash | WORKING |
| R.B30203-3 | The record reports the zeroed macros (`ram_zeroed`); the memory manager starts from that list and zeroes any gap itself | Claim 1 | 4 B | allocators trusting residue | WORKING |
| R.B30203-4 | The builder refuses loaded bytes in loader-owned ranges | F.B30203-4 | 0 | a loader crash mid-boot | SETTLED (forced by F.B30203-4) |
| R.B30203-5 | Unused macros are gated from the build map through DOOR-11; never the vector bank, the door's bank or PMU-SRAM | Claim 5 | ≈ 40 B table · ≈ 60 B (DOOR-11) · µW-level saving | a gated bank under live code | WORKING |
| R.B30203-6 | noc_remap is never set; the ROM stays readable while any path may read it | F.B30203-10/11 | 0 | null stores into the reset-evidence block | SETTLED (forced by F.B30203-11) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30203-1 | The loader's USB-mode overflow wrote into PMU-SRAM (**original Hidizs firmware**) | every PMU-SRAM region fails its own CRC and is rebuilt by its owner | T.B4.002-E |
| E.B30203-2 | Power-on: PMU-SRAM random | the attempt pair counted fresh only with force_jtag = 1 (B4.00.03 Claim 4); the breadcrumb's copies fail their CRCs → POWER_ON (B6.00.02) | T.S1-05 |
| E.B30203-3 | A range the builder forgot to mark handed out | the memory manager zeroes it (soft, logged, B4.00.02 step 13) | T.B3.003-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30203-1 | Zero the free RAM with DMAC1 memory-to-memory (fixed source) while the storage identification runs | ≈ 1 ms off the start-up's critical path | DMA set-up in the start-up (≈ 60 B); the channel stopped before the hand-over | B3.01.05 | WORKING |
| O.B30203-2 | Gate unused macros | µW-level (small) | the table | C4.02.12 | WORKING (gate map per macro unmeasured) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30203-1 | zeroed ranges | a master still running | none | reboot | masters stopped first (R.B30203-1) |
| C.B30203-2 | the attempt pair or a breadcrumb copy | wild store, stale | magic + CRC per copy, generation | the other copy; both bad → counted as K unless power-on (B4.00.03) | R.B30203-2 |

## 8. Protection and security
Every RAM answers both cores and every master (no SRAM firewall). Zeroing at start is the only residue defence that does not depend on
every allocator being right.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Is a ROM held in reset unreadable? | T.B3.004-D | a bus fault or garbage | ROM words | whether holding the ROM in reset is possible (B1.00.03) |
| Which SYSRAM0 macros share a gate (8 gates, 10 macros)? | T.B3.005-D | the gate map per TRM | other | O.B30203-2 |
| A forgotten handed-out range is caught | T.B3.003-E | the memory manager zeroes and logs it | residue reaches an allocation | R.B30203-3 |

## 10. Cross-links
- C2.00.05 Lifetimes against survival (BM-16) — what each bank keeps across which reset, from the memory manager's side.
- [B5.01.11 RAM macro clock gate (door operation 11)](../07-door-operations/11-ram-gate.md) — the operation that gates a macro.
- C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated — the kernel's run-time gating decisions.
- [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](05-bus-masters-and-dma.md) — masters stopped before zeroing.
- [B1.00.03 Rule: MUNIX calls no ROM routine at run time until six questions are answered](../01-mask-rom/03-no-rom-calls-at-run-time.md) — the ROM's variables over the kernel's code base.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (table 12-1, ch12, GRF_INTER_CON0); CM3-TRM-r2p0-DDI0337 ch6; AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS (REC:M2, REC:M3,
REC:M5b, REC:T10); AP30-STOCK-FW; MUNIX@8e4d7b4.
