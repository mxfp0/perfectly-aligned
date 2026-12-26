# Real application benchmark

[Results](RESULTS.md) · [Frozen prompts](protocol.ts) · [Scorer](score.ts) · [Study decisions](../../EXPERIMENTS.md)

Each fresh agent reviews three screenshots, locates any alignment defects and supplies signed corrections in original PNG pixels. A geometric scorer checks each answer. A separate [CSS repair task](../repair/README.md) checks whether an agent can make and verify a change.

## What makes a case hard?

| Development applications | Unseen applications |
| --- | --- |
| Django admin with filter rails, formsets and different themes | FullCalendar agenda lists, time grids and an Arabic month view |
| Playwright HTML report with metadata, duration bars and nested steps | Meilisearch UI with search results, tables and settings |
| Zero Hops recipes, articles and charts | Rust documentation and search results |

We render existing application code with offline data at varied viewport sizes. Each application contributes six views at two device pixel ratios. The same screens appear in each arm. The two captures of a view have different injected errors, so a change between them cannot be attributed to resolution alone. The fixture data and the translations are controlled. We do not know the prevalence of these issues on live sites.

Each split has 36 screenshots, including nine controls and 45 shifted items. Each individual shift is 2 to 8 CSS px on one axis. Agents never see the source page, selectors, reference, defect count or answer key. With hints they see candidate peer groups and axes, including groups that were left alone. All arms except vision allow the same extra pixel tools. V4 and the preview use identical review prompts.

## Replay the local evidence

Use Bun 1.5, Node 26 and Python 3. The extracted evidence archive is the input below. It contains the original and corrected images, fixed packages, plans, raw answers, measurements, scores and feedback. Keep it local. It contains screenshots of third-party layouts.

```sh
bun install --frozen-lockfile
lab=/path/to/unpacked/evidence
out=$(mktemp -d)
python3 benchmark/field/verify.py "$lab"
python3 benchmark/field/verify.py "$lab/restored"
bun benchmark/field/report.ts "$lab" "$out/primary"
bun benchmark/field/report.ts "$lab/restored" "$out/art" restored
bun benchmark/field/sensitivity.ts "$lab" "$out/artwork.csv"
bun benchmark/field/robustness.ts "$lab" "$out/alternatives"
bun benchmark/field/audit-artifacts.ts "$lab" "$out/file-audit"
bun benchmark/field/audit-artifacts.ts "$lab/restored" "$out/art-audit"
bun benchmark/field/probe.ts "$lab" "$out/checks-dev" dev
bun benchmark/field/probe.ts "$lab" "$out/checks-unseen" holdout
bun benchmark/field/gallery.ts "$lab" "$out/gallery"
bun benchmark/field/gallery-check.ts "$out/gallery"
bun benchmark/repair/report.ts "$lab/repair" "$out/css"
bun benchmark/repair/audit.ts "$lab/repair"
bun benchmark/repair/gallery.ts "$lab/repair" "$out/gallery/repairs.html"
cmp "$out/primary/summary.json" "$lab/results/final/summary.json"
cmp "$out/art/summary.json" "$lab/restored/results/final/summary.json"
cmp "$out/css/repairs.csv" "$lab/repair/results/repairs.csv"
```

Open `$out/gallery/index.html` locally with its images directory beside it. The annotated view shows the injected location in amber and the agent's proposed points in blue or red. The corrected view is the actual unmodified capture. V4 spacing shows the original default annotation. Use the filters to find losses, gains and extra guesses. Counts above the filters always cover a full split.

Open `$out/gallery/repairs.html` for the separate CSS check. It includes the three render widths, submitted CSS values and exact pixel mismatch counts for all eight primary tasks.

Use **Full boxes** to inspect points in padding. The official grade uses changed pixels clipped to the moved element with 3 CSS px tolerance. [robustness.ts](robustness.ts) separately checks the full translated box with the same tolerance. It also checks misplaced submissions in isolation. Neither diagnostic changes the official score.

