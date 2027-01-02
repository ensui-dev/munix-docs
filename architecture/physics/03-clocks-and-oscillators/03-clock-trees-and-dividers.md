# A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode

> A1.03.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How is a chip's clock distributed from one PLL to every block, what happens to each block when a divider or mux
changes, and how must switching be done so no block sees a broken clock?

**Answer.** On the RKNanoD one crystal and one PLL feed a **glitch-free mode mux** (slow = crystal/(n+1), normal = PLL) whose output
`PLL_MUX_CLK` — not the PLL itself — is what every "PLL"-selected block receives; integer dividers and gates follow. Core A's clock
*is* the PD_LOGIC AHB clock, the APB clock is it divided by 1/2/4/8, and the SysTick reference is it divided again. A change of the
core clock (divider, mode mux, crystal divider) therefore changes at the same instant every peripheral on PLL_MUX_CLK and every
counter that counts pclk (watchdog, I2C SCL, UART on pclk, TIMER on pclk); only clocks on the **24 MHz select**, the **ACODEC PLL**
or the **USB PHY** survive unchanged, and a divider plan that keeps pclk constant (e.g. 36 MHz at T-144) spares the pclk counters. A
mux switch between unrelated clocks can emit a runt pulse shorter than a flop's minimum; the hardware mode mux is glitch-free, PLL
post-divider changes are not. A fractional divider jitters by up to one input period (2 ns at 491.52 MHz, 42 ns at 24 MHz): unusable
as an audio master clock. A pclk rise shortens the watchdog period, so the period is raised before a rise and lowered after a fall.
**Status:** facts [V] (TRM figures and registers, with noted contradictions); constraints SETTLED where forced by [V]; SysTick's role
OPEN C-13.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010303-1 | The CRU: one crystal input (xin24m), one PLL (APLL), a glitch-free mode mux, dividers, two fractional dividers (I2S0, I2S1), gates for every clock, soft resets for every block, a global soft reset, and the reset sequencer (NPOR and the watchdog reset → chip reset) (home: A2.04.03 clock tree and selects). | [V] | RKNanoD TRM V1.0 §§ 3.1-3.5 |
| F.010303-2 | Tree: xin24m → (24M consumers: timers, SARADC, UART/SD/SPI "24m" selects, PMU, USB PHY ref, clk_12m = 24M/2) and → /(MODE_CON[13:8]+1) and APLL → MODE_CON[0] glitch-free mux (0 slow = crystal/div, 1 normal = PLL) → **PLL_MUX_CLK**. USB PHY 480M → MODE_CON[4] → usb480m; ACODEC PLL → MODE_CON[5] → clk_acodec_pll. PLL_MUX_CLK \| usb480m → CLKSEL0[3] → G0_0 → /(CLKSEL0[2:0]+1) → hclk/fclk_sys_core (core A), /(CLKSEL0[6:4]+1) stclk_sys_core (SysTick ref), hclk_logic_pre (PD_LOGIC AHB), /2^CLKSEL1[9:8] pclk_logic_pre (APB), hclk/pclk_pmu_pre; PLL_MUX_CLK \| usb480m → CLKSEL0[15] → /(CLKSEL0[14:12]+1) → hclk/fclk_cal_core (core B, PD_HIGH bus), /(CLKSEL0[10:8]+1) stclk_cal_core. I2S1: PLL_MUX_CLK \| clk_acodec_pll (CLKSEL3[15]) → /(CLKSEL3[6:0]+1) → {div, frac (FRACDIV_CON1), clk_12m} → clk_i2s1. SDMMC/EMMC: PLL_MUX_CLK \| 24M (CLKSEL7), SPI (CLKSEL8), SFC (CLKSEL10), EBC (PLL \| usb480m), UART0-5 (CLKSEL9-12; UART1: PLL / 24M / usb480m), SARADC 24M/(CLKSEL6+1), TIMER0/1 24M \| pclk (CLKSEL2), ACODEC 24M, USB PHY 24M, test out (CLKSEL11), PVTM ring → G5_10. | [V] | RKNanoD TRM V1.0 fig. 3-2..3-4, § 3.7 |
| F.010303-3 | Everything that "selects PLL" takes PLL_MUX_CLK, the output of the mode mux, not the PLL itself [V fig. 3-2 labels]. Only clocks on the 24M select, the ACODEC PLL, or the USB PHY survive a core-clock change unchanged [D]. | [V] + [D] | RKNanoD TRM V1.0 fig. 3-2 |
| F.010303-4 | Bus clocks derive from core A's clock: hclk_logic = core A clock; pclk_logic = core A clock / 1, 2, 4 or 8 (the figure says "Div 1~8", the register ÷1/2/4/8) [V]. Measured APB = 24 MHz at core A 48 MHz (reset divider ÷2) [M]. Every APB peripheral that counts pclk (WDT, I2C SCL, PWM on pclk, TIMER on the pclk select, GPIO debounce) changes speed with every change of core A's clock or the APB divider. | [V] + [M REC:T10 2026-12-21, core A 48 MHz, one unit] | RKNanoD TRM V1.0 CLKSEL1, fig. 3-2; REC:T10 |
| F.010303-5 | Crystal-divided mode: whole system at 24 MHz/(n+1) via CRU_MODE_CON [V]; stock V1.7.8 uses it at or below 24 MHz, down to 375 kHz (n = 63) [AP30 stock]. | [V] + [AP30 stock analysis] | RKNanoD TRM V1.0 § 3.7 MODE_CON |
| F.010303-6 | SysTick reference stclk = f_core/(CLKSEL0[6:4]+1) (reset /4) [V]; the Cortex-M3 requires FCLK ≥ 2.5 × STCLK [V]. With SYST_CSR.CLKSOURCE = 1 SysTick counts the processor clock instead, which also follows the core divider [V]. | [V] | RKNanoD TRM V1.0 CLKSEL0; DDI 0337G § 8.2.2; DDI 0403E (SYST_CSR) |
| F.010303-7 | WDT timeout = 2^(16+TORR)/f_pclk: it changes by 2^Δk on every APB divider change and in proportion to every core-A change (home: A2.10.02 clocking). | [V] + [D] | RKNanoD TRM V1.0 ch. 20 |
| F.010303-8 | Fractional divider: f_out = f_in·num/den with den ≥ 20·num ("divider factor must be larger than 20"; "applies only to generate low frequency clock like I2S"). | [V] | RKNanoD TRM V1.0 §§ 3.5, 3.10.2 |
| F.010303-9 | PLL post-divider change: "a short pulse with width equal to as little as one VCO period" (§ 3.6) / "minimum width … twice the period of the VCO" (§ 3.10 C); glitches cannot occur on the other outputs; switching BYPASS may glitch; "When power on or changing PLL setting, we must force PLL into slow mode". | [V] | RKNanoD TRM V1.0 §§ 3.5, 3.6, 3.10 C |
| F.010303-10 | CRU registers are write-masked: bits 31:16 are per-bit write enables for 15:0, so independent bits can be changed single-copy-atomically; stock's read-modify-write of CLKGATE7 re-introduces a race. APLL_CON2 and the FRACDIV registers have no mask (whole-word writes) (home: A2.04.01 registers). | [V] + [AP30 stock] | RKNanoD TRM V1.0 § 3.7 |
| F.010303-11 | No clock monitor, no loss-of-lock event, no reset-cause register. | [V absence] | RKNanoD TRM V1.0 ch. 3 |
| F.010303-12 | Block open: gate on → wait ≥ 2 cycles of the block's slowest clock → release reset → wait → configure; close: quiesce → assert reset → gate off [D from V]. Stock inserts ~5 µs after resets [AP30 stock]; the TRM gives no figure; at a 750 kHz SARADC clock 5 µs is ~4 cycles. Entry order: gates of needed blocks on, resets of needed blocks released, resets of unused asserted, gates of unused off. | [V] + [D] + [AP30 stock] | RKNanoD TRM V1.0 § 3.7 (gates, soft resets) |
| F.010303-13 | Stock frequency-change protocol: mask the audio service, notify core B (mailbox cmd 2, ack ≤ ~50 ms), suspend DMAC1 channels 0-4 (I2S channel 5 keeps running), program, resume, notify core B (cmd 4), re-time SysTick, re-derive card and LCD timings [AP30 stock]. munix@8e4d7b4's core-clock switch: core A and APB dividers only, PLL and core B untouched, interrupts masked for the switch, DMA channels paused; pclk kept at 25 MHz at both of its points (200 MHz ÷8, 50 MHz ÷2) [V code]. | [AP30 stock analysis] + [V code munix@8e4d7b4] | munix@8e4d7b4:soc/rknanod/coreclk/coreclk.c:14-23 |
| F.010303-14 | munix@8e4d7b4: timeouts are µs from the 24 MHz timer (`port_now`), not cycles; the card identification clock (400 kHz) is computed from the actual source (crystal or PLL); UART1 runs from the 24 MHz select; the wheel sampler runs on SysTick with CLKSOURCE = processor clock. | [V code munix@8e4d7b4] | munix@8e4d7b4:soc/rknanod/clk/clk.c:30-35, soc/rknanod/mshc/mshc.c:79-86, :303, soc/rknanod/uart/uart.c:76, services/input/input.c:37-103 |

