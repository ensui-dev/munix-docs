# A2.00.12 Reset survival matrix

> A2.00.12 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** after each kind of reset (power-on or the 8 s cut, watchdog, CRU global soft reset, SYSRESETREQ, block soft resets,
core-B reset, PD_HIGH off, the sleep-flow VD_LOGIC cut), which state survives — RAM cells, PMU registers, GRF, CRU, GPIO, peripheral
registers, DMA, the cores' debug units, core B, external chips? **Answer:** no reset kind gives a known state for everything.
SYSRESETREQ restarts **core A only**: the GRF and the peripheral blocks are measured kept, and core B and a DMAC1 channel run on into the
next image [M]; the CRU and GPIO0/1's outputs are taken to be kept too [D]. The CRU global reset and the watchdog reset clear the
peripheral blocks, the GRF's spare field and GPIO0's interrupt polarity excepted, and hold core B [M]. Measured across the watchdog, the global soft reset and the reset request alike: the GRF
(pin functions included), GPIO2's levels, PMU_SYS_REG0-2 and PMU-SRAM are **kept**, all of them in the always-on PD_PMU. Whether the
watchdog resets the CRU registers and the PLL configuration is **[U]** (the chip-reset / PLL-lock stage is not re-run). RAM cells have no
reset input. The cores' DWT/FPB/debug registers survive a system reset. External chips are never reset by the SoC. There is no
reset-cause register. "Reset value" after a power-on means the value read after one: four USB GRF registers differ from the TRM. So boot
code rewrites everything, stops masters first, keeps records in PMU-SRAM (and SYS_REG0-2) with magic + CRC, and infers the cause. Status:
**SETTLED** where [M]/[V]; cells marked ? are **[U]** with tests ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)).

