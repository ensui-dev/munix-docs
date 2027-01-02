# A2.08.02 DMAC2: two channels on the core-B side, HIFIACC use

> A2.08.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question:** what is DMAC2, who may drive it, and how? **Answer:** the same DW_ahb_dmac IP as DMAC1 ([A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md)) with **two channels**, at
0x0107_0000 **inside PD_HIGH** (slave and masters on the PD_HIGH bus, with core B, HIGHRAM0/1 and HIFIACC). Its only request lines are
HIFIACC's (0 rx, 1 tx); its interrupt is **line 40**. Stock's codec modules drive it themselves (and write the CRU for its clock and reset) to stream
HIFIACC passes in place; MUNIX holds it in reset from core A until the CPU handler's dispatcher asks. It reaches HIGHRAM and HIFIACC for certain;
SYSRAM is likely but untested ([A2.08.05 What each DMA controller reaches](05-reachability.md)). Owner: the trusted dispatcher only, never a codec module; clock and reset stay with core A.
Accessing it with PD_HIGH off reads 0 and loses stores (REC:T35, one run, HIGHRAM/mailbox); with PD_HIGH on and its clock gated a stall is possible and open (REC:M3 run 2; not tested by T35). Status: registers and stock use **SETTLED** [V]; SYSRAM reach, line 40 on
core A, decoding of core B's alias at 0 **[U]**; owner rule **WORKING**.

