# B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once

> B3.02.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

## 1. Summary
Question: which external chips need a defined state before the kernel, who gives it, and which chip set-up is left for run time?
Answer: the SoC resets none of them. The **amplifier**, the **DAC** supply, the **mute** line and the **source select** are safe by the
pad pulls after power-on and kept safe after other resets only by software: the start-up applies their safe levels in its first stores
(B3.02.04) and keeps the DAC supply off until the first stream (which also gives the DAC's "supply off ≥ 1 ms" power cycle). The **panel**
is the one chip whose start-up time matters: the start-up clears force_jtag, pulls the panel reset low and records **t₀** on TIMER1, then
hands the rest to the kernel's display service (saving ≈ 34 ms of the reset wait); it does not run the panel's full init and draws no
picture (the boot screen is a firmware hook, D4.00.02). The **Bluetooth module** is kept off with its pads low. Both **I2C buses** are
recovered once (SDA check, up to 9 clocks, STOP). Every later chip set-up (panel wake or re-init, DAC power-up, Bluetooth power cycle, I2C
recovery) is a door operation with the chip's command sequence as data. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30210-1 | Safe by the pulls at power-on: amp off, DAC supply off, mute high, source select away from the SoC path, Bluetooth off, backlight dark | [V prelim DS-RKNANOD-V1.8 pulls; M REC:M7b] | DS-RKNANOD-V1.8 |
| F.B30210-2 | Each external chip reaches a known state only by an idempotent sequence: the panel by a reset pulse and its full init, the DAC by supply off ≥ 1 ms then up, the I2C devices by bus recovery | [V CS43198-DS1156F2 power-up; V prelim JD9853-V1.01 § 10.3.6; D] | CS43198-DS1156F2 |
| F.B30210-3 | A battery-backed RTC can hold SDA low across any SoC reset; recovery = check SDA, up to 9 SCL pulses, STOP | [S I2C bus specification § 3.1.16; D] | SPEC:I2C-UM10204 |
| F.B30210-4  | The panel controller's reset: low ≥ 10 µs; ≥ 5 ms to the first command; ≥ 120 ms before SLPOUT if the panel was awake when reset | [V prelim JD9853-V1.01 § 10.3.6, § 8.7, § 9.2.2] | JD9853-V1.01-prelim |
| F.B30210-5 | Today's panel start: reset high 10 ms, low 100 ms, high 10 ms, SWRESET + 10 ms, vendor table, SLPOUT + 120 ms, DISPON: 251 ms of fixed waits, run by a kernel task; the boot's critical path | [V MUNIX@8e4d7b4 boards/ap30/panel/panel.c:57-81, products/ap30-player/main.c:1133; E] | MUNIX@8e4d7b4 |
| F.B30210-6  | Starting the reset low at the start-up's entry and letting the display service wait only max(0, L − elapsed) saves ≈ 34 ms; a shorter pulse and the first picture during SLPOUT could save up to ≈ 0.09 s more (the lit menu no earlier than ≈ entry + 240 ms under the warm-safe rule, against (+367 ms) today, B0.00.05; unmeasured, the controller's user commands are undocumented) | [E; U] | AP30-EMU-TIMELINE-2026-12 |
| F.B30210-7  | GPIO2_15 (panel reset) is the debug clock while force_jtag = 1; it must not be driven before force_jtag is cleared | [V TRM-RKNANOD-V1.0 GRF_INTER_CON0] | TRM-RKNANOD-V1.0 |
| F.B30210-8 | DAC power-up today: mute high, supply on, amp on last after the DAC reports a clean clock; down: amp first, 5 ms, mute, supply off | [V MUNIX@8e4d7b4 services/player/player.c] | MUNIX@8e4d7b4 |
| F.B30210-9 | Today's I2C init resets the block but does not recover the bus; recovery runs only after an error | [V MUNIX@8e4d7b4 soc/rknanod/i2c/i2c.c:108, :293] | MUNIX@8e4d7b4 |
| F.B30210-10 | The stock loader muxes UART1's transmitter onto the Bluetooth module's receive line and prints a banner and one line per SD command at 115,200 Bd with the module unpowered; at image entry the line idles high into the unpowered module | [V AP30-LOADER-STUDY § stage C] | AP30-LOADER-STUDY |
| F.B30210-11 | The Bluetooth module's start (stock-derived): power low, pads GPIO low, 100 ms, UART set-up, mux, power high, wait for the module (≈ 1.3 s measured) | [M REC:T27] | AP30-RECOVERY-RECORDS |
| F.B30210-12 | The USB-audio chip is powered from VBUS; the source-select pull (high) selects its output path; still silent with the amp off | [M REC:M7b; D] | AP30-RECOVERY-RECORDS |
| F.B30210-13 | The backlight may come on only after the first complete frame is in the panel's memory (no garbage flash); the loader leaves it low | [V AP30-STOCK-FW; V MUNIX@8e4d7b4] | AP30-STOCK-FW |
| F.B30210-14 | The panel has no read line on this board: its state cannot be read back | [V board; D] | A3.07.04 |

