# A1.04.05 UART electrical: oversampling tolerance, idle level, and framing by silence

> A1.04.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does an asynchronous serial line tolerate in clock error, what does its idle level do to the chip at the other end, and
which rates can this SoC generate?
**Answer.** With 16× oversampling a receiver stays inside every bit of an 8N1 frame while the drift accumulated over 9.5 bit times stays under
0.4375 bit: **total mismatch < 4.6 %** (both ends). The RKNanoD's 24 MHz / (16 × 13) = 115,384.6 Bd is +0.16 %; from the 24 MHz source only
115,200 and lower standard rates are in tolerance (230,400 → 250,000 is +8.5 %). An idle UART TX is a **logic high, push-pull**: into an
unpowered chip it forward-biases the ESD diode and half-powers that chip ([A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md)), so the TX line to the Bluetooth chip must be low
whenever that chip is off. Framing by line idle makes frame boundaries a function of scheduling: late reading merges frames, never splits
them.
**Status:** law [D] from the standard 16550 receiver; the back-powering size [U] (T.03.158-W); constraints SETTLED or WORKING per row.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010405-1 | UART1 route A links the SoC to the AC6956C Bluetooth chip: SoC TX GPIO2_16 → module RX; module TX → GPIO2_17; no RTS/CTS wired (GPIO2_14/15 have other uses), although UART1 supports auto flow control. (home: [A2.14.02 UART1 route A: the link to the Bluetooth module](../../chip/14-uart/02-uart1-for-bluetooth.md)) | [V stock V1.7.8 code] / [V] | stock firmware (analysed); RKNanoD TRM V1.0 ch. 23 |
| F.010405-2 | Format 115200 8N1; SoC divisor from 24 MHz: 24 MHz / (16 × 13) = 115,384.6 Bd (+0.16 %). | [V stock code] / [V] formula | stock firmware; RKNanoD TRM V1.0 ch. 23 (baud divisor) |
| F.010405-3 | UART block: 16550-type, 32-byte RX and TX FIFOs, character-timeout interrupt, DMA request lines. | [V] | RKNanoD TRM V1.0 § 23.1, § 23.3 |
| F.010405-4 | The module has its own 24.000 MHz crystal; its UART clock dividers are unknown. (home: [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](../../board/04-ac6956c-bluetooth/01-identity.md)) | [M photo] / [U] dividers | board photographs |
| F.010405-5 | Bluetooth device runs counted 0 line errors. | [M REC:T20, REC:T27, REC:T36 2026-12-31, one unit] | REC:T20, REC:T27, REC:T36 |
| F.010405-6 | The character timeout fires after no RX activity for 4 character times with data in the FIFO. | [V] FIFO mode + [S] the 4-character rule (16550 convention) | RKNanoD TRM V1.0 ch. 23 |
| F.010405-7 | GPIO2_16 carries the boot loader's banner at every boot (115200) and stock's crash dumps. munix@8e4d7b4 drives GPIO2_16/17 low as GPIO outputs with the module unpowered in its early board start, and the UART's off path returns the pins to GPIO. | [S loader notes] / [V code] | loader analysis ([B2.00.01 The stock loader as a function, and the state it leaves](../../startup/02-loader/01-loader-as-a-function.md)); munix@8e4d7b4:boards/ap30/base/board.c:16-35, soc/rknanod/uart/uart.c:101-112 |
| F.010405-8 | Stock drives GPIO2_7 (module power), GPIO2_16 and GPIO2_17 low whenever the module is off, and all three low for 100 ms to restart it. | [V stock V1.7.8 code] | stock firmware (analysed) |
| F.010405-9 | The module's frames carry no terminator or checksum; stock ends a frame on ≈ 1 ms of silence. | [V stock code] | stock firmware (analysed) |
| F.010405-10 | The module parses `C` + letter + two digits; `CC00` is a real command (stock sends it on a long press of A). (home: [A3.04.02 Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](../../board/04-ac6956c-bluetooth/02-command-set.md)) | [V stock code] | stock firmware (analysed) |
| F.010405-11 | Rise times are irrelevant at 115200 (bit time 8.7 µs). (home: [A1.04.03 Signal integrity: when a wire is a transmission line, and which AP30 buses are margin-limited](03-signal-integrity.md)) | [D] | § 3.4 |
| F.010405-12 | AC6956C absolute maximum: 3.3 V IO input voltage −0.3 … VDDIO + 0.3 V; no injection-current rating is given. (home: [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../../board/04-ac6956c-bluetooth/07-power-and-back-powering.md)) | [V] / [U] injection limit | AC6956C DS V1.1 t2-1 |

