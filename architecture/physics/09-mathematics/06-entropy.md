# A1.09.06 Entropy: min-entropy, physical sources on the RKNanoD, conditioning and health tests

> A1.09.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** With no TRNG on the chip, where can randomness for a key come from, how much of it is there, and how is it turned into a key that is safe to use?
**Answer.** Keys need **min-entropy** H_min = −log₂ max_x P(x), not Shannon entropy. The preferred source is the installer's operating-system CSPRNG (256 bits
written at install). On the device four physical sources exist, each credited conservatively until measured: the **PVTM ring oscillator** (jitter accumulates as a
random walk, σ_C ≈ κ·√C: 0.5 bit per 5 ms sample), the **power-up state of HIGHRAM1** after a proven cold boot (1 bit per 64 bytes), **flash programming times**
(1 bit per write) and **key-press / wheel timing** (1 bit per event); ADC least significant bits get **0** (kT/C noise is 2-3 % of an LSB; the rest is deterministic
interference). All samples are hashed into a SHA-256 pool; by SP 800-90B vetted conditioning the output counts as full entropy only when the credited input is ≥
output length + 64 bits: **≥ 320 credited bits for a 256-bit key**. Repetition-count and adaptive-proportion tests discard bad batches.
**Status:** WORKING (credits are estimates pending T.01.305-W; every measured figure is one unit at room temperature).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010906-1 | No TRNG, OTP, eFuse, crypto block or unique ID on the chip. (home: [A2.28.01 What the chip lacks for security](../../chip/28-absent-security-hardware/01-what-the-chip-lacks.md)) | [V] (absence in every chapter) | RKNanoD TRM V1.0 chs 1-3 |
| F.010906-2 | Min-entropy H_min = −log₂ max_x P(x) is the measure for keys | [S] | NIST SP 800-90B § 2 |
| F.010906-3 | Vetted conditioning: the output may be treated as full entropy when the credited input min-entropy ≥ output length + 64 bits | [S] | NIST SP 800-90B § 3.1.5 |
| F.010906-4 | Health tests: the Repetition Count Test (cutoff 1 + ⌈20 / H⌉ for a false-alarm rate 2⁻²⁰, H = credited bits per sample) and the Adaptive Proportion Test (window 512 for non-binary samples) | [S] | NIST SP 800-90B § 4.4 |
| F.010906-5 | PVTM: GRF_PVTM_CON0-2 and STATUS0-1 (GRF 0x60-0x70) drive a ring oscillator in pd_core and count its edges during a window of `pvtm_func_cal_cnt` reference cycles; pd_pmu can also be clocked from it in low-power mode. (home: [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../../chip/05-pmu/06-pvtm.md)) | [V] | RKNanoD TRM V1.0 ch4 (GRF register summary, GRF_PVTM_CON0..STATUS1), ch5 |
| F.010906-6 | A free-running ring oscillator has random jitter from thermal (white) and flicker (1/f) noise; for white jitter with relative deviation κ = σ_T/T the error after N periods has deviation κ·T·√N; κ is typically ~10⁻³ for small CMOS rings; κ and f_ro of this part are unknown | [S] · [U] κ, f_ro | Baudet, Lubicz, Micolod, Tassiaux, J. Cryptology 24(2), 2011 |
| F.010906-7 | SARADC: 10-bit with C_IN ≈ 1 pF; the TRM says 8 channels but the datasheet gives the input range only for CH[2:0] and IO type A only for AIN[2:0], so channels 2-7 are functionally [U]; only ADC0/ADC1 have been used; the reference (supply or 2.5 V) and its range (0.5-0.99 × vs 0.2-0.9 × AVDD) conflict between documents. Battery LSB ≈ 4.88 mV with the stock scale. (home: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md), [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../../chip/13-saradc/03-channels.md)) | [V] · [V prelim] · [U] AIN3-7 | RKNanoD TRM V1.0 ch17; RKNanoD DS V1.8 t2-8, t3-2, t3-6; [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md) |
| F.010906-8 | Flash write times: single-sector writes to a microSD card 1.7 ms average, up to 14 ms; the internal SD NAND commits 94.6-95.3 ms about 1 write in 19; a 24 MHz counter resolves thousands of ticks of that spread | [M REC:T25, REC:M12b, one unit, one card, room temperature] | REC:T25; REC:M12b |
| F.010906-9 | HIGHRAM1 is not touched by the mask ROM or the loader; PD_HIGH is on at entry; an assumed 1 % of noisy cells gives a credit of 1 bit per 64 B. (home: [A1.02.05 SRAM power-up state and data remanence](../02-memory-physics/05-sram-power-up-state-and-remanence.md)) | [S] loader notes · [D] credit | AP30 loader notes; [A1.02.05 SRAM power-up state and data remanence](../02-memory-physics/05-sram-power-up-state-and-remanence.md) |
| F.010906-10 | Human motor timing varies by tens of ms; munix@8e4d7b4 samples the key ladder every 1 ms while a key is down or was within 200 ms, every 10 ms at rest; the wheel is sampled at 10 kHz during activity | [S] motor timing · [V] code | human-factors texts; munix@8e4d7b4 services/input/input.c:395-411, services/input/include/munix/input.h:25 |
| F.010906-11 | A portable SHA-256 is linked; its state is 104 B | [V] | munix@8e4d7b4 services/apps/sha256.c, services/apps/include/munix/sha256.h |
| F.010906-12 | Not entropy: the card's CID (public, sent as the USB serial), the RTC time, battery-voltage trends, the file system's contents | [D] | § 3.6 |
| F.A10906-1 | kT/C noise of a 1 pF sampling capacitor at 298 K: √(kT/C) ≈ 64 µV rms | [D] | § 3.3 |

