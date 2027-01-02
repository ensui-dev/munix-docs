# A3.07.02 JD9853 panel: commands used and commands forbidden

> A3.07.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** Which panel commands does the system send, in which bus mode, and which must never be sent?
**Answer.** The set is the stock init table (identical to the reference module's: vendor unlock `DF 98 53`, page select `DE`, power and gamma
registers, COLMOD 0x05, MADCTL A0) plus the standard run-time commands SLPIN / SLPOUT, DISPOFF / DISPON, CASET / RASET / RAMWR, MADCTL,
NORON, VSCRDEF / VSCRSADD, IDMON / IDMOFF and, as an experiment only, the C4 frame-rate page. **Commands and their parameters go in byte
mode**: a command store in a split mode sends extra NOP cycles that break CASET / RAMWR. **Never sent: anything in the vendor space beyond the
built-in table**: the JD9853 keeps gamma, VCOM-class voltages and ID in one-time-programmable cells with an on-chip programming voltage, reached
through vendor commands the data sheet leaves "TBD", so a stray write could be irreversible; no read commands (no RD); no raw-command
interface for apps.
**Status:** SETTLED.

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030702-1 | Init table = the reference module's demo bytes in the same order (vendor registers, both gamma tables), MADCTL A0 instead of 00 | [S research comparison with the reference module's demo table; V munix@8e4d7b4:boards/ap30/panel/panel.c (init_seq)] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.030702-2 | COLMOD 0x05 = RGB565 (stock init step 24) | [V stock V1.7.8; V prelim DS:JD9853-V1.01 § 9.2.30 p. 143] | `STOCK:V1.7.8` · `DS:JD9853-V1.01` |
| F.030702-3 | Sleep timing: after SLPIN 5 ms before the next command and 120 ms before SLPOUT; after SLPOUT 5 ms before the next command and 120 ms before SLPIN ([A3.07.03 JD9853 panel: the sleep state machine](03-sleep-state-machine.md)) | [V prelim DS:JD9853-V1.01 § 9.2.11 p. 111, § 9.2.12 p. 113] | `DS:JD9853-V1.01` |
| F.030702-4 | SWRESET writes the registers to their software-reset defaults and leaves the frame memory unaffected; 5 ms before the next command; sent in sleep-in mode, 120 ms before SLPOUT; "SWRESET should not be sent when the display module is not in SLPIN mode"; the hardware reset does the same and also ends in sleep-in | [V prelim DS:JD9853-V1.01 § 9.2.2 p. 94, § 9.2.11 p. 111 (default after HW / SW reset: sleep in)] | `DS:JD9853-V1.01` |
| F.030702-5 | TE on: `35 00` (mode 1, V-blank only) or `35 01` (mode 2); the scan-line read GSCAN 45h needs RD | [V prelim DS:JD9853-V1.01 § 9.2.25 p. 134, § 9.2.33 p. 149] | `DS:JD9853-V1.01` |
| F.030702-6 | 42 Hz sequence (experiment): `DF 98 53, DE 00, C4 08 00 94 79 25 0A 16 79 25 0A 16 82`; all 12 parameter bytes are sent; not in the built-in table and not known to be safe ⚠ **Can make the player unusable for good:** a wrong vendor command may program the panel's one-time memory (§ 3.3). | [S reference module's demo comment; V prelim DS:JD9853-V1.01 § 9.1.2 p. 92 (TBD)] | `NOTES:research` · `DS:JD9853-V1.01` |
| F.030702-7 | A command store in a split mode sends more than one command cycle; the extra 0x00 (NOP) broke CASET / RAMWR | [M REC:M4 2026-11-25 R6] | `REC:M4` |
| F.030702-8 | Two-phase split sends the **high** byte of a 16-bit store first; four-phase sends the upper half-word first (lower first with hw_swap) | [V TRM:RKNANOD-1.0 ch. 15.4 p. 287 ff.; M REC:M4 2026-11-25 R7 / R8] | `TRM:RKNANOD-1.0` · `REC:M4` |
| F.030702-9 | Stores to CMD, DATA and CON stay in order with the VOP FIFO; a VOP register read right after a command store with the FIFO not empty corrupted the transfer; a CON write with words queued cut queued bursts | [M REC:M4 2026-11-25 R3-R5; M REC:T10 2026-12-21] | `REC:M4` · `REC:T10` |
| F.030702-10 | The JD9853 holds one-time-programmable memory (gamma once; VGMP / VGSP / VGMN / VGSN three times; ID twice) and an on-chip OTP programming-voltage generator (VPP 8.0-8.5 V); the commands that program it are in the vendor ("user") command set, which the sheet leaves "TBD" | [V prelim DS:JD9853-V1.01 § 3 p. 11, § 10.2 p. 156 (VPP), § 9.1.2 p. 92 and § 9.3 p. 154 (TBD); U which commands] | `DS:JD9853-V1.01` |
| F.030702-11 | Idle mode 39h (8 colours) and partial mode 12h / 30h rank below normal mode in power, without figures | [V prelim DS:JD9853-V1.01 § 8.6.1 p. 83] | `DS:JD9853-V1.01` |
| F.030702-12 | Memory and bus work during sleep ("MCU interface and memory are still working and the memory keeps its contents"): RAMWR is legal while asleep | [V prelim DS:JD9853-V1.01 § 9.2.11 p. 111, § 8.6.1 p. 83; M REC:M4 2026-11-25 R10] | `DS:JD9853-V1.01` · `REC:M4` |
| F.A30702-1 | MUNIX's display service writes MADCTL 00 (native orientation) after the table and sends every flush with its own CASET / RASET / RAMWR; the stock table starts with SWRESET + 10 ms and ends with SLPOUT + 120 ms, DISPON | [V munix@8e4d7b4:services/display/disp.c (disp_init, flush), boards/ap30/panel/panel.c] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**3.1 Why byte mode for commands.** In split modes the VOP turns one 16- or 32-bit store into 2 or 4 strobes; with RS = command for the whole
store, the extra strobes are extra command cycles (0x00 = NOP) [M REC:M4 2026-11-25 R6]. A NOP between CASET and its parameters shifts the
parameter stream: the panel ignores the window or the update [D]. Whether a command store in two-phase can be made to work by byte order
(0x002A against 0x2A00) is open (C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only);
until then commands stay in byte mode.

