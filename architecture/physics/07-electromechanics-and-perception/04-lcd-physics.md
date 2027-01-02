# A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem

> A1.07.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does a command-mode IPS panel do physically between our writes, and when does an update tear if the scan position is
invisible?
**Answer.** A command-mode (DBI) panel scans its own frame memory (GRAM) with its own RC oscillator, so a static picture costs the SoC nothing
and SoC-side display energy is proportional to changed pixels. The liquid crystal settles in milliseconds (typically 25-35 ms rise + fall for
small IPS modules; slower when cold), so motion faster than about one response per pixel smears whatever software does. Cells need alternating
drive polarity (DC balance), which the controller provides only while it displays, so power removal without DISPOFF + SLPIN, or a static picture
left on behind a dark backlight, risks retention. With no TE and no RD on this board the scan phase is unknowable and drifts through a whole
period every ≈ 28 s; the **tear theorem** gives the tear-free phase fraction of an update written in scan order:
**F = max(0, 1 − (N − 1)·|T_r − T_w|/T_f)**. Tearing is fixed by writing **as fast as the scan, no faster** (≈ 98 % at the matched setting),
not by writing faster (≈ 38-49 % at the fastest setting).
**Status:** theorem [D]; scan facts [M]; LC response [S]/[U] (T.03.226-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010704-1 | Controller Jadard JD9853; glass 2.0" IPS, natively 240 columns × 320 rows (portrait); 296 rows lit (rows 296..319 beyond the glass); rounded corners of radius 60 ± 1 px. (home: [A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md)) | [V prelim JD9853 V1.01 § 8] / [M REC:M4N R2, REC:M4 R9-R11] | JD9853 V1.01; REC:M4N; REC:M4 |
| F.010704-2 | Interface 8-bit i8080 (DBI type B), write-only on this board: no RD and no TE reach a SoC pin. (home: [A2.21.01 VOP in MCU mode: the i8080 display controller](../../chip/21-vop/01-mcu-mode.md)) | [V] / [M board wiring] | RKNanoD TRM V1.0 ch. 15 table 15-1 p. 286; board photographs |
| F.010704-3 | GRAM holds 240 × 320 × 16 bit = 153,600 B at COLMOD 0x05 (native depth 16 or 18 bit [U]); sleep keeps GRAM (DISPOFF + SLPIN 2 s, SLPOUT + DISPON: the old picture returns). | [D] / [M REC:M4 R10] / [V prelim JD9853 § 8.6.1] | REC:M4; JD9853 V1.01 |
| F.010704-4 | Internal oscillator 10 MHz RC, ± 5 % at 25 °C. | [V prelim] | JD9853 V1.01 § 8.4 |
| F.010704-5 | Refresh T_f = 16.68 ± 0.01 ms (59.95 Hz), one sawtooth, scan along native rows from row 0 (screen right edge) to the left; the visible 296 rows are crossed in ≈ 0.9 T_f (≈ 15 ms); drift against our crystal ≤ 0.01 ms per period (6e-4). | [M REC:M4N, one unit, room temperature] | REC:M4N (5,500 scan fronts in 29 s of 240 fps video) |
| F.010704-6 | Writes in native (scan) order keep a moving bar straight; screen-order writes break it. Fast writes paced at 16.68 ms: tear visible ≈ 5 % of 7.6 s; at 16.66 / 16.70 ms the tear drifts (+0.19 / −0.09 screen widths per second), visible 36 / 43 % of the time. No torn frame in 11,681 frames at 240 fps with paced native-order flushes. | [M REC:M4N R2, REC:T13 R2] | REC:M4N; REC:T13 |
| F.010704-7 | Small IPS modules list ≈ 25-35 ms rise + fall; LC viscosity rises as temperature falls (slower response); ghosting of a fast bar observed. | [S] (typical data) / [U] (ours) / [M REC:M4D] | module datasheets of the class; REC:M4D |
| F.010704-8 | LC cells must be driven with alternating polarity (frame or line inversion inside the controller) or ions migrate and a picture sticks; the IPS retention risk is small but nonzero. Stock's screen-off = backlight off only. | [S] / [V stock V1.8.3 code] | LC display texts; stock firmware |
| F.010704-9 | Sleep timing: after SLPIN 5 ms before any command, 120 ms before SLPOUT; after SLPOUT 5 ms before any command, 120 ms before SLPIN; the picture takes up to 120 ms and starts with 2 blank frames. Hardware reset low ≥ 10 µs, 5 ms to the first command, 120 ms before SLPOUT if the panel was awake. | [V prelim] | JD9853 V1.01 §§ 9.2.11-12, 10.3.6, 8.7 |
| F.010704-10 | Supply current 15 mA displaying, 30 µA asleep (the module's sheet; our module is another version of the same glass and tuning). | [S rel: ER-TFT020A1-4 module] | ER-TFT020A1-4 module data § 4.3 |
| F.010704-11 | Frame-rate register page 0 C4 byte 1: 00 = 60 Hz, 04 = 53 Hz, 08 = 42 Hz (vendor comment in a module demo; the JD9853 V1.01 leaves vendor commands "TBD"). | [S] | ER-TFT020A1-4 demo code comment; JD9853 V1.01 § 9.1.2 |
| F.010704-12 | VOP TIMING field maxima 15/63/31 → S + 3.5 = 112.5 hclk per byte: t_B,max = 562 ns at 200 MHz, 781 ns at 144 MHz, 1.125 µs at 100 MHz, 2.34 µs at 48 MHz, 3.13 µs at 36 MHz (the VOP runs on hclk = core A's clock). (home: [A2.21.01 VOP in MCU mode: the i8080 display controller](../../chip/21-vop/01-mcu-mode.md)) | [V] / [D] | RKNanoD TRM V1.0 § 15.4 field widths |

## 3. Derivation

### 3.1 Command mode: the refresh is not ours
A DBI panel scans its own GRAM with its own oscillator; the SoC is not in the refresh loop. So: a RAM frame buffer is a software convenience,
not a requirement (GRAM is the real frame store); SoC-side display energy ∝ changed pixels, not time; the scan phase is owned by an oscillator
software cannot see, so every synchronisation is open-loop [D from the interface type]. Contrast: a video-mode (RGB/DPI) panel must be streamed
every frame for ever.

### 3.2 The RC oscillator's drift
Per unit T_f ∈ [15.85, 17.51] ms if ± 5 % applies to the period [D]; an RC frequency also moves with temperature and supply [S; the JD9853
figure U]. At the measured drift the phase against any timer of ours walks a whole period in T_f²/ΔT = 16.68²/0.01 ms ≈ **27.8 s** [D]: no fixed
phase can be held without feedback.

### 3.3 LC response
After a pixel voltage changes, the LC director reorients against viscous torque: response time ∝ viscosity × gap² / elastic constant, rising
strongly as temperature falls [S, LC physics]. With 25-35 ms rise + fall, motion faster than about one response per pixel pitch smears; above
~30 fps a scrolling list gains little sharpness on this glass [D, U until T.03.226-W]. The latency budget ([A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](06-perception.md), C8.06.01 Press to photons: the chain, its floors (best ~31, typical ~51, worst ~97 ms at core A 144 MHz) and the levers) carries the
LC term.

### 3.4 DC balance and retention
The controller inverts polarity while it displays. Two situations break it: power removed without DISPOFF + SLPIN (the controller cannot run
its discharge sequence) and a static picture displayed for hours behind a dark backlight (stock's screen-off) [S]. Sleeping the panel removes
the risk and saves ≈ 15 mA [S rel]: 13 % of a 115 mA playback draw, i.e. ≈ 15 % more playback time (1/(1 − 0.13)) [D].

### 3.5 Write-only bus ⇒ panel state is believed, never known
No RD and no TE (F.010704-2): software can never read back GRAM (blending needs a RAM copy), read the panel's state registers (power mode 0Ah,
MADCTL 0Bh, ID), or learn the scan line [D]. Every rule that re-asserts panel state follows from this.

### 3.6 Tear theorem (tear-free phase fraction)
*Model.* Rows r = 0..N − 1 (N = 296 visible); the scan shows row r of pass k at k·T_f + r·T_r; row r is written at δ + r·T_w (T_w = per-row write
time = 480·t_B for a full native row); a pass shows a row new if it was written before the scan reached it; a pass is torn if it shows some rows
new and some old.
*Claim.* For N rows in scan order, constant T_w, δ uniform over a period: **F = max(0, 1 − (N − 1)|T_r − T_w|/T_f)**.
*Proof.* δ ∈ [0, T_f). Case T_w < T_r: pass 0 shows row r new iff δ + r·T_w < r·T_r, i.e. r > δ/(T_r − T_w); row 0 is old; pass 0 is torn iff some
r ≤ N − 1 is new, i.e. δ < (N − 1)(T_r − T_w); pass 1 is entirely new (δ < T_f, T_w < T_r), later passes too; the safe set has measure
T_f − (N − 1)(T_r − T_w). Case T_w > T_r: pass 0 is entirely old; pass 1 shows row r new iff r < (T_f − δ)/(T_w − T_r): torn iff δ > T_f − (N − 1)(T_w −
T_r); the safe set again has measure T_f − (N − 1)|T_r − T_w|. Case T_w = T_r: pass 0 all old, pass 1 all new: F = 1. Divide by T_f; clamp at 0. ∎ [D]
*Assumptions:* constant T_r [M: one straight sawtooth fits 5,500 fronts]; constant T_w (DMA stalls absorbed by the VOP FIFO, 1-7 µs [D]); rows
strictly in scan order; blanking ignored (it only adds safe phases for fast writes). *Breaks if:* writing against the scan (MADCTL MY flipped:
every phase tears except the blanking); a write pausing longer than the FIFO covers; T_r not constant across the frame (use the worst local slope).

### 3.7 Numbers (at the T-144 point and at today's 200 MHz)
T_r ∈ [50.7, 52.1] µs (15 ms / 296, or 16.68 ms / 320) [D from M]; N = 296, T_f = 16.68 ms; t_B = (S + 3.5)/f_hclk with S = the sum of the three
timing fields ([A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](../04-buses-and-signals/07-i8080-parallel-bus.md)):

| Bus setting (S) | t_B at 144 MHz | F at 144 MHz (T_r 50.7; 52.1 µs) | t_B at 200 MHz | F at 200 MHz (T_r 50.7; 52.1 µs) |
|---|---|---|---|---|
| 1/1/1 (S 3) | 45.1 ns | 49 % (46 %) | 32.5 ns | 38 % (35 %) |
| 1/2/1 (S 4, stock) | 52.1 ns | 56 % (53 %) | 37.5 ns | 42 % (40 %) |
| 2/6/2 (S 10) | 93.8 ns | 90 % (87 %) | 67.5 ns | 68 % (65 %) |
| 3/6/3 (S 12) | 107.6 ns | **98.2 %** (99.3 %) | 77.5 ns | 77 % (75 %) |
| 4/10/4 (S 18) | 149.3 ns | 46 % (48 %) | 107.5 ns | **98.4 %** (99.1 %) |

At 36 MHz (PV-36's lowest core-A step, 27.8 ns per hclk) even S = 0 gives t_B = 97 ns (T_w 46.7 µs): F ≈ 93 % (T_r 50.7) to 91 % (52.1); the
matched setting is S = 0-1 [D]. Cross-check at 200 MHz: fast writes drifting through all phases showed the tear 36-43 % of the time (F.010704-6);
the model predicts torn 58-65 % at 1/1/1-1/2/1; the measured share counts only frames where the bar crossed the tear line, so it must be lower;
the order agrees [D]. With one-hclk steps the best integer setting is within 1-2 % of T_r on any unit (± 5 % unit spread ≈ ± 1 step per byte) [D].
*The bus default is a different question:* the smallest in-spec setting is the default for static updates, and a faster setting is allowed only per
unit after a soak test (C-48, C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option); the matched setting above is for animation only.

### 3.8 Pacing, residual risk, temperature
Two updates within one period always produce a mixed pass if the second lands during the scan: at most one flush per period [D]. With F ≈ 98 %
the unsafe band is (N − 1)|T_r − T_w| ≈ 0.27-0.30 ms; at 0.01 ms drift per period a fixed pacing phase stays in it for ≈ 27-30 periods (≈ 0.5 s)
every ≈ 28 s [D]. A 1-3 % oscillator shift in the cold still gives F ≥ 1 − 295 × 0.03 × 52 µs / 16.68 ms = 97 % [D].

### 3.9 Partial rectangles
A rectangle spanning n native rows: F = 1 − (n − 1)|T_r − T_w|/T_f. A 4-column progress bar at the fastest setting: 1 − 3 × 35 µs/16.68 ms = 99.4 %.
A list row changed across the full width spans all 296 native rows but only ≈ 20 native columns: per-row time 40 B × t_B ≈ 1.5-2 µs ≪ T_r → F ≈
1 − 295 × 49 µs/16.68 ms = **13 %**: a horizontal band across the full width tears at most phases [D]. Matching a band of height h needs
t_B = T_r/(2h); with t_B,max (F.010704-12): h ≥ 45 px at 200 MHz, ≥ 33 px at 144 MHz, ≥ 23 px at 100 MHz, ≥ 11 px at 48 MHz, ≥ 9 px at 36 MHz;
a thinner band can be padded to that height with unchanged pixels (at 200 MHz 2.25× the bytes for a 20 px band, ≈ 15 ms of DMA, CPU free) [D].

### 3.10 Frame rate and panel energy
The controller's dynamic part (gate and source drivers charging line capacitances each frame) scales as αCV²f; the static part (oscillator,
bias, charge pumps) does not; 42 Hz instead of 60 cuts the dynamic part by 30 % [D]; the split of the 15 mA is [U]; IPS at 42 Hz may flicker with
column inversion [S]. Idle mode (8 colours) turns off grey-level reference amplifiers [S], saving [U]. Partial mode limits native rows = screen
columns.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010704-1 | The tear theorem holds only for rows written in the panel's scan order: a frame buffer and every streaming write must follow native order; rotation belongs to rendering or the build. The pipeline: C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f. | § 3.6 precondition | RAM 0 · code 0 (an order, not a feature) · cycles 0 (rotation at build time) · battery 0 | tears at every phase | SETTLED (forced by F.010704-5/6, § 3.6) |
| R.010704-2 | Two flushes inside one panel period always risk a mixed pass: at most one flush per period. The pacing: C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f. | § 3.8 | RAM 4 B · code ≈ 20 B · cycles < 20 per flush · battery 0 | mixed passes | SETTLED (forced by § 3.6) |
| R.010704-3 | Only a write speed matched to the scan (t_B ≈ T_r/480, § 3.7) keeps ≈ 98 % of phases tear-free; animated content needs it, static updates do not. Which setting is used when (the static default is the smallest in-spec setting, C-48): C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option, C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f. | § 3.6-3.7 | RAM 0 · code ≈ 40 B (timing per clock) · cycles: a flush takes 15.3 ms instead of 5.3 ms (DMA, CPU free) · battery ≈ 0 | F ≈ 40-50 % instead of ≈ 98 % | WORKING (T.09.001-W) |
| R.010704-4 | A pause or a reversed order inside an animated region breaks the theorem's assumptions, and a thin full-width band cannot be matched below the heights of § 3.9: an animated region must be one uninterrupted chain in scan order, never written against the scan, and padded to the matched minimum height. The rules: C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f. | § 3.6 "breaks if", § 3.9 | RAM 0 · code ≈ 60 B [D] · cycles: up to 2.25× the bytes of a thin band (DMA) · battery small | tears | WORKING |
| R.010704-5 | The panel cannot be read back (§ 3.5), so its state can only be believed: a shadow of it must be kept and re-asserted on wake and after resets, brown-outs or a "repair screen" request. The mechanism: C8.01.01 Panel shadows: the shadow is the only truth; re-set-up sequences as data behind the door: [B5.01.08 Chip sequences as data: the sequence runner (door operation 8)](../../startup/07-door-operations/08-chip-sequences-runner.md). | § 3.5 | RAM ≈ 16 B (shadow) · code ≈ 100 B [D] · cycles ≈ 10 commands per re-assert (≈ 20 µs) · battery 0 | a wrong orientation, colour or sleep state that lives for ever | WORKING |
| R.010704-6 | DC balance is kept only while the controller displays: turning the screen off by the backlight alone leaves a static picture driven for hours, and cutting power without DISPOFF + SLPIN skips the discharge; screen-off must sleep the panel, and power-off and planned resets must sleep it (≥ 5 ms; 120 ms if the supply is cut [U]) before POWERHOLD drops. The sequence: C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last, [B3.02.11 Teardown before every planned reboot: silence, masters stopped, core B parked, storage quiet, CRU/GRF restored, marker, reset](../../startup/04-first-set-up/11-planned-reboot-teardown.md). | § 3.4 | RAM 0 · code ≈ 30 B · cycles 2 commands · battery −15 mA while the screen is off [S rel]; +120 ms wake path | retention; 15 mA wasted | WORKING |
| R.010704-7 | The controller ignores commands inside its 5 ms / 120 ms windows and shows blank frames for up to 120 ms after SLPOUT: sleep transitions must be timed by timestamps (not blind delays), the new frame written inside the 120 ms picture window, the backlight switched on last. The state machine: C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last. | F.010704-9 | RAM 8 B (timestamps) · code ≈ 60 B [D] · cycles < 50 per transition · battery 0 | white or striped frames; commands ignored | SETTLED (forced by F.010704-9) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010704-1 | Boot from the loader: GRAM random | backlight off until the first full frame is in GRAM | — |
| E.010704-2 | Warm restart with the panel awake | reset pulse, then 120 ms before SLPOUT (stock's 100 ms low + ≈ 20 ms happens to work) | — |
| E.010704-3 | Screen-off < 120 ms after wake, or wake < 120 ms after SLPIN | queued by the state machine; the frame may be written during sleep | — |
| E.010704-4 | A flush overrunning the period (19.2 ms at 48 MHz with a slow setting) | the next flush late; 30 fps with the same tear statistics | — |
| E.010704-5 | Clock change during animation | recompute the matched timing; a half-step error (10 µs per row) gives F ≈ 91 % | — |
| E.010704-6 | Cold | slower LC (ghosting), shrinking bus margins | T.03.226-W |
| E.010704-7 | A later panel batch with a different controller | cannot be probed (no RD): the board description names controller and table | — |
| E.010704-8 | Hardware scroll, idle or partial mode left on after an app or a crash | re-assert NORON and VSCSAD 0 on app switch; full re-init after reboot | — |
| E.A10704-9 | Screen-off by backlight only | the picture stays driven for hours (retention risk) and the panel draws 15 mA | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010704-1 | Scan-matched timing during animations | tear-free ≈ 98 % of phases instead of ≈ 40-50 % | RAM 0 · code ≈ 40 B · cycles: flush 15.3 ms instead of 5.3 ms (DMA 92 % busy per period, CPU free); latency + 10 ms · battery ≈ 0 | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f | PENDING T.09.001-W |
| O.010704-2 | Per-unit calibration by a moving-bar screen | F → ≈ 100 % | RAM 2 B · code ≈ 200 B [U] (one screen) · cycles 0 at run time · battery 0 | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f | WORKING |
| O.010704-3 | Panel sleep during screen-off | ≈ 15 mA [S rel] | RAM 0 · code ≈ 30 B · cycles 2 commands · battery −15 mA; a 120 ms wake path hidden behind the frame write | C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last (munix@8e4d7b4 has it) | WORKING |
| O.010704-4 | Lower frame rate on still screens | part of 15 mA × 30 % [U] | RAM 0 · code ≈ 20 B · cycles: matched timing recomputed (T_r × 60/42) · battery small; flicker risk | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f | PENDING T.03.223-W |
| O.010704-5 | Hardware scroll for horizontal transitions | 480k B per frame instead of 142,080 (k = 8: 2.7 %) | RAM 0 · code ≈ 100 B [U] · cycles −97 % of DMA per transition frame · battery small; only 24 off-glass rows of scratch; vertical lists cannot use it | C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010704-1 | one displayed pass | tearing | none needed | the next pass (GRAM complete) | R.010704-1..4 |
| C.010704-2 | controller state (reset to defaults) | ESD into the flex or glass, a supply dip, a glitch on GPIO2_15 | none direct (write-only); indirect by a recorded brown-out or our own reset | re-assert; full re-init (≤ ≈ 250 ms) | R.010704-5 |
| C.010704-3 | LC cells (retention ghost) | a static picture for hours without inversion, or power loss without discharge | none | time; prevention only | R.010704-6 |
| C.010704-4 | the panel's one-time-programmable registers (VCOM, ID) | a vendor command beyond the stock table | none; irreversible | none | never send vendor commands beyond the stock table ([A3.07.02 JD9853 panel: commands used and commands forbidden](../../board/07-jd9853-panel/02-commands-used-and-forbidden.md)) |

## 8. Protection and security

Any native code can draw anything (spoofing a system screen), sleep, scroll or hold the panel in reset (**app from storage: MUNIX, partly fixed · native app built into the image: MUNIX, not fixed**); none of this damages hardware except
one-time-programmable vendor commands (never sent). There is no trusted on-screen mark: the trusted path is the Function key opening the
system sheet, delivered to the system alone (C-38; C8.07.02 Trusted path: the Function key as the secure attention key, and what no program can draw over). Only the display service touches the VOP and the panel lines. A program
cannot flush faster than once per period (service-enforced), so it cannot raise bus energy above the 60 fps bound.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| LC response of our glass | **T.03.226-W**: 240 fps video of a square toggling every 100 ms, room and cold | rise + fall 20-40 ms, longer cold | < 10 ms (higher animation rates pay) | an animation frame-rate cap |
| Scan-matched timing removes tearing | **T.09.001-W**: native order at the matched setting and its neighbours, a moving bar paced at 16.66 ms, 240 fps for 30 s; fit T_r | one setting never tears; neighbours ≈ 2-6 %; T_r 50.7-52.1 µs constant | every setting ≥ 30 %; a curved front | R.010704-3 |
| Does C4 set the frame rate; T_f spread with temperature | **T.03.223-W** (and T.03.229-W for temperature) | 16.7 / 18.9 / 23.8 ms ± 5 %; ≤ 3 % change cold | unchanged; > 5 % cold | O.010704-4; temperature-aware calibration |
| Is TE routed to any SoC pin? | **T.03.222-B** | no | a GPIO toggling at 59.95 Hz: closed-loop sync possible | the whole open-loop scheme |

## 10. Cross-links

- **Up:** [A1.04.07 The i8080 parallel bus: strobe timing in hclk, monotonic safety, latency inflation, energy per byte](../04-buses-and-signals/07-i8080-parallel-bus.md) — the i8080 byte-time law t_B = (S + 3.5)/f_hclk used in § 3.7; [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) — RC oscillators and why T_f drifts.
- **Down:** [A3.07.01 JD9853 panel: identity and glass](../../board/07-jd9853-panel/01-identity-and-glass.md) — the panel's identity and glass; [A3.07.02 JD9853 panel: commands used and commands forbidden](../../board/07-jd9853-panel/02-commands-used-and-forbidden.md) — its command set and what not to send; [A2.21.01 VOP in MCU mode: the i8080 display controller](../../chip/21-vop/01-mcu-mode.md) — the VOP that emits
  the bus cycles; C8.01.01 Panel shadows: the shadow is the only truth — panel state shadow and re-assertion; C8.01.02 Sleep and wake: a timestamped state machine, the frame written inside the 120 ms window, backlight last — sleep and wake state machine; C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option — bus timing
  policy (C-48); C8.01.09 The tear-free theorem: F = 1 − (N − 1)\|T_r − T_w\| / T_f — scan-order streaming, pacing and matched timing; C8.06.01 Press to photons: the chain, its floors (best ~31, typical ~51, worst ~97 ms at core A 144 MHz) and the levers — the latency budget with the LC term.
- **Sideways:** [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](05-led-backlight-and-flicker.md) — the backlight; [A1.07.06 Perception: lightness, the 100 ms rule, and the latency floors of key → photons and wheel → sound](06-perception.md) — what the eye sees of tearing and latency; C8.07.02 Trusted path: the Function key as the secure attention key, and what no program can draw over — the trusted path (C-38).

## 11. Sources

- JD9853 Data Sheet, Preliminary V1.01 §§ 8, 8.4, 8.6.1, 8.7, 9.1.2, 9.2.11-12, 10.3.6 ([V prelim]); ER-TFT020A1-4 module data § 4.3 and demo
  code ([S rel]); RKNanoD TRM V1.0 ch. 15 (table 15-1, § 15.4); LC display physics (textbooks); munix@8e4d7b4 boards/ap30/panel/panel.c,
  services/power/include/munix/pm.h; REC:M4, REC:M4D, REC:M4N, REC:T13.
