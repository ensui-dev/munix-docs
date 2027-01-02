# A1.02.06 NAND cells: charge storage, program and erase

> A1.02.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** Why is flash slow to write, written out of place, and tearable, while reads are cheap?
**Answer.** A NAND cell stores a bit as **charge on an insulated gate** that shifts the transistor's threshold voltage (ΔVt = Q / C_CG:
thousands of electrons in a large cell, hundreds in a small one). Charge goes in by **Fowler-Nordheim tunnelling** at ~10 MV/cm from on-chip
15-20 V pumps, as step pulses each followed by a verify (**ISPP**), so program time varies and the page is the program unit; charge comes out
only by erasing a **whole block**. Hence every update goes out of place behind a translation layer, and a cut mid-pulse-train leaves cells at
intermediate thresholds: unreadable or readable either way. SLC reads in ~25 µs, programs in ~200-300 µs, erases in ~2 ms. The AP30's
internal chip is very likely SLC (100,000 P/E with ECC); microSD cards are nearly all TLC/QLC, where programming one page can disturb another.
**Status:** WORKING (textbook physics [S]; our parts [V]/[M] where marked).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010206-1 | A NAND cell is a transistor with a charge store under its control gate; charge Q shifts the threshold, ΔVt = Q / C_CG | [S] | Cai et al., "Error characterization, mitigation and recovery in flash-memory-based SSDs", Proc. IEEE 105(9), 2017 |
| F.010206-2 | With C_CG ≈ 1 fF [U] and ΔVt ≈ 3 V, Q ≈ 19,000 electrons; small (modern) cells hold hundreds | [D] + [S] | § 3.1; Cai 2017 |
| F.010206-3 | Program = Fowler-Nordheim tunnelling at ~10 MV/cm from on-chip charge pumps (~15-20 V), applied as step pulses each followed by a verify (incremental step pulse programming, ISPP) | [S] | Cai 2017 |
| F.010206-4 | Erase only by whole blocks | [S] | Cai 2017; standard NAND |
| F.010206-5 | Generic SLC timings: tR ≈ 25 µs, tPROG ≈ 200-300 µs, tBERS ≈ 2 ms typical | [S] | generic SLC NAND data sheets |
| F.010206-6 | Endurance class: SLC ~60-100 K P/E, pSLC 30 K, MLC 5 K, TLC 3 K | [S rel: SD NAND vendor guide] | MK SD NAND selection guide 2025-04 (a vendor of similar parts; gap: not our vendor) |
| F.010206-7 | TM3F04GUAI (internal SD NAND, 4 Gbit): "P/E cycles with ECC: 100K"; internal ECC enabled after power-up; the sheet does not name the cell type (100 K is an SLC figure [D]) (home: A3.05.01 identity and geometry) | [V] + [D] | TM3FxxxUXX DS V1.5 § 2 p. 1, § 8.1 p. 9 |
| F.010206-8 | TM3F04GUAI sequential read 17 MB/s, write 10 MB/s ("different testing environments can lead to differences"); measured read 19.8 MB/s with DMA | [V] + [M] | TM3FxxxUXX DS V1.5 § 12 p. 16; REC:M6b 2026-11-30, one unit |
| F.010206-9 | Program unit of our chip not stated (the sheet speaks of 512-byte sectors only); 2 KiB pages are usual for SLC with 128 KiB blocks | [V absence] + [S] | TM3FxxxUXX DS V1.5 § 8 p. 9 |
| F.010206-10 | microSD cards are nearly all TLC/QLC today; in MLC/TLC/QLC, programming an upper page can disturb the lower page written earlier on the same word line (paired pages) | [S] + [V] | Zheng et al., "Understanding the robustness of SSDs under power fault", FAST '13 § 2; patent EP2920698B1 |
| F.010206-11 | Fresh or erased flash reads all 0xFF | [M] | full-flash backup read of the internal chip, one unit (erased space reads 0xFF) |
| F.010206-12 | Program time spread seen from the host: single-sector writes 1.7 ms average, up to 14 ms (a 512 GB exFAT microSD card, TLC class, one unit); internal SD NAND 2-sector commit 1.13 ms min, 5-6.5 ms average, 94.6-95.3 ms about 1 in 19 | [M] | REC:T25 2026-12-27; REC:M12b 2026-12-23; one unit each |
| F.010206-13 | Active current: CSD VDD_W_CURR_MAX code 6 (80 mA) [M]; the sheet gives 40 mA typical operating, 100 µA typical standby, automatic sleep (~100 µA) 5 ms after the last command [V] | [M] + [V] | REC:M6a 2026-11-30 (CSD); TM3FxxxUXX DS V1.5 § 2 p. 1, § 8.3 p. 9 |
| F.010206-14 | Power-loss behaviour of the TM3F04 during writes is not stated by the vendor | [V absence] | TM3FxxxUXX DS V1.5 (whole sheet) |
| F.A10206-1 | The sheet's temperature ranges disagree: operation −25 °C to 85 °C in the feature list, suffix "I: −40 ℃~85 ℃" in the part information of TM3F04GUAI | [V, contradictory] | TM3FxxxUXX DS V1.5 § 2 p. 1 vs § 12 p. 16 |

