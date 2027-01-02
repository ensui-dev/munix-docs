# A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline

> A2.23.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
When does the I2S transmitter ask DMAC1 for data, how much does it get, how long does the FIFO last once it asks, and what must the
threshold and burst settings obey? The TX request is a **level**: asserted while the FIFO level TFL ≤ TDL (DMACR) with TDE = 1; DMAC1 then
moves one burst of MSIZE words without re-checking, so **TDL + MSIZE ≤ 32** is the only overflow-free setting (stock and today: 16 + 8).
At the request the FIFO still holds TDL words, one per channel sample, so the longest allowed DMA service latency is **TDL / (2 · fs)**:
with TDL 16 that is 181 µs at 44.1 kHz and 41.7 µs at 192 kHz, with TDL 24 62.5 µs (same bus traffic, more slack). The number is a
configuration choice, not a silicon constant; 192 kHz is the TRM's stated maximum rate. This is the system's only sub-millisecond deadline;
it is met by hardware (DMA, priorities), never by software. An odd number of words lost or added swaps left and right until the next
underrun, which re-aligns to the left slot [M]. Status: facts SETTLED by the TRM and device records; TDL 24 WORKING.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022303-1 | TX FIFO depth 32 words of 32 bits (RX the same); the block supports "up to 192kHz sample rate" | [V TRM] | RK-TRM-1.0 ch13.1-13.2; [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.022301-9/10 |
| F.022303-2 | TX DMA request asserted while **TFL ≤ TDL** and TDE = 1; RX request while **RFL ≥ RDL + 1** and RDE = 1 | [V TRM] | RK-TRM-1.0 DMACR p. 273 |
| F.022303-3 | TXEI asserted at TFL ≤ TFT ("less than or equal to TFT"); RXFI at RFL ≥ RFT + 1 ("more than or equal to RFT plus 1"); DMACR follows the same asymmetric pattern: easy to get wrong by one | [V TRM] | RK-TRM-1.0 pp. 273-274 |
| F.022303-4 | Stock ORs 0x110 into DMACR's reset value (TDE = 1, TDL = 16); today's player writes DMACR = TDE \| 16 = 0x110; the DMAC1 channel uses bursts of 8 items in both | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 services/player/player.c, soc/rknanod/i2s/i2s.c |
| F.022303-5 | What the FIFO does with a word written while full (drop, overwrite or bus wait) is undocumented | [U] | RK-TRM-1.0 ch13 (absent); test T.A2.656-W |
| F.022303-6 | Whether the I2S raises a single-transfer request (for a block tail shorter than MSIZE) is undocumented; stock blocks are ≤ 4088 = 511 × 8 words; today's ring blocks are 1024 words (16 per lap) | [U] + [V stock V1.7.8] + [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/player/player.c |
| F.022303-7 | Output path: DMAC1 channel 5, source = PCM ring (memory on AHB master 1, incrementing), destination = I2S1 TXDR (master 2, fixed), 32-bit items, burst 8, DMAC as flow controller, hardware request 2 on the destination side; channel priority = its number (5, the highest of six); the DMAC channel FIFO depth is unknown | [V stock V1.7.8] + [V munix@8e4d7b4] + [U] | MUNIX@8e4d7b4 soc/rknanod/dmac/dmac.c, services/player/player.c |
| F.022303-8 | With 32-bit slots one FIFO word = one channel sample: the FIFO drains 2 · fs words/s (88,200 at 44.1 kHz, 96,000 at 48, 192,000 at 96, 384,000 at 192) | [D] | from [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) F.022302-3 |
| F.022303-9 | With all DMAC1 channels at priority 0, a 4 KiB memory-to-memory copy on channel 2 (≈ 225 µs per copy) caused one underrun and an audible click per rerun at 192 kHz. With each channel at its reset priority (ch 5 = 5, the highest of six): 0 underruns | [M REC:M3b 2026-12-22] | REC:M3b runs R1/R2 |
| F.022303-10 | The stream ran clean from HIGHRAM1, PMU-SRAM and SYSRAM0 at 192 kHz under 35 MB/s of core-B load; the FIFO minimum seen was 16 of 32 (never below the request level) | [M REC:M3b 2026-12-22] | REC:M3b run R1 |
| F.022303-11 | The DW DMAC's arbitration granularity (per burst or per block) is not in the TRM; the IP vendor's databook is not on file | [U] | RK-TRM-1.0 ch8 (absent) |
| F.022303-12 | Cost of one burst's parts: one APB write ≈ 2 pclk (80 ns at pclk 25, ≈ 56 ns at pclk 36); source reads ≈ 2-12 cycles per word depending on the RAM; at a block end the LLI fetch reads 5-6 words (+ optional write-back) | [M REC:T10 2026-12-21] + [D] + [V TRM] | REC:T10; RK-TRM-1.0 ch8 LLP |
| F.022303-13 | After an underrun the next word goes to the left slot; 9/9 trials kept channel alignment. The emulator modelled underrun recovery differently (swapping channels on odd gaps) until this record | [M REC:T10 2026-12-21] | REC:T10 item A16 |
| F.022303-14 | During an underrun the transmitter shifts either zeros or the last word: not documented | [U] | test T.A2.657-W |
| F.022303-15 | Today's PCM ring is 8192 stereo frames of 32-bit words (64 KiB) in core B's HIGHRAM (PD_HIGH), played by a 16-block LLI ring (one block interrupt per 11.6 ms at 44.1 kHz, 2.7 ms at 192 kHz) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 coreb/include/munix/coreb_proto.h, services/player/player.c |
| F.022303-16 | Powering PD_HIGH down while the ring lives there makes DMAC1's source reads return 0 (PD_HIGH off reads 0, no hang): the stream plays silence or stale data | [M REC:T35 2027-01-01] + [D] | REC:T35 |
| F.022303-17 | The audio stream's RAM bandwidth, 1.536 MB/s at 192 kHz, is ≈ 0.4 % of one 100 MHz 32-bit RAM port | [D] | [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md) |

## 3. Derivation
**D1. Burst rule.** On a TX request DMAC1 moves MSIZE words without re-checking the level [D, single-request-per-burst handshake;
F.022303-2]. At the moment of the request the FIFO has room for 32 − TFL ≥ 32 − TDL words. Overflow is impossible for every arrival
time only if **TDL + MSIZE ≤ 32** [D]. Stock and today: 16 + 8 = 24 ≤ 32 [F.022303-4]. A block length that is not a multiple of MSIZE ends
on single transfers, whose request signal is undocumented [F.022303-6]: every block must be a multiple of 8 words [D] (today's 1024-word
blocks are).

**D2. The FIFO deadline.** One word per channel sample [F.022303-8]:

    T_word = 1 / (2 · fs);   T_fifo = 32 · T_word;   T_margin(TDL) = TDL · T_word = TDL / (2 · fs)     [D]

| fs | T_word | T_fifo (full FIFO) | margin TDL 8 | margin **TDL 16** (today) | margin TDL 24 |
|---|---|---|---|---|---|
| 44.1 kHz | 11.34 µs | 362.8 µs | 91 µs | 181.4 µs | 272 µs |
| 48 kHz | 10.42 µs | 333.3 µs | 83 µs | 166.7 µs | 250 µs |
| 96 kHz | 5.21 µs | 166.7 µs | 42 µs | 83.3 µs | 125 µs |
| 176.4 kHz | 2.83 µs | 90.7 µs | 22.7 µs | 45.4 µs | 68.0 µs |
| 192 kHz | 2.60 µs | 83.3 µs | 20.8 µs | **41.7 µs** | **62.5 µs** |

192 kHz is the TRM's stated maximum [F.022303-1]; rows for higher rates would be beyond the specification. Proof sketch (no underrun): the
request asserts when TFL ≤ TDL; if the previous burst completed, the FIFO then still holds ≥ TDL words, which take TDL · T_word to drain; if
the DMA lands the next burst within that time the FIFO never empties [D]. Δ_DMA (request → first word in the FIFO) = arbitration inside
DMAC1 against other channels on the same master + the source read from the ring's RAM (port contention with the owning core and other
masters) + the APB write into I2S1 + at a block end the LLI fetch [F.022303-12]. Assumptions: the DMA moves a whole burst once granted;
the source word is already in RAM (core B ahead of the DMA). Breaks if: another DMAC1 channel holds the bus longer (LOCK bits, or an
arbitration we do not know [F.022303-11]), the source RAM's port is saturated, or PD_HIGH goes off [F.022303-16]. The application of this
bound to the pipeline (priority, hold times, masters) is C7.02.01 The FIFO deadline: the only hard deadline in the system and C7.02.02 DMAC1 priority, hold times and master choice for the audio channel; the numbers have their home here.

