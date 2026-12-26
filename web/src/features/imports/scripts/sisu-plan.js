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
