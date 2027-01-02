# The board

The AP30's circuit board part by part: what each chip is, how it is wired, what its maker's documents and our measurements say, and
what software has to do because of it. The pages are working drafts. Most of the wiring was read from photos and from the firmware,
not measured with a meter; such a fact is marked as derived or unknown. Serial numbers are left out.

## The whole board

| Page | What it answers |
|---|---|
| [Board overview](00-board/01-board-overview.md) | What is on the AP30 main board, how do the parts connect, and which of them does the kernel drive? |
| [Parts and identification](00-board/02-parts-and-identification.md) | Which part is each reference designator, how sure is each identification, and which parts still need one? |
| [Nets](00-board/03-nets.md) | Which connections between chips are known, and how was each one established? |
| [Pin table (board view)](00-board/04-pin-table.md) | For every one of the 56 bonded LFBGA121 pins: what is it wired to, in which IO domain, with which pad pull, what level is safe when software is absent, who owns it, and which pins must never be touched? |
| [Power tree](00-board/05-power-tree.md) | How does energy flow from the cell (or USB) to each rail, what holds the board on, and which bounds follow for software? |
| [Resets and safe states](00-board/06-resets-and-safe-states.md) | What does each kind of reset do to the pins and the external chips, and which state does the board fall into when software is absent or hung? |
| [Clocks and crystals](00-board/07-clocks-and-crystals.md) | Which crystals are on the board, who consumes each, how do the clock domains relate, and what does that force? |
| [Voltage domains, level translation and back-powering](00-board/08-voltage-domains.md) | Where do signals cross between chips with different supply voltages, and where can a driven pin feed an unpowered chip? |
| [Signal integrity](00-board/09-signal-integrity.md) | What limits the board's buses electrically (SD, I2C, I2S, panel, UART, USB), and with how much margin? |
| [IO power (what toggling and fighting pins cost)](00-board/10-io-power.md) | How much power do the board's wires cost when software drives them, and which of it can software stop? |
| [ESD, connectors and EMC](00-board/11-esd-connectors-emc.md) | Which contacts can a user touch, what protects them, what does a discharge do to a running system, and what can software do about it? |
| [Hot-plug events](00-board/12-hot-plug.md) | What happens electrically, step by step, when USB, a microSD card, headphones or the battery connection change, and what must software do at each step? |
| [Thermal](00-board/13-thermal.md) | How hot can the board get, what heats it, and what can software know about temperature? |
| [Control surface (every electrical lever)](00-board/14-control-surface.md) | Which electrical levers does software hold, what is each one's safe default, allowed states, order constraints and failure, how must the pins sit in each system mode, and what must never be done? |
| [Analog audio chain (DAC → switch → output stage → jacks)](00-board/15-analog-audio-chain.md) | How does the analog signal travel from the DAC to the jacks, what can switch or mute it, and at what levels? |

## CS43198: the DAC

