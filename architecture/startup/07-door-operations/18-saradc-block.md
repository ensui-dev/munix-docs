# B5.01.18 SAR-ADC block start, restart and stop (door operation 17)

> B5.01.18 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: which code powers, clocks and resets the SAR-ADC, first at start and again while running when the converter stops answering,
and which part stays with the kernel's ADC driver? Answer: door operation 17 (`saradc_start`, `saradc_stop`; a restart is `saradc_start`
again) owns the converter's set-up fields: the gates `pclk_saradc` and `clk_saradc`, the block reset `saradc` (pulsed ≥ 2 µs), the
converter-clock divider CLKSEL6[7:0] (23 → 24 MHz / 24 = 1 MHz) and CTRL's power bit. It is used by the start-up when it first needs a
sample (battery or keys) and by the kernel at run time, because set-up here is not a one-time act: the kernel restarts a converter that
stopped answering. Conversions (channel, start, end-of-conversion flag, the result) stay with the ADC driver, which also holds the lock
that serialises them with a restart; CTRL has no write mask, so each side (the door's power bit, the driver's conversion fields) does a
read-modify-write of CTRL under that same lock, and DOOR-17 is never called from an interrupt while the driver holds the lock. The
reference register GRF_VREF_CON is written by nobody (the loader's value stays) until a need names an owner. Numbering: DOOR-17 lives in
document B5.01.18 because B5.01.17 already holds "what stays out of the door". Resident, no per-operation CRC. Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B50118-1 | Converter-clock gate CRU_CLKGATE0 bit 10 (reset 0 = on); divider CRU_CLKSEL6 bits 7:0, clk = 24 MHz / (div + 1), source fixed to the crystal, reset value 0x1F (750 kHz) | [V] | TRM-RKNANOD-V1.0 ch3 (CLKGATE0, CLKSEL6, fig. 3-3) |
| F.B50118-2 | APB clock gate CRU_CLKGATE9 bit 3 (reset 0 = on); soft reset CRU_SOFTRST1 bit 6 (reset 0 = released) | [V] | TRM-RKNANOD-V1.0 ch3 (CLKGATE9, SOFTRST1) |
| F.B50118-3 | Three registers without a write mask: DATA +0x00 (result 9:0), STAS +0x04 (bit 0 = conversion in progress), CTRL +0x08 (2:0 channel, 3 power, 4 start, self-clearing, 5 interrupt enable, 6 end-of-conversion flag, cleared by writing 0) | [V] | TRM-RKNANOD-V1.0 ch17.4 |
| F.B50118-4 | The TRM states a 1 MHz maximum converter clock; the datasheet gives 2.2 MHz and a TRM table ≤ 4.4 MHz; the stock loader, the stock firmware and MUNIX all run 1 MHz | [V] [V prelim] | TRM-RKNANOD-V1.0 ch17.1, 17.6, table 17-1; DS-RKNANOD-V1.8 |
| F.B50118-5 | One conversion ≈ 11-13 µs at 1 MHz; the power-up-to-conversion delay is fixed in hardware and not documented (no delay register on this chip) | [V] [U → T.A2.508-W] | TRM-RKNANOD-V1.0 ch17.4 |
| F.B50118-6 | While powered the analog part draws ≈ 0.34 mA (typical sum; the feature list bounds it at ≤ 0.27 mA) | [V prelim] | DS-RKNANOD-V1.8 table 3-6, feature list |
| F.B50118-7 | The stock loader leaves the converter started: clock 1 MHz, GRF_VREF_CON = 0x57, powered, after a fixed 10 ms wait | [V] | AP30-LOADER-STUDY |
| F.B50118-8 | Today `rk_adc_init` ungates both clocks, asserts the block reset, waits 2 µs on the 24 MHz time base, releases it, writes CLKSEL6 = 23 and CTRL = power + interrupt enable; it does not touch GRF_VREF_CON and does not read anything back | [V] | MUNIX@8e4d7b4 soc/rknanod/adc/adc.c |
| F.B50118-9 | Today the input service calls `rk_adc_init` at its start and again, at most once a second, when the battery channel gives no answer for ≥ 1 s; after 10 s without an answer the battery voltage is reported unknown | [V] | MUNIX@8e4d7b4 services/input/input.c |
| F.B50118-10 | Today's conversion writes CTRL = channel + power + interrupt enable, then the same with start; a polled read gives up after 200 µs (or takes the result when the block is idle with no flag after 40 µs); a parked read waits up to 4 × 1 ms | [V] | MUNIX@8e4d7b4 soc/rknanod/adc/adc.c |
| F.B50118-11 | Nobody in MUNIX writes GRF_VREF_CON; the stock firmware writes 0x57 at its ADC start and clears bit 0 at its ADC stop | [V] | MUNIX@8e4d7b4; AP30-STOCK-FW |
| F.B50118-12 | The ADC's interrupt line (20) also reaches core B | [M REC:M3b] | AP30-RECOVERY-RECORDS |

## 3. Derivation
**Claim 1: the converter's set-up has a run-time twin, so it belongs behind the door.** The set-up fields (two gates, the reset, the divider,
the power bit) are written at the first start and again whenever the converter stops answering (F.B50118-9): a restart is a reset pulse
and the same sequence. By the door's rule (set-up incl. re-set-up behind one interface, B5.00.01 Claim 3) that is a door operation used
by both the start-up and the kernel, not a once-only START field and not a driver operation [D]. It runs at most once a second even in
the failure case, so the call's ≈ 20-40 cycles are nothing next to the 2 µs pulse.

