# A3.11.01 Power key and the power latch

> A3.11.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does the board switch itself on and stay on, and what can software do about it?
**Answer:** as on Rockchip's reference board, the regulator enable is a diode-OR of three sources: PLAYON (the wheel press, GPIO2_5), POWERHOLD
(GPIO2_6, driven by software) and VBUS. A press or a cable starts the board; the loader raises POWERHOLD first; the firmware keeps it. So the SoC
cannot switch itself off while VBUS is present or while PLAYON is electrically high: power-off is a request, and while it cannot succeed the system
must sit in a safe idle (backlight off, muted, no writes, sleeping, re-evaluated on every edge). POWERHOLD has a 33-68 kΩ pad pull-down, so after
any reset that clears GPIO2's direction it falls until software drives it again; the watchdog reset keeps GPIO2's levels (measured), so it
is expected to reboot the board on battery, not switch it off (board-level test open). A separate external part cuts power ~8 s after Power is pressed (A3.11.02).
**Status:** WORKING (topology from the reference board plus measured behaviour; the nets are not traced).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031101-1 | Reference board: regulator enable = diode-OR of PLAYON, POWERHOLD (GPIO2_6) and VBUS; it has no external long-press timer | [V EVK:rknanod schematic Sch22 p. 8] | `EVK:rknanod` · `NOTES:hardware` |
| F.031101-2 | AP30 behaviour matches: VBUS alone powers the board (a cable boots a switched-off player into the charge screen); the loader raises POWERHOLD first; the wheel press is PLAYON | [M REC:M5 2026-11-29 R1; M REC:M5b 2026-11-29 R1; V loader behaviour, described in prose] | `REC:M5` · `REC:M5b` · `NOTES:loader-recovery` |
| F.031101-3 | PLAYON = GPIO2_5 (ball A2), muxed with GPIO2_A5 / I2C2C_SCL / JTG0_TDO; the datasheet notes that "POWERHOLD and PLAYON are defined by software"; used as an input, high = pressed | [V DS:RKNANOD-1.8 Table 2-2 p. 20 and its note 3; M REC:M5 2026-11-29 R1] | `DS:RKNANOD-1.8` · `REC:M5` |
| F.031101-4 | GPIO2_5's pad pull is "down"; stock's setting is read two ways (disabled by one trace of its pin set-up, enabled by another); MUNIX disables it and reads the key clean, so an external pull-down exists | [V DS:RKNANOD-1.8 Table 2-2 p. 20; S stock reading disputed; V munix@8e4d7b4:boards/ap30/base/board.c board_early_init (GRF_PULL bit 5 = off); M REC:M5 2026-11-29] | `DS:RKNANOD-1.8` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` · `REC:M5` |
| F.031101-5 | POWERHOLD = GPIO2_6 (ball A1), pad pull-down **42 kΩ typ, 33-68 kΩ** at 3.3 V (the pull-ups are 33 / 41 / 62 kΩ); every GPIO is an input after reset (direction register 0) | [V prelim DS:RKNANOD-1.8 Table 2-2 p. 20, Table 3-3 p. 36; V TRM:RKNANOD-1.0 § 19.3.4 GPIO_SWPORT_DDR p. 322] | `DS:RKNANOD-1.8` · `TRM:RKNANOD-1.0` |
| F.031101-6 | The loader sets GPIO2_6 = 1 at the start of its main program; stock's start code sets it again; MUNIX drives it high as the first pin write of its board start | [V loader behaviour, described in prose; V stock V1.7.8; V munix@8e4d7b4:boards/ap30/base/board.c board_early_init] | `NOTES:loader-recovery` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.031101-7 | Power-off with USB present leaves the board on (stock shows the charge screen, as does MUNIX); without USB the board stays on while the wheel is still held and drops when it is released; unplugging on the charge screen powers off after 2 s | [M REC:M5b 2026-11-29 R1] | `REC:M5b` |
| F.031101-8 | With force_jtag = 1 (its reset value) GPIO2_6 is JTAG0 TRST and GPIO2_5 JTAG0 **TDO**; POWERHOLD still works as a GPIO output (the loader drives it) | [V TRM:RKNANOD-1.0 GRF_INTER_CON0 bit 0 p. 98; V DS:RKNANOD-1.8 Table 2-2 p. 20; M every boot holds power] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` |
| F.031101-9 | GPIO2 is in the always-on PD_PMU domain; PLAYON can wake the chip from its low-power mode with an event of at least 200 µs | [V TRM:RKNANOD-1.0 § 5.2.1 p. 102, § 5.3.3 p. 103, § 5.5.2 p. 112] | `TRM:RKNANOD-1.0` |
| F.031101-10 | Reset tree after NPOR: ~160 µs (1.3 + 138 + 21.3 µs); boot ROM + loader time to its main program unknown (ms at least) | [V TRM:RKNANOD-1.0 § 3.8 fig 3-7 p. 54; U ROM + loader time] (T.03.011-W) | `TRM:RKNANOD-1.0` |
| F.031101-11 | A watchdog reset keeps GPIO2's levels and the GRF (measured; stock's behaviour had implied it); a system reset request (SYSRESETREQ) resets neither GPIO nor GRF ("a restart keeps the pins"; GRF and GPIO2 measured) | [M REC:T40 2027-01-01, one unit]; [V stock V1.7.8; D]; [S project notes; V munix@8e4d7b4:soc/rknanod/system/system.c comment at end (design statement)] | `REC:T40` · `STOCK:V1.7.8` · `NOTES:hardware` · `CODE:munix@8e4d7b4` |
| F.031101-12 | In loader mode, when VBUS goes, the loader spins with POWERHOLD high: the player stays on, unresponsive, until the 8 s cut | [V loader behaviour, described in prose] | `NOTES:loader-recovery` |
| F.031101-13 | Driving POWERHOLD high against its pad pull-down costs 3.3 V / 42 kΩ ≈ 79 µA typ, 49-100 µA over 68-33 kΩ | [D from F.031101-5] | `DS:RKNANOD-1.8` |
| F.031101-14 | MUNIX's power-off: backlight off, Bluetooth module off, POWERHOLD low, then a loop that sleeps 50 ms, checks in with the watchdog and restarts only when the key has been seen released and then pressed; a key held since power-on gives no press event and does not count towards the 2 s power-off hold until released; no 12 s rule exists | [V munix@8e4d7b4:soc/rknanod/system/system.c:118-133; services/input/input.c:500-502; services/power/pm.c:148-163, pm.h:74] | `CODE:munix@8e4d7b4` |

