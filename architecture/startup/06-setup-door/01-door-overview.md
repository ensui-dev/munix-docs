# B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again

> B5.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: how can every hardware set-up (the first one and every repeat while running: clock change, core-B start and stop, controller
reset, panel wake, DAC power-up, planned-reboot teardown) sit outside the kernel behind an interface the kernel only calls, on a chip
with no MPU and no execute-in-place?
Answer: as **one versioned table of 17 operations** (DOOR-1 … DOOR-17) in a fixed SYSRAM block, called directly (≈ 20-40 cycles of
overhead), every argument checked against the board description. The start-up performs the first set-up *through the same operations*, so
first set-up and re-set-up share one copy of the code. The door gives **structure, not isolation**: code can run only from RAM and there
is no MPU, so the running copy is as reachable as the kernel. What it does give is one owner per set-up register with a build-checked
ownership table, a CRC'd stored original with repair by reload, discovery and versioning through the hand-over record, and a small,
fenced surface. Hot-path operations and the panic silence stay in the kernel. Status: the placement outside the kernel is settled; the door's design is WORKING; nothing is built.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50001-1 | Neither Cortex-M3 r2p0 core has an MPU | [M REC:T0, REC:M3] | AP30-RECOVERY-RECORDS |
| F.B50001-2 | No per-block privilege or access check is documented for any SoC block (unprivileged access faults only in the PPB), and DMA masters reach peripheral space; no block refused an unprivileged read on the device [M REC:T34] (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | [V absence; V; M REC:T34] | TRM-RKNANOD-V1.0 (no privilege or access check in any block chapter; ch8 DMA) · ARMV7M-ARM-DDI0403E B3.1.1 · CM3-TRM-r2p0-DDI0337 § 3.2.3 · REC:T34 |
| F.B50001-3 | Storage is SD NAND on the EMMC host (a command/FIFO interface, no memory window); the SFC, the only controller with a continuous-read mode, has no flash fitted; so no code executes in place | [V TRM-RKNANOD-V1.0 ch SFC, MSHC; V AP30-LOADER-STUDY § SPI probe] | TRM-RKNANOD-V1.0 |
| F.B50001-4 | The mask ROM is fixed: stores to it are ignored; no code can be added | [M REC:T31] | AP30-RECOVERY-RECORDS |
| F.B50001-5 | Nothing of the stock loader stays resident: its RAM is reused by the image | [V AP30-LOADER-STUDY § RAM footprint] | AP30-LOADER-STUDY |
| F.B50001-6 | Card apps run only as checked native code or in the VM; unchecked native code from storage is refused; only apps in the image are trusted | [D design, settled] | C5.00.01 |
| F.B50001-7 | Candidate operation code in today's build (bytes, from the symbol sizes): clocks 364 + 184 + 58 + readers 276 + audio PLL 388; core B ≈ 1,060; storage host 184 + 212 + ~60; USB 376 + 152; VOP 136 + 76; panel 176 + 165 + 124; I2C 312 + 240 + 112; PWM 148 + 36; board pins 152 + 44; I2S1 init 116 (snapshot of the build measured for the start-up study, 2027-01-01) | [M nm] | MUNIX-BUILD-SIZES-2027-01 |

## 3. Derivation
**Claim 1: every executable copy is in RAM, and all RAM is reachable.** Code cannot execute from storage and the ROM cannot receive code
(F.B50001-3/4), so set-up code, wherever stored, must be copied into SYSRAM, PMU-SRAM or HIGHRAM to run. With no MPU and no SRAM firewall
(F.B50001-1/2) any native code and any DMA master can read, write and branch into any of them; unprivileged mode restricts only the
system-control space and a few instructions. So the "hidden" quality of the loader is a property of where the **original** is stored
(outside the image and the file layer, F.B50001-5), not of the running copy. ∎ Breaks only if a later part of this family offered a
protection unit; this chip does not.

**Claim 2: therefore the door gives structure, detection and repair, not prevention.** The real boundaries on this device are separate
chips, the external reset, the ROM and the app checker / VM (C11.00.06). The door rests on: the checker (apps cannot form its address,
F.B50001-6), the builder (only kernel objects may reference its table), the CRC (detects damage), the stored original (repairs by
reboot). It is called "checked", never "protected" [D].

**Claim 3: what is set-up and what is an operation.** An action is **set-up** when it chooses how a block or board line is configured
(power, clock, reset, pin function, controller init, timing) and runs at most a few times per minute; it is an **operation** when it
moves data or toggles a configured line on the hot path. Set-up goes behind the door; operations stay with the kernel's drivers (B5.01.17)
[D].

### 3.1 The seventeen operations
| Op | Name | What it sets up | Resident | Home |
|---|---|---|---|---|
| DOOR-1 | clk_regime | PLL, dividers, response cycles, re-arm of WDT/PWM, core-B clock block: the performer of the clock handler's choices; holds the operating-point table | always | B5.01.01 |
| DOOR-2 | clk_core_div | a divider-only change inside the table | always | B5.01.02 |
| DOOR-3 | audio_clock | the ACODEC PLL per rate family (begin/finish steps) | yes | B5.01.03 |
| DOOR-4 | coreb_start / stop / hold | core-B power domain, resets, clock, HIGHRAM load, vectors; READY awaited by the kernel | start: yes (reload candidate); stop and hold: always (DOOR-15 calls stop) | B5.01.04 |
| DOOR-5 | mshc_host | storage host init/reset, clock, width, pins, abort | always | B5.01.05 |
| DOOR-6 | usb | USB core and PHY start/stop per VBUS session | yes (reload candidate) | B5.01.06 |
| DOOR-7 | vop | VOP init and timing after a clock change | yes | B5.01.07 |
| DOOR-8 | seq_step | chip command sequences as data (panel wake, ESD re-init, Bluetooth power cycle, DAC power-up), returning "wait N ms" | yes (reload candidate) | B5.01.08 |
| DOOR-9 | i2c | I2C init, re-time, bus recovery | always | B5.01.09 |
| DOOR-10 | pin_func | a pin function change with an owner check | yes | B5.01.10 |
| DOOR-11 | ram_gate | gate or ungate a RAM macro | yes | B5.01.11 |
| DOOR-12 | pwm | PWM block start/stop (the duty stays a kernel operation) | yes | B5.01.12 |
| DOOR-13 | dac_power, i2s1 | DAC supply and I2S1 init per stream (amp/mute levels stay kernel operations) | yes | B5.01.13 |
| DOOR-14 | bt_power, uart1 | Bluetooth module power and UART1 init | yes | B5.01.14 |
| DOOR-15 | reset_prepare | full teardown, the CRU and the USB PHY's power-on values restored, the watchdog stopped by its own soft reset for a loader request, marker, SYSRESETREQ (planned reboots and loader requests) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | always | B5.01.15 |
| DOOR-16 | info / version / probe | discovery at kernel entry | always | B5.01.16 |
| DOOR-17 | saradc | SAR-ADC gates, reset pulse, converter-clock divider and power bit: first start and the restart of a converter that stopped answering (conversions stay a kernel operation); numbered 17, documented in B5.01.18 because B5.01.17 holds "what stays out" | yes | B5.01.18 |

### 3.2 The shape in one paragraph
A block in fixed SYSRAM starts with a header (magic "MXSU", major, minor, header size, count, code size, CRC-32, build or provider id, a
supported-operations bitmap), then `count` entry words, then constant code and data. Calls are plain AAPCS calls through the table from
thread mode; results are ≥ 0 values or negative errors (NOT_SUPPORTED, INVALID, DENIED, BUSY, TIMEOUT, CORRUPT, STEP with a wait in
r1). The door keeps no private RAM state (it derives state from the registers it owns), makes no upcalls into the kernel, busy-waits
only ≤ 100 µs on TIMER1 and returns STEP for longer waits. Details: B5.00.04 (placement, stored original), B5.00.05 (callers), B5.00.06
(versioning), B5.00.08 (costs).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50001-1 | Every set-up action (§ 3.1) is a door call; the kernel holds no set-up code of its own | Claim 3 | RAM-neutral (code moves) + ≈ 0.4-0.6 KB door overhead (B5.00.08) | set-up code back in the kernel | SETTLED (placement); WORKING (the list) |
| R.B50001-2 | The first set-up is performed by door calls, so first set-up and re-set-up share one copy of the code | Claim 3; the start stage uses the door it installs | 0 | duplicated code, two behaviours | WORKING |
| R.B50001-3 | The door is described as "checked", never "protected"; no isolation claim in documents or the interface | Claims 1-2 | 0 | false security claims | SETTLED (forced by F.B50001-1..4) |
| R.B50001-4 | Hot-path operations and the panic path stay outside the door (B5.01.17) | Claim 3 | 0 | per-block overhead; a damaged door silences nothing | WORKING |
| R.B50001-6 | Every step of every operation is proven by reading back a value that is non-zero only if the step took effect (an unpowered block reads 0 and drops stores without a fault, REC:T35; a gated APB block drops stores, REC:T22; a powered core-B target with its bus clock gated may instead stall, REC:M3 run 2, C-71, where the watchdog and the step marker are the backstop) | REC:T35 (PD_HIGH off only), REC:T22, REC:RESET-1, REC:M3 | 1-2 APB reads per step | a silent no-op taken as done | WORKING |
| R.B50001-5 | No job calls the door or writes a global register; it asks the kernel (by role, on whichever core the job is placed) | jobs read untrusted data (C5.00.01 facts) | 0 | hostile-file code reaches set-up (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | SETTLED (forced: jobs read untrusted data) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50001-1 | The door's CRC fails in the idle audit during playback | set-up calls refused; the track finishes if it needs no set-up; a planned reboot at the next stop | T.S1-09 |
| E.B50001-2 | A door operation's step silently does nothing (the block unpowered or unclocked reads 0 and drops stores), a status never switches, or (powered core-B target with its clock gated, C-71) the access stalls | every step proven by a non-zero read-back; bounded waits; TIMEOUT or an error returned; the watchdog remains the backstop | T.B5.001-E |
| E.B50001-3 | Re-entry: a service calls the door from an interrupt while a thread call runs | BUSY; interrupt handlers never call the door | T.B5.002-H |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50001-1 | Chip command sequences as data run by one sequence runner (DOOR-8) | fewer bytes than code per chip; tables diffable and checkable | runner ≈ 100 B | B5.01.08 | WORKING (an open decision) |
| O.B50001-2 | Reload-on-demand for DOOR-4's start, DOOR-6 and DOOR-8 into a shared window | ≈ 2 KB resident RAM | 0.5-1 ms + CRC per use; a storage dependency | B5.00.04 | WORKING (only if a window is idle when they run) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50001-1 | door code | wild store, DMA, a trusted-image bug | header CRC, per-operation CRC, idle audit (B5.00.04) | refuse + planned reboot → the start-up reloads the stored original | app checker; builder caller scan |
| C.B50001-2 | a set-up register | stray writer | read-back audit (B5.00.03) | the door rewrites from its derived state; report | one owner per register |

## 8. Protection and security
Detection and repair only (Claims 1-2). The stored original's integrity at boot is CRC + build id, which detects accidents, not a party:
a writer of the slot rewrites both. An own loader (an open decision) would keep the original outside the image, changing who can replace it through
the file layer, not what can reach the running copy.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Idle-audit cost on the device | T.S1-09 | ≈ 0.39 ms per 5 KB at 144 MHz | > 1 ms | audit period |
| A hung operation returns TIMEOUT (emulator, PD_HIGH status forced stuck) | T.B5.001-E | TIMEOUT within its bound | hang | E.B50001-2 |
| Build check: no interrupt handler references the door table | T.B5.002-H | the check fails a build that does | passes | E.B50001-3 |
| Card identification behind the door or in the storage driver | — (open decision) | the driver (recommended) | — | DOOR-5's scope |
| Chip sequences as data | — (open decision) | yes (recommended) | — | DOOR-8 |

## 10. Cross-links
- [B5.00.02 Decision in C, mechanics in B: the pattern for every hardware resource managed at run time](02-decision-in-c-mechanics-in-b.md) — who decides and who writes registers, for every run-time resource.
- [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](03-register-ownership-table.md) — which operation alone writes which field; the build check.
- [B5.00.04 Where the door lives, its stored original, and repair by reload](04-placement-and-stored-original.md) — the fixed SYSRAM block, CRCs, reload.
- [B5.00.05 Limiting the door's callers to the kernel without an MPU: what works and what cannot](05-caller-limits-without-mpu.md) — what can and cannot keep callers to the kernel.
- [B5.00.06 Versioning and discovery of the door: header, major/minor, probe, refusal](06-versioning-and-discovery.md) — header, major/minor, probe.
- [B5.00.07 Precedents for a set-up interface, taken apart: PSCI, SCMI, SBI, UEFI runtime services, ROM API tables](07-precedents-taken-apart.md) — PSCI, SCMI, SBI, UEFI runtime services, ROM API tables.
- [B5.00.08 What the door costs: per call, in bytes, in audit time, and whose budget pays](08-costs.md) — call cost, table and checks, audit time.
- [B5.01.17 What stays out of the door: hot paths and the panic path](../07-door-operations/17-what-stays-out-of-the-door.md) — the kernel's hot-path operations and why.
- C1.01.38 Door client: the kernel's only way to the set-up door — the kernel's only call site, version and CRC checks, result checks.
- R1.04.14 ADR: one set-up door for first and repeated set-up — the decision record.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0; ARMV7M-ARM-DDI0403E (privilege model without an MPU); AP30-RECOVERY-RECORDS (REC:T0, REC:M3, REC:T31);
ARMV7M-ARM-DDI0403E B3.1.1; CM3-TRM-r2p0-DDI0337 § 3.2.3; REC:T34 (device record T34 "T34: what can an app reach without privilege?", run 2026-12-31; munix docs/t34.md @21eced8, public); AP30-LOADER-STUDY; MUNIX-BUILD-SIZES-2027-01.