## 3. Derivation

### 3.1 Why min-entropy
**Statement.** A key's strength against guessing is set by its most likely value.
**Sketch [D; SP 800-90B].** An attacker guesses the most likely outputs first; the chance of success with one guess is max_x P(x) = 2^(−H_min). Shannon entropy
averages over outcomes and can be large while one outcome is likely; min-entropy is the worst case. Every credit below is a min-entropy estimate.

### 3.2 PVTM ring-oscillator jitter
**Statement.** A count of C ring periods has a random component of deviation σ_C ≈ κ·√C; with C = 10⁶, H_min ≈ 1.3 bits per sample; C = 10⁷, ≈ 3.0 bits.
**Derivation [D from F.010906-6].** White period jitter accumulates as a random walk: after N periods the timing error has deviation κT√N. In a window T_w the count
C ≈ f_ro·T_w varies with σ_C ≈ κ·√C. For a Gaussian of deviation σ ≥ 1 rounded to integers, max P ≈ 1/(σ√(2π)), so H_min ≈ log₂(σ√(2π)). With κ = 10⁻³: C = 10⁶
(a 5 ms window if f_ro = 200 MHz) → σ_C ≈ 1 → H_min ≈ log₂ 2.51 ≈ **1.3 bits**; C = 10⁷ → σ_C ≈ 3.2 → H_min ≈ **3.0 bits**. ∎ *Conditions:* white jitter dominates;
κ and f_ro as assumed (both [U]). Slow drift with temperature and supply is not entropy: use the **difference of consecutive counts**. Flicker noise correlates
successive samples (credits must not assume independence). **Influence:** supply noise from periodic digital activity can pull the ring (injection locking), making
counts more regular; an attacker needs K7 access to the supply. **Credit until measured: 0.5 bit per 5 ms sample** → 256 credited bits need 512 samples ≈ 2.6 s,
once per device.

### 3.3 SARADC LSBs: no credit
**Statement.** The ADC's LSB flicker is not thermal entropy.
**Derivation [D].** The sampled thermal noise of the ADC's input is kT/C = √(1.38 × 10⁻²³ × 298 / 10⁻¹²) ≈ **64 µV rms** (F.A10906-1), against an input-referred LSB of
2.44 mV (2.5 V reference) or 3.22 mV (3.3 V reference): **2-3 % of an LSB**. (The source resistance's own noise, √(4kTRB) for 100 kΩ over 1 MHz ≈ 41 µV, is of the
same order.) The flicker seen in practice comes from comparator noise, reference ripple and digital interference: partly deterministic, correlated with CPU and DAC
activity. ∎ **Credit 0** (mix it in, never count it). *Condition for using a spare input as a noise source:* channels 2-7 may not convert at all (F.010906-7), so any
boot-time seed that relies on a floating spare channel rests on T.03.025-W first.

