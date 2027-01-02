# B7.00.07 ap30-recovery: seven guarantees, seven gaps

> B7.00.07 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what does the public install and restore tool (ap30-recovery) guarantee, what does it not, and what must change for the slot rules of
this part?
Answer: **seven guarantees, each with a proof:** writes only inside the two slots and cannot wrap into the boot area (RG-1); every write
verified by an op 0x14 read-back (RG-2); an interrupted slot is never taken for complete (RG-3); every command repeatable (RG-4); every transfer
time-limited, ≤ 16 sectors (RG-5); files checked before writing, including the SHA-256 of four official releases (RG-6); backups verifiable
(RG-7). **Seven gaps:** 28 MiB slots (RX-1), the stale header left in place (RX-2), restores to FW1 only (RX-3, RX-4), the old header copy not
invalidated (RX-5), no read-only health check (RX-6), a test simulator without the FW2 search (RX-7). And one rule for every host tool: bytes from
a player are hostile input (RG-8). The tool passed its player test on 2026-12-29; any change needs approval and a player retest (an open decision on the changes).
Status: guarantees WORKING (code read plus one device run); changes an open decision.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120601-1 | Player test 2026-12-29: `info`; full backup 476 MiB in 6 min 45 s, `--check` identical; restore of a trial image (slots only) in 3.7 s; restore of the official V1.8.3 file (full 28 MiB) in 81 s, card out; the trial image restored again | [M AP30-RECOVERY-RECORDS § public recovery tool] | AP30-RECOVERY-RECORDS |
| F.120601-2 | After a restore the first restart comes back in the loader, the second starts the firmware (0x18EF) | [M AP30-RECOVERY-RECORDS] | AP30-RECOVERY-RECORDS |
| F.120601-3 | Stock with the cable in waits at its "USB Mode" picker (descriptor timeouts), then goes to USB storage by itself (≈ 64 s) | [M AP30-RECOVERY-RECORDS] | AP30-RECOVERY-RECORDS |
| F.120601-4 | The tool asks the owner for D-pad Right + Power with the cable in; it does not use the vendor reboot command | [V AP30-RECOVERY-TOOL] | AP30-RECOVERY-TOOL |
| F.120601-7 | A software loader entry (a restart with the loader marker) reaches loader USB mode without buttons, 3/3, when the image restores the USB PHY's GRF controls to their power-on values first (ID pull-up on); with the TRM's values it does not, until a power cut. It also needs the watchdog stopped by its own soft reset before the reset request (a running watchdog keeps counting over it and cut the loader off after ≈ 1.9 s: [A2.10.03 Watchdog: what its reset resets and keeps](../../chip/10-watchdog/03-reset-scope.md) F.021003-14). The button path needs no cooperation from the image, so it stays the tool's entry (R.120601-4); a software entry is only a convenience when the running image is known to restore those values and stop its watchdog. Since those fixes in MUNIX (M-205, M-209) its software entry has worked every time in the device runs (REC:T39, REC:T43, REC:T44, REC:T45) **MUNIX, fixed in main (f475d31; M-205, M-209)**; the official firmware's own vendor command does not (its reboot leaves the USB PHY suspended, a stock defect, V AP30-STOCK-FW + M device V1.8.3, 3 of 3) ⚠ **Can make the player unusable until reset** (hold Power for about 8 s). | [M REC:T40; M REC:M13a (watchdog); M REC:T39, REC:T43, REC:T44, REC:T45 (since the fixes); V AP30-STOCK-FW + M device V1.8.3, 3 of 3 (stock PHY defect); D] | REC:T40 · REC:M13a · REC:T39 · REC:T43 · REC:T44 · REC:T45 |
| F.120601-5 | Rule since publishing: any change is tested on the player again before it is pushed | [D project rule] | — |
| F.120601-6 | Loader facts relied on: op 0x14 reports failures and is not answered from the stale buffer (**unconfirmed:** from code reading only, untested) (**original Hidizs firmware**); writes always report good; ≥ 62 sectors overwrite the loader's stack (**original Hidizs firmware**) (⚠ **Can make the player unusable until reset:** a loader USB-mode request longer than the loader's buffer, about 62 sectors or more, overwrites its live stack and wedges it; holding Power for about 8 s restarts the player; send at most 16 sectors per command); a broken data phase makes the loader take the next CBW as payload (**original Hidizs firmware**); offsets wrap in 32 bits (**original Hidizs firmware**) ⚠ **Can make the player unusable for good:** never write the loader area (the first 0x2000 sectors). | [V AP30-LOADER-STUDY § USB service mode] | AP30-LOADER-STUDY |

## 3. Derivation
**RG-1: writes only inside the two slots; no request wraps into the boot area.** The write check accepts a write only if s ≤ lba and lba + count
≤ s + 0xE000 for s ∈ {0, 0xF000}; reads require 0 ≤ lba and lba + count ≤ 974,848. The loader adds 0x2000 in 32 bits (**original Hidizs firmware**); the largest address the tool
can send is 974,847 + 0x2000 < 2^32, so no request wraps to physical 0-0x1FFF. The only write opcode is 0x15 (reads 0x14); 0x05, 0x06, 0x0B, 0x22,
0xFE are never sent. ∎ Breaks if a later version adds an opcode or computes an LBA from file contents without the same checks.

