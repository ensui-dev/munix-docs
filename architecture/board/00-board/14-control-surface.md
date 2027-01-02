# A3.00.14 Control surface (every electrical lever)

> A3.00.14 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which electrical levers does software hold, what is each one's safe default, allowed states, order constraints and
failure, how must the pins sit in each system mode, and what must never be done?
**Answer:** 31 levers (pins, chip registers, clocks, power domains, PHYs), a pin-state matrix for 12 system modes, and a 16-item
electrical "never" list. This is the electrical input for the board driver and the builder's checks; every row traces to the topic
document named. The register-level danger of the same fields is the SoC's (A2.00.10, A2.06.07). On the Bluetooth path neither
GPIO1_4 nor GPIO2_1 is a mute: silence there is the DAC level and the module's gates.
**Status:** WORKING; the mute lever's scope OPEN C-2; the PLAYON write fence WORKING C-8; GPIO2_14 OPEN C-19; the USB DAC mode pin
exception (open decision).


## 2. Facts
The levers (safe default · allowed states · order constraints · what a wrong setting does · owner · home). Each row summarises
facts whose home is the document named; its mark says so.

| F-id | lever | safe default | allowed states | order constraints | wrong setting does | owner | home | mark |
|---|---|---|---|---|---|---|---|---|
| F.030014-1 | POWERHOLD GPIO2_6 | pull-down on; output high from the loader on | high while running; low only to power off | low only after audio off and writes done | power loss on battery (mux error, floating) | power | [A3.00.05 Power tree](05-power-tree.md), [A3.00.06 Resets and safe states](06-resets-and-safe-states.md) | [D from the homes] |
| F.030014-2 | PLAYON GPIO2_5 | input; pull per T.03.028-W | input only | — | stuck key, power cannot drop, debug-port TDO | input | [A3.11.01 Power key and the power latch](../11-power-key-and-latch/01-latch-circuit.md) | [D from the home] |
| F.030014-3 | force_jtag GRF_INTER_CON0[0] | 1 at reset | 0 in products | first instructions | a TAP walk drives PLAYON (rare); the debug port stays open (**hardware** (no software can fix it)) ⚠ **Can make the player unusable until reset:** a TAP walk on the open debug port can hold PLAYON, the Power key's line. Holding Power for about 8 s normally cuts the power and restarts the player; whether the 8 s reset still works then is not known. | boot | [A3.00.06 Resets and safe states](06-resets-and-safe-states.md) | [D from the home] |
| F.030014-4 | noc_remap GRF_INTER_CON0[8] | 0 | 0 (1 only for a PMU-SRAM boot design) | — | address 0 aliases PMU-SRAM: null stores corrupt it; surviving a reset, core A boots from PMU-SRAM bytes; never set in a product | boot | [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../../chip/06-grf/04-inter-con0.md) | [D from the home] |
| F.030014-5 | Backlight PWM0 / GPIO2_4 | GPIO low | PWM, GPIO low | after the panel picture is ready | glare, flicker, audio-band hum | display | [A3.08.01 Backlight driver: identity and limits](../08-backlight-driver/01-identity-and-limits.md) | [D from the home] |
| F.030014-6 | Panel reset GPIO2_15 | pull-up (out of reset) | pulse low ≥ 10 µs at init | 120 ms before SLPOUT after a warm reset | a blank or garbled screen; a TCK edge with force_jtag on | display | [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../07-jd9853-panel/04-reset.md) | [D from the home] |
| F.030014-7 | VOP strobe timing C-48 | the reset value | within the data sheet (≥ 66 ns a byte) by default; stock's 1/2/1 only per board after a soak | rewrite after every clock change | wrong pixels | display | [A3.00.09 Signal integrity](09-signal-integrity.md) | [D from the home] |
| F.030014-8 | DAC supply / reset GPIO2_2 | low | high while the DAC may play | low only after PDN_DONE, I2S stopped and pins low | a half-powered DAC, pops | audio | [A3.00.08 Voltage domains, level translation and back-powering](08-voltage-domains.md), [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md) | [D from the homes] |
| F.030014-9 | DAC registers (volume, OUT_FS, HV_EN, PDN, clock source) | reset values (silent) | per the DAC's documents | the clock-source order; switches only while muted; read back only at level changes, before unmute and in silence | a loud output, an unresponsive DAC | audio (single owner) | [A3.01.03 CS43198: registers used, and the safety registers](../01-cs43198-dac/03-registers-used-and-safety-registers.md) | [D from the home] |
| F.030014-10 | Mute GPIO2_1 C-2 | pull-up (muted) | 1 except while a stable stream plays on the wired output | unmute last | audible steps (wired path only; no effect on Bluetooth) | audio | [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) | [D from the home; M REC:T36 2026-12-31 setting 3] |
| F.030014-11 | Output-stage enable GPIO1_4 | pull-down (off) | 1 only while playing (wired or Bluetooth) | after the DAC output is on, before unmute; never dropped while Bluetooth plays | pops, wasted current; with GPIO1_4 low the Bluetooth module's input drops by about 52-60 dB ("static, the tone hardly there") but is not silenced | audio | [A3.02.02 RT6863: the enable line and the disputed mute line](../02-rt6863-amplifier/02-enable-and-mute-lines.md) | [D from the home; M REC:T36 2026-12-31 setting 2; M REC:T37B 2027-01-01 item 2] |
| F.030014-12 | Source select GPIO0_12 | pull-up (Realtek side) | 0 for DAC playback; 1 only with VBUS present and in USB DAC mode | only while muted and the amplifier is off | a pop, silence | audio / usb | [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](15-analog-audio-chain.md), [A3.17.02 U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](../17-unidentified-parts/02-u7-a80q-audio-switch.md) | [D from the homes] |
| F.030014-13 | USB switch GPIO0_14 | pull-up (RKNanoD side) | 1 except in USB DAC mode | soft-disconnect before flipping | the host sees the wrong device; the loader path lost | usb | [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) | [D from the home] |
| F.030014-14 | GPIO1_0 (MCLK pin / "charge") | pull-down input | a GPIO as the board file requires; not MCLK | — | a 2-4 mW emitter; a charger side effect [U] | board | [A3.00.10 IO power (what toggling and fighting pins cost)](10-io-power.md) | [D from the home] |
| F.030014-15 | GPIO2_14 C-19 | pull-up by the pad; reads 0 at the loader's hand-over (REC:M7a) | 1 with the sound off, 0 while playing (working position, as stock; no audible role) | high while force_jtag = 1 | TAP TMS = 0 | board | [A3.00.06 Resets and safe states](06-resets-and-safe-states.md), [A3.17.01 Unidentified chips and the GPIO2_14 line](../17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) | [D from the homes; M REC:M7a 2026-11-30] |
| F.030014-16 | Bluetooth enable GPIO2_7 C-29 | pull-down (off) | high only while Bluetooth is used; never PMU_IDLE on this pin | up: pins low 100 ms → RX muxed → GPIO2_7 high → TX muxed; down: TX low → GPIO2_7 low → RX low | a back-powered Bluetooth chip; a pin fight; the module following the PMU idle signal | bt | [A3.00.08 Voltage domains, level translation and back-powering](08-voltage-domains.md), [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../04-ac6956c-bluetooth/07-power-and-back-powering.md) | [D from the homes] |
| F.030014-17 | UART1A pins | pull-up inputs | UART while Bluetooth is on; GPIO low (pull off allowed) while Bluetooth is off | as above | back-powering, a 160 µA fight | bt / console | [A3.00.08 Voltage domains, level translation and back-powering](08-voltage-domains.md) | [D from the home] |
| F.030014-18 | SD clocks CLKENA | 1 | the low-power bit may be set after identification | the clock runs during a command / busy wait | 4-7 mA wasted; radio noise | storage | [A3.00.10 IO power (what toggling and fighting pins cost)](10-io-power.md) | [D from the home] |
| F.030014-19 | SD bus speed | 400 kHz → 25 MHz | High Speed after CMD6 | fallback on CRC errors | CRC errors when hot | storage | [A3.00.09 Signal integrity](09-signal-integrity.md) | [D from the home] |
| F.030014-20 | SD bus pulls | on | on | — | a floating bus | storage | [A3.00.09 Signal integrity](09-signal-integrity.md) | [D from the home] |
| F.030014-21 | SD slot power PWREN | [U] | power-cycle only per the card power-cycle sequence | pins low while off | a back-powered card | storage | [A3.00.08 Voltage domains, level translation and back-powering](08-voltage-domains.md) | [D from the home] |
| F.030014-22 | I2C buses | 100 kHz | ≤ 400 kHz | recovery on error; no pclk change mid-transfer | a stuck bus, wrong timing | i2c | [A3.00.09 Signal integrity](09-signal-integrity.md) | [D from the home] |
| F.030014-23 | ADC + VREF_CON C-12 | as found | stock's settings until T.03.024-W; power around conversions | re-assert before battery decisions | a wrong battery %, a late cut-off | power / input | [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md), [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) | [D from the homes] |
| F.030014-24 | GRF pulls (all pins) | on | off only on non-safety driven outputs | the pull rules of A3.00.04 | floating inputs, unsafe reset states | board | [A3.00.04 Pin table (board view)](04-pin-table.md) | [D from the home] |
| F.030014-25 | iomux (all pins) | GPIO | per the board table only | in the board module only | two drivers on a net | board | [A3.00.04 Pin table (board view)](04-pin-table.md) | [D from the home] |
| F.030014-26 | APLL | as the loader leaves it (48 MHz) | 24 MHz (PLL off) to 200 MHz | a bounded lock wait; DMA paused except I2S | a hang with interrupts off | clk | [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../../chip/04-cru/02-plls.md) | [D from the home] |
| F.030014-27 | Audio PLL | off until audio | a VCO window of ≈ 184-369 MHz (found on a sister player) | ≥ 200 µs lock | a wrong pitch | audio clk | [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../../chip/24-acodec/02-audio-pll.md) | [D from the home; S sister-player study] |
| F.030014-28 | PD_HIGH (core B, HIGHRAM) | on at entry | off when no decode | the switching order of A2.05.02 | a bus stall on access | core B | [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../../chip/05-pmu/02-pd-high-switching.md) | [D from the home] |
| F.030014-29 | USB PHY | as found | suspended without a session | — | 1-20 mA wasted | usb | [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md) | [D from the home] |
| F.030014-30 | Low-power mode (VD_LOGIC off) | not used | only with the sleep preconditions | — | GPIO0/1-controlled switches undefined | power | [A3.00.06 Resets and safe states](06-resets-and-safe-states.md) | [D from the home] |
| F.030014-31 | RTC registers | as found | CLKOUT off; full-register time writes | — | a wrong time, 0.3 µA | rtc | [A3.15.01 AT85163S RTC: identity and registers](../15-at85163s-rtc/01-identity-and-registers.md) | [D from the home] |

