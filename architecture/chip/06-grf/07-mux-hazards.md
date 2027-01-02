# A2.06.07 GRF: mux values that fight external drivers or take a safety pin away

> A2.06.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** which IOMUX values on the AP30's used pins create two drivers on one net, take a power or audio pin away from its GPIO, or
hand the storage bus to another controller, and how is each prevented? **Answer:** every non-GPIO function of a pad enables that function's
output on most pins, so a wrong IOMUX store makes the SoC drive a net the board already drives or expects undriven. Every EBC, SPI and spare-PWM
function, and CLK_OBS, lands on a pin the AP30 already uses. The worst: **GPIO2_6 (POWERHOLD) ≠ 00** switches the player off on battery;
**GPIO2_5 (PLAYON) ≠ 00** drives the key / regulator-enable node or kills the power key (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); **GPIO2_3 ≠ 00** fights the charger's open-drain STAT;
audio enables muxed to PWM/I2S/EBC toggle the mute, amp or source lines (unmuted bursts); the SD-NAND pins muxed to I2S1B/UART2C/SFC/I2C0C
cut or corrupt a command; GPIO0_14 muxed away flips USB between the SoC and the ALC5686. The write mask keeps *correct* drivers from touching each
other's pins; nothing keeps *any* code with GRF access from these values (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**), so one owner and checked addresses keep a stray write away. Rule: power and audio pin fields written only by one board module at boot
and in explicit mode switches; builder-checked field list; only the intended function in a product image; idle read-back. Facts
**[V]/[D]**, magnitudes **[U]**; `pmu_st0`'s behaviour **[U]** (T.02.207-W); rules **WORKING**.

> ⚠ **Can make the player unusable until reset:** with PLAYON's pin given another function the Power key is dead to software and the SoC may drive the key node. Holding Power for about 8 s normally cuts the power and restarts the player; whether the 8 s reset still works then is not known.


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020607-1 | Every mux value other than GPIO enables the pad's output for that function on most pins; a wrong iomux write (software bug, stray write, bit flip in a GRF write) can create two drivers on one net | [V] | TRM-RKNanoD-1.0 GRF_GPIOxx_IOMUX |
| F.020607-2 | Every EBC, SPI and spare-PWM pin function lands on a pin the AP30 already uses: selecting one makes outputs fight external drivers | [V] [D] | TRM-RKNanoD-1.0 options table (A2.06.02) |
| F.020607-3 | The write mask limits a store to its enabled bits, so a correct driver cannot disturb other pins by accident, but any code with GRF access can reconfigure the power and audio pins (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**), so they have one owner | [V] [D] | TRM-RKNanoD-1.0 |
| F.020607-4 | GPIO2_6 (POWERHOLD) mux alternatives: 01 I2C2C SDA (open drain, idle = released), 10 JTAG0 TRST (input: pad undriven), 11 `pmu_st0` (undocumented; DS name "POWERHOLD"). With the pad pull-down on, the regulator enable falls to (PLAYON ∨ VBUS): **on battery with the key released the player switches off within the rail's hold-up time** | [D] [U] | DS-RKNanoD-1.8 pad table (pull "down"; GPIO2_A6 function 3 named POWERHOLD) · NOTES:hardware (the vendor board's diode-OR) |
| F.020607-5 | I2C2 route C puts I2C2's SCL/SDA on GPIO2_5/2_6: muxing it takes POWERHOLD (and PLAYON) away | [V] | TRM-RKNanoD-1.0 IOMUX options |
| F.020607-6 | A POWERHOLD store (through GPIO2 DR) powers the player off 0.12 s after an app's store — measured **in the emulator**, not on the device (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | [E] | MUNIX's app-security study (emulator runs) |
| F.020607-7 | VOP output while its pins are not in the LCD function gives a frozen screen (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) | [E] | MUNIX's app-security study |

