# B3.01.01 The start stage: role and border

> B3.01.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what is the start stage (the first stage inside the image), what may it do, and where does the kernel begin?
Answer: the start stage is start-up's **interim place**: every reset passes ROM → stock loader → start stage, so it is the one place we can
change that runs after every reset without writing the loader area. It makes the hardware available **once** (clocks, pins, RAM, power
domains, bus masters, boot storage, interrupts, watchdog, core B held, board chips in safe states), checks and reads the kernel, and leaves
**running hardware, the resident set-up door, and a 128-byte hand-over record**. All set-up that must happen again while running (clock
changes, core-B start, controller resets, panel re-init …) is an operation of the door, not kernel code. The kernel begins where it reads
the record; it starts no hardware. No product UI runs in start-up: the boot screen is a firmware hook charged to the firmware. When an own
loader exists, the start stage's code moves into it unchanged. Status: SETTLED by the layer boundary; details WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120201-1 | Layers: mask ROM (fixed; usable only as it runs) → IDB loader (stock today; an own loader later) → start stage (ours, in the image; its RAM reused afterwards) → kernel (MUNIX) → firmware (namix) and user-level services | [D] | R1 |
| F.120201-2 | Earlier rule: "code that runs once at power-on isn't in the kernel; code that has to run again stays". Superseded by set-up that runs again also leaves the kernel, behind the set-up door; see R.B30101-1 | [D] | R1 |
| F.120201-3 | Start stage and kernel are in one image, so they always fit each other; a loader of ours would need the record's version fields | [D] | — |
| F.120201-4 | Test images without a start stage link the same start code themselves: one source, two places | [D design] | — |
| F.120201-5 | Today's start stage: 9,896 B code + 2,784 B bss (snapshot: the n36 build of 2027-01-01), stage3 records 0-2 copied by the loader; loads main from the slot's store with per-blob CRC-32 | [M build size; V MUNIX@8e4d7b4 soc/rknanod/first/first.c] | MUNIX@8e4d7b4 |
| F.120201-6 | Twice today: the start stage and the kernel both run the full clock set-up and the time base; the firmware's base task repeats DMAC1 start and the internal-flash identification | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:129-133; soc/rknanod/system/system.c:103-106] | MUNIX@8e4d7b4 |
| F.120201-7 | Introducing the start stage took 1.2 s off the boot (2.72 → 1.53 s to USB) | [M device run] | AP30-EMU-TIMELINE-2026-12 |
| F.B30101-1 | Every reset kind (power-on, the 8 s cut, watchdog, global soft reset, SYSRESETREQ) runs the ROM and then the IDB loader, which always copies stage3 records 0-2 and jumps to them; noc_remap stays 0 | [V AP30-LOADER-STUDY § main flow; V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/pmu.h:67] | AP30-LOADER-STUDY |
| F.B30101-2 | Today the kernel's entry does the first pin start-up, the null-store watch set-up, the second clock and time-base start and the watchdog; the start stage only masks interrupts, sets VTOR and SHCSR, starts time, clock, DMAC1 and storage | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:72-114; first.c:122-141] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the start stage is the universal entry, so it is where start-up lives until an own loader exists.** From F.B30101-1 the start
stage runs after every reset and the kernel is entered only from it in a product image. The ROM can contribute only its reset behaviour
(B1.00.02) and the stock loader is fixed (B2.00.01), so everything the layer boundary gives to start-up that the ROM and loader do not already
leave (B2.00.01 Claim 3) falls to the start stage, the interim place [D]. Breaks if an own loader skips the start stage (then the
own loader is the place, B2.00.07).

**Claim 2: the border is data plus the resident door, not a call into start-up code.** The start stage's RAM is reused by the kernel, so
nothing of the start stage itself can be called later; what crosses is (a) the running hardware, (b) the 128-byte record describing it and
what cannot be read back (B4.00.01), and (c) the set-up door, a separate resident block that the start stage loads, checks and itself uses
for the first set-up, so first set-up and re-set-up share every byte (B5.00.01) [D]. A record with version, size and CRC lets a different
producer (an own loader) hand over to the same kernel, and lets the kernel refuse a record it does not understand (B4.00.02).

**Claim 3: no product UI in start-up.** The earlier draft had the start stage "start the screen". A full panel start without a scheduler
puts ≈ 0.25 s of fixed waits in series with storage (B3.01.05), and drawing a product picture is a firmware feature. The start stage only
**begins** the panel (reset low, time stamp t₀) and hands the deadline over; the boot picture is a firmware-supplied hook charged to the
firmware's budget (D4.00.02) [D].

