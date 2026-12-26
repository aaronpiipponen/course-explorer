/**
 * The Sisu saved-page and capture readers and the shared Sisu page markup reader.
 *
 * The markup is parsed as data only and contributes names, codes, nesting, a completion marker and
 * the module version id. The capture holds only that markup, so no lookup map is read and no
 * network request is made.
 */
import { cancellationError } from "../../app/cachedRead";
import type {
  ExtractedCourse,
  ExtractedItem,
  ExtractedModule,
  ExtractedPlan,
} from "./plan";

/** The capture file type the Sisu script downloads. */
export const SISU_CAPTURE_TYPE = "course-explorer/sisu/1";
const INVALID_PLAN_FILE = "Invalid plan file";
const PLAN_MODULE_TAG = "plan-module";
const COURSE_BOX_TAG = "course-unit-box";
const STRUCTURE_MODULE = '[data-cy="plan-structure-module"]';
const STRUCTURE_COURSE = '[data-cy="plan-structure-course-unit"]';
const CREDIT_SUFFIX = /\s*\((?:väh\.\s*)?\d+(?:[–-]\d+)?\s*op\)\s*$/u;

/** The refusal message of a saved Sisu page that is not a fully expanded plan. */
const SISU_PAGE_REFUSAL =
  "This file is not a saved Sisu plan page with every module expanded. Open the plan in Sisu's Structure of studies, expand every module, and save the page again.";

/**
 * Return the elements one selector finds below this element but not inside a module nested in it.
 */
function own(root: Element, selector: string): Element[] {
  const owner = root.closest(PLAN_MODULE_TAG);
  return [...root.querySelectorAll(selector)].filter(
    (found) => found.closest(PLAN_MODULE_TAG) === owner,
  );
}

/** Return the modules and course boxes that sit directly in this module, in document order. */
function ownChildren(module: Element): Element[] {
  return [
    ...module.querySelectorAll(`${PLAN_MODULE_TAG}, ${COURSE_BOX_TAG}`),
  ].filter((child) => child.parentElement?.closest(PLAN_MODULE_TAG) === module);
}

function ownText(module: Element, selector: string): string | null {
  const text = own(module, selector)[0]?.textContent?.trim();
  return text ? text : null;
}

function requiredText(module: Element, selector: string): string {
  const text = ownText(module, selector);
  if (text === null) throw new Error(INVALID_PLAN_FILE);
  return text;
}

/** Return the text without a trailing credit extent such as "(5 op)" or "(väh. 30 op)". */
function withoutCredits(text: string | null): string {
  return (text ?? "").replace(CREDIT_SUFFIX, "").trim();
}

/** Return the element below one structure module or course unit but not inside a nested module. */
function structureOwnElement(root: Element, selector: string): Element | null {
  const owner = root.matches(STRUCTURE_MODULE)
    ? STRUCTURE_MODULE
    : STRUCTURE_COURSE;
  return (
    [...root.querySelectorAll(selector)].find(
      (found) => found.closest(owner) === root,
    ) ?? null
  );
}

function structureOwnText(root: Element, selector: string): string | null {
  const text = structureOwnElement(root, selector)?.textContent?.trim();
  return text ? text : null;
}

/** Return the elements that sit directly in this structure module, in document order. */
function structureChildren(module: Element): Element[] {
  return [
    ...module.querySelectorAll(`${STRUCTURE_MODULE}, ${STRUCTURE_COURSE}`),
  ].filter(
    (child) => child.parentElement?.closest(STRUCTURE_MODULE) === module,
  );
}

function parseStructureCourse(element: Element): ExtractedCourse {
  const code = (
    structureOwnText(element, ".study-content-header span span") ?? ""
  )
    .replace(/\s*\|\s*$/, "")
    .trim();
  if (!code) throw new Error(INVALID_PLAN_FILE);
  const header = structureOwnElement(element, ".study-header");
  const name = withoutCredits(header?.textContent ?? null);
  if (!name) throw new Error(INVALID_PLAN_FILE);
  return {
    kind: "course",
    code,
    name,
    // The attained class states that the course unit has an attainment. No grade value is read.
    completed: header?.classList.contains("attained") ?? false,
  };
}

function parseStructureModule(element: Element): ExtractedModule {
  const toggle = structureOwnElement(element, '[data-cy="expandable-toggle"]');
  const versionId = toggle?.id ?? "";
  const name = withoutCredits(
    structureOwnText(element, ".expandable__title__text"),
  );
  if (!name) throw new Error(INVALID_PLAN_FILE);
  return {
    kind: "module",
    code: structureOwnText(element, ".expandable__title__sub-title p"),
    name,
    sourceVersionId: versionId.startsWith("mod:")
      ? versionId.slice("mod:".length)
      : null,
    children: structureChildren(element).map((child) =>
      child.matches(STRUCTURE_MODULE)
        ? parseStructureModule(child)
        : parseStructureCourse(child),
    ),
  };
}

/** Return the top-level modules of one Sisu page whose module markup carries
 * `data-cy="plan-structure-module"`, in document order. */
function structureTopModules(document: Document): Element[] {
  return [...document.querySelectorAll(STRUCTURE_MODULE)].filter(
    (module) => module.parentElement?.closest(STRUCTURE_MODULE) === null,
  );
}