## 3. Derivation

### 3.1 A clock tree is a fan-out of one edge stream
*Statement.* Every block's clock is the same edge stream divided and gated; a block's behaviour in time (baud rates, timeouts, sample
periods) is a count of its clock's edges, so changing an upstream divider rescales every downstream "time" at once.
*Assumptions.* F.010303-2/-3 [V].
*Consequence.* The set of blocks affected by a change is the downstream cone of the changed node. For the core-A divider, the mode
mux and the crystal divider that cone is every PLL_MUX_CLK consumer, the AHB/APB clocks and the SysTick reference; for CLKSEL1 it is
every pclk counter (F.010303-4). Only the 24M branch, the ACODEC PLL branch and usb480m are outside it. A core-A step that changes
the APB divider in the opposite direction keeps pclk — and every pclk counter — unchanged (munix@8e4d7b4 keeps 25 MHz; the T-144
variant PV-36 keeps 36 MHz with core A ∈ {144, 72, 36} at ÷4/÷2/÷1) [D].

### 3.2 Integer dividers and the rational grid
*Statement.* An integer divider gives f/N exactly, with no added jitter beyond the source's; a set of integer dividers reaches only
f·(1/N) values, so frequency policy moves in discrete steps (PLL/1..8 for each core, APB /1, 2, 4, 8).
*Assumptions.* The CRU's core dividers re-time a change to their own output (used this way by stock and munix, F.010303-13) [D/M].
*Consequence.* Divider-only frequency changes need no re-lock (62.5-375 µs saved per change, A1.03.02 § 3.2) and cause no glitch; the
PLL stays fixed and re-locks only when entering or leaving a deep-idle state. The reachable ladders per PLL setting are A2.04.09's.
*Breaks if* a divider change is not re-timed on some branch (not observed in the REC:T14 switch runs).

