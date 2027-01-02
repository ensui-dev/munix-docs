# A2.04.06 Frequency-change procedure

> A2.04.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

How the kernel changes a clock without corrupting anything. Answer: two kinds of change. **(1) PLL re-program** (entering/leaving a
deep idle, or a new PLL frequency): slow mode first (the TRM requires it), PLL down, factors, **response cycles before any rise past
150 MHz**, PLL up, lock with a bounded wait, dividers, normal mode; cost ≤ ~0.4 ms of 24 MHz operation. **(2) Divider-only change**
(the run-time policy): two masked stores with the PLL running, APB first when raising; no re-lock, no glitch. Around both: quiesce the
consumers whose clock will move (DMA channels of PLL-clocked peripherals suspended, I2C and storage transfers finished, the panel bus
timing made safe), keep the I2S stream running (its clock is the ACODEC PLL), then notify every timing consumer before interrupts
reopen and read back. A store to an APB block (GRF, CRU, GPIO, TIMER, I2C) issued at once after a change of the APB divider can be lost
without an error, with or without a DSB; from 1 µs on none was lost, and none at a change that leaves the APB divider alone, upward included
(measured), so every step of a change is followed by a short wait (MUNIX: 2 µs) and the stores a later step depends on are read back. Facts SETTLED ([V] TRM, stock, munix@8e4d7b4,
[M] REC:T40, REC:T39, REC:T45); the target table is T-144 (C-3 closed), confirmed by device tests; the wait's length (≥ 1 µs) and the upward direction measured.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020406-1 | "When power on or changing PLL setting, we must force PLL into slow mode to ensure output stable clock" | [V] | TRM-RKNanoD-1.0 ch3.5 |
| F.020406-2 | MUNIX `rk_clk_set`: slow mode → crystal divider 0 → core div 1, APB ÷2 → rstmode → PD → CON2 = fout4phasepd (whole word: frac 0, other PDs 0) → CON0/CON1 → SRAM response cycles (GRF_INTER_CON0) before the rise → PD off → lock poll with a 5 ms timeout → dividers → normal mode | [V] | munix@8e4d7b4 (code) |
| F.020406-3 | MUNIX `rk_clk_core_div` changes only core A's and the APB dividers with the PLL running (PLL and core B untouched), ordering the APB divider first when raising (pclk stays ≤ max(old, new)); kernel-band interrupts masked for a few µs; SD DMA paused | [V] | munix@8e4d7b4 (code) |
| F.020406-4 | MUNIX's lock-timeout path left the PLL powered with unknown factors at munix@8e4d7b4 (it is powered down since 99bdcd4) and returns while the core still runs from slow mode; the callers go on at 24 MHz without a record (safe, but the error must be fatal to the caller's plan) **MUNIX, partly fixed**. The response-cycle threshold `RESP_SYS_HZ` is **150 MHz, compared with `>=`** (set 2026-12-31; earlier snapshots had 180 MHz): the cycle turns on at exactly 150 MHz; core B's side switches at `>= 150 MHz` too. Stock's thresholds are 180 MHz (system side) and 300 MHz (core B) | [V] | munix@8e4d7b4:soc/rknanod/clk/clk.c:28,107,152,168 · munix@8e4d7b4:soc/rknanod/coreb/coreb.c:222,230 · stock-V1.7.8 |
| F.020406-5 | Stock's APLL switch to 200 MHz follows the manual's order: slow mode, dividers reset, PLL reset and powered down, factors written (VCO 400 MHz), powered up, the response-cycle bits set before the rise, the VOP bus timing set for the new clock while still on 24 MHz, then a lock wait with interrupts off and no timeout handling, the dividers (APB 50 MHz) and normal mode | [V] | stock-V1.7.8 |
| F.020406-6 | Stock change protocol: (1) mask the PendSV audio service, tell core B a change is coming (a mailbox message, then a wait of up to ~50 ms for the acknowledge), suspend DMAC1 channels 0-4 (channel 5, the I2S feed, keeps running); (2) PLL and dividers; (3) resume DMA, notify core B, unmask the service; (4) re-time SysTick to 10 ms, re-derive the SD/eMMC card clocks and the LCD MCU-bus timing | [V] | stock-V1.7.8 |
| F.020406-7 | Stock's 0x90-byte clock-info block given to core B is copied only when core B starts, so core B's view goes stale after a later change | [S] | EXT-echo-mini-newfw-ETUDE |
| F.020406-8 | In ap30emu, playback stays unbroken at 50 MHz and through every divider switch; core A ~10-20 % busy at 50 MHz while playing; the device energy measurement (munix T14) precedes any policy | [E] | — |
| F.020406-9 | Cost of a full PLL change: core at 24 MHz for ≤ ~0.4 ms (slow → PD → reprogram → lock ≤ 375 µs → normal); divider-only: two APB writes + the 2 µs guards, no lock; energy of one change ≪ 1 µJ | [D] | — |
| F.020406-10 | Audio clocks do not depend on the system PLL: stock keeps I2S running through PLL changes, MUNIX T14 likewise | [V] [M] | TRM-RKNanoD-1.0 CRU_MODE_CON bits 0, 5 · stock-V1.7.8 · T14 |
| F.020406-12 | After a switch of the system clock from 200 MHz to the 24 MHz crystal (MODE_CON slow), the next three GRF stores were lost; a DSB and a short wait before them fixed it. Measured in the reboot path; the wait's minimum length, a switch upward and stores to the other PD_PMU blocks (PMU, GPIO2) were not measured. Later runs tie the loss to the APB divider change, not to the switch: in that path two divider stores came just before the GRF stores (E.020406-9), and a 200 → 24 MHz switch that leaves the divider alone lost nothing (F.020406-13); the wait's length and the upward switch are measured there, PMU and GPIO2 stores still not | [M REC:T40 2027-01-01, one unit] / [D] (cause) / [U] (PMU, GPIO2) | REC:T40 · REC:T39 · T.A2.910-W |
| F.020406-13 | Stores right after a clock change, 8,000 tries: five changes (200 → 24 MHz with and without a change of the APB divider, the APB divider alone at 24 MHz, 24 → 200 MHz, 200 → 100 MHz), then one store 0, 1, 2, 5, 10, 20, 50 or 100 µs later, with and without a DSB, 20 times each, to a spare GRF field, a CRU divider, GPIO0's interrupt polarity, a timer's load value and an I2C divider. Lost only at 0 µs after a change of the APB divider, and where lost, all 20 of 20 (160 in all): 200 → 24 MHz with the divider, in all five blocks, with a DSB only in I2C; the divider alone at 24 MHz, only in I2C, with and without a DSB. From 1 µs on none was lost, and none at the changes that leave the APB divider alone, the switch upward included | [M REC:T39, one unit] | REC:T39 |
| F.020406-14 | The APB divider going to 1 (the official firmware does this at every start and writes to the CRU at once): one store to the GRF, the CRU, a GPIO block and an I2C block 0, 1, 2 and 5 µs after, with and without a DSB, 20 tries each (1,920): lost only at 0 µs (180; where lost, 20 of 20). APB 2 → 1 at 24 MHz: none; 8 → 1 at 24 MHz: the GRF, with a DSB too; 200 → 24 MHz with 8 → 1: GRF, CRU, GPIO, I2C, with a DSB GRF, CRU, GPIO. None from 1 µs on. MUNIX waits 2 µs after each step of a clock change | [M REC:T45, one unit] | REC:T45 |
| F.020406-11 | The watchdog timeout is 2^(16+TORR)/f_pclk; the I2C SCL and TIMER-on-pclk rates also count pclk (the UARTs take the PLL, 24M or usb480m select) | [V] | — |



