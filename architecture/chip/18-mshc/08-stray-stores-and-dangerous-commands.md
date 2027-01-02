# A2.18.08 MSHC stray stores and dangerous commands

> A2.18.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
What can one wrong store to a storage host do, and what stops it? The host has no address windows and the cards no region locks, so
**one store to CMD with bit 31 set** issues a command with whatever CMDARG holds: a write to that sector, CMD15 (card dead until
power-off), CMD27 (write protect, PERM forever), CMD38 (erase), CMD42 (lock the microSD). Right after boot CMDARG holds an **IDB address**
(the partition map is read from IDB copy 0), so a stray write command then would hit the boot loader's area. A stray store into the FIFO
during a write goes to the card **with a valid CRC16**: silent corruption no bus check sees. A stray load (even an instruction fetch; the
region is executable) pops a word. Defences that work on a chip without an MPU: a single CMD store site, a constant command allow-list,
CMDARG parked on an address the card rejects, a USRID canary, read-back of metadata, gating `hclk` when idle so a stray store hangs
instead of acting, and confinement of all non-kernel code. None of them stops a store from inside the host driver or from core B.
Status: reach facts SETTLED by the TRM, the SD specification [S] and a device record; defences WORKING; parking refusal and
gated-access behaviour open.

**Where MUNIX stands (munix@e578cf4).** This page was written against munix@8e4d7b4; the labels give the state at
2027-01-02 and win over older status words on the page. Apps from storage: only VM apps start there.
- Native code drives the storage hosts itself: it can write any sector, permanently write-protect the internal chip, lock a microSD, erase or silence a card (F.021808-1, D5, § 8, C.021808-1): **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**
- CMDARG keeps the last address, so a stray write command hits a real sector, right after boot an IDB copy (F.021808-3, R.021808-3, E.021808-5): **MUNIX, not fixed**
- The host clocks are never gated while idle, so a stray store acts instead of hanging (R.021808-6, E.021808-3): **MUNIX, not fixed**
- No write-rate quota: a hostile writer wears the internal flash out in days to weeks (D6, R.021808-7, C.021808-23): **app from storage: not reachable · native app built into the image: MUNIX, not fixed**
- No plain report of a locked or write-protected card at init (R.021808-4): **MUNIX, not fixed**
- The command allow-list still admits CMD1 on both hosts, though no part on the board needs it (F.021808-8): **MUNIX, not fixed**
- A store from inside the host driver, from kernel code or from core B writes any sector and sends any command: no address windows, no region locks, no WP pad, no MPU (D7): **hardware** (no software can fix it)


## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.021808-1 | No MPU, no peripheral privilege check: any code that can form 0x6002_xxxx / 0x6003_xxxx drives the hosts (no SoC block refused unprivileged reads [M REC:T34]; writes likely [D], not tried on these hosts) **app from storage: not reachable today · native app built into the image: MUNIX, not fixed** | [M REC:T0, REC:M3, REC:T34] + [V absence: RKNanoD TRM V1.0 (no privilege or access check in any block chapter)] + [D] | REC:T0; REC:M3; REC:T34; RK-TRM-1.0 (no privilege or access check in any block chapter); C5.00.01 What the silicon enforces |
| F.021808-2 | A CMD store with bit 31 issues a command to the card **with the current CMDARG** (the CIU copies CMDARG when it takes the command) | [V TRM] | RK-TRM-1.0 ch10.4 CMD bits 31, 21; [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) F.021802-3 |
| F.021808-3 | Right after boot CMDARG holds an IDB address: MUNIX reads IDB copy 0 sector 1 for the partition map (copy 0 at physical 0x40 → byte address 0x8000) and CMDARG keeps it until the next command | [M REC:M6b] + [V munix@8e4d7b4] | REC:M6b; [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) F.021806-33 |
| F.021808-4 | The bus CRC is computed by the host over whatever leaves the FIFO: a word that a stray store pushes into the FIFO during a write is sent with a **correct** CRC16 and stored by the card | [D from F.021803-2] | [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) F.021803-2 |
| F.021808-5 | 0x6000_0000+ is executable Normal memory: an instruction fetch from the FIFO window is a FIFO load (pops a word) | [V Arm] | ARM-v7M-ARM B3.1; [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-8 |
| F.021808-6 | In external-DMA write mode with BYTCNT = 0 (open-ended) the DMA "will likely request more data than it will send" | [V TRM] | RK-TRM-1.0 ch10.5.1 |
| F.021808-7 | The hosts have no address windows; the internal card has no region locks (WP_GRP_ENABLE = 0); WRTPRT has no pad | [V TRM] + [M REC:M6a CSD] | [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) F.021806-46, [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) F.021801-48 |
| F.021808-8 | MUNIX's structural defences today: exactly two CMD stores (the general one strips the write bit; the write store exists only with the write option); a command allow-list CMD0, 1, 2, 3, 7, 8, 9, 10, 12, 13, 16, 17, 18, 55; CMD6 only on SD; ACMD6, 13, 41, 51 — it excludes CMD15, 24/25 (separate write path), 27, 28-33, 38, 42, 56; the write window as code constants (internal ≥ 0x83800, build check ≥ 0x2000); an image check that only the host driver's functions hold host addresses | [V munix@8e4d7b4] | MUNIX@8e4d7b4 soc/rknanod/mshc/mshc.c, products/ap30-player/image.toml (`--storage-in mshc_`) |
| F.021808-9 | Stock gates `hclk_emmc` around every internal-flash access | [V stock V1.7.8] | STOCK-V1.7.8; [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) F.021806-22 |
| F.021808-10 | A store to HIGHRAM under a gated clock stalled the bus until a watchdog reset | [M REC:M3 run 2] | REC:M3; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md) |
| F.A21808-1 | Gated or unpowered targets on this chip, three recorded cases, kept apart: (a) HIGHRAM / mailbox with PD_HIGH off read 0 and lost stores, no hang (7/7); (b) a powered but clock-gated AHB target on core B's side hung the bus until the watchdog; (c) an APB block (I2C0) with its pclk gated lost a store silently and returned the old value, no stall. The hosts are AHB slaves: case (c) is APB evidence and does not cover them; F.021808-10 is case (b) | [M REC:T35 2027-01-01] + [M REC:M3] + [M REC:T22 2027-01-01] + [U] | REC:T35; REC:M3; REC:T22 |
| F.021808-11 | USRID survives CTRL resets, not CRU resets; "can also be used as scratch pad" | [V TRM] | RK-TRM-1.0 ch10.4 USRID |
| F.021808-12 | Internal SD NAND: SLC-class 100,000 P/E, 480 MiB usable (chip facts in A3.05) | [V TM3F-DS] | TM3F-DS-1.5 p. 1 § 2; [A3.05.01 TM3F04GUAI: identity and geometry](../../board/05-tm3f04guai-sd-nand/01-identity-and-geometry.md) |
| F.021808-13 | The loader's Rockusb write commands report a good status whatever storage did | [V loader behaviour] (original Hidizs loader) | C11.01.03 Loader mode and MaskROM: unauthenticated full flash access with physical presence |
| F.021808-14 | Whether the SD NAND honours its command classes (rejects CMD42 with class 7 absent) is not tested; its CSD's CCC field says which classes it claims (fact correction C-30, D5) | [U] | test T.A2.619-W |

**The card commands that matter** (SD command classes [S SD301]; the internal card's CSD from [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md): CCC 0x535 = classes 0, 2,
4, 5, 8, 10; WP_GRP_ENABLE 0; PERM/TMP_WRITE_PROTECT 0):

