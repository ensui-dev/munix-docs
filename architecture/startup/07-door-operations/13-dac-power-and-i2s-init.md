# B5.01.13 DAC supply and I2S1 set-up per stream (door operation 13)

> B5.01.13 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary

Question: which code switches the DAC's supply and sets up the I2S1 transmitter, and which audio-path actions must stay with the kernel's
audio driver? Answer: door operation 13 has three entries. `i2s1_init` brings the transmitter to a known stopped state (clock gates, reset
pulse, route A, pads GPIO1_1..1_3 to I2S, transfer and DMA requests off, the underrun flag enabled for polling); GPIO1_0, the master-clock
pad, is not used (the DAC runs on its own crystal). `i2s1_format(fmt)` writes the frame format and clock dividers, only while the
transmitter is stopped. `dac_supply(on)` switches the DAC supply line in the order the DAC's datasheet requires: on only after at least
1 ms off, with the I2S and I2C pads not driving into an unpowered DAC; off only after the transmitter has stopped and its pads are driven
low. The DAC's RESET must be asserted at least once after its VP supply comes up, and its VD, VL and VA supplies must rise together: which
board line carries RESET and which rails the supply line switches are still unconfirmed, so those two rules are stated with their test.
Starting and stopping the transfer, the DMA request, the amplifier enable and the mute line stay kernel operations: they are time-ordered
with 5 ms settles and must work on the panic path. Resident. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50113-1 | CS43198: "RESET must be asserted at least once after the VP supply is first brought up"; "when the VD supply is turned on, the VL and VA supplies must also be turned on at the same time" | [V] | CS43198-DS1156F2 § 4.1.6 pp. 25-26 |
| F.B50113-2 | CS43198 VL domain 1.66-1.94 V; a level translator between the SoC's I/O and the DAC is likely | [V] [D] | CS43198-DS1156F2 § 3 (supply ranges) |
| F.B50113-3 | Whether GPIO2_2 switches a regulator (which rails) and which SoC pad reaches the DAC's RESET pin are not confirmed | [U] | T.03.002-C; T.B5.166-M |
| F.B50113-4 | Every external chip needs an idempotent sequence to a known state; for the DAC: supply off ≥ 1 ms, then up | [V] [D] | CS43198-DS1156F2 § 4.1.6 |
| F.B50113-5 | I2S1: clocks `pclk_i2s1`, `clk_i2s1_src`, `clk_i2s1`, `clk_i2s1_out`; reset SOFTRST0 bit 4; route A = GRF_IOMUX_CON bit 13 clear, GPIO1_1..1_3 function 1; registers TXCR (format), CKR (MDIV, SCLK per frame), XFER, DMACR, INTCR, CLR | [V] | TRM-RKNANOD-V1.0 ch13.4, ch13.5, ch3.7 |
| F.B50113-15 | I2S0 (the ACODEC's own interface, used today only by a recording test): clock in CRU_CLKSEL4_CON (CRU + 0x24: b15 i2s0_pll_sel, SoC PLL or ACODEC PLL; b9:8 source, PLL, fractional divider or 12 MHz; b6:0 divider, reset 0x07), its soft reset CRU_SOFTRST0_CON bit 3 (`i2s0_srst_sel`, reset id 0x03, beside I2S1's bit 4 = 0x04), and its route in GRF_IOMUX_CON bit 12 (set = to the ACODEC, not the pads); today `soc/rknanod/i2s/i2s.c` writes all three | [V TRM-RKNANOD-V1.0 ch3 CRU_CLKSEL4_CON, CRU_SOFTRST0_CON; V MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c] | TRM-RKNANOD-V1.0; MUNIX@8e4d7b4 |
| F.B50113-6 | The DAC kept playing a tone without GPIO1_0 (master clock) driven: it runs on its own crystal; the board has another use for that pad, which is never written | [M] [V] | REC:T24; MUNIX@8e4d7b4 (board description) |
| F.B50113-7 | Today `rk_i2s1_init` (`soc/rknanod/i2s/i2s.c`) gates on, pulses the reset, sets route A and GPIO1_1..1_3, writes XFER 0, DMACR 0, INTCR underrun flag; `rk_i2s1_config` writes XFER 0 then TXCR and CKR | [V] | MUNIX@8e4d7b4 |
| F.B50113-8 | Today the player drives the audio lines directly: up = mute high, GPIO2_14 high, 2 ms, DAC supply on, 1 ms, amplifier enable, 8 ms + 10 ms; down = amplifier first, 5 ms, mute, GPIO2_14, supply off; the kernel entry drives amplifier and DAC supply low at boot | [V] | MUNIX@8e4d7b4 |
| F.B50113-9 | GPIO1_4 low is the measured silencer of the wired path; GPIO2_1 as a second silencer is open (C-2); GPIO1_4 low does not silence the Bluetooth path | [M] | REC:M7b; REC:T36; REC:T37B |
| F.B50113-10 | Sizes in the pre-release build of 2027-01-01: I2S1 init 116 B; DAC supply handling ≈ 150 B | [M] | MUNIX@8e4d7b4 (nm) |

