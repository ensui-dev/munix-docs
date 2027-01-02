# A2.13.01 SARADC block, clock and conversion timing

> A2.13.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
The RKNanoD's one successive-approximation ADC (0x400D_0000): 10 bits, up to 8 multiplexed inputs, single-sample operation, a
converter clock from the 24 MHz crystal only (reset 750 kHz; the loader, stock and MUNIX run it at 1 MHz, so it is at 1 MHz at image entry), one conversion ≈ 11-13 µs,
one level interrupt (line 20) that **also reaches core B**, no DMA. Three registers (DATA, STAS, CTRL) without a write mask, so a
single owner must serialise every conversion for its two clients (key ladder ch1, battery ch0). The end-of-conversion flag clears by
writing 0, which makes read-modify-write clearing lose conversions. The vendor documents disagree on several numbers — usable
channels (3 or 8), reference range, power (≤ 0.9 mW bound vs 1.13 mW typical sum), clock limit (1, 2.2 or 4.4 MHz) — and each is
recorded with the reading used. While powered the analog part draws ≈ 0.34 mA; powering it only around bursts is the main saving,
pending the power-up delay. The reference is in A2.13.02, the channels in A2.13.03. Status: facts SETTLED where the documents agree;
WORKING elsewhere.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021301-1 | Base 0x400D0000, 64 KiB window, registers 0x00-0x08 | [V] | RK-TRM-1.0 fig. 2-1 p. 17; ch17.4.1 p. 312 |
| F.021301-2 | TRM chapter 17 "SAR-ADC", printed pp. 312-315; `GRF_VREF_CON` (GRF + 0xCC) is printed inside the same chapter | [V] | RK-TRM-1.0 ch17, p. 314 |
| F.021301-3 | The IP is Rockchip's SAR-ADC in the layout Linux calls "v1" (DATA / STAS / CTRL with power bit 3, irq-en 5, irq-status 6) plus an RKNanoD-only self-clearing start bit 4 | [V] + [S Linux rockchip_saradc for the "v1" name] | RK-TRM-1.0 ch17.4 |
| F.021301-4 | **Document conflict (channels):** the TRM and the datasheet feature list give one converter with 8 multiplexed inputs SARADC_AIN[7:0] (the channel field selects AIN0..7), and the LFBGA121 ball list bonds eight (H6, H5, H7, G5, F6, F5, G6, G7); but datasheet table 3-6 gives the input range only for "3-channel single-ended input CH[2:0]" and table 2-8 lists IO type A only for SARADC_AIN[2:0]. Reading used: AIN0-1 are proven (the only ones ever used); AIN2-7 are functionally [U] and every spare-channel plan is conditional | [V] both + [U] | RK-TRM-1.0 ch17.1, ch17.4.2; RK-DS-1.8 feature list, table 2-2, table 2-8, table 3-6; test T.03.025-W |
| F.021301-5 | Principle: a sample-and-hold capacitor (C_in ≈ **1 pF** typ.) tracks the input, is disconnected, and a 10-bit binary search compares it against a capacitive DAC driven from the reference, one bit per converter clock; a three-stage amplifier comparator gives the gain | [V] | RK-TRM-1.0 ch17.2; RK-DS-1.8 table 3-6 |
| F.021301-6 | "In the chip, SAR-ADC works at single-sample operation mode": one START → one conversion → EOC | [V] | RK-TRM-1.0 ch17.3 |
| F.021301-7 | Datasheet: 10 bits, DNL < 1 LSB, INL < 2 LSB, up to 200 kS/s, main clock ≤ 2.2 MHz with "clock ≥ 11 × Fs", data latency 10 clocks, SINAD 61.5 dB at a 10 kHz input; no gain/offset error stated. Latency 10 clocks and "clock ≥ 11 × Fs" disagree by one clock: a conversion is 11 clocks by the second | [V prelim] | RK-DS-1.8 SAR-ADC feature list, table 3-6 |
| F.021301-8 | TRM: 100 kS/s at a 1 MHz clock, "designed to operate at maximum 1 MHz"; table 17-1 CLK period ≥ 227 ns (≤ 4.4 MHz); data delay "0.33 ns" max in the same table (implausible, probably µs or a typo) | [V] | RK-TRM-1.0 ch17.1, 17.6, table 17-1 p. 315 |
| F.021301-9 | Input range 0.01-0.99 × SAR_AVDD33 (for CH[2:0], F.021301-4); absolute maximum input **2.75 V**. VREF range: 0.5-0.99 × AVDD in table 3-6 vs 0.2-0.9 × in table 3-2 (**document conflict**; no rule here depends on the VREF range) | [V prelim] both | RK-DS-1.8 tables 3-1, 3-2, 3-6 |
| F.021301-10 | **Document conflict (power):** table 3-6 typicals analog 278 µA + digital 10 µA + reference 55 µA = 343 µA ≈ 1.13 mW at 3.3 V while powered; the feature list says "power dissipation less than 900 µW" (≤ 273 µA at 3.3 V). Reading used for budgets: 0.34 mA (the larger, a typical sum) with the bound quoted beside it; a meter decides | [V prelim] both + [D sum] | RK-DS-1.8 table 3-6; feature list; test T.A4.001-B |
| F.021301-11 | Digital part in PD_LOGIC; analog supply `ADC_VCC33` (ball H8), ground `ADC_VSS` (G8), reference pins `ADC_REF_OUT` (G9, output), `ADC_VREF` (H9, input) | [V] | RK-TRM-1.0 table 5-1; RK-DS-1.8 pin table |
| F.021301-12 | Converter clock gate `CRU_CLKGATE0_CON` bit 10 (reset 0 = on); divider `CRU_CLKSEL6_CON` bits 7:0, clk = 24 MHz / (div + 1), source fixed to `xin24m`, **reset 0x1F → 750 kHz** | [V] | RK-TRM-1.0 ch3 CLKGATE0 p. 37, CLKSEL6 p. 32, fig. 3-3 p. 22 |
| F.021301-13 | APB clock gate `CRU_CLKGATE9_CON` bit 3 (reset 0); soft reset `CRU_SOFTRST1_CON` bit 6 (reset 0) | [V] | RK-TRM-1.0 ch3 CLKGATE9, SOFTRST1 |
| F.021301-14 | MUNIX's CRU ids `CLK_SARADC` 0x0A, `CLK_PCLK_SARADC` 0x93, `RST_SARADC` 0x16 | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/include/rknanod/cru.h |
| F.021301-15 | State the stock loader leaves at image entry: ADC clock ÷ 24 = 1 MHz, `GRF_VREF_CON` = 0x57 (vbg 5, trim 3, ref_pwd 1), a 10 ms wait, ADC powered | [S loader notes] | B0.00.02 (state left by ROM and loader) |
| F.021301-16 | Interrupt line **20**, level, active high; asserted while `CTRL.int_en` (bit 5) = 1 **and** `CTRL.int_status` (bit 6) = 1; bit 6 is set by hardware at EOC and cleared by **writing 0** | [V] | RK-TRM-1.0 table 2-1, ch2.3, ch17.4.2 |
| F.021301-17 | Line 20 reaches core A **and core B** (core B's ISPR0 baseline 0x00180000) | [M REC:M3b] | REC:M3b |
| F.021301-18 | No DMA request | [V] | RK-TRM-1.0 table 2-2 |
| F.021301-19 | `SARADC_DATA` +0x00, reset 0, RO: 9:0 last result; `SARADC_STAS` +0x04, RO: bit 0 `adc_status`, 1 = conversion **in progress** (named "EOC"); `SARADC_CTRL` +0x08, RW, reset 0: 2:0 channel, 3 power ("power up and reset"; a conversion starts (DLY_PU_SOC + 2) clocks later), 4 start (self-clearing once started), 5 int_en, 6 int_status (hardware sets, write 0 clears), 31:7 reserved | [V] | RK-TRM-1.0 ch17.4.2 |
| F.021301-20 | There is no DLY_PU_SOC register on this chip although CTRL bit 3's text names it; the power-up-to-start delay is fixed and unknown | [V] + [U] | RK-TRM-1.0 ch17.4 (three registers); test T.A2.508-W |
| F.021301-21 | The application notes start a conversion by power-up (CTRL[3] 0 → 1) and never mention bit 4; the register table has the self-clearing start bit. The stock firmware and MUNIX keep power on and use bit 4; both work on every unit tried | [V] + [M] | RK-TRM-1.0 ch17.6 vs ch17.4.2 |
| F.021301-22 | APB access ≈ 2 pclk per load/store (measured on the TIMER block, same bridge): 80 ns at pclk 25, ≈ 56 ns at pclk 36 | [M REC:T10 rows A, H8] + [D] | REC:T10; A2.02.05 |
| F.021301-23 | The stock firmware's ADC init writes `GRF_VREF_CON` = 0x57 and sets CTRL's power bit; its power-on / reset-state routines set GRF_VREF_CON bit 0 to 1, ungate the converter and APB clocks and set CTRL bit 3 | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021301-24 | The stock ADC stop routine (and a twin with the same body): waits ≤ 200 µs for "done", then clears the interrupt flag, the start bit and the power bit by three read-modify-writes, gates both clocks, clears GRF_VREF_CON bit 0; used by the reboot and power-down paths | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021301-25 | The stock ADC tick (from the key tick, every 10 ms) rotates channels 1,1,1,0 (75 key + 25 battery conversions/s); if idle it clears start, then writes the channel and the start bit; else it queues the channel. Its interrupt handler stores DATA per channel, clears bit 6 by read-modify-write, marks done and starts the next queued channel. The boot battery check uses polled conversions | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021301-26 | A register-access trace of the stock image holds 40 SARADC accesses | [V stock V1.7.8] | STOCK-V1.7.8 |
| F.021301-27 | Stock V1.8.3 reads the ADC after gating its clock on every switch-off; a gated APB read returns the old value without a stall (measured on I2C0), so this read most likely returns the last DATA — a stale value, not a hang | [V stock V1.8.3] + [D from REC:T22 2027-01-01] | STOCK-V1.8.3; REC:T22; test T.A2.509-W |
| F.021301-28 | Today's ADC init ungates pclk and clk, **pulses** the block reset for 2 µs, sets CLKSEL6 = 23 (1 MHz), CTRL = power \| int_en; it does **not** touch `GRF_VREF_CON` (inherits the loader's 0x57) | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/adc/adc.c |
| F.021301-29 | Today's polled read: CTRL = ch \| power \| int_en (clears the flag), then \| start; spins on bit 6 with a 40 µs "idle but no flag" fallback (counted as a flag miss) and a 200 µs timeout; reads DATA; clears the flag. Parked mode: the task sleeps, IRQ 20 at priority 0xC0 reads DATA, clears, wakes it; up to 4 × 1 ms parks, then the STAS fallback. ~13 µs per conversion at 1 MHz; parking cut ~15 % of core A's busy time while music played | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/adc/adc.c |
| F.021301-30 | Today's handler checks bit 6 first and returns at once if clear; it clears the flag and ends with a DSB (no read-back), so a spurious re-entry returns immediately | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/adc/adc.c |
| F.021301-31 | SYSRESETREQ leaves the block as it was (the CRU and peripherals are not reset by it) [U for this block]; a watchdog reset joins after the chip-reset counter and drives the IP reset, so the block resets with the IP logic [D RK-TRM-1.0 fig. 3-5], while the CRU clock settings (CLKSEL6) after a watchdog reset are [U] | [U] + [D] | RK-TRM-1.0 fig. 3-5, § 3.8; test T.02.010-W |
| F.021301-32 | SARADC lies in the peripheral bit-band region: alias 0x43A00000 + 32·offset + 4·bit (0x43A00000-0x43A0017F for the three registers) | [D § 3: 0x42000000 + 0xD0000·32] | ARM-M3-TRM-r2p0 ch4.2 |
| F.021301-33 | The datasheet feature list gives 200 kS/s; the TRM gives 100 kS/s at 1 MHz | [V] both | RK-DS-1.8 feature list; RK-TRM-1.0 ch17.1 |