| Page | What it answers |
|---|---|
| [CS43198 DAC: identity and role on the board](01-cs43198-dac/01-identity-and-role.md) | Which chip converts the player's audio, how sure are we of it, and what is its job on this board? |
| [CS43198: interfaces (I2C, I2S, RESET, supplies, pin limits)](01-cs43198-dac/02-interfaces.md) | Through which pins does software reach the DAC, at what levels and timings, and what must never be done to them? |
| [CS43198: registers used, and the safety registers](01-cs43198-dac/03-registers-used-and-safety-registers.md) | Which DAC registers does the player write, what do they mean, and which of them can hurt a listener if wrong? |
| [CS43198: power-up and power-down sequences](01-cs43198-dac/04-power-sequences.md) | In what order must the DAC's supply, reset, clocks, serial port and output stage be brought up and down so that it neither pops nor locks up? |
| [CS43198: clocking and sample rates](01-cs43198-dac/05-clocking-and-rates.md) | Where does the DAC get its clocks, which rates can it take, and what do the two unrelated clock domains mean? |
| [CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks](01-cs43198-dac/06-ramps-and-auto-mute.md) | What do the DAC's own ramp, zero-cross and auto-mute do, why does a volume detent click, and what does that mean for pause, seek and volume? |
| [CS43198: the internal IIR filter (a hardware EQ)](01-cs43198-dac/07-internal-iir-filter.md) | Can the DAC's own programmable filter serve as an EQ, and what must software check before it writes coefficients? |
| [CS43198: native DSD and DoP with unrelated clocks](01-cs43198-dac/08-dsd-and-dop.md) | Can the player send DSD to the CS43198 directly instead of converting it to PCM on core B? |
| [CS43198: errata and known behaviour (DRE, NOS pop, reserved codes)](01-cs43198-dac/09-errata.md) | What does the chip do that its data sheet does not say, and what must the driver do about it? |
| [CS43198: faults, and scrubbing by read-back](01-cs43198-dac/10-faults-and-scrubbing.md) | What can go wrong inside the DAC (brown-out, ESD, wrong order, stuck bus), how does software notice, and how does it recover? |
| [CS43198: energy per state](01-cs43198-dac/11-energy.md) | How much does the DAC cost the battery in each state, and what can software change? |

## RT6863: the headphone amplifier

| Page | What it answers |
|---|---|
| [RT6863: identity, outputs and the level it can deliver](02-rt6863-amplifier/01-identity-and-outputs.md) | What is the amplifier between the DAC and the jacks, what does it drive, and how loud can it get? |
| [RT6863: the enable line and the disputed mute line](02-rt6863-amplifier/02-enable-and-mute-lines.md) | Which SoC lines switch the amplifier and silence the output, and which one may software rely on as "the silencer"? |
| [RT6863: pops, and its order with the DAC and the mute](02-rt6863-amplifier/03-pops-and-sequencing.md) | In which order do the amplifier enable, the DAC's output stage, the source switch and the mute move, so that nothing audible reaches the headphones, even when the power collapses half-way through a power-off? |
| [RT6863: idle power, and when the amplifier may be off](02-rt6863-amplifier/04-idle-power.md) | What does the amplifier cost when nothing is heard, and in which modes may software switch it off? |
| [RT6863: behaviour under brown-out, overload and heat](02-rt6863-amplifier/05-faults.md) | What does the amplifier do at a low battery, a shorted output, overheating or a SoC reset, and what can software do? |

## ALC5686: the USB audio chip

| Page | What it answers |
|---|---|
| [ALC5686: identity and role (USB DAC mode, microphone)](03-alc5686-usb-audio/01-identity-and-role.md) | What is the second audio chip, and where does the sound come from in USB DAC mode? |
| [ALC5686: pins, reset and power (no reset, no enable; VBUS-fed)](03-alc5686-usb-audio/02-pins-reset-power.md) | How can the RKNanoD start, stop or reset the ALC5686, and where does its power come from? |
| [ALC5686: formats, rates, volume, HID buttons and the microphone](03-alc5686-usb-audio/03-formats-volume-buttons-mic.md) | What can the ALC5686 play and record, how is its volume set, and can the player's wheel control it? |
| [ALC5686: host suspend and unplugging in USB DAC mode](03-alc5686-usb-audio/04-suspend-and-unplug.md) | What happens when the computer suspends or the cable is pulled while the ALC5686 owns the USB lines, and what can the RKNanoD do about it? |
| [The USB data path: which chip owns D± (GPIO0_14)](03-alc5686-usb-audio/05-usb-switch-7227.md) | On this board, which SoC line decides whether the USB-C data pair reaches the SoC or the USB audio chip (ALC5686), what does a reset leave, and what does handing the pair to the audio chip make visible to the computer? |
| [Could the ALC5686 feed the CS43198? (48 kHz only, not on this board)](03-alc5686-usb-audio/06-feeding-the-cs43198.md) | Could USB DAC mode play through the CS43198 by having the ALC5686 drive it over I2S, and does the board do that? |
| [ALC5686 and USB DAC mode: what stays unknown, corrections for owners](03-alc5686-usb-audio/07-open-and-corrections.md) | After the research, what is still unknown about the ALC5686 and its switches, how is each item closed, and which earlier statements about it are stale? |

