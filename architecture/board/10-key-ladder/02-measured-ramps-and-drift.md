# A3.10.02 Key ladder: measured ramps, drift and per-unit thresholds

> A3.10.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how does the code move during a press and a release, how far can settled codes drift, and what does that force on the borders?
**Answer:** every press makes the code ramp down through higher slots and settle in 0-13 ms (Right 0, A 0, Up 5, B 6, Left 8, Down 11, Select 13,
Start 13 ms); at ~20 ms the code is still 15-95 codes above settled (B 824 vs 731). Two mechanisms fit: an RC low-pass on the node (upper keys)
and falling contact resistance as the dome collapses (low keys, ~1 kΩ). Releases rise with τ_rel = C R_p (16-30 ms): a low key crosses 950 only
40-80 ms after release. Because the code always approaches from above, a border placed low delays the lower key: with midpoints, B at 20 ms reads
inside A's slot. So borders sit just below the higher key, B_k = c_(k+1) − M_(k+1), with M_k = 15 + 0.045 · c_k until ratiometry is proven
(B/A border ≈ 800; B then decided at ≈ 28 ms), M = 15 afterwards (838).
**Status:** the border rule SETTLED (C-17); the margin WORKING (C-12).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031002-1 | Settling into the stock slot after leaving released: Right 0, A 0, Up 5, B 6, Left 8, Down 11, Select 13, Start 13 ms | [M REC:M5 2026-11-29 R1/R2, 1 ms sampling] | `REC:M5` |
| F.031002-2 | At ~20 ms the code is still above settled: Up 136-138, Left 278, Down 404, Select 541, Start 661, B 824, A 929 (15-95 codes) | [M REC:M5b 2026-11-29 R1] | `REC:M5b` |
| F.031002-3 | Working rule: key = the lowest slot that stays 3 samples (1 ms sampling), decided 20 ms after leaving released; released after 3 released samples; all 8 keys right | [M REC:M5 2026-11-29 R2; M REC:M5b 2026-11-29 R1; V munix@8e4d7b4:services/input/input.c lines 6-9, 276-322] | `REC:M5` · `REC:M5b` · `CODE:munix@8e4d7b4` |
| F.031002-4 | The first stable slot is wrong: the code passes through higher slots on the way down (Down read as Start, B as A in the first run) | [M REC:M5 2026-11-29 R1] | `REC:M5` |
| F.031002-5 | Contact bounce adds 0-5 ms of slot changes (logged as bounces) | [M REC:M5 2026-11-29] | `REC:M5` |
| F.031002-6 | Stock slot A starts at 850, 3-4 codes (0.4 %) below the settled 853-854; MUNIX uses the same slots today | [M REC:M5; V stock V1.7.8; V munix@8e4d7b4:boards/ap30/board.toml] | `REC:M5` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.031002-7 | Long press 400 ms, repeat 120 ms (stock nominal) proven on the device; a tap shorter than 20 ms is still reported (decided at release) | [M REC:M5b 2026-11-29 R1; V munix@8e4d7b4:services/input/include/munix/input.h:52] | `REC:M5b` · `CODE:munix@8e4d7b4` |
| F.031002-8 | Reference trim ± 4 % (2.4-2.6 V); analogue supply 3.3 V ± 10 %; a regulated rail moves by a few tenths of a percent with load and temperature | [V TRM:RKNANOD-1.0 GRF_VREF_CON § 17.4 p. 314; V prelim DS:RKNANOD-1.8 § 1.2.13 p. 11; S regulator behaviour] | `TRM:RKNANOD-1.0` · `DS:RKNANOD-1.8` |
| F.A31002-1 | MUNIX polls the ladder every 1 ms while anything is pressed and for 200 ms after, every 10 ms at rest (low-wake mode, on by default); the first sample of a press at rest comes up to 10 ms late | [V munix@8e4d7b4:services/input/input.c lines 395-412, 512-514; M REC:T12 2026-12-21 R1 (keys "just as immediate")] | `CODE:munix@8e4d7b4` · `REC:T12` |

The converter's own figures (INL, noise, clock) and the reference conflict are in [A3.10.01 Key ladder: the circuit](01-circuit.md) (F.031001-8,
F.031001-14).

