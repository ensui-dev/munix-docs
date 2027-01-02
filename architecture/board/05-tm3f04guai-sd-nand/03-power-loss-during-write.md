# A3.05.03 TM3F04GUAI: power loss and resets during a write

> A3.05.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What happens to the internal chip's data when power is cut, or the SoC resets, while a write or erase is in flight?
**Answer.** The vendor says nothing. The SD specification guarantees only that data is safe "except write or erase operations issued by
the host": a cut during a write may lose the sectors written **and, by the letter of the spec, other data**. An SLC chip has no paired
pages, so shared-cell damage should not apply here (SLC not confirmed), but the controller's tables and a block being merged can be hit.
The evidence is 7 cuts on this chip with no damage: that bounds the harm rate below 35 % of cuts (95 %). Resets are a second danger: an
SoC reset does not reset the chip, and **the boot ROM and the loader send CMD0 first**, which the SD specification lets end a write in
progress ("may destroy the data"): no write may be in flight at any reset.
No power switch is known, so the chip cannot be power-cycled out of a hang.
**Status:** WORKING (model from primary rules and thin evidence; T.03.201-W raises the cut count to 59).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030503-1 | The TM3F sheet says nothing about power loss during writes; a relative's sheet claims data stays safe "even on abnormal power down" (no method, no figures); another relative only counts abnormal power-offs; no published power-cut test of any SD NAND was found (English and Chinese searches) | [V DS:TM3F-V1.5 (absence); S relatives; U behaviour] | `DS:TM3F-V1.5` · `NOTES:research` |
| F.030503-2 | "The SD Memory Card ensures that data is not destroyed during all the conditions except write or erase operations issued by the host even in the event of sudden shut down or removal": the exception says "data", not "the data being written" | [S SPEC:SD-PL-3.01 § 4.3.3] | `SPEC:SD-PL-3.01` |
| F.030503-3 | "If a block write operation is stopped and the block length and CRC of the last block are valid, the data will be programmed": CMD12 does not cancel blocks already received | [S SPEC:SD-PL-3.01 § 4.3] | `SPEC:SD-PL-3.01` |
| F.030503-4 | CMD0 is legal from every state but `ina`, and "will terminate any pending or active programming operation. This may destroy the data contents on the card" | [S SPEC:SD-PL-3.01 § 4.3] | `SPEC:SD-PL-3.01` |
| F.030503-5 | States: a write moves `tran → rcv`; after the last block or CMD12 the card is in `prg`, DAT0 low while its buffers are full; CMD13 legal in stby, tran, data, rcv, prg, dis; CMD12 only in data and rcv | [S SPEC:SD-PL-3.01 Table 4-29] | `SPEC:SD-PL-3.01` |
| F.030503-6 | Shared cells (MLC / TLC / QLC): programming an upper page can spoil a lower page written earlier; SLC has no such pairs | [S FAST'13 § 2 (Zheng et al.); S patent EP2920698B1] | `NOTES:research` |
| F.030503-7 | Controller tables or a block being copied can be lost in any controlled part: of 15 SSDs cut under load, 13 lost data they should have kept, one lost a third of its space after 8 cuts, one died after 136 | [S FAST'13 (SSDs, not cards)] | `NOTES:research` |
| F.030503-8 | Evidence on this chip: 7 cuts (6 during settings commits), no damage | [M REC:M12b 2026-12-27] | `REC:M12b` |
| F.030503-9 | A program pulse train cut by power loss leaves cells at intermediate threshold voltages: an ECC failure (unreadable sector) or bits that read either way | [D from S incremental-step-pulse programming physics (Cai et al. 2017)] | `NOTES:research` |
| F.030503-10 | Leaving Inactive or a hang needs VDD < 0.5 V for ≥ 1 ms (a power cycle); no power switch for the internal chip is known; the EMMC host's PWREN only drives its `card_power_en` output ("programming these two registers depends on the implemented external circuitry"), which is muxed to GPIO0_A0 (EMMC_PWREN, ball H10) | [S SPEC:SD-PL-3.01 § 6.4.1.2; V TRM:RKNANOD-1.0 ch. 11.4.2 p. 226, ch. 11.5 p. 244; V prelim DS:RKNANOD-1.8 Table 2-2 p. 22; U board] | `SPEC:SD-PL-3.01` · `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` |
| F.030503-11 | The stock driver writes PWREN 1 to switch a card on and 0 to switch it off; whether that reaches a supply on this board is unknown; MUNIX writes 1 and never 0 (no power cycle) | [V stock V1.7.8; V munix@8e4d7b4:soc/rknanod/mshc/mshc.c; U board] | `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030503-12 | What cuts the chip's supply or resets it: the ~8 s Power hold (supply lost, the key visibly held); a battery protection trip or drop (lost, no warning); a low cell with the cable pulled (dip ≈ 0.6-0.7 V, perhaps a brown-out; VBUS falls first); a watchdog or AIRCR reset (**power kept**; the boot ROM and the loader send CMD0 at identification; the watchdog can warn first with an interrupt when its response-mode bit RMOD = 1) | [M power-key observation (hardware cut at ~8 s); D; S loader notes; V TRM:RKNANOD-1.0 ch. 20 p. 327 (RMOD)] | `NOTES:hardware` · `NOTES:loader-recovery` · `TRM:RKNANOD-1.0` |
| F.030503-13 | After any soft reset (intentional restart, update trial reset, watchdog) the boot ROM and the loader identify the internal card again starting with CMD0, without waiting for busy | [S loader notes ("CMD0, then CMD8")] | `NOTES:loader-recovery` |
| F.030503-14 | Rail hold-up after a cut: 3.3 V rail, 22 µF [U], 100 mA → **73 µs** (0.33 ms with 100 µF) against 1-95 ms of write busy | [D from the charge balance t = C ΔV / I with ΔV 0.33 V] | `NOTES:research` |
| F.030503-15 | Zero faults in n cuts bounds the harm probability per cut below 1 − 0.05^(1/n) at 95 %: n = 6 → 39 %, 7 → 35 %, 11 → 24 %, 13 (internal + card) → 21 %, 59 → 5 % | [D] | `NOTES:research` |

## 3. Derivation
**3.1 Torn-write model for this chip.** Statement: each sector in flight at a cut ends old, new, unreadable, or (rarely) readable garbage, in
any mix; collateral loss outside the target has an unknown probability p. Assumptions: A1 durability only at `tran` with no error bit
[S SPEC:SD-PL-3.01 § 4.3, § 4.3.4]; A2 per-sector outcomes from programming physics and an unknown translation layer [D]; A3 collateral
loss with probability p [S FAST'13 for SSDs; this chip 0 in 7 → p < 35 % at 95 %]. Readable garbage needs a check value to be caught. The
model itself lives in C6.01.02 The torn-write model and the damage radius; this document supplies
the chip facts.

**3.2 Damage radius on this chip.** The sector (certain), the page (read-modify-write inside the controller, size [U]), **no** paired-page
radius if SLC [D from F.030503-6; U on SLC], the 128 KiB erase group (a merge in progress, F.030501-14), the controller's tables (whole chip).
Consequence: the **32 settings slots span 32 KiB and share one erase group**; the ring protects against a torn slot, not a lost group (**MUNIX, not fixed**); a
second ring in another group does (C-10 settled: mirrored; C6.06.01 The settings store: the kernel's small whole-image store and its instances).

**3.3 Why no warning can save a write.** Hold-up 73 µs ≪ 1-95 ms of busy (F.030503-14) [D]: no power-fail interrupt could finish a write, and
the RKNanoD has none anyway ([A3.14.02 Hold-up time and the missing brown-out detector](../14-regulators-and-rails/02-hold-up-and-no-bod.md)).
Integrity must come from write order and copies.

**3.4 The CMD0-on-reset hazard.** S(e) = the chip states possible after event e. After a watchdog or AIRCR reset, S includes `prg`, because
the chip keeps power and state across an SoC reset (F.030503-12) [D]. The ROM and the loader send CMD0 from that state (F.030503-13), and
the SD specification allows data destruction then (F.030503-4). The kernel cannot intervene (it is not running yet). So the only protection
is **no write in flight at any reset**: an intentional reset waits for DAT0 high plus a margin with the clock running; a watchdog configured
to interrupt first gives its handler the time to drain [D]. Condition: the watchdog warning exists only with RMOD = 1 (F.030503-12).

**3.5 Statistics of the evidence.** p < 1 − α^(1/n) with α = 0.05: 7 cuts → 35 %; 59 cuts for p < 5 % [D]. Five clean cuts in one more run
would prove nothing.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030503-1 | Every structure on the internal chip must stay valid or detectably invalid under the torn-write model; readable garbage is caught only by a check value, so every own record carries a CRC-32 | § 3.1 | 4 B per record · ~200 B [E] CRC code (shared) · ~1 cycle per byte · ≈ 0 | silently wrong settings, index or image | WORKING |
| R.030503-2 | What must survive a lost erase group needs a copy in **another 128 KiB group** (choice of layout: C6.03.03 MUNIX's area: layout derived from the translation layer; settings: C-10 mirror) | § 3.2 | one more group (128 KiB of flash) per doubled structure · ~100 B [E] · one more commit per change · one more write's energy | one torn merge loses both copies | WORKING |
| R.030503-3 | No write may be in flight at any SoC reset: before an intentional reset, busy over (DAT0 high) plus a margin with the clock running; a watchdog that warns first (RMOD = 1) lets its handler raise the write fence and wait on DAT0 of both hosts (choice of margin and handler duties: C10.04.02 Watchdog pre-warning duties and re-arming, C6.01.08 Write admission and fences) | § 3.4 | 0 · ~60 B [E] · one busy poll per reset · 0 | the loader's CMD0 may destroy the write and its neighbours | WORKING |
| R.030503-4 | Never send CMD0 while DAT0 is low; after a failed write command: CMD13 first, then CMD12 if `rcv`, wait if `prg` | F.030503-4, F.030503-5 | 0 · ~40 B [E] · one CMD13 per failure · 0 | destroyed programming; a card stuck in `rcv` | SETTLED (forced by F.030503-4) |
| R.030503-5 | No "finish the write when power fails" logic can work here; writes must be few and short, none in the last moments before a planned power-off | § 3.3 | 0 · 0 · 0 · 0 | a false sense of safety | SETTLED (forced by F.030503-14) |
| R.030503-6 | No power cycle exists for this chip: a hung internal chip leaves only the ~8 s Power hold (the only supply cut) | F.030503-10 | 0 · 0 · 0 · 0 | a recovery path that does nothing | WORKING (T.03.214-W / T.03.006-C may find a switch) |
| R.030503-7 | Keep FW2 known-good: a table fault in the same chip could in principle reach the firmware slots | F.030503-7 | 0 · 0 · 0 · 0 | both slots lost in one event | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030503-1 | Cut during a 2-sector settings commit | the ring picks the newest valid slot | T.03.201-W |
| E.030503-2 | Cut during a merge (the 95 ms commit) | possibly a whole erase group lost: the second copy in another group | T.03.201-W |
| E.030503-3 | Watchdog reset 1 ms into a 64-sector write | the warning handler drains; if not, only the target may change | T.03.202-W |
| E.030503-4 | Cut ~0-10 ms after the last busy release | a grace of ≥ 100 ms before power-off; else rely on SD spec § 4.3.3 | none |
| E.030503-5 | Chip hung (no answer, DAT0 low for ever) | no power cycle: mark failed, say "hold Power 8 s"; never loop CMD0 | none |
| E.030503-6 | Brown-out at cable removal on a low cell | no write start for 100 ms after either VBUS edge (C-40) | T.03.012-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030503-1 | Second settings ring in another erase group, mirrored (C-10) | survives a lost group | 32 KiB flash · ~100 B [E] · boot read +1.6 ms · one more commit's energy per change | high | C6.06.01 | C6.06.01 The settings store: the kernel's small whole-image store and its instances |
| O.030503-2 | Layout aligned to erase groups (one copy of anything per group) | a lost group costs at most one copy | none at run time | high | C6.03.03 | C6.03.03 MUNIX's area: layout derived from the translation layer |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030503-1 | Sector being written | cut during program pulses | CRC / unreadable | older copy | R.030503-1 |
| C.030503-2 | Whole erase group | cut during a merge | CRCs of every record in it | copies elsewhere | R.030503-2 |
| C.030503-3 | Unrelated sectors, firmware slots | table damage at a cut | own CRCs (own data), the loader's header check, a per-section check at load | FW2; reinstall | R.030503-7; few writes |
| C.030503-4 | Data being programmed at an SoC reset | ROM / loader CMD0 | as C.030503-1 | as C.030503-1 | R.030503-3 |
| C.030503-5 | Whole chip unusable | loss of the controller's tables (the SSD class of failure) | mount / boot failure | loader mode and a full restore from backup (if the controller still answers) | keep writes rare; backups off the device |

## 8. Protection and security
Software cannot cause a power cut except by resets: a reset loop during writes multiplies the exposure (K3 native code, or a bug). Defence:
the reset path itself drains writes (R.030503-3); the boot-loop breaker ([B6.00.03 The boot-loop breaker](../../startup/08-boot-choice/03-boot-loop-breaker.md))
stops repeated resets. A physical attacker can cut power at will (8 s hold, battery); the design must be safe against that anyway
(R.030503-1/2). Cost: copies and CRCs. Persistence: a loss of the controller's tables is outside software control and permanent until a
full restore.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Collateral loss per cut, readable garbage (F.030503-1, -15) | T.03.201-W | 59 cuts during commits, no change outside the target; torn target sectors old, new or unreadable | any foreign change (then no file writing on the internal volume, copies everywhere); a readable sector equal to neither (CRC on every own block mandatory: it is) | p, R.030503-1/2 |
| Watchdog reset during an internal write | T.03.202-W | 20 resets 1 ms into a 64-sector write to the MUNIX area: target old / new / unreadable, nothing else changed | a change elsewhere: the warning-handler drain is mandatory | R.030503-3 |
| Does PWREN switch the chip's supply (F.030503-10/11) | T.03.006-C and T.03.214-W | not connected; the card still answers after PWREN 0 for 100 ms | connected / no answer, then identification works: a power cycle exists | R.030503-6 |
| Rail capacitance behind the 73 µs (F.030503-14) | T.03.035-C | 10-100 µF | — | § 3.3 (unchanged below 1 ms) |
| Firmware-slot retention (bit rot, collateral) | T.03.206-W | idle-time CRC sweep of FW1 / FW2 on every boot for a month: 0 mismatches | any mismatch: refresh or reinstall policy | R.030503-7 |

## 10. Cross-links
- [A1.02.10 Torn-write physics: what a power cut or reset does to a write in flight](../../physics/02-memory-physics/10-torn-write-physics.md) — what a cut program pulse leaves in the cells.
- [A1.09.09 Crash consistency: persistence models and atomicity by copies and logs](../../physics/09-mathematics/09-crash-consistency.md) — the general theory behind § 3.1.
- [A3.14.02 Hold-up time and the missing brown-out detector](../14-regulators-and-rails/02-hold-up-and-no-bod.md) — no power-fail warning on this SoC.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — which resets keep which chips powered.
- [A3.05.01 TM3F04GUAI: identity and geometry](01-identity-and-geometry.md) — the 128 KiB erase group.
- C6.01.02 The torn-write model and the damage radius — the kernel's torn-write model.
- C6.01.05 Recovery from an uncertain card state — what the driver does after a failed write.
- C6.01.08 Write admission and fences — the fences of C-8 and C-40.
- C6.01.11 The power-off rule: last write finished, then 100 ms with the clock running — no write in the last moments before power-off.
- C6.01.12 No reliable card power cycle: re-insertion is the last resort — what follows from the missing switch.
- C10.01.02 Power loss at every point — power loss across the whole system.
- C10.04.02 Watchdog pre-warning duties and re-arming — what the watchdog warning must do.
- C6.06.01 The settings store: the kernel's small whole-image store and its instances — the settings store and its mirrored ring.
- R1.01.10 C-10 The settings' second ring: alternated or mirrored — C-10, settled as a mirror.
- [A3.05.02 TM3F04GUAI: write and read behaviour](02-write-behaviour.md) — the busy times a cut can land in.
- [A3.06.03 microSD cards: cards from other players](../06-microsd-cards/03-cards-from-other-players.md) — TLC / QLC cards, where paired pages do apply.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:TM3F-V1.5` | Titan Micro SD NAND TM3FxxxUXX data sheet V1.5 (no power-loss statement) |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 11 EMMC, ch. 20 watchdog) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Table 2-2) |
| `REC:M12b` | device record M12b "M12b: settings store, the first flash writes", run 2026-12-27 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:hardware` | AP30 project notes: hardware facts (power-key observations) |
| `NOTES:loader-recovery` | AP30 project notes: loader and recovery (prose facts only) |
| `NOTES:research` | AP30 project research notes (private; FAST'13, Cai et al., relatives' sheets); conclusions re-derived in § 3 |
