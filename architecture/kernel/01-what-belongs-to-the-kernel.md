# What belongs to the kernel

MUNIX is the part between the hardware and any firmware that runs on it. namix, the player's firmware, is one of its users. A clock or a
measuring tool would be another.

```
   firmware            what the device is for: screens, library, choices
      |  asks for what it needs          ^  is told what happened
   kernel (MUNIX)      decides who gets which hardware, and when
      |  uses it                         ^  one record of what is ready
   hardware  <------   start-up: brings the hardware into a known state
```

## Three parts, three jobs

* **Start-up** brings a block of the chip into a known state. That takes the same steps for every firmware. It hands the kernel one record of what it
  set up.
* **The kernel** decides. Several parts want the same two cores, the same clock and the same memory, and the chip has no referee for any of
  them. Without one place that knows all wishes, the last one to write a register wins.
* **The firmware** chooses. At which volume music starts or how long the screen stays on is a matter of taste, so it isn't the kernel's.

Many rules split in two: the kernel offers the means, the firmware sets the value. The kernel can limit the volume at a start; namix says to which level.

## Where does a part go?

The first question with a yes decides:

1. Does it run before the kernel, or set a block up? It belongs to start-up.
2. Does it touch a device, share out something that others use too, or check something that others rely on? Kernel.
3. Would two different firmwares use it unchanged? It belongs to the shared SDK.
4. Is it a decoder or a sound filter? It's a MUNIX module, and each firmware picks the ones it wants.
5. Otherwise it belongs to the firmware.

Drivers, storage, control of the second core and the check for apps always stay in the kernel. They aren't moved out to save space: sound
must not depend on loading something that can fail.

## Who pays for the memory

Every byte is meant to count for one of four: start-up, kernel, firmware, or the shared SDK. This is the code that is always loaded, in a full build of the
player (munix `f475d31`), sorted by folder:

| | Bytes |
|---|---|
| Kernel, drivers and services | 95,087 |
| namix: library and its own parts | 65,460 |
| Playback, which will be split between a MUNIX module and namix | 30,955 |
| Shared parts | 3,967 |
| Start-up code still in the image | 1,499 |
| Tables, padding and text not assigned to anybody | 7,408 |
| **Together** | **204,376** |

The screens' program is loaded elsewhere and isn't in the table. What the kernel may use follows from what it needs, not from what the player leaves over. Otherwise a new
screen in the player could push out a check in the kernel without anybody deciding that.

## Built today

The boundary is settled, but today's code doesn't follow it everywhere:

* Everything is linked into one image, and some drivers still set up their own clocks.
* The kernel chooses the clock from what parts state they need, but so far only two state anything: a screen that is on and a connected computer.
* The record from start-up isn't there yet.
* The builder doesn't count the bytes per owner yet; the table was made by hand.
