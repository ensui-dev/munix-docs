# A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight

> A1.02.10 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** When power goes (or the card is reset) while a write is in flight, what can the flash contain afterwards, and how big is the damage?

**Answer.** Each sector in flight ends **old, new, unreadable or (rarely) readable garbage**, in any mix and unknown internal order. Beyond the
target, a cut during programming can destroy an older **paired page** on MLC/TLC cards and, on any part with a controller, whatever a merge was
moving and the map itself: the damage radius grows from the sector to the erase group to the card. A reset is a cut for a card that is
programming: CMD0 terminates programming and "may destroy the data contents", and the boot ROM and loader send CMD0 to the internal chip after
every soft reset, so no reset while a card is busy. Exposure is small (a settings commit is open ~10⁻⁴ of playback time), and the evidence that the internal chip loses nothing else
is weak (0 in 13 cuts: p < 21 % at 95 %) and may not come from real cuts.
**Status:** WORKING (model from spec + physics; the chips' behaviour [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010210-1 | SD states: a write moves `tran → rcv`; after the last block or CMD12 the card is in `prg` until programmed, DAT0 low while its buffers are full; CMD13 legal in stby, tran, data, rcv, prg, dis; CMD12 only in data and rcv | [S SD301] | SD301 Table 4-29, § 4.3 |
| F.010210-2 | "If a block write operation is stopped and the block length and CRC of the last block are valid, the data will be programmed": CMD12 does not cancel blocks already received | [S SD301] | SD301 § 4.3 |
| F.010210-3 | CMD0 (from every state but ina) "will terminate any pending or active programming operation. This may destroy the data contents on the card" | [S SD301] | SD301 § 4.3 |
| F.010210-4 | "The SD Memory Card ensures that data is not destroyed during all the conditions except write or erase operations issued by the host even in the event of sudden shut down or removal" | [S SD301] | SD301 § 4.3.3 |
| F.010210-5 | A card leaves Inactive or a hang only by a power cycle: VDD < 0.5 V for ≥ 1 ms | [S SD301] | SD301 § 6.4.1.2 |
| F.010210-6 | Program = ISPP pulse train; a train cut by power loss leaves cells at intermediate Vt → an ECC failure (unreadable sector) or bits that read either way | [S] + [D] | Cai et al. 2017; A1.02.06 § 3.4 |
| F.010210-7 | Paired pages (MLC/TLC/QLC): programming an upper page disturbs the lower page programmed earlier on the same word line; a cut mid-program can destroy the old lower page | [S] | Zheng et al., FAST '13 § 2; patent EP2920698B1 |
| F.010210-8 | The controller's own work (merge, garbage collection, levelling copies) can lose the copy and the source pointer at once; 13 of 15 SSDs lost data they should have kept; an embedded-systems vendor reports card losses "seemingly randomly across the card" | [V] (SSDs) + [S] | Zheng et al., FAST '13; embeddedTS technical note |
| F.010210-9 | The internal chip is very likely SLC (100,000 P/E with ECC) → no paired pages; microSD cards are nearly all TLC/QLC → paired pages apply to any card write | [V] + [D] / [S] | TM3FxxxUXX DS V1.5 § 2 p. 1; A1.02.06 § 3.5 |
| F.010210-10 | Vendor power-loss statements: the TM3F sheet says nothing; one other SD NAND vendor says its part keeps data safe "even on abnormal power down" (no method, no figures); another only counts abnormal power-offs; no published power-cut test of any SD NAND was found (English and Chinese sources) | [V absence] + [S] | TM3FxxxUXX DS V1.5; vendor pages of similar parts |
| F.010210-11 | Cuts so far: 7 on the internal chip (6 during commits) and 6 on a microSD card: no collateral damage seen | [M] | REC:M12b 2026-12-23; REC:T25 2026-12-27; one unit |
| F.010210-12 | Every power-cut test so far used the ~8 s Power hold; what is measured is that it clears PMU_SYS_REG3 and PMU-SRAM (the PMU domain lost power or saw a power-on reset); whether the SD NAND's VCC falls below 0.5 V for ≥ 1 ms is not measured | [M] + [U] | device observation 2026-11-18; REC:M5b 2026-11-29 |
| F.010210-13 | What cuts or resets the card on the AP30: Power held ~8 s → power lost on the PMU side [M, F.010210-12], reset, visible warning; battery protection trip / cell pulled / drop → lost, no warning [D]; low cell + USB cable pulled → dip ~0.6-0.7 V, maybe a brown-out, VBUS falls first [D]; watchdog / AIRCR reset → supply **kept**, but boot ROM and loader send CMD0 to the internal card at identification [S]; microSD pulled → power lost for that card, GPIO0_11 detect, contact order [U] | [M] + [D] + [S] + [U] | F.010210-12; A3.00.05 power tree; analysis of the stock loader (in prose) |
| F.010210-14 | External ~8 s Power cut, power-on class, repeats every ~10.5 s while held | [M] | device observation 2026-11-18, one unit |
| F.010210-15 | Settings commit: at most once per 2 s while values change, about once a minute in playback; a 2-sector commit with read-back averages 5-6.5 ms, reaches 95 ms about 1 in 19 | [M] + [S] | REC:M12b 2026-12-23, one unit; our storage specification (rate) |
| F.010210-16 | Card writes up to 3 s busy (real cards); spec write busy 250 ms (SDHC) / 500 ms (SDXC) | [V] + [S SD301] | Linux commit 3bdc9ba892d6; SD301 § 4.6.2 |
| F.010210-17 | Our file writes go straight through with read-back in pieces ≤ 64 KiB, so the data in flight at a card yank is ≤ 1 transfer plus whatever the controller was moving | [S] | our storage specification |
| F.A10210-1 | munix@8e4d7b4 asks "may the card be reset?" before a reset: it waits while the card holds DAT0 low (busy), 500 ms per call, keeps the card clock running (a busy card needs edges to release DAT0), and counts the card as hung after 3 s in all | [V] | munix@8e4d7b4:soc/rknanod/mshc/mshc.c:134-155, :205 |

## 3. Derivation

### 3.1 The torn-write model

**Statement.** After a cut during a write, each sector in flight is in {old, new, unreadable, garbage}, independently; the rest of the card is
unchanged except for collateral loss of unknown probability p.
**Assumptions.** A1 durability at busy release, CMD13 `tran`, no error bit [S SD301 § 4.3, 4.3.4]; A2 in-flight sectors end in {old, new,
unreadable, garbage} each, independently [D from ISPP (F.010210-6) + the unknown controller]; A3 collateral loss outside the target with unknown
probability p [V FAST '13 for SSDs; S embeddedTS for cards].
**Derivation [D].** A sector is programmed as one or more pages by an ISPP train. Cut before the train: old (the map still points to the old page).
Cut after the train and the map update: new. Cut during the train: intermediate Vt → unreadable if the ECC fails, garbage if it miscorrects,
occasionally old or new. A multi-sector CMD25 may stop between sectors; the card may have programmed received sectors in any internal order [U],
and CMD12 does not cancel received blocks (F.010210-2). So every sector of the write is independently one of the four. ∎
**Damage radius R(w):** the sector (certain under A2: 512 B = 16 FAT32 directory entries, 128 FAT32 entries, 4,096 exFAT bitmap bits); the page
(controller read-modify-write, size [U]); the MLC/TLC cell group (cards); the erase block / AU (a merge in progress; several groups under a shared
log, A1.02.09 § 3.5); the controller's tables (whole card) (A1.02.08 § 3.1). Readable garbage is caught only by a check value → our formats carry
CRC-32; FAT has none → an intent log for shared metadata sectors.

### 3.2 Collateral damage

**Statement.** The spec allows loss of data not being written, during writes; physics and controllers supply two mechanisms.
**Derivation.** The spec's guarantee covers "data" except during host writes and erases (F.010210-4): during a write, loss of *other* data is
permitted. Mechanism (a) paired pages (F.010210-7): an interrupted upper-page program disturbs the earlier lower page of the same cells; applies
to TLC/QLC cards, not to the SLC internal chip (F.010210-9). Mechanism (b) the controller's work (F.010210-8): a merge or garbage collection
copying valid pages, or the map itself, in flight at the cut; applies to every part with a controller. ∎
**Response [D].** Keep the number and size of writes small; two copies of what must survive outside each other's damage radius; a known-good
FW2; a pre-image (intent log) for sectors shared with others (C6.02.03).

### 3.3 A reset is a cut for a card that is programming

**Statement.** Any soft reset while the internal chip is programming risks the data being written, though its supply stays on.
**Derivation [D].** A watchdog or AIRCR reset keeps the card's supply (F.010210-13) but the boot ROM and loader identify the internal card again
starting with CMD0, without waiting for busy [S]. By F.010210-3 that terminates programming and may destroy data: a torn write
without a power cut. The microSD can be protected (an init that polls DAT0 at 400 kHz up to 3 s before CMD0), **the internal card cannot**
(ROM and loader run first); hence the watchdog's warning interrupt must drain writes before the second timeout, and every intentional reset waits
for DAT0 high plus ≥ 100 ms with the clock running. ∎ (Where this is applied: C6.01.05, C6.01.11, C10.04.02.)

### 3.4 Exposure: how often a cut hits an open write

**Statement.** In playback a uniformly random cut hits an open settings commit with probability ≈ 10⁻⁴.
**Derivation [D].** Duty d = Σ busy time / total time. ~6 ms per commit, ~1 commit per minute (F.010210-15): d ≈ 6 ms / 60 s = 1 × 10⁻⁴. Over a
life of 1,000 unplanned cuts (a guess [U]) that is 0.1 torn commits in expectation. ∎ The harm of one torn write, for every structure we own, is
"the operation in flight is lost", never "older state is lost" (A1.09.09); the CRC turns a torn sector into "absent" with probability 1 − 2⁻³².
**Long-press exposure.** The external cut comes at ≈ 8 s (F.010210-14); a write started at hold time t_h ends by t_h + T_wb with T_wb ≤ 3 s
(F.010210-16, software limit). Requiring t_h + T_wb ≤ t_cut − 1 s gives **no new write once Power is held ≥ 4 s**. A budget of 3 s worst busy +
95 ms commit + ≤ 100 ms stop/flush ≤ 3.2 s gives t_s < 4.8 s for the start of the last write. **Condition:** the cut time is measured once at
≈ 8 s; its spread is [U] (if it came at 6 s, a 3 s card write started at 4 s would still be open). The choice of fence times is C-8's and
C6.01.08's.

### 3.5 What our evidence proves, and whether it tested cuts at all

**Statement.** Zero collateral events in 13 cuts bounds the per-cut probability only at p < 21 % (95 %); 59 clean cuts are needed for p < 5 %.
**Derivation [D].** With n independent trials and no event, the 95 % upper bound solves (1 − p)ⁿ = 0.05: p < 1 − 0.05^(1/n) ("rule of three"
family): n = 6 → 39 %; 11 → 24 %; 13 → 21 %; 59 → 5 %. ∎
**And the cuts may not have been cuts.** The 8 s hold is measured to reset the PMU side (F.010210-12). If it resets the SoC through a reset line
while the 3.3 V rail stays up, the card simply finishes its programming, and the "power cuts during writes" of REC:M12b, REC:T25 and REC:T30
tested **host resets, not torn programs** [D]. Until T.01.223-B the collateral-damage evidence counts as zero.

### 3.6 Brown-out during a write

**Statement.** A write already in flight when the supply dips cannot be protected, only made rare and made safe.
**Derivation [D].** No brown-out detector [V absence]. With cell V_b, internal resistance R (0.15-0.45 Ω), load peak I (300 mA), LDO dropout V_do
[U]: V_io = V_b − I·R − V_do ≥ 2.97 V ⇒ V_b ≥ 2.97 + 0.135 + V_do (3.31 V at V_do = 0.2 V). When VBUS goes, the load runs through the
load-sharing FET's body diode until its gate discharges (dip 0.6-0.7 V [D]), which breaks this margin for any cell below ~3.9 V; a rising VBUS
edge also steps the rail, and a toggling charger repeats both. **Consequence:** the forced part is a hold-off of new writes around VBUS edges
whatever the battery level, and a battery floor below which no write starts; the rest is the torn-write model above. The choice of the hold-off
(100 ms after either edge, at any level: C-40) and of the floor values (C-12) is C6.01.08's.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010210-1 | Every structure we own must stay valid or detectably invalid when each in-flight sector ends old, new, unreadable or garbage, in any mix, in any internal order | § 3.1 | RAM 0 · code: CRC + magic + sequence per record (shared routine) · cycles ≈ 15 per byte checked at open · battery 0 | a structure that reads as valid but wrong after a cut | SETTLED (forced by F.010210-2, -3, -6) · the choice: C6.01.02 torn-write model; C6.05.01 persistence model |
| R.010210-2 | Copies that must survive a cut lie outside each other's damage radius (different erase groups / AUs, under the controller's association); shared sectors need a pre-image | § 3.2; A1.02.08 R.010208-1 | RAM 0 · code: the intent log · cycles 0 · battery: one 2-sector internal write (≈ 0.8 mJ) per shared metadata sector | one cut destroys a structure and its backup | SETTLED (forced by F.010210-4, -7, -8) · the choice: C6.01.02; C6.02.03 intent log |
| R.010210-3 | A soft reset while a card programs tears its write (CMD0 by ROM and loader on the internal chip): no reset while either card holds DAT0 low, then ≥ 100 ms with the clock running; writes drained before a watchdog's second timeout; never CMD0 while DAT0 is low | § 3.3 | RAM 0 · code: a busy wait before reset (munix@8e4d7b4 has one, F.A10210-1) · cycles: up to 3 s of waiting (asleep) before a reset, ≥ 100 ms always · battery ≈ 0.1 s × active power per reset | the ROM/loader's CMD0 tears the internal chip's write | SETTLED (forced by F.010210-3 [S SD301], F.010210-13) · the choice: C6.01.05 recovery from uncertain state; C6.01.11 power-off rule; C10.04.02 pre-warning duties |
| R.010210-4 | No write may still be open when the ~8 s hold cut lands (t_h + T_wb ≤ t_cut − margin, so no new write once Power is held ≥ 4 s with T_wb ≤ 3 s); none may start in the supply dip around a VBUS edge; none below a battery floor | § 3.4, § 3.6 | RAM 0 · code: admission checks in the write path · cycles ≈ 10 per write · battery 0 (a delayed write) | a write still open at the 8 s cut or in a brown-out | WORKING (cut spread [U]) · the choice: C6.01.08 write admission and fences (C-8: power-off from 2 s of hold, fence at 4 s, no microSD write after the 2 s decision; C-40: no write starts within 100 ms after either VBUS edge, at any battery level; C-12: floor values) |
| R.010210-5 | A "power cut" test counts as a torn-program test only if the cut is shown to remove the card's supply (VCC < 0.5 V for ≥ 1 ms) | § 3.5 | RAM 0 · code 0 · cycles 0 · battery 0 (one scope measurement) | false confidence in the chip's power-loss behaviour | SETTLED (forced by F.010210-5, -12) · the choice: R2.00.01 conventions (test method) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010210-1 | Cut during a commit or an erase-block merge | ring / second ring in another group; intent log on another block | T.01.224-W |
| E.010210-2 | Watchdog reset during an internal write | the warning interrupt drains; otherwise the loader's CMD0 may destroy it (R.010210-1 must still hold) | T.01.225-W |
| E.010210-3 | Card pulled during a write | the write fails; the intent log replays at the next mount if the serial matches; "timeout + card-detect open within 200 ms" is removal, not a card fault | — |
| E.010210-4 | Cut ~0-10 ms after the last busy release | 100 ms grace before power-off; otherwise relies on SD301 § 4.3.3 | T.01.222-W |
| E.010210-5 | Lost response to CMD24/25; write timeout while busy; crash during a card write | CMD13 first, act on its state: rcv → CMD12; prg → wait DAT0; tran → done; never CMD0 while DAT0 low | — |
| E.010210-6 | Negative CRC status mid-CMD25 | the DW host keeps sending: stop at once, FIFO reset, CMD12, rewrite the request | — |
| E.010210-7 | Readable garbage equal to neither old nor new after a cut | our CRC on every own block catches it (2⁻³² escape) | T.01.224-W |
| E.010210-8 | A write to a TLC card next to files the kernel did not write | paired pages may damage them; card writes few and large; files written under a temporary name then renamed (the old file stays) | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010210-1 | Shrink what a write can tear: fresh FAT sectors holding no foreign chain, fresh directory sectors | integrity: torn sectors touch only our own records; battery: no intent-log write (≈ 0.8 mJ) for those sectors | RAM 0 · code: allocation policy · cycles: a search for a free sector · battery: the gain | C6.02.01 FAT32 order proof | WORKING [D] |
| O.010210-2 | FAT2 as FAT1's pre-image until FAT2 is written | battery: no intent-log write (≈ 0.8 mJ) for most FAT32 FAT writes | RAM 0 · code: read-back order · cycles: one read-back per FAT sector · battery: the gain | C6.02.01 FAT32 order proof | WORKING [D] |
| O.010210-3 | Lower write duty in playback (fewer, batched commits) | integrity: exposure ∝ duty (10⁻⁴ at one commit a minute); battery ≈ 0.8 mJ per avoided commit | RAM: batch buffer · code 0 · cycles 0 · battery: the gain; latency of saving | C6.06.01 settings | WORKING [D] |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010210-1 | the sectors being written | cut or CMD0 during programming | read error or our CRC; FAT: intent log | older slot/copy; pre-image | R.010210-1, -3 |
| C.010210-2 | older pages in the same cells (TLC cards) and data a merge was moving | paired pages; controller work torn | our CRC (own data only) | copy in another group; the owner's computer for their files | R.010210-2 |
| C.010210-3 | the internal chip's write after any soft reset | ROM/loader CMD0 without waiting for busy | CRC / sequence at next open | older copy | R.010210-3 |
| C.010210-4 | user file data | cut while writing it (FAT has no checksum) | none | temporary name + rename: the old file stays | write-then-rename |

## 8. Protection and security

A power cut is available to anyone holding the player (the 8 s hold, pulling the battery); it is an availability and integrity hazard, not a
privilege escalation, because every structure is designed for it (R.010210-1). The weakest path is a hostile native program, which can issue
CMD0 or reset the chip during writes at will (no MPU): the rules here stop bugs, not K3 (C5.00.01; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The firmware slots are protected by the slot
write order and the other slot (B7.00.03). **Persistence:** a torn structure persists until rewritten; a lost older page on a TLC card is
permanent.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does the ~8 s Power hold remove the SD NAND's supply (VCC < 0.5 V for ≥ 1 ms) or only reset the SoC? | T.01.223-B — scope on the SD NAND's VCC pad (pad 8) during an 8 s hold, case open, measurement only | VCC < 0.5 V for ≥ 1 ms: a real cut; REC:M12b / REC:T25 / REC:T30 tested torn programs | VCC stays at 3.3 V: those tests were host resets; build a battery-disconnect jig before trusting any "power cut" result | § 3.5; R.010210-5 |
| Collateral damage per cut on the internal chip; readable garbage vs unreadable | T.01.224-W — up to 59 real cuts per device during commits (after T.01.223-B fixes the method), full-flash compare outside the written area, classify each torn target sector | no foreign change in 59 cuts (p < 5 % at 95 %); torn targets old, new or unreadable | any foreign change → no internal writes beside stores with a second copy in another group; a readable sector equal to neither → CRC on every own block is mandatory (it is) | § 3.2; A3 |
| What a watchdog reset does to an internal write in flight | T.01.225-W — 20 × software reset 1 ms into a 64-sector write to the MUNIX area, then a full compare | target old/new/unreadable, nothing else changed | change elsewhere → the warning-interrupt drain is mandatory, not optional | R.010210-3 |
| Spread of the external hold cut | the cut-timing measurement named in C-8 (C6.01.08) | ≈ 8 s ± small | a wide spread → a per-host fence | R.010210-4 |
| Durability window | T.01.222-W (described in A1.02.09) | never lost for any τ | lost for small τ | A1.09.09 D |

## 10. Cross-links

- **Up:**
  - [A1.02.06 NAND cells: charge storage, program and erase](06-nand-cells.md) — ISPP and intermediate thresholds after a cut.
  - [A1.02.08 NAND pages, erase blocks, erase groups and allocation units](08-nand-pages-blocks.md) — the units of the damage radius.
  - [A1.02.09 Flash translation layers: mapping, merges, write amplification](09-ftl-theory.md) — what the controller has in flight and how far a torn merge reaches.
- **Down:**
  - C6.01.02 The torn-write model and the damage radius — the model the block layer designs every structure for.
  - C6.05.01 The persistence model: prefix, subset, bounded window, and where the durability point can move — subset model and durability point.
  - C6.01.01 A write counts only when the card says it is finished — busy release and `tran` mark durability.
  - C6.01.05 Recovery from an uncertain card state — CMD13 first, never CMD0 while busy.
  - C6.01.08 Write admission and fences — the hold fence (C-8), the VBUS hold-off (C-40), the battery floor (C-12).
  - C6.01.11 The power-off rule: last write finished, then 100 ms with the clock running — writes drained and busy waited before power goes.
  - C6.02.03 The pre-image intent log for shared metadata sectors, and who else wrote the volume — pre-images for shared metadata sectors.
  - [B7.00.03 Slot write order](../../startup/09-images-slots-recovery/03-slot-write-order.md) — the order that keeps one firmware slot bootable.
  - C10.04.02 Watchdog pre-warning duties and re-arming — draining writes in the watchdog's warning interrupt.
  - R1.01.08 C-8 The Power-hold write fence: 4 s, 4.8 s bound or 5 s — the fence positions and their working answer.
  - R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — the battery floor values and the reference question.
- **Sideways:**
  - [A1.09.09 Crash consistency: persistence models and atomicity by copies and logs](../09-mathematics/09-crash-consistency.md) — what the structures guarantee under this model.
  - [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](../08-energy-storage-and-heat/04-regulators.md) — hold-up, dropout and brown-out margins.

## 11. Sources

- SD Physical Layer Simplified Specification 3.01 §§ 4.3, 4.3.3, 4.3.4, 4.6.2, 6.4.1.2, Table 4-29 (not held: [S SD301]).
- Titan Micro TM3FxxxUXX SD NAND datasheet V1.5 § 2 p. 1.
- Zheng et al., FAST '13; patent EP2920698B1; embeddedTS technical note on SD power loss; Cai et al. 2017; Linux commit 3bdc9ba892d6.
- munix@8e4d7b4: soc/rknanod/mshc/mshc.c.
- Device records: REC:M5b (2026-11-29), REC:M12b (2026-12-23), REC:T25 (2026-12-27), REC:T30; device observation 2026-11-18.
