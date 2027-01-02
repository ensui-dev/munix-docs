# A2.11.01 TIMER block: two 64-bit channels, registers, interrupts

> A2.11.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what is the TIMER block at 0x400E_0000, how is it clocked and programmed, and who may touch it? **Answer:** one Rockchip
"APB timers" block with **two channels** (ch0 at +0x00, ch1 at +0x20), each a **64-bit down-counter** on its own clock (24 MHz crystal
or pclk_logic, divider 1-32), with LOAD_COUNT0/1, CURRENT_VALUE0/1, CONTROLREG (enable, mode, interrupt unmask) and a W1C INTSTATUS.
ch0 → line **19** (also reaches core B), ch1 → line **18**. The block gates its counter clock while disabled; registers may be
reconfigured only while the channel is disabled. It is the only crystal-locked, core-clock-independent, 64-bit counter on the chip, and
it keeps counting across SYSRESETREQ [M REC:T34].
The design: ch1 = the kernel's monotonic clock, ch0 = the single kernel deadline; the kernel on core A owns
the block exclusively; core B may only read ch1. Status: registers **SETTLED** [V TRM ch18] except the mode-bit polarity (the TRM
contradicts itself; stock evidence → 0 = reload) and read synchronisation **[U]**.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021101-1 | Base 0x400E_0000, 64 KiB window, registers 0x00-0x38 used; TRM ch18 "Timer", pp. 316-319 | [V] | TRM-RKNanoD-1.0 fig. 2-1 p. 17 · TRM-RKNanoD-1.0 ch18.4.1 p. 317 |
| F.021101-2 | IP: Rockchip "APB timers" (layout of the timer Linux drives as `rockchip,rk3288-timer`: LOAD_COUNT0/1, CURRENT_VALUE0/1, CONTROLREG at 0x10, INTSTATUS at 0x18); not DesignWare DW_apb_timers (32-bit channels at stride 0x14 and an EOI register) | [V] [S] | TRM-RKNanoD-1.0 ch18.4 · Linux timer-rockchip.c, recalled |
| F.021101-3 | APB slave behind the PD_LOGIC APB bridge (pclk_timer G8_14); PD_LOGIC (off in the chip's sleep mode) | [V] | TRM-RKNanoD-1.0 fig. 3-4 p. 23, table 5-1 |
| F.021101-4 | Two channels (ch0 +0x00, ch1 +0x20); the TRM's "TIMER0~5 … ch0 ~ ch5" (ch18.3.1) and "(0≤n≤5)" (ch18.3.2, 18.5) are copied from a bigger chip; ch18.1.1's sentence "One APB timers in the SOC system two operation modes" is garbled | [V] | TRM-RKNanoD-1.0 ch18.1.1, 18.4.1 · contradiction |
| F.021101-5 | Each channel: a 64-bit down-counter clocked by its own clk_timerN; on enable it loads LOAD_COUNT1:LOAD_COUNT0 and counts down; at 0 it raises INTSTATUS and, in reload mode, reloads | [V] | TRM-RKNanoD-1.0 ch18.2 fig. 18-1, 18.3.3-18.3.4 |
| F.021101-6 | Modes: **reload** ("free-running" in the TRM = auto-reload, not "counts without a limit"): one interrupt per period; **one-shot** ("user-defined count"): no reload; software disables and re-enables | [V] | TRM-RKNanoD-1.0 ch18.3.4 |
| F.021101-7 | The counter clock is asynchronous to pclk; the block gates the counter clock itself while the enable bit is 0 (`timer_en` low stops `timer_clk`); registers may be reconfigured only while `timer_en` is low | [V] | TRM-RKNanoD-1.0 ch18.5, fig. 18-3 |
| F.021101-8 | Clocks and resets: ch0 counter gate CRU_CLKGATE0 bit 11 (id 0x0B), ch1 bit 12 (0x0C), pclk_timer CLKGATE8 bit 14 (0x8E), all reset 0 (on); ch0 source CLKSEL2 bit 7 (0 = 24 MHz, 1 = pclk_logic), divider bits 4:0 (clk = src/(div+1)); ch1 bit 15, bits 12:8; soft resets SOFTRST1 bit 4 (timer0_srst, id 0x14), bit 5 (timer1_srst, id 0x15) | [V] | TRM-RKNanoD-1.0 p. 30, 37, 45, 49 · munix@8e4d7b4 (code) |
| F.021101-9 | TRM clock-side contradictions: CLKSEL2 bits 12:8 described as "timer0 clock divider" (it is timer1's); fig. 3-3 labels the timer gates G0_12/G0_13 where the table says bits 11/12, and gives G0_13 to UART3 too; the tables are self-consistent and agree with stock's ids 0x0B/0x0C, so the tables win. **TRM conflict on the clock source:** ch18.3.1 / 18.5 say the timer clock "is 24MHz OSC", while CLKSEL2 bits 7 / 15 select 24 MHz **or pclk_logic**; this document builds on the register (both selects exist), MUNIX selects 24 MHz; a read of CLKSEL2 after selecting pclk and timing the count against TIMER1 on the other channel would decide it (no test registered yet) | [V] both | TRM-RKNanoD-1.0 ch3.7 CLKSEL2 · fig. 3-3 · ch18.3.1, 18.5 |
| F.021101-10 | Registers (ch0 offsets; ch1 = +0x20), 32-bit word access only ("Software should read and write these registers using 32-bits accesses"): 0x00 LOAD_COUNT0 (RW, reset 0); 0x04 LOAD_COUNT1 (RW); 0x08 CURRENT_VALUE0 (R); 0x0C CURRENT_VALUE1 (R); 0x10 CONTROLREG (RW: bit 0 enable, bit 1 mode, bit 2 interrupt unmask "1 = not mask", 31:3 reserved); 0x14 gap; 0x18 INTSTATUS (RW, W1C, bit 0 = reached 0); 0x1C gap | [V] | TRM-RKNanoD-1.0 ch18.4 |
| F.021101-11 | The TRM summary gives size "W" for every register including CURRENT_VALUE (which it then marks R): writes to CURRENT_VALUE are ignored or undefined | [V] [U] | TRM-RKNanoD-1.0 ch18.4.1 vs 18.4.2 · effect |
| F.021101-12 | **Mode-bit polarity contradiction**: ch18.3.2 step 1 says "user-defined or free-running — by writing a '0' or '1' respectively" (0 = user-defined), the register table says "1'b0: free-running mode, 1'b1: user-defined count mode". Stock leaves bit 1 = 0 and gets a periodic 5 kHz interrupt without re-enabling (the wheel works on every stock unit); Linux's Rockchip timer driver uses 0 for periodic: **0 = reload, 1 = one-shot** | [V] [S] | TRM-RKNanoD-1.0 ch18.3.2 vs ch18.4.2 · stock-V1.7.8 · Linux recalled |
| F.021101-13 | ch0 → line 19, ch1 → line 18; line 19 also reaches core B (core B's ISPR0 baseline 0x00180000 = lines 19 and 20 pending); line 18 never asserted during M3b (ch1 runs masked): reach to core B untested; level, active high, not programmable; cleared by W1C to INTSTATUS bit 0 | [V] [M] [U] | TRM-RKNanoD-1.0 table 2-1, ch18.4.2 · REC:M3b |
| F.021101-14 | The interrupt reaches the NVIC only when CONTROLREG bit 2 = 1; whether INTSTATUS is set while the mask bit is 0 is not stated (MUNIX clears it before every enable); no DMA request | [V] [U] | TRM-RKNanoD-1.0 ch18.4.2, 18.3.2 · TRM-RKNanoD-1.0 table 2-2 · munix@8e4d7b4 (code) |
| F.021101-15 | Access cost: core-A load of TIMER1_CURRENT_VALUE0 4.12 cycles at 48 MHz (pclk 24), 15.51 at 200 MHz (pclk 25): ≈ 78-86 ns ≈ 2 pclk whatever the core clock; core-B load 12.41 cycles at 48 MHz, 12.11 at 100 MHz (across the bridge); core-A APB store 3.6 cycles at 48 MHz, 15.5 at 200 MHz | [M] | REC:T10 |
| F.021101-16 | SYSRESETREQ leaves the timer counting (after an A-restart T34 read the previous run's count [M REC:T34]); a watchdog reset drives rstn_pre ("power on reset of all IP"), so the timer block is reset [D fig. 3-5] although the CRU registers themselves may be kept [U]; 0xFDB9 resets it (ch3.4); power loss and PD_LOGIC off: lost | [M] [D] [V] | REC:T34 · TRM-RKNanoD-1.0 fig. 3-5, ch3.4, table 5-1 |
| F.021101-17 | The address 0x400E_0000 lies in the bit-band region: an alias exists at 0x43C0_0000 + 32·offset + 4·bit (0x4200_0000 + 0xE_0000·32 = 0x43C0_0000); alias range 0x43C0_0000-0x43C0_077F | [V] [D] | ARM-DDI0337H ch4 |
| F.021101-18 | A bit-band write is a locked read-modify-write of the whole word by the core; the lock excludes other bus masters, not the peripheral's own logic: a status bit the hardware sets between the read and the write phase is overwritten, and W1C bits that read as 1 are cleared by the write-back | [V] [D] | ARM-DDI0337H ch4.2 |
| F.021101-19 | MUNIX `kport/ktime.c` (read only): `rk_kport_time_init` ungates pclk + both counter clocks, releases both resets (no pulse), CLKSEL2 = 24 MHz /1 for both (`RK_MASKED(0x9F9F, 0)`), ch1 CONTROLREG = 0, LOAD = 0xFFFFFFFF:FFFFFFFF, CONTROLREG = enable (mode 0, masked); ch0 disabled, INTSTATUS cleared; NVIC line 19 priority 0x80, pending cleared, enabled; `rk_irq19_handler` disables, clears status, calls `k_timer_isr` and ends with a `DSB` — no read-back after the W1C, but the DSB serves the same end (D1) (**MUNIX, fixed in main (at 8e4d7b4)**; a read-back would be surer still) | [V] | munix@8e4d7b4 (code) |



## 3. Derivation
**D1. Level line + write buffer.** The W1C store to INTSTATUS travels through the core's write buffer and the APB bridge. If the handler
returns before the store reached the block, the line is still high at exception return and the NVIC re-pends: one spurious extra entry
[D from v7M-ARM B3.4 and M3-TRM ch7]. After the clearing store, a read of any register of the block (a read cannot complete before an
earlier write on the same APB path) or a `DSB` removes it; cost one APB read, ≈ 2 pclk = 16 cycles at 200 MHz / ÷8, 8 at T-144 / ÷4 [M T10 A]. MUNIX's handler
ends with a `DSB` [V munix@8e4d7b4 kport/ktime.c], so the extra entry does not occur (k_timer_isr is idempotent anyway); without either, the spurious entry costs ~26-29 cycles [M T10 C2] plus a few µs per deadline.

**D2. Why core B must not enable line 19.** Core B sees line 19 pending whenever core A uses ch0 [M M3b]. If core B enabled it, both
handlers race for INTSTATUS: whichever clears first makes the other see a spurious interrupt, and if core B also disabled the channel (as
MUNIX's handler does) core A loses its deadline. ∎

**D3. Init sequence**, the same after every reset kind (SYSRESETREQ keeps the old state [M REC:T34], the others reset it [U]):
(1) ungate pclk_timer (every later access needs it); (2) ungate both counter clocks; (3) pulse both soft resets (≥ 2 counter-clock
periods ≈ 0.1 µs) — brings INTSTATUS, CONTROLREG and the counter to a known state after SYSRESETREQ; skip for ch1 only when deliberately
keeping the clock across a restart (O.021102-2 in [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md)); (4) CLKSEL2 = 24 MHz divider 1 for both (write 0x9F9F0000): crystal-locked,
independent of the APB changes the kernel makes; (5) ch1: CONTROLREG = 0; LOAD1 = LOAD0 = 0xFFFFFFFF; CONTROLREG = 0x1 (enable, reload,
masked); (6) ch0: CONTROLREG = 0; INTSTATUS = 1; read INTSTATUS back; (7) NVIC line 19: priority, clear pending (after step 6 so a stale
level does not re-pend), enable; (8) verify the clock runs: two reads around a fixed busy loop must differ, else record the fault in
PMU-SRAM and reset. **Teardown** (before reboot/power-off): ch0 CONTROLREG = 0, INTSTATUS = 1, NVIC line 19 disabled and un-pended (the loader leaves pending bits set); ch1 may keep running (a few µW [U]). **After a PD_LOGIC power-down:** the block is reset; carry the old
value plus the slept time (RTC, 1 s resolution) as an offset so time stays monotonic.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021101-1 | A channel may be reconfigured only while `timer_en` is low (the counter clock is asynchronous to pclk); INTSTATUS is a level that must be cleared and read back before re-enabling | F.021101-7; D1 | ≈ 3 APB writes + 1 read per reconfiguration [D] | undefined behaviour; spurious re-entry | SETTLED (forced by F.021101-5..-18, D1-D3) | C1.01.10 timer contract |
| R.021101-2 | The mode-bit polarity is a TRM conflict (ch18.3.2 text vs register table); the register table's reading (0 = reload, 1 = one-shot) matches stock's use | F.021101-12 | 0 [D] | periodic vs one-shot swapped | WORKING (TRM conflict; T.02.316-D confirms) | C1.01.10 |
| R.021101-3 | Line 19 (ch0) also reaches core B and is seen pending there; a core B that enables it or writes the block takes or clears core A's deadline | D2 | 0 [D] | lost deadlines | SETTLED (forced by F.021101-5..-18, D1-D3) | B3.02.07 interrupts, vectors, debug (core B's NVIC); C3.06 |
| R.021101-4 | Bit-band writes are read-modify-writes: on a register with W1C or hardware-updated bits (INTSTATUS, CURRENT_VALUE) they clear or corrupt other bits | F.021101-17, -18 | 0 at run time (confinement windows) [D] | cleared status bits; an extra path to the block | SETTLED (forced by F.021101-5..-18, D1-D3) | C5.02.02 C2 windows |
| R.021101-5 | TIMER1 is the only 64-bit crystal-locked counter: any second writer, a stray write included, can stop or jump time for everyone (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so the block has one owner | § 1 | 0 [D] | time stops / jumps | SETTLED (forced by F.021101-5..-18, D1-D3) | C1.01.10; C3.03 time |
| R.021101-6 | After SYSRESETREQ the block keeps counting with the previous image's set-up; only a soft-reset pulse of a few counter clocks (or explicit disable + clear) gives a known state | D3 | ≈ 12 APB writes at init; the reset pulse a few counter clocks (≈ 0.1 µs) instead of stock's 1 ms [D] | stale state after SYSRESETREQ; wasted ms | SETTLED (forced by F.021101-5..-18, D1-D3) | B3.02.08 first set-up: watchdog and timers (TIMER1 started once by the start stage, never restarted by the kernel) |
| R.021101-7 | LOAD = 0 never expires and LOAD = 1 expires at once, in both modes (measured, REC:T43); writes to CURRENT_VALUE are undefined; a disabled channel's value is frozen | F.021101-10, -11 | ≈ 2 cycles per arm (max with 1) [D] | a channel started with 0 never rings; undefined writes | SETTLED (forced by F.021101-5..-18, D1-D3) | C1.01.10 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.021101-1 | Reading CURRENT_VALUE of a disabled channel | returns the frozen count or LOAD [U]; never used as time | — |
| E.021101-2 | CONTROLREG written while enabled (e.g. unmask only) | outside the spec ("only allowed to re-config registers when timer_en is low") → disable, reconfigure, enable | — |
| E.021101-3 | Image entered after the loader (the loader does not touch TIMER) | full D3 init | — |
| E.021101-4 | SYSRESETREQ with ch0 enabled and line pending | next image takes a stale interrupt on enable → teardown clears it | — |
| E.021101-5 | Core B enables line 19 by mistake | double handling; core-B NVIC enable mask fixed at build; core B's start asserts line 19 disabled | — |
| E.021101-6 | Stock's 1 ms soft-reset pulse | wastes 1 ms per start; a few counter clocks suffice (synchronous reset needs ≥ 1-2 clocks of the slowest domain) | — |



## 6. Optimisations
None specific to the block registers; time-base and alarm optimisations are in [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md) and [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](03-alarms.md).



## 7. Corruption modes
Nothing persistent lives in the block. Kernel state derived from it: [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md) § 7.

## 8. Protection and security
Dangerous writes, each reachable by any native code (no MPU; no APB privilege check: no block refused an unprivileged read on the device [M REC:T34]) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**: TIMER1_CONTROLREG bit 0 = 0 —
the monotonic clock stops, every `port_now` timeout loop never ends, the idle task may still kick so **the watchdog does not catch it**;
TIMER1 LOAD written while running — forbidden, effect undefined; TIMER1 mode = 1 while running — no effect for 24,356 years; TIMER0 bit 2
= 0 or bit 0 = 0 — the pending deadline never fires, sleeping tasks never wake, the system looks hung while idle still runs (watchdog
blind); TIMER0 tiny LOAD in mode 0 — a 24 MHz/(N+1) interrupt storm (N = 1: ≈ 12 M interrupts/s; LOAD 0 never expires, REC:T43) at priority 0x80, everything below
starves, idle never runs → watchdog reset; CRU CLKSEL2 bit 15 / bits 12:8 — time runs at the wrong rate (pclk_logic 25 MHz = +4.2 % fast;
divider 32 = 32× slow); CRU CLKGATE0 bit 12 — ch1 frozen; CLKGATE8 bit 14 (pclk_timer) — APB accesses with pclk gated: undocumented,
by REC:T22 (a gated APB store lost silently, the read stale) most likely a lost store and a stale read rather than a stall (T-TM7); SOFTRST1 bit 4/5 — channel held in reset, ch1 → time = ~0 = a huge forward jump; bit-band alias
writes to INTSTATUS — RMW of a W1C word. Defences: kernel-only access (the app checker / VM refuse the range and its alias; zero run-time
cost for checked apps); the clock-advance check and the overdue-deadline check ([A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md), [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](03-alarms.md)); a per-handler entry counter
read by the WDT pre-reset handler diagnoses storms. Fine timing by apps (a timing side channel): [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md) § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| T-TM2: mode bit — ch0, LOAD = 24,000, mode 0, interrupt masked; after 10 ms read INTSTATUS, clear it, wait 1 ms, read CURRENT_VALUE0 | T.02.316-D | still counting (between 0 and 24,000, changing) | stuck at 0 or 0xFFFFFFFF: 0 = one-shot, swap R.021101-2 | R.021101-2 |
| T-TM6: is INTSTATUS set while the mask bit is 0? ch0 mode 1, LOAD 24, mask 0, enable; after 10 µs read INTSTATUS | T.02.320-D | 1 (status independent of mask) | 0: polling needs the unmask bit with the NVIC line disabled | polling design |
| T-TM7: WDT running, step mark in PMU-SRAM, gate CLKGATE8 bit 14, read CURRENT_VALUE0, then store LOAD_COUNT0 and read it back with the clock on | T.02.321-W | a value returned and the store lost, no stall (as the gated I2C0 store of REC:T22 2027-01-01) | a stall and a watchdog reset | gated-APB access class for every block |
| Does line 18 reach core B? | T.02.056-W ([A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md)) | | | |



## 10. Cross-links
- Up: [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (lines 18/19), [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) (clock domains), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (gate and reset ids).
- Down: C3.03.01 The time base: one crystal-locked TIMER channel for both cores (time base), C3.03.02 Alarms and tickless operation; the timer interrupt's worst case (alarms and tickless).
- Sideways: [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](02-time-base-facts.md), [A2.11.03 TIMER ch0 as the alarm: countdown, spacing, lateness](03-alarms.md), [A2.11.04 TIMER: stock quirks](04-stock-quirks.md), [A2.01.09 SysTick: the core's 24-bit timer](../01-cortex-m3-cores/09-systick.md) (SysTick), [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) (bit-band).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, munix@8e4d7b4, stock-V1.7.8, REC:M3b, REC:T10, REC:T34, REC:T43, ARM-DDI0337H.
