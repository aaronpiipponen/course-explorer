# Importing a Sisu plan

Turn a plan from Sisu into a course-explorer profile that carries its programmes, choices, and completed courses.

The **Import study plan** dialog and its outcomes are described in [Importing a study plan](/docs/guides/importing-a-study-plan.md). The saved-page import and the capture script work on both Sisu plan pages.

## Saving the plan page

1. Open your plan in Sisu's **Structure of studies** view or in Sisu's older plan page. In the Finnish interface the Structure of studies view is **Opintojen rakenne**.
2. Expand every module of the plan, including both degrees under its education.
3. Right-click the page and choose **Save as**. Keep the default type, **Webpage, Complete**, and save the file.
4. Import the saved `.html` file.

   Open the profile panel: on desktop select the profile control in the top bar, and on a phone open **More**, then the profile row. Drop the file onto the **Import** area or select **Choose file**, and select **Import** in the dialog **Import study plan** (or **Overwrite** if a saved profile already holds the name). The profile opens and **Structure of studies** shows the plan.

A page that is not a fully expanded Sisu plan page is refused with **This file is not a saved Sisu plan page with every module expanded. Open the plan in Sisu's Structure of studies, expand every module, and save the page again.**

## Printing the plan

1. Open your plan in Sisu's **Structure of studies** view.
2. Choose **⋯** beside **New study plan**, choose **Print study plan**, and save the print as a PDF. In the Finnish interface open **Opintojen rakenne**, select **⋯** beside **Uusi opintosuunnitelma**, select **Tulosta opintosuunnitelma**, and save the print as a PDF.
3. Import the PDF through the **Import** area in the same way as a saved page, then select **Import** in the dialog **Import study plan**.

The import accepts the Finnish and English prints of one plan. A scan and an image-only PDF hold no plan text, and an encrypted PDF cannot be decoded, so each is refused with **Invalid Sisu PDF plan**. The PDF is examined in this browser, and its bytes, text, and file details are not uploaded.

> [!WARNING]
> A Sisu plan PDF and a saved plan page contain personal identity data. Keep the file to yourself and do not share it casually.

## The script

1. Open your plan in Sisu's **Structure of studies** view or in Sisu's older plan page.
2. Expand every module of the plan, including both degrees under its education. The script refuses the download while any module is collapsed.
3. Open the developer console of that browser tab.
4. Copy the script with **Copy import script** in the profile panel, or in the empty **Structure of studies** import area, or select the whole block under [The script](#the-script) and copy it. If **Could not copy import script** appears, select the whole block and copy it directly.
5. Paste the script into the console and run it.

The script examines the open page and downloads one file named `sisu-plan-capture.json`. It sends nothing over the network and names no university, so the same script works on both Sisu pages. Import that file through the **Import** area, in the same way as a saved page, and select **Import** in the dialog.

> [!WARNING]
> A browser warns before the first paste into its console, because pasted code runs with the access of the open page. Read the whole script before you run it and check that it only reads the page and downloads one file.

```javascript
// Download one capture of the open Sisu plan page.
//
// Run this script in the browser console on the Structure of studies page with every module
// expanded. It writes sisu-plan-capture.json with the plan tree markup. It reads the open page and
// makes no network request.
(() => {
  const oldPage = document.querySelector("plan-module");
  const newPage = document.querySelector('[data-cy="plan-structure-module"]');
  if (!oldPage && !newPage)
    throw new Error("Open the Structure of studies page first.");

  const moduleSelector = oldPage
    ? "plan-module"
    : '[data-cy="plan-structure-module"]';
  const collapsedSelector = oldPage
    ? 'plan-module .collapse[aria-expanded="false"]'
    : '[data-cy="plan-structure-module"] [data-cy="expandable-toggle"][aria-expanded="false"]';
  if (document.querySelector(collapsedSelector))
    throw new Error("Expand every module of the plan first.");

  const markup = [...document.querySelectorAll(moduleSelector)]
    .filter((module) => module.parentElement.closest(moduleSelector) === null)
    .map((module) => module.outerHTML)
    .join("");

  const file = { type: "course-explorer/sisu/1", markup };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(file)], { type: "application/json" }),
  );
  link.download = "sisu-plan-capture.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
})();
```
