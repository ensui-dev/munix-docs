# B5.00.03 The register-ownership table: one writer per set-up register, checked by the build, the emulator and the idle audit

> B5.00.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ
>
> **Not built yet:** this page is a plan, and plans can change.

> ⚠ **Can make the player unusable until reset:** a wrong boot marker in PMU_SYS_REG3, or a wrong value in the USB PHY fields (UOC_CON2). Holding Power for about 8 s restarts the player.

## 1. Summary
Question: which code may write which set-up register or field, how is that checked without an MPU, and how is a stray writer found?
Answer: every register field that chooses how a block is configured has **exactly one owner**: a door operation (DOOR-n), the start-up
**once** (fields with no run-time twin: force_jtag, TIMER1, the debug units, VTOR), or **nobody** (fields that must never be written:
remap, the global soft reset, the PMU power-mode registers). The one allowed second writer is **DOOR-15**, which restores reset values (for the GRF: the values read after a power-on) just
before the reset request, after which nothing else runs. Fields that move data or toggle a configured line are **operation** fields owned
by a kernel driver, listed so the table covers every writer. The table is data (§ 3.3, machine-readable) that the builder reads for three
checks: (1) a link-time scan that no object outside a block's owners contains that block's register addresses; (2) an emulator store
trace that faults any store to a set-up field from code outside its owner; (3) the kernel's idle audit, which reads the audited fields back
and compares them with what their owner last reported, each comparison including a non-zero expected value (an unpowered or unclocked block
reads 0). At munix@8e4d7b4 several writers sit outside their owner (§ 3.4): pin functions are set by a service and by the firmware's
main program; removed in a later version (by f475d31) (the board code now sets pin functions); other reaches past a driver remain (**MUNIX, not fixed**). Status: WORKING.

