# B0.00.01 Start-up: what it is, where it lives, what it hands over

> B0.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what is "start-up" in MUNIX's design, where does it live, and what does it give the kernel?
Answer: start-up **makes the hardware available before the kernel**: first clock, power domains, RAM, pins and board lines, bus masters,
boot storage, exceptions and debug units, watchdog and time base, core B held, board chips safe. Where it lives, in order of preference:
the **mask ROM** (unchangeable: only its existing behaviour can be used), then the **boot loader** in the loader area, and a **stage inside
the firmware image** only as the interim place, never the target. Every set-up, the first one and every repeat while running (clock
switch, core-B start and stop, controller reset, panel wake, DAC power-up, planned-reboot teardown), is an operation of **one set-up
interface, the door**, which the start-up installs and uses first. Start-up ends by writing a **128-byte hand-over record** that the
kernel checks by reading the hardware back. MUNIX (the kernel) then decides and offers; it does not start hardware. Today every reset
passes ROM → stock loader → MUNIX's first stage, which is the universal entry; an own loader is a later option (no loader-area write is authorised). Status: the layering is settled; the design below it is WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B00001-1 | Every reset kind (power-on, watchdog, global soft reset, SYSRESETREQ) runs the mask ROM, then the stock loader, then the image's first stage; MUNIX never sets the remap bit that could bypass the ROM | [V AP30-LOADER-STUDY § main flow; V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/pmu.h] | AP30-LOADER-STUDY |
| F.B00001-2 | The mask ROM is 16 KiB, about 5.3 KiB used, and ignores stores: no code can be added to it | [V AP30-LOADER-STUDY § boot ROM; M REC:T31] | AP30-LOADER-STUDY |
| F.B00001-3 | Code runs only from RAM on this device (no execute-in-place) and neither core has an MPU | [V TRM-RKNANOD-V1.0; M REC:T0, REC:M3] | TRM-RKNANOD-V1.0 |
| F.B00001-4 | Today the kernel still performs most first set-up at its entry and repeats the first stage's clock, time base, DMA and storage work | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:73-114] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the three layers and their line.** Start-up (part B) makes hardware available; MUNIX (part C) takes what start-up made available,
recorded in the hand-over record, and offers it through interfaces, services and handlers; namix (part D) is a user-level firmware on MUNIX
and states needs. Each has its own budget; no namix feature is the reason for a kernel or start-up rule [D].

**Claim 2: why the ROM first, the loader next, the image stage only as interim.** The ROM runs on every reset and cannot be damaged, but it
can only be used as it is: its contribution is the chip's reset state (everything clocked and released but core B, the board safe by
pulls, 24 MHz) and nothing MUNIX can choose (B1.00.02). The loader area runs on every reset before any image code and is hidden from the file
layer, so it can do what the image cannot (a busy check before the first card command, a quiet UART, earlier POWERHOLD and force_jtag), but
changing it needs a loader-area write (B2.00.07, B2.00.08). The image stage can do everything else now, without that write, so it is the
interim place; its code is written to move into an own loader unchanged (B4.00.04) [D].

**Claim 3: one door, because set-up recurs.** Clock switches, core restarts, controller resets and panel wakes happen while the player
runs. If they were kernel code, start-up would live in the kernel again; if the start-up had its own copy, the same sequence would exist
twice. So every set-up is a door operation the start-up calls first and the kernel calls later (B5.00.01). The door is structure and
detection, not isolation (F.B00001-3) [D].

**Claim 4: the record, because the kernel must not redo start-up.** The kernel needs a few facts it cannot read back (the time origin, the
panel's t₀, entry evidence, the card's address, which RAM was zeroed, the last end reason) and a way to refuse a stale or foreign hand-over.
The record gives both; every readable field is checked against the hardware (B4.00.02) [D].

### 3.1 What part B holds (reading order)
| Dir | Holds |
|---|---|
| B0 front | this readme; the state ROM and loader leave (the start stage's input); start-up's budget; who sets up what per resource; the boot timeline |
| B1 mask ROM | ROM paths and markers; the ROM as a place; no ROM calls at run time (six questions) |
| B2 loader | the stock loader as a function; FW2 search; header-size rule; loader USB mode and MaskROM; recovery path; reading the loader area; own-loader plan; loader harms |
| B3 start stage | its role and border, entry hygiene, self-check, parallel start, debug units, bring-up order with owners; first set-up per resource (11 documents) |
| B4 hand-over record | layout; checks and read-back; failure policy and the named end state; producers and versions |
| B5 set-up door | principles (overview, decision in C / mechanics in B, register-ownership table, placement, caller limits, versioning, precedents, costs); one document per door operation DOOR-1..17 (DOOR-17, the SAR-ADC, in B5.01.18 after "what stays out" in B5.01.17) and what stays out |
| B6 boot choice | no cause register; classification; loop breaker; attempt counter and slot switch; safe-mode entry; keys held at boot; VBUS boot |
| B7 images, slots, recovery | container; allowed pairs; slot write order; blob repair; slot size; stock updater installing MUNIX; the recovery tool; the install tool; boot edge cases |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B00001-1 | Preference order for every first set-up: the ROM's reset behaviour (used as it is) → an own loader (after the project's decision) → the image stage (interim); the kernel never does first set-up | Claim 2 | 0 | start-up code in the kernel | SETTLED |
| R.B00001-2 | All set-up, first and again, is an operation of the one door | Claim 3 | B5.00.08 | set-up code in the kernel or twice | SETTLED (placement); WORKING (door design) |
| R.B00001-3 | Start-up ends with the hand-over record; the kernel checks it and reads the hardware back | Claim 4 | B4.00.02 | the kernel redoing start-up | WORKING |
| R.B00001-4 | No start-up rule is justified by a firmware feature; start-up has its own budget line | Claim 1 | 0 | layers priced in each other's bytes | SETTLED |
| R.B00001-5 | No loader-area write is part of any plan in this part until that is decided (restore tool first) | Claim 2 | 0 | a brick risk taken before a restore tool exists | SETTLED (the decision is pending, no write authorised) |

## 5. Edge cases
None: the readme states scope; edge cases live in B3-B7.

## 6. Optimisations
None: see B0.00.05 (timeline) and B5.00.08 (door costs).

## 7. Corruption modes
None: see B4.00.01, B5.00.04, B7.

## 8. Protection and security
Start-up adds no run-time isolation: code runs only from RAM and there is no MPU, so the door and the record are checked, not protected
(B5.00.05). The only immutable code is the ROM; the loader area is hidden from the file layer, not from native code.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Whether an own loader is built, and which loader-only items it takes | — (the project's decision, open decision) | — | — | B2.00.07 scope |

## 10. Cross-links
- F0.00.11 Layers and the boundary: start-up, kernel, firmware and the shared line — start-up before the kernel, MUNIX decides and offers, namix states needs.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — what start-up hands over.
- [B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again](../06-setup-door/01-door-overview.md) — the one set-up interface.
- [B0.00.02 The state the reset, the ROM and the stock loader leave: the start stage's input](02-state-left-by-rom-and-loader.md) — the start stage's input.
- [B0.00.04 Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation](04-who-sets-up-what.md) — per resource, today and proposed.
- C0.00.01 What MUNIX is — the kernel part.
- R1.04.13 ADR: four parts and four budgets — the decision record.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0; AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS (REC:T0, REC:M3, REC:T31); MUNIX@8e4d7b4.