**3.2 Why every pixel transfer re-sends its window.** A lost or extra byte inside RAMWR shifts the rest of that transfer; the next CASET /
RASET / RAMWR re-synchronises the panel's address counter, so damage is bounded to one rectangle [D].

**3.3 Why the vendor space is closed.** Irreversible harm needs a non-volatile write; the only non-volatile cells in this controller are its
OTP cells, and it programs them with its own voltage generator, so no external supply gates a programming sequence (F.030702-10) [D] (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). The
programming commands are undocumented. The stock table is known to be harmless (it runs on every boot); any other vendor command is unknown
[D]. So the allowed set = the stock table ∪ the standard commands of § 9.1.1.

> ⚠ **Can make the player unusable for good:** a vendor command that programs the panel's one-time memory (gamma, voltages, ID) cannot be undone, and a wrong value can leave the screen wrong or dark for good. MUNIX sends only the built-in table (R.030702-1); native code built into the image could send more.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030702-1 | Never send vendor / OTP commands beyond the built-in table; no raw-command interface; the table is data in the image | § 3.3 | 0 · 0 · 0 · 0 | irreversible panel damage (gamma / voltage / ID OTP) | SETTLED (forced by F.030702-10) |
| R.030702-2 | Commands and parameters only in byte mode (or a proven alternative); pixel data in a split mode | § 3.1 | 0 · ~20 B [E] (mode switches) · one FIFO drain per switch · 0 | blank or ignored updates | SETTLED (forced by F.030702-7) |
| R.030702-3 | Every pixel transfer starts with its own CASET / RASET / RAMWR | § 3.2 | 0 · 0 · 11 bytes of bus per transfer (11 × 67.5 ns ≈ 0.74 µs) · 0 | one slip damages the whole session | SETTLED (forced by F.030702-7) |
| R.030702-4 | No VOP register read and no CON write while the FIFO holds data | F.030702-9 | 0 · ~40 B [E] · one drain wait per mode change · 0 | corrupted transfers | SETTLED (forced by F.030702-9) |
| R.030702-5 | A C4 frame-rate change, if ever tried, must send all 12 bytes at once and change the pacing constant with it (the register is undocumented) | F.030702-6 | 0 · 0 · 0 · 0 | flicker; pacing drift | WORKING (T.03.223-W) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030702-1 | Hardware scroll left active when an app exits | re-assert NORON and scroll start 0 on every app switch | none |
| E.030702-2 | Idle or partial mode left on after a crash | full re-init at the reboot | none |
| E.030702-3 | Pixel write during sleep | legal (frame memory and bus work asleep) | T.03.225-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030702-1 | Hardware scroll for horizontal transitions and marquees (write only k new native rows per frame) | 480·k B per frame instead of 142,080 B (k = 8: 2.7 %) | only 24 off-glass rows of scratch; vertical lists cannot use it | medium | C8.01.11 | C8.08.03 Optimisations across display and input: every lever of C8 in one list, with the energy ranking |
| O.030702-2 | Lower frame rate on still screens via C4 | part of the panel's dynamic current × 30 % | flicker risk; vendor register | low | T.03.223-W, T.03.224-B | C4.02.10 Screen |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030702-1 | One rectangle | byte slip (aborted DMA, a VOP mode change with the FIFO not empty) | the driver knows it aborted | mark dirty, resend with a fresh window | R.030702-3/4 |
| C.030702-2 | A whole update | a command eaten as a parameter (split-mode CMD) | none | resend the whole update with a fresh window | R.030702-2 |
| C.030702-3 | Panel OTP (permanent) | a vendor command outside the table | none | none | R.030702-1 |