**Claim 2: conversions stay with the driver.** A conversion is two CTRL stores, a wait and a DATA load, 75-100 times a second for the key
ladder and the battery; it runs in a task that parks and is completed by an interrupt handler (F.B50118-10). The door is never called
from a handler and would double the work per sample (B5.01.17 Claims 1-2) [D].

**Claim 3: the unmasked CTRL makes the two writers a declared pair with one lock, each doing a read-modify-write.** CTRL holds the set-up
bit (power) and the operation fields in one word without a write mask (F.B50118-3), and the bus has no atomic read-modify-write
(B5.00.03 F.020408-3). So each side changes only its own bits by reading CTRL, changing them and writing the word back: the door sets or
clears the power bit (and interrupt enable) and keeps the rest; the driver sets channel and start and clears the flag and keeps the
power bit as read. Two such sequences must not interleave: a restart between a conversion's read and write would be undone by the
driver's write-back of the old word (power bit lost), and a conversion between the door's read and write would lose its start. The
ADC driver is the only run-time caller of `saradc_start` and `saradc_stop` and calls them under the lock that also covers its
conversions, so both read-modify-writes happen under the same lock and never interleave; the ownership table lists the pair
(B5.00.03 R.B50003-8) [D]. Breaks if: another service calls the operation directly (the builder's caller scan allows only the ADC driver
and the start-up), or an interrupt handler calls it (Claim 3a).

**Claim 3a: never from an interrupt while the driver holds the lock.** The lock is a task-level lock. A handler that ran while the
driver held it and called DOOR-17 could not wait for the lock (the holder cannot run until the handler returns: a deadlock), and without
the lock it would tear the driver's read-modify-write (the driver writes back the word it read before the handler, undoing the restart).
So DOOR-17 is never called from an interrupt while the ADC driver holds the lock; a handler that sees a silent converter only marks it
for the driver's task, which takes the lock and restarts it. The door's general rule keeps every door call out of handlers (B5.01.17);
this names the one case where breaking it would also deadlock or corrupt CTRL [D]. Cost: 0 (the restart is at most once a second and
runs in the task). Check: the builder's call graph from the vector table finds no path from a handler to DOOR-17 (the same scan as
B5.01.17's), and the emulator test T.B5.192-E raises the ADC interrupt while the lock is held.

**Claim 4: 1 MHz is the clock, and the divider is a board value the door checks.** Three documents give three limits (F.B50118-4); the
most conservative is the one every known user runs, and the converter clock comes from the crystal, so it does not move with any
operating point [D]. The board description gives div = 23; the door refuses a divider that would exceed 1 MHz (div < 23).

**Claim 5: every step proves itself.** After the sequence the operation reads CLKSEL6[7:0] back (23, non-zero), CTRL bit 3 = 1 and
CLKGATE0 bit 10 / CLKGATE9 bit 3 = 0 (on); the SAR-ADC is an APB block, so a store with its pclk gated is lost and reads 0 (the power bit
reading 0 then fails the step). The proof that the converter converts is the driver's first conversion, which the door does not do [D].

