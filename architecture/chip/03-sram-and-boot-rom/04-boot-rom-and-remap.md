# A2.03.04 Boot ROM and the remap bit

> A2.03.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

> ⚠ **Can make the player unusable until it loses power:** with `noc_remap` left at 1 over a reset, the next start reads its first two words from PMU-SRAM instead of the boot ROM. Never set it in a product image.

## 1. Summary
> Correction carried: **`noc_remap` is GRF_INTER_CON0[8]**, not GRF_SOC_CON0[8] as TRM ch2.1
> says. The register chapter (p. 97), the stock code and the entry read agree on INTER_CON0; there is no GRF_SOC_CON0 register.
> → R1.05.01 Fact-level corrections

**Question:** what is the boot ROM from the kernel's point of view, what does the remap bit do, and how must the kernel treat both? **Answer:** a 16 KiB
boot ROM (PD_LOGIC, clock `hclk_bootrom`, reset SOFTRST0 bit 10, response bit 5) sits at core A's address 0 while `noc_remap` = 0, the reset state
and the state every image is entered in. Stores to it are silently ignored; reads behind it (0x4000-0xFFFF) bus-fault. With `noc_remap` = 1, core A
instead sees a 64 KiB PMU-SRAM alias at 0 and **0x0309_0000-0x0309_FFFF becomes reserved**: NULL stores then really write the crash-record RAM, the
kernel's PMU-SRAM data vanishes from its own address, and ROM routines leave address 0. Core B's view is unaffected (HIGHRAM0 at 0). So the kernel
**never sets remap at run time**, clears it before every reset (as stock does), watches the null page with the DWT on both cores, and may hold the ROM
in reset after boot (stock does) because nothing in MUNIX calls ROM code — which also makes a jump to the ROM's MaskROM-USB entry fault instead of
handing the device to whoever is on USB, if a ROM in reset is unreadable (T.02.133-W). Status: bit location and remap effect **SETTLED** [V TRM ch4,
fig. 2-1; V stock; M REC:R0, REC:T31, REC:T32]; ROM readable while in reset **[U]**; remap survival across SYSRESETREQ: the GRF is
not reset by it (measured, REC:T40).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020304-1 | Boot ROM 16 KiB at 0x0000_0000-0x0000_3FFF (core A, remap 0), PD_LOGIC; clock gate `hclk_bootrom` CLKGATE7 bit 9 (0x79); soft reset SOFTRST0 bit 10 `bootrom`; response-cycle bit GRF_INTER_CON0[5] `btrom_resp_cycle` | [V] | TRM-RKNanoD-1.0 fig. 2-1, ch3.7, ch4 |
| F.020304-2 | "The chip supports boot from internal BOOTROM, which supports remap function by software programming. Remap is controlled by GRF_SOC_CON0[8]." | [V] | TRM-RKNanoD-1.0 ch2.1 |
| F.020304-3 | GRF_INTER_CON0 (0x5001_00C4) bit 8 `noc_remap`, RW, reset 0: "0: remap BOOT_ROM to 0000_0000; 1: remap PMU-SRAM to 0000_0000"; write enable bit 24; there is **no** GRF_SOC_CON0 register in the register chapter | [V] | TRM-RKNanoD-1.0 ch4 p. 97 |
| F.020304-4 | Fig. 2-1 columns: SYS_core remap = 0: BOOT_ROM 16K at 0, reserved from 0x0000_4000, PMU-SRAM at 0x0309_0000; SYS_core remap = 1: PMU-SRAM 64K at 0, reserved from 0x0001_0000, **0x0309_0000-0x030A_0000 reserved**; CAL_core view: HIGHRAM0 alias at 0, reserved from 0x0002_0000, PMU-SRAM at 0x0309_0000 (no remap dependence drawn) | [V] | TRM-RKNanoD-1.0 fig. 2-1, p. 17 |
| F.020304-5 | At image entry `noc_remap` = 0 (GRF_INTER_CON0 resp bits and remap 0); the loader makes no write to INTER_CON0 | [M] [V] | REC:R0 · NOTES:loader |
| F.020304-6 | Stores to the boot ROM (remap 0) are ignored without a fault: word, halfword and byte at 0x0000, 0x008C, 0x3FFC with the write buffer off, a word at 0x0000 also with it on; ROM unchanged afterwards | [M] | REC:T31 |
| F.020304-7 | Reads behind the ROM (0x4000, 0xFFFC) and any access at 0x0200_0000 end in a bus fault; stores there with the write buffer on are imprecise (6 instructions late, BFAR invalid); core A only, core B not tried | [M] | REC:T31 · REC:T32 |
| F.020304-8 | Stock stores 0x0100_0000 to INTER_CON0 (write-enable bit 24, value 0: remap = 0) in three places: the reboot routine (which also puts gates, resets, IOMUX/PULL and GPIO directions back to their reset values and VTOR to 0, and ends either in AIRCR SYSRESETREQ or, after switching the USB PHY mode, in a jump to the ROM's MaskROM USB entry ROM[0x8C]), the default exception handler, and the watchdog interrupt handler before it spins | [V] | stock-V1.7.8 |
| F.020304-9 | Stock default resets (written at boot) hold the **boot ROM in reset** (SOFTRST0 R0 = 0xE67F includes bit 10); clock left on; stock releases blocks only when a driver opens them, and the reboot routine releases every soft reset before jumping to the ROM | [V] | stock-V1.7.8 |
| F.020304-10 | ROM entry points the loader/stock use: ROM[0x8C] = the MaskROM USB entry (a jump there hands the device to whoever is on USB); the loader's fault handler calls a ROM routine; MUNIX calls no ROM routine | [V] | NOTES:loader · munix@8e4d7b4 (code) |
| F.020304-11 | The boot ROM boots from SDMMC card, eMMC, SPI NAND/NOR flash and USB; "All of the boot code will be stored in internal BOOTROM" | [V] | TRM-RKNanoD-1.0 ch2.2 |
| F.020304-12 | The MaskROM USB download runs any image sent to 0x0300_0000 (RC4, CRC-16, nothing signed), according to our research summaries of the ROM study (no primary record; boot-ROM analysis stays paused) | [S] | NOTES:research (boot-ROM study summary) |
| F.020304-13 | The loader saves the first three words the ROM leaves at 0x0305_0000 to 0x0308_8000 before overwriting 0x0305_0000 with section 0; the first word is compared with 0x30 (= 48, the PLL MHz the loader sets); meaning "MHz" [?] | [V] [U] meaning | stock-V1.7.8 |
| F.020304-14 | MUNIX's GRF header: "INTER_CON0 bit 0 force_jtag, bit 8 noc_remap: never written by T0"; `rk_reboot` clears mask 0xF140 (response bits 12-15, 6 **and remap bit 8**) before the reset; the entry clears force_jtag (bit 0) | [V] | munix@8e4d7b4:soc/rknanod/include/rknanod/grf.h:18 · munix@8e4d7b4:soc/rknanod/include/rknanod/pmu.h:67 · munix@8e4d7b4:boards/ap30/base/board.c |
| F.020304-15 | Stock only ever writes 0 to `noc_remap` (crash handler, WDT ISR, reboot path); what remap = 1 is for is unknown (probably wake-up from the PMU low-power mode) [?] | [V] [U] | stock-V1.7.8 |
| F.020304-16 | SYSRESETREQ does not reset the GRF (measured across MUNIX's reset request, REC:T40; first inferred from the REC:M13a failure, where a reboot with the USB PHY held from the GRF left the loader invisible on USB; stock and the loader write 0x05FA0007); the CRU global soft reset 0xFDB9 spares the GRF [V, and measured], and so does the watchdog reset (measured) | [M] [V] | REC:M13a · REC:T40 · TRM-RKNanoD-1.0 ch3.4 |



## 3. Derivation
**D1. Which bit is the remap bit.** TRM ch2.1 (F.020304-2) names GRF_SOC_CON0[8]; the register chapter (F.020304-3) has no
GRF_SOC_CON0 and defines `noc_remap` at GRF_INTER_CON0[8]; the stock firmware writes 0x0100_0000 to INTER_CON0 exactly where it wants the ROM at 0
(F.020304-8); the register reads 0 at entry with the ROM at 0 (F.020304-5). Three primary sources against one sentence: the bit is INTER_CON0[8]
[V, settled]. T.02.132-W would confirm by setting it once.

**D2. What remap = 1 breaks.** From F.020304-4: (1) core A's 0x0000_0000-0x0000_FFFF becomes PMU-SRAM, so a NULL store
writes the crash record / survival area instead of vanishing; (2) 0x0309_0000-0x0309_FFFF becomes reserved: crash records, PMU-SRAM kernel data and DMA
buffers there vanish from their address (bus faults or garbage); (3) the ROM leaves address 0 (ROM[0x8C] calls go wrong). And because neither
SYSRESETREQ, the 0xFDB9 reset nor the watchdog reset clears the GRF (F.020304-16, measured), a remap left at 1 survives into the next boot's first fetch of SP/PC at address
0 — the ROM would not run; a cold boot (power-on) clears the GRF. An earlier study weighed using this as a warm-restart path (a stub in PMU-SRAM skipping ROM and loader,
≈ 0.4 s saved per crash restart, 10-13 KB of PMU-SRAM held for good, null stores landing in the stub, a damaged stub hanging the player until the 8 s
press) and rejected it: **never for booting**.

**D3. Why hold the ROM in reset after boot.** MUNIX calls no ROM routine (F.020304-10), so the ROM is dead weight at run time. A jump to
ROM[0x8C] from any core-A code hands the device to whoever is on USB (MaskROM mode, then an unsigned image, F.020304-12); if a ROM held in reset is
unreadable, that jump faults instead [D]. Whether it is unreadable is open (T.02.133-W): if the ROM still reads while in reset, holding it protects
nothing. Order: release the ROM from reset before any path that needs it (a planned reboot to MaskROM, if ever) and after the DWT setup at boot.

**D4. NULL pointers on core A.** With remap 0, NULL + offset < 0x4000 is a silent no-op for stores and returns ROM bytes for reads;
NULL + offset in 0x4000-0xFFFF faults. So null stores are invisible without help: a DWT comparator on the null page (MUNIX watches the whole ROM range 0x0000_0000-0x0000_3FFF) turns them into
a debug event (DWT budget and C-7: C2.07.04 The DWT budget: four comparators, five wishes, C2.07.05 Null and low addresses on both cores). Core B's address 0 is its own HIGHRAM0 (boot words and whatever follows): its null
stores corrupt silently unless its own DWT watches the page.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020304-1 | With `noc_remap` = 1 NULL stores land in the crash record, PMU-SRAM leaves its address and ROM calls break, and any code can set the bit (no GRF privilege): the map is sound only while the bit stays 0 at run time, confirmed by a read-back at boot | D2 | RAM 0 · code ≈ 8-12 B (read-back + compare) · cycles ≈ 2 pclk once per boot · battery 0 [D] | NULL stores into the crash record; PMU-SRAM data gone from its address; ROM calls break | SETTLED (forced by F.020304-3, -4) | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md); [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../../startup/05-handover-record/02-checks-and-read-back.md) |
| R.020304-2 | The GRF survives SYSRESETREQ, 0xFDB9 and the watchdog reset (measured, F.020304-16): a remap left at 1 makes the next boot fetch SP/PC from PMU-SRAM, so `noc_remap` must be cleared (INTER_CON0 back to its reset value except what the loader needs) before every planned reset | D2; F.020304-16 | RAM 0 · code 0 extra (bit 8 in the same masked store, mask 0xF140 instead of 0xF040) · cycles 0 · battery 0 [D] | a remap left at 1 across SYSRESETREQ: the next boot fetches SP/PC from PMU-SRAM | SETTLED (forced by F.020304-16) | [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md) |
| R.020304-3 | A jump to ROM[0x8C] from any core-A code hands the device to whoever is on USB; if a ROM held in reset is unreadable (T.02.133-W), holding it in reset after boot turns that jump into a fault. Whether this protects anything is [U]; if it does, the ROM may be released only for a path that needs ROM code, and MUNIX calls none | D3 | RAM 0 · code ≈ 4-8 B (one masked CRU write) · cycles ≈ 2 pclk once per boot · battery: a small saving with the gate (O.020304-1) [D] | ROM gadgets (MaskROM entry) callable from any core-A code | PENDING T.02.133-W | [B1.00.03 Rule: MUNIX calls no ROM routine at run time until six questions are answered](../../startup/01-mask-rom/03-no-rom-calls-at-run-time.md); [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md) (order after the DWT set-up) |
| R.020304-4 | A null store on core A vanishes without a fault (remap 0), and on core B it corrupts HIGHRAM0 silently: null stores are visible only through a DWT comparator on each core's null page | D4 | RAM 0 · code ≈ 20 B per core · cycles 0 per access · one DWT comparator per core · battery 0 [D] | null stores invisible (core A) or silently corrupting (core B) | SETTLED (forced by D4); comparator budget WORKING (C2.07.05 Null and low addresses on both cores) | C2.07.04 The DWT budget: four comparators, five wishes |
| R.020304-5 | Same constraint as R.020002-1 (its home, [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md)): stores to 0x0000_0000-0x0000_3FFF are dropped silently, so nothing placed there can be written | F.020304-6 | RAM 0 · code 0 · cycles 0 · battery 0 [D] | stores dropped silently | SETTLED (forced by F.020304-6) | C2.07.05 Null and low addresses on both cores |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020304-1 | Store to the boot ROM / null page on core A (NULL + offset < 0x4000) | ignored without fault → DWT null watch | — |
| E.020304-2 | NULL + offset store in 0x4000-0xFFFF | bus fault (imprecise with the write buffer) → fault handler | — |
| E.020304-3 | Remap = 1 | PMU-SRAM at 0, a null store hits it, 0x0309_0000 unmapped for core A → never at run time | T.02.132-W |
| E.020304-4 | DMA to/from the boot ROM | reads return ROM; writes ignored [M CPU; D DMA] | — |
| E.020304-5 | Reboot with remap left at 1 (stray write before SYSRESETREQ) | the GRF survives SYSRESETREQ (measured): next boot starts from PMU-SRAM at 0 → R.020304-2 | — |
| E.020304-6 | A path calls a ROM routine while the ROM is held in reset | fault, stall or silent garbage → release the reset first | T.02.133-W |
| E.020304-7 | Reading the words the ROM leaves at 0x0305_0000 | overwritten by section 0; only the loader's copy at 0x0308_8000 survives, and only until loader-area reuse | T.02.139-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020304-1 | Gate `hclk_bootrom` (0x79) after boot besides holding the reset | battery: a small dynamic saving [U]; no function lost | RAM 0 · code ≈ 4-8 B · cycles once per boot; must be ungated before any ROM use (a stalled or garbage fetch otherwise) | [D] | R.020304-3 | pending in C4.02.07 Gate masks |
| O.020304-2 | Remap = 1 as a warm-restart path | ≈ 0.4 s per crash/watchdog restart | RAM 10-13 KB PMU-SRAM for good · null stores land in the stub; a damaged stub hangs until the 8 s press | [D] | revisit only for a PD_LOGIC power-down resume | rejected by [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md): never for booting |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020304-1 | lost data (remap 0) or a damaged crash record (remap 1) | store to address 0..0x3FFF on core A: silently ignored; with `noc_remap` = 1 it lands in PMU-SRAM | DWT comparator on 0x0000_0000-0x0000_3FFF (the whole ROM range, as D4) | — | never set remap at run time; DWT null watch on both cores |
| C.020304-2 | PMU-SRAM contents and everything addressed at 0x0309_xxxx | stray `noc_remap` = 1: the window moves to 0; 0x0309_xxxx accesses fault or read garbage; survives SYSRESETREQ | boot read-back of INTER_CON0; faults | clear the bit; records re-validated by their CRC | R.020304-1/2 |

## 8. Protection and security
The boot ROM is the chip's unconditional first code; it can be steered by PMU_SYS_REG3 markers (0x18BF → MaskROM USB; [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md)) and it accepts an
unsigned image over USB (F.020304-12): whoever holds a cable and can trigger MaskROM owns the device (**hardware**: no software can fix it) ([B2.00.04 Loader USB mode and MaskROM USB: what they expose](../../startup/02-loader/04-loader-usb-and-maskrom.md), C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence). From running firmware,
any core-A code can jump to ROM[0x8C]; holding the ROM in reset may turn that jump into a fault (T.02.133-W). Any code that can write GRF_INTER_CON0 can
set remap and expose the crash record to NULL stores or move it off its address (no GRF privilege) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. The ROM's own behaviour is described here only from
existing documents (clean room: no ROM disassembly); stores to it are ignored, so it cannot be patched.

> ⚠ **Can make the player unusable:** in MaskROM USB the internal flash is unreachable until a loader is downloaded into RAM, and a wrong download or a loader upgrade can overwrite the loader area. Holding Power for about 8 s leaves MaskROM when the loader area is intact.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| SR2: read GRF_INTER_CON0 at entry (there is no SOC_CON0); set INTER_CON0 bit 8 from code in SYSRAM1 with interrupts off, read word 0, clear it | T.02.132-W | word 0 = PMU-SRAM word 0 with bit 8 set | no change → re-examine D1 | D1 (confirmation only) |
| SR3: assert SOFTRST0 bit 10, read 0x0 with a fault handler armed | T.02.133-W | bus fault or stall-free garbage | ROM words → holding it in reset protects nothing | R.020304-3, D3 |
| Dump 0x0308_8000-0x0308_800B from a minimal image right after entry (before touching that area), on a cold boot and after a soft reset | T.02.139-W | first word 0x30 (48) on both; words describe the ROM's hand-over (clock) | varies or differs → not a frequency; record what it is | F.020304-13 |
| What remap = 1 is for (PMU low-power wake?) | no test (PMU low-power chapter, [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md)) | — | — | F.020304-15 |



## 10. Cross-links
- Up: [A2.00.02 Address map, core A](../00-overview/02-address-map-core-a.md) (core-A map), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) (GRF_INTER_CON0), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (ROM gate and reset ids).
- Down: [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) (ROM paths), [B2.00.04 Loader USB mode and MaskROM USB: what they expose](../../startup/02-loader/04-loader-usb-and-maskrom.md) (loader USB and MaskROM), C2.07.05 Null and low addresses on both cores (null and low addresses), C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence (loader and MaskROM as a physical path), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene).
- Sideways: [A2.03.05 PMU-SRAM: the RAM that survives resets](05-pmu-sram.md) (PMU-SRAM), [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) (SYS_REG boot markers), [A2.00.08 Holes, aliases and false "accesses" in the map](../00-overview/08-holes-and-aliases.md) (holes), R1.05.01 Fact-level corrections (fact-level corrections: remap bit).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T31, REC:T32, stock-V1.7.8, munix@8e4d7b4, REC:M13a, REC:R0, REC:T40.
