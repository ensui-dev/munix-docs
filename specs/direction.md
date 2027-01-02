# Where the architecture is going (draft v1)

> **Draft (v1), January 2027.** A plan, not a description of today's code. It is being reviewed, and a second version will
> replace it. What MUNIX does today is in [architecture.md](architecture.md), the [decisions](decisions.md) and the
> [milestone pages](../milestones/README.md); where this page differs from them, they count.

MUNIX's design is being worked out again from the hardware up: first what the chips can and can't do, then the rules that
follow from it, then the interfaces. This page is the short version in fourteen points. The full text behind it is long and
still changing, so it isn't public yet.

Each point says how firm it is:

* **Decided:** the project has decided it, or measured facts leave no other choice.
* **Working draft:** derived and written down, but still open to review.
* **Open:** waits for a measurement or a decision.

Nothing under "working draft" or "open" is a promise.

## The chip and the kernel

### 1. Layers
The chip's boot ROM starts the stock boot loader, which starts the image. Inside the image a small **start stage** is planned:
it sets up the hardware once, checks the kernel, hands it a record of what it found, and is then gone from memory. The
**kernel** is the only layer between programs and hardware. Above it are **programs** (services, the UI toolkit, the
interface) and **apps**. Code that runs only at power-on doesn't belong in the kernel; code that must run again, such as a
clock change or a restart of core B, does.

*Decided: start-up code doesn't belong in the kernel. Working draft: how the start stage is built. Today's player image already
has a small first stage ([ap30-player.md](../milestones/ap30-player.md)); much of the hardware set-up still happens after it.*

### 2. What is kernel and what isn't
The border is a question: can this code wait halfway? Code that never waits runs in the processor's handler mode and is
kernel. Code that may wait is a program with its own stack. On this processor handler mode always has full rights, so the line
for scheduling, for stacks and for rights is the same one. Running without full rights contains mistakes. It is not a wall:
the chip protects only its own control registers.

*Working draft.*

### 3. What the chip gives and refuses
Every rule here rests on a few facts about the RKNanoD:

* two Cortex-M3 cores without memory protection, cache or floating point;
* no lock in hardware that both cores could use safely;
* five separate memories; using the other core's memory costs several times more than one's own (measured for core A in core B's memory), and no detection of flipped bits is documented;
* programs can't run directly from storage: everything must fit in RAM;
* no secure storage for keys, no random number generator and no unique number of the chip is documented;
* no register that says why the chip was reset is documented;
* an access to a part whose clock or power is off may hang the core; a device test for this is pending.

*Facts from the manuals, some of them confirmed by device tests. Details: [platform.md](platform.md), [memory_map.md](memory_map.md),
[dualcore.md](dualcore.md).*

## Memory and the two cores

### 4. Memory is planned by the build and given back
The build tool sees every byte and places each buffer by what it needs: which core uses it, whether DMA must reach it, whether
it must survive a reset. Whoever holds memory gives it back when it is done. The memory that the sound needs is fixed.

*Giving memory back is decided; how is a working draft.*

### 5. Two cores, one kernel, no locks
Every word that both cores can see has exactly one writer. Data passes through rings, snapshots and ownership hand-overs, and
the mailbox only says "look". Core A never waits for core B without a time limit, so a stuck core B can be stopped, restarted
and its memory taken back. The cores don't divide the software by kind: the kernel decides where a piece of work runs when it
is loaded, and in this draft it then stays there.

*The rule follows from the chip's facts; which work goes where is a working draft.*

## Sound

### 6. Decoding never waits
A decoder starts a piece of music only when all the data it can need for it has already arrived. Opening a file and seeking,
which may have to wait, are separate work that decoding can interrupt.

*Working draft. Open: how much data must be in hand for slow cards.*

### 7. Sound never waits
The only truly short deadline, by calculation about 42 microseconds at 192 kHz, is met by hardware and not by software. The sound runs from a
ring that never stops, and what has been played is cleared behind it. So when software or storage is late, the result is meant
to be silence, never noise or a repeated piece. Volume counts as a safety matter: a start never comes at full volume, and after a
crash the player waits for the Play key.

*The two volume rules are built, and in the player's image since 2027-01-01: no start is louder than level 81 of 100 (-20 dB), and after a
crash, a watchdog restart or a loss of power the player waits for Play. A later image with both has run on a device, but neither rule was checked
there by itself. The rest is a working draft.*

## Storage, apps and interfaces

### 8. A write counts when the card confirms it
Everything MUNIX stores must stay readable, or be recognisably broken, if the power goes at any moment. Records carry a type, a
version, a number and a checksum. A checksum finds accidents, not intent. Writes wait when the battery is low, when Power is
held down or when the music needs the card ([storage.md](storage.md)).

*Working draft. Some limits are open.*

### 9. Keeping programs apart without memory protection
The chip can't fence programs in, so the kernel doesn't start everything. Apps that are part of the image are trusted with it. From a
card or the internal storage only two kinds may start: modules for the VM, and native code that the kernel has checked
first. Native code without that check is refused, and there is no way to start it anyway.

*Built. The check for native code is switched off in the player (option `checked_apps`) until it has passed everything on its list;
until then only apps for the VM start from storage.*

### 10. Every part has an interface
Every block of the chip and every chip on the board gets a place in the kernel's interfaces: a driver, or a written reason why
it has none. All of them have the same shape: ask for it, use it, give it back, be told when something changes.

*Decided that each has one; the shape is a working draft.*

## When things go wrong

### 11. Silence first, then evidence
On every fault the sound goes quiet first. Then the evidence is saved where a restart doesn't erase it, and the system
restarts. The watchdog is only fed after the system has checked itself, so a program that takes all the time can't hide a hang.

*Working draft.*

### 12. Energy
The chip's voltage is fixed by the board, so a slower clock saves little: by calculation at most a few percent of the battery.
More is to be gained by switching parts off: the output stage in a long pause, the card's clock between reads, the panel when
the screen is dark.

*Working draft, calculated. No current has been measured on the player yet.*

### 13. Security
The weakest path decides, and the chip has nothing to anchor trust in at start-up. So an image can be checked when it is
installed, but the chip can't prove later that it is still the same. Whatever could do lasting harm is to be
limited in one place that every path goes through.

*The facts are fixed; the rules are a working draft, and several decisions are open.*

### 14. Proof before run time
Without a cache the running time of code can be worked out in advance. The build is meant to prove as much as it can about the
finished image: that every stack is large enough, that handlers never wait, that shared words have one writer, and that the
sound's deadlines hold. What can't be proven is checked while running, with the reason written down.

*Working draft.*

## What comes next
The draft is being reviewed for mistakes, gaps and contradictions. The second version follows from that, and its parts are to be
published step by step. Decisions appear in the [decision record](decisions.md) once they are made.