### 3.3 Why a mux switch can break a clock, and what "glitch-free" means
*Statement.* Switching a combinational mux between two asynchronous clocks can output a pulse shorter than either clock's high or low
time (a runt); a runt shorter than a flop's minimum pulse width or than the critical path produces setup/hold failures or
metastability in every flop downstream.
*Assumptions.* Standard clock-switching circuit [S]; F.010303-2, -9 [V].
*Proof sketch.* At the switch instant the output follows clock A until the select changes, then clock B; if A has just risen and B is
low, the output is high only for the interval between A's rise and the switch: arbitrarily short. ∎ A glitch-free mux synchronises
the select into each clock domain and switches only while both clocks are low (hold old until its falling edge, then enable new at
its next falling edge), so every output phase lasts at least a full phase of one of the clocks [S]. The RKNanoD's mode mux is
glitch-free (F.010303-2); the PLL's post-divider and BYPASS paths are not (F.010303-9): a post-divider pulse can be two VCO periods =
4.6 ns at VCO 432 MHz (5 ns at 400), enough to mis-latch a core or an SRAM read (A1.01.06 timing limits of synchronous logic § 3.1).
Hence: PLL factors change only in slow mode; BYPASS is never switched in operation.

### 3.4 Counters that count a derived clock
*Statement.* Any hardware counter clocked from the cone of § 3.1 changes its wall-clock meaning with the clock.
*Assumptions.* F.010303-4, -6, -7 [V].
*Instances* [D]: WDT period ×2^Δk on an APB change (F.010303-7); a watchdog programmed for a 50 MHz APB takes ~133× longer to fire at
a 375 kHz crystal-divided clock; SysTick's reference is f_core/(n+1) (F.010303-6), and its processor-clock source follows the core
divider too, so SysTick is not a time base across clock changes (C-13); I2C SCL and UARTs on pclk/PLL select change rate mid-byte;
the SD card clock on the PLL select moves with the PLL output (not with the core divider). The divider constraint FCLK ≥ 2.5·STCLK
forces CLKSEL0[6:4] ≥ 2 (divide by ≥ 3); the reset value /4 satisfies it.
*The watchdog order* [D]: after a pclk rise by 2^Δk the same TORR fires 2^Δk sooner; to be never too short, the period is raised
(TORR increased) **before** a clock rise and lowered **after** a fall; a re-arm only in the post-change hook leaves a window in which
the watchdog can fire early (after a rise) — C-61. The watchdog has no off switch (C-68), so "disable it for the change" is not an
option.
*Consequence.* A single clock-change notification re-programs WDT TORR (in the order above), SysTick, UART divisors, I2C dividers,
MSHC CLKDIV and VOP timing before interrupts reopen (C3.03.05 clock change notification); every timeout is written in µs from the
24 MHz timer (TIMER ch1 on the 24M select), never as a cycle count (F.010303-14); storage uses the 24M select or holds a lock against
frequency changes; UART1 stays on the 24M select.

