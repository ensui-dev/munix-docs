# A1.09.08 Real-time scheduling theory

> A1.09.08 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What must hold for every deadline on this player to be met (the DMA's microseconds, core B's decode, core A's feed and interface), and which laws
prove it?
**Answer.** A ring moves a deadline from "a task must run by t" to "a buffer must not empty": deadlines are **derived from buffer physics**. The microsecond
deadlines are the DMA engine's, held by hardware priorities, and the wheel sampler's 100 µs period, held by a band no kernel section
masks; the UART's receive FIFO gives > 1 ms; every other software deadline is ≥ ~30 ms. A single producer (core B) is feasible iff its rate suffices,
**f_B ≥ fs · C_f(worst) / U_max**, **and** its longest non-preemptible step plus latency fits the ring's lead (**L_min ≥ fs · T_B + c**); utilisation alone is not
enough. Core A uses **fixed priorities** ordered by criticality, analysed by **response-time analysis** with blocking, jitter (charged for self-suspending higher
tasks) and self-suspension; under the **stack resource policy** (BASEPRI ceilings) a job blocks at most once, before it starts, and handlers share one stack. Every
interrupt needs a minimum inter-arrival time. These bounds applied to the code at munix@8e4d7b4: C3.05.05.
**Status:** laws [S]/[D]; parameters WORKING (C-1, C-5, C-14, C-66).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010908-1 | The deadlines on the player take the forms of § 3.1: DMAC1 channel → I2S FIFO D_FIFO = TDL / (2 fs) = 41.7 µs at 192 kHz (TDL 16), held by hardware arbitration; a block interrupt's freshness ≪ one ring lap; core B decode: PCM lead > 0 (L / fs); the stream service: (I − I_low) / r; the audio engine: a boundary or re-clock ready before the DMA reaches it; an interface frame 16.7 ms, soft. Values for today's rings: C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads. | [D] (§ 3.1) | § 3.1 |
| F.010908-2 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: the structure of today's dispatcher (one decode thread, three interrupts) | — | — |
| F.010908-3 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: core-B loads per format measured in the emulator | — | — |
| F.010908-4 | The FLAC format allows up to 65,535 samples per block per channel (typical encoders 4,096 or 4,608); the step length measured for today's decoder moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads (C-66) | [S] | RFC 9639 |
| F.010908-5 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: today's PCM and input ring sizes and their durations | — | — |
| F.010908-6 | SD read access time limit: 100 ms per block request (the SDHC/SDXC read timeout). (home: [A3.06.01 microSD cards: variety and limits](../../board/06-microsd-cards/01-variety-and-limits.md)) | [S SD301] | SD Physical Layer Simplified Specification 3.01 |
| F.010908-7 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: today's core-A scheduler (fixed priorities in both layers, synchronous IPC with priority inheritance) | — | — |
| F.010908-8 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: today's single kernel ceiling and the kernel-unaware band | — | — |
| F.010908-9 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: today's worst kernel critical section | — | — |
| F.010908-10 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: today's self-masking wheel-edge handler (the pattern is § 3.6's) | — | — |
| F.010908-11 | RKNanoD interrupt lines are level-high. (home: [A2.01.06 NVIC, priorities, masks and the system control registers](../../chip/01-cortex-m3-cores/06-nvic-and-priority.md)) | [V] | RKNanoD TRM V1.0 § 2.3 |
| F.010908-12 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: today's periodic timers skip missed periods (E.010908-1 keeps the behaviour) | — | — |
| F.010908-13 | Hardware costs of the levels: exception entry 12 cycles zero-wait, tail-chain 6; measured IRQ entry + exit on core A 21.0 cycles at 48 MHz, 26.0 at 200 MHz (two tail-chained 30.0 / 37.0); SVC 26 cycles on the device. Today's software round trips moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads. (home: [A2.01.05 Exception entry, return, tail-chaining and late arrival](../../chip/01-cortex-m3-cores/05-exception-entry-exit.md)) | [V] · [M REC:T10 R1 2026-12-21, core A 48 / 200 MHz, one unit] | DDI 0337G §§ 5.5-5.6; DDI 0337H § 3.9.1; REC:T10 |
| F.010908-14 | moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads: static stack depths of today's parts (never-waiting parts ≤ 436 B, file-system walkers 1.2-2.5 KiB) | — | — |
| F.010908-15 | ICTR.INTLINESNUM = 7 on both cores (the encoding allows up to 256 lines, a Cortex-M3 at most 240; the TRM's table wires 41); 5 implemented priority bits (32 levels: 0xFF written to an IPR byte reads back 0xF8) measured on core A only; core B's priority bits are not measured. (home: [A2.01.01 Identity and build options of the two cores](../../chip/01-cortex-m3-cores/01-identity-and-options.md), [A2.01.06 NVIC, priorities, masks and the system control registers](../../chip/01-cortex-m3-cores/06-nvic-and-priority.md)) | [M REC:T0 2026-11-25, REC:M3 2026-11-25, 48 MHz, one unit] · [V] encoding · [U] core B's bits (T.05.052-W) | REC:T0; REC:M3; DDI 0403E B3.4 (ICTR); DDI 0337H § 6.3 note a; RKNanoD TRM V1.0 t2-1 |
| F.010908-16 | Core B at 200 MHz needs the HIGHRAM response cycle: own-RAM load 2.25 cycles against 1.25, SYSRAM0 load 10.4; an APB access costs ≈ 2 pclk (+ ≤ 1 hclk) = 2·k hclk cycles for APB = hclk/k, i.e. t ≈ 2 / f_pclk (≈ 80 ns only at pclk ≈ 25 MHz: 48/÷2, 200/÷8; ≈ 56 ns ≈ 8 core-A cycles at 144 MHz with pclk 36 MHz, PV-36) [D]: memory-bound and APB work do not scale with the core clock. (home: [A2.02.04 Crossing cost: the asynchronous bridge between PD_LOGIC and PD_HIGH](../../chip/02-bus-matrix-and-bridges/04-crossing-cost.md), [A1.02.02 The SRAM response-cycle model](../02-memory-physics/02-response-cycle-model.md)) | [M REC:T10 R1/R2 2026-12-21/22, rows A, G0-G3, H8, one unit] · [D] PV-36 figure | REC:T10 |

## 3. Derivation

### 3.1 Deadlines come from buffer physics
**Statement.** A producer-consumer buffer of depth D_buf (in consumer time) with refill granularity G gives the refiller a deadline D = D_buf − G after it becomes due;
the buffer underruns iff the refiller's response time exceeds it [D].
**Instances.** I2S DMA ← PCM ring: per segment, the lead. PCM ring ← decode: the worst decode step < the lead. Input ring ← file reads: the read response < the drain time.
Storage ← card: the standard's 100 ms (F.010908-6). UART RX: FIFO depth / byte rate (> 1 ms at 115,200 bit/s). Wheel sampling: a 100 µs period in a band no kernel
section masks (B = 0).
**Proof obligation.** The decoder's input buffer must hold at least L_card,max + R_feed,max + one read's transfer time of audio at the highest accepted bitrate; with
L_card,max = 100 ms a buffer of 0.2 s leaves 100 ms for everything else. A card breaking the standard breaks the assumption: a run-time watch (time every read, count
reads > 100 ms) and a reason to keep the buffer above the minimum. With decode as a handler that starts a frame only when the frame's whole bound is in the ring
(C-1), the part of the ring below the frame bound is no reserve: **required ring ≥ stall reserve + largest frame bound + read-ahead**, per format (C-5).
**Why the design is schedulable at all.** The µs-scale deadlines are the DMA engine's, which no software scheduling can help or hurt except by misprogramming
DMAC1 or hanging a bus, and the wheel sampler's 100 µs period, kept in a band no kernel section masks (B = 0); the UART receive FIFO's is
> 1 ms and bounded by its own interrupt; every other software deadline is ≥ ~30 ms = ≥ 4.3 · 10⁶ core-A cycles at 144 MHz (1.1 · 10⁶ at 36 MHz).

### 3.2 Core B: the capacity law, the latency term and the join lemma
**Capacity law [D].** With C_f(fmt, f_B) the worst-case core-B cycles per output frame (decode + DSP + packing at the worst legal parameters), production capacity
R_B = f_B / C_f; U_B = fs · C_f / f_B + U_isr; required U_B < 1, and in practice U_B ≤ U_max:

  **f_B ≥ fs · C_f(worst) / U_max**                                                              (3.1)

U_max (the planning margin below 1) has one home, C3.06.11 Capacity of a core per format and clock, U_max, admission, and the table for restarting a core, which also holds the per-format admission table; the clock chosen from (3.1) is C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler's. Split
C_f into a core-bound part (scales with f_B) and a memory-bound part (bridge, APB, response cycle: does not scale, F.010908-16) before extrapolating between clocks;
cycle counts change above the 150 MHz response-cycle switch, so a figure measured at 100 MHz may not be scaled to 200 MHz by ratio.
**Latency.** Core B emits PCM only at the end of a step. Model its service to the PCM ring as a rate-latency curve β(t) = R_B · (t − T_B)⁺ with T_B = the longest step +
interrupt interference + wake-up (WFI exit ≈ 12 cycles) + doorbell latency; the consumer is the constant-rate DMA α(t) = fs · t. For a constant-rate demand served by a
rate-latency server with R_B ≥ fs, the server never falls behind if the lead satisfies

  **L_min ≥ fs · T_B + c**                                                                      (3.2)

(c = frames written per step that must fit before being published) [D; Le Boudec & Thiran, *Network Calculus*, 2001]. *Conditions:* R_B ≥ fs (3.1); the step is
non-preemptible by anything that produces for the same ring.
**Utilisation is necessary, not sufficient [D].** Per ring segment of length P: Σ_{steps in P} C_step + I_doorbell(P) + I_bus(P) ≤ P, **and max single step ≤ lead**: one
non-preemptible step must also fit the lead. With decode at exception priority and the other work in thread-level contexts, that other work drops out of the condition:
it uses only the slack.
**Join lemma [D].** A step delivers its samples before the next step starts. If every step takes less time than the samples it delivers, the ring is at least as full
before the next song's first step as before the last step of the current one; so at a gapless join each step must fit alone, plus the next song's open time, and no
extra margin is needed for the join itself.
**Clock from the worst case.** Choose f_B from (3.1) with the worst case; the average load may only raise the clock above that floor (for energy), never lower it.

### 3.3 Core A: why fixed priority, not EDF
[D; Liu & Layland 1973; Vestal 2007]: (1) EDF's advantage is utilisation (bound 1 vs RM's n(2^{1/n} − 1)), but core A's audio work is a small fraction of the CPU:
utilisation does not bind. (2) Under overload EDF degrades globally (the domino effect); FP degrades from the bottom (interface and apps first), which is the
criticality order a player needs. (3) FP maps onto the NVIC: handler and task priorities share one order and BASEPRI implements ceilings in hardware [V DDI 0403E
B1.5]; EDF needs a software deadline queue in every interrupt path. (4) O(1) dispatch with a 32-bit ready bitmap and `CLZ`.
**Priority assignment.** Deadline-monotonic is optimal for FP when D ≤ T (Leung & Whitehead 1982) but would put the interface (16.7 ms) above the stream service
(D ≈ 100 ms). An interface miss is a dropped frame, a stream miss an audible gap: order by **criticality first, then deadline within a band** (Vestal); the
interface's response then includes the stream service's (small) CPU time. Inside a band the builder may assign priorities deadline-monotonically or by Audsley's
optimal assignment; a hand-written priority is a declared exception with a reason.