**D3. Burst budget against the margin.** A burst of 8 APB writes = 0.64 µs at pclk 25 (≈ 0.45 µs at pclk 36), plus 8 source reads at
2-12 cycles (at 200 MHz: 0.08-0.48 µs; at 36 MHz: 0.44-2.7 µs) — about 0.7-1.1 µs in all at today's point (0.64 + 0.08-0.48 µs), up to ≈ 3.2 µs at 36 MHz — fits
41.7 µs with a factor > 10 [D from F.022303-12]. Bandwidth is not the issue either [F.022303-17]. Yet equal priorities underran while a
225 µs copy ran [F.022303-9]: the arbiter did not interleave the I2S request into the copy fast enough (the copy is ≫ 41.7 µs) [D]. So the
burst argument alone is not a guarantee; the channel must outrank every other DMAC1 channel and no channel may lock the master (rule home
C7.02.02 DMAC1 priority, hold times and master choice for the audio channel, DMAC facts [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md)). The FIFO minimum of 16 of 32 under 35 MB/s core-B load
[F.022303-10] shows the margin was never touched with correct priorities.

**D4. Word parity and channel order.** The FIFO strictly alternates L, R words [F.022303-8]. An odd number of words lost (a dropped
overflow word, [F.022303-5]) or added (a stray TXDR store, [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) C.022301-2) shifts every later word by one slot: a **permanent L/R
swap** plus a click [D]. Because an underrun re-aligns the next word to the left slot [F.022303-13], the swap heals at the next underrun or
restart. Prevention: D1 (no overflow), whole-burst blocks, no CPU TXDR writes.