**Claim 6: the reference stays untouched.** Nobody writes GRF_VREF_CON today (F.B50118-11); the converter works on the loader's value
(F.B50118-7), and what the reference is at all is an open hardware question (A2.13.02). So the register's owner is NONE; the first need to
write it (a battery constraint that depends on the reference) adds it to this operation as a new field, with its own row [D].

**Claim 7: cost.** `saradc_start`: ≈ 8 APB stores and 4 reads (≈ 0.7 µs at pclk 36) plus the 2 µs pulse ≈ 3 µs, then the fixed,
undocumented power-up delay before the first conversion (F.B50118-5). `saradc_stop`: power bit 0 (by the driver's lock), both gates off,
≈ 0.3 µs; it saves ≈ 0.34 mA while no client needs samples (F.B50118-6) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B50118-1 | `saradc_start(div)`: ungate `pclk_saradc` and `clk_saradc` → reset `saradc` asserted ≥ 2 µs on TIMER1 → released → CLKSEL6[7:0] = div → CTRL read-modify-write: power and interrupt enable set, the other fields kept (after the pulse they read 0: channel 0, start 0, flag 0); a restart is the same call | Claim 1; F.B50118-1..3 | 0 · ≈ 80 B · ≈ 3 µs · 0 | a converter left in an unknown state; a silent converter never recovered | WORKING |
| R.B50118-2 | `saradc_stop`: CTRL read-modify-write (power bit 0 and interrupt enable 0, the rest kept) under the driver's lock, then both gates off | Claim 7 | 0 · ≈ 24 B · ≈ 0.3 µs · saves ≈ 0.34 mA while stopped | the converter powered with no client | WORKING |
| R.B50118-3 | Only the start-up and the kernel's ADC driver call DOOR-17; the driver calls it under the same lock as its conversions; both sides write CTRL only by read-modify-write under that lock, so every conversion word carries the power bit as read | Claim 3 | 0 · 0 · 0 · 0 | a restart racing a conversion; a conversion word that powers the converter down | WORKING |
| R.B50118-4 | Conversions (channel select, start, flag clear, DATA read, the NVIC line 20 enable and priority) are the ADC driver's operations, never door calls | Claim 2; B5.01.17 R.B50117-6 | 0 · 0 · 0 · 0 | a door call per sample, or from a handler | WORKING |
| R.B50118-5 | The divider comes from the board description; the door refuses a value giving more than 1 MHz | Claim 4 | 0 · ≈ 6 B · 1 compare · 0 | a converter clocked beyond the TRM's limit | WORKING |
| R.B50118-6 | The operation proves itself by reading back CLKSEL6[7:0] = div (non-zero), CTRL bit 3 = 1 and both gates on; otherwise CORRUPT naming the register | Claim 5; REC:T22 (gated pclk: store lost) | 0 · ≈ 16 B · 4 APB · 0 | a set-up step that silently did nothing taken as done | WORKING |
| R.B50118-7 | GRF_VREF_CON has no owner (NONE) and is not written by DOOR-17 until a need adds it as a field | Claim 6 | 0 | a reference changed by a side effect | WORKING |
| R.B50118-8 | When to restart (how long without an answer, how often) is the kernel's decision in the ADC driver or its client service; the door only performs | B5.00.02 | 0 | set-up code deciding policy | WORKING |
| R.B50118-9 | Resident, no per-operation CRC | the door's CRC rule | ≈ 0.1 KB · 0 · 0 · 0 | — | WORKING |
| R.B50118-10 | DOOR-17 is never called from an interrupt while the ADC driver holds its lock; a handler that finds the converter silent only marks it for the driver's task; checked by the builder's handler call graph and by T.B5.192-E | Claim 3a; B5.01.17 R.B50117-6 | 0 · 0 · 0 · 0 | a deadlock on the lock, or a torn CTRL read-modify-write that powers the converter down | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B50118-1 | The converter stops answering (no flag, STAS stuck busy) during playback | the driver's read returns a timeout; its client asks for a restart at most once a second; the driver takes its lock and calls `saradc_start` | T.B5.190-E |
| E.B50118-2 | A task is parked in a conversion when the restart is wanted | the restart waits for the lock (the parked read ends within 4 ms, F.B50118-10); it never pulses the reset under a running conversion | T.B5.190-E |
| E.B50118-3 | A read-back fails (power bit 0 after the store: pclk gated by a stray write) | CORRUPT naming CTRL; the driver reports; the audit of the ownership table finds the stray gate writer | T.B5.190-E |
| E.B50118-4 | The first conversion after a start comes too early (undocumented power-up delay) | the driver discards the first sample after a start, or waits the measured delay | T.A2.508-W |
| E.B50118-5 | The start-up needs a battery or key sample (first boot from an over-discharged cell; the STOPPED_SILENT wait loop) | the start-up calls `saradc_start` once instead of trusting the loader's state, then samples directly (it has no driver) | T.B5.191-E |
| E.B50118-6 | Line 20 pends on core B whenever the flag is up (F.B50118-12) | core B keeps line 20 disabled; not the door's concern | — |
| E.B50118-7 | The ADC interrupt (or any handler) fires while the driver holds the lock, between its CTRL read and write, and the converter looks silent | the handler does not call DOOR-17 and does not spin on the lock; it marks the converter for the driver's task, which restarts it under the lock | T.B5.192-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.B50118-1 | Power the converter only around sample bursts (`saradc_stop` between them) | ≈ 0.34 mA × the stopped share of time | ≈ 3 µs + the unknown power-up delay per burst; one discarded sample | C1.01.12 | WORKING (needs T.A2.508-W's delay) |
| O.B50118-2 | No read-back of the gates when CLKSEL6 and the power bit already read correctly | 2 APB reads per call | none (the gate states follow: a gated pclk reads 0) | — | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B50118-1 | the converter's configuration (power bit, divider) | a stray CTRL or CLKSEL6 store; a restart racing a conversion; a handler tearing a read-modify-write | the driver's timeouts; the idle audit of CLKSEL6 and the power bit (B5.00.03) | restart through DOOR-17 | one lock for the pair with read-modify-write on both sides (R.B50118-3); no call from a handler (R.B50118-10); one owner per field |

