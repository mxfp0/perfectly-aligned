# Can an agent tell what belongs together?

**The grouping revision tied v4 on identifying the intended owner and spotting a structural cue.** Both versions scored 48/48 for Sol 6.2 and 46/48 for Luna. Sol made fewer changes to already clear groups with the revision. Both additional agreements came from one publishing screen. Luna's total agreement with the intended actions stayed the same.

For a separate question, whether agents can find exact alignment errors in existing products, see the [six-application study](../field/RESULTS.md).

## Keep the design decision separate from the measurement

A library page puts “12 requests” 18 px from “Checked out” and 24 px from “Hold queue”. In a second version, the two items on the right share a green background. All three labels stay put. The physical distances are identical, yet the grouping is easier to read. A nearest-neighbor rule would still choose the wrong tab.

We used eight controlled scenes and six versions of each, with both horizontal and vertical layouts. We tested shared surfaces, dividers and connecting strokes. Each reviewer saw the full screenshot, the task, a detail and two plausible owners. The prompt explicitly asked about grouping. No agent saw different versions of the same scene. [Protocol and replay](README.md) · [Experiment log](../../EXPERIMENTS.md)

| Model | Setup | Owner /48 | Cue /48 | Both /48 | Keep /24 | Clarify /8 | Intended action /32 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sol 6.2 | Ordinary tools | 48 | 48 | 48 | 20 | 8 | 28 |
| Sol 6.2 | v4 | 48 | 48 | 48 | 21 | 8 | 29 |
| Sol 6.2 | Grouping | 48 | 48 | 48 | 23 | 8 | 31 |
| Luna | Ordinary tools | 44 | 47 | 43 | 19 | 3 | 22 |
| Luna | v4 | 48 | 46 | 46 | 20 | 5 | 25 |
| Luna | Grouping | 47 | 47 | 46 | 20 | 5 | 25 |

**Both** is the primary check. It requires the intended owner and correct identification of a structural cue on the same screen. The final three columns require the intended owner and action together. These actions reflect what the authors intended. They are open to disagreement. The 16 unbounded ties and mild conflicts have no action key. We never score a suggested pixel distance as a good design decision.

### Identical positions, different choices

In 16 matched pairs, the only change was adding a visible boundary or connection. These are counts of pairs where the agent recommended strengthening the original relationship and keeping the bounded version. Each pair comes from two independent sessions. No pair switched in the opposite direction.

| Model | Setup | Equal gaps /8 | Other label closer /8 |
| --- | --- | ---: | ---: |
| Sol 6.2 | Ordinary tools | 7 | 6 |
| Sol 6.2 | v4 | 7 | 7 |
| Sol 6.2 | Grouping | 8 | 8 |
| Luna | Ordinary tools | 3 | 4 |
| Luna | v4 | 2 | 3 |
| Luna | Grouping | 3 | 5 |

Switching is descriptive. Keeping both versions can be reasonable when the wording or reading order is already strong. A switch alone cannot establish that the agent improved a design.

### What the disagreements teach us

- **Reading order.** On the publishing page, the sign-off was closer to “Print edition” but came before it. Sol suggested placing it below the heading so it would not read as the end of “Digital edition”. That missed the intended keep action. It is a defensible design critique.
- **Competing cues.** Luna with the grouping revision recognized a publishing divider that v4 missed. In another variant it missed that divider. It also assigned a library count to the closer tab on a reversed layout where v4 picked the intended owner. The two versions tied with one gain and one loss.
- **Meaning.** A reviewer kept a canary health check close to the next deployment stage because the text named the earlier one. Explicit wording can carry the relationship, though the spacing still deserves a check when scanning quickly.
- **Detection.** The script alone produced the intended three-item boundary on just 2/48 screens. Only 26/48 had region centers in all three units. The detector could merge an enclosure into one region, combine all three units, or choose a nearer rival. The agent can often read labels correctly despite missing measurements. The next study tests a local second pass separately.

