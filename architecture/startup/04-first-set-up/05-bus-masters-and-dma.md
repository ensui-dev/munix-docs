# B3.02.05 First set-up of the bus masters: DMAC1 once, DMAC2, SFC and EBC held, USB core reset and PHY suspended

> B3.02.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: who stops and defines every bus master before RAM is used, and what master set-up recurs while running?
Answer: the masters that can write RAM are DMAC1 (8 channels, core A's), DMAC2 (PD_HIGH, core B's accelerators), the SFC and the EBC
(unused here, but each has its own AHB master) and core B; the USB OTG core is slave-only on the measured unit. At power-on the CRU resets them;
after a SYSRESETREQ any of them may still run through the loader (a DMAC1 channel and core B measured running, REC:T39), because the CRU is not reset. The start-up stops them **right after
silence and before any RAM is zeroed or loaded**, by one reset pulse or hold per master, core B first (a pulse needs no knowledge of the foreign
configuration; a core still running could re-arm a master stopped before it): DMAC1 pulsed and left initialised once, DMAC2/SFC/EBC held in reset with their clocks then gated, the USB core held in
reset with its PHY suspended, core B held. It records them stopped; the kernel checks by read-back and never re-initialises DMAC1. USB
start/stop (DOOR-6) and DMAC2 release (inside DOOR-4) are set-up at run time; arming and aborting DMA transfers stay the kernel's DMA
service. Today the first stage initialises DMAC1, the player initialises it again, and at munix@8e4d7b4 the planned reboot stopped neither
DMAC1 nor I2S (since e578cf4 it stops core B and both DMA controllers: **MUNIX, fixed in main (e578cf4; M-215)**).
Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B30205-1 | Masters able to write RAM: DMAC1, DMAC2, the SFC (AHB master for its DMA transfers, SFC_DMATR/DMAADDR), the EBC (AHB master for frame data), core B; the USB OTG core is slave-only on the measured unit (GHWCFG2[4:3] = 0) | [V TRM-RKNANOD-V1.0 ch24 EBC, ch25 SFC; M REC:GHWCFG2] | TRM-RKNANOD-V1.0 |
| F.B30205-2 | SYSRESETREQ does not reset the peripherals (one register in each of twelve blocks kept) and a DMAC1 channel keeps running across it (measured, REC:T39); the CRU is taken as not reset [D from REC:M13a] | [M REC:T39; D from REC:M13a] | A2.08.07; REC:T39 |
| F.B30205-3 | The SFC's reset is its only off switch and its interrupt mask resets to "unmasked"; reset first (clock running), then gate | [V TRM-RKNANOD-V1.0 ch25, ch3.7 bit tables; D order] | TRM-RKNANOD-V1.0 |
| F.B30205-4  | SFC off-switch: SOFTRST1 bit 9 held, then clk_sfc (CLKGATE0 bit 8) and hclk_sfc (CLKGATE6 bit 15) gated; NVIC line 0 disabled and un-pended. EBC off-switch: SOFTRST1 bit 13 held, then hclk_ebc (CLKGATE6 bit 13) and dclk_ebc_src (CLKGATE1 bit 7) gated; NVIC line 2 disabled | [V TRM-RKNANOD-V1.0 ch3.7 bit tables] | TRM-RKNANOD-V1.0 |
| F.B30205-5 | Today's DMAC1 init: SFC, EBC and DMAC2 resets asserted; hclk_dma on; a reset pulse of the DMA block; CFG = 0; all channels disabled; all interrupts masked and cleared; CFG = 1; it leaves the SFC and EBC clocks on | [V MUNIX@8e4d7b4 soc/rknanod/dmac/dmac.c:29-52] | MUNIX@8e4d7b4 |
| F.B30205-6 | Called from the first stage and again from the player's base task (and from a test image's screen start) | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:133, products/ap30-player/main.c:1148, boards/ap30/screen/screen.c:28] | MUNIX@8e4d7b4 |
| F.B30205-7 | Today's planned reboot turns interrupts off, restores the CRU to reset values (gates on, resets released except core B's), the response and remap bits, the USB PHY controls (to the TRM's values: `UOC_CON2` = 0 clears the ID pull-up, 1 after a power-on, which hides the loader's USB, REC:T40; **MUNIX, fixed in main (f475d31; M-205, M-209)**) (⚠ **Can make the player unusable until reset:** with this set, USB, loader USB mode included, stays dead until the 8 s Power hold cuts power), VTOR, writes the marker and requests the reset; it disables no DMAC1 channel, pulses no DMA reset and stops no I2S (since e578cf4 the planned restart stops core B and both DMA controllers: **MUNIX, fixed in main (e578cf4; M-215)**) | [V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/pmu.h:52-87] | MUNIX@8e4d7b4 |
| F.B30205-8 | The stock loader copies sections by CPU and writes no DMAC register on its normal path; its MaskROM branch zeroes three DMAC1 channel-0 words without disabling channels | [V AP30-LOADER-STUDY § MaskROM hand-over] | AP30-LOADER-STUDY |
| F.B30205-9 | Channel stop: suspend → FIFO empty (bounded) → disable → enable bit clears (bounded) | [V TRM-RKNANOD-V1.0 DMAC channel disable procedure; V MUNIX@8e4d7b4 soc/rknanod/dmac/dmac.c] | TRM-RKNANOD-V1.0 |
| F.B30205-10  | The USB PHY in high-speed transmit draws up to 20 mA from its 1.2 V supply (quiescent, Vin 0 or 1); suspended ≤ 50 µA (3.3 V) + 5 µA (1.2 V); 24 mW is only a high-speed-transmit bound | [V prelim DS-RKNANOD-V1.8 table 3-7 with its condition] | DS-RKNANOD-V1.8 |
| F.B30205-11  | Unused blocks (SPI0/1, UART0/2-5, spare PWM channels, I2S0, I2C2, IMDCT36, SYNTH, the ACODEC's analog parts) each have a reset state, clocks that cost power and pin functions that land on used pads | [V TRM-RKNANOD-V1.0; V prelim DS-RKNANOD-V1.8 pin table] | TRM-RKNANOD-V1.0 |

## 3. Derivation
**Claim 1: masters must be stopped before RAM is loaded, and the start-up is the first place we control, too late for the loader's copy.**
The loader copies the first stage into SYSRAM while a master of the previous run may still write (F.B30205-2, -8); the start-up can stop
it only after its own code is in RAM, possibly already damaged (C.B30205-1). So the stop happens in the resetting code for every planned
or fault reset (B3.02.11) and again at start-up entry for the unprepared ones; the first stage's and the kernel's blob CRCs detect a copy
damaged in between [D].

**Claim 2: one reset pulse or hold per master is complete.** DMAC1: reset pulse (clears channels, descriptors, enables); DMAC2: reset held
(a PD_HIGH block, B3.02.02); SFC, EBC: resets held, then gates off (F.B30205-3/4); USB core: soft reset held, PHY suspended through the GRF;
core B: `cal_core` held (B3.02.09). None needs to read the foreign configuration, which is the point after a SYSRESETREQ [D].

**Claim 3: a planned reboot must stop DMAC1 itself.** The CRU and the peripherals survive SYSRESETREQ (F.B30205-2), so a channel left
enabled keeps running into the next start: the display DMA and an I2S auto-reload ring only read RAM, but the card DMA writes RAM, and the
I2S keeps clocking whatever lands in the ring's RAM into the DAC [D]. Finding at munix@8e4d7b4: the planned reboot released every reset and turned
every gate on (F.B30205-7), so DMAC1 stayed clocked with its channels enabled; the reboot to loader mode from the USB-disk service stopped USB
and the backlight but no DMA either (**MUNIX, fixed in main (e578cf4; M-215)**). Confirmation: T.S1-02 and the DMA-across-reset test of A2.08.07 [V code; D effect].

**Claim 4: DMAC1 is set up once; arming is the kernel's.** After the start-up's init, DMAC1's block registers do not change; channels are
armed and aborted per transfer, thousands of times per second (display rows, card blocks, I2S blocks), with a ≈ 20-cycle window check
each: a door call there would double the cost (B5.01.17). So the start-up initialises DMAC1 once, records it, and the kernel's DMA service
owns the channels; the kernel's second init goes away [D].

**Claim 5: every unused block is held from the start, masters first.** Holding unused blocks in reset with their clocks gated stops
stray masters, interrupt storms from an idle controller, and a stray store acting (a store to a gated block is lost silently, REC:T22); it costs one masked store per
register. The gate/reset mask is generated by the builder from the linked drivers; the never-gate list (watchdog pclk, GRF, PMU, the
ROM's clock while any path may read it) is excluded. The list and each block's keep-off steps are in § 3.2; the start-up applies them in its
bus-master step; the reasons each block is unused are the kernel's contract C1.01.21 [D].

### 3.1 The step (after silence, before any RAM work)
| # | Action | Reason |
|---|---|---|
| 1 | `cal_core` held, accelerator reset (with B3.02.02/09) | core B first, so no running core re-arms a master stopped below (the model-checked order, B3.01.02 Claim 2) |
| 2 | I2S1 transfer off; every DMAC1 channel suspended, FIFO empty (bounded), disabled | a ring or card channel left by the previous run |
| 3 | DMAC1 reset pulse; CFG, masks, clears as today's init; DMAC2 reset held | one known state; core B's master |
| 4 | SFC and EBC resets held, then their clocks gated; NVIC lines 0 and 2 disabled and un-pended | hidden masters (F.B30205-3/4) |
| 5 | USB core soft reset held; PHY suspended; its clock gated without VBUS | slave-only, but its PHY costs power (F.B30205-10) |
| 6 | Other unused blocks: reset held, then clocks gated, pins never muxed (the builder's mask) | § 3.2 |
| 7 | Record `masters` b0-b5 | the kernel's read-back (B4.00.02 step 8) |

### 3.2 Unused blocks and their keep-off steps (ids and bit tables in A2.04.04 and each block's A2 page)
| Block | Why it is dangerous if left alone | Keep-off | NVIC line(s) | Pins |
|---|---|---|---|---|
| SFC | a hidden master armed by the ROM and the loader; interrupt mask unmasked at reset | reset (SOFTRST1 b9), then gate clk_sfc (CLKGATE0 b8) + hclk_sfc (CLKGATE6 b15), **first** | 0 | leave the EMMC mux as the loader left it |
| EBC | a hidden master; its pins land on used lines | reset (SOFTRST1 b13), then gate hclk_ebc (CLKGATE6 b13) + dclk_ebc_src (CLKGATE1 b7), before DMAC1 starts | 2 | never mux EBC functions |
| DMAC2 (+ HIFIACC) when not in use | a master on the PD_HIGH bus | reset held (with PD_HIGH off or on) | 40 (34) | — |
| SPI0/1 | every pin function lands on used pins; an idle controller may assert its line | SOFTRST0 both held, serial clocks (CLKGATE1) and pclk (CLKGATE8) gated | 27, 28 | never muxed |
| UART0, UART2-5 | power; UART0's bypass lands on the USB lines; consoles | reset, gate pclk and clk | 21-24, 26 | never muxed |
| PWM0 ch1-3, PWM1 | pins fight external drivers | channels disabled; PWM1 reset + gated | 16 (17 off) | never muxed |
| I2S0 | power; pin conflicts | reset + gate clk_i2s0*, pclk_i2s0 | 33 | never muxed |
| I2C2 | its route C would mux POWERHOLD away | reset + gate pclk_i2c2 | 29 | never muxed |
| IMDCT36, SYNTH | a missing acknowledge livelocks core B; power | reset + gate hclk_imdct / hclk_synth | 7, 1 | — |
| ACODEC analog (REF, ADC, DAC, HP) | draws current; an output driver into unknown balls | powered down once at start, read back, then never written; only its PLL is used (DOOR-3) | — | — |
| USB PHY (no VBUS) | PHY current in high-speed idle | suspended + clk_usbphy gated without VBUS; woken on the VBUS edge (DOOR-6) | 5 | — |
Order per block: reset with its clock running (a synchronous reset needs its clock) → gate → line disabled and un-pended; re-enable is the
reverse (ungate → pulse reset → configure → release). Never-gate list: pclk_wdt, pclk_grf, pclk_pmu, hclk_pmu, hclk_bootrom (while any path
may read the ROM). Each hold is confirmed by reading its reset bit back as 1 (a gated block reads 0 and drops stores, REC:T22).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B30205-1 | The start-up stops all masters by reset pulses or holds right after silence, before any RAM is zeroed or loaded | Claims 1-2 | ≈ 150 B (today's init) + ≈ 20 B for gates · ≈ 40 stores | silent overwrite of fresh RAM | WORKING |
| R.B30205-2 | Every reset MUNIX causes first stops I2S and every DMAC1 channel, holds DMAC2, SFC, EBC, and parks core B (DOOR-15; the panic path inline) | Claims 1, 3 | ≈ 60 B in DOOR-15 · ≈ 2 µs | RAM corruption and noise during the loader | WORKING |
| R.B30205-3 | The kernel does not re-initialise DMAC1; it takes "masters stopped" from the record and checks ChEnReg = 0 and the resets by read-back | Claim 4 | −150 B kernel code | duplicate code, two owners | WORKING |
| R.B30205-4 | DMA arming stays a kernel operation, never a door call | Claim 4 | 0 | per-block call overhead on the hot path | WORKING |
| R.B30205-5 | Unused blocks: reset (clock running) → gate → line disabled and un-pended, from the builder's mask; masters first; never-gate list excluded | Claim 5 | one store per register · 0.2-2 mW saved (order of magnitude, unmeasured) | stray masters, storms, pin fights, power | WORKING |
| R.B30205-6 | USB core held and PHY suspended without VBUS until DOOR-6 starts a session | F.B30205-10 | 2 stores · PHY ≤ 55 µA suspended | up to a few mA of PHY current with no cable (bound, condition per F.B30205-10) | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B30205-1 | Planned reboot with the I2S ring running | stopped before the reset | T.S1-02 |
| E.B30205-2 | Card DMA in flight at a fault | the panic path stops the channel; the card is left to the busy rules (B3.02.06) | T.S1-02 |
| E.B30205-3 | Entry with the SFC armed and its line high | line disabled and un-pended, then reset held | T.B3.007-E |
| E.B30205-4 | A block held in reset still accepts register writes | treat as possible: the address rule still keeps non-kernel code off it; with its pclk gated a store is lost silently (REC:T22), so a hold is confirmed by reading the reset bit back as 1 | T.B3.008-D |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B30205-1 | Drop the player's second DMAC1 init | ≈ 150 B leave the kernel once the start-up holds the only copy | the record check | C1.01.06 | WORKING |
| O.B30205-2  | Gate SFC and EBC clocks as well as holding their resets | SFC/EBC clock power (unmeasured) | 2 stores | — | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B30205-1 | the first stage or the kernel image in RAM | DMA left running through the loader | the first stage's self-check; per-blob CRC of the kernel | reboot / other slot | R.B30205-2 |
| C.B30205-2 | any RAM | SFC or EBC released by a stray CRU store, then programmed | the idle audit of the CRU reset/gate registers | reboot | R.B30205-5; one owner for those bits (B5.00.03) |

## 8. Protection and security
Masters bypass any software confinement: only the kernel may arm them, with a window check per block (C1.01.06). Holding the unused ones
in reset with their clocks gated is fault containment plus audit, not a boundary: native code could still release them with one or two
stores.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Answered 2027-01-02 (REC:T39): does a DMAC1 channel run across SYSRESETREQ? Yes | T.S1-02 (DMA pattern part) | still enabled, pattern changing (the result) | off | urgency of R.B30205-2 |
| SFC armed at entry (emulator) | T.B3.007-E | line disabled, reset held, no pending storm | storm | step 4 |
| Does a block held in reset (clock running) ignore writes? | T.B3.008-D | ignored | acts | whether the hold also protects |

## 10. Cross-links
- [A2.08.07 DMA after a CPU reset: stop the masters first](../../chip/08-dmac/07-dma-after-cpu-reset.md) — what survives SYSRESETREQ in the DMA controller.
- [A2.19.01 SFC: the serial flash controller as a hidden bus master](../../chip/19-sfc/01-hidden-master.md) — why the SFC is held first.
- [A2.22.01 EBC: the e-paper controller as a hidden bus master](../../chip/22-ebc/01-hidden-master.md) — the EBC's master and off-switch.
- C1.01.21 Unused blocks: the keep-off policy and the reasons — the kernel's contract: why each block has no driver.
- [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../../chip/04-cru/04-gates-and-soft-resets.md) — the gate and reset ids used in § 3.2.
- [A2.20.02 USB PHY, clocks, resets and suspend](../../chip/20-usb-otg/02-phy-and-suspend.md) — the PHY's suspend and current.
- [B5.01.06 USB controller and PHY start and stop (door operation 6)](../07-door-operations/06-usb-core-and-phy.md) — starts and stops a USB session.
- [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../07-door-operations/15-reset-prepare.md) — stops the masters before a planned reset.
- C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked — the kernel's channel arming and its window check.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch3.7 bit tables, ch24 EBC, ch25 SFC, DMAC chapter); DS-RKNANOD-V1.8 table 3-7 [V prelim]; AP30-LOADER-STUDY;
AP30-RECOVERY-RECORDS (REC:M13a, REC:GHWCFG2, REC:T40, REC:T39); MUNIX@8e4d7b4.
