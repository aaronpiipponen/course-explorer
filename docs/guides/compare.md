# Comparing two courses

The Compare tab places two courses in slots A and B and reports how much of their teaching text they have in common.

## The two slots

Use **Compare** when you have two courses in mind and want to know whether they repeat each other's teaching, complement each other, or cover different subjects.

The **?** control opens the comparison help drawer, which explains the slots, the meters and the verdict.

1. Open **Compare**. Each empty slot shows a plus and **Course A** or **Course B**.
2. Select an empty slot. The course picker opens and names the slot it fills.
3. Type part of a course code or name into the picker's filter field. The picker lists every course whose code or shown name contains the text. Its **Active only** option starts on, and turning it off includes inactive courses.
4. Select **+ add** on a course. It takes the slot and the picker closes.

![The course picker for slot A with choose course a, Close, a filter field holding DEMO, Active only, and course rows each ending in + add](/docs/screenshots/compare-course-picker.png)

You can also add a course from any tab. Open its [course menu](/docs/guides/README.md#shared-course-state) and choose **Add to comparison**. The course takes the first empty slot.

A course that already holds a slot shows **Already in comparison** in place of that action.

### When both slots are full

Adding a course from a course menu while both slots are full opens the dialog **Replace which course?**. It names the course to add, lists the two courses in the slots with a **Replace** button on each, and has **Cancel**.

Select the slot to change. The course in that slot leaves, and the added course takes its place. **Cancel** changes nothing.

![The Replace which course? dialog naming DEMO.OBS.301 to add, listing DEMO.GRID.101 and DEMO.LAB.201 each with a Replace button, above Cancel](/docs/screenshots/compare-replace-dialog.png)

The two slots never hold the same course. Choosing a course that holds the other slot empties that other slot.

### Changing or clearing a slot

Each filled slot carries **Replace** and **Remove**. **Replace** opens the picker for that slot, and the course you choose takes its place. **Remove** empties the slot and its meters.

With fewer than two courses in the slots, the verdict reads **Select two courses to compare**.

When the catalogue cannot find a saved course, the slot reads **Course details unavailable**. Select **Replace** to choose another course, or **Remove** to empty the slot.

## The five meters

A comparison reports five percentages. Each meter carries a value and a bar, with a sublabel that names what it compares.

| Meter | What it measures | Sublabel |
|---|---|---|
| **Overall relatedness** | The whole teaching text of the two courses together: the name, the content and the learning outcomes. | **whole course** |
| **Content similarity** | The content text of the two courses. | **content vs content** |
| **Learning-outcome similarity** | The learning outcomes of the two courses. | **outcomes vs outcomes** |
| **Overlap**, with the slot A course named first | The share of the slot A course's content and learning-outcomes text that has a close match in slot B. | **how much of A has a match in B** |
| **Overlap**, with the slot B course named first | The share of the slot B course's content and learning-outcomes text that has a close match in slot A. | **how much of B has a match in A** |

Each overlap meter names both course codes and the direction it measures.

A meter reads **not available** when the two courses share no language, or when one course has no text in the field the meter reads. A reading of 0% is a real result.

> [!IMPORTANT]
> The meters and the verdict are analysis of teaching text. The app labels them **Course information analysis, not official equivalence.**, and adds **Includes derived text.** when the text behind the analysis includes a translation. They are not a credit-transfer decision.

## The verdict

One label summarizes the whole comparison.

| Verdict | What it means |
|---|---|
| **Heavily overlapping** | A large share of one course's teaching text has a close match in the other course. The two courses repeat each other. |
| **Partly overlapping** | A smaller but substantial share of one course's teaching text has a close match in the other course. The courses repeat part of each other, and each carries material the other lacks. |
| **Same area, different content** | The two courses are close as a whole, and they share little teaching text. The courses cover the same area without repeating each other's teaching. |
| **Loosely related** | The two courses are somewhat close as a whole. The courses are somewhat related without repeating each other. |
| **Unrelated** | Neither overlap is substantial, and the two courses are not close as a whole. The courses have nothing in common. |

What to do in a plan:

- **Heavily overlapping**: Choose the one you need for a requirement, unless your programme requires both. The verdict does not make one an official substitute for the other.
- **Partly overlapping**: Read the overlap meters to see which course contains more of the other. Keep both if you need the differing parts, or choose one if they serve the same requirement.
- **Same area, different content**: The courses complement each other, and both can add breadth to that area.
- **Loosely related**: Treat them as separate courses, not substitutes.
- **Unrelated**: Each serves its own requirement, and neither is a substitute for the other.

The verdict follows the stronger of the two overlap meters first. A large enough overlap in either direction gives **Heavily overlapping** or **Partly overlapping** alone. Otherwise **Overall relatedness** decides between **Same area, different content**, **Loosely related** and **Unrelated**.

Before both slots hold a course, the verdict reads **Select two courses to compare**. While the comparison runs it reads **Comparing courses…**, and the meters show dashes.

A pair the app cannot analyze reads **not available** in place of a verdict.

### A worked comparison

The example courses used here are invented.

Compare **DEMO.SIGNAL.101 Fictional Lantern Signal Patterns** in slot A with **DEMO.GRID.101 Fictional Relay Grid Foundations** in slot B. The verdict is **Loosely related**.

The meters read **Overall relatedness** 28%, **Content similarity** 41%, **Learning-outcome similarity** 25%, **Overlap: DEMO.SIGNAL.101 in DEMO.GRID.101** 19% and **Overlap: DEMO.GRID.101 in DEMO.SIGNAL.101** 20%.

The strongest overlap is 20%, which is not large enough to give an overlap verdict. **Overall relatedness** at 28% then places the pair at **Loosely related**.

In a plan, the two courses are related in topic without covering each other. They complement each other in a broader plan, and each serves its own requirement, so keep both when you need both.

![Two courses, DEMO.SIGNAL.101 and DEMO.GRID.101, each with Replace and Remove controls, the verdict Loosely related beside the analysis notice and a ? help control at the right of the verdict row, and five meters with their bars and percentages. The meters read 28% overall relatedness, 41% content similarity, 25% learning-outcome similarity, 19% overlap from DEMO.SIGNAL.101 to DEMO.GRID.101, and 20% overlap from DEMO.GRID.101 to DEMO.SIGNAL.101.](/docs/screenshots/compare-meters.png)

## What the slots remember

The two slots, the picker's filter text and its **Active only** option belong to your [profile](/docs/guides/profiles-and-language.md).

They are in place after a reload, in another browser tab and after a move between app tabs. Each profile holds its own pair and picker settings.

Where comparison features are unavailable, the **Compare** tab, **Add to comparison** and slot letters are absent, as [if a tab or list is missing](/docs/guides/README.md#if-a-tab-or-list-is-missing) explains.

How each meter and the verdict are calculated is described in [Comparison](/docs/backend/search-and-discovery/comparison.md).
