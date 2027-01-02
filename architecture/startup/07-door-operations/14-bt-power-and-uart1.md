# B5.01.14 Bluetooth module power and UART1 set-up (door operation 14)

> B5.01.14 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary

Question: which code powers the Bluetooth module and sets up the UART that talks to it, in an order that never feeds the unpowered module
through its pins, and what stays with the kernel's Bluetooth link? Answer: door operation 14, `bt_power(on)`, does the power and pad
order: on = make sure the supply line is low and the UART pads are GPIO low, wait 100 ms (returned as STEP), set up UART1 on the 24 MHz
crystal (divisor for the baud rate, FIFO, route A), switch the module's supply on, then mux the pads to UART1; off = pads to GPIO low first,
then supply low, UART1 clocks off. The module then needs about 1.3 s before it answers; that wait, the receive interrupt, the command
protocol and every decision about streams, levels and gates belong to the kernel's Bluetooth link. Two device facts bound what this
operation can claim: the module's audio enters behind the amplifier line, and **holding the amplifier enable (GPIO1_4) low is no mute for
the Bluetooth path** (the tone still comes through at about −52 to −60 dB with both module gates open) `[M REC:T37B 2027-01-01]`; so op 14
never touches the amplifier line and silence for Bluetooth is the link's job. The stock loader's text into the module's receive line at
every boot can be stopped only by an own loader. Resident. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50114-1 | Module power GPIO2_7 (pull down = off); UART1A on GPIO2_16 (TX, the module's RX) / GPIO2_17 (RX); route select GRF_IOMUX_CON bit 9 | [V] [M] | DS-RKNANOD-V1.8 pin table; MUNIX@8e4d7b4 (board description) |
| F.B50114-2 | An unpowered module is back-powered through its RX input by a line idling high (UART TX idles high) | [D] | § 3 Claim 1 |
| F.B50114-3 | Start (stock-derived): power low, pads GPIO low, 100 ms, UART set-up, pads to UART, power high, module ready after ≈ 1.3 s; the module answers any command with `CKKK` after 108-110 ms | [V] [M] | AP30-STOCK-FW; REC:T27; REC:T36 |
| F.B50114-4 | UART1 clock: CLKSEL9 selects the 24 MHz crystal ÷1; 115,200 Bd = +0.16 %, 1.5 MBd exact; unaffected by every system-PLL point | [V] [D] | TRM-RKNANOD-V1.0 ch3.7 CLKSEL9, ch23 |
| F.B50114-5 | The module's audio input is analog, taken behind the amplifier line: Bluetooth needs GPIO1_4 = 1 and keeps sounding with GPIO2_1 = 1 (wired output silent) | [M] | REC:T36 |
| F.B50114-6 | GPIO1_4 low is no mute for the Bluetooth path: with both module gates open the tone still comes through at about −52 to −60 dB; with GPIO1_4 low **and** the DAC turned down nothing of the tone was heard | [M] | REC:T37B |
| F.B50114-7 | Two gates (a model that fits every measurement, not a proof): sound only while the module's stream is open (toggled by each speaker-key press and by each `CC00`, opened by a new connection) and its `CY0` gate is open (14 open, 00 closed; `CY0` cannot restart a stopped stream); `CCOK`/`CPOK` alternate per key press, not as state; a driver counting every `CCOK`/`CPOK` and `CC00` as a toggle gave the right sound for 26 of 26 presses | [M] | REC:T37; REC:T37B; REC:T37C |
| F.B50114-8 | The module connected to a known speaker by itself at power-on in 2 of 2 starts of one run, not in the next run | [M] | REC:T37; REC:T37B |
| F.B50114-9 | The stock loader muxes UART1A TX onto GPIO2_16 (the module's RX) and prints its banner and one line per SD command at 115,200 Bd while the module is unpowered, at every boot, before any image code runs; at image entry the line idles high into the unpowered module | [V] | AP30-LOADER-STUDY |
| F.B50114-10 | Today `board_radio_off` (`boards/ap30/base/board.c`) drives the supply low, muxes GPIO2_16/17 to GPIO and drives both low; `rk_uart1_on` (`soc/rknanod/uart/uart.c`) selects the crystal, gates on, programs the divisor and FIFO, selects route A, muxes the pads, enables its interrupt; `rk_uart1_off` unmuxes, disables and gates | [V] | MUNIX@8e4d7b4 |
| F.B50114-11 | AC6956C: Bluetooth 5.1 BR/EDR + LE, three UARTs; the module's UART command set is the module vendor's own | [V] [S] | AC6956C-V1.1 |

## 3. Derivation
**Claim 1: the order is forced by back-powering.** From F.B50114-2 a pad driven high into the unpowered module feeds it. So at power-on the
pads stay GPIO low until the supply is on, and only then become UART (TX idles high); at power-off the pads go GPIO low before the supply
drops. Stock muxes before raising the supply (F.B50114-3), a short window of TX-high into an unpowered module; op 14 reverses those two
steps, which costs nothing (they are µs apart) [D].

**Claim 2: power and UART set-up are set-up; the link is not.** The supply and the UART configuration change at Bluetooth on/off and at a
power cycle after a stuck module (the link's policy: three starts without effect). The command protocol, the receive ring, the answer
matching and the gate model (F.B50114-7) run all the time the link is up and decide what the listener hears; they are the kernel's [D].

**Claim 3: silence for Bluetooth cannot come from the amplifier line.** From F.B50114-5/6 the module's input sits behind the amplifier line,
needs it high to play, and still leaks at −52 to −60 dB with it low. So neither op 14 nor the panic path's "amplifier low" silences a
Bluetooth listener; only the module's gates (`CY0 00`, the stream) and a DAC level turned down do. That is the link's and the level
policy's work, stated here so no one reads op 14's power order as a silence guarantee [D from M].

**Claim 4: waits leave the door.** 100 ms before power-up and ≈ 1.3 s until the module answers exceed the door's 100 µs limit: the first is
returned as STEP, the second is the link's own wait for the first `CKKK` [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50114-1 | `bt_power(on)`: supply low, pads GPIO low (op 10) → STEP 100 ms → UART1 set-up (crystal ÷1, gates, divisor, LCR, FIFO, route A) → supply high → pads to UART1 (op 10) → OK; the link waits for the module | Claims 1, 4 | 0 · ≈ 0.15 KB [E; ] · µs of CPU, 100 ms wall · the module's current while on | the module fed through its RX pin | WORKING |
| R.B50114-2 | `bt_power(off)`: pads to GPIO low first (op 10) → supply low → UART1 clocks off; the link disables its interrupt line before the call | Claim 1 | 0 · ≈ 40 B · ≈ 1 µs · 0 | back-powering as the supply falls | WORKING |
| R.B50114-3 | Op 14 never writes the amplifier enable, the mute line or the DAC; silence for Bluetooth is the link's (module gates) and the level policy's (DAC level) | Claim 3; F.B50114-6 | 0 · 0 · 0 · 0 | a false silence guarantee on the Bluetooth path | SETTLED (forced by F.B50114-6) |
| R.B50114-4 | The receive interrupt, the command protocol, answer matching and the gate model are the kernel link's operations; UART1 is exclusively the link's | Claim 2 | 0 · 0 · 0 · 0 | protocol in set-up code | WORKING |
| R.B50114-5 | A power cycle (off, wait, on) is an op-8 table calling op 14; the link decides when (after three starts without effect) | Claim 2 | table ≈ 20 B · 0 · 0 · 0 | — | an open decision |
| R.B50114-6 | MUNIX writes nothing to UART1 but the link's module commands (no console text) | F.B50114-9; the module's parser is another chip | 0 · 0 · 0 · 0 | text into the module's parser | SETTLED (forced by F.B50114-9's hazard) |
| R.B50114-7 | Resident, no per-operation CRC | the door's CRC rule | ≈ 0.2 KB · 0 · 0 · 0 | — | WORKING |
| R.B50114-8 | UART1 set-up is proven by reading the divisor and LCR back (non-zero) and, at the link level, by the module's first answer; the supply line by its GPIO data bit | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2-3 APB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50114-1 | Module does not answer after power-up | the link's policy: retry, power cycle after three starts without effect, then off | C9.05.04 |
| E.B50114-2 | Entering USB DAC mode with Bluetooth on | a project choice (open decision: Bluetooth off on DAC-mode entry, yes or no); op 14 only performs | D6.00.06 |
| E.B50114-3 | Boot after the loader's UART text | the start stage keeps the module off with pads low; the module may have been back-powered during the loader (≈ 0.4 s) | the own-loader decision |
| E.B50114-4 | Module auto-connects at power-on and opens its stream | the link keeps `CY0 00` until the listener wants sound; the DAC level is the level policy's | C9.05.03 |
| E.B50114-5 | Power-off requested while the link is mid-command | the link aborts its command and disables its interrupt line first | T.B5.170-E |
| E.B50114-6 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.170-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50114-1 | 1.5 MBd from the crystal (exact) if the link ever needs speed | 13× the command rate | 0 · 0 · 0 · 0 | C9.05.01 | WORKING (not needed today) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50114-1 | module state | back-powered through RX, or loader text parsed as commands | the module answers wrongly or not at all | power cycle (op 8 table) | R.B50114-1, -2; an own loader |

## 8. Protection and security
The module is a separate radio computer with its own closed firmware; MUNIX sends it only its own commands and parses its answers at a
boundary the link owns. Op 14 adds no data path. The loader's text reaches the module's parser at every boot; only an own loader removes
it. No persistence in the SoC; the module keeps its own pairing memory.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Power-on/off order in the emulator's GPIO trace: no pad high while the supply is low | T.B5.170-E | no such sample | a sample | R.B50114-1, -2 |
| On the device (trial image): op 14 on, then the first `CKKK`; ten on/off cycles | T.B5.171-W | `CKKK` each time within ≈ 1.3 s + 110 ms | no answer, or a stuck module | R.B50114-1 |
| Presses under ~1 s apart and a connection the module makes by itself (not tried in REC:T37C) | C9.05.02's test | the toggle count holds | a wrong state | the link's gate model (not op 14) |

## 10. Cross-links
- [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../../board/04-ac6956c-bluetooth/07-power-and-back-powering.md) — the module's power facts.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../../board/04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) — the analog input behind the amplifier line.
- [A2.14.02 UART1 route A: the link to the Bluetooth module](../../chip/14-uart/02-uart1-for-bluetooth.md) — the UART block.
- C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off — the kernel's link calls this operation and waits for the module.
- C9.05.05 UART1 carries only protocol frames while the module is powered; no UART1 console in production — the link owns UART1.
- C9.05.07 The analog path into the Bluetooth module: fixed level mechanism, the mute lines, the order at entry and exit — silence and level on the Bluetooth path.
- D1.00.03 Bluetooth level policy: the level the module hears, when it may rise, where the listener's volume acts — the firmware's level choices (a reference workload, not a reason for this rule).
- [B5.01.10 Pin function changes with an owner check (door operation 10)](10-pin-function.md) — the pad mux.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · DS-RKNANOD-V1.8 · AC6956C-V1.1 · MUNIX@8e4d7b4 · AP30-STOCK-FW · AP30-LOADER-STUDY · REC:T27 · REC:T36 · REC:T37 · · REC:T22 · REC:T35
REC:T37B · REC:T37C
