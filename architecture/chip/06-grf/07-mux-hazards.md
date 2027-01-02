# A2.06.07 GRF: mux values that fight external drivers or take a safety pin away

> A2.06.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which IOMUX values on the AP30's used pins create two drivers on one net, take a power or audio pin away from its GPIO, or
hand the storage bus to another controller, and how is each prevented? **Answer:** every non-GPIO function of a pad enables that function's
output on most pins, so a wrong IOMUX store makes the SoC drive a net the board already drives or expects undriven. Every EBC, SPI and spare-PWM
function, and CLK_OBS, lands on a pin the AP30 already uses. The classes at stake are the power pins (POWERHOLD, PLAYON, the charger
status), the audio enables, the SD-NAND pins and the USB switch: a wrong function there switches the player off, unmutes, cuts a storage
command or moves USB. The write mask keeps *correct* drivers from touching each other's pins, so a stray write is kept away by one owner
and checked addresses. Rule: power and audio pin fields written only by one board module at boot
and in explicit mode switches; builder-checked field list; only the intended function in a product image; idle read-back. Facts
**[V]/[D]**, magnitudes **[U]**; `pmu_st0`'s behaviour **[U]** (T.02.207-W); rules **WORKING**.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020607-1 | Every mux value other than GPIO enables the pad's output for that function on most pins; a wrong iomux write (software bug, stray write, bit flip in a GRF write) can create two drivers on one net | [V] | TRM-RKNanoD-1.0 GRF_GPIOxx_IOMUX |
| F.020607-2 | Every EBC, SPI and spare-PWM pin function lands on a pin the AP30 already uses: selecting one makes outputs fight external drivers | [V] [D] | TRM-RKNanoD-1.0 options table (A2.06.02) |
| F.020607-3 | The write mask limits a store to its enabled bits, so a correct driver cannot disturb other pins by accident, but a stray write can still reach the power and audio pins, so they have one owner | [V] [D] | TRM-RKNanoD-1.0 |
| F.020607-4 | GPIO2_6 (POWERHOLD) mux alternatives: 01 I2C2C SDA (open drain, idle = released), 10 JTAG0 TRST (input: pad undriven), 11 `pmu_st0` (undocumented; DS name "POWERHOLD"). With the pad pull-down on, the regulator enable falls to (PLAYON ∨ VBUS): **on battery with the key released the player switches off within the rail's hold-up time** | [D] [U] | DS-RKNanoD-1.8 pad table (pull "down"; GPIO2_A6 function 3 named POWERHOLD) · NOTES:hardware (the vendor board's diode-OR) |
| F.020607-5 | I2C2 route C puts I2C2's SCL/SDA on GPIO2_5/2_6: muxing it takes POWERHOLD (and PLAYON) away | [V] | TRM-RKNanoD-1.0 IOMUX options |

### 2.1 Pins and their one function
The used pins fall into classes: power (POWERHOLD, PLAYON, the charger status), audio enables (mute, amplifier, DAC supply, source select),
storage (the SD-NAND and card pins), the USB switch, the inputs with external drivers, and the display bus. Each has one correct function
at a time (GPIO for the power, audio and input pins; the storage, display, I2S, I2C or UART function for the buses) and one owner, in the pin table
of [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md); any other function drives a net the board already drives, or releases a pin
to its pull (D1-D3).



## 3. Derivation
**D1. Why an iomux store is worse than a GPIO store.** A stray DR/DDR store changes a level the pin's owner chose; a stray IOMUX
store hands the pad to a block that was never set up for it: its output level is whatever that block's reset or running state is (a running
PWM, a clocking I2S, an EBC strobe), so the pin may toggle at a clock rate instead of sitting at a wrong level. For control lines (mute, amp,
source, DAC power, USB switch) a toggling line is the worst case: each edge is a pop or a USB flip [D].

**D2. Which values are inputs and therefore release the pin.** On a safety output held by its GPIO, a function
whose pad direction is *input* (JTG0_TRST on GPIO2_6, JTG0_TDI on GPIO2_4, I2S1A_SDI on GPIO1_4, UART2A_CTS on GPIO0_12) makes the pad
undriven: the line falls to its pull (pad pull-down / -up or board pull) — for POWERHOLD that is the power-off level. An open-drain function
(I2C2C_SDA) releases it too. So "input-type" functions on safety outputs are as bad as output-type ones [D].

**D3. Why CLK_OBS on GPIO2_3 is singled out.** STAT is open drain: the charger only pulls low. CLK_OBS is a push-pull clock output;
during every low phase of STAT the SoC's high half-cycle fights the charger's NMOS; the contention current is bounded only by the two output
resistances (not given in either datasheet, [U]); the pin also stops being readable as a charge indicator [D].

## 4. Hardware constraints
Forced by the facts above; no design choices. Each row names the document that applies it (column "applied in").

