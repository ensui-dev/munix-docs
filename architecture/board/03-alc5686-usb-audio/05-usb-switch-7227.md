# A3.03.05 The USB data path: which chip owns D± (GPIO0_14)

> A3.03.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** on this board, which SoC line decides whether the USB-C data pair reaches the SoC or the USB audio chip (ALC5686), what does
a reset leave, and what does handing the pair to the audio chip expose?
**Answer:** the switch U8 (its own limits: A3.18.01) is driven by GPIO0_14 (inferred from stock's use and the drawn nets): **1 = USB on the
SoC, 0 = on the ALC5686**. At a power-on-class reset (power-on, the 8 s long-press cut) GPIO0_14 is an input that reads 1 through its pad pull-up, so such a
reset gives the lines back to the SoC — loader mode (recovery) depends on that. Across a watchdog reset it is open: the watchdog keeps GPIO2
and the GRF (REC:T40), GPIO0 was not read; if GPIO0 is kept the same way, a 0 driven before the reset stays (C-21, T.03.015-W). With the lines on the ALC5686 the computer sees a USB audio device with a microphone. The
SoC's UART0 bypass on D± also needs GPIO0_14 = 1.
**Status:** GPIO0_14 → S WORKING (inferred, continuity test T.03.036-C); the DAC-mode exception to "never touch GPIO0_14" waits on an open decision.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030305-6 | GPIO0_14 (ball A7, IO1 domain, pad pull-up) drives U8's S (inferred): stock drives 1 = USB to the SoC and 0 = USB to the Realtek chip when it enters and leaves USB DAC mode; the reconstructed nets draw S = 1 → HSD2 = SoC, S = 0 → HSD1 = Realtek; the trace is not measured | [V stock V1.7.8 (roles); S net inferred] | `STOCK:V1.7.8` · `BOARD:recon` · `DS:RKNANOD-1.8` |
| F.030305-7 | At the loader's hand-over GPIO0_14 is an input reading 1, so a power-on-class reset gives the USB lines back to the SoC; loader mode needs them there (across a watchdog reset: D1) | [M loader-state read at image entry] | `NOTES:loader-recovery` · `NOTES:spec-audio` |
| F.030305-8 | TP12 / TP13, two bare round pads by the ALC5686 (U5), carry a trace pair to U8's short-side leads (seen under raking light): probably USB D+ / D− test pads on one leg | [S photo reading, medium-high confidence] | `BOARD:recon` |
| F.030305-9 | The kernel's board file lists GPIO0_14 under never-touch ("USB data switch: loader mode needs the USB lines on the RKNanoD") and the switch device `usb_switch` as `blocked` | [V munix@8e4d7b4:boards/ap30/board.toml (board.never_touch; device usb_switch)] | `CODE:munix@8e4d7b4` |
| F.030305-13 | Stock's USB DAC hand-over: entering, GPIO1_4 = 1, GPIO0_14 = 0, GPIO2_1 = 0, GPIO1_0 = 0 within 4 µs, then GPIO0_12 = 1 about 0.5 s later; leaving, GPIO1_4 = 0, GPIO0_14 = 1, GPIO2_1 = 1, GPIO0_12 = 0 at once, then GPIO1_0 = 1 if VBUS is present; the SoC's USB stack is not started in the mode | [V stock V1.7.8; E emulator trace] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030305-15 | With the ALC5686 on the bus the computer sees a mono capture device ("AP30") besides the playback device: the board's microphone | [M 2026-12-06 capture on a computer] | `NOTES:hardware` |
| F.030305-16 | The SoC's UART0 bypass on D± (TRM ch. 14.3) works only with GPIO0_14 = 1; with 0 the console would go into the ALC5686 | [V TRM:RKNANOD-1.0 ch. 14.3; D] | `TRM:RKNANOD-1.0` |

U8's own properties (marking `7227`, function table, 1-35 ns switching, 0.5-8 ns break-before-make, VIL 0.3 V, 5-9 Ω, power-off
protection) live in [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md)
(F.030305-1..-5, -10..-12, -14, F.A31801-1..-2).

