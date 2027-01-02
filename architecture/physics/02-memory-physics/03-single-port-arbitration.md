# A1.02.03 Single-port arbitration: what two masters on one RAM cost

> A1.02.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** Each RAM has one port (one transfer per cycle). What does it cost when two masters (a core's ICode and DCode, the other
core over the bridge, DMAC1, DMAC2) want the same RAM?

**Answer.** Model each port as **one slot per hclk cycle**; a NONSEQ read takes 2 slots with the response cycle, everything else 1. The
model predicts the code-RAM penalty (+0.63 / +1.25 predicted, +0.63 / +1.22 measured). No device stream uses more than ~6 % of any
port: the limit is **latency, collisions and hold time**, never bandwidth. Wait bounds depend on the undocumented arbitration policy:
≤ (k − 1)·s slots under round robin, ≤ (k − 1)·B·s at burst boundaries, unbounded under fixed priority with a saturating master.
Measured DMA slow-downs (8-38 %) exceed the pure slot model (T.02.100-W).
**Status:** WORKING (validated for two buses of one core on one port; policy for different masters [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010203-1 | Five RAMs, one `AHB2SRAM` port each; single-port macros (one read or one write per cycle) (law in A1.02.01) | [V] | RKNanoD TRM V1.0 § 12.2 p. 261 |
| F.010203-2 | All RAM lies below 0x20000000 (ARMv7-M Code region): instruction fetches use ICode, data DCode; both meet at whichever RAM port they address; the System bus carries only peripheral traffic | [V] | RKNanoD TRM V1.0 fig 2-1 p. 17; DDI 0337G ch12 § 12.1 |
| F.010203-3 | ICode: instruction and vector fetches, word-wide, all NONSEQ; DCode: data and debug accesses, converts unaligned accesses into 2-3 aligned ones; System: 0x20000000-0xDFFFFFFF, data > fetch > debug priority | [V] | DDI 0337G ch12 |
| F.010203-4 | Arm "strongly recommends" that any external arbitration between ICode and DCode gives DCode priority | [V] | DDI 0337G § 12.3, § 12.4 |
| F.010203-5 | Arm's intended layout: code on ICode, literals on DCode, **stack and data in SRAM at 0x20000000 on the System bus**, so three transfers proceed at once; Rockchip put nothing at 0x20000000 | [V] | DDI 0337G § 1.5; RKNanoD TRM V1.0 fig 2-1 |
| F.010203-6 | In a multi-layer AHB interconnect each master has its own layer and each slave port its own arbiter: two masters to different slaves never wait for each other; two to the same port are served one after the other; the policy (fixed, round robin, burst-boundary only) is the integrator's | [V protocol] + [S interconnect practice] | AMBA 3 AHB-Lite (IHI 0033A); Arm PL301/NIC-301 class documentation |
| F.010203-7 | The RKNanoD's arbitration policy is not documented | [V absence] | RKNanoD TRM V1.0 ch1-3, ch12 |
| F.010203-8 | Masters: PD_LOGIC core A (I, D, S), DMAC1 (masters 1 and 2, selectable per channel side via SMS/DMS/LMS), debug AHB-AP; PD_HIGH core B (I, D, S), DMAC2 (masters 1 and 2); one asynchronous AHB-to-AHB bridge joins the domains; VOP and the SD/eMMC hosts are slaves fed by DMAC1 requests 14, 12, 13; further masters SFC, EBC (home: A2.00.09 reach table) | [V] + [M] | RKNanoD TRM V1.0 fig 1-1, fig 2-1, table 2-2, § 8.3, ch15; REC:M4D 2026-11-25, REC:M6b 2026-11-30 (one unit) |
| F.010203-9 | Code-RAM penalty: `LDR` from the RAM the code is fetched from costs 1.87 (48 MHz) / 3.48 (200 MHz + response) vs 1.24 / 2.27 from another RAM (+0.63 / +1.22); dependent chains +1.13 at 48 MHz (J6); stores to the code RAM +1.14 (H7) | [M REC:T10] | REC:T10 R1-R3 2026-12-21/22/26 rows B3, J6, H7; one unit, room temperature |
| F.010203-10 | Literal-pool loads (`LDR Rx,[PC,#imm]`) are DCode reads of the code RAM: they "might add a cycle because of contention with the fetch unit" | [V] | DDI 0337G § 18.3 |
| F.010203-11 | DMAC1: 6 channels, DMAC2: 2; DesignWare AHB DMAC; channel priority 0-7 per channel, reset value = channel number; source and destination sides arbitrate separately; `LOCK_CH`/`LOCK_B`, `MAX_ABRST` (0 = no limit); block size ≤ 4,095 items (home: A2.08.04 priority and hold) | [V] | RKNanoD TRM V1.0 § 8.1, § 8.3, table 8-5 |
| F.010203-12 | A DW DMAC channel moves data store-and-forward per burst (reads a burst into its FIFO, then writes it): floor 2 bus cycles per item [S]; best measured 2.25 cycles/word (PMU-SRAM ↔ SYSRAM0, different masters, MSIZE 4, 48 MHz); 3.1-4.3 in the same RAM; 10-12 across the bridge [M] | [S] + [M REC:M3b] | Linux `drivers/dma/dw/` (the DW databook is not read first-hand); REC:M3b R2 2026-12-26, 48 MHz, one unit |
| F.010203-13 | Equal channel priorities let a 4 KiB memory copy on channel 2 (225-352 µs) starve the I2S channel 5 into an underrun; reset priorities cured it | [M REC:M3b] | REC:M3b R1 2026-12-22 → R2 2026-12-26, one unit |
| F.010203-14 | DMA copies across the bridge slowed by 8-12 % (into HIGHRAM1) and 32-38 % (into HIGHRAM0) while core B ran a 35 MB/s load loop with its code in HIGHRAM0 | [M REC:M3b] | REC:M3b R2 2026-12-26, one unit |
| F.010203-15 | DMAC1 master 1 slower than master 2 on SYSRAM0: 92 vs 66 µs per 4 KiB (−28 % on master 2) | [M REC:M3b] | REC:M3b R2 2026-12-26, one unit |
| F.010203-16 | Device stream rates: display flush 7.64 M words/s (bursts of 16; bus timing 1/1/1); card read 19.8 MB/s = 4.95 M words/s; I2S 24-bit/192 kHz 0.384 M words/s; DSD256 input 2.8 MB/s ≈ 0.7 M words/s | [M] + [D] | REC:M4D 2026-11-25, REC:M6b 2026-11-30 (one unit); DSD rate from the format |
| F.010203-17 | I2S FIFO 32 words = 16 stereo frames; half-full request → 8 frames of slack: 41.7 µs at 192 kHz, 10.4 µs at 768 kHz, 181 µs at 44.1 kHz | [S] + [D] | our audio specification (FIFO depth); arithmetic |
| F.010203-18 | The Cortex-M3 takes an interrupt only between transfers: a transfer in its data phase must complete; a pending address phase may be cancelled; LDM/STM are interruptible-continuable; exception entry waits for the write buffer | [V] | DDI 0337G § 12.2, § 12.11, § 18.3 |
| F.010203-19 | Vector fetch uses ICode, stacking DCode: they overlap only if the vector table and the stack are in different RAMs | [V] | DDI 0337G § 12.1, § 1.5 |
| F.010203-20 | APB accesses cost ≈ 2 pclk (+ ≤ 1 hclk): core-A APB store 3.62 cycles at 48 MHz (APB = hclk/2) and 15.5 at 200 MHz (APB = hclk/8, ≈ 78 ns at pclk 25 MHz); core B APB load 12.4 cycles at 48 MHz, 12.1 at 100 MHz; IRQ entry+exit 21 / 26 cycles at 48 / 200 MHz (law home: A2.02.05 APB access cost) | [M REC:T10] | REC:T10 2026-12-21/22 rows A, H8, C2, G3, G4; one unit, room temperature |
| F.010203-21 | Typical compiled code: 20-40 % loads/stores | [S] | Hennessy & Patterson, *Computer Architecture* 6th ed. ch. 2 / app. A |
| F.A10203-1 | Other core's RAM, by clock pair: core A → HIGHRAM 7.76-9.37 cycles at 48 MHz, 11.76-14.51 at 200 MHz; core B → SYSRAM0 8.65-9.41 at 48 MHz, 5.76-7.26 at 100 MHz; at 48 MHz a crossing takes 174-196 ns (law home: A2.02.04 crossing cost) | [M REC:T10] | REC:T10 2026-12-21 rows F1-F4, G1, G2; one unit, room temperature |

## 3. Derivation

### 3.1 The slot model

**Definition [D].** A RAM port serves one transfer per slot; one slot = one hclk cycle of that RAM's domain. With the response cycle on,
a NONSEQ read takes 2 slots; SEQ reads and all writes take 1 (A1.02.02 § 3.2). Capacity of a port:

  C = f_hclk slots/s                                                                       (3.1)

At T-144 (core A and core B at 144 MHz, no response cycle): 144 M slots/s per port, five ports ≈ 720 M slots/s ≈ 2.9 GB/s of word
transfers [D]. At the way back (core A 200 MHz + response, core B 100 MHz): SYSRAM0, SYSRAM1, PMU-SRAM 200 M each, HIGHRAM0/1 100 M
each, ≈ 800 M slots/s.
**Assumptions and conditions.** Per-transfer arbitration at a port (policy unknown, F.010203-7) [U]; validated on one port with two of
core A's buses (§ 3.2), not yet for two different masters (T.02.100-W).
**Why Rockchip's layout makes this the governing law [D].** With all RAM on ICode/DCode (F.010203-2) Arm's three-way concurrency
(F.010203-5) collapses: a core's fetches and its data accesses both target RAM and meet at whichever port they address. Separation exists
**only by RAM port**, i.e. by placing code and data in different RAMs. The two cores share nothing but the bridge and the far side's
ports, so contention is per RAM port, not per bus.

### 3.2 The code-RAM penalty: one port, two buses (validation)

**Statement.** When data lives in the RAM the code is fetched from, every data access competes with instruction fetches for the single
port.
**Derivation.** In the B3 loop (8 × 16-bit `LDR` + loop branch) the core fetches ~4-5 words per pass, each taking one slot (two with the
response cycle). Predicted extra per load: 5 slots / 8 loads = **0.63 cycles at 48 MHz, 1.25 at 200 MHz**; measured **+0.63 and +1.22**
(F.010203-9). The model holds for independent loads [D, M]. Dependent chains pay more (J6 +1.13): a collision delays the chain directly
and the fetch unit refills its 3-word queue during the stall, adding collisions (mechanism [D], size not modelled [U]). Stores to the code
RAM pay (H7 +1.14) because a waited store fills the one-entry write buffer and the next store stalls. ∎ At T-144 the zero-wait figure
(+0.63) applies [D; PENDING T.01.104-W].
**Consequences.** Literal-pool loads always collide with the fetch port: measured scale +0.6-1.2 per literal (F.010203-10). Code placed in
the data RAM pays the same penalty the other way round: every access to its own stack, heap and the kernel's data in that RAM collides with
its fetches (the C-4 case). Vector fetch and stacking serialise if vector table and stack share a RAM (F.010203-19; +1-3 cycles expected,
T.02.064-W).

### 3.3 Demand per stream: the budget table

Worst realistic scenario W: 24-bit/192 kHz playback from a card, the screen flushing full frames as fast as the panel takes them, a card
burst read at 19.8 MB/s [D from F.010203-16]. Shares at T-144 (both cores 144 MHz) and at the way back (core A 200 MHz + response, core B
100 MHz):

| Stream | Port | Words/s | Slots/word | Share at T-144 | Share at 200/100 |
|---|---|---|---|---|---|
| display flush (DMA reads, bursts of 16) | frame buffer's RAM (SYSRAM0) | 7.64 M | 1 + 1/16 (SEQ) | **5.6 %**; 60 fps full frames 1.5 % | 4.1 %; 60 fps 1.1 % |
| card read, DMA writes | sector buffer's RAM | 4.95 M | 1 | **3.4 %** | 2.5 %; 10.3 % at 48 MHz |
| I2S DMA reads of the PCM ring | HIGHRAM1 | 0.384 M | 1 (+ the crossing on DMAC1's side) | 0.27 % | 0.4 % |
| core B PCM writes | HIGHRAM1 | 0.384 M | 1 | 0.27 % | 0.4 % |
| input-ring fill, DSD256 (highest stream) | HIGHRAM1 | 0.7 M | 1 | 0.5 % | 0.7 % |
| core A instruction fetch, sequential code | code RAM (SYSRAM1) | up to 1 per 1-2 cycles | 1 (2 with response) | 50-100 % | 50-100 % |
| core A data | data RAM | 0.2-0.4 per cycle (F.010203-21) | 1 (1-2 with response) | 20-40 % | 20-60 % |
| core B fetch / data | HIGHRAM0 / HIGHRAM1 | similar | 1 | 50-70 % / 20-40 % | 50-70 % / 20-40 % |

**Result [D]: no device stream uses more than ~6 % of any RAM port.** The cores themselves dominate every port, and core A's own
fetches can saturate its code port. The memory problem on this chip is (1) latency (crossings, APB), (2) which accesses collide on a port,
(3) how long one master can hold a shared resource (a port, a DMAC master, the bridge). Never bandwidth.

### 3.4 How long can a master wait for one access? Bounds per arbitration policy

Let k = number of masters that can request the port at once, B = the longest unbreakable burst, s = slots per transfer (1-2).

* **Round robin per transfer:**  w_max = (k − 1) · s slots                                  (3.2)
  SYSRAM0 (k ≤ 5: core A D-side, core A I-side if code there, DMAC1 m1, DMAC1 m2, the bridge): ≤ 4 slots at T-144, ≤ 8 at 200 MHz +
  response.
* **Arbitration at burst boundaries** (common in AHB multi-layer arbiters [S]): w_max = (k − 1) · B · s. A DMAC1 burst of 16 on SYSRAM0:
  ≤ 16-17 slots per other master, tens of cycles.
* **Fixed priority, DMA above the core:** a master that never stops requesting starves the lower one as long as it requests. A single DW
  DMAC channel cannot request every slot (store-and-forward, F.010203-12): a SYSRAM0 → SYSRAM0 copy at 3.1 cycles per word uses 2 of every
  3.1 slots, leaving the core **≥ 35 %** of the port; with MSIZE 16, 2 of 2.3 slots → **≥ 13 %** [D]. Two channels on two masters copying in
  the same RAM could take it all [D].

**Measured hint [M → D].** F.010203-14: the pure slot model predicts core B occupying ~18 % of HIGHRAM1 slots → ≈ 0.2 slots of delay per DMA
word, against the measured ≈ 1.2. Either the PD_HIGH arbiter favours core B (fixed priority or burst holding), or each collision costs a whole
extra synchroniser round on the bridge [D, U]. T.02.100-W settles it.
**Consequence: no hard deadline below about 1 µs may depend on a port another master uses.** All real deadlines are ≥ 10 µs (I2S FIFO half:
41.7 µs at 192 kHz), so this costs nothing today.

### 3.5 Time inflation of a code path under interference (the WCET form)

**Statement.** If master m makes at most r_m accesses per cycle to the RAM under analysis, each occupying it β_m cycles, and arbitration lets
every requester in before m gets in twice (fairness), the inflated time T of a path of interference-free time T0 satisfies

  T = T0 + Σ_m (⌈r_m T⌉ + 1) β_m  ⇒  T ≤ (T0 + Σ_m 2β_m) / (1 − Σ_m r_m β_m),  valid while Σ r_m β_m < 1      (3.3)

[D]. **Condition:** the fairness assumption; under a starving fixed-priority arbiter no bound exists. Peak rates if all target the same RAM,
at 144 MHz: I2S 192 kHz × 2 ch × 32 bit = 384 k words/s (r = 0.0027); microSD at 25 MB/s = 6.25 M words/s (0.043); display 296 × 240 × 2 B at
60 fps = 2.13 M words/s (0.015); Σ ≈ **0.061** → with β = 1, **≤ 6.5 % slower** [D] (at 200 MHz: Σ ≈ 0.044, ≤ 4.6 %). With bursts or a
fixed-priority arbiter β grows (use the burst length); with a starving arbiter there is **no bound**, and no master may be able to saturate a
RAM that hard-deadline code runs from. Placement usually makes r_m = 0 for the code RAM (the PCM-ring DMA in HIGHRAM does not touch core
A's RAMs). Applied in C12.03.03 bus interference.

### 3.6 DMAC1 master hold bounds

Two masters serve six channels. A channel holds its master for one burst (LOCK_CH / LOCK_B kept 0); the channel arbiter picks the
highest-priority requester at each burst boundary; ties go to the lower channel number (consistent with F.010203-13) [S DW_ahb_dmac
behaviour; M]. Hold time of one burst = MSIZE × cost per item on that master [D]:

| Burst | Per item | Hold at 48/48 MHz | Hold at 200/100 MHz (APB/8) | Hold at T-144 (PV-36) |
|---|---|---|---|---|
| M2M within PD_LOGIC, MSIZE 4 | 2-3 cycles | 8-12 cycles = 0.2 µs | < 0.1 µs | < 0.1 µs |
| M2M crossing the bridge, MSIZE 16 | ≈ 10.5 cycles at 48/48; ≈ 78 ns at 200/100 (62.5 ns core crossing × 1.25) | 168 cycles = **3.5 µs** | 16 × 78 ns ≈ **1.25 µs** | ≈ 1.2 µs if the 48/48 cycle count holds at 144/144 [D, U] |
| I2S feed from HIGHRAM1: crossing + APB write, MSIZE 16 | crossing + ≈ 2 pclk | ≈ 14 × 16 = 224 cycles = 4.7 µs | (72.5 ns HIGHRAM1 crossing + 80 ns APB) × 16 ≈ **2.44 µs** | (73 + 56 ns) × 16 ≈ 2.1 µs [D, U] |
| VOP from SYSRAM0, MSIZE 16, paced by the FIFO request | ≈ 2-3 cycles | ≈ 1 µs | 0.2 µs | 0.3 µs |

**Bound for the I2S channel [D].** With channel 5 highest on its master, its wait is at most one burst of any other channel on that master:
≤ 3.5 µs at 48 MHz, against 8 frames of FIFO slack (F.010203-17): margin ≥ 3× even at 768 kHz. Putting the I2S channel's memory side on the
master no bulk channel uses removes even that wait. **DMAC1 master share in scenario W at 200/100 MHz:** I2S 384 k × (72.5 + 80) ns ≈ 5.9 %;
card 4.95 M × ≈ 20 ns ≈ 10 %; display during a flush 7.64 M × ≈ 15 ns ≈ 11 % → ≈ 27 % of one master [D]. At 48 MHz the I2S feed alone takes
11 % (14 cycles per word).

### 3.7 The bus term of interrupt latency

By F.010203-18 the bus adds at most

  L_bus = t_drain(write buffer) + t_access(in flight)                                         (3.4)

On core A: a buffered APB store draining + an APB load in flight ≈ 2 × 2 pclk: **≈ 16 cycles at 144 MHz with pclk 36 MHz (≈ 111 ns)**,
≈ 31 cycles at 200 MHz with APB = hclk/8 [M rows A, H8], ≈ 8 at 48 MHz with APB = hclk/2; a HIGHRAM load in flight adds the crossing
(F.A10203-1) + contention; a slave that never answers (gated, powered off) → **unbounded** → watchdog. On core B: an APB load ≈ 12 cycles at
48-100 MHz plus contention on PD_LOGIC [M G3]. The core's own entry cost (12 cycles nominal; 21 / 26 measured entry + exit) is A2.01.05's.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010203-1 | Concurrent accesses are separated only by RAM port: a core's hot code and its hot data in the same RAM collide on every data access | § 3.1, § 3.2; F.010203-2, -9 | RAM 0 · code 0 · cycles 0 when placed apart (+0.63 / +1.22 per data access when not) · battery 0 | up to ~1/3 slower load-heavy code | SETTLED (forced by F.010203-2 [V], F.010203-9 [M]) · the choice: C2.00.02 bank roles (core A code SYSRAM1, data SYSRAM0 / PMU-SRAM; core B code HIGHRAM0, data HIGHRAM1); C-4 placement: C2.00.03, fix C13.02.06 |
| R.010203-2 | No device stream is bandwidth-bound on a RAM port (≤ ~6 %); the limits are latency and hold time | § 3.3 | RAM 0 · code 0 · cycles 0 · battery 0 | effort spent on the wrong limit | WORKING (forced by F.010203-16 [M] with [D] shares) · home of the per-port table: A2.02.08 bandwidth per port |
| R.010203-3 | With the arbitration policy undocumented, no deadline below ~1 µs can rest on a shared port, and no timing can rest on instruction counts | § 3.4; F.010203-7 | RAM 0 · code 0 · cycles: timer reads instead of counted loops (≈ 2 pclk per read) · battery 0 | a deadline silently missed under contention | SETTLED (forced by F.010203-7) · home of the arbitration facts: A2.02.03 |
| R.010203-4 | A bus master that can saturate a RAM voids every interference bound for code running from it; DMA burst sizes are timing inputs | § 3.4, § 3.5 | RAM 0 · code 0 · cycles: MSIZE 4 instead of 16 near deadlines costs ≈ +0.8 cycles per copied word (3.1 vs 2.3) [D] · battery 0 | no interference bound exists | WORKING (policy [U], T.02.100-W) · the choice: C12.03.03 bus interference; C2.05.02 DMA interference |
| R.A10203-1 | A DMAC channel holds its master for one burst and equal priorities tie to the lower channel: the I2S channel needs a distinct priority and a memory-side master no bulk channel uses; hold time = MSIZE × cost per item | § 3.6; F.010203-13, -15 | RAM 0 · code 0 (per-channel fields) · cycles 0 · battery 0 | underruns (REC:M3b R1) | SETTLED (forced by F.010203-13 [M]) · the choice: C7.02.02 DMAC1 priority and hold (register facts A2.08.04) |
| R.A10203-2 | Vector fetch and stacking overlap only if the vector table and the stack being pushed are in different RAMs | § 3.2; F.010203-19 | RAM 0 · code 0 · cycles 0 when apart (+1-3 per exception entry when not, [U] T.02.064-W) · battery 0 | slower exception entry | WORKING · the choice: C2.01.05 vector table |
| R.A10203-3 | The interrupt-latency bound includes the bus term (3.4): an APB store draining plus an access in flight | § 3.7 | RAM 0 · code 0 · cycles: ≈ 16 cycles added to the bound at 144 MHz / pclk 36 MHz · battery 0 | latency bound wrong by up to ≈ 31 cycles (200 MHz, APB/8) | SETTLED (forced by F.010203-18 [V], F.010203-20 [M]) · the choice: C3.01.03 critical sections |
| R.A10203-4 | An access to the other core's RAM costs 6-15 cycles by clock pair: a shared ring belongs on the side of its frequent accessor, and inner loops never cross | § 3.6; F.A10203-1 | RAM 0 · code 0 · cycles: avoids 6-12× slower inner loops · battery 0 | 6-12× slower loops | SETTLED (forced by F.A10203-1 [M]) · the choice: C3.07.13 message passing and kill proof |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010203-1 | App code running from the data RAM (the UI app in the SYSRAM0 arena) | every stack/heap/kernel-data access collides with its fetches; hot/cold split and placement | — |
| E.010203-2 | Literal pools in hot loops | each literal is a code-RAM data load (+0.6-1.2 cycles) | — |
| E.010203-3 | Core A polling a HIGHRAM word while core B runs there | each poll costs 7.76-9.37 cycles at 48 MHz (11.76-14.51 at 200) and core-B port slots, delayed further by PD_HIGH arbitration; use the mailbox interrupt or a SYSRAM mirror | T.02.100-W |
| E.010203-4 | Two DMA channels on two masters copying in the same RAM | can take the whole port under fixed priority; never near hard-deadline code | T.02.100-W |
| E.010203-5 | DMA M2M at MSIZE 16 on SYSRAM0 near a deadline | holds the port 4× longer: core share falls from ≥ 35 % to ≥ 13 % under fixed priority; keep MSIZE 4 near deadlines | T.02.107-W |
| E.010203-6 | Equal DMAC1 channel priorities | a bulk copy starves I2S (REC:M3b R1); distinct priorities | — |
| E.010203-7 | A delay loop or "fast enough" polling loop timed by instruction count | contention changes it; use a TIMER | — |
| E.010203-8 | HIGHRAM1 costs core A one more core-B cycle than HIGHRAM0 at both clocks (unexplained) | treat as structural until tested | T.02.102-W |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010203-1 | Builder hot/cold split: hot code to the code RAM, hot data and hot read-only tables to the data RAM | cycles: removes +0.63 (T-144) / +1.22 (200 MHz + response) per data access and per literal in hot paths | RAM: per-bank room, [U] until the ledger · code 0 (build-system work) · cycles: the gain · battery 0 | C13.02.06 hot-cold split; C2.00.03 | WORKING [M] (C-4) |
| O.010203-2 | DMA M2M with MSIZE 16 instead of 4 | cycles: SYSRAM0 → SYSRAM0 3.1 → ≈ 2.3 per word (−26 %) | RAM 0 · code 0 · cycles: a burst holds the port / master 4× longer (core share ≥ 35 % → ≥ 13 % under fixed priority) · battery 0 | C2.05.02 DMA interference | WORKING [D] (T.02.107-W) |
| O.010203-3 | DMA master choice: memory side of SYSRAM0 traffic on master 2, peripheral side on master 1, I2S alone on its memory master | cycles: 66 vs 92 µs per 4 KiB (−28 %); no hold-up of the I2S feed | RAM 0 · code 0 (per-channel fields) · cycles 0 · battery 0 | C7.02.02 DMAC1 priority and hold | WORKING [M] REC:M3b R2 (why: T.02.111-W) |
| O.010203-4 | DMA buffers in PMU-SRAM (own port, SYSRAM speed) | cycles: removes all DMA collisions with core A's code and data ports | RAM: PMU-SRAM is 64 KiB, 98 % used in the v1 figure (v1 snapshot) · code 0 · cycles 0 · battery 0 | C2.01.04 PMU-SRAM allocation | WORKING [M] REC:T10 R3 + [D] |
| O.010203-5 | Keep core B off PD_LOGIC in inner loops; data in by DMA | cycles: 6-9 core-B cycles per avoided crossing | RAM: a HIGHRAM buffer per stream · code 0 · cycles: DMA set-up per block (~20-50 cycles of core A) · battery 0 | C3.07.13 message passing; C4.01.03 | WORKING [M] G rows |
| O.010203-6 | Vector table in a different RAM from the main stack | cycles: +1-3 per exception entry avoided | RAM 0 · code 0 · cycles 0 · battery 0 (munix@8e4d7b4: table in SYSRAM1, stack in SYSRAM0) | C2.01.05 vector table | WORKING [U] (T.02.064-W) |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010203-1 | a deadline (audio underrun, panel glitch, card timeout) | contention changes timing that software assumed fixed | underrun counters, timeouts | protocol-level retry; silence (zero-behind ring) | R.010203-3; TIMER-based timing |
| C.010203-2 | the I2S stream | a bulk DMA burst holding the I2S channel's master past the FIFO slack | underrun counter | zero-behind ring plays silence | § 3.6 priorities and master split (R.A10203-1) |

## 8. Protection and security

* **Contention is observable.** One master's access pattern changes another's load latency (1.24 → 1.87 cycles for two buses of one core,
  [M] REC:T10): a covert channel of kbit/s between the cores with a TIMER as clock [est]. Core B runs only code built into the image (C5),
  so this matters only if third-party modules are ever allowed.
* **The same physics makes table lookups constant-time** on this cacheless chip: one port per RAM and a uniform SRAM read time mean
  `T[secret]` costs the same for every index **if the table lies wholly in one RAM, word-aligned, not across a RAM boundary**; contention
  adds noise that depends on other masters, not on the index (C11.01.07 side channels).
* **Denial of service by a master (weakest path).** Native code that programs two DMA channels to copy in one RAM, or core B hammering a
  SYSRAM port, can starve a core under fixed priority (§ 3.4) (**app from storage: not reachable today · native app built into the image: MUNIX, not fixed**). Only the kernel programs DMA (C2.05.03); core B runs built-in code only.
  Detection: underrun and timing watches. Persistence: none; the effect ends with the traffic.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Arbitration policy at a RAM port between a core and DMA / the bridge (fairness, burst holding) | T.02.100-W — core A times 100,000 loads from SYSRAM0 (code in SYSRAM1) alone; while DMAC1 copies SYSRAM0 → SYSRAM0 (MSIZE 4, then 16); while core B loads SYSRAM0 in a loop | alone 1.24; with DMA 1.6-2.5 (round robin per transfer); with core B ≈ 1.3-1.5 | > 3 with DMA MSIZE 16 → burst holding / fixed priority: adopt the ≥ 13 % bound and keep M2M at MSIZE 4 near deadlines; slow-down growing without bound with DMA rate → R.010203-4 becomes a hard build check | § 3.4, § 3.5 |
| Why HIGHRAM1 costs core A one more core-B cycle than HIGHRAM0 | T.02.102-W — F1/F3 rows with core B held in reset (PD_HIGH on, clocks on) | the extra cycle stays (structural) | it disappears → core B's idle traffic on HIGHRAM1 caused it: the slot model needs core B's background load | E.010203-8 |
| Is master 1's extra cost structural? | T.02.111-W — repeat the 4 KiB copies with core A idle in WFI and with core A spinning in SYSRAM0 | difference stays → extra stage on master 1 | it follows core A's activity → master 1 shares a matrix layer with core A | O.010203-3 |
| Exception entry cost with vector table and stack in the same RAM | T.02.064-W — REC:T10 C2 and D rows with VTOR on a copy in SYSRAM0 (same RAM as MSP) vs SYSRAM1 | +1-3 cycles in the same RAM (1 at 48 MHz, 2 at 200) | no difference → R.A10203-2 becomes advice only | O.010203-6 |
| Core-B penalty for data loads from HIGHRAM0 (its code RAM) | T.08.037-W — core B loads from a word in HIGHRAM0 while running from HIGHRAM0 | ~1.9 cycles at 100 MHz (as core A's B3) | 1.24 → no penalty: read-only data placement on core B is moot | R.010203-1 for core B |
| DMA cost vs MSIZE | T.02.107-W (described in A1.02.02) | MSIZE 16 ≈ 2.3 cycles/word | ≥ 3 | O.010203-2 |

## 10. Cross-links

- **Up:**
  - [A1.02.01 SRAM cell and array](01-sram-cell-and-array.md) — single-port macros behind one converter per RAM.
  - [A1.02.02 The SRAM response-cycle model](02-response-cycle-model.md) — a NONSEQ read takes two slots with the response cycle.
  - [A1.04.01 AHB-Lite: transfers, wait states, NONSEQ/SEQ, and why a gated target hangs for ever](../04-buses-and-signals/01-ahb-lite.md) — multi-layer interconnect, per-slave arbiters, no timeout.
  - [A1.01.07 Metastability and synchronisers: asynchronous inputs, MTBF, why a 2-pclk GPIO debounce is useless](../01-cmos-and-logic/07-metastability-and-synchronisers.md) — why a crossing between clock domains costs synchroniser cycles.
- **Down:**
  - [A2.02.03 Arbitration and contention: slots, wait bounds, DMA hold time](../../chip/02-bus-matrix-and-bridges/03-arbitration-and-contention.md) — the matrix and bridge as block facts and the undocumented policy.
  - C2.00.02 Bank roles (BM-1) — chooses the code and data RAM of each core.
  - C2.00.03 Code and data separation on core A (C-4) — the C-4 placement and its fix direction.
  - [A2.02.08 Bandwidth per port: what each stream takes, and copies by core vs DMA](../../chip/02-bus-matrix-and-bridges/08-bandwidth-per-port.md) — the per-port demand table as a block fact.
  - C2.05.02 DMA interference on code, data and stack ports — burst sizes and masters chosen against deadlines.
  - C12.03.03 Bus interference: the bound per bank and per victim clock, and when there is none — applies (3.3) in WCET bounds.
  - C7.02.02 DMAC1 priority, hold times and master choice for the audio channel — the I2S channel's priority and master.
  - C3.01.03 Critical sections: every masked section bounded and listed — the interrupt-latency bound with the bus term.
  - R1.01.04 C-4 Code and data in the same RAM — the conflict record for app code in the data RAM.
- **Sideways:**
  - [A1.09.10 Worst-case execution time on a cacheless in-order core](../09-mathematics/10-wcet.md) — how contention enters a WCET bound.
  - [A1.09.08 Real-time scheduling theory](../09-mathematics/08-real-time-scheduling.md) — the interference term in response-time analysis.
  - C11.01.07 Side channels: every data-dependent timing source; constant-time rules; tables constant-time in one RAM — constant-time tables and the contention covert channel.

## 11. Sources

- RKNanoD TRM V1.0 fig 1-1, fig 2-1, table 2-2, ch8 (§ 8.1, § 8.3, table 8-5), § 12.2, ch15.
- Arm DDI 0337G §§ 1.5, 12.1-12.4, 12.11, 18.3; AMBA 3 AHB-Lite (IHI 0033A); Arm PL301/NIC-301 arbitration class.
- Hennessy & Patterson, *Computer Architecture* 6th ed.; Linux `drivers/dma/dw/`.
- Device records: REC:T10 (2026-12-21/22/26), REC:M3b R1 (2026-12-22), R2 (2026-12-26), REC:M4D (2026-11-25), REC:M6b (2026-11-30).