### 3.5 Fractional dividers jitter by one input period
*Statement.* A fractional divider with ratio num/den produces the right average frequency by dropping input pulses in a periodic
pattern; each output edge lies on an input edge, so the output's time-interval error has a peak of up to one input period 1/f_in.
*Assumptions.* F.010303-8 [V]; pulse-swallowing implementation [S].
*Derivation* [D]: at f_in = 491.52 MHz the peak error is ~2 ns; at 24 MHz 42 ns. The TRM's den ≥ 20·num keeps the pattern short
relative to the output period but does not remove the error. For an audio master clock the required jitter is in the ps range
(A1.03.04 jitter and phase noise): a fractional divider is unusable at hi-fi quality; stock uses the integer ACODEC PLL path instead.

### 3.6 Synchronous resets need a running clock
*Statement.* A synchronous reset takes effect only on clock edges; asserting or releasing it with the block's clock gated does nothing
until the clock returns, and gating a block before asserting reset can freeze it mid-transfer with its bus handshake pending.
*Assumptions.* Synchronous reset design [S]; F.010303-12.
*Consequence.* Order: clock on → reset asserted/released with the clock running for ≥ ~10 cycles of the block's own clock (stock's
5 µs is only ~4 cycles at 750 kHz) → configure; close: quiesce → reset → gate.
*Breaks if* a block uses an asynchronous reset (then the clock is not needed to assert it, but still to leave reset cleanly) [U per
block].

