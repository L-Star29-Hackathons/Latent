# Synthetic evaluation

The question is how many binary decisions each policy needs to identify an executable behavior. These trials cannot measure learning outcomes. A simulated learner keeps its rule across prompts. A real student may change their reasoning after seeing feedback.

## Reproduce

Run `pnpm benchmark 42 10` for JSON or use seed 42 and 10 repeats in the browser. Add `--full-budget` on the command line to disable early stopping. The run below used Node 24.24.0 on Windows. Time includes inference, prompt selection, responses and scoring in each row. It excludes common setup, process startup and worker creation. Cache warmup and scheduling affect time. All other fields are deterministic for a given seed, repeat count and stopping mode.

## Trial design

- Each repeat covers the 14 distinct capture classes from all 16 masks, the four rising-edge clear policies, and two learners outside the capture family. The outsiders are a T flip-flop that toggles on rising edges and an independent fair coin per decision. Both use the ordinary clock/data domain.
- The initial distribution is uniform within each domain. The engine assumes a 5% bit error rate throughout. Actual injected noise varies independently of that assumption. For each strategy and noise level the evaluator resets a Park–Miller random stream to the same state. Random prompts, outsider bits and independent error draws are paired by trial and decision position, including unused slots after early stops.
- Each domain has 24 distinct five-event prompts. The fixed sequence contributes four prompts and a second seeded stream supplies the rest. The runner checks that every pair of supported classes is distinguishable within this bank. At least one clock event is required. Reset trials include clear events.
- Fixed uses the first four prompts in order. With the initial D written first, C for a clock toggle and X for a clear toggle, those are `1CCDCC 1CDCCD 0DCCDC 0CDCDC` and `1CXXCD 1XCCXD 0DCXCX 0DXCXC`. Random samples without replacement. Disagreement maximizes the expected Hamming distance between two posterior samples, summing 2p(1−p) across event positions where p is support for a high output. Information maximizes expected reduction in class entropy over all 32 noisy response vectors. Both adaptive policies break ties lexicographically. This compares maximum information selection, separate from the minimal-edit teaching constraint.
- All policies use at most four prompts, without replacement. They stop on the first supported classification. That requires at least 85% support, a likelihood ratio of at least one against fair bits, and a passing absolute-fit check. Otherwise the method keeps testing until the budget ends.
- The separate [reference module](../src/engine/reference.ts) computes clean responses without importing the production simulator. Tests check both initial D values and every four-event word, including all 64 reset programs × 162 inputs and 16 ordinary programs × 32 inputs. The independent output signatures also recover the 53 reset classes and 14 ordinary classes. These checks supplement exact graph exploration. The reference D flip-flop and the three opening learners reproduce the original and shifted examples.

## Results

Each row contains 200 trials, including 180 in-family and 20 outsiders. ID is correct supported classifications divided by all 180, counting abstentions as misses. Holdout is the fraction of whole waveforms predicted correctly on 16 unseen seven-event prompts per domain, scored against clean in-family responses even on abstentions. Tied leaders receive their mean score. This probes longer inputs to the same rules.

Outside is the percentage of the 20 outsiders explicitly flagged as unsupported or conflicting. Wrong counts all accepted errors, including any acceptance of an outsider. Abstain counts all trials without an accepted class. Both rates use all 200 trials. Length is mean shortest witness in input events for accepted models differing from the domain target, taking the shorter witness across initial D values. Prompts, decisions and entropy in bits are means over all trials. Time is total milliseconds for the row.

| Noise | Policy | ID | Holdout | Prompts | Decisions | Bits | Outside | Wrong | Abstain | Length | ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0% | fixed | 100.0% | 100.0% | 2.190 | 10.950 | 0.456 | 40.0% | 5.5% | 4.5% | 1.37 | 11.4 |
| 0% | random | 75.0% | 94.4% | 3.070 | 15.350 | 0.627 | 85.0% | 1.5% | 31.0% | 1.40 | 5.5 |
| 0% | disagreement | 100.0% | 100.0% | 2.050 | 10.250 | 0.268 | 50.0% | 5.0% | 5.0% | 1.38 | 13.1 |
| 0% | information | 100.0% | 100.0% | 1.750 | 8.750 | 0.320 | 45.0% | 5.0% | 5.0% | 1.38 | 21.3 |
| 2% | fixed | 96.7% | 98.9% | 2.255 | 11.275 | 0.485 | 40.0% | 7.0% | 6.0% | 1.39 | 3.3 |
| 2% | random | 67.2% | 90.6% | 3.105 | 15.525 | 0.664 | 85.0% | 5.5% | 34.0% | 1.38 | 4.4 |
| 2% | disagreement | 98.9% | 99.5% | 2.085 | 10.425 | 0.297 | 50.0% | 6.0% | 5.0% | 1.38 | 9.3 |
| 2% | information | 96.1% | 98.3% | 1.765 | 8.825 | 0.343 | 50.0% | 8.5% | 5.0% | 1.36 | 15.9 |
| 5% | fixed | 91.7% | 96.7% | 2.405 | 12.025 | 0.487 | 40.0% | 10.5% | 7.0% | 1.38 | 3.2 |
| 5% | random | 62.8% | 89.0% | 3.225 | 16.125 | 0.681 | 80.0% | 6.0% | 37.5% | 1.37 | 4.2 |
| 5% | disagreement | 96.1% | 98.0% | 2.185 | 10.925 | 0.293 | 45.0% | 8.5% | 5.0% | 1.38 | 9.1 |
| 5% | information | 93.9% | 97.0% | 1.955 | 9.775 | 0.331 | 45.0% | 10.5% | 5.0% | 1.36 | 16.8 |
| 10% | fixed | 80.0% | 92.1% | 2.525 | 12.625 | 0.515 | 45.0% | 16.5% | 11.5% | 1.41 | 3.3 |
| 10% | random | 55.0% | 86.0% | 3.350 | 16.750 | 0.771 | 80.0% | 6.0% | 44.5% | 1.37 | 4.3 |
| 10% | disagreement | 85.6% | 95.3% | 2.385 | 11.925 | 0.323 | 50.0% | 12.5% | 10.5% | 1.40 | 10.0 |
| 10% | information | 83.9% | 94.9% | 2.180 | 10.900 | 0.316 | 45.0% | 14.5% | 10.0% | 1.37 | 20.4 |

## What the misses mean

At 5% injected noise, information used 9.775 decisions on average but identified 169 of 180 classes correctly, behind disagreement at 173 of 180. With all 20 decisions, information identified 180 and disagreement 179 on the same seed. Information optimizes expected entropy reduction. Stopping as soon as one interpretation has support can lock in a wrong answer before later probes would reverse it.

A robustness check repeated each run for seeds 0 through 9, with 10 repeats per seed. At 5% injected noise the mean ID rates were 89.9% fixed, 62.8% random, 94.3% disagreement and 94.9% information. Mean decision counts were 11.825, 16.115, 11.575 and 10.700 respectively. The small gap between the adaptive policies changes with the seed.

Random detected more outsiders than information. On seed 42 an error-free T flip-flop agrees exactly with rising-edge D sampling on the first three information probes if early stopping is suppressed. They are `0DCDCC`, `0DCDCD` and `1CCDDD`. The posterior gives the D rule over 99.9% support. Start with D low and raise CLK immediately to see them disagree. The [regression test](../src/engine/benchmark.test.ts) preserves this failure. High relative support can coexist with the wrong model family.
