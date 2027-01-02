# A2.00.08 Holes, aliases and false "accesses" in the map

> A2.00.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what lies between the documented blocks, what does an access there do, and which addresses that stock "touches" are
not peripherals? **Answer:** tested holes on core A fault (bus error) — reads past the boot ROM (0x0000_4000-0x0000_FFFF) and
0x0200_0000 — while stores to the ROM itself are silently dropped; a buffered store to a hole faults imprecisely with BFAR
invalid. Everything else (most reserved ranges, all of core B's holes, the upper parts of each 64 KiB peripheral slot, unmapped
AHB/APB space) is **untested**; APB slaves that decode only low address bits may **alias** their registers through the whole slot.
The "DISPLAY2" window 0x6009_0000 is the USB FIFO of a non-existent endpoint 15; stock's 0x4000_xxxx "accesses" are constants.
Rule: the kernel never relies on a hole faulting; its validator allow-lists. Status: tested rows **SETTLED** [M]; the rest **[U]**
with tests HU1-HU4 and F1-T14.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020008-1 | 0x0000_0000-0x0000_3FFF (core A, remap 0): boot ROM, readable; stores ignored, no fault | [M] | REC:T31 |
| F.020008-2 | 0x0000_4000-0x0000_FFFF (core A; reserved inside the 64 KiB remap window): bus fault on read and store; store fault imprecise with the write buffer | [M] | REC:T32 |
| F.020008-3 | 0x0001_0000-0x00FF_FFFF (core A): reserved, untested; expected bus fault (AHB default slave) | [U] | — |
| F.020008-4 | 0x0000_0000-0x0001_FFFF (core B): HIGHRAM0 alias (RAM); 0x0002_0000-0x00FF_FFFF (core B): reserved, untested | [V] [U] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020008-5 | 0x0108_0000-0x02FF_FFFF: reserved; 0x0200_0000 bus-faults on read, store and buffered store | [M] | REC:T31 · REC:T32 |
| F.020008-6 | 0x030A_0000-0x03FF_FFFF and 0x0400_0000-0x3FFF_FFFF: reserved, untested; the Arm "SRAM" region 0x2000_0000-0x3FFF_FFFF is empty here — why FPB remap and RAM bit-banding are impossible | [V] | TRM-RKNanoD-1.0 fig. 2-1 · NOTES:specs |
| F.020008-7 | 0x4000_0000-0x4001_FFFF: nothing drawn; stock references there are constants (key event words, float 2.0 = 0x4000_0000, CRU values in the math-library power function, the key handlers and the WMA math); untested; inside the bit-band peripheral region | [V] | NOTES:hardware · stock-V1.7.8 |
| F.020008-8 | Inside each 64 KiB peripheral slot above its last register: untested; APB slaves often decode only low address bits, so higher offsets may alias the registers (a write at slot + 0x1000 could hit register 0) | [D] [U] | — |
| F.020008-9 | 0x4019_0000-0x4FFF_FFFF, 0x5000_0000-0x5000_FFFF, 0x5004_0000-0x5FFF_FFFF, 0x600C_0000-0xDFFF_FFFF: nothing; untested | [V] [U] | TRM-RKNanoD-1.0 fig. 2-1 |
| F.020008-10 | 0x6009_0000 inside the USB 256 KiB window: a stock routine with no callers writes +0x04 and +0x0C, labelled "DISPLAY2"; it is the FIFO window of a non-existent endpoint 15, not the EBC; not used | [V] [D] | stock-V1.7.8 |
| F.020008-11 | 0xE000_0000-0xE00F_FFFF: core PPB, per core; absent units read as zero, ITM writes never fault | [V] | v7M-ARM C1.7 |
| F.020008-12 | 0xE010_0000-0xFFFF_FFFF: Arm vendor system region, nothing documented, untested; executing there never allowed (XN by architecture) | [V] [U] | v7M-ARM B3.1 · access |
| F.020008-13 | With the write buffer on, a store fault arrives several instructions later with BFAR invalid: the handler cannot name the address | [M] | REC:T32 |
| F.020008-14 | PD_HIGH addresses are not holes, but with the domain off they behave like silent holes (reads 0, stores lost, no fault: REC:T35, one run); with the domain on and its clock gated they may stall: REC:M3's hanging images were in that state and T35 did not test it (a possible stall, open [U]). A gated APB block behaves alike: a store is lost and a read returns the old value (REC:T22, one run) | [M] [U] | REC:T35 2027-01-01 · REC:T22 2027-01-01 · REC:M3 run 2 |
| F.020008-15 | Stores in the 0x0000_4000 and 0x0000_FFFC (hole) range answer the same way as at 0x0200_0000 | [M] | REC:T32 |
| F.020008-16 | Other slot windows with suspected internal aliasing: the MSHC FIFO (does it alias above 0x200?), the I2S TXDR (decoded at 0x400-0x7FC?), IMDCT36's 64 KiB window (every 8 KiB?), IMDCT36/SYNTH aliases at 0x6204_2000 / 0x6204_4000 for core A | [U] | — |



