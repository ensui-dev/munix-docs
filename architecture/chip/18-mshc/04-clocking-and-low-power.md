# A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)

> A2.18.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Where does the card clock come from, how may it be changed, and how does one stop paying for it when idle? `cclk_in` comes from the
CRU (CLKSEL7: the PLL mux output or the 24 MHz crystal through a **plain, not glitch-free** mux and a ÷1..32 divider); the host divides
it again by 2·CLKDIV (0 = bypass) and gates it with CLKENA. A change takes effect only through an "update clock registers" command,
with the card side idle and the card clock off. With CLKDIV = 0 the card sees the CRU divider's duty cycle, so **the CRU ratio must be 1
or even**; on T-144's PLL of 144 MHz the High Speed request lands on ratio 3, exactly the bad case. The low-power bit CLKENA[16] stops
the pin clock after 8 idle clocks: a free-running 48-50 MHz card clock on a 3.3 V pin costs milliwatts per host, the largest avoidable
SoC-side cost. Status: facts SETTLED by the TRM and the stock image; the even-ratio rule is derived until a scope test; the saving and
the busy release under the low-power bit are open (two fact corrections flagged).


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021804-1 | `CRU_CLKSEL7_CON` (+0x30): bits 4:0 SDMMC divider, bit 7 SDMMC source (0 PLL_MUX_CLK, 1 xin24m); bits 12:8 EMMC divider, bit 15 EMMC source; reset 0x0707 (both PLL ÷ 8); `clk = src / (div + 1)`; write-masked | [V TRM] | RK-TRM-1.0 ch3 CLKSEL7 |
| F.021804-2 | The SDMMC/"SDIO" source muxes are drawn as **plain muxes**, not the glitch-free kind used for the core clocks | [V TRM] | RK-TRM-1.0 fig. 3-3 p. 22 vs the legend of fig. 3-2 p. 21 |
| F.021804-3 | `PLL_MUX_CLK` = the PLL output or xin24m depending on `CRU_MODE_CON`: any PLL change moves every host clock that selects "PLL" | [V TRM] | RK-TRM-1.0 fig. 3-2; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) |
| F.021804-4 | `CLKDIV` (+0x08, 8 bits): `cclk_out = cclk_in / (2·n)`, n = 0 bypass; only one divider (`clk_divider0`) exists | [V TRM] | RK-TRM-1.0 ch10.4 CLKDIV |
| F.021804-5 | `CLKSRC` (+0x0C) is named in the text ("CLKDIV, CLRSRC, and CLKENA", "Clock Programming") but absent from the register summary and has no documented field | [V TRM] | RK-TRM-1.0 ch10.5.1 |
| F.021804-6 | `CLKENA` (+0x10): bit 0 card clock on; bit 16 low-power ("stop after > 8 idle clocks"); the TRM says low-power "should be normally set to only MMC and SD memory cards" | [V TRM] | RK-TRM-1.0 ch10.4 CLKENA, ch10.5.1 "Clock Programming" |
| F.021804-7 | Gates: `clk_sdmmc` CLKGATE1 bit 8, `clk_emmc` CLKGATE1 bit 9, `hclk_sdmmc` CLKGATE6 bit 11, `hclk_emmc` CLKGATE6 bit 12; 1 = off, reset 0 = all on | [V TRM] | RK-TRM-1.0 ch3 CLKGATE1/6 |
| F.021804-8 | Speeds: default up to 25 MHz, High Speed up to 50 MHz at 3.3 V; no UHS (1.8 V signalling, tuning) on this host | [V TRM] | RK-TRM-1.0 ch10.2 "SD 2.0"; ch10.5.2 step 5 |
| F.021804-9 | Identification clock ≤ 400 kHz | [V TRM] | RK-TRM-1.0 ch10.5.2 step 4 |
| F.021804-10 | The loader identifies at 24 MHz ÷ 2·32 = 375 kHz and reads at 24 MHz with CLKDIV 0, 1-bit (CLKSEL7 0x8007, CLKDIV 0, CTYPE 0 at image entry) | [M REC:M6a] + [V loader behaviour] | REC:M6a |
| F.021804-11 | The M6a/M6b test images ran the hosts at 48 MHz High Speed | [M REC:M6a, REC:M6b] | REC:M6a; REC:M6b |
| F.021804-12 | SD High Speed requires clock high and low times ≥ 7 ns at 50 MHz (table not re-checked) | [S SD301] | SD301 § 6.7 |
| F.021804-13 | Stock's bus-clock routine: refuses > 50 MHz; source = PLL unless < 24 MHz; card clock off + update; **CRU ratio rounded up, made even, ≤ 32**; CLKDIV = rest / 2; update; CLKSEL7; card clock on with the low-power bit + update | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021804-14 | Stock's update-clock routine: card clock on with the low-power bit (or off), then an update-only command with wait-previous, its start bit polled with a limit | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021804-15 | The oldest public firmware build clocked the microSD above 50 MHz (75 / 80 MHz seen in emulation); fixed in the later builds including V1.7.8 and V1.8.3 | [V stock code compare] + [E emulator 2026-12-05] | STOCK-V1.7.8; STOCK-V1.8.3 |
| F.021804-16 | MUNIX's clock set today follows the TRM order, but (a) with block writes built in (as in the player image) it refuses the change after 500 ms of busy; in a build without writes the 500 ms wait's result is ignored and it goes on; (b) **the CRU ratio is not forced even**: ratio = ceil(PLL / f); (c) CLKENA = 1, no low-power bit (**MUNIX, not fixed**) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021804-17 | MUNIX clock update: clear HLE, store, wait 50 ms, retry × 3 (the TRM says repeat on HLE) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c |
| F.021804-18 | The loader leaves CLKENA 0x10001 (low-power) | [M REC:M6a] | REC:M6a |
| F.021804-19 | The public Linux driver for this IP sets the low-power bit for every SD memory card | [S public driver] | DW-MSHC-public |
| F.021804-20 | A busy card needs clock edges to release DAT0 | [S SD301] | SD301 § 4.4 |
| F.021804-21 | SoC pad supply for both hosts' data lines is 3.3 V in this design (SD 2.0 signalling is 3.3 V; 1.8 V only in UHS-I); card input ≤ 10 pF; an SD bus line is specified up to 40 pF with one card | [V prelim DS] + [S SD301] | RK-DS-1.8 t3-2; SD301 § 6.6 |
| F.021804-22 | The pin clock term: at 3.3 V, V² = 10.9 V², about 7.6× the core's 1.44 V²; one 15 pF pin at 48 MHz dissipates 7.8 mW, as much as a busy core A at 200 MHz | [D § 3 D5] | [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md) |
| F.021804-23 | Stock's run-time CLKENA value outside the clock procedure is 0x10001 (F.021804-13) | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.A21804-1 | MUNIX today asks for 25 MHz, then 50 MHz after a successful High Speed switch, on both hosts; with the PLL at 200 MHz this gives CRU ratio 8 (25 MHz) and ratio 4 (50 MHz), both even | [V munix@8e4d7b4] + [D] | MUNIX@8e4d7b4 services/cardslot/cardslot.c, services/inflash/inflash.c, soc/rknanod/first/first.c |

