# A1.01.04 Clock gating: what stopping a clock does physically, what it keeps, what it cannot save

> A1.01.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does gating a clock do to a block, what does it save, and what are its hazards on the RKNanoD?
**Answer.** A clock gate (integrated clock-gating cell: a latch plus an AND) stops the edges reaching every downstream flop, so α of
that clock net and of all logic fed only by those flops drops to 0. Clock distribution plus flop clock pins is commonly **30-50 %**
of a synchronous block's dynamic power; gating saves that and the downstream switching, **not leakage**, and **state is kept**
(flops hold, SRAM cells hold). The price: a gated block cannot answer; on this chip **an AHB access to a gated slave stalls the bus
until the watchdog** (measured), and edge detectors clocked by a gated clock miss edges. Gating cannot touch analog bias: the
SARADC (0.9-1.13 mW, the datasheet contradicts itself), the USB PHY (up to 20 mA at 1.2 V), the ACODEC analog parts and the PLLs
have their own power-down bits. The CRU has ten gate registers; the **32 SRAM macros have 30 gate bits**.
**Status:** physics SETTLED (forced by F.010104-1, -3, -4); savings WORKING ([D]/[U], tests T.01.107-B, T.01.108-B).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010104-1 | A clock gate is an integrated clock gate (ICG: latch + AND) in a clock branch; when disabled, every downstream flop sees no edge. | [S] | Rabaey 2nd ed. ch. 10; Weste & Harris 4th ed. ch. 13 |
| F.010104-2 | Clock distribution + flop clock pins is commonly 30-50 % of a synchronous block's dynamic power. | [S] | Rabaey 2nd ed. ch. 10; Weste & Harris 4th ed. ch. 13 |
| F.010104-3 | Gating saves the dynamic part only; leakage stays; state is kept (flops and SRAM keep contents while powered) [S]. Measured: all 12 HIGHRAM banks kept their contents with their clocks gated for 1 ms. | [S] + [M REC:M3 2026-11-25, core A 48 MHz, one unit, room temperature] | Rabaey 2nd ed. ch. 10; REC:M3 |
| F.010104-4 | A store to gated HIGHRAM (with `hclk_cal_core` gated) froze core A until the watchdog reset: a gated macro never answers. | [M REC:M3 2026-11-25 (run 2), core A 48 MHz, one unit] | REC:M3 run 2 |
| F.010104-5 | CRU gate registers CRU_CLKGATE0_CON..9_CON at offsets 0x80-0xA4, write-masked (bits 31:16 enable bits 15:0); reset 0 = all clocks on (home: A2.04.04 gates and soft resets). | [V] | RKNanoD TRM V1.0 § 3.7 register summary |
| F.010104-6 | Gate groups: cores (`clk_sys_core`, `hclk_sys_core`, `hclk_cal_core`); SRAM banks (SYSRAM0 `iram0-7` CLKGATE7, SYSRAM1 `dram0-7` CLKGATE6, HIGHRAM0 0-3 CLKGATE4, HIGHRAM1 0-7 CLKGATE3, PMU-SRAM ram0-1 CLKGATE5); buses/bridges (`hclk_bus_matrix`, `hclk_high_matrix`, `hclk_async_brg`, `hclk_apb_brg`, `hclk_1tom_brg`, `hclk_ahb_brg`, `pclk_lgc_matrix`, `pclk_async_brg`); DMA (`hclk_dma`, `hclk_high_dma`); storage (`hclk_emmc`, `hclk_sdmmc`, `clk_emmc`, `clk_sdmmc`, `hclk_sfc`, `clk_sfc`); display (`hclk_lcdc`); audio (`clk_i2s1*`, `clk_i2s0*`, `pclk_i2s0/1`, `clk_acodec`, `pclk_acodec`, `clk_acodec_pll`); accelerators (`hclk_hifi`, `hclk_synth`, `hclk_imdct`, `hclk_ebc`); USB (`hclk_usbc`, `clk_usbphy`); slow peripherals (`pclk_uart0-5`, `clk_uart0-5`, `pclk_spi0/1`, `clk_spi0/1`, `pclk_i2c0-2`, `pclk_pwm0/1`, `pclk_saradc`, `clk_saradc`, `pclk_timer`, `clk_timer0/1`, `pclk_mailbox`, `pclk_gpio0/1/2`). | [V] | RKNanoD TRM V1.0 § 3.7 gate names |
| F.010104-7 | **32 SRAM macros** of 8192 × 32 bit (10 + 8 + 4 + 8 + 2) with **30 gate bits**; each 32 KiB block's clock can be disabled "to save power when the corresponding address area is not used". SYSRAM0's 10 macros have 8 gate bits (figure and table disagree; A1.01.05 power gating and retention E.010105-4, home A2.03.03 sub block gating). | [V] | RKNanoD TRM V1.0 § 12.1, t12-1, § 3.7 |
| F.010104-8 | What an unaccessed but clocked macro costs depends on how the compiled macro handles a deselected clock edge (most gate internally on chip-enable, leaving only the clock-pin load). Bound 0.01-0.5 mW per macro at a 200 MHz bus clock (0.007-0.36 mW at 144 MHz: the clock-pin load scales with f); all 32 at once ≤ 16 mW worst at 200 MHz (≤ 11.5 mW at 144), likely 1-3 mW (0.7-2.2 at 144). | [U] + [D] | § 3.1; test T.01.107-B |
| F.010104-9 | Slow peripherals: an APB register file and its clock pins cost of order 10-100 µW each at 25-75 MHz APB (pclk 36 MHz at the T-144 points). | [D] + [U] | § 3.1; test T.01.107-B |
| F.010104-10 | WFI stops instruction execution until an interrupt; the core asserts SLEEPING; the integrator may stop HCLK with it; FCLK must run to sample interrupts unless a WIC is used. No WIC is documented for the RKNanoD. | [V] + [V absence] | DDI 0337G § 7.2.1; RKNanoD TRM V1.0 (no WIC) |
| F.010104-11 | SLEEPDEEP: status bits in GRF (`syscore_sleepdeep`, `calcore_sleepdeep`) with no documented effect. | [V] + [V absence of effect] | RKNanoD TRM V1.0 § 4.2 (GRF_SOC_STATUS) |
| F.010104-12 | Exception entry takes 12 cycles to the first handler instruction on zero-wait memory (tail-chain 6) [V]; that a wake from WFI adds nothing (no clock restart) is a reading [D], to confirm (T.01.109-W) (cycle figure home: A2.01.05 exception entry exit). | [V] + [D] | DDI 0337G § 5.5, § 5.6 |
| F.010104-13 | Erratum 661722: an external event on RXEV may be lost if the core sleeps after WFI and wakes without entering an exception (PRIMASK set, a pending interrupt that would otherwise preempt), so a later WFE sleeps when it should not; workaround: do not combine WFE and WFI, or do not suppress interrupts with PRIMASK around them. Present in r1p1 and r2p0 only (both AP30 cores are r2p0). | [V] | Arm SDEN (Cortex-M3) v4 t2, erratum 661722 |
| F.010104-14 | SARADC when on: analog 278 µA + digital 10 µA + reference 55 µA typ at 3.3 V ≈ 1.13 mW (t3-6), against "power dissipation less than 900 µW" in the feature list: 0.9-1.13 mW [V, contradictory]. Power bit in the control register (bit 3). ADC reference GRF_VREF_CON bit 0 `grf_vref_pd`: reset state [U] by a TRM conflict (ch4 field table bit 0 = 1 → 0x19 vs ch4 and ch17 summaries 0x18 and the ch17 field table ref_pwd = 0) (home: A2.13.02 reference; block A2.13.01). | [V prelim, contradictory] + [U reset state] | RKNanoD DS V1.8 t3-6, feature list; RKNanoD TRM V1.0 ch4 (GRF_VREF_CON), ch17 |
| F.010104-15 | USB PHY (USB_AVDD33 = 3.3 V, USB_DVDD12 = 1.2 V): suspend ≤ 50 µA (3.3 V) + ≤ 5 µA (1.2 V); HS transmit quiescent (Vin = 0 or 1) ≤ 0.1 mA + **≤ 20 mA** (1.2 V); HS active 0.1 + 2.22 mA typ; FS transmit 10 + 5 mA typ. Reset state of GRF_USBPHY_CON0-7 (0x8518, 0xe001, …) not decoded [U]. | [V prelim] + [U] | RKNanoD DS V1.8 t3-7; RKNanoD TRM V1.0 ch4 (GRF_USBPHY_CON); test T.01.108-B |
| F.010104-16 | ACODEC: only its PLL is used on the AP30; DACPOPD reset 0xB0 = automatic power control on, DAC automatic power-down; analog REF/ADC/DAC/HP figures not given. | [V] + [U figures] | RKNanoD TRM V1.0 ch. 9 register summary |
| F.010104-17 | System PLL: VDDHV 1 mA typ (1.2 max) at VCO 1000 MHz, "@3.3V, 25 °C", scaling (Fvco/1 GHz)^1.5; VDD 3-4 µW/MHz "@3.3V/1.2V, 25 °C"; power-down 10 µA "PD=HIGH, @27 °C" (law A1.03.02). ACODEC PLL power not given. PVTM ring oscillator (GRF 0x60-0x70) power not given. | [V prelim] + [U] | RKNanoD DS V1.8 t3-5 notes ② ③; RKNanoD TRM V1.0 ch4 |
| F.010104-18 | GPIO edge detection is synchronised to pclk: gating a GPIO bank's pclk stops edge detection (edges while gated are lost) while DR/DDR keep driving (home: A2.07.03 interrupts, debounce, wake). | [V] + [D] | RKNanoD TRM V1.0 ch. 19 (p. 325), § 19.4.1 |
| F.010104-19 | A store through a null pointer goes to the boot ROM at address 0 and is ignored (no fault); a read behind the ROM's 16 KiB faults precisely. | [M REC:T31 2026-12-29, one unit] | REC:T31 R1 |

