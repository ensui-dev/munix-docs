# A2.04.05 Clock death and the other dangerous CRU fields

> A2.04.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which kinds of CRU field stop the chip in a way the watchdog cannot end, and which others hang the bus, silently remove a protection,
corrupt data or reset. Answer: the watchdog counts **pclk**, and pclk is derived from core A's clock ([A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md)); a field
that stops that clock path stops core A, the PD_LOGIC buses **and the watchdog** together: **clock death**, ended only by the external
~8 s Power-key cut or an empty battery. Dangerous fields fall into classes: the gates, selects and PLL power bits upstream of the APB
clock (C), RAM, bridge, matrix and PMU-bus gates and resets (B: the bus hangs, the watchdog still resets), the watchdog's own gate and
reset (S), dividers and PLL factors (G: wrong frequency or silent over-clock), the global reset (R). One owner writes them, through checked
operations that refuse the class-C and bus/bridge ids outside the owner's sequences. Status: class C is [D] pending T.02.150-W (CR1); the
rest SETTLED by [V]/[M]; rules WORKING.

## 2. Facts
**Device results that bound every "stall" statement below: three cases, kept apart.** (1) **Power off:** core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH **off**, also with its clock off, came back 7/7: reads gave 0, stores were lost, no bus fault, no reset, so no hang (REC:T35 2027-01-01, one run). (2) **An APB block with its pclk gated:** a store (I2C0 CLKDIV) was lost silently and the read gave the old value, no stall (REC:T22 2027-01-01, one run); this shows no stall for that APB case only. (3) **The core-B side powered with its clock gated** (PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state (run 2: HIGHRAM stores never completed and the watchdog reset the player); T35 did not test it, so neither T35 nor T22 refutes or supersedes them; open until T.02.284-W / T.A2.111-W / T.B3.020-D. Stalls below are [U] on that footing. The constraint that holds in all three cases: **a missing power-on or clock never shows up as a fault (it looks like zeros, the old value or, in case 3, possibly a stall), so every set-up is proven by reading back a known non-zero or changed value.**

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020405-1 | The watchdog is an APB block that counts pclk by itself and is kicked only through the bus | [V] | TRM-RKNanoD-1.0 ch20.1 |
| F.020405-2 | pclk_logic and hclk_logic are downstream of core A's clock gate (clk_sys_core) and the core-A divider | [V] | TRM-RKNanoD-1.0 fig. 3-2 (reading) |
| F.020405-3 | The external ~8 s Power long-press reset is hardware, power-on class, fires ~8 s after Power is pressed and repeats while Power stays held; it works with any firmware running | [M] | NOTES:hardware |
| F.020405-4 | A store to a gated slave never completed and only the watchdog reset the chip (HIGHRAM, PD_HIGH on, hclk_cal_core gated); T35 did not test this case, so it is a possible stall, open until T.02.284-W / T.A2.111-W / T.B3.020-D | [M] · [U] open | REC:M3 run 2 |
| F.020405-5 | The PLL's PD input forces FOUTPOSTDIV and FOUTVCO low; APLL_CON2 (with foutvcopd, foutpostdivpd) has no write mask | [V] | TRM-RKNanoD-1.0 ch3.10 C, ch3.7 |
| F.020405-6 | usb480m exists only while the USB PHY runs; CLKSEL0[3] can take core A from it | [V] | TRM-RKNanoD-1.0 CRU selects |
| F.020405-7 | Classes: **C** clock death (core A and the PD_LOGIC buses stop; the watchdog loses pclk; only the ~8 s cut or battery exhaustion ends it); **B** bus death behind a gate/reset (silent with PD_HIGH off, REC:T35, and for an APB block with pclk gated, REC:T22: stores lost, reads 0 or stale; a possible stall, open, with the core-B side powered and its clock gated, REC:M3; other gates [U]; the watchdog still resets, if enabled); **S** silent loss of a protection; **G** glitch or wrong frequency (corruption without a stop); **R** immediate reset | [D] | — |
| F.020405-8 | Core B cannot rescue a class-C freeze: it sees core A's heartbeat stop, but its own path to the APB and SYSRAM crosses the dead PD_LOGIC buses | [D] | — |
| F.020405-9 | The SRAMs are single-cycle only up to ~150 MHz without the response cycle, ~300 MHz with it; a violation returns wrong data with no fault; no ECC or parity | [V] | TRM-RKNanoD-1.0 ch12.3.1 (no margin or parity stated) |

### 2.1 Dangerous CRU fields by class
**C** (clock death): the gates of core A's clock and of the PD_LOGIC AHB/APB clocks, the PLL's power-down bits while the PLL is selected,
and a core-A clock select onto the USB PHY's 480 MHz when the PHY can stop. **B** (bus death behind a gate or reset): the SRAM blocks and
their interfaces, the matrices and bridges, the PMU bus, the GRF and GPIO2 paths and their soft resets. **S** (a protection silently
gone): the watchdog's own clock gate and soft reset. **G** (wrong frequency or glitch): the mode mux, the crystal divider, the system and
core-B dividers without the SRAM response cycles, PLL post-dividers, bypass and out-of-range factors, the APB divider, the I2S clock
selects during playback. **R** (reset): the core soft resets and the global soft reset.



## 3. Derivation
**3.1 Why class C escapes the watchdog** [D]. Claim: a stray write that stops the clock path upstream of pclk_wdt
leaves no agent able to reset the chip except the external cut. Chain: xin24m → APLL → mode mux → CLKSEL0 divider
→ core A's clock gate → {hclk_logic, pclk_logic ÷ 2^k} → pclk_wdt (F.020405-2, [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md) § 3.1). Stopping any element upstream of pclk_wdt freezes
the watchdog's counter (F.020405-1), so its timeout never arrives; core A is stopped; core B cannot reach the APB or SYSRAM across the dead
PD_LOGIC matrix (F.020405-8). What remains: the PMIC/board long-press cut (F.020405-3) or an empty battery. Assumptions: pclk_logic is
downstream of core A's clock gate [V fig. 3-2 reading, **test T.02.150-W**]; there is no independent watchdog clock [V TRM ch20]. If the test shows a
watchdog reset within ~1 s, pclk has its own path and class C shrinks to B for that gate.


**3.2 Storage during a freeze.** A clock death during a storage write stops the host with a command in flight; the card finishes its
internal program but never receives the stop; on the 8 s cut the card may be left mid-sequence (a card command whose answer is lost gets no stop) [D]. So
core clocks are never touched while a storage transfer is open (R.020405-4).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020405-1 | The gates and resets upstream of core A's clock, its code RAM, its buses, the PMU bus or the watchdog cut core A from one of them (class C or B, § 2.1, § 3.1): they are refused outside the owner's sequences, and the PD_HIGH gates and resets are safe only inside the PD_HIGH sequence (A2.05.02) | § 2.1, § 3.1 | 0 as a fact; applying it: ≈ 1 table lookup per gate/reset call (≈ 5-10 cycles), code ≈ 40 B refusal table [D] | clock or bus death | SETTLED (forced by § 2.1, § 3.1); class C itself [U] until T.02.150-W | B5.00.03 register-ownership table (only door operations write these); C1.01.02 clock manager |
| R.020405-2 | usb480m as the source of core A, core B or the bus stops them when the USB PHY suspends (A2.04.03 R.020403-4) | § 2.1 (class C) | 0 [D] | clock death when the PHY suspends | SETTLED (forced by § 2.1) | B5.01.01 |
| R.020405-3 | The watchdog's own clock gate and soft reset silently remove the only software-independent reset; the watchdog has no off switch otherwise (C-68) | § 2.1 (class S) | 0 [D] | silent loss of the last software-independent reset | SETTLED (forced by § 2.1; C-68) | C1.01.09 watchdog contract; C10.04.01 watchdog period design |
| R.020405-4 | A freeze or glitch during an open storage transfer leaves the card mid-sequence (it never receives the stop; the 8 s cut may land mid-program): a core-clock, PLL or divider change while a transfer is open risks it | § 3.2 | a clock change waits for the open transfer (≤ one transfer: ≈ 1-10 ms for a 128 KiB burst) [D] | card left mid-sequence after a freeze or glitch | SETTLED (forced by § 3.2) | C4.01.06 quiesce path; C6.01 block layer (transfer lock) |
| R.020405-5 | A core clock above ~150 MHz without the matching response-cycle bits over-clocks the single-cycle SRAMs silently (A2.03.02) | F.020405-9 | one GRF write before the rise (≈ 2 pclk) [D] | silent SRAM corruption | SETTLED (forced by F.020405-9) | B5.01.01 (response bits inside op 1) |
| R.020405-6 | GLB_SRST_FST_VALUE = 0xFDB9 resets the whole chip except GRF and GPIOs (PMU_SYS_REG0-2 measured kept, REC:T40; other PMU registers [U]); the 16-bit magic makes an accidental hit improbable but any store of it resets | TRM-RKNanoD-1.0 ch3.7 | 0 [D] | an unplanned reset | SETTLED (TRM ch3.7); PMU scope [U] beyond SYS_REG0-2 | B5.01.15 door op 15 reset-prepare (planned reboot) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020405-1 | A driver bug gates core A's clock | refused with an error (R.020405-1) | T.02.150-W confirms the stake |
| E.020405-2 | A consumer or core A moved to usb480m | refused (R.020405-2) | T.02.157-W |
| E.020405-3 | SYSRESETREQ while core B runs | stop core B (cal_core reset) first; whether SYSRESETREQ reaches core B is [U] | RS2 in [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) |
| E.020405-4 | Class-C freeze while playing | sound stops [D]: I2S1's bit clock comes from the ACODEC PLL, but DMAC1 and its bus run on the dead PD_LOGIC clocks, so the FIFO drains and the stream ends; only holding Power for 8 s ends it | - |
| E.020405-5 | Watchdog gated by a stray write (class S) | detected by a periodic CCVR progress check from a second context | - |



## 6. Optimisations
None known: this document lists what must never be written; the only costs are the refusal check (~10 cycles per call) and the idle audit
([A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md)).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020405-1 | any SRAM read: code, data, DMA buffers | core clock above ~150 MHz without the response cycle; reads return wrong data with no fault (setup violation) | none in hardware (no ECC/parity); only checksums of code/data at rest or a periodic code-region CRC by an idle task | reboot; re-verify | R.020405-5 |
| C.020405-2 | the card's state machine (left mid-sequence), the written data | clock death during a storage write | next boot's storage quiesce (CMD13, CMD12) | E6 entry hygiene ([B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md)) | R.020405-4 |
| C.020405-3 | the bus | RAM bank or bridge gated while in use | watchdog reset [M] | reset | R.020405-1, [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md) R.020404-5 |

## 8. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does gating core A's clock (clk_sys_core) also stop pclk_logic and so the WDT? | T.02.150-W (device write test; 8 s key at hand) | with the WDT armed (reset mode, 1 s) and a step mark in PMU-SRAM, gating core A's clock: no WDT reset, frozen until the 8 s key; PMU-SRAM mark = "gated" | WDT resets within ~1 s (pclk has its own path; class C shrinks to B) | whether class C exists as stated |
| Does gating core A's bus clock (hclk_sys_core) leave pclk_logic running? | T.02.159-W (device write test) | same set-up as T.02.150-W with core A's bus-clock gate: WDT reset within ~1 s (class B) | frozen until the 8 s key (class C) | the class of core A's bus-clock gate |
| What does the clk24m gate feed? | T.02.160-W (device write test) | with the WDT armed, gating clk24m stops TIMER1 on the 24M select (value frozen) and the WDT resets | TIMER1 keeps counting (the 24M branch to the timers is separate) | what the clk24m gate feeds |



## 9. Cross-links
- Up: [A2.04.01 CRU registers and write-mask semantics](01-registers.md), [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md), [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md), [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md) (watchdog clocking), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) (hang on a gated target).
- Down: C10.02.02 Clock death (clock death), C10.02.03 SRAM timing violation (missing response cycle) (SRAM timing violation), A2.00.10 Registers with whole-chip effects (whole-chip catalogue), [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md) (the guard),
  C10.01.04 The eight-second cut, as a fault (the eight-second cut).
- Sideways: [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (response cycles), [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) (PMU registers), [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) (TIMER1 as a
  time base, its stop is C-like), [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) (CLK_OBS mux), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene).

## 10. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3, REC:T22 2027-01-01, REC:T35 2027-01-01.
