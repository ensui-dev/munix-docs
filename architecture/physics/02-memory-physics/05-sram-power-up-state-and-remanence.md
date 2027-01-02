# A1.02.05 SRAM power-up state and data remanence

> A1.02.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does an SRAM cell contain when power arrives, how long does it keep data when power goes, and what may the kernel do
with either?
**Answer.** At power-up each 6T cell falls to 0 or 1 by the mismatch of its two inverters: strongly mismatched cells always settle the same
way (a **fingerprint**), balanced ones are decided by thermal noise (**true randomness**, a few percent of cells on measured parts).
HIGHRAM1 is touched by neither the boot ROM nor the loader, so after a real power-on its pattern reaches the image: ~1 credited bit per
64 bytes. SRAM keeps data across every soft reset and, after power-off, for a time that grows steeply as temperature falls; a short cut
or a sag can keep it and leave a valid-looking record. So RAM after a reset is **attacker-written input**, a power-on must be
**proven**, keys are zeroised before an intentional reset, and a PUF key store gains nothing.
**Status:** WORKING (entropy credits PENDING T.01.305-W; off time PENDING T.01.218-D).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010205-1 | At power-on each 6T cell settles into 0 or 1 according to its inverters' mismatch; strongly mismatched cells always settle the same way (fingerprint); weakly mismatched ones are decided by thermal noise at that instant; a few percent of cells were noisy on the parts measured | [S] | Holcomb, Burleson, Fu, "Power-up SRAM state as an identifying fingerprint and source of true random numbers", IEEE Trans. Computers 58(9), 2009 |
| F.010205-2 | HIGHRAM1 (0x01020000-0x0105FFFF, 256 KiB) is touched by neither the boot ROM (variables 0x03050000-0x0305005F, stack below 0x03051000) nor the loader (0x03000000-0x03090000) | [S] | the boot ROM and loader RAM use, from the loader dump (in prose) |
| F.010205-3 | PD_HIGH is already on at image entry | [S] | our SoC notes (register read at image entry) |
| F.010205-4 | A clock-gated HIGHRAM bank kept its contents over 1 ms; PD_HIGH off for 10 ms lost all 12 macros | [M REC:M3] | REC:M3 2026-11-25, one unit, room temperature |
| F.010205-5 | SRAM content stays across a soft reset (no reset on RAM cells) [S]; PMU-SRAM was kept over the watchdog reset [M] | [S] + [M REC:M2] | A1.02.01 F.010201-7 (resets act on controllers, not cells); REC:M2 2026-11-25, one unit |
| F.010205-6 | PMU-SRAM is lost at power-off; the external ~8 s Power-hold cut and battery removal clear PMU_SYS_REG3 | [M] | REC:M5b 2026-11-29; device observation 2026-11-18; one unit |
| F.010205-7 | Static RAM keeps data after power-off for a time that grows steeply as temperature falls: from well under a second at room temperature to minutes when cooled, depending on the part | [S] | Skorobogatov, "Low temperature data remanence in static RAM", Univ. of Cambridge TR-536, 2002 |
| F.010205-8 | Holding one value in a cell for a long time skews its power-up preference (transistor ageing, NBTI); weak, could reveal long-held data at power-up | [S] + [U for this part] | SRAM-PUF ageing literature (e.g. Maes et al., PUF ageing studies) |
| F.010205-9 | No OTP, eFuse, TRNG, crypto block or unique ID on the chip | [V absence] | RKNanoD TRM V1.0 block list (ch1) |
| F.010205-10 | Core A loads from HIGHRAM cost 7.76-9.37 cycles at 48 MHz, 11.76-14.51 at 200 MHz (bridge; law home A2.02.04 crossing cost) | [M REC:T10] | REC:T10 2026-12-21 rows F1-F4, one unit |
| F.010205-11 | Switching PD_HIGH costs ≈ 5 µs plus the ≥ 10 ms off time and a core-B reload | [D] from [M] | F.010205-4; A2.05.02 PD_HIGH switching |
| F.010205-12 | Min-entropy H_min = −log₂ max_x P(x) is the measure that matters for keys | [V] | NIST SP 800-90B § 2 |
| F.A10205-1 | A short cut, a flaky-cable dip or a supply sag can reset the SoC while the cells (and PD_PMU) keep their state: remanence (F.010205-7) and the rails' hold-up (A1.08.04) outlast a short interruption. Then a record written before the event may survive intact, or a record written during the sag may be well formed but wrong | [D] from [S] + [M] | F.010205-4, -7; A1.02.10 § 3.6 (brown-out); C10.01.01 brown-out |
| F.A10205-2 | PMU_SYS_REG3 low half = 0 proves only that PD_PMU lost power or saw a power-on-class reset (F.010205-6); a value ≠ 0 does not prove that no power event happened (a sag that reset the SoC but not PD_PMU leaves it) | [D] from [M] | F.010205-6; A2.05.04 SYS_REG boot markers |