| F-id | Statement (command · effect · reversible? · on the internal SD NAND) | Mark | Source key |
|---|---|---|---|
| F.021808-15 | CMD24 / CMD25 · write · no · yes | [S SD301] | SD301 § 4.3 |
| F.021808-16 | CMD32/33 + CMD38 · erase a range (≤ 250 ms per block) · no · class 5 present → yes ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | [S SD301] + [M CSD] | SD301 § 4.3.5; REC:M6a |
| F.021808-17 | ACMD23 · pre-erase count before CMD25: unwritten blocks become undefined if stopped early · no · — | [S SD301] | SD301 § 4.3.4 |
| F.021808-18 | CMD27 PROGRAM_CSD · sets TMP_WRITE_PROTECT (whole card read-only) or **PERM_WRITE_PROTECT** ("all write and erase commands for this card are permanently disabled") · TMP: yes; PERM: **no** · class 4 present → reachable (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again. | [S SD301] + [M CSD] | SD301 § 5.3; REC:M6a |
| F.021808-19 | CMD28 / 29 / 30 · write-protect groups · yes · WP_GRP_ENABLE = 0, class 6 absent → illegal | [S SD301] + [M CSD] | SD301 § 4.3.6; REC:M6a |
| F.021808-20 | CMD42 LOCK_UNLOCK (class 7) with SET_PWD + LOCK · the card answers only class 0 and 7 commands, CMD16, ACMD41/42; every data command illegal until unlocked with the password, or **forced erase** (deletes all data) · password, or erase · class 7 absent → illegal on the SD NAND; **present on microSD** ([A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md)) ⚠ **Can make the card unusable for good:** a CMD42 lock makes a microSD card unreadable until its password is given or a forced erase wipes it; the player itself is not harmed. | [S SD301] + [S vendor application note] | SD301 § 4.3.7 |
| F.021808-21 | CMD15 · card inactive until power-off · power cycle only · yes | [S SD301] | SD301 § 4.3 |
| F.021808-22 | CMD56 GEN_CMD · vendor-specific data command · unknown · unknown [U] | [S SD301] + [U] | SD301 § 4.3 |
| F.021808-23 | CMD6 (SD) · switch function (speed); mode 0 = check only · yes · allowed (SD only) | [S SD301] | SD301 § 4.3.10 |
| F.021808-24 | CMD6 (MMC) · SWITCH: writes EXT_CSD, incl. one-time-programmable fields (boot write protect, partitioning, RST_n function) · some never · only if an eMMC is ever fitted ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) E.021806-1) | [S JEDEC eMMC] | JEDEC eMMC (not read first-hand) |
| F.021808-25 | CMD0 · reset; **terminates programming and may destroy the data being written** · no · yes: only after busy has cleared ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) R.021805-3) | [S SD301] | SD301 § 4.3 |
| F.021808-26 | CMD3 / CMD7 · RCA change / deselect: the card "goes silent" to the driver · re-identify · yes | [S SD301] | SD301 § 4.3 |

## 3. Derivation
**D1. The silent paths (no CRC catches them)** [D].
1. **FIFO injection during a write** (F.021808-4): the host's CRC16 covers the injected word.
2. **Wrong address:** a correct block written to the wrong sector (stale CMDARG, byte vs block addressing).
3. **Length:** open-ended or oversized BYTCNT writes RAM beyond the buffer to the card (F.021808-6).
4. **Read side:** a foreign word in the FIFO during a PIO read returns wrong data with "success".

**D2. Residual of the bus CRCs** [D from CRC widths, random-error model]. Bus-level corruption (pin-mux glitch, EMI) is caught by CRC7 /
CRC16 with residual probability ≈ 2⁻⁷ per corrupted command frame and ≈ 2⁻¹⁶ per corrupted block line; a command corruption that
passes CRC7 can turn into another command (1/128 × the chance of a dangerous index): negligible, not zero.

**D3. Fail-stop by clock gating** (derived defence). If `hclk_*` is gated whenever the host is idle, a stray store to the host stalls the
AHB (by analogy with F.021808-10, the clock-gated AHB case) and the watchdog resets the player: **a hang instead of a silent command**.
If instead the gated host completes the access, a stored CMD would at least not reach the card until the clock returns (then see
caveat (b)). Stock already works this way for the internal host (F.021808-9). Caveats: (a) whether an access to this
gated slave stalls or completes is [U] (T.A2.614-W); the only clock-gated AHB precedent stalled, the silent APB result does not apply; (b) gating only `cclk_in` is **not** a defence: the store is latched and fires at ungate ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md) E.021804-1) → after
every ungate check `start_cmd` = 0 and reset the controller otherwise; (c) cost: 2 CRU stores per burst (≈ 160 ns at pclk 25, ≈ 112 ns
at pclk 36) and a stall risk for any legitimate unguarded access (R.021801-5).

**D4. CMDARG parking** [D with F.021806-44]. After each command write CMDARG = 0xFFFFFFFF. For the byte-addressed internal card it is
beyond 503 MB **and** not 512-aligned → ADDRESS_ERROR / OUT_OF_RANGE [S SD301 R1 bits 30/31]; for SDHC/SDXC cards 0xFFFFFFFF exceeds the
capacity. A stray or buggy CMD24/25 then fails instead of writing the last-read sector — which right after boot is IDB copy 0
(F.021808-3). Whether the card refuses the data phase cleanly on that error is open (T.A2.613-W).