**Useful settings** [D from F.021804-1/4; marks on inputs]:

| F-id | Statement (purpose · CRU source / divider · CLKDIV · card clock) | Mark | Source key |
|---|---|---|---|
| F.021804-24 | Identification: 24 MHz / 0 · CLKDIV 30 · **400.0 kHz** exactly (≤ 400 kHz, TRM 10.5.2 step 4) | [D] | RK-TRM-1.0 ch10.5.2 |
| F.021804-25 | The loader's identification: 24 MHz / 0 · CLKDIV 32 · 375 kHz | [M REC:M6a] | REC:M6a |
| F.021804-26 | The loader's reads / default-speed maximum from the crystal: 24 MHz / 0 · CLKDIV 0 · 24 MHz (≤ 25 MHz, TRM 10.5.2 step 5) | [D] | RK-TRM-1.0 ch10.5.2 |
| F.021804-27 | High Speed: PLL / (div + 1) ≤ 50 MHz with an even ratio · CLKDIV 0 · PLL 200: 200 / 4 = 50 MHz; PLL 96: 96 / 2 = 48 MHz; PLL 144: 144 / 3 = 48 MHz is odd → use 144 / 4 = 36 MHz or 144 / 2 with CLKDIV 1 = 36 MHz (D1) | [D] | RK-TRM-1.0 ch3 CLKSEL7, ch10.4 CLKDIV |