### 3.4 Response-time analysis with blocking, jitter and self-suspension
For task i [D, applying Joseph & Pandya 1986; Audsley et al. 1993; Chen et al. 2019]:

  R_i = C_i + S_i + B_i + Σ_{j ∈ hp(i)} ⌈(R_i + J_j) / T_j⌉ · C_j                              (3.3)

iterated from R_i = C_i to a fixed point; schedulable iff R_i ≤ D_i. C = CPU time; S_i = i's own self-suspension (waiting for the card or I2C); B_i = blocking by
lower-priority work; J_j = release jitter of a higher-priority task. **A higher-priority task that self-suspends must be charged J_j = R_j − C_j**, otherwise the
analysis is unsafe (the classic error catalogued by Chen et al. 2019, "Many suspensions, many problems").
- **B_i under an immediate ceiling protocol** = the single longest critical section of a lower-priority context whose ceiling ≥ prio(i) (Baker 1991; Sha, Rajkumar,
  Lehoczky 1990). With a single kernel ceiling, B_i = the longest kernel critical section for every kernel-aware interrupt and every task, and B_i = 0 for the
  interrupts above the ceiling except PRIMASK windows.
- **Synchronous IPC with priority inheritance:** a client calling a server busy with a lower-priority client is blocked for the remainder of that request; B_i includes,
  per server called, the longest request of a lower-priority client; chains add up (computed over the static call relation).
