# B3.02.04 First set-up of pins and board lines: POWERHOLD, silence, force_jtag, Bluetooth off, the pin table

> B3.02.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: who puts every pin into its function and safe level before the kernel, in which order, and which pin changes recur while
running?
Answer: at power-on the pads come up as GPIO inputs whose pulls are, by the board's design, the safe state; the ROM muxes only the microSD
pins when it tries that backend; the stock loader drives POWERHOLD high and muxes UART1's transmitter onto the Bluetooth module's receive
line, which it feeds text while the module is unpowered and leaves idling high; force_jtag is still 1 at image entry. Today the kernel's
board start clears force_jtag and does the real pin set-up 31 ms after the first stage began. **Proposed:** the start-up applies the whole
pin table in its first
instructions, in a fixed order set by safety: POWERHOLD, silence (amp off first, then mute and DAC supply), Bluetooth power off then its
pads low, backlight off, force_jtag cleared before the panel reset pin is driven, bus functions, inputs. Every reset MUNIX causes applies
the same safe levels *before* the reset. Function changes at run time go through DOOR-10 with an owner check; level toggles stay with
each pin's owner. Status: WORKING; today partly in the kernel.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30204-1 | Safe levels from the pad pulls: GPIO2_6 POWERHOLD down; GPIO2_5 PLAYON down; GPIO2_4 backlight down; GPIO2_1 mute up (muted); GPIO2_2 DAC supply down; GPIO1_4 amp enable down; GPIO0_12 source select up; GPIO0_14 USB switch up (lines on the RKNanoD, recovery needs it); GPIO2_7 Bluetooth power down; GPIO2_15 panel reset up; GPIO2_14 up; GPIO1_0 down; GPIO2_3 charger status up | [V prelim DS-RKNANOD-V1.8 pin table pulls; M REC:M7b, REC:M7a, REC:M4, REC:M5] | DS-RKNANOD-V1.8 |
| F.B30204-2 | GPIO1_4 low is the measured silencer of the wired output; GPIO2_1 high with GPIO1_4 high silences the headphones but lets the speaker path play | [M REC:M7b, REC:T36] | AP30-RECOVERY-RECORDS |
| F.B30204-3 | On the Bluetooth path GPIO1_4 low is no mute: −52 to −60 dB still passes | [M REC:T37B 2027-01-01] | AP30-RECOVERY-RECORDS |
| F.B30204-4 | Pin survival: power-on resets them; the global soft reset and SYSRESETREQ keep GPIO DR/DDR and the GRF; the watchdog keeps the GRF (pin functions, pulls) and GPIO2's levels (measured, like the other two); its effect on GPIO0/1 levels is not measured; GPIO0's interrupt polarity is measured kept across all three (REC:T39) | [V TRM-RKNANOD-V1.0 § 3.4; D from REC:M13a; M REC:T40; M REC:T39; U (GPIO0/1 levels)] | TRM-RKNANOD-V1.0; REC:T40; REC:T39 |
| F.B30204-5 | At hand-over the loader has set GPIO2_A6 output high (POWERHOLD), GPIO2_C0 = UART1A TX, the EMMC pins and EMMC_RSTN in their functions, nothing else; every other pin as the reset or the previous run left it | [V AP30-LOADER-STUDY § handed to the image] | AP30-LOADER-STUDY |
| F.B30204-6 | force_jtag (GRF_INTER_CON0 bit 0) resets to 1: JTAG0 on GPIO2_14 (TMS) and GPIO2_15 (TCK, the panel reset line); the loader never writes it; MUNIX clears it in the kernel's board start | [V TRM-RKNANOD-V1.0 GRF_INTER_CON0; V AP30-LOADER-STUDY; V MUNIX@8e4d7b4 boards/ap30/base/board.c:24-47] | TRM-RKNANOD-V1.0 |
| F.B30204-7 | Today's board start: GPIO clocks on and resets released, POWERHOLD out high, amp 0 (first), DAC supply 0, Bluetooth off with its serial pads GPIO low, backlight off, force_jtag 0, wheel and Power pins as GPIO with pulls off, charger status input; called from the kernel's entry | [V MUNIX@8e4d7b4 boards/ap30/base/board.c:16-47, soc/rknanod/system/system.c:88] | MUNIX@8e4d7b4 |
| F.B30204-8 | Other pins are muxed by their drivers at first use (LCD bus, microSD, audio lines, DAC I2C route, card detect, backlight PWM) | [V MUNIX@8e4d7b4 soc/rknanod/*, services/player/player.c] | MUNIX@8e4d7b4 |
| F.B30204-9 | The first stage writes no pin on its normal path; after a SYSRESETREQ the amp line stays driven as left through the loader (≈ 0.3-0.4 s) and the first stage (≈ 31 ms) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c; D] | MUNIX@8e4d7b4 |
| F.B30204-10 | Never written: GPIO0_14 (USB data switch) and GPIO1_0 (charge control) | [V MUNIX@8e4d7b4 boards/ap30/board.toml] | MUNIX@8e4d7b4 |
| F.B30204-11 | Driving a pin against its pull costs ≈ 80 µA; a hung core keeps outputs driven, so silence must not depend on software running | [V prelim DS-RKNANOD-V1.8 pull strength; M REC:M7b; D] | DS-RKNANOD-V1.8 |
| F.B30204-12 | GPIO DR/DDR have no write mask: read-modify-write in a critical section | [V TRM-RKNANOD-V1.0 GPIO chapter] | TRM-RKNANOD-V1.0 |
| F.B30204-13 | Today's playback stop order turns the DAC's output off before the amplifier (the data sheet's order) | [V MUNIX@8e4d7b4 products/ap30-player/main.c:945, services/player/include/munix/player.h:179] | MUNIX@8e4d7b4 |

## 3. Derivation
**Claim 1: the pin set-up sits one stage too late today.** The kernel is the first to clear force_jtag and apply the safe levels
(F.B30204-7), but the first stage runs before it on every boot. Moving that content into the start-up's first instructions removes 31 ms
of exposure after a SYSRESETREQ and closes the debug window 31 ms earlier, at no cost to the kernel (the code leaves it) [D].

**Claim 2: for a SYSRESETREQ the exposure that matters is the loader's ≈ 0.3-0.4 s, and only the resetting code can close it.** The
loader changes only POWERHOLD and its UART pin (F.B30204-5); amp and DAC supply keep the previous run's levels (F.B30204-4). So every
reset MUNIX causes drives amp low, DAC supply low, mute high and Bluetooth power low first (B3.02.11, DOOR-15) [D].

**Claim 3: the order of the power-on table is fixed by safety.** (1) POWERHOLD: DR then DDR (on battery the board dies without it). (2)
Silence: amp enable low **first** (the measured silencer, F.B30204-2), then mute high, then DAC supply low; the DAC supply low also starts
the ≥ 1 ms "supply off" the DAC's later power-up needs. (3) Bluetooth power low, then its UART pads as GPIO low (no back-powering; the loader
left the transmit line idling high into the unpowered module). (4) Backlight low. (5) force_jtag = 0, *before* GPIO2_15 is driven (the panel
reset is also the debug clock, B3.02.10). (6) Function mux for buses in use; pulls per the safety rule below. (7) Inputs (wheel, Power,
detects); GPIO bank interrupts all disabled and cleared [D].

**Claim 4: pulls stay on the safety lines until the watchdog question is answered.** The watchdog keeps the GRF and GPIO2 (F.B30204-4),
so the GPIO2 lines (DAC supply, mute, Bluetooth power, POWERHOLD) stay driven through it. If it reset GPIO0/1 (test T.S1-03), their
outputs (the amp enable) would turn into inputs with whatever pulls software left. Keeping the board's pulls on amp, DAC supply, mute and
Bluetooth power (≈ 80 µA for each line driven against its pull, F.B30204-11) keeps them safe in that case [D].

**Claim 5: the silence order is amp first, at start and at every stop.** A collapse of power after the amp is off is quiet; before it, it
is the same as a cut during playback. So the amp goes off first in the start-up's safe-level routine, in the reset teardown and in the
panic path; today's playback stop turns the DAC's output off first (F.B30204-13), which widens the window in which a power collapse pops.
The stop order at run time is the kernel's audio mechanism; the start-up's routine is amp first regardless [D].

**Claim 6: what recurs at run time.** Function changes (backlight GPIO ↔ PWM, Bluetooth pads GPIO-low ↔ UART, I2C pads → GPIO for bus
recovery and back, the future DAC-mode switch) are set-up: DOOR-10, with an owner check. Level changes (amp, mute, DAC supply in the
audio path; POWERHOLD drop at power-off; Bluetooth power) are operations of the pin's owner and are time-critical (amp last on, first off,
with 5 ms settles) [D].

### 3.1 The pin table at start (builder-generated triples: register, mask, value)
| Order | Line | Start level / function | Kept by | Run-time owner |
|---|---|---|---|---|
| 1 | GPIO2_6 POWERHOLD | output high | start-up | power service (drop at power-off, an operation) |
| 2 | GPIO1_4 amp enable | output low | start-up + every reset teardown | audio path (level) |
| 2 | GPIO2_1 mute | high (pull kept) | start-up | audio path (level); not a mute on the Bluetooth path |
| 2 | GPIO2_2 DAC supply | output low | start-up | DOOR-13 (supply on/off) |
| 3 | GPIO2_7 Bluetooth power | output low | start-up | DOOR-14 |
| 3 | GPIO2_16/17 UART1 pads | GPIO output low | start-up | DOOR-10/14 (to UART1 with power) |
| 4 | GPIO2_4 backlight | output low | start-up | DOOR-10/12 (PWM mux), light service (duty) |
| 5 | force_jtag | 0 (unless a marked development image) | start-up | never set again |
| 5 | GPIO2_15 panel reset | output low at t₀ (B3.02.10) | start-up | DOOR-8 sequences |
| 6 | LCD bus, EMMC, I2C0/1, I2S1 pins | their functions | start-up | static; I2C pads via DOOR-9 during recovery |
| 7 | wheel, Power key, card detect, headphone detect, charger status | inputs, pulls per the board | start-up | input and power services |
| — | GPIO0_14, GPIO1_0 | never written | — | (U8: DAC mode, an open decision) |
| — | GPIO bank interrupts | all disabled and cleared | start-up | owners arm via the kernel |

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30204-1 | The start-up applies the pin table in the order of Claim 3; POWERHOLD and silence are its first stores on every boot | Claims 1, 3 | ≈ 4 B per table entry (≈ 30 entries) + ≈ 40 B loop · ≈ 100 stores | power loss on battery; noise; a debug-pin fight | WORKING |
| R.B30204-2 | Every reset MUNIX causes drives amp low, mute high, DAC supply low, Bluetooth power low before the reset | Claim 2 | shares the safe-level routine (≈ 30 B) | noise during the loader | WORKING |
| R.B30204-3 | One safe-level routine serves the start-up's entry, the reset teardown and STOPPED_SILENT; amp enable first | Claim 5 | 0 extra | drift between the copies | WORKING |
| R.B30204-4 | Pin function changes at run time only through DOOR-10 with an owner check; level changes only by the pin's owner | Claim 6 | ≈ 60 B + the owner table | contention, back-powering | WORKING |
| R.B30204-5 | The board's pulls stay on the safety lines of GPIO0/1 until T.S1-03 answers the watchdog question for GPIO0/1; on GPIO2 lines the pull is a choice (their level survives the watchdog, REC:T40) | Claim 4 | ≈ 80 µA per line driven against its pull while driven | an unsafe level if GPIO resets under a kept GRF | WORKING |
| R.B30204-6 | GPIO0_14 and GPIO1_0 are never written (until the DAC-mode exception (U8) is decided) | F.B30204-10 | 0 | recovery or charging lost | SETTLED (forced by F.B30204-10) |
| R.B30204-7 | GPIO2_1 high is never counted as silence on the Bluetooth path | F.B30204-3 | 0 | audible output believed muted | SETTLED (forced by F.B30204-3) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30204-1 | The fault handler resets with a stream playing | amp low before the reset | T.S1-02 |
| E.B30204-2 | The watchdog resets GPIO0/1 but not the GRF (GRF and GPIO2 are kept, REC:T40) | outputs become inputs with the kept pulls: safe | T.S1-03 |
| E.B30204-3 | A development image keeping the debug port | builder-marked (DEV_IMAGE); GPIO2_14 never driven low while force_jtag = 1 | T.B4.004-H |
| E.B30204-4 | Power collapses during a stop | amp already off (amp first) → quiet | T.B3.006-W |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30204-1 | The pin table as builder-generated (register, mask, value) triples applied by one loop | one data table serves start-up and the audit read-back | ≈ 4 B per entry | B5.00.03 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30204-1 | a pin level | an unmasked read-modify-write race (F.B30204-12) | the idle audit against the table | rewrite | critical section around GPIO RMW |

## 8. Protection and security
Clearing force_jtag stops live debug attachment to a running player, not a halt at reset; an own loader could clear it ≈ 0.4 s earlier
(B2.00.08). The loader's text into the Bluetooth module's receive line can be read at the module's test pad; only an own loader can stop it.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Watchdog and GPIO0/1 (GRF and GPIO2: kept, REC:T40) | T.S1-03 | GPIO0/1 reset | kept | R.B30204-5 |
| force_jtag at start-up entry (record GRF_INTER_CON0 first) | T.S1-06 | 1 | 0 | the debug window length |
| Noise and DMA across SYSRESETREQ without teardown | T.S1-02 (its DMA part answered: the channel runs on, REC:T39) | noise for ≈ the loader time | silence | urgency of R.B30204-2 |
| Cut power at each step of a stop and listen at the jack | T.B3.006-W | quiet when amp-first | a pop | R.B30204-3 |
| GPIO2_1 as a second silencer on the wired path | the continuity check of C-2 | a second silencer | not | C-2 |

## 10. Cross-links
- [A3.00.04 Pin table (board view)](../../board/00-board/04-pin-table.md) — every board line and its pull.
- [A3.11.01 Power key and the power latch](../../board/11-power-key-and-latch/01-latch-circuit.md) — why POWERHOLD comes first.
- [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](../../chip/06-grf/04-inter-con0.md) — force_jtag and the remap bit.
- [B5.01.10 Pin function changes with an owner check (door operation 10)](../07-door-operations/10-pin-function.md) — run-time function changes with an owner check.
- [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](11-planned-reboot-teardown.md) — the same safe levels before every reset.
- [B3.02.10 First set-up of the board chips: amp and DAC safe, panel reset begun with t₀, Bluetooth quiet, I2C recovered once](10-board-chips.md) — the panel reset after force_jtag is cleared.
- C10.00.02 Silence first — the kernel's panic-path silence.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (§ 3.4, GRF_INTER_CON0, GPIO); DS-RKNANOD-V1.8 pin table [V prelim]; AP30-LOADER-STUDY; AP30-RECOVERY-RECORDS
(REC:M4, REC:M5, REC:M7a, REC:M7b, REC:T36, REC:M13a); AP30-RECOVERY-RECORDS (REC:T37B, REC:T40, REC:T39); MUNIX@8e4d7b4.
