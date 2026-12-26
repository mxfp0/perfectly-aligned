# Perfectly Aligned · Sol 6.2 benchmark

For the later evaluation on six applications with Sol and Luna, see the
[field results](field/RESULTS.md). The scores below cover the original study.

**Keep v4 for its measurements.** On 176 unseen layered layouts, the tool
recovered the intended relationship on **164** screens, up from **79** in v3.
That is 85 gains and zero losses. Sol answered all 24 sampled tasks correctly
with each version and by eye. An improvement in agent accuracy remains unproven.

We ran **141 fresh Sol 6.2 sessions** in two separate studies. The first
used 110 sessions for guided measurement. The [CSS study](#css-repairs) used
31 more to test whether agents could find the changes, make them and verify
their work. The screens, prompts and success criteria differ.

## What went wrong

Sol chose the right element in every case. These four corrections were wrong.
Each screenshot links to the original input. Directions are in image pixels.

| Screen | Run | Sol proposed | Correct move | What the agent needed to check |
| --- | --- | --- | --- | --- |
| [Shipping form](examples/83ca97e6.png) | S1 dev · v0 | Down 2 | Down 1 | The third label gap was 16 px. The other three were 15. |
| [Gallery](examples/84ee4335.png) | S2 dev · v0 | Down 4 | Up 4 | The first button needed 40 px below it. Moving down would reduce 36 to 32. |
| [Staggered avatars](examples/7afb1591.png) | S1 confirmation · v0 | Down 1 | Up 7 | Dot 3's center was 3 px above its own avatar bottom. The others were 10 px above theirs. |
| [Activity dots](examples/9c8694fe.png) | S3 dev · v2 | Right 7 | Left 7 | The first dot needed 14 px on its right. Moving right would reduce 7 to zero. |

In two cases the agent reported **every distance correctly** and still
reversed the fix. v4 asks the agent to recompute the gap after applying the
move. At right and bottom edges, the corrective delta is `current − desired`.
[Regression tests](../test/feedback.test.ts) check the measurements on all four
screens. They cannot guarantee what a future agent will decide.

## How feedback changed the skill

- **v1** exposed nested cards, fields and buttons as individually measurable
  boxes. Sol had reported panels collapsing into a single region.
- **v2** separated handles from rails, improved outlines on gradients and added
  insets, label gaps and top-to-top distances to distinguish ink from layout.
- **v3** filtered letter shapes. Unmatched small boxes fell from 159 to zero
  on S1 and S2 development screens. It also lost ten avatar cases on unseen
  S1 screens. Six of nine v3 comments there mentioned avatars or status dots.
- **v4** checks partial edges, circular rims and progress tracks. It explains
  how to compare an overlapping badge with its own parent. On unseen S3
  screens, unmatched small boxes fell from 28 to five compared with v3.
  Sol left five comments in 24 tasks, down from 12. Comments were optional
  and covered image ambiguity as well as tool limitations.

## Agent answers

Each cell counts fully correct answers. S1 required the item and exact signed
movement, or no change. S2 and S3 also required every original gap or inset
in order. All submitted gap vectors were correct. A dash means no run.

| Suite | Phase | Per version | By eye | v0 | v1 | v2 | v3 | v4 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| S1 · Simple layouts | Development | 48 | – | 47 | 48 | 48 | 48 | – |
| S1 | Confirmation | 48 | 48 | 47 | – | 48 | 48 | – |
| S2 · Dense pages | Development | 24 | – | 23 | 24 | 24 | 24 | – |
| S2 | Confirmation | 24 | 24 | 24 | – | 24 | 24 | – |
| S3 · Layered controls | Development | 24 | – | – | – | 23 | 24 | 24 |
| S3 | Confirmation | 24 | 24 | 24 | – | 24 | 24 | 24 |

On S1 confirmation, v3 gained one answer and lost none versus v0, a difference
of 2.08 percentage points. The descriptive 95% paired bootstrap interval was
0 to +6.25 points. We resampled entire eight-screen sessions, just six per
version in S1 and three in S2 and S3. Tied comparisons had no variation to
estimate uncertainty. All 88 repeated responses were correct on both passes.
The confirmation mistake fell outside that subset.

## Geometry available from the tool

A separate check used known element identities. It matched each target and
reference to a distinct detection, applied the known correction and checked
the relationship across all peers. Constant text bearings can cancel out.
An agent can also use partial measurements and the original image.

| Suite | Phase | Screens | v0 | v1 | v2 | v3 | v4 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| S1 | Development | 320 | 73 | 293 | 313 | 313 | 313 |
| S1 | Confirmation | 160 | 22 | – | 145 | 136 | 160* |
| S2 | Development | 96 | 0 | 95 | 95 | 95 | 95 |
| S2 | Confirmation | 96 | 15 | – | 94 | 94 | 96* |
| S3 | Development | 176 | 0 | – | 125 | 85 | 176 |
| S3 | Confirmation | 176 | 0 | – | 106 | 79 | **164** |

\* S1 and S2 had already been opened when v4 was developed. These two results
are retrospective regression checks. S3 used eight fresh confirmation families.

Of the 12 remaining S3 misses, eight were [bookmark tabs](examples/0e581dae.png)
that v2 had handled. Against v2, v4 gained 66 cases and lost those eight.
The others involved a payment badge, a podcast cover, a device indicator and
a [drive light](examples/735559c5.png). For the drive, Sol saw the 4 px rim
outside the detected fill and correctly moved the light 10 px left.

## Guided study scope

- The generator rendered **1,024 unique PNGs** at 1× and 2× and checked
  geometry against the DOM. S1 used 24 layout families, S2 used 16 tasks
  on eight dashboard designs, and S3 used 16 more families. We verified
  **4,512** separate CLI measurements across versions.
- **110 fresh `gpt-6.2-sol` sessions** at low effort returned **880 answers**
  on 216 distinct screens. There were 24 excluded pilot answers, 360
  development answers, 408 first confirmation answers and 88 repeats.
  All 280 clean responses were preserved. No invalid answers or abstentions.
  There were 330 nonempty feedback entries.
- Each agent knew the intended relationship and that at most one element
  moved along one axis. Agents were instructed to stay inside their packet.
  Assisted sessions had to run the skill. Visual controls received no tool.
  Access restrictions were instruction-based. Sampling seeds, provider
  telemetry and hidden settings were unavailable.
- The study compares complete packages. It does not measure automatic skill
  selection, discovering design intent, fixing production code or speed.
  [Reproduction steps](README.md) and the [experiment log](../EXPERIMENTS.md)
  cover the frozen plans, changes, controls and thresholds.

## CSS repairs

We gave each agent one local page, initial images and references at desktop
and phone sizes. Agents had to find the differences themselves. They could
edit 11 CSS lengths, inspect the DOM and run custom pixel comparisons.
The same prompt mentioned a local skills directory in all three setups.
Using a skill was optional. A fresh copy of the page had to match every
pixel at both supplied sizes and an **unseen 824 px width**.

| Setup | Correct across all sizes | Preserved clean pages | Skill used |
| --- | ---: | ---: | ---: |
| No packaged skill | 8/8 | 2/2 | Unavailable |
| Original skill | 8/8 | 2/2 | 4/8 |
| v4 | 8/8 | 2/2 | 4/8 |

All six repeats were also exact. The pilot was excluded. There were no
paired gains or losses, no variation for a useful interval and no unnecessary
CSS edits. The v4 agents used the tool for the profile, schedule, pricing and
invoice pages. They skipped it on the gallery and workboard and both clean
pages. On repeat, tool use switched for the gallery and schedule.

Feedback highlighted two recurring traps. A 10 px difference on the 2× phone
capture meant a 5 CSS pixel change. On the workboard a 1 CSS pixel error on
each side of every card accumulated down the column. Comparing the first and
last cards helped separate a repeating error from a single parent offset.

This small [repair study](repair/README.md) tested availability in a packet.
It did not test a client's global skill registry or an unrestricted production
codebase. Use an explicit invocation when you need the agent to produce
measurements as evidence.