## 2. Facts
**Device results that bound every "stall" statement below: three cases, kept apart.** (1) **Power off:** core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH **off**, also with its clock off, came back 7/7: reads gave 0, stores were lost, no bus fault, no reset, so no hang (REC:T35 2027-01-01, one run). (2) **An APB block with its pclk gated:** a store (I2C0 CLKDIV) was lost silently and the read gave the old value, no stall (REC:T22 2027-01-01, one run); this shows no stall for that APB case only. (3) **The core-B side powered with its clock gated** (PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state (run 2: HIGHRAM stores never completed and the watchdog reset the player); T35 did not test it, so neither T35 nor T22 refutes or supersedes them; open until T.02.284-W / T.A2.111-W / T.B3.020-D. Stalls below are [U] on that footing. The constraint that holds in all three cases: **a missing power-on or clock never shows up as a fault (it looks like zeros, the old value or, in case 3, possibly a stall), so every set-up is proven by reading back a known non-zero or changed value.**

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020802-1 | Base 0x0107_0000, 64 KiB; same chapter and same register layout as DMAC1 (TRM ch8; "x = 0 to 1 for DMAC2" in every channel register; DMAC2 summary) | [V] | TRM-RKNanoD-1.0 fig. 2-1 p. 17, ch8 |
| F.020802-2 | Same IP (DW_ahb_dmac), **2 channels** (n = 2: masks and write enables are bits 9:8 / 1:0, i.e. ChEnReg all-off = 0x0300, Mask all = 0x0300, Clear all = 0x03) | [V] [D] | TRM-RKNanoD-1.0 ch8.1 · from n |
| F.020802-3 | Slave and master interfaces on the **PD_HIGH bus** (fig. 1-1 p. 16); that bus joins PD_LOGIC only through the one async AHB-to-AHB bridge | [V] | — |
| F.020802-4 | Power domain **PD_HIGH**, with core B, HIGHRAM0/1, HIFIACC: present only while the domain is powered and its clocks run; power off loses all state; the PMU's own sequencer resets the domain's blocks at power-up (fig. 5-3) | [V] [M] | TRM-RKNanoD-1.0 table 5-1, fig. 5-3 p. 112 · REC:M3 |
| F.020802-5 | Clock `hclk_high_dma` = CLKGATE4 bit 11 (gate id 0x4B); reset `dma2_srst` = SOFTRST3 bit 7 (reset id 0x37); stock boot R3 = 0x00D4 holds dma2 in reset (with cal_core and async_brg) | [V] | TRM-RKNanoD-1.0 p. 41, 52 |
| F.020802-6 | Accessing DMAC2 registers with PD_HIGH off or its clocks gated: by REC:T35 2027-01-01 (PD_HIGH off, with and without clock: HIGHRAM and mailbox accesses return 0, stores lost, no fault) most likely reads 0 and loses stores; with PD_HIGH on and `hclk_cal_core` gated a stall is possible, open (REC:M3 run 2's HIGHRAM store; not tested by T35). DMAC2 itself was not tested | [M] [D] [U] | REC:M3 run 2 · REC:T35 2027-01-01 |
| F.020802-7 | Register access from core A crosses the PD_LOGIC ↔ PD_HIGH bridge: 6-15 cycles per access measured for RAM across the bridge (core A in HIGHRAM 8-15 cycles) | [M] | REC:T10 |
| F.020802-8 | Requests: 0 = hifi rx (HIFIACC output FIFO → memory), 1 = hifi tx (memory → HIFIACC input FIFO); level, high | [V] | TRM-RKNanoD-1.0 table 2-2 |
| F.020802-9 | Interrupt **line 40** `dma2_int`, level; stock FLAC/ALAC/APE modules register it; whether it reaches core A's NVIC is unknown | [V] [U] | TRM-RKNanoD-1.0 table 2-1 · stock-V1.7.8 · core A |
| F.020802-10 | HIFIACC completion in stock is seen through DMAC2 and register polling: **no** stock module registers IRQ 34 `hifiacc_int` | [V] | stock-V1.7.8 |
| F.020802-11 | Stock core B (its DMA set-up routine, present in every codec module, with a channel table in the module) programs DMAC2 to stream HIFIACC in place: **input channel** memory → HIFIACC input FIFO (+0x40): 32/32 bit, source incrementing, destination fixed, bursts of 8, M→P with DMAC flow control, hardware request 1 on the destination; **output channel** HIFIACC output FIFO (+0xA0) → memory: source fixed, destination incrementing, bursts of 8, P→M, hardware request 0 on the source. Order: input channel programmed first, then output, each enabled as programmed; then wait for the output channel's Tfr (IRQ 40; its handler sets a flag through a per-channel callback) | [V] | stock-V1.7.8 (the core-B HIFI DMA routines) · matches EM §1.5 |
| F.020802-12 | Stock chaining: blocks longer than 0xFF8 (4,088) words are split into LLIs of 0xFF8 words, **0x18 bytes (6 words)** each (SAR, DAR, LLP, CTL low with both LLP enables set, CTL high = count); the channel's own registers get item 0's CTL and LLP; a single block goes directly into the channel registers with LLP = 0. [EM] pitfalls: an unchained block must not rely on an LLI; a chain starts from the item LLP points to | [V] [S] | stock-V1.7.8 (the DMAC2 set-up routine) · EXT-echo-mini-newfw-ETUDE |
| F.020802-13 | Stock buffer addresses are in the shared-map form **0x0103xxxx** (e.g. the FLAC stream buffer at 0x01038948), not core B's low alias at 0; whether DMAC2 also decodes core B's alias at 0 is unknown (a model should accept 0x0100_xxxx-0x0105_xxxx) | [V] [U] | stock-V1.7.8 (core-B FLAC decoder) · alias |
| F.020802-14 | Stock core B manages HIFIACC and DMAC2 itself: FLAC/ALAC/APE/DSF modules write the CRU directly (gates 0x39 HIFIACC [?], 0x4B DMAC2; soft resets 0x23 hifi, 0x37 dma2) via the SDK's core-B gate and soft-reset routines | [V] | stock-V1.7.8 |
| F.020802-15 | Stock core-B MP3 module has DMA-to/from-IMDCT/SYNTH entry points but they are empty in this build: SYNTH and IMDCT36 are fed by CPU stores (neither has a DMAC request line) | [V] | stock-V1.7.8 · TRM-RKNanoD-1.0 table 2-2 |
| F.020802-16 | MUNIX: DMAC2 held in reset (`RST_DMA2`) by core A's `rk_dmac1_init` "until core B's driver lets it go"; HIFIACC and DMAC2 clocked and out of reset only while a mode uses them (`rk_coreb_hifi`) | [V] | munix@8e4d7b4:soc/rknanod/dmac/dmac.c · munix@8e4d7b4:soc/rknanod/coreb/coreb.c |
| F.020802-17 | MUNIX dispatcher (`coreb/exec/hifi.c`): passes of ≤ 4,088 samples (DMAC2 block limit 0xFF8 words), orders 3-32, **polled** with a 30 ms limit per pass; after a timeout the channels are disabled by writing ChEnReg (hifi.c:87) **without suspend/drain** and HIFIACC is not reset (**MUNIX, partly fixed**); `phys` passes any address ≥ 0x0100_0000 unchanged (hifi.c:44-48) and hifi.c itself does not check [s, s + 4n); its only caller does, before the transfer is armed (`svc_hifi_lpc` in coreb/exec/exec.c checks that core B owns the range) **MUNIX, fixed in main (at 8e4d7b4)** | [V] | hifi.c |
| F.020802-18 | Data-path cost of DMA with HIGHRAM endpoints (DMAC1 measured): HIGHRAM0 9.3-10.8, HIGHRAM1 10.4-12 cycles/word at 48 MHz; DMAC2's own cost within PD_HIGH is unmeasured | [M] [U] | REC:M3b · DMAC2 |
| F.020802-19 | A CPU reset of core B does not stop DMAC2 or HIFIACC: a DMA controller is a separate master | [D] | — |
| F.020802-20 | Stock's HIFI DMA handler exit test reads DMAC1's StatusTfr (0x6000_02E8) instead of DMAC2's; dead code in V1.7.8 (DMAC2's vector gets the stock HIFI DMA completion handler); the SDK's memory-to-accelerator DMA routine passes LLI base 0 (no callers). Home [A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](08-quirks-and-stock-bugs.md) | [V] | NOTES:hardware |



## 3. Derivation
**D1. Why DMAC2 needs the same owner rule as DMAC1.** It is the same IP (F.020802-2), so every dangerous field of DMAC1 (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked) exists here;
its masters reach at least all of HIGHRAM, i.e. core B's code, vectors and the dispatcher, and HIFIACC [V/D]; through the bridge they very
likely reach SYSRAM and peripherals too (the PD_HIGH bus has the bridge; core B itself crosses it) [I]. A codec module that can
write 0x0107_xxxx therefore owns core B at least, and probably core A (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**). So only the dispatcher programs DMAC2, every address is checked
before the arm, and the import check keeps modules from referencing 0x0106xxxx / 0x0107xxxx / 0x6xxxxxxx: these two checks are what stand between a parser bug and that. ∎

**D2. Kill must include DMAC2.** Claim: after the kill sequence only core A writes memory. Core B's stores stop with
`cal_core` reset; an in-flight bridge transfer finishes or is abandoned within a few cycles (a model check confirms it cannot hang the bridge).
The remaining writers on B's behalf are the masters B programmed: DMAC2 (and HIFIACC's FIFOs it feeds) run on after a CPU reset
(F.020802-19). Asserting `dma2_srst` (SOFTRST3 bit 7) and the HIFIACC reset (SOFTRST2 bit 3) removes them; a DMAC1 channel B might have
armed (forbidden, [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) R.020801-1) would also need disabling. ∎ Home of the kill proof: C3.07.13 Message passing between the cores, the placement equation, the revocation proof.