## 3. Derivation

### 3.1 What gating removes, and what stays
*Statement.* With a gate closed, the gated clock net and all logic fed only by the gated flops have α = 0, so their dynamic power
is 0; leakage and any analog bias in the block stay; state is kept.
*Assumptions.* A1.01.01 switching energy § 3.2 (P_dyn = α·C·V²·f per net) [S]; F.010104-1 [S]; cells keep state while their supply
is on (A1.02.01 sram cell and array) [S].
*Proof.* P_dyn of each downstream node is α·C·V²·f with α = 0 while no clock edge arrives (inputs from ungated domains can still
toggle combinational logic up to the first flop: a small residue). Leakage (F.010102-1) does not depend on switching. Flip-flops
hold their value without edges; SRAM cells need only their supply. ∎
*Bound.* Saving ≤ the block's dynamic power, of which the clock tree alone is 30-50 % (F.010104-2). The clock-pin load of an idle
block is proportional to its clock, so the F.010104-8/-9 bounds scale linearly with f (no response-cycle effect: these are idle
edges, not instructions).
*Breaks if* the block's interface sits in an ungated domain (then the interface keeps switching) [U per block].

### 3.2 Why a gated slave stalls, rather than faults
*Statement.* An AHB access to a gated slave hangs the master.
*Assumptions.* The slave's bus interface is in the gated domain [D]; AHB-Lite has no timeout: the master waits until HREADY rises
(A1.04.01 ahb lite) [V AMBA 3 AHB-Lite].
*Proof.* Without clock edges the slave's interface state machine never advances, HREADY is never driven high, the transfer never
completes. ∎ Measured on HIGHRAM (F.010104-4). Consequence: correctness, not only energy: "ungate before first use" is mandatory,
and a stray access to a gated block is caught by the watchdog, not by a fault handler (A2.02.07 hang on gated target). The watchdog
itself counts pclk, so gating `pclk_wdt` or the clocks above it removes even that (class C/S in A2.04.05 clock death ids).
*Breaks if* a block's bus interface is clocked from an ungated branch (then it may answer with garbage instead of stalling) [U].