## 3. Derivation
**Claim 1: supply and block set-up are set-up; stream control is an operation.** The DAC supply changes at the first stream after a long
idle and at power-down; the I2S1 format changes per stream or rate. Transfer start/stop, DMA requests, the amplifier and the mute line are
ordered against the DAC's own ramp (it ends its ramp on the serial clocks, which may stop only once it says so) and must run inline on the
panic path. So the first group is the door's, the second the audio driver's [D].

**Claim 2: no back-powering into an unpowered DAC.** From F.B50113-1 the DAC's digital and interface supplies must rise together; a SoC pad
idling high into the DAC's interface pins while its VL/VD are off feeds it through its pin protection, a sequencing violation and a
latch-up risk. So `dac_supply(off)` requires the transmitter stopped and its pads driven low as GPIO (op 10), and `dac_supply(on)` switches
the pads back to I2S only after the supply is up. I2C1's pads follow the same rule if their pull-ups sit on a rail that stays powered [D;
which rail: T.B5.166-M].

**Claim 3: RESET after VP.** If GPIO2_2 switches a regulator feeding VP, the DAC's RESET must still be asserted at least once after VP rises
(F.B50113-1). If RESET is tied to a supervisor or RC on the board, nothing is needed; if a SoC pad drives it, the power-up entry asserts it
after the supply is up. Until the board line is known (F.B50113-3) the rule is "assert RESET after every supply-up if the board description
names a RESET line; else the builder refuses a board without that statement" [D].

**Claim 4: the start stage's safe state gives the first power cycle for free.** The start stage drives the DAC supply low and keeps it low
until the first stream, so the "off ≥ 1 ms then up" of F.B50113-4 holds at the first `dac_supply(on)` without a wait [D].