## 3. Derivation
**Claim 1: the chip safe state is a start-up duty with a reset-time twin.** The pulls make power-on safe (F.B30210-1); software makes every
other reset safe. The start-up's first stores and every reset teardown apply the same levels through one routine (B3.02.04 R.B30204-3) [D].

**Claim 2: the panel is the one chip whose start-up time matters, and the start-up only begins it.** Its 251 ms of fixed waits are the
critical path (F.B30210-5). The start-up clears force_jtag first (F.B30210-7), drives GPIO2_15 low and records t₀ on TIMER1 and the
required low time L in the record; the kernel's display service then waits only max(0, L − elapsed) before continuing the sequence
through DOOR-8 (≈ 34 ms saved, F.B30210-6). A full init inside the start-up would put ≈ 0.25 s of waiting in series with storage (the start
stage has no scheduler), and drawing a start screen is product UI, which belongs to the firmware (the boot screen is a namix hook, D4.00.02)
[D].

**Claim 3: the warm-safe reset rule.** After a soft reset the panel may have been awake, so SLPOUT must wait ≥ 120 ms after the reset's
release (F.B30210-4); the start-up records only t₀ and L, and the display service always applies the warm-safe rule (it cannot know
whether the panel was awake). L is at least 10 µs by the controller's rule; today's 100 ms is a margin the display service may shorten after
the device check [D].

**Claim 4: I2C recovery belongs to the start-up once and to the door afterwards.** An RTC holding SDA (F.B30210-3) or a DAC mid-transaction
after a SYSRESETREQ blocks the first transaction; today recovery runs only after a failure (F.B30210-9). Running it once per bus at start-up
(≈ 0.2 ms each: 9 × ≈ 20 µs + STOP) makes the first transaction clean; the same code is DOOR-9 at run time. If SDA stays low after 9 clocks,
I2C_STUCK is recorded and the kernel runs without that bus's devices (the time service without the RTC) [D].

**Claim 5: chip command sequences can be data.** The panel table already is data (command, count, parameters, delay); the DAC's
rate-independent power-up and the Bluetooth power cycle fit the same shape. DOOR-8 runs "sequence S on bus B" and returns "wait N ms" at
each delay, so the kernel does the waiting and the door never sleeps. Rate-dependent DAC logic stays driver code unless rewritten as tables
(open decision) [D].

**Claim 6: the stock loader drives the Bluetooth receive line before our first instruction.** On every boot it prints to the unpowered
module and leaves the line idling high, back-powering it through its input (F.B30210-10). The image can only end it at its first stores (Bluetooth power low, pads low);
only an own loader could prevent it (B2.00.08, U60) [D].