## 3. Derivation

### 3.1 Why losing a few percent of the charge is a bit error

**Statement.** A small fractional charge loss moves Vt across a read threshold.
**Derivation [D].** A read compares Vt with one (SLC) or several (MLC/TLC) reference voltages. With ΔVt ≈ 3 V for the full charge (F.010206-2:
Q = C_CG·ΔVt = 1 fF × 3 V = 3 fC ≈ 19,000 e), the margin between a programmed level and the read threshold is a fraction of that (for TLC, 8
levels share the window: margins of a few hundred mV). A loss of a few percent of Q shifts Vt by tens to hundreds of mV: enough to cross a
threshold, sooner for multi-level cells and for small cells holding hundreds of electrons (one electron is then ≳ 0.3 % of the charge).
**Condition:** C_CG ≈ 1 fF is an order-of-magnitude assumption [U]. This is retention loss (A1.02.07). ∎

### 3.2 Why writes are slow and variable, reads fast

**Statement.** Program time is a variable number of pulse-and-verify steps; a read is one sense.
**Derivation [D from F.010206-3, -5].** Tunnelling current is exponential in the field, and cells differ; to land every cell of a page inside its
Vt window without overshoot, the chip applies short pulses of rising voltage and verifies after each, stopping per cell when it verifies. The
number of pulses depends on the cells' state and history (wear widens the spread), so tPROG varies from page to page and over the chip's life
(hundreds of µs for SLC). A read senses each bit line once against a reference (~25 µs). Erase pulls charge out of a whole block at once
(~2 ms). From the host, the controller's own work (merges, garbage collection) adds far longer pauses (95 ms about 1 in 19 on our chip,
F.010206-12; A1.02.09). The variability is physical enough to be an entropy source at ~1 credited bit per write (A1.09.06, PENDING
T.01.305-W). ∎

### 3.3 Why every update is out of place

**Statement.** A page cannot be rewritten in place; the controller must write the new data elsewhere and remap.
**Proof.** Programming can only add charge (raise Vt); returning a programmed cell to the erased state needs an erase, which acts on a whole
block (F.010206-4). Rewriting one page in place would mean erasing its block and re-programming every other valid page of it, i.e. a
read-modify-erase-write of up to 128 KiB for a 512-byte change, and a cut in between would lose the whole block. So controllers write the new
version into an erased page elsewhere and update a map; the old page becomes garbage to be reclaimed later by copying the block's valid pages
out and erasing it. ∎ Consequences: write amplification, long pauses, collateral-loss windows, and old data that persists until garbage
collection (A1.02.09).

### 3.4 Why a cut during programming tears

**Statement.** A power cut in the middle of a pulse train leaves cells at intermediate thresholds.
**Derivation [D].** When the pumps lose supply mid-train, cells that had not verified stop between levels. At the next read they sit near a
reference voltage: each reads either way (noise-dependent), so the page has many bit errors. If the count exceeds the ECC's correction
capability the sector is **unreadable**; if the ECC miscorrects it may be **readable garbage**; if the cut came before the first pulse the page
is still erased (reads 0xFF). In MLC/TLC, an interrupted upper-page program can also destroy the **lower page** of the same word line, written
earlier (F.010206-10). **Condition:** the cut must actually remove the chip's supply during programming; a reset that keeps the supply lets
the chip finish (A1.02.10 § 3.5). Full treatment: A1.02.10. ∎

