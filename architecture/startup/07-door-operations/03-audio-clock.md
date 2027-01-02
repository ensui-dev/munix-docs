# B5.01.03 Audio clock: the ACODEC PLL per rate family (door operation 3)

> B5.01.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: who programs the audio PLL when the sample-rate family changes, and how is its open-loop lock wait done without blocking inside
the door? Answer: door operation 3 is a two-step call. `audio_clock_begin(entry)` checks that the I2S1 transmitter is stopped, reads the
PLL's six configuration registers back and, if they already hold the entry, returns at once; otherwise it runs the TRM order (output
divider off, reset, input = 24 MHz, POSDIV/PREDIV/output-divider code, power up, release reset) and returns **STEP** with the wait the
entry needs (≥ 200 µs by the TRM, 5 ms as stock by default, 0.5 ms once the lock-time test passes, ≥ 1.33 ms for a 192 kHz comparison
frequency) and the start time. `audio_clock_finish(entry, t0)` refuses until that time has passed, then enables the output divider,
selects the ACODEC PLL for I2S1 in the CRU (divider ÷5) and reads back. The PLL has **no lock bit**, so the wait is open-loop; it happens
while the DAC is muted and its port is down, so a short wait costs risk, not audio. The rate entries are builder data derived from the rate
equation; this operation refuses an entry it does not hold and never approximates. The kernel's audio engine decides the rate and the
order around it. Resident. Status: WORKING; the exact 176.4 kHz path waits on two device tests.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50103-1 | ACODEC PLL: VCO = 24 MHz × POSDIV / PREDIV (POSDIV 11 bits = PLLCFG2[7:0] << 3 \| PLLCFG1[2:0], PREDIV = PLLCFG3); output divider code in PLLCFG4[7:4]; the PLL input is the 24 MHz system clock (PLLCFG0 bits 4:3), not the system PLL | [V] | TRM-RKNANOD-V1.0 ch9.3.1, ACODEC_PLLCFG0-5 pp. 178-179 |
| F.B50103-2 | No lock indicator, no interrupt, no DMA for the ACODEC PLL; TRM order: output divider off → reset + power-down → source and dividers → power up, release reset → ≥ 200 µs → output divider on | [V] | TRM-RKNANOD-V1.0 ch9.3.1, ch9 (absence) |
| F.B50103-3 | The output-divider code is not a plain divider: 3 → ÷5, 8 → ÷9, 9 → ÷3, 0xA → ÷6 measured/derived; code 6 unresolved (÷20 or ÷6) | [S] [M] | REC:M7b; ECHO-MINI-STUDY |
| F.B50103-4 | Usable VCO window ≈ 184-369 MHz; 564.48 MHz plays +0.68 %; 737.28 and 141.12 MHz fail | [S] [M] | ECHO-MINI-STUDY; REC:M7b |
| F.B50103-5 | MCLK = PLL out / c with c = CLKSEL3 divider + 1 (5 for every rate in stock and MUNIX); I2S1 source select CLKSEL3 bit 15 (ACODEC PLL), MODE_CON bit 5 selects the ACODEC PLL in the CRU | [V] | TRM-RKNANOD-V1.0 ch3.7 CLKSEL3, MODE_CON |
| F.B50103-6 | Rate equation fs = 24 MHz · P / (Q · o · c · m · 64); every 44.1/48 family rate the kernel plays is exact inside the window, 176.4 kHz only with m = 1 (MDIV 0) at Q 25 or with Q a multiple of 125 | [D] | § 3 Claim 4 |
| F.B50103-7 | Stock waits 5 ms without a lock poll and skips reprogramming when the same family was set last | [V] | AP30-STOCK-FW |
| F.B50103-8 | Today `rk_clk_audio_set` (`soc/rknanod/clk/clk.c`) gates the ACODEC clocks on, compares the entry with a remembered pointer (`audio_cur`), and if different writes PLLCFG0-5 in the TRM order with read-modify-write stores, waits 5 ms (`rk_clk_audio_lock_wait` lowers it to ≥ 200 µs for the device experiment) inside the call, enables the output divider, then sets MODE_CON bit 5 and CLKSEL3 (ACODEC PLL, ÷5) | [V] | MUNIX@8e4d7b4 |
| F.B50103-9 | Today's table at munix@8e4d7b4: 44.1/88.2 kHz VCO 282.24 MHz ÷5; 48 kHz VCO 368.64 ÷6; 96/192 kHz VCO 368.64 ÷3; 176.4 kHz VCO 338.67 ÷3 = 63 ppm slow (the stock row runs 0.68 % fast) | [V] | MUNIX@8e4d7b4 |
| F.B50103-10 | Today's call does not check I2S1's XFER before reprogramming; the player calls it after `stream_stop` (**MUNIX, not fixed**) | [V] | MUNIX@8e4d7b4 |
| F.B50103-11 | Emulator re-clock: 18 ms with a 0.5 ms wait vs 22 ms with 5 ms | [E] | AP30EMU |
| F.B50103-12 | The APLL counts 256 reference periods of digital lock; whether the ACODEC PLL has such a counter is unknown: 256 / 960 kHz = 267 µs, 256 / 192 kHz = 1.33 ms if it does | [V] [U] | TRM-RKNANOD-V1.0 ch3.10.1; T.08.003-W |
| F.B50103-13 | ACODEC PLL registers have no write mask (plain 32-bit registers in the ACODEC window at 0x4009_0000 + 0x200) | [V] | TRM-RKNANOD-V1.0 ch9 register map |

