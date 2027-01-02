# A2.14.02 UART1 route A: the link to the Bluetooth module

> A2.14.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
How UART1 carries the link to the JieLi AC6956C Bluetooth module (a separate computer with a radio, A3.04.01), and what the SoC side
forces. UART1 route A (TX GPIO2_16 ball D2, RX GPIO2_17 ball D3), 115200 8N1 from the 24 MHz crystal (+0.16 %), no flow control (the
RTS/CTS pads have other uses), RX trigger 8 plus the character timeout, module power on GPIO2_7. The same TX pin carries the loader's
console on every boot and the stock firmware's crash dumps, so console text can reach a powered module as commands (A2.14.03). The
hardware forces: one writer of UART1; pads low whenever the module is unpowered (a high TX back-powers it); the module powered off
before any reset that runs the loader; configuration only with the line quiet; a short wait for the loader's tail before the first
reset of the block. The protocol itself (lag, parser boundary, state reconciliation, the two stream gates) lives in C9.05. Status:
facts SETTLED where measured; back-powering magnitude and GPIO2_7's reset states [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021402-1 | The link uses UART1 route A: SoC TX GPIO2_16 = GPIO2_C0 (ball D2) → module RX; module TX → GPIO2_17 = GPIO2_C1 (ball D3); 115200 8N1; module power/enable GPIO2_7, 1 = on | [V stock V1.7.8] + [M REC:T27, REC:T20] | STOCK-V1.7.8; REC:T27; MUNIX@8e4d7b4 boards/ap30/board.toml |
| F.021402-2 | No RTS/CTS is wired: UART1A's RTS/CTS pads are JTAG0 TMS/TCK = GPIO2_14/15 (GPIO2_15 = the LCD reset) | [V RK-DS-1.8 pin table] + [V munix@8e4d7b4 board.toml roles] | RK-DS-1.8; MUNIX@8e4d7b4 boards/ap30/board.toml |
| F.021402-3 | The module has its own 24.000 MHz crystal and its own UART divider | [S → A3.04.01] + [U divider] | A3.04.01 |
| F.021402-4 | Stock's UART init takes a route code; it sets the GRF route bit and pad muxes, pulses the CRU soft reset for 1 ms, ungates both clocks, selects the 24 MHz baud clock, sets the format and enables the interrupt | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021402-5 | Stock's format routine resets the UART and both FIFOs, masks the interrupts, sets the format (8N1 for the link), an RX trigger of 1 byte and the divisor 1,500,000 / baud (13 for 115200), then resets the FIFOs again | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021402-6 | Stock's Bluetooth-link init (in its Bluetooth music overlay) opens UART1A at 115200, 8 data bits, parity "2" → disabled, stop "0" → one stop bit: 8N1, LCR = 0x03, data interrupt enabled | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021402-7 | Stock's UART interrupt reads IIR; for UART1 "data available" it drains until 1 ms of quiet (spinning, kicking the watchdog) into a 128-byte buffer and posts a message; for other UARTs it clears IER bit 0 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021402-8 | Stock carries UART DMA write/read helpers with no caller | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021402-9 | Today's UART1 driver (route A only): divisor = round(24 MHz/(16·baud)); CLKSEL9 UART1 = 24 MHz ÷ 1; ungate; set-up = CRU reset pulse 2 µs, IER = 0, LCR = 0x83, DLL/DLH, LCR = 0x03, FCR = 0x47 (RX trigger 8, FIFOs reset, enable); GRF route A (`GRF_IOMUX_CON` bit 9 = 0), GPIO2_C0/C1 function 1; NVIC line 25 priority 0xC0; IER = 1 | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/uart/uart.c |
| F.021402-10 | Today's handler reads USR (busy-detect clear), loops while LSR has data or errors (counting errors, filling a 256-byte ring, counting losses), time-stamps and signals the task. A frame = the bytes after the line has been quiet `gap_us` and the RX FIFO is empty. A send polls TX-not-full with a 2 ms per-byte timeout. Off = NVIC off, pads to GPIO function 0, IER = 0, both clocks gated. Again = snapshot IER/IIR/LSR/USR, reset and set up again with the pads untouched | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/uart/uart.c |
| F.021402-11 | MUNIX's CRU ids for UART1: `CLK_UART1` 0x1D, `CLK_PCLK_UART1` 0x89, `RST_UART1` 0x08 (checked against the TRM bits) | [V munix@8e4d7b4] + [V RK-TRM-1.0 ch3] | MUNIX@8e4d7b4 soc/rknanod/include/rknanod/cru.h |
| F.021402-12 | Stock's boot table (written once by its start-up) leaves UART0 and UART1 clocked and gates UART2-5 (CLKGATE1 = 0xFFFFCF9F, CLKGATE8 = 0xFFFFFCFE); at image entry the gates are as the reset left them: all on and every soft reset released except core B's after a power-on (the TRM's reset values), as the previous image left them after SYSRESETREQ (B0.00.02); CLKGATE1/6 were read 0 at entry (A2.18.06 F.021806-11). The stock loader writes UART1's baud clock to 24 MHz ÷ 1 for its console; the stock firmware writes the same value in its init; today's driver writes it itself. A start that bypasses the loader and never writes CLKSEL9 runs UART1 from the reset source PLL ÷ 8, i.e. at 1/8 of the rate a crystal-derived divisor expects when the PLL is in its 24 MHz slow mode | [V stock V1.7.8] + [S loader notes] + [M REC:M6a] + [V munix@8e4d7b4] + [D] | STOCK-V1.7.8 (boot-time gate table); REC:M6a; B0.00.02; MUNIX@8e4d7b4 uart.c |
| F.021402-13 | The loader leaves up to ~33 characters queued on UART1 at image entry (1.3-2.9 ms of traffic), so UART1 may still be sending at image entry | [S loader notes] | B0.00.02 |
| F.021402-14 | Today's early board init (right after POWERHOLD, the amplifier and DAC power) drives GPIO2_7 to "off", muxes GPIO2_16/17 as GPIO and drives both low ("a line left high would feed it through its input; a restart keeps the pins, and the boot loader writes its text to that same line"); the planned power-off path and the USB-disk loader reboot call the same radio-off first; the fault path (amplifier off, note, reset; since e578cf4 also the masters stopped) and the bare reboot helper do not, at munix@8e4d7b4 and in main alike: after a fault the module stays powered through the loader, which writes its text to the module's line, and the next start's early board init switches it off (that part: **MUNIX, fixed in main (at 8e4d7b4)**; the fault path itself: **MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 boards/ap30/base/board.c, soc/rknanod/system/system.c, services/usbdisk/usbdisk.c, soc/rknanod/include/rknanod/pmu.h |
| F.021402-15 | Stock drives GPIO2_7, GPIO2_16, GPIO2_17 low whenever the module is off, and all three low for 100 ms to restart it | [M stock behaviour] | STOCK-V1.7.8 |
| F.021402-16 | Module ready (`CV13`) 1.3 s after power-up; `CKKK` ≈ 108-110 ms after each command; no lost bytes or line errors over > 3 min; listen-only runs at 115200 / 9600 / 57600 / 750000; 0 line errors counted in every run | [M REC:T27, REC:T20] | REC:T27, REC:T20 |
| F.021402-17 | The module's frames carry no terminator or checksum; stock ends a frame on ≈ 1 ms of silence, today's driver on its gap setting (4 ms); the longest module frame (scan result `C S nn addr[6] name[≤31]`) ≈ 41 bytes | [M stock] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 uart.c |
| F.021402-18 | The module takes its audio from the analog path behind the amplifier line and encodes SBC itself: it needs GPIO1_4 = 1 to sound normally and keeps sounding with GPIO2_1 = 1 (wired output silent) [S hardware notes, not recorded]; with GPIO1_4 low the tone still passes at about −52 to −60 dB, so GPIO1_4 low is **no mute** for this path | [S hardware notes] + [M REC:T37B 2027-01-01] | REC:T37B; C-2 |
| F.021402-19 | After a watchdog reset GPIO2_7 reverts to an input with pull-down (ball C3 "down") → module off | [V RK-DS-1.8 pin table] + [D] | RK-DS-1.8 |
| F.021402-20 | GPIO2_7's state through other reset types (SYSRESETREQ keeps the GPIO and GRF state [D, A2.06.01 F.020601-12; M REC:T34 for the GRF]) decides whether the module stays powered across a reset | [U] | test T.02.010-W |
| F.A21402-1 | The public tree at 8e4d7b4 carries the UART1 driver and the Bluetooth protocol service, but no product code that powers the module up; the module therefore stays off from early init onward | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/bt/bt.c, soc/rknanod/uart/uart.c |

## 3. Derivation
**D1. Margins.** The SoC's +0.16 % (A2.14.01 D1) leaves ≈ 4.4 % of the 4.6 % 8N1 budget to the module's divider [D]; byte errors from
clock mismatch are not a plausible cause of any observed behaviour (0 line errors measured) [D from F.021402-16].

**D2. Overrun and ring deadlines.** The handler must start within 2.08 ms of the trigger (A2.14.01 D4): the sum of higher-priority
interrupt work and masked sections on core A must stay below it; the lowest band (0xC0) is justified only under that bound [D]. The
task drains the 256-byte ring within 256 × 86.7 µs = **22 ms** of continuous reception; the ring is ≥ 6× the largest burst [D]. Flood
bound (hostile or broken module): ≤ 11,538 B/s → ≤ 1,442 trigger interrupts/s; at ≈ 100 cycles each = 0.14 M cycles/s = **0.07 % of
core A at 200 MHz, 0.1 % at 144 MHz** [D]: the UART cannot starve the system.

**D3. Late-byte window.** Up to 7 bytes can sit in the FIFO without an interrupt until the 347 µs character timeout; "quiet" must also
check the RX FIFO empty (today's driver does: found in the emulator with a slow sender) [V munix@8e4d7b4 comment; E]. A 4 ms gap
tolerates a sender pausing up to 3.8 ms [E]; late reading merges frames, never splits them [D].

**D4. Back-powering.** An unpowered chip's I/O pin is clamped to its VDD by an ESD diode; a high level driven into it feeds the
module's rail: I_inj = (V_OH − V_f − V_DD,module)/R_path, V_f ≈ 0.6 V; a push-pull 3.3 V output can lift the rail toward ≈ 2.7 V [D].
Consequences: an unclean power-on reset next time (module "never got ready"), latch-up risk above the pin's injection rating (typical
5-10 mA [S]; the AC6956C's value [U]), standing drain. UART TX idles **high**, so "module off, UART on" is exactly the hazard; an input
with the default pull-up injects weakly (≈ 50-100 µA) [D]. The loader's banner injects for tens of ms on every boot and every unit
survives: that bounds short exposure, not continuous exposure [M + D]. Module side: A3.04.07.

**D5. Power-up order** (C-29, working position b): pins low for 100 ms (module VDD below its POR threshold; discharge path [U]) → UART
set up, RX muxed as an input (no injection) → GPIO2_7 high → then TX muxed (idle high into a powered chip). Power-down: TX low first,
then GPIO2_7 low, then RX low [D].

**D6. Loader tail.** Resetting UART1 while the loader's ~33 characters are still draining at image entry truncates one character at a possibly powered module (a
framing error) [D from F.021402-13]; waiting for USR.BUSY = 0 and LSR.TEMT = 1 with a 5 ms limit costs ≤ 5 ms once at boot [D]. With
the module kept off from early init (F.021402-14) the truncated character reaches nobody.

**D7. Crash text as commands.** The module parses `C` + letter + two digits; hex dumps use 0-9A-F, so substrings `CA..`, `CB..`, `CC00`,
`CD..`, `CE..`, `CF..` occur (some of them are valid module commands: `CC00` toggles the stream, answered with `CKKK` only) [M + D]. Hence no console on
UART1 while GPIO2_7 = 1, and the loader's banner after a reset that left the module powered is a command source [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021402-1 | Text on UART1 TX reaches a powered module as commands; console output on UART1 is only harmless while the module is unpowered, and UART1 needs one writer | D7 | 0 | garbage commands to the module | SETTLED (forced by D7 and F.021402-1) | C9.05.01 UART timing (the Bluetooth service owns UART1); C11.01.02 consoles |
| R.021402-2 | A high pad into the unpowered module back-powers it; with the module off, GPIO2_7, GPIO2_16 and GPIO2_17 must be GPIO outputs driven low (GPIO2_17 may be an input without pull-up), from right after POWERHOLD at boot | D4, F.021402-14/-15 | 0 B · ~24 B · 6 stores at early init · 0 | a back-powered module, an unclean POR | SETTLED (forced by D4) | B3.02.04 pins and board lines; B3.02.10 board chips |
| R.021402-3 | Every reset passes the loader, whose ~1.5 s console runs on GPIO2_16; a planned reboot must power the module off and drive its pads low first, then let the rail drain (stock: 100 ms; drain time [U]) | F.021402-14, D7 | 0 B · ~12 B · ≥ 100 ms per planned reboot · 0 | the module hears the loader's console as commands | WORKING | B5.01.15 planned-reboot teardown; C10 fault path |
| R.021402-4 | Power-up order pins low 100 ms → UART set up with RX muxed → GPIO2_7 high → TX muxed; power-down TX low → GPIO2_7 low → RX low | D5 | 0 · ~16 B · 100 ms per start · 0 | a few µs of injection per start | WORKING (C-29) | B5.01.14 door op 14 (UART1 and module power sequence); C9.05 Bluetooth link |
| R.021402-5 | The loader leaves UART1 transmitting at image entry; resetting the block before USR.BUSY = 0 and LSR.TEMT = 1 truncates a character | D6 | 0 · ~16 B · ≤ 5 ms once at boot · 0 | one truncated character | WORKING | B3.02.04 pins and board lines (first take-over of UART1) |
| R.021402-6 | Configuration of a live link can be dropped (busy detect, A2.14.01 R.021401-2): configure with the module off or silent, verify by read-back | A2.14.01 R.021401-2 | ~4 B · ~40 B · ≤ 3 retries | lost configuration on a live link (the re-set-up path) | WORKING | C1.01.13 uart1 contract |
| R.021402-7 | Core B can reach UART1 too (no MPU); two writers on THR interleave bytes, and core-B crash text is a command source | A2.14.03 F.021403-5 | 0 | crash dumps as commands; a second writer on THR | SETTLED (forced by the absent MPU and D7) | C3.06 dispatcher (faults reported through shared memory) |
| R.021402-8 | The handler's worst-case start latency must stay below 2.08 ms at 115200 (FIFO 32, trigger 8) | D2 | 0 (an RTA input) | overruns | SETTLED (forced by F.021401-8, D4 of A2.14.01) | C9.05.01 UART timing |
| R.021402-9 | Every byte parsed comes from the module (or whatever drives GPIO2_17); no length, name or address in it is trustworthy | § 8; F.021402-17 | bounds checks per frame | memory safety of the service | SETTLED (forced by F.021402-17: no checksum, no terminator) | C9.05.06 parser boundary |
| R.021402-10 | Power edges of the module produce break and framing-error bursts, and a floating RX produces bytes while it is off | E.021402-4/-9 | ~4 B · ~20 B · 0 | garbage parsed as frames | WORKING | C9.05.03 state source of truth |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021402-1 | the module sends while UART1 is configured | writes dropped: configure with the module off; read back | T.A2.517-W |
| E.021402-2 | RX overrun | count; the protocol's status poll recovers the state | — |
| E.021402-3 | a frame split by a pause inside the sender / two frames in one burst | gap ≥ 4 ms; the parser finds every `C` frame in a burst | — |
| E.021402-4 | break or framing-error burst at module power-up/down | ignore ~10 ms after power edges | — |
| E.021402-5 | module unpowered, pads as UART | back-powering: pads GPIO low | T.03.158-W |
| E.021402-6 | software reboot with the module on | the loader's console reaches it: power off first | — |
| E.021402-7 | fault handler prints while the module is on | record to PMU-SRAM instead; print only with GPIO2_7 low | — |
| E.021402-8 | TX FIFO stuck | 2 ms per byte, then set up again | — |
| E.021402-9 | bytes while the module is off (floating RX) | ignored outside STARTING..CONNECTED | — |
| E.021402-10 | SYSRESETREQ | UART1 state and pad mux kept [U/M GRF]: full re-init, module power-cycled | T.02.010-W |
| E.021402-11 | Watchdog reset | UART reset with the IP logic; GPIO2_7 pulled down → module off (F.021402-19) | — |
| E.021402-12 | the module restarts by itself (`CV13` while connected) / never ready within 6 s | link-level handling (C9.05.03); pins low, one retry | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021402-1 | Gate UART1 entirely while Bluetooth is off | the 24 MHz baud clock tree | 0 · ~8 B · re-init per start · −µA [U] | high | — | adopted, built @ munix@8e4d7b4 (C1.01.13) |
| O.021402-2 | TX without interrupts (frames ≤ 10 bytes fit the FIFO) | no THRE interrupts | 0 · 0 · 0 · 0 | high | — | adopted, built @ munix@8e4d7b4 |
| O.021402-3 | Faster link (500 k / 750 k / 1.5 M exact from 24 MHz) if a module firmware allows it (sink mode ≈ 41 kB/s SBC needs ≥ 460 kBd); RX DMA then | carries audio over the UART | 256+ B ring · ~150 B · a DMAC1 channel · 0 | low (no rate command known) | A3.04.02 command set | deferred: C9.05 Bluetooth link |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021402-1 | the paired-device list / last address in settings | a forged or garbled `CLOK`/`CQO` frame stores a wrong address or a malformed or hostile name (UTF-8, ≤ 31 bytes in stock) | name length/charset checks; address sanity | unpair; settings validation on load | R.021402-9 |
| C.021402-2 | module state (pairing, link) | garbage commands (wrong baud, loader text, crash dumps) | status-poll disagreement | power-cycle the module | R.021402-1/-3 |
| C.021402-3 | wired output level | stock raises the DAC level when its link flag is set: a forged "connected" frame raises the wired level by 5-15 volume steps (**original Hidizs firmware**) | — | — | the volume path must not trust a link flag for level (C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit) |
| C.021402-4 | the module (latch-up / unclean POR) | continuous back-powering | "never ready" | power-cycle with pins low | R.021402-2 |

## 8. Protection and security
- UART1 is the device's only link to another processor with a radio. Writing UART1 lets code make the module scan, pair, connect or
  disconnect (denial of service, or pairing to a nearby attacker's device) and forge the module's answers through FIFO test mode
  (spoofed link state, remote keys) [D]; an unprivileged write to UART1 arrives [M REC:T34] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Containment: UART1 (0x400B0000-0x400B00FC) and
  its alias (0x43600000 + …, [D: 0x42000000 + 0xB0000·32]) kernel-only in the checker and the VM (C5.03.01). Cost: none.
- Inbound bytes are an attack surface: the module (or anything driving GPIO2_17) controls every byte parsed (R.021402-9; the module's answers have no fuzz test yet (**MUNIX, not fixed**)). The module is
  a narrow channel — bytes on one pin (≤ 11.5 kB/s), no bus access, no DMA, no shared memory — so a faulty or compromised module can only send
  bytes, flood (bounded, D2), lie (send wrong data) or stay silent (A3.04.08, C9.05.06).
- Physical access: the `TX` test pad (most likely UART1A TX) and GPIO2_17 give a probe the boot console (read) and module-answer
  injection (write on RX) (C11.01.02). No secrets travel on this link; the defence is the parser.
- Information leak: crash dumps (PC, LR, SPs) on UART1 reach a powered module and the TX pad; dumps belong in PMU-SRAM (A2.14.03).
- Bluetooth off = module unpowered = no radio activity, no radio attack surface (off from early init today). Weakest path: kernel bugs and core-B code
  reach UART1. Persistence: module-side state (pairings) persists in the module; a planted (or stored) pairing outlives the image (A3.04) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021402-1 | T.A2.521-D (device, read-only): read UART1 TFL/USR/LSR at entry, then poll GPIO2 EXT_PORT bit 16 for 5 ms | BUSY = 1, TFL 15-31, edges until 1.3-2.9 ms decoding to "…system..." | idle at entry: drop R.021402-5 | R.021402-5 |
| Q.021402-2 | T.03.158-W (bench): module off, GPIO2_16 as UART idle high vs driven low; measure module VDD or the current into GPIO2_16 | hundreds of mV to > 1 V on module VDD with idle high, ≈ 0 with low (or < 0.1 mA difference if no clamp) | ≈ 0 V both ways: a strong discharge path or no clamp | D4, R.021402-2 strength |
| Q.021402-3 | T.A2.519-W (device): module on and idle, LCR.break for 500 ms, clear, send `CQ00` | a normal `CQI`/`CQO` answer | no answer / module resets / a boot-mode signature: never send breaks | break handling [U] |
| Q.021402-4 | T.A2.517-W (see A2.14.01 Q.021401-2) | — | — | R.021402-6 |
| Q.021402-5 | T.02.010-W (reset-survival run): GPIO2_7 state per reset type | low / pulled down on every reset | high across SYSRESETREQ: R.021402-3 is the only protection | F.021402-20 |

## 10. Cross-links
- Up: [A2.14.01 UART blocks (DW_apb_uart, six instances)](01-block.md) — format, FIFOs, busy detect; [A3.04.01 Bluetooth module: JieLi AC6956C, how it was identified](../../board/04-ac6956c-bluetooth/01-identity.md) — the module; [A3.04.07 Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](../../board/04-ac6956c-bluetooth/07-power-and-back-powering.md) — the module side of D4; [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](../06-grf/02-pin-mux-and-pulls.md) — route A and the pad functions; [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md) — GPIO2_7.
- Down: C9.05.01 UART1 to the Bluetooth module: tolerance, deadlines, flood bound and frames by idle — handler latency and ownership; C9.05.02 The module's lag never decreases (under one-frame-per-wake), and a protocol that is correct whatever the lag — with one toggle it cannot check — the module's answers; C9.05.03 The player's state is the source of truth; the stream is counted, module key words are presses with hold-off windows — key words as requests (they alternate per press); C9.05.06 The Bluetooth parser is the trust boundary: what a compromised module can reach, and the parser's invariants — every byte is untrusted and validated; C1.01.25 Bluetooth module (AC6956C): its power, its two serial lines and the model of its two gates — the contract (two gates, GPIO1_4 is no mute); [B5.01.14 Bluetooth module power and UART1 set-up (door operation 14)](../../startup/07-door-operations/14-bt-power-and-uart1.md) — UART1 and module power sequence; [B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table](../../startup/04-first-set-up/04-pins-and-board-lines.md) — pads low at start.
- Sideways: [A2.14.03 Unused UARTs and the serial consoles](03-unused-uarts-and-consoles.md) — the loader console on the same pin; C11.01.02 Serial consoles: UART1 is the Bluetooth module's receive line; the UART0 bypass; no diagnostics into a powered module — probe access; C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit — why a link flag must not set a level.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch23, ch3 (CLKSEL9, CRU ids); RK-DS-1.8 pin table (balls C3, D2, D3).
- MUNIX@8e4d7b4: soc/rknanod/uart/uart.c, boards/ap30/base/board.c, boards/ap30/board.toml, soc/rknanod/system/system.c, soc/rknanod/include/rknanod/pmu.h, services/usbdisk/usbdisk.c, services/bt/bt.c.
- STOCK-V1.7.8 (UART init, format, Bluetooth-link init, interrupt handler).
- REC:T20, REC:T27, REC:T34, REC:T37B.