## 3. Derivation
**3.1 The PLL re-program sequence** (from [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) § 3.3, [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)):
1. Quiesce (§ 3.3). 2. MODE_CON[0] = slow: every PLL_MUX_CLK consumer moves to the crystal through the glitch-free mux. 3. PD on, CON2
whole word, CON0 / CON1 factors (validated row). 4. **If the new core clock exceeds 150 MHz: set the response-cycle bits first**
([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md); raising: response first; lowering: clock first, then clear). 5. PD off; poll the lock with a bound of ≥ 1500 Fref
cycles + margin from the 24 MHz timer ([A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) R.020402-3); on timeout stay slow, report, fail the caller's plan. 6. Dividers
(CLKSEL0/1). 7. MODE_CON[0] = normal. 8. Read back CLKSEL0/1, MODE_CON, APLL_CON0/1 against the shadow. 9. Notify (§ 3.4), resume.
Why slow mode: factor and PD changes can glitch or stop FOUTPOSTDIV ([A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) F.020402-7, -8); in slow mode nobody is clocked from it.

**3.2 The divider-only change** [D, F.020406-3]. Raising: APB divider first (so pclk never exceeds its old or new value), then core divider;
lowering: core first, then APB. Response cycles follow the same order rule when the new core clock crosses 150 MHz. Core B and the PLL
stay untouched, so the PD_HIGH bus and HIGHRAM timing do not move. Why the PLL stays fixed: no re-lock (≤ 375 µs each), no glitch (dividers
change on the clock edge, the PLL's post-dividers are the glitch source).

**3.3 What must be quiet across a change** (from [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md) § 3.2):
- DMAC1 channels feeding PLL-clocked peripherals: suspended (stock suspends ch 0-4; channel 5 / I2S on the ACODEC PLL keeps running).
- I2C: no transfer in progress (SCL derives from pclk).
- UART1: already on the 24M select ([A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md) R.020403-2); otherwise framing errors.
- Storage: no open transfer (R.020405-4 in [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)); the card clock moves on the PLL select.
- Panel: VOP MCU timing made slower **before** a rise and faster **after** a fall (stock does this before the PLL switch).
- Core B: told before, notified after, because its clock-info copy is otherwise stale (F.020406-7).
So **no bus-master activity crosses an APLL or divider switch except the I2S stream, whose clock is independent**.

**3.4 After the change** (E-CLKCHG; the notification mechanism and consumer list live in C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen): re-program, in order, WDT TORR,
SysTick, UART divisors, I2C dividers, MSHC CLKDIV, VOP timing, before interrupts reopen; every timeout in the kernel is in µs
from the 24 MHz timer, never in cycles (MUNIX's `port_now` does this).

**3.5 Cost and hysteresis.** Energy of a change ≪ 1 µJ (F.020406-9): **the cost of frequency changes is latency and correctness, not
energy**; hysteresis exists to avoid stalling the SD path and UI jank, not to save energy.

**3.6 GRF stores after a clock switch** [D from F.020406-12; measured F.020406-13, -14; mechanism U]. The losses follow a change of the APB divider
and reach every APB block tried (GRF, CRU, GPIO0, TIMER, I2C), not only the GRF behind the bridge to PD_PMU (A2.06.01); a store
is posted, so the core moves on before it lands, and a store that reaches the bridge while its clocks are still settling after the
switch is dropped without an error (the mechanism is not documented; the observation is). A DSB only waits for earlier accesses to
complete, which is why it needs the short wait with it (measured: with a DSB and no wait, stores were still lost, F.020406-13, -14). Where it bites: (a) the reboot teardown switches to the crystal and then
restores GRF fields the loader needs (remap, the USB PHY controls): in munix@8e4d7b4's order the first three GRF stores after the switch
are `INTER_CON0`, `UOC_CON1` and `UOC_CON2` [V code], the fields the ROM's boot source and the loader's USB depend on, so a restore that silently
did not happen leaves whatever the image had set there;
(b) step 4 of § 3.1 stores the SRAM response-cycle bits (`GRF_INTER_CON0`) after slow mode and before the rise: if that store were lost
the rise would over-clock the SRAM (C.020406-1); the 24 → 200 MHz switch lost no store at any wait (F.020406-13), so the read-back stays as the check. Rule R.020406-8: a DSB
and a wait before the first GRF store after any clock switch, and a read-back of every GRF store a later step depends on. Cost: one DSB +
a wait of 2 µs (none lost from 1 µs on, F.020406-13, -14) + one APB read per such store, per switch.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020406-1 | A PLL re-program costs a slow-mode window (both cores and every PLL-select peripheral at 24/(n+1) MHz for ≤ 1,500/Fref of lock plus guards: ≤ 375 µs at REFDIV 6, ≤ 62.5 µs at REFDIV 1) and risks a glitch if misordered; a divider change costs one masked write and no lock | § 3.2, F.020406-9 | divider-only switching: 1-3 masked writes ≈ 2-6 pclk + guards (0.55-1.4 µs, C4.01.07); a relock ≈ 45-95 µs at Fref 24 [D] | ≤ 375 µs at 24 MHz per change, glitch risk | SETTLED (forced by F.020406-9, A2.04.02) | C4.01.01 clock handler (divider-only within T-144); C4.01.07 |
| R.020406-2 | A PLL re-program is safe only in the order of § 3.1: slow mode, factors, response bits before any rise past ~150 MHz, bounded lock, dividers, normal mode, read-back | § 3.1; [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) R.020402-1, -3 | code ≈ 80-120 B (the sequence) · per re-program ≤ 1,500/Fref lock + ≈ 30 µs guards [D] | class C/G ([A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md)) | SETTLED (forced by F.020402-1, -7; A2.03.02) | B5.01.01 door op 1 (performer) |
| R.020406-3 | Between two divider writes the intermediate state must be legal: raising, APB divider first, then core; lowering, core first, then APB; response bits set before the core crosses ~150 MHz upward and cleared only after it is below | § 3.2 | 0 extra writes (order only) [D] | pclk transiently above its target; SRAM over-clocked (class G) | SETTLED (forced by § 3.2) | B5.01.02 door op 2 divider |
| R.020406-4 | During a change every PLL-select consumer sees its clock move or stop: DMA channels of PLL-clocked consumers, open I2C and storage transfers, the VOP timing and core B's clock are disturbed; only consumers on the 24M select or the ACODEC PLL (the I2S stream) are untouched | § 3.3 | per change: suspend/resume of the affected DMA channels (≈ 4 APB writes each) + waiting for open transfers (≤ one transfer) [D] | SD CRC errors / lost commands, I2C misaddressed writes, panel timing violations, core B on stale clock data | SETTLED (forced by F.020403-4; § 3.3) | C4.01.06 quiesce path; B5.01.01 |
| R.020406-5 | Every consumer timed by pclk, hclk or the PLL (WDT period, I2C SCL, TIMER on pclk, UARTs and the card clock on the PLL select, VOP timing) runs at the wrong rate after a change until re-derived; a watchdog left with its old TORR after a rise fires early (up to 8× for ÷8 → ÷1) | § 3.4; F.020406-11 | ≈ 5-10 APB writes per change (≈ 10-20 pclk) + the WDT re-arm before a rise [D] | watchdog up to 8× early or late; wrong baud / SCL / card clock | SETTLED (forced by F.020406-11; C-61) | C3.03.05 clock-change notification; C10.04.01 watchdog period |
| R.020406-6 | After a lock timeout the PLL state is unknown and only slow mode (24 MHz crystal) is a known clock | F.020406-4; A2.04.02 F.020402-21 | 0 (stay in slow mode) [D] | the system runs on an unknown clock | SETTLED (forced by F.020402-21) | B5.01.01 (result code to the clock handler) |
| R.020406-8 | GRF stores issued right after a clock switch can be lost without an error (F.020406-12), and so can stores to the CRU, GPIO, TIMER and I2C right after a change of the APB divider, with or without a DSB (F.020406-13, -14): after any change of the system clock's source or divider, a DSB and a wait of at least 1 µs (2 µs used) precede the first store to an APB block, and every GRF store a later step depends on (response-cycle bits before a rise, remap and USB PHY controls before a reset) is read back | § 3.6; F.020406-12, -13, -14 | code ≈ 8-16 B · per switch: one DSB + a wait of 2 µs [M: none lost from 1 µs on, F.020406-13, -14] + one APB read (≈ 2 pclk) per checked store [D] | remap or USB PHY controls not restored (loader invisible, wrong boot source); SRAM over-clocked if the response-cycle store is lost | SETTLED (forced by F.020406-12, -13, -14; the wait's length measured) | B5.01.01 / B5.01.02 clock door operations; B5.01.15 reset prepare |
| R.020406-7 | Instruction and cycle counts change meaning with every clock change; only the 24 MHz timer measures time independently of the core clock | § 3.4 | 0 (timer reads, ≈ 2 pclk each) [D] | timeouts wrong by the clock ratio after a change | SETTLED (forced by F.020406-11) | C3.03 time (time base on TIMER ch1) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020406-1 | Frequency change while DMA runs | suspend channels feeding PLL-clocked peripherals or move them to the 24M select | - |
| E.020406-2 | Change during an I2C transfer | the I2C driver holds a "no frequency change" lock during transfers | - |
| E.020406-3 | Change during UART RX on the PLL select | UART1 on the 24M select (stock does) | - |
| E.020406-4 | WDT period halves when APB doubles | raise TORR before the rise, lower it after a fall (C-61); never disable the watchdog (C-68) | - |
| E.020406-5 | PLL fails to lock during a re-program | stay slow, report, run at 24 MHz (R.020406-6) | T.02.156-W |
| E.020406-6 | Crystal-divided mode down to 375 kHz | watchdog, SysTick and the UARTs on the PLL select scale too: re-program all at every change (a watchdog set for a 50 MHz APB fires ≈ 1,067× later at APB ÷8 and 375 kHz, 133× at ÷1; A2.04.03 § 3.3) | - |
| E.020406-7 | Core B not acknowledging the "change coming" message | bounded wait, then proceed (core B's clock does not change in a divider-only change) or abort the PLL re-program | - |
| E.020406-9 | Reboot teardown: switch to the crystal, then restore the GRF fields the loader needs | DSB + wait before the first GRF store, read back remap and the USB PHY controls before the reset (R.020406-8) | REC:T40 |
| E.020406-10 | PLL re-program upward: response-cycle bits stored after slow mode, before the rise | read the bits back before the rise (R.020406-8, R.020406-2) | T.A2.910-W: the upward part answered (REC:T39: no store lost at any wait) |
| E.020406-8 | An interrupt handler runs between the divider store and the notification | kernel-band interrupts are masked for the few µs of the change (F.020406-3); handlers never see a half-changed clock | - |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020406-1 | Divider-only policy (R.020406-1) | no re-lock (≤ 375 µs saved per change), no glitch | discrete steps PLL/1..8 | high | none | adopted by C4.01.01 / B5.01.02 (divider-only switching on T-144) |
| O.020406-2 | Move DMA-fed peripherals that must run through changes to the 24M select instead of suspending their channels | no suspend/resume per change | their maximum rate is bounded by 24 MHz (card clock ≤ 24 MHz → ≤ 12 MB/s, enough for 24/192 FLAC at ~0.9 MB/s) | medium | R.020403-1 | adopted for UART1 (24M select) by B5.01.14; pending for the card clock in C4.01.01 (24 MHz cap vs 36-48 MHz) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020406-1 | any SRAM read | clock raised above 150 MHz before the response cycle, or the bit cleared before lowering, or the response-cycle store lost after a clock switch (F.020406-12) | none reliable (silent); a code-region CRC after a change would catch code damage | reboot | R.020406-2, -3; build-time check of the table |
| C.020406-2 | SD data (CRC error or a lost command), panel transfer, UART bytes | the derived clocks jump mid-transfer | CRC / timeout errors | retry | R.020406-4 |
| C.020406-3 | watchdog period (too short → reset in the middle of a flash write; too long → a hang lasts longer), SysTick, UART baud on the PLL select (Bluetooth garbage), I2C speed (DAC writes at 4× the bus speed can fail or misaddress) | PLL, mode or divider changed without re-deriving the dependants | resets with no fault record; I2C NACKs | re-derive | R.020406-5 |
| C.020406-4 | SD and I2C timeouts, audio refill deadlines | deadlines computed in cycles at a low core clock | underrun counter, timeout logs | - | R.020406-7 |

## 8. Protection and security
Only the clock manager on core A performs changes ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)); apps and modules request rates, never registers. A change
requested by any program, a hostile one included, can at most move the clock among validated table rows (DoS by slow clocks is bounded by the policy's
floor; f3 E-OWN). Cost: none beyond the owner model.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is 144/150 MHz without the response cycle faster than 200 MHz with it on the real workload? | owned by [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) / C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back / R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it | 144-150 MHz 17-22 % faster on a typical mix | 200 MHz wins | the target table used by this procedure (C-3 / the core-clock decision) |
| Answered 2027-01-02 (REC:T39, REC:T45) for the wait and the direction: stores are lost only at 0 µs after a change of the APB divider, none from 1 µs on, none at the switch from 24 to 200 MHz; the GRF, CRU, GPIO0, TIMER and I2C all lose them (F.020406-13, -14). Left: PMU_SYS_REG and GPIO2's data register. How long must the wait after a clock switch be before a GRF store lands, and does it apply upward and to PMU / GPIO2 stores too? Switch 200 MHz → crystal and crystal → 200 MHz; after a DSB and a wait of 0, 1, 2, 5, 10, 20 µs, store a mark to a spare GRF field, a PMU_SYS_REG and GPIO2's data register; read back; 20 runs each | T.A2.910-W (its PMU / GPIO2 part stays) | stores lost only below a few µs, in both directions and in every PD_PMU block | stores lost after any wait, or only in one direction or one block | R.020406-8's wait and scope; E.020406-10 |
| Which REF_CLK bounds the lock wait? | T.02.156-W ([A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md)) | lock ≤ ~64 µs + 20 µs at REFDIV 6 | grows far beyond | the lock timeout of step 5 |



## 10. Cross-links
- Up: [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) (PLL), [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md) (tree), [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (response cycles), [A2.04.05 Clock death and the other dangerous CRU fields](05-clock-death-ids.md) (what goes wrong).
- Down: C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen (clock-change notification), C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back (core clock regime), C4.01.06 Quiesce path: what the kernel stops before a domain, a bank or the PLL changes under live masters (quiesce path), [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) (init orders).
- Sideways: [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) (DMAC1 suspend), [A2.15.01 I2C controllers (I2C0-2)](../15-i2c/01-block.md) (I2C), [A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](../18-mshc/04-clocking-and-low-power.md) (MSHC clocking), [A2.21.02 VOP timing register](../21-vop/02-timing-registers.md) (VOP timing registers), [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md)
  (watchdog clocking), C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler (core-B clock), R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it.

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, munix@8e4d7b4, stock-V1.7.8, REC:T40, REC:T39, REC:T45.