### 3.3 Edge detectors are clocked logic too
*Statement.* An interrupt or edge detector clocked by a gated clock misses edges that occur while gated; level state held
elsewhere (the pad) is read correctly after ungating.
*Assumptions.* F.010104-18 [V].
*Proof.* An edge detector compares a sampled input across two clock edges; with no edges there is no comparison. ∎ Consequence: a
GPIO bank can be gated only if no pin of it needs edge detection; levels are re-sampled after ungating (A2.07.03 interrupts,
debounce, wake). The GPIO debounce also counts pclk (§ 19.4.1), so it stops with the gate too.
*Breaks if* the bank's interrupt logic runs on a separate free clock (not documented).

### 3.4 Sleep as gating: WFI and what it keeps running
*Statement.* WFI is clock gating of the core's HCLK domain (if GATEHCLK is wired); FCLK (NVIC, SysTick, wake logic) keeps running
because no WIC exists; wake costs the exception entry and, by reading, no clock restart.
*Assumptions.* F.010104-10, F.010104-12 [V/D]; whether the integrator wired GATEHCLK is [U] (T.01.101-B).
*Consequence.* Per-cycle idle energy 3-10 pJ (gated) or 6-12 pJ (not gated) vs 35-60 pJ busy (A1.01.01 § 3.5): every wait longer
than the interrupt latency sleeps. SLEEPDEEP has no documented effect (F.010104-11): setting it buys nothing documented and risks an
undocumented side effect. SLEEPONEXIT returns to sleep after the last handler without unstacking to thread mode: useful only for a
purely interrupt-driven core (the CPU handler's dispatcher could use it; core A's scheduler returns to its idle task anyway). Erratum 661722
(F.010104-13, r2p0) matters only if WFE/SEV were used across cores; the cross-core signal is the mailbox interrupt, so WFI, not
WFE.
*Breaks if* WFI wake turns out slower than a running core's interrupt latency (T.01.109-W: a clock restart exists).

