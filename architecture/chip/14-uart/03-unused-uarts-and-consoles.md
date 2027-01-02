# A2.14.03 Unused UARTs and the serial consoles

> A2.14.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the five unused UARTs (0, 2-5) can do, where their pads land, and which serial consoles exist on the AP30. Every unused UART's pad
route lands on pins already in use — UART0A on the DAC's I2C, UART0B on the **USB D+/D− pads** through the PHY bypass, UART2C on the SD
NAND host's pads, UART3/4/5 on the microSD pads, UART1B on the I2S1 pads — so the GRF route/pad fields, not the UART registers, are the
dangerous part. Consoles: the loader prints a banner on UART1A TX (= the Bluetooth module's RX) on every boot; the stock firmware's
core-A and core-B crash handlers print on UART1 too (core B directly, a second writer across cores); UART0B over the USB pads is a
possible development console. What the hardware forces: keep the unused UARTs unclocked and in reset so a stray write does nothing,
guard the route fields, and keep console text off the module's input. Status: route facts SETTLED; keep-off choices are B3's and C1's.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021403-1 | UART0 and UART2-5 are unused on the AP30; stock V1.7.8 has a table entry for UART0 but never initialises it | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021403-2 | Stock's peripheral base table holds the six UART bases at indices 6-11 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021403-3 | Stock's core-A default handler (every unregistered vector) clears noc_remap in `GRF_INTER_CON0`, then prints PC, LR, MSP, PSP in hex on UART1 with a blocking put-char, then hangs | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021403-4 | Stock's UART1 put-char spins on USR.TFNF and writes THR with **no timeout** | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021403-5 | **Core B also writes UART1**: a put-char routine in every stock codec overlay spins on UART1 USR and writes UART1 THR, so core B's crash handler prints on the Bluetooth link directly | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021403-6 | Stock's core-B debug forwarding targets UART0, which V1.7.8 never initialises | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021403-7 | Loader console: UART1A TX (GPIO2_16, ball D2) on every boot: a banner with build date and version, the boot device type, the IDB address, and "MemBoot" / "FW upgrade mode is detected"; TX only, RX not muxed, **no input** path in the loader | [S loader notes] | B2.00.04 (loader); B0.00.02 |
| F.021403-8 | A `TX` test pad on side B is most likely UART1A TX | [U board photo] | test T.A2.522-C |
| F.021403-9 | UART0A = GPIO2_12/13, shared with the DAC's I2C1C: unusable while audio works | [V RK-TRM-1.0 ch23.5] + [V munix@8e4d7b4 board.toml roles] | RK-TRM-1.0 ch23.5; MUNIX@8e4d7b4 boards/ap30/board.toml |
| F.021403-10 | UART0B takes the USB D+/D− pads through the PHY bypass when `GRF_UOC_CON0[2:0]` = 111; untested on this SoC | [V] + [U] | RK-TRM-1.0 ch23.5 table 23-2, GRF p. 92, ch14.3; test T.A2.523-W |
| F.021403-11 | UART2C sits on the EMMC (SD NAND) CMD/CLK/D0/D1 pads; UART3/4 on SDMMC (microSD) pads; UART5 on SDMMC D2/D3; UART1B on GPIO1_1..1_4 (I2S1A LRCK, SCLK, SDO to the DAC, and GPIO1_4 the amplifier-path line) | [V] | RK-TRM-1.0 ch23.5 tables 23-1..23-10; A3.00.04 |
| F.021403-12 | Stock's boot table gates the UART2-5 clocks (CLKGATE1 = 0xFFFFCF9F, CLKGATE8 = 0xFFFFFCFE) and holds UART2-5 in reset (SOFTRST0/2); UART0 stays clocked. At image entry after a power-on all six UARTs are clocked and out of reset (the TRM's reset values), after SYSRESETREQ as the previous image left them (B0.00.02); CLKGATE1 was read 0 at entry (A2.18.06 F.021806-11) | [V stock V1.7.8] + [V RK-TRM-1.0 reset values] + [M REC:M6a] | STOCK-V1.7.8 (boot-time gate table); RK-TRM-1.0 ch3; REC:M6a; B0.00.02 |
| F.021403-13 | Today's code never gates or resets UART0/2-5 and never writes `GRF_UOC_CON0` (**MUNIX, not fixed**) | [V munix@8e4d7b4 (no such writes)] | MUNIX@8e4d7b4 soc/, boards/ |
| F.021403-14 | Earlier platform notes list UART0B over the USB PHY bypass as a development-console option (no soldering; excludes USB at the same time) | [S platform notes] | — |