**D3. Wait bound for a pass.** A FLAC filter pass of n samples and order N costs ≈ n · N core-B cycles (≈ 1 MAC per cycle) while DMAC2
streams 2n words; e.g. n = 4,096, N = 32 → 131 k cycles = 1.31 ms at 100 MHz (home of the HIFIACC timing: [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md)). The 30 ms
fixed limit is ~23× that worst case: safe as a fallback, but under C-1 a decode handler blocks jobs for the whole wait, so the bound
should be "n samples / measured rate × 2" (a proposal; see C-1). [D]

**D4. Why a timeout must suspend-drain and reset.** Writing ChEnReg = disable on a running channel loses its FIFO contents (TRM: clean
disable = CH_SUSP, then FIFO_EMPTY) [V p. 131]; stale FIFO words or a half-finished HIFIACC function then corrupt the **next** pass. So: CH_SUSP → bounded FIFO_EMPTY poll → disable; then pulse the HIFIACC soft reset and `dma2_srst` (core A, on request) and
rewrite the set-up words. [D]

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020802-1 | DMAC2 reaches at least HIGHRAM (and possibly SYSRAM, F.020802-3) with no privilege check: whoever programs it can overwrite up to 16 KiB per block (BLOCK_TS is 12 bits: 4,095 words of 4 B) anywhere it reaches, and a codec module that can store to it owns that reach (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**); its addresses must be checked before every arm | D1 | validation on core B ≈ 20-50 cycles per arm (R.020802-4) [D] | core-B (and likely system) takeover; memory corruption | SETTLED (forced by F.020802-1..-17, D1-D4) | C1.01.07 DMAC2 and HIFIACC; C3.06 dispatcher |
| R.020802-2 | `hclk_high_dma` and `dma2_srst` sit in the CRU, which has one owner (core A) but which core B can reach without any hardware limit (stock's core B writes the CRU itself, F.020802-14) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)** | F.020802-14 | one mailbox request per toggle (≈ 43 µs cross-core) [D] | two writers on one register block; core B able to gate/reset anything in the CRU (no hardware limit to its bits) | SETTLED (forced by F.020802-1..-17, D1-D4) | B5.01.04 door op 4; C1.01.07 |
| R.020802-3 | After core B is reset, DMAC2 (and any DMAC1 channel core B armed) keeps running until reset or disabled: it can write into memory already reclaimed; the power-off and kill orders that handle this are C3.06.09 (park core B → stop DMA → reset) and C3.06.08 (kill never waits on core B; forced reset, then every DMAC1 channel not owned by a live core-A driver disabled, SFC/EBC re-held, CRU/GRF/PMU re-scrubbed) | D2 | ≈ 4 resets + 1 disable scan of 6 DMAC1 channels per kill/power-off (≈ 30 APB writes) [D] | DMAC2 writes into reclaimed memory | SETTLED C-34 (order: C3.06.09 / C3.06.08; TLA model k20) | C3.06.09 power-off order; C3.06.08 kill (one home) |
| R.020802-4 | One HIFIACC service call makes DMAC2 write [s, s + 4n) with n up to 65,535 words (the service's limit; one FUNC run ≤ 8,191, one DMAC2 block ≤ 4,095, today's passes 4,088); only a check before the arm keeps it inside the caller's slot — the data slot **or** the code slot of the calling module (C-47) | D1; F.020802-17 | 2-4 compares per arm (≈ 5 cycles) · code ≈ 30 B [D] | DMAC2 writes up to 256 KiB (65,535 × 4 B) anywhere it reaches | SETTLED C-47 (data slot or code slot) | C1.01.07 (slot check) |
| R.020802-5 | A DMAC2 channel stopped without CH_SUSP and a drain loses FIFO data; after a failure HIFIACC and DMAC2 keep stale set-up words until reset | D4 | bounded drain (≤ one burst) per stop [D] | next pass corrupted | SETTLED (forced by F.020802-1..-17, D1-D4) | C1.01.07 |
| R.020802-6 | DMAC2's reach into SYSRAM is unverified (T.02.256-W): a SYSRAM address on DMAC2 is an untested path | F.020802-3 | 0 [D] | untested path in the product | WORKING (until T.02.256-W) | C1.01.07 |
| R.020802-7 | DMAC2 lives in PD_HIGH: an access with PD_HIGH off reads 0 and loses stores (no fault: the failure is silent), and one with PD_HIGH on and its clock gated may stall (REC:M3 run 2; open); HIGHRAM traffic of any DMA channel must stop before PD_HIGH goes off | F.020802-6 | one flag check per access path (≈ 2-3 cycles) [D] | silent zeros and lost stores; a possible stall with the clock gated | SETTLED (forced by F.020802-1..-17, D1-D4) | C3.06.09 PD_HIGH guard; B5.01.04 |
| R.020802-8 | DMAC2's line (40) and DMAC1's line (6) may reach both cores: the core that clears the status takes the completion from the other | F.020802-9 | 0 [D] | the wrong core clears completions | SETTLED (forced by F.020802-1..-17, D1-D4) | B3.02.07 interrupts, vectors, debug |
| R.020802-9 | A PD_HIGH power-up resets DMAC2 (the PMU sequencer): its registers come back at reset values | F.020802-4 | ≈ 20 writes per PD_HIGH power-up [D] | stale state re-armed | SETTLED (forced by F.020802-1..-17, D1-D4) | B5.01.04 (re-init after power-up) |
| R.020802-10 | HIFIACC and DMAC2 draw clock power and widen the reachable surface (they can write memory) while clocked and out of reset; HIFIACC's function field is one shared register per call | F.020802-16 | 2 masked CRU stores per mode change [D] | power; function field overwritten mid-run | SETTLED (forced by F.020802-1..-17, D1-D4) | C4.02.07 gate masks; C1.01.07 |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020802-1 | DMAC2 still running after core B's reset | writes into reclaimed memory → R.020802-3 | — |
| E.020802-2 | Access to DMAC2 with PD_HIGH off or `hclk_cal_core` gated | PD_HIGH off: reads 0, stores lost (F.020802-6); PD_HIGH on with the clock gated: possible stall (REC:M3 run 2 ended in a watchdog reset in that state) → R.020802-7 | — |
| E.020802-3 | Pass times out (clock gated, DMAC2 stalled, block wedged) | in-place buffer partly filtered, residuals destroyed → re-decode the frame on the CPU path from the bitstream still in the input buffer | — |
| E.020802-4 | Two users of HIFIACC (FLAC + visualiser) | function field overwritten mid-run → single owner (R.020802-10) | — |
| E.020802-5 | DMAC2 given an address in core B's alias at 0 | unknown whether it decodes → always pass the 0x0100_xxxx form (as stock) | T.02.261-W |
| E.020802-6 | PD_HIGH switched off while DMAC2 runs | stall or bus error; power-off order stops it first | — |
| E.020802-7 | Line 40 reaches core A and core A left it enabled | core A's handler takes core B's completions | T.02.056-W |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020802-1 | DMAC2 for core B's large copies across the bridge (if T.02.256-W passes) | frees core B from bridge-crossing copies (6-10 cycles per access) | validation on core B (R.020802-4), ~20-50 cycles of set-up | medium | T.02.256-W | pending in C3.06 dispatcher (after T.02.256-W) |
| O.020802-2 | Split the HIFIACC service into start / wait and sleep on IRQ 40 (WFI) or do other decode work (the other stereo channel's residuals) instead of polling | hides the filter almost entirely (≈ 0.05 cycles per sample of set-up left) | an asynchronous service; line 40 enabled on core B | medium [D] | C-1 job rule (C3.06.05 open and seek as programs; the job rule while they run) | pending in C7.11 codec modules (asynchronous HIFIACC service) |
| O.020802-3 | DMAC2 in reset whenever HIFIACC is idle | smaller attack surface, fewer live writers, a little power | none | high | — | adopted by C1.01.07 (DMAC2 in reset while HIFIACC idles) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020802-1 | core B's or core A's memory | a DMAC2 buffer address outside the module's data slot: DMAC2 writes the whole transfer wherever it reaches (**MUNIX, fixed in main (at 8e4d7b4)**) | none at run time (silent) | core restart, reclaim; reboot if core A was hit | R.020802-4 |
| C.020802-2 | the next HIFIACC pass | disable without drain, no HIFIACC reset: stale FIFO words / half-finished function | none (FLAC CRC covers coded bytes, not decoded samples) | — | R.020802-5 |
| C.020802-3 | core B's vectors and code (HIGHRAM0 alias at 0) | a linked list built at address 0 by an SDK path with a null LLI base (count > 4,088 words) | crash | core restart | never pass a null LLI pool; dead code in stock ([A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](08-quirks-and-stock-bugs.md)) |
| C.020802-4 | any memory DMAC2 reaches | a buggy or hostile module writes DMAC2 registers directly (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | none at run time (no MPU) | — | build-time import check: modules may not reference 0x0106xxxx / 0x0107xxxx / 0x6xxxxxxx |

## 8. Protection and security
Core B runs decoders fed by hostile files. If code on core B can write DMAC2 (or DMAC1 across the bridge), a parser bug becomes an
arbitrary writer over HIGHRAM (the dispatcher, vectors) and probably SYSRAM [D; E, emulator run] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**). Defences: DMAC2 only in the
dispatcher (R.020802-1), the import check and the address check (C.020802-4, R.020802-4), DMAC2 in reset whenever unused (R.020802-10),
clock/reset with core A (R.020802-2), kill includes DMAC2 (R.020802-3). Residual: a dispatcher bug (TCB); DMAC2's reach of SYSRAM is
assumed **yes** for protection and **no** for design use until T.02.256-W. Core A can stop core B and DMAC2 but cannot prevent a write
while they run.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| DMAC2 reach of SYSRAM: DMAC2 copies 4 KiB HIGHRAM1 → SYSRAM0 and back with a timeout | T.02.256-W | data right, ≈ 200-260 µs at 48 MHz, no error bit | StatusErr, timeout, wrong data | R.020802-6; O.020802-1; severity of C.020802-1 |
| Does DMAC2 decode core B's alias at 0? One-word M2M from HIGHRAM0 alias 0x0000_1000 to HIGHRAM1, compare with 0x0100_1000 (NOTES:specs [?]) | T.02.261-W | error or wrong data (DMAC2 sees the system map, no alias) | the alias works | whether addresses below 0x0100_0000 must also be excluded from DMAC2 windows |
| Does line 40 reach core A? | T.02.056-W ([A2.01.14 Core B: how the second core differs](../01-cortex-m3-cores/14-core-b-differences.md)) | either answer recorded | — | R.020802-8 |
| Tight HIFIACC pass bound (filter time vs n, order, clock) | see [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md) | | | D3 |



## 10. Cross-links
- Up: [A2.08.01 DMAC1: six channels, two masters, transfer types](01-dmac1.md) (the IP and its registers), [A2.00.04 Power domains: VD_PMU, PD_LOGIC, PD_HIGH](../00-overview/04-power-domains.md) (PD_HIGH), [A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md) (PD_HIGH switching), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) (gate 0x4B, reset 0x37), [A2.00.07 DMA request lines](../00-overview/07-dma-request-lines.md) (requests).
- Down: [A2.25.02 HIFIACC DMA feed and the wait for a block](../25-hifiacc/02-dma-and-wait.md) (HIFIACC streaming and wait), [A2.25.03 HIFIACC failure, reset and residue](../25-hifiacc/03-failure-and-reset.md) (HIFIACC failure and reset), C3.06.08 Liveness and kill: the CPU handler watches a core and stops it without its help (liveness and kill), C3.06.09 Power of the second core: the CPU handler owns PD_HIGH; the guard flag (core-B power),
  C1.01.07 DMAC2 and the HIFI accelerator (DMAC2 and HIFIACC service, kernel owner).
- Sideways: [A2.08.05 What each DMA controller reaches](05-reachability.md) (reach), C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked (invariant I), [A2.08.07 DMA after a CPU reset: stop the masters first](07-dma-after-cpu-reset.md) (after CPU reset), [A2.08.08 DMAC quirks, TRM errors, stock bugs and MUNIX findings](08-quirks-and-stock-bugs.md), C3.07.13 Message passing between the cores, the placement equation, the revocation proof (kill proof).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3, REC:T10, stock-V1.7.8, EXT-echo-mini-newfw-ETUDE, munix@8e4d7b4, REC:M3b, REC:T22 2027-01-01, REC:T35 2027-01-01.
