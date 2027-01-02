# A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select

> A2.06.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

> ⚠ **Can make the player unusable until it loses power:** with `noc_remap` left at 1 over a reset, the next start reads its first two words from PMU-SRAM instead of the boot ROM. Never set it in a product image.

## 1. Summary
**Question:** what does the one GRF register that reaches the boot path, the debug port and the SRAM timing do, and how may it be written?
**Answer:** `GRF_INTER_CON0` (0x5001_00C4, reset **0x0000_0001**, masked) holds: bit 0 **`force_jtag`**, which resets to 1 and connects
core A's JTAG/SWD (JTAG0) to GPIO2_4/5/6/14/15 at every reset until software clears it; bit 1 `dma_uart02_sel` (DMAC1 requests 8/9 to UART0
or UART2); bits 5, 6, 12, 13, 14, 15 the SRAM response cycles (boot ROM, PMU-SRAM, SYSRAM0/1, HIGHRAM0/1; semantics and thresholds in
[A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)); bit 8 **`noc_remap`** (0 = boot ROM at address 0, 1 = PMU-SRAM at 0; semantics in [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md)). **force_jtag resets to 1; the loader never writes it, so it stays 1 through ROM and loader until the image clears it: SWD is open from reset until software clears bit 0** (that window: **hardware**, no software can fix it);
a remap = 1 carries across a soft reset and makes core A fetch its first SP/PC from PMU-SRAM instead of the ROM. Rule: one checked writer function (masked store, read-back, compare); at boot
INTER_CON0 = 0x0103_0000 (remap 0, UART0/2 select 0, force_jtag 0); bit 8 never set; bits 0, 1, 8 owned by nobody at run time; response bits
owned by the clock code and the core-B power code. Facts **SETTLED** [V TRM p. 97, stock]; whether force_jtag takes the pads' outputs
**[U]** (T.02.200-W); survival across a watchdog reset measured (kept, [M REC:T40]); rules **WORKING**.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020604-1 | INTER_CON0 at 0x0C4, reset **0x0001**, bits 31:16 write enables: 15 caldram_resp_cycle (HIGHRAM1); 14 caliram_resp_cycle (HIGHRAM0); 13 sysdram_resp_cycle (SYSRAM1); 12 sysiram_resp_cycle (SYSRAM0); **8 noc_remap (0 = boot ROM at 0, 1 = PMU-SRAM at 0)**; 6 pmu_resp_cycle (PMU-SRAM); 5 btrom_resp_cycle; 1 dma_uart02_sel (0 = UART0, 1 = UART2 on DMAC1 req 8/9); **0 force_jtag ("if enabled, jtag0 will be connected to pad", reset 1)** | [V] | TRM-RKNanoD-1.0 p. 97 · TRM-RKNanoD-1.0 ch4 |
| F.020604-2 | TRM ch2.1 names the remap bit "GRF_SOC_CON0[8]"; the register chapter and stock code say GRF_INTER_CON0[8]; the stock code settles it for INTER_CON0 (fact correction FC-1, R1.05.01) | [V] | TRM-RKNanoD-1.0 ch2.1, p. 97 · stock-V1.7.8 |
| F.020604-3 | **SYS-JTAG (core A):** TCK on GPIO2_B7 = GPIO2_15, TMS on GPIO2_B6 = GPIO2_14, iomux value 2'b10 in GRF_GPIO2B_IOMUX[15:12]; JTAG0's TDI/TDO/TRST share GPIO2_4 (backlight), GPIO2_5 (PLAYON), GPIO2_6 (POWERHOLD) | [V] | TRM-RKNanoD-1.0 table 6-1 · DS-RKNanoD-1.8 pin table |
| F.020604-4 | JTAG0 signals on AP30 pads: TRST (input) = GPIO2_6 POWERHOLD; TDO (output) = GPIO2_5 PLAYON (key input, also in the regulator-enable OR on the reference board); TDI (input) = GPIO2_4 backlight; TMS (input) = GPIO2_14 unknown output (stock drives it); TCK (input) = GPIO2_15 panel reset | [V] | DS-RKNanoD-1.8 table 2-2 · TRM-RKNanoD-1.0 GRF_GPIO2A/2B_IOMUX · stock-V1.7.8 |
| F.020604-5 | **CAL-JTAG (core B):** GPIO2_12/13, iomux 2'b10 in GRF_GPIO2B_IOMUX[11:8], reset 0 = GPIO; **no force bit** exists for it, so core B's DAP is reachable only after software muxes it; on the AP30 those pads carry the DAC's I2C | [V] | TRM-RKNanoD-1.0 table 6-2 and the iomux register |
| F.020604-6 | At every reset SWD for core A is on its pads until software clears bit 0, whatever the iomux says; no fuse or lock disables the DAP (no OTP/eFuse in the TRM) (**hardware**: no software can fix it); the debug registers are not reset by a system reset | [V] | TRM-RKNanoD-1.0 ch4 · TRM-RKNanoD-1.0 (absence: searched, not found) · ARM-DDI0337G ch6.2 |
| F.020604-7 | The loader does not write INTER_CON0 (force_jtag stays 1) | [V] [D] | NOTES:loader |
| F.020604-8 | Stock clears force_jtag in its board pin set-up (INTER_CON0 = 0x0001_0000); MUNIX clears it in `board_early_init` (`RK_MASKED(1, 0)`) | [V] | stock-V1.7.8 · munix@8e4d7b4:boards/ap30/base/board.c |
| F.020604-9 | The stock watchdog handler calls its INTER_CON0 helper with 0, which writes **0x0100_0000**: enable bit 24, i.e. **bit 8 `noc_remap` = 0** (boot ROM mapped at 0 again before the reset), not bit 0. The stock reboot routine and the stock default handler use the same helper first. So stock never re-connects SWD after boot | [V] | stock-V1.7.8 |
| F.020604-10 | POWERHOLD works as a GPIO output while force_jtag = 1 (the loader drives it with force_jtag still 1), so the JTAG function does not take that pad's output away; whether it takes the outputs of the other JTAG0 pads (notably TDO on GPIO2_5) is unknown | [M] [D] [U] → T.02.200-W | NOTES:loader |
| F.020604-11 | At image entry `noc_remap` = 0 | [M] | REC R0 · NOTES:loader |
| F.020604-12 | With remap 0: stores to 0x0-0x3FFF are ignored, 0x4000-0xFFFC fault | [M] | REC:T31 · REC:T32 |
| F.020604-13 | With remap = 1, core A's 0x0000_0000-0x0000_FFFF becomes PMU-SRAM and **0x0309_0000-0x0309_FFFF becomes "Reserved"** (fig. 2-1, remap = 1 column) | [V] | TRM-RKNanoD-1.0 p. 17 |
| F.020604-14 | Stock's PLL routine sets bits 12, 13, 6 when the new system clock is ≥ 180 MHz and bits 14, 15 when core B's clock is ≥ 300 MHz, clears them below, before the lock wait and the switch (at the 200 MHz boot step it sets the system bits and clears the core-B bits). Thresholds and the TRM's ~150 MHz: [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) | [V] | stock-V1.7.8 |
| F.020604-15 | The stock reboot routine, default handler and watchdog handler: INTER_CON0 = 0x0100_0000 (remap = 0) first (the reboot also VTOR = 0), then print / hang, a jump into the ROM (ROM[0x8C]), or SYSRESETREQ | [V] | stock-V1.7.8 |
| F.020604-16 | MUNIX sets SYSRAM0/1 (bits 12, 13) + PMU (6) before raising and clears them after lowering, with `RESP_SYS_HZ` = **150 MHz compared with `>=`** (btrom bit 5 never set: fine, no ROM calls at speed); core B's bits 14, 15 are set before the core-B clock rises and cleared after it falls (also at `>= 150 MHz`); `rk_reboot` writes INTER_CON0 mask 0xF140 → 0 before the reset: response bits off **and `noc_remap` = 0**; `force_jtag` is not re-set; `board_early_init` clears force_jtag but does not write `noc_remap` = 0 or the response bits at entry (**MUNIX, partly fixed**). Earlier snapshots had 180 MHz | [V] | munix@8e4d7b4:soc/rknanod/clk/clk.c:28,107,152,168 · munix@8e4d7b4:soc/rknanod/coreb/coreb.c:222,230 · munix@8e4d7b4:soc/rknanod/include/rknanod/pmu.h:52-83 · munix@8e4d7b4:boards/ap30/base/board.c |
| F.020604-17 | DMAC1 requests 8/9 belong to UART0 or UART2 by bit 1 (the TRM sentence saying "5 and 6" is wrong); the AP30 uses neither UART | [V] | TRM-RKNanoD-1.0 table 2-2 |
| F.020604-18 | There is no pads-side SWD connection labelled on the AP30 board for GPIO2_14/15; continuity unknown; a "TX" test pad on side B is most likely UART1A TX | [V] [U] | stock-V1.7.8 |



