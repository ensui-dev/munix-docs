# B0.00.02 The state the reset, the ROM and the stock loader leave: the start stage's input

> B0.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Question: what state does the chip reach, per resource, by the time the start stage's first instruction runs, after each kind of reset?
Answer: after a **power-on** (and a watchdog reset for the blocks it resets) the chip's reset state gives every clock on and every block
released but core B, PD_HIGH powered, all pins GPIO inputs with the board's safe pulls, force_jtag on, the 24 MHz crystal. The **ROM** adds
only: core divider /1, APLL still slow, its variables at 0x03050000-0x0305005F, and the first loader stage read to 0x03000000. The **stock
loader** adds: APLL 48 MHz (no lock check), pclk 24 MHz, POWERHOLD high, UART1 transmit on the Bluetooth module's receive line, the SAR-ADC
started, the internal card identified in 1-bit at 24 MHz and left selected, MUNIX's first stage copied in, NVIC lines disabled with pending
bits kept, PRIMASK clear, VTOR on the image. It writes **no** power-domain, watchdog, DMA, USB or other pin register, does not clear
force_jtag and never checks card busy. After a **SYSRESETREQ** all of that lands on top of whatever the previous run left running. The
start stage's work is exactly the difference between this input and the state the kernel needs (B0.00.04). Status: facts settled by
reading the loader and the ROM; the table is WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B00002-1 | Power-on reset: CRU "all gates on, all soft resets released" except core B's (`cal_core` = 1); PD_HIGH powered; GRF: pins GPIO inputs with pad pulls, force_jtag = 1, remap = 0, SRAM response bits 0 | [V TRM-RKNANOD-V1.0 ch3.7, ch4, ch5.4; M REC:R0] | TRM-RKNANOD-V1.0 |
| F.B00002-2 | The pads' pulls give the board its safe state with no software: POWERHOLD low (power follows the key or VBUS), mute high, DAC supply off, amp off, Bluetooth off, backlight dark, source select away from the SoC path, the USB switch on the SoC | [V prelim DS-RKNANOD-V1.8 pulls; M REC:M7b, REC:M7a, REC:M4, REC:M5] | DS-RKNANOD-V1.8 |
| F.B00002-3 | The ROM: 16 KiB at address 0 (remap 0), ≈ 5.3 KiB used; its reset path stores 24 (MHz) at 0x03050000 and 0 at +4, leaves the APLL in slow mode and writes CLKSEL0[3:0] = 0; it reads no GPIO, button or PMU register; boot order SPI NOR → SPI NAND → internal flash → microSD → MaskROM USB; it loads every loader stage to 0x03000000 and records the boot device at 0x03050004 and the loader copy's sector at 0x03050008 | [V AP30-LOADER-STUDY § boot ROM dump] | AP30-LOADER-STUDY |
| F.B00002-4 | Loader stage A: clears SHCSR, stops SysTick, disables every NVIC line; APLL 48 MHz (REFDIV 1, FBDIV 32, POSTDIV 4 × 4, VCO 768 MHz), pclk /2, fixed 1 ms, lock bit never read; returns to the ROM | [V AP30-LOADER-STUDY § hardware bring-up] | AP30-LOADER-STUDY |
| F.B00002-5 | Loader stage C: SAR-ADC started (10 ms); SPI-flash probe (EMMC D4-D7 muxed to the SFC meanwhile); internal card identified at 375 kHz then 24 MHz, 1-bit, interrupt-driven PIO, no clock gates or resets opened, waits without timeout, CMD0 sent without a busy check; POWERHOLD (GPIO2_A6) output high; UART1A TX on GPIO2_C0 with a banner and one line per SD command; the button check; the slot choice; MUNIX's first stage copied one sector per command, its bss zeroed byte by byte; a reset pulse that does not reset the EMMC host | [V AP30-LOADER-STUDY § main flow, § hardware bring-up] | AP30-LOADER-STUDY |
| F.B00002-6 | Handed to the image by the loader: GPIO2_A6 (POWERHOLD) output high; GPIO2_C0 UART1A TX; the EMMC pins and EMMC_RSTN in their function; no other pin, pull or direction changed from reset; USB untouched; PRIMASK 0; SHCSR 0; SysTick off; every NVIC line disabled, pending bits possibly set; VTOR = the image table; APLL 48 MHz (VCO 768 MHz), pclk /2; REG3 = 0x18DF or 0x18CF (0x18EF after a failed FW2 try); no power-domain, watchdog or LDO register written; no watchdog running | [V AP30-LOADER-STUDY § handed to the image] | AP30-LOADER-STUDY |
| F.B00002-7 | The loader's RAM during the load: 0x0304A000-0x0304E493 (code, data), 0x03088000-0x030880E7 (variables), ≈ 0x0308F800-0x0308FFFF (stack); in USB mode also 0x030880E8-0x03088173 and a buffer from 0x03088174 that can overflow into PMU-SRAM (**original Hidizs firmware**) (⚠ **Can make the player unusable until reset:** a loader USB-mode request longer than the loader's buffer, about 62 sectors or more, overwrites its live stack and wedges it; holding Power for about 8 s restarts the player; send at most 16 sectors per command); nothing of the loader stays resident: all RAM is free for the image | [V AP30-LOADER-STUDY § handed to the image] | AP30-LOADER-STUDY |
| F.B00002-8 | SYSRESETREQ resets neither the peripheral blocks (GPIO0's interrupt polarity included) nor core B, and a DMAC1 channel runs on (measured, REC:T39); that it leaves the CRU too is inferred from a failed reboot and from stock restoring clocks and soft resets before its reboot (that restore leaves out the USB PHY: stock's reboot into loader USB mode leaves the PHY suspended and the loader invisible on USB, a stock defect; a canary test for the CRU is queued); the global soft reset keeps GRF and GPIO; measured across SYSRESETREQ, the global soft reset and the watchdog: the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 are kept; the watchdog and the global soft reset clear the peripheral blocks and hold core B, keeping the GRF's spare field and GPIO0's interrupt polarity (REC:T39); the watchdog's effect on GPIO0/1 levels and the CRU is unmeasured | [M REC:T39; D from REC:M13a; V TRM-RKNANOD-V1.0 fig 3-5; M REC:T40; V AP30-STOCK-FW + M device V1.8.3, 3 of 3 (stock PHY defect); U] | A2.00.12 |
| F.B00002-10 | After a power-on the USB PHY's GRF controls read USBPHY_CON0 0x8518, CON1 0xE007, CON2 0x02A7, CON3 0x0200, CON6 0x0005, UOC_CON1 0, UOC_CON2 0x0008 (ID pull-up on); four differ from the TRM's reset values, and the loader's USB needs UOC_CON2 bit 3 = 1 | [M REC:T40] | A2.06.05 |
| F.B00002-9 | PMU-SRAM survives the watchdog reset and SYSRESETREQ and is lost at power-off; SYSRAM cells keep their contents over every reset but power loss | [M REC:M2, REC:M5b; D] | AP30-RECOVERY-RECORDS |
| F.B00002-11 | Reset to first-stage entry ≤ 0.42 s in one device run; the 51-run median of a restart gives 0.28-0.38 s | [M; D] | AP30-EMU-TIMELINE-2026-12 |

