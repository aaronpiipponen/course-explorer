# Profiles and language

Keep each study plan as a separate profile in your browser, and choose when to copy, export, share, or move a plan.

## When to use a copy, export, a link, or a code

A profile lives in this browser only, and no profile is stored on the server.

A link, a code, or an export file carries the plan itself, so anyone who has it can read the whole plan.

| What you want to do | Use | What happens |
|---|---|---|
| Move to another device | **Copy link**, or **Show code** with **Scan code** | The link or code carries the plan itself. |
| Keep a backup | **Export** | Downloads one file with one profile, or with all saved data from this browser. |
| Share with a study adviser or friend | **Copy link**, **Show code**, or **Export** | The whole plan travels with the link, the code, or the file. |
| Try an alternative plan | **Save a copy** | Creates a second profile in this browser that starts from the open profile. |

## The profile control

On desktop the control in the top bar carries the name of the open profile. Selecting it opens **Profiles**.

On a phone the control is the row at the top of the **More** sheet that names the open profile, and its panel opens inside that sheet. A profile name on a phone shows at most two lines. [Using the app on a phone](/docs/guides/phone.md) describes the **More** sheet.

The panel holds the profile list, **New profile**, the **Save a copy** form, the **Import** group with its file area and **Scan code**, and **Copy import script** when the site offers a script.

The **Share and export** group holds **Copy link**, **Show code**, **Export**, and the **?** help control.

Every tab of the same browser opens the same saved state. A change made in one open tab appears in the other open tabs, and a profile switch reaches them as well.

Each row shows the profile name and its counts, written as selected first and completed second, such as "4 selected · 2 completed". The open profile is marked.

![The Profiles panel open, with two profiles and their selected and completed counts, a rename control and a delete control on each row, above the New profile control and the Save a copy form, the Import group with its drop area, Scan code and Copy import script, and the Share and export group with Copy link, Show code, Export and a question-mark help control.](/docs/screenshots/profile-controls.png)

## What a profile holds