*Conditions:* every T_j exists (§ 3.6); C_j are WCET bounds ([A1.09.10 Worst-case execution time on a cacheless in-order core](10-wcet.md)).

### 3.5 The stack resource policy (SRP), and when it fits the NVIC
**Claim (Baker 1991) [S; sketch D].** Give every resource a ceiling = the highest preemption level of its users; let the system ceiling be the highest ceiling of the
resources currently held; a job may start only if its level exceeds the system ceiling. Then (1) a started job never blocks on a resource, (2) a job is blocked at most
once, for at most one critical section of one lower job, and only **before** it starts, (3) all jobs can share **one stack**.
*Sketch.* (1) Every resource J may need has ceiling ≥ level(J) > the system ceiling when J started, so none of them was held then, and any job that could take one later
has a higher level than J and finishes before J resumes. (2) Only a job holding a resource with ceiling ≥ level(J) at J's release can delay J, and by (1) at most one such
section is in progress. (3) Preemption is strictly nested (a job, once started, completes before any lower job resumes), so frames pop in LIFO order. ∎
**When it holds here (derive, don't copy).** SRP and its NVIC implementations work when the whole task set and every resource are known at build time, the interrupt
controller dispatches, and a hardware register raises the system ceiling. For the kernel's own code the builder sees every byte; BASEPRI is the system ceiling; and
core A has 32 levels (F.010908-15). Core B's level count is not measured (F.010908-15): SRP holds there only if its levels cover the ceilings used (T.05.052-W). It
fails for loaded programs (unknown resources): they are threads with their own stacks. It fails **across cores** (BASEPRI is per core; no cross-core ceiling exists):
so cross-core sharing is forbidden at build time instead of solved (the single-writer rule, [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](07-concurrency-theory.md)).
**One rule decides three things:** code that never waits halfway can run as a handler on a level, privileged, on the core's one stack; code that may wait is a thread
with its own stack, below every level, possibly unprivileged (on ARMv7-M handler mode is always privileged). The hardware cost of a handler wake is the entry (12 cycles,
6 tail-chained, F.010908-13); the stack saved is every per-task stack of the never-waiting parts. Today's figures: C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads.

### 3.6 Every interrupt needs a minimum inter-arrival time
**Statement.** RTA needs T_j for every interrupt; without it a level-triggered line stuck high (F.010908-11) is a livelock.
**Sources of bounds [D].** Hardware rate (I2S DMA completion = the segment duration; UART RX = FIFO trigger level / byte rate); **self-masking** (the handler masks its
own line on entry and a timer re-arms it after a quiet period: a bounce storm cannot starve anything, the pattern every external line should follow); **budget
enforcement** for the rest: count invocations per window, above a declared rate mask the line and post a fault event; it turns a stuck level line into a bounded,
reported failure at the cost of one counter and compare (≈ 5-10 cycles). Timers: enforce a minimum programming distance; periodic timers that fell behind skip periods.
USB bus-reset storms or a hostile host (up to one IRQ per 125 µs microframe): a budget counter + bounded work per invocation.

### 3.7 The storage feed: the binding term is the device
**Statement.** A feed's response is R_str = C_str + S_str + B + I(R) with S_str = read latency + transfer time; the card's worst latency (100 ms by the standard) is
part of S_str, so **no scheduling policy shortens the bound below S_str**; only depth, or avoiding the stall (reads first in the queue, never behind writes), can [D].
The low watermark that leaves exactly the worst storage time is I_low = r · (S + T_dec + R/X), with r the stream's byte rate, R the refill size and X the throughput
[D]. A worked bound with today's parameters: C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads; the feed rule: C7.04.02 The storage feed's worst case against the input ring.

### 3.8 What the analysis finds today
moved in v2 to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads (applied results with their snapshot).

### 3.9 Mode changes
Clock changes, track transitions (module swap, rate change), card insertion, USB attach and screen on/off change C, T and the active set. The analysis runs per mode, plus
per transition: finish old jobs before releasing new ones, so the transient is bounded by the sum of their WCETs [S Real & Crespo 2004]. The track-transition state
machine (gapless) must fit its transient inside the lead (the join lemma, § 3.2). A clock change changes every cycle-based C and every crossing cost at once (§ 3.2).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010908-1 | A buffer underruns iff its refiller's response exceeds D_buf − G (§ 3.1): deadlines must be derived from buffer depth, rate and the external devices' standard worst cases, never chosen. The derivations: C3.05.02 Deadlines from buffers: ring depth, rate and the devices' standard worst cases. | § 3.1 | RAM 0 · code 0 (build-time analysis) · cycles 0 · battery 0 | unprovable or wrong deadlines | WORKING |
| R.010908-2 | Utilisation does not cover one long step: a non-preemptible step longer than the ring's lead underruns at any utilisation (§ 3.2), and a hostile file may choose the longest legal step (F.010908-4): every step must be bounded by the format's legal maxima and fit the lead, or be split or refused. The choice (refuse, admit by declared block size, or sub-block steps): C7.04.04 The FLAC step length, C7.11.01 The codec module contract: a decode step that never waits, programs for open and seek (C-66, C-1). | § 3.2 | RAM 0 · code ≈ 50 B (an admission check) or a resumable decoder ([U], decided under C-66) · cycles per step 0 · battery 0 | audible gaps on legal files | WORKING (C-66) |
| R.010908-3 | The capacity law (3.1): a stream is feasible only if f_B ≥ fs · C_f(worst) / U_max, with C_f split into core-bound and memory-bound parts (the latter does not scale with f_B); the worst case, never the average, sets the floor. U_max's one home and the admission table: C3.06.11 Capacity of a core per format and clock, U_max, admission, and the table for restarting a core; the clock: C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler. | § 3.2 | RAM 0 · code 0 (admission data) · cycles 0 · battery: the clock the floor demands (C4.01.03) | underruns on hard passages | WORKING |
| R.010908-4 | RTA that omits the jitter of self-suspending higher tasks is unsafe (§ 3.4): core A's priorities ordered by criticality then deadline, analysed by (3.3) with J_j = R_j − C_j, on every build, failing the build on a miss. The analysis: C3.05.01 Response-time analysis on core A: fixed priority, ceilings, suspension; the task set, C3.05.03 The builder runs the timing analysis on every build, C12.04.01 Schedulability: response-time analysis in the builder, deadlines from buffer physics. | § 3.3, § 3.4 | RAM 0 · code 0 on the device · cycles 0 · battery 0 | an unsafe analysis | WORKING |
| R.010908-5 | BASEPRI is per core and SRP needs known resources and enough levels (§ 3.5): kernel shared state under SRP ceilings (BASEPRI, never PRIMASK), critical sections bounded by a constant independent of the image, cross-core sharing forbidden rather than locked. The ceilings and the single table: C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values, C3.01.01 The priority table (one table for both cores) (C-14); the checks: C12.01.03 Shared state and ceilings: the kernel-unaware band's closure (B3), interrupt-shared objects (B4), stack resource policy (B5), C12.01.05 Cross-core single writer, the exclusives ban, and the bus-master write-set table (B8). | § 3.5 | RAM 0 · code ≈ 4 B per section (BASEPRI raise/restore) · cycles 2-4 per section · battery 0 | unbounded blocking for every interrupt | WORKING (C-14; core B's levels [U], T.05.052-W) |
| R.010908-6 | A level line stuck high is a livelock without a T_j (§ 3.6): every interrupt line needs a declared minimum spacing (hardware rate, self-masking, or a budget counter that masks and reports). The mechanism: C3.01.06 Storms and minimum inter-arrival: every line has a spacing bound, C10.05.05 Interrupt storms: the breaker. | § 3.6; F.010908-11 | RAM ≈ 4-8 B per line (counter) · code ≈ 20 B per line · cycles ≈ 5-10 per interrupt · battery 0 | livelock; RTA without an answer | WORKING |
| R.010908-7 | The card's latency is the binding term of the feed (§ 3.7) and a read queued behind a write inherits its busy time: audio reads must be issued at the watermark, first in the queue, never behind writes. The queue: C6.01.10 The request queue: audio reads first; the feed bound: C7.04.02 The storage feed's worst case against the input ring. | § 3.7 | RAM 0 · code ≈ 30 B (queue priority) · cycles 0 · battery 0 | a read inherits a write's busy time | WORKING |
| R.A10908-1 | The latency term T_B is the longest step (§ 3.2), which only the module can bound: every module declares its maximum frames per step and worst cycles per frame at the worst legal parameters; the builder checks; a step exceeding 2× its declared WCET is a fault. The contract: C7.04.03 Module WCET, declared costs and the per-call budget. | § 3.2 | RAM ≈ 8 B per module (metadata) · code ≈ 20 B (the 2× check) · cycles ≈ 10 per step · battery 0 | unbounded decode steps | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010908-1 | Timer interrupts programmed back to back (a deadline already passed) | a minimum programming distance; periodic timers skip missed periods | T.01.919-H |
| E.010908-2 | USB bus-reset storm / a hostile host at microframe rate | a budget counter; bounded USB handler work | — |
| E.010908-3 | A failing card answering every read at the timeout | the feed deadline is missed: a read-time histogram watch; degrade (pause with a message) instead of stuttering | T.05.045-W |
| E.010908-4 | Core B stalls (crash, hang) | detection within the lead via its progress counter; the restart path | — |
| E.010908-5 | A watchdog kick blocked by a long critical section | a spurious reset: the watchdog period must exceed R_kick with margin (a checked inequality; raise the period before a clock rise) | — |
| E.010908-6 | Priority inversion through a resource not covered by inheritance (a driver's private busy flag polled by a high task) | unbounded blocking: shared objects found by build checks; polling loops on shared flags flagged | — |
| E.010908-7 | A job that never yields during DSD64 | zero underruns (decode at exception priority preempts it at once) | T.01.916-E |
| E.010908-8 | withdrawn in v2: the one-stack price ("while decode waits for core A in open/seek, jobs wait too; accepted") assumed one core-B stack; with two thread-level contexts open/seek and jobs no longer share one stack (C-1). Successor: E.A10908-1 | — | — |
| E.A10908-1 | open/seek (a thread-level context) waits for core A (a read round trip) while a job is ready | the job context may run in the wait; decode, as a handler, preempts both; the job rule decides which thread context runs (C3.06.03 The dispatcher's two contexts: decode as a handler, open/seek and jobs as threads) | T.01.916-E |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010908-1 | Kernel parts that never wait become handler levels on one stack (§ 3.5) | one shared stack instead of one per part; a wake in ≈ 12-cycle entry / 6 tail-chain instead of a software switch | RAM: stack per part saved, a dispatcher of ≈ 200-400 B code added ([U] T.01.917-E) · code: split-phase rewrites · cycles −(software switch − entry) per wake · battery ≈ 0 | C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads (today's figures), C3.01.01 The priority table (one table for both cores) | WORKING |
| O.010908-2 | Core B reads the DMA position itself, taking core A off the deadline path | core A may sleep through playback with the screen off (fewer wakes per second) | RAM 0 · code ≈ 50 B · cycles one APB read per step (≈ 2 pclk) · battery: core A's idle wakes saved ([U], no test id yet) | C7.04.01 The decode job as a rate-latency server | WORKING |
| O.010908-3 | withdrawn in v2: moved to C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads (a bounded timer expiry for today's timer interrupt) | — | — | — | — |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010908-1 | the audio stream (a gap) | a non-preemptible step longer than the lead; a read behind a write | underrun counter; decode high-water marks | the zero-behind ring plays silence | R.010908-2, -7 |
| C.010908-2 | the proof's assumptions (WCET, card latency, interrupt rates) | hardware or input outside the model | run-time watches (high-water marks, read histogram, interrupt budgets) | degrade with a message | C12.07.01 Why run-time checks stay where proofs exist: the five reasons |

## 8. Protection and security

Interrupt sources controlled by outside parties (the USB host K4, the Bluetooth UART, card detect, buttons) must not be able to starve the system: budgets make each a
bounded, reported failure (R.010908-6). Hostile files can choose the worst legal decode step (FLAC's 65,535-sample blocks): loops are clamped and admission refuses what
cannot fit (R.010908-2) rather than underrunning (C11.03.01 Audio files). None of these effects persists past the stream or the reset.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Deadline isolation: does a job that never yields disturb decode? | T.01.916-E: core B plays DSD64 with a non-yielding job, 10 min, emulator then device | 0 underruns; the longest decode time within 5 % of the run without the job | one underrun → the thread-context invariant is falsified | R.010908-5 on core B |
| Dispatch cost of levels | T.01.917-E: a post wakes its handler; an app request that does not wait returns | ≤ 60 cycles; ≤ 400 cycles | above half of today's software costs → the cycle argument falls | O.010908-1 |
| Do real cards meet the 100 ms read limit the feed deadline assumes? | T.05.045-W: read-only histogram of single- and multi-block read times on a card during playback and a library scan | all < 100 ms, most < 5 ms | reads ≥ 100 ms → the input-buffer rule must include a larger card latency | § 3.1 obligation; C-5 |
| Can the timer interface make T → 0? | T.01.919-H: schedule two timers 1 tick apart and one in the past; count handler entries per tick | one entry handles all due timers; periodic timers skip periods | repeated entries in a loop → enforce T_min in the driver | R.010908-6 |
| Does core B implement 5 priority bits? | T.05.052-W: write 0xFF to a core-B IPR byte, read it back | 0xF8 (32 levels, as core A) | fewer bits → core B's level table coarsens | F.010908-15; R.010908-5 on core B |

## 10. Cross-links

- **Up:** [A1.09.10 Worst-case execution time on a cacheless in-order core](10-wcet.md) — WCET bounds, the C_i of (3.3); [A1.09.07 Concurrency theory: what two cores without a global monitor can and cannot build](07-concurrency-theory.md) — single-writer protocols across the cores, why no cross-core ceiling is needed; [A1.02.03 Single-port arbitration: what two masters on one RAM cost](../02-memory-physics/03-single-port-arbitration.md) — the
  bus interference term.
- **Down:** C3.05.05 Applied scheduling results: the laws of real-time scheduling on MUNIX's workloads — these laws applied to today's workloads (FLAC step vs lead, longest critical section, DSD128 load), each with its snapshot; C3.05.01 Response-time analysis on core A: fixed priority, ceilings, suspension; the task set —
  RTA on core A; C3.05.02 Deadlines from buffers: ring depth, rate and the devices' standard worst cases — deadlines from buffers; C3.05.03 The builder runs the timing analysis on every build — the analysis in the builder; C3.06.11 Capacity of a core per format and clock, U_max, admission, and the table for restarting a core — U_max's one home and capacity per format;
  C4.01.03 Core B's clock: the shares of the work placed on it, rounded up the T-144 ladder, chosen by the clock handler — core B's operating point from the capacity law; C7.04.01 The decode job as a rate-latency server — core B as a server; C7.04.02 The storage feed's worst case against the input ring — the storage feed bound; C7.04.03 Module WCET, declared costs and the per-call budget — module WCET and
  budgets; C7.04.04 The FLAC step length — the FLAC step length; C3.01.01 The priority table (one table for both cores) — the one priority table; C3.01.02 Ceilings: from the linked ELF and the call graph to BASEPRI values — SRP ceilings; C3.01.06 Storms and minimum inter-arrival: every line has a spacing bound — storms and inter-arrival times;
  C12.04.01 Schedulability: response-time analysis in the builder, deadlines from buffer physics — RTA in the builder.
- **Sideways:** R1.01.01 C-1 A job on the second core: one stack, or two contexts (decode as a handler) — conflict C-1 (core-B contexts); R1.01.05 C-5 Input ring depth when decode never waits — conflict C-5 (input ring depth); R1.01.14 C-14 One priority table for every interrupt and handler level — conflict C-14 (priority maps);
  R1.01.66 C-66 Worst-case FLAC: refuse at open, or decode in sub-block steps — conflict C-66 (FLAC: refuse or sub-block steps); R1.04.01 ADR: the kernel boundary is "may it wait?" (handler versus program) — the kernel boundary record; C3.06.03 The dispatcher's two contexts: decode as a handler, open/seek and jobs as threads — core B's two thread-level contexts.

## 11. Sources

- Arm DDI 0337G §§ 5.5-5.6; DDI 0337H § 3.9.1, § 6.3; DDI 0403E B1.4, B1.5, B3.4; RKNanoD TRM V1.0 § 2.3, t2-1; SD Physical Layer Simplified Specification 3.01 ([S]);
  RFC 9639; REC:T0, REC:T10, REC:M3; munix@8e4d7b4 kernel/src/time.c.
- Secondary: Liu & Layland 1973; Joseph & Pandya 1986; Audsley et al. 1993; Leung & Whitehead 1982; Baker 1991; Sha, Rajkumar & Lehoczky 1990; Vestal 2007; Chen et al.
  2019; Le Boudec & Thiran 2001; Real & Crespo 2004.