## 3. Derivation
**D1. What a probe on SWD gets, and what clearing force_jtag buys.** Somebody who opens the player and wires a debug probe to its debug pins can halt core A at a reset, before any code of ours runs
[V DDI 0403E C1.6.5; TRM ch7.1.1: debug access while the system reset is asserted], and then has full access to SRAM, the peripherals,
the boot ROM and the whole internal flash. It needs the case open and wires on the board. No software in FW1 can prevent this: the window is
opened by hardware at reset (F.020604-6) and the halt happens before FW1 is loaded (**hardware**: no software can fix it). Clearing force_jtag early only stops *attaching to a
running player* (live RAM extraction without a reset). The functional reason is stronger: GPIO2_15 is the panel reset, so it must be a plain
GPIO before the panel is driven (`munix@8e4d7b4:boards/ap30/panel/include/munix/panel.h`). ∎

**D2. The TAP walk hazard while force_jtag = 1 (from IEEE 1149.1 TAP rules [S]).** With TRST (POWERHOLD) high, the TAP is not
held in reset. Every rising edge on GPIO2_15 (each panel hardware reset releases it) is a TCK edge; TMS is whatever GPIO2_14 holds. With TMS
= 1, five TCK edges bring the TAP to Test-Logic-Reset and keep it there: harmless. With TMS = 0 and further edges the TAP can walk
Run-Test/Idle → Select-DR → Capture-DR → **Shift-DR**, where TDO is driven: **GPIO2_5 (PLAYON) becomes an output of the debug port**. A driven
high PLAYON reads as a key press and, on the reference circuit, holds the power on; driven low against a pressed key it fights the key. The
walk needs a specific TMS sequence across several panel resets, so it is unlikely; but stock drives GPIO2_14 low ~0.5 s after each track
start, so "TMS = 0 while TCK edges occur" happens in normal use. ∎ Consequence: R.020604-2. What would refute it: T.02.200-W showing that
force_jtag connects only the JTAG inputs (then TDO never reaches the pad).

