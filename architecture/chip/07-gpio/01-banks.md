# A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction

> A2.07.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what are the RKNanoD's three GPIO controllers, where do they live, what do their data/direction registers do, and what state
does each keep across each reset? **Answer:** three Synopsys DW_apb_gpio instances with one 32-bit port each: **GPIO0** (0x4016_0000) and
**GPIO1** (0x4017_0000) on the PD_LOGIC APB, **GPIO2** (0x5003_0000) on the PMU bus in the always-on **PD_PMU** — so GPIO2 holds POWERHOLD,
PLAYON and most control lines through sleep and most resets, and has **no soft reset**. Registers: SWPORT_DR / SWPORT_DDR (reset: every pin
input), six interrupt registers, EOI, EXT_PORT, LS_SYNC. **There is no write mask, no set/clear register and no bit-banding** at these
addresses: every single-bit change of DR, DDR or an interrupt-configuration register is a read-modify-write ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md)). DR reads back the
last value written, not the pin. 56 bonded pins (26/12/18). Stock V1.7.8's reboot writes **DDR = 0 on all three banks, GPIO2 included** (POWERHOLD
becomes an input). Facts **SETTLED** [V TRM ch19]; EXT_PORT for outputs **[U]** (T.02.230-W); GPIO2
across a watchdog reset: levels **kept** (measured, REC:T40), GPIO0/1 across it **[U]** (C-21; T.02.010-W); rules **WORKING**.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020701-1 | Bases: GPIO0 0x4016_0000, GPIO1 0x4017_0000 (APB, PD_LOGIC); GPIO2 0x5003_0000 (PMU bus, **PD_PMU**); 64 KiB windows, registers 0x00-0x60; TRM ch19 "GPIO", p. 320-326 | [V] | TRM-RKNanoD-1.0 fig. 2-1 p. 17 · TRM-RKNanoD-1.0 ch19.3 p. 321-322 |
| F.020701-2 | IP: Synopsys DesignWare **DW_apb_gpio**, one port (A) of 32 bits per instance: register names `GPIO_SWPORTA_*`, `PORTA_EOI`, `EXT_PORTA`, `LS_SYNC`, debounce, combined interrupt | [V] [S] | TRM-RKNanoD-1.0 ch19.4 uses the IP's "Port A" names · Linux `drivers/gpio/gpio-dwapb.c` same layout |
| F.020701-3 | Clocks: `pclk_gpio0` CLKGATE9 bit 4, `pclk_gpio1` CLKGATE9 bit 5 (PD_LOGIC APB); `pclk_gpio2` CLKGATE5 bit 4 behind `pclk_pmu` / `hclk_pmu_apb_brg` (PMU APB) | [V] | TRM-RKNanoD-1.0 ch3.7 p. 42, 47 |
| F.020701-4 | Resets: GPIO0 `gpio0_srst` SOFTRST2 bit 8, GPIO1 bit 9; **GPIO2 has no soft reset** in the CRU (the PMU's SOFTRST_CON bit 1 resets GPIO2: [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md)) | [V] | TRM-RKNanoD-1.0 p. 51 · TRM-RKNanoD-1.0 ch5.4 |
| F.020701-5 | Interrupts: GPIO0 = line 38, GPIO1 = 37, GPIO2 = 36; level, active high; no DMA requests (interrupt semantics: [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](03-interrupts-debounce-wake.md)) | [V] | TRM-RKNanoD-1.0 table 2-1, 2-2 |
| F.020701-6 | AP30 use: **USED**: 56 bonded pins (GPIO0_0-0_25, GPIO1_0-1_11, GPIO2_0-2_17), POWERHOLD and the power key on GPIO2, wheel edges on IRQ 36 | [V] | DS-RKNanoD-1.8 · stock-V1.7.8 · munix@8e4d7b4 |
| F.020701-7 | State through resets and power states: VD_LOGIC off → GPIO0/1 **lost**, GPIO2 **kept**; CRU global soft reset 0xFDB9 → all three **kept** ("all logic except GRF and all GPIOs") | [V] | TRM-RKNanoD-1.0 ch3.4, ch3.10.3, table 5-1 |
| F.020701-8 | **Output path:** SWPORT_DR bit n is the level the pad drives when SWPORT_DDR bit n = 1 **and** the pad's IOMUX select is 00; reading DR returns **the last value written, not the pin** | [V] | TRM-RKNanoD-1.0 p. 322 |
| F.020701-9 | **Input path:** EXT_PORT returns the pad's synchronised input level. For an output pin the TRM contradicts itself: the register description says EXT_PORT "reads the data register", the function description (ch19.4.1) says it shows "the value on the signal, regardless of the direction"; the DW IP reads the pad input buffer (Linux gpio-dwapb reads EXT_PORTA for inputs only) | [V] [S] → T.02.230-W | TRM-RKNanoD-1.0 p. 323-324 · DW behaviour |
| F.020701-10 | Physics: the pad driver is a CMOS push-pull stage; DDR enables it (tri-state otherwise). "Open drain" is emulated by DR = 0 and toggling DDR (driven low / released to the pull-up), as stock does for the RTC I2C pins and munix@8e4d7b4 for I2C bus recovery (`soc/rknanod/i2c/i2c.c:113-114`). Thresholds, drive and pulls per domain: [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](../06-grf/06-io-domains.md) | [V] | stock-V1.7.8 · munix@8e4d7b4 |
| F.020701-11 | Register map (identical for the three): 0x00 SWPORT_DR, reset 0, RW (output levels; reads back the last written value); 0x04 SWPORT_DDR, reset 0, RW (1 = output; reset: **every pin input**); 0x30 INTEN; 0x34 INTMASK; 0x38 INTTYPE_LEVEL; 0x3C INT_POLARITY; 0x40 INT_STATUS (RO); 0x44 INT_RAWSTATUS (RO); 0x48 DEBOUNCE; 0x4C PORT_EOI (WO); 0x50 EXT_PORT (RO, pad input levels); 0x60 LS_SYNC (bit 0: synchronise level interrupts to pclk). Interrupt-register semantics in [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](03-interrupts-debounce-wake.md) | [V] | TRM-RKNanoD-1.0 p. 321-325 |
| F.020701-12 | Offsets not listed (0x08-0x2C, 0x54-0x5C, 0x64+) are DW registers for ports B-D and configuration IDs this configuration does not document; reading unused locations returns 0, "no error mechanism in the APB". The DW IP's `GPIO_VER_ID_CODE` / `CONFIG_REG1/2` at 0x6C-0x74 may exist | [V] [S] [U] | TRM-RKNanoD-1.0 ch19.4.2 · Linux gpio-dwapb |
| F.020701-13 | Write-hazard classes: **RMW-needed** (DR, DDR, INTEN, INTMASK, INTTYPE_LEVEL, INT_POLARITY, DEBOUNCE), **write-1-to-act** (EOI: safe without a read), **read-only** (INT_STATUS, RAWSTATUS, EXT_PORT) | [D from F.020701-11 and F.020701-15] | — |
| F.020701-14 | GPIO2's register clock follows `pclk_pmu_pre`, which in normal mode branches from the PD_LOGIC APB clock (fig. 3-2); gating a GPIO block's pclk freezes its registers (DR/DDR keep driving: flip-flops hold state without a clock) but stops edge detection; a store to a block whose pclk is gated is lost and its read returns the old value, with no stall (measured on an I2C block, REC:T22 2027-01-01) | [V] [D] | TRM-RKNanoD-1.0 fig. 3-2 · A2.06.01 F.020601-4 |
| F.020701-15 | **No bit-banding**: 0x4016_0000 / 0x4017_0000 / 0x5003_0000 lie outside the peripheral bit-band region 0x4000_0000-0x400F_FFFF; there is no set/clear register and no write mask | [V] | ARM-DDI0337H bit-band map |
| F.020701-16 | Access cost: APB, ≈ 2 pclk per access (+ ≤ 1 hclk): measured 86 / 78 ns at pclk 24 / 25 MHz (A2.02.05), ≈ 56 ns = 8 core cycles at T-144 with pclk 36; GPIO2 crosses the PMU bridge as well (cost [U], T.02.185-W / T.02.115-W); a read-modify-write = 1 read + 1 write ≈ 4 pclk ≈ 32 core cycles at 200 MHz / APB 8 (0.16 µs), ≈ 16 at T-144 (0.11 µs), plus the PMU bridge for GPIO2 | [V] [M] [D] [U] GPIO2 → T.02.185-W | AMBA APB · REC:T10 |
| F.020701-17 | Stock's GPIO helpers (set direction, set level, get level) read-modify-write DDR / DR through a base table {0x40160000, 0x40170000, 0x50030000}; no interrupt masking seen in the helpers | [V] [U] callers' context | stock-V1.7.8 |
| F.020701-18 | Stock's whole-register direction helper writes a whole DDR; it is used only by the stock reboot routine, which sets **DDR = 0 for GPIO0, GPIO1 and GPIO2** after setting every IOMUX to GPIO and every pull on: POWERHOLD becomes an input with the pad pull-down | [V] | stock-V1.7.8 |
| F.020701-19 | munix@8e4d7b4 `soc/rknanod/include/rknanod/gpio.h`: offsets; `gpio_set_output` (DR RMW, then DDR RMW), `gpio_write` (DR RMW), `gpio_drive`, `gpio_set_input`, `gpio_read` (EXT_PORT); every DR/DDR change goes through one function, `gpio_reg_bits`, which does the read-modify-write **with interrupts masked (PRIMASK)** (`soc/rknanod/src/gpio.c:6-12`). Gaps: no bank owner is enforced beyond that function (**MUNIX, not fixed**); `gpio_read` of an output pin returns EXT_PORT (ambiguous, F.020701-9) | [V] | munix@8e4d7b4 |
| F.020701-20 | munix@8e4d7b4 `board_early_init` (`boards/ap30/base/board.c:24-46`): GPIO0-2 clocks on, GPIO0/1 resets released, POWERHOLD out high (DR before DDR: glitch-free), amplifier and DAC power off first, Bluetooth radio off, backlight off, force_jtag cleared, wheel/power-key pins as GPIO without pulls, charger status as input; the remaining safe states are left to each driver. `board_power_drop` (`board.c:64`): POWERHOLD low via `gpio_write` — the only power-off writer. `rk_reboot`: pins untouched (POWERHOLD stays high through the reset) | [V] | munix@8e4d7b4 |
| F.020701-21 | TRM quirks: register names vary (summary `GPIO_SWPORT_DR`, text `GPIO_SWPORTA_DR`; `GPIO_INT_RAWSTATUS` vs `GPIO_INT_RAWSTAT`); the reset-value column shows "0x00" for 32-bit registers (p. 322-324) | [V] | — |
| F.020701-22 | Unbonded pins 0_26-0_31, 1_12-1_31, 2_18-2_31: DR/DDR bits exist (32-bit registers) but drive no ball | [V] [D] | DS-RKNanoD-1.8 |
| F.020701-23 | Loader: POWERHOLD (GPIO2_6) set as an output driven high (GPIO2 direction and data bit 6) early in stage C, so at image entry it is high; nothing else on GPIO2 is set except the UART1A mux | [V] | NOTES:loader |



## 3. Derivation
**D1. DR reads back what was written, so the classic port-RMW hazard of pin-reading MCUs does not exist.** On MCUs whose port read
returns the pin level, `PORT |= bit` can copy an input level or an externally overridden output into the output latch. Here DR returns the last
written value (F.020701-8), so an RMW of DR never imports a pin level. What remains is the **concurrency** hazard between two writers, proved in
[A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md). Consequence: read levels from EXT_PORT, never from DR; read what you drive from DR (or from a shadow) until T.02.230-W settles
EXT_PORT for outputs [D].

**D2. Reset survival decides boot duty.**

| Reset | GPIO0/1 | GPIO2 | Boot action |
|---|---|---|---|
| Power-on / 8 s hold | reset (all inputs) | reset; POWERHOLD input with pull → board on only by key or VBUS until the loader raises it | full § 4 boot (R.020701-2) |
| Watchdog | levels not read [U] (fig. 3-5 suggests reset; GPIO2 measured kept, T.02.010-W); GPIO0's interrupt polarity kept [M REC:T39] | **kept** [M REC:T40]: POWERHOLD stays high, so a bite on battery is expected to reboot (T.02.007-W) | full boot |
| CRU global 0xFDB9 | kept [V; M REC:T39 for GPIO0's interrupt polarity] | kept [V; M REC:T40] | full boot (state is foreign) |
| SYSRESETREQ | kept: GPIO0's interrupt polarity measured [M REC:T39]; the levels [D from the M13a failure + stock's pre-reboot restore of the pins, which leaves out the USB PHY (a stock defect: [V stock V1.7.8] + [M, device V1.8.3]); the AIRCR value matters, A2.01.06 F.020106-14] | kept [M REC:T40] | full boot |
| VD_LOGIC power-up (sleep exit) | lost (PD_LOGIC) | kept | re-init GPIO0/1 only; GPIO2 interrupt status tells the wake reason |
| PMU_SOFTRST_CON bit 1 | — | reset (POWERHOLD released) | [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md) |

The dangerous combination is GRF kept + GPIO reset (outputs become inputs with whatever pulls software left): its home and the pull rule are
[A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) D2 / R.021003-3. No reset kind guarantees a known GPIO state, so boot writes every owned pin ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) R.020603-2).

