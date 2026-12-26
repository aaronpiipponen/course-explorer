# Importing a Peppi plan

Turn a Peppi HOPS plan into a course-explorer profile that carries its programme, choices, and completed courses.

The **Import study plan** dialog and its outcomes are described in [Importing a study plan](/docs/guides/importing-a-study-plan.md).

## Saving the HOPS page

1. Open your HOPS page in Peppi's **Tarkastelu** view.
2. Expand every part of the plan.
3. Right-click the page and choose **Save as**. Keep the default type, **Webpage, Complete**, and save the file.
4. Import the saved `.html` file.

   Open the profile panel: on desktop select the profile control in the top bar, and on a phone open **More**, then the profile row. Drop the file onto the **Import** area or select **Choose file**, and select **Import** in the dialog **Import study plan** (or **Overwrite** if a saved profile already holds the name). The profile opens and **Structure of studies** shows the plan.

The saved page must show the programme heading above the plan structure. The heading reads the programme code and name separated by a comma, or the programme code alone. The structure below it holds at least one module or course of the plan. A course that the page shows as completed is imported as completed.

A page without that heading, or whose structure holds no module or course of the plan, is refused with **This file is not a saved Peppi HOPS page. Open the HOPS page (Tarkastelu) and save the page again.**

> [!WARNING]
> A saved HOPS page contains personal study data. Keep the file to yourself and do not share it casually.

## The script

1. Open your HOPS page in Peppi's **Tarkastelu** view.
2. Open the developer console of that browser tab.
3. Copy the script with **Copy import script** in the profile panel, or in the empty **Structure of studies** import area, or select the whole block under [The script](#the-script) and copy it. If **Could not copy import script** appears, select the whole block and copy it directly.
4. Paste the script into the console and run it.

The script examines the open page and downloads one file named `peppi-hops-capture.json`. It sends nothing over the network and names no university, so the same script works on every Peppi HOPS page. Import that file through the **Import** area, in the same way as a saved page, and select **Import** in the dialog.

> [!WARNING]
> A browser warns before the first paste into its console, because pasted code runs with the access of the open page. Read the whole script before you run it and check that it only reads the page and downloads one file.

```javascript
// Download one capture of the open Peppi HOPS page.
//
// Run this script in the browser console on the HOPS page (Tarkastelu). It writes
// peppi-hops-capture.json with the programme heading and the plan structure markup. It reads the
// open page and makes no network request.
(() => {
  const structure = document.querySelector("#structure");
  const heading = document.querySelector("#header-row-div h2");
  if (!structure || !heading)
    throw new Error("Open the HOPS page (Tarkastelu) first.");

  const file = {
    type: "course-explorer/peppi-hops/1",
    programme: heading.textContent.trim(),
    markup: structure.outerHTML,
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(file)], { type: "application/json" }),
  );
  link.download = "peppi-hops-capture.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
})();
```
