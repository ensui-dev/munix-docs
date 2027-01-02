# B1.00.02 The mask ROM as a start-up place: what it can do, what depending on it costs

> B1.00.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
Question: the project's rule puts start-up in the mask ROM wherever possible; which set-up operations could this ROM do, what would depending on
it cost, and what is still unknown?
Answer: the ROM is 16 KiB (≈ 5.3 KiB used), fixed: stores are ignored. Going by the finished ROM study it holds a delay loop scaled by a MHz
word in RAM, one fixed 48 MHz APLL routine, init and polled 512-byte reads for the SD/eMMC hosts and the SPI flash controller, RC4 and CRC-16,
the USB download path (which never returns) and a trampoline that enters an image through its vector table. It has **nothing for core B,
PD_HIGH, audio, the screen, DMA, the watchdog, timers, GPIO2/POWERHOLD, the PMU or clocks above 48 MHz**. So its contribution to MUNIX's
start-up is (1) the reset state it leaves (24 MHz crystal, core divider /1, every block clocked and released but core B, the board safe by
pulls) — real start-up by the mask ROM, and it should be named so — and (2) a storage reader that could in principle be called again but is
not yet safely callable. Depending on it at run time would cost reserved RAM, a true MHz word, a readable ROM for ever, masked interrupts and
a version check, against unanswered questions (six, B1.00.03). Status: the rule is settled; this page's verdicts follow from the study.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.B10002-1 | Layout: vector table, code (≈ 5.3 KiB), the public RC4 key, a boot-source table of 4 entries {init, stage read, header read, copies, code}, USB descriptors, zeros, and a 16-byte ASCII identity tag at the end (chip id, a 2014 date, a version) | [V AP30-LOADER-STUDY § boot ROM dump (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10002-2 | Every vector except the USB interrupt is a branch-to-self: any ROM path that takes another interrupt or fault hangs | [V AP30-LOADER-STUDY (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10002-3 | Reset: zeroes r0-r12, stores 24 at 0x03050000 and 0 at +4, sets the APLL to slow mode and the core divider to /1 | [V AP30-LOADER-STUDY § boot ROM reset] | AP30-LOADER-STUDY |
| F.B10002-4 | Its delay computes µs × word × 341 / 1024 loop counts from the MHz word at 0x03050000 | [V AP30-LOADER-STUDY (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10002-5 | Its 48 MHz routine returns if the word is 48; else it resets and powers down the APLL, reprograms 48 MHz, waits with its delay, selects normal mode and stores 48; it never selects slow mode first | [V AP30-LOADER-STUDY § MaskROM hand-over] | AP30-LOADER-STUDY |
| F.B10002-6 | Storage backends: SPI NOR, SPI NAND (SFC), internal flash (EMMC host), microSD (SDMMC host), each with its own init, header-read and stage-read entries; SD init muxes the microSD pins; reads with CMD17/CMD18 in 4-bit, byte or block addressing by card type; all SD/MMC waits bounded | [V AP30-LOADER-STUDY (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10002-7 | The ROM loads every stage to 0x03000000 and keeps its variables at 0x03050000-0x0305005F and its stack below 0x03051000; a stage longer than 0x280 sectors would overwrite them | [V AP30-LOADER-STUDY (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10002-8 | Not traced by the study: the SD init's 4-bit switch and ACMD42 part, the SPI reader's header positions, the USB interrupt handler beyond the receive path | [V AP30-LOADER-STUDY (merged ROM notes, open items)] | AP30-LOADER-STUDY |
| F.B10002-9 | Trampoline: saves SP, sets VTOR to the image, takes SP/PC from its first two words, passes the base in r0; on return restores VTOR = 0 and SP | [V AP30-LOADER-STUDY (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10002-10 | The stock loader calls three ROM addresses that do not fit this ROM build (one inside a routine, one in the zero region, one as the last word of an 8 KiB ROM) | [V AP30-LOADER-STUDY (merged ROM notes)] | AP30-LOADER-STUDY |
| F.B10002-11 | Core B sees HIGHRAM0 aliased at address 0, not the ROM | [V TRM-RKNANOD-V1.0 fig 2-1] | TRM-RKNANOD-V1.0 |
| F.B10002-12 | At image entry the ROM is mapped at 0, clocked and out of reset; stock later holds it in reset; stores to it are ignored; reads past 0x3FFF fault | [M REC:R0, REC:T31, REC:T32; V AP30-STOCK-FW] | AP30-RECOVERY-RECORDS |
| F.B10002-13 | MUNIX's kernel code starts at 0x03050000, where its code vector table copy sits | [V MUNIX@8e4d7b4 soc/rknanod/ld/sections.ld, soc/rknanod/first/first.c] | MUNIX@8e4d7b4 |
| F.B10002-14 | Public Rockchip sources give the boot-source codes (2 eMMC, 3 SPI NOR, 4 SPI NAND, 5 SD, 10 USB) and another family's "return to ROM" convention (not used by this ROM); no public table of this ROM's routines exists | [S Rockchip public boot sources] | AP30-LOADER-STUDY |

## 3. Derivation
**Claim 1: per operation, could the ROM do it at all?**
| Set-up operation | ROM can? | How / why not | Mark |
|---|---|---|---|
| CPU on the crystal, core divider /1 | **yes, at reset** | F.B10002-3 | [V] |
| APLL to the MUNIX target (144 MHz table, 200 MHz way back) | no | only a fixed 48 MHz routine | [V] |
| APLL 48 MHz | only inside the MaskROM path; callable only with slow mode pre-selected and the word ≠ 48 | F.B10002-5 | [V] |
| SRAM response cycles, dividers, ACODEC PLL, core-B divider | no | no such code | [V absence] |
| Timed delay | yes, needs the true MHz in the word | F.B10002-4 | [V] |
| PD_HIGH, core B, mailbox, accelerator | no | no PMU or core-B code | [V absence] |
| POWERHOLD, amp/DAC/Bluetooth safety pins, force_jtag, remap | no (only the reset state: pulls give the safe state) | no GPIO2 or GRF_INTER_CON0 writes | [V absence] |
| Pin mux for the microSD host | yes, inside SD init | F.B10002-6 | [V] |
| Pin mux and clocks for the EMMC host | not stated | — | [U → Q3 of B1.00.03] |
| Internal-flash identification and reads | yes, inside the backend | F.B10002-6 | [V]; callability [U → Q1, Q2] |
| Stop bus masters, DMAC, watchdog, timers, VOP, I2S, RAM clearing, NVIC hygiene | no | absence | [V] |
| Enter an image through its vector table | yes (trampoline) | F.B10002-9 | [V] |
| USB device for recovery | yes, MaskROM, never returns | AP30-LOADER-STUDY | [V] |

**Claim 2: what the ROM really contributes to start-up is its reset behaviour.** Everything clocked and released but core B, PD_HIGH on,
24 MHz, core divider /1, pads in their safe pulls: hardware set-up no code can damage. It is complete for "the board is safe and every block is
reachable"; it is not complete for anything MUNIX chooses (clock point, pin functions, masters off, core B defined) [D].

**Claim 3: calling the ROM's storage reader at run time is possible in principle but not yet safe.** Costs, each from a fact: (a) its
variables at 0x03050000-0x0305005F (F.B10002-7) are MUNIX's kernel code base (F.B10002-13): the builder would have to reserve at least that
range (kernel code moved to 0x03050100) or the call overwrites the kernel's vector-table copy; (b) its waits scale with the word at
0x03050000 (F.B10002-4): the caller must store the true MHz there first; (c) it needs remap 0, the ROM clocked and out of reset
(F.B10002-12), interrupts masked (F.B10002-2; with VTOR at MUNIX's table an interrupt is harmless, but the routine may not be re-entrant
[U]); (d) it re-identifies from CMD0: if our driver failed mid-write the card may be programming, and a CMD0 then may destroy its data
unless the init waits for busy, which the study does not show (F.B10002-8); (e) its calling convention, destination and globals are not
written down (F.B10002-8); (f) core A only (F.B10002-11); (g) unversioned (Claim 4). So the recovery for a failed storage driver is a reboot:
ROM + loader + start-up reload everything in ≈ 0.3-0.4 s + 31 ms, with the same ROM reader used in its designed context [D].

**Claim 4: ROM internal addresses are not a stable interface.** The stock loader, built from Rockchip's sources, calls three addresses
that do not match this ROM (F.B10002-10); the simplest explanation is that those sources target another ROM build [D, inference]. So any
ROM call would first verify this ROM: compare the identity tag and a CRC over the routine bytes to be called against values the builder
recorded, and refuse on a mismatch (≈ 20 k cycles once per boot) [D].

**Claim 5: the remap bit is a cost of ROM dependence.** The loader's fault path and its reset path jump into the ROM at 0, and every boot
needs the ROM at 0. remap = 1 would put PMU-SRAM there, make null stores write the record area and break every ROM call; hence remap stays
0 for ever (B1.00.01) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.B10002-1 | The ROM is used as it runs at reset; its reset behaviour is documented as the mask ROM's share of start-up | Claim 2 | 0 | — | SETTLED |
| R.B10002-2 | The ROM's PLL routine is never called | F.B10002-5 | 0 | hang | SETTLED (forced by F.B10002-5) |
| R.B10002-3 | No reuse of the ROM addresses the stock loader calls | F.B10002-10 | 0 | undefined behaviour | SETTLED (forced by F.B10002-10) |
| R.B10002-4 | If a ROM routine is ever called: the builder reserves 0x03050000-0x030500FF, the caller stores the true MHz, masks interrupts, keeps VTOR at its own table, verifies the ROM's identity first, core A only (B1.00.03 decides whether ever) | Claims 3-4 | 256 B of SYSRAM1 · ≈ 20 k cycles per boot | kernel code overwritten, card data lost, hang | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.B10002-1 | A player with another ROM revision | any ROM-dependent path refuses (identity check) | — (none can be made without another unit) |
| E.B10002-2 | The internal loader area unreadable, the ROM boots from the microSD (code 5) | the start-up records the boot device | T.S1-01 |

## 6. Optimisations
None proposed: the gain of a run-time ROM read (no reboot after a storage-driver failure) is ≈ 0.45 s once in a rare event, against the
costs of Claim 3.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.B10002-1 | kernel code at 0x03050000 | a ROM routine's variables | code CRC | reboot | no ROM call (B1.00.03) or the reserve of R.B10002-4 |
| C.B10002-2 | an internal-flash block in flight | the ROM init's CMD0 on a programming card | store CRC | store recovery | no ROM call |

## 8. Protection and security
The ROM is the only immutable code; it is also a gadget source: its MaskROM entry hands the device to whoever is on USB (security side: C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence). Holding the ROM in
reset would close that but also every ROM call (B1.00.03) — an open decision until it is known whether a held ROM is unreadable.

## 9. Open questions
The six questions only a ROM reading answers are listed, with what each decides, in B1.00.03 (no ROM reading is started here).

## 10. Cross-links
- [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](01-rom-paths.md) — boot order, markers, remap.
- [B1.00.03 Rule: MUNIX calls no ROM routine at run time until six questions are answered](03-no-rom-calls-at-run-time.md) — the rule and the six questions.
- [B0.00.02 The state the reset, the ROM and the stock loader leave: the start stage's input](../00-front/02-state-left-by-rom-and-loader.md) — the reset state as the start stage's input.
- [B5.00.07 Precedents for a set-up interface, taken apart: PSCI, SCMI, SBI, UEFI runtime services, ROM API tables](../06-setup-door/07-precedents-taken-apart.md) — ROM API tables elsewhere, and why this ROM is not one.
- [A2.03.04 Boot ROM and the remap bit](../../chip/03-sram-and-boot-rom/04-boot-rom-and-remap.md) — the ROM's mapping facts.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (boot ROM dump and the merged ROM notes; MaskROM hand-over); TRM-RKNANOD-V1.0 fig 2-1; AP30-RECOVERY-RECORDS (REC:R0,
REC:T31, REC:T32); AP30-STOCK-FW; MUNIX@8e4d7b4. No ROM bytes are reproduced.
