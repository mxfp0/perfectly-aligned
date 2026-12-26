# Grouping study

[Results](RESULTS.md) · [Decision log](../../EXPERIMENTS.md) · [Scoring rules](score.ts)

The question is whether an agent can tell what a detail refers to, identify visible grouping cues and decide whether the relationship needs clarification. An exact pixel match to a reference asks a different question.

## What changes in each scene?

Each of eight screens has two labels and a detail between them. The task and wording establish the intended owner. The six treatments vary the two gaps and whether a shared area, connecting stroke or divider identifies the pair. Distances below are rendered box gaps at 1×. Text ink may have different gaps.

| Variant | Gap to owner | Gap to other label | Structural cue | Intended action |
| --- | ---: | ---: | --- | --- |
| Near | 12 | 36 | No | Keep |
| Reversed | 36 | 12 | No | Strengthen |
| Even | 24 | 24 | No | Open |
| Bounded | 24 | 24 | Yes | Keep |
| Competing | 24 | 18 | No | Open |
| Connected | 24 | 18 | Yes | Keep |

[The renderer](generate.ts) asserts that the two cue changes move none of the three units. It checks the three labels, bounds, gap lengths and overlap on the other axis. The first pair changes only distances. Each agent sees one instance of each treatment across six distinct layouts. No agent sees both versions of a pair.

**Primary.** For each of 48 screenshots, identify the intended owner and whether a structural cue ties the pair together. A font change, stronger contrast or a box around all three does not meet the cue definition. **Secondary.** Check the owner and intended action on 32 screenshots. A response can pass one check and fail the other. The 16 open cases have no prescribed action. Keep and strengthen are both allowed. No exact spacing fix is graded.

## Replay

Run from the root with Bun and Node after installing the locked dependencies. The extracted archive includes `REPLAY.md`. Use a fresh output directory.

```sh
study=/path/to/unpacked/evidence/grouping
out=$(mktemp -d)
python3 benchmark/coherence/verify.py "$study"
bun benchmark/coherence/report.ts "$study" "$out/results"
bun benchmark/coherence/audit.ts "$study" "$out/audit"
bun benchmark/coherence/gallery.ts "$study/corpus" "$out/grouping.html"
cmp "$out/results/summary.json" "$study/results/summary.json"
cmp "$out/results/reviews.csv" "$study/results/reviews.csv"
cmp "$out/audit/audit.csv" "$study/audit/audit.csv"
cmp "$out/audit/context.csv" "$study/audit/context.csv"
```

Open `grouping.html` locally. Switch between equal distances, conflicting distances and reversed spacing. Full screen shows the entire task. Choose Actual size to inspect the original pixels around the detail.

The Python check verifies geometry, hashes, session identities and all individual grades independently. The TypeScript report checks the locked inputs, recalculates scores and exports feedback, JSONL observations and a per-case CSV. The audit regenerates every required annotation and JSON file with the exact archived scripts. Its exploratory `context.csv` uses the centers of the three detected regions in a boundary observation to check whether they correspond to the intended three units in order. A merged panel or an unrelated gap cannot demonstrate coverage of a specific relationship.

## Fresh sessions

Use the archived packages to replicate the original comparison. Use new plans for modified packages. The study commands never contact model services or send screenshots anywhere. Generating new screenshots requires Chromium and can vary by OS and fonts.

```sh
fresh=$(mktemp -d)
cp -R "$study/arms" "$fresh/arms"
bun benchmark/coherence/generate.ts "$fresh/corpus"
bun benchmark/coherence/generate.ts "$fresh/check"
cmp "$fresh/corpus/manifest.json" "$fresh/check/manifest.json"
bun benchmark/coherence/study.ts init "$fresh"
bun benchmark/coherence/study.ts prepare "$fresh" ga001
```

For each label in `enrollment.json`, use the returned directory in the plan's exact `issue` text. Start one fresh agent at the stated effort and model, without the parent history. Its directory contains the six screenshots, review prompt, task labels, pngjs and only the assigned package. The agent has no source, key or reference. Use `collect` with the agent's final obstacle after it finishes, then continue with the next assignment. Preserve all submissions. Missing and malformed answers fail their items.

```sh
bun benchmark/coherence/study.ts collect "$fresh" ga001 "$obstacle"
```

The run identity, prompt, offered skill, original screenshots and exported results are reproducible. Model sampling is not deterministic. The eight underlying scenarios and eight sessions per setup are the relevant units when judging uncertainty.

## Follow-up with nested panels

[Five new layouts](focus-cases.ts) have two placements and two device scales each. The known area is an integer rectangle strictly inside a panel and covering the three items. It comes from the renderer. The geometric audit compares the same package with and without that hint. It counts a unit if exactly one region bigger than 2 px on each axis is inside its DOM box, allowing 2 image pixels of tolerance at each edge. All three units require different IDs. This is stricter than the center check in the first study. The script then tests whether the assigned group includes the intended detail and has the third unit as its neighbor. It repeats that test with explicitly supplied membership where all three IDs exist.

The independent agent trial supplied no coordinates and no mention of the area flag. The task named the detail and offered two owners. The two packages had the same prompt and access to the original image, scripts and pixel tools. We asked every agent to save one report and overlay per screen. We reproduced 75 complete pairs. Five reports from one session came with original input images. The grader checks owners and structural cues. Each case can have more than one defensible design action. We kept each suggestion as feedback. No action was scored. A report saved without a rectangle cannot tell us if the agent tried one elsewhere.

From the same source and archive as above, reproduce the panel evaluation.

```sh
p="$study/focus"
bun benchmark/coherence/panels.ts report "$p" "$out/panels"
bun benchmark/coherence/measure-panels.ts "$p" "$out/measurements"
python3 benchmark/coherence/verify-panels.py "$p" "$out/panels/reviews.csv" "$out/panels/audit.csv"
cmp "$out/panels/reviews.csv" "$p/results/reviews.csv"
cmp "$out/panels/audit.csv" "$p/results/audit.csv"
cmp "$out/measurements/coverage.csv" "$p/measure/coverage.csv"
```

A fresh study expects `arms/candidate` in the parent directory and the newer extracted package in `focus/package`. Use the same enrollment process as above. Start one agent per label with the exact plan text after preparing its packet. Finish collection before generating the report.

```sh
mkdir "$fresh/focus"
cp -R "$p/package" "$fresh/focus/package"
bun benchmark/coherence/focus-cases.ts "$fresh/focus/corpus"
bun benchmark/coherence/panels.ts init "$fresh/focus"
bun benchmark/coherence/panels.ts prepare "$fresh/focus" pa01
# After the independent review
bun benchmark/coherence/panels.ts collect "$fresh/focus" pa01 "$obstacle"
```