**D2a. A dead GPIO block looks alive.** With its pclk gated a GPIO block keeps driving what DR/DDR hold, loses stores and returns old
values on reads (F.020701-14, REC:T22 for an APB block); so a pin set-up is proven by reading back DR/DDR after the clock is known on (and,
for outputs, EXT_PORT once T.02.230-W settles it), never by the absence of a fault (the general rule: A2.02.07 R.A20207-1).

**D3. Contention current of a wrong DDR.** I ≈ (V_OH − V_ext) / (R_on,SoC + R_on,ext). Output stages of 3.3 V CMOS pads have R_on
of tens of ohms [U: no IOH/IOL figures in DS V1.8], so tens of mA: within ESD/latch-up margins for short events, a thermal and electromigration
risk if held [D].

**D4. Why a whole-register store to GPIO2 DR/DDR is forbidden.** GPIO2 holds POWERHOLD (bit 6), PLAYON (5, input), the mute
(1), DAC power (2), BT power (7), the backlight (4), panel reset (15) and more. A whole-register store (stock's `DDR = 0`) changes all of them at
once; the only way to change one pin without touching the others is an RMW inside the bank's critical section or a store from the authoritative
shadow ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md)) [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020701-1 | Every GPIO register is reachable by any code that can form its address (no MPU, no write mask) and holds POWERHOLD, mute, the USB switch, PLAYON and the pin-interrupt controls: all one store away (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); so only the kernel's pin layer writes them; drivers call kernel pin operations and never form a GPIO address (core A only: [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md)); the DMA validator excludes 0x4016_0000-0x4017_FFFF and 0x5003_0000-0x5003_FFFF | F.020701-6 | RAM 0 · code: the pin layer (owned by C1.01.05) · one call per pin change (≈ 10-20 cycles + the RMW) · battery 0 | power-off, unmute, USB flip, PLAYON held, IRQ storm by any native code | WORKING | C1.01.05 GPIO: levels, directions and pin interrupts; C1.00.06 block ownership table; C5.03.02 checker guarantees |
| R.020701-2 | After every reset the GPIO state is foreign or reset (no reset kind guarantees a known state, D2); so at start (core A, interrupts off): (1) clocks on (`pclk_gpio0/1/2`, PMU bridge), GPIO0/1 resets released; (2) GPIO2 DR6 = 1, DDR6 = 1 (POWERHOLD) before anything else on GPIO2; (3) interrupt state of all banks cleared ([A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](03-interrupts-debounce-wake.md)); (4) shadows of DR/DDR = values read back, then every owned pin to its safe state in class order, DR before DDR before IOMUX; (5) NVIC priorities for 36-38, lines enabled only when a driver arms a pin | D2; [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](03-interrupts-debounce-wake.md) | RAM 24 B (DR/DDR shadows of three banks) · code ≈ 150-300 B [E] · ≈ 60-120 APB accesses once per boot (≈ 5-10 µs at pclk 25-36) · battery 0 | a foreign image's pin or interrupt state survives | WORKING | B3.02.04 first set-up: pins and board lines (start stage); B3.01.07 bring-up order |
| R.020701-3 | A whole-register store to GPIO2 DR/DDR changes every GPIO2 output at once, POWERHOLD included (D4); so whole-register stores are banned by the builder except masked RMW (or shadow stores) inside the pin layer | D4 | RAM 0 · code 0 (a build-time check) · 0 · battery 0 | all GPIO2 outputs change at once, POWERHOLD included | WORKING | C13.08.02 post-link scans; C1.01.05 GPIO |
| R.020701-4 | A reset we cause keeps GPIO2 as it is (GPIO2 survives SYSRESETREQ [M REC:T40]); so the teardown writes INTEN = 0 on all banks (EOI implied), leaves outputs in their safe states and **POWERHOLD untouched (high)**; before the deliberate power-off: audio muted, amp off, backlight off, BT off and its pins low, then DR6 = 0 last | F.020701-18 | RAM 0 · code ≈ 40-60 B · ≈ 10-15 APB accesses per reboot / power-off · battery 0 | unplanned power-off on battery (stock's behaviour) | WORKING | B3.02.11 planned-reboot teardown; B5.01.15 door op 15 reset-prepare; C4.05.02 power-off sequence |
| R.020701-5 | Read pin levels from EXT_PORT, driven levels from DR or the shadow; never infer a pad level from DR | D1; F.020701-9 | 0 · 0 · 0 · 0 (EXT_PORT read instead of DR: same cost) | wrong decisions on input levels | WORKING | C1.01.05 GPIO |
| R.020701-6 | Never set DDR or INTEN for unbonded pins (0_26-31, 1_12-31, 2_18-31); their pulls stay on ([A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md)) | F.020701-22 | 0 · code: the builder's pin table · 0 · battery: pulls on unbonded pads draw nothing | floating or driven internal pads | WORKING | C13.09.02 board and SoC description (bonded-pin table); B3.02.04 first set-up: pins |
| R.020701-7 | The CRU owner never resets GPIO0/1 (SOFTRST2 bits 8/9) at run time | D2 | RAM 0 · code ≈ 8 B (one mask test per CRU write) · 1-2 cycles per CRU write · battery 0 | all GPIO0/1 pins fall to inputs: audio stops (GPIO0_12 → 1), amp off | WORKING | B5.00.03 register-ownership table of the door |
| R.020701-8 | `pclk_gpio2` and the PMU bridge are in the CRU "never gate" list ([A2.04.05 Clock death and the other dangerous CRU fields](../04-cru/05-clock-death-ids.md)) | F.020701-14 | 0 · ≈ 8 B (deny-list bit) · 1-2 cycles per CRU write · battery: pclk_gpio2 stays on (µA-level [U]) | GPIO2 stores lost silently and reads stale (REC:T22 for a gated APB block); wheel and power-key edges stop | WORKING | B5.00.03 register-ownership table of the door; C10.02.02 clock death |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020701-1 | Reading DR to learn the pin level | returns the last written value, not the pad: use EXT_PORT | — |
| E.020701-2 | Pin read while its mux ≠ 00 | EXT_PORT still shows the pad level (input buffer common to all functions) [U: DW/Rockchip pad structure]: use only for diagnosis | the bus-recovery test of [A2.15.03 I2C bus recovery: stuck lines, resets mid-transfer](../15-i2c/03-bus-recovery.md) |
| E.020701-3 | GPIO1_0 used as I2S clock and charge GPIO | mux decides; DR changes have no pad effect while muxed to I2S; one owner ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) R.020603-8) | — |
| E.020701-4 | VD_LOGIC off with GPIO0/1 outputs that external parts rely on (USB switch, audio source, amp) | they fall to inputs with pad pulls (or the PMU clamp value, [U]); acceptable states listed in [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) E.020603-1 | T.02.233-W |
| E.020701-5 | Power key held > 8 s | external reset, whatever the GPIO state [M]; none possible; storage must survive it | — |
| E.020701-6 | DDR = 1 on an input pin wired to an external driver (jack detect, charger status, card detect, wheel) | two drivers fight (D3); the pin layer refuses DDR = 1 for input-only pins ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md) R.020702-5) | — |
| E.020701-7 | DDR = 1 on GPIO2_5 (PLAYON) | driven high: holds the regulator enable on in software, no power-off by POWERHOLD, only the external 8 s reset; driven low while the key is pressed: key shorted to ground through the pad [D from the diode-OR]. PLAYON is input-only in the pin table, but no refusal of DDR = 1 was found in the pin layer, and native code that writes the register directly is not stopped (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** PLAYON driven low against the pressed Power key shorts the key's line through the pad, which can damage the pad and take the Power key away. | — |
| E.020701-8 | GPIO2_7 = 1 (BT power) with GPIO2_16/17 driven low; GPIO2_16 high while BT unpowered | BT TX fights GPIO2_17; phantom powering through RX ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) D1) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020701-1 | DR/DDR shadows in RAM | one APB read saved per update (~10-20 cycles) | the shadow must be authoritative; boot re-sync | high | [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md) | adopted by C1.01.05 GPIO (authoritative shadows, boot re-sync); price: 24 B RAM · saves one APB read (2 pclk ≈ 16 cycles at 200/÷8, 8 at T-144) per update · battery 0 |
| O.020701-2 | Group pin updates of one bank into one store | several pins in one RMW | caller batching | high | — | pending in C1.01.05 GPIO (batched pin updates); price: 0 RAM · caller batching · one RMW for several pins |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020701-1 | power state | the POWERHOLD level or direction (DR/DDR bit 6) changed by a stray store, a native app's store or a stray DMA transfer into 0x5003_0000 (whether DMA reaches the PMU bus is open: T.02.205-W) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | not after the fact | restart by key; boot record shows no clean shutdown | R.020701-1, -3 |
| C.020701-2 | pin shadows vs hardware | a writer that bypasses the pin layer | periodic compare DR vs shadow (1 load per bank) | log + rewrite | R.020701-1 |