### Scope and evidence

All 48 independent low-effort sessions returned valid answers to all six tasks, giving 288 reviews of 48 distinct screens. All assisted agents had to run the same group view. The grouping package changed instructions and added contextual measurements together. The design cannot isolate their effects. Sol was at ceiling on the primary check even without the skill. There are only eight underlying layouts, some with explicit clues in the copy. This is a test of agent behavior, without a human usability study.

The Python check agreed with all TypeScript grades. All 192 required pairs of group annotations and reports reproduced byte for byte. The archive's `grouping/results/reviews.csv` contains the observations and `feedback.csv` the reported obstacles. `grouping/audit/context.csv` gives detector coverage. Both generic plan comparisons have full coverage. Their page resampling treats related variants as separate cases, so the counts above are descriptive.


## Follow-up on 20 new panels

**A focused measurement recovered useful geometry on some panels. It did not improve agent accuracy in this sample.** The current package adds `--focus left,top,right,bottom`, which scans inside the selected area and keeps original screenshot coordinates. The detector re-estimates the local background. It still cannot infer that a phrase describes a specific control.

A different author developed five application layouts independently of the analyzer. We tested two placements of each detail, at 1× and 2×. These 20 screenshots represent ten layouts at two scales. In the geometric check, we supplied a rectangle from the renderer. The full-image pass separated all three units on **0/20**. The local pass did so on **12/20**, with **9** matching automatic group boundaries. Supplying the intended pair's IDs increased that to **10**. These are counts of measurable units, not evidence that the CLI understands the text. The check [requires three distinct regions](README.md#follow-up-with-nested-panels). Its stricter matching rule and new inputs differ from the first study.

### Could agents choose the area themselves?

We gave 16 fresh sessions five original screens each, the task and possible owners, and asked for a review with the installed skill. The prompt supplied no coordinates and never mentioned the flag. The agent chose which report to keep. Every answer identified whether a qualifying structural cue was present. The owners were less clear.

| Model | Package | Reports with focus /20 | Reports showing all three units /20 | Owner and cue /20 |
| --- | --- | ---: | ---: | ---: |
| Sol 6.2 | Grouping | 0 | 0 | 15 |
| Sol 6.2 | With focus | 20 | 12 | 15 |
| Luna | Grouping | 0 | 0 | 16 |
| Luna | With focus | 15 | 9 | 15 |

Sol's correct and incorrect decisions were identical across packages. Luna gained none and lost one, the 2× canvas toolbar. Focused reports from both models covered the centers of all three boxes on 34 of 35 uses. A good rectangle still leaves tightly set text and enclosing strokes that can merge. Agents could also measure via custom pixel analysis. Zero coverage in the earlier skill's report does not mean zero useful information.

**A limit of the answer key.** The fixture assigned ownership to the second label on some screens without changing the phrasing. Both models often read “Open in side panel” as the description of “Inspect”, even when the declared owner was “Activity”. Similarly, a note below “Billing email” could be meant for “Recovery email”. All five misses for each model with focus involved the second label. The disagreement can reveal unclear copy or reading order. An agent should check the component relationship before moving anything.

We kept all 80 reviews. Python independently confirmed the owner and cue decisions, report geometry and all 80 JSON files. We reproduced 75 complete annotation and JSON pairs. On the other five, one Luna session with the earlier grouping package saved exact copies of the input PNGs alongside valid reports. We counted its answers as planned and recorded the artifact discrepancy. The command reconstruction verifies output bytes, without proving what the agent actually inspected. See `grouping/focus/results/reviews.csv`, `audit.csv` in that directory and the separate `grouping/focus/measure/coverage.csv`.

The current ZIP and the E011 grouping package produce byte-identical group PNGs and reports on the 48 original cases. Default PNGs and reports match v4 across all 75 field images including pilots. The instructions and inspector evolved, so the earlier agent scores belong to those archived versions. The current package retains the v4 detector. It excludes the separate v5 experiment.