### 3.7 Slow mode as a power and safety state
*Statement.* Slow mode (PLL_MUX_CLK = 24 MHz/(n+1)) is the safe state for any PLL change and the lowest-power running state without
the PLL; but every PLL_MUX_CLK consumer crawls with it (at n = 63, 375 kHz: APB/8 → 47 kHz pclk, WDT period ×64 relative to 24 MHz).
*Assumptions.* F.010303-5, -9 [V].
*Consequence.* Before PLL work, the system goes to slow mode; peripherals that must keep working across it sit on the 24M select or
the ACODEC PLL; PLL-off playback re-derives all of them (A1.03.02 plls § 3.6).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010303-1 | A peripheral whose timing must survive core-clock changes needs a clock outside the core cone (24M select, ACODEC PLL) or a lock that defers frequency changes while it transfers. The assignment: A2.04.03 clock tree and selects, C3.03.05 clock change notification. | § 3.1; F.010303-3 | RAM 0 · code 0 (a select bit) or a lock word (4 B) · cycles: lock take/release per transfer ≈ 10 [D] · battery 0 | UART framing errors, SD CRC errors, I2C misaddressing during a change | SETTLED (forced by F.010303-3) |
| R.010303-2 | Every change inside the core cone rescales every counter in it (WDT, SysTick, UART, I2C, MSHC, VOP); each must be re-derived before interrupts reopen, and the watchdog period must be raised before a pclk rise and lowered after a fall (it has no off switch). The procedure: C3.03.05 clock change notification; door operations B5.01.02 core dividers. | § 3.4; F.010303-7 | RAM ≈ 4 B per consumer (its divisor) [D] · code ≈ 20-40 B per consumer [D] · cycles: one APB write per consumer ≈ 2 pclk each (6 consumers ≈ 12 pclk ≈ 0.33 µs at pclk 36 MHz) · battery 0; none if pclk is kept constant (O.010303-4) | a watchdog 4× too short (reset mid-flash-write) or too long; Bluetooth garbage; DAC I2C writes at 4× speed | SETTLED (forced by F.010303-4, -7) |
| R.010303-3 | A timeout counted in CPU or bus cycles changes with the clock; only the 24 MHz timer gives a clock-independent time. The convention: C3.03.05 and every driver. | § 3.4; F.010303-14 | RAM 0 · code 0 · cycles 0 · battery 0 | timeouts too short/long at a low clock; late audio refill | SETTLED (forced by F.010303-2) |
| R.010303-4 | Clock sources can be switched safely only through glitch-free muxes in the documented sequence; PLL factors only in slow mode; BYPASS never; a fractional divider cannot serve as an audio master clock. The procedure: A2.04.06 frequency change procedure. | § 3.3, § 3.5; F.010303-9 | RAM 0 · code 0 · cycles: the system at 24 MHz for one lock time per PLL change · battery 0 | runt pulses (silent corruption); ns-level MCLK jitter | SETTLED (forced by F.010303-8, -9) |
| R.010303-5 | A block's synchronous reset acts only with its clock running (≥ ~10 of its own cycles), and a block gated mid-transfer freezes with its handshake pending. The open/close order: A2.04.04 gates and soft resets, B3.01.07 bring-up order. | § 3.6; F.010303-12 | RAM 0 · code 0 · cycles: ≈ 10 block-clock cycles per reset edge (≈ 13 µs at 750 kHz, < 1 µs at 24 MHz) · battery 0 | a block frozen mid-transfer; DMA waiting on a handshake forever | SETTLED (forced by F.010303-12) |
| R.010303-6 | CRU bits can be changed atomically only with masked writes; a read-modify-write can undo a concurrent writer's bit; unmasked registers (APLL_CON2, FRACDIV) need a single owner. The owner table: B5.00.03 register ownership table. | F.010303-10 | RAM 0 · code 0 · cycles 0 (a masked write costs the same as a plain one) · battery 0 | a concurrent writer's bit undone | SETTLED (forced by F.010303-10) |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| clock change notifies every timing consumer before interrupts reopen | C3.03.05 clock change notification, A2.04.06 frequency change procedure | WORKING |
| SysTick only as a retimed sampler or profiler | C3.03.03 systick role | OPEN C-13 |
| watchdog period raised before a clock rise, lowered after a fall; no off switch | A2.10.02 clocking | SETTLED (C-61, C-68) |
| VOP timing re-derived on clock change | C8.01.05 clock change rule | WORKING |
| owner table, refusal list, rate requests not register values | A2.04.08 guard facts | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010303-1 | Crystal-divided mode at 375 kHz | watchdog, SysTick, UART from pclk scale too: a WDT set for a 50 MHz APB takes 133× longer; re-program at every change | None: follows from F.010303-7 |
| E.010303-2 | Frequency change during an I2C transfer | SCL period changes mid-byte → the I2C driver holds a "no frequency change" lock during transfers, or pclk is kept constant | None: follows from § 3.4 |
| E.010303-3 | Frequency change during UART RX on the PLL select | framing errors → UART1 on the 24M select | None: code reading |
| E.010303-4 | Crystal mode or a divider change during card identification | identification clock out of range (must be ≤ 400 kHz) → derive it from the actual source frequency | None: code reading |
| E.010303-5 | Core A or the bus switched to usb480m while the PHY's 480 MHz is not running | core A's clock source dead (class C, no watchdog) → refuse usb480m for core A and the bus; allow only for UART1/EBC with the PHY proven on | T.02.157-W |
| E.010303-6 | Masked write with the wrong width (0x0001_0000 meant as "bit 16") | changes bit 0's enable only → clears bit 0: the API takes ids, not raw words | None: API design check |
| E.010303-7 | SysTick used as a time base across a clock change | its period changes with the core divider → C-13 working position | T.02.057-W |
| E.010303-8 | A pclk rise with the watchdog re-armed only after the change | the old TORR fires 2^Δk sooner in the window before the re-arm → raise the period before the rise | None: follows from § 3.4 (C-61) |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010303-1 | Divider-only frequency policy with the PLL fixed | no re-lock (62.5-375 µs per change), no glitch | RAM 0 · code 0 · cycles 0 · battery 0; steps are discrete (A2.04.09 ladders) | C4.01.02 core clock regime; B5.01.02 core dividers | SETTLED (T-144) |
| O.010303-2 | Core A from the crystal in slow mode with a divider when only I2S DMA runs | lowest core power without the PLL | RAM 0 · code: re-derivation of every PLL_MUX_CLK consumer [U] · cycles: a relock on leaving · battery 0; valid only when all running peripherals are on 24M or the ACODEC PLL | C4.01.05 pll off playback | PENDING T.01.101-B |
| O.010303-3 | Shadow CRU state in RAM | avoids APB reads (≈ 2 pclk ≈ 56 ns each at pclk 36 MHz) | RAM ≈ 40-80 B (gate and select words) [D] · code ≈ 20 B · cycles −8 core cycles per avoided read at 144 MHz · battery 0; correct only while the kernel is the single writer | B5.00.03 register ownership table | WORKING |
| O.010303-4 | Keep pclk constant across core-A steps by moving the APB divider opposite to the core divider (PV-36: 36 MHz at core A 144/72/36) | no WDT, I2C, PWM, debounce or pclk-TIMER re-derivation on a core step | RAM 0 · code 0 · cycles 0 · battery: pclk-clocked logic runs at 36 MHz even at core 36 MHz (pclk = hclk there) [D] | C4.01.02 core clock regime; B5.01.02 | SETTLED (PV-36) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010303-1 | arbitrary flop state, even core registers | runt pulse from a non-glitch-free switch (post-divider in normal mode, BYPASS) | none (may crash later) | reset | R.010303-4 |
| C.010303-2 | watchdog period, SysTick, UART baud, I2C speed | divider changed without re-deriving counters, or the watchdog re-armed after a rise | resets with no fault record; I2C NACKs; UART framing errors | re-derive | R.010303-2 |
| C.010303-3 | a storage command in flight | card clock on the PLL select moves mid-transfer | CRC / timeout | retry; never CMD0 while busy (C6.01.01 write counts when finished) | R.010303-1 (24M select or lock) |
| C.010303-4 | everything (clock death, no watchdog) | mode mux / core source switched to a dead source (usb480m without PHY, PLL powered down in normal mode) | none | 8 s power-key reset | refusal list (A2.04.05 clock death ids) |