**D5. Lasting harm through the protocol** (consequences on this board; the full analysis is C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends).
Two readings of the SD NAND's support existed (C-30): one source left open whether it implements CMD27/CMD42 at all; the measured CSD
decodes to CCC 0x535 = classes 0, 2, 4, 5, 8, 10 → class 4 (CMD27) present, class 7 (CMD42) absent [M REC:M6a]. This page takes the
decoded CCC (the safe reading for CMD27: reachable) and keeps only the residual question whether the card honours its CCC (accepts
CMD42 despite class 7 absent) as [U] (chip side: [A3.05.05 TM3F04GUAI: lock and write-protect support](../../board/05-tm3f04guai-sd-nand/05-lock-and-write-protect-support.md)).
- Internal SD NAND locked (CMD42, if honoured despite the CCC): the boot ROM's internal read fails → microSD → MaskROM USB; the stock
  loader lives on the locked flash, so D-pad Right recovery is gone; only MaskROM-uploaded code that knows the password, or a forced erase
  (wipes FW1, FW2, IDB and the music volume; no tool rebuilds an IDB yet).
- Internal SD NAND permanently write-protected (CMD27 PERM): the player boots whatever is installed forever; no update, no recovery
  write; the loader reports success anyway (F.021808-13), so a tool that does not read back believes it succeeded. If the frozen firmware
  is hostile, the compromise is permanent short of replacing the chip: the strongest lasting harm the hardware allows. (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**)
- The microSD locked or erased: unreadable in every device until unlocked; a forced erase loses the music (a ransom-shaped harm).
- Who can do it: only native code writing the CMD register (attacker class K3), or a data-only attacker if the driver takes the command
  index from RAM. (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**)

> ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again.

**D6. Wear-out as an attack** [D, assumptions stated]. 100,000 P/E × 480 MiB with perfect levelling = 4.8·10¹³ B; at 10 MB/s sequential
≈ **56 days** of writing; with dynamic-only levelling over ~10 % free blocks ≈ **6 days**. A sustained hostile write loop can wear the
internal flash out in days to weeks. Lifetime math: C6.07.01 Lifetime math: write amplification, erases per block, years per store; physical-harm view: C11.05.03 Flash wear: a hostile writer wears the internal flash out in 16-62 days; the write budget.

**D7. What cannot be secured within these limits.** A store that passes every defence (a kernel bug inside the host driver, code
execution in the kernel, or core B, which is trusted and can write every byte) can always write any sector: no address windows, no region
locks, no WP pad (F.021808-7). Only the boot ROM's fixed order and the loader's FW2 fallback limit the damage ([B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md)).