> ⚠ **Can make the player unusable:** a bad image in the firmware slots leaves a player that does not start. It recovers: with the cable in, hold D-pad Right and Power for about 8 s to reach loader USB mode, then write a good image (the loader also tries FW2 when FW1's header check fails).

**RG-2: every write is verified by reading it back through op 0x14, and only that counts.** A write returns success only if the status did not say
"failed" **and** a read of the same range equals the data; op 0x14 is the loader's one read that reports failures and is not answered from the stale buffer (**unconfirmed:** from code reading only, untested) (**original Hidizs firmware**). A lost status is resolved by the read-back alone; a broken data phase triggers a
USB reset first. ∎ It does not prove durability
against a cut a few ms later (C6.05.01); the following boot is the real test.

**RG-3: an interrupted slot is not taken for complete.** The first write flips the magic's first byte and is read back; the body follows; the
true header is written last and read back; then the whole slot is compared. Before the last header write the slot has no magic, so the
loader's slot try fails at its first test. ∎ Breaks under reordered persistence if the flipped-magic write reverts while body writes persist and
the old header copy still matches (RX-5).

**RG-4: every command can be repeated after any interruption.** Writes are idempotent (same bytes, same sectors); a restore restarts from the
flipped magic; a backup resumes from what is on disk. ∎

**RG-5: every transfer has a time limit** (3 s); ≤ 16 sectors per command, the proven-safe size (62+ overwrite the loader's stack, 128-sector reads wedged it) (**original Hidizs firmware**).

**RG-6: files are checked before anything is written:** a firmware header, a plausible size, a length that fits the total (+4), the RKCRC32 when
the trailer is present, header == copy, and the SHA-256 of the slot bytes against four official releases; anything else needs `--unofficial`.
RKCRC32 detects every 1-3-bit error and random damage with 2⁻³² in files of this size (C6.04.03).

**RG-7: backups are verifiable:** `backup --check` reads the player a second time and compares; SHA-256 sums are kept. The boot area is not
part of a backup; the IDB dumps made separately are (three identical copies).

**RG-8: bytes from a player are hostile input to the computer.** A compromised or counterfeit player (K3, K8) can answer Rockusb commands, serve
MSC content, and hand over records, manifests and descriptors chosen by an attacker; the computer is worth more than the player and has a
network. So every host tool parses every byte from a player with bounded, fuzzed parsers, never loads plugins, scripts or fonts from a device,
and never acts on device-supplied paths or web addresses. The detection features (record views, descriptor comparison) are themselves such
parsers [D].

**Gaps and changes [D]:**
| # | Gap | Consequence | Change | Cost |
|---|---|---|---|---|
| RX-1 | 28 MiB slots | an image with header.size ∈ [0x1CFC000, 0x1DFBFFF] (total 30 MiB, copy at 28.98 MiB) is refused as "impossible size" | slots of 0xF000: FW1 = [0, 0xF000), FW2 = [0xF000, 0x1E000); still nothing at or beyond 0x1E000 | 2 constants; RG-1's proof unchanged; a player retest |
| RX-2 | the stale header at loader LBA 0xE000 stays | stock's forward FW2 fallback broken on affected players; MUNIX images with a search start in 13-28 cannot run a trial (B2.00.02) | `clear-stale`: if 0xE000 holds a magic and its header copy does not validate, write one sector of 0xFF there and read it back (inside FW1's 30 MiB once RX-1 is done) | ≈ 20 lines; the stale-header decision |
| RX-3 | a restore writes FW1 only by default | an official image in FW1 over MUNIX in FW2 = a transitional pair; over another stock version a mixed pair (B7.00.02) | official files: FW1, then FW2; the slot option stays for developers | one loop; 81 s → ≈ 160 s |
| RX-4 | a MUNIX image restored into FW1 over stock in FW2 | (MUNIX, stock) is never allowed | MUNIX files: both slots too | same |
| RX-5 | the old header copy is not invalidated | RG-3 can fail under reordered persistence | flip the magic in the old copy too (one more sector), before the body | one write |
| RX-6 | no read-only health check | a degrading boot area or a stale magic is found only when it bites | `check-player` (reads only): the five IDB copies compared with each other and with the backup, the stage-A CRC-16 words recomputed, stale magics on every 1 MiB boundary of [13, 30) MiB in FW1's region, both slots' header pairs, the slot pair against B7.00.02; via op 0x04 (compared with the backup, never with the last write) and op 0x14 | ≈ 100 lines; reads only |
| RX-7 | the tool's simulated loader knows nothing of the FW2 search | the two loader findings cannot be regression-tested | add the stale-magic and failed-probe cases to the tool's simulator | test code only |

**What a cut does to a restore [V]/[M]/[D]:**
| Event during a restore | Player | Way on |
|---|---|---|
| cable pulled | the loader prints "power down" and spins with POWERHOLD high: on, dark | plug in again (it attaches only on a VBUS edge); repeat the command |
| the 8 s hold | power-on reset; FW1's magic flipped → the loader boots FW2 if found (backward search from 30 MiB) | whatever FW2 holds runs; or D-pad Right + Power again and repeat |
| battery empty | as the 8 s hold, once charged | same |
| the host crashes | as a pulled cable if the link drops; else the loader waits in a data phase for ever | re-plug, repeat |

**Host-side integrity.** A backup holds the owner's files and settings: private, kept off the machine too. An IDB dump is the only copy of that
player's boot area, needed for any later boot-area write: three copies on two media with their SHA-256. An official file is identified by its
SHA-256 whatever its name.

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120601-1 | Keep RG-1..RG-7 true in every version; a new opcode or an LBA computed from file contents needs the same bound checks | RG-1..RG-7 | host only | the tool can damage the boot area | WORKING |
| R.120601-2 | Apply RX-1..RX-7 only after approval and a player retest before pushing | F.120601-5; the recovery-tool decision | host only | a broken public tool | an open decision |
| R.120601-3 | Official and MUNIX files are written to both slots (stock: FW1 first) | RX-3, RX-4; B7.00.02 | ≈ 80 s more per restore | a useless or mixed fallback | an open decision |
| R.120601-4 | The tool never sends the vendor reboot command and never needs it (the button path is the entry) | F.120601-4 | 0 | — | WORKING |
| R.120601-5 | Backups: three copies of the IDB dumps on two media with SHA-256; owner backups kept off the machine | host-side integrity | host only | the only boot-area copy lost | WORKING |
| R.B70007-1 | Host tools parse every byte from a player with bounded, fuzzed parsers; never load plugins, scripts or fonts from a device; never act on device-supplied paths or web addresses | RG-8 | host only · fuzz targets for every record, manifest and descriptor parser | a hostile player compromises the owner's computer | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120601-1 | VBUS lost while in loader mode during a restore | re-plug, repeat (cut table) | none (observed) |
| E.120601-2 | the first restart after a restore returns to the loader | the tool tells the owner to restart twice (0x18EF) | none (observed) |
| E.120601-3 | a MUNIX image with the new size | refused until RX-1 | T.12.014-W |
| E.B70007-1 | a player answers with malformed Rockusb replies, records or descriptors | the tool rejects them without crashing or acting on their content | T.B7.007-H |

## 6. Optimisations
None beyond the changes: a restore grows from 81 s to ≈ 160 s with both slots (RX-3), accepted for correctness.

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.120601-1 | a slot during a restore | a cut, a pulled cable | RG-3 (no magic until the end) | repeat (RG-4) | header last |
| C.120601-2 | a slot under reordered persistence | the flipped magic reverted, the old copy intact | the start stage's checks (MUNIX) / none (stock) | repeat | RX-5 |

## 8. Protection and security
The tool is the only protection in loader mode (B2.00.04 Claim 1). It checks files (RG-6) against mislabelled or damaged files; it cannot
protect against a compromised computer (it runs there). Official images are unsigned; the SHA-256 list proves identity with known releases only.
RG-8 protects the computer from the player.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| The changed tool passes the player retest | T.12.014-W (after the tool change) | restore both slots, boot, nothing at ≥ 0x1E000 changed | any failure | pushing the tool change |
| The simulator covers the FW2 search cases (RX-7) | T.12.015-H | stale-magic and failed-probe cases pass | — | regression safety |
| `check-player` on a player (RX-6) | T.12.018-D (read-only; not run yet) | five identical copies, a stale magic only at 0xE000 | differences | the stale-header decision, health |
| Fuzzing the tool's parsers of player bytes | T.B7.007-H | no crash, no action on content, bounded time | a crash or an acted-on path | R.B70007-1 |

## 10. Cross-links
- [B2.00.04 Loader USB mode and MaskROM USB: what they expose](../02-loader/04-loader-usb-and-maskrom.md) — the loader facts the guarantees rest on.
- [B2.00.02 The FW2 search, derived, and the stale factory header at loader LBA 0xE000](../02-loader/02-fw2-search-and-stale-header.md) — why RX-2 matters.
- [B2.00.05 The recovery path: D-pad Right + Power with USB, and the 8 s cut](../02-loader/05-recovery-path.md) — the button entry the tool uses.
- [B7.00.02 Allowed slot pairs](02-allowed-pairs.md) — why both slots are written.
- [B7.00.03 Slot write order](03-slot-write-order.md) — RX-5's copy invalidation.
- [B7.00.05 Slot size: 28 vs 30 MiB](05-slot-size.md) — RX-1.
- [B7.00.08 The install tool](08-install-tool.md) — the checks beyond this tool.
- C13.09.07 The companion application's role: build, verify, install, restore, device view — the companion application that also reads player bytes.

## 11. Sources
### Public sources
AP30-RECOVERY-TOOL (the public ap30-recovery tool at its published version); AP30-RECOVERY-RECORDS (§ public recovery tool, the player
test of 2026-12-29); AP30-LOADER-STUDY (USB service mode); C6.04.03 (RKCRC32); AP30-RECOVERY-RECORDS (REC:T40, REC:M13a, REC:T39, REC:T43, REC:T44, REC:T45).