## 3. Derivation
**Claim 1: the lock wait must leave the door.** The door makes no upcalls and busy-waits only up to 100 µs; longer waits are returned as
STEP (the door's calling convention). The TRM minimum is 200 µs and today's default 5 ms (F.B50103-2, -8), so a one-call operation would
either block the calling task for milliseconds inside set-up code or call the kernel's sleep. Splitting into begin and finish lets the
kernel sleep the audio task between them and lets the door stay stateless: begin returns t0 (TIMER1) and N; finish recomputes "now − t0 ≥
N" from TIMER1 and the caller's t0 [D]. Cost of the split: one extra call (≈ 20-40 cycles).

**Claim 2: a remembered entry is state the door must not keep; read-back replaces it.** Today's `audio_cur` pointer is private RAM state
(F.B50103-8). It goes stale after any reset that leaves the PLL as it was but clears RAM, or the reverse. The door derives state from
the registers it owns: six APB reads of PLLCFG0-5 (≈ 0.5-0.7 µs at pclk 36) compared with the entry decide whether to skip. That keeps the
block constant and CRC-able and makes the skip exact [D].

**Claim 3: the PLL may only move with the transmitter stopped.** A re-lock glides the VCO (open loop, F.B50103-2); with XFER = 1 the DAC
would receive a drifting bit clock. So begin refuses with BUSY while I2S1's XFER is set (one APB read) [D]. The rest of the rate-change
order (mute, DAC port down, ramp) is the kernel's sequence; the door only guards the one register fact it can read.

**Claim 4: refusing is cheaper than approximating.** An inexact entry is a pitch error no flag reports (the DAC's timing checks count SCLK
per LRCK, which stays consistent): the stock 176.4 kHz row is +11.8 cents. The entries are builder data checked against the rate equation
by a host test; the door holds only entries that passed and returns NOT_SUPPORTED for any other rate. Today's 176.4 kHz row (63 ppm slow,
F.B50103-9) is within ±100 ppm but not exact; the exact paths (MDIV 0 at Q 25, or Q 125) are rows waiting on their device tests [D;
home of the rate logic: C7.01.02].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50103-1 | Two steps: `begin(entry)` → OK (already set) or STEP(N µs, t0); `finish(entry, t0)` → STEP(remaining) until N has passed, then output divider on, CRU select, read-back, OK | Claim 1; the door's no-upcall rule | 0 · ≈ 40 B over one call · one extra call · 0 | ms of blocking inside the door, or an upcall | WORKING |
| R.B50103-2 | Skip decision by PLLCFG0-5 read-back against the entry; no remembered entry in RAM; the read-back also runs after finish and a mismatch returns CORRUPT | Claim 2 | 0 · ≈ 30 B · 6 APB ≈ 0.6 µs · 0 | a PLL left at defaults after a core-only reset while the cache claims it set | WORKING |
| R.B50103-3 | begin refuses with BUSY while I2S1 XFER is set | Claim 3 | 0 · ≈ 10 B · 1 APB · 0 | DAC fed a gliding clock | WORKING |
| R.B50103-4 | Register order inside begin follows the TRM: PLLCFG0 output divider off → PLLCFG5 reset → PLLCFG0 input = 24 MHz → PLLCFG1-3 factors → PLLCFG4 code → DSB → PLLCFG5 power-down cleared → reset released; finish: PLLCFG0 output divider on → MODE_CON bit 5 → CLKSEL3 (bit 15 ACODEC PLL, source 0, ÷5) → DSB | F.B50103-2, -5 | 0 · ≈ 0.25 KB [today 316 + 72 B table, pre-release build of 2027-01-01] · ≈ 15 APB ≈ 1.5 µs · 0 | out-of-order reprogramming: no documented lock behaviour | SETTLED (forced by F.B50103-2) |
| R.B50103-5 | The wait N is per entry, from the table: 5 ms until T.08.003-W passes, then 0.5 ms (never < 200 µs); ≥ 1.33 ms for any entry with a 192 kHz comparison frequency until the counter question is settled | F.B50103-11, -12; R.080102-3 | 0 · 1 B per entry · 0 · 0 | a rate that never settles; or 4.5 ms lost per family change | WORKING |
| R.B50103-6 | Entries are builder data checked by the rate-equation host test (window 184-369 MHz, divisibility, highest exact comparison frequency); the door refuses an entry it does not hold (NOT_SUPPORTED) and never approximates | Claim 4; R.080102-1 | ≈ 8 B per entry · 0 · 0 · 0 | silent pitch errors | WORKING |
| R.B50103-7 | Op 3 is the only run-time writer of PLLCFG0-5, MODE_CON bit 5 and CLKSEL3's I2S1 fields (DOOR-15 also returns MODE_CON bit 5 to 0 as its last act before a reset, the ownership table's +15); ACODEC_SRST, TMCFG0 and the ACODEC soft reset (SOFTRST3 bit 5) are on the builder's never-written list | F.B50103-13; ownership table | 0 · 0 · 0 · 0 | lost bits in a register with no write mask; an ACODEC reset mid-stream | WORKING |
| R.B50103-8 | Resident, with a per-operation CRC checked in begin (rare; the work is ≥ 200 µs) | the door's CRC rule | ≈ 0.3 KB resident · CRC ≈ 3.5 k cycles ≈ 24 µs at 144 MHz per family change · 0 | damaged audio-clock code runs | WORKING |
| R.B50103-9 | `begin` ungates `pclk_acodec` first and proves it by reading back a non-zero PLLCFG value it just wrote (a store with the clock gated is lost and reads 0); `finish` proves the output by PLLCFG0 bit 2 = 1 and CLKSEL3 bit 15 = 1 | REC:T35 (unpowered: reads 0, stores lost, no hang); REC:T22 (gated pclk: store lost); powered with a gated bus clock: possible stall (C-71) | 0 · ≈ 10-20 B · 2-3 APB · 0 | a set-up step that silently did nothing (missing power or clock looks like zeros or old values) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50103-1 | 176.4 kHz stream | the exact row if its test passed (MDIV 0 at Q 25, or Q 125); else the 63 ppm row with the kernel's notice, or the kernel decimates to 88.2 kHz | T.08.031-W, T.08.001-W |
| E.B50103-2 | Family switch while I2S runs | BUSY; the kernel stops I2S first | T.B5.116-E |
| E.B50103-3 | finish called too early | STEP with the remaining µs | T.B5.116-E |
| E.B50103-4 | PLL never settles (out-of-window entry, bad filter bits, sagging analog supply) | not detectable here (no lock bit); the kernel's first-100-ms rate check catches it | T.08.002-W |
| E.B50103-5 | A planned reboot during playback, then the next boot's first stream | read-back decides; a PLL found set is reused only if it equals the entry | T.B5.117-D |
| E.B50103-6 | I2S0 capture and I2S1 playback together | one PLL, one family; the kernel's audio-out owner arbitrates | — |
| E.B50103-7 | A read-back returns 0 or the old value (the block is unpowered or its clock gated: the store was lost, no fault) | return CORRUPT naming the register; no retry loop; the kernel reports | T.B5.116-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50103-1 | 0.5 ms wait instead of 5 ms | ≈ 4.5 ms per family change | 0 · 0 · 0 · 0 | C7.06.02 | PENDING T.08.003-W |
| O.B50103-2 | One exact entry per family (56.448 / 61.44 MHz) with rates by MDIV 3/1/0 | no re-lock within a family; 176.4 kHz exact | 0 · 0 · 0 · 0 | C7.01.02 | PENDING T.08.031-W |
| O.B50103-3 | Skip by read-back | no re-lock for a same-family track after a reboot | 6 APB reads | C7.06.02 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50103-1 | played pitch | stray write to PLLCFG0-5, CLKSEL3 or MODE_CON | the kernel's rate monitor; read-back at finish; owner audit | begin/finish again at the next stop | one owner (R.B50103-7) |
| C.B50103-2 | the first milliseconds of a stream | wait too short | rate check after start | restart the stream | R.B50103-5 |

