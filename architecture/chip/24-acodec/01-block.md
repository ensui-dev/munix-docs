# A2.24.01 ACODEC block: the internal codec, of which only the PLL is used

> A2.24.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What the RKNanoD's internal audio codec is, how it is clocked and reset, what it raises and which of its registers are dangerous. One
Rockchip codec at 0x4009_0000 on the PD_LOGIC APB: a 24-bit sigma-delta DAC with headphone and line drivers, a 24-bit sigma-delta ADC
with mic and line inputs, an internal I2S port that reaches only the SoC's I2S0, and **one integer PLL**. On the AP30 **only the PLL is
used**, as the master-clock source of I2S1 for every rate (A2.24.02); the DAC is the external CS43198 (A3.01), and nothing on the board is
known to be wired to the codec's analog balls. The block has **no interrupt line, no DMA request and no PLL lock bit**. Its registers have
no write mask, so whoever owns I2S1 must own the PLL registers, and the rest stays at its reset power-down state (A2.24.03). Dangerous: an
internal soft reset that resets the PLL, a CRU reset bit whose name says "PMU", undocumented factory test modes, and analog outputs driving
balls of unknown board wiring. With its register clock gated, a write is lost and a read returns the old value without a stall (measured
on another APB block). Status: register facts SETTLED; the dangerous bits' effects [U].

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.022401-1 | Base 0x40090000, 64 KiB window; registers at 0x040-0x300 ("Operational Base Address of ACcodec is 0x40090000") | [V] | RK-TRM-1.0 9.4.2 p. 152 |
| F.022401-2 | TRM chapter 9, pp. 145-184; fig. 9-1 (pp. 145-146), fig. 9-2 (p. 148) | [V] | RK-TRM-1.0 ch9 |
| F.022401-3 | The IP is a Rockchip analog codec ("rockcodec" in the vendor's naming) with its own I2S slave/master port and one PLL | [V] + [S vendor naming] | RK-TRM-1.0 9.1 |
| F.022401-4 | Bus: PD_LOGIC APB (fig. 1-1). Power: PD_LOGIC for the digital part; analog supply AVDD/AVSS (balls J9/J8) and AVDD_IO; ACODEC AVDD is 3.3 V. Not in PD_HIGH (unaffected by core B's domain) | [V] + [V prelim] | RK-TRM-1.0 fig. 1-1, table 5-1; RK-DS-1.8 pin table, tables 3-1/3-2 |
| F.022401-5 | AP30 use **partly**: only the PLL, as I2S1's master-clock source for all rates (the only ACODEC registers stock touches are PLLCFG0-5; rates measured exact). The DAC, headphone and line drivers are unused (the CS43198 is the DAC). The ADC/mic inputs are unused by stock; test images ran the ADC path: it works, but nothing on the board is wired to its inputs (the microphone belongs to the Realtek chip) | [V stock V1.7.8] + [M REC:M7b, REC:M7d] | STOCK-V1.7.8; REC:M7b; REC:M7d |
| F.022401-6 | One instance | [V] | RK-TRM-1.0 ch9 |
| F.022401-7 | Digital side: a 24-bit sigma-delta DAC with digital volume (0.375 dB steps to −95 dB), fade with zero-cross detection, limiter, mixer, automatic power-on/off on signal detect (LPST/LPT, DACPOPD); a 24-bit sigma-delta ADC with digital volume, ALC, noise gate, high-pass filter (3.79/60/243/493 Hz); rates 8-192 kHz in three families (8 k, 11.025 k, 12 k × 2^n) set per path by ADCSR/DACSR, the family fixed by the PLL; an internal I2S port (RX feeds the DAC, TX carries ADC data), master or slave, connected to the SoC's **I2S0** when `GRF_IOMUX_CON[12]` = 1 | [V] | RK-TRM-1.0 9.1-9.3, fig. 9-1, 13.5 |
| F.022401-8 | Analog side: a reference block (bandgap VBG ~1.2 V trimmable, VAG mid-rail reference 1.47-1.92 V, bias currents: RTCFG0-2); a headphone driver with a virtual-ground output (HPL_OUT L5, HPR_OUT K6, HP_VGND L6, HP_SENSE K7) rated 1 Vpeak into 16 or 32 Ω; line outputs LINEOUT_L L10, LINEOUT_R L9 with 0/3/6/9 dB boost; two mic inputs (MIC1P/N K8/L7, MIC2P/N K9/L8) with 0/10/20/30 dB boost and bias outputs MICBIAS_L/R (J7/J6, 1.5-3.3 V); line inputs IN1L/R, IN2L/R (K11, J11, J10, K10); a VREF ball. Power control of these parts: A2.24.03 | [V] + [V prelim] | RK-TRM-1.0 fig. 9-1; RK-DS-1.8 table 3-8, pin table |
| F.022401-9 | Register clock `pclk_acodec`: pclk_logic_pre → CLKGATE9[6] (gate id 0x96). Codec/PLL reference `clk_acodec`: xin24m → CLKGATE0[14] (id 0x0e) | [V] | RK-TRM-1.0 p. 47, fig. 3-4 G9_6; p. 37, fig. 3-3 |
| F.022401-10 | PLL output to the SoC: `CRU_MODE_CON[5]` (0 = 24 MHz oscillator, 1 = ACODEC PLL) → `clk_acodec_pll` → CLKSEL3[15] / CLKSEL4[15] (I2S1 / I2S0 source); it can also be routed to the test clock output (CLKSEL11 core_clk_pll_sel 0 = clk_acodec) | [V] | RK-TRM-1.0 pp. 28-31, p. 35, fig. 3-2 |
| F.022401-11 | Resets: `CRU_SOFTRST3_CON[0]` acodec_srst_sel (id 0x30). Bit 5 of the same register is named `pmu_srst_sel` but described "acodec software reset" (a **TRM conflict**). Internal `ACODEC_SRST[0]` (0x054): "write 1 to reset all internal register", self-clearing. `PLLCFG5[2]` resets the PLL "but do not clear the registers" | [V] both | RK-TRM-1.0 p. 52, p. 154, p. 179 |
| F.022401-12 | Access cost ≈ 2 pclk per APB access from core A (80 ns at pclk 25, ≈ 56 ns at pclk 36); the PLL routine is ~20 accesses ≈ 1.1-1.6 µs plus the lock wait | [M REC:T10 for APB] + [D] | REC:T10 |
| F.022401-13 | **No interrupt line** (table 2-1 lists none for the ACODEC). Status is polled: LPST (signal detect), ADCNGST / ADCNGLMTST (noise gate), DACST (DAC mute/power), ADCVSTL/R, DACVSTL/R (volume ramps) | [V] | RK-TRM-1.0 table 2-1; ch9 |
| F.022401-14 | **No DMA request** of its own: ADC samples leave through the ACODEC's I2S TX into I2S0 RX (DMAC1 request 1); DAC samples would come from I2S0 TX (request 0) | [V] | RK-TRM-1.0 13.5, table 2-2 |
| F.022401-15 | Register map, all 32-bit, bits above 7 reserved unless noted; "debug only" = "maintain default value". Use: **P** = the audio-clock owner writes it; **0** = never written in the product; **T** = test images only. Volume/digital: 0x040 VCTL (reset 0x03; 7 ADCBYPS, 6 DACBYPS, 5 ADCFADE, 4 DACFADE, 1 ADCCZDT, 0 DACCZDT) 0/T; 0x044 VCTIME (fade time limit in LRCK periods) 0; 0x048 LPST (0 LPDET RO) 0; 0x04C LPT (4:0, −6 dB × LPT) 0; 0x054 SRST 0; 0x058 DIGEN (5 ADC_EN, 4 I2STX_EN, 1 DAC_EN, 0 I2SRX_EN) 0/T; 0x060 CLKE (5 ADC_CKE, 4 I2STX_CKE, 1 DAC_CKE, 0 I2SRX_CKE) 0/T | [V] | RK-TRM-1.0 9.4 |
| F.022401-16 | Register map, ADC: 0x0C8/0x0CC ADCVCTLL/R (0.375 dB/step, 0xFF = −95 dB) 0/T; 0x0D0 ADCSR (2:0 rate = family base × 2^n) 0/T; 0x0D4 ALC0 (7 ALCL, 6 ALCR) 0/T; 0x0D8 ALC1 (attack/release) 0; 0x0DC ALC2 (ALCMAX/MIN 0 to −30 dB) 0; 0x0E0 ADCNG (channel mode, enable, boost, threshold, delay) 0/T; 0x0E4 ADCNGST (NGVALID RO) 0; 0x0E8 ADCHPF (left/right enable, corner) 0/T; 0x0EC/0x0F0 ADCVSTL/R (reset 0xFF, RO) 0. (ADCCFG0/1 and the other power registers: A2.24.03) | [V] | RK-TRM-1.0 9.4 |
| F.022401-17 | Register map, DAC digital: 0x144 DACST (reset 0x10; 4 DAC_MTST RO, 0 DAC_PWRST RO; both values printed "1'b0") 0; 0x148/0x14C DACVCTLL/R (0.375 dB/step) 0; 0x150 DACSR 0; 0x154-0x15C LMT0-2 (limiter) 0; 0x160 DACMUTE (0 DACMTE) 0; 0x164 MIXCTRL (0 MIXE) 0/T; 0x168/0x16C DACVSTL/R (RO) 0; line-in limiter 0x198-0x1A8 (LILMT0-2, ADCNGLMTCFG, ADCNGLMTST) 0 | [V] | RK-TRM-1.0 9.4 |
| F.022401-18 | Register map, PLL: 0x200 PLLCFG0 (reset 0x14), 0x204 PLLCFG1 (0), 0x208 PLLCFG2 (0x30), 0x20C PLLCFG3 (0x19), 0x210 PLLCFG4 (0x65), 0x214 PLLCFG5 (0): all **P**; fields and use in A2.24.02 | [V] | RK-TRM-1.0 pp. 178-179 |
| F.022401-19 | Register map, internal I2S port: 0x240 I2SCKM (7:4 SCK_DIV = pll_clk_div / SCLK − 1, master only; 2 SCK_EN; 1 SCK_P; 0 I2S_MST) 0/T; 0x244 I2SRXCR0 (2:1 SCKD_RX 64/128/256 SCLK per LRCK; 0 RXRL_P) 0; 0x248 I2SRXCR1 (6 TFS_RX, 5:4 PBM_RX, 3:2 IBM_RX, 1 EXRL_RX swap L/R, 0 LSB_RX) 0; 0x24C I2SRXCR2 (4:0 VDW_RX, reset 0x17 = 24 bit, 0x0F = 16) 0; 0x250 I2SRXCMD (1 RXS, 0 RXC) 0; 0x260 I2STXCR0 (SCKD_TX, TXRL_P) 0/T; 0x264 I2STXCR1 0/T; 0x268 I2STXCR2 (VDW_TX, 0x17) 0/T; 0x26C I2STXCR3 (5:0 RCNT_TX) 0/T; 0x270 I2STXCMD (1 TXS, 0 TXC) 0/T | [V] | RK-TRM-1.0 pp. 180-184 |
| F.022401-20 | 0x300 TMCFG0 (reset 0): 1 ATE_TEST_MODE, 0 BURN_IN_MODE — never written. Offsets 0x000-0x03C and gaps: not listed, never accessed | [V] | RK-TRM-1.0 9.4 |
| F.022401-21 | Stock touches **only PLLCFG0-5**, all from one PLL routine that addresses the block through one base pointer; no DAC, headphone, ADC, mic, reference, I2S-port or test register is written anywhere | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022401-22 | Stock ungates clk_acodec (0x0e) and pclk_acodec (0x96) at every track start; nothing ever gates them off | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.022401-23 | Today's audio-clock routine ungates both clocks, programs the PLL (output divider off, PLL reset, clock-in select, CFG1-4, power up, reset released, output divider on), selects `clk_acodec_pll` in MODE_CON and I2S1's CLKSEL3; a separate input-side driver (used by test images) switches the reference, ADC and mic parts on and off again | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/clk/clk.c, soc/rknanod/acodec/acodec.c |
| F.022401-24 | TRM errata: the 9.1 overview says "24 bits resolution for DAC and DAC" and carries a paragraph about "APB slave ... prevent system lockup ... WDT" copied from the watchdog chapter; I2SCKM's field is named `MCK_DIV` but the formula calls it `SCK_DIV`, and 9.3.1 says `sck_div = F(clk)/5/F(sclk) − 1`, consistent only if `pll_clk_div` = F_pll / 5 (PLL_CLK_DIV reset 5); the LSB_RX/LSB_TX register pages say "0 LSB, 1 MSB" while the flow text says "LSB_TX = 0 → msb", and the vendor's naming is reversed too; I2STXCMD "TXS ... 1'b1: Rx start" and I2STXCR0 SCKD_TX printed as a 1-bit field with 2-bit values; the summary names DACACFG0-2, the detail pages DACCFG0; DACVCTLL/R and DACST described with "ADC" / "1'b0" twice; ADCCFG0 bit 7 "ADC left channel power down / 1'b0: ADC right channel power on"; DACCFG2 bit 2 "1'b1: power down / 1'b0: power down" | [V] | RK-TRM-1.0 pp. 145, 148-149, 151, 158, 164-167, 180-184 |
| F.022401-25 | On the device a store to an APB block with its pclk gated is lost silently and a read returns the old value, with no stall (measured on I2C0); the ACODEC sits on the same APB, so a stray access to it while `pclk_acodec` is gated is expected to behave the same; the PLL keeps running either way | [M REC:T22 2027-01-01] + [D same bridge] | REC:T22; A2.02.07 |
| F.022401-26 | The ACODEC has no bus-master capability | [V] | RK-TRM-1.0 ch9 |

## 3. Derivation
**D1. Why only the PLL.** The AP30's DAC is the external CS43198, fed by I2S1 (A2.23.01); the ACODEC's own I2S port connects only to I2S0
[F.022401-7], which the product does not use. So the codec's digital and analog audio paths have no consumer; the PLL is the one part with
one: it is the only audio-rate clock source that does not follow the core clock (A2.23.02 D7) [D].

**D2. One owner.** The PLL frequency is shared by every audio consumer (I2S1 playback, I2S0 capture, the codec's own paths) and can take
one family at a time; reprogramming it changes every consumer's clock at once [V RK-TRM-1.0 9.3.1]. Its registers have no write mask
(read-modify-write in stock and today) [V RK-TRM-1.0 9.4]. Hence the PLL's owner must be the owner of every consumer's start/stop: whoever owns I2S1.
Everything else has no consumer and is left at reset or set once to power-down; analog blocks whose board wiring is unknown must not be
powered by anybody [D].

**D3. Polling instead of interrupts.** With no line [F.022401-13] and no lock bit (A2.24.02), every status is polled and the PLL's lock can
only be waited for open-loop or inferred from a measured frame rate. This is acceptable because the only consumer (I2S1) starts while
silenced (A2.23.04), so a late lock costs risk, not audio [D].

**D4. The SOFTRST3[5] trap.** If the name `pmu_srst_sel` is right [F.022401-11], the bit resets the **PMU** (power-domain control, the
PD_HIGH switch, SYS_REG): catastrophic, possibly a hang [U]. If the description is right, it resets the ACODEC. The bit is useless either
way (bit 0 already resets the ACODEC), so the safe position under both readings is "never write bit 5" [D].

**D5. Read-back set.** The registers whose change matters without a consumer are the power and test registers (RTCFG2, DACACFG2,
HPLOCFG3, HPLOCFG5, TMCFG0) and the PLL's PLLCFG0/5; 7 APB loads ≈ 14 pclk ≈ 0.4-0.6 µs cover them [D from F.022401-12]. When to read
them is the audio owner's choice (silence and level changes, like the DAC reads of C-16).

**D6. A gated codec looks configured.** With `pclk_acodec` gated, writes vanish and reads return the old values [F.022401-25], so a
set-up followed by a read-back of the *same* value proves nothing; a set-up is proven by reading back a value that differs from the reset
and previous values (e.g. PLLCFG1-4 after a family change) [D].

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.022401-1 | The PLL's frequency is shared by every audio consumer and its registers have no write mask: PLLCFG0-5, MODE_CON[5], CLKGATE0[14] and CLKGATE9[6] need the one owner that also starts and stops I2S1; every other ACODEC register has no consumer and stays at reset or at a one-time power-down | D2 | 0 at run time | the PLL retuned under a running consumer; analog parts powered | SETTLED (forced by F.022401-7, F.022401-18) | B5.01.03 door op 3 (audio PLL programming); C7.01 audio clocks (rate choice); C1.01.20 audio pll contract |
| R.022401-2 | `ACODEC_SRST`, `TMCFG0`, `CRU_SOFTRST3[5]`, HPLOCFG2 and every "debug only" field have no product use and can reset the PLL, enter test modes or possibly reset the PMU | D4, § 7 | 0 (a never-written list checked at build time) | the PLL to defaults, test modes, a possible PMU reset | SETTLED (forced by F.022401-11/-20) | B5.00.03 register-ownership table (never-written set); A2.00.10 |
| R.022401-3 | With `pclk_acodec` gated, ACODEC writes are lost and reads return old values without a fault; the register clock must be on before any access, and a set-up proven by a changed read-back | F.022401-25, D6 | 1 APB load per set-up | a silently unprogrammed PLL (wrong pitch or no clock) | SETTLED (forced by REC:T22) | B5.01.03 door op 3 |
| R.022401-4 | The window 0x40090000-0x4009FFFF and its bit-band alias 0x43200000-0x433FFFFF (0x42000000 + 0x90000·32) can be reached by any code | F.022401-26, § 8 | 0 at run time (checker range) | audio-clock denial of service; analog outputs into unknown nets (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | SETTLED (forced by the absent MPU) | C5.03.01 the checker |
| R.022401-5 | A stray power-up or test mode raises no signal (no interrupt, F.022401-13); only a read-back of RTCFG2, DACACFG2, HPLOCFG3, HPLOCFG5, TMCFG0, PLLCFG0, PLLCFG5 detects it | D5 | 28 B shadow · ~40 B · 7 APB loads ≈ 0.5 µs per check | a stray power-up or test mode unnoticed | WORKING | C10.05.03 configuration scrubbing (at audio silence and level changes) |
| R.022401-6 | The ACODEC's I2S port as master with SCK_EN drives I2S0's clocks internally when `GRF_IOMUX_CON[12]` = 1; I2S0 must then be slave | F.022401-7, C.022401-4 | 0 | an internal clock fight on I2S0 (harmless to I2S1) | SETTLED (forced by RK-TRM-1.0 13.5) | C7 audio (test images that own I2S0) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.022401-1 | ACODEC register access while pclk_acodec is gated | the write is lost, the read returns the old value (F.022401-25); the owner checks its gate state first (R.022401-3) | T.A2.537-W |
| E.022401-2 | Watchdog or CRU global reset | the watchdog reset joins after the chip-reset counter and resets the IP logic, so the ACODEC returns to defaults [D RK-TRM-1.0 fig. 3-5]; the CRU's own settings after it [U]; every cache of the PLL state is invalid (A2.24.02 E.022402-1) | T.A2.538-W |
| E.022401-3 | SYSRESETREQ (core-only) | the ACODEC is untouched [D from REC:M13a: CRU/GRF not reset]: the PLL keeps the last family; reprogram unconditionally at first use | — |
| E.022401-4 | `ACODEC_SRST` or SOFTRST3[0] written by anyone | defaults, as after a watchdog reset | — |
| E.022401-5 | a test image used the ACODEC's input side before the player starts | the player's set-up writes the power-down state (A2.24.03 R.022403-2) | — |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.022401-1 | Gate `pclk_acodec` between PLL reprogrammings (the register clock only; the PLL keeps running) | an APB register file's clock, of order 10-100 µW [D/U] | 0 · ~12 B · one masked CRU write per transition · −10-100 µW [U] | medium | the read-back (R.022401-5) then runs only while ungated | deferred: C4.02.07 gate masks |

The PLL's own power-down and `clk_acodec` gating are in A2.24.02 § 6; analog-part power-down in A2.24.03 § 6.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.022401-1 | the PLL's configuration (silently stale) | `CRU_CLKGATE9[6]` pclk_acodec = 1, then a reprogramming: the writes are lost, the reads return the old values; the PLL keeps running at the old family (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | a read-back that does not change; a wrong measured frame rate | ungate, reprogram | R.022401-3; single-owner CRU (A2.04.08) |
| C.022401-2 | the PMU (if the name is right) | `CRU_SOFTRST3[5]` ("pmu_srst_sel", described as the ACODEC reset): power-domain control, the PD_HIGH switch, SYS_REG reset — catastrophic, possibly a hang [U] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | — | unknown | never write bit 5 (R.022401-2); forbidden in the CRU owner's table |
| C.022401-3 | analog power and outputs | `TMCFG0` ATE_TEST_MODE / BURN_IN_MODE: undocumented factory modes; a burn-in mode typically enables all analog blocks at once → maximal analog current, outputs driven [U, general practice] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | read-back 0 (R.022401-5) | probably writing 0 or SRST [U] | never written (R.022401-2) |
| C.022401-4 | I2S0's clocks | `I2SCKM.I2S_MST` + `SCK_EN` with `GRF_IOMUX_CON[12]` = 1: the ACODEC drives I2S0's SCLK/LRCK internally; I2S0 must then be slave; harmless to I2S1 [V RK-TRM-1.0 13.5] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | — | rewrite | I2S0 owner only (R.022401-6) |
| C.022401-5 | nothing persistent | registers reset on power loss; nothing stored | — | — | — |

PLL-register corruption (and SRST's effect on the PLL) is in A2.24.02 § 7; analog power-state corruption in A2.24.03 § 7.

## 8. Protection and security
**Reach:** any code that can form 0x4009xxxx (no MPU [M REC:T0, REC:M3], no peripheral privilege [V absence: RKNanoD TRM V1.0 (no privilege or access check in any block chapter)]; no block refused an unprivileged read on the device [M REC:T34]). **Worst effects:** audio-clock denial of
service or a pitch change (PLL rows, recoverable, A2.24.02); analog outputs or bias powered into unknown board nets (possible current or
heat; the board side must be learned before this is rated: A2.24.03); undocumented test modes (C.022401-3); a possible PMU reset through
the CRU (C.022401-2) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). **Not a data path:** the ACODEC has no bus-master capability [F.022401-26] and its ADC hears nothing on this board
(its inputs are not connected to the microphone [M REC:M7d]). **Containment and cost:** kernel-only access to the window (R.022401-4,
attacker classes C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix); a read-back of the safety-relevant registers (≈ 0.5 µs, detection); SRST / TMCFG0 / SOFTRST3[5] on a
build-checked never-written list. Weakest path: kernel bugs and core-B code. Persistence: none (the block resets with the IP logic).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.022401-1 | T.A2.537-W (device, watchdog armed, step mark in PMU-SRAM): CLKGATE9[6] = 1, write PLLCFG3 = 0x32, read PLLCFG3, ungate, read again | the old value both times, no stall (as on I2C0) | a stall, or 0x32 read back: the ACODEC behaves unlike I2C0 | C.022401-1, R.022401-3 (A2.02.07) |
| Q.022401-2 | T.A2.538-W (device; reset-survival family): write PLLCFG3 = 0x32, fire the watchdog, read PLLCFG3 at entry | 0x19 (reset) | 0x32 kept | E.022401-2 |

## 10. Cross-links
- Up: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../00-overview/01-soc-overview.md) — where the ACODEC sits; [A2.04.03 Clock tree, selects and dividers: which clock follows which source](../04-cru/03-clock-tree-and-selects.md) — MODE_CON[5], CLKSEL3/4; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE0/9, SOFTRST3; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — a gated write is lost; [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) — the never-written set.
- Down: [A2.24.02 The ACODEC audio PLL: I2S1's master clock](02-audio-pll.md) — the one used part; [A2.24.03 ACODEC analog parts: reset states, power-down, what powering them would do](03-analog-parts-off.md) — what stays off; C1.01.20 Audio PLL and the rest of the codec block — the contract; [B5.01.03 Audio clock: the ACODEC PLL per rate family (door operation 3)](../../startup/07-door-operations/03-audio-clock.md) — PLL programming behind the door; C7.01.01 I2S frame math — rate choice.
- Sideways: [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md) — I2S1, the PLL's consumer; [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md) — the real DAC; C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix — reach classes.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch9 (pp. 145-184), ch3 (pp. 28-31, 35, 37, 47, 52, fig. 3-2..3-5), 13.5, fig. 1-1, tables 2-1, 2-2, 5-1.
- RK-DS-1.8 pin table, tables 3-1, 3-2, 3-8 ([V prelim] for the electrical tables).
- MUNIX@8e4d7b4: soc/rknanod/clk/clk.c, soc/rknanod/acodec/acodec.c.
- STOCK-V1.7.8 (the PLL routine; clock ungating at track start).
- REC:T10, REC:T22 (2027-01-01), REC:T0, REC:M3 (no MPU on either core), RK-TRM-1.0 (no privilege or access check in any block chapter), REC:T34 (2026-12-31), REC:M7b, REC:M7d, REC:M13a.
