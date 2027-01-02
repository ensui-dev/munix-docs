# Architecture

How the AP30's hardware works and what follows from it for software, from the physics up. These pages are long and technical. For a
short view start with [the kernel in short](kernel/README.md), [the design in one page](../overview/README.md) or [where the architecture is going](../specs/direction.md).

| Part | What is in it |
|---|---|
| [Physics and mathematics](physics/README.md) | the laws and limits behind the chip, the memory, the sound, the keys, the screen and the battery |
| [The board](board/README.md) | every chip and circuit on the AP30's board: what it is, how it is wired, its limits and what it asks of software |
| [The main chip](chip/README.md) | the RKNanoD block by block: cores, buses, memory, clocks, power, pins and every controller |
| [Start-up](startup/README.md) | from power-on to the kernel: boot ROM, stock boot loader, start stage, firmware slots and recovery; partly a plan |
| [The kernel in short](kernel/README.md) | three short pages: what belongs to the kernel, how it shares the hardware, and what happens when |

The kernel's long pages follow later, once its parts are built. Where a page names a part of it, there is no link yet.

## How to read a page

Every page has the same sections: a summary, the facts, how the result follows from them, what it forces on the hardware's user, edge
cases, savings, what can be damaged, open questions and sources. Each fact carries a mark:

| Mark | Meaning |
|---|---|
| V | stated in the maker's document; "prelim" means a preliminary data sheet |
| M | measured on a player; the record is named |
| E | seen in the emulator only |
| S | from a textbook, a standard or a study of the firmware |
| D | derived on the page |
| U | unknown; a test is usually named |

The codes in front of facts (F), constraints (R), edge cases (E), savings (O), damage (C) and tests (T) only serve to refer to them.