## 3. Derivation
**D1. Duty-cycle rule (not in the TRM)** [D, arithmetic]. With CLKDIV = 0 the card sees `cclk_in` directly, so its duty cycle is the CRU
divider's. An integer divider by an odd ratio cannot give 50 %: with ratio 3 the high phase is 1 or 2 source periods (whether
Rockchip's divider rounds the odd case up or down is [U]). Example: PLL 144 MHz, ratio 3 → 48 MHz; the short phase is 1/144 MHz =
6.9 ns < 7 ns (F.021804-12). The host's own divider divides by 2n, so any CLKDIV ≥ 1 gives 50 %. Consequences per operating point
(F.A21804-1's requests of 25 and 50 MHz, today's ratio formula ceil(PLL / f)):
- today, PLL 200 MHz: 25 MHz → ratio 8; 50 MHz → ratio 4: both even, safe.
- T-144, PLL 144 MHz: 25 MHz → ratio 6 = 24 MHz (even, safe); **50 MHz → ratio 3 = 48 MHz, odd** (6.9 ns phase). On T-144 the
  formula must force an even ratio (→ ratio 4 = 36 MHz, −28 % bus ceiling) or use CLKDIV ≥ 1.
Constraint R.021804-2. What would break it: a CRU divider that equalises odd ratios (test T.A2.606-B).

**D2. Safe clock change** (TRM 10.5.1, made safe).
1. Card not busy (STATUS bit 9 = 0), else give up: do not change the clock under a busy card.
2. CLKENA = 0; CMD = start | update-only | wait-prev; wait `start_cmd` = 0 or HLE (retry on HLE).
3. CLKSEL7 (CRU source/divider, ratio rule D1); CLKSRC = 0; CLKDIV; update command.
4. CLKENA = 0x00001 (identification) or 0x10001 (after identification); update command.
Changing the CRU divider in step 3 changes `cclk_in` under an idle CIU with the card clock off, so the plain mux (F.021804-2) can only
glitch an idle CIU. If the update command in step 3 does not complete, recover with CTRL bit 0 and repeat [D]. Cost: 3 update commands
(each ≤ a few card-side clocks plus the start-bit handshake), 1 CRU store, ≈ 8 host stores.

**D3. Why a CRU store alone does not move the pin clock but a PLL change does.** CLKDIV/CLKENA need an update command
([A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) D1), but `cclk_in` itself is not latched: CLKSEL7 and the PLL feed the CIU directly (F.021804-1, F.021804-3). So a PLL change
reaches a running transfer mid-block (E.021804-3). T-144's switching is divider-only (the PLL stays at 144 MHz), so only a relock or the
documented way back to 200 MHz moves the card clock. Two ways out: hosts are told of PLL changes (stop, re-derive, resume;
C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen: one notification re-programs the host divider with the others), or the hosts run from the
24 MHz crystal and take High Speed only from a fixed PLL point (O.021804-4).

**D4. Identification clock from the real source.** The identification divider must be computed from the actual `cclk_in` source
frequency (crystal or PLL), or a crystal-mode or divider change during identification takes the clock out of the ≤ 400 kHz range and
the card fails to initialise; today's code computes it from the crystal below 24 MHz and from the PLL above. In crystal mode the card
clock is ≤ 24 MHz → ≤ 12 MB/s (4-bit), enough for every format: 24/192 FLAC ≈ 0.9 MB/s, DSD64 stereo = 2.8224 MHz × 2 / 8 =
**705.6 KB/s**, DSD256 stereo = **2.82 MB/s** (the worst case) [D].