## 4. Hardware constraints
| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status | Applied in |
| --- | --- | --- | --- | --- | --- | --- |
| R.021808-1 | A CMD store acts on the card at once with bits 24-28 and 10 as written: a build can be checked only if it has exactly one CMD store site, with `wr` set only by the write function and bits 24-28 constant 0 | F.021808-8, C.021808-1/3/4 | 0 · 0 · 0 · 0 | a kernel bug turns a read into a write or a boot-mode/1.8 V command | SETTLED (forced by F.021808-2) | C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width |
| R.021808-2 | The card takes any index, and CMD15/27/28-30/38/42/56, MMC CMD6 and ACMD23 have lasting effects: the index must come from a **constant** allow-list checked before touching the host | F.021808-15..26, D5 | 0 B · 16-24 B (a 64-bit bitmap + one test) · 1 test per command · 0 | a data-only attacker makes the system's own driver lock or write-protect a card | WORKING | C6.01.03 The hard command allow-list |
| R.021808-3 | CMDARG keeps the last address: parked at 0xFFFFFFFF after every command it turns a stray write into a refused one | D4 | 0 B · ~4 B · 1 AHB store per command · 0 | a stray CMD24/25 writes the last-read sector (the IDB right after boot) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | WORKING (until T.A2.613-W) | C1.01.15 Storage host for the internal flash (EMMC controller) |
| R.021808-4 | A locked or write-protected card refuses silently-looking: at every card init the card status (CARD_IS_LOCKED) and the CSD write-protect bits must be read, and a set bit shown as a plain message instead of retrying | D5 | 0 B · ~24 B [E] · 0 extra commands (CSD and R1 are read anyway) · 0 | retry loops on a locked card; a recovery tool believing a write to a PERM-protected chip | WORKING | C1.01.27 microSD card and slot, C1.01.26 Internal SD NAND (TM3F04GUAI) |
| R.021808-5 | FIFO injection and wrong-address writes pass every bus CRC: every metadata write must be read back and compared; no app-visible pointer maps the FIFO | D1 items 1, 4 | 0 B · code in the stores · one sector read per metadata write · read time | silent corruption | WORKING | C6.04.05 End to end: a value's CRC from the moment it is decided |
| R.021808-6 | A gated `hclk` probably stalls a stray store (fail-stop, by the clock-gated AHB precedent), while a gated `cclk_in` only latches it: gate `hclk_*` while idle, every accessor checks the gate, and after any `cclk_in` ungate `start_cmd` = 0 or controller reset | D3 | 0 B · ~30 B [E] · 2 CRU stores per burst (≈ 160 ns at pclk 25) · small gain | a stray store acts silently instead of hanging | WORKING (until T.A2.614-W) | C4.02.07 Gate masks |
| R.021808-7 | The flash wears out in days under a hostile write loop (D6): the block server needs a write-rate quota | D6 | ~16 B · ~100 B [E] · bookkeeping per write · 0 | wear-out in days to weeks ⚠ **Can make the player unusable for good:** an internal flash worn out by endless writes cannot be repaired; no write-rate quota stops a writer at munix@8e4d7b4. | WORKING | C11.05.03 Flash wear: a hostile writer wears the internal flash out in 16-62 days; the write budget |
| R.021808-8 | No MPU: host addresses stay kernel-only only if the builder proves that only the host driver holds them and the checker and the VM refuse 0x6002_0000-0x6003_FFFF | F.021808-1, F.021808-8 | 0 run time · build-time scan · 0 · 0 | everything in § 7 becomes reachable to app code | WORKING | C5.03.01 The checker in the kernel: passes, tables, where it runs |
| R.021808-9 | The window is executable: a PC in 0x6000_0000-0x600B_FFFF is a branch into a peripheral (a kernel bug) and must be recognised by the fault handler | F.021808-5 | 0 B · ~12 B [E] · only on a fault · 0 | a FIFO pop by instruction fetch goes unexplained | WORKING | C10.03.05 HardFault, escalation and lockup |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.021808-1 | Stray / instruction-fetch load from the FIFO during a read | one word missing: short-read detection, retry | — |
| E.021808-2 | Stray store into the FIFO during a write | silent wrong data on the card: read-back verify for anything that must be right | — |
| E.021808-3 | `hclk` gated, register accessed | AHB stall (expected from F.021808-10) → watchdog reset; a completed access is not excluded [U]: gate only when idle; every accessor checks the gate | T.A2.614-W |
| E.021808-4 | Stray CMD while a command is in flight | HLE; RINTSTS CD with nobody waiting; STATUS response_index ≠ expected | — |
| E.021808-5 | Stray CMD24 right after boot (CMDARG = IDB copy 0) | without parking: IDB copy 0 overwritten (one copy is survivable, the ROM tries the next) | T.A2.613-W |

## 6. Optimisations
| O-id | Change | Gain | Cost (RAM · code · cycles · battery) | Confidence | Prerequisite | Disposition |
|---|---|---|---|---|---|---|
| O.021808-1 | CMDARG parking | a stray CMD24/25 becomes OUT_OF_RANGE / ADDRESS_ERROR instead of a write | 0 · ~4 B · one AHB store per command (~2 cycles + bus) · 0 | medium | T.A2.613-W | deferred (test): C1.01.15 Storage host for the internal flash (EMMC controller) |
| O.021808-2 | USRID canary: magic at init, checked before each command | detects a host reset behind the driver's back (CRU soft reset, stray CTRL …) | 0 · ~12 B · one AHB load per command · 0 | high | — | open: C1.01.15 Storage host for the internal flash (EMMC controller) |
| O.021808-3 | Fail-stop gating of `hclk` between bursts | stray store → hang, not silent command (if T.A2.614-W confirms the stall); energy | 0 · ~30 B · 2 CRU stores per burst · small gain | medium | T.A2.614-W | deferred (test): C4.02.07 Gate masks |

