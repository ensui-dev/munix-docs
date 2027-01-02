# B0.00.04 Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation

> B0.00.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: for every hardware resource, who sets it up first today, who should, which door operation sets it up again while running, what
does the kernel decide about it, and what stays an ordinary kernel operation?
Answer: the table in § 3. In one line each: first set-up moves from the kernel (and the doubled first-stage work) into the start-up;
every re-set-up is a door operation the start-up also uses; the kernel decides from stated needs and keeps only hot-path operations and the
panic silence; namix states needs and holds policies. A project decision confirmed this split for every run-time managed resource (clock, power
domains, RAM banks, backlight, USB, core B, screen). Three rows are open project decisions: card identification behind the door or in the driver
(an open decision, recommended: the driver), chip command sequences as data (an open decision, recommended: yes), and the DAC-mode switch lines (an open decision). Status: split
settled; rows WORKING. The same table from the kernel's side is C1.00.06; the owner index is R3.00.16.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B00004-1 | Today the first stage sets the clock, the time base, DMAC1 and the storage host; the kernel sets the clock and the time base again, does the pin start-up and arms the watchdog; the player re-initialises DMAC1, identifies the card again and starts core B, the ACODEC PLL, the DAC and the panel | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:122-141, soc/rknanod/system/system.c:73-114, products/ap30-player/main.c:1133-1148, services/player/player.c] | MUNIX@8e4d7b4 |
| F.B00004-2 | An access to core-B memory or the mailbox with PD_HIGH off does not hang: reads return 0 and stores are lost; a store to an APB block with its pclk gated is lost. With PD_HIGH on and `hclk_cal_core` gated an earlier run hung and later runs did not test it, so that case may stall | [M REC:T35 7/7 (PD_HIGH off only), REC:T22; M REC:M3 run 2] | AP30-RECOVERY-RECORDS |

## 3. Derivation
**Claim 1: the column rule.** A resource's *first set-up* belongs to the start-up (it runs once before the kernel); its *re-set-up*
(the same kind of register sequence at run time) is a door operation, which the start-up calls for the first set-up too; the *decision*
about its run-time state is a kernel service computed from needs; the *operation* (per transfer, per toggle, per event) is a kernel driver
function; a *policy* (values a product chooses) belongs to the firmware [D].

**Claim 2: every owner proves its step by a non-zero read-back.** Because a missing power-on or clock makes a block read as zeros and drop
stores silently (F.B00004-2), "no error" proves nothing: each first set-up and each door operation confirms itself by reading back a value
that is non-zero only when the step took effect (a status bit, a known identity register, the value just written) [D].