## 2. Facts
| F-id | Statement | Mark | Source key |
|---|---|---|---|
| F.020408-1 | No MPU and no peripheral privilege: every CRU register is reachable by any code on either core that can form its address (no block refused an unprivileged read on the device [M REC:T34]; **missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**); only the System Control Space refuses unprivileged access | [V absence; V ARMv7-M ARM B3.1.1; M REC:T0, REC:M3, REC:T34] | TRM-RKNANOD-V1.0 |
| F.020408-2 | Write-masked registers (CRU, GRF, some PMU: bits 31:16 enable bits 15:0) let several writers change different bits without locks, but each bit's meaning still needs one owner | [V TRM-RKNANOD-V1.0 ch3.7, ch4; D] | TRM-RKNANOD-V1.0 |
| F.020408-3 | Registers without a write mask are read-modify-write and there is no atomic RMW across the bus: one writer per unmasked register (in the CRU: APLL_CON2, FRACDIV_CON0/1, STCLK_CON0/1, GLB_SRST_FST_VALUE; also PMU_PWRDN_CON and GPIO DR/DDR) | [V TRM-RKNANOD-V1.0; M REC:M3 no global exclusive monitor] | TRM-RKNANOD-V1.0 |
| F.020408-4 | Core B owns nothing global (no CRU, GRF, PMU, GPIO, watchdog, DMAC1); core A powers, clocks and resets PD_HIGH; stock let core B write CRU gate bits | [V AP30-STOCK-FW; D] | AP30-STOCK-FW |
| F.020408-5 | Today's gate and reset helpers accept any id from any driver, including ids that stop the clock of the core itself (**MUNIX, not fixed**) | [V MUNIX@8e4d7b4 soc/rknanod/include/rknanod/cru.h] | MUNIX@8e4d7b4 |
| F.020408-7 | Builder checks at zero run-time cost: every gate and reset id claimed by exactly one owner or by "start-up / off"; no code outside the owner references the block's address range (link-time symbol and literal-pool scan) | [D] | — |
| F.020408-9 | A whole-chip audit reads CRU CLKGATE0-9 / SOFTRST0-3, GRF safety fields (INTER_CON0, GPIO2A iomux), GPIO2 DR/DDR bit 6, PMU_PWRDN_CON, PMU_SYS_REG3, WDT CR/TORR, NVIC enables, DMAC ChEnReg; 14-20 APB reads for the CRU part ≈ 1.1-1.6 µs | [D] | — |
| F.B50003-1 | A block that is unpowered (core-B memory and the mailbox with PD_HIGH off) reads 0 and drops stores without a fault; a store to an APB block with its pclk gated is lost silently; a powered core-B target with `hclk_cal_core` gated was seen to stall once and is untested since (C-71) | [M REC:T35 7/7 (PD_HIGH off only), REC:T22, REC:RESET-1; M REC:M3 run 2] | AP30-RECOVERY-RECORDS |
| F.B50003-3 | Today's writers of CRU, GRF and PMU set-up fields outside the table's owners: `services/player/player.c` and `products/ap30-player/main.c` set pin functions (GRF IOMUX); `boards/ap30/base/board.c` and `soc/rknanod/{i2c,i2s,uart,vop,mshc}/*.c` set pin functions each for its own block; `soc/rknanod/mshc/mshc.c` writes CLKSEL7; `soc/rknanod/kport/ktime.c` starts TIMER1 in the kernel; `soc/rknanod/adc/adc.c` writes CLKSEL6 and the SAR-ADC reset; `soc/rknanod/i2s/i2s.c` writes CLKSEL4 (CRU + 0x24) and the I2S0 reset (CRU_SOFTRST0_CON bit 3, reset id 0x03) (recording test); `i2s.c`, `uart.c`, `i2c.c` write route fields of GRF_IOMUX_CON (I2S1 b13, I2S0 b12, UART1 b9, I2C 2 bits per bus). No writer of CRU, GRF or PMU was found in the kernel core, the architecture port or the generic drivers. Found by register names, so a write through a computed pointer would not show (**MUNIX, not fixed**) | [V MUNIX@8e4d7b4, register-name search of soc, drivers, boards, services, kernel, products] | MUNIX@8e4d7b4 |
| F.B50003-4 | Nobody in MUNIX writes GRF_VREF_CON today; the SAR-ADC runs on the value the stock loader leaves (0x57) | [V MUNIX@8e4d7b4 (no writer); S loader notes for the value] | MUNIX@8e4d7b4 |
| F.B50003-5 | CRU_CLKSEL4_CON (CRU + 0x24 = 0x14 + 4 × 4, reset 0x00000007) is I2S0's: b15 i2s0_pll_sel (0 SoC PLL, 1 ACODEC PLL), b9:8 i2s0_clk_sel (PLL, fractional divider, 12 MHz), b6:0 i2s0_div_con (clk = src / (div + 1)), write-masked. I2S0's soft reset is CRU_SOFTRST0_CON (CRU + 0xC0) bit 3 `i2s0_srst_sel`, beside I2S1's bit 4 `i2s1_srst_sel`; as reset ids (register × 16 + bit) 0x03 and 0x04, the ids MUNIX uses | [V TRM-RKNANOD-V1.0 ch3 CRU register summary, CRU_CLKSEL4_CON, CRU_SOFTRST0_CON] | TRM-RKNANOD-V1.0 |
| F.B50003-2 | The clock performer must set every divider on the PLL output (core A, core B, the storage-host ratio, UART/SFC on the PLL select) in slow mode before a relock returns to normal mode, and owns the SRAM response bits | [D] | C4.01.07 (invariants I3, I8) |

## 3. Derivation
### 3.1 Why one owner, and why DOOR-15 is the only exception
**Claim 1: one owner per field, because meaning and unmasked RMW both require it.** Six CRU registers (APLL_CON2, FRACDIV_CON0/1, STCLK_CON0/1,
GLB_SRST_FST_VALUE), PMU_PWRDN_CON and GPIO DR/DDR have no mask (F.020408-3), so a second writer races; masked bits are race-free but two owners of one bit gate each other's clocks (F.020408-2).
And MODE_CON, APLL_CON and CLKSEL move every consumer at once, so any second writer breaks the change procedure [D].