**Claim 4: the gain is order and a single owner per register, little room.** ≈ 1.5 KB of once-only code leaves the kernel and ≈ 4 KB of
re-set-up code moves into the door (B3.01.03); skipping the second identification saves 0 ms to the
menu because it is off the critical path [E]. The stronger reasons are the layer boundary itself and the future loader body.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30101-1 | First set-up runs in start-up (start stage now); every repeat of a set-up while running is a door operation; the kernel keeps only hot-path operations and its panic-path silence | Claim 1 | 0 · code moves, no growth (door ≈ 0.4-0.6 KB of tables and checks, B5.00.08) · 0 · 0 | start-up code in the kernel; two owners per set-up register | SETTLED |
| R.120201-2 | What crosses from start-up to the kernel is the running hardware, the hand-over record and the resident door, nothing else | Claim 2 | 128 B in the start stage's RAM (address in r0, copied by the kernel) · see B4.00.01 · ≈ 2 k cycles · 0 | hidden dependencies break an own-loader hand-over | WORKING |
| R.120201-3 | The start stage begins the panel (reset low, t₀) and hands over a deadline; no full panel start in it | Claim 3 | 8 B of record (t₀, low time, state; B4.00.01) · ≈ 30 B · 0 · 0 | +0.25 s per boot | WORKING |
| R.120201-4 | The start stage's code is written so it can become an own loader's body unchanged (no dependence on the stock loader beyond POWERHOLD, the sections and the marker) | Claim 1 | 0 | a rewrite later | WORKING |
| R.B30101-2 | No product UI in start-up: the boot picture is a firmware hook in the firmware's budget | Claim 3 | 0 in start-up | firmware bytes counted as start-up; UI waits on the boot's critical path | SETTLED |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120201-1 | a test image without a start stage | links the same start code and produces the same record (producer 3) | T.B4.001-E |
| E.120201-2 | the kernel is entered after a soft reset whose record is stale in RAM | the record's generation and CRC refuse it (B4.00.02) | T.S1-05 |
| E.B30101-1 | the door block fails its check at start-stage entry | the start stage reloads it from the slot's store; if that fails, the slot is bad (attempt counter, B6.00.04) | T.S1-10 |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30101-1 | End the double work (clock, time base, DMAC1, identification done once in start-up; the kernel reads back) | ≈ 1.5 KB out of the kernel; ≈ 7.5 ms off the kernel's base task; a valid panel t₀ | 0 · 0 net · saves ≈ 0.11 ms of PLL relock (82 µs lock + ≈ 30 µs of fixed delays, B3.02.01 Claim 5) and one identification · 0 | B3.01.03, B4.00.01 | WORKING |

## 7. Corruption modes
None of its own: a bad record is B4.00.03's case, a damaged start stage B3.01.04's.

## 8. Protection and security
None specific: the start stage runs privileged with the whole chip; it is part of the trusted image built by the builder. It adds no run-time
isolation: code runs only from RAM and there is no MPU, so the resident door is as reachable as the kernel (B5.00.05).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Emulator: same picture, same song, start time not longer with the record and the start code moved | T.12.021-E | equal or shorter | longer | the migration step |
| Emulator: door reload after a damaged door block, and version choice with two providers | T.S1-10 | compatible door chosen, else END_NO_DOOR counted | loop or wrong door | E.B30101-1 |

## 10. Cross-links
- [B0.00.01 Start-up: what it is, where it lives, what it hands over](../00-front/01-readme-startup.md) — what start-up is and the order of places (ROM, loader, image stage).
- [B0.00.04 Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation](../00-front/04-who-sets-up-what.md) — per resource: first set-up, door operation, kernel decision.
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — the state the start stage starts from.
- [B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step](07-bring-up-order.md) — the steps of the start stage with an owner each.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — the data that crosses.
- [B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again](../06-setup-door/01-door-overview.md) — the resident block that crosses with it.
- [B5.01.17 What stays out of the door: hot paths and the panic path](../07-door-operations/17-what-stays-out-of-the-door.md) — the hot-path operations the kernel keeps.
- D4.00.02 The boot screen: the first picture as a firmware hook, charged to namix — the firmware hook that replaces "the start stage starts the screen".
- F0.00.11 Layers and the boundary: start-up, kernel, firmware and the shared line — the four layers and their budgets.
- C0.00.01 What MUNIX is — the kernel takes what start-up made available.

## 11. Sources
### Public sources
MUNIX@8e4d7b4 (soc/rknanod/first/first.c, soc/rknanod/system/system.c, soc/rknanod/include/rknanod/pmu.h); AP30-LOADER-STUDY (main flow);
AP30-EMU-TIMELINE-2026-12.
