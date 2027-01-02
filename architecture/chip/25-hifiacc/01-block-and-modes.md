# A2.25.01 HIFIACC: the block and its modes

> A2.25.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
HIFIACC (0x0106_0000, PD_HIGH, beside core B) is Rockchip's fixed-point accelerator: a FLAC fixed FIR (order 1-32, coefficients
reversed), an ALAC adaptive FIR (coefficient updates in hardware), APE NN filters (levels 2000-5000), an FFT of 64-1024 points and a
1-1024-term 32×32→64 MAC. The TRM (ch26) gives formulas and a block diagram but **no register list**; every offset comes from the stock
modules or from measurements on a sister player. It is a DMA-fed streaming slave: DMAC2 pushes samples into a 32-word TX FIFO (+0x40) and
pulls results from the RX FIFO (+0xA0) in place; it runs at core B's clock, ≈ 1 MAC per cycle. The FLAC/ALAC filters are exact for orders
3-32 with a 64-bit sum and **wrong for orders 1-2**. It makes order-32 24/192 FLAC playable (decode ~36-41 % of core B at 100 MHz against
~156 % on the CPU, emulator) and APE level 4000 playable at the planned 144 MHz (T-144) (115 % on the CPU) — level 5000 is out of reach of the CPU at any
clock. The block stays in the dispatcher; codec and DSP modules are MUNIX modules that call it through the dispatcher. DMA and
waits: A2.25.02; failures and reset: A2.25.03. Status: semantics from stock + a sister player; device exactness [U].


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022501-1 | Base 0x01060000, 64 KiB window (registers 0x00-0xA0, memories 0x1000-0xBFFF) | [V RK-TRM-1.0 fig. 2-1] + [V stock V1.7.8 layout] | RK-TRM-1.0; STOCK-V1.7.8 |
| F.022501-2 | TRM ch26, pp. 421-423: overview, features, block diagram, formulas; **no register list** | [V (absence)] | RK-TRM-1.0 ch26 |
| F.022501-3 | The IP is Rockchip's in-house "HIFI accelerator" | [V TRM title] | RK-TRM-1.0 ch26 |
| F.022501-4 | On the PD_HIGH AHB (fig. 1-1) next to HIGHRAM0/1, DMAC2 and core B; power domain PD_HIGH (state lost when off). With PD_HIGH off, core-A accesses to HIGHRAM and the mailbox read 0 and stores are lost without a hang (7/7); HIFIACC in the same domain is expected to behave the same; with PD_HIGH on and its clock gated a stall stays possible (A2.25.03 F.022503-7) | [V RK-TRM-1.0 fig. 1-1 p. 16, table 5-1] + [M REC:T35 2027-01-01] + [D same domain] | RK-TRM-1.0; REC:T35 |
| F.022501-5 | One instance: the register layout allows for instances (a stride of 0x3C); an instance 1 would put INTCR at 0x40 (the TX FIFO), INTSR at 0x44, FUNC at 0x48 …; every stock caller passes 0 | [V stock V1.7.8] + [D] | STOCK-V1.7.8 |
| F.022501-6 | TRM functions: FFT/**IFFT** of order 64-1024 in place in two data RAMs with a cos/sin ROM (fig. 26-2), CPU or DMA access; MAC `sum = Σ_{k=1..count} coef(k)·src(k)`, 1-1024 terms, 32×32-bit products, 64-bit result; FLAC fixed-coefficient FIR `y(n) = Σ_{m=0..N−1} h(m)·x(n − m)`, order 1-32, coefficients reversed `H(i) = h(N−1−i)`, CPU or DMA (bursts 2/4/8/16); ALAC FIR with adaptive coefficients ("coef update" loop, fig. 26-3), order 1-32; APE NN filters for levels 2000-5000 (file version < 3990) and 2000-4000 (< 3970), "192 k × 24 bit sample rate under clock 300 MHz" | [V] | RK-TRM-1.0 26.1-26.3 pp. 421-423 |
| F.022501-7 | Interfaces: AHB slave registers, 32 × 32-bit TX and RX FIFOs for the streaming filters, a DMA handshake (DMAC2 requests 0 = hifi rx, 1 = hifi tx), one interrupt line (IRQ 34) | [V] | RK-TRM-1.0 26.2, tables 2-1, 2-2 |
| F.022501-8 | Register map (derived; the TRM has none): 0x000 DMACR (stock writes 0x01080108 once per stream; its meaning — probably TX/RX DMA enables and watermarks of 8 — is a reading); 0x004 INTCR (stock 0x00830083 at stream start; **bit 15 = enable the "function done" flag**, set before each block, cleared after); 0x008 INTSR (**bit 15 = block done**, reads 1 only while INTCR[15] = 1; bit 0 = TX FIFO room for 8; bit 16 = 8 results ready in CPU-fed mode); 0x00C FUNC (31:29 function: 0 APE X, 1 APE Y, 2 FFT, 3 ALAC, 4 MAC, 5 FLAC; 27:15 length n, 13 bits ≤ 8191; 1:0 = 3 start; written without then with the start bits); 0x010 CLR (stock writes 3 once per stream); 0x020 APECFG (bit 31 = file version ≥ 3980; level words 2000 0x040b0000, 3000 0x100b0000, 4000 0x280ad000, 5000 0x440bdf00; bit 21 = filter memory reset); 0x024 FFTCFG (31:29 size 64 → 0 … 1024 → 4; 27 no scaling; 20 real input); 0x028 ALACCFG (`bps << 24 \| order << 16 \| lpc_quant << 8`); 0x02C FLACCFG (`order << 16 \| shift << 8`); 0x030-0x038 MACCFG / MAC result lo / hi (term count at bit 18); 0x040 TXFIFO (W); 0x0A0 RXFIFO (R); 0x1000 / 0x2000 FFT imag / real (1024 × 32-bit each, in place; reads return one value while FUNC says FFT — write FUNC = 0 first); 0x3000-0x8FFF does not hold written values (probably APE filter state); 0x9000 ALAC coefficients (decoder array order); 0xB000 FLAC coefficients reversed `COEF[k] = qlp[order−1−k]`. Reset values unknown | [V stock V1.7.8: DMACR/INTCR/INTSR bit 15/FUNC/CLR/APECFG/ALACCFG/FLACCFG/FIFOs/0x9000/0xB000 values] + [D readings of DMACR bits] + [S sister-player study: other bits, FFTCFG, MAC, memories] | STOCK-V1.7.8; sister-player study |
| F.022501-9 | FLAC filter semantics: input = `order` warm-up samples then n − order residuals; output y[i] = x[i] for i < order, y[i] = x[i] + ((Σ_{k<order} COEF[k]·y[i−order+k]) >> shift) with a 64-bit sum and arithmetic shift; n ≤ 8191 per run; data through the FIFOs, normally by DMAC2 in place ("each output follows its input") | [V stock V1.7.8 LPC path] + [S sister-player study] | STOCK-V1.7.8 |
| F.022501-10 | Precision: the FLAC and ALAC filters are exact on a sister player for orders 3-32, 16 and 24 bit, coefficient precision 5-15 bits; **orders 1 and 2 are wrong** (it acts as if it had three taps); stock FLAC computes orders 1-2 in software | [S sister-player study] + [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022501-11 | ALAC: the whole adaptive predictor in hardware incl. coefficient updates, exact on a sister player; orders 1-2 wrong; stock uses it only for lpc_quant < 12; Apple's encoder writes orders 4 and 8 | [S sister-player study] + [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022501-12 | APE: stock configuration words per level carry order bits appearing as 16, 32, 64, 256, 1024 taps (field meanings unverified); commonly quoted lengths: level 2000 one 16-tap, 3000 one 64-tap, 4000 256 + 32, 5000 1024 + 256 + 16 filters | [V stock V1.7.8] + [S] | STOCK-V1.7.8 |
| F.022501-13 | **Document conflict (FFT direction):** the TRM names "FFT/IFFT"; the sister-player study found only a forward mode (sizes 64-1024, input bit-reversed, output natural order, result ÷ N unless bit 27, "done well under 1 ms", twiddles "about 14 bits"). Reading used: forward only until an inverse bit is found; the inverse is available through conj(FFT(conj(x))) either way | [V TRM] + [S sister-player study] | RK-TRM-1.0 26.1; T.08.034-W |
| F.022501-14 | MAC: configuration words at +0x30-0x38 are known by position only; **no working sequence is known**; no stock code uses FFT or MAC | [S sister-player study] + [V stock V1.7.8 (absence)] | T.08.034-W |
| F.022501-15 | Clock `hclk_hifiacc` from `hclk_high_pre` (= fclk_cal_core through G4_9), gate **G3_9 = CLKGATE3[9]** (id 0x39) → the accelerator runs at core B's clock; ~1 MAC per cycle on a sister player | [V RK-TRM-1.0 fig. 3-4 p. 23, CLKGATE3 pp. 39-40] + [V stock V1.7.8 gate id 0x39] + [S] | RK-TRM-1.0; STOCK-V1.7.8 |
| F.022501-16 | The TRM's text near fig. 3-4 pairs "hclk_hifiacc" with G7_15, but the drawing shows G3_9 and G7_15 is hclk_vop; the sister-player study used G7_15 (which would gate the display) | [V fig. 3-4 rendered] + [S] | RK-TRM-1.0 fig. 3-4 |
| F.022501-17 | Soft reset SOFTRST2[3] `hifi_srst_sel` (id 0x23), write-masked; reset defaults CLKGATE3[9] = 0 (clock on), SOFTRST2[3] = 0 (not in reset); PD_HIGH on at image entry | [V RK-TRM-1.0 p. 51, reset values] + [M REC:M3] | RK-TRM-1.0; REC:M3 |
| F.022501-18 | Bus cost from core B: an AHB slave on core B's own bus; HIGHRAM loads there take 1.24 cycles at 48 MHz, 2.25 at 200 MHz with the response cycle; a register access is assumed 2-3 cycles [U]. From core A across the bridge: 7.8-9.4 cycles at 48 MHz, 11.8-14.5 at 200 MHz (HIGHRAM rows, same bridge). Core A **can** reach HIFIACC at the same address | [U] + [M REC:T10 rows F1-F4, G1/G2] + [S sister-player study] | REC:T10; test T.A2.547-W |
| F.022501-19 | IRQ 34 `hifiacc_int`, level, active high; no stock module registers it; which NVIC(s) it reaches is not measured; source and clear semantics are unknown | [V RK-TRM-1.0 table 2-1] + [V stock V1.7.8] + [U] | T.A2.548-W |
| F.022501-20 | The TRM's "192 k × 24 bit under clock 300 MHz" for APE sits at the core-B RAM limit (~150 MHz single-cycle, ~300 MHz with the response cycle); under a 1-MAC-per-cycle model, level 5000 at 192 kHz stereo needs 384 k × 1,296 = 498 M MAC/s > 300 M, so either the block does more than one MAC per cycle or the claim covers lower levels | [V RK-TRM-1.0 ch12.3.1] + [D] | RK-TRM-1.0 |
| F.022501-21 | Stock use: 54 register accesses in its FLAC, ALAC and APE modules (APE levels > 1000: APECFG per level and version, the memory-reset bit, the X/Y function per channel); its DSF module registers the DMA helpers only | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022501-22 | Today: FLAC LPC orders 3-32 through a dispatcher service; core A chooses the mode per stream (CPU, accelerator, or VERIFY: both, compared); the service refuses orders < 3 or > 32, shift > 31, n > 65,535 and buffers outside the calling module's memory; passes of ≤ 0xFF8 words; polled with a 30 ms limit; after a failure the accelerator is not used again until the dispatcher restarts and the **frame is lost** (the residuals were overwritten in place); codec modules call the service, never the block | [V munix@8e4d7b4] | MUNIX@8e4d7b4 coreb/exec/hifi.c, coreb/exec/exec.c, coreb/modules/flac/flac.c |
| F.A22501-1 | Emulator measurements of FLAC 24/192 on core B at 100 MHz: order 12 on the CPU ~217 cycles/sample/channel (83 %); order 32 on the CPU ~405 cycles (156 %, does not play); order 32 with the accelerator ~36-41 % decode, 72 % with one EQ band, no gaps, longest step 14.3 ms; at 144 MHz the CPU case is ≈ 108 % | [E emulator] | emulator measurements |

## 3. Derivation
**D1. Passes equal one run.** The FLAC filter is causal with memory `order`: y[i] depends only on x[i] and y[i−order … i−1]. A pass
starting at sample a whose first `order` inputs equal the previous pass's last `order` outputs copies them unchanged (y[i] = x[i] for
i < order), so its internal history equals the single run's at a + order; by induction every later output is identical. ∎ Requires: the
warm-up copy is exact (by the semantics) and the previous pass's outputs are final before the next pass reads them (today's service
programs the next pass only after the output channel finished).

**D2. Cost and break-even.** CPU per sample: N·c_tap + ~6 loop overhead, c_tap ≈ 3.5 cycles (32-bit `MLA` path: load + 2-cycle MLA) or
≈ 7.5 (64-bit `SMLAL` path: two loads + 5-7-cycle SMLAL). HIFIACC: set-up ~25 register writes + N coefficient writes (≈ 60-100 cycles at
2-3 cycles each [U]), then ≈ n·N cycles while DMAC2 streams 2n words; today's service polls meanwhile.

| Case | CPU cycles/sample | HIFIACC polled (cycles/sample) | ratio | HIFIACC overlapped |
|---|---|---|---|---|
| 16-bit, order 8, 32-bit path | 8 × 3.5 + 6 = 34 | ≈ 8 | 4.25× | ≈ 0.05 |
| 16-bit, order 12, 64-bit path (prec 15, side channel) | 12 × 7.5 + 6 = 96 | 12 | 8.0× | ≈ 0.05 |
| 24-bit, order 8 (always 64-bit) | 66 | 8 | 8.25× | ≈ 0.05 |
| 24-bit, order 32 | 246 | 32 | 7.7× | ≈ 0.05 |

Break-even (polled): n·N·(c_tap − 1) > set-up, i.e. n·N > ~40: always true for real blocks (n ≥ 192, N ≥ 3) → **4.25× to 8.25×** faster
when polled [D]. 16-bit/44.1 kHz FLAC costs ~4-7 % of core B on the CPU → saves 2-5 points; 24-bit hi-res saves 10-20 points (the headroom
for EQ at 96-192 kHz) [D]; emulator: 24-bit/96 kHz FLAC 25 % → 10 % of core B [E]; 24/192 order 32: 156 % → ~36-41 % at 100 MHz
[F.A22501-1]. The measured 405 cycles/sample/channel at order 32 exceeds D2's 246 because the emulator's decoder adds residual decoding and
the 64-bit path's real cost [E].

**D3. ALAC CPU cost.** Per sample N products + a sign-LMS update (~4 cycles per tap when the residual ≠ 0): N = 8 → ≈ 28 + 32 + 20
(entropy) ≈ 80 cycles at 16 bit, ~110 at 24 bit; 44.1 kHz stereo **7 %**, 96 kHz/24-bit **~21 %** of core B at 100 MHz; through HIFIACC only
the entropy decode remains (~2-5 %) [D].

**D4. What APE needs.** Per tap per sample ≈ 3.5 (load + MLA, 16-bit) + 3 (load, add/sub, store) ≈ 6.5 cycles [D]. At 44.1 kHz stereo
(88,200 samples/s):

| Level | Taps/sample | CPU cycles/s | Core B at 100 MHz | at 144 MHz (T-144) | at 200 MHz | at 300 MHz |
|---|---|---|---|---|---|---|
| 1000 | 0 | — | ~5-10 % [U] | — | — | — |
| 2000 | 16 | 9.2 M | 9 % | 6 % | 5 % | 3 % |
| 3000 | 64 | 36.7 M | 37 % | 25 % | 18 % | 12 % |
| 4000 | 288 | 165 M | **165 %** | **115 %** | 82.5 % | 55 % |
| 5000 | 1,296 | 743 M | **743 %** | **516 %** | 372 % | 248 % |

So level 4000 does not fit on the CPU at the planned 144 MHz (T-144) and fits only at ≥ 200 MHz with little room for anything else (the stock firmware
decodes at higher core-B clocks); level 5000 is impossible on the CPU at any clock the chip reaches [D]. Through HIFIACC both levels are the
block's own time; whether the block really carries level 5000 at 192 kHz is F.022501-20's open point.

**D5. FFT accuracy.** 14-bit twiddles cap the output at ~75 dB signal-to-error independent of N [D, simulation]; decoding needs ≥ 98 dB
(16-bit) to ≥ 120 dB (24-bit): **not for codecs**. Inverse via forward: IFFT(x) = conj(FFT(conj(x))), 2N negations [D]. A spectrum display
on the CPU (512-point real FFT ≈ 25-30 k cycles × 30/s ≈ 0.9 % of core B at 100 MHz) → the accelerator saves < 1 % while adding sharing with
FLAC: not worth it now [D].

**D6. MAC potential.** A 1024-tap FIR at 44.1 kHz stereo on the CPU = 1,024 × 88,200 × ~8.5 = 768 M cycles/s (impossible); on a 1-MAC/cycle
engine 90 M cycles/s of the block's own time — long linear-phase EQ, measured crossfeed, room correction — if a working sequence is found
(T.08.034-W) [D].

**D7. Why one owner on core B.** On core B's bus (cheapest), read-modify-write registers (FUNC/INTCR/DMACR), the only requests of DMAC2 are
HIFIACC's, one instance shared by FLAC/ALAC/APE/FFT → one serialising owner [D from F.022501-4/-5/-8]. Codec and DSP modules are MUNIX
modules loaded per firmware; they reach the block only through that owner's service.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022501-1 | The FLAC filter is exact only for orders 3-32; orders 1-2, fixed predictors and verbatim subframes need the CPU path | D2, F.022501-10 | ~40 B (order test) · 0 | wrong samples (orders 1-2) | SETTLED (forced by F.022501-10, sister-player measurements) | C7.12.01 accelerator choice policy (default once the device VERIFY passes) |
| R.022501-2 | The ALAC predictor is exact only for orders 3-32 and stock uses it only for lpc_quant < 12; a CPU path is needed for the rest | D3, F.022501-11 | CPU path code [U size] | wrong samples | WORKING (sister-player exactness) | C7.12.01; C7.11 codec modules |
| R.022501-3 | APE level 4000 exceeds core B at 144 MHz and level 5000 at every clock: those levels play only through HIFIACC, and only once its APE semantics are confirmed on the device | D4 | — | 115-743 % of core B | WORKING (T.08.033-W) | C7.12.01; C7.11 codec modules (refuse at open without the block) |
| R.022501-4 | The FFT has ~75 dB accuracy and the MAC has no known sequence | D5, D6 | 0 | a driver and sharing for < 1 % | SETTLED (forced by D5, F.022501-14) | C7.12.01 |
| R.022501-5 | One instance with read-modify-write registers, shared FIFOs and coefficient memories, and DMAC2 as its only master: exactly one owner (the CPU handler's dispatcher) may program it, one stream at a time; modules only call the service | D7 | 0 at run time; a build check that modules import no 0x0106xxxx / 0x0107xxxx address | shared FIFOs/coefficients corrupted; DMAC2 misuse | SETTLED (forced by F.022501-5/-7/-8) | C3.06 dispatcher; C13 builder module-import check |
| R.022501-6 | HIFIACC's clock gate, reset and PD_HIGH power sit in the CRU/PMU, which core B can also write (no MPU); one core (A) must own them | F.022501-15/-17 | 0 | a module gating or resetting any block on the chip (stock allows it) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | SETTLED (forced by the absent MPU and one CRU) | B5.01.04 door op 4 (core-B start/stop incl. HIFIACC/DMAC2 reset) |
| R.022501-7 | Only instance 0 exists; an instance offset writes control words into the data FIFO | F.022501-5 | 0 | control words written into the data FIFO | SETTLED (forced by F.022501-5) | C3.06 |
| R.022501-8 | What a byte or halfword FIFO access does is unknown; only word (32-bit) accesses are defined | E.022501-6 | 0 | one FIFO entry per byte or ignored [U] | WORKING | C3.06 |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022501-1 | order 1-2 subframe | CPU path | — |
| E.022501-2 | order > 32 or shift > 31 | CPU path | — |
| E.022501-3 | two users (FLAC + a visualiser) | the function field overwritten mid-run: single owner | — |
| E.022501-4 | module switch | coefficient/FFT memories keep old data [U whether reset clears]: reset; zero if residual data matters (A2.25.03) | T.A2.549-W |
| E.022501-5 | core A reads HIFIACC for diagnostics | with PD_HIGH off the read returns 0 without a hang (as HIGHRAM, REC:T35); check the "HIGH on" flag first so a 0 is not taken as a value | T.A2.547-W |
| E.022501-6 | unaligned / byte access to the FIFOs | one entry per byte or ignored [U]: word only | — |
| E.022501-7 | FFT data window read while FUNC = FFT | returns one value: write FUNC = 0 first [S] | — |
| E.A22501-1 | the accelerator fails mid-block | today the frame is lost (in-place filtering overwrote the residuals) and the block is off until the dispatcher restarts; the working position is a CPU re-decode from the input ring (C-46) | T.A2.546-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022501-1 | FLAC LPC on HIFIACC by default (orders 3-32) | ~15 points of core B on 24/96 FLAC [E]; order-32 24/192 playable (156 % → ~40 %) → a lower core-B clock or room for EQ | 0 · 0 (built) · −4-8× filter cycles · less core-B energy | medium | T.A2.546-W (device VERIFY) | adopted as the plan, default after the device run: C7.12.01 |
| O.022501-2 | Overlap: the CPU decodes channel 1's residuals while HIFIACC filters channel 0 (stereo subframes independent until decorrelation) | hides the filter (≈ 0.05 cycles/sample) | 0 · ~100 B · start/wait split · 0 | medium (both on HIGHRAM1's one port: contention) | A2.25.02 O.022502-1 | open: C7.12.01 |
| O.022501-3 | ALAC filter on HIFIACC (lpc_quant < 12, orders 3-32) | ALAC CPU share 7-21 % → 2-5 % | [U] | medium | an ALAC decoder; exactness to verify | deferred: C7.11 codec modules |
| O.022501-4 | FFT engine for a spectrum display | "well under 1 ms" per 1024-point FFT [S] | sharing with FLAC | low (< 1 % saved) | a feature needing many FFTs/s | rejected for now (D5) |
| O.022501-5 | MAC for long FIRs (EQ, crossfeed, room correction) | makes 1024-tap filters possible | unknown sequence | low | T.08.034-W | deferred: C7.10 DSP engine |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022501-1 | decoded samples, silently | `FLACCFG`/`ALACCFG`/coefficient memory written during a block; `APECFG` bit 21 / the version bit / the level word wrong (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | only a CPU recompute (VERIFY) or the file MD5 (the FLAC frame CRC-16 covers coded bytes, not decoded samples) | next block | the dispatcher is the only writer; writes only between blocks |
| C.022501-2 | stream semantics | `FUNC` function field changed mid-block (e.g. → FFT) (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | timeout; verify | reset (A2.25.03) | R.022501-5 |
| C.022501-3 | data FIFO | an access with an instance offset | — | reset | R.022501-7 |
| C.022501-4 | nothing persistent | PD_HIGH memories are lost at power off | — | — | — |

## 8. Protection and security
HIFIACC is a **slave**: it cannot reach memory; its master DMAC2 can (A2.25.02 § 8, A2.08.05). Reach to the block: core-B code (trusted,
same bus) and core-A code (the window is reachable from core A) — a core-A app (no MPU) could tamper with a running block → silent
corruption (C.022501-1) (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Containment: software confinement of 0x0106xxxx on core A and the module import check on core B (R.022501-5); no
run-time cost. Weakest path applied to containment: decoder modules are trusted code that reaches every byte, so a decoder bug is the
cheapest path to the block and to everything else (C11). Residual data and covert storage in its memories: A2.25.03 § 8. In stock, core-B
code writes the CRU itself; MUNIX keeps clock/reset on core A (R.022501-6). Surface for hostile files: APE/FLAC/ALAC parameters reach the
block through the decoder; parameters outside the hardware's range go to the CPU path (E.022501-1/-2) (C11.03.01 Audio files). Persistence: none.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022501-1 | T.A2.546-W (device, trial image, VERIFY mode): order-12/32 and 24/96, 24/192 FLAC files | 0 different subframes | any mismatch: CPU only | R.022501-1, O.022501-1 |
| Q.022501-2 | T.08.033-W (device): HIFIACC APE semantics per level | matches a reference NN filter | mismatch: APE ≥ 4000 unsupported at T-144 | R.022501-3 |
| Q.022501-3 | T.A2.547-W (device): core A reads INTSR while core B is idle, and with PD_HIGH off | a value; 0 with PD_HIGH off; no stall | a stall/fault | F.022501-18, E.022501-5 |
| Q.022501-4 | T.A2.548-W (device): enable line 34 on both NVICs with INTCR = 0x00830083, run one FLAC pass, read both ISPRs | pending on core B at block end [U] | never pending (dead line) | F.022501-19 |
| Q.022501-5 | T.08.034-W (device): black-box probing of the MAC sequence and an FFT inverse bit | a working sequence | none found | O.022501-5, F.022501-13 |

## 10. Cross-links
- Up: [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) — PD_HIGH; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE3[9], SOFTRST2[3]; [A2.08.01 DMAC1: six channels, two masters, transfer types](../08-dmac/01-dmac1.md) — DMAC2; [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../02-bus-matrix-and-bridges/04-crossing-cost.md) — T10 rows; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — reads of 0 with PD_HIGH off.
- Down: [A2.25.02 HIFIACC DMA feed and the wait for a block](02-dma-and-wait.md) — how a block runs; [A2.25.03 HIFIACC failure, reset and residue](03-failure-and-reset.md) — what a failure leaves; C7.12.01 Accelerator choice policy (HIFIACC, SYNTH, IMDCT36) — when it is used; C7.11.01 The codec module contract: a decode step that never waits, programs for open and seek — modules call the service; C3.06.01 One kernel, two cores: work reaches a core as a job with a contract — the owner; [B5.01.04 Core-B start, stop and hold (door operation 4)](../../startup/07-door-operations/04-coreb-start-stop-hold.md) — core-B start/stop incl. the accelerator's reset; C1.01.07 DMAC2 and the HIFI accelerator — the contract.
- Sideways: [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md) and [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) — the other core-B accelerators; C11.03.01 Audio files — hostile files.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch26 (pp. 421-423), fig. 1-1, fig. 2-1, fig. 3-4, CLKGATE3 (pp. 39-40), SOFTRST2 (p. 51), ch12.3.1, tables 2-1, 2-2, 5-1.
- MUNIX@8e4d7b4: coreb/exec/hifi.c, coreb/exec/exec.c, coreb/modules/flac/flac.c.
- STOCK-V1.7.8 (FLAC, ALAC, APE, DSF modules).
- REC:T10, REC:M3, REC:T35 (2027-01-01).
- A public study of the sister player with the same SoC (its HIFIACC measurements) [S].