### 3.5 SLC vs multi-level cells on this player

**Statement.** The internal chip (very likely SLC) has no paired pages; a TLC/QLC microSD does.
**Derivation [D].** 100,000 P/E "with ECC" matches SLC (60-100 K), not MLC (5 K) or TLC (3 K) (F.010206-6, -7): SLC stores one bit per cell, so
no page shares cells with another and paired-page collateral cannot occur. **Condition:** the cell type is inferred, not stated [D]. A TLC card
stores three pages per word line, so every write to the card can disturb older pages in the same cells, i.e. files the kernel did not touch:
writes to the card carry a risk to data they did not address, and are kept as large and as few as needed (A1.02.10).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010206-1 | Every flash write is slow (variable, up to the controller's pause), out of place, wearing and tearable: writes are few, large and aligned; never a write where a read or RAM will do; never poll flash for a state change | § 3.2-3.4 | RAM: staging buffers sized by the store (C6) · code 0 · cycles 0 · battery: the gain (≈ 0.8 mJ per avoided commit, A1.02.09 F.010209-13) | pauses, wear, collateral loss | SETTLED (forced by F.010206-3, -4, -12) · the choice: C6.01.02 torn-write model; C6.01.06 read cost and large reads; C6.01.07 stall budget and pacing |
| R.010206-2 | ISPP and the controller's work happen inside the busy time, so a write is finished only when the card reports programming done (busy released, CMD13 `tran`, no error bit) | § 3.2 | RAM 0 · code: one CMD13 per write · cycles: one status round trip per write · battery 0 | a "written" record still being programmed when power goes | SETTLED (forced by F.010206-3 [S] + the SD state machine [S SD301]) · the choice: C6.01.01 write counts when finished |
| R.010206-3 | Erased flash reads 0xFF and trimmed or unmapped sectors may read 0x00: every structure we own must reject both at its magic | F.010206-11; § 3.4 | RAM 0 · code: one compare per record · cycles ≈ 2 per record · battery 0 | an erased sector taken as data | SETTLED (forced by F.010206-11 [M]) · the choice: C6.04.04 self-identifying records |
| R.A10206-1 | Code cannot execute from this flash (SD protocol, no XIP): every loaded section is read and verified, and reloading hot code costs reads, time and read disturb | § 3.2 | RAM: resident hot code · code 0 · cycles: a read + CRC per load (≈ 15 cycles/byte CRC) · battery: read energy per reload | slower, more reads | SETTLED (forced by F.010206-5 and the SD host) · the choice: C6.00.05 no XIP |
| R.A10206-2 | Old pages persist until garbage collection and the host cannot force their erasure: no secure deletion can be promised | § 3.3 | RAM 0 · code 0 · cycles 0 · battery 0 | a false promise | SETTLED (forced by F.010206-4) · the choice: C11.01.08; C6.09.04 no secure deletion |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010206-1 | Cut during a program pulse train | sector old, new, unreadable or (rarely) garbage; structures stay valid or detectably invalid | T.01.224-W |
| E.010206-2 | Reading an erased or trimmed sector | all 0xFF (or 0x00): rejected at the magic | — |
| E.010206-3 | A write to a TLC card next to files the kernel did not write | may disturb older pages in the same word lines; card writes few, large, AU-sequential | T.01.224-W |
| E.010206-4 | Program time far longer than typical (worn or slow card) | slow, not failed: wait up to 3 s asleep | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010206-1 | Batch small updates into one larger write (ring slot, log entry) | battery: one program/verify sequence and one mapping instead of many (≈ 0.8 mJ per avoided commit, A1.02.09); fewer merges per MB | RAM: staging buffer (store-sized) · code 0 · cycles 0 · battery: the gain; latency of the batch | C6.06.01 settings | WORKING [D] |
| O.010206-2 | Keep hot code and hot read-only data resident instead of reloading | battery and time: fewer reads (≈ 50 µs per 1 KiB at 19.8 MB/s); less read disturb | RAM: the resident bytes · code 0 · cycles 0 · battery: the gain | C6.00.05 no XIP; C2 placement | WORKING [D] |
| O.010206-3 | Let the chip sleep between bursts (it does so by itself 5 ms after the last command) | battery: ~100 µA instead of the 40 mA typical operating current | RAM 0 · code 0 · cycles 0 · battery: the gain | A3.05.04 sleep and energy; C6.01.07 pacing | SETTLED [V] (sheet § 8.3) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010206-1 | the sector being programmed | cut mid-ISPP: cells at intermediate Vt | read error (ECC) or our CRC | older copy / other slot | R.010206-1, -2; A1.02.10 |
| C.010206-2 | an older lower page (MLC/TLC cards) | interrupted upper-page program on the same word line | our CRC if the page is ours; none for other files | redundancy for ours | few, large card writes |
| C.010206-3 | any stored bit over time | charge leakage (retention), read disturb, wear | card ECC, then our CRC | scrub / other copy | A1.02.07 |

## 8. Protection and security

Out-of-place writing means deleted or overwritten data persists in old pages until garbage collection, and the host cannot force their
erasure (erase commands are implemented by the card's controller as it likes): **no secure deletion from the host side** (Wei, Grupp, Spada,
Swanson, FAST 2011, same controller structure as SSDs). A hostile writer can wear the chip out (A1.02.07). Cell physics gives no access control:
whoever can issue commands to the card controls every sector, so the weakest path is any code that can drive the SD host (C6.01.03 command
allow-list). **Persistence:** deleted data persists on the medium for an unbounded time.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Cell type and page size of the TM3F04GUAI | none direct (vendor); indirectly T.01.219-D (write-time structure, described in A1.02.08) | SLC, 2 KiB pages [est] | a pause pattern that needs multi-level behaviour | § 3.5 (paired pages on the internal chip) |
| Power-loss behaviour of the internal chip during writes | T.01.224-W (described in A1.02.10) | target old/new/unreadable, nothing else changed | any foreign change | C.010206-1/-2 on the internal chip |
| Program-time variability as entropy | T.01.305-W part (iii) (described in A1.02.05) | ≥ 1 bit per write | below → lower the credit | A1.09.06 credit |

## 10. Cross-links

- **Up:** the physics of tunnelling and charge storage is textbook (Cai et al. 2017), not a document of this tree.
- **Down:**
  - [A3.05.02 TM3F04GUAI: write and read behaviour](../../board/05-tm3f04guai-sd-nand/02-write-behaviour.md) — the TM3F04GUAI's measured write times and pauses.
  - C6.00.01 The storage stack: from charge in a cell to the stores — the storage stack from cells to files.
  - C6.01.01 A write counts only when the card says it is finished — a write counts only after busy release and CMD13 `tran`.
  - C6.01.02 The torn-write model and the damage radius — the old/new/unreadable/garbage model the block layer designs for.
  - C6.04.04 Records that say what, where, when and for whom they are — magics that reject erased and zeroed sectors.
  - C11.01.08 Covert channels between apps; data after power-off (remanence) — no secure deletion.
- **Sideways:**
  - [A1.02.07 NAND wear, retention and read disturb](07-nand-wear-retention-disturb.md) — how charge loss and trapped charge age the cells.
  - [A1.02.08 NAND pages, erase blocks, erase groups and allocation units](08-nand-pages-blocks.md) — pages, erase groups and allocation units.
  - [A1.02.09 Flash translation layers: mapping, merges, write amplification](09-ftl-theory.md) — mapping, merges and write amplification.
  - [A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight](10-torn-write-physics.md) — what a cut or reset leaves in flight.
  - [A1.09.06 Entropy: min-entropy, physical sources on the RKNanoD, conditioning and health tests](../09-mathematics/06-entropy.md) — program-time jitter as an entropy source.

## 11. Sources

- Titan Micro TM3FxxxUXX SD NAND datasheet V1.5: § 2 p. 1, § 8 p. 9 (§§ 8.1, 8.3), § 12 p. 16.
- Cai et al., Proc. IEEE 105(9) 2017; Zheng et al., FAST '13; patent EP2920698B1; MK SD NAND selection guide 2025-04; Wei et al., FAST 2011.
- Device records: REC:M6a, REC:M6b (2026-11-30), REC:M12b (2026-12-23), REC:T25 (2026-12-27).