## 3. Derivation
### 3.1 The input, per resource and per reset kind
| Resource | After power-on + ROM + loader | After SYSRESETREQ (no teardown) + ROM + loader | After a MUNIX planned reboot (teardown) + ROM + loader |
|---|---|---|---|
| APLL / core clock | 48 MHz, VCO 768, lock unchecked; core divider /1 (ROM); pclk 24 | 48 MHz reprogrammed over the old run's dividers (the loader never writes CLKSEL0) | 48 MHz, dividers at reset values (restored by the teardown) |
| SRAM response bits | 0 | as the old run left them (0 on T-144; set on the 200 MHz way back) | 0 |
| PD_HIGH, core B | powered; core B held | as left: core B may run, DMAC2 may be active | PD_HIGH as left, core B held (teardown step 3) |
| Gates and resets | all on / released but core B | as the old run left them | reset values |
| DMAC1, I2S, SFC, EBC | reset, idle | may be running | stopped |
| USB core + PHY | power-on values (PHY not suspended; ID pull-up on, F.B00002-10) | as left | PHY controls at their power-on values |
| Watchdog, timers | off; timers stopped | watchdog state unmeasured; timer block as left | as left by the teardown (timers running) |
| Pins | pulls (safe); POWERHOLD high; UART1 TX on the Bluetooth line; EMMC pins | the old run's levels and muxes (amp may be on), plus POWERHOLD and the UART pin | safe levels from the teardown, plus POWERHOLD and the UART pin |
| force_jtag | 1 | 0 (the old run cleared it) | 0 |
| Internal card | identified, 1-bit 24 MHz, selected (TRAN) | the same; a write in flight may have been reset by the loader's CMD0 | the same; the teardown waited for busy |
| microSD host | reset values | as left | as left |
| NVIC, SysTick, SHCSR, VTOR | lines disabled, pending bits possibly set; SysTick off; SHCSR 0; VTOR = image | same, with stale pending bits of still-running blocks | same |
| DWT, FPB | DWT functions 0; FPB at its power-on state | DWT comparators kept; FPB not reset | same as SYSRESETREQ |
| RAM | SYSRAM random; PMU-SRAM random; the first stage loaded | the old run's bytes everywhere not loaded; PMU-SRAM kept | same |
| REG3 marker | 0x18DF / 0x18CF | same (or 0x18EF after a failed FW2 try) | same |
| Time | ≤ 0.42 s since the press | ≈ 0.3-0.4 s of loader time with the old state live | ≈ 0.3-0.4 s with a quiet system |

