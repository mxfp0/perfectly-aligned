# Perfectly Aligned

Give your coding agent a ruler for screenshots. It can spot a drifting row of
buttons, check which field a label belongs to, and show whether a fix worked.

[Install](#install) · [Download the offline demo](https://github.com/mxfp0/perfectly-aligned/releases/latest/download/perfectly-aligned-starter.zip) · [Try it on a PNG](#try-it-on-a-png) · [More examples](#more-examples) · [Measurement guide](docs/measurements.md)

![Three Zero Hops recipe buttons. Their top edges start at 770, 820 and 831 image pixels before the fix and all at 816 afterwards.](example/recipes-comparison.png)

At 960 CSS pixels wide, each [Zero Hops recipe card](https://zerohops.ai/recipes/)
sized its rows independently. Sharing rows brought the difference between
button tops from **30.5 CSS pixels to zero**. The descriptions still wrap and
the first card keeps its extra link. See the cards [before](example/recipes-before.png)
and [after](example/recipes-after.png).

## Install

With Node.js 20 or later, run the [installer](https://github.com/vercel-labs/skills)
for your agent from any directory. Start a new session and try the prompt below it.

**Codex**

```sh
npx skills add mxfp0/perfectly-aligned -g -a codex
```

```text
$perfectly-aligned Review the attached screenshot. Which labels or
buttons could someone associate with the wrong item? Measure those
gaps and explain what you would change or keep.
```

**Claude Code**

```sh
npx skills add mxfp0/perfectly-aligned -g -a claude-code
```

```text
/perfectly-aligned Check the cards on this page. Fix any drifting
rows in the shared CSS. Preserve intentional differences and show
me the before and after measurements on desktop and phone.
```

<details>
<summary>Manual install or ZIP</summary>

Extract the [skill ZIP](https://github.com/mxfp0/perfectly-aligned/releases/latest/download/perfectly-aligned.zip)
into your agent's skills directory, or copy the whole
[perfectly-aligned](skills/perfectly-aligned) folder there. Keep `SKILL.md`
and `scripts/measure.cjs` together under `perfectly-aligned/`.

- [Codex](https://learn.chatgpt.com/docs/build-skills) uses `~/.agents/skills/` for all projects or `.agents/skills/` in one project.
- [Claude Code](https://code.claude.com/docs/en/skills) uses `~/.claude/skills/` for all projects or `.claude/skills/` in one project.

These commands install and verify the skill for Codex on macOS or Linux.
Run them from the repository root.

```sh
mkdir -p ~/.agents/skills
cp -R skills/perfectly-aligned ~/.agents/skills/
node ~/.agents/skills/perfectly-aligned/scripts/measure.cjs --help
```

</details>

## Try it on a PNG

For a quick tour, unzip the [starter kit](https://github.com/mxfp0/perfectly-aligned/releases/latest/download/perfectly-aligned-starter.zip)
and open `index.html`. The ruler and four before-and-after comparisons work
offline without an agent or Node.js.

To reproduce the measurements yourself, run this from the extracted folder
or repository root. The script writes an annotated PNG, a JSON report and,
with `--html`, an offline inspector.

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/recipes-before.png \
  --mode boxes --pair B1,B3 --html --out example/recipes.guides
```

Open `example/recipes.guides.html`. In **Boxes**, the first and third buttons
are selected. The inspector shows **Top +61 px**. The screenshot was captured
at 2×, so the last button starts 30.5 CSS pixels lower.

Run the same check on the corrected layout.

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/recipes-after.png \
  --mode boxes --pair B1,B3
```

Look for `comparison.delta.top` in the output. It should be **0**.
When trying your own PNG, run `--mode boxes` first. IDs can change between captures.

## More examples

### Which part of the chart does this label describe?

On the [Snapcompact walkthrough](https://zerohops.ai/blog/omp-snapcompact/) at
360 CSS pixels wide, **Tail kept** sat mostly under the striped section marked
for removal. Connecting the labels to their segments kept the actual
30% / 50% / 20% split intact.

| Before | After |
| --- | --- |
| ![Tail kept appears under the cut range.](example/snapcompact-before.png) | ![Markers connect each label to its part of the bar.](example/snapcompact-after.png) |

### Which field owns the email label?

In this [contact form](test/fixtures/contact.png), the label was **7 px** below
the phone input and **29 px** above its own input. The [corrected form](test/fixtures/contact-fixed.png)
keeps a smaller gap within each pair.

| Before · 7 px above, 29 px below | After · 27 px above, 13 px below |
| --- | --- |
| ![The group overlay shows Email address closer to the phone field.](example/contact-measured.png) | ![The same overlay shows Email address closer to the email field.](example/contact-fixed-measured.png) |

```sh
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact.png \
  --mode groups --group 6,7 --html
```

Here `6,7` identifies the email label and input. The agent reads the words,
then compares the gaps inside and outside the pair. A divider or shared
background can settle the question even when another item is closer.

### When should the agent leave a difference alone?

In [this article screenshot](example/zero-hops.png), the header rule and button
start at x = 307. The headline's first visible pixel is at x = 310.
[The guide shows a 3 px offset](example/zero-hops.alignment.png). A letter's
shape can explain it. Check the text box before moving the heading.

## Go deeper

- [How the skill decides what to measure](skills/perfectly-aligned/SKILL.md)
- [Inspector controls, CLI options and JSON fields](docs/measurements.md)
- [Grouping tests](benchmark/coherence/RESULTS.md) and [Sol 6.2 and Luna results on real applications](benchmark/field/RESULTS.md)
- [Build the skill and ZIP](docs/measurements.md#development) or [run the benchmarks](benchmark/README.md)
