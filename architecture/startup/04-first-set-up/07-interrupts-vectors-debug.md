# B3.02.07 First set-up of interrupts, vectors and debug units: NVIC, VTOR, SysTick, SHCSR, DWT and FPB at hand-over

> B3.02.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: who puts core A's exception machinery into a known state before the kernel, and what must the debug units look like at
hand-over?
Answer: the ROM enters each stage through a trampoline; the stock loader clears SHCSR and SysTick, disables every NVIC line **but keeps
the pending bits**, leaves PRIMASK clear, sets VTOR to the image's table and jumps with the "clear active" AIRCR bit that the architecture
reserves for debug. The start-up owns the rest of the entry hygiene: interrupts masked, every line disabled **and** un-pended, SysTick off,
SHCSR cleared, the debug monitor and vector catch off, every DWT function off, the FPB disabled with its key, VTOR set to the kernel's
table; all recorded. The kernel verifies a handful of registers and owns everything after (priorities, enables, its own watch units).
Today the first stage does the NVIC part, the kernel repeats it and clears the DWT functions, and at munix@8e4d7b4 **nobody cleared the FPB**, so breakpoints
planted by a previous run survived a system reset into MUNIX (**MUNIX, fixed in main (9b1920e; M-195)**). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30207-1 | The ROM's trampoline sets VTOR to the stage, takes SP and PC from its first words, passes the base in r0, and on return restores VTOR = 0 | [V AP30-LOADER-STUDY § boot ROM trampoline] | AP30-LOADER-STUDY |
| F.B30207-2 | The loader's jump: NVIC lines disabled, pending bits not cleared, VTOR = the image table, AIRCR written with VECTCLRACTIVE, SP/PC from the table; PRIMASK 0; SHCSR 0; SysTick off | [V AP30-LOADER-STUDY § jump] | AP30-LOADER-STUDY |
| F.B30207-3 | VECTCLRACTIVE is for debug use; its effect on a running system outside debug state is UNPREDICTABLE | [V ARMV7M-ARM-DDI0403E B3.2.6] | ARMV7M-ARM-DDI0403E |
| F.B30207-4 | Today's first stage: SysTick off, all NVIC lines disabled and un-pended, SHCSR 0, VTOR = its own table; at the hand-over interrupts off, VTOR = 0x03004000, MSP from the kernel's table, interrupts on, branch | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:88-107, :125-127] | MUNIX@8e4d7b4 |
| F.B30207-5 | Today's kernel entry repeats SysTick 0, SHCSR 0, NVIC disable and un-pend; sets DEMCR = TRCENA, then turns every DWT function off; arms its null-store watch; never writes VTOR (the boot table at 0x03004000 is the kernel's own) | [V MUNIX@8e4d7b4 soc/rknanod/system/system.c:73-86, arch/armv7m/src/port.c:101-105] | MUNIX@8e4d7b4 |
| F.B30207-6 | At munix@8e4d7b4 no file references FP_CTRL or FP_COMPn: the FPB is never cleared (**MUNIX, fixed in main (9b1920e; M-195)**) | [V MUNIX@8e4d7b4 (search)] | MUNIX@8e4d7b4 |
| F.B30207-7 | DEMCR and the DWT function registers read 0 at entry after a power-on and after the loader's reset command (AIRCR = 0x05FA0007, VECTRESET + SYSRESETREQ, possibly a core-local reset); under SYSRESETREQ alone, as MUNIX writes it, not measured (B3.01.06 F.120207-4); DWT comparator values are kept; the FPB is not reset by a system reset | [M REC:T32; V CM3-TRM-r2p0-DDI0337 ch6] | CM3-TRM-r2p0-DDI0337 |
| F.B30207-8 | With DEMCR.TRCENA = 0, whether writes to the DWT are ignored is IMPLEMENTATION DEFINED, and clearing TRCENA might not stop all events | [V ARMV7M-ARM-DDI0403E C1.6.5] | ARMV7M-ARM-DDI0403E |
| F.B30207-9 | A write to FP_CTRL with KEY (bit 1) = 0 is ignored; disabling the FPB needs KEY = 1, ENABLE = 0 | [V ARMV7M-ARM-DDI0403E C1.11.3] | ARMV7M-ARM-DDI0403E |
| F.B30207-10 | A level interrupt of a block that kept running re-pends at once after an un-pend; a line is safe to enable only after its source is reset or cleared | [V TRM-RKNANOD-V1.0 ch2.3; D] | TRM-RKNANOD-V1.0 |
| F.B30207-11 | The live vector table after boot is at 0x03004000 (start of the kernel's data); the first stage points VTOR there before the jump and the kernel never writes VTOR | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:102] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the NVIC part of the hand-over is complete in the start-up; the kernel's repeat is redundant.** The first stage hands over with
every line disabled and un-pended, SysTick off and SHCSR clear (F.B30207-4); no reset lies between it and the kernel. The kernel verifies
(ICER/ICPR read 0: 4 words; SHCSR; SysTick CSR) instead of writing [D].

**Claim 2: debug-unit hygiene is boot-time hygiene against a previous run, so it is start-up work.** DWT comparators survive a system
reset and the FPB is not reset at all (F.B30207-7). The clearing order that cannot silently fail: (1) DEMCR = TRCENA only (monitor and
vector catch off); (2) every DWT_FUNCTIONn = 0, with TRCENA set so the writes take effect (F.B30207-8); (3) every FP_COMPn = 0, then FP_CTRL =
KEY | 0, i.e. 0x00000002 (F.B30207-9); (4) read back. About 12-20 stores, once per boot, no run-time counterpart; the kernel then arms its own
watch units as a kernel feature [D].

**Claim 3: the vector table must be the kernel's before the first exception the kernel can take.** The start-up sets VTOR to the kernel's
table (0x03004000, F.B30207-11) exactly as the loader does for the first stage; the record names the table; the kernel refuses a VTOR that
is not its own (B4.00.02) [D].

**Claim 4: what only an own loader could change here is harmless.** The loader's VECTCLRACTIVE jump (F.B30207-3) and PRIMASK 0 with
pending bits kept (F.B30207-2) are neutralised by the start-up's first instructions (interrupts masked, lines disabled and un-pended), so
they need no loader write [D].

### 3.1 State at hand-over
| Register | Value at hand-over | Kernel check |
|---|---|---|
| PRIMASK | set until the jump's final instruction; the kernel enables | — |
| NVIC ISER/ICPR | all lines disabled, none pending | ICPR read 0 |
| SysTick CSR | 0 | read |
| SHCSR | 0 | read |
| VTOR | 0x03004000 (the kernel's table) | equal |
| DEMCR | TRCENA only | MON_EN, VC_* = 0 |
| DWT_FUNCTIONn | 0 | — |
| FP_CTRL / FP_COMPn | ENABLE 0 / 0 | ENABLE 0 |
| AIRCR PRIGROUP, CCR, SHPR | untouched: the kernel's exception model sets them | — |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30207-1 | The start-up hands over with the state of § 3.1 | Claims 1-3 | ≈ 60 B · ≈ 40 stores | a stale interrupt or watchpoint | WORKING |
| R.B30207-2 | Debug clearing in the order DEMCR = TRCENA → DWT functions 0 → FP_COMPn 0 → FP_CTRL = 0x2 → read back | Claim 2; F.B30207-8/9 | ≈ 40 B | planted breakpoints survive | WORKING |
| R.B30207-3 | A line is enabled only after its source block is reset or cleared | F.B30207-10 | 0 | an interrupt storm | WORKING |
| R.B30207-4 | The kernel checks VTOR = its table and ICPR = 0 at entry, and does not repeat the hygiene | Claims 1, 3 | ≈ 20 B · 6 reads | duplicate code | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30207-1 | A previous run left FP_COMPn enabled | cleared at start-up with the key | T.B3.012-E |
| E.B30207-2 | A fault inside the start-up | the start-up's own handler → the counted path (B4.00.03) | T.B3.009-E |
| E.B30207-3 | A block left running re-pends its line right after the un-pend | the line stays disabled until its owner resets the block | — (covered by R.B30207-3) |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30207-1 | Drop the kernel's repeat of the NVIC/SysTick/SHCSR/DWT clearing | ≈ 30-60 B of kernel code | the record check | C3.01.07 | WORKING |

## 7. Corruption modes
None: these registers hold no persistent state of ours; stale state from a previous run is the input this step removes.

## 8. Protection and security
Stale DWT/FPB state left by a previous run (a hostile native app, or a debugger) is removed at the next boot (**MUNIX, fixed in main (at 8e4d7b4)**); at munix@8e4d7b4 the missing FPB clear
let planted breakpoints survive a system reset into MUNIX (F.B30207-6; **MUNIX, fixed in main (9b1920e; M-195)**).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| FPB clearing takes effect (emulator and device read-back) | T.B3.012-E | FP_CTRL.ENABLE 0, FP_COMPn 0 | still enabled | R.B30207-2 |

## 10. Cross-links
- [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../../chip/01-cortex-m3-cores/10-debug-units.md) — DWT and FPB facts.
- [A2.01.06 NVIC, priorities, masks and the system control registers](../../chip/01-cortex-m3-cores/06-nvic-and-priority.md) — lines, priorities, pending behaviour.
- [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../03-start-stage/06-debug-units-at-boot.md) — the debug window at boot and force_jtag.
- C3.01.07 Direct vectors: generated at build time, one per source; lines of loaded modules — the kernel's vector table and exception model.
- [B4.00.02 How the kernel checks the hand-over record: order, read-back, cost](../05-handover-record/02-checks-and-read-back.md) — where the kernel checks VTOR.

## 11. Sources
### Public sources
ARMV7M-ARM-DDI0403E (B3.2.6, C1.6.5, C1.11.3); CM3-TRM-r2p0-DDI0337 ch6; TRM-RKNANOD-V1.0 ch2.3; AP30-LOADER-STUDY;
AP30-RECOVERY-RECORDS (REC:T32); MUNIX@8e4d7b4.