## 3. Derivation
**D1. Faulting holes are good, silent holes and aliases are bad.** A wild pointer into a faulting hole stops at once (on core A,
for the tested holes). A hole that reads zeros and drops writes hides the bug; an aliasing slot turns a wild store into a
register write (a CRU or GRF register reached through an alias is a class C/P/R event, [A2.00.10 Dangerous registers: the whole-chip catalogue](10-dangerous-registers.md)). The kernel cannot change the
hardware but can know the classes and reject every non-RAM, non-owned address in its checks rather than relying on faults. ∎

**D2. Why diagnostic builds disable write buffering.** Under F.020008-13 the fault handler cannot attribute a store fault; with
ACTLR.DISDEFWBUF = 1 every store is precise (slower stores). Production relies on checks before the store (register home
[A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md); attribution C10.03.06 Imprecise fault attribution).

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020008-1 | Same constraint as R.020002-3 (its home, [A2.00.02 Address map, core A](02-address-map-core-a.md)): holes answer in several ways and slots may alias, so only an explicit allow-list per owner (RAM windows, owned peripheral slots) that rejects every other address is safe | D1 | as R.020002-3: RAM ≈ 8 B per window · code ≈ 20-40 B · cycles ≈ 4-6 per checked pointer · battery 0 [D] | wild store into an alias or a silent hole | SETTLED (forced by F.020008-1, -2, -8); validator WORKING | C5.00.01 What the silicon enforces; C12.06.03 Wrap-free range checks: pointer + length against a range, without overflow, proven per check |
| R.020008-2 | A DMA controller reaches every hole and alias a core does, without any fault to stop it: DMA source, target and LLI addresses are safe only if checked against the same allow-list | D1 | RAM 0 (shared list) · code ≈ 20-40 B · cycles ≈ 20 per DMA block (three range checks) · battery 0 [D] | DMA into an aliasing slot | SETTLED (forced by D1); validation WORKING | C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked; C7.02.06 Verifying the DMA's descriptors, the channel and the I2S every block |
| R.020008-3 | Same constraint as R.020002-1 (its home, [A2.00.02 Address map, core A](02-address-map-core-a.md)): stores to 0x0000_0000-0x0000_3FFF vanish under remap 0, so nothing placed there can be written | F.020008-1 | RAM 0 · code 0 · cycles 0 · battery 0 (placement only) [D] | stores vanish | SETTLED (forced by F.020008-1) | C2.07.05 Null and low addresses on both cores |
| R.020008-4 | Until HU1 (T.02.003-D) is answered, any offset in a block's 64 KiB slot may alias its registers: a check is safe only if it treats the whole slot as that block | F.020008-8 | RAM 0 · code 0 (coarser ranges are cheaper) · cycles 0 · battery 0 [D] | alias reaches a register through an "unused" offset | SETTLED (forced by F.020008-8 until HU1) | C5.00.01 What the silicon enforces |



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020008-1 | Wild read into 0x4000-0xFFFF | precise bus fault, handler names BFAR | REC:T32 |
| E.020008-2 | Wild buffered store into a hole | imprecise fault, BFAR invalid; handler blames "current context" | REC:T32 |
| E.020008-3 | Store at WDT slot + 0x1004 | if aliasing: hits TORR (offset 4; + 0x1000 would hit CR); R.020008-4 keeps it out | T.02.003-D (HU1) |
| E.020008-4 | Core B wild pointer into 0x0002_0000 | expected fault | T.02.005-D (HU3) |
| E.020008-5 | Core B stack overflow below 0x0100_0000 (C-6 position a) | expected fault at 0x00FF_FFFC | T.02.012-D (F1-T14) |



