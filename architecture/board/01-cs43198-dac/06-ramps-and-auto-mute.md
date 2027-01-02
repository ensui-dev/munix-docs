# A3.01.06 CS43198: soft ramp, zero-cross, auto-mute and volume-step clicks

> A3.01.06 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what do the DAC's own ramp, zero-cross and auto-mute do, why does a volume detent click, and what does that mean for pause,
seek and volume?
**Answer:** the soft ramp moves volume in 1/8 dB steps at about 1 dB/ms (measured: 1.0 dB/ms at 48 kHz and at 176.4 kHz, 0.91 at 44.1 kHz), dB-linear: −20 dB after 20 ms, ~127 ms to the bottom, so a mute by ramp is slow. A 2 dB step ramps in only 2 ms: a short
amplitude jump that spills energy across the band (the click; the Bluetooth stream hears it too). SZC = 11 (ramp on zero crossings) cuts
the spill by 5-23 dB in simulation (8-23 dB up to 1.1 kHz, 5 dB at 3 kHz); a 10 ms raised-cosine gain ramp on core B cuts it most. Auto-mute silences the output after 8,192
static samples and releases on the first non-static one; whether the release ramps is unknown. A mute written in mode 11 may never land.
**Status:** DAC behaviour SETTLED (data sheet, measured ramp speed); the click model WORKING (simulation; T.03.100-W / T.03.101-W); the
fade design lives in C7.06.03 Fades in the ring: pause in 5 ms, not up to 90.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030106-1 | Soft ramp: 1/8 dB steps "at an approximate rate of 1 dB/ms" (8 steps/ms); volume codes are 0.5 dB | [V DS1156F2 § 4.2.1 p. 27, § 7.5.5 p. 112] | `DS:CS43198` |
| F.A30106-1 | Measured ramp from a settled level to mute (PDN_DONE after the mute write): 87 dB in 86.9 ms at 48 kHz (1.00 dB/ms; the same at 88.2, 96 and 192 kHz), 87 dB in 95.4 ms at 44.1 kHz (0.91 dB/ms), 87 dB in 86.9 ms at 176.4 kHz (1.00 dB/ms; second run: a first run measured 272.5 ms with the I2S clock at twice the rate, the 176.4 kHz divider error of munix@8e4d7b4, fixed in munix@f475d31, corrected 86.9 ms); from −20 dB 107 dB in 107.4 ms, from −14 dB 113 dB in 113.4 ms (48 kHz) | [M REC:T22 2027-01-01 page 8; second run 2027-01-01 (176.4 kHz); D for the dB/ms figures, taking the bottom as −127 dB] | `REC:T22` |
| F.030106-2 | PCM_SZC 00 immediate, 01 zero cross, 10 soft ramp (reset), 11 soft ramp + zero crossings; no rate or timeout given for 01/11 | [V DS1156F2 § 7.5.5 p. 112; U timeout] | `DS:CS43198` |
| F.030106-3 | On the relative CS4398 a step waits at most 512-1024 sample periods for a zero crossing, each channel on its own | [S rel (a search extract of the CS4398 sheet, register 07h; no copy on file)] | `NOTES:research` |
| F.030106-4 | The setting used is SZC 10 (0x090003 = 0xEC); another open driver for the family leaves mode 10 and writes the target in one go; another player's open CS43198 driver writes 0x90 = mode 01; nobody found uses mode 11; no published click measurement exists for any mode | [V munix@8e4d7b4:drivers/cs43198/cs43198.c (0xEC); S for the other drivers; U measurement] | `CODE:munix@8e4d7b4` · `NOTES:research` |
| F.030106-5 | Auto-mute (PCM_AMUTE): after 8,192 consecutive samples of static +1, 0 or −1 per channel (186 ms at 44.1 kHz); one non-static sample releases it | [V DS1156F2 § 7.5.5 p. 112] | `DS:CS43198` |
| F.030106-6 | The data sheet's mute example waits 150 ms for the ramp to finish | [V DS1156F2 § 5.7.1 step 3 p. 58] | `DS:CS43198` |
| F.030106-7 | PCM_RAMP_DOWN = 1 makes the DAC ramp down and up (by PCM_SZC) around an interpolation-filter change; stock and MUNIX set it (0xEC) | [V DS1156F2 § 7.5.5 p. 112; V stock V1.7.8; V munix@8e4d7b4:drivers/cs43198/cs43198.c] | `DS:CS43198` · `STOCK:V1.7.8` · `CODE:munix@8e4d7b4` |
| F.030106-8 | HPF on in every stock filter setting (0x090000 bit 1): a DC step becomes a decaying exponential (corner a few Hz, value not given) | [V stock V1.7.8; V DS1156F2 § 7.5.2 p. 111, Table 3-9 p. 18; U corner] | `DS:CS43198` · `STOCK:V1.7.8` |
| F.030106-9 | MUNIX's volume table: one level = 1 dB up to level 41, 0.5 dB from 41 to 81, 1 dB above 81; a detent is one level, two when turned fast. Stock: one user step = 0.6 dB (code 122 − v). The Bluetooth test image used 2 dB per detent | [V munix@8e4d7b4:sdk/include/munix/svc_player.h (`pl_vol_hdb`), services/player/include/munix/player_vol.h; V stock V1.7.8; M REC:T36 2026-12-31] | `CODE:munix@8e4d7b4` · `STOCK:V1.7.8` · `REC:T36` |
| F.030106-10 | Simulated spill (+2 dB step, worst of 8 phases, loudest 5 ms outside the tone's band, dB vs tone): 220 Hz: mode 10 −31, mode 11 −54, 0.5 dB codes every 5 ms −36, 10 ms raised-cosine gain on core B −54 (method limit); 440 Hz: −36 / −54 / −37 / −58; 1.1 kHz: −46 / −54 / −44 / −76; 3 kHz: −51 / −56 / −55 / −90. A plain zero-cross 2 dB step (mode 01) gives −30 at 1.1 kHz | [D simulation; the model assumes one 1/8 dB step per half period in mode 11] | `NOTES:research` |
| F.030106-11 | Class H is an unlikely click cause: its rail switch is at about −11 dBFS, and in REC:T36 the DAC volume was −10 to −80 dB on a −6 dBFS tone | [V DS1156F2 § 4.3 p. 28-31; M REC:T36 2026-12-31 first build] | `DS:CS43198` · `REC:T36` |
| F.030106-12 | The Bluetooth speaker hears the same volume-step clicks as the headphones (the module takes the analog output behind the amplifier line) | [M REC:T36 2026-12-31 first build ("clicks very slightly, in the headphones too")] | `REC:T36` |
| F.030106-13 | Stock pause/stop: fade-out of fs/32 samples (~31 ms) on core A (the SDK's fade routine), wait, GPIO2_1 = 1 (stop only); resume: first 3 PCM blocks zeroed, fade-in fs/32; every track end: fade-out fs/4 (250 ms), gapless albums included | [V stock V1.7.8] | `STOCK:V1.7.8` · `NOTES:spec-audio` |
| F.030106-14 | Today pause and jump set the DAC's mute and wait max(30, 90 − attenuation in dB) ms for its ramp, then flush core B; the fades are the DAC's ramp | [V munix@8e4d7b4:services/player/player.c (`dac_fade`)] | `CODE:munix@8e4d7b4` |
| F.030106-15 | The PCM ring is 8,192 frames: a gain applied where core B writes the ring is heard up to 186 ms late at 44.1 kHz | [V munix@8e4d7b4:coreb/include/munix/coreb_proto.h (`COREB_PCM_FRAMES`); D 8192 / 44100 = 186 ms] | `CODE:munix@8e4d7b4` |
| F.030106-16 | Dither is non-static data and keeps the output stage from ever auto-muting in digital silence; recursive-filter limit cycles (±n LSB) do the same; constant floor offsets (e.g. −1) do not | [D from F.030106-5] | `DS:CS43198` |
| F.030106-17 | NOS filter: a pop at pause on the CS43198, reproduced by Cirrus and called a property of the filter | [S (a player maker's support article reporting Cirrus's answer)] | `NOTES:research` |

## 3. Derivation
**D1. How slow a ramp-to-mute is.** dB-linear at ~1 dB/ms: residual amplitude after k ms = 10^(−k/20): −20 dB at 20 ms, −40 dB at 40 ms,
−60 dB at 60 ms, ~127 ms to the bottom of the range [D]. The measured figures fit this exactly at 48 kHz (87 dB in 86.9 ms, 107 dB in
107.4 ms) and 9 % slower at 44.1 kHz (the ratio 1.10 is close to 48 / 44.1 = 1.09, so the ramp clock likely follows the sample rate in the
48/44.1 family), and 176.4 kHz follows the 48 kHz family at 1.00 dB/ms once its I2S clock is right [M F.A30106-1; D]. A mute by ramp from full level is
therefore bounded by ≈ 127 ms (127 dB at 1.00 dB/ms) and ≈ 140 ms at 44.1 kHz (127 / 0.91) [D]. Each 1/8 dB step is a 1.45 % gain change, a
negligible zipper [D]. So after 30 ms the music is only ~30 dB down plus the volume's own attenuation when a flush cuts it [D]: a tick on a
loud steady tone. Hence the wait `max(30, 90 − attenuation in dB)` ms, or a fade in the samples (D3).

**D2. Why a detent clicks.** A 2 dB step ramped at 1 dB/ms lasts 2 ms: short relative to the tone's period at low frequencies, so the gain
envelope has a sharp corner. A gain envelope multiplies the signal; the spectrum spreads by ~1/τ; sidelobe decay: hard step −6 dB/oct,
linear ramp −12, raised cosine −18 [D, modulation theorem]. Smaller register steps (0.5 dB every 5 ms) each still start and stop abruptly
and gain at most 5 dB (worse at 1.1 kHz); mode 01 (a 2 dB step at a zero crossing) is much worse at 1.1 kHz (−30) [D F.030106-10]. Neither
is worth building. Mode 11 spreads the 1/8 dB steps over zero crossings (assumed one per half period: at 440 Hz, 16 steps × 1.14 ms ≈
18 ms), which is why it helps most at low frequencies [D]. Today's detents are 0.5-1 dB (F.030106-9): the spill of a step scales with
its size (a 0.5 dB step is ≈ 12 dB below a 2 dB step, 20·log10((10^(0.5/20) − 1)/(10^(2/20) − 1)) = 20·log10(0.0593 / 0.2589) ≈ −12.8 dB), so the simulation's
figures are a 2 dB worst case [D]. Breaks if mode 11 does not pace steps by crossings (T.03.100-W) or if the real cause is DRE
([A3.01.09 CS43198: errata and known behaviour (DRE, NOS pop, reserved codes)](09-errata.md), T.03.109-W).

**D3. Why fades belong in the samples.** A 5 ms raised cosine on core B spreads by ~200 Hz and puts the step's broadband energy > 40 dB
down above ~1 kHz, reaches exact zero in 5 ms, costs ~fs · 5 ms multiplies (960 at 192 kHz: microseconds), and needs no I2C during music
[D]. The DAC mute then acts only on silence. A core-B *volume* ramp is different: it would lag by up to the ring depth (F.030106-15), so it
stays a second choice unless the ring's fill is lowered while the wheel turns (C-45) [D].

**D4. Mode 11 must never be used to mute.** If the CS43198 behaves like the CS4398 (F.030106-3), a mute in mode 11 on silence or deep bass
could wait for a zero crossing that comes late: at 30 Hz a half period is 16.7 ms and bass may not cross for longer; on digital silence
there is no crossing at all [D]. Mute and SZC share 0x090003, so one write can set mode 10 and the mute bits together [V F.030103-3 in
[A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md)].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030106-1 | A write that mutes must not leave SZC at 11 (set 10 in the same write), and level 0 → 1 must go by mute/unmute, never a jump from 0xFF. Whether volume steps use mode 11 once T.03.100-W confirms it is a choice (choice: C7.06.01 Ramps: no step without a ramp, no ramp inside music) | D2, D4 | 0 · ≈ 10 B code [E] · one extra write (≈ 165 µs) when the mode changes · 0 | audible detent clicks (both outputs); a mute that never lands | WORKING |
| R.030106-2 | The DAC's ramp-to-mute takes up to ~127 ms (≈ 140 ms at 44.1 kHz; F.A30106-1, D1), so a flush or cut before it ends is heard. Fading player-caused transitions in the ring instead is a choice (choice: C7.06.03 Fades in the ring: pause in 5 ms, not up to 90); with it the DAC mutes only once the signal is zero, then SZC 00 is allowed | D1, D3 | ≈ 100 B code on core B [E] · ≈ fs · 5 ms multiplies per transition · 0 | 30-150 ms latency and ticks at pause | WORKING |
| R.030106-3 | Without a fade in the ring, pause and jump must wait `max(30, 90 − attenuation dB)` ms after the soft mute before the flush | D1 | 0 · ≈ 20 B code · a 30-90 ms wait per pause or jump · 0 | a tick on loud steady tones | WORKING |
| R.030106-4 | Auto-mute engages only after 8,192 static samples, so it must be set deliberately (stock: on) and, if relied on, the DSP chain must output exact zeros after > 8,192 zero input frames (past the filters' settling time). Whether the player adds dither is a choice (choice: C7.06.05 The DAC's automatic behaviours, set deliberately) | F.030106-5, F.030106-16 | 0 · 0 · 0 · 0 | the output stage never mutes in silence (hiss) | SETTLED (forced by F.030106-5) |
| R.030106-5 | With the NOS filter selected, mute 150 ms before a pause | F.030106-17 | 0 · ≈ 10 B code · 150 ms per pause with NOS · 0 | a pop at pause | WORKING |
| R.030106-6 | Filter changes only with PCM_RAMP_DOWN = 1 (keep 0xEC's bit 7) | F.030106-7 | 0 · 0 · 0 · 0 | a click at the swap | SETTLED (forced by F.030106-7) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030106-1 | Wheel turned fast (many detents) | each write supersedes; the DAC ramps towards the latest target; ramp mode 11 may lag on bass | T.03.101-W |
| E.030106-2 | Track starts after digital silence with auto-mute engaged | if the release ramps at 1 dB/ms, the first ~20 ms are attenuated; fix by `PCM_AMUTE` = 0 and an own mute | T.03.111-W |
| E.030106-3 | Gapless boundary | never fade a natural boundary (stock's 250 ms end fade is wrong for gapless) | none (C7.07.04 Gapless edge cases: formats, tiny tracks, one ring format per run, DSP continuity) |
| E.030106-4 | Bluetooth connected, volume step | the click reaches the stream too; one fix serves both | T.03.100-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030106-1 | SZC 11 on volume steps | 5-23 dB less spill (simulation; 8-23 dB up to 1.1 kHz) | 0 · one bit field per write · 0 · 0 | medium | T.03.100-W | C7.06.01 Ramps: no step without a ramp, no ramp inside music |
| O.030106-2 | Fine volume as a 10-20 ms curved gain ramp on core B | −54…−90 dB spill (simulation) | a smaller ring fill while the wheel turns, else 186 ms lag · ≈ 100 B code · fs multiplies per s · 0; gives up the containment of the DAC-only volume (C-45) | low | ring policy | C7.09.01 The volume path: one writer, clamped and rate-limited in the driver, after the ring, read back |
| O.030106-3 | 5 ms core-B fade for pause | pause in 5 ms instead of up to 90 | 0 · ≈ 100 B code on core B · ≈ 960 multiplies per pause at 192 kHz · 0 | high | R.030106-2 | C7.06.03 Fades in the ring: pause in 5 ms, not up to 90 |

## 7. Corruption modes
| id | what is damaged | how | detection | recovery | prevention |
|---|---|---|---|---|---|
| C.030106-1 | silence state | a mute written in mode 11 on silence never lands | read-back shows the mute bits set while the output is still audible (not detectable in software) | rewrite with mode 10 | R.030106-1 |
| C.030106-2 | idle noise floor | dither or limit cycles keep auto-mute released | none (audible hiss only) | zero the filter state | R.030106-4 |

## 8. Protection and security
None specific beyond [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md): ramp mode is not a safety register (it changes how fast, not
how loud). A hostile stream can defeat auto-mute (non-static ±1 LSB noise): harmless, nothing persists.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Mode 11 softer than 10? | T.03.100-W | 440 Hz, level 20, single detents: mode 11 clearly softer | no difference → DRE off in the same image; still none → core-B ramp | R.030106-1 |
| Zero-cross wait bound (F.030106-2) | T.03.101-W | 30 Hz, mode 11: new level within 0.5 s | slower → mode 10 for large changes | R.030106-1 |
| Pause tick with 30 ms vs the new wait | T.03.104-W | level 81 loud tone: tick with 30 ms, none with the new wait | tick with both → look at the flush | R.030106-3 |
| Auto-mute release ramped? | T.03.111-W | 1 s zero then −20 dBFS 1 kHz: onset attenuated over ~20 ms with AMUTE = 1, not with 0 | identical onsets | E.030106-2 |
| Ramp speed per rate (answered from −40 dB by F.A30106-1: 48-family incl. 176.4 kHz 1.0 dB/ms, 44.1 kHz 0.91; the 176.4 kHz part answered (REC:T22 second run): the first run's 0.32 dB/ms was the I2S clock at twice the rate) | T.03.102-W (left: from −20 dB at rates other than 48 kHz) | ≈ 1 dB/ms (0.91 at 44.1 kHz) | a rate-dependent figure from −20 dB | D1 timings |
| HPF corner (F.030106-8) | T.03.111-W (same image: a DC step) | a few Hz | > 20 Hz | bass loss at the HPF |

## 10. Cross-links
- [A1.06.03 Steps, clicks and pops: the spectrum of a step, ramps, and the SPL of a step at the ear](../../physics/06-analog-and-audio-physics/03-steps-clicks-pops.md) — the physics of a gain step.
- [A3.01.03 CS43198: registers used, and the safety registers](03-registers-used-and-safety-registers.md) — the 0x090003 register and its bits.
- C7.06.01 Ramps: no step without a ramp, no ramp inside music — the chosen ramp modes.
- C7.06.03 Fades in the ring: pause in 5 ms, not up to 90 — fades done on core B.
- C7.06.05 The DAC's automatic behaviours, set deliberately — auto-mute and the other automatic settings.
- C7.07.04 Gapless edge cases: formats, tiny tracks, one ring format per run, DSP continuity — the gapless boundary.
- [A3.01.04 CS43198: power-up and power-down sequences](04-power-sequences.md) — the per-rate PDN_DONE times behind F.A30106-1.
- [A3.01.09 CS43198: errata and known behaviour (DRE, NOS pop, reserved codes)](09-errata.md) — DRE as a possible click cause.
- [A3.04.05 Bluetooth module: timeouts, and the analog audio input (level, noise, clip point)](../04-ac6956c-bluetooth/05-timeouts-and-audio-input.md) — the module that hears the same clicks.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `REC:T22` | device record T22 "T22: emulator calibration probes (built 2026-12-24: parts 1-3 and 5-8; part 4 in M13a's place, W gated)", run 2027-01-01; munix docs/t22.md @8e4d7b4 (public); second run of the DAC power-down part 2027-01-01 with the 176.4 kHz I2S clock corrected |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:T36` | device record T36 "T36: sound over Bluetooth", run 2026-12-31; munix docs/t36.md @8e4d7b4 (public) |
| `NOTES:spec-audio` | AP30 project notes: audio specification (measured and stock behaviour; private, summarised on the AP30 site) |
