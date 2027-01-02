# B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB

> B3.01.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which debug state survives a reset, and what must the start stage clear at boot, in which order, so that the clear cannot silently
fail?
Answer: force_jtag (GRF_INTER_CON0 bit 0) resets to **1**, putting core A's debug port on GPIO2_14/15 at every reset; DEMCR, the DWT
comparators and the FPB are debug registers that a system reset does not reset. The start stage clears force_jtag in its entry steps, before GPIO2_14/15 are driven
(B3.01.07 E5) and never sets it again (also not in fault or watchdog paths), then clears the debug units in the only order that works: (1) DEMCR = TRCENA
only (MON_EN = 0, all VC_* = 0); (2) every DWT_FUNCTIONn = 0; (3) every FP_COMPn = 0, then FP_CTRL = 0x00000002 (KEY = 1, ENABLE = 0); (4) read
back. A write of 0 to FP_CTRL is ignored and DWT writes with TRCENA = 0 may be ignored, so the naive order leaves planted watchpoints or
breakpoints alive. This stops live attachment to a running player and stale or planted tripwires; it cannot stop a probe that halts the core at
reset (**hardware** (no software can fix it)). Today MUNIX clears force_jtag and the DWT functions correctly; at munix@8e4d7b4 it never touched the FPB (**MUNIX, fixed in main (9b1920e; M-195)**). Status: SETTLED by the Arm manual and the TRM.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120207-1 | force_jtag, GRF_INTER_CON0 (0x500100C4) bit 0, RW, reset 1: "if enabled, jtag0 will be connected to pad"; core A's debug TCK = GPIO2_15 (the panel reset), TMS = GPIO2_14 | [V TRM-RKNANOD-V1.0 ch4 GRF_INTER_CON0 (reset value 0x00000001), table 6-1] | TRM-RKNANOD-V1.0 |
| F.120207-2 | The loader does not write force_jtag, so at image entry it is 1; stock clears it in its board pin start-up | [V AP30-LOADER-STUDY; V AP30-STOCK-FW] | AP30-LOADER-STUDY, AP30-STOCK-FW |
| F.120207-3 | Stock's watchdog handler writes GRF_INTER_CON0 with bit 8 (noc_remap) cleared, not bit 0; stock never re-connects the debug port after boot | [V AP30-STOCK-FW watchdog handler] | AP30-STOCK-FW |
| F.120207-4 | Debug registers are reset by a power-on reset only, not by a system reset. After the loader's reset command, AIRCR = 0x05FA0007 (VECTRESET + SYSRESETREQ), DEMCR and DWT_FUNCTION read 0 but the DWT_COMP values were kept; that write may act as a core-local VECTRESET (Arm: asserting both may clear SYSRESETREQ in the same cycle), so the behaviour under SYSRESETREQ alone, as MUNIX writes it, is not measured | [V CM3-TRM-r2p0-DDI0337 ch6.2, p. 8-24/8-25; M REC:T32 with AIRCR 0x05FA0007; U under SYSRESETREQ alone → T.B3.201-W] | CM3-TRM-r2p0-DDI0337, AP30-RECOVERY-RECORDS |
| F.120207-5 | No fuse or lock disables the debug access port (no OTP or eFuse on the chip) | [V TRM-RKNANOD-V1.0 (absence)] | TRM-RKNANOD-V1.0 |
| F.120207-6 | With the case open and a debug probe on the debug pins, a debugger can halt core A at a reset, before any of our code (**hardware** (no software can fix it)) | [V ARMV7M-ARM-DDI0403E C1.6.5; V TRM-RKNANOD-V1.0 ch7.1.1] | ARMV7M-ARM-DDI0403E |
| F.120207-7 | Core B's debug port (CAL-JTAG) reaches GPIO2_12/13 only when muxed (reset value 0 = GPIO); those pads carry the DAC's I2C | [V TRM-RKNANOD-V1.0 table 6-2] | TRM-RKNANOD-V1.0 |
| F.120207-8 | FPB remapping is of no use on this chip (code runs from RAM; the FPB remaps only code-region literal and instruction fetches into a fixed SRAM window) | [V CM3-TRM-r2p0-DDI0337 FPB chapter; D] | CM3-TRM-r2p0-DDI0337 |
| F.120207-9 | A Cortex-M3 erratum concerns debug state across resets | [V ARM-CM3-ERRATA erratum 1320266] | ARM-CM3-ERRATA |
| F.B30106-1 | With DEMCR.TRCENA = 0, "whether the processor ignores writes to the DWT unit is IMPLEMENTATION DEFINED", and clearing TRCENA "might not stop all events" | [V ARMV7M-ARM-DDI0403E C1.6.5] | ARMV7M-ARM-DDI0403E |
| F.B30106-2 | "A write to FP_CTRL with KEY set to zero is ignored": a literal write of 0 leaves the FPB enabled | [V ARMV7M-ARM-DDI0403E C1.11.3] | ARMV7M-ARM-DDI0403E |
| F.B30106-3 | Today the kernel's entry writes DEMCR = TRCENA, then, where the unit answers, clears every DWT_FUNCTIONn; no file references FP_CTRL or FP_COMPn (**MUNIX, fixed in main (9b1920e; M-195)**) | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:82-85; grep for FP_CTRL/FP_COMP: no hit] | MUNIX@8e4d7b4 |
| F.B30106-4 | MUNIX's code runs at 0x0305xxxx, inside the Cortex-M3 code region (below 0x20000000), so FPB comparators can match its instruction addresses; a breakpoint match with no debugger and monitor mode off escalates to a HardFault | [V ARMV7M-ARM-DDI0403E C1.11, B1.5; V MUNIX@8e4d7b4 soc/rknanod/soc.toml] | ARMV7M-ARM-DDI0403E |