## 3. Derivation
**D1. Effective resolution.** ENOB = (SINAD − 1.76)/6.02 = (61.49 − 1.76)/6.02 = **9.92 bits** [D from F.021301-7]. SINAD 61.49 dB
means a total noise + distortion of 0.305 LSB rms, of which quantisation is 0.289 LSB (1/√12), so the converter's own
non-quantisation noise is only ≈ 0.1 LSB rms [D: √(0.305² − 0.289²)]. One reading is good to ~±1 LSB; averaging helps absolute
accuracy only down to the INL (2 LSB).

**D2. Conversion time and rate.** t_conv = clocks / f_adc; 10 clocks latency or 11 clocks by "clock ≥ 11 × Fs" [F.021301-7]; TRM
100 kS/s at 1 MHz = 10 µs [F.021301-8]; today's ~13 µs includes start synchronisation [F.021301-29]. At 1 MHz: **11-13 µs** [D].
With the CPU in the loop (4 APB accesses ≈ 8 pclk: 0.32 µs at pclk 25, 0.22 µs at pclk 36): ≈ 75 kS/s maximum, far above the
100-400 S/s the player needs [D]. Breaks if T.A2.507-D (Q.021301-1) finds other times.

**D3. Clock limit.** Three limits disagree: TRM 1 MHz (ch17.1, 17.6), datasheet 2.2 MHz main clock, TRM table 17-1 ≤ 4.4 MHz
[F.021301-7, F.021301-8]. The most conservative (1 MHz = 24 MHz / 24) is what the loader, stock and MUNIX use [D]; CLKSEL6 = 0
(24 MHz) is outside every limit. The converter clock comes from the crystal [F.021301-12], so it is independent of every operating
point (today's, T-144, PV-36, the way back).

**D4. The lost-EOC race.** Clearing needs a CTRL write with bit 6 = 0 [F.021301-16]. A read-modify-write from a context that reads
bit 6 = 0 just before the hardware sets it, then writes 0, loses that EOC [D]. Safe pattern: clear only when the conversion is known
done (in the handler, or before a new START), never by read-modify-write from a second context, and never through the bit-band alias
(F.021301-32: a bit-band write is a locked read-modify-write of the whole word that clears a hardware-set int_status).

**D5. Level line and core B.** With int_en = 1, the NVIC line enabled and the flag never cleared, the handler re-enters forever [D from
level]. Core B sees line 20 pending whenever the flag is up [F.021301-17], so core B must keep it disabled (the same argument as the
TIMER lines, A2.11.01). Write-buffer rule: read CTRL back after the clearing store before returning (Cortex-M3 r2p0 erratum 838469 is
covered by a DSB instead); today's missing read-back is harmless because the handler tests bit 6 first, which makes a spurious re-entry harmless [F.021301-30].

**D6. Energy.** While powered: 0.34 mA typical sum, or ≤ 0.27 mA by the feature-list bound [F.021301-10]. Against the ≈ 105-122 mA
battery current of screen-off playback (A4.01.03) that is ≈ 0.2-0.3 % [D]; against the rail-side SoC budget it is larger (A4.00.01
explains the two bases). Conversions occupy 13 µs × (75 key + 25 battery)/s = 1.3 ms/s = 0.13 % duty with the stock rotation
[F.021301-25]. Today's input service polls the ladder every 1 ms and the battery every 50 ms (A2.13.03 F.021303-8): (1,000 + 20)/s ×
13 µs = 13.3 ms/s ≈ **1.3 %** duty; after 200 ms at rest it polls every 10 ms: (100 + 20)/s × 13 µs ≈ 0.16 % [D]. Powering down between bursts
removes most of the 0.34 mA if the power-up delay is short (F.021301-20, T.A2.508-W); at 1 MHz, (DLY_PU_SOC + 2) clocks would be a
few µs if DLY_PU_SOC is small [D, U].

**D7. Serialisation.** One converter, one channel field, one flag, no write mask [F.021301-19]: two writers race on CTRL and steal
each other's results (a battery code ~860 at 4.2 V decodes as key "A"; a key code read as battery — Right = 0 → "0 V battery" →
emergency power-off) [D]. Hence a single owner and a per-request channel tag.

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021301-1 | One converter, one channel field and one flag without a write mask: exactly one writer of CTRL may exist, serialising conversions for all clients; each result must carry the channel it was started for, re-checked against CTRL.ch before use | D7 | 4 B state · ~40 B · 1 APB load per read · 0 | phantom keys, fake low battery → forced shutdown | SETTLED (forced by F.021301-19) | C1.01.12 saradc contract |
| R.021301-2 | The converter clock must stay ≤ 1 MHz (CLKSEL6 = 23), the only limit all documents satisfy | D3 | 0 (one masked store at set-up) | missing codes / non-monotonic results [U] | SETTLED (forced by F.021301-8) | B3.02 first set-up (converter clock); C1.01.12 |
| R.021301-3 | The EOC flag may be cleared only when the conversion is known done, never by read-modify-write from a second context, never via bit-band | D4 | 0 | lost conversions; a parked reader waits its timeout (4 ms today) | SETTLED (forced by F.021301-16, bit-band RMW) | C1.01.12 |
| R.021301-4 | Line 20 reaches core B; core B must keep NVIC line 20 disabled (build-time NVIC mask) | F.021301-17, D5 | 0 | a storm or a stolen flag on core B | SETTLED (forced by REC:M3b) | C3 interrupt-line ownership (dispatcher) |
| R.021301-5 | What START does while STAS = 1, and what a channel change does mid-conversion, is undefined: START only while STAS = 0; the channel field written only while idle | E.021301-1/2 | 1 APB load per start | undefined restart / mid-conversion channel switch [U] | WORKING | C1.01.12 |
| R.021301-6 | The flag can be lost (stray clear) and the converter can hang; every wait needs a timeout, and a timeout is "no value", never a value (DATA 0 is the Right key's code) | F.021301-29 | ~24 B · a clock read per poll step | a stale or zero DATA trusted = phantom Right press | SETTLED (forced by F.021301-16 and the ladder's Right code 0, A2.13.03) | C1.01.12; C8.03.02 ladder decoding |
| R.021301-7 | An access with pclk gated returns the old value and drops writes without a fault [M REC:T22 on I2C0]; teardown order is: wait STAS = 0, CTRL = 0, gate clk, gate pclk; no access after gating, and a set-up after ungating is proven only by a read-back that differs from the old value | F.021301-27, A2.02.07 | 1 APB load per set-up | a stale value trusted as a fresh conversion (a battery or key decision on old data) | WORKING | C1.01.12; B5.01.15 planned-reboot teardown |
| R.021301-8 | The block and its alias (0x400D0000-0x400D0008, 0x43A00000-0x43A0017F) can be read by any code (no hardware access protection): ch1 leaks every key press with 10 ms timing (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); only address checks keep apps away, and only the converter's owner may touch them | § 8; F.021301-19 | 0 at run time (checker range) | key-press side channel, forged keys / battery; two users of one converter | SETTLED (forced by the absent MPU) | C5.03.01 the checker; C8.03 input service (apps get events only) |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021301-1 | START written while a conversion runs | restart or ignored [U]: never start while STAS = 1 | — |
| E.021301-2 | channel field written during a conversion | keeps its channel or switches mid-way [U]: write only while idle | — |
| E.021301-3 | EOC flag never appears but STAS = 0 | lost flag (stray clear): read DATA, count the miss | — |
| E.021301-4 | STAS stuck at 1 | converter hung (power/clock gone): timeout → block reset, re-init | — |
| E.021301-5 | core B enables line 20 | storm or stolen flag | — |
| E.021301-6 | watchdog reset mid-conversion | the block resets with the IP logic [D fig. 3-5]; CLKSEL6 [U]; re-init sets it again | T.02.010-W |
| E.021301-7 | SYSRESETREQ | CTRL kept [U]: init pulses the block reset first | T.02.010-W |
| E.021301-8 | chip sleep (PD_LOGIC off) | the block resets with the domain [V table 5-1]; the GRF (PD_PMU) keeps `GRF_VREF_CON`; redo the init on wake | — |
| E.021301-9 | read with pclk gated (stock V1.8.3 at switch-off) | a stale value, no stall [D from REC:T22] | T.A2.509-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021301-1 | Power the converter only for bursts (power-up, convert, power-down) | up to ~0.27-0.34 mA (≈ 0.9-1.1 mW) [D from the datasheet]; with a 10 ms key poll and power-up + conversion < 50 µs, duty < 0.5 % | 0 · ~12 B · 1 more CTRL store per burst · −0.27-0.34 mA | medium | T.A2.508-W (power-up delay); T.A4.001-B (meter) | deferred: C4.02.05 ADC power lever |
| O.021301-2 | Interrupt-driven reads (parked task) | ~15 % of core A's busy time while music plays | 8 B · ~120 B · 1 interrupt per conversion · 0 | high | — | adopted, built @ munix@8e4d7b4 (C1.01.12) |
| O.021301-3 | Variable key-poll rate: 20 Hz idle with the screen off, 100 Hz after a first detection (no "key pressed" ADC interrupt exists) | fewer wake-ups from WFI | ~8 B · ~60 B · −80 % conversions at rest · µA [U] | high | — | partly built @ munix@8e4d7b4 (1 ms → 10 ms after 200 ms at rest, A2.13.03 O.021303-3); the screen-off rate is open: C8.03.03 ladder polling and wake (C-50) |
| O.021301-4 | Reset pulse of ≥ 2 converter clocks at init instead of relying on the previous state | known CTRL after SYSRESETREQ | 0 · ~12 B · 2 µs once · 0 | high | — | adopted, built @ munix@8e4d7b4 (2 µs pulse; C1.01.12) |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021301-1 | conversions stop (`CTRL.power` = 0) | stray store | timeouts counted, flag misses | driver re-init | single owner; timeout = "no key" (DATA 0 = phantom Right) |
| C.021301-2 | a result attributed to the wrong channel | a second writer changes CTRL.ch between start and read | per-request tag check (1 APB load) | discard | single owner R.021301-1 |
| C.021301-3 | interrupt storm | `int_en` = 1 with the line enabled and no handler (or on core B) | watchdog pre-reset record | watchdog reset | R.021301-4; line 20 at 0xC0 starves lower bands, idle never runs → watchdog |
| C.021301-4 | lost EOC | stray read-modify-write of `int_status` | flag-miss counter | fallback read | R.021301-3 |
| C.021301-5 | converter clock > 1 MHz | `CRU_CLKSEL6_CON` divider < 23 (0 = 24 MHz) | ladder idle level wrong, keys flicker | rewrite | CRU write mask, single owner (A2.04.08) |
| C.021301-6 | a decision on stale data | access with `CRU_CLKGATE9` bit 3 set (stock V1.8.3 pattern): the old DATA returns, writes vanish | a read-back that never changes | ungate, re-init | R.021301-7 |
| C.021301-7 | converter held in reset (`CRU_SOFTRST1` bit 6) | stray store | timeouts | re-init | DATA = 0 must not be trusted |
| C.021301-8 | reference fields | stray GRF store | see A2.13.02 § 7 | — | — |

