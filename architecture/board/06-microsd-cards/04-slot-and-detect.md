# A3.06.04 microSD slot and card detect

> A3.06.04 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What is the microSD slot electrically and mechanically, how does the card detect behave, and what do insertion and removal do to
the board?
**Answer.** The slot (J5) sits on the SDMMC host (4-bit, HS 50 MHz, VCC_2 IO bank). Card detect is **GPIO0_11, active low, with a pad
pull-up**, polled by stock; the host's own CDETECT input is not muxed, so its hardware debounce is unusable. **No card power switch is known**,
so VDD is probably always on: insertion is a hot plug onto a live rail, which can dip it by charge sharing (≈ 0.3 V for 1 µF into 10 µF, near
the SoC's 2.97 V IO minimum if shared), and removal is a power cut at a moment the owner chooses. The detect switch bounces for milliseconds and
may open before or after the data contacts break, so a failed command can be the first sign of removal. GPIO0 is no wake source of the chip's
sleep mode. **Status:** WORKING (socket contact order and slot supply are unknown; T.03.040-C, T.03.213-W, T.03.215-B, T.03.219-W settle
them); when a volume is dropped is OPEN C-58.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030604-1 | Controller: SDMMC (DesignWare MSHC, controller 0) at 0x60020000, IRQ 4 (sdmmc_int), DMAC1 request 12; 4-bit; HS 50 MHz; separate pins and bus from the internal chip | [V TRM:RKNANOD-1.0 Table 2-1 p. 17, DMA request list p. 19, ch. 10 p. 185; M REC:M6a 2026-11-30] | `TRM:RKNANOD-1.0` · `REC:M6a` |
| F.030604-2 | Card detect = **GPIO0_11 (GPIO0_B3, ball B6), active low**, pad pull-up, in the IO1 (VCC_1) domain; stock polls it (no detect interrupt); the host's CDETECT pin is not muxed (the SDMMC mux covers GPIO1_A5..B2 only) | [V prelim DS:RKNANOD-1.8 Table 2-2 p. 21 (B6, pull up, IO1); V stock V1.7.8; M REC:M6a 2026-11-30] | `DS:RKNANOD-1.8` · `STOCK:V1.7.8` · `NOTES:spec-storage` |
| F.030604-3 | The host has a card-detect debounce register (DEBNCE, "typical debounce time is 5-25 ms", reset 0xFFFFFF host clocks), usable only if the detect reaches the host's CD input; here it does not | [V TRM:RKNANOD-1.0 ch. 10.4.2 p. 202 (SDMMC_DEBNCE)] | `TRM:RKNANOD-1.0` |
| F.030604-4 | GPIO0 can interrupt (gpio0_int, IRQ 38): edge or level, one polarity per pin, no both-edges mode; a debounce enable exists (2 pclk periods) | [V TRM:RKNANOD-1.0 Table 2-1 p. 18, ch. 19.4.1] | `TRM:RKNANOD-1.0` |
| F.030604-5 | Card power: no switch known; PWREN's effect on the slot unknown; the SDMMC mux has no power pin (the EMMC host's PWREN is muxed to GPIO0_A0) | [U board; V prelim DS:RKNANOD-1.8 Table 2-2 p. 22] | `DS:RKNANOD-1.8` · `NOTES:spec-storage` |
| F.030604-6 | Contact sequence of the socket: unknown (socket part unknown); microSD contacts are all the same length, so VDD, GND and signals touch in an order set by how the card enters | [U; S microSD mechanics] | `NOTES:research` |
| F.030604-7 | A signal pad that touches before GND / VDD is fed through the SoC's pad pull-ups (33-62 kΩ at 3.3 V): ≤ 0.1 mA per line, harmless | [D from V prelim DS:RKNANOD-1.8 Table 3-4 p. 36 (pull-up 33 / 41 / 62 kΩ)] | `DS:RKNANOD-1.8` |
| F.030604-8 | Detect switch bounce: a published study found bounce mostly ≤ ≈ 6 ms with rare outliers far longer; a socket's leaf switch is in that class | [S Ganssle, "A Guide to Debouncing" (2004)] | `NOTES:research` |
| F.030604-9 | Hot insertion onto a live VDD: ΔV ≈ V × C_card / (C_card + C_rail); C_card = 1 µF, C_rail = 10 µF → 0.30 V on 3.3 V; the 3.3 V IO domain needs ≥ 2.97 V | [D; V prelim DS:RKNANOD-1.8 Table 3-2 p. 35] | `DS:RKNANOD-1.8` |
| F.030604-10 | Card power-up rules: VDD within 250 ms to its minimum, ramp 0.1-35 ms advised, then ≥ 1 ms and 74 clocks before CMD0; ACMD41 ready within 1 s | [S SPEC:SD-PL-3.01 § 6.4.1] | `SPEC:SD-PL-3.01` |
| F.030604-11 | The SD specification asks for DAT, CMD, CLK low while VDD is off | [S SPEC:SD-PL-3.01 § 6.4.2] | `SPEC:SD-PL-3.01` |
| F.030604-12 | Settle times in today's code: the base task attaches a card after 500 ms of stable "in"; a card whose pin reads open is torn down **on the first pass that sees it** (no "out" window; the pass runs at least every 50 ms, every 2 ms while a backlight change is due, and on every input event); only a card that stopped answering while still in is hidden for 100 ms; Linux waits 200 ms after a detect change | [V munix@8e4d7b4:products/ap30-player/main.c (card_watch, slot_has_card), services/cardslot/cardslot.c (HIDDEN_MS); V Linux drivers/mmc/core/slot-gpio.c] | `CODE:munix@8e4d7b4` · `NOTES:research` |
| F.030604-13 | Removal: contacts break in arbitrary order within ms; a read in flight sees a response timeout, CRC errors, possibly a hardware-locked error in the controller; a write in flight is cut (sectors, paired pages on TLC / QLC, controller tables) | [D; V Linux commit 7a3c56773e7b; S FAST'13] | `NOTES:research` |
| F.030604-14 | The detect switch may open after the data contacts break, or before: the first sign of removal can be a failed command | [S; D] | `NOTES:research` |
| F.030604-15 | After removal DAT0 may float high through the pull-up ("not busy") or low (busy for ever without the clock) | [D] | `NOTES:research` |
| F.030604-16 | A push-push socket's contacts can open for ms under shock; in the emulator, contact lost for 20-50 ms during playback made the player skip every song until the silent-card handling was added | [D; E emulator run] | `NOTES:research` |
| F.030604-17 | During a read, the slot reading empty for 1 ms ends the wait: a read under way when the card is pulled ends within about 4 ms instead of at its limit (200 ms and more) | [V munix@8e4d7b4:soc/rknanod/mshc/mshc.c (slot_empty), component.toml option `presence` (on in the player's image.toml); E emulator (≈ 4 ms vs 202 ms)] | `CODE:munix@8e4d7b4` |
| F.030604-18 | The wake sources of the chip's sleep mode are GPIO2 pins only (≥ 200 µs pulses): the card detect (GPIO0_11) cannot wake it | [V TRM:RKNANOD-1.0 ch. 5.5.2 p. 112] | `TRM:RKNANOD-1.0` |
| F.030604-19 | While VD_LOGIC is off, GPIO0 / 1 pad controls come through clamps whose value is unknown; the detect input is in that domain | [V TRM:RKNANOD-1.0 Fig 5-3 p. 112; U clamp values] | `TRM:RKNANOD-1.0` |
| F.030604-20 | Stock change handling: a latch compares the GPIO with its last state and raises a "changed" flag; if the card disappears while it is the playing disk, stock switches to the internal disk and posts "disk changed" | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-storage` |
| F.030604-21 | Card idle current with the clock stopped: 70-100 µA (relatives); an inserted, unused card always costs its sleep current (no slot switch) | [S relatives' sheets; D] | `NOTES:research` |
| F.030604-22 | The slot's data, command and clock pins sit on the SoC's VCC_2 IO bank (IO2), shared with I2S1A; default pad pulls up | [V prelim DS:RKNANOD-1.8 Table 2-2 pp. 21-22] | `DS:RKNANOD-1.8` |

## 3. Derivation
**3.1 Settle time.** T_settle ≥ bounce (≤ ≈ 10 ms typical, outliers ≤ ≈ 100 ms) + rail recovery (µs-ms) + the SD specification's 1 ms;
identification then takes its own ≤ 1 s [D]. 500 ms costs only UI latency; 200 ms plus one retry of identification after a failure carries no
extra risk (a failed identification on a moving card is simply repeated) and saves 0.3 s per insertion [D].

**3.2 Rail dip.** Charge sharing (F.030604-9) gives the instantaneous droop before the regulator reacts. Only a shared slot rail makes it a
system matter: a dip below 2.97 V during an internal-flash command can cause a CRC error or response timeout (retried), at worst an IO brown-out
[D]. Size unknown: T.03.215-B scopes it, T.03.029-W checks its effect on internal writes.

**3.3 Removal is a power cut the owner chooses.** Card removal physically equals power loss at an arbitrary instant; every power-loss corruption
mode applies, plus the owner's belief that removal is allowed. The only defences are idleness, visibility of the at-risk window, and detection
after the fact; prevention is impossible [D]. The design lives in C9.06.03 Card removal is a power cut at any instant: what it can tear, and the only three defences.

**3.4 Empty slot.** With no card, a toggling clock and driven lines would meet a freshly mating card before its VDD is stable, against the SD
specification § 6.4.2 [D]. Stopping the clock and leaving lines undriven also costs nothing.

**3.5 Polling against interrupt.** Polling GPIO0_11 from a task that wakes anyway costs one register read [D]. An edge interrupt pays only once
core A stops waking periodically; "any edge" is armed by the level trick (polarity = not the current level), then a settle timer starts and the
line is masked until it ends (bounce gives many edges) [D from F.030604-4].

**3.6 Teardown timing today.** The base task's pass that reads the pin open tears the volume down at once (F.030604-12), so a detect glitch
longer than the gap between two passes (≤ 50 ms, often less) unmounts the card; a glitch shorter than that may pass unseen by the volume but
still ends a read in flight within ~4 ms (F.030604-17) [D]. Waiting for a stable "out" would survive bumps, but re-attaching after a real swap
inside that window is safe only with a card-identity comparison (C-58), which today's code does not make (**MUNIX, not fixed**).

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030604-1 | Identification must wait for a stable "in" longer than the bounce (≥ tens of ms; choice of 200 or 500 ms: C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up) and may retry once on failure | § 3.1 | 4 B timestamp · ~30 B [E] · one GPIO read per pass · 0 | identification of a moving card; spurious failures | WORKING |
| R.030604-2 | No card clock and no driven lines while the slot is empty; stop the clock after a failed identification | § 3.4 | 0 · ~20 B [E] · 2 register writes per removal · saves the clock's pin power | SD spec § 6.4.2 violated; wasted power | WORKING |
| R.030604-3 | I/O must fail fast (1 ms of detect "out" ends a wait); dropping the volume is a separate, slower decision (choice of window and re-attach: C-58, C9.06.05 Two time scales: requests fail fast, the volume waits for a stable "out" — once card identity is compared) | F.030604-16, F.030604-17 | 8 B · ~40 B [E] · one GPIO read per data wait step · 0 | 200 ms timeout chains; skipped songs on a jolt | OPEN C-58 |
| R.030604-4 | A command timeout followed by an open detect within 200 ms is a removal, not a card fault; a failure with the detect still closed is answered by one re-identification | F.030604-14 | 0 · ~30 B [E] · 0 · 0 | a removed card reported as broken, or endless retries | WORKING |
| R.030604-5 | On removal: stop the card clock, abort DMA (full FIFO / DMA reset), fail pending requests "removed", never retry | F.030604-15 | 0 · ~40 B [E] · a few register writes · 0 | a wait on a busy that never ends | WORKING |
| R.030604-6 | No internal-flash write should start in the first ~50 ms after a detect edge while the insertion dip is unmeasured (choice of window: C6.01.08 Write admission and fences) | § 3.2 | 4 B · ~16 B [E] · one compare per write · 0 | a write during an IO dip | WORKING |
| R.030604-7 | Card identity = CID + volume serial, never "same slot, same card" | F.030604-14, C-58 | 24 B per card · ~40 B [E] · one compare per attach · 0 | cached FAT / directory data reused on another card | SETTLED (forced by F.030604-14) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030604-1 | Card in at boot | identify after the settle time (the card may be seconds or ms old) | none |
| E.030604-2 | Card out while playing from it | fast fail, fade within the buffer, volume dropped, player stopped or on internal | none |
| E.030604-3 | Contact glitch 20-100 ms | same card, same place | T.10.182-E |
| E.030604-4 | A different card inserted within the settle window | identity differs → full remount | none |
| E.030604-5 | Card silent while still in (no answer) | re-identify; after N failures report, stop the clock, ask for re-insertion (no power cycle) | T.03.214-W |
| E.030604-6 | Card shorts VDD (damaged or hostile) | if the slot shares the IO rail the system browns out; no defence unless the slot supply is switchable (**hardware** (no software can fix it)); count resets that follow an insertion | T.03.040-C |
| E.030604-7 | Chip in sleep mode with a card inserted or removed | not seen until wake (GPIO0 is no wake source); read the detect again at every wake | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030604-1 | 200 ms settle + one identification retry | 0.3 s per insertion | none | high | none | C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up |
| O.030604-2 | Edge interrupt on GPIO0_11 with a masked settle timer | no periodic wake for the slot | 8 B · ~60 B [E] · one interrupt per edge burst · saves the periodic wake | medium | idle design without periodic wakes | [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md) |
| O.030604-3 | Card clock stopped when idle (low-power bit) | 70-100 µA card idle instead of the awake current | 0 · ~8 B [E] · 0 · stuck-busy risk | medium | T.03.203-W | C4.02.02 SD clock gating |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030604-1 | Card data in flight and its neighbours | removal during a write | the write-open record (C9.06.04 The persistent "write open" record per card identity, and the card-identity rule) at the next insertion | a volume check before trust | few, batched writes; a "writing" indicator |
| C.030604-2 | An internal-flash command at insertion | rail dip | CRC error, timeout | retry as a whole | R.030604-6 |

## 8. Protection and security
A card is the easiest physical input: anyone can insert one. Electrically, a shorting card can brown out the board if the rail is shared (no
defence without a switch). Logically: hostile content ([A3.06.01 microSD cards: variety and limits](01-variety-and-limits.md),
C6.02.04 Hostile volumes: every field checked, every walk bounded). Detect spoofing (a glitching detect line) can
only cause unmount / remount churn; identity checks stop data mix-ups. Cost: none beyond the rules. No persistence from the detect line itself.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Is the slot VDD switched (PWREN / load switch)? (F.030604-5, -21) | T.03.040-C and T.03.214-W (device variant) | no switch; the card still answers after PWREN 0 | a switch / no answer, then identification works | R.030604-5, E.030604-6 |
| Contact order at removal (F.030604-6, -14) | T.03.213-W | 50 pulls during reads: the detect opens before the first failed command in most | failures before the detect: commands must not wait for the GPIO | R.030604-4 |
| Rail dip at insertion (F.030604-9) | T.03.215-B | dip < 0.3 V, recovery < 100 µs | below 2.97 V | R.030604-6 |
| Effect on internal writes | T.03.029-W | 0 mismatches, 0 resets over 20 insertions | a mismatch or reset | R.030604-6 |
| Detect bounce length (F.030604-8) | T.03.219-W | GPIO0_11 logged at 100 µs through 30 insertions and removals: bursts ≤ 10 ms | bursts > 100 ms | R.030604-1 settle |
| Detect glitches during playback (C-58) | T.10.182-E | glitches of 20-150 ms do not unmount once a window and an identity check exist | — | C-58, R.030604-3 |
| GPIO0 clamp values with VD_LOGIC off (F.030604-19) | none (needs a sleep-mode design first; no device test planned) | detect read valid after wake | — | E.030604-7 |

## 10. Cross-links
- [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](../../chip/18-mshc/07-sdmmc-host.md) — the SDMMC host and its CD input.
- [A2.07.03 GPIO: pin interrupts, the debounce that is not contact debouncing, and GPIO2 as the only wake source](../../chip/07-gpio/03-interrupts-debounce-wake.md) — why GPIO0 cannot wake the chip.
- [A1.07.01 Contact bounce: the physics, the m-of-m sampler theorem, and why GPIO hardware debounce does not help](../../physics/07-electromechanics-and-perception/01-contact-bounce.md) — switch bounce in general.
- [A3.00.12 Hot-plug events](../00-board/12-hot-plug.md) — every hot-plug event of the board.
- C9.06.01 microSD insertion: the settle bound, the rail dip, and attach only once every part is up — the settle time chosen.
- C9.06.02 The empty slot and the idle card: no clock into an empty slot, a low-power clock for an idle card — clock and lines with no card.
- C9.06.03 Card removal is a power cut at any instant: what it can tear, and the only three defences — removal as a chosen power cut.
- C9.06.05 Two time scales: requests fail fast, the volume waits for a stable "out" — once card identity is compared — I/O failing within ms of removal.
- C9.06.06 Card lost while playing from it: fade within the smallest buffered time, then stop — what playback does when the card goes.
- C10.06.03 Card removal (and insertion) in the middle of a transfer — removal as a fault.
- C1.01.27 microSD card and slot — the microSD driver contract.
- R1.01.58 C-58 When a microSD volume is torn down after the detect pin opens — C-58, when a volume is dropped.
- [A3.06.01 microSD cards: variety and limits](01-variety-and-limits.md) — what the card itself may do.
- [A3.05.03 TM3F04GUAI: power loss and resets during a write](../05-tm3f04guai-sd-nand/03-power-loss-during-write.md) — no power cycle on either host.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (Table 2-1, ch. 5.5.2, ch. 10, ch. 19) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (Tables 2-2, 3-2, 3-4; electrical tables preliminary) |
| `SPEC:SD-PL-3.01` | SD Association Physical Layer Simplified Specification 3.01 ([S]) |
| `REC:M6a` | device record M6a "M6a: storage, read-only (T4, part 1)", run 2026-11-30 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:spec-storage` | AP30 project notes: storage specification (private, summarised on the AP30 site) |
| `NOTES:research` | AP30 project research notes (private; Ganssle, Linux, FAST'13, relatives); conclusions re-derived in § 3 |