## 7. Corruption modes
Every row: what a stray or wrong store to one register does (instance rows in [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) § 7 and [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md) § 7).
"Recovery" = without a power cycle where possible.

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.021808-1 | sectors / card configuration | **CMD** (any value with bit 31): a read (harmless), a **write** (CMD24/25 with `wr`: whatever reaches the FIFO goes to the sector in CMDARG), CMD15, CMD27 (TMP/PERM), CMD38 (after CMD32/33), CMD42, CMD56, CMD6 on MMC (EXT_CSD incl. one-time fields), CMD3/CMD7 (card goes silent) | HLE if a command was in flight; CD with nobody waiting; response_index ≠ expected; CMD13 error bits | data: no; CMD15: not until the card loses power; PERM_WP: **never**; lock: password or full erase (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again. | R.021808-1, R.021808-2, R.021808-3, R.021808-6, R.021808-8 |
| C.021808-2 | the IDB / boot area (internal card, sectors 0x0000-0x17FF, byte address < 0x300000) | a write command while CMDARG still holds the boot-time IDB address (F.021808-3) | not until the next boot | one copy lost survivable; all five → MaskROM only, untested ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). ([B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../../startup/02-loader/05-recovery-path.md)) | code-constant write window; R.021808-3; hclk gating |
| C.021808-3 | the card's CMD line state | CMD bit 24 `enable_boot` / 26 / 27: holds CMD low / boot sequence | command FSM stuck in "boot mode" (shown as 0 in STATUS 7:4) | disable_boot command or controller reset; card may need CMD0 | bits constant 0 (cost 0) |
| C.021808-4 | the card's signalling level | CMD bit 28 `volt_switch`: a UHS card that accepted S18R switches to 1.8 V and stays there until power-off; the pads keep driving 3.3 V into it | all later commands fail | card power-off (SDMMC: re-insert; no power control) | never set bit 28 or S18R (cost 0) |
| C.021808-5 | sectors after a write buffer | BYTCNT = 0 with a DMA write: open-ended, extra blocks taken from RAM and written until CMD12 (F.021808-6) | none at the host | no (data written) | BYTCNT never 0 (today's write path sets it from n·512) ([A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) R.021803-3); DMA writes refused (C-20) |
| C.021808-6 | RAM (read) / the card (write) | BYTCNT/BLKSIZ too large: reads write past the buffer (heap/stack corruption); writes send RAM beyond the buffer | canaries; the DMAC1 service's check | RAM maybe; card no | sizes from (n, 512) in one place; DMA descriptor check |
| C.021808-7 | a block in flight | CMD bit 21 (update-only) at a wrong time: clock registers copied mid-transfer → glitch / frequency change mid-block | DCRC/EBE | CRC error, retry | only in the clock procedure |
| C.021808-8 | a block in progress | CTRL bit 0/1/2 during a write: state machines/FIFO reset mid-block → the card waits in RCV for the rest of a block | next command times out | CMD12 then CMD13; the partial block is discarded by the card (no CRC) [D, SD block framing] | resets only from the owner, after stop |
| C.021808-9 | data written to the card | **FIFO window** (+0x200, maybe higher, [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) Q.021803-1) stray **store** during a write: a foreign word enters the stream with a valid CRC (silent); during a read: a foreign word read back as card data | not by the bus; only read-back or an end-to-end CRC | no / no | R.021808-5, R.021808-8 |
| C.021808-10 | data of a transfer | FIFO stray **load** (incl. an instruction fetch, F.021808-5): a read loses a word (DMA then waits forever for it; PIO ends short); a write loses a word (FRUN or a shifted block) | short-read check, timeouts, FRUN | read: retry; write: no | R.021808-8, R.021808-9 |
| C.021808-11 | availability | CTRL bit 4 `int_enable` with an unmasked stuck bit: interrupt storm on line 3/4 | watchdog / a starved task | yes | ISR clears what it reads; INTMASK minimal ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) R.021805-4) |
| C.021808-12 | a transfer | CTRL bit 5 `dma_enable` without a channel: FIFO data go nowhere, requests stay high, PIO sees an empty FIFO | timeout | clear bit 5, FIFO reset | set only inside the DMA path, cleared on every exit (today's driver does) |
| C.021808-13 | host state | CTRL bits 6/7/8 (SDIO read-wait, IRQ response, abort read): odd states for memory cards | — | controller reset | never set |
| C.021808-14 | data in flight on the internal card | PWREN = 0: if `EMMC_PWREN` is wired to a switch the flash loses power mid-programming; SDMMC: no pad → nothing | card stops answering | no | write 1 once ([A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) R.021806-1) |
| C.021808-15 | commands / data | CLKDIV/CLKSRC/CLKENA + update at over-frequency (> 50 MHz, or > 25 MHz in default speed): CRC errors, worst case a misread command (CRC7 guards) | DCRC/RCRC bursts | lower the clock | clock only from the procedure; refuse > 50 MHz ([A2.18.04 MSHC clocking and low power (CRU source, even ratio, CLKDIV, CLKENA low-power bit)](04-clocking-and-low-power.md)) |
| C.021808-16 | busy release | CLKENA = 0 left: a busy card cannot release DAT0 (needs edges) | busy timeouts | re-enable | re-enable in the procedure |
| C.021808-17 | the block being programmed | TMOUT small: instant RTO/DRTO → false "card silent" → re-identify → **CMD0 to a programming card** ([A2.18.05 MSHC interrupts and errors (RINTSTS bits, HTO, FRUN, SBE, recovery state machine)](05-interrupts-and-errors.md) C.021805-1) | timeout storms | data: no | write TMOUT once at init; busy wait before CMD0 |
| C.021808-18 | transfers | CTYPE ≠ card width: SBE/DCRC on every read, writes rejected (CRC status) | SBE/DCRC | yes | set only after ACMD6 answered |
| C.021808-19 | a DMA transfer | FIFOTH mid-transfer / MSIZE ≠ DMAC burst: DMA waits for a burst that never comes, or reads past the data | timeout | abort | change only between transfers (today's driver does) |
| C.021808-20 | error evidence | INTMASK / RINTSTS stores masking or clearing an error another waiter needs | none | — | one owner |
| C.021808-21 | a fitted eMMC only | RST_n = 0: card hardware reset (only an eMMC with RST_n enabled reacts; the SD NAND has no RST pin) | — | — | keep 1 |
| C.021808-22 | nothing | USRID, DEBNCE, BACK_END_POWER, WRTPRT: no external effect | — | — | — |
| C.021808-23 | the internal flash's endurance | sustained write loop (D6) | wear counters, write-rate quota | none | R.021808-7 |

## 8. Protection and security
- **Reach** (F.021808-1): every sector of both cards (read: files, firmware, the IDB with its public RC4 key; write: everything); one-way
  card damage (PERM_WP via CMD27, CMD42 lock on the microSD, CMD15 until power-off); the boot chain (overwrite the IDB copies → the next
  boot tries the microSD → an attacker card becomes the boot medium, or a dead player until MaskROM recovery, [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) § 8);
  wear-out (D6); RAM via DMAC1 when programming the DMA for a host (C1.01.06 Invariant I and the DMAC1 service: every descriptor kernel-built and range-checked). Everything written persists on the card across every reset. (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**)

> ⚠ **Can make the player unusable for good:** the permanent write-protect bit (CMD27, PERM_WRITE_PROTECT) makes the internal flash read-only for good; a CMD42 lock, if the chip accepts one, shuts out everybody without the password, and the forced erase that clears it wipes the loader area too. Nothing known recovers either short of replacing the chip. The temporary write-protect bit (TMP_WRITE_PROTECT) can be cleared again.

- **Defences and their cost:** confinement (no app code can form host addresses: checked native code / VM) — the app model's cost;
  builder check that only the host driver holds host addresses — build time; single CMD store site, `wr` only from the write function —
  0; write path compiled in only with the option, write window as code constants — 0 (stops RAM corruption moving a permitted write);
  constant allow-list — 0-24 B; CMDARG parking — 1 store/command; USRID canary — 1 load/command; write-rate quota — bookkeeping;
  read-back verify of metadata — one read per write; fail-stop gating — 2 CRU stores per burst.
- **Detection, called detection:** HLE, USRID canary, response_index forensics, read-back, CARD_IS_LOCKED / CSD checks (R.021808-4).
- **Residual and weakest path** (D7): a store from inside the host driver, kernel code execution, or core B (trusted, no MPU, reaches
  every byte and every peripheral address) can write any sector and send any command; attacker classes in
  C11.00.03 Attackers K0-K8, by hardware reach, and the reach matrix. No software defence exists against K3 writing the host directly (**app from storage: not reachable · native app built into the image: MUNIX, not fixed**); the DMA and core-B
  gadgets are C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention's subject.

## 9. Open questions
| Q | Test id (R2) | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Q.021808-1 | T.A2.614-W: watchdog running, step mark in PMU-SRAM, gate `hclk_sdmmc` (no card activity), read SDMMC USRID | stall → watchdog reset, step reported (as the clock-gated AHB precedent) | value returned (0 or stale: D3 gives no fail-stop) or a bus fault (a fault handler instead) | R.021808-6, O.021808-3 |
| Q.021808-2 | T.A2.613-W: CMD17 with arg 0xFFFFFFFF on the internal card (a CMD24 variant only on a spare chip) | R1 with OUT_OF_RANGE / ADDRESS_ERROR, no data, card stays TRAN | data returned / card in DATA (parking then needs CMD12 hygiene) | R.021808-3, O.021808-1 |
| Q.021808-3 | T.A2.619-W: the read-only part (the CCC read) is done; whether the card also rejects CMD42 needs a CMD42 with a harmless payload on a spare chip, never on a player in use | ILLEGAL_COMMAND (CCC honoured) | card accepts CMD42 | C-30 |

## 10. Cross-links
- Up: [A2.18.01 MSHC architecture (the DesignWare host, instantiated twice)](01-architecture.md) — register map; [A2.18.02 MSHC command path (CMD register, start bit, HLE, STATUS, timeouts)](02-command-path.md) — CMD fields; [A2.18.03 MSHC data path (FIFO, DMA interface, block sizes, bus width)](03-data-path.md) — FIFO, BYTCNT; C5.00.01 What the silicon enforces — no MPU, no privilege check;
  [A2.00.10 Dangerous registers: the whole-chip catalogue](../00-overview/10-dangerous-registers.md) — the SoC view.
- Down: C6.01.03 The hard command allow-list; C6.01.09 The write guard at the lowest layer; C11.03.13 Lasting harm through the SD protocol: CMD42, CMD27, CMD15 and friends; C11.03.12 DMA controllers and core B as write gadgets: repair, not prevention;
  C11.05.03 Flash wear: a hostile writer wears the internal flash out in 16-62 days; the write budget; C5.03.01 The checker in the kernel: passes, tables, where it runs — refused address ranges; C13.08.02 Post-link scans: errata patterns, exclusives, BKPT, FPU opcodes, frames larger than the band, register access width.
- Sideways: [A2.18.06 EMMC host (0x6003_0000): the internal SD NAND's controller](06-emmc-host.md) — IDB and firmware slots; [A2.18.07 SDMMC host (0x6002_0000): the microSD slot's controller](07-sdmmc-host.md) — microSD harm; C6.07.01 Lifetime math: write amplification, erases per block, years per store; [B1.00.01 Boot ROM paths, markers, and why the remap bit is never a boot path](../../startup/01-mask-rom/01-rom-paths.md) — ROM boot order;
  C6.04.05 End to end: a value's CRC from the moment it is decided; [A2.02.07 Gated or unpowered target: silent loss or a possible stall](../02-bus-matrix-and-bridges/07-hang-on-gated-target.md).

## 11. Sources

### Public sources
- RK-TRM-1.0 — ch10.4 CMD, CMDARG, BYTCNT, USRID, CTRL; ch10.5.1.
- ARM-v7M-ARM — B3.1.
- SD301 — §§ 4.3 (commands, CMD0, CMD15), 4.3.4-4.3.7, 4.3.10, 5.3 (CSD write protect), R1 bits ([S], not read first-hand); a card vendor's lock/unlock application note ([S]); JEDEC eMMC (EXT_CSD, [S], not read first-hand).
- TM3F-DS-1.5 — endurance, capacity.
- STOCK-V1.7.8 — hclk gating around internal accesses.
- MUNIX@8e4d7b4 — soc/rknanod/mshc/mshc.c, services/storage/fsw.c, services/cfgstore/cfgstore.c, products/ap30-player/image.toml.
- REC:M6a, REC:M6b, REC:M3 (run 2), REC:T34 (munix docs/t34.md @21eced8), REC:T0, REC:M3 (no MPU on either core), RK-TRM-1.0 (no privilege or access check in any block chapter), REC:T22 (2027-01-01), REC:T35 (2027-01-01).
