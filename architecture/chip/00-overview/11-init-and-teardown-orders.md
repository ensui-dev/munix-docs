# A2.00.11 Init and teardown orders the hardware forces

> A2.00.11 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** which orders between blocks does the hardware force when they are started, stopped and reset, and why? **Answer:**
the per-block orders live in each block's document; this document holds only the orders *between* blocks that the silicon
forces, because that is where the dangerous windows are: a bus master still running from the previous image, an amplifier enabled
before the stream is clean, a clock raised before the SRAM response cycle. Six groups of forced orders: **entry** after any reset
(E0-E6: keep POWERHOLD, silence, stop masters incl. core B, close debug, save evidence, quiesce storage), **bring-up** (I1-I14),
**teardown** of a subsystem, **soft power-off**, **planned reboot**, the **panic path**, and a table of pairwise orders that are easy
to get wrong. Who performs each step and when is not decided here: entry and bring-up are start-up work, and the start stage's
bring-up plan with its owner per step is B3.01.07 bring-up order; the power-off, kill and panic sequences are kernel decisions
(C4.05.02, C3.06.08, C10.00.02). Status: the orders **SETTLED** where traced to [V]/[M] facts, otherwise WORKING; C-2, C-8 flagged.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020011-1 | The entry state can be anything: power-on resets everything; SYSRESETREQ leaves the peripheral blocks as they were (one register in each of twelve blocks: every one that took its test value kept it) and core B and a DMAC1 channel run on over it, 417 ms until the next start [M REC:T39] (the CRU's own registers were not among the twelve; observations must name the AIRCR value, F.020011-10); the global soft reset (glb_srstn) resets "all logic except GRF and all GPIOs" [V]; the watchdog reset joins *after* the chip-reset counter (AND with chiprstn) and drives rstn_pre, so IP logic is reset [D fig. 3-5] while the CRU registers / PLL configuration after a bite are [U] (T.02.010-W reads APLL_CON0/1, MODE_CON, CLKSEL0 after a WDT reset); measured after the global soft reset and after the watchdog reset, the same both times: the peripheral blocks are cleared except the GRF's spare field and GPIO0's interrupt polarity, core B is held and the DMA off (the DMA and timer rows show what the boot ROM and the loader left, not the reset alone) [M REC:T39]; measured across the reset request, the global soft reset and the watchdog alike: the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 are kept (REC:T40); GPIO0/1 across the watchdog were not read (C-21 left open for them) | [V] [D] [U] [M] | TRM-RKNanoD-1.0 §3.4, fig. 3-5 p. 24, §3.8 · REC:M13a · REC:T40 · REC:T39 |
| F.020011-2 | The loader leaves NVIC lines disabled but pending bits kept | [V] | NOTES:loader |
| F.020011-3 | On battery the player dies if POWERHOLD (GPIO2_6) drops | [V] | NOTES:hardware |
| F.020011-4 | GPIO1_4 = amp enable (active high); GPIO2_1 high silences the headphone output while the DAC keeps answering; GPIO1_4 low = speaker nearly silent; GPIO2_1 high with GPIO1_4 high = speaker plays, headphones silent; on the Bluetooth path GPIO1_4 low is no mute (−52 to −60 dB passes) | [M] [S] | REC:M7b · REC:T37B · NOTES:hardware (T36, not recorded) |
| F.020011-5 | After SYSRESETREQ core B and a DMAC1 channel run on until the next image starts (417 ms later) [M REC:T39]; with them I2S, USB, SFC (armed by the loader) and the DMAC2 / HIFIACC transfers core B armed may still be writing into RAM the new image is about to use (HIGHRAM1 and DMAC2 descriptors included) before the new image initialises it: their registers are kept [M REC:T39], whether they run on was not watched [U]. MUNIX's own restart stops core B and the DMA first: core B held, the DMA channel off, 396 ms to the next start; the copy that was cut off most likely left one wrong word at its destination [M REC:T39] (**MUNIX, fixed in main (e578cf4; M-215)**) | [M] [D] [U] | REC:T39 · T.02.008-W, T.02.009-W |
| F.020011-6 | JTAG0 is forced onto its pads from reset (GRF_INTER_CON0 bit 0 = 1) until someone clears it; stock clears it in its board pin set-up | [V] | TRM-RKNanoD-1.0 ch4 · stock-V1.7.8 |
| F.020011-7 | Two storage faults: (a) no stop (CMD12) after a write command whose answer is lost; (b) CMD0 sent to a card that is still programming. Both were found in the write path (**MUNIX, fixed in main (at 8e4d7b4)**). The ROM and the loader send CMD0 before any image code runs, so a card left programming across a reset receives (b) on the next boot whatever the image does | [V] [D] | munix@8e4d7b4 (code) · NOTES:loader |
| F.020011-8 | A battery-backed RTC can hold SDA low across any SoC reset | [D] | — |
| F.020011-9 | SYSRESETREQ resets neither the peripheral blocks nor core B: of one register in each of twelve blocks (the GRF's spare field, GPIO0, I2C0, UART0, SPI0, PWM1, TIMER0, the mailbox, VOP, a DMAC1 channel, USB, I2S1) every one that took its test value kept it (I2S1's never took it), and core B and the DMA copy ran on [M REC:T39]. The CRU's own registers were not among them: that they are not reset either still rests on the M13a record, which gives it as the likely cause of a failed reboot preceded by stock-style restore code [D] (stock's own pre-reboot restore covers clocks, soft resets and pins but not the USB PHY: its reboot into loader USB mode leaves the PHY suspended (it wakes the PHY only on its MaskROM branch), the GRF outlives the reset and the loader does not wake it, so the stock command gives a black screen and no loader on USB, a stock defect [V stock V1.7.8] + [M, device V1.8.3, 3 of 3]); a canary test (a CRU bit set, AIRCR = 0x05FA0004, the bit read at entry) would measure it (no test id yet) | [M REC:T39] / [D from REC:M13a] (CRU) / [V stock V1.7.8] + [M] (stock PHY defect) | REC:T39 · REC:M13a · stock-V1.7.8 |
| F.020011-10 | The stock firmware's reboot routine and the loader write AIRCR = 0x05FA0007 (VECTRESET + VECTCLRACTIVE + SYSRESETREQ); ARMv7-M: VECTRESET outside Debug state is UNPREDICTABLE, and "a single write to the AIRCR that sets both SYSRESETREQ and VECTRESET to 1 can cause UNPREDICTABLE behavior"; the Cortex-M3 TRM adds that "asserting VECTRESET at the same time might cause SYSRESETREQ to be cleared in the same cycle … This might prevent the external system from seeing SYSRESETREQ", so an observation made with 0x05FA0007 may have been a core-local reset; the clean form is 0x05FA0004 (SYSRESETREQ alone, plus the wanted PRIGROUP), which works on this chip and is what munix@8e4d7b4 writes | [V] [M] | ARM-DDI0403E B1.5.16 note, B3.2.6 · ARM-DDI0337G p. 8-24/8-25 · stock-V1.7.8 · NOTES:specs · munix@8e4d7b4:arch/armv7m/include/armv7m.h |
| F.020011-11 | MUNIX's current audio teardown puts I2S CLR too early (**MUNIX, not fixed**) | [V] | munix@8e4d7b4 (code) |
| F.020011-12 | Stock writes VOP timing 0x1041 before the PLL switch (slower timing before a rise) | [V] | stock-V1.7.8 |
| F.020011-13 | Stock suspends DMAC1 channels 0-4 across a PLL change; I2S on the ACODEC PLL keeps running | [V] | stock-V1.7.8 |
| F.020011-14 | Stock's inactive PWM polarity: a disabled backlight channel = full brightness | [V] | stock-V1.7.8 |
| F.020011-15 | Stock's reboot clears the remap bit (GRF_INTER_CON0) and sets GPIO2 DDR = 0 (all GPIO2 inputs, POWERHOLD undriven) before the reset | [V] | stock-V1.7.8 |



