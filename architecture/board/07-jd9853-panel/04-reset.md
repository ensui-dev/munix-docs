# A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin

> A3.07.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** How must the panel be reset, and what else sits on its reset pin?
**Answer.** The controller needs RESX low **≥ 10 µs** (pulses under 5 µs are rejected as ESD spikes), then **5 ms** before the first command,
and **no SLPOUT for 120 ms after the release**; a SWRESET sent in sleep-in also needs 120 ms before SLPOUT. Stock holds RESX 100 ms low and
sends SWRESET and SLPOUT about 20 ms after the release; today's code does the same: it works on one unit, but it is not the documented rule. A
shorter and correct order is 1 ms low, the table from +5 ms, SLPOUT at +120 ms from the release (SWRESET can go). The reset line is **GPIO2_15,
which is also JTAG0 TCK while GRF_INTER_CON0.force_jtag = 1 — its reset value**; the pad's pull-up keeps the panel out of reset when software is
absent, and every panel reset edge is a TCK edge for the debug TAP (with TMS on GPIO2_14). Clear force_jtag before using the pin.
**Status:** SETTLED (timing from the data sheet; the TAP hazard derived).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030704-1 | Hardware reset: RESX low ≥ 10 µs; reset complete (tRT) ≤ 5 ms when reset in sleep-in, ≤ 120 ms when reset in sleep-out (the display blanks meanwhile); "it is necessary to wait 5 msec after releasing RESX before sending commands. Also Sleep Out command cannot be sent for 120 msec"; the OTP ID bytes load within those 5 ms | [V prelim DS:JD9853-V1.01 § 10.3.6 p. 163 (Figure 10.7 and notes 1, 3, 5-7)] | `DS:JD9853-V1.01` |
| F.A30704-1 | Spike rejection on RESX: a pulse shorter than 5 µs is rejected, 5-10 µs may start a reset, longer than 10 µs resets; the rejection also applies during a valid pulse | [V prelim DS:JD9853-V1.01 § 10.3.6 p. 163 (note 2, 4)] | `DS:JD9853-V1.01` |
| F.A30704-2 | Power-on: IOVCC before the analog supply; ≥ 10 ms from the supply to the reset release (tRPWIRES), RESX low ≥ 10 µs, 5 ms to the first command; if RESX is not held stable during power-on, a hardware reset is needed afterwards | [V prelim DS:JD9853-V1.01 § 8.7.1 p. 85, § 8.7.2 p. 86] | `DS:JD9853-V1.01` |
| F.030704-2 | SWRESET is meant for sleep mode only ("should not be sent when the display module is not in SLPIN mode"), then 5 ms, and 120 ms before SLPOUT when sent in sleep-in; after a hardware reset the module is in sleep-in | [V prelim DS:JD9853-V1.01 § 9.2.2 p. 94, § 9.2.11 p. 111 (defaults)] | `DS:JD9853-V1.01` |
| F.030704-3 | Today: RESX driven high 10 ms, low 100 ms, high, 10 ms, SWRESET, 10 ms, the table, SLPOUT (≈ 20 ms after the release), 120 ms, DISPON; stock does about the same (100 ms low, ~20 ms to SLPOUT); both work on one unit | [V munix@8e4d7b4:boards/ap30/panel/panel.c (panel_init, init_seq); V stock V1.7.8; M REC:M4 2026-11-25] | `CODE:munix@8e4d7b4` · `STOCK:V1.7.8` · `REC:M4` |
| F.030704-4 | Reset line = GPIO2_15 (GPIO2_B7, ball A4, PMU domain), active low; pad pull **up**: with software absent the panel is out of reset | [V prelim DS:JD9853-V1.01 § 6.2 p. 18 (RESX input, active low); V prelim DS:RKNANOD-1.8 Table 2-2 p. 20 (A4, pull up, PMU); V stock V1.7.8] | `DS:RKNANOD-1.8` · `STOCK:V1.7.8` |
| F.030704-5 | GPIO2_15 is JTAG0 TCK while GRF_INTER_CON0.force_jtag = 1; reset value 1 ("if enabled, jtag0 will be connected to pad") | [V TRM:RKNANOD-1.0 ch. 4 GRF_INTER_CON0 bit 0 p. 98; V prelim DS:RKNANOD-1.8 Table 2-2 p. 20 (JTG0_TCK on A4)] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` |
| F.030704-6 | JTAG0 on the control pins: TRST = GPIO2_6 (POWERHOLD), TDO = GPIO2_5 (PLAYON), TDI = GPIO2_4 (backlight), TMS = GPIO2_14 (unknown output), TCK = GPIO2_15 (panel reset) | [V prelim DS:RKNANOD-1.8 Table 2-2 pp. 20-21; V TRM:RKNANOD-1.0 ch. 4 GRF_GPIO2A / 2B_IOMUX] | `DS:RKNANOD-1.8` · `TRM:RKNANOD-1.0` |
| F.030704-7 | The loader does not clear force_jtag, so it is still 1 (its reset value) when the firmware starts (inferred from the state the image finds); stock clears it early in its pin set-up; the MUNIX release clears it in its first board set-up (board_early_init), after the amplifier, DAC, radio and backlight are off and before the panel is reset (the "never written" comment in the GRF header refers to the T0 test image) | [S platform notes (inference); V stock V1.7.8; V munix@8e4d7b4:boards/ap30/base/board.c (board_early_init: GRF_INTER_CON0 bit 0 cleared, masked write)] | `NOTES:spec-platform` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030704-8 | Stock drives GPIO2_14 low ~0.5 s after each track start | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.030704-9 | The panel keeps its registers and picture across an SoC reset (still powered; the GPIO2_15 pull-up keeps it out of reset) | [D from F.030704-4; M REC:M13a 2026-12-21 (the panel keeps its last picture through a reset)] | `REC:M13a` |
| F.030704-10 | A stray GPIO write can hold the panel in reset (black screen, backlight on); GPIO_SWPORT_DR is readable, so a shadow can be compared | [D; V TRM:RKNANOD-1.0 ch. 19.4.1] | `TRM:RKNANOD-1.0` |

## 3. Derivation
**3.1 Minimal correct order.** From F.030704-1 / F.030704-2: t_low ≥ 10 µs; first command at t_rel + 5 ms; SLPOUT at t_rel + 120 ms, always
(note 7 makes no exception for a reset in sleep-in), and ≥ 120 ms after any SWRESET sent in sleep-in [D]. Choose 1 ms low (100× margin and far
beyond the 10 µs spike filter), send the table from +5 ms while the rest of the start-up runs, SLPOUT at +120 ms [D]. SWRESET after a hardware
reset adds nothing (the registers already hold their defaults) and only restarts the 120 ms. Saving against stock: ~100 ms of boot [D]. The
stock and today's order (SLPOUT ~20 ms after the release and ~10 ms after SWRESET) breaks both 120 ms rules on every boot, not only after a
warm reset [D]; it works on one unit at room temperature; T.03.228-W checks the shortened form.

**3.2 TAP hazard (IEEE 1149.1).** With force_jtag = 1 and TRST (POWERHOLD) high, the TAP is live. Each rising edge on GPIO2_15 is a TCK edge;
TMS = GPIO2_14's level. TMS = 1 for five edges → Test-Logic-Reset (harmless). TMS = 0 with further edges can walk Run-Test/Idle → Select-DR →
Capture-DR → **Shift-DR, where TDO (GPIO2_5 = PLAYON) is driven**: a driven-high PLAYON reads as a key press and holds power on the reference
circuit; driven low it fights the key [D from S IEEE 1149.1]. Unlikely (it needs a specific TMS sequence across several panel resets; one
reset pulse is one rising edge) but TMS = 0 during panel resets happens in normal stock use (F.030704-8).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030704-1 | Reset: RESX low ≥ 10 µs (1 ms is ample), commands ≥ 5 ms after the release, SLPOUT ≥ 120 ms after the release and ≥ 120 ms after a SWRESET sent in sleep-in | F.030704-1, F.030704-2, § 3.1 | 4 B stamp · ~20 B [E] · 0 · 0 | a white or garbled start picture on some starts | SETTLED (forced by F.030704-1) |
| R.030704-2 | Before driving GPIO2_15, clear GRF_INTER_CON0.force_jtag (or keep JTAG and never drive the reset); the panel and the debug port cannot share the pin | F.030704-5, § 3.2 | 0 · ~8 B [E] · one GRF write at start · 0 | the TAP walks into Shift-DR; PLAYON driven | SETTLED (forced by F.030704-5) |
| R.030704-3 | In a development image that keeps JTAG on the pads: hold GPIO2_14 high (TMS = 1) and reset the panel no more than needed | § 3.2 | 0 · ~8 B [E] · 0 · a driven pin against its pad pull | as R.030704-2 | WORKING |
| R.030704-4 | After any SoC reset, a recorded brown-out or a "repair screen" action the panel's state is unknown: a full re-init (reset pulse + table + 120 ms) is the only way to a known state | F.030704-9 | 0 · 0 · ~130 ms per re-init · 0 | panel state believed but wrong | SETTLED (forced by F.030704-9) |
| R.030704-5 | A stray write can hold the panel in reset unseen: compare GPIO2_15's output and mux with a shadow, and on a mismatch rewrite and re-init (choice of period: C10.05.03 Configuration scrubbing) | F.030704-10 | 4 B · ~40 B [E] · 2 register reads per check · 0 | a black screen until reboot | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030704-1 | Warm restart (watchdog, fault) with the panel awake | reset pulse, then 120 ms before SLPOUT | T.03.228-W |
| E.030704-2 | force_jtag still 1 when the start stage first resets the panel | clear it first ([B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md)) | none |
| E.030704-3 | Panel held in reset by a stray write | detected by the shadow compare; re-init | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030704-1 | Shorter, correct cold start: 1 ms low, table at +5 ms, SLPOUT at +120 ms from the release, no SWRESET | ~100 ms of boot, and the documented order | none known | medium | T.03.228-W | [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../../startup/04-first-set-up/10-board-chips.md) |
| O.030704-2 | Overlap the 120 ms with the storage start (start stage) | boot time | scheduling in the start stage | high | B3.01.05 | [B3.01.05 Parallel start: panel and storage together](../../startup/03-start-stage/05-parallel-start.md) (munix@8e4d7b4 already runs the panel start in its own task beside storage) |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030704-1 | Panel registers back to defaults | a glitch on GPIO2_15 (≥ 5-10 µs; shorter ones are filtered), ESD, a supply dip | none directly | full re-init | R.030704-4/5 |
| C.030704-2 | PLAYON level (key / power) | the TAP in Shift-DR through panel resets with force_jtag on | PLAYON high without a press | clear force_jtag | R.030704-2 |

## 8. Protection and security
With force_jtag cleared the debug port is unavailable on those pads: a weak obstacle for an attacker with the case open, not a protection
(C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins). Between reset and the first instructions of the image the port
is open (ROM + loader); nothing the kernel can do about that window. Cost: one GRF write. Persistence: none (the bit resets with the SoC).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Shortened reset sequence safe on cold and warm starts | T.03.228-W | 50 cold + 50 warm boots: always a clean first picture | any garbled or white start | O.030704-1, R.030704-1 |
| Does the GPIO output still reach the pad while force_jtag = 1 (today the bit is cleared before the first panel reset, so this matters only for a build that keeps the debug port) | none yet (proposed for R2: scope GPIO2_15 with the bit set and cleared) | yes (POWERHOLD already works as an output with the bit set) | no | R.030704-2 wording |

## 10. Cross-links
- [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../../chip/06-grf/04-inter-con0.md) — the force_jtag bit.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — GPIO2_4 / 5 / 6 / 14 / 15 and their JTAG roles.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — which chips keep power across which resets.
- [B3.01.06 Debug units at boot: force_jtag, DEMCR, DWT, FPB](../../startup/03-start-stage/06-debug-units-at-boot.md) — where force_jtag is cleared at start.
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — the first writes after reset.
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](../../startup/04-first-set-up/10-board-chips.md) — the panel reset in the start stage.
- C11.01.01 SWD / JTAG: `force_jtag` resets to 1; the TAP on the power-key, power-hold, backlight and panel-reset pins — the debug port as a physical attack surface.
- D4.00.02 The boot screen: the first picture as a firmware hook, charged to namix — the first picture after reset.
- [A3.07.03 JD9853 panel: the sleep state machine](03-sleep-state-machine.md) — sleep timing.
- [A3.07.07 JD9853 panel: consequences of a write-only bus](07-write-only-consequences.md) — blind re-init.
- [A3.17.01 Unidentified chips and the GPIO2_14 line](../17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) — GPIO2_14 = TMS.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 8.7, § 9.2.2, § 9.2.11, § 10.3.6 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Table 2-2) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 4 GRF, ch. 19 GPIO) |
| `REC:M4` | device record M4 "M4 self-test: the display", runs 2026-11-25 |
| `REC:M13a` | device record M13a "M13a: USB mass storage, read-only", run 2026-12-21 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:spec-platform` | AP30 project notes: platform, peripherals and power specification (private) |
