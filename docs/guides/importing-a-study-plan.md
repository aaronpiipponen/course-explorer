# Importing a study plan

Turn a study plan from Sisu or Peppi into a course-explorer profile with its programmes, choices, and completed courses.

## Import a plan

1. Save your plan in one of the formats the site offers. [Importing a Sisu plan](/docs/guides/sisu-import.md) gives the Sisu steps, and [Importing a Peppi plan](/docs/guides/peppi-import.md) gives the Peppi steps.
2. Open the profile panel. On desktop select the profile control in the top bar, and on a phone open **More**, then the profile row. Or open **Structure of studies** while its programme list is empty, where the **Import** area sits below **Add programme**.
3. Drop the file onto the **Import** area or select **Choose file** and pick the file.
4. Check the dialog **Import study plan**. It names the plan's programmes in order. It lists every module that waits for a version choice, and names every item it left out with its reason. Type a name in the **Profile name** field, or leave the placeholder name.
5. Select **Import**. When a saved profile already holds the chosen name, the dialog states that the import replaces that profile's saved data and offers **Overwrite** instead. The profile opens, and **Structure of studies** shows the imported plan.

   **Cancel**, Escape, and a tap outside the dialog leave the profiles as they are.

The **Profile name** field shows **New profile**, or the next free number after it, as gray placeholder text. Typing replaces it, and leaving it empty imports under that name. **Import** is available immediately.

A name that a saved profile already holds makes the action **Overwrite** and shows the red notice **A profile with that name already exists**. An item that matches several official items lists its candidates, so you can tell same-name items apart.

In the example data, a plan for the Fictional Relay Studies Programme (`DEMO.PROG`) creates a profile whose **Structure of studies** shows that programme. Its module `DEMO.LAB` and its courses appear inside it. A course the plan shows as completed is marked completed in the app as well. Any item the import cannot match is listed in the dialog before you confirm. The example courses are invented.

![The Import study plan dialog with Relay plan typed in the Profile name field, the sentence stating that the import creates a new profile with the Fictional Relay Studies Programme, and the Cancel and Import buttons.](/docs/screenshots/import-plan-dialog.png)

## The study-plan formats a site offers

The site can offer these study-plan formats:

| Platform | Formats |
|---|---|
| Sisu | The Sisu saved page, the Sisu plan PDF, and the Sisu capture |
| Peppi | The Peppi saved page and the Peppi capture |

The drop note of the **Import** area names the formats the site offers. The profile panel's **?** and the **Structure of studies** **?** while its list is empty explain them through linked sections. [Importing a Sisu plan](/docs/guides/sisu-import.md#saving-the-plan-page) gives the Sisu steps, and [Importing a Peppi plan](/docs/guides/peppi-import.md#saving-the-hops-page) gives the Peppi steps.

## What the import places

The import examines the file in your browser and does not upload it. It matches the plan against the official catalogue and the official structures of this site. It reads the saved page and the capture as they are, so it sends nothing to Sisu, Peppi, or another site.

The file's text is not stored, and no profile is written before **Import**.

The captured degrees become the top-level programmes of the tab in the order the plan shows them. The education that holds them is a container and never a programme of its own. Every captured module and course choice is placed inside its programme, its modules, and its choices. A course that the plan shows as completed is marked completed in the app as well.

Courses and modules are matched to the catalogue as follows:

- A course is matched by its exact official code.
- A module is matched by its exact code and then its exact official name among the official modules of the module that holds it.
- A coded module with no match there is matched by its exact code only when that code names one official module.
- A code or name that names several official modules is left out with its candidates.

A Sisu plan print row that wraps deeper than its printed indentation stays inside the module that holds it. A code-less container stays nested inside its official parent.

A plan that starts with a module rather than a degree programme keeps that module as the top-level entry. A module code that matches nothing is named as left out while its courses that match import.

The nesting of the expanded page and the resolved print rows gives the order and shows which module holds each item.

A module that your plan selected outside the programme's official content becomes an added module inside the module or programme that held it, with its own official content, so a free-choice module of your plan holds its place.

## What the import names

Every item the import leaves unplaced is named to you. The dialog names the items it leaves out before you confirm.

A notice at the top of the **Structure of studies** tab content, above the tree, reads **The import skipped some items** and names what the placement left out. The notice is visible until you close it.

| Outcome | What it means |
|---|---|
| Named and left out | The item has no official match in the catalogue, so it is left out. A course the catalogue does not hold is left out together with its completion. |
| Named, left out, and the official candidates listed | The item matches several official items. The dialog names each candidate's code, name, and group so you can tell same-name items apart. |
| Named as waiting for a version choice | The module's captured parent has several policy versions or waits for a version choice, so the module cannot be matched until you choose that version. |
| Named, left out, and the courses it holds kept under **Unplaced studies** | The module is unresolved, its parent provides no readable official scope, or the catalogue holds no official structure for it. The module is left out. The courses inside it that the catalogue holds are placed under **Unplaced studies** with their completions. |

A course or module that the parent's official rule names in two places stops the placement, and the tab reports **The plan choice is ambiguous**. The import chooses neither place.

## Waiting modules

The import records the module version the file names when that version belongs to the module. Otherwise it records the policy's one version. A module whose file names no version and whose policy gives several versions is left without a version. **Structure of studies** then shows its **Choose module version** prompt. No year is inferred from the file.

After you choose the version, the waiting module is matched by its exact official code and then by its exact official name. A module with no unique match is named as left out, and the import never chooses one of the candidates.

## A paused plan

A profile file or a saved-data file can hold a waiting plan together with saved choices or places. The tab leaves such a plan unplaced and shows the notice **The plan import paused to preserve saved edits. Your profile is unchanged.** above the structure. The imported profile holds its saved structure and its waiting plan as the file supplied them.

A plan imported into a new profile starts with no saved choices or places, so its choices are placed on the first **Structure of studies** view.
