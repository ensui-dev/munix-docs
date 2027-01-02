# A1.01.03 Fixed VDD, no DVFS: energy per unit of work is constant; fewer cycles = less energy

> A1.01.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** With the core voltage fixed by the board, what clock minimises energy, and when does "race to idle" pay?
**Answer.** The SoC has no way to set its core voltage (board regulator, no control register), so C·VDD² per operation is a board
constant (A1.01.01 switching energy § 3.2). **Theorem 1:** with constant VDD and f-independent per-cycle energies, energy for a
fixed amount of work strictly increases with f, because every clocked idle cycle costs e_idle > 0: the minimum-energy clock is the
slowest that meets the deadline. **Corollary 1a:** stall cycles that appear with f (the SRAM response cycle above the TRM's "about
150 MHz") strengthen this. **Theorem 2:** racing pays only when finishing early unlocks a deeper state and the gap exceeds the
break-even time. **Theorem 3:** bias-dominated parts (storage) are cheapest in large bursts. Verdict: **crawl the cores, race
storage (and the PLL if ever switched), gate everything in between.** The CPU/PLL clock policy moves the battery by ≈ 3-4 % (buck
core) to ≈ 10 % (LDO core); with storage bursts 6-14 %.
**Status:** theorems SETTLED (mathematics, forced by F.010103-1/-2); their constants WORKING ([D] ranges); the clock table the
kernel designs around is SETTLED (T-144; 200 MHz + response cycle is the documented way back) and lives in C4.01.02.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010103-1 | Core supply 1.2 V typ (1.08-1.32 V recommended, 1.32 V abs max: no headroom), set by a board regulator; no regulator interface in the TRM's CRU, GRF or PMU chapters. The electrical tables are preliminary. | [V prelim] + [V absence] | RKNanoD DS V1.8 t3-1, t3-2 note ①; RKNanoD TRM V1.0 ch. 3-5 |
| F.010103-2 | Nothing on the SoC sets any regulator output; the kernel has only frequency, clock gating and switching consumers off. | [V absence] | RKNanoD TRM V1.0 ch. 3-5; A3.00.05 power tree |
| F.010103-3 | Board power is discrete parts, no PMIC: U13 `06T2` (SOT-23-6) + L1, U14 `DP1 165` + L2/L3 (switching converters), U21 = inductor at the ALC5686's buck pin; U12 `S2ZQ`, U15/U16 `D00HAV` (SOT-23-5, LDO package). Which part makes which rail is [U] (home: A3.14.01 ldo and rails). | [S board photos] + [U rail mapping] | A3.14.01; test T.01.811-C |
| F.010103-4 | The board needs at least four supplies: VSYS, 3.3 V, 1.2 V (SoC core, PLL digital and USB digital), 1.8 V (CS43198 and possibly SoC IO domains). | [D] | § 3.7 (rail list from DS V1.8 t3-2 and CS43198 DS1156F2 t3-2) |
| F.010103-5 | Rockchip's evaluation board uses LDOs, enable = diode-OR of PLAYON, POWERHOLD, VBUS. | [S EVK] | RKNanoD EVK schematic p. 8 |
| F.010103-6 | "The maximum frequency of the five SRAMs is about 150 MHz by default"; above it one more response cycle (GRF_INTER_CON0) is set, and the TRM says to set it "when SRAM works at the frequency of about 300 MHz" (quoted). "Good up to ≤ 300 MHz with the bit" is a reading [D]. Each non-sequential read then takes one more cycle: own-RAM load 1.24 cycles at 48 MHz → 2.26 at 200 MHz with the response cycle (home: A2.03.02 response cycle control; law A1.01.06). | [V] + [D reading] + [M REC:T10 2026-12-21/22, core A 48 / 200 MHz, one unit, room temperature] | RKNanoD TRM V1.0 § 12.3.1; REC:T10 own-RAM rows |
| F.010103-7 | Core B at 200 MHz with the response cycle delivers only 1.3× its 100 MHz capacity on MP3 decode + EQ. | [E] | ap30emu model, munix design review item C4 |
| F.010103-8 | MP3 320 kbit/s on core B: 37 % busy at 100 MHz, 28 % at 200 MHz with the response cycle. | [E] | ap30emu model, munix design review item C4 |
| F.010103-9 | Per-cycle energies: busy 35-60 pJ, idle (WFI) 3-12 pJ, stall 15-30 pJ (home: A1.01.01 switching energy § 3.5). | [D] | A1.01.01 § 3.5 |
| F.010103-10 | System PLL power (analog supply VDDHV 3.3 V): 1 mA typ / 1.2 mA max at Fvco 1 GHz, scaling (Fvco/1 GHz)^1.5, test condition "@3.3V, 25 °C"; digital part 3 typ / 4 max µW/MHz "@3.3V/1.2V, 25 °C"; power-down 10 µA "PD=HIGH, @27 °C". Lock "1000 cycles of input clocks typ, 1500 max"; whether the cycles count before or after REFDIV is not stated; a measured 82 µs at Fref 4 MHz (more than 1500 cycles of 24 MHz) favours the Fref reading [D]: bound = 1500·REFDIV / 24 MHz = 62.5 µs at REFDIV 1 (T-144), 187.5 µs at 3, 375 µs at 6. The TRM's "about 138 µs" is the chip-reset wait, not the lock time. P_PLL [D]: 2.0-2.6 mW at VCO 400, 2.2-2.9 mW at VCO 432, 3.3-4.2 at 600, 5.5-7.0 at 900 (typ-max) (home: A2.04.02 plls, A2.04.09 reachable operating points; law A1.03.02). | [V prelim] + [D] + [M REC:M4D 2026-11-25, one unit] | RKNanoD DS V1.8 t3-5 notes ② ③; RKNanoD TRM V1.0 § 3.8; REC:M4D |
| F.010103-11 | SD-protocol storage: active current mostly bias (30-80 mA at 3.3 V whatever the bus clock) [S]; fixed per-command overhead [S]; the SD NAND enters sleep when no command arrives within 5 ms and draws "around 100 µA" asleep [V] (home: A3 storage chip pages). | [V] + [S] | TM3FxxxUXX SD NAND DS V1.5 § 8.3; vendor microSD data sheets [S] |
| F.010103-12 | Card read rate 19.8 MB/s (card clock as set by that run, core A 48 MHz). The figure is quoted from the M6b run; the published REC:M6b does not state it. | [S, REC:M6b 2026-11-30 not stating it] | REC:M6b; test T.01.115-B |
| F.010103-13 | Panel controller: mostly static power; SLPIN ≈ 30 µA; 120 ms constraints (JD9853 § 10.3.1 conditions TA = 25 °C, IOVCC = 1.8 V, VCIP = VCI = 2.8 V; preliminary sheet; home A3.07.08 energy). DAC: 26.1 mW quiescent at 1.8 V rails, VP 3.6 V, 44.1 kHz, no signal, 600 Ω / 1 nF load, TA = +25 °C (home A3.01.11 energy). Backlight ∝ duty × time. | [V prelim] + [V] | JD9853 Preliminary V1.01 § 10.3.1; CS43198 DS1156F2 t3-17 |
| F.010103-14 | Snapshots of the clock plan. munix@8e4d7b4: PLL REFDIV 6, FBDIV 100, POSTDIV 1·2 → VCO 400, 200 MHz; core A 200 MHz (÷1, APB ÷8) or 50 MHz when slowed (÷4, APB ÷2; PLL untouched; pclk 25 MHz both); the player asks core B for 100 MHz; modules pull 4 KiB input buffers into a 64 KiB HIGHRAM ring (munix@8e4d7b4). Stock V1.7.8: core A 96 MHz, core B 300 MHz for the format, PLL VCO 600-900 MHz. v2 design: T-144. (Homes: C4.01.01 clock handler, A2.04.07 stock defaults, A2.04.09 reachable operating points.) | [V code munix@8e4d7b4] + [AP30 stock analysis] | munix@8e4d7b4:soc/rknanod/system/system.c:104-106, soc/rknanod/coreclk/coreclk.c:15-23, products/ap30-player/main.c:170, coreb/include/munix/coreb_proto.h:128, coreb/modules/mp3/mp3.c:31 |
| F.010103-15 | Literature disagrees on race-to-idle because it depends on (a) voltage scaling with f, (b) f-proportional but not work-proportional power, (c) a deeper state unlocked by finishing early; race-to-idle grows more favourable as static power grows and voltage headroom shrinks. | [S] | Miyoshi et al., "Critical power slope", ICS 2002; Le Sueur & Heiser, HotPower 2010 |

## 3. Derivation

### 3.1 Model
A periodic job needs W cycles of work every period T. The component runs at f, active for t_a = W'/f (W' ≥ W includes stalls),
then idles for T − t_a [D]:

    E(f)      = W·e_act + (W' − W)·e_stall + (f·T − W')·e_idle + P_0·T                       (A) stay clocked in idle
    E_deep(f) = W·e_act + (W' − W)·e_stall + (T − t_a − t_tr)·P_deep + E_tr + P_0'·T          (B) enter a deeper state

e_act, e_stall, e_idle: energy per active / stall / idle clock cycle (F.010103-9); P_0: f-independent floor (leakage, analog bias,
A1.01.02 leakage and temperature); P_deep, E_tr, t_tr: floor, transition energy and time of the deeper state.

### 3.2 Theorem 1: no DVFS ⇒ slowest feasible clock (absent deeper states)
*Claim.* If VDD is constant, e_act, e_stall, e_idle do not depend on f, W' = W, and the component stays in the same idle state, then
E(f) is strictly increasing in f; the minimum-energy frequency is f* = W/(T·u_max), u_max the utilisation bound the scheduler needs
(A1.09.08 real time scheduling). With a ladder of reachable clocks (A2.04.09 reachable operating points) f* rounds **up** to the
next ladder value.
*Assumptions.* F.010103-1/2 [V]; per-cycle energies f-independent (A1.01.01 § 3.2) [S/D]; e_idle > 0 (A1.01.01 § 3.5: an ungated
clock tree, or the free-running FCLK part, always toggles) [D].
*Proof.* From (A), dE/df = T·e_idle > 0; all other terms are f-independent under the assumptions. ∎
*Instance at T-144* [D]: MP3 320 kbit/s on core B, 37 M work cycles/s (F.010103-8): at 72 MHz 37 M busy + 35 M idle →
1.3-2.2 + 0.1-0.4 ≈ **1.4-2.6 mW**; at 144 MHz 37 M + 107 M idle → 1.3-2.2 + 0.3-1.3 ≈ **1.6-3.5 mW** (rail-side).
*What would break it.* (i) A board with an adjustable core regulator (lower f permits lower V; classic DVFS). (ii) e_idle = 0
exactly (perfect gating of every clock including FCLK and the PLL), which this chip does not provide while the core must wake on
interrupts. (iii) A deeper state reachable only by finishing early: Theorem 2.

### 3.3 Corollary 1a: frequency-dependent stalls
*Claim.* If W' grows with f (the SRAM response cycle above ~150 MHz; cross-bank waits fixed in ns, not cycles), the extra
(W' − W)·e_stall term also grows with f: an even stronger reason to stay low. ∎
*Instance: the 150 MHz threshold is an energy threshold* [D], clocks as labelled (100 MHz single-cycle vs 200 MHz with the
response cycle). Let a workload need N cycles single-cycle, a fraction λ load/fetch-bound; with the response cycle N' = N(1 + λ·k),
k ≈ 0.82 (1.24 → 2.26 per own-RAM load, F.010103-6). ap30emu gives the throughput directly: N' = 2/1.3 · N = 1.54 N
(F.010103-7). The extra 0.54 N cycles are stall cycles at ~15-30 pJ instead of zero:

    E_work(200 MHz + resp) / E_work(100 MHz) ≈ (N·e_active + 0.54N·e_stall) / (N·e_active) = 1 + 0.54·(15..30)/(35..60) ≈ 1.14-1.46

and the idle part at 200 MHz runs twice as many idle cycles per second. MP3 320 kbit/s on core B (F.010103-8): at 100 MHz 37 %
busy → 37 M busy + 63 M idle cycles/s → 1.3-2.2 mW + 0.2-0.6 mW ≈ **1.5-2.8 mW**; at 200 MHz 28 % busy → 37 M work + 20 M stall
+ 144 M idle → 1.3-2.2 + 0.3-0.6 + 0.4-1.4 ≈ **2.0-4.2 mW**. +0.5-1.4 mW at the rail: small for the battery (≤ 0.4 % on a buck,
≤ 1.1 % on an LDO core), but strictly worse. Cycle counts change across the threshold, so figures are never converted between
144 MHz and 200 MHz by ratio. The speed side of the same threshold (200 MHz with the response cycle runs 0.67-1.27× as fast as
150 MHz without it; break-even clock ≈ 241 MHz on the control-code mix, with the measured not-taken branch costs) is derived in A1.01.06 timing limits of synchronous logic
§ 3.4.
*Breaks if* the single-cycle cycle counts at 144-150 MHz are not those at 48 MHz (T.01.104-W) or the margin at the worst corner is
absent (T.01.106-W, A1.01.08 pvt corners).

### 3.4 Theorem 2: when racing pays (the break-even condition)
*Claim.* Compare (i) the slowest feasible f_lo staying in the shallow idle (WFI, clocks on) with (ii) f_hi ≥ f_lo then a deeper
state for the gap G = T − W/f_hi − t_tr. Assume W' = W at both clocks, an f-independent floor P_0 in the shallow state, a floor
P_deep < P_0 in the deep state, and a transition energy E_tr (entry + exit, including any state rebuild). Then

    E_(i)  = W·e_act + (f_lo·T − W)·e_idle + P_0·T
    E_(ii) = W·e_act + E_tr + P_0·(T − G) + P_deep·G
    racing pays  ⇔  G·(P_0 − P_deep) + (f_lo·T − W)·e_idle  >  E_tr                        (C)

In words: racing saves the deep-state floor difference over the gap **plus** all the clocked idle cycles the slow schedule would
have spent, and pays the transition. (ii) exists only if some state stops the clocked idle; if none does, the fast schedule must
also sit in clocked idle for f_hi·T − W cycles and Theorem 1 applies. When the deep state exists, (C) is the break-even idle time
law (A1.01.05 power gating and retention § 3.2) applied to the gap: G > T_be = E_tr/(P_sh − P_deep), P_sh = P_0 + f·e_idle.
*Proof.* E_(i): W work cycles, f_lo·T − W idle cycles at e_idle, floor P_0 for the whole period. E_(ii): the same W work cycles (no
DVFS, so e_act unchanged at f_hi) and no clocked idle (deep state entered at once), floor P_0 outside the gap and P_deep inside it,
plus E_tr. Subtract and rearrange. ∎
*What would break it.* A deep state whose exit latency t_tr exceeds the slack the deadline leaves (then (ii) is infeasible, not
merely worse), or a deep state that loses state that must be rebuilt (then E_tr includes the rebuild, e.g. core-B code reload:
A1.01.05 § 3.3).

### 3.5 Theorem 3: storage burst size
*Claim.* Streaming R bytes/s from an SD-protocol device with energy e_B per byte and a fixed per-burst overhead E_b (command,
access latency, the 5 ms idle tail before the device sleeps), in bursts of B bytes, costs

    P_stream(B) = R·e_B + (R/B)·E_b                                                              (D)

which falls monotonically in B toward R·e_B; the overhead is at most a fraction φ of the transfer energy iff B ≥ E_b/(φ·e_B). ∎
(Direct from counting bursts per second, R/B.)
*Inputs* [D]: e_B ≈ 5-13 nJ/B (active 30-80 mA × 3.3 V / 19.8 MB/s, F.010103-11/12); E_b ≈ 26-425 µJ (access 0.1-1 ms at active
current + 5 ms tail at 1-10 mA). Hence the knee B* (φ = 1) = E_b/e_B ≈ **2-85 KiB**. Figures are at the 3.3 V storage rail.

| Stream | R | B = 4 KiB | B = 64 KiB | B = 256 KiB |
|---|---|---|---|---|
| MP3 320 kbit/s | 40 KB/s | 0.2-0.5 + 0.25-4.2 mW | 0.2-0.5 + 0.02-0.26 mW | 0.2-0.5 + 0.004-0.07 mW |
| FLAC 16/44.1 (~1 Mbit/s) | 125 KB/s | 0.6-1.6 + 0.8-13 mW | 0.6-1.6 + 0.05-0.8 mW | 0.6-1.6 + 0.01-0.2 mW |
| FLAC 24/192 (~6 Mbit/s) | 750 KB/s | 3.8-9.8 + 4.8-78 mW | 3.8-9.8 + 0.3-4.9 mW | 3.8-9.8 + 0.07-1.2 mW |

With 128 KiB bursts the worst-case overhead (24/192) is ≤ 2.4 mW, typically ≤ 0.4 mW; below 16 KiB per burst the overhead can
exceed the whole SoC logic budget [D].
*Breaks if* a card does not sleep after 5 ms (cards vary): then E_b is larger (tail = whole gap × idle current) and larger bursts
help even more; (D) holds with E_b replaced by gap × idle current. If the 19.8 MB/s rate (F.010103-12, not in the published record)
is off, e_B scales inversely with it.

### 3.6 Verdict per component on the AP30 [D]

| Component | Active power f-proportional? | Deeper state | Verdict |
|---|---|---|---|
| Core A, core B (logic + SRAM) | yes: e_act per cycle constant, idle e_idle·f | none cheaper than WFI except PLL-off (system-wide) and PD_HIGH-off (core B, leakage only) | **slow-and-steady**: lowest ladder value meeting the deadline (Theorem 1); not above the TRM's ~150 MHz unless a deadline forces it (Corollary 1a) |
| System PLL | no: 2.0-2.9 mW while running at VCO 400-432 (typ-max, F.010103-10) | off (10 µA), lock ≤ 62.5 µs at REFDIV 1 (≤ 375 µs at REFDIV 6) | **race** only if *all* clocked users can finish and G > T_be ≈ t_lock (E_tr = P_PLL·t_lock: ≤ 0.18 µJ at REFDIV 1, ≤ 1.0 µJ at REFDIV 6; the older model gives 1.8 µJ and 0.25-0.9 ms, A1.03.02 plls); true for any buffer period ≥ a few ms, so the constraint is feasibility and complexity, not energy |
| PD_HIGH | leakage only once clocks are gated | off; reload 1.3-2.6 µJ (SYSRAM copy) or 0.61-1.54 mJ (storage) | power-off pays after 13-130 ms or ≈ 6-77 s of idle (A1.01.05 § 3.3); negligible while playing |
| SD NAND / microSD | **no**: bias-dominated (30-80 mA at 3.3 V whatever the bus clock); fixed per-command overhead; 5 ms tail | sleep (~0.1 mA) after 5 ms idle; clock-stopped host idle | **race**: large bursts at the fastest bus clock, then let the device sleep (Theorem 3) |
| Panel controller (JD9853) | mostly static (oscillator, drivers refreshing from GRAM at the frame rate) | SLPIN (~30 µA), 120 ms constraints | not a race decision: sleep whenever the screen is off longer than T_be (≈ the 120 ms rule) |
| Panel bus transfer | energy per byte = C·V² (A1.01.01 § 3.7): independent of bus speed | — | speed-neutral; transfer only changed pixels |
| DAC + amplifier | static bias dominates (26.1 mW DAC quiescent, F.010103-13) | powered down; pop-free sequences (tens of ms) | not a race decision: a **hold-time** decision on pause (C4.02.09 analog hold) |
| Backlight | ∝ duty × time on | off | minimise time on; no race |

The scheduler and the storage layer pull in opposite directions on purpose: core clocks low and steady, storage bursty.

### 3.7 Worked comparison: playback, screen off, FLAC 16/44.1 [D]
PLL column from the datasheet model (F.010103-10); core figures from F.010103-9; core-B work 20 M cycles/s (20 % of 100 MHz);
rail-side.

| Policy | Core A | Core B | PLL | Storage | Sum at rails |
|---|---|---|---|---|---|
| Stock-like (stock V1.7.8 plan: core A 96 MHz, core B 300 MHz for the format, VCO 600-900 MHz, 4-16 KiB reads [U stock read size]) | 0.6-1.5 mW | 20 M work + 11 M stall + 269 M idle → 0.9-1.6 + 0.2-0.3 + 0.8-3.2 = 1.9-5.1 mW | 3.3-7.0 mW | 1.4-15 mW | **7-29 mW** |
| munix@8e4d7b4 plan (core A 50 MHz slowed, core B 100 MHz, VCO 400; 4 KiB pulls into a 64 KiB ring; device-level burst size depends on the block cache [U]) | 0.4-1.0 mW | 20 M + 80 M idle → 0.7-1.2 + 0.2-0.8 = 0.9-2.0 mW | 2.0-2.6 mW | 0.65-2.4 mW if bursts ≥ 64 KiB, up to 1.4-15 mW if each 4 KiB pull is a device read | **4-21 mW** |
| Same with bursts ≥ 128 KiB | 0.4-1.0 mW | 0.9-2.0 mW | 2.0-2.6 mW | 0.6-1.8 mW | **3.9-7.4 mW** |
| T-144 design point (core A 36 MHz with pclk 36, core B 36 MHz, VCO 432, bursts ≥ 128 KiB) | 0.3-0.7 mW | 20 M + 16 M idle → 0.7-1.2 + 0.05-0.2 = 0.75-1.4 mW | 2.2-2.9 mW | 0.6-1.8 mW | **3.9-6.8 mW** |
| Deep: crystal 24 MHz, HIFIACC LPC, PLL off [U: CPU FLAC at 24 MHz needs 63-92 %, HIFIACC scaling with hclk unknown; T.11.025-W] | 0.3-0.6 mW | ~0.6-1.0 mW | 0 | 0.65-2.4 mW | **1.6-4 mW** |

*How much the policy moves the battery.* The ≈ 400 mW playback figure is battery-side (105-122 mA × 3.87 V = 406-472 mW), so each
rail figure needs its converter factor (home of the factors: A4.00.01 energy model facts; buck ×1.1-1.25; 1.2 V rails on LDOs ×3.2;
the 3.3 V storage rail ×1.15; which topology the AP30 has is [U], T.01.811-C):
- the whole spread, worst − best = 27.1 mW at the rails: 5.7-6.7 % at factor 1, **6.3-8.3 % on a buck**, **12-14 % with LDO core
  rails** (and storage ×1.15);
- CPU + PLL alone (the storage column is burst policy, not clock policy), 12.7 mW at the rails: 2.7-3.1 % at factor 1, **3.4-3.9 %
  on a buck**, **8.7-10 % on LDOs**.
Written as one line: **CPU/PLL policy ≈ 3-4 % (buck core) to ≈ 10 % (LDO core); with storage bursts 6-14 %.** The best row rests on
the deep state being feasible (T.11.025-W) and on HIFIACC being kept (SETTLED). "Peripheral states decide the battery" holds
only for the buck case until the rail trace is done (C4.02.01 ranked levers).
*Breaks if* the rail topology is neither buck nor LDO as modelled, or the per-cycle energies of A1.01.01 are far off (T.01.102-B).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010103-1 | For every switching-dominated component (the cores) energy rises with the clock: every ladder step above the slowest one that meets the deadline with the scheduler's utilisation bound costs e_idle·Δf·T per period. The choice of the clock: C4.00.04 slowest feasible clock. | § 3.2 Theorem 1 | RAM 0 · code 0 · cycles 0 · battery 0 (a selection rule; the selector's cost is C4.01.01's) | e_idle·Δf·T per period (e.g. +0.2-0.9 mW for core B at 144 instead of 72 MHz on MP3 320), plus Corollary 1a stalls above ~150 MHz | SETTLED (forced by F.010103-1, -2) |
| R.010103-2 | Above the SRAM single-cycle limit (~150 MHz, TRM) each non-sequential read costs one more cycle, so energy per unit of work rises 1.14-1.46× and speed per MHz falls; a clock above it is worth taking only when a deadline cannot be met below it, and then the response cycle must be set first. The choice: C4.01.02 core clock regime (T-144, SETTLED; 200 MHz + response cycle is the way back). | § 3.3 Corollary 1a; F.010103-6/-7 | RAM 0 · code 0 · cycles 0 · battery 0 (a threshold) | 1.14-1.46× energy per unit of work and 0.67-1.27× speed | SETTLED (forced by F.010103-6) |
| R.010103-3 | Bias-dominated parts (storage, the PLL if ever switched) cost least in large bursts at full speed, then the deepest state whose break-even the gap exceeds. The choices: C4.00.05 race or crawl, C4.00.06 storage bursts. | § 3.4 Theorem 2, § 3.5 Theorem 3 | RAM: a burst buffer of B bytes (≥ 64-128 KiB for the knee; munix@8e4d7b4 ring 64 KiB) · code 0 · cycles 0 extra (same bytes moved) · battery 0 (it saves) | per-burst overhead E_b·R/B (up to 78 mW at 24/192 with 4 KiB bursts) | SETTLED (forced by F.010103-11) for the law; constants WORKING |
| R.010103-4 | There is no DVFS: the kernel's power levers are frequency, clock gating and switching consumers off. | F.010103-1/-2 | RAM 0 · code 0 · cycles 0 · battery 0 | design effort on a mechanism the board cannot provide | SETTLED (forced by F.010103-1, -2) |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| energy per unit of work fixed by the board; cycle count is the energy metric | C4.00.04 slowest feasible clock | WORKING |
| crawl the cores, race storage, gate in between | C4.00.05 race or crawl | WORKING |
| device reads ≥ 64 KiB, preferably ≥ 128 KiB, multi-block (CMD18), then let the device sleep (> 5 ms idle); the FAT layer reads whole cluster runs; the library scanner batches directory reads | C4.00.06 storage bursts | WORKING |
| the clock table (T-144), response cycle first when raising | C4.01.02 core clock regime, A2.03.02 response cycle control | SETTLED |
| bursty UI: raise core A for the interaction (the deadline is human latency, ~50-100 ms to photons), lower after 0.5-2 s hysteresis (< 4 mJ per interaction) | C4.01.02 core clock regime | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010103-1 | A deadline that cannot be met at ≤ 150 MHz (heavy codec at 24/192 with DSP) | the lowest clock above the threshold that meets it, response cycle set first; never "max clock to be safe" | T.01.105-W |
| E.010103-2 | Bursty UI work (list scroll) at a low clock | raise core A for the interaction; lower after a quiet period (hysteresis 0.5-2 s costs ≤ 2 s × ~2 mW = 4 mJ) | None: follows from Theorem 1 |
| E.010103-3 | A card that does not sleep after 5 ms | larger bursts help even more; Theorem 3 with E_b = gap × idle current | T.01.115-B |
| E.010103-4 | Read-ahead beyond the end of the track (gapless needs the next file) | bursts span files; the ring accepts a boundary inside a burst | None: design check in C4.00.06 |
| E.010103-5 | Seek-heavy use (scrubbing) | bursts are cut short; energy rises toward the 4 KiB column for the duration; acceptable | None: follows from (D) |
| E.010103-6 | A board revision with an adjustable core regulator | Theorem 1's assumption (i) breaks; DVFS becomes worth a new derivation | None: hardware change |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010103-1 | Device reads ≥ 128 KiB instead of 4 KiB pulls | up to 1.4-15 mW → 0.6-1.8 mW on FLAC 16/44.1 (≈ 0.2-4.2 mA at the battery, 3.3 V rail ×1.0-1.15) | RAM: a ring that holds the burst (≥ 128 KiB; munix@8e4d7b4 64 KiB) · code: block-cache change [U] · cycles 0 extra · battery 0 | C4.00.06 storage bursts | WORKING (device bias [S]; T.01.115-B) |
| O.010103-2 | Core B single-cycle at 144 MHz (T-144) instead of 200 MHz + response cycle for heavy formats | 1.14-1.46× less energy per unit of work than 200 MHz + resp; ≈ 1.35× the load rate | RAM 0 · code 0 · cycles 0 · battery +0.20 mW PLL (VCO 432 vs 400) [D] | C4.01.03 core-B operating point | SETTLED (device confirmation T.01.104-W, T.01.106-W) |
| O.010103-3 | Deep playback state: crystal 24 MHz, PLL off, HIFIACC LPC | ≈ 3.9-6.8 → 1.6-4 mW at the rails; the PLL share 2.2-2.9 mW | RAM 0 · code: re-derived peripheral clocks and per-format eligibility [U] · cycles: a PLL relock (≤ 62.5 µs) on leaving · battery 0 | C4.01.05 pll off playback | PENDING T.01.101-B, T.11.025-W |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010103-1 | any SRAM read (code, data, DMA buffers) | raising the clock above ~150 MHz before the response cycle is set (or clearing it before lowering): the energy policy's own transition corrupts silently | none reliable | reset; CRC of code regions after a change catches code damage | one function owns the order (A2.03.02 response cycle control; door operation B5.01.01); law A1.01.06 timing limits of synchronous logic |

## 8. Protection and security

None specific: this is an optimisation law. The clock registers it acts through are kernel-only; an app that could reach them could
over-clock the SRAMs into silent corruption (A2.04.05 clock death ids, C4.06.02 security). Weakest path: any native code that runs
can reach the CRU (no MPU); the effect lasts until the next clock write or reset (not persistent) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Per-step value of the clock policy; does SLEEPING gate HCLK? | **T.01.101-B** | core A 144 → 36 MHz ≤ 2 mA; core B 144 vs 72 +0.2-1 mA | > 5 mA for core A | ranking of clock policy (C4.01.02 core clock regime) |
| Are single-cycle cycle counts at 144/150 MHz those at 48 MHz? | **T.01.104-W**: the REC:T10 pages 1 + 5 at 144 and 150 MHz, response bits 12/13/6 clear | every SRAM row within 0.05 cycles of the 48 MHz column; APB rows ≈ 2 pclk (≈ 56 ns at pclk 36 MHz) | SRAM rows rise or any ERR | Corollary 1a instance; T-144 confirmation |
| Does a real workload run faster at 144 than at 200 + resp? | **T.01.105-W**: FLAC decode + UI frames at 144 vs 200 MHz | 144 MHz equal or faster | 200 + resp clearly faster on the real mix | the way back from the choice |
| Stream energy against burst size | **T.01.115-B**: USB meter, screen off, analog path off; stream a FLAC 24/192 file with read bursts of 4, 64, 256 KiB | mean current falls with B, knee between 16 and 128 KiB | no change with B (device overhead smaller than modelled) | Theorem 3 constants; F.010103-12 |
| Which rails are buck and which LDO? | **T.01.811-C** (rail continuity trace) | the 1.2 V core rail on a buck or LDO | — | the battery-side percentages of § 3.7 |
| Does the deep state (24 MHz, PLL off) keep up with FLAC 16/44.1? | **T.11.025-W** | HIFIACC LPC keeps load ≤ 70 % at 24 MHz | load > 100 % | the best row of § 3.7; O.010103-3 |

## 10. Cross-links

- **Up:** [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](01-switching-energy.md) — per-cycle energies (busy, idle, stall); [A1.01.02 leakage and
  temperature](02-leakage-and-temperature.md) — the floor P_0; [A1.01.06 Timing limits of synchronous logic: setup and hold, critical paths, why a RAM needs a response cycle above a frequency](06-timing-limits-of-synchronous-logic.md)
  — why the SRAMs need the response cycle above ~150 MHz and its speed break-even; [A2.03.02 SRAM response-cycle control](../../chip/03-sram-and-boot-rom/02-response-cycle-control.md)
  — GRF_INTER_CON0 bits per bank; [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md) —
  the discrete regulators and the open rail mapping; [A2.04.09 Reachable operating points: what the one PLL and the core dividers can reach](../../chip/04-cru/09-reachable-operating-points.md)
  — the clock ladders the PLL and dividers can reach (T-144 and its variants).
- **Down:** C4.00.04 Slowest feasible clock
  — applies Theorem 1; C4.00.05 Race or crawl —
  applies Theorem 2 per component; C4.00.06 Storage bursts
  — applies Theorem 3; C4.01.02 Core clock regime: single-cycle T-144 as the target, 200 MHz with the response cycle as the way back
  — the chosen table and the UI hysteresis; C4.01.05 PLL-off playback: the crystal as a deeper state, steady or between decode batches
  — when the deep state is eligible; C4.03.01 Playback, screen off
  — the budget this comparison feeds.
- **Sideways:** [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](05-power-gating-and-retention.md) — the break-even law used by Theorem 2;
  [A1.03.02 PLLs: VCO, PFD, REFDIV, lock time against f_ref, power against VCO](../03-clocks-and-oscillators/02-plls.md) — PLL power, lock time and duty-cycling; [A1.09.08 real-time
  scheduling](../09-mathematics/08-real-time-scheduling.md) — the utilisation bound u_max; R1.01.03 C-3 Core clock: 144-150 MHz without the SRAM response cycle, or 200 MHz with it
  — the closed conflict.

## 11. Sources

- RKNanoD TRM V1.0 § 12.3.1, § 3.8, ch. 3-5; RKNanoD datasheet V1.8 t3-1, t3-2 (notes ① ②, preliminary), t3-5 (notes ② ③).
- CS43198 DS1156F2 t3-2, t3-17; JD9853 Preliminary V1.01 § 10.3.1; TM3FxxxUXX SD NAND DS V1.5 § 8.3; RKNanoD EVK schematic p. 8.
- [S] Miyoshi et al., ICS 2002; Le Sueur & Heiser, HotPower 2010.
- Device records REC:T10 (2026-12-21/22), REC:M4D (2026-11-25), REC:M6b (2026-11-30); munix design review item C4 (ap30emu).
- munix@8e4d7b4: soc/rknanod/system/system.c:104-106; soc/rknanod/coreclk/coreclk.c:15-23; soc/rknanod/clk/clk.c:28, :107,
  :152; products/ap30-player/main.c:170; coreb/include/munix/coreb_proto.h:128; coreb/modules/mp3/mp3.c:31.