## 8. Protection and security
* **Reach:** every GPIO register is writable by any code that can form its address (documented: no per-block check [V absence: RKNanoD TRM V1.0, no privilege or access check in any block chapter]; on the device
  no block refused an unprivileged read, pin writes were not tried [M REC:T34]). A native app or core-B code can power the player off
  ([E], emulator run: POWERHOLD driven low, the player powers off 0.12 s after an app's store), unmute audio, move USB to the
  Realtek chip, hold PLAYON high (no soft power-off), or storm IRQ 36 ([E], emulator runs; [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](03-interrupts-debounce-wake.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**.
* **Defence:** kernel-only GPIO access (confined apps and VM modules cannot form the address [E, emulator runs]); builder-checked
  pin ownership and input-only pins ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md)); ISR masks foreign pending bits; DMA validation excludes the GPIO windows; periodic shadow
  compare (3 loads per tick). Cost: < 1 µs per 100 ms tick.
* **Not defensible:** a physical attacker shorting PLAYON or VBUS on the board (**hardware** (no software can fix it)); the external 8 s reset.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| EXT_PORT for an output pin: pad or DR?: GPIO2_4 (backlight): DR = 1, DDR = 1, IOMUX = 01 with PWM0 stopped (output low), read EXT_PORT bit 4 | T.02.230-W | 0: EXT_PORT reads the pad | 1: EXT_PORT returns DR for outputs (the register description wins) | R.020701-5; whether EXT_PORT can verify a driven output |
| Answered 2027-01-01: the watchdog reset keeps GPIO2's levels (REC:T40). Left: does the player reboot on battery (board level), and does the watchdog reset GPIO0/1? | T.02.007-W ([A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)), T.02.010-W ([A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md)) | player reboots; GPIO0/1: no prediction | player turns off on battery | D2 watchdog row |
| APB access cost to GPIO2 vs GPIO0 | T.02.185-W ([A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md)) | GPIO2 a few cycles slower, both 8-20 cycles | > 40 cycles: revise F.020701-16 | critical-section cost ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md)) |
| GPIO0/1 pad state during VD_LOGIC power-down: enter the sleep flow with GPIO0_12 = 0, GPIO1_4 = 1, GPIO0_14 = 1 driven and pulls on; observe the USB host (enumerated device?), the amp enable and the source select on a scope / by ear with VBUS absent, then wake | T.02.233-W | pads fall to their pull states (GPIO0_14 high, GPIO1_4 low, GPIO0_12 high) | clamped low (GPIO0_14 = 0: USB to the ALC5686 during sleep) or last value held | E.020701-4; any future sleep manager |
| Does stock-style "DDR = 0 then SYSRESETREQ" survive on battery? | T.02.208-W ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md)) | player switches off | player reboots | the practical weight of stock's DDR = 0 |