## 8. Protection and security
The converter measures the battery and the key ladder; a stray write can only make readings wrong or absent, which the driver detects by
its timeouts and the battery service treats as "voltage unknown" (no safety limit trusts a single sample). The loader's own key check
reads the ADC before any MUNIX code runs, so no MUNIX state can block the hardware recovery path.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Restart in the emulator: converter forced silent, restart under the driver's lock, no reset under a running conversion, read-backs pass | T.B5.190-E | conversions resume; no overlap | a lost power bit or an overlap | R.B50118-1, -3, -6 |
| Start-up sampling through DOOR-17 without a driver (over-discharged first boot, STOPPED_SILENT loop) | T.B5.191-E | one start, valid samples | samples before the start or none | E.B50118-5 |
| Power-up-to-conversion delay after the power bit | T.A2.508-W | a fixed delay of a few clocks | longer, or a settle in ms | E.B50118-4, O.B50118-1 |
| Emulator: the ADC interrupt raised while the driver holds the lock mid read-modify-write; the handler asks for a restart | T.B5.192-E | no DOOR-17 call from the handler, no spin; the task restarts it; the power bit never lost | a call from the handler, a hang, or CTRL written back stale | R.B50118-10 |

## 10. Cross-links
- [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md) — the registers, the clock limits and the conversion time.
- [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md) — what GRF_VREF_CON may mean and why nobody writes it yet.
- C1.01.12 Converter (SARADC) — the conversions, the lock and the restart decision that stay in the kernel.
- [B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit](../06-setup-door/03-register-ownership-table.md) — the rows of CLKSEL6, the saradc reset, the gates, CTRL's pair and GRF_VREF_CON (NONE).
- [B5.01.17 What stays out of the door: hot paths and the panic path](17-what-stays-out-of-the-door.md) — why conversions are operations.
- [B0.00.04 Who sets up what: per resource, today's owner, the proposed first set-up, the door operation, the kernel's decision and operation](../00-front/04-who-sets-up-what.md) — the SAR-ADC's row per layer.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch3 CLKGATE0/9, CLKSEL6, SOFTRST1; ch17) · DS-RKNANOD-V1.8 (table 3-6, feature list) · MUNIX@8e4d7b4 · AP30-LOADER-STUDY ·
AP30-STOCK-FW · AP30-RECOVERY-RECORDS (REC:M3b, REC:T22)
