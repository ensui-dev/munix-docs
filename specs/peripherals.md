# Peripherals: power, USB, Bluetooth, RTC, debug serial

> Public copy of the MUNIX specification. Facts carry provenance tags: [AP30] = observed in the stock firmware or on the device, [TRM] / [DS] = Rockchip / part datasheets, [SDK] = Rockchip SDK, [EM] = Snowsky Echo Mini, [?] = unconfirmed.

Status: draft (2026-11-23)
Sources: the AP30 documentation ([hardware](https://ap30.ensui.dev/hardware/): firmware pins, peripherals, board
specifics, Bluetooth link, board photos, test pads, EVK vs AP30; [firmware](https://ap30.ensui.dev/firmware/): OS
layer, power/battery/backlight/watchdog, message flags, persistent config, keys, debug output;
[guides](https://ap30.ensui.dev/guides/): recovery); user feedback (reviews, forums); TRM V1.0 ch4 GRF, ch5 PMU, ch12
Embedded SRAM, ch14 USB OTG, ch17 SAR-ADC, ch20 Watchdog, ch23 UART; the stock V1.7.8 image (start-up code and the
system, settings, playback and Bluetooth code) and the dumped loader stage C; EchoPod docs [EM]; NXP PCF8563 /
PCF85163 datasheets [WEB].

Tags: [SoC] true for every RKNanoD board · [board: AP30] this player's wiring and values · [AP30] read in the V1.7.8
image or measured on the device · [TRM] / [DS] Rockchip TRM / datasheet · [EVK] Rockchip reference board / SDK docs ·
[EM] Snowsky Echo Mini (other projects' findings, not checked on the AP30) · [WEB] public source · [?] inference.
References to stock-firmware code below are citations (where a fact was read), not an API to copy.

Other specs own: the clock tree and boot (`platform.md`), core A/B and the mailbox (`dualcore.md`), eMMC/SD
(`storage.md`), I2S/DAC/amp (`audio.md`), LCD/keys/wheel (`display_input.md`). This file touches those only where a
peripheral here depends on them.

---------------------------------------------------------------------------------------------------------------------

## 1. Power

### Summary
The AP30 has **no PMIC** [AP30 photo]: discrete regulators whose enable is a diode-OR of three signals, the power key
(PLAYON), a SoC-driven latch (POWERHOLD) and USB VBUS [EVK, matched on the AP30]. Whoever runs on the SoC must raise
POWERHOLD quickly after power-on and drop it to switch off; with VBUS present the board cannot switch itself off.
An external circuit resets the player ~8 s after Power is pressed, whatever the software does. The battery is read on
SARADC channel 0 through a 2:1 divider; the charger is a separate part that reports "full" on one GPIO. The stock
firmware never uses the PMU's low-power mode: "sleep" is backlight-off plus clock scaling. The watchdog is armed in
interrupt-then-reset mode. A flag in the persistent settings detects unclean shutdowns.

### [SoC] hardware
**Power domains [TRM ch5.2]:**

| Voltage domain | Power domain | Contents |
|---|---|---|
| VD_PMU | PD_PMU | PMU, GRF, **GPIO2 bank**, PMU SRAM (64 KiB at 0x03090000) [TRM ch5 table 5-1, ch12 table 12-1] |
| VD_LOGIC | PD_HIGH | core B ("core 1"), HIFIACC, HIGHRAM0/1 (0x01000000-0x0105ffff) |
| VD_LOGIC | PD_LOGIC | system core, SYSRAM0/1, ROM, all other peripherals |

Consequence: the power key (PLAYON) and the power latch (POWERHOLD) are GPIO2 pins, so they stay valid while
VD_LOGIC is powered down; GPIO2 is also the **only wake-up source** of the low-power mode [TRM ch5.3.3].

**PMU registers (base 0x50020000) [TRM ch5.4]:**

| Offset | Register | Use |
|---|---|---|
| 0x00 / 0x04 / 0x08 | WAKEUP_CFG0/1/2 | CFG0 bit1 = GPIO-interrupt wake enable; CFG1 = per-pin posedge wake (bytes = GPIO2 A/B/C/D); CFG2 = per-pin negedge wake |
| 0x0c | PWRDN_CON | bit1 `pd_high_pwrdwn_en`: 1 = power down PD_HIGH (core B + HIGHRAM) |
| 0x10 | PWRDN_ST | bit1 PD_HIGH state, bit0 VD_LOGIC state |
| 0x14 | PWRMODE_CON | bit0 enter power mode; bit1 global IRQ disable during the flow; bit2 power down VD_LOGIC; bit3 switch to low-frequency clock (24M divider or PVTM); bit5 PMU IRQ enable; bit6 oscillator power down; bit7 PLL power down |
| 0x1c / 0x20 / 0x24 / 0x2c | OSC_CNT, VD_LOGIC PWRDWN/PWRUP_CNT, PLLLOCK_CNT | stabilisation counters (reset 0x5dc0 = 24000 cycles) |
| 0x28 | SOFT_CON | low-clock select (24M div / PVTM), oscillator power down (write mask in the high half) |
| 0x40-0x4c | SYS_REG0-3 | scratch registers that survive a soft reset; SYS_REG3 = boot-mode marker (§ 2, loader) |

Low-power flow [TRM ch5.3.2]: normal → (optional) clock to low frequency → (optional) VD_LOGIC off → wait for a GPIO2
wake event → wait for the 24 MHz oscillator → clock back to 24 MHz → VD_LOGIC on.

**Watchdog (DesignWare WDT, base 0x40120000, IRQ 8 = vector 0x18) [TRM ch20]:** counter clocked by pclk, counts down
from a range value; `WDT_CR` bit0 enable, bit1 response mode (0 = reset at first timeout, 1 = interrupt first, reset
at the second timeout unless cleared), bits 4:2 reset pulse length (2…256 pclk); `WDT_TORR` bits 3:0 select the range
`2^(16+n) − 1` cycles (n = 0…15); kick = write 0x76 to `WDT_CRR` (+0x0c); interrupt cleared by reading `WDT_EOI` or by
kicking. CRU: pclk_wdt gate id 0x8f, wdt soft reset id 0x1f [AP30 ids, TRM ch3 names].

**SAR-ADC (base 0x400d0000, IRQ 20) [TRM ch17]:** 8 channels, 10 bit, ≤ 100 kS/s at ≤ 1 MHz ADC clock, single-sample
mode. Registers: DATA +0 (bits 9:0), STAS +4 (bit0 busy), CTRL +8. **CTRL bit layout per TRM:** bits 2:0 channel,
bit3 power-up (and reset), bit4 start of conversion, bit5 IRQ enable, bit6 IRQ status (write 0 to clear). (A note
taken from the Echo Mini study [EM] lists start = bit3, power = bit4, IRQ enable = bit6; the TRM order above
should win, check against the AP30 driver before relying on either [?].) Reference: internal 2.5 V source,
`GRF_VREF_CON` (GRF +0xcc): bit0 power-down, bits 3:1 trim 2.4-2.6 V (reset 0b100 = 2.5 V), bits 6:4 band-gap select
[TRM ch17.4.2].

**Backlight PWM:** PWM0 block at 0x400f0000 (PWM1 at 0x40100000); CRU pclk_pwm0 id 0x90, reset id 0x17 [AP30 ids].
Register-level PWM behaviour belongs in `display_input.md` [?: not yet written].

**VBUS sense [TRM ch4]:** `GRF_SOC_USB_STATUS` (GRF 0x50010000 + 0xe8): bit0 `utmiotg_vbusvalid`, bit1
`utmisrp_bvalid` (B-session valid), bit2 `utmiotg_avalid`, bit3 `utmisrp_sessend`. Both the loader and the firmware
use **bit 1** as "USB power present" [AP30].

### [board: AP30]
| Signal | Pin (LFBGA121 ball) | Direction / level | Source |
|---|---|---|---|
| Power key = **PLAYON** | GPIO2_5 (A2), alt. I2C2C_SCL / JTG0_TDO | input, no pull; key pressed drives the regulator enable directly | [AP30 stock pin set-up, key reading], [EVK Sch22 p.8] |
| **POWERHOLD** | GPIO2_6 (A1) | output, 1 = keep power, 0 = release | [AP30], loader sets it first [AP30] |
| VBUS | (USB PHY) | GRF bit above | [AP30] |
| Backlight | GPIO2_4 (A3) → PWM0 channel 0 | 15 kHz, duty 85/80/70/60/40/95 % for brightness 0-5 (in that index order); boot parks it as GPIO low (dark) | [AP30 stock backlight code and duty table] |
| Battery voltage | SARADC ch0 | 2:1 divider (200k/200k on the EVK) | [AP30 stock battery service], [EVK Sch22 p.8] |
| Charger "full" | GPIO2_3 (B1) | input with pull, high = full; **measured: 0 with USB in (charging), 1 with no cable**, changing in the same ms as the USB status bits | [AP30], [measured, munix M5 2026-11-29] |
| Charge control [?] | GPIO1_0 (G1, also I2S1A_CLK) | output; driven high when a charger/host is attached, held low in USB DAC mode | [AP30 stock charge start, USB-mode enter/exit]; role [?] |
| Battery NTC | battery pad `NTC` (white wire) | not read by any firmware ADC channel | [AP30 photo], [AP30: only ch0/ch1 used] |

* **Battery:** 1200 mAh, 3.8 V nominal, 4.56 Wh Li-po (`923033`), soldered to pads BAT+/BAT-/NTC, with its own
  protection PCB [AP30 photo].
* **Charger IC: likely the part** marked `70562B`, right behind the battery pads: a Southchip SC70562B-class
  linear charger (B = 4.35 V float, 800 mA, battery NTC, input-voltage limit) [WEB datasheet; identification ?, medium:
  the datasheet lists only a DFN2x2-8 package, the part on the board has eight gull-wing leads]. `DP1 165` (leadless, with
  a molded inductor beside it, side A right edge) is then another power part [?]. Reviewers measure about
  1 h to full on a fast charger and 3-4 h from a PC USB-A port [WEB reviews],
  which fits a charge current of 0.8 to 1 A that the charger sets itself [?].
* **NTC:** since the firmware reads only ADC ch0 (battery) and ch1 (keys), the NTC wire most likely goes to the charger's
  temperature input, so battery-temperature protection is in hardware [?].
* **Long-press reset:** external circuit, not the SoC and not the firmware. It fires **~8 s** after Power is pressed
  and **repeats about every 10.5 s** while Power stays held, with the loader or the firmware running; it clears
  `PMU_SYS_REG3`, so it is a power-on-class reset [AP30, measured 2026-11-18]. The
  part that implements it is not identified [?]. The EVK has no such timer [EVK].
* **Power key location:** no tact switch for Power on the board edges; reviewers say a press-and-hold of the volume
  wheel is Power, which suggests a push switch inside the ALPS encoder [AP30 photo + WEB; ?].

### Behaviour

**1.1 Power-on.**
1. Power key pressed → PLAYON high → regulators on → MaskROM → IDB loader [EVK + AP30].
2. The loader drives POWERHOLD high at the very start of its `main`, before anything else; from then on the key can be
   released [AP30].
3. Plugging USB power also powers the board (VBUS in the diode-OR), so a VBUS insertion with the player off boots it
   [EVK + AP30].
4. The firmware's pin setup sets POWERHOLD high again, parks the Bluetooth module (§ 3) and the backlight pin low,
   and sets the USB switch to the RKNanoD (§ 2) [AP30 stock pin set-up]. (So the firmware does re-assert POWERHOLD,
   even though the loader has already set it.)
5. **Boot battery check:** 18 ADC samples on ch0, the first 10 discarded, averaged; if VBUS is absent and the result is
   **≤ 3299 mV**, the firmware waits 200 ms and drops POWERHOLD (off) [AP30 stock boot battery check].
6. **Boot target:** VBUS present at boot → the charge screen (task 12) instead of the main menu
   [AP30 stock start-up code].
7. The firmware also holds an unused check against a RAM marker `"NanoCRebootFlag"` at 0x0309fff0, the top 16 bytes
   of PMU SRAM, which survive a soft reset. Its rule (power off when booted with no VBUS, Power read active, and no
   marker) is never called in V1.7.8 [AP30]. The reboot path writes that marker [AP30 stock reboot path].

**1.2 Power-off.**
Triggers: Power held **> 200 key ticks = 2 s** (key ticks are 10 ms) [AP30]; the low-battery
popup (§ 1.4) 3 s after it opens; the idle auto-off timer (off / 1 / 5 / 10 min, held during playback) and the sleep
timer (off / 10 / 15 / 30 / 60 / 120 min) [AP30]. All raise one power-off request (msg 0x1a).
Required sequence (own words, from the stock power-off service and power-down path, [AP30]):
1. Stop the background services.
2. Power the Bluetooth module down and drive its UART pins low (§ 3.4).
3. **If VBUS is present: do not switch off.** Go to the charge screen instead; with VBUS in the diode-OR, releasing
   POWERHOLD would not cut power anyway.
4. Save settings with the clean-shutdown mark (§ 1.7).
5. Mute the DAC (GPIO2_1 high), show the goodbye image for about 0.5 s (10 × 50 ms, watchdog kicked).
6. Backlight off, LCD standby, ADC stop, watchdog interrupt off and watchdog stop, shut the storage drivers down.
7. Wait 1 s, then POWERHOLD = 0.
8. If the code is still running, something else is holding power: Power still pressed (PLAYON) or VBUS. Wait until
   Power is released; if Power is then pressed again for more than about 10 polls of 10 ms, reboot.
Device observations: holding Power while on gives the goodbye screen and then a boot; holding it
*through* the restart ends in the ~8 s hardware reset without a goodbye screen. Step 8 plus PLAYON keeping the board
alive while the key is down fit both [?: exact sequence of events not traced on the device].

**1.3 Battery measurement [AP30 stock battery service].**
* `mV = raw × 5000 / 1024` (2.5 V reference × 2:1 divider); the ADC runs round-robin over its channels from the
  10 ms key tick, the battery service consumes each new ch0 sample.
* Level 0-4 from the thresholds **3450 / 3540 / 3666 / 3774 / 3964 mV**: level = (number of thresholds ≤ mV) − 1,
  clamped at 0; above 3964 mV → 4 [AP30 stock battery threshold table].
* While charging, the reading is inflated by the charge current: the stock UI animates the level instead of showing
  it, and when the charger goes away it re-averages 10 fresh samples and recomputes the level at once [AP30].
* A level change raises msg 0x1e (status-bar redraw) [AP30].
* [EM] EchoPod also shuts down below 3450 mV (EchoPod hardware notes).

**1.4 Low battery.** Below 3450 mV for **21 consecutive samples** → low-battery popup (LOWPOWER image), keys ignored,
power-off request 3 s later [AP30].
MUNIX [design, munix services/power/battery.c]: warning after 10 s below 3550 mV, power-off after
20 s below 3450 mV (or 2 s below 3350 mV), nothing decided on USB power (the charge current inflates the reading) and
3 s of settling after the cable goes, boot refused below 3300 mV; stock's cut-off kept until a rundown on the device
measures the cell's curve.

**1.5 Charging state.** States: 0 not charging, 1 charging, 2 full.
* "Charger present" = VBUS seen and the USB detection timed out without a host (charger only), or a USB session is
  active (§ 2.4) [AP30].
* On charger attach the firmware drives GPIO1_0 high (unless USB DAC mode suppresses it, § 2.5) and resets the
  full-detection counter [AP30].
* **Full:** GPIO2_3 sampled every 5 s; more than 20 consecutive high samples (≈ 100 s) → state 2 [AP30].
* No charge-current or termination control in firmware: the charge-current setter only stores a value, and the two
  charge hooks are empty [AP30, SDK].

**1.6 Backlight and idle [AP30 stock backlight code].**
* Auto-off after 15 / 30 / 60 / 180 / 300 / 1800 s of no activity (or never), chosen in settings; any key or UI activity
  restarts the timer (67 callers). A short Power press also turns the backlight off and engages the key lock
  (one flag for both).
* Screens that must stay lit (games, BT Music) "hold" the auto-off.
* Backlight off = stop PWM0 channel 0; on = start it with the configured duty.

**1.7 Clean-shutdown flag and library rebuild [AP30; see the [firmware](https://ap30.ensui.dev/firmware/) section, persistent config].**
* The persistent settings block (0x2f5 bytes, CRC-8 poly 0x1d init 0x0f, written through a 0x800-byte buffer to the
  reserved area) holds a u32 clean-shutdown mark: **0x55aa = clean shutdown**.
* The power-off path saves with the mark set. At boot the settings loader checks it: anything other than 0x55aa
  sets "library dirty". It then writes the block back at once with the mark cleared, so the next boot
  catches any unclean stop.
* The library task sees "dirty" and rebuilds ("Updating Library…", ~480 ms, measured on the device); the
  rebuild ends by saving with the mark cleared.
* Other "dirty" sources: a disk format, a File Transfer session with host writes, some UI paths.
* Requirement for a FOSS firmware: keep a "clean shutdown" marker in persistent storage, clear it early at boot, set it
  last before POWERHOLD drops. A hardware long-press reset or a battery pull then shows up as an unclean stop.

**1.8 Sleep and low-power modes.**
* **Stock firmware: no PMU low-power mode.** Its only PMU accesses are `PWRDN_CON` (PD_HIGH) and the `SYS_REG3` marker
  write [AP30: no write to PWRMODE_CON / WAKEUP_CFG*].
* Idle = backlight off and key lock while the main loop keeps running; core B and HIGHRAM are powered down when no
  decoder runs (PD_HIGH powered down at boot and in the core-B power-down path) [AP30].
* **Clock scaling ("FREQ") [AP30].** Each subsystem enters or leaves a numbered module (0-35).
  * The requirements of all active modules are **summed** per clock target (six targets).
  * Floor 96 MHz on the first four targets, unless module 0 is active alone (a low-power profile).
  * Caps 450 / 200 / 200 / 75 MHz on the first four and 450 MHz on the other two.
  * Before a change the firmware syncs with core B over the mailbox, suspends DMA channels 0-4, then re-times SysTick
    to stay at 10 ms.
  * The table values and target names belong in `platform.md` [?: table not decoded here].
* **PMU SRAM (64 KiB, PD_PMU):** survives soft resets and VD_LOGIC power-down [TRM ch12, EM], but **not a power-off**: after POWERHOLD was dropped and the board went off, the next boot found a record written just before it gone [measured, munix M5b 2026-11-29, two power-offs]. A clean-shutdown mark must go to flash (as stock: the settings save) or the RTC. The stock firmware uses
  it as ordinary memory: overlay code windows reach 0x0309f7cc, and the reboot marker sits at 0x0309fff0 [AP30].
  The loader's stack starts just below it (SP 0x03090000) [AP30].
* **What a FOSS firmware could add [TRM + ?].** A real standby:
  * PWRMODE_CON with wake on GPIO2: the Power key GPIO2_5 and the wheel phases GPIO2_0 / GPIO2_9 are on GPIO2, so
    they can wake the chip. The ladder keys are ADC-only and cannot.
  * Keep the resume state in PMU SRAM.
  * Unknown: what the CPU executes when VD_LOGIC comes back (ROM reset or resume?) and the standby current of the
    rest of the board. The vendor claims 60 days standby [WEB, vendor spec list], which the
    stock firmware cannot reach with the CPU running, so it probably means "off" [?].

**1.9 Watchdog [AP30 stock watchdog code].**
* Armed in the start-up code: response mode = interrupt first, reset pulse 64 pclk (CR field 0b101), range 13 =
  0x1fffffff cycles. First timeout after `2^29 / f_pclk` seconds (≈ 10.7 s at 50 MHz, ≈ 22 s at 24 MHz; the real pclk
  depends on the FREQ profile [?]). The second timeout resets the chip.
* Kicked from 60 places, including long file-system loops and the UART receive loop.
* Its ISR does not clear the interrupt: it changes one GRF setting (`GRF_INTER_CON0` bit 0) and spins, so the next
  timeout resets.
* Reboot and power-down stop the watchdog first.
* A watchdog reset is not a "power-on-class" reset: `PMU_SYS_REG3` survives it, so the loader's boot markers still
  apply [TRM + AP30 loader; ?: not measured].

### Interfaces (proposed)
* `power_hold(bool)`, `power_off(void)` (runs § 1.2 and never returns), `power_vbus_present()`,
  `power_key_level()`.
* `battery_mv()`, `battery_level()` (0-4), `charge_state()` (none / charging / full), with events "level changed",
  "charger attached / removed", "full", "low battery".
* `backlight_set(level)`, `backlight_on/off()`, `idle_kick()`, `idle_hold(bool)`.
* `clk_request(module, on)`: summed-requirement clock manager; must sync with core B before a change.
* `wdt_start(range)`, `wdt_kick()`; `persist_clean_mark(set/clear)`.

### Constraints
* POWERHOLD must be high before the user releases Power (the loader already does this; a firmware that replaces the
  loader must do it within the key press).
* With VBUS present nothing can switch the board off: power-off must turn into a "charging" screen.
* While the board is in power-down, the UART pins to the unpowered Bluetooth module must be driven low (stock rule,
  presumably to avoid back-powering it [?]).
* The 8 s external reset cannot be disabled: any "hold Power" UI must finish well before 8 s (stock: 2 s).
* The watchdog ISR runs on core A only; long blocking work (flash, FS scans, the Bluetooth wait loop) must kick it.
* Battery readings during charge are not usable for the level without compensation.

### Open questions
| Question | How to answer |
|---|---|
| Charger IC part, its charge current, whether GPIO1_0 is its enable or current select | Continuity from GPIO1_0 (ball G1) and GPIO2_3 (B1) to the `DP1 165` / SOT-23 parts; measure charge current with a USB meter, with and without DAC mode |
| Where the NTC goes | Continuity from the `NTC` pad to the charger candidates (power off) |
| Which part makes the 8 s reset, and whether it cuts power or pulls reset | Scope POWERHOLD / the SoC reset ball during a long press; look for a reset IC near the power key path |
| pclk during normal operation (watchdog period) | Decode the FREQ table (`platform.md`); or measure: stop kicking in a test image and time the reset |
| ADC CTRL bit order (TRM vs EM note) | Check the register writes of the stock ADC tick and ADC interrupt code; the TRM order is the default |
| Behaviour of VD_LOGIC power-down (resume vector, what is lost) | TRM ch5 / ch7 CPU chapter; a bare-metal test with wake on GPIO2_5 and a pattern in PMU SRAM |
| Standby current, off current | Battery-side current measurement with the player on/idle/off |

### Provenance
POWERHOLD/PLAYON/VBUS diode-OR [EVK Sch22 p.8; AP30 pins and loader]; power domains, PMU registers, wake sources
[TRM ch5]; SRAM domains [TRM ch12]; watchdog fields [TRM ch20]; ADC and VREF [TRM ch17]; VBUS bit [TRM ch4 + AP30];
all thresholds, timings and sequences [AP30 stock code cited above]; 8 s reset
[AP30, measured]; battery and charger part markings [AP30 photo]; charge time [WEB reviews]; EchoPod 3450 mV [EM].

---------------------------------------------------------------------------------------------------------------------

## 2. USB

### Summary
The RKNanoD's USB 2.0 OTG controller is used only in **device** mode, in three ways:
* by the boot loader as the Rockusb "loader USB mode" (`2207:262d`), the recovery path;
* by the stock firmware as a two-LUN mass-storage device (`071b:3203`, "HIFI MP3"), with Rockchip vendor SCSI
  commands that reboot into loader or MaskROM mode;
* as a charger detector: VBUS without a host means "charge only".
**USB DAC mode is not the RKNanoD at all:** a Realtek ALC5686 USB-audio chip (`0bda:4a35`) takes over the USB data
lines through an analog switch, and the RKNanoD steps aside. That explains three user complaints: the wheel does
nothing in DAC mode, DAC mode does not charge, and DAC mode is limited to 24/48.

### [SoC] hardware
**USB OTG controller [TRM ch14]:**
* USB 2.0, high-speed / full-speed (low-speed in host mode), UTMI+ level 3 PHY (16-bit), base **0x60080000**, IRQ 5
  (vector 0x15) [AP30].
* Device mode: **EP0 + 3 endpoints, of which one periodic IN endpoint ≤ 64 bytes**. Host mode: 4 channels, one root
  port. No HNP/SRP. Data FIFO **308 × 35 bits** in total.
* The TRM says both "AHB slave only, no internal DMA" and "internal DMA logic" [TRM ch14.1.1 vs 14.2.1]; the
  stock driver works by CPU FIFO copies [AP30 stock USB driver] [?: DMA mode untested].
* The register layout is the DesignWare HS OTG (DWC2) family [AP30].
* PHY control in GRF: `GRF_USBPHY_CON0-11` (0x80-0xac), `GRF_UOC_CON0-2` (0xb0-0xb8; CON2 holds VBUS charge /
  discharge enables), status `GRF_SOC_USB_STATUS` (0xe8, § 1) [TRM ch4].
* CRU soft resets: usbphy id 0x01, usbglb id 0x02 [AP30 ids, TRM ch3 names].
* **UART bypass [TRM ch14.3]:** with the PHY in bypass mode the USB pads become UART0: transmit on D− (`uart0_sout`
  drives the D− transmitter); receive through the single-ended D+ line indicator (`uart0_sin`). The TRM table
  labels that indicator both "D−" and "DP"; check the pin by experiment.
  * To enter: OTG disable (`grf_uoc_con0[0]`), D+ pull-up off (OPMODE 01), PLL power-down in suspend (COMMONONN), PHY
    suspend, then BYPASSSEL (`grf_uoc_con0[2]`) and BYPASSDMEN (`grf_uoc_con0[1]`).
  * To leave: the reverse order.
  * The stock UART set-up calls this variant "UART0B" [AP30].
* **MaskROM:** `ROM[0x8c]` holds the ROM's USB-boot entry; calling it gives MaskROM Rockusb [AP30 stock reboot path, EM].

### [board: AP30]
| Item | Value | Source |
|---|---|---|
| Connector | USB-C, 16-pin receptacle on side B | [AP30 photo] |
| USB data switch | DPDT analog switch, 10-lead leadless part marked `7227` (WillSemi WAS7227Q / FSW7227 family) between the SoC and the ALC5686 | [AP30 photo; identification ?] |
| Switch select | **GPIO0_14** (A7, alt. UART2A_TX / I2S0_LRCK): **1 = USB to the RKNanoD** (boot default, File Transfer), **0 = USB to the Realtek** (DAC mode) | [AP30 stock pin set-up, USB-mode enter/exit; role ?] |
| Audio-path enable [?] | **GPIO1_4** (J1, alt. I2S1A_SDI): set **high when local playback starts and when DAC mode starts**, low when playback stops, in File Transfer and on DAC-mode exit | [AP30 stock playback start/stop, USB-mode code]. Because it follows *both* audio users, it is more likely the DAC/amp power or analog enable than the USB switch (an earlier guess was "USB data switch") [?] |
| Realtek enable/reset [?] | **GPIO0_12** (C6, alt. UART2A_CTS / I2S0_SDO): high 0.5 s after DAC mode starts; low on exit and at the start of local playback | [AP30]; alternative reading: the EVK's charge-current select line [EVK Sch22 p.8] |
| DAC mute | GPIO2_1: low (unmuted) in DAC mode, high on exit | [AP30] |
| Charge control [?] | GPIO1_0: held low in DAC mode (charging suppressed), raised again on exit if VBUS is present | [AP30] |
| Realtek chip | ALC5686 (QFN-48), own 24.000 MHz crystal; enumerates `0bda:4a35`, HS, bcdDevice 0.02, Manufacturer "Realtek", Product "AP30"; interfaces audio + HID (USB HID 1.11) | [AP30 photo, device dmesg 2026-11-18] |
| MSC identity | `071b:3203` ("Rockchip Media Player"), INQUIRY vendor `HIFI MP3`, product `USB MP3` (LUN 0 internal) / `SD` (LUN 1), rev `1.00`, high-speed | [AP30, measured] |
| Loader identity | `2207:262d`, high-speed; READ_CHIP_INFO "C262", READ_FLASH_ID "EMMC" | [AP30, measured] |

### Behaviour

**2.1 Attach detection [AP30].**
1. VBUS (GRF bit 1) is polled from the main loop and must be stable for 0.5 s (50 ticks).
2. Then the firmware starts the USB controller in "detect" mode and waits up to **3 s** for host activity.
   "Host activity" is a **bus suspend followed by a bus reset**, seen by the USB interrupt handler [AP30 V1.7.8;
   V1.8.3 behaves the same in ap30emu, 2026-12-20]:
   * Start: detect state = idle, PHY on, core soft reset, EP0 set up, soft-connect, IRQ 5 enabled; the start time is
     the 10 ms system tick.
   * **USBSusp (`GINTSTS` bit 11)** while idle: "suspend seen".
   * **USBRst (bit 12)**: a host if a suspend was seen before it, otherwise back to idle; the device address is
     cleared and IRQ 5 is masked in the NVIC, because the detection needs nothing further from the controller.
   * Resume, early suspend, enumeration done and SOF play no part in the decision.
   * The main loop checks the state: host seen → the mode menu. Otherwise, after **3 s** without a suspend → charger.
     Once a suspend was seen there is no timeout: the firmware waits for the reset (or the VBUS removal).
   * Nothing outside the controller takes part except the system tick (`GRF_SOC_USB_STATUS` gives VBUS only).
   * So a host must leave the bus idle after the device's pull-up long enough for the controller to report suspend
     (3 ms of idle; a real host's 100 ms connect debounce does that [USB 2.0 § 7.1.7.3, § 7.1.7.6]) and then reset
     it. A reset without the suspend before it ends as "charger" [inferred from the code]. IRQ 5 is unmasked again
     when the USB mode starts the device stack [AP30].
3. Host seen → USB task (task 11): the mode menu.
4. Timeout → **charger only**: charging starts (§ 1.5), no USB function.
5. VBUS removal ends the session (msg 10), restarts the idle power-off timer and clears the charger flags.

**2.2 Mode menu [AP30 stock USB mode menu].** "USB Mode": **File Transfer** (default) or **USB audio** (DAC mode).
Up/Down choose, A confirms, B means File Transfer; a timeout picks the current choice. B leaves the mode (to the main
menu); in File Transfer, Back twice within 1 s also leaves, and the library is then marked dirty.

**2.3 File Transfer = mass storage [AP30 stock USB driver and mass-storage class].**
* Bulk-only transport, SCSI, two LUNs (internal user volume, microSD).
* Sector jobs run from the main loop, not from the IRQ.
* Any host write marks the library dirty, so it is rebuilt after the session.
* **How the stock driver uses the controller** [AP30 V1.7.8: no write
  to the FIFO-size registers anywhere in the firmware; the same behaviour seen from V1.8.3 in ap30emu, 2026-12-20]:
  * It never writes `GRXFSIZ`, `GNPTXFSIZ` or `DIEPTXFn`: it relies on the FIFO sizes the controller has after reset.
  * Every IN write rebuilds `DIEPCTLn` from its max packet size, endpoint type and USBActEP, re-asserting the
    endpoint's current data toggle (SetD0PID or SetD1PID by DPID), then sets EPEna | CNAK. TxFNum is not kept,
    so the bulk IN endpoint (EP1) **shares transmit FIFO 0 with EP0** (the shared non-periodic FIFO).
  * Before each packet it polls `GNPTXSTS` until NPTxFSpcAvail ≥ the packet in words (EP0 also needs a free
    request-queue slot), at most 11 times 1 µs apart; then it gives up. A
    512-byte packet therefore needs **FIFO 0 at least 128 words deep after reset**, or File Transfer stalls.
  * Identity as an emulated host sees it [EMU, ap30emu 2026-12-20]: `071b:3203`, manufacturer and product strings
    "ROCK MP3", serial "USBV1.00"; bus-powered, 400 mA; bulk 0x81 / 0x01, 512 bytes; LUN 0 442368 blocks with a
    partition table (FAT32, type 0x0B, at block 64); LUN 1 "no medium" without a card. Choosing File Transfer
    drops the pull-up and reconnects about 0.18 s later, so the host enumerates again [EMU].
  * **Measured (munix M13a R1, 2026-12-21)** [AP30]: after reset `GSNPSID` 0x4F54291A, `GRXFSIZ` 0x93 (147 words),
    `GNPTXFSIZ` 0x00800093 (start 147, 128 words), `DIEPTXF1` 0x00100113 (16 words), `DIEPTXF2/3` 0x03000000,
    `GHWCFG1-4` 0x00000040 / 0x0820CC42 / 0x01340480 / 0x09E04061. GHWCFG3 bits 31:16 = 308 words of FIFO in all;
    **GHWCFG3 bits 3:0 = 0 and 6:4 = 0: an 11-bit transfer-size counter and a 4-bit packet counter**, so one
    `DIEPTSIZ` transfer is at most 2047 bytes and 15 packets (3 full 512-byte packets) [TRM RK3128 ch26 GHWCFG3;
    munix M13a R2: a 64 KiB transfer hung]; GHWCFG2 bits 23:22 = 0 and `GNPTXSTS` 0x00020080 at idle: a
    **2-entry** non-periodic request queue;
    **GHWCFG4 bit 25 = 0: shared-FIFO mode**, so EP0 and every non-periodic IN endpoint use the one 128-word
    non-periodic FIFO, one 512-byte packet. Its empty signal is `GINTSTS` bit 5 (NPTxFEmp), at half or completely
    empty per **`GAHBCFG` bit 7 = NPTxFEmpLvl** (1 = completely empty; the stock driver sets it) [TRM RK3128 ch26,
    the same controller family]. One packet per transfer with a task wake-up per packet gave 3.8 MB/s; MUNIX now
    sends a 16 KiB buffer as one transfer (`DIEPTSIZ` PktCnt) and pushes each packet from the interrupt.
  * **The reset FIFO sizes: answered** (the bullet above, measured on the AP30 by the munix M13a image, which reads
    `GRXFSIZ`, `GNPTXFSIZ`, `DIEPTXF1-3`, `GHWCFG1-4` and `GSNPSID` after a core reset). The TRM gives only the
    total (308 × 35 bits); ap30emu uses the measured values.
  * For our own driver whatever the reset sizes are: the receive FIFO must hold a 512-byte OUT packet plus its two
    status words, **at least 130 words** (DWC2 rule; ap30emu warns when it cannot) [EMU, inferred].
* **Rockchip vendor commands:** CDB opcode `0xFF`, CDB[1] = `0xE0`, code = CDB[2..5] big-endian, param = CDB[6..7]
  big-endian:

| code | param | Effect |
|---|---|---|
| `FFFFFFFF` | `000C` | data-in 12 bytes: u16 loader version (0x0416), u32 firmware version (major<<24 \| minor<<16 \| rev) |
| `FFFFFFFC` | `0010` | data-in 16 bytes: constant block |
| `FFFFFFFD` | – | ignored |
| `FFFFFFFE` | ≠ 0 | status, detach, reboot into **loader USB mode** (`PMU_SYS_REG3` low half = 0x18af, then AIRCR reset) |
| `FFFFFFFE` | 0 | status, detach, jump to **MaskROM USB** (`ROM[0x8c]`) |
| `FFFFFFF6` | – | status, detach, no reboot |
  Plus the `id` query, which answers `RKNANOC` [AP30, measured]. The version and `id` queries are proven on the
  device; the two reboot commands are not tried yet.

**2.4 Charging only.** Covered by § 2.1 step 4 and § 1.5. USB power alone also boots a switched-off player into the
charge screen (§ 1.1).

**2.5 USB DAC hand-over (USB audio) [AP30 stock USB-DAC enter / service / exit code].**
Enter, in this order:
1. Mark DAC mode.
2. Audio-path enable GPIO1_4 = 1.
3. USB switch GPIO0_14 = 0 (lines to the Realtek).
4. DAC mute GPIO2_1 = 0.
5. Set the "suppress charging" flag: GPIO1_0 is not raised and "full" is never reported.
6. The RKNanoD's own USB stack is **not** started.
7. 0.5 s later GPIO0_12 = 1 (Realtek enable/reset [?]).
Exit runs the reverse: GPIO1_4 = 0, GPIO0_14 = 1, GPIO2_1 = 1, GPIO0_12 = 0; then, if VBUS is still there, GPIO1_0 = 1
(charging back on); the key timer interrupt is re-registered.
While the Realtek chip is active, the RKNanoD:
* keeps running its UI: DAC-mode screen, clock, battery icon, a volume picture from the stored volume value;
* runs backlight, power key and key lock;
* is **not** in the audio data path. The Realtek chip probably feeds the CS43198 over I2S [?]. Who configures the
  CS43198 in this mode is not traced (the enter path does not run the DAC init) [?].
User-visible consequences, explained:
* **Wheel dead in DAC mode** [WEB]. The key handler only forwards
  direction keys while the RKNanoD's own USB-audio class is selected (class selector = 1), which never happens on the
  AP30. No control channel from the RKNanoD to the ALC5686 exists in the image: no Realtek string, address or command.
  So wheel events have nowhere to go [AP30].
* **DAC mode does not charge** [WEB, Hidizs support via a reviewer: "DAC mode and USB charging mode are separate"]: the
  firmware deliberately keeps the charge line low in DAC mode [AP30 suppress flag + GPIO1_0]. Why (current budget,
  ground loops, a charger/switch conflict) is not known [?].
* **24-bit / 48 kHz limit** [WEB]: set by the ALC5686 and its own firmware or
  descriptors, which the RKNanoD image does not contain [AP30: no Realtek code]. The RKNanoD firmware cannot change it.
* **The RKNanoD's own USB audio class** (an unused overlay: UAC1 + HID, 48 kHz / 16-bit, ring buffer → DMA → I2S1 →
  CS43198) is in the image but **never selected** [AP30]. A FOSS firmware could use it instead of the Realtek: the wheel
  would work, charging could stay on, rates up to what I2S1 and the CS43198 accept would be possible. Limits: 3 device
  endpoints (isochronous OUT + feedback IN + HID or a vendor endpoint), CPU FIFO copies, and high-speed isochronous
  timing on a core that also runs the UI [TRM ch14 + ?].

**2.6 Loader USB mode (Rockusb) as the recovery interface [AP30; see the [guides](https://ap30.ensui.dev/guides/)].**
Entry, all three paths [AP30]:
* **Buttons:** with USB connected, hold **D-pad Right** (ADC ch1 ≤ 0x40, about 500 samples) and VBUS through the
  boot; a hung image is reached through the 8 s Power long-press while holding D-pad Right.
* **Software:** the vendor command above, or any boot that finds `PMU_SYS_REG3` low half = 0x18af / 0x18ef.
* MaskROM: a direct call of `ROM[0x8c]` (not the 0x18bf marker: platform.md).
Behaviour [AP30]:
* The loader serves Rockusb only while VBUS is present. On unplug it prints "power down" and spins with POWERHOLD
  still high, until the 8 s reset.
* **0x18ef** gives exactly one more loader-mode boot, so `DEVICE_RESET` alternates between loader and firmware.
Commands seen working: the public rkdeveloptool / Rockusb protocol [WEB rkdeveloptool; AP30, measured]. Bulk-only CBW
with Rockusb opcodes:
| Opcode | Command | Notes |
|---|---|---|
| 0x00 | TEST_UNIT_READY | |
| 0x01 | READ_FLASH_ID | returns "EMMC" |
| 0x1B | READ_CHIP_INFO | returns "C262" |
| 0xAA | READ_CAPABILITY | answers more than 8 bytes (overflow) |
| 0x14 | READ_LBA | loader LBA 0 = FW1 at physical 0x2000; **≤ 16 sectors per command** (128 wedges the loader) |
| 0x15 | WRITE_LBA | proven by full FW1 + FW2 rewrites |
| 0x04 | READ_SECTOR | IDB view: physical − 64, 528 bytes per one-sector command: 512 data, then 16 stale bytes of the loader's buffer, no flash data. For n sectors: n × 512 data bytes in a row, then n × 16 stale ones [AP30 loader code] |
| 0xFF | DEVICE_RESET | sub 0 boots (see 0x18ef above) |
Host-side constraints: USB autosuspend off; no infinite timeouts (rkdeveloptool `rl` hangs, a client with timeouts
works); never erase (`ef`) and never download (`db`/`ul`) foreign loaders.

**2.7 The OTG controller at register level (device mode) [AP30; TRM ch3/ch4].**
What a device driver needs, read from the stock driver's register use and the TRM's CRU / GRF
chapters. Register names follow the usual DesignWare OTG naming (names only: the meanings given
here come from how the stock firmware uses each bit; bits it never touches are not described and must not be
written). Offsets from 0x60080000. `n` = endpoint number; per-endpoint registers repeat every 0x20.

*Clocks, resets and PHY* [AP30; bit names TRM ch3 / ch4]:

| Step (power up, in order) | Register | Meaning |
|---|---|---|
| 1 | `CRU_CLKGATE0_CON` bit 7 = 0 | `clk_usbphy` on [TRM] |
| 2 | `CRU_CLKGATE6_CON` bit 10 = 0 | `hclk_usbc` (controller AHB clock) on [TRM] |
| 3 | `CRU_SOFTRST0_CON` bits 1, 2, 0 released (in that order, 5 µs after each) | usbphy, usbglb, usbotg resets [TRM] |
| 4 | `GRF_UOC_CON2` bit 0 = 0 | `usbphy_commonon` [TRM] |
| 5 | `GRF_UOC_CON1` bits 3:1 = 001 | `UTMI_SUSPEND_N` = 1 (normal), `UTMI_OPMODE` = 00 [TRM] |
| 6 | `GRF_USBPHY_CON6` bit 2 = 1 | `turn_off_diff_receiver` (active low): receiver on [TRM] |
| 7 | `GRF_UOC_CON1` bit 0 = 0 | `USB_CTRL_SEL`: the controller takes the UTMI signals from the PHY [TRM] |
| 8 | wait ~100 µs, then 10 ms | [AP30] |
| 9 | PHY tuning: `GRF_USBPHY_CON2` bits 11:10 = 11 (`auto_compensation_bypass`), `CON1` bits 15:13 = 000 (`hs_eye_height[2:0]`) and bit 0 = 1 (`squel_trigger_con[3]`), `CON3` bits 4:2 = 101 (`bias_current_ref`, 425 mV), `CON0` bits 2:0 = 100 (`hs_eye_diag_adjust`: pre-emphasis in the non-chirp state) | [TRM fields; AP30 values]. The stock write to `CON1` also writes **reserved bits 4:1** (value 0001b in bits 4:1, i.e. bit 1 = 1): undocumented, MUNIX leaves them alone [AP30, TRM "12:1 RO reserved"] |
| 10 | core reset (below) | |

Power down: the reverse: `GRF_UOC_CON1` bit 0 = 1 (GRF drives the UTMI signals), bits 3:1 = 010 (suspend, opmode
01 = non-driving), `GRF_UOC_CON2` bit 0 = 1, `GRF_USBPHY_CON6` bit 2 = 0; resets 1, 2, 0 asserted; both clock gates
off [AP30]. All GRF writes use the TRM's write-enable upper half.

*Core reset and device init* [AP30; the handling of a USB reset repeats steps 6-13]:

| Step | Register | Value / bits | Use |
|---|---|---|---|
| 1 | `DCTL` (0x804) | bit 1 = 1 | soft disconnect (D+ pull-up off) |
| 2 | `GRSTCTL` (0x010) | poll bit 31 = 1, at most 10000 reads | AHB idle |
| 3 | `GRSTCTL` | bit 0 = 1, poll until it reads 0 (10000) | core soft reset |
| 4 | `PCGCCTL` (0xE00) | 0xF, 10 ms, then 0 | bits 3:0 set and cleared around the reset [?: meaning per bit not known] |
| 5 | `GAHBCFG` (0x008) | bit 7 = 1 | set at reset and at every USB reset [?] |
| 6 | `DCFG` (0x800) | bits 1:0 = 00 (high speed); 01 for the stock's USB-audio mode; bits 10:4 = 0 | device speed / device address |
| 7 | `GRSTCTL` | bits 10:6 = 0x10, bit 5 = 1; poll bit 5 = 0 | flush all TX FIFOs |
| 8 | `GRSTCTL` | bit 4 = 1; poll bit 4 = 0 | flush the RX FIFO |
| 9 | `GRSTCTL` | bit 3 = 1 (not polled) | [?] |
| 10 | `DIEPCTL0` (0x900), `DOEPCTL0` (0xB00) | 0x48000000 (bits 30, 27) | endpoint disable + set NAK |
| 11 | `DIEPTSIZ0` (0x910), `DOEPTSIZ0` (0xB10) = 0; `DIEPINT0` (0x908), `DOEPINT0` (0xB08) = 0xFF | | clear sizes and endpoint interrupts (write 1 to clear) |
| 12 | `DIEPMSK` (0x810) = 0x2F, `DOEPMSK` (0x814) = 0x0F, `DAINT` (0x818) = all ones, `DAINTMSK` (0x81C) = 0x00010001 | | IN bits 0-3, 5; OUT bits 0-3; EP0 IN (bit 0) and OUT (bit 16) |
| 13 | `GINTSTS` (0x014) = all ones, `GOTGINT` (0x004) = all ones, `GINTMSK` (0x018) = 0xC00C3C10 | | clear, then enable: bits 4 RxFLvl, 10 early suspend, 11 suspend, 12 USB reset, 13 enumeration done, 18 IN endpoints, 19 OUT endpoints, 30 [?], 31 resume |
| 14 | `GAHBCFG` bit 0 = 1 | | global interrupt enable |
| 15 | `DCTL` bit 1 = 0 | | connect (pull-up on) |

The FIFO-size registers (`GRXFSIZ` 0x024, `GNPTXFSIZ` 0x028, `DIEPTXFn`) are never written (§ 2.3).

*Interrupts* (`GINTSTS` & `GINTMSK`) [AP30]:
* bit 10 early suspend: acknowledged (write the bit).
* bit 11 suspend: with VBUS gone = disconnect, otherwise suspend if connected; acknowledged.
* bit 12 USB reset: core-reset steps 5-14 again (DCFG address cleared), connection state cleared; acknowledged.
* bit 13 enumeration done: `DSTS` (0x808) bits 2:1 = speed: 0 high (bulk packets 512 bytes), 1 or 3 full, 2 low.
  `DIEPCTL0` bits 1:0 = EP0 max packet code: 00 (64 bytes) at high and full speed, 11 (8 bytes) at low speed. Then
  `DOEPTSIZ0` = 0x20080040 (SETUP count 1 in bits 30:29, packet count 1 in bits 28:19, 64 bytes in bits 6:0),
  `DOEPCTL0` bit 31 = 1 (enable), `DCTL` bit 8 = 1; acknowledged.
* bit 4 RxFLvl: masked in `GINTMSK` while the status word is popped from `GRXSTSP` (0x020) and handled, then unmasked.
  Status word: bits 3:0 endpoint, 14:4 byte count, 20:17 packet status: **2** OUT data (the data follows in the FIFO),
  **3** OUT transfer complete, **4** SETUP transaction complete, **6** SETUP data (8 bytes follow). After 3 or 4 on EP0
  the stock driver writes `DOEPCTL0` = 0x84008000 (enable, clear NAK, bit 15 set). After popping an EP0 packet it re-arms
  `DOEPTSIZ0` = 0x20080040.
* bit 18 IN endpoints: `DAINT` bits 15:0 (masked by `DAINTMSK`), then per endpoint `DIEPINTn` (0x908 + 0x20 n) & `DIEPMSK`
  (plus bit 7 when `DIEPEMPMSK` 0x834 bit n is set): bit 0 transfer complete (the next IN packet may be written), 1, 2,
  3 (timeout, logged), 5; each acknowledged by writing the bit back.
* bit 19 OUT endpoints: `DAINT` bits 31:16, then `DOEPINTn` (0xB08 + 0x20 n) & `DOEPMSK`: bit 0 transfer complete,
  bits 1-3 acknowledged (bit 3 = SETUP phase done [?]).
* bit 31 resume: suspended state cleared; acknowledged. Bits 6, 7, 17, 22 are only acknowledged.

*Endpoints* [AP30]:

| Field | `DIEPCTLn` / `DOEPCTLn` bits | Use |
|---|---|---|
| max packet size | 10:0 | from the endpoint descriptor (EP0: code in 1:0, see above) |
| active endpoint | 15 | set when activating |
| data PID (read) | 16 | current toggle of a bulk endpoint |
| endpoint type | 19:18 | the descriptor's transfer type (2 = bulk) |
| STALL | 21 | set / cleared for halt; on an enabled IN endpoint set together with bit 30 |
| TX FIFO number | 25:22 | left 0: every IN endpoint uses the non-periodic FIFO 0 (§ 2.3) |
| clear NAK / set NAK | 26 / 27 | |
| set DATA0 / set DATA1 PID | 28 / 29 | |
| endpoint disable / enable | 30 / 31 | |

* Activate an IN endpoint: `DAINTMSK` bit n; `DIEPCTLn` = 0x18008000 | type << 18 | MPS (set DATA0, set NAK,
  active); `DCTL` bit 8 = 1. Activate an OUT endpoint: `DAINTMSK` bit 16 + n; `DOEPTSIZn` (0xB10 + 0x20 n) = MPS |
  1 << 19 (one packet); `DOEPCTLn` = 0x94008000 | type << 18 | MPS (enable, set DATA0, clear NAK, active);
  `DOEPINTn` = 0xFF.
* Send one IN packet (≤ MPS bytes): wait until `GNPTXSTS` (0x02C) bits 15:0 (free FIFO words) ≥ the packet in words
  (EP0 also: bits 23:16, free request-queue slots, ≠ 0), polling 1 µs apart, at most 11 times; `DIEPTSIZn` = length
  | 1 << 19 (one packet; a zero-length packet = 1 << 19 alone); `DIEPCTLn` = its MPS, type and active bits, plus set
  DATA0 or DATA1 as the current bit 16 says, then bits 31 and 26 (enable, clear NAK); then the data as 32-bit words to
  the endpoint's FIFO window. For EP0: `DIEPCTL0` = 0x84000000 (enable, clear NAK).
* Receive: after an OUT data status (packet status 2) the byte count is read from the FIFO window as ⌈count / 4⌉
  words (the last word's extra bytes are dropped). The endpoint takes the next packet only after it is armed again
  (`DOEPTSIZn` + enable / clear NAK); until then the host gets NAK [inferred from the arming].
* SET_ADDRESS: `DCFG` bits 10:4 = the address, written **before** the status stage's zero-length IN packet.
* Bytes are little-endian in the FIFO words: the first byte of a packet is bits 7:0 of the first word [AP30, the
  unaligned-buffer path packs byte 0 into the low byte].

*FIFO windows:* endpoint n's FIFO at **0x60081000 + 0x1000 n**; a 32-bit write pushes to that endpoint's TX FIFO, a
32-bit read pops the shared RX FIFO [AP30: reads through endpoint n's window]. The stock
driver moves packets of 512 bytes and more by DMA1 (word transfers) and smaller ones by CPU; CPU copies are enough
[inferred: 128 words per packet].

*Timing:* AHB-idle, reset and flush polls end after 10000 reads; IN FIFO space after 11 tries 1 µs apart; 10 ms
after the PHY comes up before the core reset [AP30].

### Interfaces (proposed)
* `usb_attach_state()`: none / charger / host; `usb_mode_set(MSC | UAC | REALTEK_DAC | OFF)`.
* `usb_switch_to(RK | REALTEK)`, wrapping GPIO0_14, GPIO1_4, GPIO0_12, GPIO2_1 and the charge line in the stock
  order.
* `usb_msc_*` (LUN backends from `storage.md`), `rk_vendor_reboot(LOADER | MASKROM)`.
* `debug_uart0_bypass(on)` (§ 5).

### Constraints
* Only 3 device endpoints besides EP0: MSC (bulk IN + OUT) leaves one; UAC + HID or composite MSC + UAC does not fit
  with feedback [TRM ch14].
* The Realtek path owns the USB lines and probably the DAC's I2S input while active. Never drive I2S1 from the
  RKNanoD while GPIO0_14 = 0 [?].
* Reboot commands must answer the CSW and let the host see the detach before resetting (stock order).
* Loader-mode reads are slow (1.18 MiB/s measured) and must be chunked.

### Open questions
| Question | How to answer |
|---|---|
| `7227` wiring: which select pin, is it GPIO0_14 | Continuity (power off) from the 7227 pins to USB-C D+/D−, the ALC5686, the SoC USB balls and GPIO0_14 (A7) |
| What GPIO1_4 and GPIO0_12 really enable | Continuity to the CS43198 / RT6863 supply enables and the ALC5686 reset/enable pin; or scope them while switching modes |
| Who configures the CS43198 in DAC mode, and how the ALC5686 reaches it (I2S lines shared with I2S1A?) | Logic analyser on the DAC's I2C and I2S pins in DAC mode; continuity from ALC5686 I2S pins |
| ALC5686 capabilities (rates, HID usages, volume control) | `lsusb -v -d 0bda:4a35`, `/proc/asound` |
| Why charging is off in DAC mode | Measure VBUS current in DAC mode with the line forced high in a test image (careful: unknown reason) |
| Rockusb command set beyond those tried | Disassemble the stock loader's USB service |
| OTG DMA mode usable? | TRM ch14 PDF ("CH14 USB OTG.pdf", referenced but not in the TRM text); bare-metal test |

### Provenance
Controller limits and bypass [TRM ch14]; GRF registers [TRM ch4]; attach logic, mode menu, vendor commands, DAC
hand-over pins and order [AP30 stock code]; USB identities [AP30 device logs];
loader mode [AP30 loader + device tests]; Rockusb opcodes [WEB rkdeveloptool, AP30 device tests];
7227 and ALC5686 markings [AP30 photo]; user complaints [WEB reviews].

---------------------------------------------------------------------------------------------------------------------

## 3. Bluetooth

### Summary
Bluetooth is a separate **JieLi** SoC with its own Bluetooth stack and firmware, on board, not a certified module
[AP30 photo]. The RKNanoD powers it with one GPIO and drives it over **UART1A at 115200 8N1** with a short ASCII
command protocol: scan, connect, disconnect, poll status, start/stop the stream. In the other direction the module
sends readiness, scan results, link state and AVRCP-style remote keys. **Audio does not travel over the UART.** All
evidence points to the module sampling the DAC's **analog** output and encoding SBC itself. Two consequences: codecs
are entirely the JieLi firmware's business, and a receive (sink) mode would need both JieLi firmware support and an
audio path from the JieLi back into the headphone amplifier, which is not known to exist.

### [SoC] hardware
* UART: six DesignWare 16550-style UARTs, UART0-5 at 0x400a0000 / 0x400b0000 / 0x400c0000 / 0x40130000 /
  0x40140000 / 0x40150000, IRQs 26 … 21 (UART0 = IRQ 26) [TRM ch23 + AP30].
* Registers used: RBR/THR/DLL +0, DLH/IER +4, IIR/FCR +8, LCR +0xc, USR +0x7c (bit1 TX FIFO not full, bit3 RX FIFO
  not empty), SRR +0x88 (software reset; used by the loader) [AP30 + DW].
* Baud divisor = UART clock / (16 × baud); the stock firmware runs the UARTs from 24 MHz (divisor 13 → 115384 baud,
  +0.16 %) [AP30].
* UART1 pin routes: A = GPIO2_16 TX / GPIO2_17 RX (balls D2 / D3), with RTS/CTS on GPIO2_14 / GPIO2_15; B =
  GPIO1_2 TX / GPIO1_1 RX (the I2S1A pins). Selected by a GRF route bit plus the iomux [AP30, datasheet pin table].

### [board: AP30]
| Item | Value | Source |
|---|---|---|
| Chip | JieLi (JL logo) QFN-32 `FP00115-56C4`, 24.000 MHz crystal, coax pigtail soldered to a pad, FPC antenna `B_1597-2.4G_A1` on the back cover; part number not decoded | [AP30 photo] |
| Power / enable | **GPIO2_7** (output, 1 = module powered) | [AP30 stock BT module power-on, power-off service] |
| UART | **UART1A**: RKNanoD TX = **GPIO2_16** → module RX; module TX → **GPIO2_17** = RKNanoD RX; no flow control (GPIO2_14/15 are used for other things) | [AP30] |
| Format | 115200 baud, 8 data bits, no parity, 1 stop; RX interrupt only | [AP30] |
| Pins while the module is off | GPIO2_7, GPIO2_16 and GPIO2_17 all GPIO outputs **driven low** | [AP30 stock pin set-up, power-off service, settings] |
| Spec | Bluetooth 5.3, SBC only, transmit only | [WEB Hidizs spec page; 17 reviews SBC-only, 14 no sink] |
| Persistent data | inside the settings block: last device address (6 bytes), a paired-device list of 0x26-byte entries (6-byte address + 32-byte UTF-8 name), current device name, paired count, "connected", "Bluetooth on" | [AP30; persistence of every field ?] |

**[EM] difference:** the Echo Mini uses the same protocol; there GPIO2_0 / GPIO2_14 switch the analog path to the
module (EchoPod hardware notes). On the AP30 GPIO2_0 is the wheel, and no routing GPIO changes on connect (§ 3.5).

### Behaviour

**3.1 Power-up handshake [AP30 stock BT module power-on code].**
1. Drive GPIO2_7/16/17 low and wait 100 ms; this resets the module by power cycle.
2. Mux GPIO2_16 to UART1A TX and GPIO2_17 to RX, set 115200 8N1, enable the RX interrupt.
3. GPIO2_7 high and wait 100 ms; mark "Bluetooth on".
4. Wait up to **6 s** (6000 × 1 ms, watchdog kicked) for the module's ready frame **`CV1`**.
5. No `CV1` in time: power the module off again (pins low), show the failure and return to Settings.
6. After `CV1`: if a device is remembered and "On" was chosen, send a connect to the last address (`CL06` +
   address, § 3.3); otherwise clear the scan list and send a scan (`CS00`).

**3.2 Link layer [AP30 stock UART interrupt handler and BT link code].**
* **Receive:** on the RX interrupt, drain the FIFO into a 128-byte buffer until it has been empty for about 1 ms
  (sysclk/1000 polling loops), then post "frame received". **Frames are delimited by idle time, not by a
  terminator or checksum.** The parser looks for the first `C` in the first 100 bytes and decodes from there.
* **Transmit:** one pending frame of up to 10 bytes, sent byte by byte (blocking on TX-FIFO-not-full) from the main
  loop.
* No acknowledgement or retransmission at this layer: the status poll recovers state.

**3.3 Frames, host → module.** ASCII `C`, a command letter, two ASCII decimal digits giving the payload length,
then the payload. The stock sender pads payload-less frames with a NUL (5 bytes on the wire) [AP30]. Meanings are
inferred from when stock sends them [AP30 stock Bluetooth screen and link code] and agree with EchoPod's reading [EM].

| Frame | Bytes | When stock sends it | Meaning |
|---|---|---|---|
| `CS00` | 5 | Bluetooth screen opened with no remembered device; "Search" in Settings; after a disconnect | start inquiry (scan) |
| `CP00` | 5 | user cancels while scanning; scanning longer than **30 s** | stop scan |
| `CL06` + 6-byte address | 10 | user picks a device; boot-time reconnect to the last device | connect (pair) to that address |
| `CH06` + 6-byte address | 10 | 5 s into a connect attempt (retry) | connect / reconnect to a known device [?: exact difference from CL] |
| `CT00` | 5 | user cancels a connect; connecting longer than 30 s; "Disconnect / Unpair?" confirmed; a `CQL` status while devices are paired and a link is flagged | disconnect / cancel link |
| `CQ00` | 5 | every **3 s** on the Bluetooth screen, every **5 s** elsewhere while the module is on | status poll |
| `CC00` | 5 | long press of A while connected | unknown action [?] |
| `CY0` + 1 binary byte | 5 | 0x00 when a link comes up and when playback pauses or stops; **0x14** when playback starts or resumes | stream stop / start; EchoPod's Echo Mini stock sends 0x1E to start [EM]. The byte's meaning (level? timeout?) is unknown [?] |
| `55 01 02 01 00 02 AA 00` | 8 | never (unreferenced) | leftover of another module protocol [?] |

**3.4 Frames, module → host.** `C`, a letter, then fields. Decoded by stock [AP30]:

| Frame | Meaning (as stock reacts) |
|---|---|
| `CV1` | module ready (only checked during power-up) |
| `CKKK` | keep-alive / acknowledgement [?]; clears the "waiting" flag |
| `CS` nn addr[6] name | one scan result; nn = 6 + name length (decimal, ≤ 37 accepted), name in UTF-8, ≤ 31 bytes. Stock keeps at most **6** results and drops repeats by comparing the **byte sum** of the address, a weak test (FOSS: compare all 6 bytes) |
| `CSEN` | scan finished |
| `CSER`, `CLER`, `CHER` | error for scan / connect / reconnect; connect errors show "Disconnect" and return to idle |
| `CLOK` | connect succeeded: the device is appended to the paired list, which is persisted |
| `CHOK` | reconnect succeeded: connected |
| `CTOK` | disconnected |
| `CQO` nn addr[6] name | status: connected to this device (address and name updated if they changed) |
| `CQS` | status: scanning |
| `CQL` | status: linking; with no paired device stock shows "connecting", otherwise (link flagged) it answers `CT00` [?: intent] |
| `CQI` | status: idle / not connected |
| `CH` | link up: shows "Connected" |
| `CL` | link attempt over: back to idle |
| `CP`, `CC` | remote play/pause from the headphones (AVRCP) [?]: forwarded to the player as "play/pause" when the player is in a matching state |
| `CA`, `CB` | remote next / previous track [?]: forwarded as "next" / "previous" |
| `CD`, `CU`, `CM` | ignored by stock (remote volume down / up? [?]) |

**3.5 Audio path.** The evidence points one way:
1. When a link is up, the firmware **raises the DAC output level**: the CS43198 volume attenuation is reduced by 5-15
   steps depending on the volume [AP30 stock DAC volume code, "connected" flag]. It re-applies the volume whenever the
   link state changes [AP30 stock system service].
2. A reviewer reports that Bluetooth loudness follows the analog **gain** setting [WEB].
3. No I2S or other digital audio interface is configured for the module, and the UART is far too slow for PCM
   (115200 baud ≈ 11.5 kB/s against 176 kB/s for 16-bit/44.1 kHz stereo) [AP30 + arithmetic].
4. On the Echo Mini, same protocol: "the module takes the DAC's analogue output, not digital audio", with two GPIOs
   that route the analog signal [EM, EchoPod research and hardware notes].
Conclusion: **the JieLi digitises the DAC (or amplifier) analog output with its own ADC and encodes SBC itself** [?:
strong inference, no board trace yet]. On the AP30 no routing GPIO changes on connect, so the JieLi input is
probably tapped permanently; whether the wired outputs stay live during Bluetooth playback is not traced [?].
Volume: the player volume (0-100) sets the DAC level that the module samples; the BT screen's volume keys change the
same setting [AP30].

**3.6 Lifecycle around the UI [AP30].**
* Status-bar icon: off / on, not connected / connected.
* When the module is on but no device is connected for **45 s** outside the Bluetooth screen, the firmware powers it
  off on its own (pins low).
* Settings → Bluetooth:
  * **On**: reconnect to the remembered device, or scan if there is none.
  * **Off**: power down, pins low.
  * **Search**: scan.
  * **Paired**: the list.
* The power-off path always powers the module down first.

**3.7 What a receive (sink) mode or better codecs would need.**
* **Codecs (SBC only, 17 complaints):** entirely inside the JieLi: its silicon, its firmware, its licences. The
  protocol has no codec, bitpool or rate command in either direction [AP30; EM agrees]. The RKNanoD cannot add
  AAC/aptX/LDAC; the analog hand-off also caps quality at the JieLi ADC. Only a JieLi part and firmware that support
  them, plus a way to reflash it, would change this. The part is unidentified, so its capabilities are unknown [?].
* **Sink mode (14 complaints)** needs three things:
  1. JieLi firmware with an A2DP sink role and a UART command to switch roles. Not present in stock: no sink strings or
     frames on the AP30 or on any Echo Mini release [AP30 + EM].
  2. An audio path from the JieLi to the headphones. Options:
     * (a) a JieLi analog/DAC output wired into the amplifier input: not known to exist;
     * (b) a JieLi I2S output into the CS43198: not known;
     * (c) compressed audio over the UART to the RKNanoD, decoded on core B. SBC at its highest standard bitpool is
       ≈ 41 kB/s; the RKNanoD UART tops out at 24 MHz / 16 = 1.5 Mbaud ≈ 150 kB/s, so a raised baud rate could carry
       it. That needs custom JieLi firmware that forwards the A2DP payload [arithmetic + ?].
  3. A way to reprogram the JieLi: its update path (USB, UART boot, or a programming header) on this board is unknown
     [?].
  Without (1) and (3), nothing on the RKNanoD side can provide sink mode.

### Interfaces (proposed)
* `bt_power(bool)` (§ 3.1, including the 6 s ready wait), `bt_scan_start/stop()`, `bt_connect(addr, retry)`,
  `bt_disconnect()`, `bt_poll()`, `bt_stream(bool, byte)`.
* Events: `ready`, `scan_result(addr, name)`, `scan_done`, `connected(addr, name)`, `disconnected`, `error(cmd)`,
  `remote_key(play_pause | next | prev)`.
* A frame parser that accepts idle-delimited bursts, may see several frames in one burst, and must not trust lengths
  blindly (stock caps the name at 31 bytes).

### Constraints
* UART1A TX (GPIO2_16) is also the boot loader's console and the crash-dump output (§ 5). The module sees loader
  banners and crash dumps if it is powered at that moment. Stock powers it only on demand.
* With the module off, its UART lines must be low (stock rule).
* The ready wait blocks the main loop for up to 6 s in stock; a FOSS kernel should make it asynchronous.
* Audio quality over Bluetooth depends on the DAC output level: keep a separate volume curve while connected (stock:
  less attenuation).

### Open questions
| Question | How to answer |
|---|---|
| JieLi part number and capabilities (sink, AAC) | Decode `FP00115-56C4` (JieLi marking codes); read the chip's ID over its programming interface if one is found |
| Where the JieLi audio input comes from (DAC out, amp out, which side of the volume) and whether it has an output wired anywhere | Continuity from the JieLi's analog pins to the CS43198 outputs / RT6863 inputs / jacks |
| Meaning of the `CY0` byte (0x14 AP30, 0x1E Echo Mini), `CC00`, `CH06` vs `CL06`, `CKKK`, `CD`/`CU`/`CM` | UART capture of both lines (115200 8N1) while stock scans, pairs, plays, pauses and uses headphone buttons |
| PIN / passkey pairing support | Same capture while pairing a device that asks for a PIN (EchoPod has the same question) [EM] |
| Does the JieLi have its own update path on this board | Look for its USB or UART boot pins / pads in the board photos; JieLi documentation |
| Are the wired outputs muted during Bluetooth playback | Listen on a wired headphone while streaming; scope GPIO2_14 / GPIO2_2 during connect |

### Provenance
UART blocks, routes and IRQs [TRM ch23, AP30 stock UART code and base table]; power GPIO, pins, handshake, timers,
frames and reactions [AP30 stock Bluetooth screen, BT link, system service, power-off service, settings and playback
start/stop code]; strings "Scanning…", "Connect", "Connected", "Disconnect", "Paired", "Unpair?" [AP30 string table,
English block]; analog path [AP30 stock DAC volume code + WEB review + EM EchoPod docs]; chip marking and antenna
[AP30 photo]; user complaints [WEB reviews].

---------------------------------------------------------------------------------------------------------------------

## 4. RTC

### Summary
A PCF8563-class real-time clock (AnalogTek **AT85163S**) on I2C bus 0, route A, keeps the time with its own 32.768 kHz
crystal. The stock firmware reads it once at boot, validates the values, falls back to a fixed default when they are
nonsense, and then keeps time in software from the 10 ms tick. It writes the RTC only when the user sets the clock,
on a factory reset, and when it installs the default.

### [SoC] hardware
* I2C0/1/2 at 0x40040000 / 0x40050000 / 0x40060000, IRQs 31 / 30 / 29 [TRM ch22, AP30].
* I2C0 has three pin routes: A = GPIO2_10 SCL / GPIO2_11 SDA, B = GPIO2_17 / GPIO2_16 (the Bluetooth UART pins),
  C = GPIO0_6 / GPIO0_5 [AP30 stock I2C route table].
* Rockchip I2C controller; register-level behaviour is not covered here [?: an I2C section could go in
  `platform.md`].

### [board: AP30]
| Item | Value | Source |
|---|---|---|
| Part | AnalogTek `AT85163S` (8-pin MSOP, `+2551M`), 2-pad crystal `AQQT/T53F` beside it (32.768 kHz by position) | [AP30 photo] |
| Bus | I2C0 route A: SCL **GPIO2_10** (ball D5), SDA **GPIO2_11** (E5) | [AP30 stock RTC code] |
| Address | 8-bit **0xA2** (7-bit 0x51) | [AP30], same as the EVK V0.1's HYM8563 [EVK Sch01] |
| Speed | stock opens the bus at 100 kHz for writes and 200 kHz for reads (speed argument of the stock I2C open call [?: unit assumed kHz]) | [AP30] |
| Register map | PCF8563 / PCF85163 [WEB NXP datasheets]: 0x00 Control_status_1 (bit5 STOP, bit7 TEST1), 0x01 Control_status_2, **0x02 VL_seconds** (bit7 VL = clock integrity lost), 0x03 minutes, 0x04 hours, 0x05 days, 0x06 weekdays, **0x07 century_months** (bit7 century), 0x08 years, 0x09-0x0C alarms, 0x0D CLKOUT, 0x0E/0x0F timer; all time fields BCD | [WEB], matches the stock access pattern [AP30] |

### Behaviour [AP30 stock RTC read / write and start-up code]
1. **Boot:** read 9 bytes from register 0x02 (seconds … hour alarm), then write 0x00 to Control_status_1: clears STOP
   and TEST1, so the clock runs.
2. Decode BCD: seconds and minutes masked to 7 bits (**VL ignored**), hours and days to 6 bits, month to 5 bits
   (**century bit ignored**), year = 2000 + BCD(years).
3. **Validate:** month 1-12, day 1-31, hour ≤ 23, minute ≤ 59, second ≤ 59, day ≠ 0. If invalid, read once more.
4. If still invalid: set **2026-08-19 09:00:00** (the factory build date) with a computed weekday, and write registers
   0x02-0x08 (7 bytes), retrying up to 3 times on I2C error.
5. **Run time:** a software clock advances every 100 ticks (1 s) and rolls minutes, hours, days and months with a
   days-per-month table; the RTC is not re-read in normal operation [AP30 stock system service].
6. **Set:** the date/time screen writes registers 0x02-0x08; factory reset writes too.
7. A failed read keeps the previous in-RAM values [AP30].
8. Timekeeping while the player is off relies on the RTC staying powered (presumably straight from the battery); the
   boot default is applied only when the read values are invalid [?: supply not traced].

### Interfaces (proposed)
`rtc_read(tm*) → ok / invalid / bus error`, `rtc_write(const tm*)`, `rtc_lost_power()` (from the VL bit), plus a
monotonic seconds counter from the system tick, re-synchronised from the RTC at boot and after resume.

### Constraints
* Shares no pins with other users on the AP30 (route A only).
* Route B would collide with the Bluetooth UART.
* The software clock drifts with the 24 MHz crystal and stops counting during a real low-power mode, so it must be
  re-synchronised from the RTC on wake.
* Stock ignores VL and the century bit; a FOSS firmware should check VL (it says the time is not trustworthy) and
  treat years ≥ 2100 explicitly.

### Open questions
| Question | How to answer |
|---|---|
| AT85163S = PCF85163 register-compatible in every detail (timer, CLKOUT default, VL behaviour) | Read all 16 registers once over I2C and compare with the NXP datasheet; no AnalogTek datasheet found |
| RTC supply when off (battery direct or a switched rail) | Remove power for minutes and check the VL bit; continuity from the RTC VDD pin |
| Is CLKOUT or the interrupt pin wired (alarm wake-up possible?) | Continuity from RTC pins 3 (INT) and 7 (CLKOUT) [WEB pinout] to SoC balls / GPIO2 (a GPIO2 pin would allow alarm wake) |

### Provenance
Part, crystal [AP30 photo]; bus, address, access sequence, validation, default date [AP30 stock RTC and start-up code];
software clock [AP30 stock system service]; register map [WEB NXP PCF8563 / PCF85163 datasheets]; EVK RTC [EVK Sch01].

---------------------------------------------------------------------------------------------------------------------

## 5. Serial / debug output

### Summary
The stock firmware prints nothing in normal operation: its printf goes to a null sink. Two things do reach a UART:
**crash dumps** (core A and core B fault handlers write registers to UART1), and the **boot loader's banner**. This
spec establishes the latter is also on **UART1, route A, TX pin GPIO2_16** (from the stock loader code, new). So
GPIO2_16 is the factory debug transmit line, and it is also the Bluetooth module's receive line. The board's `TX` test
pad is the best candidate for it. For a FOSS kernel the recommendation is: console on UART1A TX at 115200 8N1 while the
Bluetooth module is off; UART0 through the USB PHY bypass as a no-solder alternative.

### [SoC] hardware
* UARTs and their pin routes: § 3 [SoC].
* **UART0B = USB D−/D+ via the PHY bypass** (TRM ch14.3, § 2 [SoC]); UART0A = GPIO2_12/13 (shared with the DAC's
  I2C on the AP30).
* SWD/JTAG: JTAG0 (system core) TMS = GPIO2_14, TCK = GPIO2_15; JTAG1 (core B) on GPIO2_12/13 [EVK Sch22 p.16, AP30
  pins].

### [board: AP30]
| Output | UART / pins | Content | Source |
|---|---|---|---|
| Boot loader console | **UART1, TX only on GPIO2_16**: the loader muxes GPIO2_C0 (GPIO2_16) to function 1 = UART1A_TX by writing GRF GPIO2C iomux (+0x48) = 0x00030001, and its putc polls UART1 USR bit 1 and writes UART1 THR | "Boot Release Time: … version: 4.15", `BootDevType=`, `IDBAddr=`, "MemBoot", "FW upgrade mode is detected", "ADCounter =", "Vbus err", "power down"; 115200 8N1 | **[AP30 loader stage C: iomux write, divisor, putc]**; banner strings [AP30 loader] |
| Core A crash dump | UART1, blocking writes | PC, LR, MSP, PSP … in hex, then hang | [AP30 stock core-A fault handler] |
| Core B crash dump | UART1 (core B's own writer) | same style | [AP30/SDK core-B fault handler in every codec module] |
| Firmware printf / debug print | none (null sink; the UART1 console code is present but unreferenced) | — | [AP30] |
| Core B debug strings | forwarded by core A to **UART0**, which V1.7.8 never initialises (its A pins carry the DAC I2C) | — | [AP30 stock core-B print service] |
| `TX` test pad | side B, solid copper pad with a surface trace, near `G` pads; mirrored onto side A it sits over the SoC's display-connector edge | not traced | [AP30 photo] |

### Behaviour / verdict
* **TX pad = UART1A TX (GPIO2_16, ball D2), most likely [?].** It is the only line on which both the loader and the
  crash handlers print, and Rockchip boards conventionally bring the loader console to a test point. Bluetooth sharing
  the line explains why there is no RX pad: a receiver on GPIO2_17 would fight the module's TX.
* **Cheapest check (no risk):** 3.3 V USB-UART, adapter RX on `TX`, GND on `G`, 115200 8N1, then power on. The loader
  banner "Boot Release Time: Dec 3 2025 …" confirms it. Alternative: continuity, power off, from `TX` to the JieLi's
  RX pin (the far end of GPIO2_16).
* **FOSS console plan:**
  1. Primary: **UART1A TX on GPIO2_16**, 115200 8N1 (or faster: up to 1.5 Mbaud from 24 MHz), output only. Use it while
     the Bluetooth module is unpowered, or accept that a powered module receives the text. Only start the console
     after confirming the module is off, and never drive the line while the module's power is mid-transition [?].
  2. Input: GPIO2_17 can be UART1A RX only with the module off and something attached there. No pad is known.
  3. No-solder alternative: **UART0 over the USB connector (PHY bypass)**. It needs the USB lines switched to the
     RKNanoD (GPIO0_14 = 1, the boot default), a USB-C breakout with a 3.3 V adapter on D−/D+, and no USB function at
     the same time. Untested on this SoC [TRM ch14.3 + ?].
  4. SWD: JTAG0 sits on the LCD reset (GPIO2_15) and on GPIO2_14 (driven high by stock, role unknown). Usable for
     bring-up of a display-less image if pads exist; none are labelled [AP30 photo].
* The `CLK` pad is not serial: most likely the storage clock (MaskROM-forcing test point), see the test pads in the
  [hardware](https://ap30.ensui.dev/hardware/) section of the AP30 documentation.

### Interfaces (proposed)
`console_init(port, baud)`, `console_putc()` that works from fault handlers (polling, no IRQ), `console_enable(bool)`
coordinated with `bt_power()`; a fault handler that prints on the same port, as stock does, for compatibility with
existing tooling.

### Constraints
* Sharing with Bluetooth (§ 3): console and module traffic cannot coexist on GPIO2_16 while the module is listening.
* UART0A is unusable while the DAC is in use (shared I2C pins).
* UART0B removes USB while active.
* Loader output appears on every boot, so anything attached to GPIO2_16 must tolerate it.

### Open questions
| Question | How to answer |
|---|---|
| Is the `TX` pad GPIO2_16 | USB-UART on TX/G during power-on (banner), or continuity to ball D2 / the JieLi RX pin |
| Does a powered JieLi misbehave when it receives console text | Power the module (enter the BT screen) and send text at 115200; watch for resets or spurious frames |
| UART0 bypass on the AP30 (does the 7227 pass it; which line is TX) | Bare-metal test image: bypass on, send a pattern, probe D+/D− on a USB-C breakout |
| Any SWD pads | Continuity from GPIO2_14/15 (balls B3/A4) to the unlabelled pads near the switches |

### Provenance
Loader console on UART1A TX [AP30, loader stage C: iomux write, divisor, putc]; crash dumps and null printf [AP30];
TX pad [AP30 photo]; bypass [TRM ch14.3]; JTAG pins [EVK Sch22 p.16 + AP30 pin table].
