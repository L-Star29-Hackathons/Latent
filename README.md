# Latent

[Open the digital logic lab](https://l-star29-hackathons.github.io/Latent/)

A student predicts the output of a one-bit memory circuit. Latent runs competing rules on the same inputs, finds a small experiment that separates them, and lets the student edit and verify a virtual circuit. Everything runs in the browser.

## Run locally

Tested on Windows with Node 24.24.0, pnpm 11.25.0 and Chrome. Run commands from the directory containing this README.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The application uses no credentials, account, data service or external AI calls. Local storage keeps a separate session per lesson and origin. Reset clears that lesson. Export downloads an anonymous JSON file containing inputs, decisions and edits. The evidence inspector can include the calculated weights. An impossible log likelihood serializes as null.

### VS Code Live Server

Run `pnpm install --frozen-lockfile` once and `pnpm build` from the Latent folder. Open the project’s `index.html` with Live Server. It opens `dist/index.html` automatically and preserves the selected lesson. Rebuild after source changes, or use `pnpm dev` for live editing. A different port has separate saved lessons.

## Using the lab

- **The Perfect Answer** begins with CLK low, D high and Q low. Click each unknown interval once for 1 or twice for 0. Alternatively, focus one, use 0 or 1 and move with the arrow keys. The table offers the same controls. Ctrl or Cmd + Z undoes edits. Add Shift to redo.
- **Check prediction** scores one bit per event. The optional illustrative answer exercises the same pipeline and is marked in the evidence history. Selecting a rule after grading adds its trace. The inspector lists all observations, variant programs, probabilities and mismatches.
- **Next experiment** scores new inputs. In the opening exercise, entering 1110 yields full credit and three exact explanations. The next input moves the data change from time 3 to 1.5. A second answer of 1000 supports a high latch. An answer of 1110 instead tests a case where a fourth, excluded rule can still explain both predictions.
- **Reconstruct ghost** opens the best supported rule. **Explore rule** lets you try another candidate without claiming it describes the learner. Insert a transition after the cursor, replay the shortest difference, or change the four capture decisions and clear policy. The original rule stays available. A successful proof unlocks an unseen exercise that is graded separately.
- Select the lesson title for **The Falling Edge** and **Reset Without a Clock**. Settings switch between guided and full program libraries, exact or noisy inference, and minimal-edit or maximum-information search.

## Check the implementation

```sh
pnpm test
pnpm build
pnpm e2e
pnpm benchmark 42 10
pnpm benchmark 42 10 --full-budget
pnpm measure
```

Browser tests start a private Vite preview of the latest build and expect installed Google Chrome. Set LATENT_BROWSER to msedge for Edge or chromium for a Playwright Chromium installation. The tests generate local captures in .tmp. Build again after source changes before running browser tests.

[How the models work](src/engine/contracts.md) covers the assumptions, inference equations and proof. [Synthetic evaluation](docs/benchmark.md) includes observed results, denominators and an example of a confidently wrong classification. [Engineering notes](docs/engineering.md) record verification, sources, licenses and AI contributions.

## Scope

The simulator uses deterministic binary signals. One input changes at a time. A finite proof establishes equality of output behavior under those rules. It says nothing about the physical timing of a chip or lasting student understanding. The error rate and model library are assumptions. A student might use a different rule or change strategies. Generated hypotheses have not been validated as a catalog of human misconceptions.

## Static build

GitHub Pages serves the root of the `gh-pages` branch at `/Latent/`. The `main` branch contains source and a local Live Server launcher. Pushing source alone does not update the published lab. For a new release, run `pnpm test`, `pnpm build` and `pnpm e2e`, then publish the contents of `dist/` at the root of `gh-pages` with an empty `.nojekyll` file. Keep the branch history intact. Browser tests serve the build under the same project path as Pages.

Run `pnpm build` and `pnpm preview`. Serve the entire dist directory from a single folder using localhost or HTTPS. The Vite base is relative and routes use fragments, so a repository subdirectory works without a rewrite rule. The generated service worker caches the shell, local fonts, notices and benchmark worker after the first online load. Close older tabs before testing a new cached build. Opening index.html directly from disk will not run the app.

Keep node_modules, dist, .git, test-results, playwright-report, .tmp, coverage, caches, logs, local settings and secrets out of manual source uploads. The root of this project is the source boundary. No files from its parent directory are needed.
