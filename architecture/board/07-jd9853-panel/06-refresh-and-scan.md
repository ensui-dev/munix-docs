# A3.07.06 JD9853 panel: refresh and scan

> A3.07.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** How does the panel refresh itself, in which direction does it scan, how precise is its period, and what can the SoC see of it?
**Answer.** A command-mode (DBI) panel refreshes from its own frame memory with its own **10 MHz RC oscillator (± 5 % across parts, at
25 °C)**: the SoC is not in the refresh loop and a still picture costs it nothing. Measured on one unit: period **16.68 ± 0.01 ms (59.95 Hz)**,
one straight sawtooth, scanning **native rows from row 0 (screen right) towards the left**, crossing the 296 visible rows in ~0.9 of the period
(~15 ms, short blanking); row time T_r ≈ 50.7-52.1 µs. The phase is invisible: **no TE line and no RD** reach the SoC (so no scan-line read).
At the measured drift the phase against the crystal walks a whole period in ~28 s. The frame rate is set by the undocumented vendor register
C4 (00 = 60 Hz, 04 = 53, 08 = 42, per a demo-code comment). The tear-free theorem built on these facts is C8.01.09's.
**Status:** SETTLED (measured on one unit); TE routing and C4 are open (T.03.222-B, T.03.223-W).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030706-1 | Internal oscillator: RC, 10 MHz, tolerance ± 5 % **at 25 °C**; the frequency "can be adjusted according to internal register setting"; no temperature or supply coefficient is given | [V prelim DS:JD9853-V1.01 § 8.4 p. 70] | `DS:JD9853-V1.01` |
| F.030706-2 | Refresh period 16.68 ± 0.01 ms (59.95 Hz), one sawtooth; 5,500 scan fronts located in 29 s of 240 fps video | [M REC:M4n 2026-11-25 R2] | `REC:M4n` |
| F.030706-3 | Scan order: physical (native) rows, row 0 at the screen's right edge towards the left; a native row = one screen column | [M REC:M4n 2026-11-25 R1 / R2] | `REC:M4n` |
| F.030706-4 | The scan front crosses the 296 visible rows in ~0.9 T_f (~15 ms): short vertical blanking | [M REC:M4n 2026-11-25] | `REC:M4n` |
| F.030706-5 | Row time T_r ≈ 15 ms / 296 = 50.7 µs; if all 320 rows were scanned uniformly 52.1 µs; take T_r in [50.7, 52.1] µs | [D from M REC:M4n 2026-11-25] | `REC:M4n` |
| F.030706-6 | Drift against the 24 MHz crystal ≤ 0.01 ms per period (6 × 10^-4) over 29 s; zero drift found at 16.69 ms pacing | [M REC:M4n 2026-11-25] | `REC:M4n` |
| F.030706-7 | Phase visibility: none: no TE pin and no RD (for the scan-line read GSCAN 45h) at the SoC; the controller has a TE output (mode 1: V-blank; mode 2: V + 320 H pulses), switched on by `35 00`; whether the flex carries it is unknown | [V TRM:RKNANOD-1.0 ch. 15 Table 15-1 p. 286; V prelim DS:JD9853-V1.01 § 8.3.1 p. 66, § 9.2.33 p. 149; U flex] | `TRM:RKNANOD-1.0` · `DS:JD9853-V1.01` |
| F.A30706-1 | TE timing at 60 Hz: V-blank high duration tvdh ≥ 1,000 µs; H high thdh ≤ 500 µs; the low durations are "TBD"; TE edges ≤ 15 ns | [V prelim DS:JD9853-V1.01 § 8.3.2 p. 67] | `DS:JD9853-V1.01` |
| F.030706-8 | Frame-rate register: page 0 `C4` byte 1: 00 = 60 Hz, 04 = 53 Hz, 08 = 42 Hz; byte 3 0x94 = 296 lines | [S reference module's demo comment; V prelim DS:JD9853-V1.01 § 9.1.2 p. 92 (TBD)] | `NOTES:research` · `DS:JD9853-V1.01` |
| F.030706-9 | An RC oscillator also moves with temperature and supply; the sheet gives no figure for it | [S RC oscillator behaviour; V prelim DS:JD9853-V1.01 § 8.4 p. 70 (absence); U size] | `NOTES:research` · `DS:JD9853-V1.01` |
| F.030706-10 | LC response of small IPS modules typically 25-35 ms rise + fall; "visible response-time ghosting of a fast-moving bar" was seen; it slows strongly in the cold | [S IPS module figures; M REC:M4d 2026-11-25; U factor] | `NOTES:research` · `REC:M4d` |
| F.030706-11 | Native-order writes: a moving bar written in scan order stays straight; in screen order it breaks | [M REC:M4n 2026-11-25] | `REC:M4n` |
| F.030706-12 | Locked pacing with fast writes: native order at 16.68 ms shows a tear ~5 % of 7.6 s; at 16.66 / 16.70 ms the tear drifts (+0.19 / −0.09 screen widths per second), visible 36 / 43 % of the time | [M REC:M4n 2026-11-25 R2] | `REC:M4n` |
| F.030706-13 | The display service on the device: no torn frame in 11,681 frames at 240 fps (paced native-order flushes) | [M REC:T13 2026-12-26 R2] | `REC:T13` |

## 3. Derivation
**3.1 Period spread between units.** T_frame ∈ 16.68 × (1 ± 0.05) = [15.85, 17.51] ms if the ± 5 % oscillator spread applies to the period
[D]. Condition: the ± 5 % holds at 25 °C; temperature and supply add an unknown amount (F.030706-9). So a fixed pacing constant cannot fit all
units; each unit's period is measured (or the pacing never assumes phase).

**3.2 Phase walk.** A fixed timer of period P against the panel's T_f walks one full period in T_f² / |T_f − P|; at the measured drift
(0.01 ms per period) that is 16.68² / 0.01 ms ≈ 27.8 s [D]. No fixed phase can be held without feedback, and no feedback exists (no TE).

**3.3 Command-mode consequences.** Because the panel scans its own frame memory, (a) a still screen costs the SoC no bus, memory or CPU; (b) the
frame buffer in SoC RAM is a software convenience; (c) SoC-side display energy ∝ changed pixels, not time [D].

**3.4 LC response limit.** If rise + fall ≈ 25-35 ms [S], content moving faster than about one LC response per pixel pitch smears whatever the
kernel does; above ~30 fps scrolling gains little visible sharpness on this glass [D; U until measured].

**3.5 Lower frame rate.** The controller's dynamic part scales with α C V² f [S]; 42 Hz instead of 60 cuts it by 30 % (1 − 42/60) [D]; the split
of the ~15 mA into static and dynamic parts is unknown; IPS at 42 Hz may flicker with column inversion [S]. Pacing must change with it
(≈ 23.8 ms, to be measured).

**3.6 Blanking against TE.** The sheet's TE V-blank high is ≥ 1 ms at 60 Hz (F.A30706-1); the measured blanking (~0.1 T_f ≈ 1.7 ms) fits it [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030706-1 | The scan phase is unobservable and drifts, and the period varies by part: software must never assume a phase, and pacing needs at least one measured period between flushes of the same region (choice of pacing: C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit) | § 3.1-3.2 | 4 B · ~30 B [E] · one timer per flush · 0 | two frames mixed in one pass | SETTLED (forced by F.030706-6, F.030706-7) |
| R.030706-2 | Anything animated must be streamed in native order (along the scan, row 0 first) | F.030706-3, F.030706-11 | 0 · 0 (a rotation in the frame buffer) · 0 · 0 | tearing at every phase but the blanking | SETTLED (forced by F.030706-3) |
| R.030706-3 | A frame-rate change (C4) changes the panel period: the pacing constant must change in the same step | § 3.5 | 0 · ~8 B [E] · 0 · 0 | pacing against a wrong period | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030706-1 | Cold: the RC moves 1-3 % [U], LC slows | matched timing degrades gracefully (tear-free fraction ≥ 97 % at 3 %, C8.01.09); ghosting accepted | T.03.229-W |
| E.030706-2 | A unit whose period differs by ± 5 % | per-unit measurement (calibration screen optional) | none |
| E.030706-3 | TE found routed to a GPIO | closed-loop sync replaces the open-loop scheme | T.03.222-B |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030706-1 | 42 Hz on still screens | ≤ 30 % of the panel's dynamic current | flicker risk, pacing change | low | T.03.223-W, T.03.224-B | C4.02.10 Screen |
| O.030706-2 | Cap animation near 30 fps | CPU and bus time; the LC smears faster motion anyway | perceived smoothness | medium | T.03.226-W | C8.08.03 Optimisations across display and input: every lever of C8 in one list, with the energy ranking |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030706-1 | One displayed pass (torn) | the write front crosses the scan front | none (visual) | next frame | R.030706-1/2 |
| C.030706-2 | Frame rate / line count | C4 written wrongly (vendor page) | visual flicker | full re-init | R.030706-3; C4 only from the table |

## 8. Protection and security
None known beyond the display service's ownership of the VOP: the scan is internal to the panel and unreachable; a wrong C4 is a vendor
command, closed by [A3.07.02 JD9853 panel: commands used and commands forbidden](02-commands-used-and-forbidden.md). No persistence.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Is TE routed to a SoC pin (F.030706-7) | T.03.222-B | scope the FPC TE pin; no free GPIO input sees 59.95 Hz with TE on (35 00) | a GPIO toggling at 59.95 Hz: closed-loop sync | E.030706-3 |
| C4 frame-rate byte (F.030706-8) | T.03.223-W | 16.7 / 18.9 / 23.8 ms ± 5 % | unchanged | R.030706-3 |
| T_r uniformity; T_f against temperature (F.030706-9) | T.03.229-W | constant slope; T_f drift ≤ 3 % cold | a curved scan; > 5 % | C8.01.09 calibration |
| LC response time (F.030706-10) | T.03.226-W | rise + fall 20-40 ms, longer cold | < 10 ms (higher animation rates pay) | O.030706-2 |

## 10. Cross-links
- [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../../physics/03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) — why an RC oscillator drifts.
- [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](../../physics/07-electromechanics-and-perception/04-lcd-physics.md) — LC response and inversion.
- [A3.07.01 JD9853 panel: identity and glass](01-identity-and-glass.md) — native rows against screen columns.
- C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f — tear-free writing without TE.
- C8.01.10 Pacing and rectangles: one flush per panel period, matched timing for animation, band padding, a flash limit — pacing built on the measured period.
- C8.06.01 Press to photons: the chain, its floors (best ~31, typical ~51, worst ~97 ms at core A 144 MHz) and the levers — what the scan adds to input latency.
- [A3.07.05 JD9853 panel: bus timing limits](05-bus-timing.md) — the bus speed that can match the scan.
- [A3.07.08 JD9853 panel: energy](08-energy.md) — what the refresh costs.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 8.3, § 8.4, § 9.1.2, § 9.2.33 |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 15, Table 15-1) |
| `REC:M4n` | device record M4N "native-orientation panel writes", runs R1-R2 2026-11-25 |
| `REC:M4d` | device record M4D "DMA display flushes and the 200 MHz clock", run 2026-11-25 |
| `REC:T13` | device record T13 "T13: the display service", runs 2026-12-21 and 2026-12-26 |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private; the reference module's demo comment, IPS figures) |
