# The kernel in short

Short pages about how MUNIX is meant to work once all of it is built: what belongs to the kernel, how it shares out the hardware, and what
happens inside when you press a key or pull out the card. They need no knowledge of the chip.

**This is the design, not a description of the current version.** Each page says what is built today. Plans can change.
The details of today's code are in the [specifications](../../specs/README.md), the facts about the hardware in the parts
[physics](../physics/README.md), [board](../board/README.md) and [chip](../chip/README.md), and everything before the kernel's first instruction in
[start-up](../startup/README.md).

## Short pages

| Page | What it answers |
|---|---|
| [What belongs to the kernel](01-what-belongs-to-the-kernel.md) | Where start-up, kernel and firmware meet, and who pays for which memory |
| [How the kernel shares the hardware](02-how-it-shares-the-hardware.md) | Memory, the two cores, the clock, waiting, apps and faults |
| [What happens when](03-what-happens-when.md) | From a key press, a song or a pulled card to the result, with times |