## 6. Optimisations
None: the holes are hardware and offer no opportunity; the only lever is the validator, whose cost is one range compare per
accepted pointer (≈ 4-6 cycles) and ≈ 20 cycles per DMA block, 0 RAM beyond the list, 0 battery (priced and decided in
C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked).



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020008-1 | a peripheral register | wild store through a slot alias | idle audit against shadows | re-init block | R.020008-1, R.020008-4 |
| C.020008-2 | program state | wild store into a silent hole (lost write) | none | none | checks before stores |

## 8. Protection and security
An attacker probing the map (K3 with native code) learns nothing secret from holes (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), but an alias is an extra path to dangerous
registers if validators compare exact register addresses; whole-slot rejection (R.020008-4) closes it. Holes on the PD_HIGH side
and the vendor region are untested probe targets.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| HU1: do APB slots alias above their registers? Read WDT_TORR at 0x4012_0004, 0x4012_1004, 0x4012_8004 (WDT harmless to read) | T.02.003-D | bus fault or 0 at the high offsets | the TORR value repeats | whether validators must treat whole slots as the block |
| HU2: undecoded APB address (0x4000_0000, 0x4019_0000) read with a fault handler armed | T.02.004-D | bus fault | 0 without fault | silent hole class exists |
| HU3: core B reads 0x0002_0000 and 0x0200_0000 with its fault handler | T.02.005-D | bus fault | silent | core B wild-pointer behaviour |
| HU4: unmapped AHB 0x600C_0000 read with a fault handler | T.02.006-D | bus fault | silent | AHB default-slave behaviour |
| F1-T14: do 0x00FF_FFFC (core B) and 0x02FF_FFFC (core A) fault? | T.02.012-D | bus fault both | silent | C-6 position (a); core A MSP hole (R1.01.06 C-6 Core B's main stack: HIGHRAM0 bottom or HIGHRAM1) |
| Slot-internal aliases (MSHC FIFO, I2S TXDR, IMDCT36/SYNTH windows) | T ids in [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](../18-mshc/03-data-path.md), [A2.23.01 I2S block (I2S0 / I2S1)](../23-i2s/01-block.md), [A2.26.01 IMDCT36: the MP3 inverse-MDCT accelerator](../26-imdct36/01-imdct36-block.md), [A2.27.01 SYNTH: the MP3 polyphase-synthesis accelerator](../27-synth/01-synth-block.md) | | | |



## 10. Cross-links
- Up: [A2.00.02 Address map, core A](02-address-map-core-a.md), [A2.00.03 Address map, core B](03-address-map-core-b.md).
- Down: C2.07.05 Null and low addresses on both cores (null and low addresses), C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention (DMA and core-B gadgets), C10.03.06 Imprecise fault attribution (imprecise attribution).
- Sideways: [A2.02.06 The write buffer: when a store is done, drains, barriers, imprecise faults](../02-bus-matrix-and-bridges/06-write-buffer.md) (write buffer), [A2.20.05 The 0x6009_0000 "DISPLAY2" window](../20-usb-otg/05-display2-window.md) (DISPLAY2 window), [A2.28.01 What the chip lacks for security](../28-absent-security-hardware/01-what-the-chip-lacks.md) (no FPB remap).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): REC:T31, REC:T32, TRM-RKNanoD-1.0, stock-V1.7.8, REC:M3, v7M-ARM, REC:T35, REC:T22, munix@8e4d7b4, NOTES:hardware, NOTES:specs.
