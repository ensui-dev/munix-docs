# B2.00.01 The stock loader as a function, and the state it leaves

> B2.00.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: exactly what does the stock IDB loader (version 4.16) check and do between the boot ROM and our start stage, and in what state
does it leave the chip for the start stage?
Answer: it is a pure function of three inputs: the boot marker m (the low half of PMU_SYS_REG3), the bytes of FW1, and the result of one
FW2 search made at storage start. A slot is valid iff the magic `RKnanoFW` sits at +0x1F8 and the 512 B at slot + header.size equal the
header byte for byte: **no CRC, no signature, no date, no model**. It copies stage3 records 0-2 and jumps. It never leaves a slot that
passes and then hangs; with both slots invalid it hangs without entering USB mode by itself. What it leaves (§ 3 Claim 3) is the start
stage's input: 48 MHz, POWERHOLD driven high, the internal card identified in 1-bit mode, UART1 text already sent, no watchdog, NVIC
lines off with pending bits kept, everything else at reset or as the previous image left it. Status: SETTLED by the loader's behaviour.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120102-1 | At the start of its main routine the loader sets POWERHOLD (GPIO2_6) high first; then UART1 at 24 MHz / 115,200 8N1 on GPIO2_C0; prints a banner; points VTOR at its own table; reads m | [V AP30-LOADER-STUDY § main loader flow] | AP30-LOADER-STUDY |
| F.120102-2 | m = 0x18BF → REG3 := 0xFFFF0000, NVIC cleared, jump into the ROM's MaskROM entry, before any storage or ADC start | [V AP30-LOADER-STUDY § boot markers] | AP30-LOADER-STUDY |
| F.120102-3 | m = 0x18AF → USB mode requested, REG3 := 0x18EF; m = 0x18EF → USB mode requested, REG3 := 0 | [V AP30-LOADER-STUDY § boot markers] | AP30-LOADER-STUDY |
| F.120102-4 | Its init starts the SAR-ADC (fixed 10 ms) and the storage; the storage result is ignored, so the button check runs even after a storage failure, **but only after** the storage start, whose waits have no timeout | [V AP30-LOADER-STUDY § hardware bring-up] | AP30-LOADER-STUDY |
| F.120102-5 | Button check: up to 500 samples of SAR-ADC channel 1; it passes only with D-pad Right held (channel 1 ≤ 0x40) and VBUS present, and gives up early when three samples in a row read above 0x40 or VBUS is lost; on a pass REG3 := 0x18EF and USB mode | [V AP30-LOADER-STUDY § button check] | AP30-LOADER-STUDY |
| F.120102-6 | Slot choice: normally REG3 = 0x18DF (FW1 marker) and FW1 is tried; if FW1 fails and FW2 was found, REG3 = 0x18CF (FW2 marker) and FW2 is tried. With m = 0x18CF at entry FW2 is tried first (if found); if that fails, or FW2 was not found, REG3 = 0x18EF (repeat marker) and FW1 is tried. With both invalid it hangs | [V AP30-LOADER-STUDY § slot choice] | AP30-LOADER-STUDY |
| F.120102-7 | Slot try: magic at +0x1F8; 512 B at slot + header.size == header; stage3 table at slot + the offset in header +0x6C; copy records 0, 1, 2 (code, data, zeroed bss) without reading `count`; no CRC anywhere; one CMD17 per sector; bss zeroed one byte at a time; returns only on failure | [V AP30-LOADER-STUDY § slot try] | AP30-LOADER-STUDY |
| F.120102-8 | Before the jump: a 100 µs pulse of CRU_SOFTRST1 bit 1 meant as a storage-host shutdown (host registers measured intact at image entry, so it does not reset the EMMC host); NVIC lines disabled with **pending bits kept**; VTOR = the image's table (0x03004000 for section-0 data); AIRCR = 0x05FA0002 (VECTCLRACTIVE); SP and PC from that table | [V AP30-LOADER-STUDY; M REC:M6a] | AP30-LOADER-STUDY, AP30-RECOVERY-RECORDS |
| F.120102-9 | Handed to the image: GPIO2_A6 output high (POWERHOLD); GPIO2_C0 = UART1A_TX; the EMMC pins (GPIO0_A0..A7, B0..B2) and GPIO1_B3 = EMMC_RSTN muxed; PRIMASK = 0; SHCSR = 0; SysTick off; REG3 = 0x18DF or 0x18CF; no PMU power-domain, watchdog or LDO register written; no watchdog running | [V AP30-LOADER-STUDY § handed to the image] | AP30-LOADER-STUDY |
| F.120102-10 | The loader's own RAM during a normal boot: code and data in 0x0304A000-0x0304FFFF, variables and a ≈ 2 KiB stack in 0x03088000-0x0308FFFF; USB mode adds a buffer above its variables. Nothing in the loader checks that image sections avoid these ranges | [V AP30-LOADER-STUDY § RAM footprint] | AP30-LOADER-STUDY, MUNIX@8e4d7b4 |
| F.120102-11 | The loader reads in 1-bit mode at 24 MHz (no ACMD6 or CMD6); identification at 375 kHz accepts only five exact OCR values; the internal SD NAND answers 0x80FF8000 (byte addressing) | [V AP30-LOADER-STUDY § storage] | AP30-LOADER-STUDY |
| F.120102-12 | With VBUS gone in loader USB mode it prints "power down" and spins with POWERHOLD still high (no real power-down) until the 8 s reset | [V AP30-LOADER-STUDY; M re-plug behaviour] | AP30-LOADER-STUDY, AP30-RECOVERY-RECORDS |
| F.B20001-5 | The loader never kicks the watchdog, and a reset request does not stop it: a watchdog left running by the previous image keeps counting through the loader ([A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14). A loader entered by software was cut off by it after ≈ 1.9 s; with the watchdog stopped by its own soft reset just before the reset request it stayed 62 s (one run) | [M REC:M13a R5 (2/2), R6 (one run), 2027-01-01, one unit] | REC:M13a |
| F.120102-13 | A loader reboot-flag word near the top of PMU-SRAM (0x0309FFF0) is read by neither loader stage; MUNIX keeps that word forbidden | [V AP30-LOADER-STUDY; V MUNIX@8e4d7b4 soc/rknanod/soc.toml:57-60] | AP30-LOADER-STUDY, MUNIX@8e4d7b4 |
| F.120102-14 | MUNIX's start stage then loads `main.data` and `main.code` from the slot's resource store and checks each against the CRC-32 in its store entry | [V MUNIX@8e4d7b4 soc/rknanod/first/first.c:56-84, services/res/res.c] | MUNIX@8e4d7b4 |
| F.B20001-1 | The loader sets the system PLL to 48 MHz (refdiv 1, fbdiv 32, postdiv 4 × 4) with a fixed 1 ms wait and no lock check; the ROM left the core divider at /1 | [V AP30-LOADER-STUDY § stage A, § boot ROM dump] | AP30-LOADER-STUDY |
| F.B20001-2 | During its storage start the loader probes SPI flash first, with the EMMC data lines D4-D7 muxed to the SFC meanwhile | [V AP30-LOADER-STUDY § hardware bring-up] | AP30-LOADER-STUDY |
| F.B20001-3 | The loader writes no DMAC, USB, VOP, I2S or core-B register and does not clear force_jtag (GRF_INTER_CON0 bit 0, reset value 1) | [V AP30-LOADER-STUDY § handed to the image; V TRM-RKNANOD-V1.0 ch4 GRF_INTER_CON0] | AP30-LOADER-STUDY, TRM-RKNANOD-V1.0 |
| F.B20001-4 | Reset to start-stage entry takes ≤ 0.42 s, about 95 % of the loader's share being UART printing | [M one device run; E] | AP30-EMU-TIMELINE-2026-12, AP30-LOADER-STUDY |

## 3. Derivation
**Claim 1: the loader's behaviour is a fixed function of the boot marker, FW1's bytes and the FW2 search result [D from F.120102-2..7].**

| Boot marker m at reset | REG3 written by the loader | What runs |
|---|---|---|
| 0x18BF (MaskROM marker; never written by stock or MUNIX) | 0xFFFF0000 | MaskROM USB, before any storage or ADC start |
| 0x18AF (loader-mode marker) | 0x18EF | loader USB mode |
| 0x18EF (repeat marker) | 0 | loader USB mode |
| none of these, D-pad Right held and VBUS present (checked after the storage start, up to 500 ADC samples) | 0x18EF | loader USB mode |
| 0x18CF (FW2 marker) | kept while FW2 is tried (if found); 0x18EF before FW1 | FW2, then FW1, then a hang |
| anything else | 0x18DF while FW1 is tried; 0x18CF before FW2 (if found) | FW1, then FW2, then a hang |

Consequences, each used elsewhere:
1. The only validity test is magic + header pair: CRC-32 or RKCRC32 damage inside the body passes; integrity is the start stage's (Claim 2).
2. A slot that passes and then hangs is never left by the loader: run-time crashes never trigger the FW2 fallback.
3. 0x18CF makes FW2 sticky across soft resets until a power loss.
4. 0x18EF at image entry means "a FW2 try failed and FW1 was booted instead", and it turns the **next** soft reset into loader USB mode.
5. With both slots invalid the loader hangs without entering USB mode by itself; only D-pad Right + VBUS gets in.
Breaks if: the loader in the IDB is replaced (only by an IDB write: B2.00.07).

**Claim 2: what the start stage must check because the loader does not [D].** (a) Its own bytes: the loader copies records 0-2
unchecked, so a valid header over an older body or rot in the start stage runs damaged code → self-check at entry (B3.01.04). (b) Old blobs
under a consistent older store table pass every per-blob CRC → manifest build id (C6.10.03). (c) The IDB is read from copy 0 only by
today's code → read copies 0-4 like the loader (B2.00.06).

**Claim 3: the state left by the loader is the start stage's input, and the start stage is derived as the difference.** From
F.120102-8/9 and F.B20001-1..3, at start-stage entry [D]:

| Resource | Left by ROM + loader | What the start stage must still do |
|---|---|---|
| system PLL, dividers | 48 MHz, no lock check, core divider /1 | first operating point of T-144, lock recorded (B3.02.01) |
| SRAM response bits | reset value 0 | nothing at T-144; set before any point that needs them |
| POWERHOLD | driven high (main routine's first act) | keep (masked single-bit operations) |
| UART1 TX pad | muxed as UART, text already sent into the Bluetooth module's RX | Bluetooth power low, pads as GPIO low (B3.02.04) |
| force_jtag | 1 (debug port on GPIO2_14/15) | clear in the entry steps, before GPIO2_14/15 are driven (B3.01.06) |
| internal SD NAND | identified, 1-bit, 24 MHz, selected; host not reset | full start at 4-bit high speed, or hand over live (B3.02.06) |
| microSD host | reset values | nothing |
| SAR-ADC | started | nothing |
| NVIC | lines disabled, **pending bits kept** | clear pending before any enable |
| SysTick, SHCSR | off, 0 | nothing |
| watchdog | not running | arm early with a start-up period (B3.02.08) |
| DMAC1/2, SFC, EBC, USB, VOP, I2S, core B | untouched: reset values after power-on, **the previous image's state after SYSRESETREQ** | stop or hold every master (B3.01.02) |
| PMU power domains, LDOs | untouched | PD_HIGH defined off (B3.02.02) |
| boot marker | 0x18DF or 0x18CF (0x18EF after a failed FW2 try) | read, record, clear 0x18EF (B6.00.04) |
The row that matters most is the last-but-three: after a software reset nothing between the reset and our first instruction stops the
previous image's bus masters, for ≈ 0.42 s (F.B20001-4). That is why protections are given before the reset by the resetting code
(B3.02.11) and again at entry (B3.01.02).

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120102-1 | From the loader trust only POWERHOLD, the loaded sections and the boot marker; set clocks, gates, pins, ADC use and storage host up again | F.120102-8/9; Claim 3 | 0 · the start stage's set-up code (B0.00.03) · ≈ 31 ms of start stage at 48 MHz · 0 | undefined hardware state | SETTLED (forced by F.120102-9) |
| R.120102-2 | Every MUNIX image carries exactly three stage3 records (zero sizes allowed) | F.120102-7 | 0 · 0 · 0 · 0 | the loader copies garbage as records 1-2 | SETTLED (forced by F.120102-7) |
| R.120102-3 | The image builder refuses loaded bytes in 0x0304A000-0x0304FFFF and 0x03088000-0x0308FFFF | F.120102-10 | 0 · host only · 0 · 0 | the loader overwrites itself mid-copy | SETTLED (forced by F.120102-10) |
| R.120102-4 | The image clears NVIC pending bits before enabling any line | F.120102-8 | 0 · ≈ 16 B · ≈ 10 cycles · 0 | a stale pending interrupt fires at first enable | WORKING |
| R.120102-5 | Integrity beyond the header pair is the start stage's job (self-check, manifest, IDB copies) | Claim 2 | see B3.01.04, B2.00.06 | damaged code runs | WORKING |
| R.B20001-1 | The start stage's design starts from the table of Claim 3; anything the ROM and loader already leave in the wanted state is not redone, anything they leave undefined is set | Claim 3 | 0 · negative (less code) · 0 · 0 | double work or a missed resource | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120102-1 | both slots invalid | the loader hangs; D-pad Right + computer | T.B2.001-E |
| E.120102-2 | the loader's storage wait hangs before the button check | no software way; the 8 s hold retries; a persistent fault needs the case open | none possible without a failing card; emulated by T.B2.001-E |
| E.120102-3 | a section overlapping the loader's RAM | builder refuses (R.120102-3) | T.12.015-H |
| E.120102-4 | stage3 with fewer than three records | the builder always writes three | T.12.015-H |
| E.120102-5 | D-pad Right held by a case or pocket at a boot with USB in | loader USB mode; looks dead until the 8 s reset or unplug and re-plug; owner documents explain it | none (behaviour of fixed code) |
| E.B20001-1 | SYSRESETREQ from an image that skipped teardown | the previous image's DMA and I2S run through the ≈ 0.42 s of loader time, and a running watchdog keeps counting through it (F.B20001-5); the start stage stops the masters at entry and kicks or re-arms the watchdog at once | T.S1-02 |

## 6. Optimisations
None within the stock loader: it is fixed code. Its costs (UART text, 1-bit reads, byte-wise bss zeroing) are why the start stage is
kept small (B0.00.05); removing them needs an own loader (B2.00.07, B2.00.08).

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120102-1 | start-stage bytes in a slot | rot, a reverted write under a valid header | loader: none; start-stage self-check (B3.01.04) | the other slot (B6.00.04) | header-last write order (B7.00.03) |
| C.120102-2 | the header copy | torn write | loader: header ≠ copy → slot invalid | FW2 path if found (B2.00.02) | invalidate header **and** copy first (B7.00.03) |
| C.B20001-1 | RAM the loader is copying the start stage into | a bus master of the previous image still running after SYSRESETREQ | start-stage self-check (B3.01.04) | other slot or reboot | teardown before every MUNIX reset (B3.02.11) |

## 8. Protection and security
The loader authenticates nothing: anyone who can write a slot (native code on the player, or a computer through loader USB mode)
decides what boots (security side: C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence). Its USB service mode writes every sector including the IDB through a 32-bit offset wrap (B2.00.04) (**original Hidizs firmware**). Its banner and
per-command text go into the Bluetooth module's RX line on every boot (B2.00.08). The IDB is hidden from the file layer only, not from
native code, so the loader's presence adds no run-time protection.

> ⚠ **Can make the player unusable:** a write or erase that reaches the loader area (the IDB copies in the first 0x2000 sectors of the internal flash) can destroy loader USB mode and with it the D-pad Right recovery. Nothing tested brings it back: only MaskROM USB with a matching loader, untested on the AP30.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Does the forward FW2 probe test only the magic? | T.12.002-H (a desk reading of the loader notes) | magic only | a header-copy check too: the stale header would be skipped (B2.00.02 moot) | need to clear the stale factory header (open decision) |
| Clock and pin state at start-stage entry equals Claim 3's table | T.S1-06 (clock registers), T.S1-01 (ROM words) | CLKSEL0[3:0] = 0, APLL 48 MHz normal; ROM words 24 or 48 / 2 / 64 | other values | R.B20001-1 |
| Emulated loader model reproduces the model of Claim 1, incl. both-invalid hang and the stuck-storage hang | T.B2.001-E | each marker/slot case ends as in Claim 1 | any other path | the emulator's loader model used by T.12.006-E |

## 10. Cross-links
- [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../01-mask-rom/01-rom-paths.md) — what the ROM does before the loader and which IDB copy it starts.
- [B0.00.02 The state the reset, the ROM and the stock loader leave: the start stage's input](../00-front/02-state-left-by-rom-and-loader.md) — the start stage's input for every resource, of which Claim 3 is the loader's share.
- [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](02-fw2-search-and-stale-header.md) — how "FW2 found" is computed.
- [B2.00.04 Loader USB mode and MaskROM USB: what they expose](04-loader-usb-and-maskrom.md) — what the USB branches expose.
- [B3.01.02 Entry hygiene: the first ≈ 100 instructions after every reset](../03-start-stage/02-entry-hygiene.md) — the first stores that undo what the loader left undefined.
- [B3.01.04 Start-stage self-check and the manifest build id](../03-start-stage/04-self-check.md) — the check the loader does not make.
- [B6.00.04 The start stage's attempt counter and slot switch (with a termination proof)](../08-boot-choice/04-attempt-counter-and-slot-switch.md) — uses the marker semantics of Claim 1.
- [B7.00.03 Slot write order](../09-images-slots-recovery/03-slot-write-order.md) — the write order that keeps the header pair meaningful.
- [A2.05.04 PMU_SYS_REG0-3 and the boot markers in SYS_REG3](../../chip/05-pmu/04-sys-reg-boot-markers.md) — the register that carries m.
- [A3.10.03 Key ladder: D-pad Right as the loader key](../../board/10-key-ladder/03-right-key-loader-role.md) — why D-pad Right is the button.
- C11.04.04 No boot-time authenticity: the theorem and its consequence — why nothing here can be signed.

## 11. Sources
### Public sources
AP30-LOADER-STUDY (main loader flow, hardware bring-up, boot markers, RAM footprint, storage, handed to the image); AP30-RECOVERY-RECORDS
(REC:M6a); REC:M13a; AP30-EMU-TIMELINE-2026-12; MUNIX@8e4d7b4 (soc/rknanod/soc.toml, soc/rknanod/first/first.c, services/res/res.c,
tools/mkimage.py); TRM-RKNANOD-V1.0 (ch4 GRF_INTER_CON0).