**Claim (I2S0): the second I2S block's set-up belongs to the same operation.** I2S0's clock (CLKSEL4), reset and route bit (F.B50113-15)
are set-up of an audio interface with the same run-time twin as I2S1 (start per stream, stop after it); giving them a separate operation
would add a table entry for a block used by one test. So DOOR-13 owns them (ownership table rows CLKSEL4, SOFTRST I2S0, GRF_IOMUX_CON b12),
with an `i2s0_init` entry added when a product uses the ACODEC path; until then the recording test's writes are today's writers outside
the table [D].
## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50113-1 | `i2s1_init`: gates on → reset asserted ≥ 100 loop cycles → released → route A → GPIO1_1..1_3 to I2S → XFER 0, DMACR 0 → INTCR underrun flag enabled (polled, interrupt line off) → DSB; GPIO1_0 never written | F.B50113-5, -6 | 0 · ≈ 0.12 KB · ≈ 3 µs · 0 | a transmitter in an unknown state | WORKING |
| R.B50113-2 | `i2s1_format(fmt)`: refuse (BUSY) while XFER is set; refuse widths outside 16-32 bits, MDIV odd and > 1, SCLK per frame outside 32-256; write TXCR then CKR | F.B50113-5; TRM CKR table | 0 · ≈ 50 B · 3 APB · 0 | a format change under a running stream | WORKING |
| R.B50113-3 | `dac_supply(on)`: supply off for ≥ 1 ms before (read back from the line and the caller's timestamp) → supply line on → STEP(settle) → RESET asserted then released if the board names a RESET line → I2S pads to I2S (op 10). `dac_supply(off)`: refuse unless XFER = 0 → I2S pads to GPIO low (op 10) → supply line off | Claims 2-4; F.B50113-1 | 0 · ≈ 80 B · ≈ 1 µs + the settle the kernel waits · 0 | DAC back-powered through its pins; DAC not reset after VP | WORKING |
| R.B50113-4 | Transfer start/stop, DMA requests, amplifier enable and mute are the audio driver's level operations; silence (amplifier off first) is inline on the panic path, never a door call | Claim 1; B5.01.17 | 0 · 0 · 0 · 0 | silence depending on a possibly damaged door | WORKING |
| R.B50113-5 | The supply stays off from the start stage until the first stream, and off again after the kernel's idle hold | Claim 4 | 0 · 0 · 0 · the DAC's idle current saved while off | DAC in an unknown state at the first stream | WORKING |
| R.B50113-6 | DAC register sequences (rate-independent power-up) run through op 8 tables; rate-dependent set-up stays driver code | B5.01.08 Claim 3 | 0 · 0 · 0 · 0 | — | an open decision |
| R.B50113-7 | Resident, no per-operation CRC (short; the panic path does not depend on it) | the door's CRC rule | ≈ 0.25 KB · 0 · 0 · 0 | — | WORKING |
| R.B50113-8 | `i2s1_init`/`i2s1_format` prove the block by reading TXCR/CKR back equal to the non-zero values written; `dac_supply` proves the line by its GPIO data bit | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2-3 APB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |
| R.B50113-9 | DOOR-13 also owns I2S0's clock source and divider (CRU_CLKSEL4), its soft reset and its route bit (GRF_IOMUX_CON b12), each written with the write mask; no driver writes them | Claim (I2S0); B5.00.03 | 0 · ≈ 40 B when an `i2s0_init` entry is added · 0 · 0 | a second, unowned writer of an audio clock | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50113-1 | `dac_supply(off)` requested while the transmitter runs | BUSY; the driver stops the stream (DAC ramp done) first | T.B5.165-E |
| E.B50113-2 | DAC did not report its ramp done (hung DAC) | the driver silences (amplifier first, 5 ms, mute), stops the transmitter itself (XFER 0) without waiting for the ramp, logs it, then calls `dac_supply(off)` | T.B5.165-E |
| E.B50113-3 | Fault during playback | the panic path drives the amplifier low inline; the supply is cut by op 15 on a planned reboot, or stays as is until the start stage drives it low | T.S1-02 |
| E.B50113-4 | USB DAC mode (the USB-audio chip feeds the DAC) | the kernel's DAC-mode switch decides; op 13 never powers the DAC for the other source without that decision (the DAC-mode exception) | — |
| E.B50113-5 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.165-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50113-1 | Keep the supply on between tracks and albums, off after the kernel's idle hold | no 1 ms + settle per track | DAC idle current while on [U] | C7.06.04 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50113-1 | DAC internal state | powered without a RESET after VP, or back-powered through pins | ASP errors, no lock, wrong registers read back | supply off ≥ 1 ms, then up with RESET | R.B50113-3 |
| C.B50113-2 | the audio format | format written under a running stream | wrong pitch or noise | stop, format, start | R.B50113-2 |

## 8. Protection and security
The DAC sets the listening level; the volume limit lives in the audio driver (no register write passes it). Op 13 adds no level path. A stray
store to the supply line or the I2S registers silences or garbles audio (denial of service); silence itself never depends on the door.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does GPIO2_2 switch a regulator, and which DAC rails? | T.03.002-C | a regulator enable feeding VD/VL/VA together | only one rail, or a load switch on VP alone | R.B50113-3 |
| Which SoC pad, if any, reaches the DAC's RESET pin; which rail the I2C1 pull-ups sit on | T.B5.166-M | a named pad or an on-board supervisor; pull-ups on VL | unknown after continuity | R.B50113-3, Claim 2 |
| op 13 refusals (XFER set, pads still I2S at supply-off) and the 1 ms off time | T.B5.165-E | as § 4–5 | a missed refusal | R.B50113-2, -3 |
| Is GPIO2_1 a second silencer? | R2.03.03 row A1 | — | — | C-2 |

## 10. Cross-links
- [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) — the DAC's supply and RESET rules.
- [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../../chip/23-i2s/04-start-stop-order.md) — transmitter facts.
- C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier — when the kernel keeps the DAC powered and when it lets it go.
- C7.09.04 Electrical quiet: no periodic I2C while music plays — amplifier and mute order, which stays kernel.
- [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md) — the silencer facts.
- [B5.01.03 Audio clock: the ACODEC PLL per rate family (door operation 3)](03-audio-clock.md) — the ACODEC PLL set after the I2S format.
- [B5.01.10 Pin function changes with an owner check (door operation 10)](10-pin-function.md) — the I2S pads to GPIO low before the supply goes off.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · CS43198-DS1156F2 · MUNIX@8e4d7b4 · REC:M7b · REC:T24 · REC:T36 · REC:T37B · REC:T22 · REC:T35