## 8. Protection and security
Any code that can write the ACODEC window or the CRU can retune or stop the audio clock (pitch change, denial of service); the ACODEC is
not a bus master, so this is no path to data. Defences: one owner, the never-written list, the rate monitor (detection). No persistence.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| 176.4 kHz via MDIV 0 at VCO 282.24 MHz, comparison 960 kHz | T.08.031-W | 176,400 Hz ± 15 ppm, no DAC port error for 10 min | wrong rate or errors | exact row A |
| Exact at comparison frequency 192 kHz (Q 125) | T.08.001-W | 176,400 Hz ± 15 ppm | > 100 ppm off | exact row B |
| Usable VCO window | T.08.002-W | exact within ~184-369 MHz | exact above 369 | entry checks |
| Lock time without a lock bit | T.08.003-W | rate correct from 0.2 ms | wrong at 0.5 ms | R.B50103-5 |
| Every entry against the rate equation | T.08.105-H | all entries exact or marked | a silent inexact entry | R.B50103-6 |
| begin/finish protocol: BUSY with XFER set, STEP before N, skip by read-back, CORRUPT on mismatch | T.B5.116-E | as § 4 | another code | R.B50103-1..3 |
| Does the ACODEC PLL keep its setting over SYSRESETREQ? (read PLLCFG0-5 at entry after a planned reboot from playback) | T.B5.117-D | kept (the ACODEC is not reset by SYSRESETREQ) [U] | reset values | whether the skip works across reboots |

## 10. Cross-links
- [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../../chip/24-acodec/02-audio-pll.md) — register fields and the hardware order this operation follows.
- C7.01.02 PLL chain and exact rates — the rate equation, which rates are exact, refusing rather than approximating.
- C7.06.02 Rate switching: the sequence and its floor — the kernel's order around this operation (mute, port down, stop I2S, op 3, restart).
- [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../../chip/23-i2s/04-start-stop-order.md) — why XFER must be 0 before the PLL moves.
- [B5.01.13 DAC supply and I2S1 set-up per stream (door operation 13)](13-dac-power-and-i2s-init.md) — the I2S1 block set-up that precedes the first rate.
- [B5.01.01 Clock regime and operating points: the performer (door operation 1)](01-clk-regime-and-operating-points.md) — the system PLL; no system point can affect an audio rate.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 · MUNIX@8e4d7b4 · REC:M7b · AP30-STOCK-FW · ECHO-MINI-STUDY · AP30EMU · REC:T22 · REC:T35