function parseStructureProgrammes(document: Document): ExtractedModule[] {
  return structureTopModules(document).map(parseStructureModule);
}

function parseModule(element: Element): ExtractedModule {
  const statusId = own(element, ".status [id]")[0]?.id;
  return {
    kind: "module",
    code: ownText(element, '[ng-bind=":: $ctrl.module.code"]'),
    name: requiredText(element, '[data-cy="plan-module-name"]'),
    sourceVersionId: statusId ? statusId.replace(/-statuscell.*$/, "") : null,
    children: parseChildren(element),
  };
}

function parseChildren(module: Element): ExtractedItem[] {
  return ownChildren(module).map((child) =>
    child.localName === PLAN_MODULE_TAG
      ? parseModule(child)
      : parseCourse(child),
  );
}

function parseCourse(box: Element): ExtractedCourse {
  const code = requiredText(box, ".courseunit-code");
  const title = requiredText(box, ".title-box");
  const name = title.replace(code, "").replace(/\s+/g, " ").trim();
  if (!name) throw new Error(INVALID_PLAN_FILE);
  return {
    kind: "course",
    code,
    name,
    // The marker states that the course unit has an attainment. No grade value is read.
    completed:
      box.querySelector("app-course-unit-attainment-notification") !== null,
  };
}

/** Return the top-level plan modules of one page, in document order. */
function topModules(doc: Document): Element[] {
  return [...doc.querySelectorAll(PLAN_MODULE_TAG)].filter(
    (module) => module.parentElement?.closest(PLAN_MODULE_TAG) === null,
  );
}

/**
 * Return whether one top-level module is the education row that wraps the degrees of a plan.
 *
 * A degree carries the graduation flag and an information button, and a grouping row carries the
 * grouping title. A header with none of the three is the education container.
 */
function isEducationHeader(module: Element): boolean {
  return (
    own(module, ".graduate").length === 0 &&
    own(module, ".title.grouping-module").length === 0 &&
    own(module, '[id^="module-info-modal-open-"]').length === 0
  );
}

function parseProgrammes(doc: Document): ExtractedModule[] {
  const programmes: ExtractedModule[] = [];
  for (const top of topModules(doc)) {
    if (!isEducationHeader(top)) {
      programmes.push(parseModule(top));
      continue;
    }
    // The education is a container, so its degree rows become the top-level programmes.
    for (const degree of ownChildren(top).filter(
      (child) => child.localName === PLAN_MODULE_TAG,
    )) {
      if (own(degree, ".graduate").length === 0)
        throw new Error(INVALID_PLAN_FILE);
      programmes.push(parseModule(degree));
    }
  }
  return programmes;
}

/**
 * Parse one Sisu plan page's module markup into the neutral extracted plan.
 *
 * The markup is parsed as data and never inserted into the document or evaluated. Markup whose
 * page holds no readable programme fails with `Invalid plan file`.
 */
function parseSisuPlanMarkup(markup: string): ExtractedPlan {
  const parsed = new DOMParser().parseFromString(markup, "text/html");
  const programmes = parsed.querySelector(STRUCTURE_MODULE)
    ? parseStructureProgrammes(parsed)
    : parseProgrammes(parsed);
  if (!programmes.length) throw new Error(INVALID_PLAN_FILE);
  return { programmes };
}

/**
 * Read one browser-saved Sisu structure page.
 *
 * The saved document must hold at least one top-level plan module and no collapsed module. A
 * missing plan, a collapsed module or unreadable plan markup becomes `SISU_PAGE_REFUSAL` so a bad
 * saved page says what to do.
 */
export async function readSisuPage(
  file: File,
  signal: AbortSignal,
): Promise<ExtractedPlan> {
  const saved = new DOMParser().parseFromString(await file.text(), "text/html");
  if (signal.aborted) throw cancellationError(signal);
  const planTop = topModules(saved);
  const structureTop = structureTopModules(saved);
  if (planTop.length === 0 && structureTop.length === 0)
    throw new Error(SISU_PAGE_REFUSAL);
  const collapsed =
    structureTop.length > 0
      ? saved.querySelector(
          `${STRUCTURE_MODULE} [data-cy="expandable-toggle"][aria-expanded="false"]`,
        )
      : saved.querySelector(
          `${PLAN_MODULE_TAG} .collapse[aria-expanded="false"]`,
        );
  if (collapsed !== null) throw new Error(SISU_PAGE_REFUSAL);
  try {
    const top = structureTop.length > 0 ? structureTop : planTop;
    return parseSisuPlanMarkup(top.map((module) => module.outerHTML).join(""));
  } catch (caught) {
    if (caught instanceof Error && caught.message === INVALID_PLAN_FILE)
      throw new Error(SISU_PAGE_REFUSAL);
    throw caught;
  }
}

/**
 * Read one Sisu capture the script downloads.
 *
 * The record must carry the exact capture type and a non-empty markup string. The markup is read as
 * it is, so a parser refusal reaches the caller unchanged.
 */
export function readSisuCapture(
  record: Record<string, unknown>,
): ExtractedPlan {
  if (record.type !== SISU_CAPTURE_TYPE || typeof record.markup !== "string")
    throw new Error(INVALID_PLAN_FILE);
  if (record.markup.trim() === "") throw new Error(INVALID_PLAN_FILE);
  return parseSisuPlanMarkup(record.markup);
}