## 3. Derivation
**3.1 Two ramp mechanisms.** (a) RC: on press, exponential from released to V_k with τ_k = C R_th,k; the tails give τ = 20 ms / ln((1023 − c_k)/(c_20 − c_k))
→ Up 5.0, Left 6.5, Down 7.1, Select 8.7, Start 9.7, B 17.5, A 25 ms; τ_k / (c_k/1023) ≈ 42, 27, 20, 18, 16, 24, 30 ms: roughly constant (16-30 ms) for the
upper six, too large for Up [D]. (b) Contact resistance R_c in series with R_k: ΔV ≈ V_p R_p R_c / (R_p + R_k)²; Up's +16 codes at 20 ms → R_c ≈ 1.05 kΩ
(R_k + R_c = 51 k × 137/886 = 7.89 k vs 6.84 k); for A the same 1 kΩ moves < 1 code; for Right ~20 codes, still inside its slot [D]. Conclusion: (a) for the
upper keys + (b) for the low keys [D]. A single exponential over-predicts the measured settle (B: 16 ms predicted vs 6 ms measured): fast start, slow tail
[D]. Condition: R_p = 51 kΩ (reference board), room temperature.

**3.2 Release.** t_rel,k = τ_rel × ln((1023 − c_k)/(1023 − 950)): Right 2.64 τ_rel = 42-79 ms; Up 2.51 τ_rel; Down 2.2 τ_rel; A 0.85 τ_rel = 14-25 ms [D]. If the
pull-up rail is above V_ref (3.3 V = code 1351 against 2.5 V), the rise crosses 950 sooner (Right 1.21 τ_rel).

**3.3 Why midpoints fail.** Midpoint B/A = (731 + 853)/2 = 792; B at 20 ms reads 824 > 792 → named A [D from F.031002-2]. Stock's 850 puts 824 in B: it trades
A's static margin (3-4 codes) for B's speed. Other 20 ms tails sit inside their midpoint slots by only 8 (Start 661 vs 669.5) and 6 codes (Select 541 vs 547.5)
[D].

**3.4 Border rule.** B_k = c_(k+1) − M_(k+1): the higher key keeps exactly its drift margin, the lower key gets the rest of the gap for its falling tail.
Margin: ratiometric with 1 % resistors → 3 (resistors) + 2 (noise) + 2 (INL) = 7, × 2 safety ≈ M₀ = 15; non-ratiometric → add the rail / reference tolerance
≈ 4-5 % of the code: **M_k = 15 + 0.045 · c_k** (15 at Right, 53 at A) [D]. Borders, non-ratiometric: 101 / 216 / 334 / 450 / 566 / 683 / **800** / 950 (A /
released stays 950); every 20 ms tail lies inside its slot except B (824 > 800). Ratiometric (M = 15): 106 / 227 / 350 / 472 / 593 / 716 / 838 / 950, and a
20 ms decision works for all keys [D]. With the non-ratiometric B/A border 800, B's tail 731 + 292 e^(−t/17.5 ms) crosses 800 at ≈ 25.3 ms; + 3 samples →
t_dec,B ≈ 28 ms; every other key keeps 20 ms: the price of not knowing the reference is ≈ 8 ms on B only [D]. A flat M = 40 (B/A 813) is neither
rule: too wide for Up, too narrow for A.

**3.5 Decision proof (summary; proof in C8.03.01).** The code is non-increasing during a press (both mechanisms approach V_k from above; bounce jumps up,
never below V_k), so "the lowest slot stable for m samples at t_dec" names the right key if the key's slot is reached by t_dec − m T_s and noise stays
inside the margin [D].

**3.6 Latency floor.** A ladder press cannot be decided reliably in under ~13-15 ms on this board; 20 ms holds only with borders that leave the falling
tail room [M F.031002-1; D]. At rest MUNIX samples every 10 ms (F.A31002-1), so the first sample comes 0-10 ms after the press and the decision 20 ms
after that first sample: 20-30 ms from the press [D]. The rest period is C-50's choice (C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source).