## 2. Facts
**Reset kinds**:
| F-id | Kind | Trigger | Enters the reset tree at | Mark |
|---|---|---|---|---|
| F.020012-1 | Power-on (NPOR) | battery insertion, VBUS arrival with the board's latch, the external ~8 s Power long-press cut | NPOR → glitch filter → sysrstn → chip reset counter (waits for PLL lock) → chiprstn → IP reset counter (256/512 cycles) → rstn_pre | [V TRM fig. 3-5, 3-7; M one unit (8 s cut)] |
| F.020012-2 | Watchdog | WDT second timeout (interrupt-first) or first (reset mode) | `soc_wdt_rstn` joins **after** the chip reset counter: AND with chiprstn (via sync logic) → rstn_ip → IP reset counter → rstn_pre ("power on reset of all IP"); chiprstn ("used to generate output clocks in CRU") is not re-run. IP logic reset [D], measured: the peripheral blocks cleared except the GRF's spare field and GPIO0's interrupt polarity, core B held (REC:T39); PD_PMU's GRF, GPIO2 levels and PMU_SYS_REG0-2 measured kept (F.020012-21); CRU registers / PLL configuration after a bite [U] (T.02.010-W reads APLL_CON0/1, MODE_CON, CLKSEL0) | [V TRM fig. 3-5 p. 24, §3.8; D; U; M REC:T40; M REC:T39] |
| F.020012-3 | CRU global soft reset | CRU_GLB_SRST_FST_VALUE = 0xFDB9 | glb_srstn: "all logic except GRF and all GPIOs"; measured: GRF, GPIO2 levels and PMU_SYS_REG0-2 (not in the TRM's exception list) kept (F.020012-21); the peripheral blocks cleared as after the watchdog, the GRF's spare field and GPIO0's interrupt polarity kept, core B held (REC:T39) | [V TRM ch3.4, 3.10.3; M REC:T40; M REC:T39] |
| F.020012-4 | SYSRESETREQ | AIRCR = 0x05FA0004 from core A (stock and the loader write 0x05FA0007, the UNPREDICTABLE form, in which VECTRESET may clear SYSRESETREQ in the same cycle; see [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md)) | core A's local reset (Cortex-M3 SYSRESETn); the GRF, GPIO2 levels and PMU_SYS_REG0-2 measured **not** reset (F.020012-21); the peripheral blocks measured **not** reset, and core B and a DMAC1 channel run on over it, 417 ms to the next start (REC:T39); the CRU's own registers (not among T39's blocks) taken as not reset; a running **watchdog is not reset and keeps counting**: it cut a loader entered by software off after ≈ 1.9 s, and a pulse on its own soft reset just before the reset request stopped it (loader 62 s, one run; home [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14) | [M REC:T40; M REC:T39; M REC:M13a (watchdog); D from REC:M13a + stock's pre-reboot restore (CRU); V DDI 0403E B1.5.16, DDI 0337G p. 8-24/25] |
| F.020012-5 | Block soft resets | CRU SOFTRSTn / PMU_SOFTRST_CON bits | the named block only | [V ch3.7, ch5.4] |
| F.020012-6 | PD_HIGH power cycle | PMU_PWRDN_CON | everything in PD_HIGH (state and contents lost) | [V; M M3] |
| F.020012-7 | Sleep-flow VD_LOGIC cut | PMU power mode | everything in VD_LOGIC; PD_PMU kept | [V ch5.6] |
| F.020012-8 | Core B reset | CRU SOFTRST3 bit 2 (`cal_core`) | core B only (HIGHRAM contents kept) | [V; M] |

Further facts:
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020012-9 | Power-on sequence: PLL reset ≥ 1 µs; PLL lock ≤ 1,500 reference cycles (DS1.8: 1,000 typ, 1,500 max; as a time 1500 · REFDIV / 24 MHz, 62.5 µs at REFDIV 1; whether counted before or after REFDIV is not stated, a measured 82 µs at Fref 4 MHz favours Fref cycles [D]); then "the system will wait about 138 µs" (the chip-reset wait, not the lock time); then 512 cycles (21.3 µs) to IP reset release; the TRM also says 256 cycles in fig. 3-5 vs 512 in ch3.8 (disagrees with itself) | [V] [D] | TRM-RKNanoD-1.0 ch3.8, fig. 3-5 · DS-RKNanoD-1.8 t3-5 (prelim) |
| F.020012-10 | No reset-cause register (RK3288 has CRU_GLB_RST_ST; this chip has none), no brown-out detector, no clock-fail detector, no SRAM parity/ECC, no temperature sensor | [V] | TRM-RKNanoD-1.0 ch3, 5, 12 absence · grep for brown/LVD/TSADC/parity: UART only |
| F.020012-11 | SRAM macros have no reset input: cell contents are kept while powered under every reset kind | [D] | TRM-RKNanoD-1.0 fig. 12-1 shows none |
| F.020012-12 | PMU-SRAM: lost at power-off [M REC:M5b]; kept over the watchdog reset [M REC:M2]; kept over a SYSRESETREQ-style reset [M] (AIRCR value of that run not stated: it may have been a core-local reset) | [M] | REC:M5b · REC:M2 |
| F.020012-13 | PMU_SYS_REG0-3: cleared by power loss / the 8 s hold (0x18EF gone after the long press); REG3 kept over the loader's reset (markers survive a Rockusb reset; the loader writes AIRCR = 0x05FA0007, so this may be a core-local reset, not SYSRESETREQ proper); REG0-2 kept over the watchdog reset, 0xFDB9 and MUNIX's reset request (F.020012-21), although TRM §3.4 excepts only GRF and GPIOs from glb_srstn and the watchdog drives "power on reset of all IP" (§5.6.2's "always on" concerns power modes, not resets); REG3 over the watchdog and 0xFDB9 was not read [U] | [M] [M REC:T40] [U] | TRM-RKNanoD-1.0 §3.4, §5.6.2, fig. 3-5 · REC:T40 |
| F.020012-14 | SYSRESETREQ left the USB PHY's GRF state (and CRU gating/reset of the USB block) intact: a reboot to the loader with the USB block gated and in reset, PHY suspended from the GRF, left the loader invisible on USB; so did the next attempt, which restored the TRM's reset values and thereby wrote `utmi_idpullup` = 0 (the power-on value is 1: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md)); with the power-on values restored the loader appeared 3/3 ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). A software entry needs a second condition too: the watchdog stopped by its own soft reset before the reset request, or it cuts the loader off after ≈ 1.9 s (F.020012-4; [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14) | [M] | REC:M13a · REC:T40 |
| F.020012-15 | Core A SCS after a SYSRESETREQ-style reset: NVIC, VTOR reset; DEMCR and DWT_FUNCTION read 0, **DWT_COMP kept** (AIRCR value of the run not stated in the summary [U]) | [M] | REC:T32 |
| F.020012-16 | ARMv7-M: a Local (system) reset does not reset the DWT, FPB, ITM and debug registers; only a power-on reset fully resets the debug logic | [V] | ARM-DDI0337G ch6.2-6.3 · ARM-DDI0403E B1.5.16, C1 |
| F.020012-17 | The loader does not power PD_HIGH off (found on at image entry) | [M] | REC:M3 |
| F.020012-18 | The loader re-copies its sections and zeroes their bss (overwriting SYSRAM image areas) and sets GPIO2_A6 (POWERHOLD) high | [V] | NOTES:loader |
| F.020012-19 | Relatives (not this chip): RK3288 has two global resets and a CRU bit choosing which one the watchdog uses; on PX30, RK3328, RK3568 the default watchdog reset left stale GRF/GPIO state and boards stayed dead until U-Boot switched it. The RKNanoD has neither the second reset nor the bit | [V] [S] | RK3288 TRM ch3 p. 49 · U-Boot list 2022-11, 2026-06 · libretech-u-boot issue 23 · TRM-RKNanoD-1.0 (absence: searched, not found) |
| F.020012-21 | Measured across the watchdog reset, the CRU global soft reset (0xFDB9) and MUNIX's reset request: the GRF (pin functions included), GPIO2's output levels and PMU_SYS_REG0-2 are kept. With PMU-SRAM (F.020012-12) every item measured as kept lies in PD_PMU, the always-on domain; the CRU across a watchdog reset was not read. One PD_LOGIC register was found kept since: GPIO0's interrupt polarity, across the watchdog and the global soft reset alike (REC:T39) | [M REC:T40 2027-01-01, one unit; M REC:T39] / [V] (domains) | REC:T40 · REC:T39 · TRM-RKNanoD-1.0 ch5.2 table 5-1 |
| F.020012-22 | "Power-on state" is not the TRM's reset values: of eight GRF/USB registers read after a power cut, four differ from the TRM (USBPHY_CON1 0xE007, CON2 0x02A7, CON6 0x0005, UOC_CON2 0x0008; one home: [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md)). A restore "to reset values" means the values read after a power-on | [M REC:T40] | REC:T40 |
| F.020012-20 | Lockup (fault at priority −1/−2): the core stops (PC 0xFFFF_FFFE for vector/stack causes); the other core sees it in GRF_SOC_STATUS0/1 bit 2; the WDT keeps counting (APB block on pclk) | [V] | v7M B1.5.15 · TRM-RKNanoD-1.0 ch4, ch20.1 |

**The matrix** (✔ kept · ✘ reset/lost · ? unknown · "cells" = SRAM data):

| State | Power-on / 8 s | Watchdog | 0xFDB9 global | SYSRESETREQ | PD_HIGH off | core-B reset |
|---|---|---|---|---|---|---|
| SYSRAM0/1 cells | ✘ | ✔ cells (loader re-copies its sections, zeroes bss) | ✔ cells | ✔ cells | ✔ | ✔ |
| PMU-SRAM cells | ✘ [M M5b] | **✔ [M M2]** | ✔ [D] | ✔ [M] | ✔ | ✔ |
| HIGHRAM cells | ✘ | ✔ if PD_HIGH stays on [D]; loader leaves it on [M M3] | ✔? | ✔ | **✘ after 10 ms** [M M3] (shorter times not measured) | ✔ |
| PMU_SYS_REG0-3 | ✘ [M] | **✔ REG0-2 [M REC:T40]**; REG3 ? | ✔ REG0-2 [M REC:T40] (not in the "except" list); REG3 ? | ✔ REG0-2 [M REC:T40]; ✔ REG3 [M, AIRCR 0x05FA0007: maybe core-local] | ✔ | ✔ |
| PMU other registers (PWRDN_CON …) | ✘ | ? (rstn_pre [D]) | ? (not excepted [D]) | ✔ [D] | - | ✔ |
| GRF (iomux, pulls, INTER_CON0, remap) | ✘ (power-on values, F.020012-22) | **✔ [M REC:T40]** (C-21: the stock handler's side; fig. 3-5's "reset" reading fails for PD_PMU; [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)) | **✔** [V; M REC:T40] | **✔** [M REC:T40] | ✔ | ✔ |
| GPIO0/1 DR/DDR | ✘ | ? (not read; ✘ by fig. 3-5, ✔ like GPIO2 possible) (T.02.010-W); GPIO0's interrupt polarity kept [M REC:T39] | **✔** [V] | ✔ | ✔ | ✔ |
| GPIO2 DR/DDR (POWERHOLD!) | ✘ | **✔ levels [M REC:T40]**: POWERHOLD stays driven high (board-level result on battery: RS1) | ✔ [V; M REC:T40] | ✔ [M REC:T40] | ✔ | ✔ |
| CRU (clocks, gates, resets) | ✘ (reset values) | **? [U]**: chiprstn (CRU output clocks) not re-run; possibly kept [D] (T.02.010-W) | ✘ [D] | **✔ (not reset)** [D from REC:M13a]; consistent with it: core B ran on, so its CRU reset (asserted at the CRU's reset value) stayed released [D from M REC:T39] | ✔ | ✔ |
| Peripheral registers (DMAC, MSHC, I2S, UART …) | ✘ | ✘ [M REC:T39] (the GRF's spare field and GPIO0's interrupt polarity kept) | ✘ [M REC:T39] (the same two kept) | **✔ (not reset)** [M REC:T39, one register in each of twelve blocks]; a DMAC1 channel keeps running [M REC:T39]; the other blocks' activity not watched [U] | PD_HIGH blocks ✘ | DMAC2 kept unless reset too [D] |
| Watchdog (counter, enable, period) | ✘ (disabled) | ✘ (back at its reset values, disabled: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-10) | ✘ [D] (not excepted) | **✔ keeps running** [M REC:M13a]; over MUNIX's planned restart it counts on evenly, at 24 MHz [M REC:T39]: stop it by its own soft reset before a software loader entry (F.021003-14) | ✔ | ✔ |
| Core A SCS (NVIC, VTOR) | ✘ | ✘ | ✘ | ✘ | - | ✔ |
| Core A DWT/FPB/debug | ✘ | ? (local reset: kept by architecture) | ? | DEMCR/DWT_FUNCTION read 0, **DWT_COMP kept** [M REC:T32] | - | ✔ |
| Core B | ✘ (held in reset by CRU reset value) | ✘ held [M REC:T39] | ✘ held [M REC:T39] | **✔ keeps running** [M REC:T39] (answered): neither parked nor reset after a fault reset unless software asserts cal_core reset; MUNIX's planned restart stops it first (**MUNIX, fixed in main (e578cf4; M-215)**) | ✘ | ✘ (held) |
| External chips (CS43198, panel, RTC, BT, SD NAND, ALC5686) | depends on their supplies | **not reset by the SoC**: keep their registers, may be mid-transaction (I2C slave holding SDA, card programming) | same | same | - | - |



## 3. Derivation
**D1. Boot code must rewrite everything.** For each state group there is a reset kind that leaves it in a non-reset
value: CRU/GRF/peripherals after SYSRESETREQ, GRF/GPIO after 0xFDB9, PMU registers after most kinds. Since the entry code cannot
read the reset kind (F.020012-10), it must assume the worst per group: write every register it relies on. ∎

**D2. Stop masters first after a SYSRESETREQ-style restart (rule 2).** DMAC1 channels run on (measured), DMAC2, USB, VOP may
still run (matrix row "peripheral registers"), and so does core B (measured), with the HIFIACC / DMAC2 transfers it armed (row "core B"): they write into RAM the new
image is about to initialise (core B: HIGHRAM1 and DMAC2 descriptors). "Park core B first" covers only a planned reset; after a
fault reset nobody parked it. Order: DMAC1 ChEnReg = 0 (with write enables), cal_core reset + HIFIACC reset, DMAC2 likewise, USB
core soft reset, then RAM init ([A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) E3).

**D3. Reset cause is inferred, not read (rule 4).** Without a cause register, the only evidence is what survives: a PMU-SRAM record
present + "planned" flag → planned reboot; a record with a "pre-warning" stamp → watchdog; nothing → power-on or a path that never
wrote the record; a RAM signature in PMU-SRAM absent (cells lost) vs present separates power-on from the others. Classification home:
[B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md).

**D4. Surviving state is attacker-written input.** PMU-SRAM records, PMU_SYS_REG0-3, SRAM contents and the PPB debug
state survive resets (F.020012-12, -13, -16) and may have been written by a faulty or hostile previous image (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): validate records by
magic + checksum + bounds (today: magic only, so the label above stands for the records), clear the debug units (done at every start: the DWT comparators since 8e4d7b4, the FPB since 9b1920e: **MUNIX, fixed in main (9b1920e)**, A2.01.10; also required by erratum 1320266, [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](../01-cortex-m3-cores/11-errata-r2p0.md)), never execute from them.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020012-1 | For every state group some reset kind leaves a non-reset value (CRU/GRF/peripherals after SYSRESETREQ, GRF/GPIO after 0xFDB9, GRF/GPIO2/SYS_REG0-2 after the watchdog (measured), maybe CRU/PLL too) and the reset kind cannot be read: a start is correct only if it writes every CRU, GRF, GPIO, PMU and block register it relies on, assuming nothing | D1 | RAM 0 · code ≈ 4-8 B per register written · cycles ≈ 2 pclk per write, once per boot · battery 0 [D] | stale configuration from the previous image | SETTLED (forced by F.020012-2..-4, -10, -21) | [B3.02.01 First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point](../../startup/04-first-set-up/01-clocks.md); [B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step](../../startup/03-start-stage/07-bring-up-order.md) |
| R.020012-2 | Masters keep writing across a SYSRESETREQ-style reset (core B and a DMAC1 channel measured, REC:T39; DMAC2, USB, VOP, HIFIACC not watched): RAM initialised before they are stopped can be overwritten; they must be stopped (cal_core and HIFIACC reset included) before any RAM init | D2 | RAM 0 · code ≈ 30-50 B · cycles ≈ 10-20 stores once per boot · battery 0 [D] | DMA into fresh RAM | SETTLED (forced by F.020012-4, matrix) | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) |
| R.020012-3 | PMU-SRAM and PMU_SYS_REG0-2 are measured to survive the watchdog, the global soft reset and the reset request (not power loss), and both can hold torn, stale or hostile bytes: a reset record is reliable only with self-identification (magic + CRC + boot counter), in PMU-SRAM, with SYS_REG0-2 as three further words that survive the same resets; SYS_REG3 stays the loader's. One home for this rule; A2.05.04 R.020504-4 is an alias; the record layout is B4.00.01 / C10.08.01 | F.020012-12, -13, -21 | RAM ≈ 64-128 B of PMU-SRAM (two slots) · code ≈ 60-100 B (CRC + checks) · cycles: one CRC-32 over the record per write (≈ 10-20 cycles per word table-less, less with a table) · battery 0 [D] | records lost or trusted blindly | SETTLED (forced by F.020012-12, -21) | [B4.00.01 The hand-over record: layout, and why each field crosses](../../startup/05-handover-record/01-record-layout.md); C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM |
| R.020012-4 | No reset-cause register exists (F.020012-10): the cause of a reset can only be inferred from what survives (PMU-SRAM breadcrumbs, signatures) | D3 | RAM: the breadcrumb (see R.020012-3) · code ≈ 40-80 B (classification) · cycles once per boot · battery 0 [D] | — (no register exists) | SETTLED (forced by F.020012-10) | [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md); [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) |
| R.020012-5 | The SoC resets no external chip: after any reset they keep their registers and may be mid-transaction (I2C slave holding SDA, card programming), so a chip is in a known state only after an explicit reset where a line is wired (CS43198 supply GPIO2_2, panel reset GPIO2_15, BT power GPIO2_7) or after I2C bus recovery | matrix last row | RAM 0 · code ≈ 30-60 B (bus recovery + line toggles) · cycles: 9 SCL clocks + STOP per bus (≈ 90 µs at 100 kHz) + chip reset pulses, once per boot · battery 0 [D] | wedged chips, stuck buses | SETTLED (forced by the matrix's last row) | [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../../startup/04-first-set-up/10-board-chips.md); [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](../../startup/07-door-operations/09-i2c-init-recover.md) |
| R.020012-6 | Same constraint as R.020011-4 (its home, [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md)): state left by a SYSRESETREQ-style reset reaches the loader (measured: USB PHY state left the loader invisible), so a planned reset needs CRU/GRF/USB PHY restored (the PHY's GRF controls to their power-on values, F.020012-22, not the TRM's), masters stopped and core B parked first; a reset request into the loader also needs the watchdog stopped by its own soft reset just before it (it keeps running over the reset request and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) R.021003-6) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | F.020012-4, -14, -22 | as R.020011-4 [D] | loader invisible on USB (measured) | SETTLED (forced by F.020012-14) | [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md) |
| R.020012-7 | DWT comparators, FPB and debug registers survive a system reset (architecture; DWT_COMP measured), and every surviving record may come from a faulty or hostile image: stale watchpoints and hostile records are neutralised only by clearing DEMCR, DWT comparators and functions, FP_CTRL and FP_COMPn at every start and validating every record before use (never executing from one) | D4 | RAM 0 · code ≈ 30-50 B · cycles ≈ 20 stores once per boot + one record check · battery 0 [D] | stale watchpoints; hostile records | SETTLED (forced by F.020012-15, -16) | [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md); [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../../startup/05-handover-record/02-checks-and-read-back.md) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020012-1 | Watchdog reset on battery | GPIO2 keeps its levels (F.020012-21): POWERHOLD stays high and the player is expected to reboot; the board-level result stays with RS1 | T.02.007-W (RS1) |
| E.020012-2 | SYSRESETREQ while core B runs | core B keeps running into the next image (measured, REC:T39), writing HIGHRAM / peripherals: planned reset parks it first (R.020012-6); a fault reset must assert cal_core + HIFIACC reset before the reset or at entry before RAM init | T.02.008-W: answered (REC:T39) |
| E.020012-3 | SYSRESETREQ while a DMAC1 ring runs | channel keeps writing (measured, REC:T39); stopped by entry step E3 | T.02.009-W (RS3): answered (REC:T39) |
| E.020012-4 | Reset during an I2C read of the RTC | slave holds SDA low; bus recovery at init | legacy id T-I2C3, no test number yet (home [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md)) |
| E.020012-5 | Reset during a card write | card still programming at entry; the ROM/loader CMD0 reached it first, so only a bounded wait before the reset protects it ([A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) E6, § 6) | — |
| E.020012-6 | Lockup of core B | core A sees GRF_SOC_STATUS1 bit 2; kill core B | P14 (T.02.063-W (home [A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md))) |
| E.020012-7 | Watchdog after the PLL/crystal died (class C) | WDT does not count → no reset; only the 8 s cut | T.02.150-W ([A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020012-1 | Keep a small boot counter + step marks in PMU-SRAM | boot-loop detection, reset-cause inference, fault localisation at the cost of a few words | RAM ≈ tens of bytes of PMU-SRAM · code ≈ 4 B per mark · cycles 1 store per mark · battery 0 | high [M REC:M2] | R.020012-3 | adopted by C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM and [B6.00.03 The boot-loop breaker](../../startup/08-boot-choice/03-boot-loop-breaker.md) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020012-1 | PMU-SRAM record | torn write at reset, faulty or hostile previous image, NULL store under remap 1 (**MUNIX, not fixed**) | magic + CRC + bounds | discard | R.020012-3, R.020012-7 |
| C.020012-2 | new image's RAM | masters running across SYSRESETREQ | entry audit (partial) | reboot | R.020012-2 |
| C.020012-3 | debug-unit configuration | DWT_COMP kept with a stale address | — | cleared at boot | R.020012-7 |

## 8. Protection and security
A reset is a temporal boundary: it ends every running attacker and clears core state, but not SRAM cells, PMU-SRAM, PMU_SYS_REG0-3
and the GRF over soft resets (REG0-2 and the GRF measured across every restart tried), the DWT/FPB over a system reset, or flash. Boot code therefore treats those as attacker-written
input (R.020012-7; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). A boot-path marker surviving in SYS_REG3 can send the next boot to MaskROM (class R, [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md)).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| RS1: on battery, no USB, arm WDT reset mode 1 s, hang | T.02.007-W | player reboots (GPIO2 measured not reset by the watchdog, F.020012-21) | player turns off (a watchdog bite = power-off on battery) | whether the watchdog is a recovery or a shutdown on battery |
| Answered 2027-01-02 (REC:T39): does SYSRESETREQ stop core B? No: core B's count still ran at the next start, 417 ms later | T.02.008-W | counter frozen | still counting (the result) | whether SYSRESETREQ stops core B: it does not |
| Answered 2027-01-02 (REC:T39): RS3, does a DMAC1 channel run on over SYSRESETREQ? Yes: its copy still ran at the next start | T.02.009-W | ChEnReg bit set, pattern still changing (the result) | channel off | entry master-stop necessity: needed (kept anyway) |
| F1, narrowed (GRF, GPIO2 and SYS_REG0-2 answered: kept, F.020012-21): marks in one spare CRU divider, a non-reset APLL setting, a GPIO0 and a GPIO1 output, SYS_REG3, PMU_PWRDN_CON; fire the watchdog; read APLL_CON0/1, MODE_CON, CLKSEL0 and the marks at entry; same with 0xFDB9 | T.02.010-W | WDT: CRU divider / APLL / MODE_CON: no prediction (fig. 3-5 puts the WDT after the chip-reset stage: possibly kept); GPIO0/1: no prediction; SYS_REG3, PWRDN_CON kept (PD_PMU); 0xFDB9: CRU mark gone, GPIO0/1 kept [V TRM ch3.4] | — (each outcome is informative) | where records may live; what the start stage may assume about clocks after a watchdog reset; what boot must rewrite |



## 10. Cross-links
- Up: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](04-power-domains.md) (domains), [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md) (PMU-SRAM), [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) (SYS_REG3), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) (WDT reset scope).
- Down: [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) (no cause register), C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM (breadcrumb record), [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md) (classification), C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching (debug units survive reset), C10.00.01 Taxonomy of faults and the kernel's reactions.
- Sideways: [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) (orders), [A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md) (DMA after CPU reset), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) (debug units).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M13a, REC:T32, ARM-DDI0337G, ARM-DDI0403E, REC:M3, DS-RKNanoD-1.8, REC:M5b, REC:M2, REC:T40, REC:T39, munix@8e4d7b4.