### 3.5 What gating cannot save: analog bias
*Statement.* Blocks with analog bias currents (SARADC, ADC reference, USB PHY, ACODEC analog, PLLs, PVTM) keep drawing their bias
while only their digital clock is gated; each needs its own power-down bit.
*Assumptions.* F.010104-14..-17 [V prelim/U]; rail-side figures, battery-side with the rail's converter factor (A4.00.01).
*Derivation / table* [V, D]:

| Block | Current when on | AP30 use | What the hardware allows | Mark |
|---|---|---|---|---|
| SARADC (battery, keys) | 278 + 10 + 55 µA typ at 3.3 V: **0.9-1.13 mW** (DS self-contradiction) | key ladder (polled 1 ms with the screen on, 20 ms off when allowed) and battery sampling | power bit (control bit 3) on only around a conversion (11-13 µs at a 1 MHz ADC clock; data latency 10 clocks in t3-6 vs "ADC clock > 11 × Fs") if settling allows; else accept ≈ 1 mW | [V prelim] DS t3-6; settling [U] T.11.006-W |
| ADC reference (GRF_VREF_CON bit 0) | part of the 55 µA above | reset state [U] (TRM conflict, F.010104-14) | on only while the ADC is needed; read GRF_VREF_CON at entry | [V] + [U] |
| USB PHY | suspend ≤ 55 µA; HS transmit quiescent up to 20 mA × 1.2 V = **24 mW** | only with VBUS | PHY suspended / powered down and `clk_usbphy` gated whenever VBUS is absent | [V prelim max, D]; reset state [U] T.01.108-B |
| ACODEC (internal codec) | no figures | only its PLL | read back DACST / RTCFG at boot; keep REF/ADC/DAC/HP powered down; PLL only while I2S1 runs | [V] regs; [U] figures |
| System PLL | 2.0-2.6 mW at VCO 400, 2.2-2.9 mW at VCO 432 (T-144) (typ-max, DS scaling at 3.3 V, 25 °C; an older model gave 3.2-4.9 mW, A1.03.02 plls); power-down 10 µA | always on in munix@8e4d7b4 | lowest VCO; off only in deep states | [V prelim] DS t3-5 |
| ACODEC PLL | not given | whenever audio plays | off with the DAC | [U] |
| PVTM ring oscillator | not given | diagnosis / relative thermometer / entropy (A1.03.05 rc and ring oscillators) | off when not sampling | [V exists] + [U power] |