## 8. Protection and security

- The CRU is the most dangerous block after the PMU: a stray write can stop every clock including the watchdog's (only the 8 s key
  ends it) or rescale every timing silently (A2.04.05 clock death ids). The CRU is kernel-only and never mapped for apps or core B; DMA
  descriptor validation excludes 0x4018_0000-0x4018_FFFF; the clock manager takes rates and ids, not register values (A2.04.08 guard
  facts). Weakest path: any native code can write the CRU (no MPU); not persistent past the 8 s cut.
- CLKSEL11 test clock + the CLK_OBS mux would drive a clock onto GPIO2_3, the charger's status input (contention): never muxed on the
  AP30 (A2.06.07 mux hazards).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does usb480m with the PHY off stop a consumer? | **T.02.157-W**: point UART1 at usb480m with the PHY suspended, send a byte, read USR.BUSY | UART stays busy (clock absent) | byte goes out (usb480m falls back to 24M) | E.010303-5 |
| Does gating clk_sys_core also stop pclk_logic and so the WDT? | **T.02.150-W** | no WDT reset; frozen until the 8 s key | WDT resets within ~1 s | class C extent |
| What are STCLK_CON0/1 (SysTick calibration source?) | **T.02.057-W** | SYST_CALIB.TENMS follows STCLK_CON0 | no change | SysTick calibration (C-13) |
| Fractional-divider jitter in practice | None: § 3.5 is a bound from the mechanism, and the integer ACODEC path is used | — | — | — |

