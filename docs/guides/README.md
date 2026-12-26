# Quickstart

course-explorer plans a course selection from a university's official catalogue, from searching for courses to building a structure of studies.

## A first session

The example courses named in these steps are invented.

1. **Find a course.** Open **Search**, type `DEMO.SIGNAL.101`, and press Enter. The result shows the course code, name, credits, and active status, with the method that matched it. [Searching courses and modules](/docs/guides/search.md) explains the **Courses** and **Modules and programmes** sides, the filters, and the match methods.

2. **Add and complete a course.** Open the course menu on `DEMO.SIGNAL.101` and choose **Add to Unplaced studies**. The course is selected. The notice reads **Added DEMO.SIGNAL.101 to Unplaced studies** beside **Undo**.

   Open the menu again and choose **Mark completed**. A selected course is completed in place. The notice reads **Marked course DEMO.SIGNAL.101 as completed** beside **Undo**.

3. **Check what a course needs.** Search for `DEMO.OBS.301`, open its menu, and choose **Open prerequisite graph**. The graph draws `DEMO.LAB.201` and `DEMO.SIGNAL.101` as its two requirements.

   With **Route basis** set to **Completed**, choose **Find minimum route**. The completed `DEMO.SIGNAL.101` covers the laboratory's own requirement. The route lists `DEMO.LAB.201` and shows the **exact** tag with 5 cr new.

   [Exploring prerequisites](/docs/guides/prerequisites.md) explains the graph, the marks, and every route outcome.

4. **See what comes next.** Open **Discover** and choose **Next courses**. With **Completed** as the basis, `DEMO.LAB.201` is listed because the completed `DEMO.SIGNAL.101` covers its requirement. [Discovering courses](/docs/guides/discover.md) explains the three lists and how to change the basis.

5. **Build your structure of studies.** Open **Structure of studies**, select **Add programme**, and choose `DEMO.PROG`, the Fictional Relay Studies Programme. The structure draws its module `DEMO.LAB` and its course `DEMO.NOTE.101`.

   [Planning a structure of studies](/docs/guides/structure-of-studies.md) covers programmes and modules, and [Editing a structure of studies](/docs/guides/editing-structure-of-studies.md) covers moving, removing, and resetting. If you would rather start from a Sisu or Peppi plan, read [Importing a study plan](/docs/guides/importing-a-study-plan.md).

6. **Compare two courses.** Search for `DEMO.LAB.201` and `DEMO.OBS.301`, choose **Add to comparison** from each menu, then open **Compare**. The tab places them in slots A and B and reports five percentages and one verdict. [Comparing two courses](/docs/guides/compare.md) explains the meters and the verdict.

## Shared course state

Every tab works on the same two sets of courses in your profile, so a change in one tab shows in all of them.

- **Selected** courses are the ones in your plan, whether you have taken them or mean to take them.
- **Completed** courses are the selected ones you have passed. You mark them yourself, and the app uses them to work out what you can take next. Marking a course here changes nothing at the university.

Select any course card to open its menu. The menu is the same in every tab.