## 8. Protection and security
- Reading is not harmless: code reading ch1 sees every key press with 10 ms timing (a future lock-screen PIN, navigation patterns);
  ch0 reveals battery level and load (a weak side channel on activity) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. Containment: the checker refuses the block and its alias
  (C5.03.01); apps get key events through the input service only. Cost: none at run time.
- Writing CTRL can fake key presses (channel mix-up, DATA 0) or fake a dying battery (forced shutdown, denial of service) **app from storage: not reachable · native app built into the image: MUNIX, not fixed**. Defence as
  above plus the plausibility rules of A2.13.03 and the battery service (C4.04.01).
- The loader's D-pad-Right check at boot is a physical-access feature (A3.10.03, B2.00.04); this block gives software no way to
  influence it.
- Weakest path: kernel bugs and core-B code (trusted, and line 20 is routed to core B). Persistence: none (no state survives a
  watchdog reset; the reference fields live in the GRF, A2.13.02).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021301-1 | T.A2.507-D (device, read-only image): time 1000 polled conversions with TIMER1 | 11-13 µs each | different: fix D2 | D2 |
| Q.021301-2 | T.A2.508-W (device): CTRL power 0 → 1 with int_en, time to the first EOC with TIMER1; compare the value with a powered conversion | EOC after a few tens of µs, within 2 LSB | > 1 ms or wrong first values: keep it powered | O.021301-1, F.021301-20 |
| Q.021301-3 | T.A2.509-W (device, watchdog armed, step mark in PMU-SRAM): gate `pclk_saradc`, read DATA | the old value, no stall (as measured on I2C0) | a stall + watchdog reset: the V1.8.3 switch-off read is a hang risk | R.021301-7; F.021301-27 |
| Q.021301-4 | T.A2.510-D (device): 1000 conversions of a held key, histogram | spread ≤ 2-3 codes | wider: average more | D1 |
| Q.021301-5 | T.02.010-W (reset-survival run): read CTRL and CLKSEL6 after SYSRESETREQ and after a watchdog reset | kept / CTRL reset, CLKSEL6 [U] | otherwise | E.021301-6/-7, F.021301-31, A2.00.12 |
| Q.A21301-1 | T.A4.001-B (meter): battery current with the ADC powered vs powered down, idle | 0.27-0.34 mA difference (divided by the converter efficiency) | < 0.2 or > 0.5 mA | F.021301-10 (FC-39), O.021301-1 |

