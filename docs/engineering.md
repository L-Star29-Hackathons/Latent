# Engineering and verification record

## Architecture

- React and TypeScript own the lesson flow in [App](../src/App.tsx). [Session helpers](../src/session.ts) isolate storage, both-start proofs, JSON export and new exercises. Every scored observation retains its input word and post-event decisions. Settings recompute evidence. Revising removes the last commitment and restores it for editing.
- [Waveform](../src/Waveform.tsx) renders stepped SVG traces using timestamps. The transport selects a state and never changes simulation results. [Circuit](../src/Circuit.tsx) renders the target and editable ghost. Its explanation reads the interpreter's before/after snapshots. Capture controls edit an executable copy.
- The engine has no React dependency. [Shared types](../src/engine/types.ts) connect simulation, inference, experiment selection, evaluation and presentation. [Evidence](../src/Evidence.tsx) exposes matches and variants. The production audit computes a T flip-flop independently of the test oracle.
- [Bench](../src/Bench.tsx) starts one disposable worker per run. It terminates the prior worker and checks worker identity before accepting results. The CLI calls the same evaluation engine. No service receives responses. Production builds cache static files within the installation scope.
- The production code uses direct CSS and SVG to keep the edit grid, signal geometry and keyboard targets aligned. No UI kit, external model, pretrained weights or dataset is required.

## AI-assisted engineering

The user supplied the Latent brief, lesson fixtures, design direction and evaluation requirements. Development used a lead Codex agent and three concurrent coding agents. Shared contracts and TypeScript types came first. No Vixentio, Adaption or Prelint product was used.

| Contributor | Work | Integration and review |
| --- | --- | --- |
| Digital logic agent | Interpreter, guided lessons, generated classes, exact verifier and independent enumeration tests | Identified class pairs indistinguishable from just one starting data value. The lab verifies both and takes the shortest witness. |
| Inference agent | Log-space Bayesian updates, absolute-fit check, noisy information gain, search, prediction cache and tests | Early ranking overvalued residual classes. Revised it to split leading rivals first and bounded repeated edits to keep intervals editable. |
| Evaluation agent | Independent reference implementation, seeded experiments, holdouts, CLI, sensitivity analysis, tests and evaluation record | Found a toggle-on-rise learner that passed several probes. Added an equal-budget comparison and reproduced the failure in a regression test. |
| Lead Codex agent | Contracts, project setup, UI, diagrams, student controls, comparison, repair, transfer, persistence, offline packaging, benchmark worker and browser tests | Reproduced the opening and benchmark results, added the live out-of-family challenge, tested keyboard and mobile flows, corrected cache matching and compressed the review layout. |

The record reflects local work and verification. The agents contributed substantial code and tests. There was no human learner study.

## Verification

- The product-graph tests compare an independent Boolean oracle with every one- through six-event input word from each starting D. Ordinary logic gives 16 × 2 × 126 traces and reset gives 64 × 2 × 1,092. The combined 143,808 traces also provide independent length-ordered witness checks for 4,272 pair/start cases. The proof itself exhausts reachable states and has no six-event cutoff.
- Separate tests check consistency, normalization, order stability, impossible evidence, exact gain against direct enumeration, deterministic benchmarks and withheld input words. The initial physical transition times are independently checked before and after the data move.
- Chrome tests run the production build with desktop and emulated touch layouts, light and dark system preferences and reduced motion. Coverage includes the drawing grid, table, undo, redo, missing decisions, all lessons, settings, alternative masks, manual injection, a shortest witness, repair, transfer, persistence, reset, malformed response handling, the excluded toggle rule, offline reload, cancellation and benchmark export. Page errors and error-level console messages fail the tests. Extra width checks cover 320, 375, 768, 820, 1024, 1280, 1440 and 1920 pixels. Real mobile hardware and non-Chromium browsers remain untested.
- In one Windows Node 24.24.0 run of `pnpm measure`, guided opening inference/search took 0.23/3.33 ms on the first pass. Across 100 warm runs the 95th percentile was 0.018/1.13 ms. Full reset took 0.078/8.27 ms on its first measured pass and 0.024/3.20 ms at warm p95. These wall times exclude rendering, class construction and startup. Cache state and host scheduling affect them.

## Sources and boundaries

- [Flip-Flops in Students’ Conceptions of State](https://zilles.web.engr.illinois.edu/papers/2012-ToE-State-misconceptions.pdf) and [ASEE digital logic interviews](https://peer.asee.org/student-misconceptions-in-an-introductory-digital-logic-design-course.pdf) motivate probing reasoning about state. Their observations do not validate every generated mask or our prior.
- [Texas Instruments SN74HC74](https://www.ti.com/product/SN74HC74) and [SN74HC373](https://www.ti.com/product/SN74HC373) inform the edge and latch distinctions. CLEAR is an active-high teaching abstraction. The physical HC74 uses active-low clear and preset. The teaching circuit omits preset and three-state outputs.
- [Adaptive design optimization](https://pubmed.ncbi.nlm.nih.gov/20028226/), [conceptual mutation testing](https://blog.brownplt.org/2023/10/31/conceptual-mutation-testing.html) and [automatic diagnosis in mathematics](https://www.microsoft.com/en-us/research/wp-content/uploads/2018/01/chi2018-mathEducation.pdf) inform experiment choice, executable alternatives and the limits of diagnosis.
- [Interactive timing assignments](https://tech-uofm.info/publications/P2007057KOH.pdf), [Codiode](https://codiode.com/practice/timing-diagrams), [LogicLab](https://github.com/senolgulgonul/logiclab), [The Benny Test](https://devpost.com/software/the-benny-test), [ModelDuel](https://devpost.com/software/modelduel) and [Misconception Miner](https://devpost.com/software/misconception-miner-ni6z73) illustrate existing waveform practice, executable wrong rules, revision and verified counterexamples. [LearnLib](https://github.com/LearnLib/learnlib) and [MCY](https://mcy.readthedocs.io/en/latest/methodology.html) cover related automata learning and hardware mutation testing. Latent implements its own bounded search and proof. No project assets or implementations were imported from these references.

## Software and licenses

The lockfile records exact dependency versions. The build copies full runtime notices into dist/licenses.txt from each installed package. Redistribute that file with the built app. The ghost mark, diagrams and waveform visuals were created for this project.

| Software | Role | License |
| --- | --- | --- |
| React and React DOM 19.3.1, Scheduler 0.28.0 | UI and rendering | MIT |
| Lucide React 1.96.0 | Controls | ISC and included upstream icon notices |
| Fontsource Geist Variable and IBM Plex Mono 6.0.0 | Local font files | SIL OFL 1.1 |
| Vite 8.4.6, React plugin 6.4.0, tsx 4.23.16, Vitest 5.1.2, Prettier 3.10.3 | Build and development | MIT |
| TypeScript 7.1.2, Playwright Test 1.66.1 | Type checking and browser tests | Apache-2.0 |
| Node, React and React DOM type packages | Type declarations | MIT |

Development used Node.js, pnpm and installed Chrome. Their executables are not distributed with the app. The user retains the choice of a project license.