| Action | When to use it |
|---|---|
| **Add to Unplaced studies** | You want the course in your plan and have not decided where it belongs. [Unplaced studies](/docs/guides/structure-of-studies.md#unplaced-studies) is the list for such courses. |
| **Move to Unplaced studies**, or **Remove from** and the name of its programme or module | The course should leave its programme or module but stay in your plan, under **Unplaced studies**. |
| **Remove from Unplaced studies** | The course should leave your plan. The app asks first when the course is completed. |
| **Mark completed** | You have passed the course. **Remove completion** takes the mark away and keeps the course in your plan. |
| **Open prerequisite graph** | You want to see what the course requires. |
| **Add to comparison** | You are choosing between two courses. |
| **Similar courses**, **Similar modules**, **What this opens** | You want to explore from this course. Each one [opens Discover](/docs/guides/discover.md#open-discover-from-a-course-or-module) with the course as the starting point. |
| **Open in study guide** | You want the university's own page of the course. This is the one action that leaves the app. |

![The course menu open on a search result, with the course code, credit value and active status above the full course name and the entries Add to comparison, Open prerequisite graph, Similar courses, Similar modules, What this opens, Add to Unplaced studies, Mark completed and Open in study guide](/docs/screenshots/course-actions-menu.png)

If you mark a course completed that is not in your plan, the app asks **Mark completed?**. **Add and complete** adds it to **Unplaced studies** and marks it in one step.

![The Mark completed? dialog asking to add DEMO.SIGNAL.101 and its name to Unplaced studies and mark it completed, above Cancel and Add and complete](/docs/screenshots/mark-completed-dialog.png)

A notice at the bottom of the screen confirms each change, and most of them offer **Undo**.

## Undoing a change

Every change to the open profile's plan can be undone:

- the selected and completed courses
- the marks and exclusions on the prerequisite graph
- the custom basis
- every edit of the structure of studies
- an import that overwrites a profile

The history holds 10 changes.

Choose **Undo** on the newest notice, or press Ctrl+Z, or Cmd+Z on a Mac. The notice then reads **Undone:** and the action. Only the newest undoable action carries **Undo** on its notice.

On a phone, **Undo** on the notice is the only way to undo a change, as [Using the app on a phone](/docs/guides/phone.md) notes.

The history lives in the open browser tab only. An exported profile file is never changed by Undo.

Undo has nothing to restore after:

- a reload
- a profile switch
- **Replace all saved data?**

When another browser tab changes the same course sets, marks, custom basis, or structure since the last action, the app changes nothing. It reads **Nothing was undone: the plan changed in another browser tab** and empties the history.

The shortcut does nothing while:

- the focus is in a text field
- a full-screen dialog or picker is open
- the history is empty

Creating, renaming, and deleting a profile are not undone, and neither is replacing or resetting the whole saved data. Those actions keep their own confirmations.

![The bottom notice Added DEMO.SIGNAL.101 to Unplaced studies with the words Unplaced studies as a link and Undo beside them](/docs/screenshots/undo-notice.png)

## If a tab or list is missing

A site can run without some features. Then the **Compare** tab, the **Prerequisites** tab, or the **Discover** tab and its lists can be missing, and some course menu actions are hidden.

Nothing in your plan is lost, because your selected and completed courses and your settings stay in the profile. The detail is in [Feature switches](/docs/architecture/boundaries.md#feature-switches).

## Where to go next

- **Find a course.** Start with [Finding courses](/docs/guides/finding-courses/README.md), then [Searching courses and modules](/docs/guides/search.md), [Comparing two courses](/docs/guides/compare.md), and [Discovering courses](/docs/guides/discover.md).
- **Plan what to take next.** Start with [Planning studies](/docs/guides/planning-studies/README.md), then [Exploring prerequisites](/docs/guides/prerequisites.md), [Planning a structure of studies](/docs/guides/structure-of-studies.md), and [Editing a structure of studies](/docs/guides/editing-structure-of-studies.md).
- **Keep or move your plan.** Start with [Keeping and moving a plan](/docs/guides/profiles-and-plans/README.md), then [Profiles and language](/docs/guides/profiles-and-language.md), [Importing a study plan](/docs/guides/importing-a-study-plan.md), [Importing a Sisu plan](/docs/guides/sisu-import.md), and [Importing a Peppi plan](/docs/guides/peppi-import.md).
- **Use a phone.** [Using the app on a phone](/docs/guides/phone.md) lists what works differently.
- **Send feedback.** [Sending feedback](/docs/guides/feedback.md) explains how to send it and what becomes public.

The [documentation home](/docs/README.md) introduces the tabs, and the [Glossary](/docs/reference/glossary.md) defines every term the documentation uses.