## 8. Protection and security
Only the display service may touch the VOP (builder MMIO scan for native code; the VM for VM apps). The command set is a closed, compiled
table; no path lets data from storage choose a command byte (the table is not loaded from a file). Cost: none. Persistence: an OTP write would
persist for the panel's life; the closed table is what prevents it.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Does C4 byte 1 set the frame rate | T.03.223-W | periods 16.7 / 18.9 / 23.8 ms ± 5 % for 00 / 04 / 08 | unchanged period (the comment is wrong) | R.030702-5, O.030702-2 |
| Which vendor commands program OTP (F.030702-10) | none (never probed; the data sheet's § 9.1.2 is TBD) | — | — | R.030702-1 stays absolute |

## 10. Cross-links
- [A3.07.01 JD9853 panel: identity and glass](01-identity-and-glass.md) — the controller and its geometry.
- [A2.21.01 VOP in MCU mode: the i8080 display controller](../../chip/21-vop/01-mcu-mode.md) — the VOP's split modes and byte mode.
- [A2.21.03 VOP write queue, drain and DMA target](../../chip/21-vop/03-queue-and-dma.md) — the FIFO behind R.030702-4.
- C11.05.04 Pins and lasting hardware harm: outputs against external drivers; the panel's OTP; what can be lost for good — OTP writes among lasting hardware harms.
- C8.01.06 Command lists and CPU stores: byte-mode commands, single stores to VOP registers only — how commands are queued.
- C8.01.04 VOP queue discipline: no reads while drawing, CON/TIMING only after a provable drain — the queue rules.
- C8.01.01 Panel shadows: the shadow is the only truth — the shadow of each register sent.
- [A3.07.03 JD9853 panel: the sleep state machine](03-sleep-state-machine.md) — the sleep commands' timing.
- [A3.07.06 JD9853 panel: refresh and scan](06-refresh-and-scan.md) — the frame rate the C4 page would change.
- [A3.07.07 JD9853 panel: consequences of a write-only bus](07-write-only-consequences.md) — why nothing can be read back.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:JD9853-V1.01` | Jadard JD9853 data sheet, Preliminary V1.01 (2023-10-11): § 3, § 8.6.1, § 9.1, § 9.2, § 10.2 |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 (ch. 15) |
| `REC:M4` | device record M4 "M4 self-test: the display", runs 2026-11-25 |
| `REC:T10` | device record T10 "T10: timing calibration, VOP CON after a store (Q18), I2S alignment after an underrun (A16)", run 2026-12-21 |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 and V1.8.3; behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `NOTES:research` | AP30 project research notes (private; the reference module's demo table) |