## 3. Derivation
Each group of forced orders, every step with its reason [reasons traced to § 2 facts or the block's home document]. The tables
state what the hardware forces; the owner per step and the plan (which stage runs it, when) are B3.01.07 bring-up order for entry
and bring-up, C4.05.02 for power-off, C3.06.08 for kill, C10.00.02 / C10.03.05 for the panic path.

**§ 1 Entry, after any reset type (the first ~100 instructions; start-up work, B3.01.02)** — correct from any entry state (F.020011-1):
| Step | Action | Reason |
|---|---|---|
| E0 | `cpsid i`; NVIC ICER0/1 = all, ICPR0/1 = all | F.020011-2: pends kept; a previous image may have left anything |
| E1 | **Keep POWERHOLD**: GPIO2_6 DR = 1, DDR = 1 by masked/shadowed single-bit ops; never touch its iomux | F.020011-3 |
| E2 | **Silence audio**: GPIO1_4 = 0 (amp off, measured silencer), then GPIO2_1 = 1 (C-2 flag) | any stream left by the previous image, and the noise of the steps below, must not reach the jack (class H) |
| E3 | **Stop bus masters**: I2S1 XFER = 0 and DMAC1 channel 5 suspend → disable; all DMAC1 channels disabled (ChEnReg with write enables); **cal_core reset and HIFIACC reset asserted** (core B runs on over SYSRESETREQ, measured); DMAC2 reset asserted; SFC reset asserted (its reset is the only off switch; IMR resets unmasked); EBC reset asserted; USB core soft reset / PHY suspend — all before any RAM is initialised | F.020011-5 |
| E4 | GRF_INTER_CON0 bit 0 force_jtag = 0; check remap bit 8 = 0 | F.020011-6; remap rule [A2.00.02 Address map, core A](02-address-map-core-a.md) R.020002-1 |
| E5 | Read and save before anything overwrites them: PMU_SYS_REG0-3, PMU_INT_ST, PMU_PWRDN_ST, the PMU-SRAM crash/time record, TIMER1 value (if it survived) | reset cause is inferred ([A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) rule 4) |
| E6 | Storage quiesce: if the EMMC/SDMMC host reports busy or a data state, wait busy ≤ 3 s, then CMD12 + CMD13; **never CMD0 to a programming card**. E6 cannot protect a card left programming by a reset: the ROM and the loader have already sent CMD0 (F.020011-7), so the wait must happen before the reset (§ 5, § 6) | F.020011-7 |

**§ 2 Bring-up: the forced orders** (start-up work; the plan and the owner per step: B3.01.07 bring-up order):
| Step | Action | Reason |
|---|---|---|
| I1 | CRU to slow mode; dividers; full gate/reset tables in the order "needed clocks on → needed resets released → unused resets asserted → unused clocks off" | a block needs its clock during reset changes; unused masters off |
| I2 | SRAM response cycles for the target clocks, **then** PLL and dividers up (lock polled with a timeout ≥ the lock bound 1500 · REFDIV / 24 MHz: 62.5 µs at REFDIV 1, 375 µs at REFDIV 6 [D, see § 4 R.020011-5]); none needed at T-144 (≤ 150 MHz, single-cycle) | class G silent corruption otherwise ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)) |
| I3 | Watchdog: gate on, release, TORR, CR, kick, **CCVR decreasing check** | earliest protection against later hangs ([A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md)) |
| I4 | Time base: TIMER1 free-running 64-bit on the 24M select | survives core-clock changes; every later timeout uses it ([A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md)) |
| I5 | Pin table (GRF iomux/pull, GPIO DR → DDR → IOMUX order per pin); pins of absent/unpowered external chips driven low | no back-powering, no contention ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md)) |
| I6 | Exceptions: VTOR, PRIGROUP, CCR, SHCSR, DWT null-store watch; then interrupt priorities; then enables per owner core | [A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md), [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) |
| I7 | Storage: EMMC host (internal SD NAND) init; SDMMC on card-detect | boot needs resources ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md), [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md)) |
| I8 | I2C bus recovery (check SDA high; 9 clocks + STOP) before the first transaction on I2C0 and I2C1 | F.020011-8 ([A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md)) |
| I9 | Display: VOP timing for the current bus clock, panel reset pulse (GPIO2_15), panel init, first frame, **then** backlight PWM | no garbage flash; backlight last ([A2.21.02 VOP timing register](../21-vop/02-timing-registers.md), [A2.12.02 PWM0 channel 0: the backlight channel](../12-pwm/02-backlight-channel.md)) |
| I10 | Input: SARADC (reference settle ~10 ms), wheel GPIOs, key scan | [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md) |
| I11 | Audio (on first use): CS43198 power (GPIO2_2) → I2C init with volume at minimum → ACODEC PLL → I2S1 clocks → CLR (bounded) → format → DMA armed with a zeroed ring → TDE → XFER → un-mute → amp on, with a settle between the last two | pops, hearing ([A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md), [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md), [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md)) |
| I12 | Core B (on first use; the start sequence is a kernel decision performed by door op 4): PD_HIGH on → clocks incl. hclk_cal_core → infra resets released → mailbox reset/clear → image copy → release cal_core → READY handshake | [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md), [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md), C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) |
| I13 | USB (on VBUS): PHY resume, core init, soft-connect; hand-over to the ALC5686 only after soft-disconnect ≥ 10 ms | [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md) |
| I14 | Bluetooth (on request): pads GPIO-low until GPIO2_7 powers the module; UART1 on the 24M select; wait for UART1's transmitter to drain (the loader's UART tail may still be sending at image entry) | [A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md) |

