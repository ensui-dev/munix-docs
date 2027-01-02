# B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset

> B3.01.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what must the start stage do before anything else, given that it cannot know which reset happened or what the previous image
left running?
Answer: in its first ≈ 100 instructions, in this order: mask and un-pend interrupts; **keep POWERHOLD**; **silence** (amp enable GPIO1_4 low,
DAC supply off, Bluetooth module off with its UART pads low; GPIO2_1 to its mute level, not relied on); **capture the entry evidence** before
anything overwrites it; **stop every bus master** including the hidden ones and **hold core B and its accelerator in reset** (DMAC1 channels,
DMAC2, SFC, EBC, USB core and PHY, core B, HIFIACC); clear force_jtag and check noc_remap = 0; arm the watchdog with a start-up period;
soft-reset each peripheral before its interrupt is unmasked. Never assume any CRU, GRF, GPIO, PMU or DMAC state. This is start-up work:
every reset passes the start stage first, so the kernel does none of it; the kernel keeps only its own silence on its panic path. Status:
WORKING (the silence line on the Bluetooth path and the watchdog's effect on GPIO0/1 and the CRU are open; the GRF and GPIO2 are measured kept).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120202-1 | No reset-cause register | [V TRM-RKNANOD-V1.0 ch3.7 (absence)] | TRM-RKNANOD-V1.0 |
| F.120202-2 | After SYSRESETREQ the GRF and the peripheral blocks keep their state and core B and a DMAC1 channel keep running (measured: one register in each of twelve blocks kept, core B and the DMA copy ran on until the next start, REC:T39; the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2, REC:T40). That the CRU keeps its state is derived from a failed reboot whose likely cause was "SYSRESETREQ does not reset the CRU" and from the stock firmware's pre-reboot restore of clocks, soft resets and pins (that restore leaves out the USB PHY: stock's reboot into loader USB mode leaves the PHY suspended and the loader invisible on USB, a stock defect); whether I2S keeps clocking was not watched; MUNIX writes SYSRESETREQ alone (AIRCR key + bit 2) | [M REC:T39 (blocks, core B, DMAC1); M REC:T40 (GRF, GPIO2, SYS_REG0-2); D from REC:M13a + AP30-STOCK-FW (CRU); V AP30-STOCK-FW + M device V1.8.3, 3 of 3 (stock PHY defect); U (I2S) → T.B3.201-W] | AP30-RECOVERY-RECORDS, AP30-STOCK-FW |
| F.120202-3 | A DMAC1 channel keeps running across SYSRESETREQ (measured until the next start, 417 ms later) | [M REC:T39] | REC:T39 |
| F.120202-4 | Level interrupts stay asserted until cleared; the loader disables NVIC lines but keeps pending bits | [V TRM-RKNANOD-V1.0 ch2.3; V AP30-LOADER-STUDY] | TRM-RKNANOD-V1.0, AP30-LOADER-STUDY |
| F.120202-5 | GPIO1_4 low = amp off, speaker and wired output silent; GPIO2_1 high with GPIO1_4 high = speaker plays, headphones silent; on the Bluetooth path GPIO1_4 low is **no** mute (−52 to −60 dB passes) | [M REC:M7b, REC:T36, REC:T37B 2027-01-01] | AP30-RECOVERY-RECORDS |
| F.120202-6 | POWERHOLD = GPIO2_6; the supply enable is the OR of PLAYON, POWERHOLD and VBUS; on battery the player dies if POWERHOLD drops | [S RKNANOD-EVK-SCH22 p. 8; V AP30-STOCK-FW] | RKNANOD-EVK-SCH22 |
| F.120202-7 | force_jtag (GRF_INTER_CON0 bit 0) resets to 1: core A's debug port is on GPIO2_14/15 at every reset until cleared; GPIO2_15 is the panel reset | [V TRM-RKNANOD-V1.0 ch4] | TRM-RKNANOD-V1.0 |
| F.120202-8 | The SFC's reset is its only off switch; the EBC is a hidden bus master; after SYSRESETREQ either may still be writing into RAM | [V TRM-RKNANOD-V1.0 SFC, EBC chapters; D] | TRM-RKNANOD-V1.0 |
| F.120202-9 | The watchdog survives SYSRESETREQ: a watchdog armed by the previous image keeps counting through the ROM, the loader and into the next image (measured: it cut a loader entered by software off after ≈ 1.9 s; [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14); its TORR loads only on a counter restart | [M REC:M13a 2027-01-01, one unit; V TRM-RKNANOD-V1.0 ch20.3-20.4] | REC:M13a · TRM-RKNANOD-V1.0 |
| F.120202-10 | External chips are not reset by the SoC: an I2C slave may hold SDA, a card may be programming | [D] | — |
| F.120202-11 | A card reset (CMD0) may destroy the data contents if the card is still programming | [S SD-PLS-3.01 § 4.3] | SD-PLS-3.01 |
| F.120202-12 | Stock dumps PC/LR to UART1, the Bluetooth chip's command port, on faults | [V AP30-STOCK-FW default handler] | AP30-STOCK-FW |
| F.120202-13 | A hung core keeps its outputs driven; silence must not depend on software running | [M REC:M7b; D] | AP30-RECOVERY-RECORDS |
| F.120202-14 | Keeping the built-in pull on a safety pin while driving it against the pull costs ≈ 80 µA per pin | [V prelim DS-RKNANOD-V1.8 pull values; D] | DS-RKNANOD-V1.8 |
| F.B30102-1 | After SYSRESETREQ core B keeps running (measured, REC:T39); its reset (`cal_core`, SOFTRST3 bit 2) and HIFIACC's reset are separate CRU bits; a running core B can program DMAC2 and write HIGHRAM1 | [M REC:T39; V TRM-RKNANOD-V1.0 ch3.7] | TRM-RKNANOD-V1.0; REC:T39 |
| F.B30102-2 | The stock loader runs ≈ 0.4 s between a reset and the start stage's first instruction, changing no pin but POWERHOLD and the UART TX pad | [V AP30-LOADER-STUDY; M one device run] | AP30-LOADER-STUDY |
| F.B30102-3 | Today: the start stage masks and un-pends interrupts, clears SHCSR and sets VTOR; the kernel's entry clears SysTick, SHCSR and NVIC again, sets DEMCR.TRCENA and clears the DWT functions (no FPB), then the board start-up drives POWERHOLD, amp off, DAC supply off, Bluetooth off with pads low, backlight off and clears force_jtag; neither stops DMAC1, DMAC2, SFC, EBC, USB, core B or HIFIACC at entry (**MUNIX, partly fixed**) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:88-97, :122-127; soc/rknanod/system/system.c:74-88; boards/ap30/base/board.c:25-47] | MUNIX@8e4d7b4 |
| F.B30102-4 | Today's planned-reboot routine puts CRU, GRF and the USB PHY back to the TRM's reset values (for `GRF_UOC_CON2` that is 0, which clears the ID pull-up that is 1 after a power-on: the loader then stays invisible, REC:T40; **MUNIX, fixed in main (f475d31; M-205, M-209)**) (⚠ **Can make the player unusable until reset:** with this set, USB, loader USB mode included, stays dead until the 8 s Power hold cuts power) and clears noc_remap, but stops no DMAC1 channel and no I2S before SYSRESETREQ (since e578cf4 the planned restart stops core B and both DMA controllers: **MUNIX, fixed in main (e578cf4; M-215)**); the fault path switches the amp off, notes the code and resets | [V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/pmu.h:52-87; soc/rknanod/system/system.c:27-32] | MUNIX@8e4d7b4 |
| F.B30102-6 | A store to an APB block with its pclk gated is lost silently; core-B memory and the mailbox with PD_HIGH off (also clock off) read 0 and drop stores without hanging; with PD_HIGH on and `hclk_cal_core` gated an earlier run saw a store never complete, a case the later runs did not test | [M REC:T22, REC:T35 (PD_HIGH off only), REC:RESET-1; M REC:M3 run 2] | AP30-RECOVERY-RECORDS |
| F.B30102-5 | Model check of the core-B stop: stopping core B first and its bus masters after it holds; the reverse order races (a core still running re-arms a master) | [D TLA-MODELS-2027-01 model 3 (kill), k20 holds, k08 races] | TLA-MODELS-2027-01 |

## 3. Derivation
**Claim 1: the entry code must be correct after every reset kind.** Power-on resets everything; SYSRESETREQ keeps CRU, GRF, GPIO and the
peripherals as they were (F.120202-2); the global soft reset keeps GRF and GPIO; the watchdog keeps the GRF and GPIO2 (measured, REC:T40),
and whether it resets GPIO0/1 and the CRU is open (C-21; T.S1-03). With no cause register (F.120202-1) the code cannot branch on the kind first, so it must take actions that are safe and
sufficient for all [D]. Breaks if: a reset kind keeps a block this list does not stop (the canary test T.B3.201-W checks it).

**Claim 2: masters stop, and core B is held, before RAM is used.** After SYSRESETREQ a DMA channel (F.120202-3), the SFC or EBC
(F.120202-8), the USB core or a still-running core B with its HIFIACC and DMAC2 (F.B30102-1) may write into RAM the new image is about to
zero or load into; any RAM initialisation before they stop can be overwritten silently [D]. Order, from the model check (F.B30102-5): hold
core B (`cal_core` reset) and HIFIACC first, so no core can re-arm a master; then I2S1 transfer off, DMAC1 channel 5 suspend → disable,
every DMAC1 channel off (wait for ChEnReg = 0), DMAC2 reset, SFC reset, EBC reset, USB core soft reset with the PHY suspended; then RAM
initialisation. Breaks if: a master exists that this list misses (the TRM's bus-master list is the check).

**Claim 3: silence before anything that can make noise, and it must hold if the core hangs later.** Steps after entry (clock changes, the
pin table) can glitch; a stream left by the previous image may still run. The amp line is driven as the previous image left it through the
loader's ≈ 0.4 s (F.B30102-2), so at entry the exposure is already that long after a SYSRESETREQ; only the resetting code can shorten it
(B3.02.11). Driving the measured silencer first bounds the rest to a few µs. On the Bluetooth path GPIO1_4 is no mute (F.120202-5), so
entry silence there is powering the module off (B3.02.04) [D]. Later silence must not depend on software: the amp is enabled only while a
stream plays (C7.09.04).

**Claim 4: evidence before it is overwritten.** REG3, PMU_INT_ST, PMU_PWRDN_ST, GRF_INTER_CON0, the PMU-SRAM breadcrumb and TIMER1 are read
and saved before any code touches them (into the hand-over record's entry fields, B4.00.01); REG3 = 0x18EF (the repeat marker) is cleared at once (B6.00.04)
[D].

**Claim 5: interrupts are unmasked only after the source is reset.** A level line from a block that kept running (F.120202-2/4) re-enters at
once if not cleared; soft-reset each peripheral (or clear its status) before its NVIC line is enabled [D].

**Claim 6: storage at entry: the internal card was already reset and identified by the loader; the microSD card must not be reset.** The loader
identified the internal card with CMD0 before our first instruction (B2.00.08 harm 1), so a busy check at entry cannot protect a block the previous image left
programming on it (the loader's CMD0 came first); the entry step E6 (B3.02.06) only records a card found busy and waits it out before
its own commands. The microSD
host is left at reset values by the loader, but after a SYSRESETREQ the card in it may still be programming a block the previous image
started. So the start stage sends no command to the microSD card; the first identification of it (the card driver, at mount) waits for busy
first (C6.01.05) [D].

**Claim 7: this is start-up work, not a kernel duty.** Every reset passes the start stage before the kernel (B3.01.01 Claim 1), so hygiene
at the start stage covers every kernel entry; doing it again at kernel entry re-assigns start-up work to the kernel. The kernel's own share
is a fault reaction: on its panic and fault paths it silences and stops masters before it resets (B3.02.11 teardown, inline) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120202-1 | `cpsid i`; NVIC ICER0/1 = all, ICPR0/1 = all | F.120202-4 | 0 · ≈ 16 B · ≈ 10 cycles · 0 | stale interrupt at first enable | WORKING |
| R.120202-2 | Keep POWERHOLD: GPIO2_6 DR = 1, DDR = 1 (masked single-bit operations); never touch its iomux | F.120202-6 | 0 · ≈ 12 B · ≈ 6 cycles · 0 | player off on battery | SETTLED (forced by F.120202-6) |
| R.120202-3 | Silence first: GPIO1_4 = 0; DAC supply off; Bluetooth supply off with UART pads low; GPIO2_1 to its mute level (not relied on); keep safety-pin pulls on | F.120202-5/13/14; Claim 3 | 0 · ≈ 40 B · ≈ 30 cycles · ≈ 80 µA per pin driven against its pull while held | pop or stream on the jack; Bluetooth module fed through its input | OPEN C-2 (GPIO2_1 part) |
| R.120202-4 | Stop masters before RAM init, core first: hold `cal_core` and HIFIACC in reset; then I2S1 transfer off, DMAC1 channel 5 suspend → disable, all DMAC1 channels off (wait ChEnReg = 0, bounded), DMAC2 reset, SFC reset, EBC reset, USB core soft reset / PHY suspend | Claim 2; F.B30102-1/5 | 0 · ≈ 80 B · ≈ 100 cycles + a bounded ChEnReg wait · 0 | silent RAM overwrite by a stale master or a running core B | WORKING |
| R.120202-5 | force_jtag = 0 right after the bus masters stop (GRF_INTER_CON0 already saved as evidence) and before GPIO2_14/15 are driven or the bus functions muxed (B3.02.04 Claim 3, step 5); check noc_remap (bit 8) = 0 | F.120202-7; B1.00.01 | 0 · ≈ 12 B · ≈ 6 cycles · 0 | debug port open on a running player; panel reset fights TCK | SETTLED (forced by F.120202-7) |
| R.120202-6 | Save REG3, PMU_INT_ST, PMU_PWRDN_ST, GRF_INTER_CON0, the breadcrumb and TIMER1 before anything overwrites them | Claim 4 | 12 B in the record · ≈ 20 B · ≈ 10 APB reads · 0 | cause lost | WORKING |
| R.120202-7 | No command to the microSD card at entry; the card driver's first identification waits busy ≤ T_wb (derived per card, B3.02.06; 3 s only as the dead-card limit) before CMD0; **never CMD0 to a programming card** | F.120202-10/11; Claim 6 | 0 · 0 in start-up · 0 · 0 | card data destroyed | WORKING |
| R.120202-8 | The watchdog is armed by the start stage at entry with a start-up period (gate on, release, TORR, CR, kick, check the counter decreases); the kernel takes over kicks and its own period | F.120202-9; B3.02.08 | 0 · ≈ 40 B · ≈ 20 cycles · 0 | later hangs undetected, or a stale short period fires | WORKING |
| R.120202-9 | Soft-reset each peripheral (or clear its status) before its interrupt is unmasked | Claim 5 | 0 · ≈ 4 B per block · few cycles · 0 | interrupt storm | WORKING |
| R.120202-10 | No fault or boot output to UART1 (the Bluetooth chip's port); records go to PMU-SRAM | F.120202-12 | 0 | bytes into another chip's parser | WORKING |
| R.120202-11 | Every external chip is brought to a known state by an idempotent sequence (card busy wait + CMD12 + identify; panel reset pulse + full init; DAC supply off ≥ 1 ms then up; I2C bus recovery: SDA high check, 9 clocks + STOP) | F.120202-10 | see B3.02.06, B3.02.10 | a chip left mid-transaction | WORKING |
| R.B30102-2 | Every entry step is proven by reading back something non-zero (a set bit, a reset-held flag, a written pattern): a gated or unpowered block reads 0 and drops stores without hanging | F.B30102-6 | 0 · ≈ 2-4 B per step · one read per step · 0 | a step that never happened taken as done | WORKING |
| R.B30102-1 | Entry hygiene lives in the start stage only; the kernel verifies the record's `masters` field and reads back, and its own silence is a panic-path reaction, not an entry step | Claim 7 | negative: ≈ 60 B leave the kernel | start-up work in the kernel's budget; hygiene missing where the kernel is not the entry | SETTLED |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120202-1 | SYSRESETREQ while a DMAC1 auto-reload ring writes SYSRAM0 | the resetting code stops the channel first (B3.02.11); the start stage stops it again before RAM init | T.12.010-W: answered (REC:T39) |
| E.120202-2 | watchdog reset while a tone plays | silence from the first instructions; no pop before R.120202-3 | T.12.012-B |
| E.120202-3 | watchdog left armed by the previous image (SYSRESETREQ) with a short period (it does stay armed: F.120202-9) | R.120202-8 reprograms it before any long step | T.12.011-W: answered (REC:M13a) |
| E.120202-4 | RTC holding SDA low across the reset | I2C recovery before the first transaction | T.B3.202-E |
| E.120202-5 | a development image that keeps the debug port | builder-marked option; never drive GPIO2_14 low while force_jtag = 1 | T.B3.203-H |
| E.B30102-1 | HardFault or SYSRESETREQ while core B decodes (core B still running at entry) | core B and HIFIACC held in reset before any RAM init; DMAC2 reset after | T.S1-07: answered (REC:T39) |
| E.B30102-2 | SYSRESETREQ while the microSD card programs a block | start stage sends it nothing; the card driver waits busy before its first CMD0 | T.B3.204-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.120202-1 | Entry hygiene as straight-line stores (no calls, no loops except the bounded ChEnReg wait) | fits ≈ 100 instructions (≈ 200-220 B at 2-3 B per Thumb-2 instruction, the rule costs above); testable with injected faults | 0 · ≈ 200 B · ≈ 200 cycles ≈ 4 µs at 48 MHz · 0 | B3.01.07 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120202-1 | RAM just initialised | a master or core B still running from the previous image | none in general; CRCs of loaded sections may catch it | reboot | R.120202-4 |
| C.120202-2 | card data | CMD0 sent while programming | none at once | file-system or store recovery | R.120202-7 |

## 8. Protection and security
Clearing force_jtag stops attaching a probe to a **running** player (a live RAM dump); it does not stop a probe that halts the core at reset
(K7) before any of our code runs (B3.01.06, C11.01.01) (**hardware** (no software can fix it)).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Answered 2027-01-02 (REC:T39): DMAC1 after SYSRESETREQ: still running | T.12.010-W (device shortlist R2) | still enabled (the result) | disabled | urgency of R.120202-4: needed |
| Watchdog after SYSRESETREQ. **Answered (REC:M13a):** still enabled (F.120202-9) | T.12.011-W (R2): answered | still enabled (observed) | — | R.120202-8 order |
| Pin state during a reset | T.12.012-B (shortlist A3): tone at low volume, trigger a watchdog reset, scope GPIO1_4 and GPIO2_1, listen | silence until entry hygiene | sound or a pop before it | R.120202-3 |
| Watchdog reset on battery powers the player off? | T.12.008-W | reboots (the watchdog keeps GPIO2, so POWERHOLD stays high, REC:T40) | off | B6.00.04, C10.04.01 |
| Answered 2027-01-02 (REC:T39): core B after SYSRESETREQ: running | T.S1-07 (R2) | frozen | running (the result) | R.120202-4's core-B step (kept either way) |
| Partly answered (REC:T39): the peripheral blocks, a DMAC1 channel and core B carry over; left: a CRU gate bit and a GPIO2 output. Canary: which blocks keep state over SYSRESETREQ as MUNIX writes it (AIRCR key + bit 2 only) | T.B3.201-W: set a CRU gate bit, a GRF pull bit, a DMAC1 enable and a GPIO2 output, reset with AIRCR = 0x05FA0004, read at start-stage entry | all kept | any reset (then the stock-derived claim F.120202-2 is wrong for MUNIX's reset) | F.120202-2's mark; Claim 1 |
| I2C recovery with SDA held low | T.B3.202-E | 9 clocks + STOP free the bus | bus stays low | E.120202-4 |
| Development-image marking | T.B3.203-H | builder refuses an unmarked image that keeps the debug port | accepted | E.120202-5 |
| microSD busy at first identification | T.B3.204-E | driver waits busy, then identifies | CMD0 while busy | R.120202-7 |
| Do GPIO0/1 and the CRU survive a watchdog reset? (GRF and GPIO2: kept, REC:T40) | T.S1-03 (= T.02.010-W, ) | reset | kept | C-21 (GPIO0/1 part) |

## 10. Cross-links
- [B3.01.07 Bring-up, teardown, power-off, reboot and panic orders with an owner per step](07-bring-up-order.md) — where these steps sit in the start stage's order.
- [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../04-first-set-up/04-pins-and-board-lines.md) — the safety levels and the Bluetooth power-off.
- [B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended](../04-first-set-up/05-bus-masters-and-dma.md) — each master's stop in detail.
- [B3.02.09 Core B at hand-over: held, PD_HIGH off, nothing loaded until the kernel asks DOOR-4](../04-first-set-up/09-core-b-held.md) — core B and HIFIACC held, PD_HIGH off.
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../04-first-set-up/11-planned-reboot-teardown.md) — the same steps before a reset MUNIX causes.
- [B4.00.01 The hand-over record: layout, and why each field crosses](../05-handover-record/01-record-layout.md) — where the entry evidence goes.
- [B6.00.02 Reading the evidence and classifying the last reset](../08-boot-choice/02-classification.md) — what the evidence is used for.
- [A2.00.12 Reset survival matrix](../../chip/00-overview/12-reset-survival-matrix.md) — what each reset kind keeps.
- [A2.08.07 DMA after a CPU reset: stop the masters first](../../chip/08-dmac/07-dma-after-cpu-reset.md) — the DMAC's behaviour across SYSRESETREQ.
- C10.00.02 Silence first — the kernel's panic-path silence.
- C6.01.05 Recovery from an uncertain card state — the busy rule at the card driver's first identification.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch2.3, ch3.7, ch4, ch20, SFC/EBC chapters); DS-RKNANOD-V1.8 ([V prelim] pull values); SD-PLS-3.01 ([S]);
RKNANOD-EVK-SCH22 ([S]); AP30-LOADER-STUDY; AP30-STOCK-FW; AP30-RECOVERY-RECORDS (REC:M13a, REC:M7b, REC:T36, REC:T37B, REC:T40, REC:T39);
TLA-MODELS-2027-01 (model 3); MUNIX@8e4d7b4.