**Claim 2: the clock performer is one owner with several entries.** DOOR-1 (regime), DOOR-2 (divider) and the clock step inside DOOR-4
(core B's divider and HIGHRAM response bits) all write CLKSEL0 and GRF_INTER_CON0; they are one module with one lock, so the table names the
owner "clk" and lists its entries. A relock must also set the storage host's CRU ratio (F.B50003-2). CLKSEL7's host fields are therefore a **declared pair**
(decided 2027-01-02): DOOR-5 owns them (it sets source and ratio at a card speed step) and `clk` writes them "also",
inside a relock, in slow mode. The pair keeps invariant I3 (no divider on the PLL is stale after a relock) under three conditions: (a) op 5 computes the ratio and writes it while it holds the clock lock, so the PLL output cannot change in between; (b) op 5 stores the card-clock limit it was asked for (Hz, per host) where op 1 can read it, and op 1 derives the new ratio from that limit and the new PLL output, never from the old ratio; (c) each write touches only its host's half through the write mask (b15 + b12:8 for the internal host, mask 0x9F00; b7 + b4:0 for the microSD host, mask 0x009F).
The storage host's own divider and clock enable inside the MSHC belong to DOOR-5 alone [D].

**Claim 3: DOOR-15 writes last, so it cannot conflict.** The reset-prepare operation restores reset values of many set-up fields (CRU to
slow mode, gates on, resets released, response and remap bits off, USB PHY controls at their power-on values, which for four registers
are not the TRM's) and then requests the reset; no other operation runs
after it. The table marks it as the terminal writer; the checks allow it everywhere [D].

**Claim 4: "start-up once" is a real owner.** Some fields have no run-time twin: force_jtag (cleared once, never set again), TIMER1 (started
once), the debug units (cleared once), VTOR (set once), the ACODEC's analog power-down, the unused blocks' holds. The start-up writes them
before the hand-over; after it, any write is a stray (the build check and the emulator trace make that exact) [D].

### 3.2 How each check works, and its limits
1. **Builder, link time (block grain).** For each block, the table lists the owner objects; the builder scans every object's relocations
   and literal pools for the block's address range and fails the build if a non-owner object contains one. Zero run-time cost. Limit:
   computed addresses (base + variable offset) inside an owner object are allowed; field grain is not checkable statically.
2. **Emulator, store trace (field grain).** The emulator faults any store to a set-up field whose PC lies outside the owner's code range
   (from the link map). Run over the boot, a playback session, a USB session, core restarts and clock switches (test T.B5.010-E). Limit:
   only paths the test exercises.
3. **Device, idle audit (after the fact).** The kernel reads the audited fields back and compares them with the owner's last reported
   values (the door returns them; the start-up's once-only values are in the record and the compiled tables). Each comparison includes a
   non-zero expected value from the same block, so an unclocked block (reads 0) fails instead of passing (F.B50003-1). Cost ≈ 40 APB reads
   ≈ 3 µs per pass at pclk 36 MHz. A mismatch is a stray writer: logged, then the owner rewrites from its derived state, or a planned reboot
   by policy. Limit: detection only, and only for fields that are readable and stable.

### 3.3 The table (machine-readable; the builder generates the board's ownership file from it)
Owner codes: `clk` = DOOR-1/2 and DOOR-4's clock step · `DOOR-n` · `START` = start-up, once · `KDRV:<name>` = a kernel driver operation ·
`CB` = the CPU handler's dispatcher · `NONE` = never written · `+15` = DOOR-15 also restores it before the reset · `panic` = the kernel's inline
panic path may write it (silence and stop only). Audit: `A` = in the idle audit, with the non-zero proof named.

```tsv
block	register	fields	owner	also	audit	non-zero proof / note
CRU	MODE_CON	b0 APLL normal/slow	clk	+15	A	b0=1 in normal mode; APLL_CON1 lock bit=1
CRU	MODE_CON	b5 ACODEC PLL select	DOOR-3	+15	A	with DOOR-3's last value
CRU	APLL_CON0/1	REFDIV FBDIV POSTDIV1/2 DSMPD	clk	+15	A	factors of the table row (non-zero)
CRU	APLL_CON2	(unmasked) fraction, PD	clk	+15	A	single writer (unmasked)
CRU	CLKSEL0	[2:0] core A divider	clk	+15	A	row value; cross-check sys_hz
CRU	CLKSEL0	[14:12] core B divider	clk (DOOR-4 clock step)	+15	A	row value
CRU	CLKSEL1	pclk divider	clk	+15	A	PV-36 value 3 (÷4) non-zero
CRU	CLKSEL2	timer clock selects	START	—	A	24 MHz select value
CRU	CLKSEL3	audio clock select/divider	DOOR-3	—	A	DOOR-3's last value
CRU	CLKSEL4 (+0x24)	b15 i2s0_pll_sel, b9:8 i2s0_clk_sel, b6:0 i2s0_div_con	DOOR-13	—	—	today i2s.c (recording test); CRU_I2S0_* macros of its own in a later version (by f475d31) (machine code unchanged)
CRU	CLKSEL6	[7:0] SAR-ADC divider	DOOR-17	—	A	23 (1 MHz); today adc.c
CRU	CLKSEL7	storage-host clock source/ratio (b15 + b12:8 internal host, b7 + b4:0 microSD host)	DOOR-5	clk (inside a relock)	A	a declared pair (Claim 2): op 5 computes and writes under the clock lock; op 1 derives the ratio from the limit op 5 stored (Hz per host), never from the old ratio; each write only its host's half (mask 0x9F00 / 0x009F); audit: the ratio for the current point and the stored limit; today mshc.c writes it
CRU	CLKSEL9	UART1 clock select	DOOR-14	—	—	—
CRU	CLKGATE0-9	gate id per block (clk_saradc CLKGATE0 b10 and pclk_saradc CLKGATE9 b3: DOOR-17)	per id: the block's DOOR-n; unused ids START; never-gate ids NONE	+15	A	a gate of a used block reads 0 (on) while its owner reports on; cross-proof: the block's own non-zero register
CRU	SOFTRST0-3	cal_core, DMAC2, HIFIACC, mailbox	DOOR-4	+15 panic(cal_core)	A	cal_core=1 while core B is held
CRU	SOFTRST0-3	sysdma (DMAC1)	START	+15	A	—
CRU	SOFTRST0-3	SFC, EBC, unused blocks	START	—	A	reset bit reads 1
CRU	SOFTRST0-3	MSHC0/1	DOOR-5	+15	—	—
CRU	SOFTRST0-3	USB core/PHY	DOOR-6	+15	—	—
CRU	SOFTRST0-3	lcdc (VOP)	DOOR-7	+15	—	—
CRU	SOFTRST0-3	I2C0/1	DOOR-9	+15	—	—
CRU	SOFTRST0-3	PWM0	DOOR-12	+15	—	—
CRU	SOFTRST0	b4 i2s1 (reset id 0x04)	DOOR-13	+15	—	—
CRU	SOFTRST0	b3 i2s0 (reset id 0x03)	DOOR-13	+15	—	today i2s.c
CRU	SOFTRST1	b6 saradc	DOOR-17	—	—	pulsed ≥ 2 µs at start and restart; today adc.c
CRU	SOFTRST0-3	UART1	DOOR-14	+15	—	—
CRU	SOFTRST0-3	ACODEC	NONE	—	—	never written: on the builder's never-written list (B5.01.03 R.B50103-7)
CRU	SOFTRST0-3	GPIO0/1, timers, watchdog	START	+15	—	DOOR-15 pulses the watchdog's (SOFTRST1 b15) just before a loader request: it keeps running over the reset request (A2.10.03 F.021003-14)
CRU	SOFTRST0	boot ROM	NONE	—	A	0 (ROM readable, B1.00.03)
CRU	GLB_SRST_FST/SND	global soft resets	NONE	—	—	DOOR-15 uses SYSRESETREQ
CRU	FRACDIV_CON0/1, STCLK_CON0/1	(unmasked)	NONE until a driver claims one	—	—	single writer if ever used
PMU	PWRDN_CON	PD_HIGH bit (unmasked)	DOOR-4	—	A	PWRDN_ST off bit=1 when held
PMU	PWRMODE_CON, SOFT_CON, PMU SOFTRST	all	NONE	—	A	reset values
PMU	SYS_REG3	low 16 bits (loader marker)	DOOR-15	START (clears 0x18EF at entry)	A	closed set {0, 0x18CF, 0x18AF} (B3.02.11)
GRF	INTER_CON0	b0 force_jtag	START	—	A	0 (unless DEV_IMAGE); cross-proof: CLKSEL1 non-zero
GRF	INTER_CON0	b8 remap	NONE	+15 (clears)	A	0
GRF	INTER_CON0	b5 b6 b12 b13 SYSRAM/PMU-SRAM response	clk	+15	A	set iff the row needs it (none on T-144)
GRF	INTER_CON0	b14 b15 HIGHRAM response	clk (DOOR-4 clock step)	+15	A	set iff core B's clock needs it
GRF	IOMUX, PULL	pin functions and pulls	DOOR-10 (START applies the pin table through it; DOOR-9 recovery calls it)	—	A	pin-table CRC; GPIO2A iomux of POWERHOLD
GRF	UOC_CON*, USBPHY_CON*	USB PHY control	DOOR-6	+15	—	+15 restores the power-on values (UOC_CON2 0x0008: ID pull-up on)
GRF	IOMUX_CON (+0xBC)	I2C route select (2 bits per bus)	DOOR-9	—	—	one masked register, four route fields, three owners (was listed as SOC_CON); today i2c.c
GRF	IOMUX_CON (+0xBC)	I2S1 route (b13)	DOOR-13	—	—	today i2s.c
GRF	IOMUX_CON (+0xBC)	I2S0 route (b12: to the ACODEC or to the pads)	DOOR-13	—	—	today i2s.c (set: to the ACODEC)
GRF	IOMUX_CON (+0xBC)	UART1 route (b9)	DOOR-14	—	—	today uart.c
GRF	VREF_CON	SAR-ADC reference trim, band-gap select, power-down	NONE	—	—	nobody writes it today (loader's 0x57 kept, F.B50003-4); becomes a DOOR-17 field when something needs it
SARADC	CTRL	b3 power	DOOR-17	KDRV:adc (no write mask: both sides read-modify-write CTRL under the ADC driver's lock; DOOR-17 never from an interrupt while the lock is held)	A	b3=1 while the converter is started
SARADC	CTRL b2:0 b4-6, DATA, STAS	channel, start, interrupt enable and flag; result	KDRV:adc	DOOR-17 (read-modify-write: power | int_en set at start, cleared at stop, the rest kept)	—	operation fields
GPIO2	DR/DDR b6	POWERHOLD	START (set)	KDRV:power (drop at power-off)	A	DR=1, DDR=1
GPIO1	DR/DDR b4	amp enable	START (safe level)	KDRV:audio (levels) panic +15	—	level is an operation
GPIO2	DR/DDR b1	mute	START (safe level)	KDRV:audio panic +15	—	—
GPIO2	DR/DDR b2	DAC supply	DOOR-13	START (safe level) +15	—	—
GPIO2	DR/DDR b7, b16, b17	Bluetooth power, UART pads as GPIO	DOOR-14	START (off) +15	—	—
GPIO2	DR b4	backlight (GPIO mode)	KDRV:light	START (low)	—	—
GPIO2	DR b15	panel reset	DOOR-8	START (edge, t0)	—	—
GPIO*	INTEN/INTMASK/EOI	pin interrupts	KDRV:input, KDRV:power	START (disabled)	—	—
MSHC	CTRL controller_reset, FIFOTH, TMOUT, PWREN, CLKDIV, CLKENA, CTYPE	host set-up	DOOR-5	KDRV:storage (FIFOTH burst size for DMA, set once per transfer mode)	A	FIFOTH non-zero
MSHC	CTRL fifo_reset, dma_reset; RINTSTS	recovery of one transfer	KDRV:storage	—	—	operation fields
MSHC	CMD CMDARG BLKSIZ BYTCNT data	commands	KDRV:storage	—	A	CMDARG parked 0xFFFFFFFF
USBOTG	GAHBCFG GUSBCFG DCFG	core set-up	DOOR-6	—	—	—
USBOTG	DCTL soft-disconnect bit	connect decision	KDRV:usb	DOOR-6 (disconnected at start and stop)	—	—
USBOTG	endpoint registers	transfers	KDRV:usb	—	—	—
VOP	config and timing	set-up	DOOR-7	—	A	timing non-zero for hclk
VOP	mode bits per window/command	frames	KDRV:display	—	—	—
VOP	command/data	stores	KDRV:display	—	—	—
I2C0/1	CLKDIV, CON enable	set-up	DOOR-9 (clk calls its re-time step on a pclk change)	—	—	—
I2C0/1	TXDATA/RXDATA/start/stop	transfers	KDRV:i2c	—	—	—
I2S1	TXCR CKR DMACR (format, dividers)	set-up	DOOR-13	—	—	—
I2S1	XFER, CLR	stream start/stop	KDRV:audio	panic +15	—	—
ACODEC	PLL configuration	PLL	DOOR-3	—	—	—
ACODEC	analog REF/ADC/DAC/HP power-down	analog off	START	—	A	power-down bits read back set
PWM0	CTRL enable prescale mode	block	DOOR-12	—	—	—
PWM0	PERIOD DUTY	duty	KDRV:light	clk (rescale on a pclk change), DOOR-12 (first values at block start)	—	—
UART1	LCR DLL DLH FCR	set-up	DOOR-14	—	—	—
UART1	THR/RBR	bytes	KDRV:bt	—	—	—
WDT	TORR CR	period, mode, enable	START (arm)	KDRV:watchdog (run-time period), clk (rescale on a pclk change)	A	TORR non-zero; counter decreasing
WDT	CRR	kick	KDRV:watchdog	—	—	—
TIMER1	all	time base	START	—	A	counter changes between reads
TIMER0	all	deadline	KDRV:time	—	—	—
DMAC1	CFG, masks	block init	START	—	A	CFG=1
DMAC1	channel registers, ChEnReg enable	transfers	KDRV:dma	DOOR-4 (disables every unclaimed channel on a core-B stop), panic +15 (disable)	A	—
DMAC2, HIFIACC	operational registers	accelerator work	CB	—	—	core B's own (PD_HIGH local)
MAILBOX	A2B/B2A INTEN, STATUS	set-up at core-B start	DOOR-4 (reset and clear)	KDRV:mailbox (enable, ack per doorbell), CB	—	—
SCB	VTOR	vector table	START	—	A	0x03004000
SCB	AIRCR	SYSRESETREQ	DOOR-15	panic	—	PRIGROUP kept
SCB	AIRCR PRIGROUP, SHPR, CCR, NVIC IPR/ISER	exception model	kernel	—	A	—
SCB	DEMCR, DWT, FPB	debug units	START (clear)	kernel (its watches)	A	FP_CTRL.ENABLE=0
```

**Claim 5: the pclk-derived rows (watchdog TORR, PWM period/duty, I2C divider) are shared and stay safe by serialisation.** TORR is armed by the start-up, set to its
run-time period by the kernel's watchdog service, and rescaled by the clock performer when pclk changes. All three run under the clock
lock (the watchdog service takes it to change the period), and the performer computes the new TORR from the register's current value and
the pclk ratio (it keeps no state), so the period the kernel chose survives every clock change. The PWM period and duty are rescaled the same way (the light service sets the
duty, the performer keeps its ratio across a pclk change), and the I2C divider by DOOR-9's re-time step, called by the performer between
transfers [D].

**Claim 6: an unmasked register with two writers is safe only as a declared pair with one lock.** The SAR-ADC's CTRL has no write mask
(F.020408-3 class) and holds both a set-up bit (power, DOOR-17) and operation fields (channel, start, flag, KDRV:adc). So each side does a
read-modify-write that changes only its own bits, and both do it under the same lock, the ADC driver's: the driver is the only run-time
caller of DOOR-17 and calls it while holding that lock. DOOR-17 is never called from an interrupt while the driver holds the lock: the
handler could neither wait for the lock (deadlock) nor write without it (it would tear the driver's read-modify-write). So the two writers
never interleave, and the pair is listed in the table like the other shared rows (B5.01.17 R.B50117-10; B5.01.18 Claims 3, 3a) [D].

### 3.4 Today's writers the table does not allow
The table is the target. At munix@8e4d7b4 (F.B50003-3): a service (the player) and the firmware's main program set pin functions
themselves, which puts pin set-up in a service and even in the firmware; removed in a later version (by f475d31) (the board code now sets pin
functions). The board file and the SoC drivers set pin functions each for its own block: that is DOOR-10's work in the target. The storage driver writes CLKSEL7
(the clock performer's in the target, because every divider on the PLL must return to the clock performer before a relock, invariant I3), the kernel's
time code starts TIMER1 (START's in the target), the ADC driver writes its divider and reset (DOOR-17's), the I2S driver writes I2S0's clock,
reset and route (DOOR-13's), and three drivers write route fields of GRF_IOMUX_CON (DOOR-9, -13, -14 by field) (**MUNIX, not fixed**). The search was by register
names; the link-time scan of § 3.2 check 1 will also catch writes through computed pointers [D].

## 4. Design rules
| R-id | Rule | Trace | Cost to follow (RAM · code · cycles · battery) | Cost of breaking | Design |
| --- | --- | --- | --- | --- | --- |
| R.020408-1 | Every set-up field of § 3.3 has one owner; CRU clock fields are owned by the clock performer behind the door, gates and resets by the block's door operation; drivers and handlers request states, never register values | Claims 1-2 | the table (≈ 1-2 KB of builder data, 0 on the device) | broken change procedure; drivers gating each other's clocks | WORKING |
| R.020408-2 | No job calls the door or writes a global register (CRU, GRF, PMU, GPIO); it asks the kernel: a job's accelerator gate and reset needs are requests to the kernel (DOOR-4) | F.020408-4 | 0 | a hostile decoder reaches every clock-death id (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed · reachable from a file (through a decoder fault on core B; decoders are not confined: MUNIX, not fixed)**) | SETTLED (forced: jobs read untrusted data) |
| R.020408-3 | The builder fails the build unless every gate id and reset id has exactly one owner, "START" or "NONE", and the RAM-bank gate set follows the bank map | F.020408-7 | builder only | an unowned or doubly owned id | WORKING |
| R.020408-4 | No object outside a block's owners contains the block's register addresses (link-time relocation and literal scan) | § 3.2 check 1 | builder only | a hidden writer | WORKING |
| R.020408-5 | The kernel's idle audit reads every field marked A and compares it with its owner's last report, each comparison with a non-zero proof; a mismatch is logged, then rewritten by the owner or a planned reboot by policy | § 3.2 check 3; F.B50003-1 | ≈ 40 APB reads ≈ 3 µs per pass | stray masked writes unnoticed until they bite; an unclocked block read as fine | WORKING |
| R.020408-6 | The CRU, PMU and GRF are never mapped for non-kernel code and never DMA targets | F.020408-1 | 0 | confinement escapes (**missing check: hardware (no software can fix it) · app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | WORKING |
| R.B50003-1 | DOOR-15 is the only writer allowed on fields it does not own, and only as its last act before the reset request | Claim 3 | 0 | conflicting restores | WORKING |
| R.B50003-2 | A field owned by START is never written after the hand-over | Claim 4 | 0 | e.g. force_jtag set again, TIMER1 restarted | WORKING |
| R.B50003-3 | The emulator store trace (check 2) runs on every build's test set and fails on a store from outside the owner's code range | § 3.2 check 2 | emulator time only | a stray writer in a rarely used path | WORKING |
| R.B50003-4 | The watchdog's TORR, the PWM period/duty and the I2C divider change only under the clock lock; the performer rescales each from its current value and the pclk ratio | Claim 5 | 0 | the kernel's period lost at the next clock switch | WORKING |
| R.B50003-5 | A field written by nobody today is owned by NONE until a need names an operation (GRF_VREF_CON); the first writer is added as a row, never by a silent write | F.B50003-4 | 0 | an unowned reference setting changed by a driver | WORKING |
| R.B50003-6 | Pin functions are set only through DOOR-10 from the board's code; no service and no firmware module writes GRF IOMUX | § 3.4 | 0 · code moves from two callers to the board · 0 · 0 | pin set-up in a service or in the firmware, invisible to the owner check | WORKING |
| R.B50003-7 | GRF_IOMUX_CON is one masked register with four route fields and three owners (DOOR-9 the I2C routes, DOOR-13 the I2S0 and I2S1 routes, DOOR-14 the UART1 route); each writes only its own bits with the write mask | F.020408-2; § 3.3 | 0 | one driver moving another block's route | WORKING |
| R.B50003-8 | SAR-ADC CTRL is a declared pair (DOOR-17 power bit, KDRV:adc the rest); CTRL has no write mask, so each side writes it only by read-modify-write under the ADC driver's lock, and DOOR-17 is never called from an interrupt while the driver holds that lock (B5.01.18 R.B50118-10) | Claim 6 | 0 · 0 · 0 · 0 | a conversion word that powers the converter down, a restart racing a conversion, or a deadlock from a handler | WORKING |

## 5. Edge cases
| E-id | Situation | Required behaviour | Test |
| --- | --- | --- | --- |
| E.020408-1 | Core B issues CRU writes in stock-compatible modules | modules run without CRU access; requests go to core A | — (stock only) |
| E.020408-2 | The audit runs between an owner's store and its report | the owner updates its report before the store; on a mismatch the audit re-reads once and compares the owner's generation counter | T.B5.011-E |
| E.020408-3 | A driver that owns a gate is unloaded (a loaded module) | its ids return to "START/off"; the door gates them in the module's close path | T.B5.010-E |
| E.020408-4 | The audit finds a mismatch in a RAM-bank gate | a stray writer; the bank is not read (a powered bank with its clock gated is the untested case of F.B50003-1, possibly a stall): log to PMU-SRAM, ungate through DOOR-11, then policy | T.B5.011-E |
| E.B50003-1 | A block's clock was gated by a stray write: its registers read 0 | the non-zero proof fails → reported as a stray write, not as "block reset" | T.B5.011-E |

## 6. Optimisations
| O-id | Optimisation | Gain | Price (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.020408-1 | The kernel reads clock state from the performer's last report instead of the bus | ≈ 60-70 ns per read | the report kept exact (R.B50002-4) | C4.01.01 | WORKING |

## 7. Corruption modes
| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.020408-1 | any gate or reset bit | a stray masked store (kernel bug, escaped app, DMA; **app from storage: not reachable today · native app built into the image: MUNIX, not fixed**) | idle audit | the owner rewrites or a reboot by policy | R.020408-1, -4, -6 |
| C.020408-2 | the owner's last report | a soft error or wild store into RAM | a mismatch the hardware does not explain | re-read the hardware, rebuild the report from the owner | reports with a checksum (optional) |

## 8. Protection and security
The owner model is software only (no MPU): it stops bugs and confined principals (apps after the checker, modules, DMA descriptors
through the window check) but not trusted image code; against that it gives detection (the audit) and the build's guarantee that no
shipped object names a foreign block. Cost ≈ 3 µs per audit pass, zero for the build checks.

## 9. Open questions
| Q | Test id | Expected | Refuting | Decides |
|---|---|---|---|---|
| Emulator store trace over boot, playback, USB, core restarts, clock switches | T.B5.010-E | no store from outside an owner | any | R.B50003-3; the table's completeness |
| Audit race and gated-bank handling (emulator) | T.B5.011-E | re-read once; stray reported; gated block caught by its non-zero proof | false alarm or a missed stray | R.020408-5 |
| Does the link-time scan find writers through computed pointers that the register-name search missed? | T.B5.010-E (emulator store trace) and the build's scan | none beyond F.B50003-3 | more writers | § 3.4's completeness |

## 10. Cross-links
- [A2.04.08 CRU guard facts: who can write the CRU, and what can catch a stray write](../../chip/04-cru/08-guard-facts.md) — the hardware facts behind the guard (masks, unmasked registers).
- [A2.04.01 CRU registers and write-mask semantics](../../chip/04-cru/01-registers.md) — the registers named in § 3.3.
- [A2.06.01 GRF: register map and write masks](../../chip/06-grf/01-registers.md) — GRF fields named in § 3.3.
- C12.01.01 Build-time invariants: the catalogue (B1-B17), what the builder checks today, and its gaps — where the builder checks of § 3.2 are registered.
- C10.05.03 Configuration scrubbing — the kernel's idle audit.
- [B5.00.02 Decision in C, mechanics in B: the pattern for every hardware resource managed at run time](02-decision-in-c-mechanics-in-b.md) — why the door owns set-up fields.
- [B5.01.15 Reset prepare: teardown before a planned reboot or a loader request (door operation 15)](../07-door-operations/15-reset-prepare.md) — the terminal writer.
- C1.00.06 Block ownership table — the same ownership at block grain from the kernel's side.
- [B5.01.18 SAR-ADC block start, restart and stop (door operation 17)](../07-door-operations/18-saradc-block.md) — the owner of the converter's gates, reset, divider and power bit.
- [B5.01.10 Pin function changes with an owner check (door operation 10)](../07-door-operations/10-pin-function.md) — the one writer of pin functions in the target, called from the board's code.

## 11. Sources
### Public sources
TRM-RKNANOD-V1.0 (ch3.7 CRU, ch4 GRF, ch5 PMU, controller chapters); AP30-RECOVERY-RECORDS (REC:T0, REC:M3, REC:T22, REC:T35, REC:RESET-1, REC:T40);
ARMV7M-ARM-DDI0403E B3.1.1; REC:T34 (device record T34 "T34: what can an app reach without privilege?", run 2026-12-31; munix docs/t34.md @21eced8, public); AP30-STOCK-FW; MUNIX@8e4d7b4.