| R-id | Constraint | Trace | Cost to follow | Cost of breaking it | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.020607-1 | The power and audio pins' IOMUX and pull fields decide power-off, unmuted audio and the USB switch position: any store to them outside the pin service changes those states at once | D1; F.020607-3 | 0 at run time · builder field check [D] | power-off, unmuted audio, USB flip | SETTLED (forced by F.020607-1..-5, D1-D3) | C1.01.04 pins; B5.01.10 door op 10; C13 builder check |
| R.020607-2 | GPIO2_3, GPIO2_5 and GPIO2_6 stay GPIO (charger status input, PLAYON, POWERHOLD): any other function drives against the charger output or releases PLAYON or POWERHOLD | D2, D3; F.020607-4/-5 | 0 [D] | contention on STAT; power-off; dead power key | SETTLED (forced by F.020607-1..-5, D1-D3) | B3.02.04; B5.01.10 (refused functions) |
| R.020607-3 | EBC, SPI, spare PWM (1-4) and CLK_OBS outputs selected on a used pin fight the external driver on that pin | F.020607-2 | 0 [D] | outputs fighting external drivers on used pins | SETTLED (forced by F.020607-1..-5, D1-D3) | C1.01.21 reasons unused blocks; B3.02.05 |
| R.020607-4 | A stray mux store leaves no trace but the register contents (A2.06.01 R.020601-6) | A2.06.01 R.020601-6 | ≈ 20 cycles per register per audit pass (4-5 registers) [D] | a stray mux undetected | SETTLED (forced by F.020607-1..-5, D1-D3) | C10.05.03 configuration scrubbing |
| R.020607-5 | `i2s1_sel` and the GPIO0A mux together can put I2S1 on the NAND pads: two writers of those fields can drive the storage bus | D1 | 0 [D] | I2S1 drives the NAND bus | SETTLED (forced by F.020607-1..-5, D1-D3) | B5.00.03 (one owner: storage for GPIO0A, audio for i2s1_sel) |

GPIO2_6's iomux (never-touch after boot) has its rule home in [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md).



## 5. Edge cases
| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.020607-1 | An output pin whose net is also driven by another chip after a mode change (GPIO0_12 / GPIO0_14 vs the ALC5686 side) | none known: the ALC5686 has no control link to these lines [V ALC5686 DS: no reset/enable pin] | — |
| E.020607-2 | A pin left as output into an unpowered chip (UART1A into the BT chip, I2S/I2C into an unpowered DAC) | current through the chip's ESD diodes ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) D1, [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md) D4) | — |
| E.020607-3 | GPIO2_6 mux 11 (`pmu_st0`) in normal mode | unknown level: could hold power in hardware (the DS name suggests it) or drop it | T.02.207-W |
| E.020607-4 | Debug probe on GPIO2_14/15 while GPIO2_15 is the panel reset output | probe TCK fights the GPIO driver (series resistors normally limit it) | — |



## 6. Optimisations
| O-id | Change | Gain | Cost | Confidence | Prerequisite | Used by (B/C home, disposition) |
|---|---|---|---|---|---|---|
| O.020607-1 | None: mux hazards are prevented, not optimised. The builder's field check (R.020607-1) costs nothing at run time; the idle re-assert costs ~20 cycles per register | — | — | — | — | — (prevention, not an optimisation) |



## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020607-1 | SD NAND contents | wrong NAND pin mux mid-command | MSHC errors; file-system checks | storage retry; torn-write recovery (C6.00.01 The storage stack: from charge in a cell to the stores) | R.020607-1, -5; storage owns the pins |
| C.020607-2 | power state | the POWERHOLD pin taken from the GPIO | after the fact only | restart by key | R.020607-2/-3 |
| C.020607-3 | audio / USB / power pin state | corrupted GRF write (software bug, glitch): mute or unmute, power cut, USB switch swap, two drivers on a net | periodic check (e.g. every second, ~20 APB reads) that the board pins' mux/pull/DR/DDR equal the expected table; repair and count on mismatch; ≈ 1-2 µs per check at 50 MHz APB | rewrite from the table | R.020607-4 |

## 8. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What does `pmu_st0` (GPIO2_6 mux 11) drive in normal mode? — **device write test, cable in** (VBUS holds power): set mux 11, pull the cable 1 s later | T.02.207-W | player stays on (PMU drives POWERHOLD high in normal mode) | player off: pmu_st0 is low in normal mode | E.020607-3; whether the PMU could own power-hold in hardware (a future sleep design) |
| Contention magnitudes (SoC output resistance) | none: DS V1.8 gives no IOH/IOL; a bench measurement needs a meter | tens of mA | — | only the size of the contention current (not a rule) |



## 9. Cross-links
- Up: [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) (mux options), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) (pin roles and safe states), [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md) (domains, back-powering), A2.00.10 Registers with whole-chip effects.
- Down: C10.05.03 Configuration scrubbing
  (configuration scrubbing), C12.01.01 Build-time invariants: the catalogue (B1-B17), what the builder checks today, and its gaps (builder checks), C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode (never-touch pins in DAC mode).
- Sideways: C1.01.21 Unused blocks: the keep-off policy and the reasons (unused blocks policy: EBC, SPI, PWM1 gated), [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) (EBC hidden master), [A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30](../16-spi/01-block-and-why-unused.md) (SPI unused),
  [A2.12.03 Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off](../12-pwm/03-spare-channels.md) (spare PWM channels), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) (force_jtag on JTAG0 pads).

## 10. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T40.