The USB PHY row is the largest: if it idled in the HS quiescent state with no cable it could cost up to 24 mW at the 1.2 V rail
(6.8-7.8 mA at the battery on a buck, 20 mA on an LDO).
*Breaks if* a block's bias is in fact switched by its clock gate (undocumented) [U].

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010104-1 | A block's clock must be ungated before any access to it and stay ungated until its last access, DMA and edge detection have ended; an access to a gated block stalls. The gate plan: C4.02.07 gate masks; the bank plan: C4.02.12 RAM bank gating. | § 3.2, § 3.3; F.010104-4 | RAM 0 · code ≈ 8-12 B per driver open/close (one masked CRU write) [D] · cycles: one APB write ≈ 2 pclk (≈ 56 ns at pclk 36 MHz, ≈ 8 core-A cycles at 144 MHz) per transition [D] · battery 0 | a bus stall that only the watchdog ends (or nothing ends, if the watchdog's clock is involved) | SETTLED (forced by F.010104-4) |
| R.010104-2 | Every analog block is switched off only by its own power-down bit; gating its clock is not a power-off. The levers: C4.02.04 usb phy suspend, C4.02.05 adc power. | § 3.5 | RAM 0 · code ≈ 8-16 B per block [D] · cycles: the settle time per power-up [U] + T.11.006-W · battery 0 | SARADC 0.9-1.13 mW, USB PHY up to 24 mW, unknown ACODEC analog draw | SETTLED (forced by F.010104-14, -15) |
| R.010104-3 | Clocks a safety function depends on must not be gated while it runs: `pclk_wdt` (gating stops the watchdog), `pclk_grf`, `pclk_pmu`, `hclk_pmu`, the buses above them; `hclk_bootrom` turns a null access from "ignored" (F.010104-19) into a stall. The refusal list: A2.04.08 guard facts, C4.02.07 gate masks. | § 3.2; F.010104-4, -19 | RAM ≈ 8-16 B (refusal list) [D] · code ≈ 20-40 B [D] · cycles ≈ 10 per gate call [D] · battery: those clocks stay on, 10-100 µW each (F.010104-9) | protection silently gone (watchdog) or an unrecoverable hang | SETTLED (forced by F.010104-4) |
| R.010104-4 | Idle sleeps with WFI; SLEEPDEEP has no documented effect; WFE/SEV across cores meet erratum 661722 on r2p0. The idle design: C3.04.01 idle sequence proof. | § 3.4; F.010104-11, -13 | RAM 0 · code 2 B per idle site · cycles 12 per wake (exception entry, DDI 0337G § 5.5) [V]; extra wake latency [U] + T.01.109-W · battery 0 | busy power instead of idle; undocumented side effects; lost events (661722) | WORKING |

Rules that apply this law (home elsewhere):