## 3. Derivation
**D1. Why the GRF, not the UART, is the hazard.** An unclocked or reset UART drives nothing; a UART reaches a pad only through the GRF
route/pad fields (F.021403-10/-11). Moving a UART onto in-use pads makes the UART's TX (idle high) fight or replace the pad's real
function: storage command/data lines (torn transfers), the DAC's I2C or I2S (control or audio lost), the USB pair (session dropped)
[D]. Therefore the unused UARTs are kept off (gated + reset: a stray UART write then does nothing; a gated APB access was measured not to stall on another block, A2.02.07) and the GRF
fields are guarded (A2.06.07) and checked against the board's pad table.

**D2. USB bypass consequence.** With `GRF_UOC_CON0[2:0]` = 111 the active USB session drops; mass-storage writes from the host stop
mid-way (a host-side cache flush lost → a torn FAT on the player's volume, C6.02.01 / C9.03.03); UART0's TX idles high on D− [D].

**D3. Console text reaches another parser.** GPIO2_16 is both the console TX and the module's RX (A2.14.02 D7): any text printed while
GPIO2_7 = 1 is input to the module's command parser. A console is compatible with "pads low while the module is off" (A2.14.02
R.021402-2) only if it powers the module off and then drives the TX pad as UART — so a production build cannot have a UART1 console;
fault paths keep records in PMU-SRAM instead (C10.08.01) [D].

