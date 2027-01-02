# A2.04.05 Clock death and the other dangerous CRU fields

> A2.04.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Which single CRU stores stop the chip in a way the watchdog cannot end, and which others hang the bus, silently remove a protection,
corrupt data or reset. Answer: the watchdog counts **pclk**, and pclk is derived from core A's clock ([A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md)); gating clk_sys_core
or pclk_logic, powering the PLL down in normal mode (APLL_CON2 has no write mask), or clocking core A from the USB PHY and then
suspending the PHY stops core A, the PD_LOGIC buses **and the watchdog** together: **clock death**, ended only by the external ~8 s
Power-key cut or an empty battery (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Class B fields (RAM, bridge, matrix, PMU-bus gates and resets) hang the bus but leave the watchdog
running; class S fields (the watchdog's own gate and reset) switch the watchdog off; class G fields (dividers and PLL factors) over-clock the SRAM or glitch the clock; class R is the global reset.
One owner writes them, through checked operations that refuse the class-C and bus/bridge ids outside the owner's sequences. Status: class C is [D] pending T.02.150-W (CR1); the
rest SETTLED by [V]/[M]; rules WORKING.

> ⚠ **Can make the player unusable until reset:** a class-C write (clock death) leaves a player that looks dead, and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player.

## 2. Facts
**Device results that bound every "stall" statement below: three cases, kept apart.** (1) **Power off:** core A's stores to HIGHRAM0/1 and mailbox reads with PD_HIGH **off**, also with its clock off, came back 7/7: reads gave 0, stores were lost, no bus fault, no reset, so no hang (REC:T35 2027-01-01, one run). (2) **An APB block with its pclk gated:** a store (I2C0 CLKDIV) was lost silently and the read gave the old value, no stall (REC:T22 2027-01-01, one run); this shows no stall for that APB case only. (3) **The core-B side powered with its clock gated** (PD_HIGH **on**, `hclk_cal_core` gated): **a possible stall, open.** REC:M3's hanging images were in this state (run 2: HIGHRAM stores never completed and the watchdog reset the player); T35 did not test it, so neither T35 nor T22 refutes or supersedes them; open until T.02.284-W / T.A2.111-W / T.B3.020-D. Stalls below are [U] on that footing. The constraint that holds in all three cases: **a missing power-on or clock never shows up as a fault (it looks like zeros, the old value or, in case 3, possibly a stall), so every set-up is proven by reading back a known non-zero or changed value.**

| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020405-1 | The watchdog is an APB block that counts pclk by itself and is kicked only through the bus | [V] | TRM-RKNanoD-1.0 ch20.1 |
| F.020405-2 | pclk_logic and hclk_logic are downstream of core A's clock gate G0_0 (clk_sys_core) and the core-A divider | [V] | TRM-RKNanoD-1.0 fig. 3-2 (reading) |
| F.020405-3 | The external ~8 s Power long-press reset is hardware, power-on class, fires ~8 s after Power is pressed and repeats while Power stays held; it works with any firmware running | [M] | NOTES:hardware |
| F.020405-4 | A store to a gated slave never completed and only the watchdog reset the chip (HIGHRAM, PD_HIGH on, hclk_cal_core gated); T35 did not test this case, so it is a possible stall, open until T.02.284-W / T.A2.111-W / T.B3.020-D | [M] · [U] open | REC:M3 run 2 |
| F.020405-5 | The PLL's PD input forces FOUTPOSTDIV and FOUTVCO low; APLL_CON2 (with foutvcopd, foutpostdivpd) has no write mask | [V] | TRM-RKNanoD-1.0 ch3.10 C, ch3.7 |
| F.020405-6 | usb480m exists only while the USB PHY runs; CLKSEL0[3] can take core A from it | [V] | TRM-RKNanoD-1.0 CRU selects |
| F.020405-7 | Classes: **C** clock death (core A and the PD_LOGIC buses stop; the watchdog loses pclk; only the ~8 s cut or battery exhaustion ends it); **B** bus death behind a gate/reset (silent with PD_HIGH off, REC:T35, and for an APB block with pclk gated, REC:T22: stores lost, reads 0 or stale; a possible stall, open, with the core-B side powered and its clock gated, REC:M3; other gates [U]; the watchdog still resets, if enabled); **S** silent loss of a protection; **G** glitch or wrong frequency (corruption without a stop); **R** immediate reset. The whole-chip catalogue adds P (power-off), F (permanent), H (human harm), M (arbitrary memory write), I (interrupt storm), X (external-chip harm) | [D] | — |
| F.020405-8 | Core B cannot rescue a class-C freeze: it sees core A's heartbeat stop, but its own path to the APB and SYSRAM crosses the dead PD_LOGIC buses | [D] | — |
| F.020405-9 | The SRAMs are single-cycle only up to ~150 MHz without the response cycle, ~300 MHz with it; a violation returns wrong data with no fault; no ECC or parity | [V] | TRM-RKNanoD-1.0 ch12.3.1 (no margin or parity stated) |

### 2.1 The catalogue of dangerous CRU fields [V TRM ch3.7 + the marks per row]
**C** (clock death): the gates of core A's clock and of the PD_LOGIC AHB/APB clocks, the PLL's power-down bits while the PLL is selected,
and a core-A clock select onto the USB PHY's 480 MHz when the PHY can stop. **B** (bus death behind a gate or reset): the SRAM blocks and
their interfaces, the matrices and bridges, the PMU bus, the GRF and GPIO2 paths and their soft resets. **S** (a protection silently
gone): the watchdog's own clock gate and soft reset. **G** (wrong frequency or glitch): the mode mux, the crystal divider, the system and
core-B dividers without the SRAM response cycles, PLL post-dividers, bypass and out-of-range factors, the APB divider, the I2S clock
selects during playback. **R** (reset): the core soft resets and the global soft reset. (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**)

| Register.field (id) | Stray write | Class | Recoverable without a power cycle? | Detection | Defence, cost |
|---|---|---|---|---|---|
| F.020405-10 · CLKGATE0 bit 0 clk_sys_core (0x00) | stops core A **and** hclk/pclk_logic (downstream, fig. 3-2) | **C** | no: only the 8 s key | none from core A; core B sees the heartbeat stop but its own bus is dead too | refuse the id (1 compare); core B never maps the CRU |
| F.020405-11 · CLKGATE0 bit 1 hclk_sys_core (0x01) | core A's bus clock off: core A stalls on its next fetch | C or B [U: whether pclk_logic keeps running] | if pclk runs: the WDT resets | WDT | refuse; T.02.159-W |
| F.020405-12 · CLKGATE0 bit 3 / 4 hclk_logic / pclk_logic (0x03 / 0x04) | PD_LOGIC AHB / APB stop: every RAM / APB access stalls; bit 4 takes pclk from the WDT | C (bit 4), B (bit 3) | bit 4 no; bit 3 yes by the WDT | - | refuse |
| F.020405-13 · CLKGATE0 bits 6, 13; G5 bits 0, 3, 4; G8 bit 0 (PMU bus, GRF, GPIO2, PMU bridge) | every GRF/PMU/GPIO2 access stalls; pins keep their state (gating holds outputs) | B | WDT | WDT | refuse (no driver ever needs them off) |
| F.020405-14 · CLKGATE5 bit 5 clk24m (0x55) | the 24M branch to PD_PMU and timers stops: PMU counters, 24M timers, UART/SD on the 24M select stop [U exact fan-out] | B / G | WDT if pclk runs | the time base stops advancing | refuse; T.02.160-W |
| F.020405-15 · CLKGATE7 bits 0-8, G6 0-8, G5 6-8 (RAM blocks and interfaces) | the block holding code, stack, vectors or the crash record goes dark: next access stalls | B | WDT | WDT; the boot record shows the step | only blocks the builder's map marks unused ([A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md) R.020404-5) |
| F.020405-16 · CLKGATE7 bits 10-12, G6 9, G9 7-8, G4 9-12 (matrices, bridges) | bus death for everything behind | B (C if it cuts the WDT's APB path; the WDT counter itself keeps pclk) | WDT | WDT | refuse in normal operation; G4 only inside the PD_HIGH sequence ([A2.05.02 Switching PD_HIGH: order, polling, contents lost, the store that never completes](../05-pmu/02-pd-high-switching.md)) |
| F.020405-17 · CLKGATE8 bit 15 pclk_wdt (0x8F), SOFTRST1 bit 15 wdt (0x1F) | the watchdog stops counting / resets to disabled | **S** | n/a: protection gone until reboot | periodic CCVR progress check from a second context (timer ISR or core B) | refuse; the WDT driver is the only owner and never gates it once started |
| F.020405-18 · MODE_CON bit 0 → 0 while peripherals run on "PLL" | every PLL_MUX_CLK consumer drops to 24/(n+1) MHz: UART baud, SD clock, SPI, I2S on the SoC PLL wrong | G | yes (set back) | UART framing errors, SD CRC errors | [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md) R.020403-1 |
| F.020405-19 · MODE_CON bits 13:8 crystal divider | slow clock ÷ up to 64 (375 kHz): everything on PLL_MUX_CLK crawls in slow mode; APB ÷8 → 47 kHz pclk; WDT period ×64 | G | yes | time-base drift | clock manager only |
| F.020405-20 · MODE_CON bit 4 usb480m_sel / CLKSEL0 bit 3 (core A from usb480m) | if the PHY's 480 MHz is not running (PHY suspended, USB reset held, cable absent?) core A's source is dead | **C** | no | none | refuse usb480m for core A and the bus; only UART1/EBC with the PHY proven on |
| F.020405-21 · CLKSEL0 bit 15 (core B from usb480m) / cal_core_div | core B stops, or runs out of specification (> 300 MHz with the response cycle, TRM ch12.3) | B for core B; core-A accesses to the mailbox / HIGHRAM then stall | WDT | core-B heartbeat | refuse |
| F.020405-22 · CLKSEL0 bits 2:0 sys_core_div lowered without the GRF response cycles | core A above ~150 MHz without the SRAM response cycle: read timing violated → wrong data, random faults | **G** (silent) | maybe never noticed | none reliable | response cycles before any rise ([A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md)); refuse a divider giving > 150 MHz without them |
| F.020405-23 · CLKSEL1 bits 9:8 | APB clock changes: WDT period, I2C SCL, UART on pclk, TIMER on pclk change | G | yes | - | the clock manager re-times dependants (C3.03.05 Clock-change notification: every timing consumer told before interrupts reopen) |
| F.020405-24 · APLL_CON1 bit 14 power_down / CON2 bit 25 foutpostdivpd / bit 26 foutvcopd while MODE_CON[0] = 1 | PLL output forced low: PLL_MUX_CLK stops | **C** | no | none | PLL fields written only by the slow-mode sequence; CON2 has no mask, so any whole-word store is dangerous |
| F.020405-25 · APLL_CON0 postdiv1 / CON1 postdiv2 changed in normal mode | a pulse as short as one or two VCO periods (2.5-5 ns at 400 MHz): core, SRAM can mis-latch | G | maybe | none | factors only in slow mode ([A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) R.020402-1) |
| F.020405-26 · APLL_CON0 bit 15 bp (bypass) | glitch on the switch; output = 24 MHz while the loop runs | G | yes | - | never set |
| F.020405-27 · APLL_CON0 fbdiv / CON1 refdiv to an out-of-range VCO (< 400 or > 1600 MHz, Fref > 40 MHz, invalid FBDIV such as 15) | the PLL never locks or locks to a wrong frequency; the lock bit may still rise [U] | G / C | yes from slow mode | lock timeout | builder-validated table ([A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md) R.020402-4) |
| F.020405-28 · SOFTRST3 bit 1 sys_core (0x31) | core A held in reset | R (core A only, stays held) | yes: WDT (pclk runs) or core B releases it | WDT | refuse |
| F.020405-29 · SOFTRST3 bit 2 cal_core (0x32) | core B reset (HIGHRAM data kept) | R (core B) | yes | core-B heartbeat | core-B manager only |
| F.020405-30 · SOFTRST1 bit 3 sysmatrix (0x13), SOFTRST3 bits 3, 6 (PMU bridge, async bridge), SOFTRST2 bit 0 (high matrix) | bus/bridge reset mid-transfer: stalls or lost writes | B | WDT | WDT | refuse outside the PD_HIGH sequence |
| F.020405-31 · SOFTRST0 bits 11, 12 sysram1 / sysram0 controllers | the SRAM controller of running code/stack held in reset | B | WDT | - | refuse |
| F.020405-32 · SOFTRST3 bit 5 "pmu_srst_sel" | name says PMU, text says ACODEC: if it resets the PMU, PMU_PWRDN_CON and maybe SYS_REG go to reset values [U] | R? | ? | - | never touch until T.02.152-W |
| F.020405-33 · SOFTRST0 bits 0-2 (USB) while connected | host sees a disconnect; PHY reference lost | - | yes | - | USB driver only |
| F.020405-34 · GLB_SRST_FST_VALUE = 0xFDB9 | whole-chip reset except GRF/GPIO ("will reset the all logic except GRF and all GPIOs", § 3.4: the PMU is not excepted; PMU_SYS_REG0-2 measured kept, REC:T40; other PMU registers [U], T.02.153-W): POWERHOLD stays (a GPIO), the device restarts rather than turning off | R | yes (it is a reset) | next boot: no crash record → "unexplained reset" | only the reboot path writes it; the 16-bit magic makes an accidental hit improbable (address *and* value) |
| F.020405-35 · CLKSEL3/4, FRACDIV_CON1, MODE_CON bit 5 during playback | I2S bit clock jumps: rate error or a burst of noise into the DAC (H class through the amp) | G | yes | underrun / rate check | audio driver owns them; change only with I2S stopped and the DAC muted ([A2.23.04 I2S start and stop order, reset re-entry and the GPIO1_0 MCLK claim](../23-i2s/04-start-stop-order.md)) |
| F.020405-36 · CLKSEL11 test clock + GRF CLK_OBS mux (GPIO2_3 alternate) | drives a clock onto GPIO2_3, the charger "full" input: contention with the charger output | electrical (X/P) | yes by software; damage possible ⚠ **Can make the player unusable for good:** a clock or output driven against the charger's status output can damage that output or the pad. | - | never mux CLK_OBS on the AP30 ([A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md)) |

> ⚠ **Can make the player unusable until reset:** a class-C write (clock death) leaves a player that looks dead, and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player.



## 3. Derivation
**3.1 Why class C escapes the watchdog** [D]. Claim: a stray write that stops the clock path upstream of pclk_wdt
leaves no agent able to reset the chip except the external cut. Chain: xin24m → APLL → mode mux → CLKSEL0 divider
→ core A's clock gate → {hclk_logic, pclk_logic ÷ 2^k} → pclk_wdt (F.020405-2, [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md) § 3.1). Stopping any element upstream of pclk_wdt freezes
the watchdog's counter (F.020405-1), so its timeout never arrives; core A is stopped; core B cannot reach the APB or SYSRAM across the dead
PD_LOGIC matrix (F.020405-8). What remains: the PMIC/board long-press cut (F.020405-3) or an empty battery. Assumptions: pclk_logic is
downstream of core A's clock gate (G0_0) [V fig. 3-2 reading, **test T.02.150-W**]; there is no independent watchdog clock [V TRM ch20]. If the test shows a
watchdog reset within ~1 s, pclk has its own path and class C shrinks to B for that gate.


**3.2 Storage during a freeze.** A clock death during a storage write stops the host with a command in flight; the card finishes its
internal program but never receives the stop; on the 8 s cut the card may be left mid-sequence (a card command whose answer is lost gets no stop) [D]. So
core clocks are never touched while a storage transfer is open (R.020405-4).

**3.3 The floor for confinement.** Because a single store reaches class C, "a hostile app can freeze the player until the owner holds
Power for 8 s" is the floor of what confinement must prevent (C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software) [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

> ⚠ **Can make the player unusable until reset:** a class-C write (clock death) leaves a player that looks dead, and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player.

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020405-1 | One store to any of gate ids 0x00, 0x01, 0x03, 0x04, 0x06, 0x0D, 0x50, 0x53, 0x54, 0x55, 0x69, 0x7A-0x7C, 0x80, 0x97, 0x98 or reset ids 0x31, 0x33, 0x35, 0x36 cuts core A from its clock, its code, its bus, the PMU bus or the watchdog (class C or B, § 2.1, § 3.1): they are refused outside the owner's sequences; G4 9-12 and the PD_HIGH resets are safe only inside the PD_HIGH sequence (A2.05.02) | § 2.1, § 3.1 | 0 as a fact; applying it: ≈ 1 table lookup per gate/reset call (≈ 5-10 cycles), code ≈ 40 B refusal table [D] | clock or bus death from one call | SETTLED (forced by § 2.1, § 3.1); class C itself [U] until T.02.150-W | B5.00.03 register-ownership table (only door operations write these); C1.01.02 clock manager |
| R.020405-2 | usb480m as the source of core A, core B or the bus stops them when the USB PHY suspends (A2.04.03 R.020403-4) | F.020405-20, -21 (§ 2.1, class C) | 0 [D] | clock death when the PHY suspends | SETTLED (forced by F.020405-20, -21) | B5.01.01 |
| R.020405-3 | Gating pclk_wdt (0x8F) or resetting the WDT (0x1F) silently removes the only software-independent reset (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); the watchdog has no off switch otherwise (C-68) | F.020405-17 (§ 2.1, class S) | 0 [D] | silent loss of the last software-independent reset | SETTLED (forced by F.020405-17; C-68) | C1.01.09 watchdog contract; C10.04.01 watchdog period design |
| R.020405-4 | A freeze or glitch during an open storage transfer leaves the card mid-sequence (it never receives the stop; the 8 s cut may land mid-program): a core-clock, PLL or divider change while a transfer is open risks it | § 3.2 | a clock change waits for the open transfer (≤ one transfer: ≈ 1-10 ms for a 128 KiB burst) [D] | card left mid-sequence after a freeze or glitch | SETTLED (forced by § 3.2) | C4.01.06 quiesce path; C6.01 block layer (transfer lock) |
| R.020405-5 | A core clock above ~150 MHz without the matching response-cycle bits over-clocks the single-cycle SRAMs silently (A2.03.02) | F.020405-22, F.020405-9 | one GRF write before the rise (≈ 2 pclk) [D] | silent SRAM corruption | SETTLED (forced by F.020405-22) | B5.01.01 (response bits inside op 1) |
| R.020405-6 | GLB_SRST_FST_VALUE = 0xFDB9 resets the whole chip except GRF and GPIOs (PMU_SYS_REG0-2 measured kept, REC:T40; other PMU registers [U]); the 16-bit magic makes an accidental hit improbable but any store of it resets (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | F.020405-34; TRM-RKNanoD-1.0 ch3.7 | 0 [D] | an unplanned reset | SETTLED (TRM ch3.7); PMU scope [U] beyond SYS_REG0-2 | B5.01.15 door op 15 reset-prepare (planned reboot) |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020405-1 | A driver bug gates core A's clock (`cru_gate(0x00, off)`) | refused with an error (R.020405-1) | T.02.150-W confirms the stake |
| E.020405-2 | A consumer or core A moved to usb480m | refused (R.020405-2) | T.02.157-W |
| E.020405-3 | SYSRESETREQ while core B runs | stop core B (cal_core reset) first; whether SYSRESETREQ reaches core B is [U] | the core-B row of [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) |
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

## 8. Protection and security
Every row of § 2.1 is one store away for K3 code (native image code, an escaped K1/K2 parser or app, a hostile core-B module) and for a
DMA descriptor [A2.04.01 CRU registers and write-mask semantics](01-registers.md) F.020401-33, -34] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Class C is a denial of service that needs the 8 s power-key hold; class G is a
stealthy integrity attack (wrong decode output, corrupted storage writes). The watchdog is **not** a defence against class C; only the
external long-press cut is (the only reset an attacker of class K3 likely cannot stop; whether PLAYON can be overridden is open). Defences: the CRU is in the
kernel-only, never-mapped set; the clock manager refuses the ids; the DMA validator excludes the CRU window; the idle audit detects a
stray masked write after the fact. Cost: one table lookup + compare per call (~10 cycles + the APB write).

> ⚠ **Can make the player unusable until reset:** a class-C write (clock death) leaves a player that looks dead, and the watchdog is not expected to end it (not measured yet). Holding Power for about 8 s cuts the power and restarts the player.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Does gating core A's clock (clk_sys_core, 0x00) also stop pclk_logic and so the WDT? | T.02.150-W (device write test; 8 s key at hand) | with the WDT armed (reset mode, 1 s) and a step mark in PMU-SRAM, gating core A's clock (id 0x00): no WDT reset, frozen until the 8 s key; PMU-SRAM mark = "gated" | WDT resets within ~1 s (pclk has its own path; class C shrinks to B) | whether class C exists as stated |
| Does gating core A's bus clock (hclk_sys_core, 0x01) leave pclk_logic running? | T.02.159-W (device write test) | same set-up as T.02.150-W with core A's bus-clock gate (id 0x01): WDT reset within ~1 s (class B) | frozen until the 8 s key (class C) | row F.020405-11: the class of core A's bus-clock gate (id 0x01) |
| What does the clk24m gate (0x55) feed? | T.02.160-W (device write test) | with the WDT armed, gating clk24m (0x55) stops TIMER1 on the 24M select (value frozen) and the WDT resets | TIMER1 keeps counting (the 24M branch to the timers is separate) | row F.020405-14: what the clk24m gate (0x55) feeds |



## 10. Cross-links
- Up: [A2.04.01 CRU registers and write-mask semantics](01-registers.md), [A2.04.02 The system PLL (APLL): factors, slow mode, lock, VCO window, power](02-plls.md), [A2.04.03 Clock tree, selects and dividers: which clock follows which source](03-clock-tree-and-selects.md), [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](04-gates-and-soft-resets.md), [A2.10.02 Watchdog: clocking](../10-watchdog/02-clocking.md) (watchdog clocking), [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) (hang on a gated target).
- Down: C10.02.02 Clock death (clock death), C10.02.03 SRAM timing violation (missing response cycle) (SRAM timing violation), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) (whole-chip catalogue), [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](08-guard-facts.md) (the guard),
  C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software (battery and power traps), C10.01.04 The eight-second cut, as a fault (the eight-second cut).
- Sideways: [A2.03.02 SRAM response-cycle control](../03-sram-and-boot-rom/02-response-cycle-control.md) (response cycles), [A2.05.01 PMU registers, owners and status](../05-pmu/01-registers.md) (PMU class-C fields: SOFT_CON osc_pd_en, PWRMODE_CON), [A2.11.02 TIMER ch1 as the time base: facts and the 64-bit read](../11-timers/02-time-base-facts.md) (TIMER1 as a
  time base, its stop is C-like), [A2.06.07 GRF: mux values that fight external drivers or take a safety pin away](../06-grf/07-mux-hazards.md) (CLK_OBS mux), [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../../startup/03-start-stage/02-entry-hygiene.md) (entry hygiene).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:M3, REC:T22 2027-01-01, REC:T35 2027-01-01, REC:T40.
