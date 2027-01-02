# A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim

> A2.23.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
In which order must the SoC side of the audio output be brought up, taken down and re-entered after each kind of reset, and may the I2S
driver take GPIO1_0 for MCLK? **Start** = silenced, XFER = 0 confirmed, clocks, reset released, **CLR with a bound (a timeout means no MCLK)**,
format confirmed by read-back, zeroed ring and armed DMA, TDE (the FIFO fills in microseconds), then XFER. **Stop** = silenced, **TDE = 0 →
DMA channel suspended and disabled → XFER = 0 → CLR → DMACR = 0**; today's code clears before it cuts the request, so the DMA can refill a
cleared FIFO (**MUNIX, not fixed**). The DAC needs LRCK until it reports its power-down done, which took 87-107 ms at every rate (a first run's 272.5 ms at 176.4 kHz was the
I2S clock at twice the rate, the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31; corrected 86.9 ms). A core-only reset (SYSRESETREQ) may
leave I2S and DMAC1 running into the next image, so every image's first instructions silence and stop them. **GPIO1_0 need not carry
MCLK**: the DAC clocks from its own crystal [M], the pin has a board role, and driving it costs 1.2-4 mW. Status: TRM flow SETTLED;
orders WORKING; reset behaviour of I2S/DMAC1 under SYSRESETREQ and CRU state after a watchdog reset unknown; mute line C-2; GPIO1_0's role is open (T.10.005-W; the DAC-mode exception).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022304-1 | TRM flow: XFER = 0 → CLR = 1 → read CLR until 0 → configure | [V TRM] | RK-TRM-1.0 fig. 13-11 p. 278 |
| F.022304-2 | XFER "cannot be disabled until the current transfer has completed": the hardware finishes the current frame after XFER = 0 | [V TRM] | RK-TRM-1.0 fig. 13-11 |
| F.022304-3 | CLR poll bounds: stock 20,000 polls, today 10,000 polls; today's driver discards the poll result (no error on a timeout) (**MUNIX, not fixed**) | [V stock V1.7.8] + [V munix@8e4d7b4] | STOCK-V1.7.8; MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c |
| F.022304-4 | Stock I2S1 set-up (pad group A): GPIO1_0, 1_2, 1_1, 1_3 to mux 1 (GPIO1_4 not touched); `GRF_IOMUX_CON` = 0x20000000 (bit 13 = 0); gates clk_acodec and pclk_acodec on; MODE_CON bit 5 = 1; CLKSEL3 = ACODEC PLL ÷ 5 to clk_i2s1 and the CLK pin; I2S1 gates on; reset id 4 released; then the configuration routine. For port 0 the same code also ungates I2S1's clocks (quirk) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-5 | Stock configuration: XFER = 0; CLR = 1 polled ≤ 20,000; TXCR = RXCR; CKR (master table value or slave 0x08007CBA); INTCR = 0x01F00100. Rate routine: ungates the ACODEC clocks, programs the PLL (skipped if unchanged), returns CKR. DMA start: it sets the DMA enable, then starts the port (TX, RX or both). Stop: it clears the port's start bits | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-6 | Stock's de-init routine has no callers: it holds the reset and gates the clocks, but for I2S0 leaves pclk_i2s0 on | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-7 | Stock track start: I2S1 held in reset → pins/CRU/PLL → CKR/TXCR → DMA channel 5 started → **fixed 80 ms wait** → DMACR TX enable → XFER TX. First music start after boot: 48 kHz for 100 ms, then stop + reset (a DAC warm-up [U reason]) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-8 | Stock track end / stop: fade (fs/32 samples, or 250 ms at a natural end), GPIO2_1 mute (stop only), wait for the DMA ≤ 20 s, XFER TX off, then a CRU reset of **I2S0** instead of I2S1 (a stock defect) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-9 | Stock DMA design: source = a PCM ping-pong in SYSRAM, destination 0x40030024, burst 8, I2S on DMAC1 master 2 and memory on master 1, priority 2, one transfer per PCM block re-armed from line 6; a late re-arm underruns after 0.36 ms at 44.1 kHz | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-10 | USB DAC mode (stock): GPIO1_0 switched to GPIO and driven low; the RKNanoD sends nothing to the DAC | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-11 | Stock exit order when the DAC is powered down: GPIO1_4 = 0, mute, DAC down, then GPIO2_2 = 0 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022304-12 | Today's I2S1 init: ungates pclk/src/clk/out (CLKGATE8[2], CLKGATE1[0,2,3]), reset pulse, `GRF_IOMUX_CON` bit 13 = 0, GPIO1A IOMUX mask 0x00FC value 0x0054 (**GPIO1_1..1_3 to mux 1; GPIO1_0 left alone**), XFER = 0, DMACR = 0, INTCR = TXUIE \| TXUIC. `clk_i2s1_out` is ungated although no pin carries it | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c |
| F.022304-13 | Today's configuration: argument checks (bits 16-32, divider 1 or even ≤ 256, 32-256 SCLK per frame), XFER = 0, TXCR, CKR; called while stopped. DMA request: DMACR = TDE \| level. Start: XFER = 1 + DSB. Stop: XFER = 0, CLR polled ≤ 10,000. I2S0 test receiver: CLKSEL4 ÷ 5, GRF bit 12 = 1, CKR 0x08003F3F | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/i2s/i2s.c |
| F.022304-14 | Today's stream start: PLL/clock set-up, configuration, zero the ring, DMACR (TDL 16), DMA ring (auto-advancing LLIs), sleep 20 ms (first start) / 1 ms (re-clock), clear underrun, XFER. Stream stop: DMA block callback off, XFER = 0 + CLR, DMACR = 0, DMA abort (suspend, wait for the channel FIFO ≤ 1 ms, disable, wait ≤ 1 ms) (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 services/player/player.c, soc/rknanod/dmac/dmac.c |
| F.022304-15 | The board description lists GPIO1_0 as "charge control" and as a blocked pin of the charger; stock drives MCLK (11-25 MHz) on it at every track start; today's driver does not mux it | [V munix@8e4d7b4] + [S hardware notes, charger enable with pull-up inferred] + [V stock V1.7.8] | MUNIX@8e4d7b4 boards/ap30/board.toml |
| F.022304-16 | GPIO1_0: default pull down, reset level low; charging works without driving it | [V stock V1.7.8] + [M] | STOCK-V1.7.8 |
| F.022304-17 | The DAC plays with GPIO1_0 driven as a plain GPIO (MCLK pin not needed); a 4.5 s silence on USB power-in happens whatever GPIO0_14 and GPIO1_0 are | [M REC:T24 2026-12-27] | REC:T24 |
| F.022304-18 | The I2S1A pins GPIO1_0-1_3 are in IO domain IO2 with the microSD bus (3.3 V signalling), while the DAC's SCLK/LRCK/SDIN are 1.8 V VL-domain pins: a level translator is expected (candidate U9); T.01.410-C settles it (home [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md)) | [V prelim DS] + [V CS43198-DS] + [D] | RK-DS-1.8 table 2-2; CS43198-DS tables 1-1, 3-2 |
| F.022304-19 | In the emulator attack study an app's stray XFER = 0 stalled the stream, which was never restarted (139,056 of ≈ 380,000 frames sent) (**MUNIX, not fixed**) | [S emulator study] | — |
| F.022304-20 | Reset scope: **power-on** resets CRU, GRF and every IP: I2S clocked (gates 0 = enabled), out of reset (SOFTRST 0), idle (XFER 0). A **watchdog** reset joins the reset chain after the chip-reset counter (ANDed with chiprstn) and drives rstn_pre: the I2S's IP logic is reset; whether the CRU gates, SOFTRST0 and the ACODEC PLL return to their reset values is [U]. The CRU global soft reset 0xFDB9 resets "all logic except GRF and GPIOs": I2S idle, **GRF keeps the I2S1A pin mux**. SYSRESETREQ (today's planned resets write AIRCR = 0x05FA0004, SYSRESETREQ alone; stock writes 0x05FA0007) resets neither CRU nor GRF [M]; whether I2S1 and DMAC1 are reset by it is unknown | [V TRM] + [D] + [M REC:M13a] + [U] + [V munix@8e4d7b4] | RK-TRM-1.0 fig. 3-5, ch3.8, pp. 37-52, ch3.10.3; REC:M13a; MUNIX@8e4d7b4 arch/armv7m/include/armv7m.h; tests T.02.010-W, T.02.009-W |
| F.022304-21 | The planned entry order stops bus masters first, among them I2S1 XFER = 0 and DMAC1 channel 5 suspend → disable; the panic path does I2S1 XFER = 0 and DMAC1 ChEnReg = 0 before anything else | [D] | [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) |
| F.022304-22 | The planned audio bring-up: DAC power (GPIO2_2) → I2C init with volume at minimum → ACODEC PLL → I2S1 clocks → CLR (bounded) → format → DMA armed with a zeroed ring → TDE → XFER → un-mute → amp on, with a settle between the last two; amp last on, first off | [D] | [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) |
| F.022304-23 | Rate change measured: today's re-clock 19-24 ms on the device; a stock-like sequence 137-146 ms with the 5 ms PLL wait (home C7.06.02 Rate switching: the sequence and its floor) | [M REC:M10b] + [M REC:M7b] | REC:M10b; REC:M7b |
| F.022304-24 | USB power arriving gives a 4.5 s silence from an unknown chip; the I2S is unaffected; today's player pauses over the silent output | [M REC:T24 2026-12-27] + [V munix@8e4d7b4] | REC:T24; MUNIX@8e4d7b4 services/power/plug.c |
| F.022304-25 | In USB DAC mode (GPIO0_14 = 0, USB-audio-chip path) the SoC must not drive the DAC's I2S | [S hardware notes] | [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) |
| F.022304-26 | The reset state of the mute candidate GPIO2_1 (input with or without pull) is not known | [U] | — |
| F.A22304-1 | Today's entry: the first stage's fourth step (after the PLL relock) resets DMAC1 and disables all its channels, so an inherited DMA stream stops there; I2S1 itself is not stopped until the player's init pulses its reset, so an inherited XFER = 1 keeps shifting the underrun value in between. The planned reboot path releases every soft reset and leaves peripheral shutdown to its caller | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/first/first.c, soc/rknanod/dmac/dmac.c, soc/rknanod/include/rknanod/pmu.h |
| F.A22304-2 | The DAC's power-down (PDN_HP set → PDN_DONE) took **86.9-95.4 ms at every rate** (44.1 / 48 / 88.2 / 96 / 176.4 / 192 kHz) from −40 dB and 107.4 ms at 48 kHz from −20 dB; at 176.4 kHz a first run measured 272.5 ms with the I2S clock at twice the rate (the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31), corrected 86.9 ms (second run); the DAC needs LRCK until PDN_DONE. At munix@8e4d7b4 the player's power-off waited up to 80 polls of 1 ms (plus I2C time) and then gave up (400 polls since 9b1920e, D8); the DAC driver's own output-off waits up to 300 ms | [M REC:T22 2027-01-01, second run 2027-01-01] + [V munix@8e4d7b4] | REC:T22 item 8; MUNIX@8e4d7b4 services/player/player.c, drivers/cs43198/cs43198.c |