**D5. Energy of a running card clock** (law: P = α·C·V²·f, [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md)). Inputs: V = 3.3 V [V prelim], f = 48 MHz
[M] (50 MHz today, F.A21804-1: +4 %), α = 1 (clock). Per host, two readings of the pin capacitance exist (fact correction FC-16):
- C ≈ 10-25 pF (card input ≤ 10 pF + pad and trace "a few pF" [U]) → **5.2-13 mW per host = 1.6-4.0 mA at 3.3 V**, two hosts 3-8 mA;
- C = 10-40 pF (the SD line specification maximum) → **5.2-21 mW per host**, 1.5-6.4 mA.
Both rest on the same formula; the difference is the upper C bound (trace + pad unknown vs the specification maximum). This document
states 5.2-21 mW (1.5-6.4 mA) per host, with 10-25 pF as the likely band for the short internal trace; test T.01.417-B decides.
With CLKENA[16] the clock runs only during commands and transfers. Playback reads ~0.1-1 MB/s (up to 2.82 MB/s for DSD256) at ~20 MB/s
→ duty ≈ 0.5-5 % (14 % for DSD256) → saving ≈ 95 % (86 %) of the above [D]. `cclk_in` still toggles inside the CIU (an on-chip load,
smaller, unknown) unless CLKGATE1 bit 8/9 gates it [U]. The card itself may draw more with a running clock (its input buffers and clock
tree) [U]: the test measures both together. The battery arithmetic and the lever's rank are C4.02.02 SD clock gating.

**D6. Busy release under the low-power bit.** A card holding DAT0 low (programming) needs clock edges to release it (F.021804-20). With
CLKENA[16] set the host stops the clock after 8 idle clocks. Two readings exist (fact correction FC-43): (a) the host's busy detection
keeps clocking the card in hardware for this IP family [S], so low-power is safe during busy; (b) busy release needs edges, so busy must
be polled with commands (CMD13 gives edges) or bit 16 cleared during busy waits; this host family does not even wait for busy with
`wait_prvdata_complete` ([A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) F.021802-8), so a hardware busy-clocking path is not evidenced here. The option safe
under both: during a busy wait either poll with CMD13 or clear CLKENA[16] (one update command), and fall back to CLKENA = 1 on busy
timeouts. Test T.A2.607-W decides.