A profile holds the language, the [shared course state](/docs/guides/README.md#shared-course-state), and the state of each tab. The open tab belongs to the browser tab instead, so a profile switch leaves the tab you are looking at in place.

| Part | What the profile holds |
|---|---|
| App language | Finnish or English. |
| Selected courses | Every course in the selection. |
| Completed courses | Every course marked completed. |
| Search | The query, the **Active only** setting, the filter list, and the showing **Courses** or **Modules and programmes** side. |
| Compare | The two comparison slots, the picker's filter text, and its **Active only** setting. |
| Prerequisites | The open course, the search field, the **Recommended**, **Inferred**, and **Active only** settings, the route basis, the excluded courses, and the completed and excluded marks on module boxes. |
| Discover | The chosen list, the mode, the basis, the custom basis list, the **Active only** setting, the **Selected** filter, and the module **Type**. |
| Structure of studies | The ordered [programmes](/docs/guides/structure-of-studies.md#adding-a-programme), the choices, the places of the courses and modules, the order of the course cards, the exact module versions, and a study plan that the tab has not placed. |

A browser with no saved state starts with one profile named My plan. Each profile holds its own copy, so the courses and settings of one profile do not appear in another.

The profiles belong to this browser, so another browser or another device does not have them.

If a site runs without some features, their controls are hidden and the saved values stay in the profile. The open tab is not one of them. Another browser tab keeps its own, and a reload of one tab restores it.

## Creating, switching, renaming, and deleting

Select **New profile** under the profile list to create an empty profile with no courses, no programmes, and the default settings. It becomes the open one, and its app language is the one in use when it is created. A second empty profile takes the next free number, such as **New profile 2**.

To copy the open profile, type a name in the field that reads **Name** under **Save a copy**, then select **Save**. The copy becomes the open one and carries over the courses and settings of the profile that was open. **Save** is available once the field holds a name.

> [!TIP]
> A copy starts from the open profile and then changes on its own, so two profiles can hold two different plans of the same degree.

Select a profile row to switch to that profile. The app opens it with its own language, courses, and settings, and the tab you are looking at stays where it is.

The pencil control on a row renames that profile, and it is labeled with the profile name. The **Rename profile** dialog opens a field that carries the name. Change the name and select **Save**.

The trash control on a row deletes that profile, and it is labeled with the profile name. The confirmation reads **Delete profile “My plan”?**, with the name of the profile in place of My plan, and it offers **Cancel** and **Delete**.

Deleting the profile that is open makes the first of the profiles left in the list the open one. The confirmation states this. The delete control appears on each row only while two or more profiles are stored.

> [!WARNING]
> A deleted profile and everything that it holds leave this browser together. Other profiles are not affected.

A profile name is trimmed of the spaces around it before it is stored.

An empty name is refused with **Profile name cannot be empty**. Under **Save a copy**, the **Save** button is not available while the field is empty.

A name that another profile already holds is refused with **A profile with that name already exists**. Names are compared as written, so two names that differ only in capitalization are two different names. A refusal shows the message for five seconds.

These actions end the tab's undo history:

- a profile switch
- a creation
- an import that makes another profile the open one
- deleting the open profile

A rename and the deletion of another profile leave the open profile as it was, so the history stays. None of these operations is undone. [Undoing a change](/docs/guides/README.md#undoing-a-change) states what is undone.

## Exporting a profile or the saved data

1. Select the profile control to open **Profiles**.
2. Select **Export**. A list opens below the **Share and export** group of the panel.
3. Select a profile to download it as one file, or select **All saved data** to download every profile with every setting of this browser.

![The Profiles panel with the Export list open below the Share and export group, which holds Copy link, Show code, Export and the help control, and the heading Select which file to export above My plan, Alternative plan and All saved data.](/docs/screenshots/profile-export-menu.png)

Exporting leaves the profiles as they are, and it does not open the exported profile. The list stays open for several downloads in a row.

Restore a profile file through the **Import** area as [Importing a file](#importing-a-file) describes.

## Moving a profile as a link

1. Select the profile control to open **Profiles**.
2. Select **Copy link**. The panel reports **Link copied. It holds your whole plan, and anyone who has the link can read it.** for five seconds.

The link carries the plan itself, and it is never stored on the server. If the browser refuses the copy, the panel reads **Could not copy link**.

Export the profile as a file or use **Show code** instead.

![The Profiles panel with the link-copied notice in a green box below the Share and export group.](/docs/screenshots/profile-copy-link.png)

Opening the link asks the dialog **Import profile “My plan”?**, with the name of the profile in place of My plan, and **Cancel** and **Import**. **Import** creates the profile and opens it.

When a saved profile already holds the imported name, the dialog shows **A profile with that name already exists** and offers **Overwrite** instead. Nothing is written before the confirmation.

> [!WARNING]
> Anyone who has the link can read the plan it carries. Send it only to a place you trust.

The link belongs to the site that made it. A damaged link, a link of another format version, or a link whose courses and modules this site lacks opens **The plan link could not be opened** with the reason and one **Close** button. It changes nothing.

## Moving a profile with a flashing code

A desktop screen and a phone that holds a camera move one profile without a link and without a file.

1. Select the profile control to open **Profiles**.
2. Select **Show code**. The dialog **Show code** opens with a code that repeats.

The dialog shows the open profile as a loop of small codes. Its caption names the number of pieces, such as **Pieces: 5, repeating**.

The code repeats in order until the other device has read every piece. Anyone who can see the code can read the plan.

![The Show code dialog, with the repeating code above its caption and a Close button at the lower left.](/docs/screenshots/profile-show-code.png)

To receive the profile:

1. On the other device, open **Profiles** and select **Scan code**.
2. Allow the camera when the browser asks.
3. Point the camera at the code. The pieces are read in any order, and a bar names the pieces held so far, such as **3 of 5**.

![The scanner page with the camera view, its hint and the progress of the pieces held.](/docs/screenshots/scan-code.png)

When every piece is held, the page shows **Import profile “My plan”?**. **Import** creates and opens the profile and returns the page to the app. When a saved profile already holds the name, the dialog offers **Overwrite** instead.

**Cancel** closes the confirmation, and the page keeps scanning from an empty collection, so a second attempt needs no reload.

The scanner shows three refusals:

- Without camera permission the page reads **Camera access was not allowed**.
- With no camera device, or one that cannot be opened, it reads **The camera is not available here**.
- A series whose courses and modules this site's catalogue does not hold opens **The plan link could not be opened** with the reason and one **Close** button, and nothing is written.

The camera frames stay in the browser, and no frame, piece, or plan reaches the site.

## Importing a file

1. Select the profile control to open **Profiles**.
2. Select **Choose file** in the **Import** area and pick one file, or drop one file onto the area.

The import accepts:

- a profile export
- the whole saved data
- the study-plan formats the site offers, such as a saved Sisu or Peppi page, a Sisu plan PDF, or a Sisu or Peppi capture

A file that none of the formats recognizes is refused with **This file is not one of this site's import formats. Use a file type listed in the import area.** and changes nothing.

The **Import** area below **Add programme** in an empty **Structure of studies** takes the same files through the same confirmations and adds **Copy import script** and **Export**.

A file that holds a profile opens **Import profile “My plan”?**, with the name of the imported profile in place of My plan.

Select **Import** to create a separate profile from the file and open it, or **Cancel**, Escape, or a tap outside the dialog to leave the profiles as they are.

When a saved profile already holds the imported name, the dialog states that the import replaces that profile's saved data and offers **Overwrite** instead.

Until the app reads the imported structure, the menu of a course in your plan shows **Add to Unplaced studies** disabled.

![The Import profile “Alternative plan”? dialog, stating that a profile with that name is created and made current, above Cancel and Import.](/docs/screenshots/profile-import-confirm.png)

**Overwrite** replaces the saved data of the profile that holds the imported name, while the profile keeps its name. The dialog also shows the red notice **A profile with that name already exists** above its buttons.

An overwrite can be undone while the imported profile stays open, its language included. Creating, renaming, and deleting a profile are not undone, and neither is a whole saved-data replacement.

A file that holds the whole saved data opens **Replace all saved data?**, which states that the imported saved data takes the place of every profile in this browser. Select **Replace** to replace the saved data and reload the app, or **Cancel** to leave the saved data as it is.

A study-plan file opens **Import study plan**. [Importing a study plan](/docs/guides/importing-a-study-plan.md) describes the dialog and its outcomes, and [Importing a Sisu plan](/docs/guides/sisu-import.md) and [Importing a Peppi plan](/docs/guides/peppi-import.md) cover the Sisu and Peppi files.

## Copying an import script

**Copy import script** in the **Import** group of the profile panel appears only when the site offers a script. It copies that script to the clipboard, and the panel reports **Import script copied**.

When the browser refuses the copy, the panel reports **Could not copy import script**. The script can be selected and copied from the Sisu or Peppi page instead.

The Sisu script and its steps are in [Importing a Sisu plan](/docs/guides/sisu-import.md#the-script). The Peppi script and its steps are in [Importing a Peppi plan](/docs/guides/peppi-import.md#the-script).

## The language control

On desktop the **FI** and **EN** control in the top bar sets the app language of the open profile. On a phone the same control shares one row of the **More** sheet with **GitHub**, **Feedback**, and **Docs**. The pressed side is the language in use.

The language belongs to the profile, so switching profile switches the language with the rest of that profile.

The app language changes every interface word of the app, including the labels of the tabs and controls, and the name of a course or a module where the catalogue holds a name in that language.

Where the catalogue holds no name in the chosen language, the app shows the name in the other language, and then the course or the module code.

![The profile panel in Finnish, with the profile list, the New profile control, the Save a copy form, the Import group and the Share and export group.](/docs/screenshots/profile-language.png)

## When the saved profiles cannot be read

If the stored value cannot be read when the app starts, the app shows a notice in place of the interface and leaves the stored value as it is.

That screen is in English, because no profile language can be read there. The notice names what could not be read.

![The recovery screen shown when the saved profiles cannot be read, with the notice Saved browser state is invalid above the Export saved data and Reset saved data controls.](/docs/screenshots/storage-recovery.png)

**Export saved data** downloads the stored text as it is as `course-explorer-saved-data.json`. The file can be repaired by hand and put back through the **Import** area.

**Reset saved data** opens the confirmation **Reset saved data**, which states that every profile saved in this browser is deleted and the app then starts with a profile named My plan. **Reset** deletes every profile and starts again, and **Cancel** leaves the saved data as it is.

Clearing the stored data for this site starts the browser fresh on the next load, with one profile named My plan.
