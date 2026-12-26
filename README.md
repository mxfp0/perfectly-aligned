<h1 id="perfectly-aligned">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/github-preview-dark.png">
    <img src="assets/github-preview.png" alt="Perfectly Aligned">
  </picture>
</h1>

Coding agents eyeball screenshots and guess pixel offsets. Perfectly Aligned measures exact edges, gaps, nested box insets, and visual groups from any PNG, and outputs JSON plus an offline HTML inspector. It runs locally with Node.js 20+ and no dependencies.

[Install](#install) · [Examples](#examples) · [Try it locally](#try-it-locally) · [Measurement guide](docs/measurements.md)

![Three Zero Hops recipe buttons. Their top edges start at 770, 820 and 831 image pixels before the fix and all at 816 afterwards.](example/recipes-comparison.png)

At 960 CSS pixels wide, each [Zero Hops recipe card](https://zerohops.ai/recipes/) sized its rows independently, leaving the buttons 61 image pixels (30.5 CSS px) apart. Sharing rows brought `comparison.delta.top` to `0` while keeping the wrapped descriptions and extra link on the first card ([before](example/recipes-before.png) · [after](example/recipes-after.png) · [reproduce](#try-it-locally)).

## Install

Choose your agent. The [installer](https://github.com/vercel-labs/skills) requires Node.js 22.20+ and installs the skill globally. Manual install from this repository works with Node.js 20+.

<details>
<summary><strong>Codex</strong></summary>

```sh
npx skills add mxfp0/perfectly-aligned -g -a codex
```

Start a new Codex session, attach a PNG, and try this prompt:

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

Start Claude Code in your project and point it to the page you want to check:

```text
/perfectly-aligned Check the cards on this page. Fix any drifting
rows in the shared CSS. Preserve intentional differences and show
me the before and after measurements on desktop and phone.
```

</details>

<details>
<summary><strong>Oh My Pi (omp)</strong></summary>

Use the `universal` target. Oh My Pi reads skills from `~/.agents/skills/` ([docs](https://omp.sh/docs/skills)).

```sh
npx skills add mxfp0/perfectly-aligned -g -a universal
```

Start `omp` in your project and replace `form.png` with your screenshot path:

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

Start a new session, attach desktop and phone screenshots, and type `@perfectly-aligned` ([docs](https://opencode.ai/docs/skills/#loading)):

```text
@perfectly-aligned Compare the desktop and phone screenshots.
Which labels look disconnected from their controls when the layout
wraps? Measure the gaps and suggest the smallest fix.
```

</details>

<details>
<summary><strong>Manual install from source</strong></summary>

Clone this repository and copy [skills/perfectly-aligned](skills/perfectly-aligned) into your agent's skills directory. Keep `SKILL.md` and `scripts/measure.cjs` together under `perfectly-aligned/`. You can inspect the TypeScript source in [src/](src) and verify that `scripts/measure.cjs` matches it with `bun run build:skill --check`.

- [Codex](https://learn.chatgpt.com/docs/build-skills): `~/.agents/skills/` (global) or `.agents/skills/` (project)
- [Claude Code](https://code.claude.com/docs/en/skills): `~/.claude/skills/` (global) or `.claude/skills/` (project)
- [Oh My Pi](https://omp.sh/docs/skills): `~/.omp/agent/skills/` (global) or `.omp/skills/` (project)
- [OpenCode](https://opencode.ai/docs/skills/): `~/.config/opencode/skills/` (global) or `.opencode/skills/` (project)

Codex, Oh My Pi, and OpenCode share `~/.agents/skills/`. From the repository root on macOS or Linux:

```sh
mkdir -p ~/.agents/skills
cp -R skills/perfectly-aligned ~/.agents/skills/
node ~/.agents/skills/perfectly-aligned/scripts/measure.cjs --help
```

</details>

## Examples

The Zero Hops captures come from a real site review; the other cases are controlled layouts. Every measurement below can be reproduced from the repository root.

### The faster result had the shorter bar

On the [Zero Hops speed chart](https://zerohops.ai/blog/muse-glimmer-rtx-5090/), 320.49 tokens/s looked slower than 314.15 because extra padding gave the first bar a narrower track (232 vs 242 image pixels). Matching both tracks restored the ranking without touching the data.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/speed-phone.png">
  <img src="example/gallery/speed.png" alt="The faster bar grows from 186 to 194 image pixels. The slower bar stays at 190.">
</picture>

<details>
<summary>Measure both tracks</summary>

In the [original](example/speed-before.png) and [corrected](example/speed-after.png) phone captures, look at the Code row:

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/speed-before.png --mode boxes --html
node skills/perfectly-aligned/scripts/measure.cjs example/speed-after.png --mode boxes --html
```

Subtract `left` from `right` for `B3` and `B4`: 232 and 242 image pixels before, 242 and 242 after. Drag across each colored fill in the inspector with snapping off to verify the fills.

</details>

### Which tab has 12 requests?

"12 requests" sits 38 image pixels from "Checked out" and 51 from "Hold queue", even though it counts items in Hold queue. A shared background fixes the reading without moving any label.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/library-phone.png">
  <img src="example/gallery/library.png" alt="The same three labels appear twice. A green background groups 12 requests with Hold queue the second time.">
</picture>

<details>
<summary>Test proximity vs grouping</summary>

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/library-before.png \
  --focus 45,395,675,490 --mode groups --group 2,3
```

The nearer tab is the wrong owner (38 px vs 51 px). Focus inside the green region in the second capture to measure its two labels separately:

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/library-after.png \
  --focus 265,411,646,477 --mode groups --group 1,2
```

`groups[0].inside[0].px` stays 51. Compare the [original](example/library-before.png) and [grouped](example/library-after.png) captures, or read the [grouping study](benchmark/coherence/RESULTS.md).

</details>

### Knowing when to leave a difference alone

In this [Zero Hops article](example/zero-hops.png), the header rule and button start at `x = 307`, while the first visible pixel of the W sits 3 px right at `x = 310`. If the heading box already starts at `x = 307`, leave it there; the 3 px gap comes from the shape of the W.

![The Zero Hops article with snapped guides. The header rule and button start at x = 307, while the W in the headline starts at x = 310.](example/zero-hops.alignment.png)

<details>
<summary>Snap to a shared edge</summary>

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/zero-hops.png \
  --mode guides --snap 310,206 --html
```

The guide snaps to `x = 307` and keeps the original `+3` px offset in the report.

</details>

<details>
<summary><strong>6 more examples</strong> (row drift, status dots, card padding, chart labels, form fields, mobile menu)</summary>

#### One gap moved three cards

The first card matches the reference, while the next three drift down by 6, 12, and 18 CSS pixels. Changing the stack gap from 24 to 18 px fixes all three at once.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/dispatch-phone.png">
  <img src="example/gallery/dispatch.png" alt="The four cards start 0, 6, 12 and 18 CSS pixels below their reference positions.">
</picture>

Compare the [starting layout](example/dispatch-before.png) with the [reference](example/dispatch-after.png):

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/dispatch-before.png --mode boxes --pair B1,B10
node skills/perfectly-aligned/scripts/measure.cjs example/dispatch-after.png --mode boxes --pair B1,B10
```

`comparison.delta.top` is 698 vs 662 image pixels. Divide the 36 px difference by the 2× scale, then by three gaps. The third card is 1 CSS px taller in both captures, so leave its height alone.

#### The dot that almost lined up

The avatars are staggered, so each dot has to be checked against its own avatar. The middle dot ends 5 px below its avatar's bottom edge; the other four end 2 px above theirs. Move only the middle dot up 7 px.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/presence-phone.png">
  <img src="example/gallery/presence.png" alt="Each dashed line marks one avatar's bottom edge. Only A's dot moves, from 5 px below that line to 2 px above it.">
</picture>

Read `comparison.delta.bottom` in the [original](benchmark/examples/7afb1591.png) and [corrected](example/presence-after.png) captures:

```sh
node skills/perfectly-aligned/scripts/measure.cjs benchmark/examples/7afb1591.png --mode boxes --pair B2,B8
node skills/perfectly-aligned/scripts/measure.cjs example/presence-after.png --mode boxes --pair B2,B7
```

#### The button that hugged the bottom

The View files button sits 5 px above the bottom of the Sydney card and 16 px above the bottom of Lisbon's. Moving Sydney's button up 11 px matches both insets.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/insets-phone.png">
  <img src="example/gallery/insets.png" alt="Sydney's button moves up 11 px to match the 16 px bottom inset in Lisbon.">
</picture>

Pair the Sydney card with its button and read `comparison.insets.bottom` in the [original](example/insets-before.png) and [corrected](example/insets-after.png) captures:

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/insets-before.png --mode boxes --pair B2,B7
node skills/perfectly-aligned/scripts/measure.cjs example/insets-after.png --mode boxes --pair B2,B6
```

#### Which part of the chart does this label describe?

At 360 CSS pixels wide, Tail kept [sat under the striped cut range](example/snapcompact-before.png) in the [Snapcompact walkthrough](https://zerohops.ai/blog/omp-snapcompact/). [Connecting each label to its segment](example/snapcompact-after.png) kept the 30% / 50% / 20% split readable.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/snapcompact-phone.png">
  <img src="example/gallery/snapcompact.png" alt="At first, Tail kept appears under the cut range. Markers now connect each label to its part of the bar.">
</picture>

#### Which field owns the email label?

In this [contact form](test/fixtures/contact.png), the email label sat 7 px below the phone input and 29 px above its own input. The [corrected form](test/fixtures/contact-fixed.png) puts a smaller gap inside each pair (27 px below, 13 px above).

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/contact-phone.png">
  <img src="example/gallery/contact.png" alt="The email label moves from 7 px below the phone input and 29 px above its own field to 27 px below and 13 px above.">
</picture>

```sh
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact.png \
  --mode groups --group 6,7 --html
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact-fixed.png \
  --mode groups --group 6,7 --html
```

Compare the inside and outside gaps for regions 6 and 7 in `groupContext`.

#### Two Recipes links competing for attention

On a small phone, the bright Browse recipes button [peeked out](example/menu-before.png) behind the open [Zero Hops](https://zerohops.ai/) menu. [Dimming the page](example/menu-after.png) keeps focus on the open menu without moving either link.

<picture>
  <source media="(max-width: 680px)" srcset="example/gallery/menu-phone.png">
  <img src="example/gallery/menu.png" alt="Before, a bright Browse recipes button peeks out below the open menu. After, the menu stays bright and the button is dimmed.">
</picture>

</details>

## Try it locally

Clone the repository and run the script with Node.js 20+ (no package install needed). It writes an annotated PNG, a JSON report, and an offline HTML inspector when `--html` is set.

```sh
git clone https://github.com/mxfp0/perfectly-aligned.git
cd perfectly-aligned
node skills/perfectly-aligned/scripts/measure.cjs example/recipes-before.png \
  --mode boxes --pair B1,B3 --html --out example/recipes.guides
```

Open `example/recipes.guides.html`. In Boxes mode, the first and third buttons are selected and report `Top +61 px` (30.5 CSS px at 2× capture scale). Run the same check on the fixed layout:

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/recipes-after.png \
  --mode boxes --pair B1,B3
```

`comparison.delta.top` is now `0`. On your own PNGs, run `--mode boxes` first because IDs can change between captures.

## Go deeper

- [How the skill decides what to measure](skills/perfectly-aligned/SKILL.md)
- [Inspector controls, CLI options, and JSON fields](docs/measurements.md)
- [Grouping tests](benchmark/coherence/RESULTS.md) and [Sol 6.2 and Luna results on real applications](benchmark/field/RESULTS.md)
- [Build from source](docs/measurements.md#development) or [run the benchmarks](benchmark/README.md)