## 10. Cross-links
- Up: [A2.00.05 Clock domains, by consumer](../00-overview/05-clock-domains.md) — the converter clock comes from the crystal; [A2.04.04 Clock gates and soft resets: every id with its block, and the order to use them](../04-cru/04-gates-and-soft-resets.md) — CLKGATE0/9, SOFTRST1; [A2.02.05 APB access cost and byte lanes](../02-bus-matrix-and-bridges/05-apb-access-cost.md) — ≈ 2 pclk per access; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) — why no access after gating; [A2.00.06 Interrupt lines: all 41, source, type, reach, owner](../00-overview/06-interrupt-lines.md) — line 20 and its routing to core B; [A2.00.12 Reset survival matrix](../00-overview/12-reset-survival-matrix.md) — what survives which reset.
- Up (physics): [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../../physics/06-analog-and-audio-physics/07-sar-adcs.md) — sample-and-hold, noise and power of a SAR converter.
- Down: [A2.13.02 SARADC reference: what the converter measures against](02-reference.md) — what the converter measures against; [A2.13.03 SARADC channels: battery, key ladder, spare inputs](03-channels.md) — ladder, battery, spare inputs; C1.01.12 Converter (SARADC) — the driver contract; C8.03.03 Ladder polling and wake: 1 ms with the screen on, 20 ms or none with it off, never a sleep-mode wake source — poll rates; C4.02.05 ADC power — the burst-power lever; C4.04.01 Battery cut-off and the write fence — what the battery reading decides; A4.01.01 Energy per operation: from a register access to a second of backlight — energy per conversion.
- Sideways: [A2.11.01 TIMER block: two 64-bit channels, registers, interrupts](../11-timers/01-block.md) — the same level-line rule; [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../04-cru/08-guard-facts.md) — the divider's guard.

## 11. Sources

### Public sources
- RK-TRM-1.0 ch17 (pp. 312-315), ch3 (CLKGATE0, CLKGATE9, CLKSEL6, SOFTRST1, fig. 3-3, fig. 3-5, § 3.8), table 2-1, table 2-2, table 5-1.
- RK-DS-1.8: SAR-ADC feature list; tables 2-2, 2-8, 3-1, 3-2, 3-6 (electrical tables [V prelim]).
- ARM-M3-TRM-r2p0 ch4.2 (bit-band).
- MUNIX@8e4d7b4: soc/rknanod/adc/adc.c, soc/rknanod/include/rknanod/cru.h.
- STOCK-V1.7.8, STOCK-V1.8.3.
- REC:T10, REC:M3b.
