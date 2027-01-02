# A3.00.06 Resets and safe states

> A3.00.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does each kind of reset do to the pins and the external chips, and which state does the board fall into when
software is absent or hung?
**Answer:** the chip has one external reset (NPOR, ball B2, pull-down, driver on the board unknown), no brown-out detector and no
reset-cause register. After a power-on reset every GPIO is an input with its pad pull, so the board falls into a **silent,
USB-to-SoC, power-follows-key state** by design of the pulls. A global soft reset and SYSRESETREQ keep GPIO and GRF (outputs stay
driven); the watchdog keeps the GRF and GPIO2 (measured, REC:T40), GPIO0/1 are not yet read. External chips (SD NAND, cards, panel, ALC5686, RTC) do **not** see SoC resets:
every boot must treat them as being in an unknown state. force_jtag = 1 at reset puts the JTAG0 TAP on five control pins.
**Status:** WORKING; the mute line's role OPEN C-2; GPIO2_14's level OPEN C-19; the watchdog's reach OPEN C-21.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030006-1 | External reset: ball B2 `RESET`, PMU power domain, input, built-in pull-down | [V RKNanoD DS V1.8 table 2-2 ball B2] | `DS:RKNANOD-1.8` |
| F.030006-2 | Reset tree: NPOR → glitch filter → sysrstn → PLL reset ≥ 1 µs (drawn 1.3 µs) → PLL lock (≤ 1500 ref cycles) → wait ~138 µs → chiprstn → 512 cycles (21.3 µs) → rstn_pre (all IP) | [V TRM V1.0 § 3.4 fig. 3-5, § 3.8 fig. 3-7] | `TRM:RKNANOD-1.0` |
| F.030006-3 | Other reset sources: watchdog (soc_wdt_rstn, drawn in the same chain as NPOR in fig. 3-5), per-block soft resets, global soft reset (CRU value 0xFDB9: "all logic except GRF and all GPIOs") | [V TRM V1.0 § 3.4] | `TRM:RKNANOD-1.0` |
| F.030006-4 | No brown-out detector (no BOR/LVD register); no reset-cause register | [V TRM V1.0 ch. 3-5 (absence)] | `TRM:RKNANOD-1.0` |
| F.030006-5 | PMU_SYS_REG0-3 "always on no matter what power mode"; cleared by the 8 s cut | [V TRM V1.0 § 5.6.2; M recovery tests 2026-11-18] | `TRM:RKNANOD-1.0` · `NOTES:hardware` |
| F.030006-6 | PMU-SRAM kept across watchdog and SYSRESETREQ, lost on power-off and on the 8 s cut | [M REC:M2, run date not stated; M REC:M5b 2026-11-29] | `REC:M2` · `REC:M5b` |
| F.030006-7 | After a power-on reset all GPIOs are inputs; the GRF pull registers reset to 0 = pull enabled on every pin; the direction of the pull is fixed by the pad type | [V RKNanoD DS V1.8 § 1.2; V TRM V1.0 GRF_GPIOxx_PULL] | `DS:RKNANOD-1.8` · `TRM:RKNANOD-1.0` |
| F.030006-8 | `force_jtag` (GRF_INTER_CON0 bit 0) resets to 1: JTAG0 connected to its pads; the loader does not clear it; stock clears it in its pin set-up (INTER_CON0 = 0x00010000) | [V TRM V1.0 GRF_INTER_CON0; V stock V1.7.8; S platform notes (loader leaves it)] | `TRM:RKNANOD-1.0` · `STOCK:V1.7.8` · `NOTES:spec-platform` |
| F.030006-9 | JTAG0 pads: TRST = GPIO2_6 (POWERHOLD), TDO = GPIO2_5 (PLAYON), TDI = GPIO2_4 (backlight), TMS = GPIO2_14 (unknown output), TCK = GPIO2_15 (panel reset) | [V RKNanoD DS V1.8 table 2-2; V TRM V1.0 GRF_GPIO2A/2B_IOMUX] | `DS:RKNANOD-1.8` · `TRM:RKNANOD-1.0` |
| F.030006-10 | POWERHOLD works as a GPIO output while force_jtag = 1 (the loader drives it): the JTAG function listens to these pads, it does not block GPIO outputs | [M the board stays on under the loader, project notes] | `NOTES:research` |
| F.030006-11 | Stock drives GPIO2_14 low ~0.5 s after each track start | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030006-12 | Stock's watchdog handler clears noc_remap (GRF_INTER_CON0 bit 8, a masked store of 0x01000000) before the reset fires; this only makes sense if GRF survives a watchdog reset (confirmed: REC:T40) | [V stock V1.7.8; D reading; M REC:T40] | `STOCK:V1.7.8` |
| F.030006-13 | SYSRESETREQ resets neither CRU nor GRF; GPIO DR/DDR are not reset; outputs stay driven | [M REC:M13a 2026-12-21] | `REC:M13a` |
| F.030006-14 | Low-power mode switches VD_LOGIC off (core A, SYSRAM, GPIO0, GPIO1, all logic outside the PMU); only PD_PMU (PMU, GRF, GPIO2, PMU-SRAM) stays; the PMU sequence clamps the domain's outputs (`pd_clamp_n`, fig. 5-3); clamp value [U] | [V TRM V1.0 table 5-1, § 5.3, fig. 5-3; U clamp value] | `TRM:RKNANOD-1.0` |
| F.030006-15 | Wake from low power: GPIO2 pins only, ≥ 200 µs pulses (the power key GPIO2_5 and the wheel GPIO2_0 / 2_9 qualify; card detect GPIO0_11 and 3.5 mm detect GPIO0_13 do not; VBUS only via the PMU interrupt [U]) | [V TRM V1.0 § 5.5.2] | `TRM:RKNANOD-1.0` |
| F.030006-16 | The DAC sees an SoC reset only through its lines: its RESET is in the VP domain and needs ≥ 1000 µs low, it has its own POR on VD (1.15 V up / 0.95 V down, all registers default after it), and it needs 1.5 ms after release before I2C (the DAC's own facts in A3.01.04, A3.01.02) | [D from F.030104-3, F.030104-18, F.030104-2, F.030102-12] | `DS:CS43198` |
| F.030006-17 | The panel sees an SoC reset only if GPIO2_15 pulses: its reset needs ≥ 10 µs low and 120 ms before SLPOUT after a warm reset (A3.07.04); GPIO2_15's pull-up keeps it out of reset, so it keeps registers and picture across an SoC reset | [D from F.030704-1; M REC:M13a 2026-12-21 (picture kept)] | `DS:JD9853-V1.01` · `REC:M13a` |
| F.030006-18 | The SD NAND and microSD cards are reset only by a power cycle (their own facts: A3.05.03, A3.06.01): a card stays in TRAN, RCV or programming across an SoC reset, and a CMD0 to a card still programming "may destroy the data contents" | [D from F.030503-4, F.030503-13; S SD spec § 4.3, § 6.4.1.2] | `SPEC:SD-PL-3.01` |
| F.030006-19 | The ALC5686 has no reset pin and is VBUS-powered with its own MCU, so SoC resets do not reach it (A3.03.02); the RTC keeps running and sets its own VL flag only below ~0.9-1.0 V (relatives, A3.15.02) | [D from F.030302-1, F.030302-12, F.031502-1] | `DS:ALC5686-R0.10` · `DS:PCF8563-R11.1(rel)` |
| F.030006-20 | The 8 s cut clears PMU_SYS_REG3 and PMU-SRAM: PMU-SRAM content loss points to a **power removal** (SRAM cells lose data only without supply), not merely an NPOR pulse | [M recovery tests 2026-11-18; D] | `NOTES:hardware` |

## 3. Derivation
**D1 — safe states from the pad pulls.** Table (software absent) [D from the pad pulls in A3.00.04; M roles]:

| pin | use | pad pull | level | safe? |
|---|---|---|---|---|
| GPIO2_6 A1 | POWERHOLD | down | low = do not hold | yes (power follows key / VBUS) |
| GPIO2_5 A2 | PLAYON | down | low = not pressed | yes |
| GPIO2_4 A3 | backlight | down | low = dark | yes |
| GPIO2_1 A5 | mute | up | high = muted C-2, **but reads 0 at the loader's hand-over** (cause open, T.03.015-W) | not relied on |
| GPIO2_2 B4 | DAC supply / reset | down | low = DAC off | yes |
| GPIO1_4 J1 | output-stage enable | down | low = off | yes (wired path) |
| GPIO0_12 C6 | source select | up | high = away from the DAC path (ALC5686 side) | yes for the DAC path; silent because the amplifier is off |
| GPIO0_14 A7 | USB switch | up | high = USB on the RKNanoD | yes, recovery depends on it |
| GPIO2_7 C3 | Bluetooth enable | down | low = off | yes |
| GPIO2_15 A4 | panel reset | up | panel out of reset | neutral |
| GPIO2_14 B3 | unknown; TMS | up | high by the pull, reads 0 at hand-over; working level: 1 with the sound off C-19 | neutral (TAP, D3) |
| GPIO1_0 G1 | MCLK pin / "charge control" | down | low | charging works without it [M] |
| GPIO2_3 B1 | STAT | up | pull-up for the open drain | yes |

With software absent the analog path is off twice for certain (DAC off, amplifier off; both read 0 at hand-over, REC:M7a) and
muted only if GPIO2_1's pull-up wins and the source is away from the DAC path. GPIO0_12 high at reset selects the ALC5686 path,
which is powered only from VBUS; with USB present and the player rebooting, the Realtek path is selected while the amplifier is
off: still silent [D].

**D2 — the dangerous combination: GRF kept, GPIO reset.** Pin states across resets:

| reset | GPIO DR/DDR | GRF (mux, pulls, force_jtag, remap) | pads during the reset | mark |
|---|---|---|---|---|
| power-on (incl. the 8 s cut) | reset: inputs | reset: GPIO function, pulls on, force_jtag 1, remap 0 | inputs with pulls → D1 | [V RKNanoD DS V1.8 § 1.2; V TRM V1.0 GRF reset values] |
| global soft reset 0xFDB9 | kept | kept | outputs stay driven | [V TRM V1.0 § 3.4; M REC:T40 (GRF, GPIO2)] |
| watchdog | GPIO2 **kept** [M REC:T40]; GPIO0/1 [U] (fig. 3-5 suggests reset) | **kept** [M REC:T40] (C-21: the stock handler's side, F.030006-12) | GPIO2 outputs stay driven; GPIO0/1, if reset: inputs with **whatever pulls software left** | [M] [D] |
| SYSRESETREQ | kept | kept | outputs stay driven | [M REC:M13a 2026-12-21; M REC:T40] |
| core B reset | n/a | n/a | core B owns no pins on this board | [V stock V1.7.8] |

The watchdog keeps the GRF and GPIO2 (measured), so POWERHOLD and the other GPIO2 pins stay driven through it. If software had switched a
safety pin's pull **off** (to save ~80 µA) and the watchdog resets GPIO0/1 (not read): the amplifier enable (GPIO1_4) floats while the mute
(GPIO2_1, on the kept GPIO2) holds its level (with an internal pull-down [U] the amplifier stays off, without one it can turn on: pop or noise);
GPIO0_14 floats (the host may see the Realtek device or nothing) [D]. Hence R.030006-1 (= R.030004-2), which now binds only the pins on
GPIO0/1; for them both remaining outcomes lead to the same pull rule, so the rule is safe whichever holds.

**D3 — force_jtag walks.** With TRST (POWERHOLD) high the TAP is not held in reset. Every rising edge on GPIO2_15 (each panel
hardware reset releases it) is a TCK edge; TMS is whatever GPIO2_14 holds. With TMS = 1, five TCK edges bring the TAP to
Test-Logic-Reset and keep it there (harmless). With TMS = 0 and further edges the TAP can walk Run-Test/Idle → Select-DR →
Capture-DR → **Shift-DR**, where TDO is driven: **GPIO2_5 (PLAYON) becomes an output of the debug port**. Driven high it reads as a
key press and, on the reference circuit, holds the power on; driven low it fights a pressed key [D from the IEEE 1149.1 TAP state
machine, S]. The walk needs a specific TMS sequence across several panel resets: unlikely, but "TMS = 0 while TCK edges occur"
happens in normal stock use (F.030006-11). Clearing force_jtag removes it; GPIO2_14's working level (1 with the sound off) keeps
TMS high across every panel reset that happens with the sound off.

**D4 — external chips need idempotent bring-up.** An SoC reset resets none of: SD NAND, microSD, panel, ALC5686, RTC; the DAC is
reset only if GPIO2_2 falls (pad pull-down after a pin-resetting reset; not on a soft reset, where it keeps all registers including
volume). So the boot path treats each as "in an unknown state left by a previous program": card → wait not-busy, CMD12 if needed,
then identify; panel → hardware reset pulse then full init; DAC → GPIO2_2 low ≥ 1 ms then power-up (covers RESET ≥ 1000 µs and
the supply-off case alike) [D from F.030006-16..19].

**D5 — GPIO0/1 during VD_LOGIC off.** GPIO2 keeps driving (powered); GPIO0/1 pads are held by clamps of value [U]. Board lines on
GPIO0/1: amplifier enable, source select, **USB switch**, card detect, 3.5 mm detect, LCD bus, both SD buses, I2S1A. If the clamp
drives outputs low: amplifier off (safe), source = DAC path (silent), **USB switch to the Realtek** (GPIO0_14 = 0): a computer
attached in standby would see the ALC5686 and the loader's USB path is unavailable until wake [D]. Hence R.030006-4; test
T.03.016-W.

**D6 — hung core vs reset.** A hang that leaves the pins driven keeps whatever was last driven: an unmuted amplifier stays unmuted.
So "off" of the audio path must not depend on running software: muted whenever no audio flows, amplifier enabled only while a stream
plays, the watchdog handler (if it runs) silences first [D]. A core stalled on the bus cannot take the watchdog's pre-warning
interrupt (AHB-Lite cannot abandon a transfer: A1.04.01), so the reset itself must land on safe pins: only a pin-resetting reset
guarantees that.

**D7 — entry hygiene today.** At munix@8e4d7b4 the board's first set-up switches the amplifier off (GPIO1_4 low) and the DAC off
(GPIO2_2 low) before anything else, then the radio, then the backlight, then clears force_jtag
(`boards/ap30/base/board.c`, `board_early_init`): this implements R.030006-2's silencer with the measured lines, independent of C-2.
Home of the sequence: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — what the start
stage does first on every boot.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030006-1 | Software keeps the pad pull enabled on those of POWERHOLD, mute, DAC power, amplifier enable, source select, USB switch and Bluetooth enable that sit on GPIO0/1, at all times (79-80 µA per pin driven against it), until T.03.015-W shows what the watchdog leaves in GPIO0/1; for the GPIO2 pins the watchdog keeps the driven level (REC:T40), so the rule no longer binds them | D2 | 0 · 0 · 0 · ≈ 0.4-0.5 mA while playing [D] | floating safety pins after a watchdog reset | OPEN C-21 |
| R.030006-2 | Silence must not depend on software running: GPIO1_4 low (the measured silencer of the wired path) and GPIO2_1 high whenever no audio flows; the amplifier enabled only while a stream plays; a watchdog handler silences first; on the Bluetooth path neither line silences (the DAC level does) | D1, D6 | 0 · ~20 B · 2 GPIO writes per stop and start · 0 | a pop or loud output on a hang | OPEN C-2 (for GPIO2_1's scope; the GPIO1_4 part is forced by the measurement) |
| R.030006-3 | Every product image clears force_jtag in its first instructions; GPIO2_14 is never driven low while force_jtag = 1; a development image that keeps SWD holds GPIO2_14 high and resets the panel no more than needed (homes: [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md), [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md)) | D3 | 0 · ~8 B · one GRF write per boot · 0 | the TAP drives PLAYON (false key, power held); the debug port stays open (C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins) | SETTLED (forced by F.030006-8 / -9) |
| R.030006-4 | Before any VD_LOGIC power-down: amplifier off, muted, DAC off; GPIO0/1-controlled switches (USB, source) are undefined during sleep; never enter it with VBUS present | D5 | 0 · ~20 B · a few GPIO writes per sleep · 0 | the host sees the wrong device; the loader path is lost; a possible audio glitch | WORKING |
| R.030006-5 | Boot brings every external chip to a known state with an idempotent sequence (card busy-wait + CMD12 + identify; panel reset pulse + full init; DAC supply off ≥ 1 ms then power-up); never assume "fresh power-on" (homes: C6.01.05 Recovery from an uncertain card state, C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last, [A3.01.04 CS43198: power-up and power-down sequences](../01-cs43198-dac/04-power-sequences.md)) | D4 | 0 · ~100 B · a busy wait up to the card's limit, a 120 ms panel wait, ≥ 1 ms DAC low per boot · 0 | data loss (CMD0 to a busy card), a garbled screen, a DAC with stale volume | SETTLED (forced by F.030006-16..19) |
| R.030006-6 | No reset-cause register: software classifies the cause from evidence (PMU_SYS_REG3 marker, a PMU-SRAM record with magic + CRC, VBUS, PLAYON level) and accepts "unknown" (home: [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md)) | F.030006-4 / -5 / -6 | ~32 B PMU-SRAM record · ~100 B · one CRC per boot · 0 | a wrong diagnosis drives a wrong recovery | SETTLED (forced by F.030006-4) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030006-1 | Reset during a DAC I2C write | the DAC may hold SDA low mid-transaction: 9-clock bus recovery before the first START | — |
| E.030006-2 | Reset while DMA streams to I2S | I2S clocks stop; with the amplifier enable still driven (soft reset) the DAC's lost-LRCK handling (auto-mute after 8192 static samples) decides what is heard: a DC step is possible; a watchdog pre-mute covers it | — |
| E.030006-3 | Reset while a card or the SD NAND is programming | the card stays busy (DAT0 low); never CMD0 before busy clears (≤ 3 s) | — |
| E.030006-4 | Reset with the panel mid-pixel-write | a half-drawn frame is kept; harmless; full redraw after init | — |
| E.030006-5 | Repeated watchdog resets on battery | power-off each time (no drain) or reboot each time: count boots in PMU-SRAM (it survives a watchdog reset, REC:M2), stop after N with the amplifier off | T.03.011-W |
| E.030006-6 | SoC reset while the DAC is on | GPIO2_2 and the I2S pins fall to their pull-downs: a clean power-down without the pop-free sequence; a possible click if the amplifier enable does not fall first (both pulled down: order undefined at ns scale) | — |
| E.030006-7 | noc_remap = 1 survives a reset | core A fetches its stack pointer and reset vector from PMU-SRAM offsets 0 and 4 before the loader; it must be 0 at every boot and cleared before any reset (stock clears it in its watchdog handler; the bit: A2.06.04) | — |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030006-1 | Drop the safety-pin pull fight | ≈ 80 µA per GPIO2 pin now; up to ≈ 0.3-0.5 mA for the set | 0 · ~20 B · a few GRF writes · safe defaults lost on a GPIO0/1 pin if the watchdog resets GPIO0/1 | medium for GPIO2 pins (REC:T40), low for GPIO0/1 | GPIO2: met (GRF and GPIO2 kept, REC:T40); GPIO0/1: T.03.015-W (C-21) | C4.02.06 Pin table |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030006-1 | card / flash data | a reset during programming followed by CMD0 | card status, record CRC | redundant copies | R.030006-5 |
| C.030006-2 | DAC register state | a reset with GPIO2_2 kept (soft reset): the DAC keeps old, unverified registers | read-back at the next level change or before unmute (never periodically while music plays) | rewrite | R.030006-5; [A3.01.10 CS43198: faults, and scrubbing by read-back](../01-cs43198-dac/10-faults-and-scrubbing.md) |
| C.030006-3 | RTC time | a write interrupted between the seconds byte and the rest | VL / BCD checks | set again | write all time registers in one transaction ([A3.15.02 AT85163S RTC: the VL flag, drift and what time may be trusted for](../15-at85163s-rtc/02-vl-flag-and-trust.md)) |

## 8. Protection and security
JTAG on by default at reset is the hardware's choice: the window lasts from reset until the image clears force_jtag (ROM + loader
+ first instructions); debug units survive a system reset
(C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins — the debug port as an attack path;
C11.01.05 Debug units survive reset: DWT, FPB, DEMCR across resets; no FPB stealth patching — what persists
across a reset; [A2.01.10 Debug units: DWT, FPB, DebugMonitor, DEMCR, ROM table, debug ports](../../chip/01-cortex-m3-cores/10-debug-units.md)
— the units themselves). An attacker of class K3 with the case open can use it regardless of software; nothing persists unless the
attacker writes flash. The TAP-walk hazard (D3) is a reliability issue, not an attack path.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| What survives a watchdog reset: answered for the GRF and GPIO2 (kept, REC:T40); left: GPIO0/1 levels and the CRU | T.03.015-W (narrowed) | GPIO0/1: no prediction; CRU reset | — | R.030006-1, O.030006-1, C-21 |
| GPIO0/1 pad state in VD_LOGIC off | T.03.016-W | the clamp drives low: the host sees `0bda:4a35` during sleep | no Realtek device | R.030006-4 |
| What drives NPOR | T.03.017-C | an RC or a supervisor | a direct link to the long-press part: the 8 s cut is a reset pulse | F.030006-1, A3.11.02 |
| Watchdog on battery | T.03.011-W | reboot or power-off | a hang | E.030006-5 |
| GPIO2_14's net | T.03.264-C | a part's enable or nothing | — | C-19 |

## 10. Cross-links
- [A2.00.12 Reset survival matrix](../../chip/00-overview/12-reset-survival-matrix.md) — what every reset keeps inside the SoC.
- [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../../chip/06-grf/04-inter-con0.md) — force_jtag and noc_remap.
- [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../../chip/05-pmu/03-sleep-flow.md) — the VD_LOGIC power-down of D5.
- [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) — the watchdog's reach (C-21).
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — the first steps of every boot.
- [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md) — clearing force_jtag and the debug units.
- [B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md) — how the boot classifies the reset.
- C10.01.01 Brown-out — a reset by a sagging supply.
- C10.00.02 Silence first — the fault principle behind R.030006-2.
- [A3.00.04 Pin table (board view)](04-pin-table.md) — the pad pulls behind D1.
- [A3.00.05 Power tree](05-power-tree.md) — the latch and the watchdog-on-battery question.
- [A3.01.10 CS43198: faults, and scrubbing by read-back](../01-cs43198-dac/10-faults-and-scrubbing.md) — when the DAC's registers are read back.
- [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../07-jd9853-panel/04-reset.md) — the panel reset shared with TCK.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
| `NOTES:spec-platform` | AP30 project notes: platform, peripherals and power specification (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11), sha256 468044ed…90df; § 9.1.2 vendor commands "TBD" ([V prelim]) |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `DS:ALC5686-R0.10` | Realtek ALC5686-CG data sheet Rev 0.10 (2019-02-25, preliminary: [V prelim]), sha256 ed89a6dd…c26c21 |
| `DS:PCF8563-R11.1(rel)` | NXP PCF8563 data sheet Rev 11.1 (2026-01-19), a relative of the AT85163S ([S rel]); with HT85163A and HGSEMI PCF85163 sheets (relatives) |
| `REC:M2` | device record M2 "M2 self-test: the kernel core on the device", run date not stated; munix docs/m2.md @8e4d7b4 (public) |
| `REC:M5b` | device record M5b "M5b: input service, power-off and charge screen (M5 part 2, T3)", run 2026-11-29; munix docs/m5b.md @8e4d7b4 (public) |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `REC:M13a` | device record M13a "M13a: USB mass storage, read-only", run 2026-12-21; munix docs/m13a.md @8e4d7b4 (public) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
