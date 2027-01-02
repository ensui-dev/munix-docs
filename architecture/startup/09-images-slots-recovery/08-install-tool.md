# B7.00.08 The install tool

> B7.00.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> Partly built; what is not built is a plan, and plans can change.

## 1. Summary
Question: what must a computer-side install tool check and write, beyond ap30-recovery's guarantees?
Answer: it is the place where a signature means the most (tampered or mislabelled files, a compromised mirror) and costs 0 B on the device. It
checks every image before writing (MUNIX: the manifest signature when the project signs, the manifest build id, product and board ids, the
header.size window, the RKCRC32; stock: the **known-hash table** of official releases by the SHA-256 of their slot bytes, or an explicit
`--unofficial`), writes both slots in the allowed orders, verifies every write by read-back, treats every byte from the player as hostile, and
never uses the vendor reboot command. Status: WORKING (ap30-recovery already does the stock part).

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.120602-1 | Tools check images before writing: a signature for MUNIX, a known-hash table for stock; ap30-recovery already does the latter | [D design] | — |
| F.120602-2 | ap30-recovery's known list holds the SHA-256 of the slot bytes of four official releases and needs `--unofficial` for anything else | [V AP30-RECOVERY-TOOL] | AP30-RECOVERY-TOOL |
| F.120602-3 | Installers on the computer protect against tampered or mislabelled files and a compromised mirror, not against a compromised computer | [D] | — |
| F.120602-4 | Neither MUNIX's install script nor ap30-recovery sends the vendor reboot command | [V MUNIX@8e4d7b4 (no install path sends it; only tools/usbreboot.py does); V AP30-RECOVERY-TOOL] | MUNIX@8e4d7b4 |
| F.120602-5 | Official releases known: the 0.0.0 build of 2026-07-23, the factory 5.0.0, V1.7.8 and V1.8.3 | [V AP30-STOCK-FW release table] | AP30-STOCK-FW |

## 3. Derivation
**Claim 1: the check list [D].** (1) RKnanoFW framing: magic, header == copy, length = total + 4, RKCRC32 (B7.00.01); (2) stock: SHA-256 of the slot
bytes ∈ the known table, else an explicit confirmation; (3) MUNIX: manifest present and its version known; every blob's CRC-32 and SHA-256; the
build id; product and board ids match the player (from `info` or a read of the running slot); header.size ∈ [0x1CFC000, 0x1DFBFFF]; a signature
when the project signs (an open decision); (4) total ≤ 30 MiB. Then write by B7.00.03 in the allowed orders (stock: FW1 first; MUNIX: both slots) and with
ap30-recovery's transport guarantees RG-1..RG-5 (B7.00.07). Every byte read from the player (identity, records, manifests) goes through bounded
parsers (RG-8).

**Claim 2: why the computer is the best place for the signature.** 0 B on the device, no time limit, and it catches a tampered download before
it reaches the player; the install service's own check then covers files that arrive by other routes (a host drop, K4; a card, K1)
(F.120602-3) [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM B · code B · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.120602-1 | Check every image before writing: the known-hash table for stock, the manifest (+ signature when signed) for MUNIX | Claim 1 | host only | damaged or foreign images installed | WORKING |
| R.120602-2 | Refuse a MUNIX image outside the header.size window or for another board | B2.00.03; C6.10.03 | host only | FW2 unreachable; the wrong product | WORKING |
| R.120602-3 | Write both slots in the allowed order and verify by read-back; keep ap30-recovery's transport guarantees | B7.00.02; B7.00.07 | host only | mixed pairs; lost writes | WORKING |
| R.120602-4 | The known-hash table is updated only with releases downloaded from the vendor and cross-checked (e.g. a device-recovered copy the same, byte for byte, as the download, as the factory image was) | F.120602-5 | host only | a tampered file enters the table | WORKING |
| R.B70008-1 | The install tool follows RG-8: bytes from the player are hostile input | B7.00.07 RG-8 | host only | a hostile player compromises the computer | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.120602-1 | an official file not in the table (a new release) | `--unofficial` or an explicit confirmation; then add it after cross-checking | T.B7.008-H |
| E.120602-2 | a renamed official file | recognised by SHA-256 whatever its name | T.B7.008-H |

## 6. Optimisations
None: host-side checks cost seconds on the computer and nothing on the player.

## 7. Corruption modes
See B7.00.07 (a cut during a write, reordered persistence).

## 8. Protection and security
Protects against mislabelled, damaged and tampered files on the way to the player; not against a compromised computer. The owner override
stays: `--unofficial` installs anything the owner chooses. RG-8 protects the computer from a hostile player.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| The check list over official, renamed, unofficial, wrong-board and out-of-window files | T.B7.008-H | each accepted or refused as Claim 1 says | any other result | R.120602-1/2 |
| Signature scheme | none until a scheme is decided | — | — | open decision (the signature scheme) |

## 10. Cross-links
- [B7.00.07 ap30-recovery: seven guarantees, seven gaps](07-ap30-recovery.md) — the transport guarantees and RG-8.
- [B7.00.01 The RKnanoFW container](01-container.md) — the framing checks.
- [B7.00.02 Allowed slot pairs](02-allowed-pairs.md) — the allowed write orders.
- C6.10.03 The update envelope and the one manifest — the manifest checked.
- C11.04.05 Signature scheme: where signing means something, cycle counts, sizes, and the choice — the scheme the tool verifies once chosen.
- C11.02.01 Images and updaters: stock auto-installs any HIFIYFnn.IMG; MUNIX updater rules — the supply-chain view.
- C13.09.07 The companion application's role: build, verify, install, restore, device view — the companion application as a future install tool.
- C9.03.06 The Rockchip vendor reboot (FF E0 … FE): loader entry from a computer, and the confirmation — the command no install tool needs (the vendor-reboot decision).

## 11. Sources
### Public sources
AP30-RECOVERY-TOOL (known hashes); AP30-STOCK-FW (release table); MUNIX@8e4d7b4 (tools/usbreboot.py as the only sender of the vendor command).