## 3. Derivation
**Claim 1: clearing force_jtag early is mainly functional.** GPIO2_15 is the panel reset; while force_jtag = 1 the pad belongs to the debug
port, so driving it as reset fights the debug function and any probe. Clearing before the panel reset pulse is required by B3.01.05 [D].

**Claim 2: the security gain is small but real.** The clear closes live attachment to a running (possibly hung) player with RAM contents:
after it GPIO2_14/15 are GPIOs for the rest of the run; it does not close the reset-time halt (F.120207-6), which no firmware can prevent [D] (**hardware** (no software can fix it)).

**Claim 3: the debug units must be cleared in one order, and the FPB needs its key.** (a) TRCENA first: if DWT writes are ignored while
TRCENA = 0 (F.B30106-1), "clear DEMCR, then the DWT" leaves planted DWT functions that wake when our own tripwires later set TRCENA (**MUNIX, fixed in main (at 8e4d7b4)**). So DEMCR
is written as TRCENA alone (which clears MON_EN and every VC_* bit in the same write), then the DWT functions are cleared. (b) FPB: each
FP_COMPn is cleared, then FP_CTRL is written with KEY = 1 and ENABLE = 0 (F.B30106-2); a write of 0 would be ignored. (c) A read-back proves the clear only if it also reads something non-zero, because an absent, unpowered or unclocked unit reads 0 (REC:T22, REC:T35; the debug units sit in core A's private space, so the core-B stall case does not arise here):
DEMCR must read TRCENA = 1, DWT_CTRL.NUMCOMP and FP_CTRL.NUM_CODE must be non-zero (the unit answers), and then every DWT_FUNCTIONn, FP_CTRL.ENABLE
and FP_COMPn.ENABLE must read 0 [D]. Breaks if: a unit is absent (an emulator) — then the
read-back shows it and the step is skipped, as today's code does for the DWT.

**Claim 4: why the FPB matters here.** Debug registers survive a system reset (F.120207-4), the FPB can match MUNIX's instruction addresses
(F.B30106-4), and a match without a debugger is a HardFault. A comparator planted by a previous image or by hostile native code therefore
survives into MUNIX as a fault trigger at a chosen address, i.e. a crash loop that no store on flash explains, until the next power-on [D] (**MUNIX, fixed in main (9b1920e; M-195)**).

The DWT case is the same for watchpoints: a stale comparator would fire or mask our own null-store watch and guard bands (C2.07.04).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120207-1 | Clear force_jtag in the entry steps of every product image, before GPIO2_14/15 are driven (B3.01.07 E5); never set it again, also not in fault or watchdog paths | F.120207-1..3; Claim 1, 2 | 0 · ≈ 12 B · ≈ 6 cycles · 0 | debug port live on a running player; panel pin fight | SETTLED (forced by F.120207-1) |
| R.120207-2 | At boot, before our own tripwires: (1) DEMCR = TRCENA only; (2) DWT_FUNCTIONn = 0 for all n; (3) FP_COMPn = 0 for all n, then FP_CTRL = 0x00000002; (4) read back, skip a unit that does not answer | Claim 3, 4; F.B30106-1/2 | 0 · ≈ 60 B · ≈ 40 stores + reads ≈ 1 µs at 48 MHz · 0 | planted watchpoints or breakpoints survive into MUNIX | SETTLED (forced by F.B30106-1, F.B30106-2) |
| R.120207-3 | Never mux core B's debug port (GPIO2_12/13) in a product | F.120207-7 | 0 | the DAC's I2C lost | SETTLED (forced by F.120207-7) |
| R.120207-4 | Never drive GPIO2_14 low while force_jtag = 1 | F.120207-1 | 0 | an unintended debug-port state | WORKING |
| R.120207-5 | Development images may keep the debug port only through a builder option that marks the image | Claim 2 | 0 · builder check | a debug-open image shipped unmarked | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120207-1 | probe attached while MUNIX runs | after the clear GPIO2_14/15 are GPIOs; GPIO2_15 driven as the panel reset fights the probe's TCK (series resistors normally limit the current [U]) | T.B3.208-M |
| E.120207-2 | a hostile native app sets DWT comparators or force_jtag | cleared again at the next boot; native apps from storage do not start today (only VM apps do) | T.B3.209-E |
| E.B30106-1 | a previous image left an FPB comparator enabled on a MUNIX instruction address | cleared by R.120207-2 step 3 before the address can execute | T.B3.209-E |

## 6. Optimisations
None: ≈ 40 stores and reads once per boot; nothing to gain.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30106-1 | the debug units' state | a planted or stale comparator surviving a system reset (**MUNIX, fixed in main (9b1920e; M-195)**) | read-back in R.120207-2 step 4 | cleared at boot; a power-on clears everything | R.120207-2 |

## 8. Protection and security
K7 with a probe and a reset controls the chip regardless (F.120207-6; **hardware** (no software can fix it)); owner-facing wording says so (an open decision on that wording). The boot clear removes
persistence of planted debug state across a system reset (a fault trigger or a silent watchpoint), which matters for attacker classes that gain native code
once (K3) and want it to survive a reboot. See C11.01.01 and C11.01.05.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Which debug state survives SYSRESETREQ alone (AIRCR = 0x05FA0004) | T.B3.201-W (canary, with DWT_COMP0, FP_COMP2 and DEMCR set; device shortlist R2) | DWT_COMP and FP_COMP kept, DEMCR kept | all cleared | F.120207-4's mark |
| Probe on the pads with GPIO2_15 driven | T.B3.208-M: series resistance and current with a probe attached and the panel reset toggling | current within pad limits | above limits | E.120207-1 |
| Planted FPB comparator across a reset in the emulator | T.B3.209-E | cleared by the boot step; no fault | HardFault at the planted address | R.120207-2 step 3 |

## 10. Cross-links
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](02-entry-hygiene.md) — the rest of the first stores.
- [B3.01.05 Parallel start: panel and storage together](05-parallel-start.md) — the panel reset that needs force_jtag = 0 first.
- [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../../chip/01-cortex-m3-cores/10-debug-units.md) — the units' registers (their home).
- [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../../chip/06-grf/04-inter-con0.md) — force_jtag and noc_remap bits.
- C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins — the attacker view of the debug port.
- C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching — persistence as a security property.
- C2.07.04 The DWT budget: four comparators, five wishes — the kernel's own tripwires armed after the clear.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch4, ch7.1.1, tables 6-1, 6-2); ARMV7M-ARM-DDI0403E (B1.5, C1.6.5, C1.11, C1.11.3); CM3-TRM-r2p0-DDI0337 (ch6.2, FPB,
p. 8-24/8-25); ARM-CM3-ERRATA (erratum 1320266); AP30-LOADER-STUDY; AP30-STOCK-FW; AP30-RECOVERY-RECORDS (REC:T32);
MUNIX@8e4d7b4 (boards/ap30/base/board.c, soc/rknanod/system/system.c, soc/rknanod/soc.toml).