### 2.1 Hazard table (every used pin with a dangerous mux value)
Merged from two research tables (register-level effect, recoverability, detection, defence; electrical result, severity).

The used pins fall into classes: power (POWERHOLD, PLAYON, the charger status), audio enables (mute, amplifier, DAC supply, source select),
storage (the SD-NAND and card pins), the USB switch, the inputs with external drivers, and the display bus. Each has one correct function
at a time (GPIO for the power, audio and input pins; the storage, display, I2S, I2C or UART function for the buses) and one owner, in the pin table
of [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md); any other function drives a net the board already drives, or releases a pin
to its pull (D1-D3).

| Pin (board role) | Dangerous mux values | Electrical / system result | Recoverable? | Detection | Severity | Defence, cost |
|---|---|---|---|---|---|---|
| GPIO2_6 (POWERHOLD), GPIO2A_IOMUX[13:12] ≠ 00 | 01 I2C2C_SDA (open drain low), 10 JTG0_TRST (input), 11 PMU_ST0 | the pin stops driving high: **power drops on battery** (F.020607-4) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | no (power loss); restart by the key | after the fact: a boot without a clean-shutdown record | **critical** | kernel-only GRF; builder check that no store's mask covers bits 13:12 of 0x040 except the board's boot write; periodic re-assert of 0x3000_0000 (1 store, ~20 cycles) |
| GPIO2_5 (PLAYON, key input, enable OR), GPIO2A_IOMUX[11:10] ≠ 00 | 01 I2C2C_SCL, 10 JTG0_TDO, 11 PMU_ST1 | SoC drives the key node: a high holds power on / reads as a key press; a low fights the key; or PLAYON no longer reaches GPIO2's input: the power key is dead to software (whether the external 8 s reset still works then is not known) **app from storage: not reachable · native app built into the image: MUNIX, not fixed** | yes | power key never seen; power-off fails | high | power owner only; never a non-GPIO function in a product image |
| GPIO2_3 (charger STAT, open drain low while charging) | 01 PWM1, **10 CLK_OBS**, 11 EBC_GDPWR1 | SoC drives high against the charger's NMOS pulling low: contention current limited only by the two drivers (mA-scale, unknown); heat in two dies, wrong charge display | yes by software; damage possible ⚠ **Can make the player unusable for good:** a clock or output driven against the charger's status output can damage that output or the pad. | charge display wrong | high | never select these (R.020607-2) |
| GPIO2_4 (backlight) | 10 JTG0_TDI (input), 11 PMU_ST2 | backlight off or driven by PMU state | yes | dark screen | low | display owner |
| GPIO2_2 (DAC power), GPIO2A[5:4] | 01 PWM2, 10 EBC_GDPWR2, 11 PMU_ST3 | DAC supply toggled by a PWM or PMU state: brown-out cycles of the DAC; possible pops | yes | heard; DAC I2C status | high | audio owner; mute-first order ([A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) D4) |
| GPIO2_1 (mute, C-2), GPIO2A[3:2] | 01 PWM3, 10 I2C2A_SCL, 11 EBC_SDCE0 | mute line toggled: **unmuted bursts at the DAC's current volume** | yes | heard; no SoC-side detection | high (hearing) | audio owner |
| GPIO1_4 (amp enable), GPIO1A[9:8] | 01 I2S1A_SDI (input), 10 UART1B_RTS, 11 EBC_SDCE4 | amp enable floats (input) or toggles: pops, buzz, unmuted output | yes | heard | high | audio owner |
| GPIO0_12 (source select), GPIO0B[9:8] | 01 UART2A_CTS (input), 10 I2S0_SDO, 11 EBC_SDCLK | source switching at a clock rate into the amp | yes | heard | high (audio) | audio owner |
| GPIO0_14 (USB switch), GPIO0B[13:12] (or GPIO0 DR/DDR bit 14) | 01 UART2A_TX, 10 I2S0_LRCK, 11 EBC_GDSP | switch select toggles or moves: USB lines flip between the two chips; MSC and loader USB disappear; **the pin function (GRF) is kept across every warm reset tried, the watchdog included [M REC:T40], and GPIO0 keeps its state across glb / SYSRESETREQ [V / D], so a wrong select or level reaches the loader: its Rockusb is unreachable until a power-on reset** [D] (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | yes, by the 8 s reset (power-on class) | VBUS present but no USB bus reset for > 1 s | high (USB, recovery) | owner = USB service; boot re-asserts out 1; `rk_reboot` asserts it before SYSRESETREQ (2 stores); the DAC-mode exception |
| GPIO2_7 (BT enable), GPIO2A[15:14] = 01 | 01 PMU_IDLE | BT power follows the PMU's idle signal (DS V1.8 pad table: GPIO2_A7 function PMU_IDLE): the module may power up or down with the PMU's idle state instead of its enable (and be back-powered through low UART pins) [U on the signal's level] | yes | BT current, UART noise | low | bluetooth owner only (hazard also in A3.04.07 Bluetooth power) |
| GPIO2_12/13 (DAC I2C) | 01 UART0A, 10 JTAG1 | 3.3 V push-pull drive onto a 1.8 V bus ([A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md) D2): DAC VL pins over abs max if no translator; DAC unreachable; core B's DAP exposed | yes | I2C errors | high | never in products (R.020604-8) |
| GPIO2_16/17 (UART1A) | 10 I2C0B, 11 SPI1B | push-pull vs the BT chip's TX: contention | yes | BT not answering | medium | bluetooth owner |
| SD-NAND bus GPIO0_0-0_6 ≠ 01 | 10 I2S1B (0_0-0_4), SFC (0_5-0_10), 11 UART2C (0_1-0_4), I2C0C (0_5/0_6), JTAG1 (0_8-0_10) | NAND clock / command / data handed to GPIO or another controller: a transfer in flight is cut mid-command (CRC errors; a write torn inside the NAND's program operation); I2S1B / UART2C drive garbage onto the bus; if GPIO0_0 gates the NAND supply [U], a power cut to the NAND mid-program (FTL damage possible) | storage re-init; NAND damage possibly permanent | MSHC CRC / timeout errors | data loss on the internal storage | storage owns them; boot re-asserts; builder table |
| IOMUX_CON[13] i2s1_sel = 1 (B) together with GPIO0A = 10 | — | I2S1 drives the NAND pads (i2s1b on GPIO0_0-0_4) | as the row above | as above | as above | i2s1_sel owned by audio, fixed 0; GPIO0A owned by storage |
| IOMUX_CON routes (i2c1 ≠ 2, i2c0 ≠ 0, uart1 ≠ 0, i2s1 ≠ 0) | — | the peripheral's inputs come from other pins: DAC I2C reads fail (SDA from 1B2/2B0), BT RX from GPIO1_1 (I2S LRCK), I2S1 inputs from the NAND pins; output pins unaffected | yes (rewrite) | driver errors | medium | per-field owner; read-back after each set (1 load) |
| LCD pins GPIO0C / 0D / 0B[15:14] ≠ 01 | SPI0A, UART2B, I2C2B, I2S0_CLK, EBC | VOP output no longer reaches the panel: frozen screen (F.020607-7); other functions drive the panel bus | yes (re-mux) | the display driver cannot see it (no read-back from the panel) | medium | display owner; re-assert at screen-on |
| Any pull bit = 1 on an unbonded pin, or on a bonded floating pin | — | input buffer floats mid-rail: crowbar current, random toggling [D, CMOS physics; magnitude U] | yes | idle current above expectation | low | never write unbonded pull bits; keep pull on for unconnected bonded pins ([A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) R.020602-3/-4) |
| GPIO2_0 / 2_9 (wheel), GPIO2_8, GPIO2_10/11, GPIO0_11, 0_13 (inputs with external drivers) | any output function (PWM4, I2C2A, SPI0B, EBC …) | SoC output against a switch or an external pull: contention while the contact is closed | yes | input stuck | medium | input-only marks in the pin table ([A2.07.02 GPIO: the read-modify-write hazard and one owner per pin](../07-gpio/02-rmw-and-ownership.md)) |

**The five most dangerous, in order**: POWERHOLD mux and direction (row GPIO2_6 and [A2.07.01 GPIO0 / GPIO1 / GPIO2: banks, registers, data and direction](../07-gpio/01-banks.md)), `noc_remap` ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md)), the
USB recovery group (GPIO0_14 here, [A2.06.05 GRF: USB PHY trims, UTMI override, VBUS bits and the UART bypass](05-usb-phy-controls.md) force/bypass bits: they can disable the loader's own recovery if they survive a soft reset), the
SD NAND pin mux, the SRAM response cycles ([A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md)) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**.

> ⚠ **Can make the player unusable for good:** outputs driven against the charger's status driver or the Bluetooth chip, or 3.3 V onto the DAC's 1.8 V bus, can damage those pins for good, and a NAND supply cut mid-program can damage the internal flash.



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
| R.020607-2 | A non-GPIO function on GPIO2_3 (CLK_OBS, PWM1, EBC_GDPWR1) drives against the charger's open-drain STAT (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); a non-GPIO function on GPIO2_5 / GPIO2_6 (incl. I2C2 route C) releases PLAYON or POWERHOLD (power-off, dead power key) **app from storage: not reachable · native app built into the image: MUNIX, not fixed**: GPIO2_3, GPIO2_5 and GPIO2_6 stay GPIO (charger status input, PLAYON, POWERHOLD) | D2, D3; F.020607-4/-5 | 0 [D] | contention on STAT; power-off; dead power key ⚠ **Can make the player unusable for good:** a clock or output driven against the charger's status output can damage that output or the pad. ⚠ **Can make the player unusable until reset:** with PLAYON's pin taken the Power key is dead to software. Holding Power for about 8 s normally cuts the power and restarts the player; whether the 8 s reset still works then is not known. | SETTLED (forced by F.020607-1..-7, D1-D3) | B3.02.04; B5.01.10 (refused functions) |
| R.020607-3 | EBC, SPI, spare PWM (1-4) and CLK_OBS outputs selected on a used pin fight the external driver on that pin | F.020607-2 | 0 [D] | outputs fighting external drivers on used pins | SETTLED (forced by F.020607-1..-5, D1-D3) | C1.01.21 reasons unused blocks; B3.02.05 |
| R.020607-4 | A stray mux store leaves no trace but the register contents (A2.06.01 R.020601-6) | F.020607-6/-7; A2.06.01 R.020601-6 | ≈ 20 cycles per register per audit pass (4-5 registers) [D] | a stray mux undetected | SETTLED (forced by F.020607-1..-7, D1-D3) | C10.05.03 configuration scrubbing |
| R.020607-5 | `i2s1_sel` and the GPIO0A mux together can put I2S1 on the NAND pads: two writers of those fields can drive the storage bus | table row "IOMUX_CON[13]"; D1 | 0 [D] | I2S1 drives the NAND bus (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** I2S1 driving the NAND's lines can tear a program operation and damage the internal flash. | SETTLED (forced by F.020607-1..-7, D1-D3) | B5.00.03 (one owner: storage for GPIO0A, audio for i2s1_sel) |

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
| C.020607-2 | power state | the POWERHOLD pin taken from the GPIO (GPIO2_6 mux ≠ 00) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | after the fact only | restart by key | R.020607-2/-3 |
| C.020607-3 | audio / USB / power pin state | corrupted GRF write (software bug, glitch): mute or unmute, power cut, USB switch swap, two drivers on a net | periodic check (e.g. every second, ~20 APB reads) that the board pins' mux/pull/DR/DDR equal the expected table; repair and count on mismatch; ≈ 1-2 µs per check at 50 MHz APB | rewrite from the table | R.020607-4 |

## 8. Protection and security
* **Reach:** any code that can form a GRF address (native app, core-B code, a kernel bug) can select any value above; confined apps and VM
  modules cannot ([A2.06.01 GRF: register map and write masks](01-registers.md) § 8). Core B can reach the APB through the bridge, so core-B code is as dangerous as core-A code here; hence
  core B runs only trusted code and never writes the GRF (R.020601-5).
* **Harm classes reached:** P (power-off, supply harm: GPIO2_6, GPIO2_2, GPIO2_7; contention on GPIO2_3) — class P; H (hearing: GPIO2_1,
  GPIO1_4, GPIO0_12 toggled with the DAC at volume) — C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit; R (boot path: GPIO0_14 across a warm reset closes loader USB); lasting
  hardware harm from sustained contention [U magnitude] — C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good; F (NAND content, possibly permanent FTL damage) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**. ⚠ **Can make the player unusable for good:** sustained contention can damage the pins of the chips on those nets, and a torn NAND program can damage the internal flash's FTL.
* **Defence:** kernel-only GRF + builder field list (prevention); idle read-back (detection). **Not defensible:** a physical attacker shorting
  pins on the board (**hardware**: no software can fix it).

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| What does `pmu_st0` (GPIO2_6 mux 11) drive in normal mode? — **device write test, cable in** (VBUS holds power): set mux 11, pull the cable 1 s later | T.02.207-W | player stays on (PMU drives POWERHOLD high in normal mode) | player off: pmu_st0 is low in normal mode | E.020607-3; whether the PMU could own power-hold in hardware (a future sleep design) |
| Contention magnitudes (SoC output resistance) | none: DS V1.8 gives no IOH/IOL; a bench measurement needs a meter (an open decision on tools) | tens of mA | — | the severity column: only the size of the contention current (not a rule) |



## 10. Cross-links
- Up: [A2.06.02 GRF: pin multiplexer, route selects and pull resistors](02-pin-mux-and-pulls.md) (mux options), [A2.06.03 GRF: ownership and safe state of every bonded pin (56 pins)](03-pin-ownership-56-pins.md) (pin roles and safe states), [A2.06.06 IO power domains of the pads (PMU, IO0, IO1, IO2) and their electrical facts](06-io-domains.md) (domains, back-powering), [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md).
- Down: C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good (pins and lasting hardware harm), C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit (hearing), C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software (battery and power traps), C10.05.03 Configuration scrubbing
  (configuration scrubbing), C12.01.01 Build-time invariants: the catalogue (B1-B17), what the builder checks today, and its gaps (builder checks), C9.04.02 The never-touch pins GPIO0_14 and GPIO1_0: a scoped exception for USB DAC mode (never-touch pins in DAC mode).
- Sideways: C1.01.21 Unused blocks: the keep-off policy and the reasons (unused blocks policy: EBC, SPI, PWM1 gated), [A2.22.01 EBC: the e-paper controller as a hidden bus master](../22-ebc/01-hidden-master.md) (EBC hidden master), [A2.16.01 SPI0/SPI1: the block and why it stays off on the AP30](../16-spi/01-block-and-why-unused.md) (SPI unused),
  [A2.12.03 Spare PWM channels (PWM0 ch1-3, PWM1): why they stay off](../12-pwm/03-spare-channels.md) (spare PWM channels), [A2.06.04 GRF_INTER_CON0: force_jtag, noc_remap, SRAM response cycles, UART0/2 DMA select](04-inter-con0.md) (force_jtag on JTAG0 pads).

## 11. Sources
### Public sources
Source keys used in this document (titles, revisions and checksums in R3.00.15 source keys): TRM-RKNanoD-1.0, REC:T40, MUNIX's app-security study.
