# A2.00.15 Open questions of the SoC: pointer list with test ids

> A2.00.15 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which questions about the RKNanoD are still open, which test settles each, and which ones change a design rule rather
than a detail? **Answer:** this document is a **pointer list**, not a home: each question's statement, expected and refuting results
live in the § 9 table of its home document; the test entries themselves are written in R2.02.02 Tests of A2: the SoC from these pointers. Part A
lists the 127 test ids of this directory's range (A2.00-A2.11, A2.28: T.02.001-339; kinds B: 1, C: 1, D: 17, H: 3, W: 105; counted from the table). Part B
lists the open questions of blocks A2.12-A2.27 by legacy id, with their home document; their T numbers are still to be assigned
(suggested range T.02.400-799). Part C ranks the tests whose answer changes a kernel design or safety rule. Two device runs of
2027-01-01 answer parts of them: REC:T35 (HIGHRAM and mailbox access with PD_HIGH off: reads 0, stores lost, no fault) answers
T.02.186-W in one run; REC:T22 (APB store with pclk gated: lost, old value read, no stall) answers the "gated block: stall or not?"
rows for one block (I2C0). REC:T40 (2027-01-01) answers the GRF, GPIO2 and SYS_REG0-2 parts of T.02.010-W and T.02.153-W (all kept);
their CRU, GPIO0/1 and SYS_REG3 parts stay open. Tests of kind W run on the device (trial image; several need the cable and the 8 s
Power cut at hand).
Status: **WORKING** (register of open items).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020015-1 | The research notes list ~190 open questions for the SoC blocks, each with one action, the expected and the refuting result | [V] | NOTES:research (SoC peripheral study) |
| F.020015-2 | One physical test raised in several places carries one T id with all its aliases (one test, one id); merges done while writing this directory: SM1/CP2/GP-2 → T.02.056-W; SM2/PM6/GP-6 → T.02.185-W; F1/PM1/WD3/G-1/CR4/T-TM5 → T.02.010-W (T.02.153-W keeps the 0xFDB9 row); CR6/CP4/T-TM4/P7 → T.02.057-W; CR2/SR1/B2 → T.02.130-W; A1 (incl. T-PW2) → T.02.113-W; G-7/D-5 → T.02.205-W; RS3/D-7/I2S Q9 → T.02.009-W | [D] | — |
| F.020015-3 | Other directories have numbered some of the same physical tests (e.g. T.01.210-D, T.11.022-W, T.13.092-W, T.01.107-B); the A2 documents list them as aliases, to be merged in R2 | [D] | — |

