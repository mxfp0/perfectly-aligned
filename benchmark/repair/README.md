# Reference-to-CSS benchmark

This companion study measures whether an agent can discover and repair
spacing differences in a local page. The agent sees a working implementation,
11 length properties, initial images and reference images at two sizes. It
gets no list of differences. It may inspect code, write its own pixel checks
or use a packaged skill if one appears in the packet.

## Run it

From the repository root, install the locked dependencies and browser as in
[the screenshot benchmark](../README.md). Provide the two archived skill ZIPs
in the current directory and use a new directory for the study.

```sh
lab=$(mktemp -d)
mkdir -p "$lab/cases" "$lab/arms/v0" "$lab/arms/v4"
unzip -q v0.zip -d "$lab/arms/v0"
unzip -q v4.zip -d "$lab/arms/v4"
bun benchmark/repair/generate.ts "$lab/cases/render1"
bun benchmark/repair/study.ts init "$lab"
bun benchmark/repair/study.ts prepare "$lab" pilot plain dispatch
```

Pass the printed directory to a fresh session with the model in
`protocol.model` at low effort and with no inherited history. Use the exact
message in `plan.json` under `protocol.issue` with the directory substituted
for `PATH`. After the session ends, run the matching collection command.

```sh
bun benchmark/repair/study.ts collect "$lab" pilot plain dispatch
```

Follow the plan for `repair` and `repeat`. Prepare and collect each
`phase arm id` combination exactly once. Use the same task and a fresh
session per version. `plain` has an empty skills directory. Each candidate
has its complete package. Runs share the browser build and local dependencies.
Instructions constrain access to each separate packet.

The default model is `gpt-6.2-sol`, with arms `plain`, `v0` and `v4`.
For Luna, use a new study directory with packages in `arms/v4` and
`arms/v5`, then initialize it with the model below. Prepare, collect and
report read the model and arms from the locked plan.

```sh
bun benchmark/repair/study.ts init "$lab" --model gpt-6-luna
```

## Check the scores

```sh
bun benchmark/repair/report.ts "$lab" "$lab/recheck"
bun benchmark/repair/audit.ts "$lab"
bun benchmark/repair/gallery.ts "$lab" "$lab/recheck/repairs.html"
```

The replay needs the same Chromium build and font environment. It applies
the returned CSS lengths to a clean copy of each original page and checks
all decoded RGBA pixels at 1140 px, 390 px at 2× and an unseen 824 px.
The known clean cases also require unchanged CSS values. An invalid edit
counts as a failure. The grader never executes participant scripts.

The separate audit compares the archived frames with Sharp, a second PNG
decoder. It also checks parsed CSS values and preservation of clean pages.
Use the browser replay to verify that the stored images came from those CSS
values.

Open `repairs.html` locally to compare each submitted page with its start
and target renders and inspect the changed CSS values. Screenshots are
embedded in the report. The generated viewer covers the eight primary tasks.

`repairs.csv` includes one line per attempt. `verified` means the two final
images saved by the agent match an independent render of its submitted
values. `geometry` checks all element rectangles. `reports` counts saved
skill JSON and PNG pairs, independent of the agent's self-report. Missing
feedback or missing saved checks do not silently remove an edit from scoring.
`summary.json` separates the eight scored pages from the two repeats.
`observations.jsonl` is the primary-plan input for the independent comparator.
