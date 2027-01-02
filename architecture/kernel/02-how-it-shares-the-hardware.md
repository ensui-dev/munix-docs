# How the kernel shares the hardware

One pattern runs through everything: a part **asks** for what it needs, **uses** it, **gives it back**, and **is told** when something changes. It says how much
and by when, never which address or which core.

## Memory

The chip has 1 MB in five separate blocks, and each block answers one request at a time. So a core's busiest code and its busiest data lie in different
blocks. If they share one, each access to data takes 0.6 to 1.2 clock cycles longer.

There are three ways to hold memory:

| | Who has it | How it comes back |
|---|---|---|
| Planned | fixed buffers of the kernel and the firmware, placed when the image is built | when its holder is done |
| Cache | anything that can be made again, in room nobody needs right now | taken at once when the owner of the room needs it |
| App memory | the app that is running | all at once, when the app ends or crashes |

Nobody is stopped to make room for somebody else. What is lent out beyond the plan is only ever a cache.

## Two cores, one kernel

There is one kernel, and it owns both cores. The second core doesn't run a second system: it gets described work, such as "decode this stream". If that
work crashes, the kernel resets the core and takes everything back without its help.

The cores talk through shared memory. Each word has exactly one writer, so no lock is needed. A hardware signal between them only says "have a look"; losing one costs nothing,
because the message itself is in memory. The kernel copies what the other core wrote before it checks it, and never follows an address from there.

## The clock

A faster clock costs more battery, and hurrying to sleep sooner doesn't pay for the cores on this chip. So each core is meant to run at the lowest step that still meets its deadlines.

Parts state how much speed their own work takes. The kernel adds that up, keeps 10 % in reserve and picks the step. Today there are two steps, 50 and 200 MHz; the plan is three, 36, 72 and 144 MHz, chosen for each core.
If somebody is waiting for a result, for example after a key press, the core is meant to go to full speed until it's done.

If all wishes together are too much for the chip, nothing is refused. The core runs at full speed, the priorities decide who comes first, and the rest takes longer. A part is told, so that it can do with less.

## Waiting

* Code that never waits halfway runs as part of an interrupt. Code that may wait is a task with its own stack.
* Every wait has a time limit, measured by a clock and not by counting loops.
* A wait that can take longer than about 1 ms must let the core sleep.
* There is no regular tick. The kernel sets one alarm for the next thing that is due.

## Apps and protection

The chip can't keep programs apart: any native code can reach all memory and every device. So protection has to come from software, before the code runs.
An app from the card must pass a check of every instruction, or run in the virtual machine; anything else isn't started. The check promises that the app stays
inside its own memory and leaves it only through the kernel. The virtual machine checks each access while the app runs instead. Neither promises that the app is good, or quick.

Code built into the image is trusted. What the kernel can do about mistakes there is notice them: it recomputes checksums of its own code, watches the ends of the
stacks and checks each task's record when it switches. That finds damage; it doesn't prevent it.

## When something fails

The chip doesn't say why it was reset, doesn't warn of a falling voltage, and has no memory error check. So the kernel keeps its own notes and assumes nothing at a start.

The first thing every fault path does is **silence**: the amplifier goes off before anything is written down. Then the kernel does the smallest thing that helps: end the app, restart the second core,
restart the player. If nothing else runs, a hardware timer, the watchdog, resets the chip.

## Built today

| | Today |
|---|---|
| Placing code and data in the right blocks | built, with a few listed exceptions |
| Apps' memory coming back at the end | built |
| Lending spare room as cache | partly |
| Second core restarted after a crash or a hang | built; a crash is noticed at once, a hang after 1 to 2 s (the plan is under 40 ms) |
| Messages between the cores | built |
| Decoding that never waits for data | not built |
| The kernel choosing the clock from stated needs | partly: only the screen and a connected computer state theirs, both for full speed; the second core's needs are missing |
| No tick, sleep when idle | built; the keys are still read by a regular timer |
| A time limit for every wait, measured by a clock | partly; some waits in the drivers have none |
| Apps from the card for the virtual machine | built and on; has run on an AP30 |
| Apps from the card as checked native code | built, switched off by default |
| Checksums and stack checks | partly |
| Silence first | built for faults, for damage the kernel finds and for the watchdog's warning |