| Rule (short) | Home document | Status there |
|---|---|---|
| builder emits the boot-time gate mask (everything not linked gated, never-gate list excepted); drivers ungate in `open`, gate in `close` (one masked write, ~2-5 APB cycles; 0.2-2 mW for the unused set) | C4.02.07 gate masks, A2.04.04 gates and soft resets | WORKING |
| gate only macros holding no linked section, arena or DMA buffer; the memory manager ungates before the first byte, may gate after the last; pack live data into few 32 KiB banks; keep only the static mask if a gated bank saves < 50 µW | C4.02.12 RAM bank gating, C4.02.07 gate masks, A2.03.03 sub block gating, C2.01.07 sub block alignment | WORKING (T.01.107-B) |
| every wait longer than the interrupt latency sleeps | C3.04.01 idle sequence proof | WORKING |
| SARADC and reference powered only around conversions, if settling allows | C4.02.05 adc power | WORKING (settling T.11.006-W) |
| USB PHY suspended and its clock gated without VBUS | C4.02.04 usb phy suspend | WORKING (T.01.108-B) |
| one kernel function performs every domain/bank switch-off with a quiescence protocol | C4.01.06 quiesce path | WORKING |
| clock-death and safety ids refused by the clock manager | A2.04.05 clock death ids, A2.04.08 guard facts | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010104-1 | Gating `pclk_wdt` "to save power" | forbidden (R.010104-3) | None: follows from § 3.2 |
| E.010104-2 | Gating `hclk_bootrom`: a null-pointer access, which now lands silently in the ROM (F.010104-19), would then stall | acceptable only if the fault path covers a stall (watchdog) | REC:T31, REC:T32 |
| E.010104-3 | SARADC powered down between key samples with a settle time longer than the gap | the first sample after power-up is wrong → key ladder misreads; gate only after the settle time is measured | T.11.006-W |
| E.010104-4 | USB PHY suspended while a cable is attached but VBUS detection lags | wake the PHY on the VBUS edge, before enumeration | T.01.108-B |
| E.010104-5 | A GPIO bank's pclk gated while one of its pins must wake the system on an edge | keep it ungated (or use the PMU pulse wake for GPIO2) | T.01.113-W |
| E.010104-6 | DMA still targeting a bank whose gate is about to close | the memory manager checks DMA ownership first; otherwise the channel hangs | None: follows from § 3.2 |
| E.010104-7 | A gate found closed at image entry by a previous image | assume nothing; the full gate table is written after any reset | None: follows from F.010104-5 |
| E.010104-8 | ADC reference state at boot differs from either TRM reading | read GRF_VREF_CON at entry before the first battery conversion | read-only row in the next test image (A2.13.02) |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010104-1 | Builder-generated gate mask for every unlinked peripheral | 0.05-0.6 mA at the battery (peripherals, expected) | RAM ≈ 40 B (ten gate words) [D] · code: one masked write per transition · cycles ≈ 2 pclk per write · battery 0 | C4.02.07 gate masks | WORKING (T.01.107-B) |
| O.010104-2 | Static SRAM-bank gate mask from the link map; dynamic gating by the memory manager only if it pays | 0-1.5 mA (banks) | RAM: allocator bookkeeping ≈ 4 B (one 32-bit occupancy word for 30 gates) [D] · code [U] · cycles ≈ 2 pclk per gate change · battery 0; hang risk if wrong (R.010104-1) | C4.02.12 RAM bank gating | PENDING T.01.107-B, T.01.110-W |
| O.010104-3 | USB PHY suspend + `clk_usbphy` gated without VBUS | ≤ 0.1 mA if already low-power at reset; up to 24 mW at the 1.2 V rail (6.8-7.8 mA on a buck, 20 mA on an LDO) if it idles in HS quiescent | RAM 0 · code: the VBUS-edge wake path [U] · cycles: PHY wake per cable insert [U] + T.01.108-B · battery 0 | C4.02.04 usb phy suspend | PENDING T.01.108-B |
| O.010104-4 | SARADC power bit on only around conversions | 0.9-1.13 mW at 3.3 V ≈ 0.23-0.34 mA at the battery (×1.0-1.15) | RAM 0 · code ≈ 8-16 B · cycles: the settle wait per conversion [U] + T.11.006-W · battery 0 | C4.02.05 adc power | PENDING T.11.006-W |
| O.010104-5 | the CPU handler's dispatcher uses SLEEPONEXIT | saves the unstack/restack of an empty thread return per interrupt (≈ 6-12 cycles, DDI 0337G § 5.5-5.6) | RAM 0 · code 0 (one SCR bit) · cycles 0 · battery 0 | C3.06.02 dispatcher | WORKING |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010104-1 | the whole system (hang) | an SRAM bank's clock gated while something still uses it | watchdog reset [M REC:M3 run 2] | reboot | gate only banks proven free (builder mask + allocator occupancy); ungate before first use; DMA buffers registered with the allocator |
| C.010104-2 | watchdog protection | `pclk_wdt` or an ancestor clock gated | none after the fact; a progress check of the watchdog counter from a second context | reboot by the 8 s hardware key cut | R.010104-3; clock-manager refusal (A2.04.08 guard facts) |
| C.010104-3 | input events | edges on a gated GPIO bank lost | level mismatch at ungate | re-sample | § 3.3 |

## 8. Protection and security

- A program that can write the CRU can hang the system (gate a RAM or bus) or remove the watchdog (gate its clock): class B/C/S
  register hazards (A2.04.05 clock death ids). Defence: CRU kernel-only, a clock manager with an owner table and a refusal list;
  apps and core B cannot form CRU addresses (C4.06.02 security). Cost: one table lookup + compare per gate call (~10 cycles + the APB
  write). Weakest path: any native code can write the CRU (no MPU); the effect lasts until reset, the 8 s hardware cut ends it (not
  persistent) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**).

> ⚠ **Can make the player unusable until reset:** native code that gates a RAM or bus clock hangs the player, and gating the watchdog's clock removes the restart. Holding Power for about 8 s cuts the power and restarts the player.

- Gating a block also removes it as a gadget for an attacker (e.g. `hclk_bootrom` gated makes the ROM unreadable after boot): a
  minor benefit, not a protection (C11.01.03 loader and maskrom).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Value of peripheral and SRAM-bank gates | **T.01.107-B**: idle image; ungate all vs the builder's "unused off" mask; then gate all banks not holding data | peripherals 0.05-0.6 mA; banks 0-1.5 mA | banks < 0.05 mA: keep only the static mask, drop dynamic bank gating | O.010104-1/-2; F.010104-8/-9 |