## 3. Derivation

### 3.1 Why a cell has a preferred power-up state

**Statement.** The power-up value of a cell is determined by the sign of (mismatch + noise).
**Sketch [D from S].** As VDD ramps, both storage nodes start near 0 V and both inverters are in their high-gain region; the pair is a
regenerative amplifier of the difference between the nodes. The initial difference comes from the inverters' threshold mismatch (fixed per
cell, from manufacturing variation) and from thermal noise (random per power-up). If |mismatch| ≫ σ_noise the cell always resolves the same
way (fingerprint); if |mismatch| ≲ σ_noise the outcome is random each time. **Conditions:** the fraction of noisy cells depends on the
process and on the supply ramp rate [S Holcomb 2009]; long-held values shift the mismatch over time (NBTI ageing, F.010205-8). ∎

### 3.2 HIGHRAM1 as an entropy source: estimate, conditions, cost

**Statement.** After a proven power-on, 16 KiB of HIGHRAM1 yield ~256 credited bits.
**Assumptions.** 1 % of cells noisy with p ≈ 0.5 [U for this part; order of Holcomb's "a few percent"]; noisy cells may be biased, so
min-entropy is lower than the count [D].
**Estimate [D].** 16 KiB = 131,072 bits → ≈ 1,300 noisy bits; credit conservatively **1 bit per 64 bytes → 256 bits per 16 KiB**.
**Conditions.** (1) Only after a power-on: a soft reset leaves the previous content (F.010205-5), which K3 could have planted. (2) A short cut
or a sag can leave old content and even a valid record (F.A10205-1), and REG3 ≠ 0 does not exclude a power event (F.A10205-2): the
absence of a reset record is therefore **not** proof of a power-on. The one cold-boot predicate is B6.00.02's; under any doubt the SRAM
credit is 0 for that boot. (3) Health tests run on the sample in every case (A1.09.06).
**Cost [D].** 16 KiB = 4,096 word loads by core A across the bridge (F.010205-10): 32-38 k cycles at 48 MHz (0.7-0.8 ms), 48-59 k cycles at
200 MHz (0.24-0.30 ms); at T-144 the crossing cost per load is not measured [U].
**Entropy on demand.** Cycling PD_HIGH off ≥ 10 ms and on again resets HIGHRAM's cells (F.010205-4), so a fresh power-up pattern is available
whenever core B is idle, not only at a cold boot; cost ≈ 5 µs switch + 10 ms wait + core-B reload (F.010205-11). Useful for a second key or a
re-key. **Condition:** 10 ms is the measured erase time at room temperature; the minimum off time is T.01.218-D.
**Misdetected power-on.** If a very short cut leaves the previous content, the repetition-count health test catches only a constant pattern;
the credits are conservative and the pool mixes other sources, so a misdetection lowers quality without making the key predictable to a party
that did not see the previous RAM [D].

### 3.3 Remanence: how long data outlives power

**Statement.** Removing power does not erase SRAM at once; removing it long enough and warm enough does.
**Sketch [D from S].** After VDD falls the storage nodes decay through leakage; the cell "remembers" as long as the node difference, when power
returns, still exceeds the mismatch that would otherwise decide the power-up state. Leakage falls roughly exponentially with temperature, so
the retention time rises steeply when cold (F.010205-7). Measured here: 10 ms of PD_HIGH off erased all HIGHRAM macros at room temperature
(F.010205-4); clock gating alone erases nothing (it keeps VDD). ∎
**What would break it.** An undischarged supply rail (decoupling capacitors holding VDD above the retention voltage) can extend remanence far
beyond the cell figure; the required off time depends on the rail's discharge, not only on the cells [D]. The 10 ms figure covers PD_HIGH
only; PMU-SRAM and SYSRAM remanence after a battery cut are [U] (lost after power-off, F.010205-6, timing not measured).

### 3.4 Why a power-up fingerprint is no key store here (PUF rejected)

**Statement.** A key derived from HIGHRAM1's fingerprint gains nothing against the parties who can read any stored key.
**Proof [D].** A fuzzy-extractor key would exist in no sector, so a Rockusb read would not reveal it. But K6 can write, through loader mode, a
firmware that reads HIGHRAM1 right after the next cold boot (ROM and loader don't touch it, F.010205-2) and so recover the fingerprint: cost one
reflash + one power cycle, the same order as reading a device key from MUNIX's area (one Rockusb read; **hardware** (no software can fix it)). By the weakest-path rule the gain is
nil; a fuzzy extractor costs kilobytes (BCH decoding) and needs the chip's raw cell error rate [U]. Rejected. ∎ (General theorem "no storage
hides a key from K3/K6/K7": C11.04.01.)

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010205-1 | After any reset, RAM, PMU-SRAM, PMU_SYS_REG and debug-unit state may hold what the previous image (or a hostile one) left: nothing is trusted because it "survived"; every survivor is checked as input (magic, CRC, bounds) | F.010205-5; § 3.3 | RAM 0 · code: magic + CRC + bounds per surviving record (shared CRC routine) · cycles ≈ 15 per byte of record checked · battery 0 | planted data steers boot (crash records, counters, keys) | SETTLED (forced by F.010205-5) · the choice: C11.01.08 covert channels and remanence; C10.08.01 breadcrumb record |
| R.010205-2 | A power-on is a proven state, never inferred from a missing record: a sag or short cut can keep SRAM and PD_PMU (F.A10205-1, -2). Power-up SRAM counts as entropy only on a proven power-on, health-tested and conservatively credited | § 3.2; F.010205-6, F.A10205-1, -2 | RAM: a 16 KiB window kept unwritten until read · code: health tests (A1.09.06) · cycles 32-59 k per sample (§ 3.2) · battery negligible | planted "noise" credited as entropy; a brown-out counted as an unrecorded crash | WORKING (credits PENDING T.01.305-W) · the choice: B6.00.02 classification (the one cold-boot predicate); C11.04.02 entropy sources; C11.04.03 pool and health tests |
| R.010205-3 | Key material in RAM survives an intentional reset unless erased: it is zeroised before one | F.010205-5, -7 | RAM 0 · code: a zeroise call in the reset path · cycles ≈ 1 store per word of key material (tens of cycles) · battery 0 | a key left for the next image (or a planted one) to read | SETTLED (forced by F.010205-5) · the choice: C11.04.01 keys and where they can live |
| R.010205-4 | Neither SRAM nor flash can be relied on to forget: no secure deletion can be promised; files MUNIX creates are cleared before reuse | FTL keeps old pages (A1.02.09); SRAM remanence § 3.3 | RAM 0 · code 0 · cycles: one clearing write per reused file region · battery: that write's energy | false promises to the owner | SETTLED (forced by F.010205-7, A1.02.09 F.010209-12) · the choice: C11.01.08; C6.09.04 no secure deletion |
| R.010205-5 | An SRAM fingerprint gives no key storage a loader-mode attacker cannot read | § 3.4 | RAM 0 · code 0 (nothing built) · cycles 0 · battery 0 | kilobytes of code for zero gain | SETTLED ([D], forced by F.010205-2) · the choice: C11.04.01 |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010205-1 | Power-on misdetected (very short cut, remanence) | health tests catch only a constant pattern; conservative credit and other sources keep the key unpredictable | T.01.218-D |
| E.010205-2 | Soft reset (watchdog, SYSRESETREQ) before the entropy read | HIGHRAM1 holds the previous content: credit 0 from SRAM this boot | — |
| E.010205-3 | Entropy needed again later (re-key, second key) | cycle PD_HIGH off ≥ 10 ms while core B is idle, read, reload core B | T.01.218-D |
| E.010205-4 | A player cooled (cold-boot attack, K7) | SRAM keeps data for minutes; accepted: K7 has cheaper paths (flash read) | — |
| E.010205-5 | Long-held value imprinted in cells (ageing) | weak; no secret is held long in a fixed location; no rule beyond R.010205-3 | — |
| E.010205-6 | An image reads HIGHRAM1 before core B is started and the macros are still clock-gated by stock defaults | ungate (clock only; content kept) before reading; never read a gated macro (A1.02.01 R.010201-2) | — |
| E.A10205-1 | A brown-out or flaky-cable dip resets the SoC and leaves a valid reset record (or a well-formed wrong one written during the sag) | never counted as a crash on the record alone: an unrecorded reset with no step mark and a low-battery or VBUS-edge stamp in the last record is a power-on class event; the SRAM entropy credit is 0 | T.01.218-D (remanence part) |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010205-1 | Read the 16 KiB HIGHRAM1 sample once at a proven power-on, before core B is loaded | 256 credited bits (entropy, not one of the four units) for 0.24-0.8 ms of core A | RAM: a 16 KiB window unwritten until read (boot-order constraint) · code: the read + health test · cycles 32-59 k · battery negligible | C11.04.02 entropy sources | WORKING [D] (T.01.305-W) |
| O.010205-2 | Have core B read the sample from its own RAM (1.25 cycles/load instead of 7.8-14.5) | cycles ≈ 5 k instead of 32-59 k | RAM 0 · code: a core-B step · cycles: the gain · battery 0; core B must run before the window is overwritten | C11.04.02; B5 core-B start | WORKING [D] |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010205-1 | the entropy pool's quality | stale or planted SRAM content taken as fresh power-up noise | SP 800-90B repetition-count and adaptive-proportion tests (constant patterns only) | discard the batch, credit nothing | R.010205-2; the installer's CSPRNG first |
| C.010205-2 | boot decisions (crash records, counters) | content that survived a soft reset or a sag, written by the previous image (possibly hostile) or during the sag | magic + CRC + bounds on every surviving record | ignore the record | R.010205-1 |

## 8. Protection and security

* **Cold boot on SRAM (K7):** possible in principle (minutes of remanence when cooled, F.010205-7), irrelevant in practice: the weakest path
  for K7 is reading the flash directly.
* **Across soft resets (K3):** a hostile image can leave chosen content in RAM and PMU-SRAM for the next image; every survivor is input
  (R.010205-1). A reset is also how K3 could try to pass planted "power-up noise": the proof of power-on (R.010205-2) and the health tests limit
  that to a lowered credit. **Persistence:** planted RAM content lasts until the next real power-off (and past a short cut).
* **Secrets:** the only secrets MUNIX creates are a device MAC key and its epoch key, if the MAC is chosen (C-42); both live in RAM only while
  used and are zeroised before an intentional reset (R.010205-3). No key store hides a key from K3/K6/K7 (C11.04.01).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Entropy of each source (PVTM, cold HIGHRAM1, flash busy times, ADC LSBs) | T.01.305-W — a read-only image collects (i) 10⁶ consecutive PVTM count differences at three window lengths (incl. `pvtm_func_freq_cnt` for cal_cnt = 24,000), (ii) a 16 KiB HIGHRAM1 snapshot right after each of 20 power-ons (8 s hold between), (iii) 10⁴ internal-flash write busy times in normal settings commits, (iv) 10⁵ SARADC LSBs of the battery channel; the host runs NIST SP 800-90B `ea_non_iid` | PVTM ≥ 0.5 bit/sample at 5 ms; HIGHRAM1 ≥ 1 bit / 64 B across boots; flash ≥ 1 bit/write; ADC near 0 | below credit → lower or drop that credit; PVTM constant → not running, credit 0 | credits in A1.09.06, C11.04.02 |
| How long must PD_HIGH be off to erase HIGHRAM (remanence vs off time)? | T.01.218-D — write a pattern to 16 KiB of HIGHRAM1, switch PD_HIGH off for 0.1, 1, 3, 10 ms (5 runs each), power on, compare Hamming distance to the pattern and to the previous power-up snapshot | pattern gone at 10 ms (as REC:M3); partly kept below ~1 ms [U] | pattern kept at 10 ms → the on-demand path needs a longer off time | E.010205-1, E.010205-3, E.A10205-1; the off time of entropy on demand |

## 10. Cross-links

- **Up:**
  - [A1.02.01 SRAM cell and array](01-sram-cell-and-array.md) — the 6T cell, retention with VDD, resets that act on controllers only.
  - [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](../01-cmos-and-logic/05-power-gating-and-retention.md) — what a domain keeps when gated or switched off.
- **Down:**
  - C11.04.02 Entropy sources: PVTM, controlled HIGHRAM1 power-up, flash busy times, key timing — physics and credits — credits per source, including power-up SRAM.
  - C11.04.03 Pool and health tests: SHA-256 pool, SP 800-90B tests, the credited bits a key needs — the SP 800-90B tests that gate every credit.
  - C11.01.08 Covert channels between apps; data after power-off (remanence) — survivors as input; no secure-deletion promise.
  - C11.04.01 Keys and where they can live: no storage hides a key from K3, K6 or K7 — no storage hides a key from K3/K6/K7.
  - C10.08.01 Breadcrumb record: the reset evidence the kernel writes, two copies in PMU-SRAM — the reset evidence the kernel writes, read as input after a reset.
  - [B6.00.02 Reading the evidence and classifying the last reset](../../startup/08-boot-choice/02-classification.md) — the one cold-boot predicate and the power-on class for brown-outs.
- **Sideways:**
  - [A1.09.06 Entropy: min-entropy, physical sources on the RKNanoD, conditioning and health tests](../09-mathematics/06-entropy.md) — min-entropy, conditioning and the health tests.
  - [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) — the PVTM ring oscillator, the other on-chip noise source.
  - [A1.02.09 Flash translation layers: mapping, merges, write amplification](09-ftl-theory.md) — flash remanence: the FTL keeps old pages until garbage collection.
  - [A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight](10-torn-write-physics.md) — brown-out during a write and the rails' hold-up.

## 11. Sources

- RKNanoD TRM V1.0 ch1 (block list: no OTP, eFuse, TRNG, unique ID).
- Holcomb, Burleson, Fu, IEEE Trans. Computers 58(9) 2009; Skorobogatov, Cambridge TR-536, 2002; NIST SP 800-90B; SRAM-PUF ageing literature.
- Device records: REC:M2, REC:M3 (2026-11-25), REC:M5b (2026-11-29), REC:T10 (2026-12-21); device observation 2026-11-18.