**D7. Harmonics of the card clock in the 2.4 GHz band** [D]. A 50 %-duty square wave has only odd harmonics; an odd CRU ratio (D1)
brings the even ones back. In the Bluetooth band (2400-2483.5 MHz): 24 MHz → n = 101 (2424 MHz), 103 (2472); 25 MHz → n = 97 (2425),
99 (2475) (n = 98 at 2450 is even, suppressed at 50 % duty); 48 MHz → **n = 51 (2448 MHz)** (n = 50 = 2400 is even); 50 MHz → n = 49
(2450). Whether any of them reaches the Bluetooth antenna at a harmful level is a board question [U]; the low-power bit (D5) also cuts
the time the clock radiates.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021804-1 | Clock registers take effect only through update commands and the CRU mux is not glitch-free: change them only by D2 (card not busy, CLKENA 0, update, CLKSEL7/CLKDIV, update, CLKENA, update), with the CIU idle; the CRU source only with the card clock disabled | D2, F.021804-2, [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-11 | 0 B · ~120 B [E] · 3 update handshakes + ≈ 9 stores per change · 0 | glitch or frequency change mid-block → CRC errors, wedged CIU | SETTLED (forced by F.021804-2, F.021801-11) | [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md) (door operation 5: host clock) |
| R.021804-2 | With CLKDIV = 0 the card sees the CRU divider's duty: the CRU ratio (div + 1) must be 1 or even; with an odd ratio use CLKDIV ≥ 1 | D1 | 0 B · ~8 B [E] · 0 · 0 | phase < 7 ns at ~50 MHz → marginal timing in High Speed; on T-144 the 50 MHz request hits ratio 3 | WORKING (until T.A2.606-B) | [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md); [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md) (the T-144 table) |
| R.021804-3 | The host supports at most 50 MHz, and at most 25 MHz before a successful CMD6 High Speed switch: higher requests must be refused | F.021804-8, F.021804-15 | 0 B · ~8 B · 0 · 0 | CRC errors, worst case a misread command (CRC7 still guards) | SETTLED (forced by F.021804-8) | C1.01.16 Storage host for the card slot (SDMMC controller) |
| R.021804-4 | A running card clock costs 1.5-6.4 mA per host; the low-power bit removes it but a busy card may need edges: CLKENA = 0x10001 after identification costs nothing only if busy waits poll with CMD13 or clear bit 16 (0x00001 during identification for the 74-clock rule; back to 1 on busy timeouts) | D5, D6, F.021804-6/18/19 | 0 B · ~40 B [E] · 1 update command per busy wait (or CMD13 polls) · saves up to 1.5-6.4 mA per host | 1.5-6.4 mA per host wasted (today, against stock's 0x10001) | WORKING | C4.02.02 SD clock gating |
| R.021804-5 | The identification clock must be computed from the actual source frequency (400 kHz = 24 MHz / 2·30) | D4, F.021804-24 | 0 B · 0 B · one division per identification · 0 | identification out of range → init failure | WORKING | C1.01.16 Storage host for the card slot (SDMMC controller) |
| R.021804-6 | `cclk_in` follows every PLL change directly: a host running from "PLL" must be stopped, re-derived and resumed on every PLL change, or run from 24 MHz | D3 | 0 B · ~60 B [E] · one clock procedure per PLL change (none on T-144's divider-only switches) · 0 | card clock jumps mid-block | WORKING | C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen, C4.01.07 Switch costs and dwell: what each clock switch costs, when it pays, how long to stay |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021804-1 | `cclk_in` gated (CLKGATE1) with a command latched | the command fires at ungate: after any ungate, `start_cmd` = 0 or controller reset before CLKENA | — |
| E.021804-2 | Clock change requested while the card is busy | refuse | — |
| E.021804-3 | PLL changed while a host runs from "PLL" | stop, re-derive, resume; or 24 MHz source (D3) | — |
| E.021804-4 | Odd CRU ratio at CLKDIV 0 | ratio rule R.021804-2 | T.A2.606-B |
| E.021804-5 | CLKENA = 0 left after a procedure | a busy card cannot release DAT0 → busy timeouts | — |
| E.021804-6 | Crystal mode (no PLL) | ≤ 24 MHz card clock, ≤ 12 MB/s: enough for all formats incl. DSD256 at 2.82 MB/s (D4) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021804-1 | CLKENA = 0x10001 after identification (as stock and the loader do) | 1.5-6.4 mA per host while idle (D5; range per FC-16) | 0 · ~40 B [E] · busy handling per D6 · −1.5 to −6.4 mA per host | medium (magnitude [U]) | T.01.417-B, T.A2.607-W | deferred (tests): C4.02.02 SD clock gating |
| O.021804-2 | Gate `clk_*` (CLKGATE1) and optionally `hclk_*` between bursts (stock gates `hclk_emmc` around each access) | CIU internal power; a gated host may stall a stray store instead of acting on it (unmeasured for the hosts: [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) D3) | 0 · ~30 B [E] · 2 CRU stores per burst (≈ 160 ns at pclk 25, ≈ 112 ns at pclk 36) · small gain [U] | medium | the E.021804-1 / E.021808-3 discipline | open: C4.02.07 Gate masks |
| O.021804-3 | 50 MHz instead of 48 MHz High Speed where the PLL allows an even ratio | +4 % bus ceiling | 0 · 0 · 0 · +4 % pin-clock energy while running | high | an even ratio at the chosen PLL | adopted today (PLL 200); on T-144 not reachable evenly: [B5.01.01 Clock regime and operating points: the performer (door operation 1)](../../startup/07-door-operations/01-clk-regime-and-operating-points.md) |
| O.021804-4 | Run hosts from 24 MHz (default speed, no PLL dependence) for background work and identification; High Speed only for streaming | immune to PLL changes (E.021804-3) | 0 · ~20 B · 0 · lower pin-clock energy (24 vs 50 MHz) | high | — | open: C4.02.02 SD clock gating |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021804-1 | a block in flight | CRU source/divider or PLL change under a running transfer (plain mux glitch) | DCRC/EBE/RCRC, start stuck | retry; controller reset | R.021804-1, R.021804-6 |
| C.021804-2 | a command | over-frequency (> 50 MHz) misread | RCRC/DCRC bursts | lower the clock | R.021804-3 |

The register-level danger rows (CLKDIV/CLKSRC/CLKENA stray stores): [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) C.021808-15/16.


## 8. Protection and security
The clock registers reach no data directly; a stray or hostile change can only cause errors (recoverable) or, at over-frequency, a
misread command guarded by CRC7 ([A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 3 D2 residual) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). CLKSEL7 and CLKGATE1/6 are write-masked CRU registers: only the owner's
bits are touched, and the CRU's guard audits them ([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md)). Weakest path: core-B code (no MPU) can store CLKSEL7 or
the host clock registers directly; the effect does not persist beyond the next reset. Gating `hclk` when idle turns a stray host store
into a hang instead of a silent command: that fail-stop is analysed in [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) § 8.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021804-1 | T.A2.606-B: scope the EMMC clock test point at CRU ratio 3 vs 4, or count CRC errors at 48 MHz ratio 3 over 1 GB of reads | 33/67 % at ratio 3; no errors at ratio 4 | 50 % at ratio 3 (the divider fixes duty) → rule relaxes | R.021804-2 |
| Q.021804-2 | T.01.417-B: USB meter, screen off, nothing playing, CLKENA 1 vs 0x10001 on each host (internal; then the card inserted), 1 min each; then the read-rate table | 1.5-6.4 mA lower per host with 0x10001; read rates within 2 % | < 0.5 mA per host (small pin load or a lower clock), or read errors / rates down > 5 % | O.021804-1; FC-16 |
| Q.021804-3 | T.A2.607-W: internal card, write one sector to the MUNIX area with CLKENA = 0x10001, poll STATUS bit 9 without issuing commands, time its release; compare with CMD13 polling | busy releases (hardware clocks the card) → reading (a) | busy never releases without commands → reading (b); CMD13 polling or bit-16 toggling required | FC-43, R.021804-4 |

## 10. Cross-links
- Up: [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) — CLKSEL7's sources; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — the four gates; [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](../04-cru/02-plls.md) — what feeds "PLL"; [A1.04.10 Dynamic IO power: P = C·V²·f on pins (SD clocks, MCLK, LCD bus, I2S)](../../physics/04-buses-and-signals/10-dynamic-io-power.md) — the pin-power law;
  [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../../physics/03-clocks-and-oscillators/03-clock-trees-and-dividers.md) — odd ratios and duty; [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) — the clock domains.
- Down: C4.02.02 SD clock gating — the lever and its rank; C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen — re-deriving the host divider; [A2.04.06 Frequency-change procedure](../04-cru/06-frequency-change-procedure.md) — the CRU side;
  C1.01.02 Clock manager: the CRU and the system PLL — who writes CLKSEL7; C4.02.07 Gate masks — gating between bursts; [B5.01.05 Storage host set-up: init, reset, clock, width, pins, abort (door operation 5)](../../startup/07-door-operations/05-mshc-host.md) — door operation 5.
- Sideways: [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) — update-only command, HLE; [A2.18.08 MSHC stray stores and dangerous commands](08-stray-stores-and-dangerous-commands.md) — fail-stop by gating; [A3.05.04 TM3F04GUAI: sleep and energy](../../board/05-tm3f04guai-sd-nand/04-sleep-and-energy.md) — the card's own energy;
  C9.06.02 The empty slot and the idle card: no clock into an empty slot, a low-power clock for an idle card — no clock without a card.

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch3 CLKSEL7, CLKGATE1/6, MODE_CON, figs. 3-2/3-3 (pp. 21-22); ch10.2, ch10.4 CLKDIV/CLKENA, ch10.5.1, ch10.5.2.
- RK-DS-1.8 — t3-2 (pad supplies) ([V prelim] electrical table).
- SD301 — §§ 4.4, 6.6, 6.7 ([S], not read first-hand).
- DW-MSHC-public — low-power bit for SD memory cards.
- STOCK-V1.7.8, STOCK-V1.8.3 — bus-clock and update-clock routines; the over-50 MHz fix.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c, soc/rknanod/mshc/sdcard.c, services/cardslot/cardslot.c, services/inflash/inflash.c, soc/rknanod/first/first.c.
- REC:M6a, REC:M6b.
