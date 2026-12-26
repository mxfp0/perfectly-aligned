# Measuring screenshots

[Install Perfectly Aligned](../README.md#install) · [Skill instructions](../skills/perfectly-aligned/SKILL.md) · [Development](#development)

## Open a screenshot

Run the shipped script directly from the repository root with Node.js 20 or later.

```sh
node skills/perfectly-aligned/scripts/measure.cjs example/zero-hops.png --html --out example/zero-hops.guides
```

Open `example/zero-hops.guides.html` to try the inspector. Use **Spacing** to
compare two elements, **Groups** to compare related units, **Boxes** for nested
controls, **Guides** to pin a shared edge, **IDs** to find region numbers, and
**Grid** for a regular ruler. Drag to measure. Hold Alt or Option
to bypass snapping. Escape clears a measurement. Drop or paste another
screenshot to inspect it offline.

## Commands and output

The command prints compact JSON with paths to the annotated PNG and full
report (including a `truncated` object when any list in the summary was sliced
and all non-zero `guides[].offsets`). By default these go into a new temporary
directory. Reusing an explicit output prefix replaces its generated files.

| Option | What it measures |
| --- | --- |
| `--mode spacing` | Selected margins and gaps, the default |
| `--mode groups` | Suggested groups and a comparison of the gaps on either side of each clear boundary |
| `--group 7,9,10 --group 12,13` | Specify groups using region IDs. This replaces all suggestions for the run |
| `--mode guides` | Projected edges and visible offsets |
| `--mode ids` | Numbered regions for the current capture |
| `--focus 35,195,536,420` | Detect only within this rectangle, given as left, top, right, bottom in original image pixels |
| `--mode boxes` | Flat fills and borders, including nested controls and handles on tracks |
| `--pair B3,B5` | The four insets for a nested pair, or gaps and offsets for peers |
| `--pair 7,9` or `--pair G2,11` | Gaps and signed differences between any two regions or groups |
| `--snap 310,206` | Nearest supported guide on each axis within 8 px (in `guides` or `boxes` mode) |
| `--mode grid --grid 32` | A regular 32 px grid. Use `--grid 0` to hide the grid in Spacing |
| `--full` | Complete geometry on stdout, including individual text lines |
| `--html` | An offline inspector with the screenshot embedded |
| `--version` | Print the tool version |

## Check grouping before changing spacing

The [skill](../skills/perfectly-aligned/SKILL.md) asks agents to identify which
elements belong together, then compare equivalent relationships. A shared
panel, connector or explicit label association can outweigh proximity.
These checks are built in and require no other skills.

For example, “Account” and “Tools only” describe the task and setup. A
mismatch message and its explanation form another unit. Putting all four
lines the same distance apart can make the setup look like the cause of the
mismatch. Group the setup with the title and the explanation with the result.
If a boundary already makes that reading clear, keep it.

**Reference matching is a separate task.** Exact distances matter when a user
asks for a specific reference. When reviewing a design, a spacing difference
needs a reason to change, such as a hint that appears to belong to the wrong
field.

The skill turns a few [Laws of UX](https://lawsofux.com/) into checks an agent
can apply without installing a second skill.

| Principle | Question for the agent | Evidence to inspect |
| --- | --- | --- |
| Chunking and mental models | What will the reader take as one unit? | Task, wording, heading order and indentation |
| Proximity | Is there another plausible owner? | Compare the two gaps on the same axis |
| Common region and connectedness | Does a visible cue already resolve the ambiguity? | Inspect the original for a container, rule or connector |
| Similarity | Should these items follow the same rule? | Compare equivalent roles across rows or sections |
| Fitts's law | Would a tighter group make actions harder to use? | Check actual hit areas and nearby controls at narrow widths |

The detector uses alignment, local whitespace and repeated shapes to suggest
rows, stacks and label-like pairs. A thin divider interrupts grouping.
Inspect the clean screenshot or DOM before accepting a suggestion. The
detector cannot infer the meaning of text. Use **IDs** and repeat `--group`
to supply your own disjoint sets of regions.

```sh
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact.png --mode groups --html
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact.png --group 6,7
```

In the [contact form](../test/fixtures/contact.png), the email label sits
**7 px** from the preceding input and **29 px** from its own. In the
[corrected example](../test/fixtures/contact-fixed.png) those distances are
**27 px** and **13 px**. The layout keeps a larger break between fields.

If a panel merges with its contents, choose a rectangle just inside the panel
using the original image or `--mode boxes`. Include both possible owners.
The detector estimates the local background. Output stays on the original
screenshot and the coordinates keep the original origin. Recheck IDs whenever
the rectangle changes. On the same form the email pair becomes 3 and 4.

```sh
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact.png --focus 35,195,536,420 --mode ids
node skills/perfectly-aligned/scripts/measure.cjs test/fixtures/contact.png --focus 35,195,536,420 --group 3,4
```

- `groups[].members` lists the original region IDs. `inside` records gaps
  within the group. Amber numbers show these gaps for short rows or stacks.
- `groupContext` appears with `--mode groups` or `--group`. Compare the
  adjacent internal gap with the first outside neighbor on the same axis.
  `before` means above or to the left. `after` means below or to the right.
  `evidence.divider` and `evidence.surface` identify a possible rule or
  enclosure. Check the original for cues the script missed. Ambiguous or
  obstructed edges may have no entry. The full JSON includes all observations.
- `groupGaps` measures neighboring outer bounds. A G-prefixed ID denotes
  a whole group. Numbers denote individual regions.
- `closerOutside` records a closer neighbor on the same axis outside a
  group. Violet marks draw attention to larger differences where space
  permits. Check the relationship before treating it as a layout problem.

## Inspect nested controls

A panel and its controls can merge into one foreground region. The independent
`boxes` pass looks for flat fills and thin borders. In **Boxes**, select a card
and its button to inspect the four insets. A B-prefixed ID refers to a box.
Use any combination of region, box or group IDs with `--pair`. IDs apply only
to the current screenshot.

For repeated fields, check `labelGaps` in the full JSON. Compare `px` (visible
gap) with `topToTop` (distance between top edges). If the ink height is the
only difference, verify the CSS line boxes before moving a label.

## How to read the result

On the [example screenshot](../example/zero-hops.png), the header rule and button
start at **x = 307**. The first visible headline pixel is at **x = 310**.
Snapping to the shared guide preserves the **+3 px** difference. The headline
ends at y = 500 and the byline begins at y = 520, giving a **20 px** gap.

Bounds are in image pixels from the top left. Right and bottom are exclusive.
The detector estimates the background, splits along whitespace and groups
text lines. It clusters matching edges within 4 px and chooses a divider or
an observed median. Gaps use the original bounds. Both the PNG and inspector
use an embedded [DejaVu Sans Mono Bold](../src/fonts/LICENSE) subset for labels.
The JSON keeps the exact numbers available at any display size.

Text bearings, shadows, gradients and overlapping content can affect visible
bounds. Confirm a suspected layout error against the DOM or repeated elements
and account for capture scale before changing CSS. The skill includes
[guidance for measuring again after a fix](../skills/perfectly-aligned/SKILL.md).

When matching a reference, compare the first and last repeated items.
If the first card matches and each later card drifts another 6 px, inspect
the gap or card height. If every card has the same offset, check the parent
inset first. At 2× capture scale, a 10 image pixel shift means 5 CSS pixels.

## Development

See the [Sol 6.2 results](../benchmark/RESULTS.md) and
[benchmark instructions](../benchmark/README.md) for the screenshot generator,
blinded trials and regression checks.

```sh
bun install --frozen-lockfile
bunx playwright-core install chromium
bun run check
bun run build:skill
bun test
bun run demo
```

Edit the TypeScript in `src/`. Commit the rebuilt `scripts/measure.cjs` with
source changes so the skill works on its own. `bun run build:skill --check`
checks that the bundle is current. For JPEG or WebP inputs, use the inspector or
the optional Sharp-based development CLI, `bun run measure screenshot.webp`.