[verify.py](verify.py) independently verifies geometry, hashes and grades in the Python standard library. [report.ts](report.ts) replays the locked TypeScript scorer and checks the exact roster, package and task records. [audit-artifacts.ts](audit-artifacts.ts) reruns the frozen CLI once per image and package and compares both output files. [probe.ts](probe.ts) evaluates automatic proposals alone, including unmodified counterparts. [sensitivity.ts](sensitivity.ts) pairs the separate artwork sessions and their unchanged companion pages. The [preview patch](preview.patch) applies to v4. Run `benchmark/field/build-preview.sh "$lab/history/v4-source.tgz"` to check and rebuild it separately. The packaged script requires only Node. The script checks the three installed files because ZIP timestamps vary.


The two browser checks require the matching Chromium build. Use `bunx playwright-core install chromium` to install it if needed. The gallery reads the archived scores. To inspect the experimental detector without installing it, extract `arms/v5.zip` from the evidence archive and run the CLI on one of the inputs.

```sh
unzip -q "$lab/arms/v5.zip" -d "$out/preview"
node "$out/preview/perfectly-aligned/scripts/measure.cjs" "$lab/corpus/screens/3ba0b0bf.png" --out "$out/demo" > /dev/null
node -e 'console.table(require(process.argv[1]).peerChecks)' "$out/demo.json"
```

In this Rust documentation example, five peers support the same left edge. The proposed correction is 4 image pixels to the right.

## Generate a new cohort

For a fresh study, render all required applications with a matching Chromium build. Use a new directory. App and OS fonts can change exact pixel values. For this study we used Chromium 156.0.8078.4 on macOS 26.6.2 arm64. See the [Django](django/README.md), [FullCalendar](calendar/README.md) and [Meilisearch](search/README.md) setup notes. Use the existing Zero Hops website build via `ZERO_HOPS_DIST` (default `../zerohops/website/dist`) and Rust 1.100.1 HTML docs via `RUSTDOC_HTML` (default from `rustup doc --path`). The Playwright reporter builds a fixed sample run that includes intentional test failures.

```sh
bun install --frozen-lockfile
bunx playwright-core install chromium
bun benchmark/field/make-report.ts
lab=$(mktemp -d)
bun benchmark/field/generate.ts "$lab/corpus"
bun benchmark/field/generate.ts "$lab/second"
cmp "$lab/corpus/manifest.json" "$lab/second/manifest.json"
python3 benchmark/field/verify.py "$lab"
```

The renderer verifies nonoverlapping geometry, visible pixel changes and exact recovery of the original after removing the translations. The updated renderer resolves local artwork and checks visible images. The first study's original captures remain frozen. To compare agents on exactly those pixels, reuse the archived images. Regenerating from the current source incorporates the artwork fix.

## Run fresh agents

Keep raw data and scores outside any review directory. An independent agent gets the temporary directory path and the exact wrapper from [protocol.ts](protocol.ts), without conversation history or repository context. The caller must launch the specified model and effort. The harness prepares and collects local files. It makes no model API calls.

```sh
# Use the exact v4 artifact for this comparison. Set evidence to the extracted archive.
mkdir -p "$lab/arms/v4"
cp "$evidence/arms/v4.zip" "$lab/arms/v4.zip"
unzip -q "$lab/arms/v4.zip" -d "$lab/arms/v4"
bun benchmark/field/study.ts init "$lab" sol
bun benchmark/field/study.ts init "$lab" luna
bun benchmark/field/study.ts prepare "$lab" luna pilot v4 1
# Run a fresh gpt-6-luna agent at low effort on the returned directory.
bun benchmark/field/study.ts collect "$lab" luna pilot v4 1 unique-session-label
```

Run each scheduled packet once for each model and arm. Record the assigned session ID and retain failures. After all pilot and development sessions, use the `dev` report stage. To test a single candidate, populate `arms/v5.zip` and `arms/v5` in the same format as v4. Run `study.ts extend` for both models before exposing any confirmation packets. Use the same prompt and low effort for v5. Run its development sessions, then use the `candidate` report stage. Complete holdout and repeat sessions for all five methods before using the default final report. The artwork supplement has a separate root, original four arms and a frozen subset plan. The optional CLI detector analysis never supplies labels to an agent.

