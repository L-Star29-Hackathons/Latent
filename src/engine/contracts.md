# Behavior, inference and proof

## Discrete logic

All functions use [typed data](types.ts). An experiment starts with CLK = Q = CLEAR = 0 and D chosen explicitly. An event toggles exactly one permitted input at a positive, strictly increasing time. Its output is the new Q. The first segment displays the fixed initial value. Each subsequent segment represents one post-event decision regardless of width. The editor extends the last segment by one time unit for visibility.

The [interpreter](digital.ts) computes i = 2 × previous CLK + current CLK. Bit i of a four-bit mask chooses capture of current D (1) or retention of old Q (0). Display order is 00, 01, 10, 11, from the least significant bit upward. Mask 2 captures on a rise, 4 on a fall, 6 on either edge, 10 whenever high and 5 whenever low. All masks start from the specified initial Q, including direct following and low-transparent rules. A behavioral label describes the update law from that initialization.

When active, asynchronous CLEAR overrides capture. Synchronous clear overrides only on a rise. Ignored clear never overrides. The release error combines asynchronous assertion with capture of D on release. Otherwise the ordinary mask applies even on CLEAR events. For the target, deasserting CLEAR alone holds Q. No analog delays, races or simultaneous changes are modeled.

## Exact proof

The verifier performs breadth-first search from a shared input state and the two stored bits. It applies every legal input toggle, reports the first output mismatch and retains only unseen successor pairs. Q is the sole memory bit of each machine. Any pair still in the queue has equal Q, so one shared bit represents both, with at most eight ordinary or sixteen reset states per start. All edges have unit cost. Hence the first discrepancy uses the fewest input changes, and graph exhaustion proves agreement for every finite input word. A configured resource limit yields unknown if the queue has remaining work.

The lab checks both starting data bits and takes a shortest witness across them. Counts sum both searches and may revisit states between runs. Classes use the same equality test. For example, masks 10 and 14 are interchangeable without CLEAR because data already matched Q before a fall. All variants remain inspectable. The 16 ordinary masks produce 14 classes. Crossing each with four reset policies produces 53 classes from 64 programs. Guided lessons instead start with three edge/latch candidates, three edge candidates or four clear policies.

## Bayesian evidence

[Inference](inference.ts) starts uniform over behavior classes. Each submitted post-event bit is one observation. Drafts, cursor playback, visual samples and transfer responses never affect support. Submitting a loaded example explicitly runs a marked illustrative trial. For n decisions with m mismatches and assumed independent error rate ε, the likelihood is

```text
L(h) = (1 − ε)^(n − m) ε^m
P(h | observations) = prior(h) L(h) / Σ_j prior(j) L(j)
```

Products are evaluated in log space, subtracting the largest log likelihood before exponentiation. With ε = 0 a single miss eliminates the class. If all classes are impossible, the interface shows a conflict and omits posterior percentages. Equal numerical placeholders keep internal arithmetic finite and no new probe is proposed from that conflict. With ties, mask order then policy name make selection reproducible.

The alternative baseline assigns probability 2^−n to the answer string. The marginal likelihood divided by this quantity is a Bayes factor. A factor of at most 0.1 or a binomial upper-tail probability of at most 0.01 for even the fewest misses flags poor fit. Acceptance requires a factor of at least one and at least 85% posterior weight on one class. These are design choices, not calibrated student statistics. A best-fitting rule can still be wrong.

## Active search

For a proposed input X with n events, group identical predicted bit vectors and sum their weights. Apply the binary error channel successively to each coordinate of the 2^n probability array. The exact expected entropy reduction is

```text
IG(X) = H(Y | X) − n h₂(ε) = H(H) − E_Y H(H | X,Y)
```

Here H on the right denotes the random behavior class inside the entropy operator. At zero noise the grouped predictions alone determine the gain. A test independently enumerates noisy responses and posterior entropies. The value cache holds up to 1,024 experiments.

The core bank covers all 3–6 event clock/data words containing a clock plus selected 7–8 event words, for 240 inputs including both starting data bits. The reset bank covers all 3–5 event words containing clock and clear plus selected longer words, for 498. Search adds edits to the preceding input, including removals, moves, insertions, pulses and initial-D changes. Edits keep 3–8 events, spacing of at least 0.25 and a last time at most 12. Search skips used input orders and gains below numerical resolution (≤10⁻¹² bit). It can return no informative candidate.

- Maximum information sorts by gain, fewer events, lower edit cost, unchanged target and lexical input order.
- Minimal edit first prefers splitting the leaders, defined as those with support at least as high as the runner-up. It then prefers unchanged target, lower edit cost, more distinct leader predictions, gain, fewer events and lexical order. One edit costs 1, a pulse 2 and a library replacement 3. The displayed gain is unpenalized.
- Output equality across edited inputs compares ordered physical Q transition times. At the opening the three transition lists are all [1, 4]. Moving the data fall to 1.5 leaves the rising-edge list untouched. The latch gives [1, 1.5] and both-edge sampling gives [1, 2]. The 5% observation assumption gives about 1.167 bits of expected information.

[Challenge this fit](audit.ts) checks whether an excluded toggle-on-rise rule exactly matches the same observations as a supported class. It selects a separating word by earliest disagreement, then length, then most differing bits. This optional stress test leaves the prior intact. Its answer enters the usual inference engine. Separately, [transfer](../session.ts) picks unseen words that exercise both output levels, preferring ones that expose the unedited ghost and, where possible, a low-data first rise. A transfer answer is never used for fitting.