## 3. Derivation
**D1. Stop order.** Three things can still move words into the FIFO after the intent to stop: the DMA request (level, TFL ≤ TDL with TDE = 1:
[A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) F.022303-2), a burst already granted, and the channel's own FIFO. Today's stream stop does XFER = 0 + CLR, then DMACR = 0,
then aborts the channel [F.022304-14]: between CLR and DMACR = 0 the request line can still fire (TFL = 0 ≤ TDL) and the DMA can push up to 32
stale words into a cleared FIFO (**MUNIX, not fixed**); whether XFER = 0 already masks the request is undocumented [U, T.A2.660-W] [D]. Those words come out at the
next start as a burst of old audio (or a channel swap if their count is odd). Safe order, valid under either answer: **TDE = 0** (no new
requests) → **channel suspend, wait for its FIFO to drain, disable** (bounded wait, [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md)) → **XFER = 0** (the hardware
finishes the frame [F.022304-2]) → **CLR**, poll with a bound → **DMACR = 0** [D]. If the DAC is being powered down, the I2S keeps LRCK
running until PDN_DONE (D8).

**D2. Start order.** (a) TXCR/CKR are gated by XFER ([A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.022301-24) → XFER = 0 confirmed by readback first. (b) CLR needs the SCLK-domain
clock; a CLR that never clears means MCLK is gated, the PLL is dead or MODE_CON is wrong [D from F.022301-15] → a bounded poll (≤ 1 ms) whose
timeout aborts the start with an error instead of configuring on (F.022304-3). A poll iteration is one APB load (80 ns at pclk 25, ≈ 56 ns
at pclk 36), so 10,000 polls ≈ 0.8 ms / 0.56 ms plus loop overhead. (c) A gated `pclk_i2s1` or a held reset makes the configuring stores
vanish silently ([A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) F.A22301-1) → read TXCR back and require the non-zero value just written. (d) XFER before the FIFO is filled gives an
immediate underrun ([A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) E.022303-1) → arm the DMA on a zero-filled ring (digital silence: a start from 0 has no step), set TDE,
then XFER. (e) A DSB after the XFER store orders it before later code that assumes the port runs [D].

**D3. Pre-fill time.** After TDE = 1 the DMA fills the 32-word FIFO in 4 bursts of 8 at 80 ns per APB write (pclk 25) plus source reads:
32 × 80 ns = 2.56 µs + 32 reads at 2-12 cycles (0.32-1.92 µs at 200 MHz) ≈ 3-5 µs [D]. Today's player sleeps 20 ms (first start) / 1 ms (re-clock), stock 80 ms [F.022304-7/14]; 0.1 ms would do [D].

**D4. GPIO1_0 and MCLK.** The DAC does not need MCLK [F.022304-17]; charging works without the pin being driven [F.022304-16]; the board
description blocks it [F.022304-15]; driving it is a square wave of 11.29-24.58 MHz near the audio parts. Its cost by P = C·V²·f with
C ≈ 10 pF, V = 3.3 V [U both]: 1.2 mW at 11.29 MHz, 2.7 mW at 24.576 MHz (0.37-0.82 mA from a 3.3 V rail); with C = 15 pF: 1.8 / 4.0 mW (15 pF × 10.89 V² × 11.29 MHz = 1.84 mW),
0.6 / 1.2 mA at the battery through the LDO [D]. The two differ only in the assumed capacitance. Also, a push-pull 3.3 V output on IO2 toward
a 1.8 V chip is what the back-powering rule forbids while the DAC is powered down [F.022304-18]. So the only reason to drive GPIO1_0 is
"stock does" [D]. Today the driver already claims GPIO1_1..1_3 only (mask 0x00FC) but leaves `clk_i2s1_out` (CLKGATE1[2]) ungated, which
toggles the internal branch for nothing [F.022304-12]; gating it is R.022304-5. Confirming test T.01.417-B; energy ranking
C4.02.03 MCLK and I2S pins.

**D5. Core-only reset while playing.** SYSRESETREQ restarts core A only; CRU and GRF are kept [M REC:M13a]; if I2S1 and DMAC1 are kept too
[F.022304-20, U], XFER stays 1 and channel 5 keeps reading a ring the new image is about to overwrite → arbitrary data at full scale into the
DAC until the new image stops it [D]. Because no reset-cause register exists ([B6.00.01 No reset-cause register: the cause is inferred, and "unknown" is accepted](../../startup/08-boot-choice/01-no-cause-register.md)), the new image cannot know whether that
happened, so the stop is unconditional at every entry: silence, DMAC1 channel 5 disabled, XFER = 0, SOFTRST0[4] = 1, and the panic path does
the same before it requests the reset [D]. Today the first stage's DMAC1 reset bounds the arbitrary-data window to the time before its
fourth step; after that an inherited XFER = 1 only shifts the underrun value until the player starts [F.A22304-1]. After a power-on or CRU
soft reset the block is idle but **clocked and out of reset** and, after a CRU soft reset, still muxed to its pads; after a watchdog reset it
is idle and its CRU state is unknown [F.022304-20]: the start stage gates it and holds it in reset again either way.

**D6. DMA-progress check.** A stray XFER = 0 stops SCLK/LRCK mid-frame; the FIFO stops draining, the DMA stalls, and **no underrun flag
sets** (TXUI needs SCLK) [D; F.022304-19]. So TXUI polling cannot see it; the DMA position can: if the channel's source address has not
advanced for more than two ring blocks, the stream is stalled → restart it. Cost: 2 APB loads (SAR + XFER readback) ≈ 0.16 µs at pclk 25
(≈ 0.11 µs at pclk 36) per 10 ms [D]. Neither stock nor today's code has it (**MUNIX, not fixed**).

**D7. Back-powering.** Driving SCLK/LRCK/SDO into an unpowered DAC pushes current through its input clamps into its rail (law
[A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../../physics/04-buses-and-signals/09-back-powering.md)) [D, general CMOS]. Hence I2S stopped and pins low before GPIO2_2 cuts the DAC's power, and I2S never started with the
DAC off (stock's exit order F.022304-11 already does this).

**D8. How long LRCK must outlive the DAC's power-down request.** The DAC completes its power-down only with its clocks running and
reports PDN_DONE [F.A22304-2]; stopping LRCK earlier leaves it half-down (a later start may find it in a bad state). The measured times are
87-107 ms at every rate (≤ 95.4 ms from −40 dB, 107.4 ms from −20 dB), so a single bound must cover **≈ 107 ms**; anything longer is margin
[D]. The player's earlier bound (≈ 80 ms + I2C time) did not cover the 87-107 ms reliably, and at 176.4 kHz the divider error of munix@8e4d7b4
(fixed in munix@f475d31) stretched the power-down (272.5 ms in a first run); the DAC driver's 300 ms bound covers both, and the player's own bound is 400 polls of 1 ms since 9b1920e [D from F.A22304-2]
(**MUNIX, fixed in main (9b1920e)**).
The I2S side cost: MCLK/SCLK/LRCK running
≈ 0.1 s longer per power-down (up to the bound, 0.3 s with a 300 ms margin bound).

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022304-1 | **Start (I2S1)**, forced by the XFER gate, the SCLK-domain CLR, silent lost stores and the empty-FIFO underrun: (1) output silenced and XFER = 0 confirmed by readback; (2) PLL family + CLKSEL3 + MODE_CON[5] ([A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md)); CLKGATE1[0,3] + CLKGATE8[2] on, CLKGATE1[2] off; (3) release SOFTRST0[4] (pulse it on the first start after boot); (4) CLR = 1, poll ≤ 1 ms; (5) TXCR, CKR ([A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) R.022302-1/2), TXCR read back non-zero; (6) INTCR = TXUIC \| TXUIE; (7) zero-filled ring, DMAC1 channel armed (TXDR fixed, 32-bit, burst 8, request 2, LLI ring, highest DMAC1 priority); (8) DMACR = TDE \| TDL, wait ≥ 0.1 ms; (9) clear TXUI, XFER = 1, DSB; (10) un-silence only after the DAC reports a clean clock | D2, D3, F.022304-1/22 | 0 · ~200 B · ≈ 20 APB accesses + 0.1 ms per start · 0 | underrun at start, clicks, configuring a dead clock | WORKING | C1.01.19 Sound port (I2S1), [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) |
| R.022304-2 | **Stop (I2S1)**, forced by the level request and the in-flight burst: (1) ramp to zero and silence; (2) DMACR.TDE = 0; (3) DMA channel suspend → drain → disable, bounded; (4) XFER = 0 (after PDN_DONE if the DAC is going down, R.022304-12); (5) CLR, poll ≤ 1 ms; DMACR = 0; (6) long idle: SOFTRST0[4] = 1, gates off, PLL per [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) | D1, F.022304-2 | 0 · ~100 B · ≤ 2 ms bounded waits · 0 | stale words into a cleared FIFO (old audio or swap at the next start) | WORKING | C7.06.02 Rate switching: the sequence and its floor, C1.01.19 Sound port (I2S1) |
| R.022304-3 | CLR needs the SCLK-domain clock: a CLR that does not self-clear within 1 ms aborts the start with an error ("no SCLK-domain clock") | D2(b) | 0 · ~12 B · ≤ 1 ms once · 0 | a stream configured on a dead clock; silent stall | WORKING | C1.01.19 Sound port (I2S1) |
| R.022304-4 | A core-only reset may leave I2S1 and DMAC1 running and the cause is not knowable: every image's first instructions and the panic path, before anything else audio-related, silence, disable DMAC1 channel 5, set XFER = 0 and SOFTRST0[4] = 1; the start stage then gates the I2S0/I2S1 clocks (CLKGATE1[0..6], CLKGATE8[1,2]) | D5, F.022304-20/21, F.A22304-1 | 0 · ~32 B · ≈ 6 APB stores per entry · 0 | full-scale garbage into the DAC after a core-only reset | WORKING (C-2 for the silencing line) | [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md), C10.00.02 Silence first |
| R.022304-5 | The DAC needs no MCLK and GPIO1_0 has a board role: the I2S driver claims only GPIO1_1..1_3 (mux mask 0x00FC); GPIO1_0 is never muxed to I2S1A_CLK and `clk_i2s1_out` (CLKGATE1[2]) stays gated | D4, F.022304-15..18 | 0 · 0 · 0 · saves 1.2-4 mW (pin) + the branch's toggling | 1.2-4 mW, an RF emitter near the audio parts, a fight with the pin's board role | WORKING; U8 | C4.02.03 MCLK and I2S pins |
| R.022304-6 | A stray XFER = 0 stops SCLK and sets no flag (D6): every 10 ms while a stream runs, channel 5's source address must have advanced within two ring blocks and XFER must read 1; otherwise restart the stream (stop → start) and count it | D6, F.022304-19 | ~8 B · ~60 B · 2 APB loads per 10 ms (≈ 0.16 µs at pclk 25) · 0 | a stray XFER = 0 silences audio for good (**MUNIX, not fixed**) | WORKING | C7.02.05 The play position: who reads it and how long it stays valid, C10.05.03 Configuration scrubbing |
| R.022304-7 | Clock-chain changes under a running port glitch the frame: PLL, CLKSEL3, MODE_CON[5] change only between a completed stop and the next start; a rate change is always silence → stop → re-clock → start | F.022304-23, [A2.23.02 I2S framing, formats and the clock chain (MCLK → SCLK → LRCK)](02-framing-and-formats.md) D6 | 0 · 0 · 19-24 ms per re-clock (today) · 0 | clicks and wrong pitch until restart | WORKING | C7.06.02 Rate switching: the sequence and its floor |
| R.022304-8 | Driving an unpowered DAC back-powers its VL rail (D7): I2S1 never runs while the DAC is unpowered (GPIO2_2 = 0); before DAC power-down the I2S is stopped and its pins are driven low or left as inputs, never push-pull high | D7, F.022304-11/18 | 0 · 0 · 0 · 0 | back-powering the DAC's VL rail; clamp current | WORKING | [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md), [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md) |
| R.022304-9 | The soft reset ids are per block: the stop path resets the block it stopped (SOFTRST0[4] for I2S1), never I2S0 | F.022304-8 | 0 · 0 · 0 · 0 | the stopped block keeps its state; the other block is disturbed | SETTLED (forced by F.022301-13) | [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) |
| R.022304-10 | In USB DAC mode the USB-audio chip feeds the DAC: I2S1 stopped, its clocks gated and its pins idle (inputs or low) | F.022304-10/25 | 0 · ~16 B · 0 · saves the I2S clocks | SoC and USB-audio path both drive the DAC | WORKING; U8 | [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) |
| R.022304-11 | Every wait here depends on a clock or a peer that can be dead: every wait has a bound (CLR ≤ 1 ms, DMA drain bounded, PLL lock per [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md), DAC power-down ≤ 300 ms) | D1, D2, D8 | 0 · a timer read per loop · 0 · 0 | a hung driver | WORKING | C1.01.19 Sound port (I2S1) |
| R.022304-12 | The DAC finishes its power-down only with LRCK running (D8): after PDN_HP is set the I2S keeps running until PDN_DONE or a bound that covers ≈ 107 ms (PDN_DONE from −20 dB; a longer bound, e.g. 300 ms, is margin), then stops | D8, F.A22304-2 | 0 · 0 · ≈ 0.1 s of I2S clocks per power-down (up to the bound) · ≈ 0.1 s of audio-clock current | the DAC left half-down; a later start finds it in a bad state | WORKING | [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md), C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022304-1 | Rate change while running | clicks and wrong pitch until restart; always silence → stop → re-clock → start (R.022304-7) | — |
| E.022304-2 | PLL re-lock incomplete when XFER goes to 1 | wrong/unstable SCLK for the first ms; the DAC may flag: wait ≥ the lock bound before XFER | T.08.003-W |
| E.022304-3 | DAC unpowered (GPIO2_2 = 0) while the I2S drives | never (R.022304-8) | T.01.410-C |
| E.022304-4 | USB DAC mode | I2S1 stopped, pins idle (R.022304-10) | — |
| E.022304-5 | CLR never self-clears | timeout → error, do not start (R.022304-3) | T.A2.659-W |
| E.022304-6 | USB power arrives | nothing on the I2S; the player pauses | — |
| E.022304-7 | Stray XFER = 0 by an app or bug | progress check restarts (R.022304-6) | — |
| E.022304-8 | Core-only reset while playing | I2S/DMA may continue into overwritten memory [U]: silence and stop first thing at boot and in the panic path (R.022304-4) | T.02.009-W |
| E.022304-9 | Watchdog or CRU reset while playing | I2S registers reset; the DAC sees clocks stop abruptly (pop from the DAC/amp side, [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../../board/02-rt6863-amplifier/03-pops-and-sequencing.md)); nothing possible after the fact; the silencing line's reset default must be safe (GPIO2_1's default [U]); after a watchdog reset the CRU state is [U] | T.02.010-W |
| E.022304-10 | Stop while a DMA burst is in flight | the burst completes into the FIFO; the channel drain in step (3) waits for it; CLR afterwards discards it (if CLR flushes) | T.A2.659-W |
| E.022304-11 | First start after boot | SOFTRST0[4] pulsed once for a known register state; stock's 48 kHz 100 ms warm-up is not copied without a reason ([A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md)) | — |
| E.022304-12 | Power-off while 176.4 kHz plays | keep the I2S running until PDN_DONE, 86.9 ms as at the other rates once the I2S clock is right (R.022304-12) | REC:T22 |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022304-1 | No MCLK on the pin: GPIO1_0 not muxed, CLKGATE1[2] gated | 1.2-2.7 mW (10 pF) or 1.8-4.0 mW (15 pF) ≈ 0.4-1.2 mA; removes an 11-25 MHz square wave from a line thought to be a charger enable | 0 · 1 gate call · 0 · gain | high (the DAC plays without it [M REC:T24]) | T.01.417-B confirms current and clean audio | adopted (pin half done today): C4.02.03 MCLK and I2S pins |
| O.022304-2 | Pre-fill wait 0.1 ms instead of 1-20 ms (today) / 80 ms (stock) | 1-20 ms off every start and re-clock | 0 · 0 · 0 · 0 | high | — | adopted: C7.06.02 Rate switching: the sequence and its floor |
| O.022304-3 | Keep I2S1 running between tracks of the same rate, sending zeros when idle | no 80 ms restart, no start click; part of gapless (C7.07.01 Gapless: definition, timing condition and proof of sample exactness) | 0 · 0 · 0 · DAC and I2S clocks stay on during pauses (~mW): stop after a hold time | high | — | adopted: C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier, C4.02.09 Analog hold (today's pause already keeps DMA and I2S running) |
| O.022304-4 | Skip SOFTRST pulses on re-clock within a session (register state is known) | a few APB stores and the reset settling | must still pulse after boot and after any fault | medium | readback of the config registers | open: C1.01.19 Sound port (I2S1) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022304-1 | stream running | `XFER.TXS` = 0 by a stray store: SCLK/LRCK stop mid-frame, the DAC loses its frame clock (NOLRCK), the DMA stalls silently (no TXUI) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | DMA position not advancing > 2 ring blocks; XFER readback | restart the stream | R.022304-6 (≈ 0.16 µs / 10 ms); kernel-only addresses |
| C.022304-2 | stream start | `XFER.TXS` = 1 without DMA/data: immediate underrun, SDO shifts the underrun value (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | TXUI | restart properly | XFER only from the driver after DMA armed and FIFO pre-filled (R.022304-1) |
| C.022304-3 | frame in flight | `CLR.TXC` = 1 while running: TX logic reset mid-frame, a cut frame and a click; FIFO content fate unknown [U] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | TXUI / by ear; no readback possible (self-clearing) | restart | confinement only |
| C.022304-4 | whole register set | `CRU_SOFTRST0[4]` = 1: I2S1 registers to reset (TXCR VDW 16, CKR master MDIV 7 TSD 32 fs, XFER 0): output stops, DMA stalls (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | XFER/CKR readback | re-init + start | write-masked (only a deliberate wrong write); CRU kernel-only |
| C.022304-5 | MCLK | `CRU_CLKGATE1[3]` (clk_i2s1) or [0] (src) = 1: SCLK/LRCK freeze at their level, the DAC loses clocks; CLR would never complete (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | CLR timeout; DMA progress | ungate + restart | CRU kernel-only ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)) |
| C.022304-6 | FIFO content at the next start | stale words pushed after CLR by today's stop order (D1) (**MUNIX, not fixed**) | old audio / swap heard at start | restart | R.022304-2 |
| C.022304-7 | DAC state | LRCK stopped before PDN_DONE (D8) | the DAC's status at the next start | DAC power cycle and re-init | R.022304-12 |

## 8. Protection and security
Reach as in [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) § 8 (core-B code is the weakest path; no MPU). The start/stop controls are the cheapest DoS: one store of
XFER = 0 silences playback (F.022304-19) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the defence is the kernel-only rule plus the progress check (detection + automatic recovery, ≈ 0.16 µs /
10 ms). The core-only-reset hazard (D5) is a fault, not an attack, but a hostile kernel-level bug could use it to put arbitrary RAM on the
DAC: the entry stop (R.022304-4) bounds it to the time between reset and the first instructions. Persistence: none in the SoC; a DAC left
half-down (C.022304-7) lasts until its next power cycle. Lasting harm through pins: GPIO1_0's board role is unknown
(C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good); not driving it removes that surface (R.022304-5). Residual: core-B code and kernel bugs.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022304-1 | T.A2.659-W (trial image): XFER = 0, CPU-write 10 words to TXDR, read TFL, CLR = 1, read TFL | 10, then 0 (CLR flushes) | 10 then 10 (CLR keeps the FIFO) | D1 step (5), E.022304-10 |
| Q.022304-2 | T.01.417-B: 10 min of 96 kHz playback with CLKGATE1[2] gated and GPIO1_0 left as its board owner sets it, USB meter, vs the same with MCLK out | ≥ 0.3 mA lower, no port error | < 0.1 mA difference or any port error | R.022304-5, O.022304-1 |
| Q.022304-3 | T.02.009-W (reset family of [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md)): play a tone (headphones off-head, low volume), trigger SYSRESETREQ into an image that never touches audio, read XFER at entry | XFER = 0 and silence (reset) — or [U] | XFER = 1 and sound continues (core-only reset: the entry stop is mandatory) | F.022304-20, R.022304-4 urgency |
| Q.022304-4 | T.A2.660-W: DMACR.TDE = 1, FIFO empty, XFER = 0, watch the DMAC1 channel's progress | the channel fills 32 words and then waits (request follows TFL, not XFER) [D] | no transfer at all (request gated by XFER) | D1 |
| Q.022304-5 | T.01.410-C: continuity SoC GPIO1_1..1_3 → U9 → DAC | a translator between them | direct connection or series resistors | R.022304-8 strength; F.022304-18 |

## 10. Cross-links
- Up: [A2.23.01 I2S block (I2S0 / I2S1)](01-block.md) — registers, CLR, XFER; [A2.23.03 I2S FIFO thresholds, DMA request and the FIFO deadline](03-fifo-thresholds.md) — the request level; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — gates, SOFTRST0;
  [A2.00.11 Init and teardown orders the hardware forces](../00-overview/11-init-and-teardown-orders.md) — chip-wide orders; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) — what each reset keeps; [A2.08.07 DMA after a CPU reset: stop the masters first](../08-dmac/07-dma-after-cpu-reset.md);
  [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](../06-grf/03-pin-ownership-56-pins.md); [A3.00.08 Voltage domains, level translation and back-powering](../../board/00-board/08-voltage-domains.md); [A1.04.09 Back-powering: current through ESD diodes into an unpowered chip](../../physics/04-buses-and-signals/09-back-powering.md).
- Down: C7.06.02 Rate switching: the sequence and its floor — ramps and the rate switch around these orders; C4.02.03 MCLK and I2S pins — the energy side of GPIO1_0; [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) — the entry stop;
  [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md) — what a planned reset leaves; C10.00.02 Silence first; C1.01.19 Sound port (I2S1) — the driver contract.
- Sideways: [A3.01.04 CS43198: power-up and power-down sequences](../../board/01-cs43198-dac/04-power-sequences.md) — the DAC's side of start and stop, PDN_DONE; [A3.02.02 RT6863: the enable line and the disputed mute line](../../board/02-rt6863-amplifier/02-enable-and-mute-lines.md) and [A3.02.03 RT6863: pops, and its order with the DAC and the mute](../../board/02-rt6863-amplifier/03-pops-and-sequencing.md) — amp lines, pops;
  [A3.03.05 The USB data path: which chip owns D± (GPIO0_14)](../../board/03-alc5686-usb-audio/05-usb-switch-7227.md) — the USB DAC mode switch; C7.06.04 Analog hold: power-up, pause, power-down of the DAC and the amplifier; C7.00.04 Other audio designs taken apart — stock's per-block re-arm taken apart;
  [A2.24.02 The ACODEC audio PLL: I2S1's master clock](../24-acodec/02-audio-pll.md) — PLL programming inside the start.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch13 fig. 13-11 (p. 278), CLR; ch3 fig. 3-5, § 3.8, pp. 37-52 (gate/reset values), § 3.10.3 (global soft reset).
- RK-DS-1.8 — table 2-2 (IO domains) ([V prelim]).
- CS43198-DS — tables 1-1, 3-2; power-down sequence.
- STOCK-V1.7.8 — I2S set-up, configuration, rate, DMA start, stop and de-init routines; USB DAC mode entry; audio exit order.
- MUNIX@8e4d7b4 — soc/rknanod/i2s/i2s.c, services/player/player.c, soc/rknanod/dmac/dmac.c, soc/rknanod/first/first.c, soc/rknanod/include/rknanod/pmu.h, arch/armv7m/include/armv7m.h, boards/ap30/board.toml, services/power/plug.c, drivers/cs43198/cs43198.c.
- REC:T22 (2027-01-01), REC:T24 (2026-12-27), REC:M13a, REC:M7b, REC:M10b.