### 3.4 Flash programming times and key timing
**Flash [D].** ISPP needs a variable number of pulses per page depending on each cell's state and history; the FTL adds garbage collection and levelling at times the
host does not control ([A1.02.06 NAND cells: charge storage, program and erase](../02-memory-physics/06-nand-cells.md) § 3.2). Timed with a 24 MHz counter the spread covers thousands of ticks (F.010906-8). Partly deterministic (the FTL's state
machine), unobservable from outside except by K7. **Credit 1 bit per write** (timed at the block layer's completion point).
**Key presses [D].** Human timing σ of tens of ms, quantised by the 10 ms idle scan for a press edge and by the 1 ms active scan for the release (F.010906-10): σ/q ≈
2-5 steps for the press → ≈ 1.5-2.5 bits, more for the release; wheel edges are timed finer. **Credit 1 bit per press or wheel step**, from the first boot on.
**Single-point measurements.** Every measured figure here (flash spread, later PVTM counts, SRAM noise) comes from one unit, one card, at room temperature; κ, the
SRAM's noisy-cell fraction and flash timing all move with temperature and age, so a credit measured at room temperature is extrapolated to cold or hot use only by
argument [D], and the health tests of § 3.5 are what catch a source that became regular.

### 3.5 Pool, conditioning and the 320-bit rule
**Statement.** A 256-bit key from the pool is full-entropy once ≥ 320 bits have been credited and every batch passed its health tests.
**Derivation [D from F.010906-3, -4].** Pool = a SHA-256 state (F.010906-11) into which every source's raw samples are hashed, with a credited-bits counter; no
source is trusted alone. Output = SHA-256(pool ‖ counter). By vetted conditioning the output counts as full entropy when the credited input ≥ 256 + 64 = **320 bits**
(≥ 192 for a 128-bit security level). Health tests on PVTM differences and SRAM words: RCT with cutoff 1 + ⌈20/H⌉ (e.g. H = 0.5 → 41 identical samples in a row fail),
APT over windows of 512; a failed test discards the batch and credits nothing. ∎
**When.** The key is created when first needed (e.g. the first library build), not at first boot, so key presses and flash writes have accumulated; if the installer
wrote a key, nothing is harvested.
**Cost [D est].** Pool + credits + health tests + PVTM driver ≈ 100-160 B of kernel code (the tests 40-60 B), run once per device; RAM: the 104 B SHA-256 state;
time ≈ 2.6 s of PVTM sampling at 0.5 bit per 5 ms (overlapped with other work).

### 3.6 What is never entropy
Anything public or settable by an attacker adds no min-entropy against that attacker: the CID is read by any host, the RTC is set by the owner or restored, battery
trends follow the load, the file system is written by whoever writes the card [D]. Mixing them in is harmless; crediting them is not.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010906-1 | The chip has no TRNG (F.010906-1): key material must come from the installer's CSPRNG or from a conditioned pool of physical sources (PVTM differences, cold-boot HIGHRAM1, flash write times, key/wheel timing; ADC LSBs uncredited) with SP 800-90B health tests and ≥ 320 credited bits before a 256-bit key. The sources and the pool: C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits, C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs. | § 3.2-3.5 | RAM 104 B (SHA-256 state) + 8 B counters · code ≈ 100-160 B · cycles ≈ 2,200 per 64 B hashed · battery ≈ 2.6 s awake once per device | a guessable key | WORKING (credits until T.01.305-W) |
| R.010906-2 | Every credit is an estimate from one unit at room temperature (§ 3.4): credits may be replaced only by measurement, and a source whose health test fails gets credit 0 until it passes. The tests: C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs. | § 3.2, § 3.4; F.010906-4 | RAM ≈ 8 B per source (test state) · code ≈ 40-60 B · cycles ≈ 10 per sample · battery 0 | over-credited weak sources | WORKING |
| R.010906-3 | Public or attacker-settable values carry no min-entropy against that attacker (§ 3.6): the CID, the RTC, the file system and battery trends are never credited. The source list: C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits. | § 3.6 | RAM 0 · code 0 · cycles 0 · battery 0 | a predictable key | SETTLED (forced by F.010906-2) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010906-1 | PVTM stuck or absent (health test fails at start) | PVTM credits 0; key creation waits for flash-write and key-press credits; meanwhile files are written untagged and treated as untrusted on the next read | T.01.305-W |
| E.010906-2 | Cold boot misdetected | the repetition test catches only constant patterns; conservative credits and mixing keep the key unpredictable to anyone who did not see the previous RAM | T.01.218-D |
| E.010906-3 | An installer key and an on-device key both present | the installer's wins; never mixed silently (one key per epoch) | — |
| E.010906-4 | A second key or a re-key needed later | fresh SRAM noise by cycling PD_HIGH off ≥ 10 ms while core B is idle | T.01.218-D |
| E.010906-5 | Injection locking of the ring by periodic activity | counts more regular: health tests and differences; keep the window free of periodic bursts where possible | T.01.305-W |
| E.010906-6 | A stack-protector guard needed at boot, before the pool has credits | accept a weak guard (stops accidents only) if the early sources give < 0.1 bit/sample; a spare ADC channel as a source only if it converts (§ 3.3) | T.16.057-W |
| E.010906-7 | Use in the cold (below room temperature) or after ageing | credits measured at room temperature may be high: health tests decide; re-measure at the extremes before raising any credit | T.01.305-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010906-1 | Longer PVTM windows (C = 10⁷) | ≈ 3 bits instead of ≈ 1.3 per sample: fewer samples for 320 bits | RAM 0 · code 0 · cycles 0 · battery: 10× the time per sample (same total time for the same credit if κ holds) | C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits | PENDING T.01.305-W |
| O.010906-2 | Reuse the linked SHA-256 for the pool | no second primitive | RAM 0 · code 0 B of new crypto · cycles 0 extra · battery 0 | C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010906-1 | the key's unpredictability | a source over-credited or planted (a soft reset leaves attacker-written SRAM) | health tests (constant or biased patterns only) | discard the batch; credit 0 | R.010906-1/-2; the cold-boot proof ([A1.02.05 SRAM power-up state and data remanence](../02-memory-physics/05-sram-power-up-state-and-remanence.md)) |

## 8. Protection and security

Who can influence the sources: K7 (supply injection into the ring; cooling for remanence), K3 (planting SRAM content across a soft reset, steering flash timing by its
own writes). None of them gains anything: K3/K6/K7 can read any stored key anyway (C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7); the entropy only has to be unpredictable to K1, K2 and K4, who
cannot reach these physical quantities. The key protects against other writers of the card, nothing more. A key, once made, persists on storage until re-keyed.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Entropy of PVTM, cold HIGHRAM1, flash busy times and ADC LSBs (at room temperature, then cold and warm) | T.01.305-W (see [A1.02.05 SRAM power-up state and data remanence](../02-memory-physics/05-sram-power-up-state-and-remanence.md)) | PVTM ≥ 0.5 bit/sample at 5 ms; HIGHRAM1 ≥ 1 bit / 64 B; flash ≥ 1 bit/write; ADC ≈ 0; PVTM at tens to hundreds of MHz with counts varying by a few LSBs | below credit → lower or drop; a constant count → PVTM not running, credit 0 | R.010906-1 credits |
| Can the stack-protector guard be seeded at boot from SARADC LSBs on a noisy input and TIMER-vs-SysTick jitter? | T.16.057-W: read 1,024 low bits of each; min-entropy estimate (SP 800-90B) | ≥ 0.5 bit per sample | < 0.1 bit → the guard stops accidents only | E.010906-6 |
| Fresh SRAM noise on demand | T.01.218-D (see [A1.02.05 SRAM power-up state and data remanence](../02-memory-physics/05-sram-power-up-state-and-remanence.md)) | fresh noise after PD_HIGH off ≥ 10 ms | the old content survives | E.010906-4 |
| Do the spare ADC channels convert? | T.03.025-W | steady or noisy values per channel | stuck or absent | § 3.3, E.010906-6 |

## 10. Cross-links

- **Up:** [A1.02.05 SRAM power-up state and data remanence](../02-memory-physics/05-sram-power-up-state-and-remanence.md) — SRAM power-up state, remanence and the cold-boot predicate; [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) — ring oscillators and PVTM; [A1.02.06 NAND cells: charge storage, program and erase](../02-memory-physics/06-nand-cells.md) — why NAND programming
  times vary (ISPP); [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md) — the SAR ADC's noise, channels and reference conflicts.
- **Down:** C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits — which sources are used and credited; C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs — the pool and the health tests; C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7 — keys and where they can live.
- **Sideways:** [A1.09.05 Cryptographic primitives: hashes, MACs, signatures and constant time on a cacheless core](05-cryptographic-primitives.md) — SHA-256 as the conditioner and its cost.

## 11. Sources

- NIST SP 800-90B §§ 2, 3.1.5, 4.4; RKNanoD TRM V1.0 ch4 (GRF PVTM registers), ch5, ch17; RKNanoD DS V1.8 t2-8, t3-2, t3-6 (preliminary); REC:T25, REC:M12b;
  munix@8e4d7b4 services/input/input.c, services/input/include/munix/input.h, services/apps/sha256.c, soc/rknanod/include/rknanod/grf.h.
- Secondary: Baudet, Lubicz, Micolod, Tassiaux, J. Cryptology 24(2) 2011; Holcomb et al. 2009 (SRAM power-up state).
