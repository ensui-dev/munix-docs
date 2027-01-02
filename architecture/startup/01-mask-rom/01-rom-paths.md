# B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path

> B1.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what does the factory boot ROM do at reset, what can steer it, and what must our code never do with it?
Answer: the ROM's storage order is fixed (SPI NOR → SPI NAND → internal flash → microSD → MaskROM USB); no key, pin or marker changes it. It
starts the first loader copy whose scrambled first word matches and whose stage ends with the `RK26` tag. The only software lever after the
ROM is PMU_SYS_REG3's low 16 bits, read by the **loader**, not the ROM. The remap bit (GRF_INTER_CON0 bit 8) could put PMU-SRAM at address 0
on soft restarts only; MUNIX never uses it and clears it before every reset. A **read error** in the first internal copy's header ends the
internal backend and the ROM then runs a loader found on the microSD, so a card carrying a loader-shaped sector at sector 64 + k·1024 is
started after a single transient read error, not only when storage has failed. Status: ROM order and markers are facts; the remap refusal
is WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120101-1 | ROM reset: zeroes r0-r12, stores 24 (CPU MHz) at 0x03050000 and 0 at 0x03050004, leaves the CPU on the 24 MHz crystal (APLL slow) | [V AP30-LOADER-STUDY § boot ROM reset] | AP30-LOADER-STUDY |
| F.120101-2 | Boot order, fixed (no GPIO, button or PMU register read): 1 SPI NOR on the SFC (pins GPIO0_A7, B0..B2 = EMMC_D4..D7), 2 SPI NAND on the SFC, 3 internal flash on the EMMC host (headers at physical 0x40 + k·0x400, k = 0..4), 4 microSD on the SDMMC host (card sector 0x40 + k·0x400), 5 MaskROM USB 2207:262D | [V AP30-LOADER-STUDY § boot ROM, boot-source table] | AP30-LOADER-STUDY |
| F.120101-3 | Per loader copy the ROM reads the 512 B header (a read error ends the whole backend; on the internal flash every read error does); the stored first word must be the IDB magic, else the next copy; it descrambles the header with the public RC4 key, caps implausible stage lengths, records the copy's sector at 0x03050008 and loads stage A, then stage C, to 0x03000000 | [V AP30-LOADER-STUDY § IDB choice] | AP30-LOADER-STUDY |
| F.120101-4 | A stage whose last 4 bytes are `RK26` is entered (VTOR = image, SP/PC from its first words, r0 = base); a stage that returns gets VTOR = 0 and its registers discarded; a stage that fails to load or lacks the tag is skipped; when stage C returns or fails, the next copy follows | [V AP30-LOADER-STUDY § boot ROM] | AP30-LOADER-STUDY |
| F.120101-5 | The ROM never reads stage B, the per-sector CRC-16 words, sector 1 (`NANO`), sector 2, sector 3 or the flash-info block | [V AP30-LOADER-STUDY § boot ROM] | AP30-LOADER-STUDY |
| F.120101-6 | Physical sectors 0-63 hold no data (53 all 0x00, 11 all 0xFF) and the ROM never reads below sector 64 | [M REC:R0 dump; V AP30-LOADER-STUDY] | AP30-LOADER-STUDY |
| F.120101-7 | The ROM's SD/MMC waits are all bounded; it switches to 4-bit, reads with CMD17/CMD18, byte addresses for the SDSC SD NAND | [V AP30-LOADER-STUDY § boot ROM storage] | AP30-LOADER-STUDY |
| F.120101-8 | Loader markers in PMU_SYS_REG3 (0x5002004C) low 16 bits: 0x18BF → MaskROM USB (cleared first); 0x18AF → loader USB mode, becomes 0x18EF; 0x18EF → one more loader-mode boot, then cleared; 0x18DF written before trying FW1; 0x18CF written before trying FW2 (sticky: FW2 first again); 0 → normal | [V AP30-LOADER-STUDY § boot markers] | AP30-LOADER-STUDY |
| F.120101-9 | REG3 survives soft resets (SYSRESETREQ); power loss and the ≈ 8 s hold clear it; the watchdog's effect is not measured | [M REC:recovery; U] | AP30-RECOVERY-RECORDS |
| F.120101-10 | Stock firmware never reads or clears REG3; it only writes 0xFFFF18AF in its loader-mode reboot | [V AP30-STOCK-FW] | AP30-STOCK-FW |
| F.120101-11 | With GRF_INTER_CON0 bit 8 (remap) = 1, PMU-SRAM sits at address 0; at image entry the bit reads 0, the ROM clock is on and its reset released | [V TRM-RKNANOD-V1.0 GRF_INTER_CON0; M REC:R0] | TRM-RKNANOD-V1.0 |
| F.120101-12 | The GRF survives a global soft reset and SYSRESETREQ (measured: pin functions and a spare field kept, REC:T40, REC:T39; canary test T.B3.019-W: its GRF part answered); a cold boot clears it. (The earlier inference also leaned on stock's pre-reboot restore, which leaves out the USB PHY: stock's reboot into loader USB mode leaves the PHY suspended, a stock defect) | [V TRM-RKNANOD-V1.0 § 3.4; M REC:T40, REC:T39; V AP30-STOCK-FW + M device V1.8.3, 3 of 3 (stock PHY defect)] | TRM-RKNANOD-V1.0; REC:T40; REC:T39 |
| F.120101-13 | Stock's watchdog handler and its reboot clear the remap bit before resets; MUNIX's reboot clears the response bits and the remap bit (mask 0xF140) | [V AP30-STOCK-FW; V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/pmu.h:67] | AP30-STOCK-FW |
| F.120101-14 | The TRM names the remap bit in two places (ch2: GRF_SOC_CON0[8]; the register chapter: GRF_INTER_CON0[8]); stock code and the register chapter settle it as GRF_INTER_CON0[8] | [V TRM-RKNANOD-V1.0 ch2, GRF chapter; D] | TRM-RKNANOD-V1.0 |
| F.120101-15 | A store to address 0 today is dropped by the ROM (read-only at 0) | [M REC:T31] | AP30-RECOVERY-RECORDS |
| F.B10001-1 | The microSD is offered to a computer as a whole-card unit today, read-only (no USB write path exists); once a write mode exists, a whole-card unit would let the computer write card sectors 64-2047, where the ROM looks for a loader (**MUNIX, not fixed**: no guard is built for that case) ⚠ **Can make the player unusable while the card is in:** if the internal flash fails to read, the ROM starts whatever loader the card holds; take the card out. | [V MUNIX@8e4d7b4 products/ap30-player/main.c:1009-1016 (volume 1 = the whole card)] | MUNIX@8e4d7b4 |
| F.B10001-2 | On a card formatted without a partition table or with 63-sector alignment, sectors 64 + k·1024 lie inside the FAT volume, so ordinary file writes can place a loader-shaped sector there (**MUNIX, not fixed**: no mount check is built, R.B10001-1) ⚠ **Can make the player unusable while the card is in:** if the internal flash fails to read, the ROM starts whatever loader the card holds; take the card out. | [D from the FAT layout] | — |