## 3. Derivation
**D1 — pin states per system mode** (electrical view). `M` mute GPIO2_1, `A` output stage GPIO1_4, `D` DAC supply GPIO2_2, `S`
source GPIO0_12, `U` USB switch GPIO0_14, `B` Bluetooth enable GPIO2_7, `P` POWERHOLD, SDclk card clocks:

| mode | M | A | D | S | U | B | P | SDclk | backlight | panel |
|---|---|---|---|---|---|---|---|---|---|---|
| booting (before drivers) | 1 by pull, **0 measured at hand-over** (REC:M7a) | 0 (pull) | 0 (pull) | 1 (pull) | 1 (pull) | 0 (pull) | 1 (loader) | as the loader leaves it | off | as left |
| idle, screen on, no audio | 1 | 0 | 0 | 1 or 0 (amplifier off) | 1 | 0 | 1 | gated | on | awake |
| playing, screen on | 0 | 1 | 1 | 0 | 1 | 0 | 1 | gated between reads | on | awake |
| playing, screen off | 0 | 1 | 1 | 0 | 1 | 0 | 1 | gated | off | sleep |
| short pause | 1 (or the DAC's soft mute) | 1 | 1 | 0 | 1 | 0 | 1 | gated | any | any |
| long pause / stopped | 1 | 0 | 0 (after minutes; registers kept before) | any | 1 | 0 | 1 | gated | any | any |
| Bluetooth playing | wired muted is allowed (REC:T36: Bluetooth unaffected) | **1** (the module's input lies behind it; low cuts it by ≈ 52-60 dB, REC:T37B) | 1 | 0 | 1 | 1 | 1 | gated | any | any |
| USB mass storage | 1 | 0 | 0 | any | 1 | 0 | 1 | as needed | on | awake |
| USB DAC mode | 0 after settle | 1 | 0 | **1** | **0** | 0 | 1 | gated | any | any |
| charge screen (VBUS, "off") | 1 | 0 | 0 | any | 1 | 0 | 1 | gated | on / off | awake / sleep |
| powering off | 1 | 0 | 0 | 1 | 1 | 0 | → 0 | stopped | off | sleep |
| low-power sleep (future) | 1 | 0 | 0 | undefined during sleep | undefined | 0 | 1 | stopped | off | sleep |

What the hardware forces in this table: the M / A / D / S / U / B / P relations (the orders and the Bluetooth row follow from the
measurements and the topic documents). The SDclk, backlight, panel and "after minutes" entries are choices of the power state machine
(C4.05.01 State machine — which state holds which
levels); they are shown so the matrix is complete. The Bluetooth row: REC:T36 showed that GPIO1_4 must stay 1 for Bluetooth and that
GPIO2_1 does not silence it; REC:T37B showed that GPIO1_4 low still passes the tone at about −52 to −60 dB with both of the module's
gates open, so silence on that path comes from the DAC level and the module's gates (the stream, toggled per speaker-key press and per
our `CC00`; the module's output gate `CY0` 14 / 00, which cannot start a stopped stream: A3.04.03, A3.04.06). The "long pause" D column:
pause steps keep registers and supply for minutes, then cut GPIO2_2 [D].

**D2 — why one owner per lever.** Several levers interact in fixed orders (amplifier → mute → source; Bluetooth enable ↔ UART pins;
DAC supply ↔ I2S pins; clock change ↔ DMA). Ordering across owners cannot be enforced without a lock or a protocol; one board module
per group of interacting levers makes every order a local sequence the builder can check [D].

## 4. Hardware constraints
The electrical "never" list (each item a constraint; traces in the topic documents):

| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030014-1 | Never drop POWERHOLD with audio on or a write in flight | A3.00.05 R.030005-1 | 0 · ~20 B · waits for the audio stop and the write · 0 | a pop; a torn write | SETTLED (forced by A3.00.05 D2, D6) |
| R.030014-2 | Never mux anything but GPIO onto GPIO2_3, GPIO2_5, GPIO2_6 in a product image, and never PMU_IDLE onto GPIO2_7 | A3.00.04 R.030004-5 | 0 | charger contention; a dead key; a power drop; Bluetooth switching by itself | SETTLED (forced by A3.00.04 F.030004-6 / -7) |
| R.030014-3 | Never toggle GPIO2_2 with I2S running or the DAC output on | A3.00.08 R.030008-4 | 0 · ~20 B · a stream stop before the cut · 0 | a pop; a half-powered DAC | SETTLED (forced by A3.00.08 D3) |
| R.030014-4 | Never change OUT_FS or HV_EN with PDN_HP = 0 | A3.01.03 (DS1156F2 § 7.5.1) | 0 | an undefined output step | SETTLED (forced by the DAC's sheet) |
| R.030014-5 | Never stop the DAC crystal while it is the DAC's clock source | A3.01.05 (DS1156F2 § 4.5.1) | 0 | the DAC unresponsive until reset / POR | SETTLED (forced by the DAC's sheet) |
| R.030014-6 | Never select the Realtek source (GPIO0_12 = 1) without VBUS | A3.00.08 R.030008-8 | 0 | a DC step, silence | SETTLED (forced by A3.00.08 D6) |
| R.030014-7 | Never flip GPIO0_14 without a soft-disconnect first | A3.00.09 D7 | 0 · ~10 B · a disconnect wait · 0 | host confusion | SETTLED (forced by A3.00.09 D7) |
| R.030014-8 | Never disable the pull of an unbonded pad, an eMMC stub, SD CMD/DAT, or a safety pin | A3.00.04 R.030004-1 / -2 | 0 · 0 · 0 · ≈ 0.4-0.5 mA of pull fight while playing | floating inputs | OPEN C-21 (for the safety pins on GPIO0/1; GRF and GPIO2 kept across the watchdog, REC:T40); SETTLED otherwise |
| R.030014-9 | Never drive the Bluetooth UART high while Bluetooth is off in a product image | A3.00.08 R.030008-5 | 0 | back-powering; stray command bytes | SETTLED (forced by A3.00.08 D5) |
| R.030014-10 | Never route MCLK to GPIO1_0 | A3.00.10 R.030010-2 | 0 | an emitter, current | SETTLED (forced by REC:T24); the DAC-mode exception is an open decision |
| R.030014-11 | Never run an unbounded PLL-lock poll with interrupts off | A3.00.07 E.030007-1; A2.04.02 | 0 · ~10 B · a bounded wait · 0 | a hang | SETTLED (forced by the lock bound of A2.04.02) |
| R.030014-12 | Never trust a single sample of an input or a single unverified write to the DAC's level registers (the write is read back at once; no periodic reads during music, C-16) | A3.00.11 R.030011-1 / -2 | ~4 B per input · ~60 B · one extra sample / one read-back per write · 0 | false keys; a loud output | SETTLED (forced by A3.00.11 D1) |
| R.030014-13 | Never start a flash or card write in the 100 ms after either VBUS edge (at any battery level), during the card-insertion settle, or while the Power-hold fence is up (no microSD write after the 2 s power-off decision; nothing after 4 s) | A3.00.05 R.030005-4 / -5; A3.00.12 R.030012-3 / -4 | ~8 B · ~40 B · a timestamp per event · 0 | torn writes | WORKING C-8 (the fence), WORKING C-40 (the blackout) |
| R.030014-14 | Never lower the loaded cut-off below 3450 mV | A3.00.05 R.030005-2 | 0 | brown-out; DAC clipping; shelf life | WORKING C-12 |
| R.030014-15 | Never drop GPIO1_4 while Bluetooth plays (it cuts the module's input by ≈ 52-60 dB), and never rely on it, or on GPIO2_1, to silence the Bluetooth path | REC:T36 setting 2; REC:T37B item 2 | 0 · 0 · 0 · the amplifier's idle current while Bluetooth plays | Bluetooth nearly silent; or a residual tone where silence was expected | SETTLED (forced by REC:T36, REC:T37B) |
| R.030014-16 | All levers of one interacting group belong to one board module; the builder checks that no other component names their fields | D2 | 0 on the device · a build-time check | cross-owner order violations | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030014-1 | Stock's USB DAC entry: the amplifier on and unmuted for 0.5 s with the unpowered DAC selected, then a live source switch | silence first, the source switched while muted and with the amplifier off | T.03.022-B (pause steps); the hand-over click test of A3.03.05 |
| E.030014-2 | A mode switch aborted half-way (error) | run the whole exit sequence; every step safe to repeat | — |

## 6. Optimisations
The levers with the largest gains, priced in their homes: SD clock gating 4-7 mA (A3.00.10 O.030010-1), DAC power-down on a long pause
8-14 mA (A3.01.11), output stage off on pause (≈ 8.4 mA per chip expected, T.03.022-B; A3.00.15), MCLK off the pin 0.6-1.2 mA
(A3.00.10), USB PHY suspend 1-20 mA (A3.00.10), pull-offs ≤ 0.7 mA (A3.00.04), APLL off in deep idle ≈ 2 mW (A3.00.07). The ranking
lives in C4.02.01 Ranked levers — every lever
by gain per cost.

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030014-1 | any lever's state | a stray write, ESD, a second owner | compare of the board table (pins) and read-back of the DAC at its event points | rewrite, count | R.030014-16; A3.00.11 |

## 8. Protection and security
Every lever is reachable by any native code without an MPU (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the defences are: only checked code runs natively
(C5.00.01 What the silicon enforces — why only
checked code may run natively), one owner module per lever group (R.030014-16, builder-checked), safety registers read back. Lever
states do not persist across a power cycle, but their effects can: the levers with lasting-harm potential (charger contention on
GPIO2_3, DAC overstress, hearing through the DAC level) are in
C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit (harm to the listener) and
C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good
(harm to the chips).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Output-stage quiescent current and each pause step | T.03.022-B | a clear drop at the amplifier step (≈ 8.4 mA per chip expected, C-25) | < 1 mA everywhere | the long-pause row of D1 |
| PLAYON pull and pulse | T.03.028-W | no pulse with the pull-down on | pulses remain | F.030014-2 |
| What survives a watchdog reset: GRF and GPIO2 answered, kept (REC:T40); left: GPIO0/1 | T.03.015-W (GPIO0/1 part) | GPIO0/1: no prediction | — | the pull policy (C-21) |
| Mute position | T.03.032-C | found | — | F.030014-10 |
| GPIO2_14's net | T.03.264-C | a part's enable or nothing | — | F.030014-15 |

## 10. Cross-links
- [A2.00.10 Dangerous registers: the whole-chip catalogue](../../chip/00-overview/10-dangerous-registers.md) — the register-level danger of these fields.
- [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md) — the forbidden mux values.
- C4.05.01 State machine — the power states that choose the mode matrix's free entries.
- C1.01.04 Pins: functions, pulls and routes (GRF) — the pin driver contract.
- C1.01.22 CS43198 (the DAC): one driver for the chip, its level limit and its sequences — the DAC driver contract.
- C1.01.23 Amplifier, mute and source lines (RT6863 and the source switch U7) — the GPIO1_4 / GPIO2_1 driver.
- C1.01.24 USB switch (marking 7227) and USB audio chip (ALC5686): the hand-over of the port — the USB DAC mode driver.
- C1.01.32 Power key and power hold (PLAYON, POWERHOLD) — the PLAYON / POWERHOLD driver.
- C13.09.02 The board and SoC descriptions: every block and every chip with a driver or a written reason — the builder's board description and its checks.
- [A3.04.03 Bluetooth module: what it does with the speaker's keys](../04-ac6956c-bluetooth/03-key-forwarding.md) — the module's two gates.
- [A3.00.04 Pin table (board view)](04-pin-table.md) — every pin with its pull and domain.
- [A3.00.15 Analog audio chain (DAC → switch → output stage → jacks)](15-analog-audio-chain.md) — the audio levers in signal order.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:T24` | device record T24 "T24: USB power and the silent output", run 2026-12-27; munix docs/t24.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
