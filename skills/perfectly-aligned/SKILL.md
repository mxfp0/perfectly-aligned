---
name: perfectly-aligned
description: Review or fix visual hierarchy, grouping, alignment and spacing in a rendered UI. Use when related content feels disconnected, unrelated items look grouped, controls or baselines drift, or a page must match a screenshot. Skip source formatting and nonvisual work.
---

# Perfectly Aligned

Make it easy to tell what belongs together, what to compare and where to act. A gap is evidence about a relationship. It has no ideal size in isolation.

## Read the page first

1. **Identify the task.** What is someone trying to read, compare or do? For a design review, look for a relationship they could misread. For an explicit reference match, measure the requested differences separately. A pixel mismatch alone says nothing about usability.
2. **Name the units.** Read the original before adding guides. Which field owns this hint? Which action owns this shortcut? What else might it appear to belong to? Follow reading order, including RTL. A note above its own heading can read as the end of the previous section, even when it is closer to its heading.
3. **Look for competing cues.** Shared backgrounds, enclosures, dividers and connectors can make membership clear even when a different item is closer. Type, contrast and indentation convey levels. Similar styling suggests peers. Check whether these cues support the same reading.
4. **Compare like relationships.** Compare label to field across fields, or action to action across rows. Separate internal spacing from the break to the next unit. Equal gaps can flatten a hierarchy. Unequal gaps can express it. Preserve clear groupings, deliberate emphasis, nesting and optical adjustments.

For example, “Account” and “Tools only” identify a task and its setup. A mismatch and its explanation form another unit. Give the next section its own break. An even rhythm could make the setup look like the cause of the mismatch.

## Measure the uncertain relationship

Use a supplied PNG or capture the intended viewport after fonts and layout settle. Resolve `<skill-dir>` to the directory containing this file. The script runs from any directory with Node.js 20+ and no install or network.

```sh
node "<skill-dir>/scripts/measure.cjs" screenshot.png --mode groups
```

Read stdout and open `files.png` beside the original. Each run uses a new temporary directory. For dense layouts, inspect the full report at `files.json` or pass `--full`.

| Question | Measurement |
| --- | --- |
| What did the script detect? | `--mode ids` shows numbered regions. `--mode boxes` shows controls, nested surfaces and tracks with B IDs. Validate the boundaries. |
| Did a panel merge into one region? | Use `--focus left,top,right,bottom --mode ids` with integer coordinates just inside its border. Include the detail and both possible owners. Keep the same focus when measuring the new IDs. Coordinates stay relative to the original image. |
| Is the suggested group right? | Use `--group 1,2 --group 3,4` to specify disjoint region IDs from this capture. Replace the example IDs with the ones you checked. |
| Is a boundary clear? | In `groupContext`, compare `inside.px` with `outside.px` on the same axis. Check `evidence.divider` or `evidence.surface` against the original. |
| Do these peers line up? | `--mode guides` shows repeated edges. `--pair 2,5`, `--pair G1,G2` or `--pair B3,B5` compares the second item with the first. Read `insets` for a nested pair. |
| Where is the nearest guide? | `--snap 310,206` reports nearby guides within 8 image pixels per axis. The unsnapped coordinate stays unchanged. |
| Need a manual check? | `--html` adds an offline ruler. `--mode grid --grid 32` shows a regular grid. `--out /path/to/prefix` replaces files at that prefix. |

A G ID represents a whole group. `groupContext` uses the adjacent member at each unambiguous end of a row or column. `groupGaps` uses whole bounds. `closerOutside` highlights a nearer neighbor. Check all three against the original. If the detector misses an edge or joins unrelated text, use the ruler or DOM. Never infer a missing boundary from an empty report.

## Decide and verify

- **Keep** a clear relationship. If evidence conflicts, identify the competing interpretations and check the component structure, content or other states. Avoid guessing a pixel fix.
- **Change** the smallest shared rule that clarifies the relationship. If a note looks attached to the wrong field, bring it nearer its own field or separate the groups. When the copy itself is misplaced, move it with its owner. Preserve distinct sections and comfortable hit areas. No universal spacing ratio applies.
- **Check the numbers.** Coordinates are original image pixels from the top left. Right and bottom are exclusive. Divide by the capture scale for CSS pixels. A guide offset is observed minus guide. Move an edge by desired minus current. For a child inset, reverse that sign on right and bottom. Check signed `delta` for overlapping badges. In `labelGaps` compare `px` and `topToTop` to distinguish glyphs from line boxes.
- **Verify the reading.** Revisit every affected group, including those without automatic suggestions. Rerender at the same viewport and scale, reidentify IDs, then check wrapping and narrow widths. Inspect the clean result. Report what belongs together, what evidence supports the decision and what changed or was deliberately preserved.