## 3. Derivation
**Claim 1: no marker, key or pin can make the ROM skip the internal flash on a healthy player.** The order is a table walked without
reading any input (F.120101-2); the internal flash is backend 3 and succeeds whenever a copy's header reads and one copy's stages load
and run. So microSD boot and MaskROM USB are reached only after the internal backend failed [D]. Breaks if: an SPI flash were wired to
EMMC_D4-D7 (backend 1 first); the AP30's wiring of those balls is not confirmed [U].

**Claim 2: a read error in copy 0's header ends the internal flash for the ROM**; copies 1-4 are not tried then (F.120101-3). The five copies
protect against a bad magic or failing stages, not against a read error in a header. The loader area's integrity is the card's; nothing we
do improves it [D].

**Claim 3: a card loader fires after one transient internal read error.** Because of Claim 2, the ROM runs a loader on the microSD (magic
check only) after a single read error in the internal copy 0's header, not only when the internal flash "already fails". Such a sector can
reach the card by any other machine the card is put into, by a future USB write mode that exposes the whole card (F.B10001-1; not live
today), or by ordinary file writes on unusual layouts (F.B10001-2). The counter-measures are kernel and firmware work: a check at card mount for the loader magic at card sectors 0x40 + k·0x400
(5 reads), a file-system writer that never allocates clusters over those sectors, and the choice whether the computer sees the whole card
(an open decision: the microSD LUN) [D].