## 3. Derivation

### 3.1 Receiver tolerance with 16× oversampling
*Statement.* The start edge is detected within ≤ 1/16 bit; each bit is sampled at its nominal middle; the last sample of 8N1 (the stop bit)
lies 9.5 bit times after the start edge. A sample stays inside its bit while the accumulated drift < 0.5 − 1/16 = 0.4375 bit. Hence total
clock mismatch < 0.4375 / 9.5 = **4.6 %** (both ends together) [D]. *Instance:* the SoC side is +0.16 % (115,384.6 / 115,200), leaving ≈ 4.4 %
for the module; byte errors from clock mismatch are not a plausible cause of any observed behaviour (F.010405-5). *Breaks if:* the receiver
samples once at 7/16 instead of 8/16, or uses majority voting (changes the margin slightly, not its order), or noise moves the start-edge
detection.

### 3.2 Achievable rates from 24 MHz
24e6 / (16·d) = 1.5 M, 750 k, 500 k, 375 k, 300 k, 250 k, … (d = 1, 2, 3 …). 230,400 needs d = 6.51 → d = 6 gives 250,000 (+8.5 %: out);
460,800 → d = 3 → 500,000 (+8.5 %); 921,600 → 750,000 (−18.6 %). **Only 115,200 and lower standard rates are in tolerance** unless a
PLL-derived UART clock is chosen through the CRU ([U] which sources reach UART1). A future SBC-over-UART mode (≈ 41 kB/s) would need
≥ 460 kBd, hence a PLL-derived UART clock [D].