**3.7 Per-unit refinement.** Learn only from samples inside the key's current slot; move a border by ≤ M from the shipped value; keep borders strictly
increasing and between neighbours' settled codes: a corrupted or hostile calibration then shifts a border by at most M and never swaps keys [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031002-1 | The border between key k and k+1 is c_(k+1) − M_(k+1) from the board's measured codes (never midpoints); M_k = 15 + 0.045 · c_k until T.03.024-W, 15 after; any per-unit refinement is bounded as in § 3.7 (tables and code: C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift) | § 3.3-3.4, § 3.7 | 16 B (8 borders) · ~80 B [E] · 0 per sample · 0 | B named A at 20 ms (midpoints), A lost by 0.4 % drift (stock slots) | SETTLED (C-17; margin WORKING C-12) |
| R.031002-2 | A decoder decides a press only after the ramp can have reached the key's slot (≥ 20 ms after leaving released with the ratiometric borders, ≈ 28 ms for B with the non-ratiometric ones), as the lowest slot stable for 3 samples at 1 ms; never the first stable slot | F.031002-3, F.031002-4, § 3.4-3.5 | 8 B [E] · ~120 B [E] · 20-30 ADC reads per press · 0 | misread keys | SETTLED (forced by F.031002-2, F.031002-4) |
| R.031002-3 | The rising ramp after a release passes through higher slots: a decoder must not read it as presses of other keys (a new press only after the code has reached released, or after a recognised release edge; which one is a choice: fast release, O.031002-1) | § 3.2 | 1 B · ~20 B [E] · 0 · 0 | a release read as a press of a higher key | SETTLED (forced by F.031002-2 and § 3.2) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031002-1 | Cold: contact resistance and τ change, tails lengthen | lengthen t_dec per key if off-centre counts rise | T.03.239-W |
| E.031002-2 | Roll: second key pressed without releasing the first | the code drops to the lower key; keep the first identity until release | none |
| E.031002-3 | Key pressed during another's 20 ms window | undefined by the ladder; the lower wins | none |
| E.031002-4 | Jack insertion / USB transients coupling into ADC1 | one-sample disturbances; the 3-sample rule rejects them | none |
| E.031002-5 | Press from rest | the first sample comes ≤ 10 ms late (F.A31002-1); decision 20-30 ms after the press | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031002-1 | Fast release: a release is a rise out of the held slot by a hysteresis (± 30 codes), not the arrival at 950 | releases 40-80 ms sooner for low keys | 0 · ~30 B [E] · 0 · 0; risk: a wobbling contact releases early | high | T.03.240-W | C8.03.04 Press/release pairing: one release for every press, early releases, stuck keys |
| O.031002-2 | Adaptive decision time: decide when the slot is the lowest possible given the RC slope | presses in ~8-12 ms for most keys | 16 B (per-key τ) · ~150 B [E] · a few multiplies per sample · 0; a wrong extrapolation names a higher key | low | T.03.239-W | C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.031002-1 | Key identity | a border too close to a drifting code | off-centre count per key | widen M, lengthen t_dec | R.031002-1 |
| C.031002-2 | Stored per-unit calibration | corrupted or hostile values | the § 3.7 checks at load | ignore it, use the shipped borders | R.031002-1 (bounded refinement) |

## 8. Protection and security
Borders are data of the input service; a corrupted or hostile calibration can move a border by at most M and never swap keys (§ 3.7), so it cannot hide the
Function key behind another key. Detection: the per-key off-centre counter. Attacker class K3 (code with the input service's rights) could rewrite the table;
a stored calibration is persistent and therefore checked at every load. Cost: 8 counters (8 B) and the load check.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| RC vs contact resistance; C and R_p | T.03.239-W | 100 µs logging, slow and fast fingers: upper keys a speed-independent exponential (τ 15-30 ms × c_k/1023), low keys a speed-dependent onset | identical curves for all (pure RC) or a step (no capacitor) | § 3.1, O.031002-2 |
| Release times | T.03.240-W | Right 40-80 ms, A 14-25 ms to ≥ 950 | all < 5 ms (no node capacitor) | O.031002-1 |
| Ratiometric (drift margin M) | T.03.024-W | codes unchanged with the trim | ~4 % shift | § 3.4, R.031002-1 |

## 10. Cross-links
- [A3.10.01 Key ladder: the circuit](01-circuit.md) — topology, codes and the reference conflict.
- [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../../physics/07-electromechanics-and-perception/01-contact-bounce.md) — the m-of-m sampler.
- [A1.07.03 Resistor-ladder keypads: the RC ramp, thresholds that hug the higher key, the decision theorem](../../physics/07-electromechanics-and-perception/03-resistor-ladder-keypads.md) — the general law behind § 3.4-3.5.
- C8.03.02 Key-ladder thresholds: borders just below the higher key, margins sized for drift — the border table and per-unit refinement.
- C8.03.01 Key-ladder decoding: the lowest slot steady for three samples names the key — the decision proof.
- C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source — the rest period (C-50).
- C8.03.04 Press/release pairing: one release for every press, early releases, stuck keys — press / release pairing and fast release.
- C8.06.01 Press to photons: the chain, its floors (best ~31, typical ~51, worst ~97 ms at core A 144 MHz) and the levers — the latency floor in the whole chain.
- R1.01.17 C-17 Key-ladder borders: midway or just below the higher key — the settled border rule.
- R1.01.50 C-50 How often the key ladder is polled at rest — the rest period.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M5` | device record M5 "live input and power monitor", run 2026-11-29 (public) |
| `REC:M5b` | device record M5b "input service, power-off and charge screen", run 2026-11-29 (public) |
| `REC:T12` | device record T12 "input wake-ups", run 2026-12-21 (public) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8; behaviour described in prose |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