**Claim 4: the remap bit is never worth it as a boot path.** With bit 8 set, a stub in PMU-SRAM at address 0 would run instead of the ROM
on soft restarts only (F.120101-12). Gain: ≈ 0.3-0.4 s per fault or watchdog restart, 0 on a cold boot. Costs: 10-13 KB of PMU-SRAM for good
(today's first stage: 9.9 KB code + 2.8 KB bss); null stores, today dropped by the ROM (F.120101-15), would land in the stub; a damaged stub
hangs the player until the 8 s hold (no brick). The gain applies only to the rare event ⇒ rejected (B0.00.05 Claim 4 costs a smaller stub and
rejects it too) [D]. Revisit only for a PD_LOGIC power-down resume.

**Claim 5: clear bit 8 before every intentional reset.** If a reset happens with bit 8 = 1 and the GRF survives it, address 0 is PMU-SRAM at
the next vector fetch: the core takes SP and PC from PMU-SRAM [D from ARMv7-M reset behaviour, VTOR = 0 at reset]. Stock clears it
(F.120101-13). So MUNIX's reboot mask includes bit 8 (0 B), as it does at munix@8e4d7b4 [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120101-1 | Never boot through the remap bit; leave GRF_INTER_CON0 bit 8 at 0 at run time and clear it before every intentional reset | Claims 4-5 | 0 | a soft restart runs PMU-SRAM as a vector table: hang until the 8 s hold | WORKING |
| R.120101-2 | Never write 0x18BF (the loader's MaskROM path leaves the CPU on an APLL the ROM powers down: probable hang) and never send the loader a USB command outside the recovery set (op 0xFE jumps into a wrong ROM address; **unconfirmed:** the effect was never tested) (**original Hidizs firmware**) ⚠ **Can make the player unusable:** what op 0xFE does was never tested; at the least it crashes the loader until Power is held for about 8 s. Never send it. | AP30-LOADER-STUDY § MaskROM hand-over, § USB service mode | 0 | hang until the 8 s hold | SETTLED (forced by the loader facts) |
| R.120101-3 | Markers our code writes before an intentional reset form a closed set: 0 (FW1 first), 0x18CF (FW2 first), 0x18AF (loader USB mode, only with the owner present, and with the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14)), written only by the planned restart (B3.02.11): last, then DSB, then SYSRESETREQ ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | B3.02.11 | 0 | a wrong slot or an unattended loader-mode boot | WORKING |
| R.120101-4 | Nothing that must survive is kept in PMU_SYS_REG0-3 alone (REG3 is the loader's) | F.120101-9 | 0 | evidence lost on a watchdog reset | WORKING |
| R.120101-5 | microSD boot and MaskROM are paths that open only after the internal flash failed; no recovery design needs them on a healthy player | Claim 1 | 0 | a recovery plan that cannot be entered | SETTLED (forced by F.120101-2) |
| R.B10001-1 | A card that carries the loader magic at sector 0x40 + k·0x400 is reported at mount; MUNIX's file writes never create one (C9/C11 carry the mechanism) | Claim 3 | 5 sector reads at mount, ≈ 20 B | a planted card loader runs after one transient internal read error | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120101-1 | REG3 holds an unknown value at image entry | the loader boots normally; our code treats it as FW1 and clears it | T.12.006-E |
| E.120101-2 | A card with a loader at card sector 64 is inserted and one internal header read fails (or the SD NAND fails) | the ROM boots the card's loader (magic check only); the mount check reports such a card. *It is not "only a raw write" that puts such a loader there: another machine, a future whole-card USB write mode, or file writes on an unusual layout can (Claim 3)* | T.B1.001-E |
| E.120101-3 | SYSRESETREQ with remap = 1 | must not happen (R.120101-1) | T.12.020-W |
| E.120101-4 | A native bug writes 0x18AF to REG3 | the next soft reset enters loader USB mode with no screen; the 8 s hold clears it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | — (accepted: a denial of service the hold ends) |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120101-1 | remap-bit warm path | ≈ 0.3-0.4 s per soft restart | 10-13 KB PMU-SRAM for good, risks above | — | rejected (Claim 4) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120101-1 | loader copy 0 header sector | rot, a stray write | ROM: a read error ends the backend (no copy 1); a bad magic → copy 1 | bad magic: automatic; read error: microSD/MaskROM path only | the block layer's write guard over the loader area (C6.01); a read-only health check by the recovery tool (B7.00.07) |
| C.120101-2 | the REG3 marker | a stray native store (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | none until the next soft reset | the 8 s hold clears it | closed marker set (R.120101-3) |

## 8. Protection and security
The ROM authenticates nothing (public RC4 key, CRC-16, magic words): whoever writes the loader area decides every later stage (C11.04.04).
The ROM is the **root of recoverability, not of trust**: it always runs code from USB once the internal backend fails. REG3 is writable by
any native code: 0x18AF gives loader mode at the next soft reset, a denial of service the 8 s hold ends; the closed marker set (R.120101-3)
bounds what a stray store can do. The card path of Claim 3 is a persistence route for anyone who can write the card (attacker classes in C11.00.03); physical
routes (an SPI flash on D4-D7, desoldering) are C11.01.03's (**hardware** (no software can fix it)).

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does SYSRESETREQ clear the remap bit? | T.12.020-W | kept | cleared: nothing lost | R.120101-1's urgency |
| Does a watchdog reset keep REG3? | T.12.005-W | kept | cleared | trial behaviour in B6.00.04 (both safe) |
| A planted card loader after one injected internal read error (emulator) | T.B1.001-E | the ROM runs the card's loader; the mount check reports such a card | not reported | R.B10001-1 |
| Does microSD boot work on the AP30 (card power at reset)? | none planned (needs a failed internal backend) | — | — | last-resort recovery (B2.00.04) |

## 10. Cross-links
- [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../../chip/05-pmu/04-sys-reg-boot-markers.md) — the marker register at register level.
- [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../../chip/06-grf/04-inter-con0.md) — the remap bit.
- [A2.03.04 Boot ROM and the remap bit](../../chip/03-sram-and-boot-rom/04-boot-rom-and-remap.md) — the ROM's mapping.
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — what the loader does with the markers.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — the markers MUNIX writes.
- [B4.00.03 A missing or wrong hand-over: counted reset, and the named end state that cannot loop](../05-handover-record/03-failure-policy-and-end-state.md) — no unattended loader mode.
- C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence — the security side of these paths.
- [B0.00.05 Boot timeline: from reset to a lit menu, and from Play to the first sample](../00-front/05-boot-timeline.md) — the warm-path costs in time.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (boot ROM dump, IDB choice, boot markers, MaskROM hand-over); TRM-RKNANOD-V1.0 (ch2, § 3.4, GRF_INTER_CON0);
ARMV7M-ARM-DDI0403E (B1.5.5 reset behaviour); AP30-RECOVERY-RECORDS (REC:R0, REC:T31, REC:M13a, REC:T40, REC:T39); AP30-STOCK-FW; MUNIX@8e4d7b4.
