# Running the screenshot benchmark

Read [the findings](RESULTS.md) for scores, mistakes and limitations. The
[experiment log](../EXPERIMENTS.md) records the hypotheses, version decisions,
plan changes and fingerprints. The released skill has no benchmark dependency.
See the [reference-to-CSS study](repair/README.md) for the separate page
repair task with optional skill use and an unseen viewport.

The [real application benchmark](field/README.md) compares Sol 6.2 and
Luna on dense layouts, multiple shifts, clean controls and unseen apps.
It has its own [results](field/RESULTS.md) and scoring rules.

The [grouping study](coherence/README.md) tests whether agents distinguish
relationships from distances. The [results](coherence/RESULTS.md) keep
visible facts separate from decisions to change a design.

## Recreate the screens

From the repository root, use Bun, Node.js 20+ and the browser build selected
by the locked Playwright Core dependency.

```sh
bun install --frozen-lockfile
bunx playwright-core install chromium
bun run benchmark:generate
bun run benchmark:generate --dense
bun run benchmark:generate --layered
for corpus in dist/benchmark dist/dense dist/layered; do
  bun benchmark/controls.ts "$corpus" dev
  bun benchmark/controls.ts "$corpus" holdout
done
```

Each corpus contains `screens/ID.png`, a private `manifest.json` with the
answer key, and a separate inventory of painted divs. Layout uses local fonts.
Different platforms may rasterize text differently. Use the archived PNGs
for a byte-identical run. Start a new study for a new render.

The generator confirms each clean relationship in Chromium, translates at
most one target, checks its new bounds and verifies that the correction
restores the original relationship. All distances are in original image
pixels. CSS-pixel shifts are multiplied by the capture scale.

## Test a tool build without a model

```sh
bun run build:skill --check
cli=skills/perfectly-aligned/scripts/measure.cjs
bun run benchmark:measure dev "$cli" dist/check/simple dist/benchmark
bun run benchmark:measure dev "$cli" dist/check/dense dist/dense
bun run benchmark:measure dev "$cli" dist/check/layered dist/layered
```

Choose a fresh output directory for each build. Use `holdout` for the
confirmation split only after freezing a candidate. The runner invokes the
actual CLI on every screenshot. It checks each PNG hash and stores the raw
geometry and one summary per split. It gives the CLI no answer key.

The scorer then assigns each required DOM target and reference in order to
the best unused detection with intersection over union of at least 0.5. A
success needs distinct matches for all peers and exact equality of their
relative positions or pitches after applying the known correction. This can
allow constant text bearings. It measures the information available to an
agent that already knows which boxes to compare. See [score.ts](score.ts).

## Revisit a mistake

Use the v4 package for the box IDs below. Each command prints the generated
file paths. Measurements are in the original PNG's pixels.

```sh
cli=skills/perfectly-aligned/scripts/measure.cjs
node "$cli" benchmark/examples/83ca97e6.png --mode boxes --html
node "$cli" benchmark/examples/84ee4335.png --pair B7,B19
node "$cli" benchmark/examples/9c8694fe.png --pair B1,B5
```

In the first report, `labelGaps` contains 15, 15, 16 and 15. The second
reports a bottom inset of 36 where peers have 40. In the third example
the first dot overlaps its container, so read `delta.right` of −7. Its
peers have −14. To match them, move the dot left 7 px.

## Run a matched agent packet

Use a fresh study directory for each corpus. This example prepares the
first S1 development packet with the original package in `v0.zip`.

```sh
lab=$(mktemp -d)
corpus=dist/benchmark
bun benchmark/study.ts init "$lab" pilot v0 1 "$corpus"
mkdir -p "$lab/arms/v0"
unzip -q v0.zip -d "$lab/arms/v0"
bun benchmark/study.ts prepare "$lab" dev v0 1 "$corpus"
```

The last command prints the path to an isolated packet. Give a fresh
`gpt-6.2-sol` session at low effort with no parent history only this instruction,
substituting the packet path.

> Complete the independent screenshot review in PATH. Follow REVIEW.md there.
> Work only in this packet and do not delegate. Write answers.json there and
> finish with one sentence on the most important obstacle.

Then archive the answer once.

```sh
bun benchmark/study.ts collect "$lab" dev v0 1 "$corpus"
```

The runner validates the prompt, tasks, package fingerprint and screenshot
hashes, preserves the raw answers and CLI outputs, and grades all scheduled
IDs. It exposes the intent to the agent. The key stays outside the packet.
Use an isolated machine or sandbox if you need enforcement beyond explicit
agent instructions. No provider API credentials are required by the harness.

Repeat for each planned batch and arm. `plan.json` contains all packet
assignments. The pilot runs only on the baseline. The original S1 and S2
studies registered v3 separately with `bun benchmark/study.ts extend "$lab" dev v3 1 "$corpus"`
after placing the extracted package under `arms/v3/`. Preserve original study
files when evaluating another version. Do not mix new observations into an
archived comparison.

## Regrade the complete study

In the extracted evidence directory, run the following with Bun. This reads
the recorded answers and CLI results. It requires no model or browser.

```sh
bun benchmark/report.ts study recheck corpora
for file in recheck/*; do
  cmp "$file" "results/$(basename "$file")" || exit 1
done
```

The report command checks case and package hashes, planned batches, task
order, archived grades, measurement files and original region results.
It recomputes paired statistics from the individual answers. The separate
`S*-comparison.json` files are cross-checks from the LLM benchmark suite's
`compare.py` on each primary plan and its `S*-observations.jsonl`. S1 and S2
store the additional v3 observations in `S*-extension.jsonl`. The report
includes these comparisons in `summary.json`.

The archive also contains a second check. Run `python3 verify.py` from its
root to derive each correction from the remaining peers, compare it with
the answer key and check all returned decisions against the raw responses.

| File in the results directory | Contents |
| --- | --- |
| `mistakes.csv` | All non-exact responses with the expected and returned values |
| `feedback.csv` | Nonempty feedback, including comments on correct answers |
| `answers.csv` | Every trial with intent, evidence, feedback, input hash and grade |
| `geometry.csv` | One row per screenshot and CLI version with match and edge diagnostics |
| `summary.json` | Scores, paired gains and losses, packet intervals and tool coverage |

For a full replay use `bun benchmark/report.ts STUDY OUTPUT CORPORA`. These are
the directories expected for this campaign.

| Suite | Study directory | Screenshot directory | CLI versions on development | CLI versions on confirmation |
| --- | --- | --- | --- | --- |
| S1 | `STUDY` | `CORPORA/benchmark` | v0 to v4 | v0, v2, v3, v4 |
| S2 | `STUDY/dense` | `CORPORA/dense` | v0 to v4 | v0, v2, v3, v4 |
| S3 | `STUDY/layered` | `CORPORA/layered` | v0, v2, v3, v4 | v0, v2, v3, v4 |

Put each extracted skill in its study's `arms/VERSION/perfectly-aligned`.
Use that version's CLI and `results/VERSION` under the same study directory
when running the measurements above. The agent schedules differ from this
table. Follow each `plan.json` for pilot, development, confirmation and repeat
sessions, plus the v3 supplements for S1 and S2. S3 starts from v3. v4 only
ran agent tasks on S3. For a new campaign freeze a new plan and keep this
one intact.