### 3.3 Idle level and the back-powering hazard
*Statement.* An idle UART TX is a push-pull logic high. *Physics* [S]: an I/O pin of an unpowered chip is clamped to its (unpowered) VDD by an
ESD diode; a high driven into it feeds that rail: I_inj = (V_OH − V_f − V_DD,module) / R_path, V_f ≈ 0.6 V. With a 3.3 V push-pull output (tens
of ohms) the rail can rise towards ≈ 2.7 V if the unpowered chip draws little: the module is **half-powered** [D]. Consequences: (a) its
power-on reset may not fire cleanly at the next real power-up (a POR needs VDD to start near 0 V), so the module may not start ("never got
ready"); (b) latch-up risk if the injection exceeds the pin's rating (typically 5-10 mA per pin [S]; the AC6956C gives none, F.010405-12);
(c) a constant drain from the 3.3 V rail. A GPIO input with the default pull-up injects weakly (≈ 3.3 V / tens of kΩ ≈ 50-100 µA) but is still
not "low". The general law: [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md).

### 3.4 Receive timing bounds (115,384 Bd, 10 bits per byte)
Byte time **86.7 µs**; a 32-byte FIFO = 2.77 ms of line time; character timeout = 4 × 86.7 = **347 µs**. With the RX trigger at 8 bytes, 24
more fit: **overrun deadline 24 × 86.7 µs = 2.08 ms** (all higher-priority work plus masked sections on core A must stay below it). A
256-byte software ring gives **22 ms** of continuous reception; the longest module frame is ≈ 41 bytes (a scan result), bursts ≥ 100 ms apart,
so the ring is ≥ 6× the largest burst. Flood bound: ≤ 11,538 bytes/s → ≤ 1,442 trigger interrupts/s; at ≈ 100 cycles each, 0.14 M cycles/s =
**0.10 % of core A at 144 MHz** (0.40 % at 36 MHz; 0.07 % at 200 MHz): a flooding module cannot starve the system through the UART. TX: a frame
≤ 10 bytes = 0.87 ms; the TX FIFO holds 32 bytes, so a send never blocks for more than the first byte's wait (≤ 87 µs). DMA is not worth it at
these rates (its set-up ≈ the cost of the interrupts it saves) [D].

### 3.5 Framing by line idle
*Statement.* If frames are delimited by ≥ g of silence, late reading can only merge frames, never split them; a split happens only if the
sender itself pauses > g mid-frame [D]. *Facts used:* up to 7 bytes can sit in the FIFO without an interrupt until the 347 µs timeout, so
"silence" must also check "RX FIFO empty"; the module sends each frame in one burst (intra-frame gaps ≈ 0 [S]); with g = 4 ms a sender may
pause up to ≈ 3.8 ms inside a frame [E, emulator]; the parser must find several frames in one burst (it scans for every `C`).

### 3.6 Text on a command line
Hex dumps use 0-9A-F, so substrings such as `CA..`, `CC00`, `CF..` occur in them; on UART1 a crash dump can therefore issue module commands
(F.010405-10) [D].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010405-1 | A UART TX (or any push-pull output) into a chip that may be unpowered is driven **low** (GPIO output low, pull off) while that chip is off; at boot, right after POWERHOLD, GPIO2_16/17 go to GPIO low (or GPIO2_17 input without pull-up). The order and the module's power: C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off. | § 3.3 | RAM 0 · code ≈ 20 B [D] · cycles ≈ 4 APB stores at boot and per power-down · battery: saves the injection current and ≈ 160 µA of pull fight (O.010405-1) | module half-powered: fails to start, latch-up risk, drain | SETTLED (forced by F.010405-12 + the clamp-diode law of [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md)); size PENDING T.03.158-W |
| R.010405-2 | Power-up order: pins low ≥ 100 ms → UART set up with RX as input → power high → then TX as UART TX. Power-down: TX low first, then power low. The sequence: C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off. | § 3.3; F.010405-8 | RAM 0 · code ≈ 40 B [D] · cycles: a 100 ms wait per module start (sleeping, CPU free) · battery 0 | TX high a few µs before power (harmless in duration; the order should still be TX after power) | WORKING |
| R.010405-3 | A frame has no checksum and the parser acts on `C` + letter + two digits: nothing but protocol frames may go out on UART1 while the module is powered (a hex dump contains commands). Where fault records go instead and whether a console exists: C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check, C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module. | § 3.6 | RAM 0 · code 0 · cycles 0 · battery 0 | a crash dump issues module commands | SETTLED (forced by F.010405-9, F.010405-10) |
| R.010405-4 | UART rates from the 24 MHz source are limited to ≤ 115,200 standard rates; a faster link needs a PLL-derived UART clock with its error computed against the 4.6 % budget. The block: [A2.14.02 UART1 route A: the link to the Bluetooth module](../../chip/14-uart/02-uart1-for-bluetooth.md). | § 3.1-3.2 | RAM 0 · code 0 · cycles 0 · battery 0 (a PLL-derived clock would keep the PLL running: battery [U]) | framing errors | SETTLED (forced by F.010405-2, F.010405-3) |
| R.010405-5 | Frame end = silence ≥ g **and** RX FIFO empty; the parser accepts several frames per burst. The parser: C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle. | § 3.5 | RAM 0 · code ≈ 20 B · cycles 1 APB read (FIFO level) per decision · battery 0 | bytes lost in the FIFO; merged frames misparsed | SETTLED (forced by F.010405-6, F.010405-9) |
| R.010405-6 | The sum of higher-priority work and masked sections on core A must stay < 2.08 ms (the RX overrun deadline at trigger 8). The budget: C3.01.01 The priority table (one table for both cores), C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle. | § 3.4 | RAM 0 · code 0 · cycles 0 (a bound on others) · battery 0 | overrun, lost bytes | SETTLED (forced by F.010405-3) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010405-1 | Loader banner at boot into the unpowered module | unavoidable (tens of ms); survived by every unit so far: it bounds the harm of short exposure only | — |
| E.010405-2 | A console on GPIO2_16 with the module off for a whole run | development builds only; measure the current once | T.03.158-W |
| E.010405-3 | The module floods the line (hostile or broken) | the ring fills, counted as lost; ≤ 0.1 % of core A at 144 MHz | — |
| E.010405-4 | Two module frames < g apart | merged; the parser splits by `C` | — |
| E.010405-5 | The module pauses > g inside a frame | frame split: the parser must tolerate a truncated frame | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010405-1 | UART1 pins low with the pull off while the module is off (instead of input with pull-up) | battery ≈ 160 µA (2 × 80 µA pull fight) plus the injection current [D] | RAM 0 · code 0 · cycles 0 · battery: the gain | C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off | WORKING |
| O.010405-2 | No DMA for UART1 | code ≈ 200 B saved [D]; no loss at 115,200 | RAM 0 · code: the gain · cycles ≈ 1,442 interrupts/s worst case (0.1 % at 144 MHz) · battery ≈ 0 | C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010405-1 | module state | half-powered by TX/RX injection; its POR fails | the module never reports ready | power cycle with all pins low ≥ 100 ms | R.010405-1, R.010405-2 |
| C.010405-2 | module settings / pairing | hex text interpreted as commands | none | re-configure the module | R.010405-3 |
| C.010405-3 | a frame | no checksum: a flipped bit (ESD, noise) passes | parser plausibility only | ask again | treat the link as lossy (C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check) |

## 8. Protection and security

The module is a separate computer with a radio; every byte from it is untrusted ([A3.04.08 Bluetooth module as a closed radio computer: no update path, BrakTooth-class risk](../../board/04-ac6956c-bluetooth/08-closed-radio-computer.md)). Flood: bounded (§ 3.4). Malformed frames:
parser hardening (C11.03.09 Bytes from the Bluetooth module (UART1)). Physical: the UART1 pads carry the loader banner and, in development builds, a console: an information leak
to anyone with a probe (C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module). Cost at run time: none. Persistence: the module keeps pairings and settings in its own flash, so a
command injected by text (C.010405-2) persists across power cycles.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is the module half-powered by an idle-high TX? | T.03.158-W: module off, measure module VDD (or the current into GPIO2_16) with the pin idle high vs driven low | hundreds of mV to > 1 V on module VDD with idle high; ≈ 0 V when low; ≥ 0.1 mA current difference | ≈ 0 V both ways | the size behind R.010405-1 |
| Which clock sources can feed UART1 (for > 115,200)? | — (TRM read; no device test needed until a faster link is wanted) | a PLL-derived source exists | only 24 MHz | R.010405-4 |

## 10. Cross-links

- **Up:** [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](09-back-powering.md) — the back-powering law: a pin driven above an unpowered chip's rail feeds it through the ESD diode; [A1.04.08 IO pads: thresholds, pulls, no drive control, floating inputs and pull fights](08-io-pads.md) —
  pad output and pull facts; [A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../03-clocks-and-oscillators/01-crystal-oscillators.md) — crystal tolerance behind the 24 MHz divisor.
- **Down:** C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle — the UART timing and parser on the link; C9.05.04 Bluetooth module power and pin order: never feed an unpowered module, off first at every reset and power-off — the module's power order and pin states; [A2.14.02 UART1 route A: the link to the Bluetooth module](../../chip/14-uart/02-uart1-for-bluetooth.md) —
  UART1 on this chip; [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](../../board/04-ac6956c-bluetooth/01-identity.md) — the Bluetooth chip's identity and crystal; C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module — what consoles leak to a probe.
- **Sideways:** [A1.04.06 USB HS/FS signalling: presence by pull-up, termination, the switch in the path, and timing obligations](06-usb-hs-fs-signalling.md) — UART0 over the USB pins, the other serial path.

## 11. Sources

- RKNanoD TRM V1.0 ch. 23 (§ 23.1, § 23.3); AC6956C DS V1.1 t2-1; 16550-type receiver sampling (textbook, [S]).
- Device records REC:T20, REC:T27 (munix@8e4d7b4 public test notes); REC:T36 (munix test record T36, munix docs/t36.md: no lost byte in its runs).
- munix@8e4d7b4: boards/ap30/base/board.c:16-35; soc/rknanod/uart/uart.c:101-112.