| USB PHY state and draw with no cable | **T.01.108-B**: power-only cable through the meter; force suspend/power-down bits and `clk_usbphy` on/off regardless of VBUS | ≤ 0.1 mA difference if already low-power, up to 6-20 mA if HS quiescent | a step > 20 mA | O.010104-3; F.010104-15 |
| Is WFI wake latency equal to a running core's interrupt latency? | **T.01.109-W**: TIMER-stamped latency to a pended line from a WFI loop and from a running loop | equal within 1 cycle | WFI slower: a clock restart exists | § 3.4; F.010104-12 |
| Does WFI gate HCLK at all? | **T.01.101-B** | WFI current < spin current | equal | e_idle (A1.01.01) |
| SARADC settle time after its power bit | **T.11.006-W** | first sample within 1 LSB after ≤ a few µs | first sample wrong for > 100 µs | O.010104-4; E.010104-3 |
| ADC reference reset state | read-only GRF_VREF_CON row at image entry (home A2.13.02) | one of 0x18 / 0x19 | — | F.010104-14; first battery reading |

## 10. Cross-links

- **Up:** [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](01-switching-energy.md) — α, the clock-tree share and the idle-cycle energies;
  [A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](02-leakage-and-temperature.md) — leakage stays when only the clock stops;
  [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../04-buses-and-signals/01-ahb-lite.md) — no AHB timeout, so a silent slave stalls the master;
  [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../../chip/04-cru/04-gates-and-soft-resets.md) — the ten gate registers and their bits;
  [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../../chip/02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — the measured stall and
  which targets show it.
- **Down:** C4.02.07 Gate masks — the builder's
  boot mask and open/close gating; C4.02.12 RAM bank gating: when given-back memory lets a RAM macro be gated
  — when freed memory lets a macro be gated; C4.02.04 USB PHY suspend
  — PHY off without VBUS; C4.02.05 ADC power —
  SARADC power around conversions; C4.01.06 Quiesce path: what the kernel stops before a domain, a bank or the PLL changes under live masters
  — drains masters before a gate closes; C3.04.01 The idle sequence and its proof: CPSID; check; DSB; WFI; CPSIE; ISB
  — WFI without a lost wake-up; [A2.03.03 Sub-block (32 KiB) clock gating](../../chip/03-sram-and-boot-rom/03-sub-block-gating.md) — the 30
  gate bits and the SYSRAM0 map conflict; C2.01.07 Aligning rarely live regions to 32 KiB sub-blocks
  — placing data so whole 32 KiB banks can be gated.
- **Sideways:** [A1.01.05 Power gating and retention: domain switch-off, state loss, in-rush; SRAM retention gated vs powered off](05-power-gating-and-retention.md) — cutting the supply instead, and what it
  costs; [A2.04.05 Clock death and the other dangerous CRU fields](../../chip/04-cru/05-clock-death-ids.md) — clock ids whose gating hangs or blinds the system;
  [A1.03.03 Clock trees and dividers: muxes, integer and fractional dividers, glitch-free switching, slow mode](../03-clocks-and-oscillators/03-clock-trees-and-dividers.md) — the tree the gates sit in;
  [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) — home of the GRF_VREF_CON reset conflict.

## 11. Sources

- RKNanoD TRM V1.0 § 3.7, § 4.2, § 12.1 t12-1, ch. 9, ch. 17, ch. 19 § 19.4.1, GRF_VREF_CON, GRF_USBPHY_CON; RKNanoD datasheet V1.8
  t3-5, t3-6, t3-7 and feature list (preliminary).
- Arm DDI 0337G Cortex-M3 r2p0 TRM §§ 5.5, 5.6, 7.2.1; Arm SDEN for Cortex-M3 v4 (erratum 661722, t2); AMBA 3 AHB-Lite specification.
- [S] Rabaey, Chandrakasan, Nikolić, *Digital Integrated Circuits* 2nd ed. ch. 10; Weste & Harris, *CMOS VLSI Design* 4th ed. ch. 13.
- Device records REC:M3 (2026-11-25), REC:T31 and REC:T32 (2026-12-29); munix@8e4d7b4: soc/rknanod/system/system.c:101.