## 10. Cross-links
- Up: [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) (lines 36-38), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (PD_PMU vs PD_LOGIC), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (gates / resets), [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) (IOMUX 00 requirement),
  [A2.02.09 Bit-band: no RAM region, peripheral alias = read-modify-write of the whole register](../02-bus-matrix-and-bridges/09-bit-band.md) (bit-band reach).
- Down: [A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](02-rmw-and-ownership.md) (RMW proof and ownership), [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](03-interrupts-debounce-wake.md) (interrupts, debounce, wake), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene), C4.05.02 The power-off sequence (power-off
  sequence), C1.01.05 GPIO: levels, directions and pin interrupts (kernel GPIO interface).
- Sideways: [A2.00.09 Reach table: which master and core can reach each block](../00-overview/09-reach-table.md) (ownership table), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md) (pin table), [A2.10.03 Watchdog: what its reset resets and keeps](../10-watchdog/03-reset-scope.md) (watchdog reset scope), [A2.05.05 PMU_SOFTRST_CON: the one-store power-off and the other PD_PMU resets](../05-pmu/05-pd-pmu-soft-resets.md) (PMU soft reset of GPIO2),
  [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) (reset survival matrix).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, DS-RKNanoD-1.8, stock-V1.7.8, munix@8e4d7b4, ARM-DDI0337H, REC:T10, REC:T22 2027-01-01, REC:T34 2026-12-31, REC:T40 2027-01-01, REC:T39.