**Part A — test ids of A2.00-A2.11 and A2.28** (question abbreviated; full row in the home document's § 9):

| Test | Question | Home | Also raised in |
|---|---|---|---|
| T.02.003-D | HU1: do APB slots alias above their registers? Read WDT_TORR at 0x4012_0004, 0x4012_1004, 0x4012_8004 (WDT harmless to read) | [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) | — |
| T.02.004-D | HU2: undecoded APB address (0x4000_0000, 0x4019_0000) read with a fault handler armed | [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) | — |
| T.02.005-D | Does core B fault on holes (0x0002_0000, 0x0200_0000)? | [A2.00.03 Address map, core B](03-address-map-core-b.md) | [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) |
| T.02.006-D | HU4: unmapped AHB 0x600C_0000 read with a fault handler | [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) | — |
| T.02.007-W | RS1: on battery, no USB, arm WDT reset mode 1 s, hang | [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) | [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md), [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) |
| T.02.008-W | Core B increments a HIGHRAM1 counter; core A SYSRESETREQs into an image that reads it twice at entry before touching the CRU | [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) | [A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md) |
| T.02.009-W | Does a DMAC1 channel keep running across SYSRESETREQ? | [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md) | [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md), [A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md) |
| T.02.010-W | F1, narrowed by REC:T40 (GRF, GPIO2, SYS_REG0-2 kept): marks in one spare CRU divider, a GPIO0/1 output, SYS_REG3; fire the watch… | [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) | [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md), [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md), [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) |
| T.02.011-D | What are the three words the boot ROM leaves at 0x0305_0000? | [A2.00.02 Address map, core A](02-address-map-core-a.md) | — |
| T.02.012-D | Do 0x00FF_FFFC and 0x02FF_FFFC fault? | [A2.00.03 Address map, core B](03-address-map-core-b.md) | [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md), [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) |
| T.02.050-W | Identity and reset state at entry (ID regs, CCR, AIRCR, AFSR, ACTLR, DHCSR) on both cores | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) | — |
| T.02.051-W | MPU last proof: write 5 to MPU_CTRL, RNR, RASR, read back, write 0, both cores | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) | — |
| T.02.052-W | ROM table, SCS PIDs and ITM/TPIU/ETM registers on core B (core A answered by T34) | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) | [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md), [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) |
| T.02.053-W | Core B's DWT: DEMCR.TRCENA = 1; read DWT_CTRL on core B; write 0xF to MASK0, read back; arm a null-window watch | [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) | [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) |
| T.02.054-W | FPB size, both cores | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) | [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md), [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](../01-cortex-m3-cores/11-errata-r2p0.md), [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md), [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) |
| T.02.055-W | Connected lines on core A (ISER write-ones/read-back), priority bits on core B | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) | [A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md), [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) |
| T.02.056-W | Which lines reach core B's NVIC? Core B enables lines 0-40 one at a time with interrupts masked, core A raises the matching block harmlessly (TIMER, PWM, GPIO by DDR l… | [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) | [A2.00.03 Address map, core B](03-address-map-core-b.md), [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md), [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md), [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md), [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](../08-dmac/02-dmac2.md), [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md), [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md), [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) |
| T.02.057-W | SysTick reference and calibration: read SYST_CALIB on both cores; count 24 MHz TIMER ticks for 1,000 SysTick ticks with CLKSOURCE 0; repeat with other CRU_CLKSEL0 bits… | [A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md) | [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md), [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) |
| T.02.058-W | Which ACTLR bits exist and what each costs: write 7, read back; time a loop of `IT` blocks (DISFOLD), APB stores (DISDEFWBUF), a long `LDM` under interrupts (DISMCYCIN… | [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) | — |
| T.02.059-W | VTOR width: interrupts off, write all ones, read, restore (three instructions) | [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) | — |
| T.02.060-W | Data-value match, cycle counter, PC sampling: set DATAVMATCH in FUNCTION1, read; set CYCCNTENA, read CYCCNT twice; read PCSR | [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) | — |
| T.02.061-W | Breakpoints and stepping without a debugger: monitor on, FP_COMP0 on a test function, a `BKPT`, MON_STEP over five instructions | [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) | — |
| T.02.062-W | What does SYSRESETREQ reset? Fill DWT_COMP0, FP_COMP2 and a word each in PMU-SRAM, SYSRAM1, HIGHRAM; leave a DFSR flag set; reset; read at entry | [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) | — |
| T.02.063-W | Does GRF_SOC_STATUS1 bit 2 show core B's lockup (core B runs `UDF` inside its HardFault handler; core A reads 0x500100E4, then resets core B); same for bit 0 with `WFI… | [A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md) | [A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](../01-cortex-m3-cores/08-sleep-hardware.md), [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) |
| T.02.064-W | Vector table in SYSRAM1 vs SYSRAM0 (T10 C2 and D rows with VTOR in each, stacks in SYSRAM0) | [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) | [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../02-bus-matrix-and-bridges/01-topology.md) |
| T.02.065-W | Are cycle counts at 144 and 150 MHz without the response cycle the same as at 48 MHz? T10 pages 1 + 5 with response bits 12/13/6 clear | [A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md) | [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../01-cortex-m3-cores/03-measured-cycle-table.md), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) |
| T.02.066-W | Is zero-wait at 144/150 MHz error-free at the worst corner? 30-min SRAM pattern test (walking ones/zeros, address-in-address, checkerboard over all free SYSRAM0/1 and … | [A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md) | [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md), [A2.03.06 No ECC, no parity: silent corruption and what detects it](../03-sram-and-boot-rom/06-no-ecc-no-parity.md) |
| T.02.067-W | Does a 16-bit ALU instruction cost 1 cycle at 200 MHz + resp (8 × `ADDS r0,#1` per pass)? | [A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md) | — |
| T.02.068-W | Does `LDMIA r0,{r1-r8}` cost ~10 cycles at 200 MHz against ~18 for 8 single `LDR` (burst pays the response cycle once)? | [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../01-cortex-m3-cores/03-measured-cycle-table.md) | [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md) |
| T.02.069-W | Entry/exit split at 200 MHz: SysTick free-running as a cycle counter, CVR read just before pending a line and as the handler's first instruction, best of 1,000; also S… | [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) | — |
| T.02.070-W | Does clear-then-return re-enter on a level line, and do `DSB` / read-back stop it? TIMER ch1 at 10 kHz, handler counts entries and real events; variants plain / + DSB … | [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) | [A2.01.11 Cortex-M3 r2p0 errata and their triggers on this chip](../01-cortex-m3-cores/11-errata-r2p0.md) |
| T.02.071-W | Does an MSP overflow into the hole below 0x03000000 reach a naked fault handler that switches SP, without lockup? (MSP 64 bytes above 0x03000000, recursive function, h… | [A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md) | — |
| T.02.072-W | Does `DSB` first in PendSV attribute an imprecise fault to the outgoing thread? Thread 1 stores to 0x02000000 then yields; record which `current` the BusFault handler … | [A2.01.07 Faults, escalation, imprecise bus faults and lockup](../01-cortex-m3-cores/07-faults-and-lockup.md) | — |
| T.02.073-W | Cost of a load/store to the PPB: 8 `LDR` from SYST_CVR, 8 `STR` to DWT_COMP0 | [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../01-cortex-m3-cores/03-measured-cycle-table.md) | [A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md) |
| T.02.074-W | Store → DebugMonitor latency against an `SVC` right after the store (vector-table hijack race) | [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../01-cortex-m3-cores/10-debug-units.md) | — |
| T.02.075-B | Does `WFI` gate HCLK here (saves power), and is the latency from `WFI` the same as from a running loop? (a) current with core A in a `WFI` loop vs a `B .` loop, USB me… | [A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](../01-cortex-m3-cores/08-sleep-hardware.md) | — |
| T.02.076-W | Does an outstanding buffered APB store delay stacking, and is a `DSB` drain abandoned by an interrupt? Store to UART1 SCR then a pended line (or a DSB), latency by the… | [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) | — |
| T.02.077-H | The real kernel's mix: 16-bit share, loads, branches (static count over the linked image; dynamic SysTick-timed samples) | [A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md) | — |
| T.02.078-W | NMI source | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) | [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](06-interrupt-lines.md), [A2.01.06 NVIC, priorities, masks and the system control registers](../01-cortex-m3-cores/06-nvic-and-priority.md) |
| T.02.079-W | Early termination: which operand, what "ABS < 64K" means, cycles per width (T22 8.6 rows B1-B10) | [A2.01.04 Multiply, divide and the arithmetic the core has](../01-cortex-m3-cores/04-multiply-divide.md) | — |
| T.02.080-W | Is the fetch hidden behind multi-cycle multiplies at 200 MHz + resp? T22 B6-B10 at 200 MHz and M12a's C4 row (EQ share 100 vs 200 MHz) | [A2.01.04 Multiply, divide and the arithmetic the core has](../01-cortex-m3-cores/04-multiply-divide.md) | — |
| T.02.081-W | `UDIV` cost by quotient length (T22 D0-D32) and load-with-writeback pairing (T22 B13-B15) | [A2.01.04 Multiply, divide and the arithmetic the core has](../01-cortex-m3-cores/04-multiply-divide.md) | — |
| T.02.082-W | Is core A's TXEV wired to core B's RXEV? Core B in a `WFE` loop counting wakes, core A executes 1,000 `SEV`, no interrupts enabled | [A2.01.08 Sleep hardware of the core: WFI, WFE, SLEEPDEEP, sleep-on-exit](../01-cortex-m3-cores/08-sleep-hardware.md) | — |
| T.02.083-W | Core B's IRQ entry cost (T10 extension row) | [A2.01.05 Exception entry, return, tail-chaining and late arrival](../01-cortex-m3-cores/05-exception-entry-exit.md) | [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) |
| T.02.084-W | Extension rows: `CBZ/CBNZ`, `POP {..,PC}` alone, `LDM` of three (not-taken conditional branch, `TBB/TBH` and `LDR PC` answered by REC:T49: 1-2 / ≤ 3, 8-8.5 / 10-11, ≈ 7 / ≈ 9 cycles at 48 / 200 MHz) | [A2.01.03 Measured cycle table (T10) and the per-instruction constants](../01-cortex-m3-cores/03-measured-cycle-table.md) | — |
| T.02.085-W | T34 result record: answered; the run of 2026-12-31 is public (munix docs/t34.md, REC:T34) and the facts keyed REC:T34 rest on it | [A2.01.01 Identity and build options of the two cores](../01-cortex-m3-cores/01-identity-and-options.md) | [A2.01.12 Privilege, CONTROL and the configuration register CCR](../01-cortex-m3-cores/12-privilege-and-control.md) |
| T.02.100-W | F1-T1: core A times 100,000 loads from SYSRAM0 (code in SYSRAM1) alone; while DMAC1 copies SYSRAM0 → SYSRAM0 (MSI… | [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) | [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md), [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md) |
| T.02.101-W (also T.01.403-D) | F1-T2: core A loads from HIGHRAM0 at A 100 / B 100 and A 144 / B 72 | [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) | — |
| T.02.102-W (also T.01.211-D, T.01.404-D) | F1-T3: F1/F3 with core B held in reset (PD_HIGH on, clocks on) | [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) | — |
| T.02.103-W (also T.01.914-D) | core A `STR X` (HIGHRAM1), `DSB`, `STR Y` (SYSRAM0); core B loops `y = Y; x = X` 10^6 times, counts y = 1 ∧ x = 0 | [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) | — |
| T.02.104-W | F1-T5: at 200 MHz / APB 8, `STR` to an APB register followed by 8 `LDR` from SYSRAM0, timed; then the same with `DSB` between | [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) | — |
| T.02.105-W (also T.01.401-D) | F1-T6: write 0x12345678 to a writable 32-bit APB register without side effect (a stopped PWM0 channel's period), then `STRB 0xAB` to its by… | [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) | — |
| T.02.106-W | F1-T8: opposite-direction crossings at once (core A 10^7 loads/stores on HIGHRAM1, core B 10^7 on SYSRAM0, WDT + step mark) | [A2.02.01 Bus topology: matrices, bridges and the cores' I/D/S buses](../02-bus-matrix-and-bridges/01-topology.md) | [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) |
| T.02.107-W (also T.01.206-D) | F1-T9: DMAC1 4 KiB copies SYSRAM0 → SYSRAM0 and PMU-SRAM → SYSRAM0 at MSIZE 1/4/8/16, masters 1/2, at 48 and 200 MHz | [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) | [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md), [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md) |
| T.02.108-W | F1-T11 (also T.14.178-W, DQ-01): from unprivileged thread mode store to a SYSRAM0 word, a spare CRU divider field (masked, harmless) and a PWM0 register; rea… | [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md) | — |
| T.02.109-W | F1-T12: from core B, masked write of a spare CRU bit and read back; read DMAC1's ID register | [A2.02.02 Masters and slaves: who can reach what](../02-bus-matrix-and-bridges/02-masters-and-slaves.md) | — |
| T.02.111-W (also T.01.212-D) | F1-T17: repeat the master-1 vs master-2 copy with core A idle in WFI and with core A spinning in SYSRAM0 | [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md) | — |
| T.02.112-W | Time `STR HIGHRAM1; DSB` vs `STR; NOP` and `DSB` alone | [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) | — |
| T.02.113-W | A1 (one image, two rows; aliases T-PW2; row 1 also raised as T.01.913-D; referenced from A2.09.02): (1) both cores run … | [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) | [A2.09.02 Mailbox: the ATOMIC_LOCK question](../09-mailbox/02-atomic-lock-question.md) |
| T.02.115-W | SM2 / PM6: time 10,000 loads of GPIO2_EXT_PORT (PD_PMU APB) against GPIO0_EXT_PORT (PD_LOGIC APB) at 48 MHz | [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) | — |
| T.02.119-W | Core B stores to SYSRAM0 in a loop; core A asserts/releases `cal_core` 10^4 times at random TIMER offsets, then reads and writes SYSRAM0 and HIGHRAM1 | [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) | — |
| T.02.120-W | T-F9: core B loads from a gated HIFIACC; core A asserts `cal_core` reset (may hang: REC:T35 / REC:T22 found no stall with PD_HIGH off or for a gated APB block, but a core-B-side target powered with its clock gated is the open possible-stall case of REC:M3) | [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) | — |
| T.02.130-W (also T.01.110-W, T.01.208-W, T.11.052-W) | CR2 / SR1 / B2: from code in SYSRAM1, gate `iram0..7` one at a time, probe each 32 … | [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md) | — |
| T.02.131-W | F1-T15 (with B2; may hang until the 8 s hold): gate one SYSRAM0 bank holding a test pattern, read it with the watchdog running and a step mark | [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md) | [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| T.02.132-W | SR2: read GRF_INTER_CON0 at entry (there is no SOC_CON0); set INTER_CON0 bit 8 from code in SYSRAM1 with interrupts off, read word 0, clear it | [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md) | — |
| T.02.133-W | SR3: assert SOFTRST0 bit 10, read 0x0 with a fault handler armed | [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md) | — |
| T.02.134-W (also T.01.209-D) | both cores 10^6 × store their own byte of one SYSRAM0 word (A byte 0, B byte 1), check own byte after each | [A2.03.01 The five RAMs and their ports](../03-sram-and-boot-rom/01-five-rams-and-ports.md) | — |
| T.02.135-W | H1 (also T.11.023-W; device test M12a, Up held): core B at 200 MHz with the HIGHRAM response cycle on, 30 minutes | [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) | — |
| T.02.136-W (also T.01.105-W, T.01.203-D, T.11.022-W) | F1-T10: decode the same 10 s of FLAC on core B at 100, 144, 200 MHz; render the same UI frame sequence on core A at… | [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) | — |
| T.02.137-W | Core-A write faults into HIGHRAM at high core-B clock ([EM §18.2]); find the exact threshold for bits 15:14 (TRM ~150 MHz, stock 300 MHz): co… | [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) | — |
| T.02.138-W | PMU-SRAM across the sleep flow (VD_LOGIC off, GPIO2 wake; may need the 8 s hold if wake fails): write a pattern with CRC, enter the flow, wake by GPIO2… | [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md) | — |
| T.02.139-W | Dump 0x0308_8000-0x0308_800B from a minimal image right after entry (before touching that area), on a cold boot and after a soft reset | [A2.03.04 Boot ROM and the remap bit](../03-sram-and-boot-rom/04-boot-rom-and-remap.md) | — |
| T.02.150-W | Does gating core A's clock (clk_sys_core, 0x00) also stop pclk_logic and so the WDT? | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) | [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md), [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md), [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md) |
| T.02.152-W | What does SOFTRST3 bit 5 reset? | [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) | — |
| T.02.153-W | What survives the 0xFDB9 global reset? (GRF, GPIO2, SYS_REG0-2 answered by REC:T40: kept; left: the CRU mark, PMU-SRAM, SYS_REG3) | [A2.04.01 CRU registers and write-mask semantics](../04-cru/01-registers.md) | [A2.03.05 PMU-SRAM: the RAM that survives resets](../03-sram-and-boot-rom/05-pmu-sram.md), [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../05-pmu/04-sys-reg-boot-markers.md) |
| T.02.154-W | Which host does SOFTRST1 bit 2 ("sdio") reset? | [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) | — |
| T.02.156-W | PLL lock time and which "REF_CLK" the 1,500-cycle bound means | [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md) | [A2.00.05 Clock domains, by consumer](05-clock-domains.md), [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) |
| T.02.157-W | Does MODE_CON[4] usb480m with the PHY off stop a consumer? | [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) | [A2.00.05 Clock domains, by consumer](05-clock-domains.md) |
| T.02.158-W | Effect of APLL `rstmode` bit 15 | [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md) | — |
| T.02.159-W | Does gating core A's bus clock (hclk_sys_core, 0x01) leave pclk_logic running? | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) | — |
| T.02.160-W | What does the clk24m gate (0x55) feed? | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) | — |
| T.02.181-W | Does writing power_mode_en act at once or wait for the cores' sleep? | [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md) | — |
| T.02.182-W | Does SOFT_CON bit 2 stop the crystal outside the flow? | [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../05-pmu/03-sleep-flow.md) | — |
| T.02.183-W | Does INT_ST bit 6 follow core B's WFI? | [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) | — |
| T.02.184-W | How are INT_ST / GPIO_*_INT_ST cleared? | [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) | — |
| T.02.185-W | Is the PD_PMU APB slower than the PD_LOGIC APB? | [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) | [A2.00.05 Clock domains, by consumer](05-clock-domains.md), [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md), [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md), [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md) |
| T.02.186-W | What does a HIGHRAM access do with PD_HIGH off? | [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) | [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](04-power-domains.md), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| T.02.188-W | Is the PVTM a usable thermometer? | [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) | — |
| T.02.189-W | PVTM frequency, stability and entropy per sample | [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../05-pmu/06-pvtm.md) | — |
| T.02.190-W | Does a PMU_SOFTRST_CON bit 1 pulse reset GPIO2 on this chip? (**VBUS connected** so the player stays powered) | [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md) | — |
| T.02.191-W | Does a bit 0 pulse keep PMU-SRAM contents? | [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md) | — |
| T.02.200-W | Does `force_jtag` = 1 take the pads' outputs?: with force_jtag = 1, drive GPIO2_15 (LCD reset) low as GPIO and watch the panel | [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) | — |
| T.02.201-W | Is bvalid valid while the PHY is suspended under GRF control?: suspend the PHY (stock mode 1), plug / unplug the cable, read SOC_USB_STATUS | [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) | — |
| T.02.202-W | Pull-bit polarity on this chip: GPIO0_13 input, no plug: PULL bit 5 = 0 then 1, read EXT_PORT each time | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) | — |
| T.02.203-W | Is GPIO1_11 (and EMMC D4-D7) connected?: pull off, read EXT_PORT bit 11 every 1 ms for 10 s | [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) | — |
| T.02.204-C | EMMC_PWREN / EMMC_RSTN / D4-D7 wiring by continuity | [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) | — |
| T.02.205-W | DMA reach of the PMU bus: DMAC1 memory-to-memory, 1 word from GRF 0x500100F8 (PRJ_ID) to SYSRAM0 | [A2.06.01 GRF: register map and write masks](../06-grf/01-registers.md) | [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| T.02.207-W | What does `pmu_st0` (GPIO2_6 mux 11) drive? | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) | [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) |
| T.02.208-W | Does the stock-style "all GPIO, pulls on, DDR = 0, then SYSRESETREQ" survive on battery? | [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) | [A2.00.11 Init and teardown orders the hardware forces](11-init-and-teardown-orders.md), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md), [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) |
| T.02.230-W | EXT_PORT for an output pin: pad or DR?: GPIO2_4 (backlight): DR = 1, DDR = 1, IOMUX = 01 with PWM0 stopped (output low), read EXT_PORT bit 4 | [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) | — |
| T.02.231-W | Is the GPIO2 interrupt logic clocked in the chip's low-power mode?: enter the sleep mode with only WAKEUP_CFG0 bit 1 (GPIO2 interrupt, GPIO2_5 risi… | [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md) | — |
| T.02.232-W | Debounce clock really pclk?: DEBOUNCE on GPIO2_0, feed it the wheel, compare edge counts with debounce on/off | [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../07-gpio/03-interrupts-debounce-wake.md) | — |
| T.02.233-W | GPIO0/1 pad state during VD_LOGIC power-down: enter the sleep flow with GPIO0_12 = 0, GPIO1_4 = 1, GPIO0_14 = 1 driven and pulls on; observe the US… | [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) | [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../06-grf/06-io-domains.md) |
| T.02.250-W | **D-1 (key):** is `CTL_WB_EN` built in and what does it write? Run a 2-block LLI chain with 7-word LLIs whose words 4-6 hold 0xA5A5A5A5, with CTL_HI.DONE = 0, SS/DS_UP… | [A2.08.03 Linked lists, auto-reload and block size](../08-dmac/03-lli-and-reload.md) | [A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](../08-dmac/08-quirks-and-stock-bugs.md) |
| T.02.251-W | CH_PRIOR reset values: read CFG of channels 0-5 right after `sysdma_srst` | [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md) | [A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](../08-dmac/08-quirks-and-stock-bugs.md) |
| T.02.252-D | Encoded parameters (FC options, MAX_BLK_SIZE, FIFO depth, masters, CTL_WB_EN): read DMAC1 0x3A8-0x3FC once | [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) | [A2.00.07 DMA request lines](07-dma-request-lines.md), [A2.08.03 Linked lists, auto-reload and block size](../08-dmac/03-lli-and-reload.md), [A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](../08-dmac/08-quirks-and-stock-bugs.md) |
| T.02.253-W | Encoded parameters (FC options, MAX_BLK_SIZE, FIFO depth, masters, CTL_WB_EN): read DMAC1 0x3A8-0x3FC once | [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) | [A2.00.07 DMA request lines](07-dma-request-lines.md) |
| T.02.254-W | Is a write to a running channel's DAR an error response? Start a long M2M copy, write its DAR, read CFSR | [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| T.02.255-W | DMAC1 reach of its own registers: M2M of one word from SYSRAM0 to DMAC1 ch 4's SAR (idle channel) | [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| T.02.256-W | DMAC2 reach of SYSRAM: DMAC2 copies 4 KiB HIGHRAM1 → SYSRAM0 and back with a timeout | [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) | — |
| T.02.257-W | Auto-reload ring (row 4) built in? A 4,000-word reload ring to I2S for 60 s | [A2.08.03 Linked lists, auto-reload and block size](../08-dmac/03-lli-and-reload.md) | — |
| T.02.258-W | DMAC1 reach of SYSRAM1: 4 KiB M2M SYSRAM1 → SYSRAM0 and back, both masters (inferred [I]) | [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) | — |
| T.02.259-W | Does DMA_EN read back 1 while a channel is still active after it is cleared? Start a slow ring, write DmaCfgReg = 0, read it until 0 ([S] Linux `dw_dma_off`) | [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) | — |
| T.02.260-W | Error response: M2M of one word to 0x030A_0000 (hole after PMU-SRAM) and one to the boot ROM ([S] DW: IntErr disables the channel) | [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) | — |
| T.02.261-W | Does DMAC2 decode core B's alias at 0? One-word M2M from HIGHRAM0 alias 0x0000_1000 to HIGHRAM1, compare with 0x0100_1000 [?] | [A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use](../08-dmac/02-dmac2.md) | [A2.08.05 What each DMA controller reaches](../08-dmac/05-reachability.md) |
| T.02.262-D | DMAC1 register access cost from core A: time 1,000 reads of ChEnReg at 48 and 200 MHz ("a few cycles" [U]) | [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) | — |
| T.02.263-H | Validator host test: BLOCK_TS bounds and splitting | [A2.08.03 Linked lists, auto-reload and block size](../08-dmac/03-lli-and-reload.md) | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked |
| T.02.280-D | MB1: core A, PD_HIGH on, fault handler armed: read 0x4011_0100 twice, write 0, read twice; same at 0x104 and 0x108 | [A2.09.02 Mailbox: the ATOMIC_LOCK question](../09-mailbox/02-atomic-lock-question.md) | — |
| T.02.281-D | MB2: which write raises the flag? Core B in WFI with A2B_INTEN = 1; core A writes A2B_CMD(0) only, waits 100 µs, reads A2B_STATUS; then writes A2B_DAT(0) | [A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md) | — |
| T.02.282-D | MB3: can core A clear A2B_STATUS (its own outgoing flag)? Raise A2B ch1 with core B's IRQ masked; core A writes A2B_STATUS = 2; core B reads STATUS | [A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md) | — |
| T.02.283-D | MB4: reset values of CMD/DAT — read all 16 words after the reset pulse | [A2.09.01 Mailbox: registers and semantics](../09-mailbox/01-registers-and-semantics.md) | — |
| T.02.284-W | MB5 (may need the 8 s hold): rebuild the early M3 case with a step number and a boot counter in PMU-SRAM: PD_HIGH on, `hclk_cal_core` gat… | [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) | [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](04-power-domains.md) |
| T.02.300-D | WD2: can CR.EN be cleared once set? Start the WDT (TORR 13), write CR with EN = 0, read CR and CCVR twice 1 ms apart | [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md) | [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md) |
| T.02.301-D | WD4: can core B kick or configure the WDT? Core B writes CRR = 0x76 while core A watches CCVR | [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md) | — |
| T.02.315-D | T-TM1: is a CURRENT_VALUE read synchronised to pclk? Read ch1 CURRENT_VALUE0 10^7 times back to back with interrupts masked; count pairs whose difference is not in [0, 64] ticks | [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) | — |
| T.02.316-D | T-TM2: mode bit — ch0, LOAD = 24,000, mode 0, interrupt masked; after 10 ms read INTSTATUS, clear it, wait 1 ms, read CURRENT_VALUE0 | [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) | — |
| T.02.317-D | T-TM3: LOAD off-by-one — ch0 mode 0 LOAD = 239, count 100,000 interrupts against ch1 | [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](../11-timers/03-alarms.md) | — |
| T.02.320-D | T-TM6: is INTSTATUS set while the mask bit is 0? ch0 mode 1, LOAD 24, mask 0, enable; after 10 µs read INTSTATUS | [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) | — |
| T.02.321-W | T-TM7 (may need the 8 s hold; method of B1): WDT running, step mark in PMU-SRAM, gate CLKGATE8 bit 14, read CURRENT_VALUE0 | [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) | [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| T.02.322-H | T-F9-13: does the timer interface allow two deadlines closer than the handler's cost? Host: schedule two timers 1 tick apart and one already in the past; count handler… | [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](../11-timers/03-alarms.md) | — |
| T.02.330-D | Do any of the 12 T34 rows that read 0 both ways refuse unprivileged access silently? Repeat T34 on registers with known non-zero reset values (e.g. WDT_TORR, CRU_CLKSE… | [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) | — |

**Part B — open questions of blocks A2.12-A2.27** (legacy ids; T numbers still to be assigned):

| Legacy id | Question | Home |
|---|---|---|
| T-PW1 | Are PERIOD/DUTY really latched at the period end (no mid-period change)? | [A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) |
| T-PW2 | Does A1's bit-band toggle work on a stopped PWM0 channel's PERIOD (A1 row 2)? | [A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) |
| T-PW3 | Is the backlight PWM audible / measurable in the headphone output? | [A2.12.02 PWM0 channel 0: the backlight channel](../12-pwm/02-backlight-channel.md) |
| T-PW4 | Can capture mode see the pad? | [A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) |
| T-PW5 | Does a block held in soft reset ignore register writes? | [A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) |
| T-PW6 | Off-by-one of PERIOD (period = PERIOD or PERIOD + 1 counts)? | [A2.12.01 PWM block (PWM0 / PWM1)](../12-pwm/01-block.md) |
| T-AD1 | Does the trimmed 2.5 V block feed the converter? | [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md) |
| T-AD2 | `ref_pwd` polarity | [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md) |
| T-AD3 | Is the key ladder ratiometric to the reference? | [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md) |
| T-AD4 | Power-up to first valid conversion | [A2.13.01 SARADC block, clock and conversion timing](../13-saradc/01-block-and-timing.md) |
| T-AD5 | Reading the block with pclk gated (WDT armed, step mark; REC:T22 on I2C0 found such a read silent: old value, no stall) | [A2.13.01 SARADC block, clock and conversion timing](../13-saradc/01-block-and-timing.md) |
| T-AD6 | Are ch2-7 wired? | [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../13-saradc/03-channels.md) |
| T-AD7 | Ladder node settling time | [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../13-saradc/03-channels.md) |
| T-AD8 | Conversion time | [A2.13.01 SARADC block, clock and conversion timing](../13-saradc/01-block-and-timing.md) |
| T-UA1 | Build configuration of UART1 (and UART0) | [A2.14.01 UART blocks (DW_apb_uart, six instances)](../14-uart/01-block.md) |
| T-UA3 | Busy-detect: is an LCR write during RX dropped? | [A2.14.01 UART blocks (DW_apb_uart, six instances)](../14-uart/01-block.md) |
| T-UA4 | Does a long break at the module's RX change its behaviour?  | [A2.14.01 UART blocks (DW_apb_uart, six instances)](../14-uart/01-block.md) |
| T-UA5 | Loader tail at image entry (b1's T-B1) | [A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md) |
| T-UA6 | Back-powering of the unpowered JieLi through TX | [A2.14.02 UART1 route A: the link to the Bluetooth module](../14-uart/02-uart1-for-bluetooth.md) |
| T-UA7 | Does an APB access to a pclk-gated UART stall? (WDT armed; REC:T22 on I2C0: no stall, store lost, old value read) | [A2.14.01 UART blocks (DW_apb_uart, six instances)](../14-uart/01-block.md) |
| — | Does the controller monitor SCL (honour stretching, count t_HIGH from the real rising edge)? | [A2.15.01 I2C controllers (I2C0-2)](../15-i2c/01-block.md) |
| — | Board pull-up values (rise time) | [A2.15.02 I2C timing: SCL generation and specification compliance](../15-i2c/02-timing-compliance.md) |
| — | Is SDA ever low at boot after a WDT reset during an RTC read? | [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md) |
| — | Does `EXT_PORT` show the pad level while the pad is muxed to I2C? | [A2.15.01 I2C controllers (I2C0-2)](../15-i2c/01-block.md) |
| — | Spec-driven CLKDIV (5, 3) on the DAC | [A2.15.02 I2C timing: SCL generation and specification compliance](../15-i2c/02-timing-compliance.md) |
| T-SP1 | CRU gate / reset state at image entry (what the ROM and loader leave) | [A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30](../16-spi/01-block-and-why-unused.md) |
| T-SP2 | Does a block held in soft reset (or with pclk gated) ignore writes? | [A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30](../16-spi/01-block-and-why-unused.md) |
| T-SP3 | Does IPR = 1 on an idle controller assert NVIC line 27? | [A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30](../16-spi/01-block-and-why-unused.md) |
| T-RT1 | Is the RTC's INT (or CLKOUT) wired to a SoC GPIO? | [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) |
| T-RT2 | Is the RTC battery-backed (keeps time while the player is "off")? | [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) |
| T-RT3 | AT85163S = PCF85163 register map (reset values, CLKOUT default, VL behaviour) | [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) |
| T-RT4 | RTC drift on this unit | [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) |
| T-RT5 | Does the stock STOP-clear at boot hide a stopped clock? | [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) |
| — | Does the FIFO alias above 0x200? | [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](../18-mshc/03-data-path.md) |
| — | Are VERID/HCON (0x6C/0x70) really absent? | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](../18-mshc/01-architecture.md) |
| — | Does MINTSTS bit 16 flag the end of busy? | [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](../18-mshc/05-interrupts-and-errors.md) |
| — | Access to a host with `hclk` gated: stall or not? | [A2.18.08 MSHC stray stores and dangerous commands](../18-mshc/08-stray-stores-and-dangerous-commands.md) |
| — | CMDARG written while start_cmd = 1: replaced? HLE? | [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](../18-mshc/02-command-path.md) |
| — | Duty cycle at odd CRU ratio | [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../18-mshc/04-clocking-and-low-power.md) |
| — | Current saved by CLKENA bit 16 | [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../18-mshc/04-clocking-and-low-power.md) |
| — | SOFTRST1 bit 2 = EMMC host? | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](../18-mshc/01-architecture.md) |
| — | Does the data timeout run during write busy? | [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](../18-mshc/05-interrupts-and-errors.md) |
| — | DMA tail shorter than a burst | [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](../18-mshc/03-data-path.md) |
| — | Is a parked out-of-range CMDARG refused cleanly? | [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md) |
| — | CDETECT value on the AP30 | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](../18-mshc/01-architecture.md) |
| EMMC-P1-E | Does EMMC PWREN switch the SD NAND's supply? | [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](../18-mshc/06-emmc-host.md) |
| EMMC-E2 | Does SOFTRST1 bit 2 reset this host? | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](../18-mshc/01-architecture.md) |
| EMMC-E3 | Does `RST_n` = 0 do anything? | [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](../18-mshc/05-interrupts-and-errors.md) |
| EMMC-E4 | ROM's handling of GPIO0_A0 | [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](../18-mshc/05-interrupts-and-errors.md) |
| EMMC-E5 | CMDARG parking on this card | [A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](../18-mshc/05-interrupts-and-errors.md) |
| EMMC-E6 | Even-ratio rule at HS | [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../18-mshc/04-clocking-and-low-power.md) |
| SDMMC-S1 | Does any GPIO switch the slot's supply? | [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md) |
| SDMMC-S2 | CDETECT / WRTPRT values | [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](../18-mshc/01-architecture.md) |
| SDMMC-S3 | Detect switch timing vs contacts | [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md) |
| SDMMC-S4 | Clock-pin current with no card | [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md) |
| SDMMC-S5 | `i2c1_sel` routing | [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../18-mshc/07-sdmmc-host.md) |
| — | Is `sfc_int` high at image entry (TXE with IMR = 0)? | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| — | SFC state left by the loader's probe | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| — | AHB access to the SFC with its soft reset held | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| — | AHB access with `hclk_sfc` gated | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| — | Current saved by gating both SFC clocks | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| — | What the SFC master writes with no flash (to know what a stray arm writes: the attack primitive) | [A2.19.01 SFC: the serial flash controller as a hidden bus master](../19-sfc/01-hidden-master.md) |
| — | `GUSBCFG` reset value (TRDT, PHYIf16) | [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md) |
| — | Are the FIFO size registers really fixed? | [A2.20.01 DWC2 configuration (the USB OTG controller as built)](../20-usb-otg/01-dwc2-configuration.md) |
| — | Cost of a 512-byte FIFO fill on the device (t_f) | [A2.20.03 USB endpoints, FIFO windows and throughput](../20-usb-otg/03-endpoints-and-throughput.md) |
| — | Does `PCGCCTL.StopPclk` in bus suspend lower the current and resume cleanly? | [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md) |
| — | What does an access to 0x60090000 do? | [A2.20.05 The 0x6009_0000 "DISPLAY2" window](../20-usb-otg/05-display2-window.md) |
| — | Does the vendor reboot reach the loader after § 9.5? (answered 2027-01-01 for MUNIX's restart: yes with the PHY's power-on values, 3/3, and the watchdog stopped by its own soft reset before the reset request, [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) F.021003-14) | [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](../20-usb-otg/04-interrupts-and-states.md) |
| — | Access with `hclk_usbc` gated: stall or fault? | [A2.20.04 USB interrupts, controller states and the start / stop / reboot sequences](../20-usb-otg/04-interrupts-and-states.md) |
| — | `hclk` floor for HS on this core | [A2.20.02 USB PHY, clocks, resets and suspend](../20-usb-otg/02-phy-and-suspend.md) |
| — | Does the session-end interrupt fire on a cable pull? | [A2.20.06 VBUS sensing](../20-usb-otg/06-vbus-sensing.md) |
| — | Does `GOTGCTL.BSesVld` agree with `GRF_SOC_USB_STATUS` bit 1? | [A2.20.06 VBUS sensing](../20-usb-otg/06-vbus-sensing.md) |
| — | Is USB_ID connected on the board? | [A2.20.01 DWC2 configuration (the USB OTG controller as built)](../20-usb-otg/01-dwc2-configuration.md) |
| — | Is the panel's TE (or RD) wired to any SoC GPIO? | [A2.21.01 VOP in MCU mode: the i8080 display controller](../21-vop/01-mcu-mode.md) |
| — | Does `frame_done` mark the last bus cycle of a window when LCD_SIZE = window and START is written? | [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md) |
| — | Does request 14 wait for room for a whole burst? | [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md) |
| — | FIFO depth and unit | [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md) |
| — | YUV420 path works and its layout | [A2.21.04 VOP paths and features the AP30 does not use](../21-vop/04-unused-paths.md) |
| — | Can an exception be taken while a store to a full VOP FIFO is held? | [A2.21.03 VOP write queue, drain and DMA target](../21-vop/03-queue-and-dma.md) |
| — | `sw_auto_ckg` saves current and keeps pictures right | [A2.21.04 VOP paths and features the AP30 does not use](../21-vop/04-unused-paths.md) |
| — | Does a TIMING write while the FIFO is busy corrupt? | [A2.21.02 VOP timing register](../21-vop/02-timing-registers.md) |
| — | Panel current in sleep vs backlight-only screen-off | [A2.21.01 VOP in MCU mode: the i8080 display controller](../21-vop/01-mcu-mode.md) |
| — | Does the EBC master ever write memory (diff-update mode)? | [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| — | Is the 8 KiB LUT usable as RAM (width, read-back)? | [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| — | Access with `hclk_ebc` gated: stall or fault? | [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| — | Current saved by gating the EBC clocks | [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| — | Reset value of `EBC_WIN_CTRL` / `EBC_WIN_DSP_ST` | [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) |
| — | Does the TRM's write gate on TXCR/CKR hold while TX runs? | [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) |
| — | What does TX send during an underrun? | [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](../23-i2s/03-fifo-thresholds.md) |
| — | Does CLR flush the TX FIFO? | [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md) |
| — | Is TXDR also decoded at 0x400-0x7FC? | [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) |
| — | Do IRQ lines 32/33 reach core B? | [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) |
| — | Does GRF_IOMUX_CON[13] do anything with GPIO0A muxes untouched? | [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) |
| — | Does gating the MCLK pin save current and keep audio clean? | [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md) |
| — | Is CKP/DAC-polarity margin adequate at 192 kHz? | [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](../23-i2s/02-framing-and-formats.md) |
| — | Does SYSRESETREQ reset I2S1 / DMAC1? | [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md) |
| — | What happens when the TX FIFO is written while full? | [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](../23-i2s/03-fifo-thresholds.md) |
| — | Does XFER = 0 stop the DMA request? | [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md) |
| — | Does 176.4 kHz from the 88.2 kHz PLL entry with I2S MDIV 0 play exactly and cleanly? | [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) |
| — | How much current does the running ACODEC PLL draw? | [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) |
| — | Does a gated pclk_acodec stall the bus? | [A2.24.01 ACODEC block: the internal codec, of which only the PLL is used](../24-acodec/01-block.md) |
| — | Is the line-out stage really powered at reset? | [A2.24.03 ACODEC analog parts: reset states, power-down, what powering them would do](../24-acodec/03-analog-parts-off.md) |
| — | Are HPL_OUT/HPR_OUT/LINEOUT/MICBIAS/VREF balls connected on the board? | [A2.24.03 ACODEC analog parts: reset states, power-down, what powering them would do](../24-acodec/03-analog-parts-off.md) |
| — | What is the real VCO lock time? | [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) |
| — | Does the ACODEC reset on a watchdog reset? | [A2.24.01 ACODEC block: the internal codec, of which only the PLL is used](../24-acodec/01-block.md) |
| — | Code 6 meaning (TRM example vs SDK table) | [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) |
| — | Is the FLAC filter exact on this AP30 for orders 3-32? | [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) |
| — | Filter time vs n, order, clock | [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md) |
| — | Does a pass with n mod 8 ≠ 0 complete? | [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md) |
| — | Does SOFTRST2[3] clear the coefficient/FFT memories? | [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) |
| — | Which core does IRQ 34 reach, and what raises it? | [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) |
| — | Does core A see HIFIACC at 0x01060000? | [A2.25.01 HIFIACC: the block and its modes](../25-hifiacc/01-block-and-modes.md) |
| — | DMAC2 with a SYSRAM buffer (C1 for this block) | [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md) |
| — | Is the block in PD_LOGIC (alive with PD_HIGH off)? | [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md) |
| — | Does core A also see the block at 0x62042000? | [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md) |
| — | Does the 64 KiB window alias every 8 KiB? | [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md) |
| — | Does SOFTRST0[14] clear the SRAM? | [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md) |
| — | Does IRQ 7 reach core A too? | [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md) |
| — | PD_LOGIC membership | [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) |
| — | Does SRAM1 really hold only 20 bits? | [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) |
| — | Which write lowers IRQ 1? | [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) |
| — | Does SOFTRST0[15] clear SRAM1? | [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) |
| — | Alias at 0x62044000 for core A | [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) |
| — | Does IRQ 1 reach core A? | [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) |




## 3. Derivation
**D1. Ranking (Part C).** A test ranks high when its refuting result would change a kernel rule or a safety rule, not a constant. Order and reasons:

| Rank | Test | Decides | Home |
|---|---|---|---|
| 1 | T.02.150-W (CR1) gate clk_sys_core with the WDT armed | whether class C "clock death" exists or shrinks to B | [A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md) |
| 2 | T.02.007-W (RS1 / G-2a) watchdog reset on battery | whether a watchdog bite powers the player off | [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) |
| 3 | T.02.010-W (PM1 / WD3 / F1) CRU, GPIO0/1, SYS_REG3 across the watchdog (GRF, GPIO2, SYS_REG0-2 answered by REC:T40: kept) | what the start stage may assume about CRU/PLL after a bite; C-21's remaining GPIO0/1 part | [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) |
| 4 | T.02.284-W (MB5) mailbox / HIGHRAM access with PD_HIGH on and core-B clocks off (the PD_HIGH-off case is answered silent by REC:T35; this case was not tested) | whether the powered, clock-gated case stalls (REC:M3's hanging images were in it: a possible stall, open; with T.A2.111-W and T.B3.020-D) | [A2.09.03 Mailbox: interrupt routing, clocks and power dependence](../09-mailbox/03-routing-and-power.md) |
| 5 | T.02.280-D (MB1) ATOMIC_LOCK registers at 0x100 | a real inter-core lock (replaces Peterson) | [A2.09.02 Mailbox: the ATOMIC_LOCK question](../09-mailbox/02-atomic-lock-question.md) |
| 6 | T.02.250-W (D-1) DMAC write-back of LLI word +0x14 | the LLI stride the kernel reserves (R.020803-1; 5 vs 7 words): memory corruption risk in today's code (**MUNIX, not fixed**) | [A2.08.03 Linked lists, auto-reload and block size](../08-dmac/03-lli-and-reload.md) |
| 7 | T.02.300-D (WD2) can CR.EN be cleared | whether the enable bit is sticky, i.e. whether the watchdog can be switched off by one store | [A2.10.01 Watchdog: registers and modes](../10-watchdog/01-registers-and-modes.md) |
| 8 | T.02.200-W (CP1 / G-3) force_jtag vs iomux | whether force_jtag overrides the iomux of the LCD reset pin, i.e. whether SWD is open while the LCD reset pin is driven | [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../06-grf/04-inter-con0.md) |
| 9 | T.02.008-W / T.02.009-W SYSRESETREQ vs core B and DMAC1 | what the next image inherits running | [A2.00.12 Reset survival matrix](12-reset-survival-matrix.md) |
| 10 | T.02.181-W (PM2) power_mode_en acting at once | when the mode bit takes effect: whether the PMU mode bit is a one-store freeze | [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) |
| 11 | T.02.130-W (CR2 / SR1) SYSRAM0 gate map | which RAM blocks can be gated | [A2.03.03 Sub-block (32 KiB) clock gating](../03-sram-and-boot-rom/03-sub-block-gating.md) |
| 12 | T-AD1 / T-AD2 / G-8 SARADC reference and ref_pwd polarity | key decoding margins, battery scale | [A2.13.02 SARADC reference: what the converter measures against](../13-saradc/02-reference.md) |
| 13 | I2S Q1: CKR write gate during playback | whether stray CKR writes change a running stream | [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](../23-i2s/02-framing-and-formats.md) |
| 14 | U-Q2 USB FIFO sizes fixed | USB throughput ceiling | [A2.20.03 USB endpoints, FIFO windows and throughput](../20-usb-otg/03-endpoints-and-throughput.md) |
| 15 | T.02.003-D (HU1) APB slot aliasing | whether validators treat whole 64 KiB slots as the block | [A2.00.08 Holes, aliases and false "accesses" in the map](08-holes-and-aliases.md) |
| 16 | T.02.056-W (SM1 / CP2) core-B interrupt reach | which lines core B must keep disabled | [A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md) |
| 17 | T-RT1 RTC INT/CLKOUT wiring | hardware wake/time tick source | [A2.17.01 No on-chip RTC: wall time from the external RTC and TIMER1](../17-rtc/01-no-on-chip-rtc.md) |
| 18 | T.02.154-W (CR5 / EMMC-E2) which reset bit is the EMMC host's | correct reset ids | [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) |
| 19 | T.02.065-W, T.02.066-W T10 at 144/150 MHz and the SRAM stress test | T-144 margin; whether T-148/150 become usable (C-3 closed) | [A2.01.02 Pipeline, buses and the timing model](../01-cortex-m3-cores/02-pipeline-and-timing-model.md), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) |

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020015-1 | An [U] fact can be relied on or rejected only through a test that could refute it: every [U] fact in A2 carries a test id (or a legacy id until numbered) and every test states the expected and the refuting result in its home document | the template's § 9 rule | RAM 0 · code 0 · cycles 0 · battery 0 (documentation) [D] | unfalsifiable facts | SETTLED (template) | R2.02.02 Tests of A2: the SoC |
| R.020015-2 | A rule resting on an untested fact is only as firm as that fact: a design rule whose status depends on an open test names that test in its trace and inherits its weakest status | the template's status rule | RAM 0 · code 0 · cycles 0 · battery 0 (documentation) [D] | silent assumptions | SETTLED (template) | every B/C document's § 4 |
| R.020015-3 | A trial image can leave the player non-booting or hung, and the only proven way back is the 8 s Power cut into loader mode with the cable in, restoring FW1/FW2 (writes outside those regions can brick): a device test of kind W is safe only with writes only inside FW1/FW2, and the cable and the 8 s cut at hand where it may hang | recovery facts ([B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md)) | RAM 0 · code 0 · cycles 0 · battery 0; a device session per image [D] | bricking risk | SETTLED (forced by the recovery facts) | R2.03.01 Test images: device tests grouped into trial images |



## 5. Edge cases
None: this is a register; the edge cases that the tests probe are in their home documents.



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020015-1 | Group device tests into trial images by shared set-up (reset-survival image: T.02.007/008/009/010; PD_HIGH image: T.02.186/284; clock image: T.02.150/156/157/159; identity dump: T.02.050-055) | fewer flash cycles and device sessions | RAM 0 · code 0 · cycles 0 · battery 0 (planning only) | high | — | pending in R2.03.01 Test images: device tests grouped into trial images |



## 7. Corruption modes
None: a register holds no device state. Tests that risk state (W kind) state their restore path in their home document.

## 8. Protection and security
None specific: tests that touch security-relevant registers (force_jtag, SYS_REG3, debug units) are listed in Part A; their protection
analysis is in the home documents and in C11 (security).

## 9. Open questions
This whole document is the list; no further question.



## 10. Cross-links
- Up: every A2 document's § 9.
- Down: R2.02.02 Tests of A2: the SoC (tests of directory 02), R2.03.02 Highest value per effort (highest value), R2.03.01 Test images: device tests grouped into trial images (test images).
- Sideways: R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it (C-3).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T35, REC:T22, REC:T34, REC:M3, REC:T40, REC:T49.