**D3. Why remap must be 0 across every reset: a remap = 1 hijacks the next boot.** The GRF survives SYSRESETREQ (F.020601-12), so a remap = 1 carries into the next
boot: core A then takes its initial SP and PC from address 0 = PMU-SRAM offsets 0 / 4 instead of the ROM vector (F.020604-13), and whatever bytes lie there
(a crash record, attacker data) run first, before the loader and its recovery button. Also while running: crash records,
PMU-SRAM kernel data and DMA buffers at 0x0309_xxxx vanish from their address (bus faults or garbage) and the ROM leaves address 0 (ROM[0x8C]
calls go wrong). Only a power-on reset (the 8 s hold: PD_PMU loses power) clears it; a watchdog reset keeps it (the GRF survives it, measured: REC:T40, R.020604-4). Stock's guard — every fault,
watchdog and reboot path writes remap = 0 first (F.020604-15) — makes sense only if something could have set it (the SDK's resume from
PMU-SRAM after the chip's sleep mode is the likely reason) [D, U]. ∎ RAM side: [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md).

**D4. One checked writer (K1).** INTER_CON0 mixes fields of four owners (clock code, core-B power code, boot, nobody). The mask
makes their stores race-free ([A2.06.01 GRF: register map and write masks](01-registers.md) D1), but a wrong enable (e.g. 0xFFFF) or a stray store clears the response bits while the clock is
above ~150 MHz, which corrupts every SRAM read silently (no parity, [A2.03.06 No ECC, no parity: silent corruption and what detects it](../03-sram-and-boot-rom/06-no-ecc-no-parity.md)). A single function that takes (field, value), builds the
enable from a per-caller allowed mask, stores, reads back and compares turns that silent corruption into a detected error at the one place it
can originate in kernel code. Cost: 1 APB read per write (~80 ns). ∎

**D5. Boot value.** 0x0103_0000 = enables for bits 8, 1, 0 with values 0: remap 0, UART0/2 select 0, force_jtag 0; the response bits are
written for the *current* clock (0 at the 24/48 MHz entry) by the clock code's own call. Development builds keep bit 0 =
1 (enable 0x0102_0000), a builder-marked option.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020604-1 | INTER_CON0 holds bits with very different hazards (debug port, boot remap, SRAM response cycles, UART DMA select) in one masked register: a store with a wider enable than meant changes them silently | D4 | ≈ 10 cycles + 1 APB write + 1 read per call · code ≈ 30 B [D] | silent SRAM corruption from a stray enable | SETTLED (forced by F.020604-1..-17, D1-D5) | B5.00.03 register-ownership table (INTER_CON0 bits per door operation) |
| R.020604-2 | force_jtag resets to 1 and connects the JTAG/SWD pins (GPIO2_14 = TMS, GPIO2_15 = TCK) until cleared: a product image with it set keeps the debug port open and lets the TAP drive PLAYON-adjacent lines; start-up clears it (MUNIX does, at 8e4d7b4), so only the window from reset until then is (**hardware**: no software can fix it); GPIO2_15 is the panel reset | D1, D2 | 1 masked store in the first instructions [D] | SWD open while running; panel reset pin not a GPIO; PLAYON may be driven by the TAP (D2) | SETTLED (forced by F.020604-1..-17, D1-D5) | B3.01.02 entry hygiene; C11.01.01 SWD/JTAG |
| R.020604-3 | noc_remap = 1 maps PMU-SRAM at 0: it carries across a SYSRESETREQ with the GRF kept, the core then fetches its first SP/PC from PMU-SRAM instead of the ROM (a boot hijack across a soft reset), and PMU-SRAM vanishes from its usual address | D3 | 1 load + compare at entry; builder ban at zero run-time cost [D] | boot hijack across a soft reset (a wrong map carried into the next boot); PMU-SRAM vanishes | SETTLED (forced by F.020604-1..-17, D1-D5) | B3.01.02 entry hygiene (entry check); C13 builder ban |
| R.020604-4 | The GRF survives a watchdog reset (measured, REC:T40; C-21 answered for the GRF), as it survives the other resets: remap = 0 must be written before any reset, and read back, since a GRF store right after a clock switch can be lost ([A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) R.020406-8) | D3; [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-13 | 1 masked store + 1 read before any reset [D] | a remap = 1 from anywhere survives into the ROM | SETTLED (forced by A2.10.03 F.021003-13) | B5.01.15 door op 15; C10.04.02 pre-warning duties |
| R.020604-5 | Response bits 12, 13, 6, 5 follow core A's clock and 14, 15 core B's: they must be set before a rise past ~150 MHz and cleared only after the fall (A2.03.02) | F.020604-14 | 1 masked store per threshold crossing [D] | silent SRAM corruption | SETTLED (forced by F.020604-1..-17, D1-D5) | B5.01.01 door op 1 (both cores' bits) |
| R.020604-6 | dma_uart02_sel routes one DMA request to UART0 or UART2; a change while a UART DMA runs stalls it or serves the other UART (the AP30 uses neither) | F.020604-17 | 0 (boot value) [D] | a running UART DMA stalls or services the other UART | SETTLED (forced by F.020604-1..-17, D1-D5) | B3.02.05 bus masters and DMA |
| R.020604-7 | The previous image's INTER_CON0 may survive (F.020601-12): the start must write it for the current clock and read it back | D5 | 2 stores + 1 read at boot [D] | persistent-state hazards survive into the image | SETTLED (forced by F.020604-1..-17, D1-D5) | B3.02.01 first set-up: clocks; B4.00.02 |
| R.020604-8 | Muxing CAL-JTAG (GPIO2_12/13, iomux 10) takes the DAC's I2C bus and exposes core B's debug port (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | F.020604-5 | 0 [D] | DAC unreachable; core B's DAP exposed | SETTLED (forced by F.020604-1..-17, D1-D5) | B3.02.04; C11.01.01 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020604-1 | Remap = 1 found at entry | impossible through the ROM path: the core booted from PMU-SRAM. Treat as a foreign boot: clear, log, distrust PMU-SRAM contents for this boot | — |
| E.020604-2 | Clock between 150 and 180 MHz | stock's rule leaves SYSRAM without the extra cycle: MUNIX threshold 150 MHz ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)) | — |
| E.020604-3 | SWD probe attached while MUNIX runs (force_jtag cleared) | GPIO2_14/15 are GPIOs; GPIO2_15 driven as the panel reset fights the probe's TCK driver: probe-side series resistors normally limit the current [U] | — |
| E.020604-4 (D2) | force_jtag = 1 (development image or before the clear) and the panel reset toggles with GPIO2_14 low | TAP may reach Shift-DR and drive PLAYON; keep TMS high | T.02.200-W |
| E.020604-5 | Watchdog reset after a stray remap = 1 (pre-warning handler did not run: bus stall) | remap = 1 survives the watchdog reset (the GRF is kept, REC:T40): only the 8 s hold clears it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | T.02.010-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020604-1 | `noc_remap` = 1 as a fast resume path from the chip's sleep mode (core A restarts from PMU-SRAM after VD_LOGIC power-up instead of ROM + loader) | wake in ~ms instead of a ~2.7 s boot [D from stock's remap guards; U] | dangerous (D3); a dedicated design and device tests; **out of scope** until the sleep mode is wanted | low | sleep manager ([A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md)) | rejected by B6 boot choice for now (boot hijack hazard, D3); would need its own design and device test |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020604-1 | boot vector | remap = 1 across a soft reset (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | boot from PMU-SRAM (no entry marker of ours) | 8 s hold | R.020604-3/-4 |
| C.020604-2 | every SRAM read (code and data) | SRAM response bits cleared while the clock of that side is above the threshold: > ~150 MHz (system side) or core B > ~150 MHz (HIGHRAM), A2.03.02 (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | HardFault storm, LOCKUP, the lockup status (SOC_STATUS1), core-B heartbeat; often nothing (silent) | watchdog / lockup reset; core-B reset | R.020604-1, -5 |
| C.020604-3 | UART DMA data | the UART DMA select (bit 1) changed (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | DMA timeout | rewrite | R.020604-6 |

## 8. Protection and security
* `force_jtag` is the hardware's choice: JTAG on by default at every reset, no fuse (F.020604-6). The window lasts from reset until the image
  clears the bit (ROM + loader + first instructions). A K7 physical attacker (anyone with a probe and a reset) owns the device completely (**hardware**: no software can fix it)
  (D1, C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins); clearing early stops only live attach. Owner-facing wording (SEC-02, an open decision on that wording): anyone who can open the player and attach a
  probe can read and change everything on it.
* Boot code also clears DEMCR (MON_EN, VC_* bits), the DWT comparators and FP_CTRL/FP_COMPn before enabling its own tripwires (they survive a
  system reset); ~10 stores (home [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md)).
* A hostile store to INTER_CON0 can: hijack the next soft reset (remap) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**, corrupt all SRAM silently (response bits) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**, re-open SWD (force_jtag)
  for a physical attacker. Defence: kernel-only GRF, one checked writer, builder ban on bit 8 / bit 0 = 1, idle read-back (canary field,
  [A2.06.01 GRF: register map and write masks](01-registers.md) R.020601-6).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does `force_jtag` = 1 take the pads' outputs?: with force_jtag = 1, drive GPIO2_15 (LCD reset) low as GPIO and watch the panel | T.02.200-W | panel does not reset (pad held by JTAG TCK) | panel resets: force_jtag connects only the JTAG inputs | D2's reach; R.020604-2 development clause; whether SWD is open while the LCD reset pin is driven |
| Answered 2027-01-01: the watchdog reset keeps the GRF, this register included (REC:T40) | T.02.010-W ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)) | kept (measured) | — | E.020604-5; R.020604-4 necessity |



## 10. Cross-links
- Up: [A2.06.01 GRF: register map and write masks](01-registers.md) (register map, write mask), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) (debug units), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (response-cycle semantics and
  thresholds), [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md) (boot ROM and remap), [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md) (DMA requests 8/9).
- Down: [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md) (debug units at boot), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene E4), C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins (SWD/JTAG threat), C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching (debug units survive
  reset), C10.02.03 SRAM timing violation (missing response cycle) (SRAM timing violation), C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler (core-B clock).
- Sideways: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) (watchdog reset scope), [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md), R1.05.01 Fact-level corrections (TRM remap-bit error), [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](07-mux-hazards.md) (JTAG0
  pads' board roles).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, DS-RKNanoD-1.8, stock-V1.7.8, ARM-DDI0337G, munix@8e4d7b4, REC:T31, REC:T32, REC:T40.