```
  key (wheel press) ──┬──────────────► GPIO2_5 (PLAYON, input)
                      └──|>|──┐
  GPIO2_6 (POWERHOLD) ──|>|───┼──► EN of the regulators ──► rails ──► SoC
  VBUS ─────────────────|>|───┘
  8 s timer (part unknown) ─────────► pulls EN low or cuts the supply [U how]
```
(model from the reference board; the AP30's nets are not traced)

## 3. Derivation
**3.1 Off is a request.** EN = PLAYON ∨ POWERHOLD ∨ VBUS; software controls only POWERHOLD; so dropping it switches the board off iff PLAYON = 0 and VBUS = 0
[D]. Otherwise the system keeps running with POWERHOLD low and must stay in a **safe idle** — backlight off, audio muted with the amplifier off, no flash or
card writes, the core sleeping (WFI) — and re-evaluate on every VBUS or PLAYON change [D]. Condition: the diode-OR topology (F.031101-1), not traced here.
A stuck key splits into two cases: (i) the PLAYON **net** is stuck high: EN stays up whatever software does, and the external cut (if its timer watches
the key) fires every ~10.5 s (A3.11.02 § 3.4); (ii) only the **reading** is broken (mux, pad, a stray write) while the net is low: dropping POWERHOLD powers
the board off [D]. A rule that "powers off by POWERHOLD" after a broken PLAYON works only in case (ii); in case (i) it must end in the safe idle. The rule
itself (PLAYON high at kernel entry counts as a hold of ≥ 4 s; 12 s without a cut = broken) has one home:
C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input.

**3.2 Watchdog on battery.** On battery with the key released, a watchdog reset keeps the board powered only if EN stays above its threshold from the
moment POWERHOLD stops being driven until the loader drives it again: t_gap = t_reset_tree (~160 µs) + t_ROM + t_loader_to_main [U]. If the watchdog resets
GPIO2's direction, the pad falls with its pull-down and EN decays with τ = (R_pd ∥ R_ext) × C_EN [U]; the slow-decay corner (most likely to bridge the gap)
uses R_pd = 68 kΩ, the fast one 33 kΩ [D from F.031101-5]. GPIO2 is not reset by the watchdog (F.031101-11, measured), so POWERHOLD stays high and
the question disappears. Prediction: a reboot [D]; T.03.011-W confirms at board level.

**3.3 Safe state from pulls.** With software absent POWERHOLD reads low ("do not hold power"): power follows key / VBUS [D]. The danger case is GRF kept (the
pull disabled by software) but GPIO reset: POWERHOLD floats and EN is undefined until the loader drives it [D]. Keeping the pull on removes that case at
79 µA (F.031101-13).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031101-1 | Software that powers off drops POWERHOLD and then, because the board stays on while VBUS is present or PLAYON is electrically high, sits in the safe idle of § 3.1 (backlight off, muted, amplifier off, no writes, WFI), re-evaluated on every VBUS or PLAYON edge; the stuck-key rule is in C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input | § 3.1, F.031101-7 | ~8 B [E] · ~80 B [E] · one wake per edge or per 50 ms poll · the idle current of the running board (mA) while it cannot switch off | a "switched-off" player that keeps running with the amplifier on or writing | WORKING |
| R.031101-2 | POWERHOLD's built-in pull-down stays enabled even while driven high (79 µA typ, 49-100 µA); its reason, a watchdog reset that keeps GRF but resets GPIO2, does not occur (both kept, REC:T40), so dropping it is now a choice for C4.02.06 | § 3.3; F.031101-11 | 0 · 0 · 0 · 79 µA [D] (≈ 1.9 mAh/day) | none known for a watchdog reset (both kept); the safe default is lost only if GPIO2 were ever reset while the GRF is kept | WORKING (C-21) |
| R.031101-3 | Crash records must not rely on surviving a watchdog reset on battery until T.03.011-W confirms the expected reboot (GPIO2 kept, REC:T40); "no crash record" never means "no crash" | § 3.2 | 0 · 0 · 0 · 0 | wrong fault statistics | WORKING |
| R.031101-4 | PLAYON is always an input; GPIO2_5 is never driven (the key drives it) | F.031101-3 | 0 · 0 · 0 · 0 | a pin fight with the key | SETTLED (forced by F.031101-3) |
| R.031101-5 | force_jtag is cleared early: with it set, GPIO2_5 is the TAP's TDO (the panel reset pin shares the same register: [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../07-jd9853-panel/04-reset.md)) | F.031101-8 | 0 · 4 B [E] · 1 GRF store · 0 | PLAYON driven by the debug port | SETTLED (forced by F.031101-8) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031101-1 | USB plugged with the board off | VBUS boots it: start the minimal charge path, never playback with the amplifier on ([B6.00.07 A start caused by VBUS: telling a cable from a key, and the charge path](../../startup/08-boot-choice/07-vbus-boot.md)) | none |
| E.031101-2 | USB unplugged on the charge screen | POWERHOLD keeps the board on if driven high: the choice is explicit (D3.00.03) | none |
| E.031101-3 | Power key held through a boot | PLAYON keeps EN high; the hold must not count towards a power-off and, for the write fence, counts as a hold of ≥ 4 s of unknown age (C8.04.03) | none |
| E.031101-4 | USB arrives while POWERHOLD is high | diode-OR, no conflict | none |
| E.031101-5 | Watchdog reset on battery | a reboot expected (§ 3.2); a power-off would refute it | T.03.011-W |
| E.031101-6 | PLAYON net stuck high (case (i) of § 3.1) | POWERHOLD low cannot switch off; safe idle; the external cut may loop the board | T.03.013-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031101-1 | Drop POWERHOLD's pull while driven | 79 µA typ (49-100 µA) | 0 · 4 B · 1 GRF store · −79 µA; loses the safe default if GPIO resets but GRF does not | low | T.03.015-W | [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md) |
| O.031101-2 | Edge interrupt on PLAYON instead of polling at rest (level trick: interrupt on "level ≠ last seen") | no periodic wake for the key | ~4 B · ~40 B [E] · one interrupt per edge · fewer wakes | medium | none | C8.04.04 The wake path: one wake per burst, the waking press consumed, Power pressed during power-off |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031101-1 | Power state | stray write to GPIO2_6's direction, level or mux | GPIO / GRF shadow compare | rewrite; with USB or the key still held the board survives | R.031101-2; scrub |
| C.031101-2 | Power key dead | stray write to GPIO2_5's mux or direction | shadow compare | rewrite; the 8 s cut still works (outside the SoC) | scrub |

## 8. Protection and security
The latch cannot be defeated by software: a press always powers the board and the 8 s cut always removes power (A3.11.02). A hostile USB host can only power
the player (VBUS), never switch it off [D]. A program cannot keep the board on against the owner except by holding POWERHOLD, and the 8 s cut overrides that.
Code that can write GPIO2 (attacker class K3) can drop power at will (the design must be safe against a cut anyway) or keep it (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); nothing in the latch persists.
Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Watchdog reset on battery: reboot or power-off | T.03.011-W | a reboot (§ 3.2); the image counts boots in PMU-SRAM | the player switches off, or a hang with the backlight on > 10 s | R.031101-3, F.031101-10 |
| Answered 2027-01-01 (REC:T40): what survives a watchdog reset (GRF pull, GPIO2 output): both kept | T.03.015-W (its GPIO0/1 part stays) | kept (the result) | — | R.031101-2, F.031101-11, C-21 |
| Latch EN node, diodes, 8 s part | T.03.035-C | a diode-OR as on the reference board | another topology | § 3.1 |
| PLAYON wake latency from sleep | T.03.246-W | first sample 1-4 ms after the press | > 20 ms | C8.04.04 |
| Push-switch bounce | T.03.245-W | GPIO2_5 sampled at 100 kHz through 50 presses / releases: bursts < 5 ms (typically 0.1-5 ms, outliers > 10 ms); the GPIO hardware debounce (2 pclk ≈ 80 ns) is useless against it | > 10 ms: lengthen the 20 ms software filter | C8.04.01 |

## 10. Cross-links
- [A3.00.05 Power tree](../00-board/05-power-tree.md) — where the latch sits in the supply.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — pin levels across resets.
- [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../../chip/07-gpio/01-banks.md) — GPIO2's registers.
- [A2.05.03 The chip's low-power flow, and why the AP30 probably cannot use it](../../chip/05-pmu/03-sleep-flow.md) — the wake path from the low-power mode.
- [A3.11.02 The eight-second power cut](02-eight-second-cut.md) — the external cut.
- [A3.11.03 PLAYON rising by itself after VBUS](03-playon-after-vbus.md) — the ghost press on plug-in.
- [A3.09.03 ALPS wheel: pressing while turning](../09-alps-wheel/03-push-switch-interaction.md) — the press and the wheel.
- C8.04.03 The eight-second wall: power-off at 2 s, the fence at 4 s, a boot inside a hold, a held or broken Power input — the one home of the held / stuck key rule.
- C4.05.03 Power-off is a request — the kernel's power-off as a request.
- C4.05.02 The power-off sequence — the order of the silence steps.
- [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md) — who raises POWERHOLD and clears force_jtag.
- C1.01.32 Power key and power hold (PLAYON, POWERHOLD) — the driver contract.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `EVK:rknanod` | Rockchip RKNanoD reference board schematic and SDK configuration (facts only) |
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `REC:M5b` | device record M5b "input service, power-off and charge screen", run 2026-11-29 (public) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `NOTES:hardware` | AP30 project notes: hardware facts (private, summarised on the AP30 site) |
