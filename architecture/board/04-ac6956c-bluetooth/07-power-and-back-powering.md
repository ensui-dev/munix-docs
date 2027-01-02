# A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins

> A3.04.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how is the module powered, what happens when our UART lines are high while it is off, and what does it do on power-up?
**Answer:** GPIO2_7 high powers the module (pad pull-down; the chip has no enable pin). Its IO pins are rated only to VDDIO + 0.3 V, so a
high driven into an unpowered module exceeds the rating and can leave it **half-powered** (no clean power-on reset, latch-up risk, drain);
the UART TX idles high, and the loader prints its banner on that line at every boot. Stock drives GPIO2_7, GPIO2_16 and GPIO2_17 low
whenever the module is off (100 ms low to restart it); today's kernel does the same at early boot, after the amplifier and the DAC. Working
order: up = pins low 100 ms → RX → GPIO2_7 high → TX; down = TX low → GPIO2_7 low → RX low. GPIO2_7's PMU_IDLE function must never be
selected. At power-on the module reconnected to a known speaker by itself (2 of 3 starts) and played while the search still ran.
**Status:** WORKING (rating and stock behaviour primary; harm's size open: T.03.158-W, T.03.003-B); the pin order WORKING C-29.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030407-1 | GPIO2_7 (ball C3, PMU domain, pad pull-down: A3.00.04 F.030004-7) high = module power / enable; the module speaks only with it high | [V stock V1.7.8; M REC:T20 2026-12-31] | `STOCK:V1.7.8` · `REC:T20` · `BOARD:recon` |
| F.030407-2 | UART1A: the SoC's TX GPIO2_16 → module RX, module TX → GPIO2_17; no RTS / CTS is wired | [V stock V1.7.8 (pins); S board nets] | `STOCK:V1.7.8` · `BOARD:recon` |
| F.030407-3 | Stock drives GPIO2_7, GPIO2_16 and GPIO2_17 low whenever the module is off and during power-down; all three low for 100 ms to restart it | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-platform` |
| F.030407-4 | The loader prints its banner on UART1A TX at 115200, so at every boot the TX line idles high into the (unpowered) module until the firmware parks it | [S loader notes] | `NOTES:loader-recovery` |
| F.030407-5 | An earlier MUNIX build (not munix@8e4d7b4) left GPIO2_16 muxed as UART1 TX (idle high, push-pull) from boot until Bluetooth ran; turning the UART off returned it to a GPIO input with the default pull-up (≈ 50-100 µA injection) | [S earlier build; S pin study] | `NOTES:research` |
| F.030407-6 | Today `board_early_init`, right after POWERHOLD, switches the amplifier enable and the DAC power off (the amplifier first), muxes GPIO2_4 / 5 / 7 as GPIO, and then calls `board_radio_off`: module power off, GPIO2_16 / 17 muxed to GPIO and driven low ("a line left high would feed it through its input. A restart keeps the pins, and the boot loader writes its text to that same line") | [V munix@8e4d7b4:boards/ap30/base/board.c:14-22, 24-37] | `CODE:munix@8e4d7b4` |
| F.030407-7 | Injection current I = (V_OH − V_f − V_DD,module) / R_path with V_f ≈ 0.6 V; with a push-pull 3.3 V output (tens of Ω) the module's rail can rise toward ≈ 2.7 V if the unpowered chip draws little | [D; S CMOS input structure] | `NOTES:research` |
| F.030407-8 | Typical absolute-maximum injection for small CMOS parts is 5-10 mA per pin; the AC6956C's data sheet gives none | [S typical; V DS:AC6956C-V1.1 Table 2-1 (p. 6), absence] | `NOTES:research` · `DS:AC6956C-V1.1` |
| F.030407-9 | 100 ms low works on the board's module: `CV13` ≈ 1.3 s after every power-up; the module's discharge path is unknown | [M REC:T27 2026-12-31; M REC:T37 2027-01-01 item 3; U discharge] | `REC:T27` · `REC:T37` |
| F.030407-10 | The module's current when phantom-fed (tens of µA to mA, depending on what else hangs on its rail) is unknown | [U] | `NOTES:research` |
| F.030407-11 | GPIO2_7's state across a SoC watchdog / fault reset decides whether the module stays powered through it; stock and MUNIX drive it low early, so each boot restarts the module | [U reset state; V munix@8e4d7b4:boards/ap30/base/board.c:18, 37] | `CODE:munix@8e4d7b4` · `NOTES:research` |
| F.030407-12 | At the player's power-off stock switches the module off first, pins low | [V stock V1.7.8] | `STOCK:V1.7.8` |
| F.A30407-1 | The module's 3.3 V IO inputs are rated −0.3 V to VDDIO + 0.3 V absolute; VDDIO is 2.2-3.6 V and comes from the module's own LDO (3.3 V from VBAT); inputs: VIL ≤ 0.3 · VDDIO; outputs VOH ≥ 2.7 V, VOL ≤ 0.33 V at VDDIO = 3.3 V; internal pulls 10 kΩ (PB1 pulled up by default) | [V DS:AC6956C-V1.1 Features (p. 2), Tables 2-1, 2-2 (p. 6), 2-4, 2-5 (p. 7)] | `DS:AC6956C-V1.1` |
| F.A30407-2 | GPIO2_7's alternate function is PMU_IDLE (ball C3 "PMU_IDLE/GPIO2_A7"): with that mux the pin follows the PMU's idle signal, so the module's power would follow the SoC's idle state. Today `board_early_init` writes GPIO2_7's mux field to GPIO | [V prelim DS:RKNANOD-1.8 table 2-2 ball C3; V munix@8e4d7b4:boards/ap30/base/board.c:36] | `DS:RKNANOD-1.8` · `CODE:munix@8e4d7b4` |
| F.A30407-3 | At power-on the module connected to a known speaker by itself in 2 of 2 starts: the tone played while the page still said SEARCHING and RESTS, no device was chosen, Play on the player did nothing, no word came while searching; the link stood about 29 s before the page knew. In a third start (another run) it did not (the speaker was perhaps not in pairing mode) | [M REC:T37 2027-01-01 items 1, 3; M REC:T37B 2027-01-01 run 1] | `REC:T37` · `REC:T37B` |
| F.A30407-4 | Today's driver does not poll while the module searches ("it is busy, and what it finds says that it lives"), so a link the module made by itself stays unknown until the search ends (its own ~25.7 s, or SCAN_MS = 30 s) (**MUNIX, not fixed**) | [V munix@8e4d7b4:services/bt/bt.c:8, 376-378; D] | `CODE:munix@8e4d7b4` |
| F.A30407-5 | The AC6956C's pin 14 (PB1) carries a "Long Press Reset" function and also UART1RXA; whether the module's firmware uses route A for its UART, and whether the long-press function is on, is unknown | [D from F.A30401-1 (A3.04.01); U] | `DS:AC6956C-V1.1` |
| F.A30407-6 | Today's power sequence (the Bluetooth test images): off = GPIO2_7 low, then TX and RX set low as GPIO outputs while still muxed to the UART, then the mux returned to GPIO (the lines fall then); on = after 100 ms with the pins low, both UART pins muxed to UART1 together (TX idles high at once), then GPIO2_7 high | [V munix@8e4d7b4:tests/images/t36/main.c:233-243, soc/rknanod/uart/uart.c:67-84 and 102-112, services/bt/bt.c:87-93, 365-369] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. Why the TX line is the dangerous one.** UART idle is a mark (high); a powered-down module's RX pin clamps that high into its VDD rail
(F.030407-7), and with VDDIO ≈ 0 a 3.3 V high is about 3 V beyond its absolute rating (F.A30407-1) [D]. The RX side (our GPIO2_17) is an
input: no injection from us; the module's TX, driven by nothing, is harmless too. So the rule is about GPIO2_16, and about GPIO2_17's pull,
which is weak [D].

**D2. Power-on reset needs VDD near 0.** A half-powered rail keeps the module's power-on reset from seeing a clean rise: the module may not
start ("never got ready") [D]. Hence the 100 ms all-low before power-up, long enough on the board's module (F.030407-9). Condition: the
module's rail capacitance and discharge path are unknown; 100 ms is measured to work, not derived.

**D3. Order of the power-up and power-down (C-29).** Order (b): RX as UART before power, TX as UART right after it; order (a): TX and
RX muxed together before power (stock's order and today's test images). Muxing RX as UART before power is safe (an input); TX as UART only after power, so
its idle high meets a powered chip. Power-down mirrors it: TX low first (the powered module's RX sees a low, harmless), power off, then RX
low (no fight with the module's TX idle-high, since the module is dead) [D]. Today's sequence (F.A30407-6) drives TX high a few µs before
power and drops power before the lines: harmless in duration, but not order (b). Cost of (b): one extra mux write per start [D]. If T.10.168-W
showed the module failing when TX arrives after power, a short wait would be added, never (a).

**D4. Short exposure is survivable, continuous is unknown.** The loader's banner drives TX high for tens of ms into the unpowered module on
every boot, and every unit survives [M: units work]; that bounds the harm of short exposure, not of continuous exposure [D].

**D5. The module's own connection.** It powers up, finds the known speaker and opens the stream (a new connection opens the stream gate,
A3.04.02), all while a driver that does not poll during the search knows nothing (F.A30407-3, F.A30407-4). So for the length of the search
the speaker plays whatever reaches the module's input, on a speaker nobody chose, and the player's Play cannot stop it [D] (**MUNIX, not fixed**). It needs the
analog feed on (GPIO1_4 high, the DAC playing; with GPIO1_4 low it still leaks at
−52 to −60 dB, A3.04.05).

**D6. The PMU_IDLE mux.** With GPIO2_7 muxed to PMU_IDLE the module's power would follow the SoC's idle state: power cycles the driver did
not ask for, and windows in which TX is high into an unpowered module (D1) [D from F.A30407-2].

**D7. The long-press function on the RX pin.** If the module's UART runs on route A, its RX is PB1, the long-press reset pin
(F.A30407-5): our TX held low for the long-press time while the module is powered would reset it [D; U]. Order (b)'s "TX low first" lasts
one GPIO write before power falls, far shorter than any long press.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030407-1 | Whenever the module is off, GPIO2_16 and GPIO2_17 must be GPIO, driven low (or GPIO2_17 an input without pull-up), pulls off, from right after POWERHOLD at every boot | D1, D2, F.A30407-1 | 0 · ≈ 16 B code [E] · 3 GPIO writes at boot · avoids ≈ 50-100 µA [S] of injection | a half-powered module that may not start; a standing drain; a pin beyond its rating | SETTLED (forced by F.A30407-1) |
| R.030407-2 | Power-up: pins low ≥ 100 ms → RX as UART → GPIO2_7 high → TX as UART at once (the next write) → wait for `CV1x`; TX is not held low while the module starts (≈ 1.3 s to `CV13`: R.A30407-3; a low held that long is also a UART break); power-down: TX low → GPIO2_7 low → RX low (the sequence's home: C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off) | D2, D3 | 0 · ≈ 8 B code [E] (one more mux write) · 0 · 0 | a power-on reset failure; µs of injection per start | WORKING C-29 |
| R.030407-3 | A console on GPIO2_16 with the module off drives its RX beyond its rating continuously: no UART1 console while the module is off in product images (a development exception and its current are a choice: C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module; measured once: T.03.003-B) | D4, F.A30407-1 | 0 · 0 · 0 · 0 | continuous injection | WORKING |
| R.030407-4 | Every second the module is powered is radio exposure and current (A3.04.08, A3.04.09): it must be unpowered whenever Bluetooth is not in use (off by default after boot; the idle timeout is a product choice: D6.00.03 Auto power-off and timers: from a forgotten pause to off, the sleep timer, the Bluetooth idle timeout) | F.030407-1 | 0 · 0 · 0 · the module's idle current [U] (T.03.162-B) | radio attack surface and drain | WORKING |
| R.030407-5 | At the player's power-off, and on any crash of the Bluetooth part, the module goes off first with its pins low, before the rails fall (when the wired output may sound again is the product's: C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows) | F.030407-12 | 0 · ≈ 12 B code [E] · 4 GPIO writes · 0 | injection while the rails fall; a module left powered | WORKING |
| R.A30407-1 | GPIO2_7 stays a GPIO: never muxed to PMU_IDLE (the board pin table's never-list: [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md)) | D6, F.A30407-2 | 0 · 0 · 0 · 0 | the module switched by the PMU idle signal | SETTLED (forced by F.A30407-2) |
| R.A30407-2 | A module that gets power may connect to a known speaker by itself and open the stream: software that powers it must learn of a link at once (poll during the search, or treat the first `CQO` as a new connection) and close the output gate if nothing should play (the how: C9.05.04) | D5, F.A30407-3 | 0 · ≈ 40 B code [E] · 1 poll per 3 s while searching · 0 | sound on a speaker nobody chose for up to ~30 s; Play cannot stop it (**MUNIX, not fixed**) | WORKING |
| R.A30407-3 | While the module is powered, GPIO2_16 must not be held low for longer than a transition until T.A3.405-W shows whether its RX pin is the long-press reset pin | D7, F.A30407-5 | 0 · 0 · 0 · 0 | an unexplained module reset | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030407-1 | A SoC watchdog / fault reset with the module on | GPIO2_7's reset state decides; the next boot drives it low (a power cycle); if it stays high through the reset, the loader's banner reaches a powered module as command bytes | T.03.163-W |
| E.030407-2 | The module restarts by itself (`CV13` while connected) | state → idle with "lost"; reconnect if that was wanted | none |
| E.030407-3 | The module never gets ready | power off (pins low), report; one retry at most | T.03.165-W |
| E.A30407-1 | The module connects to a known speaker by itself at power-on while the player rests | the player learns of it within one poll and closes the output gate (R.A30407-2) | T.A3.406-W |
| E.A30407-2 | A stray IOMUX write selects PMU_IDLE on GPIO2_7 | never (R.A30407-1); detection by a read-compare of the IOMUX register | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030407-1 | Mux TX after power-up instead of before (order (b)) | removes µs of injection per start | 0 · ≈ 8 B code [E] (a reorder in the UART's start) · 0 · 0 | high | none | C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030407-1 | the module's state (a half reset; latch-up at worst) | back-powering through TX | the module silent or sending garbage after power-up | all pins low ≥ 100 ms, power cycle | R.030407-1, R.030407-2 |
| C.A30407-1 | the module's power state | GPIO2_7 muxed to PMU_IDLE | the module restarting by itself (`CV13`) with the SoC's idle | rewrite the mux, power cycle | R.A30407-1 |

## 8. Protection and security
The power pin is our last control: Bluetooth off = module unpowered = no radio attack surface. The loader's banner is not parsed by the
module because it is unpowered at boot — unless GPIO2_7 stays high through a warm reset (E.030407-1, T.03.163-W). Attacker class K3 can
power the module and drive its pins: harm is drain, radio exposure or a back-powered module, not lasting damage (injection into a powered
module is not an issue) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). A module that connects by itself can send the room's analog signal (whatever the DAC plays) to a known speaker
without the owner choosing it (D5). No persistence on our side.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Is back-powering real? | T.03.158-W | module off: module VDD hundreds of mV to > 1 V with TX idle-high, ≈ 0 V with TX low | ≈ 0 V both ways → R.030407-1 is hygiene only | R.030407-1's priority, F.030407-10 |
| Battery cost of TX idle-high into the unpowered module | T.03.003-B | ≥ 0.1 mA difference | no measurable difference | R.030407-3 |
| GPIO2_7 across a reset with the module on | T.03.163-W | the GPIO reset → low → module off | stays high through a system reset request | E.030407-1, F.030407-11 |
| Start time and the need for 100 ms low | T.03.165-W | `CV13` ≈ 1.3 s after power-up with 100 ms low; slower or failing without it after TX was high | no difference | R.030407-2, F.030407-9 |
| A clean start in order (b) | T.10.168-W (R2.02.14 Tests of C9: links) | `CV13` and a connect as usual with TX muxed after power | the module fails to start → add a short wait | R.030407-2, C-29 |
| Is the module's RX the long-press reset pin? | T.A3.405-W (new: module powered and idle, GPIO2_16 held low for 10 s, watch for `CV13`) | no reset | `CV13` after the hold → RX = PB1 with the function on | R.A30407-3, F.A30407-5 |
| The module's own connection at power-on | T.A3.406-W (new: known speaker in range, player resting, driver polling during the search) | the link is seen at the first poll (`CQO` or a connect word) and the gate closed within ~3 s | the link stays unseen until the search ends | R.A30407-2 |

## 10. Cross-links
- [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../../physics/04-buses-and-signals/09-back-powering.md) — the physics of injection through ESD diodes.
- [A1.04.05 UART electrical: oversampling tolerance, idle level, and framing by silence](../../physics/04-buses-and-signals/05-uart-electrical.md) — why TX idles high.
- [A2.14.02 UART1 route A: the link to the Bluetooth module](../../chip/14-uart/02-uart1-for-bluetooth.md) — the SoC's UART block and its mux.
- [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../../chip/06-grf/07-mux-hazards.md) — the mux hazards, PMU_IDLE among them.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — GPIO2_7's ball, pull and never-list entry.
- [A3.00.08 Voltage domains, level translation and back-powering](../00-board/08-voltage-domains.md) — back-powering across the board's chips.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — what each reset leaves on the pins.
- [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](01-identity.md) — the pin list without an enable pin.
- [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](02-command-set.md) — why a new connection opens the stream.
- [A3.04.08 Bluetooth module as a closed radio computer: no update path, BrakTooth-class risk](08-closed-radio-computer.md) — the power pin as the last control.
- [A3.04.09 Bluetooth module: energy by state](09-energy.md) — what the module costs when powered.
- C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off — the kernel's power sequence for the module.
- C9.05.05 UART1 carries only protocol frames while the module is powered; no UART1 console in production — UART1 belongs to the Bluetooth link alone.
- C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module — consoles and their exceptions.
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — where the pins are made safe at every start.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:AC6956C-V1.1` | Zhuhai JieLi AC6956C data sheet V1.1 (2020-03-19), sha256 23827805…c0eb |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `NOTES:spec-platform` | AP30 project notes: platform, peripherals and power specification (private, summarised on the AP30 site) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only; private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:T20` | device record T20 "T20: the Bluetooth module, listen only", run 2026-12-31; munix docs/t20.md @8e4d7b4 (public) |
| `REC:T27` | device record T27 "T27: the talk with the Bluetooth module", run 2026-12-31; munix docs/t27.md @8e4d7b4 (public) |
| `REC:T37` | device record T37 "T37: Bluetooth two-gate model check", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
| `REC:T37B` | device record T37B "T37B: rewritten Bluetooth driver", run 2027-01-01; device record 2027-01-01 (private; result published in R2.04.01) |