**Claim 1: the start stage is the difference.** Whatever the kernel needs and the table does not give, in every column, is start-up work:
a chosen clock point with the lock confirmed; PD_HIGH off and core B held; the unused blocks held and gated; masters stopped; the USB core
held and its PHY suspended; the watchdog armed; TIMER1 started as the origin; the whole pin table with silence first; force_jtag cleared;
the card at 4-bit high speed with its facts known; NVIC un-pended; DWT and FPB cleared; VTOR on the kernel's table; the handed-out RAM
zeroed; the panel's reset begun; the record written. The column "after SYSRESETREQ" is the hardest and sets the rules: write every
register relied on, never assume reset values (B3.02.01-B3.02.10) [D].

**Claim 2: what the start stage can trust.** From the loader only POWERHOLD, the loaded sections and the boot marker; everything else is
re-established (the loader relies on the ROM and reset state, and after a SYSRESETREQ neither holds) [D from F.B00002-5/6/8].

**Claim 3: the ROM's real contribution is its reset behaviour.** It leaves everything clocked and released but core B, PD_HIGH on and the
board safe by its pulls: hardware set-up no code can damage. It is complete for "the board is safe and every block is reachable", and
contributes nothing MUNIX chooses (B1.00.02) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B00002-1 | The start stage trusts from the loader only POWERHOLD, the loaded sections and the boot marker; it writes every other register it relies on | Claim 2 | ≈ the start stage's size | a boot that works only after a power-on | WORKING |
| R.B00002-2 | The start stage is specified as the difference between § 3.1's worst column and the kernel's needs; a resource not in the difference is not touched | Claim 1 | 0 | start-up work left for the kernel, or work done twice | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B00002-1 | The ROM booted from the microSD because the internal loader area failed | the first stage reads the ROM's words at 0x03050000/04/08 before loading over them and records the boot device | T.S1-01 |
| E.B00002-2 | VBUS present at boot | the loader adds its ≈ 500-sample key check; a ≈ 2 s full-speed USB burst of unknown source appears first | T.12.013-B |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B00002-1 | The first stage copies the ROM's words at 0x03050000-0B into the record before loading the kernel | the boot device known (E.B00002-1) | ≈ 12 B code | B4.00.01 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B00002-1 | the first stage's bytes in RAM | a DMA channel of the previous run writing while the first stage is loaded | the first stage's self-check | other slot / reboot | the teardown before every reset MUNIX causes (B3.02.11) |
| C.B00002-2 | an internal-flash block in flight | the loader's CMD0 after a watchdog reset or power loss during a write | store CRCs | store recovery | the teardown waits for busy before every reset MUNIX causes (B3.02.11); only an own loader can add the busy check (B2.00.08) |

## 8. Protection and security
The loader prints its banner (build date, version, boot device) into the Bluetooth module's receive line on every boot; the loader area is
hidden from the file layer only. The ROM authenticates nothing; the only immutable code is the ROM (B1.00.01).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Clock registers at first-stage entry | T.S1-06 | CLKSEL0[3:0] = 0, APLL 48 MHz normal | other | § 3.1 row 1 |
| The ROM's words at first-stage entry | T.S1-01 | 24 or 48 / 2 / 64 on a normal boot | other | O.B00002-1 |
| SYSRESETREQ really a system reset? (canary; the GRF part answered: kept, REC:T40) | T.B3.019-W (CRU part) | CRU canary kept, core restarted | canary cleared | § 3.1 column 2 |
| The watchdog and GPIO0/1, CRU (GRF, pin functions, GPIO2 levels, SYS_REG0-2: kept, REC:T40) | T.S1-03 (narrowed) | reset | kept | the watchdog column (not in the table until GPIO0/1 and the CRU are measured) |

## 10. Cross-links
- [B1.00.02 The mask ROM as a start-up place: what it can do, what depending on it costs](../01-mask-rom/02-rom-as-a-place.md) — what the ROM can and cannot contribute.
- [B2.00.01 The stock loader as a function, and the state it leaves](../02-loader/01-loader-as-a-function.md) — the loader's behaviour in full.
- [B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step](../03-start-stage/07-bring-up-order.md) — the start stage's steps with owners.
- [B0.00.04 Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation](04-who-sets-up-what.md) — the resulting split per resource.
- [A2.00.12 Reset survival matrix](../../chip/00-overview/12-reset-survival-matrix.md) — what survives which reset, per block.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch3.7, ch4, ch5.4, fig 3-5); DS-RKNANOD-V1.8 [V prelim]; AP30-LOADER-STUDY (main flow, hardware bring-up, handed to the
image, boot ROM dump); AP30-RECOVERY-RECORDS (REC:R0, REC:M2, REC:M4, REC:M5, REC:M5b, REC:M7a, REC:M7b, REC:M13a, REC:T40, REC:T39); AP30-EMU-TIMELINE-2026-12.