**D5. APB share, the pclk floor and the lowest core clock.** The DMA writes one APB word per audio word: at 192 kHz 384,000 writes/s ×
80 ns = **3.1 % of the APB bridge's time at pclk 25, ≈ 2.2 % at pclk 36** [D; assumes the DMA's APB write costs what a core's store costs: U].
An APB write takes ≥ 2 pclk: at pclk 3 MHz (24 MHz ÷ 8) that is ≥ 0.67 µs, so 192 kHz would need 384 k × 0.67 µs = **26 %** of the APB; at
pclk 12 MHz, 167 ns × 384 k = **6.4 %** [D]. Hence the floor R.022303-5; every T-144 point (pclk 36, or 24 in the alternative set) is above
it. The DMA's source reads run on the bus clock of core A's domain: at core A 36 MHz a burst's reads and LLI fetch take ≈ 5.6× longer than at
200 MHz, which eats into the 45.4 / 41.7 µs margin of 176.4 / 192 kHz together with core-B contention [D]; the clock handler therefore
refuses core A at 36 MHz while 176.4 or 192 kHz plays (the build-checked rule of C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores). Negligible against core A's own APB use at
normal pclk; relevant only if a driver polls APB registers in tight loops (15.5 core cycles per poll at 200 MHz, [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.022301-16).

**D6. Request rate and the TDL choice.** Bursts per second = 2 fs / MSIZE: **11,025/s at 44.1 kHz, 48,000/s at 192 kHz** [D]. TDL sets only
*how full* the FIFO is when it asks; MSIZE sets the traffic. Raising TDL from 16 to 24 keeps the same words and bursts per second and moves the
margin from 41.7 to 62.5 µs at 192 kHz; 24 is the largest TDL that satisfies D1 with MSIZE 8 [D]. TDL 24 therefore maximises slack at no cost;
confirmed only by test T.A2.658-W.

**D7. Threshold faults.** TDL = 0: a request only when already empty → an underrun on every burst whose latency exceeds one word (2.6 µs at
192 kHz) [D]. TDL ≥ 25 with MSIZE 8: TDL + MSIZE > 32 → possible overflow, dropped words, odd counts, permanent L/R swap + clicks (D4)
[D; U what the FIFO does]. TDE = 0: no more requests → underrun after ≤ 32 words (≤ 363 µs at 44.1 kHz), then continuous underrun output
while the DMA waits [D].

**D8. DMA is mandatory.** Feeding the FIFO from the CPU at ~20 cycles per word including the loop costs 384,000 × 20 = **7.7 M cycles/s** of
core A at 192 kHz (3.9 % of 200 MHz, 21 % of 36 MHz) plus an interrupt at least every 41.7 µs (TXEI, a level: [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) D1) [D]; an
interrupt that late by one FIFO time is an underrun. The DMA path costs core A nothing per word.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022303-1 | DMAC1 moves a whole burst per request without re-checking: TDL + MSIZE ≤ 32 for every TX set-up (MSIZE 8) | D1, F.022303-2/5 | 0 · 0 · 0 · 0 | dropped words → permanent L/R swap, clicks | SETTLED (forced by F.022303-2 and the 32-word FIFO) | C7.02.02 DMAC1 priority, hold times and master choice for the audio channel |
| R.022303-2 | The margin is TDL / (2 fs) and TDL = 0 underruns every burst: TDL is never 0, is a build constant never changed while XFER = 1, and 24 is the largest value that keeps R.022303-1 (today 16; 24 after T.A2.658-W) | D2, D6, D7 | 0 · 0 · 0 · 0 | less margin (41.7 µs instead of 62.5 µs at 192 kHz), or an underrun per burst at TDL 0 | WORKING | C7.02.01 The FIFO deadline: the only hard deadline in the system |
| R.022303-3 | A single-request tail is undocumented: every DMA block feeding the I2S is a whole number of bursts (multiple of 8 words) | D1, F.022303-6 | 0 · 0 · 0 · 0 | undefined single-request tail; possible word loss | WORKING | C7.02.03 The free-running LLP ring |
| R.022303-4 | CPU feeding costs 7.7 M cycles/s and an interrupt per ≤ 41.7 µs at 192 kHz (D8): the TX FIFO is fed only by DMAC1 (request 2 for I2S1) | D8 | 0 · 0 · 0 core cycles per word · 0 | 7.7 M cycles/s and an interrupt per ≤ 41.7 µs at 192 kHz | SETTLED (forced by D8) | C2.05.01 DMA straight into the consumer's ring |
| R.022303-5 | The DMA's APB writes and source reads slow down with pclk and the bus clock (D5): pclk_logic ≥ 12 MHz while 192 kHz plays (in general ≥ 12 MHz × fs / 192 kHz), and core A not at 36 MHz while 176.4 or 192 kHz plays; a lower setting is refused while a stream runs | D5 | 0 · a table check in the clock handler · 0 · forbids the lowest clock during high-rate playback | APB share 26 % at 3 MHz; DMA latency eats the margin | WORKING | C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores, C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen |
| R.022303-6 | A stopped port turns a late buffer into a DAC clock fault: underruns are counted (TXUI latched, polled) and cleared; the port keeps running | F.022303-13/14 | 0 · ~12 B · 1 APB load per tick · 0 | a late buffer becomes a DAC clock fault | WORKING | C7.02.04 Zero-behind: every failure becomes silence |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022303-1 | Start with an empty FIFO (XFER before DMA) | underrun at once, then alignment kept [M REC:T10]; the start order arms DMA and pre-fills before XFER ([A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md)) | — |
| E.022303-2 | Underrun mid-stream (core B late, card stall) | TX shifts the underrun value (zero or held: U); click if the step is non-zero; alignment kept [M]; count TXUI, clear, keep running; core B zeroes consumed ring space so no old audio is replayed (C7.02.04 Zero-behind: every failure becomes silence) | T.A2.657-W |
| E.022303-3 | Ring runs dry but the DMA keeps cycling (stale ring) | would replay old audio with no underrun flag; prevented by core B clearing consumed space and the position check | — |
| E.022303-4 | Odd number of words lost or added | permanent L/R swap until the next underrun (D4); prevented by R.022303-1/3 and no CPU TXDR writes | T.A2.656-W |
| E.022303-5 | PD_HIGH switched off while the ring is in HIGHRAM | never: the ring's bank stays powered while a stream runs (C4.02.08 PD_HIGH policy, ring placement C7.03.03 The PCM ring: size, place and word format) | — |
| E.022303-6 | pclk_logic very low (e.g. 24 MHz ÷ 8) or core A at 36 MHz while 176.4/192 kHz plays | refused (R.022303-5) | — |
| E.022303-7 | A memory-to-memory copy on DMAC1 while audio plays | lowest priority and short blocks (C7.02.02 DMAC1 priority, hold times and master choice for the audio channel); equal priorities underran [M REC:M3b] | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022303-1 | TDL 16 → 24 with burst 8 | margin 41.7 → 62.5 µs at 192 kHz (+50 %), 181 → 272 µs at 44.1 kHz | 0 · 0 · 0 (same words, same bursts; only the trigger level moves; still TDL + 8 ≤ 32) · 0 | high on paper | T.A2.658-W | deferred (test): C7.02.01 The FIFO deadline: the only hard deadline in the system |
| O.022303-2 | Auto-reload single-block ring (LLP = 0, RELOAD) instead of LLIs | no descriptors in RAM to corrupt | one block ≤ 4095 words = 2047 frames → 46 ms at 44.1 kHz, 10.7 ms at 192 kHz per lap; position only from SAR; needs a staging copy for depth | low | — | rejected for now: C7.02.03 The free-running LLP ring keeps the LLP ring and protects the LLIs (C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022303-1 | stream continuity | `DMACR.TDE` = 0 by a stray store: underrun after ≤ 32 words, continuous underrun output (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | TXUI; DMA progress ([A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) R.022304-6) | rewrite + restart | readback (R.022301-8) |
| C.022303-2 | FIFO margin / word parity | `DMACR.TDL` = 0 or ≥ 25: an underrun per burst, or overflow → dropped words → permanent L/R swap + clicks (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | TXUI; by ear | rewrite TDL; restart heals the swap | readback; TDL fixed (R.022303-2) |
| C.022303-3 | word parity | overflow word dropped for any reason (D4) | not visible in registers | next underrun or restart [M REC:T10] | R.022303-1, R.022303-3 |

Nothing here is persistent.

## 8. Protection and security
Reach: a stray store to DMACR (kernel bug, core-B code, or any code if confinement fails; no MPU; [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) § 8). Worst effect: DoS
(continuous underrun) or a permanent channel swap with clicks; not loud beyond a click; nothing persists. A hostile DMAC1 user that locks the
master or starves channel 5 produces underruns (clicks) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**): the defence is the DMAC1 service's priority and hold rules
(C7.02.02 DMAC1 priority, hold times and master choice for the audio channel, C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked), not this block. Detection (not prevention): the TXUI counter and the
DMA-progress check.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022303-1 | T.A2.656-W (trial image): XFER = 0, write 40 words to TXDR, read TFL; then start TX and count words out by a known pattern | TFL 32, extra words dropped | TFL wraps / the bus stalls | F.022303-5, D4, R.022303-1 margin |
| Q.022303-2 | T.A2.657-W: play a +0.5 FS 100 Hz square wave, starve the DMA for 5 ms in a positive half-cycle, record the jack on a PC line-in | flat 0 during the gap (zeros) | a held non-zero level or repeated FIFO words | F.022303-14; click size of E.022303-2 |
| Q.022303-3 | T.A2.658-W: TDL 24 with burst 8 at 192 kHz for 30 min with a DMAC1 memory copy running at low priority; count TXUI, check bit-exact L/R | 0 underruns, no overrun, no swap | any overrun/swap (the FIFO or DMAC behaves unlike D1) | R.022303-2, O.022303-1 |

## 10. Cross-links
- Up: [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) — FIFO, DMACR/INTCR fields, request lines; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md); [A2.08.04 Channel priority, bus hold and the worst wait of the I2S channel](../08-dmac/04-priority-and-hold.md);
  [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../02-bus-matrix-and-bridges/03-arbitration-and-contention.md); [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md); [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../02-bus-matrix-and-bridges/08-bandwidth-per-port.md).
- Down: C7.02.01 The FIFO deadline: the only hard deadline in the system — the deadline in the pipeline; C7.02.02 DMAC1 priority, hold times and master choice for the audio channel; C7.02.03 The free-running LLP ring; C7.02.04 Zero-behind: every failure becomes silence;
  C3.01.01 The priority table (one table for both cores); C2.05.01 DMA straight into the consumer's ring; C4.01.01 Clock handler: stated shares summed, floors checked, one operating point for both cores — the lowest core clock during high-rate playback; R3.00.10 Number index — 41.7 µs, 62.5 µs.
- Sideways: C7.03.03 The PCM ring: size, place and word format; C7.03.02 Sizing the input ring (the home of C-5); C4.02.08 PD_HIGH policy; C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked;
  [A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](04-start-stop-order.md) — pre-fill at start.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch13.1-13.2, DMACR/INTCR (pp. 273-274), ch8 LLP and CFGx, table 2-2.
- STOCK-V1.7.8 — DMA start routine, audio DMA design.
- MUNIX@8e4d7b4 — services/player/player.c, soc/rknanod/i2s/i2s.c, soc/rknanod/dmac/dmac.c, soc/rknanod/dmac/include/munix/rk_dmac.h, coreb/include/munix/coreb_proto.h.
- REC:M3b (2026-12-22), REC:T10 (2026-12-21), REC:T35 (2027-01-01).
