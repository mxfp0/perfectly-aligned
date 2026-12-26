<h1 id="perfectly-aligned">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/github-preview-dark.png">
    <img src="assets/github-preview.png" alt="Perfectly Aligned">
  </picture>
</h1>

An agent skill for checking spacing, alignment, and grouping from a single PNG.

[Install](#install) · [10 examples](#more-examples) · [Download demo](https://github.com/mxfp0/perfectly-aligned/releases/latest/download/perfectly-aligned-starter.zip) · [Try it on a PNG](#try-it-on-a-png) · [Measurement guide](docs/measurements.md)

## Install

Choose your agent. The [installer](https://github.com/vercel-labs/skills)
requires Node.js 22.20+ and installs the skill for all projects.
The ZIP works with Node.js 20+.

<details>
<summary><strong>Codex</strong></summary>

```sh
npx skills add mxfp0/perfectly-aligned -g -a codex
```

Start a new Codex session, attach a PNG, and try this prompt.

```text
$perfectly-aligned Review the attached screenshot. Which labels or
buttons could someone associate with the wrong item? Measure those
gaps and explain what you would change or keep.
```

</details>

<details>
<summary><strong>Claude Code</strong></summary>

```sh
npx skills add mxfp0/perfectly-aligned -g -a claude-code
```

Start Claude Code in your project and point it to the page you want to check.

```text
/perfectly-aligned Check the cards on this page. Fix any drifting
rows in the shared CSS. Preserve intentional differences and show
me the before and after measurements on desktop and phone.
```

</details>

<details>
<summary><strong>Oh My Pi (omp)</strong></summary>

Use the `universal` target. Oh My Pi reads skills from the
[shared skills directory](https://omp.sh/docs/skills) at `~/.agents/skills/`.

```sh
npx skills add mxfp0/perfectly-aligned -g -a universal
```

Start `omp` in your project. Replace `form.png` with the path to your screenshot.

```text
/skill:perfectly-aligned Review form.png. Can you tell which field
each error message belongs to? Measure the gaps and flag any
message that looks closer to the wrong field.
```

</details>

<details>
<summary><strong>OpenCode</strong></summary>

```sh
npx skills add mxfp0/perfectly-aligned -g -a opencode
```

Start a new session and attach desktop and phone screenshots. Type
`@perfectly-aligned` to [select the skill](https://opencode.ai/docs/skills/#loading).

```text
@perfectly-aligned Compare the desktop and phone screenshots.
Which labels look disconnected from their controls when the layout
wraps? Measure the gaps and suggest the smallest fix.
```

</details>

<details>
<summary><strong>Manual install or ZIP</strong></summary>

Extract the [skill ZIP](https://github.com/mxfp0/perfectly-aligned/releases/latest/download/perfectly-aligned.zip)
into your agent's skills directory, or copy the whole
[perfectly-aligned](skills/perfectly-aligned) folder there. Keep `SKILL.md`
and `scripts/measure.cjs` together under `perfectly-aligned/`.

- [Codex](https://learn.chatgpt.com/docs/build-skills) uses `~/.agents/skills/` for all projects or `.agents/skills/` in one project.
- [Claude Code](https://code.claude.com/docs/en/skills) uses `~/.claude/skills/` for all projects or `.claude/skills/` in one project.
- [Oh My Pi](https://omp.sh/docs/skills) uses `~/.omp/agent/skills/` for all projects or `.omp/skills/` in one project.
- [OpenCode](https://opencode.ai/docs/skills/) uses `~/.config/opencode/skills/` for all projects or `.opencode/skills/` in one project.

Codex, Oh My Pi, and OpenCode share `~/.agents/skills/`. To install there
on macOS or Linux, run these commands from the repository root.

```sh
mkdir -p ~/.agents/skills
cp -R skills/perfectly-aligned ~/.agents/skills/
node ~/.agents/skills/perfectly-aligned/scripts/measure.cjs --help
```

</details>

## More examples

The Zero Hops screenshots come from a site review. The other examples are
controlled layouts. [Try all 10 cases offline](https://github.com/mxfp0/perfectly-aligned/releases/latest/download/perfectly-aligned-starter.zip)
or expand the steps below each measurement and run them from the repository root.

**Check the geometry** · [Card buttons](#three-cards-one-row-of-buttons) · [Bar lengths](#the-faster-result-had-the-shorter-bar) · [Row drift](#one-gap-moved-three-cards) · [Status dots](#the-dot-that-almost-lined-up) · [Card padding](#the-button-that-hugged-the-bottom)

**Check what belongs together** · [Tab counts](#which-tab-has-12-requests) · [Chart labels](#which-part-of-the-chart-does-this-label-describe) · [Form fields](#which-field-owns-the-email-label) · [Mobile menu](#two-recipes-links-competing-for-attention) · [Optical alignment](#when-should-the-agent-leave-a-difference-alone)

### Three cards, one row of buttons

At 960 CSS pixels wide, each [Zero Hops recipe card](https://zerohops.ai/recipes/)
sized its rows independently. Sharing rows brought the difference between
button tops from **30.5 CSS pixels to zero**. The descriptions still wrap and
the first card keeps its extra link.

![Three Zero Hops recipe buttons. Their top edges start at 770, 820 and 831 image pixels before the fix and all at 816 afterwards.](example/recipes-comparison.png)

See the cards [before](example/recipes-before.png) and [after](example/recipes-after.png)
or [measure the buttons yourself](#try-it-on-a-png).

### The faster result had the shorter bar

On the [Zero Hops speed chart](https://zerohops.ai/blog/muse-glimmer-rtx-5090/),
**320.49 tokens per second looked slower than 314.15**. Extra padding left the
first bar less room to grow. Giving both tracks the same width restored the
correct ranking without changing the data.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/speed-phone.png">
  <img src="example/gallery/speed.png" alt="The faster bar grows from 186 to 194 image pixels. The slower bar stays at 190.">
</picture>

<details>
<summary>Measure both tracks</summary>

In the [original](example/speed-before.png) and [corrected](example/speed-after.png)
phone captures, look at the **Code** row. The comparison above stacks its
two bars so they share a starting edge.

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/speed-before.png --mode boxes --html
node skills/perfectly-aligned/scripts/measure.cjs example/speed-after.png --mode boxes --html
```

Subtract `left` from `right` for boxes `B3` and `B4`. The tracks measure
**232 and 242 image pixels** before, **242 and 242** after. To check the
colored fills, drag across each one in the inspector with snapping off.

</details>

### One gap moved three cards

The first card matches the reference. The next three drift down by **6, 12
and 18 CSS pixels**. Each gap adds 6 px. Changing the stack gap from 24 to
18 px fixes all three cards at once.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/dispatch-phone.png">
  <img src="example/gallery/dispatch.png" alt="The four cards start 0, 6, 12 and 18 CSS pixels below their reference positions.">
</picture>

<details>
<summary>Trace the drift from the first card to the last</summary>

Compare the [starting layout](example/dispatch-before.png) with the
[reference](example/dispatch-after.png) at the same scale.

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/dispatch-before.png --mode boxes --pair B1,B10
node skills/perfectly-aligned/scripts/measure.cjs example/dispatch-after.png --mode boxes --pair B1,B10
```

`comparison.delta.top` measures **698 vs 662 image pixels**. Divide the
36 px difference by the 2× capture scale, then by three gaps. The third
card is 1 CSS pixel taller than the others in **both** captures, so leave
its height alone.

</details>

### The dot that almost lined up

The avatars are staggered. Compare the bottom of each dot with the bottom
of its own avatar. The middle dot ends **5 px below** that line. The other
four end **2 px above** it. Move just the middle dot up 7 px.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/presence-phone.png">
  <img src="example/gallery/presence.png" alt="Each dashed line marks one avatar’s bottom edge. Only A’s dot moves, from 5 px below that line to 2 px above it.">
</picture>

<details>
<summary>Compare each dot with its own avatar</summary>

Read `comparison.delta.bottom` in the [original](benchmark/examples/7afb1591.png)
and [corrected capture](example/presence-after.png). The second report also
gives all four insets because the dot now fits inside the avatar’s bounding box.

```sh
node skills/perfectly-aligned/scripts/measure.cjs benchmark/examples/7afb1591.png --mode boxes --pair B2,B8
node skills/perfectly-aligned/scripts/measure.cjs example/presence-after.png --mode boxes --pair B2,B7
```

</details>

### The button that hugged the bottom

The **View files** button sits **5 px** above the bottom of the Sydney card
and **16 px** above the bottom of Lisbon’s. Moving Sydney’s button up 11 px
restores the same inset on both cards.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/insets-phone.png">
  <img src="example/gallery/insets.png" alt="Sydney’s button moves up 11 px to match the 16 px bottom inset in Lisbon.">
</picture>

<details>
<summary>Measure padding inside a card</summary>

Pair the Sydney card with its button and read `comparison.insets.bottom`.
The button ID changes between the [original](example/insets-before.png)
and the [corrected layout](example/insets-after.png).

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/insets-before.png --mode boxes --pair B2,B7
node skills/perfectly-aligned/scripts/measure.cjs example/insets-after.png --mode boxes --pair B2,B6
```

</details>

### Which tab has 12 requests?

**12 requests** sits closer to **Checked out**, but it counts items in
**Hold queue**. A shared background makes that clear without moving a single label.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/library-phone.png">
  <img src="example/gallery/library.png" alt="The same three labels appear twice. A green background groups 12 requests with Hold queue the second time.">
</picture>

<details>
<summary>Test what proximity alone would suggest</summary>

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/library-before.png \
  --focus 45,395,675,490 --mode groups --group 2,3
```

The count is **38 image pixels** from the text on its left and **51** from
the text on its right. The nearer tab is the wrong one. In the second
capture, focus inside the green area to measure its two labels separately.

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/library-after.png \
  --focus 265,411,646,477 --mode groups --group 1,2
```

The inside gap in `groups[0].inside[0].px` is still 51. Compare the [original](example/library-before.png)
with the [grouped version](example/library-after.png) or read the [grouping study](benchmark/coherence/RESULTS.md).

</details>

### Which part of the chart does this label describe?

At 360 CSS pixels wide, **Tail kept** [sat under the striped section](example/snapcompact-before.png)
marked for removal in the [Snapcompact walkthrough](https://zerohops.ai/blog/omp-snapcompact/).
[Connecting each label to its segment](example/snapcompact-after.png) preserved
the 30% / 50% / 20% split.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/snapcompact-phone.png">
  <img src="example/gallery/snapcompact.png" alt="At first, Tail kept appears under the cut range. Markers now connect each label to its part of the bar.">
</picture>

### Which field owns the email label?

In this [contact form](test/fixtures/contact.png), the label was **7 px** below
the phone input and **29 px** above its own input. The [corrected form](test/fixtures/contact-fixed.png)
keeps a smaller gap within each pair.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/contact-phone.png">
  <img src="example/gallery/contact.png" alt="The email label moves from 7 px below the phone input and 29 px above its own field to 27 px below and 13 px above.">
</picture>

<details>
<summary>Measure the gaps on both sides of the label</summary>

```sh
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact.png \
  --mode groups --group 6,7 --html
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact-fixed.png \
  --mode groups --group 6,7 --html
```

Regions 6 and 7 are the email label and its input. Compare the inside and
outside gaps in `groupContext`.

</details>

### Two Recipes links competing for attention

On a small phone, the bright **Browse recipes** button [peeked out](example/menu-before.png)
from behind the open [Zero Hops](https://zerohops.ai/) menu. [Dimming the page](example/menu-after.png)
keeps the active menu in focus. Neither link needs to move.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/menu-phone.png">
  <img src="example/gallery/menu.png" alt="Before, a bright Browse recipes button peeks out below the open menu. After, the menu stays bright and the button is dimmed.">
</picture>

### When should the agent leave a difference alone?

In this [Zero Hops screenshot](example/zero-hops.png), the header rule and
button start at x = 307. The first visible pixel of the W sits **3 px**
farther right. If the heading’s text box already starts at x = 307, leave
it there. The gap may come from the shape of the W.

![The Zero Hops article with snapped guides. The header rule and button start at x = 307, while the W in the headline starts at x = 310.](example/zero-hops.alignment.png)

<details>
<summary>Snap to a shared edge</summary>

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/zero-hops.png \
  --mode guides --snap 310,206 --html
```

The guide snaps to x = 307 and keeps the original +3 px offset in the report.

</details>

## Try it on a PNG

Unzip the [starter kit](https://github.com/mxfp0/perfectly-aligned/releases/latest/download/perfectly-aligned-starter.zip)
and open `index.html`. Choose a case to inspect its measurements or compare
the phone and desktop layouts. All 10 examples work offline without an
agent or Node.js.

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

## Go deeper

- [How the skill decides what to measure](skills/perfectly-aligned/SKILL.md)
- [Inspector controls, CLI options and JSON fields](docs/measurements.md)
- [Grouping tests](benchmark/coherence/RESULTS.md) and [Sol 6.2 and Luna results on real applications](benchmark/field/RESULTS.md)
- [Build the skill and ZIP](docs/measurements.md#development) or [run the benchmarks](benchmark/README.md)