| Resource | Today (first set-up) | Proposed first set-up | Re-set-up → door op | Kernel decides | Kernel operation | Firmware (namix) |
|---|---|---|---|---|---|---|
| System PLL, dividers, SRAM response bits | ROM slow → loader 48 MHz → first stage 200 MHz → **kernel 200 MHz again** | start-up via DOOR-1 (first point of T-144) (B3.02.01) | DOOR-1 regime, DOOR-2 divider | clock handler from needs (C4.01.01) | read-back check | states needs only |
| ACODEC PLL | player per rate | — (first use is at run time) | DOOR-3 | rate choice (C7.06.02) | — | gapless / pre-open policy |
| Core-B divider + HIGHRAM response bits | player at core-B start | parked divider in DOOR-1's first call | inside DOOR-4 | core-B operating point (C4.01.03) | — | — |
| PD_HIGH | on at power-on; nobody until the player | start-up: defined off (B3.02.02) | inside DOOR-4 | PD_HIGH policy (C4.02.08) | — | — |
| PD_LOGIC sleep, PD_PMU | unused / always on | nobody | — | power states (C4.05) | — | — |
| SYSRAM0/1 | loader + start code: sections and bss; nothing clears the rest | start-up zeroes the handed-out ranges; gates by the build map (B3.02.03) | DOOR-11 (gate a macro) | RAM bank gating (C4.02.12), memory manager | — | gives memory back |
| PMU-SRAM | kept; the kernel writes the system record | start-up owns its attempt pair only (the hand-over record lives in the start stage's RAM, address in r0) | — | each owner validates its region; the kernel writes the two breadcrumb copies | — | its stores validate themselves |
| HIGHRAM0/1 | player's core-B load | — | inside DOOR-4 | dispatcher placement (C3.06.07) | — | codec/DSP modules it chooses (its budget) |
| Boot ROM, remap | ROM at 0, readable | leave readable; remap never set | — | — | — | — |
| POWERHOLD | loader, then the kernel | start-up (first store) (B3.02.04) | — | power-off decision | drop at power-off | auto power-off policy |
| force_jtag | kernel | start-up (entry step, before GPIO2_14/15 are driven; B3.01.07 E5) | never set again | — | — | — |
| Amp, mute, DAC supply, source select | kernel board start, then the player | start-up safe levels + reset teardown | DAC supply: DOOR-13 | volume limit mechanism (C7.09.02) | amp/mute levels, DAC register writes on level change | start cap 81, levels |
| Bluetooth power + UART1 pads | kernel (after the loader's text) | start-up off, pads low | DOOR-14, DOOR-10 | link state (C9.05.04) | protocol | Bluetooth level, return after DAC mode |
| Other pin mux (LCD, SD, I2C, I2S, detects) | drivers at first use | start-up pin table | DOOR-10 (function changes) | each driver requests | level toggles | — |
| DMAC1 | first stage, **kernel again** | start-up once + reset teardown (B3.02.05) | — | — | channel arming (hot path) | — |
| DMAC2, SFC, EBC | held by DMAC1 init | start-up holds, SFC/EBC gated | DMAC2 inside DOOR-4 | — | — | — |
| USB core + PHY | untouched at start; started on VBUS | start-up: core reset + PHY suspend | DOOR-6 | USB session (C9.02.04) | endpoints, classes | USB pauses apps |
| Internal SD NAND host + card | ROM, loader, first stage, **kernel again** | start-up once, card live in TRAN (B3.02.06) | DOOR-5 (host, resident) | block layer (C6.01) | card commands; identification for recovery (the card-identification decision) | its stores |
| microSD host | loader leaves reset values; kernel on insertion | — | DOOR-5 | card slot service | identification, commands | — |
| NVIC, VTOR, SysTick, SHCSR, DWT/FPB | loader (partly), first stage, kernel again | start-up (B3.02.07) | — | priorities, enables | per-line enables, the kernel's watches | — |
| Watchdog | kernel, last | start-up arms early (B3.02.08) | re-arm inside DOOR-1 | period, health checks (C10.04.01) | kick | — |
| TIMER1 / TIMER0 | first stage, **kernel restarts TIMER1** | start-up once | — | — | deadlines | — |
| Core B (reset, start, vectors, control block) | held at power-on; the player starts it | start-up: held + PD_HIGH off (B3.02.09) | DOOR-4 (start / stop / hold) | kill, restart bound (C3.06.08) | READY wait, mailbox | — |
| Panel | kernel panel task (251 ms) | start-up: reset low + t₀ (B3.02.10) | DOOR-7 (VOP), DOOR-8 (sequences) | display service (C8.01) | command/data stores, frames | boot screen hook, screen time |
| Backlight / PWM block | kernel | start-up low | DOOR-12 (block), DOOR-10 (mux) | kernel-owned limiter (C8.02.04) | duty | brightness choice |
| I2C buses (RTC, DAC) | recovery only after errors | start-up recovers once | DOOR-9 | — | transfers | — |
| SAR-ADC (gates, reset, converter clock, power bit) | loader starts it (1 MHz, 10 ms); kernel input service restarts it, also when it stops answering | start-up via DOOR-17 when it first needs a sample (battery or keys) (B5.01.18) | DOOR-17 restart (a converter that stopped answering) | input and battery services decide when | conversions (channel, start, flag) | — |
| SAR-ADC reference (GRF_VREF_CON) | loader writes it; nobody in MUNIX | nobody (the loader's value is kept) | none until something needs it | — | — | — |
| DAC registers | player | — | DOOR-8 sequences (an open decision) or driver | — | rate-dependent set-up (driver) | EQ presets |
| USB-audio path (the second audio chip) | untouched | untouched | DOOR-10 (future, the DAC-mode exception) | DAC-mode hand-over (C9) | — | DAC-mode hearing policy |
| Planned reboot, loader request | reboot function (no DMA stop at munix@8e4d7b4; **MUNIX, fixed in main (e578cf4; M-215)**) | — | DOOR-15 with teardown (B3.02.11) | when to reboot (C10) | panic path inline | — |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B00004-1 | Every resource has exactly one first set-up owner (the start-up), at most one door operation for re-set-up, one deciding kernel service and its operations, as in § 3 | Claim 1 | 0 | two owners of one resource; set-up in the kernel | SETTLED (split); WORKING (rows) |
| R.B00004-2 | A resource not in the table is not set up by anybody until a row is added (no silent owner) | completeness | 0 | an unowned block with a live reset state | WORKING |
| R.B00004-3 | Every set-up step, first or again, is confirmed by reading back a value that is non-zero only if the step took effect | Claim 2; F.B00004-2 | 1-2 APB reads per step | a step that silently did nothing (block unpowered or unclocked) taken as done | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B00004-1 | A door operation writes a block whose clock a stray write gated | the non-zero read-back fails → the operation returns an error; nothing hangs (F.B00004-2) | T.B0.003-E |

## 6. Optimisations
None: see the per-resource documents.

## 7. Corruption modes
None: see B5.00.03 (register ownership and its audit).

## 8. Protection and security
One owner per resource is what makes the audit meaningful: a register that changed without its owner's call is a stray writer (B5.00.03).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Card identification: door or driver | — (open decision) | driver (recommended) | — | the storage row |
| Chip sequences as data | — (open decision) | yes (recommended) | — | the DAC and panel rows |
| DAC-mode switch lines | — (open decision: the DAC-mode exception) | — | — | the USB-audio row |
| A set-up step on a gated block fails its read-back (emulator) | T.B0.003-E | error returned | "success" | R.B00004-3 |

## 10. Cross-links
- C1.00.06 Block ownership table — the same split from the kernel's interfaces.
- R3.00.16 Owner index — the generated index of owners across all parts.
- [B3.02.01 First clock set-up: from the ROM's crystal and the loader's 48 MHz to the first operating point](../04-first-set-up/01-clocks.md) — the first row in detail; the other B3.02 documents follow the table's order.
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../07-door-operations/01-clk-regime-and-operating-points.md) — the door operations, one document each.
- [B5.00.02 Decision in C, mechanics in B: the pattern for every hardware resource managed at run time](../06-setup-door/02-decision-in-c-mechanics-in-b.md) — the pattern behind the columns.

## 11. Sources
### Public sources
MUNIX@8e4d7b4; AP30-RECOVERY-RECORDS (REC:T22, REC:T35).