**D4. Core B as a second writer.** Stock's core-B put-char (F.021403-5) makes UART1 a two-writer register set across cores with no lock
(C3.07.01): interleaved THR writes, a dump into a live link [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021403-1 | A clocked, out-of-reset unused UART accepts stray writes that a stray GRF write can then attach to storage, DAC or USB pads; the off-state is both clocks gated + soft reset held, written by the start stage for every unused UART because none is off at image entry after a power-on (UART0: CLKGATE1 bit 12, CLKGATE8 bit 8, SOFTRST0 bit 7; UART2: CLKGATE1 bit 14, CLKGATE8 bit 10, SOFTRST0 bit 9; UART3-5: CLKGATE2 bits 0-2, CLKGATE8 bits 11-13, SOFTRST2 bits 5-7), pads GPIO, lines 21-24 and 26 disabled | D1, F.021403-12/-13 | 0 B · ≈ 40 B (5 masked stores with their values) · 5 masked CRU stores once (one per register: CLKGATE1, CLKGATE2, CLKGATE8, SOFTRST0, SOFTRST2) · −µA [U] | stray writes configure a UART that a stray GRF write can then attach | SETTLED (forced by F.021403-10/-11) | B3.02.05 unused blocks keep-off policy; C1.01.21 reasons unused blocks |
| R.021403-2 | `GRF_UOC_CON0[2:0]` = 111 hands the USB pads to UART0 and drops the session; it has no production use | D2 | 0 · ~8 B · 1 GRF load per USB resume | a dropped USB session, torn host writes | SETTLED (forced by F.021403-10) | C9.02 USB session (field check on resume); C13 build options (a development console only as a build variant) |
| R.021403-3 | Console text on GPIO2_16 reaches a powered module and the `TX` pad | D3 | 0 | crash text as module commands; an information leak on the TX pad | SETTLED (forced by D3 and F.021403-7) | C10.08.01 breadcrumb record; C11.01.02 consoles |
| R.021403-4 | Core B can write any UART (no MPU); a core-B writer on UART1 is a second unsynchronised writer | D4 | 0 | two unsynchronised writers on UART1 | SETTLED (forced by the absent MPU) | C3.06 dispatcher |
| R.021403-5 | A stray write to the route/pad fields (`GRF_IOMUX_CON` bit 9, `GRF_UOC_CON0[2:0]`, the UART0A/2C/3-5 pad muxes, `GRF_INTER_CON0[1]`) can attach a UART to in-use pads and persists until rewritten (warm resets keep it) | D1 | ~16 B shadow · ~40 B · a few GRF loads per check | torn storage writes, audio loss | SETTLED (forced by F.021403-11 and the GRF's reset behaviour) | C10.05.03 configuration scrubbing; C13 builder pin table |
| R.021403-6 | A polled put-char without a bound hangs if UART1 is gated or halted | F.021403-4 | ~8 B · a clock read per byte | a hang in the fault path | SETTLED (forced by F.021401-17 HTX and gating) | C1.01.13 uart1 contract |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021403-1 | fault on core A while the module is powered | record to PMU-SRAM; no print | — |
| E.021403-2 | fault on core B | report through shared memory / mailbox; core A decides | — |
| E.021403-3 | a stray GRF write moves UART2C onto the SD NAND pads mid-write | torn write; detection by storage errors; recovery by the filesystem layer | — |
| E.021403-4 | stray `GRF_UOC_CON0` write during USB mass storage | the session drops; the host may lose its cache flush | — |
| E.021403-5 | stock UART1 put-char with UART1 gated | spins forever (no timeout) [V stock] on a status that never changes (a gated read returns the old value, REC:T22) → watchdog | T.A2.518-W |
| E.021403-6 | loader banner at boot with the module powered | impossible if GPIO2_7 is low at reset [U] | T.02.010-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021403-1 | Gate UART0's clocks and hold its reset (stock and today's code leave it clocked) | UART0 baud clock tree [U magnitude] | 0 · ~8 B · 2 masked stores once · −µA [U] | high | — | deferred: B3.02.05 unused blocks |
| O.021403-2 | UART0B development console without soldering (build option; no USB meanwhile) | a console that never touches the Bluetooth pin | a build variant | medium | T.A2.523-W (bypass works on this SoC) | open: C13 build options |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021403-1 | SD NAND / microSD data | UART2C/3/4/5 muxed onto storage pads mid-transfer | storage errors | filesystem repair (C6.05.02); data already torn stays torn | R.021403-1/-5 |
| C.021403-2 | DAC control / audio | UART0A on I2C1C, UART1B on I2S1A | I2C NAKs, audio stops | re-mux; re-init the DAC | R.021403-5 |
| C.021403-3 | the host's view of the player's volume | UART0B takes the USB pads during mass storage | a USB disconnect event | host-side filesystem check | R.021403-2 |
| C.021403-4 | module state | crash dumps printed into a powered module | status-poll disagreement | power-cycle the module | R.021403-3/-4 |

## 8. Protection and security
- Consoles as attack paths (C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module): UART1A TX leaks only version facts from the loader (the banner), with no input path; stock crash
  dumps leak PC/LR/stack pointers to the TX pad and the module; UART1A RX (GPIO2_17) is where a radio-side attacker speaks to the kernel (it carries the
  Bluetooth module's bytes, whose parser has no fuzz test yet (**MUNIX, not fixed**)); UART0B cannot be turned on by a USB host and gives code already on the device
  nothing new; UART0A is unusable while audio works; an attacker with a probe reads the loader banner from the `TX` pad (**hardware**: no software can fix it).
- Containment: all UARTs and the UART0-2 alias kernel-only (A2.14.01 R.021401-9); GRF fields guarded (R.021403-5); no production console
  (R.021403-3). Cost: none at run time; 2-4 masked stores at start-up.
- Weakest path: kernel bugs; core-B code (trusted, can write every byte). Persistence: a planted GRF route survives warm resets until
  the next image re-asserts it (B3.02.04).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021403-1 | T.A2.516-D (see A2.14.01 Q.021401-1; UART0's CPR) | UART0 configured like UART1 minus AFCE | — | O.021403-2 |
| Q.021403-2 | T.A2.523-W (development bench, not planned): with USB unplugged, set `GRF_UOC_CON0[2:0]` = 111, UART0 at 115200, probe D− | UART0 TX on D− | nothing: the bypass is absent on this SoC | O.021403-2, R.021403-2 relevance |
| Q.021403-3 | T.A2.522-C (board continuity): from the `TX` pad to ball D2 | connected | another net | F.021403-8 |

## 10. Cross-links
- Up: [A2.14.01 UART blocks (DW_apb_uart, six instances)](01-block.md) — the six instances; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — route and pad fields; [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](../06-grf/05-usb-phy-controls.md) — `GRF_UOC_CON0`; [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) — why the GRF is the gate; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — access to a gated UART.
- Down: C1.01.21 Unused blocks: the keep-off policy and the reasons — the keep-off policy; [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../../startup/04-first-set-up/05-bus-masters-and-dma.md) — gating at start-up; C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — where fault text goes instead; C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module — consoles as attack paths; C9.02.01 The DWC2 as configured: FIFO layout, counters, queue, and why the RX FIFO is 147 words — the bypass field checked on resume.
- Sideways: [A2.14.02 UART1 route A: the link to the Bluetooth module](02-uart1-for-bluetooth.md) — the console pin is the module's RX; C3.07.01 Theorem SC-DMB: sequential consistency at the RAM ports — why two cross-core writers need a protocol.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch23.5 (tables 23-1..23-10), ch14.3, GRF p. 92.
- MUNIX@8e4d7b4 (absence of UART0/2-5 gating and of `GRF_UOC_CON0` writes; boards/ap30/board.toml roles).
- STOCK-V1.7.8 (default handler, UART1 put-char, core-B put-char, peripheral base table, core-B debug forwarding).