## 10. Cross-links

- **Up:** [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../../chip/04-cru/03-clock-tree-and-selects.md) — every select and divider of the
  tree; [A2.04.01 CRU registers and write-mask semantics](../../chip/04-cru/01-registers.md) — masked and unmasked registers; [A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](02-plls.md)
  — the PLL feeding the mode mux and its lock time; [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](01-crystal-oscillators.md) — the 24 MHz source
  of the slow branch.
- **Down:** [A2.04.06 Frequency-change procedure](../../chip/04-cru/06-frequency-change-procedure.md) — slow mode, dividers and
  consumers in order; C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen
  — re-derivation of every counter before interrupts reopen; C3.03.03 SysTick's role: wheel sampler while the wheel moves, profiling counter otherwise
  — the open question of what SysTick may be used for; [A2.10.02 Watchdog: clocking](../../chip/10-watchdog/02-clocking.md) —
  TORR per pclk and the raise-before-rise order; C8.01.05 Clock-change rule: TIMING legal for the higher clock before hclk rises; VOP and DMA idle
  — VOP timing after a change; [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../../chip/04-cru/08-guard-facts.md) — refused CRU writes;
  [A2.04.05 Clock death and the other dangerous CRU fields](../../chip/04-cru/05-clock-death-ids.md) — clock ids whose change kills the system;
  [B5.01.02 Core divider switch within the table (door operation 2)](../../startup/07-door-operations/02-clk-core-div.md) — the door operation that changes
  core and APB dividers.
- **Sideways:** [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](../01-cmos-and-logic/06-timing-limits-of-synchronous-logic.md) —
  runt pulses as setup failures; [A1.03.04 Jitter and phase noise: jitter → SNR, which clock converts, what the kernel can and cannot affect](04-jitter-and-phase-noise.md) — the ps budget a fractional
  divider misses; [A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save](../01-cmos-and-logic/04-clock-gating.md) — the gates in the tree and the stall on a gated
  slave; R1.01.13 C-13 SysTick's role: profiling counter only, or the wheel sampler — the
  open conflict.

## 11. Sources

- RKNanoD TRM V1.0 ch. 3 (fig. 3-2..3-5, §§ 3.1-3.7, 3.10, 3.10.2), ch. 20 (watchdog); Arm DDI 0337G § 8.2.2; Arm DDI 0403E
  (SysTick registers).
- [S] standard glitch-free clock-multiplexer design (e.g. R. Mahmud, "Techniques to make clock switching glitch free", EE Times, 2003).
- Device records REC:T10 (2026-12-21), REC:T14.
- munix@8e4d7b4: soc/rknanod/coreclk/coreclk.c:14-23; soc/rknanod/clk/clk.c:30-35; soc/rknanod/mshc/mshc.c:79-86, :303;
  soc/rknanod/uart/uart.c:76; services/input/input.c:37-103.
