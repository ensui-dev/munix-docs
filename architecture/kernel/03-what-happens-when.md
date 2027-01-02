# What happens when

Fourteen everyday moments, followed through the player. This is how it's meant to work; the last line of each says what is built.

**About the times:** most are calculated, from measurements of single steps and from data sheets. Where nothing else is said, the whole chain hasn't been measured on a player yet.

## Sound

**A song plays.** The card's data goes into a buffer in memory. The second core decodes it a step at a time into a ring of finished sound, and hardware feeds the ring to the
converter without either core. At 192 kHz that hardware must be served every 41.7 µs; everything before it has time in hand. Whatever fails in software should end in silence, not in noise or an endless repeat.
Ordinary 16-bit/44.1 kHz music leaves plenty of room. With 24-bit/192 kHz FLAC and the screen on, the sound in hand covers only 8 to 40 ms, and a card may take up to 100 ms for one read.
*Built, except decoding without waits.*

**The decoder crashes.** The second core blanks each stretch of the ring once it has played, so a hang gives silence. The first core notices, silences the output, resets the other core and starts it
again. Planned: a hang is noticed within about 19 to 36 ms at 192 kHz. *Built. A crash is noticed at once, a hang after 1 to 2 s today.*

**You pull the headphones out.** The amplifier goes off within 10 ms. After half a second without a change the music is paused; plugging in again doesn't start it. This works for the 3.5 mm jack; the
4.4 mm jack gives no signal. *Not built: today a pulled plug neither silences nor pauses.*

**Bluetooth.** The module gets power, answers after about 1.3 s and connects after another 0.6 s. The player stays paused until you press Play. The headphone output is muted meanwhile, and the volume
starts at a limited level. If the link is lost or you disconnect, the music pauses. Press Play to go on by cable. *Built.*

## Keys and screen

**You press a key.** The key's voltage needs up to 13 ms to settle; 20 ms after the first contact the key counts. The first core works at full speed, the list is drawn, and the changed part of the screen is sent first. Until you see it: about
31 ms at best, 51 ms typically, 97 ms at worst. About 70 % of the worst case is the screen itself. *Built, slightly slower: about 31, 55 and 102 ms. Reading the key every millisecond and sending the change first are still to come.*

**You change a setting.** It counts at once and is saved 3 s after the last change; a lowered volume after half a second. It's written to a place that never holds the last good copy, so a power cut costs at most the newest change.
*Built; a second copy elsewhere on the chip is planned.*

**The screen goes off.** First the light, then the panel. The picture's memory, 142 KB, can now hold sound. The cores fall to the lowest step the music allows. Calculated playing time is about 12 hours, and about 13 would be the limit
for any firmware, because the analog output takes most of the power. This hasn't been measured. *Partly built.*

## Power

**You switch on.** The chip's own start program and Hidizs' boot loader take about 0.3 to 0.4 s. Then start-up and the kernel run, and the menu is lit about 0.65 to 0.8 s after the reset, paused at the last place. The panel's own
waiting times, 251 ms, are the longest part. Play to sound takes another 45 to 85 ms. *Partly built.*

**You switch off.** After 2 s of holding Power the decision is made: no new writes to the card, sound off, one last save, screen off, then the power. It's done about 2.3 to 2.7 s after the press. Separate hardware cuts the power after about 8 s in any
case, so everything has to be finished before. *Built; a fixed end for all writes after 4 s isn't.*

**The battery runs low.** The player warns below 3.62 V and saves the place. It switches off when the voltage stays below 3.56 V for 8 minutes, below 3.45 V for 20 s or below 3.35 V for 2 s. Below 3.40 V nothing is written any more. The warning should come about 17 to 20 minutes before the end;
this battery's own curve hasn't been measured. *Built.*

**The player hangs or crashes.** It's back at a paused menu about a second after a crash and at most 2.7 s after a hang. It doesn't go on playing by itself. If an image never starts, the way back is the boot loader's USB mode: see
[recovery](https://ap30.ensui.dev/guides/recovery). *Partly built; that way back has been proven on a player.*

## Card, computer and apps

**You insert a card.** The player waits half a second until the contact is steady, then identifies the card, which may take up to a second. It treats the file system as something that could be damaged or hostile. The library only reads again what has changed. *Mostly built.*

**You pull the card out while music plays.** A waiting read ends within about 4 ms and the sound fades out over 5 ms, while there's still at least 42 ms of sound in hand. The open files stay closed for good, and nothing starts by itself. *Built.*

**You open an app from the card.** The screens' program ends to make room. The kernel loads the app and starts it, or refuses. Native code is checked first, every instruction: for 32 KB that start takes about 70 to 170 ms, most of it the check.
An app for the virtual machine has no such check before; the machine checks every access while it runs. If the app crashes, its memory comes back and you see the list again after about
42 to 89 ms. The music doesn't depend on the app. *Built for the virtual machine; checked native code is switched off.*
