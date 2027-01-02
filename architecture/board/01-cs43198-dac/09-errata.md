# A3.01.09 CS43198: errata and known behaviour (DRE, NOS pop, reserved codes)

> A3.01.09 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does the chip do that its data sheet does not say, and what must the driver do about it?
**Answer:** no public errata exist for the CS43198, CS43130 or CS43131. Known behaviour from others: **DRE** (dynamic range enhancement)
is undocumented, on after reset, and is blamed for a level-dependent distortion band 6-36 dB below full scale and for clicks at
−7.5/−15/−22.5/−29 dBFS on CS43131-class devices; turning it off costs ~12 dB of dynamic range on one device. The **NOS filter pops at
pause** (reproduced by Cirrus). Stock's "low gain" writes a **reserved OUT_FS code**. The undocumented 0x18xxxx / 0x0Cxxxx test-key writes
exist in stock and in open drivers. The data sheet's off-state power row does not add up. The working position keeps DRE on by default,
off only as a measured experiment, and mutes 150 ms before a NOS pause.
**Status:** WORKING (secondary sources; tests T.03.109-W, T.03.100-W).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030109-1 | No public errata for the CS43198, CS43130 or CS43131 (the maker's errata numbering, distributors and forums searched); the data sheet says to ask the maker | [U] | `NOTES:research` |
| F.030109-2 | Data-sheet revisions F1 → F2 changed one mask reset value and the temperature data | [S (the revision table is not in the held text copy)] | `NOTES:research` |
| F.030109-3 | A level-dependent distortion band about 6-36 dB below full scale is measured on many CS43131 and CS43198 devices; NOS mode, which turns DRE off, removes it | [S (a public measurement forum thread)] | `NOTES:research` |
| F.030109-4 | Clicks at −7.5, −15, −22.5, −29 dBFS on CS43131-type devices (the Echo Mini in the list); that measurement site blames Class H, the forum author does not | [S (a public measurement site)] | `NOTES:research` |
| F.030109-5 | DRE switch: 0x010010 = 0x99, `0x0C0001` = 0 (off) or 1 (on, plus 0x0C0056 = 0x2F), then 0x010010 = 0; found in an open driver for this part and in a public patch for a CS43131 player; a chip reset turns DRE on again | [S (the writes as reported from those drivers; effect not measured)] | `NOTES:research` |
| F.030109-6 | Price of DRE off: about 12 dB less dynamic range on one device (132.7 → 120.5 dB) | [S (the same forum measurements)] | `NOTES:research` |
| F.030109-7 | NOS filter: a pop at pause on the CS43198, reproduced by Cirrus and called a property of the filter | [S (a player maker's support article)] | `NOTES:research` |
| F.030109-8 | OUT_FS codes 00 and 01 are reserved on the CS43198; stock "low gain" writes 0x10 (OUT_FS 01) | [V DS1156F2 § 7.5.1 p. 111; V stock V1.7.8] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030109-9 | Register 0x090000 reads 0x0A after power-up while the data sheet gives 0x02 (reserved bit 3 set) | [M REC:M7a 2026-11-30 runs R2/R3] | `REC:M7a` |
| F.030109-10 | Stock writes the undocumented 0x180000 = 0x45 under the 0x99 key; the Echo Mini writes a 4-group 0x18xxxx block (mono-mode calibration in the data sheet) and Class H = 0x1F | [V stock V1.7.8; S for the Echo Mini] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030109-11 | Echo Mini release notes mention DAC DRE parameters (V2.4.0), a power-off pop (V1.4.0), audio clipping at track start (V1.6.2), occasional noise (V2.5.0) | [S (that product's public release notes)] | `NOTES:spec-audio` |
| F.030109-12 | Stock enables NOS by writing the filter bit only; the data sheet enables and disables NOS with an extra sequence | [V stock V1.7.8; V DS1156F2 § 5.8.1-5.8.2 p. 60-61] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030109-13 | The data sheet's off-state power row does not add up: 6 µA on VP at 3.6 V (= 21.6 µW) but "total 11 µW"; the row assumes all supplies but VP at 0 V, RESET low and the clock/data lines low | [V DS1156F2 Table 3-17 p. 21 (row 1, note 1); D for the arithmetic] | `DS:CS43198` |

## 3. Derivation
**D1. Why DRE is a suspect for detent clicks.** A DRE switches internal gain ranges with level; at each switch point a small step can
occur. The reported click levels are 7.5 dB apart, consistent with range switches, and the distortion band sits in the same region [S, D].
The clicks in REC:T36 occurred at −10 to −80 dB DAC volume on a −6 dBFS tone, i.e. output levels crossing those points on every detent; so
the detent test T.03.100-W includes a DRE-off fallback [D].

**D2. What the off-state row means for a budget.** Whichever figure is right (11 or 21.6 µW), it holds only with VA = VD = VL = VCP = 0 V
and VP = 3.6 V; whether GPIO2_2 removes those rails is not known (T.03.002-C), so neither figure may be used for the player's off state
until that is shown ([A3.01.11 CS43198: energy per state](11-energy.md)) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030109-1 | A chip reset turns DRE on again, so any DRE setting other than the reset state must be re-applied in every full set-up. Whether DRE is ever switched off is a choice (choice: C7.06.05 The DAC's automatic behaviours, set deliberately); the working position is on by default, off only as an experiment after T.03.109-W or T.03.100-W shows it matters | F.030109-3..6 | 0 · ≈ 20 B code (4 writes) · ≈ 0.7 ms of I2C per set-up when off · 0 | 12 dB of dynamic range lost for nothing, or a setting silently undone by a reset | WORKING |
| R.030109-2 | With NOS selected: soft mute, 150 ms, before any pause; NOS changes follow the data sheet's § 5.8 sequence (the same pause rule as R.030106-5 in [A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](06-ramps-and-auto-mute.md)) | F.030109-7, F.030109-12 | 0 · ≈ 40 B code · 150 ms per pause with NOS · 0 | pop at pause / filter change | WORKING |
| R.030109-3 | No reserved OUT_FS codes ([A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) R.030103-5) | F.030109-8 | 0 · 0 · 0 · 0 | undefined level | SETTLED (forced by F.030109-8) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030109-1 | DAC reset while DRE-off is chosen | re-apply DRE off in the full set-up | T.03.117-W |
| E.030109-2 | Slow fade through −7.5…−29 dBFS | faint ticks or nothing with DRE on | T.03.109-W |

## 6. Optimisations
None: DRE off trades dynamic range for the removal of a suspected artefact; it is a quality choice, not an optimisation.

## 7. Corruption modes
None: these behaviours change sound quality, not stored state; a reset restores DRE on (F.030109-5).

## 8. Protection and security
None: the undocumented registers are reachable only by code that can already write every DAC register (K3), and nothing they hold
survives a DAC power cycle.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| DRE as the tick source (F.030109-3/-4) | T.03.109-W | 1 kHz fading 0 → −40 dBFS at fixed volume: faint ticks or nothing with DRE on, nothing off | ticks with both → DRE not the cause | R.030109-1 |
| Detent clicks: SZC vs DRE | T.03.100-W | mode 11 softer; if not, DRE off removes it | neither → core-B ramp | R.030109-1 |
| Errata from the maker (F.030109-1) | none (a request to the maker) | none exist | a list arrives | every rule here |

## 10. Cross-links
- [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) — the registers these behaviours touch.
- [A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](06-ramps-and-auto-mute.md) — the other suspect for detent clicks.
- C7.06.05 The DAC's automatic behaviours, set deliberately — whether DRE stays on.
- [A3.01.10 CS43198: faults, and scrubbing by read-back](10-faults-and-scrubbing.md) — what a reset undoes.
- [A3.01.11 CS43198: energy per state](11-energy.md) — where the off-state figure is used.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:M7a` | device record M7a "M7a: CS43198 bring-up, silent (T5 step 1, AU-A1 part, AU-A5)", run 2026-11-30; munix docs/m7a.md @8e4d7b4 (public) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
