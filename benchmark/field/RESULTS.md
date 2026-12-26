# Can an agent find the right spacing on a real page?

**Luna detected more seeded shifts with the preview. It did not meet the threshold for release.** On 27 changed pages from three unseen applications, Luna fixed every shift without adding a spurious correction on 7 pages with the preview, 2 with v4 and 0 with ordinary tools. It still missed 29 shifts and gave one wrong distance. Luna with the preview also raised a false alarm on one of nine clean pages.

For Sol 6.2, the preview and ordinary tools both produced 31 exact pages out of 36. They succeeded on different pages. Adding explicit group hints to v4 produced Sol's best observed result, 33/36. These hints came from the benchmark's list of peer groups and axes.

We used 72 screenshots of **six existing applications**, with controlled translations and fixture data. Compared with the [earlier guided examples](../RESULTS.md), agents had to find the items themselves. They had no reference image or defect count. In a separate [CSS test](#editing-the-css) with references and editable layouts, Luna matched all three widths on **5/8 tasks with ordinary tools and 8/8 with either skill available**.

## Unseen apps

FullCalendar, Meilisearch and Rust documentation contributed 12 pages each. The preview was frozen before these agent trials. Pages count exact results, including controls. Changed excludes controls. Fixes count individual exact corrections even on incomplete pages. Extras count unmatched proposals. Alarms count clean pages with any proposal.

| Agent | Setup | Pages /36 | Changed /27 | Fixes /45 | Extras | Alarms /9 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Luna | Vision | 9 | 1 | 5 | 2 | 0 |
| Luna | Tools | 9 | 0 | 6 | 1 | 0 |
| Luna | v4 | 11 | 2 | 4 | 7 | 0 |
| Luna | v4 + hints | 12 | 3 | 11 | 3 | 0 |
| Luna | Preview | 15 | 7 | 15 | 6 | 1 |
| Sol 6.2 | Vision | 27 | 19 | 34 | 1 | 1 |
| Sol 6.2 | Tools | 31 | 22 | 40 | 1 | 0 |
| Sol 6.2 | v4 | 28 | 20 | 40 | 6 | 1 |
| Sol 6.2 | v4 + hints | 33 | 24 | 42 | 2 | 0 |
| Sol 6.2 | Preview | 31 | 23 | 41 | 3 | 1 |

**The v4 skill alone gave mixed results.** Compared with ordinary tools, Luna completed two more pages with v4 but found two fewer individual fixes. Sol found the same number of fixes and added five more unmatched proposals. In this comparison v4 did not reliably beat agents using their own image analysis.

**The preview's biggest limitation is coverage.** Luna got 12 of the 13 shifts the automatic checks identified and 3 of the other 32. Sol got 13 and 28. This is measured agreement. We cannot infer which tool an agent relied on for every answer. With the preview, Luna found 7/15 in Meilisearch, 5/15 in Rust docs and 3/15 in FullCalendar.

### Which pages changed?

| Agent | Change | Gains | Losses | Net pp | 95% range, pp |
| --- | --- | ---: | ---: | ---: | ---: |
| Luna | Tools to v4 | 2 | 0 | +5.6 | 0.0 to 11.1 |
| Luna | v4 to v4 + hints | 2 | 1 | +2.8 | 0.0 to 8.3 |
| Luna | v4 to Preview | 6 | 2 | +11.1 | -2.8 to 27.8 |
| Luna | Tools to Preview | 7 | 1 | +16.7 | 0.0 to 33.3 |
| Sol 6.2 | Tools to v4 | 2 | 5 | -8.3 | -22.2 to 5.6 |
| Sol 6.2 | v4 to v4 + hints | 7 | 2 | +13.9 | -5.6 to 27.8 |
| Sol 6.2 | v4 to Preview | 4 | 1 | +8.3 | 2.8 to 13.9 |
| Sol 6.2 | Tools to Preview | 2 | 2 | +0.0 | -13.9 to 11.1 |

The intervals describe how much the results vary across the six sampled groups of views. For example, Luna's net gain over v4 was four pages, with a range that includes a loss. The release rule also requires no additional alarms for either model. We kept the preview separate.

### Is the problem just tiny shifts?

Luna with the preview found 5/15 shifts in each range, 2–3, 4–5 and 6–8 CSS pixels. With ordinary tools it found 0, 2 and 4 respectively. Luna completed six of the twelve pages with one shift and just one of fifteen with multiple shifts.

| Exact changed pages | One shift /12 | Two shifts /12 | Three shifts /3 |
| --- | ---: | ---: | ---: |
| Luna with tools | 0 | 0 | 0 |
| Luna with v4 | 1 | 1 | 0 |
| Luna with preview | 6 | 0 | 1 |
| Sol 6.2 with tools | 11 | 9 | 2 |
| Sol 6.2 with v4 | 8 | 10 | 2 |
| Sol 6.2 with preview | 11 | 9 | 3 |

This breakdown is exploratory. The layouts and offsets differ between groups, and only three screens have three shifts. For a practical review, ask the agent to check each repeated group even after finding the first problem.

### Did they miss the item or mismeasure it?

| Unseen pages | Located /45 | Missed | Wrong distance | Exact fixes / proposed | Pages within 2 px /36 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Luna with tools | 7 | 38 | 1 | 6/8 | 10 |
| Luna with v4 | 6 | 39 | 2 | 4/13 | 12 |
| Luna with preview | 16 | 29 | 1 | 15/22 | 15 |
| Sol 6.2 with tools | 41 | 4 | 1 | 40/42 | 32 |
| Sol 6.2 with v4 | 40 | 5 | 0 | 40/46 | 28 |
| Sol 6.2 with preview | 42 | 3 | 1 | 41/45 | 32 |

Among matched proposals, **none had the wrong direction** on the unseen apps. The relaxed page measure allows a distance error of up to two image pixels, still requiring every location and direction and no extras. Each model with the preview made one distance error. Luna proposed moving Settings down 8 px instead of 7 (`c416e811`). Sol proposed moving an icon up 3 px instead of 4 (`146ccf92`). Finding the right item accounts for far more errors than these one-pixel differences.

## Where the preview came from

On dense pages v4 sometimes treated a whole panel as one region. In a development-only diagnostic, 19 of 45 moved items had a detected region or box near the size of the moved element. Only 13 had a nonzero offset from any region guide. An offset alone does not establish a correct fix.

Sol often worked around this by measuring pixels. Luna sometimes used the surrounding panel as evidence that all its contents aligned. The preview checks for local contrast and repeated shapes inside panels, compares nearby peers, and prints candidate positions, signed offsets and support counts. Its `peerChecks` list is an inspection aid. A missing suggestion carries no guarantee. The [source patch](preview.patch) includes the detector and regression tests.

### Development scores

The preview was tuned on these three applications. Treat these numbers as development evidence only.

| Agent | Setup | Pages /36 | Changed /27 | Fixes /45 | Extras | Alarms /9 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Luna | Vision | 12 | 3 | 6 | 1 | 0 |
| Luna | Tools | 10 | 2 | 4 | 6 | 1 |
| Luna | v4 | 13 | 4 | 10 | 5 | 0 |
| Luna | v4 + hints | 15 | 6 | 14 | 0 | 0 |
| Luna | Preview | 18 | 9 | 21 | 1 | 0 |
| Sol 6.2 | Vision | 27 | 19 | 38 | 5 | 1 |
| Sol 6.2 | Tools | 31 | 23 | 43 | 3 | 1 |
| Sol 6.2 | v4 | 33 | 24 | 45 | 3 | 0 |
| Sol 6.2 | v4 + hints | 36 | 27 | 45 | 0 | 0 |
| Sol 6.2 | Preview | 32 | 24 | 45 | 4 | 1 |

Luna gained six exact pages and lost one compared with v4. Its fixes rose from 10 to 21, with fewer extras. Sol still found all 45 shifts. It also suggested changing a clean page and finished one exact page lower than v4. The predeclared rule requires a strict improvement in both pages and fixes with no increase in control alarms, for each model in each split. A tie on Sol's repairs already prevents default promotion.

### What the agents missed

- **Django admin, `40212373`.** The Categories add link and an April 29 timestamp each needed to move 6 px right. Luna with v4 left both untouched. With the preview it reported both offsets exactly.
- **Playwright, `7be266bd`.** The detector gave no suggestion for either 2 px shift. Luna with the preview returned no fixes. Sol measured the original pixels and found both.
- **Zero Hops, `92b5a2c6`.** The detector correctly flagged the 512K and 1,000 s labels on different axes. Luna still judged the chart aligned. More precise output can help an agent find a candidate, but it cannot ensure the agent follows the evidence.
- **Django admin, `86636d78`.** Sol with v4 found the shifted quantity control and proposed moving the Due group 14 px left. That second proposal was unseeded. It corresponds to the difference between two preceding control widths. A genuine visual irregularity can still count as an extra in this test.

Of the 26 development targets the automatic checks got right, Luna also got 20 right. It got only one of the other 19. Sol got 26 and 19. This shows where the methods agreed. It cannot tell us whether the suggestion caused an answer.

## What the automatic checks can do alone

The detector sees only a PNG. It identified 26 of 45 development repairs exactly with zero extras. On the unseen applications it identified **13 of 45**, with three extras. Of 36 unmodified counterparts for each split, the detector flagged none in development and one on the unseen apps. This is a separate diagnostic. Agents can reject suggestions or find shifts on their own.

| Application | Split | Exact suggestions /15 | Extra suggestions |
| --- | --- | ---: | ---: |
| Django | Development | 11 | 0 |
| Playwright | Development | 6 | 0 |
| Zero Hops | Development | 9 | 0 |
| FullCalendar | Unseen | 1 | 3 |
| Meilisearch | Unseen | 7 | 0 |
| Rust docs | Unseen | 5 | 0 |

All three extra suggestions came from one FullCalendar year view (`4ceeb76c`). The check grouped centered Friday headings with right-aligned date numbers in the same column. It proposed moving three headings 8 px right, including on the clean counterpart. A common column can contain multiple alignment rules.

In the Rust docs (`3ba0b0bf`), Luna with v4 gave six unsupported vertical corrections. With the preview it measured the one Source link 4 px left of the repeated edge and supplied the exact horizontal correction. In a FullCalendar week view (`f6ccf854`), the preview caught the 2pm label but missed two other shifts. Both agents caught that label with the preview. Only Sol recovered the other two. A useful cue can still leave an incomplete repair.

### A real false alarm

On the Meilisearch index grid (`31ca0c60`), Sol with v4 and the preview proposed moving the last three settings controls down 2 image pixels. Luna with the preview proposed moving the neighboring badges and actions up 2 instead. This was an unchanged control. The preview emitted no automatic checks on it.

We reproduced the original clean PNG byte for byte and read the control centers from the DOM. The last row's settings, count and action centers were y = 1630.875, 1631.1875 and 1631.5 in original image pixels. The same 0.625 px spread occurred in all four rows. The visible edges led the agents to propose a change that the underlying layout did not support. See `results/index-control.json` in the evidence archive or [reproduce the measurement](search/README.md#inspect-the-index-controls).

## Reading the numbers

These tasks measure reference fidelity or recovery of known shifts. A reference can itself be confusing, and a different design can communicate the same relationships clearly. No score here establishes which layout is easier to understand.

Each model saw identical screenshots in matched packets, three per independent session. Vision used the originals alone. Tools allowed native inspection, local crops and custom pixel analysis. V4 added required use of the released package to those tools. V4 + hints also named possible peer groups, axes and edges, including unaffected groups. Preview used the same task as v4 with the experimental package. The main skill comparison is v4 against ordinary tools. Hints measure extra task context. They are not generated by v4.

- A page is exact only when every required correction is correct with no extras. Always proposing nothing earns 9/36. Changed-only success excludes those nine controls.
- A fix requires a point on the visible portion of the moved item, allowing 3 CSS px of tolerance, and the exact signed displacement in original PNG pixels. Targets are disjoint. A duplicate or unmatched proposal is an extra. Alarms count clean pages with at least one proposal.
- The judge scores geometry against injected translations, without assessing the label's meaning. Private CSS and screenshot checks constrain the targets. Unseeded design issues can be plausible and still count as extras.
- Paired gains and losses count pages that changed status. Net change is in percentage points. The ranges use all 46,656 ordered resamples of six blocks, pairing two scales of three underlying views and preserving session membership. These are descriptive percentile intervals. There are only six blocks and three apps per split. Shared layout code, prompt sensitivity and exploratory comparisons limit generalization. A flat bootstrap cannot express uncertainty about new layouts.
- Both models ran at low effort with fresh histories on the same host. Packets were separated by instructions and random directories, without a filesystem sandbox. We could not set sampling seeds or observe exact serving builds, token costs or hidden settings. Scale and injected changes vary together.

See [replay instructions](README.md), [task wording](protocol.ts), [judging rules](score.ts) and the [dated experiment log](../../EXPERIMENTS.md).

## Repeating the test

We ran fresh sessions on nine preselected holdout screenshots per model and setup, including two clean pages. A changed verdict means that a page went from exact to inexact or the reverse. We did not pool these with the first runs.

| Agent | Setup | Initial /9 | Repeat /9 | Changed verdict |
| --- | --- | ---: | ---: | ---: |
| Luna | Vision | 2 | 2 | 0 |
| Luna | Tools | 2 | 2 | 0 |
| Luna | v4 | 4 | 2 | 2 |
| Luna | v4 + hints | 3 | 5 | 2 |
| Luna | Preview | 4 | 5 | 1 |
| Sol 6.2 | Vision | 7 | 7 | 0 |
| Sol 6.2 | Tools | 7 | 7 | 0 |
| Sol 6.2 | v4 | 7 | 7 | 0 |
| Sol 6.2 | v4 + hints | 7 | 8 | 3 |
| Sol 6.2 | Preview | 7 | 8 | 1 |

On the repeat, Luna with the preview completed 5/9 pages, including three of seven changed pages. With v4 it completed only the two clean pages. Across all setups 9 of 90 exact-page verdicts changed. These are small samples. A single run should not be read as a stable ranking.

### What changes the score?

- **Where the point lands.** On Meilisearch's Update button (`be05c682`), a correct proposal in the button's padding fell outside the visible hit area. Using the full element bounds for every target adds eight fixes and seven exact pages across 720 primary submissions. Sol gains one unseen page each with tools and v4 and two with hints. Luna gains two with hints. One development page changes for Sol vision. The preview scores and release decision stay the same.
- **File placement.** Two vision-only sessions (`fa159` and `fa192`) wrote their answers under `out/`. All six pages count as failures. Reading the misplaced files would put Luna at 10/36 pages and 5/45 fixes, and Sol at 29/36 and 39/45. Neither changes the main tools comparison.
- **An extra launch.** One Luna attempt (`fa051`) reused a previously collected directory. Its output was excluded and preserved separately. The first submission's archived digest still matched. A fresh agent (`fa051b`) reviewed the intended packet once.
- **Rendering.** Four development images of Zero Hops had missing artwork. A separate [artwork check](#restoring-the-artwork) repeated those packets after correcting the offline renderer. All unseen images were identical across captures.

### Restoring the artwork

The offline Zero Hops renderer missed CDN image URLs on the recipe directory and the bottom of the Snapcompact history chart. After fixing local routing, we required visible images to decode and repeated those four development packets with fresh agents. We kept the original four methods and both models. No preview sessions were part of this check. Counts below are paired decisions across methods and models, not independent screenshots.

| Group | Exact before | Exact after | Verdict changed | Fixes before | Fixes after |
| --- | ---: | ---: | ---: | ---: | ---: |
| 4 images with restored art | 19/32 | 22/32 | 3 | 25/40 | 27/40 |
| 8 unchanged companions | 35/64 | 33/64 | 10 | 38/80 | 41/80 |

All three improvements on the affected images were on one chart (`8f2c5cc8`), for Sol vision, Luna tools and Luna v4. The changes on identical companions illustrate variation between sessions. We cannot separate variation from the effect of restoring images. The original primary results are retained. The corrected renderer is used for future captures.

## Editing the CSS

This separate task supplied references and editable CSS. Luna could change 11 length properties on each of eight controlled pages. Two already matched. Neither skill run made any unnecessary edits.

| Luna setup | Exact /8 | Changed /6 | Clean preserved /2 | Tasks with skill output | Unnecessary properties changed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tools | 5 | 3 | 2 | 0 | 4 |
| v4 available | 8 | 6 | 2 | 7 | 0 |
| Preview available | 8 | 6 | 2 | 8 | 0 |

Both comparisons gained three tasks and lost none. Ordinary tools changed four unnecessary properties on two pages. All setups could inspect pixels, measure the current DOM and rerender. The two visible references were 1140 px desktop and 390 px phone at 2×. The grader also rendered each submission at an unseen 824 px width. Exact means zero different RGBA pixels on all three renders, plus no edits on clean tasks. Every primary agent's final screenshots matched the independent render of its submitted CSS. This verifies what it tested, even when it missed the reference.

- **Account.** Luna with ordinary tools made the spacing between fields 16 px instead of 17. The last field ended up 3 px too high. It then increased a shared button gap, pushing a different button 3 px too low.
- **Seats.** The ordinary tools run left an icon gap at 16 px instead of 13 and reported no visible mismatch.
- **Billing.** The ordinary tools run left the heading gap 3 px too large and changed three unrelated properties to compensate. Both skill runs changed only the three required values.

The skill was optional in a local directory named in the prompt. We include all assigned agents. One agent skipped v4 on Briefs, saying the script was absent. Its script was present, matched the frozen hash and ran. All 61 primary saved annotation and report pairs matched independent CLI replays. A missing output file alone would not demonstrate nonuse. Two agents also reported that the Briefs baseline omitted the header. Both PNGs were 1140 × 760 and the first 224 rows matched exactly. Treat the feedback as observations to check against the files.

**Why grouping matters.** Across 31 primary preview reports the only automatic suggestion appeared twice on the same clean Delivery page. It would have removed 24 px of intentional indentation from the highlighted second step. The reference had the same indentation. Luna left it alone. Both versions already offer region measurements, and this trial cannot isolate the cause of the improvement.

Six fresh agents repeated Briefs and Agenda. All six matched the targets again. Neither page was among the three ordinary-tools failures, so these repeats do not confirm the improvement on those pages. The repeats and the separate plain pilot were excluded from the eight-task scores. We independently rerendered all 31 submissions and used a second PNG decoder to check the 93 output frames.

The paired difference was 37.5 percentage points for both versions, with a descriptive 95% resampling range of 12.5 to 75 points over these eight tasks. Eight tasks cannot establish general effectiveness or automatic activation in a real client. The earlier [Sol CSS runs](../RESULTS.md#css-repairs) used different package assignments and were completed separately.

## Evidence and verification

- The field study enrolled 278 three-image sessions with `gpt-6-luna` and `gpt-6.2-sol`. These produced 720 primary decisions on 72 different screenshots, 90 repeat decisions and 24 excluded pilot decisions. Both models kept the original [Snapcompact screenshot](../../example/zero-hops.png) unchanged in all four pilot setups.
- A separate 32 sessions yielded 96 decisions for the artwork check. The CSS study enrolled 31 more sessions. These three studies had 341 enrolled sessions in total. The duplicate launch is outside that count.
- An independent Python implementation checked all 310 field sessions against the archived inputs, answer files and expected geometry. Replaying all 546 submitted pairs of annotations and JSON produced identical bytes. Each generic plan comparison covered its scheduled cases. The generic comparison files use page resampling. The ranges above reflect paired groups of views.
- In the local evidence archive, see `results/final/feedback.csv` for agent explanations, `targets.csv` for per-shift results and automatic coverage, `errors.csv` for mistakes, `robustness.csv` for alternative scoring and `artwork.csv` for the separate artwork sessions. CSS edits and feedback are in `repair/results/repairs.csv`. The [replay guide](README.md) includes the offline screenshot explorer, source patch and verification commands.
- The field study retained the v4 detector. The preview is a separate experiment with the same skill name. Test it in an isolated directory. The [grouping revision](../coherence/RESULTS.md) was evaluated separately after this study.