## AC6956C: the Bluetooth module

| Page | What it answers |
|---|---|
| [Bluetooth module: JieLi AC6956C, how it was identified](04-ac6956c-bluetooth/01-identity.md) | Which chip is the Bluetooth transmitter, how sure is that, and what kind of thing is it? |
| [Bluetooth module: the UART command set (ours, stock's use, the Echo Mini's)](04-ac6956c-bluetooth/02-command-set.md) | What does the module understand on its UART, how does it answer, how fast, and what decides whether its speaker plays? |
| [Bluetooth module: what it does with the speaker's keys](04-ac6956c-bluetooth/03-key-forwarding.md) | When the user presses a key on the speaker or headphones, what does the module tell the player, and can the player take it at face value? |
| [Bluetooth profile rules (A2DP, AVDTP, AVRCP) that bind the player](04-ac6956c-bluetooth/04-profile-rules.md) | Which rules of the Bluetooth profiles constrain how the player drives a closed A2DP source module? |
| [Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) | How long does the module wait for things, and how should the player feed its analog input so the Bluetooth stream sounds as good as the chip allows? |
| [Bluetooth module: the measured lag and why play/pause inverts](04-ac6956c-bluetooth/06-lag-and-inverted-play-pause.md) | Why did the speaker play while the player said "rests" and stay silent while it said "runs", and is the module late? |
| [Bluetooth module: power (GPIO2_7) and back-powering through the UART pins](04-ac6956c-bluetooth/07-power-and-back-powering.md) | How is the module powered, what happens when our UART lines are high while it is off, and what does it do on power-up? |
| [Bluetooth module as a closed radio computer: no update path, BrakTooth-class risk](04-ac6956c-bluetooth/08-closed-radio-computer.md) | What can an attacker in radio range do through the module, and what can the player do about it? |
| [Bluetooth module: energy by state](04-ac6956c-bluetooth/09-energy.md) | What does Bluetooth cost the battery, and what can software change? |

## TM3F04GUAI: the internal storage

| Page | What it answers |
|---|---|
| [TM3F04GUAI: identity and geometry](05-tm3f04guai-sd-nand/01-identity-and-geometry.md) | What is the internal storage chip, how does it present itself on the bus, and which geometry numbers (capacity, addressing, block lengths, erase unit) must everything above it respect? |
| [TM3F04GUAI: write and read behaviour](05-tm3f04guai-sd-nand/02-write-behaviour.md) | How long does the internal chip take to read and to write, where do the long pauses come from, and which numbers must the storage and sound layers plan with? |
| [TM3F04GUAI: power loss and resets during a write](05-tm3f04guai-sd-nand/03-power-loss-during-write.md) | What happens to the internal chip's data when power is cut, or the SoC resets, while a write or erase is in flight? |
| [TM3F04GUAI: sleep and energy](05-tm3f04guai-sd-nand/04-sleep-and-energy.md) | What does the internal chip cost in energy, when does it sleep, and what can the kernel do about it? |
| [TM3F04GUAI: lock and write-protect support](05-tm3f04guai-sd-nand/05-lock-and-write-protect-support.md) | Can the internal chip be locked by a password or frozen read-only, the two kinds of damage that outlive every reset and reflash? |
| [TM3F04GUAI: the layout found on one unit](05-tm3f04guai-sd-nand/06-layout-on-this-unit.md) | What lies where on the internal chip of the one player that was measured, and how do those regions sit against its erase blocks? |

## microSD cards

| Page | What it answers |
|---|---|
| [microSD cards: variety and limits](06-microsd-cards/01-variety-and-limits.md) | The microSD slot takes any card its owner has. What range of behaviour must the kernel expect from "a microSD card", as opposed to what the SD specification promises? |
| [microSD cards: fake capacity](06-microsd-cards/02-fake-capacity.md) | Counterfeit cards report more sectors than they store and alias high addresses onto low ones. What does that do to the player, and can it be found before damage? |
| [microSD cards: cards from other players](06-microsd-cards/03-cards-from-other-players.md) | What does a card that lives in another player (typically an Android-based DAP) look like, and what does its hardware force on any firmware that touches it? |
| [microSD slot and card detect](06-microsd-cards/04-slot-and-detect.md) | What is the microSD slot electrically and mechanically, how does the card detect behave, and what do insertion and removal do to the board? |

## JD9853: the screen

| Page | What it answers |
|---|---|
| [JD9853 panel: identity and glass](07-jd9853-panel/01-identity-and-glass.md) | What is the display module, what shape does its glass have, and how does its controller's native geometry map onto the 296 × 240 screen the owner sees? |
| [JD9853 panel: commands used and commands forbidden](07-jd9853-panel/02-commands-used-and-forbidden.md) | Which panel commands does the system send, in which bus mode, and which must never be sent? |
| [JD9853 panel: the sleep state machine](07-jd9853-panel/03-sleep-state-machine.md) | What timing does the controller demand around sleep, and what does sleep keep? |
| [JD9853 panel: hardware reset and the shared JTAG pin](07-jd9853-panel/04-reset.md) | How must the panel be reset, and what else sits on its reset pin? |
| [JD9853 panel: bus timing limits](07-jd9853-panel/05-bus-timing.md) | How fast may the 8-bit i8080 bus to the panel run, and how far are today's settings from the controller's limits? |
| [JD9853 panel: refresh and scan](07-jd9853-panel/06-refresh-and-scan.md) | How does the panel refresh itself, in which direction does it scan, how precise is its period, and what can the SoC see of it? |
| [JD9853 panel: consequences of a write-only bus](07-jd9853-panel/07-write-only-consequences.md) | With no RD and no TE wired, what can the system never know about the panel, and what follows? |
| [JD9853 panel: energy](07-jd9853-panel/08-energy.md) | What does the panel (controller + glass, without the backlight) cost, and which states move it? |

## Backlight

| Page | What it answers |
|---|---|
| [Backlight driver: identity and limits](08-backlight-driver/01-identity-and-limits.md) | What drives the four backlight LEDs, and which pulse widths and pauses does that driver accept? |
| [Backlight driver: from PWM setting to LED current and light](08-backlight-driver/02-pwm-to-current.md) | How does a PWM setting turn into LED current and perceived light on this board? |
| [Backlight: energy](08-backlight-driver/03-energy.md) | What does the backlight cost, and how large is it next to the rest of the player? |

## Volume wheel

| Page | What it answers |
|---|---|
| [ALPS wheel: mechanics and states](09-alps-wheel/01-mechanics-and-states.md) | What is the volume wheel electrically and mechanically: pins, detents, states, rest positions, and what it costs at rest? |
| [ALPS wheel: contact bounce](09-alps-wheel/02-bounce.md) | How do the wheel's contacts bounce, and what sampling does that physically require? |
| [ALPS wheel: pressing while turning](09-alps-wheel/03-push-switch-interaction.md) | The wheel is also the Power key (its press is PLAYON): what do press and rotation do to each other? |

## Keys

| Page | What it answers |
|---|---|
| [Key ladder: the circuit](10-key-ladder/01-circuit.md) | What circuit turns the eight front keys into ADC codes, and what follows from its structure? |
| [Key ladder: measured ramps, drift and per-unit thresholds](10-key-ladder/02-measured-ramps-and-drift.md) | How does the code move during a press and a release, how far can settled codes drift, and what does that force on the borders? |
| [Key ladder: D-pad Right as the loader key](10-key-ladder/03-right-key-loader-role.md) | Why is D-pad Right special, and what does its role in the boot loader impose on later software? |

## Power key and power latch

| Page | What it answers |
|---|---|
| [Power key and the power latch](11-power-key-and-latch/01-latch-circuit.md) | How does the board switch itself on and stay on, and what can software do about it? |
| [The eight-second power cut](11-power-key-and-latch/02-eight-second-cut.md) | What is the hardware long-press cut, when does it fire, what does it reset, and what must software do before it? |
| [PLAYON rising by itself after VBUS](11-power-key-and-latch/03-playon-after-vbus.md) | Why does the Power input go high when USB is plugged in with nobody touching the wheel, and what does that impose? |

## Charger

| Page | What it answers |
|---|---|
| [Charger: identity and behaviour](12-charger/01-identity-and-behaviour.md) | Which charger is on the board, how does it behave, and what can software control? |
| [Charger: the STAT pin (GPIO2_3)](12-charger/02-stat-pin.md) | What does GPIO2_3 tell software about charging? |
| [Charger: charge safety lives outside software](12-charger/03-safety-outside-software.md) | Can any software behaviour overcharge, overheat or over-discharge the cell? |

## Battery

| Page | What it answers |
|---|---|
| [Battery: the cell and its charge curve](13-battery-and-protection/01-cell-and-percent-curve.md) | What cell is in the player, how does its voltage relate to its charge, and what does that mean for the percentage shown? |
| [Battery: the protection PCB](13-battery-and-protection/02-protection-pcb.md) | What protects the cell, what trips it, and what does a trip look like to the system? |
| [Battery: relaxation after a cable change](13-battery-and-protection/03-relaxation.md) | How long after plugging or unplugging USB does the cell voltage mean something again? |
| [Battery: low voltage, load peaks and cold cells](13-battery-and-protection/04-low-voltage-and-peaks.md) | How low may the cell go, how do load peaks, age and cold move that, and can the battery reading be trusted there? |

## Regulators and rails

| Page | What it answers |
|---|---|
| [Regulators and rails](14-regulators-and-rails/01-ldo-and-rails.md) | Which supply rails does the board need, which parts make them, and at what battery voltage does the 3.3 V IO rail stop being legal? |
| [Hold-up time and the missing brown-out detector](14-regulators-and-rails/02-hold-up-and-no-bod.md) | When the supply goes, how long do the rails last, and does the chip notice a sagging supply? |

## AT85163S: the clock chip

| Page | What it answers |
|---|---|
| [AT85163S RTC: identity and registers](15-at85163s-rtc/01-identity-and-registers.md) | What keeps the wall-clock time on the AP30, how is it reached, and what does its register map look like? |
| [AT85163S RTC: the VL flag, drift and what time may be trusted for](15-at85163s-rtc/02-vl-flag-and-trust.md) | When is the RTC's time valid, and what can anything built on this board use it for? |

## Headphone detection

| Page | What it answers |
|---|---|
| [Headphone detect: the circuit](16-headphone-detect/01-detect-circuit.md) | How can software know that a headphone is plugged in, and what happens electrically while a plug goes in? |

## Parts not identified yet

| Page | What it answers |
|---|---|
| [Unidentified chips and the GPIO2_14 line](17-unidentified-parts/01-unknown-chips-and-gpio2-14.md) | Which chips on the board are still unidentified, what could each be, how is each identified without risk, and what is the line GPIO2_14? |
| [U7 "A80Q": the analog audio switch ahead of the amplifier (candidate WSP6580Q)](17-unidentified-parts/02-u7-a80q-audio-switch.md) | What is U7, the 16-lead part marked `A80Q` beside the 3.5 mm jack, what can it do to the sound, and what does any software that drives its lines have to respect? |

## SGM7227: the USB switch

| Page | What it answers |
|---|---|
| [U8 "7227": the USB 2.0 DPDT switch (SGM7227 Rev B.2)](18-sgm7227-usb-switch/01-identity-switching-and-timing.md) | What is U8, the switch that hands the USB-C data pair to either the SoC or the USB audio chip, and what do its electrical limits demand from any software that flips it? |