### 3.1 The step
| Chip | Start-up action | Record | Run-time owner |
|---|---|---|---|
| Amplifier (enable GPIO1_4) | low (first of the silence stores) | pins CRC | audio path (level) |
| DAC (supply GPIO2_2, I2C1) | supply low, kept low until the first stream; bus recovered | pins CRC, I2C_STUCK | DOOR-13 (supply), DOOR-8 (sequence), driver (rate set-up) |
| Mute (GPIO2_1), source select (GPIO0_12) | pulls kept | — | audio path; never counted as silence on the Bluetooth path |
| Panel (reset GPIO2_15) | after force_jtag = 0: reset low, t₀, L | `panel_t0`, `panel_min_low_ms`, `panel_state` = 1 | display service via DOOR-7/8 |
| Backlight (GPIO2_4) | low | pins CRC | light service after the first frame |
| Bluetooth module (GPIO2_7, UART1 pads) | power low, pads GPIO low | pins CRC | DOOR-14 |
| RTC (I2C0) | bus recovered | I2C_STUCK | time service |
| USB-audio chip | untouched (VBUS-powered, source-select pull) | — | DOOR-10 (future DAC mode, an open decision) |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30210-1 | One safe-level routine for the start-up's entry and every reset teardown | Claim 1 | ≈ 30 B | drift between the two | WORKING |
| R.B30210-2 | The start-up begins the panel (force_jtag cleared first, reset low, t₀ and L recorded); the full init runs in the kernel's display service via the door; no picture in the start-up | Claims 2-3 | 8 B of record · ≈ 30 B code · saves ≈ 34 ms per boot | +0.25 s in series, or a debug-pin fight, or product UI in start-up | WORKING |
| R.B30210-3 | The start-up recovers I2C0 and I2C1 once before any transaction; a stuck bus is recorded | Claim 4 | ≈ 0.4 ms once · DOOR-9's code | a held bus at the first DAC/RTC access | WORKING |
| R.B30210-4 | The DAC supply stays off from the start-up until the first stream | F.B30210-2 | 0 | the DAC in an unknown state | WORKING |
| R.B30210-5 | The display service applies the warm-safe panel rule (SLPOUT ≥ 120 ms after the reset's release) whatever the record says | Claim 3 | ≤ 120 ms on the panel path only | a white or striped first picture after a soft reset | WORKING |
| R.B30210-6 | The backlight stays low until the first complete frame is in the panel's memory | F.B30210-13 | 0 | garbage flash | SETTLED (forced by F.B30210-13) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30210-1 | t₀ missing or later than now | full panel wait (soft) | T.B4.003-E |
| E.B30210-2 | SDA still low after 9 clocks | I2C_STUCK recorded; the time service runs without the RTC; the DAC bus stuck → no playback, reported | T.B3.014-E |
| E.B30210-3 | The start-up crashes after it touched the panel | the kernel's display service does the full sequence (t₀ invalid) | T.B4.003-E |
| E.B30210-4 | Entry into loader mode (D-pad Right + Power) | the start-up never runs; the screen stays dark | — |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30210-1  | Reset low at the start-up's entry, the kernel subtracts | ≈ 34 ms to the lit menu | 8 B of record · ≈ 30 B | C8.01.02 | WORKING |
| O.B30210-2 | Shorter reset pulse and the first picture during SLPOUT | up to ≈ 0.09 s more | ≈ 100 B; a device check for flashes | C8.01.02 | WORKING (needs the panel check) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30210-1 | the panel's state | ESD; no read line to check (F.B30210-14) | none | a blind re-init through DOOR-8 | — |

## 8. Protection and security
No output to UART1 from MUNIX: the Bluetooth module's parser is another chip. The loader's banner still reaches its receive line on every
boot (Claim 6).

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Device timeline, panel critical | T.12.013-B | ≈ 0.79 s reset → lit menu today; ≈ 34 ms less with O.B30210-1 | a card identification > 0.25 s | O.B30210-1/2 |
| A stuck SDA handled (emulator) | T.B3.014-E | I2C_STUCK recorded; boot continues | hang | R.B30210-3 |
| Shortened panel sequence shows a clean first picture | T.09.103-W | clean | white or striped | O.B30210-2 |
| GPIO2_1 as a second silencer on the wired path | the continuity check of C-2 | yes | no | C-2 |

## 10. Cross-links
- [A3.07.04 JD9853 panel: hardware reset and the shared JTAG pin](../../board/07-jd9853-panel/04-reset.md) — the controller's reset rules.
- [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) — the DAC's supply and start order.
- [B5.01.08 Chip sequences as data: the sequence runner (door operation 8)](../07-door-operations/08-chip-sequences-runner.md) — runs panel, DAC and Bluetooth sequences as data.
- [B5.01.09 I2C controller init, re-time and bus recovery (door operation 9)](../07-door-operations/09-i2c-init-recover.md) — the bus recovery at run time.
- C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last — the display service's panel sequence and the warm-safe rule.
- D4.00.02 The boot screen: the first picture as a firmware hook, charged to namix — the first picture is a firmware hook, not start-up work.
- [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](04-pins-and-board-lines.md) — the safe-level stores and force_jtag.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (GRF_INTER_CON0); DS-RKNANOD-V1.8 [V prelim]; JD9853-V1.01-prelim (§ 8.7, § 9.2.2, § 10.3.6); CS43198-DS1156F2;
SPEC:I2C-UM10204 ([S]); AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS (REC:M7b, REC:T27); AP30-STOCK-FW; AP30-EMU-TIMELINE-2026-12;
MUNIX@8e4d7b4.