**§ 3 Teardown of a subsystem** (always, reverse of bring-up): stop the source of work → stop its DMA (suspend, FIFO empty, disable)
→ put the block's own enable bits off → assert its reset → gate its clocks → drive its pins to the safe state → power off its external
chip. Audio: mute → amp off → TDE = 0 → DMA abort → XFER = 0 → CLR → DAC power-down sequence → PLL power-down (F.020011-11: MUNIX's
current order puts CLR too early; **MUNIX, not fixed**).

**§ 4 Soft power-off** (Power held, or low battery; the sequence is a kernel decision, one home C4.05.02, the core-B part C3.06.09):
the hardware records no reason for the next boot, so a fault, watchdog bite or VBUS/Power-held boot during power-off can only be
classified if the first step leaves evidence (an intent POWER_OFF in the PMU-SRAM record); the steps after the panel's SLPIN and
after the storage quiesce cannot be undone in place (Power pressed after them means finishing and booting again; the per-step rows
are C4.05.02's). Forced orders: (1) UI final frame, backlight off (PWM0 to its *off level*, F.020011-14);
(2) audio teardown (§ 3), amp off before DAC power; (3) storage: flush, last write completed (CMD13 TRAN), hosts stopped, hclk gated
(fail-stop); (4) Bluetooth off (GPIO2_7 low, pads low), USB soft-disconnect; (5) core B parked, then its DMA stopped (DMAC2, then any DMAC1 channel core B could have armed), then core B reset, then PD_HIGH off (C-34 working order; the model-checked order holds, the reverse races); (6) time record to
PMU-SRAM and RTC (if the wall clock was adjusted); (7) panel sleep (0x28, 0x10), panel reset low; (8) POWERHOLD low (GPIO2_6 DR = 0).
If VBUS or the Power key still holds the supply, continue to a charge screen / wait loop rather than spinning with peripherals
half-on.

**§ 5 Planned reboot (SYSRESETREQ) and loader-mode request** (performed by door op 15, B5.01.15): (1) steps 1-5 of § 4
(F.020011-9: SYSRESETREQ resets neither the peripheral blocks nor core B, measured; the CRU is taken to be left as well), storage quiesced with a bounded DAT0 wait (the next boot's
ROM/loader CMD0 makes a later wait useless, F.020011-7); (2) USB clocks/resets back to reset values and the GRF PHY controls to
their **power-on** values (not the TRM's: `UOC_CON2` = 0x0008 keeps the ID pull-up on, without which the loader's USB is dead;
[A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md)), Bluetooth module off; (3) CRU to reset values: slow mode, dividers, all gates on, all
resets released except cal_core; (4) after a DSB and a short wait (GRF stores right after the switch to the crystal were measured
lost, [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) F.020406-12; stores are lost at 0 µs after an APB divider change, none from 1 µs on, F.020406-13, -14) GRF_INTER_CON0: response bits off, remap 0 (stock writes 0x0100_0000), and every GRF
field restored read back; (5) SysTick off, NVIC all disabled and un-pended, VTOR = 0; for a loader-mode request, and for any reboot into an image that starts its
watchdog late, the watchdog stopped by a pulse on its own soft reset (a running watchdog keeps counting over the reset request and cut the
loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14);
(6) the reset record's "teardown complete" mark and the SYS_REG3 marker (closed set) last — the hardware cannot tell a reset that
interrupted the teardown from a completed planned one, so only a mark written after the last teardown step lets the next boot
tell them apart (the precedence between that mark, a watchdog entry and a fault frame is B6.00.02's) — `DSB`, **AIRCR =
0x05FA0004** (F.020011-10; not stock's 0x05FA0007). POWERHOLD stays driven high through the reset (do not copy stock's GPIO2 DDR =
0, F.020011-15; tests RS1 / G-2b decide whether it matters on battery).

> ⚠ **Can make the player unusable until reset:** the marker decides what the next reset starts (loader USB mode, FW2 again, or MaskROM USB). Holding Power for about 8 s clears it and starts FW1; with D-pad Right held it lands in loader USB mode.

**§ 6 Panic path** (fault handler, watchdog pre-warning; a kernel fault reaction, home C10.00.02 silence first and C10.03.05):
minimal, no allocation, no unbounded waits: (1) silence by direct masked/shadowed stores (GPIO1_4 = 0, GPIO2_1 = 1); (2) stop the
sound masters: I2S1 XFER = 0, DMAC1 ChEnReg = 0; (3) crash record (breadcrumb) to PMU-SRAM (magic, CRC, PC, LR, CFSR, BFAR, step
marks); (4) never touch PD_HIGH addresses unless the "PD_HIGH on" flag is set; (5) fence, then a **bounded DAT0 wait (≤ 3 s,
counted)**: a write left in flight is *not* protected by the next boot's E6, because the ROM and the loader send CMD0 first
(F.020011-7); (6) core B is not stopped by SYSRESETREQ: assert cal_core reset + HIFIACC reset (DMAC2 with it) before the reset, or
E3 of the next entry must do it before any RAM init (F.020011-5); (7) reboot via § 5 if the handler is healthy, else spin and let
the watchdog reset. (The pre-warning handler follows the same order: silence, stop the sound masters, breadcrumb, fence, bounded DAT0
wait; C-62.)

**§ 7 Pairwise orders that are easy to get wrong** (each seen or derived):
| Pair | Required order | Why |
|---|---|---|
| SRAM response cycle vs clock rise | response first | class G ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)) |
| VOP timing vs clock change | slower timing before a rise, faster after a fall (F.020011-12) | panel bus timing violated otherwise ([A2.21.02 VOP timing register](../21-vop/02-timing-registers.md)) |
| DMAC suspend vs clock change | suspend PLL-clocked consumers' channels (F.020011-13) | [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) |
| WDT TORR vs APB change | raise the period **before** a clock rise, lower it **after** a fall (C-61) | period scales with pclk ([A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md)) |
| I2C transaction vs frequency change | no change during a transfer | SCL from pclk ([A2.15.02 I2C timing: SCL generation and specification compliance](../15-i2c/02-timing-compliance.md)) |
| Mailbox access vs PD_HIGH | flag check first; ISRs masked before the cut | silent zeros / lost commands with PD_HIGH off (REC:T35), a possible stall in the powered, clock-gated case (open) [U] ([A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md)) |
| DMA channel enable vs its descriptor | descriptor + `DSB`, then CH_EN | the DMAC reads the LLI after enable ([A2.08.03 Linked lists, auto-reload and block size](../08-dmac/03-lli-and-reload.md)) |
| Card command vs previous write | CMD13 busy check before any command but CMD12/13 | [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](../18-mshc/02-command-path.md) |
| Amp enable vs DAC/I2S start | amp last on, first off | pops ([A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md)) |
| Backlight vs first frame | frame first | garbage flash ([A2.21.01 VOP in MCU mode: the i8080 display controller](../21-vop/01-mcu-mode.md)) |
| Bluetooth power vs UART pads | pads low until power, UART after power | back-powering ([A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md)) |

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020011-1 | Any reset may leave POWERHOLD undriven-by-default, a stream playing, masters (DMAC1, DMAC2, HIFIACC, core B, SFC, EBC, USB) writing RAM, force_jtag set (SWD open) and reset evidence in volatile places: the first instructions after any reset are safe only in the order E0-E6 (pends cleared, POWERHOLD kept, silence, masters stopped before any RAM init, force_jtag cleared, evidence saved, storage quiesced without CMD0) | § 3 § 1 | RAM 0 · code ≈ 150-300 B (E0-E6) · cycles ≈ 100 instructions + bounded waits (storage ≤ 3 s only when busy) once per boot · battery 0 [D] | power loss, noise, DMA into fresh RAM, JTAG on the panel-reset pin and open SWD, lost evidence, card damage | SETTLED (forced by F.020011-1..-7); entry design WORKING in B3.01.02 | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md); [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) |
| R.020011-2 | Bring-up steps depend on each other in hardware (a block needs its clock during reset changes; response cycle before a clock rise; the time base before any timeout; frame before backlight; DAC and stream clean before the amp): the start is safe only in an order that respects I1-I14's dependencies (steps without a dependency may run in parallel) | § 3 § 2 | RAM 0 · code 0 beyond the steps themselves · cycles 0 extra (an order, not an operation) · battery 0 [D] | silent corruption; visible garbage | SETTLED (forced by the reasons of I1-I14); the plan WORKING in B3.01.07 | [B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step](../../startup/03-start-stage/07-bring-up-order.md) |
| R.020011-3 | A block stopped out of order either keeps writing (DMA into released memory) or feeds a master silent zeros / loses its stores (PD_HIGH off, REC:T35; APB slave with pclk gated, REC:T22) or, on the core-B side powered with its clock gated, may stall (REC:M3; possible, open [U]): a subsystem stops safely only in the order source → DMA → enables → reset → gate → pins → external power | § 3 § 3 | RAM 0 · code 0 extra · cycles: one bounded DMA-stop wait per subsystem · battery 0 [D] | DMA into released memory; stalls | SETTLED (forced by § 3 § 3 reasons) | C1.01.01 The driver contract: template and the rules every driver inherits; C4.05.02 The power-off sequence |
| R.020011-4 | SYSRESETREQ leaves the peripheral blocks and the running masters as they are (measured: core B and a DMAC1 channel run on, F.020011-9), the GRF and the USB PHY controls too, and is taken to leave the CRU as well, and AIRCR with VECTRESET set is UNPREDICTABLE (and may swallow SYSRESETREQ): the loader finds a known chip only if the CRU is restored to its reset values and the GRF/USB PHY controls to their power-on values (written after a DSB and a wait once the clock has switched, and read back), the masters (core B included) stopped, storage quiesced, the watchdog stopped by its own soft reset when the loader is the target (it keeps running over the reset request: [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14), the completion mark and SYS_REG3 written last, and the reset requested with AIRCR = 0x05FA0004 ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | § 3 § 5; F.020011-5, -9, -10 | RAM 0 · code ≈ 150-250 B · cycles ≈ 0.3 ms (incl. ≈ 0.2 ms PHY clock settle at 24 MHz) + bounded storage wait, once per reboot · battery 0 [D] | loader finds a half-configured chip; UNPREDICTABLE reset | SETTLED (forced by F.020011-9, -10); the teardown WORKING | [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../../startup/07-door-operations/15-reset-prepare.md); [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md) |
| R.020011-5 | None of these hardware handshakes signals failure by itself (PLL lock, PD_HIGH switch, MSHC start bit / busy, I2S CLR, DMAC suspend): each wait is safe only with a bound. The PLL bound is 1500 · REFDIV / 24 MHz with REFDIV stated (62.5 µs at REFDIV 1, 375 µs at REFDIV 6; DS1.8 gives 1,000 cycles typical, 1,500 max, and does not say whether they are counted before or after REFDIV; a measured 82 µs at Fref 4 MHz favours counting Fref cycles [D]); the ≈ 138 µs of TRM §3.8 is the chip-reset wait, not the lock time | § 3; F.020011-1 | RAM 0 · code ≈ 8-12 B per wait (deadline compare) · cycles: one TIMER read (≈ 2 pclk) per poll iteration · battery 0 [D] | a hang in init | SETTLED (forced by the handshakes' lack of a failure signal) | [B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step](../../startup/03-start-stage/07-bring-up-order.md); C12.03.04 Kernel paths: interrupt entry, the longest critical section, context switch, time reads |
| R.020011-6 | In a fault handler an access to a gated or unpowered target either returns zeros / an old value silently (REC:T35, REC:T22) or, in the powered, clock-gated PD_HIGH case, may stall (REC:M3 run 2; possible, open [U]), and the card may be programming: the panic path is safe only if it allocates nothing, touches PD_HIGH only with the flag set, and bounds its one storage wait (DAT0 ≤ 3 s, counted) after the crash record | § 3 § 6 | RAM 0 (static record) · code ≈ 60-120 B · cycles: silence + record ≈ a few µs, then ≤ 3 s DAT0 wait only if the card is busy · battery 0 [D] | a second fault inside the handler / lockup; card damage on the next boot | SETTLED (forced by § 3 § 6 reasons; C-62 order) | C10.00.02 Silence first; C10.03.05 HardFault, escalation and lockup; C10.04.02 Watchdog pre-warning duties and re-arming |
| R.A20011-1 | A block without power or clock does not fault: reads return 0 (PD_HIGH off, REC:T35) or the old value (APB block with its pclk gated, REC:T22) and stores are lost silently; the third case, the core-B side powered with its clock gated, may stall instead (REC:M3; possible, open until T.02.284-W / T.A2.111-W / T.B3.020-D). So no set-up step can be taken as done from the absence of a fault: each is proven only by reading back a known non-zero or changed value (a register just written, a status bit, a RAM pattern) | F.020011-1; REC:T35 2027-01-01; REC:T22 2027-01-01 | RAM 0 · code ≈ 6-10 B per checked step (load + compare + branch) · cycles ≈ 2 pclk + 2 per check, once per set-up · battery 0 [D] | a block silently not running (zeros into the DAC, a dead card host, an unarmed watchdog) taken as ready | SETTLED (forced by REC:T35, REC:T22; one run each) | [B3.01.04 Start-stage self-check and the manifest build id](../../startup/03-start-stage/04-self-check.md); [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../../startup/05-handover-record/02-checks-and-read-back.md); [B5.00.01 The set-up door: one checked interface for every hardware set-up, first and again](../../startup/06-setup-door/01-door-overview.md) (every door operation returns a read-back) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020011-1 | Entry after SYSRESETREQ with DMAC1 still writing | E3 before any RAM init | T.02.009-W |
| E.020011-2 | Entry with the SFC armed and line 0 high | E0 + E3 (line disabled, SFC reset) | legacy id SF1, no test number yet (home [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md)) |
| E.020011-3 | Entry with a card mid-programming (reset during a write) | E6: wait busy ≤ 3 s, CMD12 + CMD13, no CMD0 — but the ROM/loader CMD0 came first (F.020011-7), so the real protection is the wait before the reset | — |
| E.020011-4 | Entry with the RTC holding SDA low | I8 bus recovery | legacy id T-I2C3, no test number yet (home [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md)) |
| E.020011-5 | Power-off while VBUS holds the supply | charge screen / wait loop after POWERHOLD low; the intent POWER_OFF in the record classifies the boot that follows | — |
| E.020011-6 | Warm reset leaves remap, USB forces, GPIO2_6 mux changed | re-asserted at entry / bring-up (the GPIO2_6 mux only read, never written) | — |
| E.020011-8 | HardFault while the SD NAND programs | panic path § 6 (5): bounded DAT0 wait after the crash record, then reset; never leave it to the next boot | — |
| E.020011-9 | Fault reset while core B runs | cal_core + HIFIACC reset before the reset request or in E3 before RAM init | T.02.008-W |
| E.020011-7 | Reboot leaves the Bluetooth module powered | § 5 step 2 turns it off | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020011-1 | Bring-up steps with no dependency (I7 storage, I9 display, I10 input) started in parallel on their interrupts | cycles: shorter power-on-to-music (the panel and storage waits overlap) | RAM 0 · code: an ordering proof per step [U] · cycles 0 · battery 0 | medium | [B3.01.05 Parallel start: panel and storage together](../../startup/03-start-stage/05-parallel-start.md) | pending in [B3.01.05 Parallel start: panel and storage together](../../startup/03-start-stage/05-parallel-start.md) |
| O.020011-2 | Audio and core B brought up on first use, not at boot (I11, I12) | cycles: boot time; battery: PD_HIGH and the DAC off when not playing | RAM 0 · code 0 · cycles: first-play latency (core B components: ≈ 5 µs power-up + dispatcher load + 36-84 µs to READY, reconciled per clock in C3.06.12) · battery 0 | high | — | pending in C3.06.12 Starting a core: the kernel's half (control block, READY protocol, the start code on core B) and C4.02.08 PD_HIGH policy |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020011-1 | fresh RAM of the new image | a DMA channel left running by the previous image | pattern audit at entry (partial) | reboot | E3 |
| C.020011-2 | card contents | CMD0 to a programming card / lost write response without CMD12 | next mount finds damage | FS recovery | E6 |
| C.020011-3 | SRAM | clock raised before the response cycle | none | none | I2 |

## 8. Protection and security
E4 closes the SWD/JTAG window left open by `force_jtag` at every reset (a probe on the debug pads: a physical attacker, K6-class, C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins; **hardware** (no software can fix it)); E5 treats every
surviving record as input written by an unknown party (validate magic, CRC, bounds; never execute from it; today's reset record has no sum and one copy: **MUNIX, not fixed**). The reboot
path writes SYS_REG3 only from a closed enum (class R). Residual: the window between reset and E4 (~tens of instructions) in which
SWD is open ([B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md)).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Answered 2027-01-02 (REC:T39): does a DMAC1 channel keep running across SYSRESETREQ? Yes: its copy ran on until the next start, 417 ms later, and core B's too (F.020011-5) | T.02.009-W | ChEnReg bit still set, pattern still changing (the result) | channel off | whether E3 is needed for DMA: it is (kept either way) |
| Does stock-style "GPIO2 DDR = 0 then SYSRESETREQ" survive on battery? | T.02.208-W (home [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md)) | — | — | whether POWERHOLD must stay driven through a reboot |
| Loader UART tail at image entry | legacy id T-UA5, no test number yet (home [A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md)) | | | I14 wait |



## 10. Cross-links
- Up: [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) (what survives), [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md) (what is dangerous), [A2.00.09 Reach table: which master and core can reach each block](09-reach-table.md) (reach); the owner per step of the start stage's bring-up is [B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step](../../startup/03-start-stage/07-bring-up-order.md).
- Down: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene), C4.05.02 The power-off sequence (power-off sequence), C10.00.02 Silence first (silence first), [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md) (debug units at boot).
- Sideways: [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) (frequency change), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH), R1.01.02 C-2 GPIO2_1 as the mute line, and GPIO1_4 on the Bluetooth path (C-2), R1.01.08 C-8 The Power-hold write fence: 4 s, 4.8 s bound or 5 s (C-8).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:M13a, TRM-RKNanoD-1.0, REC:M7b, REC:T36, stock-V1.7.8, munix@8e4d7b4, ARM-DDI0403E, REC:T37B, ARM-DDI0337G, REC:T35, REC:T22, REC:M3, REC:T40, REC:T39, NOTES:hardware, NOTES:specs.