## 3. Derivation
**D1. The reset guarantee.** GPIO0_14's pad pull-up is enabled at reset and the pin is an input, so S reads 1 and the SoC owns D± from the
first instruction of the boot ROM until software drives the pin (F.030305-7) [D]. That holds for every power-on-class reset, including the
long-press power cut, whatever software did before. Across a watchdog reset it is open (C-21, GPIO0/1 part): the watchdog keeps the GRF and
GPIO2's levels (measured, REC:T40), GPIO0 across it was not read. Two ways it can fail: (a) GPIO0 kept like GPIO2: a 0 driven before the
reset stays, and the host keeps seeing the ALC5686 until software drives 1 again; (b) GPIO0's direction reset while the kept GRF holds the
pull *off*: S floats [D; conditions: T.03.015-W]. Software that drives GPIO0_14 low therefore restores 1 on every path it controls
(R.030305-1); only a watchdog reset is outside that until the test answers.
**D2. What the audio side exposes.** The ALC5686 enumerates with a microphone (F.030305-15), so driving GPIO0_14 low hands the computer a
room microphone; no other software signal accompanies it [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).
**D3. The bypass.** The UART0 bypass puts UART levels on D±; with a host attached (VBUS present) that means two drivers on the host's data
lines and false plug events; with GPIO0_14 = 0 the console would reach the ALC5686 instead (F.030305-16) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030305-1 | GPIO0_14 keeps its pad pull-up and reads 1 at every power-on-class reset (across a watchdog reset: D1, C-21); any software that drives it low must drive it back to 1 on every exit, unload or crash path (when and by whom: C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode) | D1, F.030305-7 | 0 · ~8 B [E] per exit path · 1 GPIO write · 0 | loader mode unreachable through the connector (recovery), or a microphone left on the computer | SETTLED (forced by F.030305-7) |
| R.030305-2 | GPIO0_14 = 0 exposes the board microphone to the computer (hardware consequence); the policy that allows it (user action, on-screen indicator) lives in C11.03.14 The USB switch and the microphone | D2, F.030305-15 | 0 · 0 · 0 · 0 | a room microphone exposed without the owner knowing (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | WORKING |
| R.030305-5 | The UART0 bypass is usable only with VBUS absent and GPIO0_14 = 1, and only in a builder-marked development image (C-57) | D3, F.030305-16 | 0 · 0 · 0 · 0 | console into the ALC5686; two drivers on a host's data lines | WORKING C-57 |
| R.030305-6 | Every hand-over step writes absolute pin levels, so each step is safe to repeat and any error can run the whole exit (choice of sequence: C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back) | D1 | 0 · 0 · 0 · 0 | a half-switched state after an error | WORKING |
| R.030305-7 | GPIO0_14 stays a GPIO: never muxed to its alternate functions (UART2A_TX, I2S0_LRCK, EBC_GDSP) | F.030305-6 | 0 · 0 · 0 · 0 | the USB lines flip at a clock rate | SETTLED (forced by F.030305-6) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030305-1 | 8 s Power reset (with D-pad Right) while in USB DAC mode | S returns to 1 with the pin reset; loader mode appears | T.03.133-D |
| E.030305-2 | A watchdog reset while GPIO0_14 is driven 0 (USB DAC mode): (a) GPIO0 kept like GPIO2 (REC:T40), or (b) GPIO0 reset while the kept GRF has the pull switched off | (a) S stays 0 until software drives 1 (who does it after a reset: C9.04.02); (b) S floats: a host sees either chip at random | T.03.015-W |

## 6. Optimisations
None: the path has no lever besides GPIO0_14 (OE of U8, if it reached a GPIO, is A3.18.01's O.A31801-1).

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.A30305-1 | which chip the host sees | a stray GPIO0_14 write or mux change | the companion sees an unexpected `0bda:4a35`; a read-compare of the GPIO block | drive GPIO0_14 = 1 | R.030305-7, one owner |

## 8. Protection and security
Attacker class K3 can drive GPIO0_14: the computer loses the player or sees the Realtek chip with its microphone — a privacy exposure
without USB DAC mode (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Defence: the policy in C11.03.14 The USB switch and the microphone (user action + indicator, GPIO0_14 = 1 at every boot), cost ~0 B; detection: the
companion notices an unexpected `0bda:4a35`. It cannot stop K3 (GPIO registers are plain memory). The hardware guarantees one thing
against everyone: any reset returns S to 1 (F.030305-7), so recovery by buttons always has the lines. No persistence: the state ends
with power.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| GPIO0_14 → U8 pin 10 (S); which leg goes to U5 and which to the SoC | T.03.036-C | ball A7 → pin 10; HSD2 = SoC | another pin, or legs swapped | F.030305-6 |
| Does an 8 s reset in USB DAC mode land in loader mode? | T.03.133-D | loader mode appears | the computer still shows `0bda:4a35` | R.030305-1 — run it before any image with DAC mode is used longer |

## 10. Cross-links
- [A3.18.01 U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](../18-sgm7227-usb-switch/01-identity-switching-and-timing.md) — the switch's own timing and limits, and why a software disconnect comes first.
- [A3.03.01 ALC5686: identity and role (USB DAC mode, microphone)](01-identity-and-role.md) — what the audio chip offers a computer.
- [A3.03.04 ALC5686: host suspend and unplugging in USB DAC mode](04-suspend-and-unplug.md) — what happens on the audio side when the pair or VBUS goes away.
- [A3.00.03 Nets](../00-board/03-nets.md) — the inferred USB select and data nets.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — GPIO0_14's ball, domain and pull.
- C9.04.01 USB DAC mode: handing the USB lines and the analog source to the Realtek ALC5686 and back — the kernel's hand-over steps and invariants.
- C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode — the never-touch rule and its DAC-mode exception.
- C11.03.14 The USB switch and the microphone — the privacy policy for the microphone.
- C1.01.24 USB switch (marking 7227) and USB audio chip (ALC5686): the hand-over of the port — the driver contract.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (pad pulls, alternate functions) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only) |
| `NOTES:spec-audio` | AP30 project notes: audio specification |
| `NOTES:hardware` | AP30 project notes: hardware facts |
